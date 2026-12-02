import { createCareerGameSession } from '../league/career-games.js';
import { loadLiveGameCheckpoint, restoreLiveGameFromCheckpoint, clearLiveGameCheckpoint } from './live-checkpoint.js';

const prefix = 'quisqueya-partido-en-curso:';
const version = 1;
const stages = ['calendar-round', 'round-robin-title', 'final-series-title',
  'regular-qualification-title', 'round-robin-qualification-title'];

function read(raw) {
  try {
    const saved = JSON.parse(raw);
    return saved?.version === version && stages.includes(saved.stage)
      && saved.prepared?.fixture && saved.prepared.clubs && Array.isArray(saved.moves) ? saved : null;
  } catch {
    return null;
  }
}

export function lastLiveCareer() {
  try {
    let latest = null;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix)) continue;
      const saved = read(localStorage.getItem(key));
      if (saved && (!latest || saved.savedAt > latest.savedAt)) latest = saved;
    }
    return latest?.careerUid ?? null;
  } catch {
    return null;
  }
}

export function clearLiveCareer(careerUid) {
  try { localStorage.removeItem(prefix + careerUid); } catch {}
  clearLiveGameCheckpoint(careerUid);
}

function fingerprint(state) {
  return JSON.stringify([state.matchId, state.status, state.events.length, state.rngState,
    state.inning, state.half, state.count, state.outs, state.score, state.activePitchers]);
}

function bind(game, record, previous, onFailure) {
  const key = prefix + record.careerUid;
  const session = game.session;
  const wrapped = Object.create(session);
  const save = () => {
    const next = JSON.stringify({
      ...record, choices: game.choices, fingerprint: fingerprint(session.state), savedAt: Date.now()
    });
    try {
      localStorage.setItem(key, next);
      previous = next;
    } catch {
      onFailure();
    }
  };
  function ensureCurrent() {
    if (previous == null) return;
    let current;
    try { current = localStorage.getItem(key); } catch { onFailure(); return; }
    if (current !== previous) throw Error('Este partido cambió en otra pestaña. Vuelve a abrir la carrera para continuar.');
  }
  for (const method of ['decide', 'advance']) {
    wrapped[method] = (...args) => {
      ensureCurrent();
      const result = session[method](...args);
      record.moves.push([method, ...structuredClone(args)]);
      save();
      return result;
    };
  }
  game.session = wrapped;
  game.saveChoices = () => { ensureCurrent(); save(); };
  game.clearCheckpoint = () => {
    try {
      if (localStorage.getItem(key) === previous) clearLiveCareer(record.careerUid);
    } catch {}
  };
  if (previous == null) save();
  return game;
}

function newGame(career, stage, prepared, review, speed) {
  return {
    career, stage, fixture: prepared.fixture, session: createCareerGameSession(career, prepared), review,
    choices: { approach: 'NORMAL', target: 'EDGE', pitchType: 'AUTO', manageOwnBullpen: false, manageOwnSteals: false },
    speed, tacticalTab: 'bullpen', selectedDefRole: '', pendingAnimation: null, result: null
  };
}

export function startLiveCheckpoint(career, stage, prepared, review, speed, onFailure, recovered = null) {
  const universe = Object.fromEntries(['attributeSimulation', 'fieldingSimulation', 'stealSimulation', 'hitAdvanceSimulation']
    .map(key => [key, career.universe[key] ?? null]));
  const record = {
    version, careerUid: career.careerUid, revision: career.revision, updatedAt: career.updatedAt,
    stage, prepared, universe, moves: []
  };
  return bind(recovered ?? newGame(career, stage, prepared, review, speed), record, null, onFailure);
}

export function recoverLiveCheckpoint(career, review, speed, onFailure) {
  let raw;
  try { raw = localStorage.getItem(prefix + career.careerUid); } catch { return null; }
  const record = read(raw);
  if (!record || record.careerUid !== career.careerUid) {
    const pc = loadLiveGameCheckpoint(career.careerUid);
    if (!pc || pc.careerRevision !== career.revision) return null;
    const restored = restoreLiveGameFromCheckpoint(career, pc, review);
    if (!restored) return null;
    return startLiveCheckpoint(career, restored.stage, {
      fixture: pc.fixture, clubs: pc.clubs, resumeState: pc.resumeState
    }, review, speed, onFailure, restored);
  }
  if (record.revision !== career.revision || record.updatedAt !== career.updatedAt) {
    clearLiveCareer(career.careerUid);
    return null;
  }
  try {
    const universe = { ...career.universe };
    for (const [key, value] of Object.entries(record.universe)) {
      if (value === null) delete universe[key];
      else universe[key] = value;
    }
    const original = { ...career, universe };
    const game = newGame(original, record.stage, record.prepared, review, speed);
    for (const [method, ...args] of record.moves) {
      if (method !== 'advance' && method !== 'decide') throw Error('Acción desconocida.');
      const result = game.session[method](...args);
      if (game.session.state.status === 'FINISHED') game.result = result;
    }
    if (fingerprint(game.session.state) !== record.fingerprint) throw Error('El partido cambió.');
    game.choices = { ...game.choices, ...record.choices };
    return bind(game, record, raw, onFailure);
  } catch {
    throw Error('Esta versión no pudo reanudar el partido en curso. Tu carrera y los juegos terminados siguen guardados.');
  }
}
