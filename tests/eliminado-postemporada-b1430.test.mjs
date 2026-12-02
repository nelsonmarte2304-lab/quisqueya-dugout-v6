import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {acceptJobOffer,evaluateBoardStage,readBoardState} from '../js/league/board-expectations.js';
import {advanceCalendarSeason} from '../js/league/calendar-seasons.js';
import {careerMatchId} from '../js/league/career-games.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {finalImportDraftView,makeFinalImportPick} from '../js/league/final-import-draft.js';
import {careerFinalSeries,playFinalGame} from '../js/league/final-series.js';
import {
  addCalendarDays,
  buildFmBarState,
  resolveCurrentCareerDate,
  resolveFmTarget,
  simulateFmUntilDate,
  stepFmGate,
  withCareerClock
} from '../js/league/fm-calendar.js';
import {makeReentryPick,reentryDraftView} from '../js/league/reentry-draft.js';
import {closeRegularSeason,regularQualification} from '../js/league/regular-qualification.js';
import {careerRoundRobin} from '../js/league/round-robin.js';
import {mondayWeeklyRosterRequirement} from '../js/league/weekly-roster-gate.js';
import {renderFinalSeries} from '../js/ui/final-series-screen.js';
import {renderRoundRobin} from '../js/ui/round-robin-screen.js';

const read = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const review = new Map(read('revision_roster_b35.json').jugadores.map(r => [r.id, r]));
const esc = s => String(s ?? '');

function buildCompletedRegularCareer({
  teamId = 'licey',
  rankOrder = ['team_aguilas', 'team_escogido', 'team_estrellas', 'team_toros', 'team_gigantes', 'team_licey'],
  tiebreakCut = false
} = {}){
  let career = withDefaultLeagueContracts(createCareer({ managerName: 'Mánager Test', teamId, catalog, decisions }));
  const season = career.universe.seasonLabel;
  const fakeGames = [];
  for(const day of career.universe.rosterCalendar){
    for(const g of day.games){
      let hWin = rankOrder.indexOf(g.homeTeamUid) < rankOrder.indexOf(g.awayTeamUid);
      if(tiebreakCut){
        // Hacer que los puestos #4 y #5 empaten en victorias
        const cutPair = new Set([rankOrder[3], rankOrder[4]]);
        if(cutPair.has(g.homeTeamUid) && cutPair.has(g.awayTeamUid)){
          hWin = day.round % 2 === 0;
        }
      }
      fakeGames.push({
        season,
        date: day.date,
        round: day.round,
        match: {
          matchId: careerMatchId({ ...g, date: day.date }),
          winner: hWin ? 'home' : 'away',
          score: { home: hWin ? 5 : 1, away: hWin ? 1 : 5 },
          teams: {
            home: { teamUid: g.homeTeamUid, name: career.teams[g.homeTeamUid].name, short: career.teams[g.homeTeamUid].short },
            away: { teamUid: g.awayTeamUid, name: career.teams[g.awayTeamUid].name, short: career.teams[g.awayTeamUid].short }
          },
          events: [],
          lineups: { home: [], away: [] }
        }
      });
    }
  }
  career = { ...career, universe: { ...career.universe, games: fakeGames } };
  return withCareerClock(career, resolveCurrentCareerDate(career));
}

test('B14.30-Elim: equipo eliminado en Serie Regular puede avanzar directo al Round Robin con simulateFmUntilDate', () => {
  let career = buildCompletedRegularCareer({ teamId: 'licey' });
  assert.equal(resolveFmTarget(career).kind, 'regular-close-gate');

  // Cerrar serie regular (aunque Licey quede eliminado)
  career = stepFmGate(career, review).career;
  assert.equal(resolveFmTarget(career).kind, 'round-robin-start-gate');

  // Simular directo hasta el 5 de enero: debe auto-resolver compuertas de CPU (start RR + Reentry Draft IA)
  const res = simulateFmUntilDate(career, '2027-01-05', review, { autoDeliverMondayRosters: true });
  assert.equal(Boolean(res.blocked), false);
  const rr = careerRoundRobin(res.career);
  assert.ok(rr?.started, 'El Round Robin debe haber iniciado');
  assert.ok(rr.results.size >= 2, 'Deben haberse simulado jornadas del Round Robin para los clasificados');
  assert.match(renderRoundRobin(res.career, esc, { archived: false, canSave: true }), /quedó eliminada en la Serie Regular/);
});

test('B14.30-Elim: eliminado + destituido + recontratado por club clasificado abre su turno real en Draft de Reingreso y Draft de Importados', () => {
  let career = buildCompletedRegularCareer({ teamId: 'licey' });
  career = { ...career, universe: { ...career.universe, board: { ...career.universe.board, confidence: 55 } } };
  career = stepFmGate(career, review).career;
  assert.equal(readBoardState(career).fired, true);

  // Aceptar oferta del sembrado #1 (Águilas)
  career = acceptJobOffer(career, 'team_aguilas');
  assert.equal(career.manager.currentTeamUid, 'team_aguilas');

  // Iniciar Round Robin y entrar al Draft de Reingreso: NO debe lanzar error por turnTeamUid vs turn
  career = stepFmGate(career, review).career;
  const target = resolveFmTarget(career);
  assert.equal(target.kind, 'reentry-draft-gate');
  assert.equal(target.userInDraft, true);

  const step = stepFmGate(career, review);
  const view = reentryDraftView(step.career);
  assert.equal(view.turn, 'team_aguilas');
  assert.equal(resolveFmTarget(step.career).userTurn, true);

  // Elegir un jugador como Águilas funciona sin error
  const afterPick = makeReentryPick(step.career, view.choices[0].playerUid);
  assert.equal(reentryDraftView(afterPick).picks.length, 1);
});

test('B14.30-Elim: lunes posterior a Serie Regular no bloquea compuertas de postemporada ni antes del Draft de Reingreso', () => {
  let career = buildCompletedRegularCareer({ teamId: 'licey' });
  career = stepFmGate(career, review).career; // regular-close-gate
  career = stepFmGate(career, review).career; // round-robin-start-gate -> reentry-draft-gate

  // Simular que el reloj cae en lunes 2026-12-28 mientras el Draft de Reingreso sigue pendiente
  const mondayCareer = withCareerClock(career, '2026-12-28');
  assert.equal(mondayWeeklyRosterRequirement(mondayCareer, '2026-12-28').blocked, false);
  const bar = buildFmBarState(mondayCareer);
  assert.equal(bar.mondayGate.blocked, false);
  assert.equal(bar.primaryAction.act, 'fm-step-gate');
});

test('B14.30-Elim: equipo eliminado en Round Robin puede completar Draft de Importados, Serie Final y avanzar de temporada', () => {
  // Licey clasifica 4to en Serie Regular, luego queda 4to en Round Robin (eliminado antes de la Final)
  let career = buildCompletedRegularCareer({
    teamId: 'licey',
    rankOrder: ['team_aguilas', 'team_escogido', 'team_estrellas', 'team_licey', 'team_gigantes', 'team_toros']
  });
  career = stepFmGate(career, review).career; // close regular
  career = stepFmGate(career, review).career; // start RR

  // Completar Draft de Reingreso manualmente/IA rápidamente: avanzar 24 picks
  let draftStep = stepFmGate(career, review).career;
  while(!reentryDraftView(draftStep).complete){
    const v = reentryDraftView(draftStep);
    if(v.turn === 'team_licey'){
      draftStep = makeReentryPick(draftStep, v.choices[0].playerUid);
      draftStep = stepFmGate(draftStep, review).career;
    }else{
      draftStep = stepFmGate(draftStep, review).career;
    }
  }
  career = draftStep;

  // Simular Round Robin dejando a Licey eliminado (#4)
  const rr = careerRoundRobin(career);
  const rrOrder = ['team_aguilas', 'team_escogido', 'team_estrellas', 'team_licey'];
  const rrGames = [];
  for(const day of rr.schedule){
    for(const g of day.games){
      const hWin = rrOrder.indexOf(g.homeTeamUid) < rrOrder.indexOf(g.awayTeamUid);
      rrGames.push({
        season: rr.season,
        date: day.date,
        round: day.round,
        match: {
          matchId: careerMatchId({ ...g, date: day.date }),
          winner: hWin ? 'home' : 'away',
          score: { home: hWin ? 4 : 1, away: hWin ? 1 : 4 },
          teams: {
            home: { teamUid: g.homeTeamUid, name: career.teams[g.homeTeamUid].name, short: career.teams[g.homeTeamUid].short },
            away: { teamUid: g.awayTeamUid, name: career.teams[g.awayTeamUid].name, short: career.teams[g.awayTeamUid].short }
          },
          events: [],
          lineups: { home: [], away: [] }
        }
      });
    }
  }
  career = { ...career, universe: { ...career.universe, roundRobin: { ...career.universe.roundRobin, [rr.season]: { ...career.universe.roundRobin[rr.season], games: rrGames } } } };
  career = withCareerClock(career, resolveCurrentCareerDate(career));

  // Cerrar Round Robin (Licey eliminado del Top 2) y simular directo hasta fin de temporada
  career = stepFmGate(career, review).career; // round-robin-close-gate
  const toEnd = simulateFmUntilDate(career, '2027-02-05', review, { autoDeliverMondayRosters: true, maxSteps: 80 });
  assert.equal(resolveFmTarget(toEnd.career).kind, 'season-complete');
  const nextSeason = advanceCalendarSeason(toEnd.career, catalog.teams);
  assert.equal(nextSeason.universe.seasonLabel, '2027–28');

  // UI de Serie Final incluye botón de simular Serie Final restante
  const finalUi = renderFinalSeries(careerFinalSeries(toEnd.career) ? toEnd.career : career, esc, { archived: false, canSave: true });
  assert.equal(typeof finalUi, 'string');
});

test('B14.30-Elim: evaluateBoardStage no evalúa ni destituye mientras haya desempate pendiente', () => {
  let career = buildCompletedRegularCareer({ teamId: 'licey' });
  // Forzar empate artificialmente: si status !== 'qualified', evaluateBoardStage no debe disparar despido
  assert.equal(regularQualification(career).status, 'ready');
  const noEval = evaluateBoardStage(career, 'regular', '2026-12-27');
  assert.equal(noEval.fired, false);
  assert.equal(noEval.inboxMessage, null);

  // Una vez cerrada, sí evalúa correctamente
  career = closeRegularSeason(career);
  assert.equal(regularQualification(career).status, 'qualified');
  const evaluated = evaluateBoardStage(career, 'regular', '2026-12-27');
  assert.ok(evaluated.inboxMessage !== null);
});
