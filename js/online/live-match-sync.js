import { OFFICIAL_ATTRIBUTE_GAME, officialRating } from '../engine/career-attributes-official.js';
import { autoStepB2510 } from '../engine/auto-simulation-b2510.js';
import {
  CAREER_BUNT_CALLS,
  canCallCareerBunt,
  canCallHitAndRun,
  canIssueCareerIntentionalWalk,
  canVisitCareerPitcher,
  careerMoundVisitStatus
} from '../engine/career-game-tactics.js';
import { repertoirePilotForGame } from '../engine/career-repertoires.js';
import { DEFENSIVE_FORMATIONS, VALID_DEFENSIVE_FORMATIONS, normalizeFormationSetup } from '../engine/defensive-positioning.js';
import { applyMatchAction, battingSide, fieldingSide } from '../engine/match-engine.js';
import { DEMO_PITCH_TYPES } from '../engine/pitch-model.js';
import { careerStealOptions, chooseCareerSteal } from '../league/career-baserunning.js';
import { careerBench, careerBenchOptions } from '../league/career-bench.js';
import {
  careerPitcherCondition,
  careerReliefOptions,
  careerThreeBatterStatus,
  changeCareerPitcher,
  openCareerBullpens
} from '../league/career-bullpen.js';
import { createCareerGameSession, prepareFixtureForOnline } from '../league/career-games.js';
import { createBullpenWarmupController } from '../league/live-bullpen-warmup.js';

export const ONLINE_PACE_MODES = Object.freeze([
  Object.freeze({
    id: 'pitch',
    label: 'Pitcheo a Pitcheo',
    description: 'Máxima tensión táctica: ambos eligen en secreto cada lanzamiento.',
    defaultClockSec: 20
  }),
  Object.freeze({
    id: 'turn',
    label: 'Turno a Turno',
    description: 'Equilibrio ágil: plan de pitcheo vs. enfoque ofensivo por cada bateador.',
    defaultClockSec: 25
  }),
  Object.freeze({
    id: 'inning',
    label: 'Entrada por Entrada',
    description: 'Ritmo rápido de dirigente: ajustes de bullpen/banca cada media entrada.',
    defaultClockSec: 35
  })
]);

export function createPreGamePaceNegotiation({
  initialPace = 'turn',
  homeUserId = null,
  awayUserId = null,
  homeTeamUid = null,
  awayTeamUid = null,
  lineupSetup = null
} = {}) {
  return {
    votes: { home: initialPace, away: null },
    ready: { home: false, away: false },
    agreedPace: null,
    canStart: false,
    homeUserId,
    awayUserId,
    homeTeamUid,
    awayTeamUid,
    lineupSetup
  };
}

export function updatePreGamePaceVote(neg, { side, paceMode, ready }) {
  if (!['home', 'away'].includes(side)) throw new Error('Lado inválido para acuerdo de ritmo.');
  const next = structuredClone(neg);
  if (paceMode && ONLINE_PACE_MODES.some(m => m.id === paceMode)) {
    next.votes[side] = paceMode;
    if (next.votes.home !== next.votes.away) {
      next.ready.home = false;
      next.ready.away = false;
    }
  }
  const agreed = next.votes.home && next.votes.home === next.votes.away ? next.votes.home : null;
  next.agreedPace = agreed;
  if (typeof ready === 'boolean') {
    if (ready && !agreed) {
      throw new Error('Ambos jugadores deben coincidir en el mismo ritmo antes de marcar Listo.');
    }
    next.ready[side] = ready;
  }
  next.canStart = Boolean(next.agreedPace && next.ready.home && next.ready.away);
  return next;
}

function hashSeed(text) {
  let h = 2166136261;
  for (const ch of String(text ?? '')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) || 1;
}

function applyClubOverrides(club, override) {
  if (!club || !override) return club;
  let next = { ...club };
  if (override.spUid && Array.isArray(next.pitchingStaff)) {
    const idx = next.pitchingStaff.findIndex(p => p.playerUid === override.spUid);
    if (idx >= 0) {
      const chosen = next.pitchingStaff[idx];
      const rest = next.pitchingStaff.filter((_, i) => i !== idx);
      next.pitchingStaff = [chosen, ...rest];
      next.pitcherUid = chosen.playerUid;
      next.pitcherName = chosen.name ?? next.pitcherName;
    }
  }
  if (Array.isArray(override.lineupUids) && override.lineupUids.length && Array.isArray(next.lineup)) {
    const byUid = new Map(next.lineup.map(p => [p.playerUid, p]));
    const reordered = [];
    const seen = new Set();
    for (const uid of override.lineupUids) {
      const slot = byUid.get(uid);
      if (slot && !seen.has(uid)) {
        reordered.push(slot);
        seen.add(uid);
      }
    }
    for (const slot of next.lineup) {
      if (!seen.has(slot.playerUid)) reordered.push(slot);
    }
    if (reordered.length === next.lineup.length) {
      next.lineup = reordered;
    }
  }
  return next;
}

export function prepareDualHumanClubs(career, fixture, reviewByUid, overrides = null) {
  const homeCareer = { ...career, manager: { ...career.manager, currentTeamUid: fixture.homeTeamUid } };
  const awayCareer = { ...career, manager: { ...career.manager, currentTeamUid: fixture.awayTeamUid } };
  const prepHome = prepareFixtureForOnline(homeCareer, fixture, reviewByUid);
  const prepAway = prepareFixtureForOnline(awayCareer, fixture, reviewByUid);

  const pickClub = (prep, targetUid) => {
    if (prep.clubs.home?.teamUid === targetUid) return prep.clubs.home;
    if (prep.clubs.away?.teamUid === targetUid) return prep.clubs.away;
    throw new Error(`No se pudo preparar la franquicia ${targetUid} para el duelo online.`);
  };

  const homeClub = applyClubOverrides(pickClub(prepHome, fixture.homeTeamUid), overrides?.home);
  const awayClub = applyClubOverrides(pickClub(prepAway, fixture.awayTeamUid), overrides?.away);

  const homeTeam = career.teams[fixture.homeTeamUid];
  const awayTeam = career.teams[fixture.awayTeamUid];
  return {
    fixture,
    clubs: {
      home: {
        ...homeClub,
        bench: careerBench(homeCareer, homeTeam, fixture.date, homeClub.lineup)
      },
      away: {
        ...awayClub,
        bench: careerBench(awayCareer, awayTeam, fixture.date, awayClub.lineup)
      }
    }
  };
}

export function buildPreGameLineupSetup(career, fixture, reviewByUid) {
  const prepared = prepareDualHumanClubs(career, fixture, reviewByUid);
  const summarize = (club, teamUid) => ({
    teamUid,
    spUid: club.pitcherUid,
    pitchers: (club.pitchingStaff ?? []).map(p => ({ playerUid: p.playerUid, name: p.name })),
    lineup: (club.lineup ?? []).map(p => ({ playerUid: p.playerUid, name: p.name, position: p.position }))
  });
  return {
    home: summarize(prepared.clubs.home, fixture.homeTeamUid),
    away: summarize(prepared.clubs.away, fixture.awayTeamUid)
  };
}

export function createOnline1v1MatchHost({
  career,
  prepared,
  paceMode = 'turn',
  pitchClockSec = null,
  tacticalPausesPerGame = 2,
  nowFn = () => Date.now()
}) {
  const modeMeta = ONLINE_PACE_MODES.find(m => m.id === paceMode) ?? ONLINE_PACE_MODES[1];
  const clockSec = Number.isFinite(Number(pitchClockSec)) && Number(pitchClockSec) >= 8
    ? Number(pitchClockSec)
    : modeMeta.defaultClockSec;

  const baseSession = createCareerGameSession(career, prepared);
  let state = structuredClone(baseSession.state);
  const bullpens = openCareerBullpens(state);
  const warmupControllers = {
    home: createBullpenWarmupController(prepared.clubs.home.pitchingStaff, prepared.clubs.home.pitcherUid),
    away: createBullpenWarmupController(prepared.clubs.away.pitchingStaff, prepared.clubs.away.pitcherUid)
  };
  const activeWarmupEffects = { home: null, away: null };
  const benches = {
    home: prepared.clubs.home.bench ?? [],
    away: prepared.clubs.away.bench ?? []
  };
  const repertoire = repertoirePilotForGame(OFFICIAL_ATTRIBUTE_GAME);
  let manualStealSeed = hashSeed(`${state.matchId}/online-steals`);
  let lastAbsAnimation = null;
  let stepCounter = 1;

  const pausesLeft = { home: tacticalPausesPerGame, away: tacticalPausesPerGame };
  let activePause = null;
  let stepDeadlineAt = nowFn() + clockSec * 1000;

  let pendingIntents = {
    fielding: null,
    batting: null
  };

  const resetPendingStep = () => {
    pendingIntents = { fielding: null, batting: null };
    activePause = null;
    stepDeadlineAt = nowFn() + clockSec * 1000;
    stepCounter++;
  };

  const syncWarmup = fromLen => {
    const added = state.events.slice(fromLen);
    if (!added.length) return;
    warmupControllers.home.onEvents(added);
    warmupControllers.away.onEvents(added);
    for (const ev of added) {
      for (const sKey of ['home', 'away']) {
        const eff = activeWarmupEffects[sKey];
        if (!eff) continue;
        const tUid = state.teams[sKey].teamUid;
        if (ev.type === 'PITCHER_CHANGED' && ev.teamUid === tUid && ev.newPitcherUid !== eff.pitcherUid) {
          activeWarmupEffects[sKey] = null;
        } else if (ev.type === 'PLATE_APPEARANCE_ENDED' && fieldingSide(state) === sKey && state.activePitchers[sKey] === eff.pitcherUid) {
          eff.battersRemaining--;
          if (eff.battersRemaining <= 0) activeWarmupEffects[sKey] = null;
        }
      }
    }
  };

  const pitchesForActive = () => {
    const fSide = fieldingSide(state);
    const pUid = state.activePitchers[fSide];
    return repertoire?.sample?.[pUid]?.pitches?.map(p => p.code) ?? DEMO_PITCH_TYPES;
  };

  const remainingBullpenFor = side => bullpens[side].staff.slice(bullpens[side].index + 1);

  const availableBenchFor = side => {
    const used = new Set(state.events.filter(e => e.type === 'CAREER_PLAYER_SUBSTITUTED').map(e => e.toUid));
    return benches[side].filter(p => !used.has(p.playerUid)).map(p => ({
      ...p,
      con: officialRating(p.playerUid, 'CON') ?? 50,
      pow: officialRating(p.playerUid, 'POW') ?? 50,
      velRun: officialRating(p.playerUid, 'VEL_RUN') ?? 50,
      fld: officialRating(p.playerUid, 'FLD') ?? 50,
      rng: officialRating(p.playerUid, 'RNG') ?? 50
    }));
  };

  const decisionsForSide = side => {
    if (!['home', 'away'].includes(side)) return null;
    const inField = fieldingSide(state) === side;
    const atBat = battingSide(state) === side;
    const tUid = state.teams[side].teamUid;
    const homeSnap = warmupControllers.home.snapshot(remainingBullpenFor('home'));
    const awaySnap = warmupControllers.away.snapshot(remainingBullpenFor('away'));
    const ownSnap = side === 'home' ? homeSnap : awaySnap;
    const oppSnap = side === 'home' ? awaySnap : homeSnap;

    return {
      relievers: inField ? careerReliefOptions(state, bullpens) : [],
      allRelievers: remainingBullpenFor(side),
      bullpenWarmup: {
        ...ownSnap,
        own: ownSnap,
        opponent: oppSnap,
        home: homeSnap,
        away: awaySnap,
        ownSide: side,
        oppSide: side === 'home' ? 'away' : 'home'
      },
      moundVisitStatus: careerMoundVisitStatus(state, tUid),
      threeBatterStatus: careerThreeBatterStatus(state, bullpens, side),
      availableBench: availableBenchFor(side),
      ownLineup: state.teams[side].lineup,
      defensiveFormation: normalizeFormationSetup(state.defensiveFormation),
      defensiveFormations: VALID_DEFENSIVE_FORMATIONS.map(id => DEFENSIVE_FORMATIONS[id]),
      absChallenges: { ...(state.absChallenges ?? { home: 2, away: 2 }) },
      steals: atBat ? careerStealOptions(state).map(play => play.destination) : [],
      pitches: inField ? pitchesForActive() : [],
      substitutions: careerBenchOptions(state, benches[side], tUid),
      visit: inField && canVisitCareerPitcher(state),
      hitAndRun: atBat && canCallHitAndRun(state),
      intentionalWalk: inField && canIssueCareerIntentionalWalk(state),
      bunts: atBat ? CAREER_BUNT_CALLS.filter(call => canCallCareerBunt(state, call)) : [],
      pitchAround: inField && ['PRE_GAME', 'IN_PROGRESS'].includes(state.status) && !state.pendingContact,
      take: atBat && ['PRE_GAME', 'IN_PROGRESS'].includes(state.status) && !state.pendingContact
    };
  };

  const executeResolution = () => {
    if (state.status === 'FINISHED') return;
    const fSide = fieldingSide(state);
    const fIntent = pendingIntents.fielding ?? { pitchType: 'AUTO', target: 'EDGE' };
    const bIntent = pendingIntents.batting ?? { approach: 'NORMAL' };
    const startHalf = state.half;
    const startInning = state.inning;
    lastAbsAnimation = null;

    let guard = 0;
    while (state.status !== 'FINISHED' && guard++ < 512) {
      const beforeLen = state.events.length;

      // Intento de robo manual en el primer paso si el bateador lo ordenó
      if (guard === 1 && bIntent.stealBase && careerStealOptions(state).some(s => s.destination === bIntent.stealBase)) {
        const preHalf = state.half;
        const preInning = state.inning;
        const roll = ((Math.imul(manualStealSeed, 1664525) + 1013904223) >>> 0) / 4294967296;
        manualStealSeed = (Math.imul(manualStealSeed, 1664525) + 1013904223) >>> 0;
        const outcome = chooseCareerSteal(state, bIntent.stealBase, roll);
        state = applyMatchAction(state, { type: 'RUNNER_EVENT', outcome, careerDecision: 'MANUAL' });
        if (state.status === 'IN_PROGRESS' && state.half === preHalf && state.inning === preInning) {
          state = autoStepB2510(state, { manageManager: false });
        }
        syncWarmup(beforeLen);
      } else {
        if (paceMode === 'inning' && guard > 1) {
          state = changeCareerPitcher(state, bullpens);
        }
        const currentFieldSide = fieldingSide(state);
        const wEff = activeWarmupEffects[currentFieldSide];
        const validWarmup = wEff && wEff.pitcherUid === state.activePitchers[currentFieldSide] ? wEff : null;
        const validPitches = pitchesForActive();
        const chosenPitch = paceMode === 'pitch' && fIntent.pitchType && validPitches.includes(fIntent.pitchType)
          ? fIntent.pitchType
          : 'AUTO';

        state = autoStepB2510(state, {
          manageManager: false,
          approach: bIntent.approach || 'NORMAL',
          target: fIntent.target || 'EDGE',
          pitchType: chosenPitch,
          careerCall: guard === 1 ? bIntent.careerCall : undefined,
          careerDefense: guard === 1 ? fIntent.careerDefense : undefined,
          ...(validWarmup ? { warmupEffect: validWarmup } : {})
        });
        syncWarmup(beforeLen);
      }

      const addedAbs = state.events.slice(beforeLen).findLast(ev => ev.type === 'ABS_CHALLENGE_RESOLVED');
      if (addedAbs) lastAbsAnimation = addedAbs;

      if (state.status === 'FINISHED') break;
      if (state.pendingContact) continue;
      if (state.half !== startHalf || state.inning !== startInning) break;

      const slice = state.events.slice(beforeLen);
      if (paceMode === 'pitch' && slice.some(e => ['PITCH_RESOLVED', 'CONTACT_COMPLETED', 'RUNNER_EVENT'].includes(e.type))) break;
      if (paceMode === 'turn' && slice.some(e => e.type === 'PLATE_APPEARANCE_ENDED')) break;
    }

    resetPendingStep();
  };

  return {
    get state() { return state; },
    get paceMode() { return paceMode; },
    get isFinished() { return state.status === 'FINISHED'; },
    buildMatchResult() {
      return {
        model: OFFICIAL_ATTRIBUTE_GAME,
        date: prepared.fixture.date,
        season: career.universe.seasonLabel,
        match: state
      };
    },
    applyImmediateDecision(side, type, value) {
      if (!['home', 'away'].includes(side)) throw new Error('Solo los managers participantes pueden tomar decisiones.');
      if (state.status === 'FINISHED') throw new Error('El partido ya terminó.');
      const inField = fieldingSide(state) === side;
      const tUid = state.teams[side].teamUid;
      const beforeLen = state.events.length;

      if (type === 'bullpen-warmup') {
        const used = new Set([
          state.teams[side].pitcherUid,
          ...state.events.filter(e => e.type === 'PITCHER_CHANGED' && e.teamUid === tUid).flatMap(e => [e.previousPitcherUid, e.newPitcherUid])
        ]);
        return warmupControllers[side].startWarmup(value, used, state.activePitchers[side]);
      }
      if (type === 'bullpen-sit') {
        return warmupControllers[side].sitDown(value);
      }
      if (type === 'defensive-formation') {
        if (!inField) throw new Error('Solo el equipo a la defensiva puede cambiar la formación.');
        const parsed = value && typeof value === 'object'
          ? value
          : typeof value === 'string' && value.includes(':')
            ? { unit: value.split(':')[0], formation: value.split(':')[1] }
            : { unit: 'both', formation: value };
        state = applyMatchAction(state, { type: 'SET_DEFENSIVE_FORMATION', formation: parsed.formation, unit: parsed.unit });
        return state;
      }
      if (type === 'relief') {
        if (!inField) throw new Error('Solo puedes cambiar al lanzador cuando estás a la defensiva.');
        const warmupOutcome = warmupControllers[side].onPitcherEntered(value);
        if (warmupOutcome?.staminaPenalty > 0) {
          const targetEntry = bullpens[side].staff.find(p => p.playerUid === value);
          if (targetEntry) {
            targetEntry.arrival = Math.min(99, (targetEntry.arrival ?? 0) + warmupOutcome.staminaPenalty);
            if (Number.isFinite(targetEntry.stamina)) {
              targetEntry.stamina = Math.max(1, targetEntry.stamina - Math.round(warmupOutcome.staminaPenalty * 0.35));
            }
          }
        }
        state = changeCareerPitcher(state, bullpens, value);
        activeWarmupEffects[side] = warmupOutcome?.modifier ?? null;
        syncWarmup(beforeLen);
        return state;
      }
      if (type === 'visit') {
        if (!inField) throw new Error('Solo el equipo defensivo puede visitar el montículo.');
        state = applyMatchAction(state, { type: 'CAREER_MOUND_VISIT' });
        syncWarmup(beforeLen);
        return state;
      }
      if (type === 'intentional-walk') {
        if (!inField) throw new Error('Solo el equipo defensivo puede otorgar base intencional.');
        const started = state.status === 'PRE_GAME' ? applyMatchAction(state, { type: 'START_MATCH' }) : state;
        state = applyMatchAction(started, { type: 'CAREER_INTENTIONAL_WALK' });
        syncWarmup(beforeLen);
        resetPendingStep();
        return state;
      }
      if (type === 'defensive-swap') {
        if (!inField) throw new Error('Solo puedes intercambiar posiciones defensivas estando en el terreno.');
        const started = state.status === 'PRE_GAME' ? applyMatchAction(state, { type: 'START_MATCH' }) : state;
        const { roleA, roleB } = value ?? {};
        state = applyMatchAction(started, { type: 'CAREER_DEFENSIVE_SWAP', teamUid: tUid, roleA, roleB });
        return state;
      }
      if (type === 'substitution') {
        const started = state.status === 'PRE_GAME' ? applyMatchAction(state, { type: 'START_MATCH' }) : state;
        const { kind, base, role, playerUid } = value ?? {};
        state = applyMatchAction(started, {
          type: 'CAREER_SUBSTITUTE',
          kind,
          base,
          role,
          playerUid,
          bench: { teamUid: tUid, players: benches[side] }
        });
        syncWarmup(beforeLen);
        return state;
      }
      throw new Error('Decisión inmediata no disponible.');
    },
    submitStepIntent(side, intent = {}) {
      if (!['home', 'away'].includes(side)) throw new Error('Solo los managers activos pueden enviar órdenes.');
      if (state.status === 'FINISHED') throw new Error('El partido ya terminó.');
      const fSide = fieldingSide(state);
      if (side === fSide) {
        pendingIntents.fielding = {
          pitchType: intent.pitchType || 'AUTO',
          target: intent.target || 'EDGE',
          careerDefense: intent.careerDefense || undefined
        };
      } else {
        pendingIntents.batting = {
          approach: intent.approach || 'NORMAL',
          careerCall: intent.careerCall || undefined,
          stealBase: intent.stealBase || undefined
        };
      }
      const bothLocked = Boolean(pendingIntents.fielding && pendingIntents.batting);
      if (bothLocked) {
        executeResolution();
      }
      return { resolved: bothLocked, state };
    },
    forceResolveOnTimeout() {
      if (state.status === 'FINISHED') return { resolved: false, state };
      executeResolution();
      return { resolved: true, state };
    },
    requestTacticalPause(side) {
      if (!['home', 'away'].includes(side)) throw new Error('Solo los managers activos pueden pausar.');
      if (activePause) throw new Error('Ya hay una pausa táctica activa.');
      if ((pausesLeft[side] ?? 0) <= 0) throw new Error('Ya agotaste tus 2 pausas tácticas de este partido.');
      pausesLeft[side]--;
      const now = nowFn();
      activePause = {
        side,
        startedAt: now,
        expiresAt: now + 60000,
        remainingClockMs: Math.max(5000, stepDeadlineAt - now)
      };
      stepDeadlineAt = activePause.expiresAt;
      return activePause;
    },
    resumeTacticalPause(side) {
      if (!activePause) return null;
      if (side && activePause.side !== side) throw new Error('Solo quien pidió la pausa puede reanudarla antes de tiempo.');
      stepDeadlineAt = nowFn() + activePause.remainingClockMs;
      activePause = null;
      return { resumed: true, stepDeadlineAt };
    },
    getSnapshotForViewer(viewerRole = 'spectator') {
      const fSide = fieldingSide(state);
      const bSide = battingSide(state);
      const homeDec = decisionsForSide('home');
      const awayDec = decisionsForSide('away');
      const ownDec = viewerRole === 'home' ? homeDec : viewerRole === 'away' ? awayDec : null;

      return {
        stepCounter,
        paceMode,
        clockSec,
        stepDeadlineAt,
        pausesLeft: { ...pausesLeft },
        activePause: activePause ? { ...activePause } : null,
        fieldingSide: fSide,
        battingSide: bSide,
        locked: {
          fielding: Boolean(pendingIntents.fielding),
          batting: Boolean(pendingIntents.batting),
          home: fSide === 'home' ? Boolean(pendingIntents.fielding) : Boolean(pendingIntents.batting),
          away: fSide === 'away' ? Boolean(pendingIntents.fielding) : Boolean(pendingIntents.batting)
        },
        ownLockedIntent: viewerRole === fSide
          ? structuredClone(pendingIntents.fielding)
          : viewerRole === bSide
            ? structuredClone(pendingIntents.batting)
            : null,
        state: structuredClone(state),
        pitcherCondition: careerPitcherCondition(state, bullpens),
        lastAbsAnimation: structuredClone(lastAbsAnimation),
        decisions: ownDec,
        spectatorBullpen: viewerRole === 'spectator'
          ? {
              home: homeDec.bullpenWarmup.own,
              away: awayDec.bullpenWarmup.own
            }
          : null
      };
    }
  };
}
