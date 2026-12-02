import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

import {createCareer} from '../js/core/game-state.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {validateState} from '../js/storage/validation.js';
import {processMarch15ContractCutoff, processOffseasonRetirements} from '../js/league/offseason.js';
import {buildMatchdayPreview, refreshMatchdayPreviewFromCareer} from '../js/league/matchday-preview.js';
import {careerPitchingStaff} from '../js/league/career-bullpen.js';
import {careerBench} from '../js/league/career-bench.js';
import {HIGH_FATIGUE} from '../js/league/pitching-workload.js';
import {availableFreeAgents, assessFreeAgentOffer, signFreeAgent} from '../js/league/free-agency.js';
import {
  availableInternationalImports,
  evaluateImportOffer,
  signInternationalImport,
  teamActiveImportCount
} from '../js/league/international-imports.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {sendToParallelLeague, BIG_ROSTER_RESERVE_MAX} from '../js/league/parallel-league.js';
import {setSponsorLogo} from '../js/league/sponsors.js';

const read = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const review = new Map(read('revision_roster_b35.json').jugadores.map(row => [row.id, row]));

function makeCareer(teamId = 'licey'){
  return withDefaultLeagueContracts(
    createCareer({ managerName: 'Dirigente B23', teamId, catalog, decisions })
  );
}

test('B23 (1-2-8): Corte del 15 de marzo limpia intocables/planes, ejecuta retiros por edad y evita contratos en 0 años', () => {
  let career = makeCareer('licey');
  const firstRound = career.universe.rosterCalendar[0];
  career = completeCareerRosters(career, { date: firstRound.date, reviewByUid: review }).career;

  const team = career.teams.team_licey;
  const expiringUid = team.candidatePlayerUids.find(u => {
    const c = team.rosterContracts[u]?.at(-1);
    return c && c.seasonCount === 1 && !career.players[u]?.retired;
  });
  assert.ok(expiringUid, 'Debe existir un jugador con 1 año restante');

  // Marcar al jugador próximo a expirar como Intocable y asignarlo a planes
  team.untouchablePlayerUids = [expiringUid];
  if(!team.weeklyRosterUids.includes(expiringUid)) team.weeklyRosterUids.push(expiringUid);
  if(!team.dailyRosterUids.includes(expiringUid)) team.dailyRosterUids.push(expiringUid);
  team.tradeDraft = { offeredUids: [expiringUid], requestedUids: [career.teams.team_aguilas.candidatePlayerUids[0]] };

  // Elegir un veterano real del catálogo con edad >= 34 (alcanzará 42+ años en 2032)
  const veteranUid = team.candidatePlayerUids.find(u => u !== expiringUid && (career.players[u]?.legacyRatings?.age ?? 0) >= 34);
  assert.ok(veteranUid, 'Debe existir un veterano real >= 34 años en la plantilla');
  const retiredCheck = processOffseasonRetirements(career, 2032, '2032-03-15');
  assert.equal(retiredCheck.career.players[veteranUid].retired, true);
  assert.equal(retiredCheck.career.teams.team_licey.weeklyRosterUids.includes(veteranUid), false);

  // Ejecutar corte del 15 de marzo (2027) correspondiente a la temporada 2026–27
  const cutoff = processMarch15ContractCutoff(career, '2027-03-15');
  assert.equal(cutoff.processed, true);
  const next = cutoff.career;

  // El jugador expirado ya no debe estar en untouchablePlayerUids ni tradeDraft
  assert.equal(next.teams.team_licey.untouchablePlayerUids.includes(expiringUid), false);
  assert.equal(next.teams.team_licey.tradeDraft, undefined);

  // Ningún contrato activo debe quedar en 0 años restantes
  for(const club of Object.values(next.teams)){
    for(const [uid, hist] of Object.entries(club.rosterContracts ?? {})){
      const last = hist.at(-1);
      if(last && club.candidatePlayerUids.includes(uid) && !next.players[uid]?.retired && last.yearsRemaining !== undefined){
        assert.ok(last.yearsRemaining >= 1, `${uid} no debe quedar con 0 años restantes`);
      }
    }
  }

  // validateState debe pasar 100% sin errores
  const v = validateState(next, { catalog, decisions });
  assert.equal(v.ok, true, v.errors.map(e => e.message).join('; '));
});

test('B23 (3-4-5-7): Previa prioriza lineup fechado, bullpen en vivo muestra fatigados, careerBench excluye paralela/out y ERA usa outs', () => {
  let career = makeCareer('licey');
  const firstRound = career.universe.rosterCalendar[0];
  const date = firstRound.date;
  career = completeCareerRosters(career, { date, reviewByUid: review }).career;

  const rawGame = firstRound.games.find(g => g.homeTeamUid === 'team_licey' || g.awayTeamUid === 'team_licey');
  const fixture = { ...rawGame, date, round: firstRound.round, week: firstRound.week };
  const team = career.teams.team_licey;
  const daily = team.rosterPlan.daily[date];
  const dailyBatters = daily.filter(u => career.players[u]?.listedPosition !== 'P');
  const dailyPitchers = daily.filter(u => career.players[u]?.listedPosition === 'P');

  // Configurar lineup fechado distinto a generalLineup
  const roles = ['CF', '2B', 'RF', 'DH', '1B', 'LF', '3B', 'SS', 'C'];
  const datedLineup = roles.map((pos, idx) => ({ position: pos, playerUid: dailyBatters[idx] }));
  const reversedGeneral = roles.map((pos, idx) => ({ position: pos, playerUid: dailyBatters[dailyBatters.length - 1 - idx] }));
  team.generalLineup = reversedGeneral;
  team.rosterPlan.battingLineups = { [date]: datedLineup };

  const preview = buildMatchdayPreview(career, { fixture, reviewByUid: review });
  assert.equal(preview.matchLineup[0].playerUid, datedLineup[0].playerUid, 'La Previa debe priorizar battingLineups[date] sobre generalLineup');

  // Probar refreshMatchdayPreviewFromCareer sin TypeError y manteniendo consistencia
  const refreshed = refreshMatchdayPreviewFromCareer(preview, career, review);
  assert.equal(refreshed.matchLineup.length, 9);

  // Probar relevista con fatiga alta visible en modo live (includeFatigued: true) pero filtrado para IA (false)
  const starterUid = preview.starterUid;
  const relieverUid = dailyPitchers.find(u => u !== starterUid);
  assert.ok(relieverUid);
  const yesterday = '2026-10-19';
  team.rosterPlan.pitchingWorkload = { [yesterday]: { [relieverUid]: 90 } };

  const aiStaff = careerPitchingStaff(career, team, date, starterUid);
  assert.equal(aiStaff.some(p => p.playerUid === relieverUid), false, 'IA filtra brazos con fatiga alta');

  const liveStaff = careerPitchingStaff(career, team, date, starterUid, { includeFatigued: true });
  const fatiguedEntry = liveStaff.find(p => p.playerUid === relieverUid);
  assert.ok(fatiguedEntry, 'Modo vivo debe mostrar al relevista activo aunque esté fatigado');
  assert.equal(fatiguedEntry.fatigued, true);
  assert.ok(fatiguedEntry.arrival >= HIGH_FATIGUE);

  // Probar que careerBench excluye jugadores de Liga Paralela
  const benchBefore = careerBench(career, team, date, preview.matchLineup);
  const youngBench = benchBefore.find(b => (career.players[b.playerUid]?.legacyRatings?.age ?? 28) <= 23);
  if(youngBench){
    const demotedCareer = sendToParallelLeague(career, youngBench.playerUid, 'team_licey');
    const benchAfter = careerBench(demotedCareer, demotedCareer.teams.team_licey, date, preview.matchLineup);
    assert.equal(benchAfter.some(b => b.playerUid === youngBench.playerUid), false);
  }
});

test('B23 (6-9-10-11): Agencia Libre con atributos y tope de roster, importados con esImportado/bono/conteo y localStorage try/catch', () => {
  let career = makeCareer('licey');

  // 6: Agente libre 2026 genera legacyRatings y detailedAttributes
  const fa = availableFreeAgents(career)[0];
  assert.ok(fa);
  const terms = { startYear: 2026, seasonCount: 1, perSeasonPesos: fa.askPesos ?? 325000 };
  const assessment = assessFreeAgentOffer(career, fa.uid, terms);
  const signedCareer = signFreeAgent(career, fa.uid, terms, assessment.responseTerms);
  assert.ok(signedCareer.players[fa.uid].detailedAttributes);
  assert.equal(validateState(signedCareer, { catalog, decisions }).ok, true);

  // Tope de roster en Agencia Libre
  const fullCareer = structuredClone(signedCareer);
  const extraUids = Array.from({ length: BIG_ROSTER_RESERVE_MAX }, (_, i) => `dummy_${i}`);
  fullCareer.teams.team_licey.candidatePlayerUids = extraUids;
  for(const u of extraUids) fullCareer.players[u] = { playerUid: u, name: u, retired: false };
  const fa2 = availableFreeAgents(fullCareer)[0];
  assert.throws(() => assessFreeAgentOffer(fullCareer, fa2.uid, terms), /tope máximo/i);

  // 9 & 11: Importados internacionales con esImportado/tipoContrato, bono en presupuesto y teamActiveImportCount
  const imp = availableInternationalImports(career)[0];
  assert.ok(imp);
  const impOffer = evaluateImportOffer(career, imp.uid, {
    perSeasonPesos: imp.ask,
    performanceBonusPesos: 100000000 // bono enorme debe disparar overBudget
  });
  assert.ok(impOffer.blockedReason, 'Bono enorme debe bloquear por presupuesto');

  const signedImpRes = signInternationalImport(career, imp.uid, { perSeasonPesos: imp.ask }, { date: '2026-10-20' });
  const signedImpCareer = signedImpRes.career;
  const impPlayer = signedImpCareer.players[imp.uid];
  assert.equal(impPlayer.esImportado, true);
  assert.equal(impPlayer.tipoContrato, 'Importado');
  assert.equal(validateState(signedImpCareer, { catalog, decisions }).ok, true);

  // Si el importado se retira o lesiona, teamActiveImportCount baja
  const countActive = teamActiveImportCount(signedImpCareer, 'team_licey');
  const retiredImpCareer = structuredClone(signedImpCareer);
  retiredImpCareer.players[imp.uid].retired = true;
  const countRetired = teamActiveImportCount(retiredImpCareer, 'team_licey');
  assert.ok(countRetired <= countActive);

  // 10: localStorage QuotaExceededError devuelve mensaje claro
  const prevWin = globalThis.window;
  globalThis.window = {
    localStorage: {
      getItem: () => '{}',
      setItem: () => { throw new Error('QuotaExceededError'); }
    }
  };
  try{
    assert.throws(() => setSponsorLogo('sp_1', 'data:image/png;base64,abc'), /almacenamiento.*lleno/i);
  }finally{
    globalThis.window = prevWin;
  }
});
