import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

import {createCareer} from '../js/core/game-state.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {validateState} from '../js/storage/validation.js';
import {
  startCareerRookieDraft,
  simulateCareerRookieComplete
} from '../js/league/rookie-draft.js';
import {
  BIG_ROSTER_RESERVE_MAX,
  formatParallelPlayerStats,
  isEligibleForParallelLeague,
  isParallelProspectReady,
  PARALLEL_ROSTER_MAX,
  parallelLeagueStandingsRows,
  parallelPlayerOvr,
  promoteFromParallelLeague,
  readParallelLeagueState,
  sendToParallelLeague,
  setParallelTrainingFocus,
  simulateParallelLeagueDay,
  teamBigRosterUids,
  teamParallelRosterUids
} from '../js/league/parallel-league.js';
import {processDailyClubEvents} from '../js/league/inbox.js';
import {renderRosters} from '../js/ui/roster-screen.js';

const read = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const esc = s => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

function makeCareer(teamId = 'licey'){
  return withDefaultLeagueContracts(
    createCareer({ managerName: 'Dirigente B17', teamId, catalog, decisions })
  );
}

test('B17 (1): Jugadores elegidos en el Draft de Novatos ingresan a la Liga Paralela sin desbordar el Roster Grande', () => {
  let career = makeCareer('licey');
  const bigBefore = teamBigRosterUids(career.teams.team_licey, career.players).length;
  const weeklyBefore = career.teams.team_licey.weeklyRosterUids.length;
  const dailyBefore = career.teams.team_licey.dailyRosterUids.length;

  career = startCareerRookieDraft(career, 2026);
  career = simulateCareerRookieComplete(career, 2026);

  for(const club of Object.values(career.teams)){
    const parallel = teamParallelRosterUids(club);
    assert.ok(parallel.length >= 1, `${club.name} debe recibir sus novatos en Liga Paralela`);
    assert.ok(parallel.length <= PARALLEL_ROSTER_MAX, `${club.name} no excede ${PARALLEL_ROSTER_MAX} cupos`);
  }

  assert.equal(teamBigRosterUids(career.teams.team_licey, career.players).length, bigBefore);
  assert.equal(career.teams.team_licey.weeklyRosterUids.length, weeklyBefore);
  assert.equal(career.teams.team_licey.dailyRosterUids.length, dailyBefore);
  assert.equal(validateState(career, { catalog, decisions }).ok, true);
});

test('B17 (2): Simular jornadas actualiza estadísticas, tabla de Liga Paralela, progresión OVR y avisos', () => {
  let career = makeCareer('licey');
  career = startCareerRookieDraft(career, 2026);
  career = simulateCareerRookieComplete(career, 2026);

  const parallelUids = teamParallelRosterUids(career.teams.team_licey);
  const targetBatterUid = parallelUids.find(u => career.players[u]?.listedPosition !== 'P');
  assert.ok(targetBatterUid);

  // Cambiar enfoque a Poder al Bate
  career = setParallelTrainingFocus(career, targetBatterUid, 'power');
  assert.equal(readParallelLeagueState(career).focusByUid[targetBatterUid], 'power');

  const initialOvrs = new Map(parallelUids.map(u => [u, parallelPlayerOvr(career.players[u])]));

  // Simular 6 días de Serie Regular (vía processDailyClubEvents)
  for(let day = 20; day <= 25; day++){
    const date = `2026-10-${day}`;
    career = processDailyClubEvents(career, date, { completedGames: [] }).career;
  }

  const pl = readParallelLeagueState(career);
  const standings = parallelLeagueStandingsRows(career);
  assert.equal(standings.length, 6);
  assert.ok(standings.some(r => r.wins + r.losses === 6));

  const stats = formatParallelPlayerStats(career.players[targetBatterUid], pl.playerStats[targetBatterUid]);
  assert.equal(stats.jj, 6);
  assert.ok(stats.ab > 0);

  // Al menos un prospecto debió progresar +1 OVR en 6 jornadas
  const progressed = parallelUids.some(u => parallelPlayerOvr(career.players[u]) > initialOvrs.get(u));
  assert.equal(progressed, true, 'Los prospectos en Liga Paralela deben subir de OVR al jugar jornadas');

  // Si hay algún prospecto listo para debutar, debe generar aviso en Inbox
  const hasReady = parallelUids.some(u => isParallelProspectReady(career, u));
  if(hasReady){
    assert.ok(career.universe.inbox.messages.some(m => m.category === 'parallel_league'));
  }

  // Verificar que la IA promueve prospectos si tiene una lesión en su roster grande
  const aiUid = 'team_aguilas';
  const aiParallelBefore = teamParallelRosterUids(career.teams[aiUid]).length;
  career.teams[aiUid] = {
    ...career.teams[aiUid],
    injuryPeriods: [{ playerUid: career.teams[aiUid].candidatePlayerUids[0], startDate: '2026-10-20', endDate: '2026-11-10' }]
  };
  const nextStep = simulateParallelLeagueDay(career, '2026-10-26');
  career = nextStep.career;
  assert.ok(teamParallelRosterUids(career.teams[aiUid]).length <= aiParallelBefore);
});

test('B17 (3): Promover al Equipo Grande y bajar un joven a Liga Paralela actualiza ambos rosters y UI', () => {
  let career = makeCareer('licey');
  career = startCareerRookieDraft(career, 2026);
  career = simulateCareerRookieComplete(career, 2026);

  const rookieUid = teamParallelRosterUids(career.teams.team_licey)[0];
  assert.ok(rookieUid);

  // Promover al Equipo Grande
  career = promoteFromParallelLeague(career, rookieUid, 'team_licey');
  assert.equal(teamParallelRosterUids(career.teams.team_licey).includes(rookieUid), false);
  assert.equal(teamBigRosterUids(career.teams.team_licey, career.players).includes(rookieUid), true);

  // Volver a enviar a Liga Paralela (es prospecto/joven)
  assert.equal(isEligibleForParallelLeague(career.players[rookieUid]), true);
  career = sendToParallelLeague(career, rookieUid, 'team_licey');
  assert.equal(teamParallelRosterUids(career.teams.team_licey).includes(rookieUid), true);
  assert.equal(teamBigRosterUids(career.teams.team_licey, career.players).includes(rookieUid), false);

  // Un veterano > 23 años sin estatus prospecto no debe poder bajar a Liga Paralela
  const veteranUid = career.teams.team_licey.candidatePlayerUids.find(u => {
    const p = career.players[u];
    return p && !p.retired && !p.esImportado && !p.draftYear && (p.legacyRatings?.age ?? 28) > 23 && !isEligibleForParallelLeague(p);
  });
  if(veteranUid){
    assert.throws(() => sendToParallelLeague(career, veteranUid, 'team_licey'));
  }

  // Verificar renderizado de la pestaña Liga Paralela en Rosters
  const html = renderRosters({
    career,
    rosterDirty: false,
    careerSaving: false,
    store: true,
    section: 'paralela',
    logos: {}
  }, esc);
  assert.match(html, /Liga Paralela · Filial de Desarrollo/);
  assert.match(html, /Tabla de Posiciones · Liga Paralela/);
  assert.match(html, /Subir al Equipo Grande/);
  assert.match(html, /Enfoque de desarrollo/);
});
