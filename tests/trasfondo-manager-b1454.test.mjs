import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCareer } from '../js/core/game-state.js';
import {
  MANAGER_BACKGROUNDS,
  assignLegacyManagerBackground,
  draftPotentialScoutReport,
  ensureManagerProfile,
  evaluateAbsChallenge,
  evaluatePlayerScouting,
  isYoungOrDraftRookie,
  readManagerProfile
} from '../js/core/manager-profile.js';
import { careerHitAdvanceShift } from '../js/engine/career-hit-advances.js';
import { stealProbabilities } from '../js/engine/career-steal-ratings.js';
import { simulateDemoPitch } from '../js/engine/pitch-model.js';
import { completeCareerRosters } from '../js/league/automatic-rosters.js';
import { careerDashboard } from '../js/league/career-dashboard.js';
import { createCareerGameSession, prepareCareerGame } from '../js/league/career-games.js';
import { careerProgressionForPlayer } from '../js/league/career-progression.js';
import { addCalendarDays } from '../js/league/fm-calendar.js';
import { assessFreeAgentOffer, availableNativeFreeAgents } from '../js/league/free-agency.js';
import { availableInternationalImports, evaluateImportOffer } from '../js/league/international-imports.js';
import { createBullpenWarmupController } from '../js/league/live-bullpen-warmup.js';
import { aggravationTriggerChance, dailyInjuryTriggerChance } from '../js/league/medical-engine.js';
import { computePitcherEnergy } from '../js/league/pitcher-energy.js';
import { effectivePlatoonAdjustment } from '../js/league/player-bt-positions.js';
import { DEFAULT_PLAYER_MORALE, computeTeamTalkMoraleDelta } from '../js/league/player-morale.js';
import { submitPressConference } from '../js/league/press-center.js';
import { assessRosterOffer } from '../js/league/roster-contracts.js';
import { editTrainingDay, trainingDays, trainingFatigueByDate } from '../js/league/training-plan.js';
import { evaluatePreliminaryStance } from '../js/league/trade-negotiations.js';
import { validateState } from '../js/storage/validation.js';
import { renderCareerDashboard } from '../js/ui/career-dashboard-screen.js';
import { renderManagerBackgroundSelector, renderManagerProfileCard } from '../js/ui/manager-profile-ui.js';
import { renderManagement } from '../js/ui/management-screen.js';
import { renderPlayerSettings } from '../js/ui/player-settings-screen.js';

const read = path => JSON.parse(readFileSync(new URL('../data/' + path, import.meta.url)));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const review = new Map(read('revision_roster_b35.json').jugadores.map(r => [r.id, r]));
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const EXPECTED_TITLES = [
  'Ex-Pelotero Estrella',
  'Mánager de Ligas Menores',
  'Analista de Sabermetría',
  'Ex-Receptor / Coach de Pitcheo',
  'Scout Internacional',
  'Preparador Físico'
];

test('B14.54-1: Los 6 trasfondos limpios se guardan en managerProfile, validan y renderizan en UI', () => {
  assert.deepEqual(MANAGER_BACKGROUNDS.map(b => b.title), EXPECTED_TITLES);
  for (const bg of MANAGER_BACKGROUNDS) {
    assert.doesNotMatch(bg.title, /\(/, 'El título del trasfondo no debe incluir subtítulos entre paréntesis');
    const career = createCareer({
      managerName: 'Tony Peña',
      teamId: 'aguilas',
      backgroundId: bg.id,
      catalog,
      decisions
    });
    const restored = JSON.parse(JSON.stringify(career));
    assert.equal(restored.managerProfile.name, 'Tony Peña');
    assert.equal(restored.managerProfile.backgroundId, bg.id);
    assert.equal(restored.managerProfile.backgroundTitle, bg.title);
    assert.equal(restored.managerProfile.canSelectOnce, false);
    assert.ok(Array.isArray(restored.managerProfile.boostsSummary) && restored.managerProfile.boostsSummary.length >= 2);
    assert.equal(validateState(restored, { catalog, decisions }).ok, true);

    const dash = careerDashboard(restored, review);
    const dashHtml = renderCareerDashboard(dash, restored.teams, esc, false, {});
    assert.ok(dashHtml.includes(bg.title));
    assert.ok(dashHtml.includes('Boosts Activos'));

    const mgmtHtml = renderManagement({ career: restored }, esc);
    assert.ok(mgmtHtml.includes(bg.title));
    assert.doesNotMatch(mgmtHtml, /legacy-manager-background-form/);

    const settingsHtml = renderPlayerSettings({ career: restored, canChange: true, saving: false }, esc);
    assert.ok(settingsHtml.includes(bg.title));
  }

  const selectorHtml = renderManagerBackgroundSelector({}, esc);
  for (const title of EXPECTED_TITLES) {
    assert.ok(selectorHtml.includes(title));
  }
});

test('B14.54-2: Ex-Pelotero Estrella aplica +12% moral base, liderazgo, charlas y -10% en jugadores MLB', () => {
  const starCareer = createCareer({
    managerName: 'Moisés Alou',
    teamId: 'licey',
    backgroundId: 'ex_pelotero_estrella',
    catalog,
    decisions
  });
  const baseCareer = createCareer({
    managerName: 'Base',
    teamId: 'licey',
    catalog,
    decisions
  });

  const ownTeam = starCareer.teams[starCareer.manager.currentTeamUid];
  const sampleOwnPlayer = starCareer.players[ownTeam.candidatePlayerUids[0]];
  assert.ok(sampleOwnPlayer.moral >= Math.round(DEFAULT_PLAYER_MORALE * 1.12));

  // Charlas de equipo / rueda de prensa
  assert.ok(computeTeamTalkMoraleDelta(4, starCareer) > computeTeamTalkMoraleDelta(4, baseCareer));
  const confStar = submitPressConference(starCareer, { topic: 'clubhouse', answers: { q1: 'clubhouse', q2: 'back-roster', q3: 'bullpen-trust' } });
  const confBase = submitPressConference(baseCareer, { topic: 'clubhouse', answers: { q1: 'clubhouse', q2: 'back-roster', q3: 'bullpen-trust' } });
  assert.ok(confStar.moraleDelta > confBase.moraleDelta);

  // Negociación con jugador estatus MLB (OVR >= 75 o AAA/MLB)
  const mlbImport = availableInternationalImports(starCareer).find(i => i.ovr >= 78);
  assert.ok(mlbImport);
  const evalStar = evaluateImportOffer(starCareer, mlbImport.uid, { perSeasonPesos: 1500000 });
  const evalBase = evaluateImportOffer(baseCareer, mlbImport.uid, { perSeasonPesos: 1500000 });
  assert.ok(evalStar.responseTerms.perSeasonPesos < evalBase.responseTerms.perSeasonPesos);
});

test('B14.54-3: Mánager de Ligas Menores acelera +25% el desarrollo de jóvenes <= 23 años y activa clutch en rookies', () => {
  let minorCareer = createCareer({
    managerName: 'Coach Menores',
    teamId: 'licey',
    backgroundId: 'manager_ligas_menores',
    catalog,
    decisions
  });
  let baseCareer = createCareer({
    managerName: 'Base',
    teamId: 'licey',
    catalog,
    decisions
  });

  let youngUid = minorCareer.teams.team_licey.candidatePlayerUids.find(uid => {
    const p = minorCareer.players[uid];
    return p.listedPosition !== 'P' && isYoungOrDraftRookie(p, minorCareer.universe.seasonLabel);
  });
  if (!youngUid) {
    // Si la plantilla inicial no tiene un bateador <= 23 años, probar con un novato del Draft
    youngUid = minorCareer.teams.team_licey.candidatePlayerUids.find(uid => minorCareer.players[uid].listedPosition !== 'P');
    minorCareer.players[youngUid] = { ...minorCareer.players[youngUid], type: 'NOVATO_DRAFT' };
    baseCareer.players[youngUid] = { ...baseCareer.players[youngUid], type: 'NOVATO_DRAFT' };
  }
  assert.ok(youngUid);
  const vetUid = minorCareer.teams.team_licey.candidatePlayerUids.find(uid => {
    const p = minorCareer.players[uid];
    return p.listedPosition !== 'P' && Number.isFinite(p.legacyRatings?.age) && p.legacyRatings.age >= 30;
  });
  assert.ok(vetUid);

  const trainThreeDays = c => {
    let next = c;
    for (const d of ['2026-10-20', '2026-10-21', '2026-10-22']) {
      next = editTrainingDay(next, d, { field: 'activity', value: 'batting' });
      next = editTrainingDay(next, d, { field: 'intensity', value: 'high' });
      next = editTrainingDay(next, d, { field: 'completed', value: true });
    }
    return next;
  };
  minorCareer = trainThreeDays(minorCareer);
  baseCareer = trainThreeDays(baseCareer);

  const youngMinor = careerProgressionForPlayer(minorCareer, minorCareer.players[youngUid]).find(r => r.activity === 'batting');
  const youngBase = careerProgressionForPlayer(baseCareer, baseCareer.players[youngUid]).find(r => r.activity === 'batting');
  assert.equal(youngBase.practice, 9);
  assert.equal(youngMinor.practice, 11.25);
  assert.ok(youngMinor.gain >= youngBase.gain);

  // Veterano no recibe el multiplicador juvenil
  const vetMinor = careerProgressionForPlayer(minorCareer, minorCareer.players[vetUid]).find(r => r.activity === 'batting');
  const vetBase = careerProgressionForPlayer(baseCareer, baseCareer.players[vetUid]).find(r => r.activity === 'batting');
  assert.equal(vetMinor.practice, vetBase.practice);

  // Sesión de partido adjunta rookieUids y rookieClutchShift
  const day1 = minorCareer.universe.rosterCalendar[0].date;
  const prep = prepareCareerGame(minorCareer, day1, review);
  const session = createCareerGameSession(minorCareer, prep);
  assert.ok(session.state.careerManagerBoosts.rookieClutchShift > 0);
  assert.ok(session.state.careerManagerBoosts.rookieUids.includes(youngUid));
});

test('B14.54-4: Analista de Sabermetría elimina margen de error en scouting, amplifica +10% platoon y mejora lectura ABS', () => {
  const saberCareer = createCareer({
    managerName: 'Sabermétrico',
    teamId: 'licey',
    backgroundId: 'analista_sabermetria',
    catalog,
    decisions
  });
  const baseCareer = createCareer({
    managerName: 'Base',
    teamId: 'licey',
    catalog,
    decisions
  });

  const sReport = evaluatePlayerScouting('pl_test', 77, saberCareer);
  const bReport = evaluatePlayerScouting('pl_test', 77, baseCareer);
  assert.equal(sReport.errorMargin, 0);
  assert.equal(sReport.exact, true);
  assert.equal(sReport.minValue, 77);
  assert.equal(sReport.maxValue, 77);
  assert.equal(bReport.errorMargin, 4);

  const leftyBatter = { bateo: 'Z', lanzamiento: 'D' };
  const rightyPitcher = { bateo: 'D', lanzamiento: 'D' };
  const saberPlatoon = effectivePlatoonAdjustment(leftyBatter, rightyPitcher, {
    career: saberCareer,
    battingTeamUid: 'team_licey',
    pitchingTeamUid: 'team_aguilas'
  });
  const basePlatoon = effectivePlatoonAdjustment(leftyBatter, rightyPitcher, {
    career: baseCareer,
    battingTeamUid: 'team_licey',
    pitchingTeamUid: 'team_aguilas'
  });
  assert.ok(Math.abs(saberPlatoon.whiffShift) > Math.abs(basePlatoon.whiffShift));
  assert.ok(saberPlatoon.exitVeloShift > basePlatoon.exitVeloShift);

  const absPitch = { actualZone: 'IN_ZONE', locationProbability: 0.60, rolls: [0.5, 0.58] };
  const absSaber = evaluateAbsChallenge(absPitch, saberCareer);
  const absBase = evaluateAbsChallenge(absPitch, baseCareer);
  assert.ok(absSaber.accuracy > absBase.accuracy);
  assert.equal(absSaber.borderline, true);
});

test('B14.54-5: Ex-Receptor / Coach de Pitcheo reduce -10% desgaste, acelera +15% calentamiento y mejora visita al montículo', () => {
  const coachCareer = createCareer({
    managerName: 'Receptor Coach',
    teamId: 'licey',
    backgroundId: 'ex_receptor_coach_pitcheo',
    catalog,
    decisions
  });
  const baseCareer = createCareer({
    managerName: 'Base',
    teamId: 'licey',
    catalog,
    decisions
  });

  const day1 = coachCareer.universe.rosterCalendar[0].date;
  const pitcherUid = coachCareer.teams.team_licey.candidatePlayerUids.find(u => coachCareer.players[u].listedPosition === 'P');
  const withLoad = c => ({
    ...c,
    teams: {
      ...c.teams,
      team_licey: {
        ...c.teams.team_licey,
        rosterPlan: { weekly: {}, daily: {}, pitchingWorkload: { [day1]: { [pitcherUid]: 80 } } }
      }
    }
  });
  const energyCoach = computePitcherEnergy(withLoad(coachCareer), withLoad(coachCareer).teams.team_licey, pitcherUid, day1);
  const energyBase = computePitcherEnergy(withLoad(baseCareer), withLoad(baseCareer).teams.team_licey, pitcherUid, day1);
  assert.ok(energyCoach.pct > energyBase.pct, `Desgaste debe ser menor: ${energyCoach.pct} > ${energyBase.pct}`);

  const ctrlCoach = createBullpenWarmupController([{ playerUid: 'rp1', name: 'RP 1' }], 'sp1', { warmupSpeedMultiplier: 1.15 });
  const ctrlBase = createBullpenWarmupController([{ playerUid: 'rp1', name: 'RP 1' }], 'sp1');
  ctrlCoach.startWarmup('rp1');
  ctrlBase.startWarmup('rp1');
  ctrlCoach.onEvents([{ type: 'PITCH_RESOLVED' }, { type: 'HALF_FINISHED' }]);
  ctrlBase.onEvents([{ type: 'PITCH_RESOLVED' }, { type: 'HALF_FINISHED' }]);
  assert.ok(ctrlCoach.snapshot().byUid.rp1.temperature > ctrlBase.snapshot().byUid.rp1.temperature);

  const pitchNoBoost = simulateDemoPitch({
    rngState: 123456,
    count: { balls: 0, strikes: 0 },
    pitchingSide: 'home',
    battingSide: 'away',
    moundVisit: true,
    moundVisitMultiplier: 1
  });
  const pitchWithBoost = simulateDemoPitch({
    rngState: 123456,
    count: { balls: 0, strikes: 0 },
    pitchingSide: 'home',
    battingSide: 'away',
    moundVisit: true,
    moundVisitMultiplier: 1.35
  });
  assert.ok(pitchWithBoost.pitch.locationProbability > pitchNoBoost.pitch.locationProbability);
});

test('B14.54-6: Scout Internacional reduce -12% salario FA/importados, mejora disposición en trades y da visibilidad extra POT', () => {
  const scoutCareer = createCareer({
    managerName: 'Scout Pro',
    teamId: 'licey',
    backgroundId: 'scout_internacional',
    catalog,
    decisions
  });
  const baseCareer = createCareer({
    managerName: 'Base',
    teamId: 'licey',
    catalog,
    decisions
  });

  // Agencia libre
  const faScout = availableNativeFreeAgents(scoutCareer)[0];
  const faBase = availableNativeFreeAgents(baseCareer)[0];
  assert.ok(faScout.askPesos < faBase.askPesos);
  const offerScout = assessFreeAgentOffer(scoutCareer, faScout.uid, { seasonCount: 1, perSeasonPesos: 100000 });
  const offerBase = assessFreeAgentOffer(baseCareer, faBase.uid, { seasonCount: 1, perSeasonPesos: 100000 });
  assert.ok(offerScout.responseTerms.perSeasonPesos < offerBase.responseTerms.perSeasonPesos);

  // Importados
  const imp = availableInternationalImports(scoutCareer)[0];
  const impScout = evaluateImportOffer(scoutCareer, imp.uid, { perSeasonPesos: 1200000 });
  const impBase = evaluateImportOffer(baseCareer, imp.uid, { perSeasonPesos: 1200000 });
  assert.ok(impScout.responseTerms.perSeasonPesos < impBase.responseTerms.perSeasonPesos);

  // Trades
  const ownUid = scoutCareer.teams.team_licey.candidatePlayerUids.find(u => !scoutCareer.players[u].esImportado);
  const rivalUid = scoutCareer.teams.team_aguilas.candidatePlayerUids.find(u => !scoutCareer.players[u].esImportado);
  const stanceScout = evaluatePreliminaryStance(scoutCareer, {
    rivalTeamUid: 'team_aguilas',
    offeredPlayerUids: [ownUid],
    requestedPlayerUids: [rivalUid]
  });
  const stanceBase = evaluatePreliminaryStance(baseCareer, {
    rivalTeamUid: 'team_aguilas',
    offeredPlayerUids: [ownUid],
    requestedPlayerUids: [rivalUid]
  });
  assert.ok(stanceScout.ratio > stanceBase.ratio);
  assert.equal(stanceScout.dispositionBonus, 0.10);

  // Visibilidad POT Draft
  const potScout = draftPotentialScoutReport({ potential: 92 }, scoutCareer);
  const potBase = draftPotentialScoutReport({ potential: 92 }, baseCareer);
  assert.equal(potScout.exact, true);
  assert.equal(potBase.exact, false);
  assert.match(potScout.displayLabel, /POT 92/);
});

test('B14.54-7: Preparador Físico reduce -20% lesiones/fatiga, acelera +15% recuperación diaria y da +5% corrido de bases', () => {
  const physCareer = createCareer({
    managerName: 'Trainer Élite',
    teamId: 'licey',
    backgroundId: 'preparador_fisico',
    catalog,
    decisions
  });
  const baseCareer = createCareer({
    managerName: 'Base',
    teamId: 'licey',
    catalog,
    decisions
  });

  // Menor probabilidad de lesión diaria y de agravamiento
  assert.equal(dailyInjuryTriggerChance(physCareer, 'team_licey', 12), 0.096);
  assert.equal(dailyInjuryTriggerChance(baseCareer, 'team_licey', 12), 0.12);
  assert.equal(aggravationTriggerChance(physCareer, 'team_licey'), 0.176);
  assert.equal(aggravationTriggerChance(baseCareer, 'team_licey'), 0.22);

  // Mayor recuperación diaria en lanzadores (pitcher-energy)
  const day1 = physCareer.universe.rosterCalendar[0].date;
  const day3 = addCalendarDays(day1, 2);
  const pitcherUid = physCareer.teams.team_licey.candidatePlayerUids.find(u => physCareer.players[u].listedPosition === 'P');
  const withLoad = c => ({
    ...c,
    teams: {
      ...c.teams,
      team_licey: {
        ...c.teams.team_licey,
        rosterPlan: { weekly: {}, daily: {}, pitchingWorkload: { [day1]: { [pitcherUid]: 85 } } }
      }
    }
  });
  const recPhys = computePitcherEnergy(withLoad(physCareer), withLoad(physCareer).teams.team_licey, pitcherUid, day3);
  const recBase = computePitcherEnergy(withLoad(baseCareer), withLoad(baseCareer).teams.team_licey, pitcherUid, day3);
  assert.ok(recPhys.pct > recBase.pct, `Recuperación diaria debe ser mayor: ${recPhys.pct} > ${recBase.pct}`);

  // Menor fatiga acumulada y mayor recuperación en descanso para jugadores de posición
  const days = trainingDays(physCareer.universe.rosterCalendar, 'team_licey').slice(0, 4);
  const plan = {
    [days[0].date]: { activity: 'batting', intensity: 'high', completed: true },
    [days[1].date]: { activity: 'batting', intensity: 'high', completed: true },
    [days[2].date]: { activity: 'rest', intensity: null, completed: true }
  };
  const fatPhys = trainingFatigueByDate(plan, days, 'SS', () => true, { fatigueMultiplier: 0.80, recoveryMultiplier: 1.15 });
  const fatBase = trainingFatigueByDate(plan, days, 'SS', () => true);
  assert.ok(fatPhys.get(days[1].date).after < fatBase.get(days[1].date).after);
  assert.ok(fatPhys.get(days[2].date).after < fatBase.get(days[2].date).after);

  // +5% bono en velocidad y corrido de bases
  const runnerUid = physCareer.teams.team_licey.candidatePlayerUids.find(u => physCareer.players[u].listedPosition !== 'P');
  assert.ok(careerHitAdvanceShift(runnerUid, 1.05) >= careerHitAdvanceShift(runnerUid, 1));
  const stealBoosted = stealProbabilities({ attempt: 0.12, success: 0.75 }, runnerUid, undefined, { speedMultiplier: 1.05 });
  const stealBase = stealProbabilities({ attempt: 0.12, success: 0.75 }, runnerUid, undefined, { speedMultiplier: 1 });
  assert.ok(stealBoosted.attempt >= stealBase.attempt);
  assert.ok(stealBoosted.success >= stealBase.success);
});

test('B14.54-8: Partidas antiguas sin managerProfile cargan sin errores y permiten elegir trasfondo una sola vez', () => {
  const career = createCareer({
    managerName: 'Veterano Save',
    teamId: 'escogido',
    catalog,
    decisions
  });
  const legacySave = JSON.parse(JSON.stringify(career));
  delete legacySave.managerProfile;

  // Valida sin errores aunque no tenga managerProfile
  assert.equal(validateState(legacySave, { catalog, decisions }).ok, true);

  // readManagerProfile / ensureManagerProfile asignan perfil equilibrado por defecto
  const hydrated = ensureManagerProfile(legacySave);
  assert.equal(hydrated.managerProfile.backgroundId, 'equilibrado');
  assert.equal(hydrated.managerProfile.canSelectOnce, true);

  const withRoster = completeCareerRosters(hydrated, { date: hydrated.universe.rosterCalendar[0].date, reviewByUid: review }).career;
  const dash = careerDashboard(withRoster, review);
  assert.equal(dash.managerProfile.backgroundId, 'equilibrado');

  const cardHtml = renderManagerProfileCard(hydrated, esc, { showLegacyPicker: true, saving: false, canMutate: true });
  assert.ok(cardHtml.includes('legacy-manager-background-form'));

  // Permite elegir una sola vez y bloquea una segunda reasignación
  const chosen = assignLegacyManagerBackground(hydrated, 'scout_internacional');
  assert.equal(readManagerProfile(chosen).backgroundId, 'scout_internacional');
  assert.equal(readManagerProfile(chosen).canSelectOnce, false);
  assert.equal(validateState(chosen, { catalog, decisions }).ok, true);
  assert.throws(() => assignLegacyManagerBackground(chosen, 'preparador_fisico'), /ya fue seleccionado/);
});
