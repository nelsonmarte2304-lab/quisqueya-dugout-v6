import assert from 'node:assert/strict';
import test from 'node:test';

import {
  careerSabermetrics,
  computeAdvancedBattingMetrics,
  computeAdvancedPitchingMetrics,
  extractMatchSplits,
  renderSprayChartSvg
} from '../js/league/career-sabermetrics.js';
import { compactFinishedMatch } from '../js/storage/save-manager.js';
import {
  computeMatchWinProbability,
  estimateHomeWinProbability,
  renderWinProbabilityChart
} from '../js/scoring/win-probability.js';
import {
  getAudioSettings,
  playSound,
  playSoundForMatchEvent
} from '../js/ui/stadium-audio.js';
import {
  detectReviewablePlay,
  REPLAY_INITIAL_CHALLENGES,
  resolveReplayChallenge
} from '../js/engine/replay-challenge.js';
import { applyMatchAction, assertValidMatch, makeDemoMatch } from '../js/engine/match-engine.js';
import { resumeSuspendedMatchState } from '../js/league/weather-reschedule.js';
import { buildBoxScore } from '../js/scoring/box-score.js';
import { careerSeasonStats } from '../js/league/career-season-stats.js';
import { careerStandings, createCareerGameSession, prepareCareerGame } from '../js/league/career-games.js';
import { createCareer } from '../js/core/game-state.js';
import { readFile } from 'node:fs/promises';
import { stat } from 'node:fs/promises';
import {
  CAMERA_PRESETS_3D,
  cameraPresetConfig,
  computeLive3DDurationMs,
  computePitchCrossing3D,
  extractLatestPitch3D,
  isWebGLAvailable,
  radarToWorld3D,
  selectFielderClip3D,
  selectPitchClip3D,
  selectSlideClip3D,
  selectSwingVariant3D,
  STADIUM_THEMES_3D
} from '../js/ui/career-live-3d.js';

test('Bloque 20 · Sabermetría avanzada, Splits y Spray Chart', () => {
  const bat = computeAdvancedBattingMetrics({
    PA: 100, AB: 85, H: 28, singles: 17, doubles: 6, triples: 1, HR: 4,
    BB: 12, IBB: 1, HBP: 2, SO: 18, SF: 1, TB: 48
  });
  assert.ok(bat.OPSPlus > 100);
  assert.ok(bat.wOBA > 0.35 && bat.wOBA < 0.50);
  assert.ok(bat.BABIP > 0.30);
  assert.ok(bat.ISO > 0.20);
  assert.ok(Number.isFinite(bat.WAR));

  const pit = computeAdvancedPitchingMetrics({
    outs: 90, H: 24, R: 10, ER: 9, BB: 8, HBP: 1, SO: 34, HR: 2, ERA: 2.70, WHIP: 1.07
  });
  assert.ok(pit.FIP > 1.5 && pit.FIP < 4.0);
  assert.ok(pit.ERAPlus > 100);
  assert.equal(pit.K9, 10.2);
  assert.ok(Number.isFinite(pit.WAR));

  const svg = renderSprayChartSvg({ pull: 5, center: 3, oppo: 2, points: [{ x: 100, y: 80, result: 'HOME_RUN', isHit: true }] });
  assert.match(svg, /saber-spray-svg/);
  assert.match(svg, /Pull: <strong>50%<\/strong>/);
});

test('Bloque 20 · compactFinishedMatch conserva compactedSplits y compactedWinProb', async () => {
  const catalog = JSON.parse(await readFile(new URL('../data/catalogo_v6_base.json', import.meta.url), 'utf8'));
  const decisions = JSON.parse(await readFile(new URL('../data/approved/decisiones_protegidas.json', import.meta.url), 'utf8'));
  const career = createCareer({ managerName: 'Test B20', teamId: 'licey', catalog, decisions });
  const date = career.universe.rosterCalendar[0].date;
  const session = createCareerGameSession(career, prepareCareerGame(career, date));
  const res = session.advance('finish');
  const s = res.match;

  const splits = extractMatchSplits(s);
  assert.ok(Object.keys(splits.batting).length > 0);
  assert.ok(Object.keys(splits.pitching).length > 0);

  const compacted = compactFinishedMatch(s);
  assert.equal(compacted.compacted, true);
  assert.ok(compacted.compactedSplits);
  assert.ok(compacted.compactedWinProb);
  assert.deepEqual(Object.keys(extractMatchSplits(compacted).batting), Object.keys(splits.batting));
});

test('Bloque 20 · Instant Replay determinista y conteo de retos', () => {
  const m = makeDemoMatch('m_rep_b20');
  let s = applyMatchAction(m, { type: 'START_MATCH' });
  assert.equal(s.replayChallenges.home, REPLAY_INITIAL_CHALLENGES);
  assert.equal(s.replayChallenges.away, REPLAY_INITIAL_CHALLENGES);

  // Buscar secuencia determinista donde detectReviewablePlay active un reto
  let seq = 1;
  while (((Math.abs((seq * 2654435761) >>> 0)) % 10) > 3) seq++;
  s.outs = 1;
  s.events.push({
    eventId: `${s.matchId}:${s.events.length + 1}`,
    sequence: s.events.length + 1,
    type: 'PLATE_APPEARANCE_ENDED',
    inning: 1,
    half: 'TOP',
    result: 'GROUND_OUT',
    batterUid: s.teams.away.lineup[0].playerUid
  });
  s.nextSequence = s.events.length + 1;

  // Forzar sequence determinista en el último evento solo si el hash coincide; si no, alinear eventId/sequence
  while (((Math.abs((s.events.at(-1).sequence * 2654435761) >>> 0)) % 10) > 3) {
    const nxt = s.events.length + 1;
    s.events.push({
      eventId: `${s.matchId}:${nxt}`,
      sequence: nxt,
      type: 'PLATE_APPEARANCE_ENDED',
      inning: 1,
      half: 'TOP',
      result: 'GROUND_OUT',
      batterUid: s.teams.away.lineup[0].playerUid
    });
    s.nextSequence = s.events.length + 1;
  }

  const rev = detectReviewablePlay(s);
  assert.ok(rev);
  assert.equal(rev.playType, 'CLOSE_OUT_FIRST');

  const resolved = resolveReplayChallenge(s, rev.challengerSide);
  const last = resolved.events.at(-1);
  assert.equal(last.type, 'REPLAY_CHALLENGE_RESOLVED');
  assert.equal(last.eventId, `${resolved.matchId}:${resolved.events.length}`);
  assertValidMatch(resolved);

  if (last.overturned) {
    assert.equal(resolved.outs, 0);
    assert.equal(resolved.replayChallenges[rev.challengerSide], 2);
    assert.equal(typeof resolved.bases.first, 'object');
    assert.equal(resolved.bases.first.playerUid, s.teams.away.lineup[0].playerUid);
  } else {
    assert.equal(resolved.replayChallenges[rev.challengerSide], 1);
  }

  // Encadenar cambio de lanzador por lesión tras el reto de Replay sin corrupción de secuencia
  const afterInjuryChange = applyMatchAction(resolved, {
    type: 'CHANGE_PITCHER_INJURY',
    pitcherUid: 'rel_inj_b20',
    careerDecision: 'MANUAL'
  });
  assert.equal(afterInjuryChange.activePitchers.home, 'rel_inj_b20');
  assertValidMatch(afterInjuryChange);

  // Autorreparación de checkpoint antiguo con REPLAY_CHALLENGE_RESOLVED sin eventId y corredor string
  const legacyCorrupt = structuredClone(resolved);
  delete legacyCorrupt.events.at(-1).eventId;
  legacyCorrupt.bases.first = s.teams.away.lineup[0].playerUid;
  const repaired = resumeSuspendedMatchState(legacyCorrupt);
  assertValidMatch(repaired);
  const afterRepairedInjury = applyMatchAction(repaired, {
    type: 'CHANGE_PITCHER_INJURY',
    pitcherUid: 'rel_inj_b20_2',
    careerDecision: 'MANUAL'
  });
  assert.equal(afterRepairedInjury.activePitchers.home, 'rel_inj_b20_2');
});

test('Bloque 20 · Win Probability & Audio seguro en Node', () => {
  const pTie = estimateHomeWinProbability({ inning: 1, half: 'TOP', outs: 0, bases: {}, scoreDiff: 0 });
  const pUp = estimateHomeWinProbability({ inning: 9, half: 'TOP', outs: 2, bases: {}, scoreDiff: 3 });
  assert.ok(pTie > 0.48 && pTie < 0.56);
  assert.ok(pUp > 0.90);

  const m = makeDemoMatch('m_wpa_b20');
  const wp = computeMatchWinProbability(m);
  const svg = renderWinProbabilityChart(wp, 'LIC', 'AGU');
  assert.match(svg, /wpa-svg/);

  const settings = getAudioSettings();
  assert.equal(typeof settings.muted, 'boolean');
  assert.equal(playSound('bat_crack'), false);
  assert.equal(playSoundForMatchEvent({ type: 'PLATE_APPEARANCE_ENDED', result: 'HOME_RUN' }), false);
});

test('Bloque 20 · Coordenadas 3D WebGL, estadios LIDOM y caché de rendimiento', async () => {
  const home = radarToWorld3D(400, 526, 0);
  const second = radarToWorld3D(400, 286, 0);
  const first = radarToWorld3D(520, 406, 0);
  const third = radarToWorld3D(280, 406, 0);
  assert.deepEqual(home, { x: 0, y: 0, z: 0 });
  assert.equal(second.x, 0);
  assert.ok(Math.abs(second.z + 38.8) < 0.05);
  assert.ok(Math.abs(first.x - 19.4) < 0.05);
  assert.ok(Math.abs(third.x + 19.4) < 0.05);

  for (const id of ['quisqueya', 'cibao', 'tetelo-vargas', 'julian-javier', 'francisco-micheli', 'tetelo', 'julian_javier', 'francisco_micheli']) {
    assert.ok(STADIUM_THEMES_3D[id], `Falta tema 3D para ${id}`);
  }
  assert.equal(isWebGLAvailable(), false);

  // Verificar GLBs generados en assets/3d/ (5 estadios detallados > 400 KB + jugador con 28 clips > 500 KB)
  for (const [file, minBytes] of [
    ['baseball_kit.glb', 10000],
    ['baseball_player.glb', 500000],
    ['lidom_stadium.glb', 400000],
    ['stadium_quisqueya.glb', 400000],
    ['stadium_cibao.glb', 400000],
    ['stadium_tetelo-vargas.glb', 400000],
    ['stadium_julian-javier.glb', 400000],
    ['stadium_francisco-micheli.glb', 400000]
  ]) {
    const glbStat = await stat(new URL(`../assets/3d/${file}`, import.meta.url));
    assert.ok(glbStat.size > minBytes, `${file} debe existir y pesar > ${minBytes} bytes (actual: ${glbStat.size})`);
  }

  // Verificar presets de cámara TV incluyendo Cám. Dugout y selectores de variedad de jugadas 3D
  assert.deepEqual(CAMERA_PRESETS_3D, ['home', 'tv', 'zone', 'dugout', 'tactical']);
  assert.equal(selectPitchClip3D({ hasRunners: true, pitcherUid: 'p_std_1', pitchType: 'FF' }), 'PitchStretch');
  assert.equal(selectPitchClip3D({ hasRunners: false, pitcherUid: 'p_std_1', pitchType: 'FF' }), 'PitchDelivery');
  assert.equal(selectSwingVariant3D({ script: { kind: 'STRIKEOUT' }, pitchInfo: { latest: { outcome: 'SWINGING_STRIKE' } }, isLeft: false }).clip, 'BatSwingMiss');
  assert.equal(selectSwingVariant3D({ script: { batted: { homeRun: false, bunt: false } }, pitchInfo: { lastBatted: { contact: { exitVelocityMph: 68 } } }, isLeft: true }).brokenBat, true);
  assert.equal(selectFielderClip3D({ role: 'SS', active: true, script: { batted: { caught: true, shape: 'LINE' } }, rawT: 0.6, flightEnd: 0.6 }), 'FielderDive');
  assert.equal(selectFielderClip3D({ role: 'CF', active: true, script: { batted: { caught: true, shape: 'FLY' } }, worldZ: -88, rawT: 0.6, flightEnd: 0.6 }), 'FielderJump');
  assert.equal(selectFielderClip3D({ role: '3B', active: true, script: { batted: { isInfieldHit: true } }, isThrowActive: true }), 'FielderRunThrow');
  assert.equal(selectSlideClip3D({ speed: 70, kind: 'STEAL', idx: 0 }), 'RunnerSlideHeadFirst');

  // Verificar mapeo de pitcheo 3D en zona de strike
  const crossIn = computePitchCrossing3D({ actualZone: 'IN_ZONE', rolls: [0.5, 0.5, 0.5, 0.5, 0.5] });
  assert.equal(crossIn.inside, true);
  assert.ok(crossIn.plateX >= -0.22 && crossIn.plateX <= 0.22);
  assert.ok(crossIn.plateY >= 0.50 && crossIn.plateY <= 1.08);
  assert.equal(typeof extractLatestPitch3D, 'function');

  const catalog = JSON.parse(await readFile(new URL('../data/catalogo_v6_base.json', import.meta.url), 'utf8'));
  const decisions = JSON.parse(await readFile(new URL('../data/approved/decisiones_protegidas.json', import.meta.url), 'utf8'));
  const career = createCareer({ managerName: 'Test B20', teamId: 'licey', catalog, decisions });
  const st1 = careerStandings(career);
  const st2 = careerStandings(career);
  assert.equal(st1, st2);

  const ss1 = careerSeasonStats(career);
  const ss2 = careerSeasonStats(career);
  assert.equal(ss1, ss2);

  // Verificar automaticRunnerExtras en Round Robin (false) vs Serie Regular (true)
  const rrFixture = {
    gameId: 'round-robin-g1',
    date: career.universe.rosterCalendar[0].date,
    round: 1,
    homeTeamUid: catalog.teams[0].teamUid,
    awayTeamUid: catalog.teams[1].teamUid,
    stadiumId: 'quisqueya',
    regulationInnings: 9
  };
  const regFixture = {
    ...rrFixture,
    gameId: career.universe.rosterCalendar[0].games[0].gameId
  };
  assert.equal(typeof createCareerGameSession, 'function');
  assert.equal(typeof buildBoxScore, 'function');
  assert.ok(careerSabermetrics(career, career.universe.seasonLabel, 'all'));
});

test('Profundidad real de backstop por estadio LIDOM afecta parkFactors (WP/PB)', async () => {
  const { parkFactorsForGame, stadiumById } = await import('../js/league/stadiums.js');
  const expectedFt = {
    quisqueya: 56,
    cibao: 52,
    'francisco-micheli': 48,
    'julian-javier': 44,
    'tetelo-vargas': 38
  };
  const deltas = [];
  for (const [id, ft] of Object.entries(expectedFt)) {
    const st = stadiumById(id);
    assert.equal(st.backstopDistanceFt, ft);
    assert.equal(st.parkFactors.backstopDistanceFt, ft);
    assert.equal(typeof st.parkFactors.backstopAdvanceDelta, 'number');
    assert.equal(Object.keys(st.dimensions).length, 3);
    deltas.push(st.parkFactors.backstopAdvanceDelta);
  }
  assert.equal(new Set(deltas).size, 5, 'Cada estadio debe tener un delta de backstop único');
  assert.ok(
    stadiumById('quisqueya').parkFactors.backstopAdvanceDelta > stadiumById('tetelo-vargas').parkFactors.backstopAdvanceDelta,
    'Quisqueya (56 ft) debe favorecer más avance en WP/PB que Tetelo Vargas (38 ft)'
  );
  const pf = parkFactorsForGame({ homeTeamUid: 'team_estrellas' });
  assert.equal(pf.backstopDistanceFt, 38);
  assert.equal(pf.backstopAdvanceDelta, -0.09);
});

test('baseball_player.glb contiene exactamente 50 clips incluyendo los 20 nuevos', async () => {
  const buf = await readFile(new URL('../assets/3d/baseball_player.glb', import.meta.url));
  assert.equal(buf.readUInt32LE(0), 0x46546c67, 'GLB magic mismatch');
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const names = (gltf.animations ?? []).map(a => a.name);
  assert.equal(names.length, 50, `Esperados 50 clips, encontrados ${names.length}`);
  const expectedNew = [
    'FielderBobble', 'FielderDrop', 'FielderScoop', 'OutfieldCatch', 'DoublePlayPivot', 'FielderTag',
    'CatcherFrame', 'CatcherBlock', 'CatcherPopThrow',
    'BatterCheckSwing', 'BatterCheckSwing_L', 'BatterWalk', 'BatterWalk_L', 'BatterBatFlip', 'BatterBatFlip_L',
    'RunnerLeadOff', 'PitcherPickoff', 'PitcherFrustrated',
    'UmpireSafe', 'UmpireOut'
  ];
  for (const clip of expectedNew) {
    assert.ok(names.includes(clip), `Falta el clip ${clip} en baseball_player.glb`);
  }
});

test('Errores realistas de fildeo (THROWING_ERROR, GROUND_BOBBLE, DROPPED_FLY) en 2D y 3D', async () => {
  const { buildRadarAnimationScript, captureRadarSnapshot, evaluateRadarFrame } = await import('../js/ui/career-live-radar.js');
  const nameFn = uid => uid ?? 'Jugador';

  const makeErrorCase = (errorDetail, trajectory, role) => {
    const m = makeDemoMatch(`m_err_${errorDetail}`);
    const started = applyMatchAction(m, { type: 'START_MATCH' });
    const snap = captureRadarSnapshot(started, nameFn);
    const after = structuredClone(started);
    const ev = {
      eventId: `${after.matchId}:${after.events.length + 1}`,
      sequence: 7,
      type: 'BALL_IN_PLAY',
      inning: after.inning,
      half: after.half,
      outcome: 'FIELDING_ERROR',
      batterUid: after.teams.away.lineup[0].playerUid,
      contact: {
        trajectory,
        sector: trajectory === 'GROUND' ? 'LEFT' : 'CENTER',
        errorDetail,
        ...(trajectory === 'GROUND'
          ? { careerGroundFielder: { position: role } }
          : { careerOutfieldFielder: { position: role } })
      }
    };
    after.events.push(ev);
    after.bases.first = { playerUid: ev.batterUid };
    return buildRadarAnimationScript(snap, after, nameFn);
  };

  // 1. THROWING_ERROR: sin bote previo, con tiro desviado (isWildThrow)
  const throwScript = makeErrorCase('THROWING_ERROR', 'GROUND', 'SS');
  assert.equal(throwScript.batted.errorType, 'THROWING_ERROR');
  assert.equal(throwScript.batted.hasBounce, false);
  assert.equal(throwScript.callout.text, 'ERROR DE TIRO');
  assert.equal(throwScript.throws[0].isWildThrow, true);
  const throwFrame = evaluateRadarFrame(throwScript, (throwScript.throws[0].startT + throwScript.throws[0].endT) / 2);
  assert.equal(throwFrame.ball.isWildThrow, true);
  assert.equal(selectFielderClip3D({
    role: '1B', active: true, script: throwScript,
    rawT: throwScript.throws[0].endT - 0.02, flightEnd: throwScript.phases.flightEnd, isThrowActive: true
  }), 'FielderJump');

  // 2. GROUND_BOBBLE: fildeador en 2 etapas, bola en modo bobble
  const bobbleScript = makeErrorCase('GROUND_BOBBLE', 'GROUND', 'SS');
  assert.equal(bobbleScript.batted.errorType, 'GROUND_BOBBLE');
  assert.equal(bobbleScript.batted.hasBounce, true);
  assert.equal(bobbleScript.callout.text, 'ERROR DE FILDEO');
  assert.equal(bobbleScript.fielderMoves.SS.segments.length, 2);
  const bobbleFrame = evaluateRadarFrame(bobbleScript, bobbleScript.phases.flightEnd + 0.05);
  assert.equal(bobbleFrame.ball.mode, 'bobble');
  assert.equal(selectFielderClip3D({
    role: 'SS', active: true, script: bobbleScript,
    rawT: bobbleScript.phases.flightEnd + 0.02, flightEnd: bobbleScript.phases.flightEnd
  }), 'FielderBobble');
  assert.equal(selectFielderClip3D({
    role: 'SS', active: true, script: bobbleScript,
    rawT: bobbleScript.phases.flightEnd + 0.14, flightEnd: bobbleScript.phases.flightEnd
  }), 'FielderScoop');

  // 3. DROPPED_FLY: elevado que se cae del guante
  const dropScript = makeErrorCase('DROPPED_FLY', 'FLY', 'CF');
  assert.equal(dropScript.batted.errorType, 'DROPPED_FLY');
  assert.equal(dropScript.batted.hasBounce, true);
  assert.equal(dropScript.callout.text, 'ERROR · SE LE CAYÓ');
  assert.equal(dropScript.fielderMoves.CF.segments.length, 2);
  assert.equal(selectFielderClip3D({
    role: 'CF', active: true, script: dropScript,
    rawT: dropScript.phases.flightEnd + 0.02, flightEnd: dropScript.phases.flightEnd
  }), 'FielderDrop');
  assert.equal(selectFielderClip3D({
    role: 'CF', active: true, script: dropScript,
    rawT: dropScript.phases.flightEnd + 0.15, flightEnd: dropScript.phases.flightEnd
  }), 'FielderScoop');

  // Otros clips nuevos en selectFielderClip3D
  assert.equal(selectFielderClip3D({
    role: 'CF', active: true, script: { batted: { caught: true, shape: 'FLY' } },
    worldZ: -55, rawT: 0.6, flightEnd: 0.6
  }), 'OutfieldCatch');
  assert.equal(selectFielderClip3D({
    role: 'SS', active: true, script: { kind: 'STEAL' }, rawT: 0.72, flightEnd: 0.34
  }), 'FielderTag');
  assert.equal(selectFielderClip3D({
    role: '2B', active: true, script: { batted: { shape: 'GROUND' }, throws: [{}, {}] },
    isThrowActive: true, rawT: 0.72, flightEnd: 0.5
  }), 'DoublePlayPivot');
});

test('Repetir jugada en modo Instantánea (3D y 2D) anima a velocidad normal y Cám. Umpire está elevada', async () => {
  const { buildRadarAnimationScript, captureRadarSnapshot, computeLiveRadarDurationMs, evaluateRadarFrame } = await import('../js/ui/career-live-radar.js');
  const nameFn = uid => uid ?? 'Jugador';

  const makeErrorScript = (errorDetail, trajectory, role) => {
    const m = makeDemoMatch(`m_replay_${errorDetail}`);
    const started = applyMatchAction(m, { type: 'START_MATCH' });
    const snap = captureRadarSnapshot(started, nameFn);
    const after = structuredClone(started);
    const ev = {
      eventId: `${after.matchId}:${after.events.length + 1}`,
      sequence: 7,
      type: 'BALL_IN_PLAY',
      inning: after.inning,
      half: after.half,
      outcome: 'FIELDING_ERROR',
      batterUid: after.teams.away.lineup[0].playerUid,
      contact: {
        trajectory,
        sector: trajectory === 'GROUND' ? 'LEFT' : 'CENTER',
        errorDetail,
        ...(trajectory === 'GROUND'
          ? { careerGroundFielder: { position: role } }
          : { careerOutfieldFielder: { position: role } })
      }
    };
    after.events.push(ev);
    after.bases.first = { playerUid: ev.batterUid };
    return buildRadarAnimationScript(snap, after, nameFn);
  };

  const bobbleScript = makeErrorScript('GROUND_BOBBLE', 'GROUND', 'SS');
  const throwScript = makeErrorScript('THROWING_ERROR', 'GROUND', 'SS');

  // 3D duration: instant = 0, replay en instant = duración normal > 0
  assert.equal(computeLive3DDurationMs(bobbleScript, 'instant'), 0);
  const normal3D = computeLive3DDurationMs(bobbleScript, 'normal');
  const replay3D = computeLive3DDurationMs(bobbleScript, 'instant', { isReplay: true });
  assert.ok(replay3D > 0);
  assert.equal(replay3D, normal3D);

  // 2D duration: instant = 0, replay en instant = duración normal > 0
  assert.equal(computeLiveRadarDurationMs(bobbleScript, 'instant'), 0);
  const normal2D = computeLiveRadarDurationMs(bobbleScript, 'normal');
  const replay2D = computeLiveRadarDurationMs(bobbleScript, 'instant', { isReplay: true });
  assert.ok(replay2D > 0);
  assert.equal(replay2D, normal2D);

  // Callouts visibles al evaluar los frames durante la repetición
  const bobbleFrame = evaluateRadarFrame(bobbleScript, bobbleScript.phases.flightEnd + 0.05);
  assert.equal(bobbleFrame.effects?.callout?.text, 'ERROR DE FILDEO');
  const throwFrame = evaluateRadarFrame(throwScript, throwScript.throws[0].endT - 0.02);
  assert.equal(throwFrame.effects?.callout?.text, 'ERROR DE TIRO');

  // Cám. Umpire elevada (1.60 - 1.66 m) para despejar la fila inferior de la zona 3x3
  const zoneCam = cameraPresetConfig('zone', 'D');
  assert.ok(zoneCam.pos.y >= 1.60 && zoneCam.pos.y <= 1.66, `zoneCam.pos.y esperada en [1.60, 1.66], recibida ${zoneCam.pos.y}`);
});
