import {readManagerProfile} from '../core/manager-profile.js';
import {pruneBattingLineups} from './batting-lineups.js';
import {seasonYear} from './calendar-seasons.js';
import {playerAgeInSeason} from './player-ages.js';
import {careerStandings} from './career-games.js';
import {
  clubPayrollFits,
  hasSafePostTradeDepth
} from './ai-trades.js';
import {
  classifyTradePlayerTier,
  computeTeamNeeds,
  playerNeedGroups,
  tradeContextMultiplier
} from './trade-intelligence.js';
import {
  draftPickOwnerById,
  draftPickValue,
  formatDraftPickLabel,
  parseDraftPickId,
  teamOwnedDraftPicks,
  transferDraftPicks
} from './draft-picks.js';
import {pickMediaOutlet} from './media-ecosystem.js';
import {contractForYear,payrollBudgetYears,payrollForYear} from './roster-contracts.js';
import {IMPORT_TRADE_FORBIDDEN_MESSAGE,isImportPlayer} from './rosters.js';
import {generateSocialPostsForEvent} from './social-feed.js';
import {TRADE_BASE_RATING,tradePlayerOvr} from './trade-evaluation.js';
import {tradePlayerFields,tradePlayerGroups} from './trade-player-groups.js';

export const MAX_NEGOTIATION_PLAYERS = 4;
export const MAX_NEGOTIATION_PICKS = 3;

function hashSeed(text){
  let h = 2166136261;
  const str = String(text ?? '');
  for(let i = 0; i < str.length; i++){
    h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  }
  return (h >>> 0) || 1;
}

export function addCalendarDays(isoDate, days){
  const base = typeof isoDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(isoDate)
    ? isoDate
    : '2026-10-15';
  const dt = new Date(`${base}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function uniqueStrings(list){
  return [...new Set((Array.isArray(list) ? list : []).filter(v => typeof v === 'string' && v.length > 0))];
}

function withoutPlayers(list, group){
  return Array.isArray(list) && list.some(uid => group.includes(uid))
    ? list.filter(uid => !group.includes(uid))
    : list;
}

function removeFromPlans(team, outgoing){
  const plan = team.rosterPlan;
  if(!plan) return {};
  const clean = lists => Object.fromEntries(
    Object.entries(lists ?? {}).map(([date, list]) => [date, withoutPlayers(list, outgoing)])
  );
  const daily = clean(plan.daily);
  const rosterPlan = { ...plan, weekly: clean(plan.weekly), daily };
  if(plan.startingPitchers){
    rosterPlan.startingPitchers = Object.fromEntries(
      Object.entries(plan.startingPitchers).filter(([, uid]) => !outgoing.includes(uid))
    );
  }
  if(plan.battingLineups){
    rosterPlan.battingLineups = pruneBattingLineups(plan.battingLineups, daily);
  }
  return { rosterPlan };
}

function updateFranchiseAfterTrade(team, partner, outgoing, incoming){
  const updated = {
    ...team,
    candidatePlayerUids: [...withoutPlayers(team.candidatePlayerUids, outgoing), ...incoming],
    weeklyRosterUids: withoutPlayers(team.weeklyRosterUids ?? [], outgoing),
    dailyRosterUids: withoutPlayers(team.dailyRosterUids ?? [], outgoing),
    ...removeFromPlans(team, outgoing)
  };
  if(Array.isArray(team.untouchablePlayerUids)){
    updated.untouchablePlayerUids = withoutPlayers(team.untouchablePlayerUids, outgoing);
  }
  if(Array.isArray(team.parallelRosterUids)){
    updated.parallelRosterUids = withoutPlayers(team.parallelRosterUids, outgoing);
  }
  if(Array.isArray(team.startingRotationUids)){
    updated.startingRotationUids = withoutPlayers(team.startingRotationUids, outgoing);
  }
  if(team.tradeDraft){
    const groups = tradePlayerGroups(team.tradeDraft);
    const affected = new Set([...outgoing, ...incoming]);
    if(!groups || [...groups.offeredUids, ...groups.requestedUids].some(uid => affected.has(uid))){
      delete updated.tradeDraft;
    }
  }
  const incomingContracts = incoming.filter(uid => Object.hasOwn(partner.rosterContracts ?? {}, uid));
  if(team.rosterContracts || incomingContracts.length){
    updated.rosterContracts = { ...team.rosterContracts };
    for(const uid of outgoing) delete updated.rosterContracts[uid];
    for(const uid of incomingContracts) updated.rosterContracts[uid] = partner.rosterContracts[uid];
  }
  if(team.marketWatchlist){
    updated.marketWatchlist = withoutPlayers(team.marketWatchlist, incoming);
  }
  return updated;
}

export function teamTradeNeeds(career, teamUid){
  return computeTeamNeeds(career, teamUid);
}

export {classifyTradePlayerTier};

export function teamUntouchableUids(career, teamUid){
  const list = career?.teams?.[teamUid]?.untouchablePlayerUids;
  return Array.isArray(list) ? list : [];
}

export function toggleUntouchablePlayer(career, playerUid){
  const ownUid = career?.manager?.currentTeamUid;
  const team = career?.teams?.[ownUid];
  const player = career?.players?.[playerUid];
  if(!team || !player || !team.candidatePlayerUids?.includes(playerUid)){
    throw Error('Selecciona un jugador válido de tu franquicia.');
  }
  if(isImportPlayer(player)){
    throw Error(IMPORT_TRADE_FORBIDDEN_MESSAGE);
  }
  const current = teamUntouchableUids(career, ownUid);
  const exists = current.includes(playerUid);
  const nextList = exists ? current.filter(u => u !== playerUid) : [...current, playerUid];
  return {
    ...career,
    teams: {
      ...career.teams,
      [ownUid]: {
        ...team,
        untouchablePlayerUids: nextList
      }
    }
  };
}

function playerAssetValue(career, uid, targetNeeds = [], ownerTeamUid = null, receivingTeamUid = null){
  const p = career?.players?.[uid];
  if(!p || p.retired) return 0;
  const ovr = tradePlayerOvr(uid, career) ?? 60;
  const base = Math.max(2, ovr - TRADE_BASE_RATING + 4);
  const groups = playerNeedGroups(p, ovr);
  const topNeedMatch = targetNeeds[0] && groups.includes(targetNeeds[0].group);
  const anyNeedMatch = targetNeeds.some(n => groups.includes(n.group));
  const needBonus = topNeedMatch ? 4.0 : anyNeedMatch ? 2.5 : 0;
  const age = playerAgeInSeason(p, career) ?? 25;
  const ageBonus = age <= 24 ? 1.5 : age >= 34 ? -1.5 : 0;
  const tierInfo = classifyTradePlayerTier(career, uid, ownerTeamUid);
  const starPremium = tierInfo.isStarOrAce ? (ovr >= 85 ? 8.0 : 5.5) : 0;
  const ctxMult = tradeContextMultiplier(career, uid, receivingTeamUid);
  return Math.round((base + needBonus + ageBonus + starPremium) * ctxMult * 10) / 10;
}

function computePackagePayroll(career, team, rival, offeredPlayerUids, requestedPlayerUids){
  const year = seasonYear(career?.universe?.seasonLabel);
  if(!year) return { payroll: [], overBudget: [] };
  const contractTotal = (club, uids, season) => uids.reduce(
    (sum, uid) => sum + BigInt(contractForYear(club.rosterContracts?.[uid] ?? [], season)?.perSeasonPesos ?? 0),
    0n
  );
  const projection = (club, season, outgoing, incoming) => {
    const payroll = payrollForYear(club, season);
    const projected = payroll - outgoing + incoming;
    const limit = club.payrollBudgets?.[season];
    return { payroll, projected, overBudget: limit !== undefined && projected > BigInt(limit) };
  };
  const payroll = payrollBudgetYears(year).flatMap(season => {
    const outgoing = contractTotal(team, offeredPlayerUids, season);
    const incoming = contractTotal(rival, requestedPlayerUids, season);
    if(season !== year && !outgoing && !incoming) return [];
    return [{
      season,
      own: projection(team, season, outgoing, incoming),
      rival: projection(rival, season, incoming, outgoing)
    }];
  });
  const overBudget = payroll.flatMap(({ season, own, rival: their }) => [
    ...(own.overBudget ? [{ season, teamName: team.name }] : []),
    ...(their.overBudget ? [{ season, teamName: rival.name }] : [])
  ]);
  return { payroll, overBudget };
}

function validateProposalSides(career, teamUid, rivalTeamUid, rawProposal){
  const team = career?.teams?.[teamUid];
  const rival = career?.teams?.[rivalTeamUid];
  if(!team || !rival || teamUid === rivalTeamUid){
    return { ok: false, reason: 'Selecciona una franquicia rival válida.' };
  }
  const offeredPlayerUids = uniqueStrings(rawProposal?.offeredPlayerUids);
  const requestedPlayerUids = uniqueStrings(rawProposal?.requestedPlayerUids);
  const offeredPickIds = uniqueStrings(rawProposal?.offeredPickIds);
  const requestedPickIds = uniqueStrings(rawProposal?.requestedPickIds);

  if(offeredPlayerUids.length > MAX_NEGOTIATION_PLAYERS || requestedPlayerUids.length > MAX_NEGOTIATION_PLAYERS){
    return { ok: false, reason: `Máximo ${MAX_NEGOTIATION_PLAYERS} jugadores por franquicia en una negociación.` };
  }
  if(offeredPickIds.length > MAX_NEGOTIATION_PICKS || requestedPickIds.length > MAX_NEGOTIATION_PICKS){
    return { ok: false, reason: `Máximo ${MAX_NEGOTIATION_PICKS} picks del draft por franquicia en una negociación.` };
  }
  if((offeredPlayerUids.length + offeredPickIds.length) === 0 || (requestedPlayerUids.length + requestedPickIds.length) === 0){
    return { ok: false, reason: 'Incluye al menos un jugador nativo o un pick del draft en ambos lados de la mesa.' };
  }
  for(const uid of offeredPlayerUids){
    const p = career.players?.[uid];
    if(!p || p.retired || !team.candidatePlayerUids?.includes(uid)){
      return { ok: false, reason: 'Alguno de los jugadores ofrecidos ya no pertenece a tu franquicia.' };
    }
    if(isImportPlayer(p)){
      return { ok: false, reason: IMPORT_TRADE_FORBIDDEN_MESSAGE, importBlocked: true };
    }
  }
  for(const uid of requestedPlayerUids){
    const p = career.players?.[uid];
    if(!p || p.retired || !rival.candidatePlayerUids?.includes(uid)){
      return { ok: false, reason: 'Alguno de los jugadores solicitados ya no pertenece a la franquicia rival.' };
    }
    if(isImportPlayer(p)){
      return { ok: false, reason: IMPORT_TRADE_FORBIDDEN_MESSAGE, importBlocked: true };
    }
  }
  for(const pickId of offeredPickIds){
    if(!parseDraftPickId(pickId) || draftPickOwnerById(career, pickId) !== teamUid){
      return { ok: false, reason: 'Alguno de los picks ofrecidos ya no pertenece a tu franquicia.' };
    }
  }
  for(const pickId of requestedPickIds){
    if(!parseDraftPickId(pickId) || draftPickOwnerById(career, pickId) !== rivalTeamUid){
      return { ok: false, reason: 'Alguno de los picks solicitados ya no pertenece a la franquicia rival.' };
    }
  }
  return {
    ok: true,
    team,
    rival,
    offeredPlayerUids,
    offeredPickIds,
    requestedPlayerUids,
    requestedPickIds
  };
}

export function evaluatePreliminaryStance(career, proposal){
  const ownUid = career?.manager?.currentTeamUid;
  const rivalTeamUid = proposal?.rivalTeamUid;
  const check = validateProposalSides(career, ownUid, rivalTeamUid, proposal);
  if(!check.ok){
    return {
      stance: 'blocked',
      label: check.importBlocked ? 'Bloqueado por Reglamento LIDOM' : 'Mesa incompleta',
      detail: check.reason,
      ratio: 0,
      offeredValue: 0,
      requestedValue: 0,
      payrollOk: false,
      payroll: [],
      overBudget: [],
      blockedReason: check.reason
    };
  }
  const { team, rival, offeredPlayerUids, offeredPickIds, requestedPlayerUids, requestedPickIds } = check;
  const { payroll, overBudget } = computePackagePayroll(career, team, rival, offeredPlayerUids, requestedPlayerUids);
  const ownNeedsInfo = computeTeamNeeds(career, ownUid);
  const rivalNeedsInfo = computeTeamNeeds(career, rivalTeamUid);
  const ownNeeds = ownNeedsInfo.needs;
  const rivalNeeds = rivalNeedsInfo.needs;

  const offeredValue = Math.round((
    offeredPlayerUids.reduce((s, uid) => s + playerAssetValue(career, uid, rivalNeeds, ownUid, rivalTeamUid), 0)
    + offeredPickIds.reduce((s, id) => s + draftPickValue(career, id), 0)
  ) * 10) / 10;

  const requestedValue = Math.round((
    requestedPlayerUids.reduce((s, uid) => s + playerAssetValue(career, uid, ownNeeds, rivalTeamUid, ownUid), 0)
    + requestedPickIds.reduce((s, id) => s + draftPickValue(career, id), 0)
  ) * 10) / 10;

  if(overBudget.length){
    return {
      stance: 'blocked',
      label: 'Bloqueado por límite salarial',
      detail: `${overBudget[0].teamName} superaría su presupuesto disponible.`,
      ratio: 0,
      offeredValue,
      requestedValue,
      payrollOk: false,
      payroll,
      overBudget,
      blockedReason: `${overBudget[0].teamName} excede el presupuesto salarial permitido.`
    };
  }

  const requestedStars = requestedPlayerUids
    .map(uid => ({ uid, name: career.players?.[uid]?.name ?? uid, ...classifyTradePlayerTier(career, uid, rivalTeamUid) }))
    .filter(info => info.isStarOrAce);
  const totalOfferedAssets = offeredPlayerUids.length + offeredPickIds.length;
  const hasHighPick = offeredPickIds.some(id => {
    const parsed = parseDraftPickId(id);
    return parsed && parsed.round <= 2;
  });
  const hasImpactOrProspectOffer = offeredPlayerUids.some(uid => {
    const t = classifyTradePlayerTier(career, uid, ownUid);
    return t.ovr >= 72 || t.isProspect;
  });

  const starOneForOne = requestedStars.length > 0 && totalOfferedAssets < 2;
  const starPackageWeak = requestedStars.length > 0 && totalOfferedAssets >= 2 && !hasHighPick && offeredPlayerUids.length < 2 && !hasImpactOrProspectOffer;
  const requiredRatio = requestedStars.length > 0 && !rivalNeedsInfo.isOutOfContention ? 1.12 : 1.0;

  const rawRatio = requestedValue > 0 ? offeredValue / requestedValue : 1;
  const dispositionBonus = ownUid === career?.manager?.currentTeamUid
    ? (readManagerProfile(career).modifiers.tradeDispositionBonus ?? 0)
    : 0;
  let ratio = rawRatio + dispositionBonus;
  if(starOneForOne){
    ratio = Math.min(ratio, 0.65);
  }

  let stance = 'difficult';
  let label = 'Disposición inicial: Difícil';
  let detail = `La gerencia de ${rival.name} considera que el paquete está por debajo de lo que cede.`;
  if(starOneForOne){
    const starLabels = requestedStars.map(s => `${s.name} (${s.tier})`).join(', ');
    stance = 'difficult';
    label = 'Blindaje de Franquicia · Paquete insuficiente';
    detail = `${rival.name} no suelta a ${starLabels} en un cambio 1-por-1. Exige un paquete de 2–3 piezas (titular/prospectos + pick R1–R2).`;
  }else if(starPackageWeak){
    const starLabels = requestedStars.map(s => `${s.name} (${s.tier})`).join(', ');
    stance = 'skeptical';
    label = 'Blindaje de Franquicia · Falta paquete estelar';
    detail = `Por ${starLabels}, ${rival.name} pide incluir un pick de 1ra/2da ronda o múltiples jugadores de impacto.`;
  }else if(ratio >= requiredRatio){
    stance = 'open';
    label = 'Disposición inicial: Abierto a escuchar';
    detail = dispositionBonus > 0
      ? `${rival.name} ve con buenos ojos la estructura inicial de la propuesta (bono de reputación Scout Internacional).`
      : `${rival.name} ve con buenos ojos la estructura inicial de la propuesta.`;
  }else if(ratio >= 0.78){
    stance = 'skeptical';
    label = 'Disposición inicial: Escéptico';
    detail = `${rival.name} podría pedir un ajuste o un pick adicional para cerrar el trato.`;
  }

  return {
    stance,
    label,
    detail,
    ratio: Math.round(ratio * 100) / 100,
    requiredRatio,
    dispositionBonus,
    offeredValue,
    requestedValue,
    payrollOk: true,
    payroll,
    overBudget: [],
    blockedReason: null,
    starProtection: {
      triggered: starOneForOne,
      requiresPackage: requestedStars.length > 0,
      starNames: requestedStars.map(s => `${s.name} (${s.tier})`)
    }
  };
}

function isOnlineHumanTeam(career, teamUid){
  return Boolean(career?.universe?.onlineLeague?.enabled
    && (career.universe.onlineLeague.humanTeamUids ?? []).includes(teamUid));
}

export function probeRivalInterest(career, { rivalTeamUid, requestedPlayerUids = [], requestedPickIds = [] }){
  const ownUid = career?.manager?.currentTeamUid;
  const ownTeam = career?.teams?.[ownUid];
  const rival = career?.teams?.[rivalTeamUid];
  if(!ownTeam || !rival || ownUid === rivalTeamUid){
    throw Error('Selecciona una franquicia rival para sondear.');
  }
  if(isOnlineHumanTeam(career, rivalTeamUid)){
    return {
      offeredPlayerUids: [],
      offeredPickIds: [],
      explanation: `${rival.name} está dirigido por otro mánager humano en esta Liga Online. Envía tu propuesta para que ese mánager la acepte o rechace (la IA no responde por humanos).`
    };
  }
  const reqPlayers = uniqueStrings(requestedPlayerUids);
  const reqPicks = uniqueStrings(requestedPickIds);
  if(reqPlayers.some(uid => isImportPlayer(career.players?.[uid]))){
    throw Error(IMPORT_TRADE_FORBIDDEN_MESSAGE);
  }
  if(reqPlayers.length + reqPicks.length === 0){
    throw Error('Selecciona al menos un jugador nativo o pick rival para pedir una sugerencia.');
  }

  const ownNeedsInfo = computeTeamNeeds(career, ownUid);
  const rivalNeedsInfo = computeTeamNeeds(career, rivalTeamUid);
  const rivalNeeds = rivalNeedsInfo.needs;
  const ownSurplusSet = new Set((ownNeedsInfo.surplus ?? []).map(s => s.group));
  const rivalNeedSet = new Set(rivalNeeds.map(n => n.group));
  const requestsStar = reqPlayers.some(uid => classifyTradePlayerTier(career, uid, rivalTeamUid).isStarOrAce);

  const targetVal = reqPlayers.reduce((s, uid) => s + playerAssetValue(career, uid, ownNeedsInfo.needs, rivalTeamUid), 0)
    + reqPicks.reduce((s, id) => s + draftPickValue(career, id), 0);

  const untouchables = new Set(teamUntouchableUids(career, ownUid));
  const ownCandidates = (ownTeam.candidatePlayerUids ?? [])
    .filter(uid => !untouchables.has(uid) && !isImportPlayer(career.players?.[uid]) && career.players?.[uid] && !career.players[uid].retired)
    .map(uid => {
      const p = career.players[uid];
      const groups = playerNeedGroups(p);
      const matchesRivalNeed = groups.some(g => rivalNeedSet.has(g));
      const fromOwnSurplus = groups.some(g => ownSurplusSet.has(g));
      const tierInfo = classifyTradePlayerTier(career, uid, ownUid);
      return {
        uid,
        val: playerAssetValue(career, uid, rivalNeeds, ownUid),
        ovr: tierInfo.ovr,
        age: tierInfo.age,
        isProspect: tierInfo.isProspect,
        matchesRivalNeed,
        fromOwnSurplus,
        fitBonus: (matchesRivalNeed ? 2 : 0) + (fromOwnSurplus ? 1 : 0)
      };
    })
    .sort((a, b) => b.fitBonus - a.fitBonus || Math.abs(a.val - targetVal) - Math.abs(b.val - targetVal) || b.val - a.val);

  const offeredPlayerUids = [];
  const offeredPickIds = [];
  let accum = 0;

  if(requestsStar){
    // Paquete multi-jugador + pick alto para estrellas / aces
    const lead = ownCandidates.find(c => c.ovr >= 73 && c.val <= targetVal * 0.95) ?? ownCandidates[0];
    if(lead){
      offeredPlayerUids.push(lead.uid);
      accum += lead.val;
    }
    const ownPicks = teamOwnedDraftPicks(career, ownUid);
    const highPick = ownPicks.find(p => p.round <= 2) ?? ownPicks[0];
    if(highPick){
      offeredPickIds.push(highPick.pickId);
      accum += highPick.value;
    }
    const second = ownCandidates.find(c => !offeredPlayerUids.includes(c.uid) && (c.isProspect || c.matchesRivalNeed || c.ovr >= 66));
    if(second && (accum < targetVal * 1.05 || offeredPlayerUids.length < 2)){
      offeredPlayerUids.push(second.uid);
      accum += second.val;
    }
  }else{
    if(ownCandidates.length){
      const primary = ownCandidates.find(c => c.val >= targetVal * 0.72 && c.val <= targetVal * 1.35) ?? ownCandidates[0];
      if(primary){
        offeredPlayerUids.push(primary.uid);
        accum += primary.val;
      }
    }
    if(accum < targetVal * 0.96){
      const ownPicks = teamOwnedDraftPicks(career, ownUid);
      const needed = targetVal - accum;
      const bestPick = [...ownPicks].sort((a, b) => Math.abs(a.value - needed) - Math.abs(b.value - needed))[0];
      if(bestPick){
        offeredPickIds.push(bestPick.pickId);
        accum += bestPick.value;
      }
    }
    if(accum < targetVal * 0.92 && offeredPlayerUids.length < 2){
      const second = ownCandidates.find(c => !offeredPlayerUids.includes(c.uid) && c.val <= targetVal - accum + 4);
      if(second){
        offeredPlayerUids.push(second.uid);
      }
    }
  }

  const parts = [
    ...offeredPlayerUids.map(uid => career.players[uid]?.name ?? uid),
    ...offeredPickIds.map(id => formatDraftPickLabel(career, id, ownUid))
  ];
  return {
    offeredPlayerUids,
    offeredPickIds,
    explanation: parts.length
      ? `${rival.name} sugiere incluir a ${parts.join(' + ')} como punto de partida realista.`
      : `${rival.name} no encontró piezas disponibles fuera de tus jugadores intocables.`
  };
}

export function submitTradeOffer(career, rawProposal, currentDate = ''){
  const ownUid = career?.manager?.currentTeamUid;
  const rivalTeamUid = rawProposal?.rivalTeamUid;
  if(isOnlineHumanTeam(career, rivalTeamUid)){
    throw Error('Esta franquicia pertenece a un mánager humano. La propuesta debe enviarse como Trade Humano.');
  }
  const check = validateProposalSides(career, ownUid, rivalTeamUid, rawProposal);
  if(!check.ok) throw Error(check.reason);

  const stance = evaluatePreliminaryStance(career, {
    rivalTeamUid,
    offeredPlayerUids: check.offeredPlayerUids,
    offeredPickIds: check.offeredPickIds,
    requestedPlayerUids: check.requestedPlayerUids,
    requestedPickIds: check.requestedPickIds
  });
  if(stance.stance === 'blocked') throw Error(stance.blockedReason);

  const existing = Array.isArray(career?.universe?.tradeNegotiations) ? career.universe.tradeNegotiations : [];
  const seed = hashSeed(`${career.careerUid}:${currentDate}:${ownUid}:${rivalTeamUid}:${existing.length}`);
  const delayDays = 1 + (seed % 3); // 1 a 3 días
  const createdDate = currentDate || '2026-10-15';
  const responseDueDate = addCalendarDays(createdDate, delayDays);
  const id = `neg_${createdDate}_${rivalTeamUid}_${existing.length + 1}_${seed % 10000}`;

  const negotiation = {
    id,
    initiator: 'user',
    teamUid: ownUid,
    rivalTeamUid,
    status: 'pending',
    round: 1,
    createdDate,
    responseDueDate,
    delayDays,
    offeredPlayerUids: check.offeredPlayerUids,
    offeredPickIds: check.offeredPickIds,
    requestedPlayerUids: check.requestedPlayerUids,
    requestedPickIds: check.requestedPickIds,
    counterProposal: null,
    rivalReason: ''
  };

  return {
    career: {
      ...career,
      universe: {
        ...career.universe,
        tradeNegotiations: [negotiation, ...existing]
      }
    },
    negotiation
  };
}

function formatPackageText(career, playerUids, pickIds, viewerTeamUid){
  const items = [
    ...(playerUids ?? []).map(uid => career.players?.[uid]?.name ?? uid),
    ...(pickIds ?? []).map(id => formatDraftPickLabel(career, id, viewerTeamUid))
  ];
  return items.length ? items.join(', ') : 'Sin activos';
}

function buildRivalCounterProposal(career, neg){
  const ownUid = neg.teamUid;
  const rivalUid = neg.rivalTeamUid;
  const rival = career.teams[rivalUid];
  const ownTeam = career.teams[ownUid];
  const rivalNeedsInfo = computeTeamNeeds(career, rivalUid);
  const rivalNeeds = rivalNeedsInfo.needs;
  const rivalNeedSet = new Set(rivalNeeds.map(n => n.group));
  const untouchables = new Set(teamUntouchableUids(career, ownUid));

  const offeredPlayerUids = [...neg.offeredPlayerUids];
  const offeredPickIds = [...neg.offeredPickIds];
  const requestedPlayerUids = [...neg.requestedPlayerUids];
  const requestedPickIds = [...neg.requestedPickIds];
  const requestsStar = requestedPlayerUids.some(uid => classifyTradePlayerTier(career, uid, rivalUid).isStarOrAce);

  // Intentar añadir una pieza que cubra una necesidad del rival o un pick del draft
  const availableOwnPicks = teamOwnedDraftPicks(career, ownUid)
    .filter(p => !offeredPickIds.includes(p.pickId));

  let addedLabel = '';
  const needPlayer = offeredPlayerUids.length < MAX_NEGOTIATION_PLAYERS
    ? (ownTeam.candidatePlayerUids ?? [])
      .filter(uid => !offeredPlayerUids.includes(uid) && !untouchables.has(uid) && !isImportPlayer(career.players?.[uid]) && career.players?.[uid] && !career.players[uid].retired)
      .map(uid => {
        const p = career.players[uid];
        const tierInfo = classifyTradePlayerTier(career, uid, ownUid);
        const matchesNeed = playerNeedGroups(p, tierInfo.ovr).some(g => rivalNeedSet.has(g));
        return {
          uid,
          val: playerAssetValue(career, uid, rivalNeeds, ownUid),
          age: tierInfo.age,
          matchesNeed
        };
      })
      .filter(c => c.val >= 4 && c.val <= 20)
      .sort((a, b) => Number(b.matchesNeed) - Number(a.matchesNeed) || a.age - b.age || b.val - a.val)[0]
    : null;

  if(requestsStar && offeredPickIds.length < MAX_NEGOTIATION_PICKS && availableOwnPicks.some(p => p.round <= 2)){
    const highPick = availableOwnPicks.find(p => p.round <= 2);
    offeredPickIds.push(highPick.pickId);
    addedLabel = formatDraftPickLabel(career, highPick.pickId, ownUid);
  }else if(needPlayer && (needPlayer.matchesNeed || offeredPickIds.length >= MAX_NEGOTIATION_PICKS || !availableOwnPicks.length)){
    offeredPlayerUids.push(needPlayer.uid);
    addedLabel = career.players[needPlayer.uid].name;
  }else if(offeredPickIds.length < MAX_NEGOTIATION_PICKS && availableOwnPicks.length){
    const targetPick = availableOwnPicks.find(p => p.round >= 2 && p.round <= 5) ?? availableOwnPicks[0];
    offeredPickIds.push(targetPick.pickId);
    addedLabel = formatDraftPickLabel(career, targetPick.pickId, ownUid);
  }else if(needPlayer){
    offeredPlayerUids.push(needPlayer.uid);
    addedLabel = career.players[needPlayer.uid].name;
  }

  if(!addedLabel) return null;

  // Verificar que la contraoferta siga siendo válida y con 0 importados
  const check = validateProposalSides(career, ownUid, rivalUid, {
    offeredPlayerUids,
    offeredPickIds,
    requestedPlayerUids,
    requestedPickIds
  });
  if(!check.ok) return null;
  if(!clubPayrollFits(career, ownTeam, rival, offeredPlayerUids, requestedPlayerUids)) return null;

  return {
    offeredPlayerUids,
    offeredPickIds,
    requestedPlayerUids,
    requestedPickIds,
    reason: `${rival.name} valora la propuesta, pero solicita incluir ${addedLabel} para equilibrar el paquete.`
  };
}

export function resolveDueTradeNegotiations(career, currentDate){
  const list = Array.isArray(career?.universe?.tradeNegotiations) ? career.universe.tradeNegotiations : [];
  if(!list.length || !currentDate) return { career, inboxMessages: [] };

  let changed = false;
  const inboxMessages = [];
  const nextList = list.map(neg => {
    if(neg.status !== 'pending' || !neg.responseDueDate || currentDate < neg.responseDueDate){
      return neg;
    }
    if(isOnlineHumanTeam(career, neg.rivalTeamUid)){
      return neg;
    }
    changed = true;
    const ownUid = neg.teamUid;
    const rivalUid = neg.rivalTeamUid;
    const rival = career.teams?.[rivalUid];
    const check = validateProposalSides(career, ownUid, rivalUid, neg);
    if(!check.ok){
      inboxMessages.push({
        id: `msg_neg_${neg.id}_exp_${currentDate}`,
        date: currentDate,
        category: 'trade_negotiation',
        priority: 'normal',
        sender: `Gerencia · ${rival?.name ?? rivalUid}`,
        subject: `Negociación expirada con ${rival?.short ?? 'Rival'}`,
        body: check.reason,
        read: false,
        resolved: true,
        negotiationId: neg.id
      });
      return { ...neg, status: 'expired', resolvedDate: currentDate, rivalReason: check.reason };
    }

    const stance = evaluatePreliminaryStance(career, {
      rivalTeamUid: rivalUid,
      offeredPlayerUids: check.offeredPlayerUids,
      offeredPickIds: check.offeredPickIds,
      requestedPlayerUids: check.requestedPlayerUids,
      requestedPickIds: check.requestedPickIds
    });

    const afterOwn = [...check.team.candidatePlayerUids.filter(u => !check.offeredPlayerUids.includes(u)), ...check.requestedPlayerUids];
    const afterRival = [...check.rival.candidatePlayerUids.filter(u => !check.requestedPlayerUids.includes(u)), ...check.offeredPlayerUids];
    const depthOk = hasSafePostTradeDepth(check.rival.candidatePlayerUids, afterRival, career.players)
      && hasSafePostTradeDepth(check.team.candidatePlayerUids, afterOwn, career.players);

    const requiredRatio = stance.requiredRatio ?? 1.0;
    const starBlocked = Boolean(stance.starProtection?.triggered);

    if(!starBlocked && stance.stance !== 'blocked' && stance.ratio >= requiredRatio && depthOk){
      const reason = `${rival.name} acepta los términos propuestos y queda a la espera de tu confirmación final.`;
      inboxMessages.push({
        id: `msg_neg_${neg.id}_acc_${currentDate}`,
        date: currentDate,
        category: 'trade_negotiation',
        priority: 'urgent',
        sender: `Gerencia · ${rival.name}`,
        subject: `¡Oferta aceptada! ${rival.short} aprueba el intercambio`,
        body: `${reason}\n\nOfreces: ${formatPackageText(career, check.offeredPlayerUids, check.offeredPickIds, ownUid)}\nRecibes: ${formatPackageText(career, check.requestedPlayerUids, check.requestedPickIds, ownUid)}`,
        read: false,
        resolved: false,
        negotiationId: neg.id
      });
      return { ...neg, status: 'accepted', resolvedDate: currentDate, rivalReason: reason };
    }

    if(!starBlocked && stance.stance !== 'blocked' && stance.ratio >= 0.72 && (neg.round ?? 1) < 3){
      const counter = buildRivalCounterProposal(career, neg);
      if(counter){
        inboxMessages.push({
          id: `msg_neg_${neg.id}_cnt_${currentDate}`,
          date: currentDate,
          category: 'trade_negotiation',
          priority: 'urgent',
          sender: `Gerencia · ${rival.name}`,
          subject: `Contraoferta recibida de ${rival.short}`,
          body: `${counter.reason}\n\nNuevo paquete pedido: ${formatPackageText(career, counter.offeredPlayerUids, counter.offeredPickIds, ownUid)}\nRecibirías: ${formatPackageText(career, counter.requestedPlayerUids, counter.requestedPickIds, ownUid)}`,
          read: false,
          resolved: false,
          negotiationId: neg.id
        });
        return {
          ...neg,
          status: 'countered',
          resolvedDate: currentDate,
          counterProposal: {
            offeredPlayerUids: counter.offeredPlayerUids,
            offeredPickIds: counter.offeredPickIds,
            requestedPlayerUids: counter.requestedPlayerUids,
            requestedPickIds: counter.requestedPickIds
          },
          rivalReason: counter.reason
        };
      }
    }

    const rejectReason = !depthOk
      ? `${rival.name} rechaza el cambio porque compromete la profundidad mínima reglamentaria de su plantilla.`
      : starBlocked
        ? `${rival.name} rechaza tajantemente un cambio 1-por-1 por ${stance.starProtection.starNames.join(', ')}. Exige un paquete de 2–3 piezas (titular/prospectos + pick R1–R2).`
        : stance.stance === 'blocked'
          ? stance.blockedReason
          : `${rival.name} rechaza la oferta: la diferencia de valor deportivo (${stance.offeredValue} vs ${stance.requestedValue}) no convence a su gerencia.`;

    inboxMessages.push({
      id: `msg_neg_${neg.id}_rej_${currentDate}`,
      date: currentDate,
      category: 'trade_negotiation',
      priority: 'normal',
      sender: `Gerencia · ${rival.name}`,
      subject: `Oferta rechazada por ${rival.short}`,
      body: rejectReason,
      read: false,
      resolved: true,
      negotiationId: neg.id
    });
    return { ...neg, status: 'rejected', resolvedDate: currentDate, rivalReason: rejectReason };
  });

  if(!changed) return { career, inboxMessages: [] };
  return {
    career: {
      ...career,
      universe: {
        ...career.universe,
        tradeNegotiations: nextList
      }
    },
    inboxMessages
  };
}

export function confirmNegotiationTrade(career, negotiationId, currentDate = ''){
  const list = Array.isArray(career?.universe?.tradeNegotiations) ? career.universe.tradeNegotiations : [];
  const neg = list.find(n => n.id === negotiationId);
  if(!neg) throw Error('Negociación no encontrada.');
  if(!['accepted', 'countered', 'incoming'].includes(neg.status)){
    throw Error('Esta negociación no está lista para confirmarse.');
  }

  const activeTerms = neg.status === 'countered' && neg.counterProposal ? neg.counterProposal : neg;
  const ownUid = neg.teamUid;
  const rivalUid = neg.rivalTeamUid;
  const check = validateProposalSides(career, ownUid, rivalUid, activeTerms);
  if(!check.ok) throw Error(check.reason);

  const { team, rival, offeredPlayerUids, offeredPickIds, requestedPlayerUids, requestedPickIds } = check;
  if(!clubPayrollFits(career, team, rival, offeredPlayerUids, requestedPlayerUids)){
    throw Error('El intercambio excede el límite presupuestario de una de las franquicias.');
  }

  let next = {
    ...career,
    teams: {
      ...career.teams,
      [ownUid]: updateFranchiseAfterTrade(team, rival, offeredPlayerUids, requestedPlayerUids),
      [rivalUid]: updateFranchiseAfterTrade(rival, team, requestedPlayerUids, offeredPlayerUids)
    }
  };
  delete next.teams[ownUid].tradeDraft;
  delete next.teams[rivalUid].tradeDraft;

  if(offeredPickIds.length || requestedPickIds.length){
    next = transferDraftPicks(next, [
      ...offeredPickIds.map(pickId => ({ pickId, toTeamUid: rivalUid })),
      ...requestedPickIds.map(pickId => ({ pickId, toTeamUid: ownUid }))
    ]);
  }

  const year = seasonYear(next.universe.seasonLabel);
  const history = next.universe.tradeHistory ?? [];
  const last = history.at(-1);
  let practiceThrough = last?.year === year ? last.practiceThrough : '';
  for(const club of Object.values(career.teams)){
    for(const [date, session] of Object.entries(club.trainingPlan ?? {})){
      if(session.completed && date > practiceThrough) practiceThrough = date;
    }
  }

  const tradeEntry = {
    year,
    teamUid: ownUid,
    rivalUid,
    ...(offeredPlayerUids.length && requestedPlayerUids.length
      ? tradePlayerFields({ offeredUids: offeredPlayerUids, requestedUids: requestedPlayerUids })
      : { offeredUids: offeredPlayerUids, requestedUids: requestedPlayerUids }),
    ...(offeredPickIds.length ? { offeredPickIds } : {}),
    ...(requestedPickIds.length ? { requestedPickIds } : {}),
    practiceThrough
  };

  const movedPlayers = new Set([...offeredPlayerUids, ...requestedPlayerUids]);
  const movedPicks = new Set([...offeredPickIds, ...requestedPickIds]);
  const updatedNegs = list.map(item => {
    if(item.id === negotiationId){
      return { ...item, status: 'completed', resolvedDate: currentDate || item.resolvedDate || '' };
    }
    if(['pending', 'accepted', 'countered', 'incoming'].includes(item.status)){
      const pSet = [...(item.offeredPlayerUids ?? []), ...(item.requestedPlayerUids ?? [])];
      const kSet = [...(item.offeredPickIds ?? []), ...(item.requestedPickIds ?? [])];
      if(pSet.some(u => movedPlayers.has(u)) || kSet.some(k => movedPicks.has(k))){
        return { ...item, status: 'expired', rivalReason: 'Uno de los activos fue traspasado en otro acuerdo.' };
      }
    }
    return item;
  });

  const headline = `${team.name} y ${rival.name} cierran cambio: ${team.short} recibe ${formatPackageText(next, requestedPlayerUids, requestedPickIds, ownUid)} por ${formatPackageText(next, offeredPlayerUids, offeredPickIds, ownUid)}.`;
  const outlet = pickMediaOutlet(`${ownUid}:${rivalUid}:${history.length}`);
  const prevReports = next.universe.pressCenter?.tradeReports ?? [];
  const report = {
    id: `pr_tr_${ownUid}_${rivalUid}_${history.length + 1}`,
    kind: 'user_trade',
    outletId: outlet.id,
    outlet: outlet.name,
    date: currentDate || '',
    headline
  };

  next = {
    ...next,
    universe: {
      ...next.universe,
      tradeHistory: [...history, tradeEntry],
      tradeNegotiations: updatedNegs,
      pressCenter: {
        ...(next.universe.pressCenter ?? {}),
        tradeReports: [report, ...prevReports].slice(0, 30)
      }
    }
  };
  next = generateSocialPostsForEvent(next, { type: 'trade', date: currentDate || '', trade: tradeEntry });

  return { career: next, trade: tradeEntry, headline };
}

export function counterNegotiation(career, negotiationId, revisedProposal, currentDate = ''){
  const list = Array.isArray(career?.universe?.tradeNegotiations) ? career.universe.tradeNegotiations : [];
  const neg = list.find(n => n.id === negotiationId);
  if(!neg) throw Error('Negociación no encontrada.');
  if(!['countered', 'incoming'].includes(neg.status)){
    throw Error('Solo puedes contraofertar negociaciones con contraoferta u oferta entrante.');
  }
  const check = validateProposalSides(career, neg.teamUid, neg.rivalTeamUid, revisedProposal);
  if(!check.ok) throw Error(check.reason);

  const stance = evaluatePreliminaryStance(career, {
    rivalTeamUid: neg.rivalTeamUid,
    offeredPlayerUids: check.offeredPlayerUids,
    offeredPickIds: check.offeredPickIds,
    requestedPlayerUids: check.requestedPlayerUids,
    requestedPickIds: check.requestedPickIds
  });
  if(stance.stance === 'blocked') throw Error(stance.blockedReason);

  const seed = hashSeed(`${career.careerUid}:${currentDate}:${negotiationId}:${(neg.round ?? 1) + 1}`);
  const delayDays = 1 + (seed % 3);
  const baseDate = currentDate || neg.resolvedDate || neg.createdDate || '2026-10-15';
  const responseDueDate = addCalendarDays(baseDate, delayDays);

  const updated = list.map(item => item.id === negotiationId ? {
    ...item,
    status: 'pending',
    round: (item.round ?? 1) + 1,
    responseDueDate,
    delayDays,
    offeredPlayerUids: check.offeredPlayerUids,
    offeredPickIds: check.offeredPickIds,
    requestedPlayerUids: check.requestedPlayerUids,
    requestedPickIds: check.requestedPickIds,
    counterProposal: null,
    rivalReason: ''
  } : item);

  return {
    ...career,
    universe: {
      ...career.universe,
      tradeNegotiations: updated
    }
  };
}

export function withdrawNegotiation(career, negotiationId){
  const list = Array.isArray(career?.universe?.tradeNegotiations) ? career.universe.tradeNegotiations : [];
  const neg = list.find(n => n.id === negotiationId);
  if(!neg) return career;
  const nextStatus = neg.initiator === 'ai' ? 'rejected' : 'withdrawn';
  return {
    ...career,
    universe: {
      ...career.universe,
      tradeNegotiations: list.map(item => item.id === negotiationId ? { ...item, status: nextStatus } : item)
    }
  };
}
