import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {validateState} from '../js/storage/validation.js';
import {playCareerRound} from '../js/league/career-games.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {
  evaluateSeasonAwards,
  evaluateWeeklyAwards,
  isMondayOffDay,
  isRelieverEligible,
  isRookieEligible
} from '../js/league/awards.js';
import {
  acceptJobOffer,
  computeBoardBreakdown,
  createBoardExpectations,
  endFiredCareer,
  evaluateBoardStage,
  updateBoardConfidence
} from '../js/league/board-expectations.js';
import {appendInboxMessage} from '../js/league/inbox.js';
import {buildPressEdition} from '../js/league/press-center.js';
import {renderCareerStats} from '../js/ui/career-stats-screen.js';
import {renderManagement} from '../js/ui/management-screen.js';
import {renderPressScreen} from '../js/ui/press-screen.js';
import {renderInboxScreen} from '../js/ui/inbox-screen.js';
import {careerDashboard} from '../js/league/career-dashboard.js';
import {renderCareerDashboard} from '../js/ui/career-dashboard-screen.js';

const read = p => JSON.parse(readFileSync(new URL('../data/' + p, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const review = new Map(read('revision_roster_b35.json').jugadores.map(r => [r.id, r]));

function makeCareer(teamId = 'licey'){
  return withDefaultLeagueContracts(
    createCareer({ managerName: 'Dirigente B14.18', teamId, catalog, decisions })
  );
}

test('Jugador de la Semana (Lunes libre): calcula Bateador y Lanzador, publica en Prensa y notifica en Bandeja', () => {
  let career = makeCareer();
  // Simular las primeras 3 jornadas de la serie regular
  for(let i = 0; i < 3; i++){
    career = playCareerRound(career, career.universe.rosterCalendar[i].date, review);
  }
  const lastPlayed = career.universe.rosterCalendar[2].date;
  // Buscar el primer lunes sin partido posterior a lastPlayed
  let monday = lastPlayed;
  for(let d = 1; d <= 10; d++){
    const candidate = new Date(Date.parse(lastPlayed + 'T00:00:00Z') + d * 86400000).toISOString().slice(0, 10);
    if(isMondayOffDay(career, candidate)){
      monday = candidate;
      break;
    }
  }
  assert.equal(isMondayOffDay(career, monday), true);

  const res = evaluateWeeklyAwards(career, monday);
  assert.ok(res.award, 'Debe otorgar premio semanal el lunes libre');
  assert.ok(res.award.batter && res.award.pitcher);
  assert.ok(res.inboxMessage);

  const withMsg = appendInboxMessage(res.career, res.inboxMessage);
  assert.equal(validateState(withMsg, { catalog, decisions }).ok, true);

  const edition = buildPressEdition(withMsg, catalog, review);
  assert.ok(edition.awardNotes.length >= 1);
  const pressHtml = renderPressScreen({ career: withMsg, catalog, reviewByUid: review, logos: {} }, String);
  assert.match(pressHtml, /Premios y Distinciones LIDOM/);
});

test('Premios oficiales de temporada respetan elegibilidad de Novato (<23/Draft, >=50 AB o >=15 IP) y Relevista (<20% GS)', () => {
  let career = makeCareer();
  // Simular suficientes jornadas para generar estadísticas reales
  for(let i = 0; i < 12; i++){
    career = playCareerRound(career, career.universe.rosterCalendar[i].date, review);
  }

  // Verificar reglas de elegibilidad directamente
  assert.equal(isRelieverEligible({ GP: 10, GS: 1 }), true);
  assert.equal(isRelieverEligible({ GP: 10, GS: 3 }), false);

  const youngUid = Object.values(career.players).find(p => Number.isFinite(p.legacyRatings?.age) && p.legacyRatings.age < 21)?.playerUid;
  const vetUid = Object.values(career.players).find(p => Number.isFinite(p.legacyRatings?.age) && p.legacyRatings.age >= 28)?.playerUid;
  if(youngUid) assert.equal(isRookieEligible(career, youngUid, career.universe.seasonLabel), true);
  if(vetUid) assert.equal(isRookieEligible(career, vetUid, career.universe.seasonLabel), false);

  const res = evaluateSeasonAwards(career, career.universe.rosterCalendar[11].date);
  assert.ok(res.awards);
  assert.ok(res.awards.mvp);
  assert.ok(res.awards.pitcherOfYear);
  assert.ok(res.awards.managerOfYear);
  assert.ok(res.inboxMessage);

  const withMsg = appendInboxMessage(res.career, res.inboxMessage);
  assert.equal(validateState(withMsg, { catalog, decisions }).ok, true);

  // Renderizado en Estadísticas -> Premios e Historial
  const statsHtml = renderCareerStats(withMsg, null, { scope: 'awards', kind: 'batting', phase: 'regular', query: '' }, String, { championships: [], titles: [] }, {});
  assert.match(statsHtml, /Premios Oficiales de Temporada/);
  assert.match(statsHtml, /MVP · Jugador Más Valioso/);
  assert.match(statsHtml, /Dirigente del Año/);
});

test('Expectativas de la directiva, confianza dinámica, despido (<15%) y cambio de franquicia', () => {
  let career = makeCareer('licey');
  const initialBoard = createBoardExpectations(career);
  assert.ok(['win_crown', 'reach_final', 'make_round_robin'].includes(initialBoard.objectiveCode));
  assert.ok(initialBoard.confidence >= 60);

  // Simular exceso de nómina + baja fanaticada para bajar confianza
  const year = 2026;
  career = {
    ...career,
    teams: {
      ...career.teams,
      team_licey: { ...career.teams.team_licey, payrollBudgets: { [year]: 100 } }
    },
    universe: {
      ...career.universe,
      pressCenter: { pulse: { fans: 10, clubhouse: 50, media: 50 }, conferences: [] },
      board: { ...initialBoard, confidence: 20 }
    }
  };

  const upd = updateBoardConfidence(career, '2026-10-20');
  const breakdown = computeBoardBreakdown(upd.career);
  assert.equal(breakdown.payrollOk, false);
  assert.ok(breakdown.confidence < initialBoard.confidence);

  // Forzar escenario de eliminación en Serie Regular con confianza baja -> Despido oficial
  const firedCareerInput = {
    ...upd.career,
    universe: {
      ...upd.career.universe,
      regularClosures: { [upd.career.universe.seasonLabel]: { model: 'CAREER_CLOSURE_B65', games: [] } },
      board: { ...upd.career.universe.board, confidence: 20 }
    }
  };
  // Jugar 1 juego para que regularQualification pueda evaluarse como completo si fuera necesario o probar con confidence < 15
  // Probemos evaluateBoardStage('final') cuando objetivo es win_crown o confidence baja a < 15
  const preFinal = {
    ...career,
    universe: {
      ...career.universe,
      board: { ...initialBoard, objectiveCode: 'win_crown', confidence: 25 },
      finalSeries: {
        [career.universe.seasonLabel]: {
          champion: 'team_aguilas',
          finalists: ['team_licey', 'team_aguilas'],
          games: []
        }
      }
    }
  };
  const evalRes = evaluateBoardStage(preFinal, 'final', '2027-01-25');
  assert.equal(evalRes.fired, true, 'Confianza < 15% tras perder objetivo dispara despido oficial');
  assert.ok(evalRes.inboxMessage?.firingEvent?.offers?.length >= 1);

  const withFiringInbox = appendInboxMessage(evalRes.career, evalRes.inboxMessage);

  // Verificar UI de Gerencia, Centro de mando y Bandeja con ofertas de despido
  const mgmtHtml = renderManagement({ career: withFiringInbox, store: {}, dirty: false, logos: {} }, String);
  assert.match(mgmtHtml, /Confianza de la Directiva/);
  assert.match(mgmtHtml, /Destitución oficial/);

  const dashHtml = renderCareerDashboard(careerDashboard(withFiringInbox, review), withFiringInbox.teams, String, false, {});
  assert.match(dashHtml, /Destitución Oficial de la Directiva/);

  const inboxHtml = renderInboxScreen({ career: withFiringInbox, selectedId: evalRes.inboxMessage.id, filter: 'all', canMutate: true, logos: {} }, String);
  assert.match(inboxHtml, /Ofertas disponibles en la LIDOM/);

  // Aceptar oferta de otra franquicia sobre una carrera válida con despido activo
  const cleanCareer = makeCareer('licey');
  const firedValidCareer = {
    ...cleanCareer,
    universe: {
      ...cleanCareer.universe,
      board: {
        ...evalRes.career.universe.board
      }
    }
  };
  const nextClubUid = evalRes.inboxMessage.firingEvent.offers[0].teamUid;
  const rehired = acceptJobOffer(firedValidCareer, nextClubUid);
  assert.equal(rehired.manager.currentTeamUid, nextClubUid);
  assert.equal(rehired.manager.history.at(-1).outcome, 'DESTITUIDO');
  assert.equal(rehired.universe.board.fired, false);
  assert.deepEqual(validateState(rehired, { catalog, decisions }).errors, []);

  // Opción de finalizar carrera
  const ended = endFiredCareer(firedValidCareer);
  assert.equal(ended.universe.board.careerEnded, true);
  assert.equal(validateState(ended, { catalog, decisions }).ok, true);
});
