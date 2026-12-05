import { createCareer } from '../core/game-state.js';
import { completeCareerRosters } from '../league/automatic-rosters.js';
import { careerPitcherRole } from '../league/career-pitcher-roles.js';
import { tradePlayerOvr } from '../league/trade-evaluation.js';

export const EXPRESS_DRAFT_ROUNDS = 16;
export const EXPRESS_BATTER_SLOTS = Object.freeze(['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH']);

const IF_POSITIONS = new Set(['1B', '2B', '3B', 'SS', 'IF']);
const OF_POSITIONS = new Set(['LF', 'CF', 'RF', 'OF']);

function canCoverBatterSlot(player, slot) {
  if (!player || player.listedPosition === 'P') return false;
  if (slot === 'DH') return true;
  const primary = String(player.listedPosition ?? '').toUpperCase();
  const sec = (player.posicionesSecundarias ?? []).map(s => String(s).toUpperCase());
  const all = new Set([primary, ...sec]);
  if (all.has(slot)) return true;
  if (slot === 'C') return false;
  if (['1B', '2B', '3B', 'SS'].includes(slot) && [...all].some(p => IF_POSITIONS.has(p))) return true;
  if (['LF', 'CF', 'RF'].includes(slot) && [...all].some(p => OF_POSITIONS.has(p))) return true;
  return false;
}

function assignBestBatterSlot(rosterEntry, player) {
  const openSlots = EXPRESS_BATTER_SLOTS.filter(s => !rosterEntry.lineupSlots[s]);
  if (!openSlots.length) return 'BENCH';
  const exact = openSlots.find(s => s !== 'DH' && String(player.listedPosition).toUpperCase() === s);
  if (exact) return exact;
  const compatible = openSlots.find(s => s !== 'DH' && canCoverBatterSlot(player, s));
  if (compatible) return compatible;
  if (openSlots.includes('DH')) return 'DH';
  return 'BENCH';
}

function remainingNeedsForSide(sideState) {
  const missingLineup = EXPRESS_BATTER_SLOTS.filter(s => !sideState.lineupSlots[s]);
  const missingSp = sideState.spUid ? 0 : 1;
  const missingRp = Math.max(0, 4 - sideState.relieverUids.length);
  const missingBench = Math.max(0, 2 - sideState.benchUids.length);
  return { missingLineup, missingSp, missingRp, missingBench };
}

function isPickLegalForSide(sideState, player, pitcherRole) {
  const needs = remainingNeedsForSide(sideState);
  const picksLeft = EXPRESS_DRAFT_ROUNDS - sideState.picks.length;
  const mandatoryLeft = needs.missingLineup.length + needs.missingSp + needs.missingRp;

  if (player.listedPosition === 'P') {
    if (pitcherRole === 'SP' && needs.missingSp > 0) return true;
    if (needs.missingRp > 0) return true;
    if (needs.missingSp > 0) return true;
    return false;
  }

  // Bateador
  if (needs.missingLineup.length > 0) {
    const canFillMissing = needs.missingLineup.some(slot => canCoverBatterSlot(player, slot));
    if (canFillMissing) return true;
    if (picksLeft > mandatoryLeft && needs.missingBench > 0) return true;
    return false;
  }
  return needs.missingBench > 0;
}

export function buildSnakeOrder(rounds = EXPRESS_DRAFT_ROUNDS) {
  const order = [];
  for (let r = 0; r < rounds; r++) {
    if (r % 2 === 0) {
      order.push('away', 'home');
    } else {
      order.push('home', 'away');
    }
  }
  return order;
}

export function createExpressDraftState({
  catalog,
  homeUserId,
  awayUserId,
  homeTeamUid = 'team_licey',
  awayTeamUid = 'team_aguilas',
  pickTimerSec = 20
}) {
  if (!catalog?.players?.length) throw new Error('Catálogo requerido para iniciar el Draft Express.');
  const pool = catalog.players
    .map(p => {
      const ovr = tradePlayerOvr(p.playerUid) ?? p.legacyRatings?.ovr ?? 65;
      const pRole = p.listedPosition === 'P' ? careerPitcherRole(p.playerUid) : null;
      return {
        playerUid: p.playerUid,
        name: p.name,
        listedPosition: p.listedPosition,
        posicionesSecundarias: p.posicionesSecundarias ?? [],
        sourceTeamId: p.sourceTeamId,
        bateo: p.bateo ?? 'D',
        lanzamiento: p.lanzamiento ?? 'D',
        pitcherRole: pRole,
        ovr
      };
    })
    .sort((a, b) => b.ovr - a.ovr || a.name.localeCompare(b.name));

  const emptySide = (userId, teamUid) => ({
    userId,
    teamUid,
    picks: [],
    lineupSlots: Object.fromEntries(EXPRESS_BATTER_SLOTS.map(s => [s, null])),
    spUid: null,
    relieverUids: [],
    benchUids: []
  });

  const turnOrder = buildSnakeOrder(EXPRESS_DRAFT_ROUNDS);
  return {
    status: 'drafting',
    pickTimerSec,
    turnIndex: 0,
    totalPicks: turnOrder.length,
    turnOrder,
    draftedSet: [],
    pool,
    sides: {
      home: emptySide(homeUserId, homeTeamUid),
      away: emptySide(awayUserId, awayTeamUid)
    },
    history: []
  };
}

export function currentExpressDraftTurn(draft) {
  if (!draft || draft.status === 'completed' || draft.turnIndex >= draft.totalPicks) return null;
  const sideKey = draft.turnOrder[draft.turnIndex];
  const side = draft.sides[sideKey];
  return {
    turnIndex: draft.turnIndex,
    pickNumber: draft.turnIndex + 1,
    round: Math.floor(draft.turnIndex / 2) + 1,
    sideKey,
    userId: side.userId,
    teamUid: side.teamUid,
    needs: remainingNeedsForSide(side)
  };
}

export function eligibleExpressPoolForCurrentTurn(draft) {
  const turn = currentExpressDraftTurn(draft);
  if (!turn) return [];
  const taken = new Set(draft.draftedSet);
  const sideState = draft.sides[turn.sideKey];
  const available = draft.pool.filter(p => !taken.has(p.playerUid));
  const strictLegal = available.filter(p => isPickLegalForSide(sideState, p, p.pitcherRole));
  return strictLegal.length ? strictLegal : available;
}

export function makeExpressDraftPick(draft, { userId, playerUid }) {
  const turn = currentExpressDraftTurn(draft);
  if (!turn) throw new Error('El Draft Express ya concluyó.');
  if (userId && turn.userId !== userId) throw new Error('Aún no es tu turno en el Draft Express.');
  if (draft.draftedSet.includes(playerUid)) throw new Error('Ese jugador ya fue seleccionado.');

  const eligible = eligibleExpressPoolForCurrentTurn(draft);
  const picked = eligible.find(p => p.playerUid === playerUid);
  if (!picked) {
    throw new Error('Ese jugador no cubre las posiciones obligatorias restantes de tu roster Express.');
  }

  const next = structuredClone(draft);
  const side = next.sides[turn.sideKey];
  let assignedRole = '';

  if (picked.listedPosition === 'P') {
    if (!side.spUid && picked.pitcherRole === 'SP') {
      side.spUid = picked.playerUid;
      assignedRole = 'SP';
    } else if (side.relieverUids.length < 4) {
      side.relieverUids.push(picked.playerUid);
      assignedRole = 'RP';
    } else {
      side.spUid = picked.playerUid;
      assignedRole = 'SP';
    }
  } else {
    const slot = assignBestBatterSlot(side, picked);
    if (slot === 'BENCH') {
      side.benchUids.push(picked.playerUid);
      assignedRole = 'BENCH';
    } else {
      side.lineupSlots[slot] = picked.playerUid;
      assignedRole = slot;
    }
  }

  side.picks.push({ playerUid: picked.playerUid, name: picked.name, role: assignedRole, ovr: picked.ovr });
  next.draftedSet.push(picked.playerUid);
  next.history.push({
    pickNumber: turn.pickNumber,
    round: turn.round,
    side: turn.sideKey,
    userId: turn.userId,
    playerUid: picked.playerUid,
    name: picked.name,
    role: assignedRole,
    ovr: picked.ovr
  });
  next.turnIndex++;
  if (next.turnIndex >= next.totalPicks) {
    next.status = 'completed';
  }
  return next;
}

export function autoPickExpressDraftTurn(draft) {
  const turn = currentExpressDraftTurn(draft);
  if (!turn) return draft;
  const eligible = eligibleExpressPoolForCurrentTurn(draft);
  if (!eligible.length) throw new Error('No quedan jugadores elegibles en el Draft Express.');
  return makeExpressDraftPick(draft, { userId: turn.userId, playerUid: eligible[0].playerUid });
}

export function buildOnlineDuelMatchSetup({
  catalog,
  decisions,
  reviewByUid,
  homeTeamUid = 'team_licey',
  awayTeamUid = 'team_aguilas',
  expressDraft = null
}) {
  const homeShort = homeTeamUid.replace(/^team_/, '');
  let career = createCareer({ managerName: 'Online LIDOM', teamId: homeShort, catalog, decisions });
  const firstRound = career.universe.rosterCalendar[0];
  const date = firstRound.date;
  const fixture = {
    gameId: `online-duel-${Date.now()}`,
    date,
    week: firstRound.week,
    homeTeamUid,
    awayTeamUid
  };

  if (!expressDraft) {
    career = completeCareerRosters(career, { date, reviewByUid }).career;
    return { career, fixture };
  }

  if (expressDraft.status !== 'completed') {
    throw new Error('El Draft Express debe completarse antes de iniciar el partido.');
  }

  const nextTeams = { ...career.teams };
  for (const sideKey of ['home', 'away']) {
    const draftSide = expressDraft.sides[sideKey];
    const tUid = sideKey === 'home' ? homeTeamUid : awayTeamUid;
    const baseTeam = nextTeams[tUid];
    const lineup = EXPRESS_BATTER_SLOTS.map(pos => ({
      position: pos,
      playerUid: draftSide.lineupSlots[pos]
    }));
    const allPickedUids = draftSide.picks.map(p => p.playerUid);
    const spUid = draftSide.spUid || draftSide.relieverUids[0];
    nextTeams[tUid] = {
      ...baseTeam,
      candidatePlayerUids: allPickedUids,
      weeklyRosterUids: allPickedUids,
      dailyRosterUids: allPickedUids,
      startingRotationUids: [spUid, ...draftSide.relieverUids],
      generalLineup: lineup,
      rosterPlan: {
        ...(baseTeam.rosterPlan ?? {}),
        weekly: { ...(baseTeam.rosterPlan?.weekly ?? {}), [firstRound.week]: allPickedUids },
        daily: { ...(baseTeam.rosterPlan?.daily ?? {}), [date]: allPickedUids },
        startingPitchers: { ...(baseTeam.rosterPlan?.startingPitchers ?? {}), [date]: spUid },
        battingLineups: { ...(baseTeam.rosterPlan?.battingLineups ?? {}), [date]: lineup }
      }
    };
  }

  career = { ...career, teams: nextTeams };
  return { career, fixture };
}
