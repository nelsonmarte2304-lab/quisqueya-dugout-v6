import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {advanceCalendarSeason} from '../js/league/calendar-seasons.js';
import {careerMatchId} from '../js/league/career-games.js';
import {makeDraftPickId} from '../js/league/draft-picks.js';
import {
  finalImportDraftIssues,
  finalImportDraftView,
  makeFinalImportPick,
  simulateFinalImportComplete,
  simulateFinalImportOnePick,
  simulateFinalImportRound,
  simulateFinalImportTurns,
  startFinalImportDraft
} from '../js/league/final-import-draft.js';
import {
  makeReentryPick,
  reentryDraftIssues,
  reentryDraftView,
  simulateReentryComplete,
  simulateReentryOnePick,
  simulateReentryRound,
  simulateReentryTurns,
  startReentryDraft
} from '../js/league/reentry-draft.js';
import {teamForRosterDate} from '../js/league/reentry-membership.js';
import {closeRegularSeason} from '../js/league/regular-qualification.js';
import {
  ROOKIE_DRAFT_ROUNDS,
  activeRookieDraftYear,
  careerRookieDraftView,
  computeRookieDraftOrder,
  simulateCareerRookieComplete,
  simulateCareerRookieOnePick,
  simulateCareerRookieRound,
  simulateCareerRookieUntilUserTurn,
  startCareerRookieDraft
} from '../js/league/rookie-draft.js';
import {careerRoundRobin,startRoundRobin} from '../js/league/round-robin.js';
import {closeRoundRobin,roundRobinQualification} from '../js/league/round-robin-qualification.js';
import {validateState} from '../js/storage/validation.js';
import {renderCareerRookieDraft} from '../js/ui/career-rookie-draft-screen.js';
import {renderFinalImportDraft} from '../js/ui/final-import-draft-screen.js';
import {renderReentryDraft} from '../js/ui/reentry-screen.js';

const read = path => JSON.parse(readFileSync(new URL('../data/' + path, import.meta.url)));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const review = new Map(read('revision_roster_b35.json').jugadores.map(r => [r.id, r]));
const uidList = catalog.teams.map(team => team.teamUid);
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function closedRegularCareer(teamId = 'licey'){
  const career = createCareer({ managerName: 'Drafts B14.48', teamId, catalog, decisions });
  for(const { date, games } of career.universe.rosterCalendar){
    for(const game of games){
      const { homeTeamUid, awayTeamUid } = game;
      const winner = uidList.indexOf(homeTeamUid) < uidList.indexOf(awayTeamUid) ? 'home' : 'away';
      const score = winner === 'home' ? { home: 3, away: 1 } : { home: 1, away: 3 };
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
  return closeRegularSeason(career);
}

function finishedRoundRobinCareer(){
  let career = startReentryDraft(closedRegularCareer('licey'), review);
  career = simulateReentryComplete(career);
  career = startRoundRobin(career);
  const stage = careerRoundRobin(career);
  const games = career.universe.roundRobin[stage.season].games;
  const rank = uid => stage.teams.indexOf(uid);
  for(const { date, games: fixtures } of stage.schedule){
    for(const fixture of fixtures){
      const { homeTeamUid, awayTeamUid } = fixture;
      const winner = rank(homeTeamUid) <= rank(awayTeamUid) ? 'home' : 'away';
      const score = winner === 'home' ? { home: 6, away: 1 } : { home: 1, away: 6 };
      games.push({
        date,
        season: stage.season,
        match: {
          winner,
          score,
          events: [],
          matchId: careerMatchId({ ...fixture, date }),
          teams: { home: career.teams[homeTeamUid], away: career.teams[awayTeamUid] }
        }
      });
    }
  }
  return closeRoundRobin(career);
}

test('B14.48-1: Draft de Novatos respeta picks intercambiados y soporta los 4 modos de simulación + UI unificada', () => {
  let career = advanceCalendarSeason(closedRegularCareer('licey'), catalog.teams);
  const year = activeRookieDraftYear(career);
  const order = computeRookieDraftOrder(career);
  const naturalFirstUid = order[0];
  const receiverUid = order.find(u => u !== naturalFirstUid && u !== 'team_licey') ?? order[1];

  // Transferir pick R1 del equipo con turno #1 hacia otro club (receiverUid)
  const pickR1Id = makeDraftPickId(year, 1, naturalFirstUid);
  career = {
    ...career,
    universe: {
      ...career.universe,
      draftPickOwners: { ...(career.universe.draftPickOwners ?? {}), [pickR1Id]: receiverUid }
    }
  };

  career = startCareerRookieDraft(career, year);
  let view = careerRookieDraftView(career, year);
  assert.equal(view.originTeamUid, naturalFirstUid);
  assert.equal(view.turnTeamUid, receiverUid, 'El pick #1 cedido debe pertenecer al equipo receptor');
  assert.equal(view.schedule.length, ROOKIE_DRAFT_ROUNDS * 6);
  assert.equal(view.schedule[0].ownerTeamUid, receiverUid);
  assert.equal(view.schedule[0].originTeamUid, naturalFirstUid);

  const htmlActive = renderCareerRookieDraft(career, {}, {}, esc, false, true);
  assert.match(htmlActive, /Simular 1 Pick/);
  assert.match(htmlActive, /Simular Hasta Mi Turno/);
  assert.match(htmlActive, /Simular Ronda Completa/);
  assert.match(htmlActive, /Simular Draft Completo/);
  assert.match(htmlActive, /Rondas y Turnos/);
  assert.match(htmlActive, /Selecciones por Franquicia/);
  assert.match(htmlActive, /\(vía/);

  // 1) Simular 1 Pick (receiverUid toma pick #1)
  career = simulateCareerRookieOnePick(career, year);
  view = careerRookieDraftView(career, year);
  assert.equal(view.picks.length, 1);
  assert.equal(view.picks[0].teamUid, receiverUid);
  assert.equal(view.picks[0].originTeamUid, naturalFirstUid);
  assert.ok(career.teams[receiverUid].candidatePlayerUids.includes(view.picks[0].playerUid));

  // 2) Simular Hasta Mi Turno (avanza hasta el turno de team_licey)
  career = simulateCareerRookieUntilUserTurn(career, year);
  view = careerRookieDraftView(career, year);
  assert.equal(view.turnTeamUid, 'team_licey');
  const roundBeforeFullRound = view.round;

  // 3) Simular Ronda Completa (completa la ronda actual y pasa a la siguiente)
  career = simulateCareerRookieRound(career, year);
  view = careerRookieDraftView(career, year);
  assert.equal(view.round, roundBeforeFullRound + 1);
  assert.equal(view.picks.length, roundBeforeFullRound * 6);

  // 4) Simular Draft Completo (completa las 16 rondas = 96 picks)
  career = simulateCareerRookieComplete(career, year);
  view = careerRookieDraftView(career, year);
  assert.equal(view.complete, true);
  assert.equal(view.picks.length, ROOKIE_DRAFT_ROUNDS * 6);

  const check = validateState(career, { catalog, decisions });
  assert.equal(check.errors.filter(e => !['BLOCK1_EVENTS', 'ROUND_ROBIN', 'FINAL_IMPORT_DRAFT', 'FINAL_SERIES'].includes(e.code)).length, 0);
});

test('B14.48-2: Draft de Reingreso aplica mínimo 3 nativos / máximo 3 importados, UI de bloqueo y 4 controles', () => {
  let career = startReentryDraft(closedRegularCareer('licey'), review);
  let view = reentryDraftView(career);
  assert.equal(view.schedule.length, 24);
  assert.equal(view.turn, 'team_licey'); // 1er lugar Serie Regular elige #1

  // Verificar que el pool eliminado tiene al menos 3 importados
  const initialImports = view.availablePool.filter(p => p.condition === 'Importado' && p.legal);
  assert.ok(initialImports.length >= 3, 'Debe haber al menos 3 importados disponibles');

  // Elegir 3 importados consecutivos en los 3 primeros turnos de Licey usando simulateReentryTurns entre turnos
  for(let k = 0; k < 3; k++){
    view = reentryDraftView(career);
    if(view.turn !== 'team_licey'){
      career = simulateReentryTurns(career);
      view = reentryDraftView(career);
    }
    const imp = view.choices.find(c => c.condition === 'Importado');
    assert.ok(imp, `Debe poder elegir importado #${k + 1}`);
    career = makeReentryPick(career, imp.playerUid);
  }

  // Avanzar al 4to turno de Licey (Ronda 4)
  career = simulateReentryTurns(career);
  view = reentryDraftView(career);
  assert.equal(view.turn, 'team_licey');
  const liceyProg = view.progress.find(p => p.teamUid === 'team_licey');
  assert.equal(liceyProg.imports, 3);
  assert.equal(liceyProg.natives, 0);

  // Ningún importado debe ser legal para Licey en sus rondas restantes
  const remainingImports = view.availablePool.filter(p => p.condition === 'Importado');
  assert.ok(remainingImports.length > 0);
  assert.ok(remainingImports.every(p => p.legal === false && /importados|cuota/i.test(p.blockedReason)));
  assert.throws(() => makeReentryPick(career, remainingImports[0].playerUid), /cupos/);

  // Verificar UI: contador en vivo, botones bloqueados visibles, 4 controles, tablero de rondas y 4 columnas
  const html = renderReentryDraft(career, esc, { archived: false, canSave: true, logos: {}, filters: {} });
  assert.match(html, /Nativos elegidos:\s*<strong>0\/3<\/strong>\s*\(mínimo 3\)/);
  assert.match(html, /Importados elegidos:\s*<strong>3\/3<\/strong>\s*\(máximo 3\)/);
  assert.match(html, /Máx\. 3 importados/);
  assert.match(html, /Simular 1 Pick/);
  assert.match(html, /Simular Hasta Mi Turno/);
  assert.match(html, /Simular Ronda Completa/);
  assert.match(html, /Simular Draft Completo/);
  assert.match(html, /Rondas y Turnos/);
  assert.match(html, /Selecciones por Franquicia/);

  // Probar Simular Ronda Completa desde ronda 4 -> debe quedar al inicio de ronda 5 (turno de team_licey)
  career = simulateReentryRound(career);
  view = reentryDraftView(career);
  assert.equal(view.round, 5);
  assert.equal(view.picks.length, 16);
  assert.equal(view.turn, 'team_licey');

  // Usuario elige un Nativo en ronda 5 y luego probamos Simular 1 Pick (turno IA #18)
  const nativeChoice = view.choices.find(c => c.condition === 'Nativo');
  assert.ok(nativeChoice);
  career = makeReentryPick(career, nativeChoice.playerUid);
  career = simulateReentryOnePick(career);
  assert.equal(reentryDraftView(career).picks.length, 18);

  // Probar Simular Draft Completo
  career = simulateReentryComplete(career);
  view = reentryDraftView(career);
  assert.equal(view.complete, true);
  assert.equal(view.picks.length, 24);
  assert.ok(view.progress.every(row => row.natives >= 3 && row.imports <= 3));
  assert.deepEqual(reentryDraftIssues(career), []);

  // Verificar integración automática en Round Robin
  const rrCareer = startRoundRobin(career);
  const pickedUid = view.picks.find(p => p.teamUid === 'team_licey').playerUid;
  const rrRoster = teamForRosterDate(rrCareer, rrCareer.teams.team_licey, { gameId: 'round-robin-1' });
  assert.ok(rrRoster.candidatePlayerUids.includes(pickedUid));
});

test('B14.48-3: Draft de Importados de la Serie Final tiene 2 rondas, orden 1° RR → 2° RR, UI completa e integración en Serie Final', () => {
  let career = finishedRoundRobinCareer();
  const qual = roundRobinQualification(career);
  assert.equal(qual.status, 'qualified');
  const [firstRR, secondRR] = qual.finalists;

  career = startFinalImportDraft(career, review);
  let view = finalImportDraftView(career);
  assert.equal(view.rounds, 2);
  assert.equal(view.totalPicks, 4);
  assert.equal(view.turn, firstRR);
  assert.equal(view.schedule.length, 4);
  assert.deepEqual(view.schedule.map(s => s.teamUid), [firstRR, secondRR, firstRR, secondRR]);
  assert.ok(view.choices.length >= 2);
  assert.ok(view.choices.every(c => !qual.finalists.includes(c.sourceTeamUid)));

  const html = renderFinalImportDraft(career, esc, { archived: false, canSave: true, logos: {}, filters: {} });
  assert.match(html, /Draft de Importados · Serie Final/);
  assert.match(html, /Simular 1 Pick/);
  assert.match(html, /Simular Hasta Mi Turno/);
  assert.match(html, /Simular Ronda Completa/);
  assert.match(html, /Simular Draft Completo/);
  assert.match(html, /Rondas y Turnos/);
  assert.match(html, /Importados Disponibles/);
  assert.match(html, /Selecciones por Franquicia/);
  assert.match(html, /Importado/);

  // Pick #1 del usuario (1° RR)
  const picked1 = view.choices[0];
  career = makeFinalImportPick(career, picked1.playerUid);
  view = finalImportDraftView(career);
  assert.equal(view.turn, secondRR);

  // Simular 1 Pick (2° RR) -> completa Ronda 1 y pasa a Ronda 2
  career = simulateFinalImportOnePick(career);
  view = finalImportDraftView(career);
  assert.equal(view.round, 2);
  assert.equal(view.turns.length, 2);
  assert.equal(view.turn, firstRR);

  // Simular Ronda Completa (Ronda 2) -> finaliza el draft (4 turnos)
  career = simulateFinalImportRound(career);
  view = finalImportDraftView(career);
  assert.equal(view.complete, true);
  assert.equal(view.turns.length, 4);
  assert.deepEqual(finalImportDraftIssues(career), []);

  // También validar simulateFinalImportComplete desde el inicio
  let freshFinal = startFinalImportDraft(finishedRoundRobinCareer(), review);
  freshFinal = simulateFinalImportComplete(freshFinal);
  assert.equal(finalImportDraftView(freshFinal).complete, true);
  assert.deepEqual(finalImportDraftIssues(freshFinal), []);

  // Integración automática en roster de Serie Final
  const finalRoster = teamForRosterDate(career, career.teams[firstRR], { gameId: 'serie-final-1' });
  assert.ok(finalRoster.candidatePlayerUids.includes(picked1.playerUid));
});
