/**
 * Quisqueya Dugout V6 · Bloque 20 · Instant Replay (Reglamento LIDOM).
 * Cada dirigente dispone de 2 retos por partido sobre jugadas cerradas.
 * Módulo puro y determinista.
 */

export const REPLAY_INITIAL_CHALLENGES = 2;

const REVIEWABLE_RESULTS = new Set([
  'GROUND_OUT', 'FIELDERS_CHOICE', 'DOUBLE_PLAY', 'LINE_OUT',
  'SINGLE', 'DOUBLE'
]);

const REVIEWABLE_RUNNER_OUTCOMES = new Set([
  'CAUGHT_STEALING', 'OUT_AT_SECOND', 'OUT_AT_THIRD', 'OUT_AT_HOME', 'PICKOFF_OUT'
]);

export function detectReviewablePlay(state) {
  if (!state || state.status !== 'IN_PROGRESS' || state.pendingContact) return null;
  const events = state.events ?? [];
  const lastHalfIdx = events.findLastIndex(e => e.type === 'HALF_STARTED');
  const slice = lastHalfIdx >= 0 ? events.slice(lastHalfIdx + 1) : events;
  if (!slice.length) return null;

  const alreadyReviewed = slice.some(e => e.type === 'REPLAY_CHALLENGE_RESOLVED' && e.sequence >= (slice.at(-2)?.sequence ?? 0));
  if (alreadyReviewed) return null;

  for (let i = slice.length - 1; i >= Math.max(0, slice.length - 4); i--) {
    const ev = slice[i];
    if (ev.type === 'REPLAY_CHALLENGE_RESOLVED') return null;
    if (ev.type === 'RUNNER_EVENT' && (ev.outcome?.startsWith('CAUGHT_STEALING_') || REVIEWABLE_RUNNER_OUTCOMES.has(ev.outcome))) {
      const batSide = state.half === 'TOP' ? 'away' : 'home';
      return {
        playType: 'TAG_PLAY',
        label: 'Jugada cerrada en las bases (out/quieto)',
        challengerSide: batSide,
        targetUid: ev.runnerUid ?? null,
        eventSequence: ev.sequence
      };
    }
    if (ev.type === 'PLATE_APPEARANCE_ENDED' && REVIEWABLE_RESULTS.has(ev.result)) {
      const batSide = state.half === 'TOP' ? 'away' : 'home';
      const defSide = state.half === 'TOP' ? 'home' : 'away';
      const isOut = ['GROUND_OUT', 'FIELDERS_CHOICE', 'DOUBLE_PLAY', 'LINE_OUT'].includes(ev.result);
      // Determinar determinísticamente si la jugada fue lo suficientemente cerrada para reto (~30%)
      const hash = Math.abs(((ev.sequence ?? 1) * 2654435761) >>> 0) % 10;
      if (hash > 3) return null;
      return {
        playType: isOut ? 'CLOSE_OUT_FIRST' : 'SAFE_CALL_FIRST',
        label: isOut ? 'Out cerrado en primera base' : 'Quieto cerrado en base',
        challengerSide: isOut ? batSide : defSide,
        targetUid: ev.batterUid ?? null,
        eventSequence: ev.sequence
      };
    }
  }
  return null;
}

export function resolveReplayChallenge(state, challengerSide) {
  if (!state || state.status !== 'IN_PROGRESS') {
    throw Error('El Replay solo puede solicitarse con el partido en curso.');
  }
  const challenges = {
    home: state.replayChallenges?.home ?? REPLAY_INITIAL_CHALLENGES,
    away: state.replayChallenges?.away ?? REPLAY_INITIAL_CHALLENGES
  };
  if ((challenges[challengerSide] ?? 0) <= 0) {
    throw Error('No quedan retos de Replay disponibles para este equipo.');
  }
  const reviewable = state.pendingReplayReview ?? detectReviewablePlay(state);
  if (!reviewable) {
    throw Error('No hay una jugada cerrada reciente disponible para revisar.');
  }

  const seed = ((state.rngState ?? 0x9e3779b9) ^ ((reviewable.eventSequence ?? 1) * 1664525)) >>> 0;
  const overturned = (seed % 100) < 38;

  const next = {
    ...state,
    replayChallenges: {
      ...challenges,
      [challengerSide]: overturned ? challenges[challengerSide] : Math.max(0, challenges[challengerSide] - 1)
    },
    pendingReplayReview: null,
    bases: { ...state.bases },
    events: [...state.events]
  };

  let summary = overturned ? 'Decisión REVERTIDA tras revisión de Replay.' : 'Decisión CONFIRMADA en el terreno.';
  if (overturned) {
    if ((reviewable.playType === 'CLOSE_OUT_FIRST' || reviewable.playType === 'TAG_PLAY') && next.outs > 0) {
      next.outs = Math.max(0, next.outs - 1);
      const defSide = next.half === 'BOTTOM' ? 'away' : 'home';
      const alreadyOnBase = ['first', 'second', 'third'].some(b => next.bases[b]?.playerUid === reviewable.targetUid);
      if (!next.bases.first && reviewable.targetUid && !alreadyOnBase) {
        next.bases.first = {
          playerUid: reviewable.targetUid,
          automatic: false,
          responsiblePitcherUid: next.activePitchers?.[defSide] ?? null
        };
      }
      summary = 'REVERTIDA: Corredor declarado QUIETO en la almohadilla.';
    } else if (reviewable.playType === 'SAFE_CALL_FIRST' && next.outs < 2 && next.bases.first) {
      next.bases.first = null;
      next.outs = Math.min(2, next.outs + 1);
      summary = 'REVERTIDA: Corredor declarado OUT tras revisión.';
    }
  }

  const seq = next.events.length + 1;
  next.nextSequence = seq + 1;
  next.events.push({
    eventId: `${next.matchId}:${seq}`,
    sequence: seq,
    type: 'REPLAY_CHALLENGE_RESOLVED',
    inning: next.inning,
    half: next.half,
    challengerSide,
    playType: reviewable.playType,
    overturned,
    remainingChallenges: next.replayChallenges[challengerSide],
    summary
  });

  return next;
}
