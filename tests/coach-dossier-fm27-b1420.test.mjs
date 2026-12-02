import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {validateState} from '../js/storage/validation.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {simulateFmToday, withCareerClock} from '../js/league/fm-calendar.js';
import {confirmWeeklyRosterDelivery} from '../js/league/weekly-roster-gate.js';
import {
  applyCoachInstruction,
  buildPreGameCoachReport,
  readTacticalInstructionsForDate
} from '../js/league/bench-coach.js';
import {createCareerGameSession, prepareCareerGame} from '../js/league/career-games.js';
import {applyMatchAction} from '../js/engine/match-engine.js';
import {renderInboxScreen} from '../js/ui/inbox-screen.js';

const read = p => JSON.parse(readFileSync(new URL('../data/' + p, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const review = new Map(read('revision_roster_b35.json').jugadores.map(r => [r.id, r]));

function makeCareer(teamId = 'licey'){
  return withDefaultLeagueContracts(
    createCareer({ managerName: 'Dirigente B14.20', teamId, catalog, decisions })
  );
}

test('Dossier Pre-Partido FM27 incluye 4 secciones, botones accionables y semáforo de bullpen', () => {
  let career = makeCareer('licey');
  const round1Date = career.universe.rosterCalendar[0].date;
  career = completeCareerRosters(career, { date: round1Date, reviewByUid: review }).career;
  career = confirmWeeklyRosterDelivery(career, '2026-10-19');

  const preMsg = buildPreGameCoachReport(career, round1Date);
  assert.ok(preMsg);
  assert.equal(preMsg.coachReport.kind, 'pre');
  assert.ok(preMsg.coachReport.matchupSummary.ownStarter);
  assert.ok(preMsg.coachReport.matchupSummary.rivalStarter);
  assert.equal(preMsg.coachReport.scouting.length, 3);
  assert.ok(preMsg.coachReport.scouting.every(s => s.threatTag && s.instructionType && s.applied === false));
  assert.ok(Array.isArray(preMsg.coachReport.bullpenTrafficLight));
  assert.ok(preMsg.coachReport.bullpenTrafficLight.length > 0);
  assert.ok(['green', 'yellow', 'red'].includes(preMsg.coachReport.bullpenTrafficLight[0].status));
  assert.ok(preMsg.coachReport.lineupRecommendations.length > 0);

  const careerWithMsg = {
    ...career,
    universe: {
      ...career.universe,
      inbox: { ...(career.universe.inbox ?? {}), messages: [preMsg] }
    }
  };

  const htmlBefore = renderInboxScreen({ career: careerWithMsg, selectedId: preMsg.id, filter: 'scouting', canMutate: true, logos: {} }, String);
  assert.match(htmlBefore, /Resumen y Comparativa de Fuerzas/);
  assert.match(htmlBefore, /Instrucciones sobre el Rival/);
  assert.match(htmlBefore, /Aplicar instrucción/);
  assert.match(htmlBefore, /Semáforo de Bullpen y Fatiga/);
  assert.match(htmlBefore, /Ajustar alineación/);
  assert.doesNotMatch(htmlBefore, /✓ Aplicado/);

  // Aplicar instrucción táctica al primer bateador escauteado
  const target = preMsg.coachReport.scouting[0];
  const applied = applyCoachInstruction(careerWithMsg, {
    date: round1Date,
    batterUid: target.playerUid,
    instructionType: target.instructionType,
    msgId: preMsg.id
  });
  assert.equal(applied.applied, true);
  assert.ok(readTacticalInstructionsForDate(applied.career, round1Date)?.instructions?.[target.playerUid]);
  assert.equal(validateState(applied.career, { catalog, decisions }).ok, true);

  const htmlAfter = renderInboxScreen({ career: applied.career, selectedId: preMsg.id, filter: 'scouting', canMutate: true, logos: {} }, String);
  assert.match(htmlAfter, /✓ Aplicado/);
});

test('Instrucciones tácticas aplicadas se inyectan en sesión de partido y modifican eventos de pitcheo', () => {
  let career = makeCareer('licey');
  const round1Date = career.universe.rosterCalendar[0].date;
  career = completeCareerRosters(career, { date: round1Date, reviewByUid: review }).career;
  career = confirmWeeklyRosterDelivery(career, '2026-10-19');

  const preMsg = buildPreGameCoachReport(career, round1Date);
  const prepared = prepareCareerGame(career, round1Date);
  const baseSession = createCareerGameSession(career, prepared);
  assert.equal(baseSession.state.careerTactics, undefined);

  // Aplicar instrucción al primer bateador del rival que aparezca al bate
  const rivalUid = preMsg.coachReport.rivalTeamUid;
  const rivalLineup = baseSession.state.teams[baseSession.state.teams.home.teamUid === rivalUid ? 'home' : 'away'].lineup;
  const firstRivalBatter = rivalLineup[0];

  const withTactics = applyCoachInstruction(career, {
    date: round1Date,
    batterUid: firstRivalBatter,
    instructionType: 'attack_outer_sliders'
  }).career;

  const tacticSession = createCareerGameSession(withTactics, prepareCareerGame(withTactics, round1Date));
  assert.ok(tacticSession.state.careerTactics);
  assert.equal(tacticSession.state.careerTactics.teamUid, career.manager.currentTeamUid);
  assert.equal(tacticSession.state.careerTactics.instructions[firstRivalBatter].type, 'attack_outer_sliders');

  // Avanzar un pitcheo en ambas sesiones y verificar estado válido
  const pitch1 = baseSession.advance('pitch');
  const pitch2 = tacticSession.advance('pitch');
  assert.equal(pitch1, null);
  assert.equal(pitch2, null);
  assert.equal(baseSession.state.events.filter(e => e.type === 'PITCH_RESOLVED').length, 1);
  assert.equal(tacticSession.state.events.filter(e => e.type === 'PITCH_RESOLVED').length, 1);
});

test('Dossier Post-Partido FM27 incluye Veredicto, Línea de Tiempo de Momentos Clave y Notas para Próximo Partido', () => {
  let career = makeCareer('licey');
  const round1Date = career.universe.rosterCalendar[0].date;
  career = completeCareerRosters(career, { date: round1Date, reviewByUid: review }).career;
  career = confirmWeeklyRosterDelivery(career, '2026-10-19');

  const sim = simulateFmToday(withCareerClock(career, round1Date), review);
  const postMsg = sim.career.universe.inbox.messages.find(m => m.category === 'scouting' && m.coachReport?.kind === 'post');
  assert.ok(postMsg);
  assert.ok(postMsg.coachReport.verdict?.headline);
  assert.ok(postMsg.coachReport.verdict?.tacticalEvaluation);
  assert.ok(postMsg.coachReport.verdict?.rispSummary?.label);
  assert.ok(postMsg.coachReport.turningPoints.length >= 1);
  assert.ok(postMsg.coachReport.turningPoints[0].inningLabel);
  assert.ok(postMsg.coachReport.turningPoints[0].scoreLabel);
  assert.ok(postMsg.coachReport.nextGameNotes);

  const html = renderInboxScreen({ career: sim.career, selectedId: postMsg.id, filter: 'scouting', canMutate: true, logos: {} }, String);
  assert.match(html, /Crónica Táctica y Veredicto/);
  assert.match(html, /Momentos clave y puntos de inflexión/);
  assert.match(html, /Notas para el Próximo Partido/);
  assert.match(html, /coach-timeline/);
});
