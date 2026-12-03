import { careerCatcherUid } from './career-steal-ratings.js';

export const ABS_INITIAL_CHALLENGES = 2;
export const ABS_BORDERLINE_MARGIN = 0.085;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function computeLaserPoint(pitch, trueZone) {
  const rolls = pitch?.rolls ?? [];
  const u1 = Number.isFinite(rolls[2]) ? clamp(rolls[2], 0, 0.999999) : 0.5;
  const u2 = Number.isFinite(rolls[4]) ? clamp(rolls[4], 0, 0.999999) : 0.5;
  const edge = Math.floor(((Number.isFinite(rolls[1]) ? rolls[1] : 0.5) * 4)) % 4;

  // Caja oficial de strike en el visor: X [30..70], Y [24..76]
  if (trueZone === 'IN_ZONE') {
    if (edge === 0) return { x: Math.round((31 + u1 * 3) * 10) / 10, y: Math.round((27 + u2 * 46) * 10) / 10 };
    if (edge === 1) return { x: Math.round((66 + u1 * 3) * 10) / 10, y: Math.round((27 + u2 * 46) * 10) / 10 };
    if (edge === 2) return { x: Math.round((33 + u1 * 34) * 10) / 10, y: Math.round((25 + u2 * 3) * 10) / 10 };
    return { x: Math.round((33 + u1 * 34) * 10) / 10, y: Math.round((72 + u2 * 3) * 10) / 10 };
  }
  if (edge === 0) return { x: Math.round((25 + u1 * 3.5) * 10) / 10, y: Math.round((25 + u2 * 50) * 10) / 10 };
  if (edge === 1) return { x: Math.round((71.5 + u1 * 3.5) * 10) / 10, y: Math.round((25 + u2 * 50) * 10) / 10 };
  if (edge === 2) return { x: Math.round((31 + u1 * 38) * 10) / 10, y: Math.round((19 + u2 * 3.5) * 10) / 10 };
  return { x: Math.round((31 + u1 * 38) * 10) / 10, y: Math.round((77.5 + u2 * 3.5) * 10) / 10 };
}

export function evaluateBorderlinePitch(pitch, calledOutcome, homeUmpire = null, { absZoneReadBonus = 0 } = {}) {
  if (!['CALLED_STRIKE', 'BALL'].includes(calledOutcome) || !pitch) {
    return {
      borderline: false,
      calledOutcome,
      trueZone: pitch?.actualZone ?? 'OUT_ZONE',
      overturned: false,
      finalOutcome: calledOutcome,
      distance: 1,
      marginMm: null,
      marginLabel: '',
      laserPoint: null
    };
  }

  const locRoll = Number.isFinite(pitch.rolls?.[1]) ? pitch.rolls[1] : 0.5;
  const zoneProb = Number.isFinite(pitch.locationProbability) ? pitch.locationProbability : 0.5;
  const trueZoneProb = Number.isFinite(pitch.trueLocationProbability) ? pitch.trueLocationProbability : zoneProb;
  const distance = Math.abs(locRoll - zoneProb);
  const borderline = distance <= ABS_BORDERLINE_MARGIN;

  let trueZone = calledOutcome === 'CALLED_STRIKE' ? 'IN_ZONE' : 'OUT_ZONE';
  if (borderline) {
    const umpireBiasedCall = (locRoll < zoneProb) !== (locRoll < trueZoneProb);
    if (umpireBiasedCall) {
      trueZone = locRoll < trueZoneProb ? 'IN_ZONE' : 'OUT_ZONE';
    } else {
      const errorRate = homeUmpire?.zoneBias?.borderlineErrorRate ?? 0.18;
      const proximityFactor = 1 - (distance / ABS_BORDERLINE_MARGIN) * 0.45;
      const effectiveErrorProb = clamp(errorRate * proximityFactor + absZoneReadBonus * 0.2, 0.05, 0.55);
      const errRoll = Number.isFinite(pitch.rolls?.[3]) ? pitch.rolls[3] : 0.5;
      if (errRoll < effectiveErrorProb) {
        trueZone = calledOutcome === 'CALLED_STRIKE' ? 'OUT_ZONE' : 'IN_ZONE';
      }
    }
  }

  const overturned = (calledOutcome === 'CALLED_STRIKE' && trueZone === 'OUT_ZONE')
    || (calledOutcome === 'BALL' && trueZone === 'IN_ZONE');
  const finalOutcome = overturned
    ? (calledOutcome === 'CALLED_STRIKE' ? 'BALL' : 'CALLED_STRIKE')
    : calledOutcome;
  const marginMm = Math.max(1, Math.min(12, Math.round(1 + (distance / ABS_BORDERLINE_MARGIN) * 11)));
  const marginLabel = trueZone === 'IN_ZONE'
    ? `${marginMm} mm dentro de la zona`
    : `${marginMm} mm fuera de la zona`;

  return {
    borderline,
    calledOutcome,
    trueZone,
    overturned,
    finalOutcome,
    distance: Math.round(distance * 10000) / 10000,
    marginMm,
    marginLabel,
    laserPoint: computeLaserPoint(pitch, trueZone)
  };
}

export function shouldAutoTriggerAbs(evaluation, { count = { balls: 0, strikes: 0 }, isUserTeam = false, remainingChallenges = 0, absZoneReadBonus = 0, playerVision = 50, rolls = [] } = {}) {
  if (!evaluation?.borderline || remainingChallenges <= 0) return false;
  const triggerRoll = Number.isFinite(rolls?.[4]) ? rolls[4] : 0.5;
  const highLeverage = (evaluation.calledOutcome === 'CALLED_STRIKE' && count?.strikes === 2)
    || (evaluation.calledOutcome === 'BALL' && count?.balls === 3);
  const visionNorm = clamp((Number.isFinite(playerVision) ? playerVision : 50) - 50, -30, 49) / 50;

  // Los jugadores piden el reto por su cuenta según la situación y su visión/disciplina de zona.
  void isUserTeam;
  let prob;
  if (evaluation.overturned) {
    prob = (highLeverage ? 0.68 : 0.48) + visionNorm * 0.22;
    if (absZoneReadBonus > 0) {
      prob += absZoneReadBonus * 0.6;
    }
    prob = clamp(prob, 0.25, 0.92);
  } else {
    prob = (highLeverage ? 0.11 : 0.05) - visionNorm * 0.04;
    if (absZoneReadBonus > 0) {
      prob -= absZoneReadBonus * 0.3;
    }
    prob = clamp(prob, 0.02, 0.22);
  }
  return triggerRoll < prob;
}

export function challengerInfoForPitch(state, calledOutcome) {
  const battingSide = state.half === 'TOP' ? 'away' : 'home';
  const fieldingSide = state.half === 'TOP' ? 'home' : 'away';
  if (calledOutcome === 'CALLED_STRIKE') {
    const batter = state.teams[battingSide].lineup[state.battingOrderIndex[battingSide]];
    return {
      challengerRole: 'BATTER',
      challengerSide: battingSide,
      challengerUid: batter?.playerUid ?? 'batter',
      challengerName: batter?.name ?? 'Bateador'
    };
  }
  const catcherUid = careerCatcherUid(state.teams[fieldingSide]);
  const catcherSlot = catcherUid
    ? state.teams[fieldingSide].lineup.find(p => p.playerUid === catcherUid)
    : state.teams[fieldingSide].lineup.find(p => p.position === 'C');
  return {
    challengerRole: 'CATCHER',
    challengerSide: fieldingSide,
    challengerUid: catcherSlot?.playerUid ?? catcherUid ?? 'catcher',
    challengerName: catcherSlot?.name ?? 'Receptor'
  };
}
