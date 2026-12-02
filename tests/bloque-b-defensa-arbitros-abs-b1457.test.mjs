import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCareer } from '../js/core/game-state.js';
import { completeCareerRosters } from '../js/league/automatic-rosters.js';
import { createCareerGameSession, prepareCareerGame, recordCareerGame } from '../js/league/career-games.js';
import { withDefaultLeagueContracts } from '../js/league/default-contracts.js';
import { autoFillUnifiedLineup } from '../js/league/lineup-manager.js';
import { buildMatchdayPreview } from '../js/league/matchday-preview.js';
import {
  ALL_LIDOM_UMPIRES,
  LIDOM_BASE_UMPIRES,
  LIDOM_HOME_UMPIRES,
  umpireCrewForDay,
  umpireCrewForMatch,
  umpireZoneAdjustment
} from '../js/league/umpires.js';
import {
  applyFormationToDefenderHome,
  DEFENSIVE_FORMATIONS,
  defensiveFormationModifiers,
  VALID_DEFENSIVE_FORMATIONS
} from '../js/engine/defensive-positioning.js';
import { evaluateBorderlinePitch } from '../js/engine/abs-challenge.js';
import { simulateDemoPitch } from '../js/engine/pitch-model.js';
import { simulateDemoContact } from '../js/engine/contact-model.js';
import { applyMatchAction, validateMatch } from '../js/engine/match-engine.js';
import { buildBoxScore } from '../js/scoring/box-score.js';
import { validateState } from '../js/storage/validation.js';
import { renderMatchdayPreview } from '../js/ui/matchday-preview-screen.js';
import { renderCareerLive } from '../js/ui/career-live-screen.js';
import { buildSettledRadarState, DEFENDER_HOME } from '../js/ui/career-live-radar.js';

const read = path => JSON.parse(readFileSync(new URL('../data/' + path, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const arbitrosJson = read('arbitros-lidom.json');
const review = new Map(read('revision_roster_b35.json').jugadores.map(r => [r.id, r]));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function setupSession() {
  let career = withDefaultLeagueContracts(createCareer({ managerName: 'Bloque B', teamId: 'licey', catalog, decisions }));
  const round = career.universe.rosterCalendar.find(d => d.games.some(g => g.homeTeamUid === 'team_licey' || g.awayTeamUid === 'team_licey'));
  career = completeCareerRosters(career, { date: round.date, reviewByUid: review }).career;
  career = autoFillUnifiedLineup(career, round.date);
  const prepared = prepareCareerGame(career, round.date, review);
  const session = createCareerGameSession(career, prepared);
  return { career, round, prepared, session };
}

test('B14.57-1: Catálogo arbitral LIDOM asigna cuartetas únicas por jornada, aplica tendencia de zona y renderiza en Previa y PBP', () => {
  const expectedHomeNames = [
    'Josmar Soto', 'Felix Neon', 'Yunior Torres', 'Hansel Correa',
    'Rodolfo Garcia', 'Ricardo Capois', 'Airton Quintero', 'Marco Florimon',
    'Edward Pinales', 'Mariano Vizcaino', 'Natanael Rodriguez Garcia', 'Felix Tejada'
  ];
  const expectedBaseNames = [
    'Lewin Pichardo', 'Luis De Los Santos', 'Paul Batista', 'Domingo Paulino',
    'Osvaldo Martinez', 'Carlos Andujar', 'Brian Monero', 'Jose Valerio',
    'Albert Ureña', 'Miguel Jackson'
  ];

  assert.deepEqual(arbitrosJson.homeUmpires.map(u => u.name), expectedHomeNames);
  assert.deepEqual(arbitrosJson.baseUmpires.map(u => u.name), expectedBaseNames);
  assert.deepEqual(LIDOM_HOME_UMPIRES.map(u => u.name), expectedHomeNames);
  assert.deepEqual(LIDOM_BASE_UMPIRES.map(u => u.name), expectedBaseNames);
  assert.equal(ALL_LIDOM_UMPIRES.length, 22);

  const { career, round, prepared, session } = setupSession();
  const dayCrews = umpireCrewForDay(round.date, round.games, career.universe.seasonLabel);
  assert.equal(dayCrews.length, round.games.length);

  const dayOfficialIds = new Set();
  for (const crew of dayCrews) {
    const crewIds = [crew.Home.id, crew['1B'].id, crew['2B'].id, crew['3B'].id];
    assert.equal(new Set(crewIds).size, 4, 'No puede haber árbitros repetidos en la misma cuarteta');
    for (const id of crewIds) {
      assert.ok(!dayOfficialIds.has(id), `Árbitro duplicado en la misma jornada: ${id}`);
      dayOfficialIds.add(id);
    }
  }

  // Tendencias de zona alteran realmente locationProbability en simulateDemoPitch
  const strictUmp = LIDOM_HOME_UMPIRES.find(u => u.name === 'Josmar Soto');
  const wideUmp = LIDOM_HOME_UMPIRES.find(u => u.name === 'Rodolfo Garcia');
  const twoStrikeUmp = LIDOM_HOME_UMPIRES.find(u => u.name === 'Mariano Vizcaino');
  const breakingStrictUmp = LIDOM_HOME_UMPIRES.find(u => u.name === 'Edward Pinales');

  const strictAdj = umpireZoneAdjustment(strictUmp, { target: 'EDGE', count: { balls: 1, strikes: 1 }, pitchType: 'FF' });
  const wideAdj = umpireZoneAdjustment(wideUmp, { target: 'EDGE', count: { balls: 1, strikes: 1 }, pitchType: 'FF' });
  const twoStrikeAdj = umpireZoneAdjustment(twoStrikeUmp, { target: 'EDGE', count: { balls: 0, strikes: 2 }, pitchType: 'FF' });
  const breakingAdj = umpireZoneAdjustment(breakingStrictUmp, { target: 'EDGE', count: { balls: 1, strikes: 1 }, pitchType: 'SLIDER' });

  assert.ok(strictAdj.zoneShift < 0);
  assert.ok(wideAdj.zoneShift > 0);
  assert.ok(twoStrikeAdj.zoneShift > 0.02);
  assert.ok(breakingAdj.zoneShift < -0.02);

  const pitchStrict = simulateDemoPitch({
    rngState: 987654, count: { balls: 1, strikes: 1 }, pitchingSide: 'home', battingSide: 'away',
    target: 'EDGE', umpireEffect: strictAdj
  });
  const pitchWide = simulateDemoPitch({
    rngState: 987654, count: { balls: 1, strikes: 1 }, pitchingSide: 'home', battingSide: 'away',
    target: 'EDGE', umpireEffect: wideAdj
  });
  assert.ok(pitchWide.pitch.locationProbability > pitchStrict.pitch.locationProbability);

  // Renderizado en Previa del Partido y HUD del Play by Play
  const preview = buildMatchdayPreview(career, { fixture: prepared.fixture, reviewByUid: review });
  assert.ok(preview.umpireCrew?.Home?.name);
  const previewHtml = renderMatchdayPreview({ preview, career }, esc);
  assert.match(previewHtml, /Cuerpo Arbitral Oficial LIDOM/);
  assert.ok(previewHtml.includes(preview.umpireCrew.Home.name));
  assert.ok(previewHtml.includes(preview.umpireCrew.Home.tendencyLabel));
  assert.ok(previewHtml.includes(preview.umpireCrew['1B'].name));

  const liveHtml = renderCareerLive({
    fixture: prepared.fixture, session, teamUid: 'team_licey', career,
    choices: { pitchType: 'AUTO', target: 'EDGE', approach: 'NORMAL' }
  }, esc);
  assert.match(liveHtml, /Cuarteta arbitral LIDOM/);
  assert.ok(liveHtml.includes(session.umpireCrew.Home.name));
  assert.ok(liveHtml.includes(session.umpireCrew.Home.tendencyLabel));
  assert.equal((liveHtml.match(/data-position=/g) ?? []).length, 9);
});

test('B14.57-2: Las 4 formaciones defensivas modifican probabilidades de jugada y posiciones en PlayCast 2D', () => {
  assert.deepEqual(VALID_DEFENSIVE_FORMATIONS, ['NORMAL', 'INFIELD_IN', 'DOUBLE_PLAY', 'GUARD_LINES']);

  // 1) Posiciones visuales en PlayCast 2D y permanencia estricta dentro del territorio fair
  const baseHome = applyFormationToDefenderHome(DEFENDER_HOME, 'NORMAL');
  const inHome = applyFormationToDefenderHome(DEFENDER_HOME, 'INFIELD_IN');
  const dpHome = applyFormationToDefenderHome(DEFENDER_HOME, 'DOUBLE_PLAY');
  const linesHome = applyFormationToDefenderHome(DEFENDER_HOME, 'GUARD_LINES');

  assert.ok(inHome.SS.y > baseHome.SS.y && inHome['2B'].y > baseHome['2B'].y, 'Infield Adentro acerca a los infielders al home');
  assert.ok(dpHome.SS.x > baseHome.SS.x && dpHome['2B'].x < baseHome['2B'].x, 'Doble Play cierra a SS y 2B hacia 2da base');
  for (const formation of VALID_DEFENSIVE_FORMATIONS) {
    const pos = applyFormationToDefenderHome(DEFENDER_HOME, formation);
    for (const role of ['1B', '3B', 'LF', 'RF']) {
      const distFromCenter = Math.abs(pos[role].x - 400);
      const maxFairRun = 526 - pos[role].y;
      assert.ok(distFromCenter < maxFairRun, `${formation} debe mantener a ${role} dentro del terreno fair (${pos[role].x}, ${pos[role].y})`);
    }
  }
  assert.ok(linesHome.LF.x < baseHome.LF.x && linesHome.RF.x > baseHome.RF.x, 'Cuidar las Líneas acerca a LF/RF a las rayas dentro del terreno');

  // 2) Modificadores de probabilidad independientes para IF y OF
  const softIn = defensiveFormationModifiers({ infield: 'INFIELD_IN', outfield: 'NORMAL' }, { bases: { third: { playerUid: 'r3' } }, outs: 0, trajectory: 'GROUND', exitVelocityMph: 80 });
  const hardIn = defensiveFormationModifiers({ infield: 'INFIELD_IN', outfield: 'NORMAL' }, { bases: { third: { playerUid: 'r3' } }, outs: 0, trajectory: 'GROUND', exitVelocityMph: 102 });
  assert.ok(softIn.groundFieldingShift > 0 && softIn.cutAtHomeEligible === true);
  assert.ok(hardIn.groundFieldingShift < 0);
  assert.equal(softIn.cornerDoubleReduction, 0, 'Cambiar solo el IF no debe alterar modificadores del OF');

  const dpMod = defensiveFormationModifiers({ infield: 'DOUBLE_PLAY', outfield: 'NORMAL' }, { bases: { first: { playerUid: 'r1' } }, outs: 0, trajectory: 'GROUND' });
  assert.ok(dpMod.dpShift > 0.1);

  const lineOfMod = defensiveFormationModifiers({ infield: 'NORMAL', outfield: 'GUARD_LINES' }, { trajectory: 'LINE', sector: 'LEFT' });
  assert.ok(lineOfMod.lineFieldingShift > 0 && lineOfMod.cornerDoubleReduction > 0);
  assert.equal(lineOfMod.groundFieldingShift, 0, 'Cambiar solo el OF no debe alterar modificadores del IF');

  // Verificar efecto real en simulateDemoContact sobre una muestra determinista
  let dpNormal = 0;
  let dpShift = 0;
  for (let i = 1; i <= 250; i++) {
    const seed = Math.imul(i, 1640531527) >>> 0;
    const cNormal = simulateDemoContact({
      rngState: seed, bases: { first: { playerUid: 'r1' }, second: null, third: null },
      outs: 0, fieldingSide: 'home', battingSide: 'away', defensiveFormation: { infield: 'NORMAL', outfield: 'NORMAL' }
    });
    const cDp = simulateDemoContact({
      rngState: seed, bases: { first: { playerUid: 'r1' }, second: null, third: null },
      outs: 0, fieldingSide: 'home', battingSide: 'away', defensiveFormation: { infield: 'DOUBLE_PLAY', outfield: 'NORMAL' }
    });
    if (cNormal.outcome === 'DOUBLE_PLAY') dpNormal++;
    if (cDp.outcome === 'DOUBLE_PLAY') dpShift++;
  }
  assert.ok(dpShift > dpNormal, `DOUBLE_PLAY debe producir más doble matanzas (${dpShift} vs ${dpNormal})`);

  // 3) Sesión y UI: control separado de IF y OF
  const { career, prepared, session } = setupSession();
  const manual = { manageOwnBullpen: false, manageOwnSteals: false };
  session.advance('pitch', manual);
  while (session.state.teams[session.state.half === 'TOP' ? 'home' : 'away'].teamUid !== 'team_licey') {
    session.advance('half', manual);
  }
  session.decide('defensive-formation', 'infield:INFIELD_IN');
  session.decide('defensive-formation', 'outfield:GUARD_LINES');
  assert.deepEqual(session.defensiveFormation, { infield: 'INFIELD_IN', outfield: 'GUARD_LINES' });

  const settled = buildSettledRadarState(session.state, uid => career.players[uid]?.name ?? uid, {
    stadiumId: 'quisqueya',
    defensiveFormation: session.defensiveFormation
  });
  assert.deepEqual(settled.defensiveFormation, { infield: 'INFIELD_IN', outfield: 'GUARD_LINES' });
  const ss = settled.defenders.find(d => d.role === 'SS');
  const lf = settled.defenders.find(d => d.role === 'LF');
  assert.ok(ss.homePos.y > DEFENDER_HOME.SS.y, 'Infield Adentro mueve al SS hacia adelante');
  assert.ok(lf.homePos.x < DEFENDER_HOME.LF.x, 'Cuidar Líneas en OF mueve a LF hacia la raya');

  const liveHtml = renderCareerLive({
    fixture: prepared.fixture, session, teamUid: 'team_licey', career,
    choices: { pitchType: 'AUTO', target: 'EDGE', approach: 'NORMAL' }
  }, esc);
  assert.equal((liveHtml.match(/data-position=/g) ?? []).length, 9);
  assert.match(liveHtml, /data-formation-unit="infield"/);
  assert.match(liveHtml, /data-formation-unit="outfield"/);
  assert.match(liveHtml, /data-id="infield:INFIELD_IN"/);
  assert.match(liveHtml, /data-id="outfield:GUARD_LINES"/);
  assert.match(liveHtml, /data-defensive-formation="INFIELD_IN\/GUARD_LINES"/);
  assert.doesNotMatch(liveHtml, /live-abs-challenge/, 'El Reto ABS es automático por los jugadores, sin botón manual');
});

test('B14.57-3: Reto ABS en pitcheos marginales dispara animación, revierte ponche/boleto y administra retos', () => {
  const { career, prepared, session } = setupSession();
  const manual = { manageOwnBullpen: false, manageOwnSteals: false };
  session.advance('pitch', manual);

  // Buscar un lanzamiento marginal que se revierta al pedir Reto ABS en un ponche cantado (0-2 -> Bola 1-2)
  const baseState = structuredClone(session.state);
  const battingSide = baseState.half === 'TOP' ? 'away' : 'home';
  const fieldingSide = battingSide === 'away' ? 'home' : 'away';
  const strictUmp = LIDOM_HOME_UMPIRES.find(u => u.name === 'Rodolfo Garcia');
  baseState.umpireCrew = { ...baseState.umpireCrew, Home: strictUmp };
  baseState.absChallenges = { home: 2, away: 2 };

  let strikeoutRevertState = null;
  let walkOverturnState = null;

  for (let i = 1; i < 400 && (!strikeoutRevertState || !walkOverturnState); i++) {
    const seed = Math.imul(i, 2654435761) >>> 0;

    if (!strikeoutRevertState) {
      const candidateSO = { ...structuredClone(baseState), rngState: seed, count: { balls: 0, strikes: 2 } };
      const simOnly = applyMatchAction(structuredClone(candidateSO), {
        type: 'SIMULATE_PITCH', pitchType: 'AUTO', target: 'EDGE', approach: 'PATIENT', skipAutoAbs: true
      });
      const pitchEv = simOnly.events.at(-3)?.type === 'PITCH_RESOLVED' ? simOnly.events.at(-3) : simOnly.events.findLast(e => e.type === 'PITCH_RESOLVED');
      if (pitchEv?.outcome === 'CALLED_STRIKE') {
        const evalRes = evaluateBorderlinePitch(pitchEv.pitch, 'CALLED_STRIKE', strictUmp);
        if (evalRes.borderline && evalRes.overturned) {
          strikeoutRevertState = candidateSO;
        }
      }
    }

    if (!walkOverturnState) {
      const candidateBB = { ...structuredClone(baseState), rngState: seed, count: { balls: 3, strikes: 0 } };
      const simOnly = applyMatchAction(structuredClone(candidateBB), {
        type: 'SIMULATE_PITCH', pitchType: 'AUTO', target: 'EDGE', approach: 'PATIENT', skipAutoAbs: true
      });
      const pitchEv = simOnly.events.findLast(e => e.type === 'PITCH_RESOLVED');
      if (pitchEv?.outcome === 'BALL') {
        const evalRes = evaluateBorderlinePitch(pitchEv.pitch, 'BALL', strictUmp);
        if (evalRes.borderline && !evalRes.overturned) {
          walkOverturnState = candidateBB;
        }
      }
    }
  }

  assert.ok(strikeoutRevertState, 'Debe existir un pitcheo marginal de ponche cantado reversible');
  assert.ok(walkOverturnState, 'Debe existir un pitcheo marginal de bola confirmable');

  // 1) Reversión de ponche cantado: evita el out, deja conteo 1-2 y conserva los 2 retos del equipo al bate
  const reverted = applyMatchAction(strikeoutRevertState, {
    type: 'SIMULATE_PITCH',
    pitchType: 'AUTO',
    target: 'EDGE',
    approach: 'PATIENT',
    absChallengeRequest: { side: battingSide, manual: true }
  });
  const absEvRev = reverted.events.findLast(e => e.type === 'ABS_CHALLENGE_RESOLVED');
  assert.ok(absEvRev, 'Debe emitir evento ABS_CHALLENGE_RESOLVED');
  assert.equal(absEvRev.overturned, true);
  assert.equal(absEvRev.calledOutcome, 'CALLED_STRIKE');
  assert.equal(absEvRev.finalOutcome, 'BALL');
  assert.equal(reverted.outs, strikeoutRevertState.outs, 'El ponche cantado fue revertido, no hay out');
  assert.deepEqual(reverted.count, { balls: 1, strikes: 2 });
  assert.equal(reverted.absChallenges[battingSide], 2, 'Al ganar el reto, se conserva el reto disponible');
  assert.equal(validateMatch(reverted).ok, true);

  // 2) Reto perdido por la defensa en bola 4: descuenta 1 reto y mantiene el boleto
  const confirmed = applyMatchAction(walkOverturnState, {
    type: 'SIMULATE_PITCH',
    pitchType: 'AUTO',
    target: 'EDGE',
    approach: 'PATIENT',
    absChallengeRequest: { side: fieldingSide, manual: true }
  });
  const absEvConf = confirmed.events.findLast(e => e.type === 'ABS_CHALLENGE_RESOLVED');
  assert.ok(absEvConf);
  assert.equal(absEvConf.overturned, false);
  assert.equal(confirmed.absChallenges[fieldingSide], 1, 'Al perder el reto, se descuenta de 2 a 1');
  assert.ok(confirmed.events.some(e => e.type === 'BATTER_AWARDED_FIRST' && e.reason === 'WALK'));
  assert.equal(validateMatch(confirmed).ok, true);

  // 3) Renderizado de la animación ABS superpuesta sobre el campo PlayCast 2D (.live-diamond)
  const fakeSession = {
    state: reverted,
    umpireCrew: reverted.umpireCrew,
    absChallenges: reverted.absChallenges,
    defensiveFormation: { infield: 'NORMAL', outfield: 'NORMAL' },
    lastAbsAnimation: absEvRev,
    pitcherCondition: session.pitcherCondition,
    decisions: {
      ...session.decisions,
      absChallenges: reverted.absChallenges
    }
  };
  const absHtml = renderCareerLive({
    fixture: prepared.fixture,
    session: fakeSession,
    teamUid: 'team_licey',
    career,
    choices: { pitchType: 'AUTO', target: 'EDGE', approach: 'NORMAL' }
  }, esc);
  assert.match(absHtml, /live-diamond[\s\S]*abs-challenge-overlay is-playcast[\s\S]*data-abs-animation="active"/);
  assert.match(absHtml, /RETO ABS SOLICITADO/);
  assert.match(absHtml, /¡DECISIÓN REVERTIDA!/);
  assert.match(absHtml, /abs-laser-beam/);
  assert.doesNotMatch(absHtml, /live-abs-challenge/, 'No debe existir botón manual de reto ABS');
  assert.ok(absHtml.includes(absEvRev.challengerName));
  assert.ok(absHtml.includes(absEvRev.umpireName));
  assert.equal((absHtml.match(/data-position=/g) ?? []).length, 9);

  // 4) Integración de fin de partido con BoxScore y validación completa de guardado
  const finished = session.advance('finish');
  const saved = recordCareerGame(career, finished);
  const validated = validateState(JSON.parse(JSON.stringify(saved)), { catalog, decisions });
  assert.equal(validated.ok, true, JSON.stringify(validated.errors));
  assert.ok(buildBoxScore(finished.match).complete);
});
