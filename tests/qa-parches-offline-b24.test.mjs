import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

import {createCareer} from '../js/core/game-state.js';
import {RULES} from '../js/core/rules.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {validateState} from '../js/storage/validation.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {processMarch15ContractCutoff} from '../js/league/offseason.js';
import {advanceCalendarSeason} from '../js/league/calendar-seasons.js';
import {editInjuryPeriod} from '../js/league/injuries.js';
import {saveDailyRosterPreset, applyDailyRosterPreset} from '../js/league/daily-roster-sticky.js';
import {editBattingLineup, lineupIsValid} from '../js/league/batting-lineups.js';
import {submitTradeOffer, confirmNegotiationTrade} from '../js/league/trade-negotiations.js';
import {readParallelLeagueState, sendToParallelLeague, isEligibleForParallelLeague} from '../js/league/parallel-league.js';
import {placePlayerOnInjuredList, playerMedicalStatus} from '../js/league/medical-engine.js';
import {careerMatchId} from '../js/league/career-games.js';
import {closeRegularSeason} from '../js/league/regular-qualification.js';
import {startReentryDraft, simulateReentryOnePick} from '../js/league/reentry-draft.js';
import {computePitcherEnergy} from '../js/league/pitcher-energy.js';
import {computeBoardBreakdown} from '../js/league/board-expectations.js';
import {findRescheduleSlot} from '../js/league/weather-reschedule.js';
import {simulateFmUntilDateAsync, resolveCurrentCareerDate, addCalendarDays} from '../js/league/fm-calendar.js';
import {isImportPlayer} from '../js/league/rosters.js';

const read = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const review = new Map(read('revision_roster_b35.json').jugadores.map(row => [row.id, row]));

function makeCareer(teamId = 'licey'){
  return withDefaultLeagueContracts(
    createCareer({ managerName: 'Dirigente B24', teamId, catalog, decisions })
  );
}

test('B24 (1 & 5): Reconstrucción histórica tras corte del 15 de marzo y limpieza en advanceCalendarSeason', () => {
  let career = makeCareer('licey');
  const firstRound = career.universe.rosterCalendar[0];
  career = completeCareerRosters(career, { date: firstRound.date, reviewByUid: review }).career;

  const team = career.teams.team_licey;
  const expiringUid = team.candidatePlayerUids.find(u => {
    const c = team.rosterContracts[u]?.at(-1);
    return c && c.seasonCount === 1 && !career.players[u]?.retired;
  });
  assert.ok(expiringUid, 'Debe existir un jugador con 1 año restante');

  // Registrar una lesión válida para ese jugador en la Temporada 1 antes de que expire el 15 de marzo
  const nextDate = career.universe.rosterCalendar[1].date;
  career = editInjuryPeriod(career, expiringUid, firstRound.date, nextDate);

  // Corte del 15 de marzo libera a expiringUid de candidatePlayerUids
  const cutoff = processMarch15ContractCutoff(career, '2027-03-15');
  assert.equal(cutoff.processed, true);
  career = cutoff.career;
  assert.equal(career.teams.team_licey.candidatePlayerUids.includes(expiringUid), false);

  // Poblar campos efímeros antes de avanzar temporada
  career.teams.team_licey.injuredListUids = [team.candidatePlayerUids[0]];
  career.teams.team_licey.autoTrainingLastWeek = '2026-10-19';
  career.teams.team_licey.autoTrainingPlans = { '2026-10-19': [] };
  career.universe.weather = { reschedules: [{ gameId: 'x' }], suspendedGames: {}, doubleheaderDates: {} };
  career.universe.pitcherEnergy = { fake_p: { pct: 40 } };
  career.universe.weeklyRosterSubmissions = { '2026-10-19': true };

  // Avanzar a la Temporada 2 (2027–28)
  career = advanceCalendarSeason(career, catalog.teams);

  // Verificar limpieza de estado efímero
  assert.equal(career.teams.team_licey.injuredListUids, undefined);
  assert.equal(career.teams.team_licey.autoTrainingLastWeek, undefined);
  assert.equal(career.teams.team_licey.autoTrainingPlans, undefined);
  assert.equal(career.universe.weather, undefined);
  assert.equal(career.universe.pitcherEnergy, undefined);
  assert.equal(career.universe.weeklyRosterSubmissions, undefined);

  // validateState debe pasar con INJURY_PERIODS y ROSTER_PLAN archivados intactos
  const v = validateState(career, { catalog, decisions });
  assert.equal(v.ok, true, v.errors.map(e => e.message).join('; '));
});

test('B24 (2): applyDailyRosterPreset poda battingLineups[date] y respeta límite de importados sin fecha', () => {
  let career = makeCareer('licey');
  const d1 = career.universe.rosterCalendar[0].date;
  const d2 = career.universe.rosterCalendar[1].date;
  career = completeCareerRosters(career, { date: d1, reviewByUid: review }).career;
  career = completeCareerRosters(career, { date: d2, reviewByUid: review }).career;
  career = editBattingLineup(career, d2, { type: 'fill' });

  // Guardar preset desde d1
  career = saveDailyRosterPreset(career, 'vs_rhp', d1);

  // En d2, inyectar un bateador en el lineup que NO está en el preset de d1
  const team = career.teams.team_licey;
  const d1Set = new Set(team.rosterPlan.daily[d1]);
  const extraBatter = team.rosterPlan.daily[d2].find(uid => !d1Set.has(uid) && career.players[uid]?.listedPosition !== 'P');
  if(extraBatter){
    const lineupD2 = [...team.rosterPlan.battingLineups[d2]];
    lineupD2[0] = { ...lineupD2[0], playerUid: extraBatter };
    career.teams.team_licey.rosterPlan.battingLineups[d2] = lineupD2;
  }

  const applied = applyDailyRosterPreset(career, 'vs_rhp', d2, { reviewByUid: review });
  career = applied.career;
  const updatedTeam = career.teams.team_licey;
  assert.equal(
    lineupIsValid(updatedTeam.rosterPlan.battingLineups[d2], updatedTeam.rosterPlan.daily[d2], updatedTeam, career.players),
    true,
    'El lineup de d2 debe quedar podado y válido tras aplicar el preset'
  );
  const v = validateState(career, { catalog, decisions });
  assert.equal(v.ok, true, v.errors.map(e => e.message).join('; '));

  // Rama sin fecha también debe respetar RULES.dailyImportsMax
  const imports = updatedTeam.weeklyRosterUids.filter(uid => isImportPlayer(career.players[uid]));
  if(imports.length > RULES.dailyImportsMax){
    career.teams.team_licey.rosterPlan.dailyPresets.custom = {
      id: 'custom',
      label: 'Custom',
      playerUids: updatedTeam.weeklyRosterUids.slice(0, RULES.dailyRosterMax),
      updatedAt: d2
    };
    const noDateRes = applyDailyRosterPreset(career, 'custom', '', { reviewByUid: review });
    const activeImports = noDateRes.career.teams.team_licey.dailyRosterUids.filter(uid => isImportPlayer(career.players[uid]));
    assert.ok(activeImports.length <= RULES.dailyImportsMax, 'Sin fecha también debe respetar el tope de importados');
  }
});

test('B24 (3): Intercambio poda untouchablePlayerUids, parallelRosterUids, startingRotationUids y tradeDraft', () => {
  let career = makeCareer('licey');
  const licey = career.teams.team_licey;
  const aguilas = career.teams.team_aguilas;

  const offeredUid = licey.candidatePlayerUids.find(u => !isImportPlayer(career.players[u]));
  const requestedUid = aguilas.candidatePlayerUids.find(u => !isImportPlayer(career.players[u]));
  assert.ok(offeredUid && requestedUid);

  // Colocar offeredUid en las listas secundarias de Licey
  career.teams.team_licey.untouchablePlayerUids = [offeredUid];
  career.teams.team_licey.parallelRosterUids = [offeredUid];
  career.teams.team_licey.startingRotationUids = [offeredUid];
  career.teams.team_licey.tradeDraft = { offeredUids: [offeredUid], requestedUids: [requestedUid] };

  // Crear propuesta de Licey -> Águilas donde Licey entrega offeredUid y recibe requestedUid
  const prop = submitTradeOffer(career, {
    rivalTeamUid: 'team_aguilas',
    offeredPlayerUids: [offeredUid],
    requestedPlayerUids: [requestedUid]
  }, '2026-10-20');
  const negId = prop.negotiation.id;
  prop.career.universe.tradeNegotiations[0].status = 'accepted';
  const accepted = confirmNegotiationTrade(prop.career, negId, '2026-10-20').career;

  const nextLicey = accepted.teams.team_licey;
  assert.equal(nextLicey.untouchablePlayerUids.includes(offeredUid), false);
  assert.equal(nextLicey.parallelRosterUids.includes(offeredUid), false);
  assert.equal(nextLicey.startingRotationUids.includes(offeredUid), false);
  assert.equal(nextLicey.tradeDraft, undefined);

  const v = validateState(accepted, { catalog, decisions });
  assert.equal(v.ok, true, v.errors.map(e => e.message).join('; '));
});

test('B24 (4): readParallelLeagueState reinicia tabla, stats y fecha al cambiar de temporada', () => {
  const career = makeCareer('licey');
  career.universe.parallelLeague = {
    seasonLabel: '2025–26',
    standings: { team_licey: { wins: 12, losses: 3, rs: 80, ra: 40 } },
    playerStats: { some_uid: { jj: 15, ab: 50, h: 20 } },
    focusByUid: { some_uid: 'power' },
    progressByUid: { some_uid: { xp: 40 } },
    lastSimulatedDate: '2025-12-10'
  };

  const state = readParallelLeagueState(career);
  assert.equal(state.seasonLabel, career.universe.seasonLabel);
  assert.equal(state.standings.team_licey.wins, 0);
  assert.deepEqual(state.playerStats, {});
  assert.equal(state.lastSimulatedDate, '');
  assert.equal(state.focusByUid.some_uid, 'power');
  assert.deepEqual(state.progressByUid.some_uid, { xp: 40 });
});

test('B24 (6): placePlayerOnInjuredList retira al jugador de dailyRosterUids, rosterPlan.daily, startingPitchers y battingLineups', () => {
  let career = makeCareer('licey');
  const d1 = career.universe.rosterCalendar[0].date;
  career = completeCareerRosters(career, { date: d1, reviewByUid: review }).career;
  career = editBattingLineup(career, d1, { type: 'fill' });

  const team = career.teams.team_licey;
  const targetBatter = team.rosterPlan.battingLineups[d1].find(s => s.playerUid)?.playerUid;
  assert.ok(targetBatter);
  const week = career.universe.rosterCalendar[0].week;
  team.weeklyRosterUids = [...team.rosterPlan.weekly[week]];
  team.dailyRosterUids = [...team.rosterPlan.daily[d1]];

  const updated = placePlayerOnInjuredList(career, targetBatter, d1);
  const nextTeam = updated.teams.team_licey;

  assert.equal(nextTeam.dailyRosterUids.includes(targetBatter), false);
  assert.equal(nextTeam.rosterPlan.daily[d1].includes(targetBatter), false);
  assert.equal(nextTeam.rosterPlan.battingLineups[d1].some(s => s.playerUid === targetBatter), false);

  const v = validateState(updated, { catalog, decisions });
  assert.equal(v.ok, true, v.errors.map(e => e.message).join('; '));
});

test('B24 (7): Draft de Reingreso excluye Liga Paralela y lesionados out', () => {
  let career = makeCareer('licey');
  const uidList = catalog.teams.map(t => t.teamUid);
  for(const { date, games } of career.universe.rosterCalendar){
    for(const game of games){
      const { homeTeamUid, awayTeamUid } = game;
      const winner = uidList.indexOf(homeTeamUid) < uidList.indexOf(awayTeamUid) ? 'home' : 'away';
      const score = winner === 'home' ? { home: 2, away: 1 } : { home: 1, away: 2 };
      career.universe.games.push({
        date,
        season: career.universe.seasonLabel,
        match: {
          matchId: careerMatchId({ ...game, date }),
          score,
          winner,
          events: [],
          teams: { home: career.teams[homeTeamUid], away: career.teams[awayTeamUid] }
        }
      });
    }
  }
  career = closeRegularSeason(career);
  // Enviar un joven de Estrellas a Liga Paralela y lesionar otro con IL
  const estrellas = career.teams.team_estrellas;
  const youngUid = estrellas.candidatePlayerUids.find(u => {
    const p = career.players[u];
    return p && !isImportPlayer(p) && isEligibleForParallelLeague(p);
  });
  const ilUid = estrellas.candidatePlayerUids.find(u => u !== youngUid);
  if(youngUid){
    career = sendToParallelLeague(career, youngUid, 'team_estrellas');
  }
  const draftDate = career.universe.rosterCalendar.at(-1).date;
  career.teams.team_estrellas.autoMedicalEvents = [{
    id: 'med_test',
    playerUid: ilUid,
    teamUid: 'team_estrellas',
    kind: 'injury',
    tier: 'grave',
    severity: 'out',
    title: 'Lesión prueba',
    startDate: draftDate,
    returnDate: '2027-02-01',
    penaltyPct: 0,
    autoMedical: true
  }];
  assert.equal(playerMedicalStatus(career.teams.team_estrellas, ilUid, draftDate, career).status, 'out');

  const drafted = startReentryDraft(career, review);
  const poolUids = new Set(drafted.universe.reentryDrafts[career.universe.seasonLabel].pool.map(p => p.playerUid));
  if(youngUid) assert.equal(poolUids.has(youngUid), false, 'Jugador de Liga Paralela no debe entrar al Draft de Reingreso');
  assert.equal(poolUids.has(ilUid), false, 'Jugador en IL (out) no debe entrar al Draft de Reingreso');

  // Avanzar un pick IA sin errores
  const afterPick = simulateReentryOnePick(drafted, { allowUserAuto: true });
  assert.equal(afterPick.universe.reentryDrafts[career.universe.seasonLabel].picks.length, 1);
});

test('B24 (8): computePitcherEnergy acumula pitcheos de doble cartelera en la misma fecha', () => {
  const career = makeCareer('licey');
  const pitcherUid = career.teams.team_licey.candidatePlayerUids.find(u => career.players[u]?.listedPosition === 'P');
  assert.ok(pitcherUid);
  const d1 = career.universe.rosterCalendar[0].date;

  const makeMockGame = (matchId, pitches) => ({
    season: career.universe.seasonLabel,
    date: d1,
    match: {
      matchId,
      status: 'FINISHED',
      teams: {
        home: { teamUid: 'team_licey', pitcherUid, initialLineup: [] },
        away: { teamUid: 'team_aguilas', pitcherUid: career.teams.team_aguilas.candidatePlayerUids[0], initialLineup: [] }
      },
      events: Array.from({ length: pitches }, () => ({
        type: 'PITCH_RESOLVED',
        pitcherUid
      }))
    }
  });

  career.universe.games = [
    makeMockGame(`lab-career-${d1}-team_aguilas-team_licey`, 20),
    makeMockGame(`lab-career-${d1}-team_aguilas-team_licey-g2`, 25)
  ];

  const snap = computePitcherEnergy(career, career.teams.team_licey, pitcherUid, d1);
  assert.equal(snap.pitchesLastOuting, 45, 'Debe acumular 20 + 25 = 45 pitcheos en doble cartelera');
});

test('B24 (9): computeBoardBreakdown sincroniza etiqueta status con confidence tras evaluar etapa', () => {
  const career = makeCareer('licey');
  career.universe.board = {
    seasonLabel: career.universe.seasonLabel,
    teamUid: 'team_licey',
    tier: 'contender',
    objectiveCode: 'win_crown',
    objectiveLabel: 'Ganar la Corona',
    minTargetRank: 1,
    confidence: 82,
    pressConfidenceDelta: 0,
    evaluatedStages: { regular: true, roundRobin: false, final: false },
    fired: false,
    careerEnded: false
  };
  const breakdown = computeBoardBreakdown(career);
  assert.equal(breakdown.confidence, 82);
  assert.equal(breakdown.status.code, 'secure');
});

test('B24 (10): findRescheduleSlot ignora juegos pospuestos/cancelados al evaluar fechas libres', () => {
  const career = makeCareer('licey');
  const d1 = career.universe.rosterCalendar[0].date;
  const fixture = {
    ...career.universe.rosterCalendar[0].games[0],
    date: d1,
    round: career.universe.rosterCalendar[0].round,
    week: career.universe.rosterCalendar[0].week
  };
  // Buscar un día posterior donde homeTeamUid y awayTeamUid tengan juegos marcados como postponed
  const d2 = career.universe.rosterCalendar[1].date;
  career.universe.rosterCalendar[1].games = career.universe.rosterCalendar[1].games.map(g => ({ ...g, postponed: true }));

  const slot = findRescheduleSlot(career, fixture, { mode: 'POSTPONED' });
  assert.equal(slot.targetDate, d2, 'Debe aprovechar la fecha d2 cuyos juegos están pospuestos');
  assert.equal(slot.doubleheader, false);
});

test('B24 (11): simulateFmUntilDateAsync avanza con onProgress sin congelar y valida el estado', async () => {
  const career = makeCareer('licey');
  const startDate = resolveCurrentCareerDate(career);
  const targetDate = addCalendarDays(startDate, 7);
  const progressSteps = [];

  const res = await simulateFmUntilDateAsync(career, targetDate, review, {
    autoDeliverMondayRosters: true,
    onProgress: async info => {
      progressSteps.push(info);
    }
  });

  assert.equal(res.stopReason, 'target-reached');
  assert.ok(progressSteps.length >= 1, 'Debe emitir eventos de progreso entre días');
  assert.equal(resolveCurrentCareerDate(res.career) >= targetDate, true);
  const v = validateState(res.career, { catalog, decisions });
  assert.equal(v.ok, true, v.errors.map(e => e.message).join('; '));
});
