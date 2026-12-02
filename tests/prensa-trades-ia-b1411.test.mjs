import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {
  aiTradesThisSeason,
  canRunAiTrades,
  findAiTradeCandidates,
  runAiTradeStep
} from '../js/league/ai-trades.js';
import {
  buildPressConferenceQuestions,
  buildPressEdition,
  readPressState,
  submitPressConference
} from '../js/league/press-center.js';
import {
  advanceFmDay,
  buildFmBarState,
  buildFmMonthGrid,
  resolveCurrentCareerDate,
  simulateFmToday,
  stepFmGate
} from '../js/league/fm-calendar.js';
import {careerSeasonResults,playCareerRound} from '../js/league/career-games.js';
import {closeRegularSeason} from '../js/league/regular-qualification.js';
import {encodeCareerExport,forkImportedCareer,inspectImport} from '../js/storage/migrations.js';
import {validateState} from '../js/storage/validation.js';
import {createUid} from '../js/core/identities.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {confirmWeeklyRosterDelivery} from '../js/league/weekly-roster-gate.js';
import {renderPressRoomScreen,renderPressScreen} from '../js/ui/press-screen.js';
import {renderFmCalendarBar,renderFmMonthCalendar} from '../js/ui/fm-calendar-bar.js';
import {renderSchedule} from '../js/ui/schedule-screen.js';
import {renderMarket} from '../js/ui/market-screen.js';

const read = file => JSON.parse(readFileSync(new URL('../data/' + file, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const review = new Map(read('revision_roster_b35.json').jugadores.map(row => [row.id, row]));
const esc = s => String(s ?? '');

test('B14.11 el calendario avanza día por día estilo Football Manager respetando descansos y orden estricto', () => {
  let career = createCareer({ managerName: 'Mánager FM', teamId: 'licey', catalog, decisions });

  // Empieza en el lunes previo al martes inaugural (2026-10-19)
  assert.equal(resolveCurrentCareerDate(career), '2026-10-19');
  const eveBar = buildFmBarState(career);
  assert.equal(eveBar.mondayGate.blocked, true);
  assert.equal(eveBar.strip.length, 7);

  // Entregar roster semanal del lunes para desbloquear el avance al martes
  career = completeCareerRosters(career, { date: '2026-10-20', reviewByUid: review }).career;
  career = confirmWeeklyRosterDelivery(career, '2026-10-19');
  assert.equal(buildFmBarState(career).primaryAction.act, 'fm-continue');

  // Continuar 1 día lleva al martes inaugural 2026-10-20 (Jornada 1) y se detiene para jugar el partido
  career = advanceFmDay(career).career;
  assert.equal(resolveCurrentCareerDate(career), '2026-10-20');
  const matchBar = buildFmBarState(career);
  assert.equal(matchBar.onTargetDate, true);
  assert.equal(matchBar.primaryAction.act, 'fm-play-live');
  assert.equal(matchBar.secondaryAction.act, 'fm-sim-today');

  // Intentar avanzar con advanceFmDay en día de partido NO salta el partido
  assert.equal(resolveCurrentCareerDate(advanceFmDay(career).career), '2026-10-20');

  // En modo cronológico estricto, consultar una jornada futura bloquea jugarla fuera de orden
  const futureDate = career.universe.rosterCalendar[5].date;
  const strictHtml = renderSchedule(catalog.teams, career.manager.currentTeamUid, esc, {
    career,
    careerTeamUid: career.manager.currentTeamUid,
    calendar: career.universe.rosterCalendar,
    careerTeam: career.teams[career.manager.currentTeamUid],
    players: career.players,
    canPlayRound: true,
    strictChronology: true,
    currentDate: resolveCurrentCareerDate(career),
    selectedRoundDate: futureDate
  });
  assert.match(strictHtml, /En espera · Juega primero la Jornada 1/);
  assert.equal((strictHtml.match(/data-act="career-game-open"/g) ?? []).length, 1, 'Solo la Jornada 1 activa muestra botón Abrir partido en la tabla');

  // Simular el día martes 2026-10-20 completa los 3 juegos de la liga y pasa al miércoles 2026-10-21
  career = simulateFmToday(career, review).career;
  assert.equal(careerSeasonResults(career).size, 3);
  assert.equal(resolveCurrentCareerDate(career), '2026-10-21');

  // Simular el miércoles 2026-10-21 (Jornada 2) lleva al jueves libre 2026-10-22 (día sin juegos en RD)
  career = simulateFmToday(career, review).career;
  assert.equal(careerSeasonResults(career).size, 6);
  assert.equal(resolveCurrentCareerDate(career), '2026-10-22');
  const thursdayBar = buildFmBarState(career);
  assert.equal(thursdayBar.onTargetDate, false);
  assert.equal(thursdayBar.primaryAction.act, 'fm-continue');
  assert.match(renderFmCalendarBar({ career, canMutate: true, logos: {} }, esc), /Continuar ▶/);

  // Continuar desde el jueves libre avanza al viernes 2026-10-23 (Jornada 3)
  career = advanceFmDay(career).career;
  assert.equal(resolveCurrentCareerDate(career), '2026-10-23');
  assert.equal(buildFmBarState(career).onTargetDate, true);

  // La vista mensual renderiza la cuadrícula con HOY marcado y valida el estado completo
  const monthGrid = buildFmMonthGrid(career, '2026-10');
  assert.equal(monthGrid.activeMonth, '2026-10');
  assert.ok(monthGrid.cells.some(c => c && c.isToday && c.date === '2026-10-23'));
  assert.match(renderFmMonthCalendar(career, '2026-10', {}, esc), /Agenda Cronológica Estilo Mánager/);
  assert.deepEqual(validateState(JSON.parse(encodeCareerExport(career)), { catalog, decisions }).errors, []);
});

test('B14.11 la IA genera candidatos válidos y ejecuta trades autónomos entre clubes rivales pasando validación', () => {
  let career = createCareer({ managerName: 'Dirigente B14.11', teamId: 'licey', catalog, decisions });
  const ownUid = career.manager.currentTeamUid;
  const ownBefore = [...career.teams[ownUid].candidatePlayerUids];

  assert.equal(canRunAiTrades(career), true);
  const candidates = findAiTradeCandidates(career, { limit: 10 });
  assert.ok(candidates.length >= 3);
  for(const c of candidates){
    assert.notEqual(c.teamUid, ownUid);
    assert.notEqual(c.rivalUid, ownUid);
    assert.notEqual(c.teamUid, c.rivalUid);
  }

  const forced = runAiTradeStep(career, { force: true });
  assert.equal(forced.executed.length, 1);
  career = forced.career;
  assert.equal(aiTradesThisSeason(career).length, 1);
  assert.deepEqual(career.teams[ownUid].candidatePlayerUids, ownBefore);
  assert.deepEqual(validateState(JSON.parse(encodeCareerExport(career)), { catalog, decisions }).errors, []);

  for(let r = 0; r < 11; r++){
    const date = career.universe.rosterCalendar[r].date;
    career = playCareerRound(career, date, review);
    career = runAiTradeStep(career).career;
  }
  assert.ok(aiTradesThisSeason(career).length >= 2);
  const serialized = JSON.parse(encodeCareerExport(career));
  assert.equal(inspectImport(serialized).canImport, true);
  const imported = forkImportedCareer(serialized, createUid);
  assert.deepEqual(validateState(imported, { catalog, decisions }).errors, []);

  const marketHtml = renderMarket({ career, marketFilters: {}, rosterDirty: false, careerSaving: false, store: {}, logos: {} }, esc);
  assert.match(marketHtml, /Movimientos entre otras franquicias \(IA\)/);
});

test('B14.11 Sitio de Prensa, Rueda de Prensa y compuertas de postemporada funcionan e integran el guardado', () => {
  const previewHtml = renderPressScreen({ career: null, catalog, reviewByUid: review, logos: {} }, esc);
  assert.match(previewHtml, /Central de Prensa Quisqueya/);

  let career = createCareer({ managerName: 'Mánager Conferencia', teamId: 'escogido', catalog, decisions });
  career = runAiTradeStep(career, { force: true }).career;

  const edition = buildPressEdition(career, catalog, review);
  assert.equal(edition.windowOpen, true);
  assert.ok(edition.aiRumors.length > 0);
  assert.ok(edition.clubRumors.length > 0);
  assert.equal(edition.transactions.length, 1);

  const questions = buildPressConferenceQuestions(career, 'mercado', review);
  assert.equal(questions.length, 3);
  const initialPulse = readPressState(career).pulse;
  const conf = submitPressConference(career, {
    topic: 'mercado',
    answers: { q1: 'fanbase', q2: 'open-market', q3: 'bullpen-trust' },
    reviewByUid: review
  });
  career = conf.career;
  assert.ok(readPressState(career).pulse.fans > initialPulse.fans);
  assert.deepEqual(validateState(JSON.parse(encodeCareerExport(career)), { catalog, decisions }).errors, []);
  assert.match(renderPressRoomScreen({ career, reviewByUid: review, topic: 'mercado', canMutate: true, logos: {} }, esc), /Historial de Ruedas de Prensa/);

  // Al completar los 150 juegos regulares con 4 clasificados directos, el reloj ofrece cerrar y abrir Round Robin en orden
  const clubOrder = Object.keys(career.teams);
  for(const day of career.universe.rosterCalendar){
    for(const game of day.games){
      const homeRank = clubOrder.indexOf(game.homeTeamUid);
      const awayRank = clubOrder.indexOf(game.awayTeamUid);
      const winner = homeRank < awayRank ? 'home' : 'away';
      career.universe.games.push({
        match: {
          winner,
          score: winner === 'home' ? { home: 5, away: 2 } : { home: 2, away: 5 },
          matchId: `lab-career-${day.date}-${game.awayTeamUid}-${game.homeTeamUid}`,
          events: [],
          teams: { home: career.teams[game.homeTeamUid], away: career.teams[game.awayTeamUid] }
        },
        date: day.date,
        season: career.universe.seasonLabel
      });
    }
  }
  assert.equal(buildFmBarState(career).primaryAction.act, 'fm-step-gate');
  const gate1 = stepFmGate(career, review);
  career = gate1.career;
  assert.equal(canRunAiTrades(career), false);
  const gate2 = stepFmGate(career, review);
  assert.ok(gate2.career.universe.roundRobin?.[career.universe.seasonLabel]);
});
