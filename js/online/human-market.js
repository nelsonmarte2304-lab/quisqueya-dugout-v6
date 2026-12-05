import { clubPayrollFits } from '../league/ai-trades.js';
import { pruneBattingLineups } from '../league/batting-lineups.js';
import { seasonYear } from '../league/calendar-seasons.js';
import { teamOwnedDraftPicks, transferDraftPicks } from '../league/draft-picks.js';
import { assessFreeAgentOffer, availableNativeFreeAgents, signFreeAgent } from '../league/free-agency.js';
import { appendInboxMessageToAllOnlineHumans } from '../league/inbox.js';
import { availableInternationalImports, signInternationalImport } from '../league/international-imports.js';
import { IMPORT_TRADE_FORBIDDEN_MESSAGE, isImportPlayer } from '../league/rosters.js';
import { tradePlayerFields } from '../league/trade-player-groups.js';

const ROLE_SCORE_MULTIPLIER = Object.freeze({
  estrella: 1.12,
  titular: 1.05,
  rotacion: 1.0,
  banca: 0.92,
  profundidad: 0.9
});

function withoutPlayers(list, group) {
  return Array.isArray(list) && list.some(uid => group.includes(uid))
    ? list.filter(uid => !group.includes(uid))
    : list;
}

function cleanTeamAfterTrade(team, partner, outgoing, incoming) {
  const plan = team.rosterPlan;
  let rosterPlanPatch = {};
  if (plan) {
    const cleanMap = lists => Object.fromEntries(
      Object.entries(lists ?? {}).map(([d, arr]) => [d, withoutPlayers(arr, outgoing)])
    );
    const daily = cleanMap(plan.daily);
    const rosterPlan = { ...plan, weekly: cleanMap(plan.weekly), daily };
    if (plan.startingPitchers) {
      rosterPlan.startingPitchers = Object.fromEntries(
        Object.entries(plan.startingPitchers).filter(([, uid]) => !outgoing.includes(uid))
      );
    }
    if (plan.battingLineups) {
      rosterPlan.battingLineups = pruneBattingLineups(plan.battingLineups, daily);
    }
    rosterPlanPatch = { rosterPlan };
  }
  const updated = {
    ...team,
    candidatePlayerUids: [...withoutPlayers(team.candidatePlayerUids, outgoing), ...incoming],
    weeklyRosterUids: withoutPlayers(team.weeklyRosterUids ?? [], outgoing),
    dailyRosterUids: withoutPlayers(team.dailyRosterUids ?? [], outgoing),
    ...rosterPlanPatch
  };
  if (Array.isArray(team.untouchablePlayerUids)) {
    updated.untouchablePlayerUids = withoutPlayers(team.untouchablePlayerUids, outgoing);
  }
  if (Array.isArray(team.parallelRosterUids)) {
    updated.parallelRosterUids = withoutPlayers(team.parallelRosterUids, outgoing);
  }
  if (Array.isArray(team.startingRotationUids)) {
    updated.startingRotationUids = withoutPlayers(team.startingRotationUids, outgoing);
  }
  const incomingContracts = incoming.filter(uid => Object.hasOwn(partner.rosterContracts ?? {}, uid));
  if (team.rosterContracts || incomingContracts.length) {
    updated.rosterContracts = { ...team.rosterContracts };
    for (const uid of outgoing) delete updated.rosterContracts[uid];
    for (const uid of incomingContracts) updated.rosterContracts[uid] = partner.rosterContracts[uid];
  }
  if (team.marketWatchlist) {
    updated.marketWatchlist = withoutPlayers(team.marketWatchlist, incoming);
  }
  return updated;
}

export function createEmptyMarketQueue() {
  return {
    bids: [],
    humanTrades: []
  };
}

export function queueDailyMarketBid(marketQueue, {
  bidderUserId,
  teamUid,
  managerName = 'Mánager',
  targetKind = 'native_fa',
  playerUid,
  playerName = '',
  salaryPesos,
  years = 1,
  role = 'titular',
  submittedAt = new Date().toISOString()
}) {
  if (!teamUid || !playerUid) throw new Error('Selecciona el jugador y tu franquicia para enviar la oferta.');
  if (!['native_fa', 'import'].includes(targetKind)) throw new Error('Tipo de agente inválido.');
  const cleanSalary = Math.round(Number(salaryPesos) || 0);
  if (cleanSalary < 50000) throw new Error('El monto ofertado es demasiado bajo.');

  const queue = structuredClone(marketQueue ?? createEmptyMarketQueue());
  queue.bids = (queue.bids ?? []).filter(b => !(b.teamUid === teamUid && b.playerUid === playerUid));
  queue.bids.push({
    bidId: `bid_${teamUid}_${playerUid}_${Date.now()}`,
    bidderUserId,
    teamUid,
    managerName,
    targetKind,
    playerUid,
    playerName,
    salaryPesos: cleanSalary,
    years: Math.max(1, Math.min(3, Number(years) || 1)),
    role: ROLE_SCORE_MULTIPLIER[role] ? role : 'titular',
    submittedAt
  });
  return queue;
}

export function resolveDailyMarketBids(career, marketQueue, currentDate = '') {
  const bids = Array.isArray(marketQueue?.bids) ? marketQueue.bids : [];
  if (!bids.length) {
    return { career, marketQueue: { ...(marketQueue ?? {}), bids: [] }, resolutions: [] };
  }

  let next = career;
  const resolutions = [];
  const byPlayer = new Map();
  for (const bid of bids) {
    if (!byPlayer.has(bid.playerUid)) byPlayer.set(bid.playerUid, []);
    byPlayer.get(bid.playerUid).push(bid);
  }

  for (const [playerUid, playerBids] of byPlayer.entries()) {
    const ranked = [...playerBids].sort((a, b) => {
      const scoreA = a.salaryPesos * (ROLE_SCORE_MULTIPLIER[a.role] ?? 1);
      const scoreB = b.salaryPesos * (ROLE_SCORE_MULTIPLIER[b.role] ?? 1);
      return scoreB - scoreA || String(a.submittedAt).localeCompare(String(b.submittedAt));
    });

    let signedWinner = null;
    for (const candidate of ranked) {
      try {
        if (candidate.targetKind === 'import') {
          const available = availableInternationalImports(next).some(imp => imp.uid === playerUid);
          if (!available) break;
          const res = signInternationalImport(
            next,
            playerUid,
            { salaryMonthlyUsd: Math.max(4000, Math.round(candidate.salaryPesos / 58)), role: candidate.role },
            { teamUid: candidate.teamUid, date: currentDate }
          );
          next = res.career ?? res;
          signedWinner = candidate;
          break;
        } else {
          const available = availableNativeFreeAgents(next).some(a => a.uid === playerUid);
          if (!available) break;
          const scoped = { ...next, manager: { ...next.manager, currentTeamUid: candidate.teamUid } };
          const terms = { seasonCount: candidate.years, perSeasonPesos: candidate.salaryPesos, role: candidate.role };
          const assessment = assessFreeAgentOffer(scoped, playerUid, terms);
          if (assessment.walkedAway || candidate.salaryPesos < assessment.responseTerms.perSeasonPesos) continue;
          const signed = signFreeAgent(scoped, playerUid, assessment.responseTerms, assessment.responseTerms);
          next = { ...signed, manager: next.manager };
          signedWinner = candidate;
          break;
        }
      } catch {
        // Si excede presupuesto o roster de ese postor, pasa al siguiente mejor postor
      }
    }

    if (signedWinner) {
      const winnerTeamName = next.teams[signedWinner.teamUid]?.name ?? signedWinner.teamUid;
      const pName = next.players?.[playerUid]?.name || signedWinner.playerName || playerUid;
      next = appendInboxMessageToAllOnlineHumans(next, {
        id: `msg_bid_win_${playerUid}_${currentDate || Date.now()}`,
        date: currentDate || next.universe?.rosterCalendar?.[0]?.date || '2026-10-15',
        category: 'market',
        priority: 'normal',
        sender: 'Oficina de Liga · LIDOM',
        subject: `Puja resuelta: ${pName} firma con ${winnerTeamName}`,
        body: `${winnerTeamName} ganó la puja diaria por ${pName} con una oferta de RD$${signedWinner.salaryPesos.toLocaleString('en-US')} (${signedWinner.role}).`,
        read: false,
        resolved: true
      });
      resolutions.push({
        playerUid,
        playerName: pName,
        winnerTeamUid: signedWinner.teamUid,
        winnerUserId: signedWinner.bidderUserId,
        salaryPesos: signedWinner.salaryPesos,
        competingBids: ranked.length
      });
    }
  }

  return {
    career: next,
    marketQueue: { ...(marketQueue ?? {}), bids: [] },
    resolutions
  };
}

export function proposeHumanTrade(career, marketQueue, {
  fromUserId,
  fromTeamUid,
  toTeamUid,
  offeredPlayerUids = [],
  requestedPlayerUids = [],
  offeredPickIds = [],
  requestedPickIds = [],
  note = '',
  currentDate = ''
}) {
  if (!fromTeamUid || !toTeamUid || fromTeamUid === toTeamUid) {
    throw new Error('Selecciona dos franquicias distintas para proponer el cambio.');
  }
  const fromTeam = career.teams?.[fromTeamUid];
  const toTeam = career.teams?.[toTeamUid];
  if (!fromTeam || !toTeam) throw new Error('Franquicia inválida en la propuesta de cambio.');
  if (!offeredPlayerUids.length && !offeredPickIds.length) {
    throw new Error('Debes ofrecer al menos un jugador o pick de draft.');
  }
  if (!requestedPlayerUids.length && !requestedPickIds.length) {
    throw new Error('Debes solicitar al menos un jugador o pick de draft.');
  }

  for (const uid of offeredPlayerUids) {
    if (!fromTeam.candidatePlayerUids.includes(uid)) throw new Error('Uno de los jugadores ofrecidos ya no pertenece a tu club.');
    if (isImportPlayer(career.players[uid])) throw new Error(IMPORT_TRADE_FORBIDDEN_MESSAGE);
  }
  for (const uid of requestedPlayerUids) {
    if (!toTeam.candidatePlayerUids.includes(uid)) throw new Error('Uno de los jugadores solicitados ya no pertenece al club rival.');
    if (isImportPlayer(career.players[uid])) throw new Error(IMPORT_TRADE_FORBIDDEN_MESSAGE);
  }

  const fromOwnedPicks = new Set(teamOwnedDraftPicks(career, fromTeamUid).map(p => p.pickId));
  const toOwnedPicks = new Set(teamOwnedDraftPicks(career, toTeamUid).map(p => p.pickId));
  for (const pk of offeredPickIds) {
    if (!fromOwnedPicks.has(pk)) throw new Error(`No posees el pick ${pk}.`);
  }
  for (const pk of requestedPickIds) {
    if (!toOwnedPicks.has(pk)) throw new Error(`El club rival no posee el pick ${pk}.`);
  }

  if (!clubPayrollFits(career, fromTeam, toTeam, offeredPlayerUids, requestedPlayerUids)) {
    throw new Error('El intercambio supera el límite salarial permitido para una de las franquicias.');
  }

  const queue = structuredClone(marketQueue ?? createEmptyMarketQueue());
  const trade = {
    tradeId: `htr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    fromUserId,
    fromTeamUid,
    toTeamUid,
    offeredPlayerUids: [...new Set(offeredPlayerUids)],
    requestedPlayerUids: [...new Set(requestedPlayerUids)],
    offeredPickIds: [...new Set(offeredPickIds)],
    requestedPickIds: [...new Set(requestedPickIds)],
    note: String(note ?? '').trim().slice(0, 200),
    status: 'pending_partner',
    createdAt: currentDate || new Date().toISOString()
  };
  queue.humanTrades = [...(queue.humanTrades ?? []), trade];
  return { marketQueue: queue, trade };
}

function executeValidatedHumanTrade(career, trade, currentDate = '') {
  const { fromTeamUid, toTeamUid, offeredPlayerUids, requestedPlayerUids, offeredPickIds, requestedPickIds } = trade;
  const fromTeam = career.teams[fromTeamUid];
  const toTeam = career.teams[toTeamUid];

  for (const uid of offeredPlayerUids) {
    if (!fromTeam.candidatePlayerUids.includes(uid)) throw new Error('Un jugador ofrecido ya no está disponible.');
  }
  for (const uid of requestedPlayerUids) {
    if (!toTeam.candidatePlayerUids.includes(uid)) throw new Error('Un jugador solicitado ya no está disponible.');
  }
  if (!clubPayrollFits(career, fromTeam, toTeam, offeredPlayerUids, requestedPlayerUids)) {
    throw new Error('El intercambio excede la nómina permitida.');
  }

  const nextPlayers = { ...career.players };
  for (const uid of offeredPlayerUids) {
    if (nextPlayers[uid]) nextPlayers[uid] = { ...nextPlayers[uid], currentTeamUid: toTeamUid };
  }
  for (const uid of requestedPlayerUids) {
    if (nextPlayers[uid]) nextPlayers[uid] = { ...nextPlayers[uid], currentTeamUid: fromTeamUid };
  }

  let next = {
    ...career,
    players: nextPlayers,
    teams: {
      ...career.teams,
      [fromTeamUid]: cleanTeamAfterTrade(fromTeam, toTeam, offeredPlayerUids, requestedPlayerUids),
      [toTeamUid]: cleanTeamAfterTrade(toTeam, fromTeam, requestedPlayerUids, offeredPlayerUids)
    }
  };

  if (offeredPickIds.length || requestedPickIds.length) {
    next = transferDraftPicks(next, [
      ...offeredPickIds.map(pickId => ({ pickId, toTeamUid })),
      ...requestedPickIds.map(pickId => ({ pickId, toTeamUid: fromTeamUid }))
    ]);
  }

  const year = seasonYear(next.universe.seasonLabel);
  const history = next.universe.tradeHistory ?? [];
  const last = history.at(-1);
  let practiceThrough = last?.year === year ? last.practiceThrough : '';
  for (const club of Object.values(career.teams)) {
    for (const [d, sess] of Object.entries(club.trainingPlan ?? {})) {
      if (sess.completed && d > practiceThrough) practiceThrough = d;
    }
  }

  const tradeEntry = {
    year,
    teamUid: fromTeamUid,
    rivalUid: toTeamUid,
    ...(offeredPlayerUids.length && requestedPlayerUids.length
      ? tradePlayerFields({ offeredUids: offeredPlayerUids, requestedUids: requestedPlayerUids })
      : { offeredUids: offeredPlayerUids, requestedUids: requestedPlayerUids }),
    ...(offeredPickIds.length ? { offeredPickIds } : {}),
    ...(requestedPickIds.length ? { requestedPickIds } : {}),
    practiceThrough
  };

  next = {
    ...next,
    universe: {
      ...next.universe,
      tradeHistory: [...history, tradeEntry]
    }
  };

  next = appendInboxMessageToAllOnlineHumans(next, {
    id: `msg_htrade_done_${trade.tradeId}`,
    date: currentDate || next.universe?.rosterCalendar?.[0]?.date || '2026-10-15',
    category: 'market',
    priority: 'normal',
    sender: 'Comisionado · LIDOM Online',
    subject: `Cambio oficial entre managers: ${fromTeam.short} ↔ ${toTeam.short}`,
    body: `${fromTeam.name} y ${toTeam.name} completaron un traspaso directo en la Liga Online.`,
    read: false,
    resolved: true
  });

  return next;
}

export function respondHumanTrade(career, marketQueue, {
  tradeId,
  responderTeamUid,
  decision,
  commissionerVetoEnabled = false,
  currentDate = ''
}) {
  const queue = structuredClone(marketQueue ?? createEmptyMarketQueue());
  const idx = (queue.humanTrades ?? []).findIndex(t => t.tradeId === tradeId);
  if (idx < 0) throw new Error('Propuesta de cambio no encontrada.');
  const trade = queue.humanTrades[idx];
  if (trade.status !== 'pending_partner') throw new Error('Esta oferta ya fue respondida.');
  if (responderTeamUid && trade.toTeamUid !== responderTeamUid) {
    throw new Error('Solo la franquicia destinataria puede responder esta oferta.');
  }

  if (decision === 'reject') {
    queue.humanTrades[idx] = { ...trade, status: 'rejected', resolvedAt: currentDate || new Date().toISOString() };
    return { career, marketQueue: queue, trade: queue.humanTrades[idx], executed: false };
  }
  if (decision !== 'accept') {
    throw new Error('Decisión de cambio inválida.');
  }

  if (commissionerVetoEnabled) {
    queue.humanTrades[idx] = { ...trade, status: 'pending_commissioner', acceptedAt: currentDate || new Date().toISOString() };
    return { career, marketQueue: queue, trade: queue.humanTrades[idx], executed: false };
  }

  const nextCareer = executeValidatedHumanTrade(career, trade, currentDate);
  queue.humanTrades[idx] = { ...trade, status: 'completed', resolvedAt: currentDate || new Date().toISOString() };
  return { career: nextCareer, marketQueue: queue, trade: queue.humanTrades[idx], executed: true };
}

export function resolveCommissionerTradeVeto(career, marketQueue, {
  tradeId,
  approved,
  currentDate = ''
}) {
  const queue = structuredClone(marketQueue ?? createEmptyMarketQueue());
  const idx = (queue.humanTrades ?? []).findIndex(t => t.tradeId === tradeId);
  if (idx < 0) throw new Error('Cambio pendiente no encontrado.');
  const trade = queue.humanTrades[idx];
  if (trade.status !== 'pending_commissioner') throw new Error('Este cambio no está esperando revisión del Comisionado.');

  if (!approved) {
    queue.humanTrades[idx] = { ...trade, status: 'vetoed', resolvedAt: currentDate || new Date().toISOString() };
    return { career, marketQueue: queue, trade: queue.humanTrades[idx], executed: false };
  }

  const nextCareer = executeValidatedHumanTrade(career, trade, currentDate);
  queue.humanTrades[idx] = { ...trade, status: 'completed', resolvedAt: currentDate || new Date().toISOString() };
  return { career: nextCareer, marketQueue: queue, trade: queue.humanTrades[idx], executed: true };
}
