import {pruneBattingLineups} from './batting-lineups.js';
import {seasonYear} from './calendar-seasons.js';
import {careerStandings} from './career-games.js';
import {careerPitcherRole} from './career-pitcher-roles.js';
import {
  draftPickOwnerById,
  draftPickValue,
  formatDraftPickLabel,
  parseDraftPickId,
  teamOwnedDraftPicks,
  transferDraftPicks
} from './draft-picks.js';
import {regularQualification} from './regular-qualification.js';
import {contractForYear,payrollBudgetYears,payrollForYear} from './roster-contracts.js';
import {IMPORT_TRADE_FORBIDDEN_MESSAGE,isImportPlayer} from './rosters.js';
import {tradeContainsImport} from './trade-draft.js';
import {TRADE_BASE_RATING,tradePlayerOvr} from './trade-evaluation.js';
import {
  activeInjuredPlayerUids,
  classifyTradePlayerTier,
  computeTeamNeeds,
  isCoherentAiTrade,
  playerNeedGroups,
  TEAM_NEED_META
} from './trade-intelligence.js';
import {tradePlayerFields,tradePlayerGroups} from './trade-player-groups.js';
import {pickMediaOutlet} from './media-ecosystem.js';
import {generateSocialPostsForEvent} from './social-feed.js';

export const MAX_AI_TRADES_PER_SEASON = 10;
export const AI_TRADE_GAME_INTERVAL = 9;

const INFIELD_POSITIONS = new Set(['1B','2B','3B','SS','IF']);
const OUTFIELD_POSITIONS = new Set(['OF','LF','CF','RF']);
const PRIMARY_SCARCE = ['C','1B','2B','3B','SS'];

function hashSeed(text){
  let h = 2166136261;
  const str = String(text ?? '');
  for(let i = 0; i < str.length; i++){
    h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  }
  return (h >>> 0) || 1;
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

export function clubPayrollFits(career, team, rival, offeredUids, requestedUids){
  const year = seasonYear(career.universe.seasonLabel);
  if(!year) return false;
  const contractTotal = (club, uids, season) => uids.reduce(
    (sum, uid) => sum + BigInt(contractForYear(club.rosterContracts?.[uid] ?? [], season)?.perSeasonPesos ?? 0),
    0n
  );
  for(const season of payrollBudgetYears(year)){
    const outA = contractTotal(team, offeredUids, season);
    const inA = contractTotal(rival, requestedUids, season);
    const limitA = team.payrollBudgets?.[season];
    if(limitA !== undefined && (payrollForYear(team, season) - outA + inA) > BigInt(limitA)) return false;
    const limitB = rival.payrollBudgets?.[season];
    if(limitB !== undefined && (payrollForYear(rival, season) - inA + outA) > BigInt(limitB)) return false;
  }
  return true;
}

function injuredPlayerUids(career){
  const set = new Set();
  for(const club of Object.values(career?.teams ?? {})){
    for(const period of club?.injuryPeriods ?? []){
      if(period?.playerUid) set.add(period.playerUid);
    }
  }
  return set;
}

function tradedInCurrentSeasonUids(career){
  const year = seasonYear(career?.universe?.seasonLabel);
  const set = new Set();
  for(const trade of career?.universe?.tradeHistory ?? []){
    if(trade.year !== year) continue;
    const groups = tradePlayerGroups(trade);
    if(!groups) continue;
    for(const uid of [...groups.offeredUids, ...groups.requestedUids]) set.add(uid);
  }
  return set;
}

export function positionGroupForTrade(player){
  const pos = player?.listedPosition;
  if(pos === 'P') return careerPitcherRole(player.playerUid) === 'SP' ? 'SP' : 'RP';
  if(pos === 'C') return 'C';
  if(INFIELD_POSITIONS.has(pos)) return 'IF';
  if(OUTFIELD_POSITIONS.has(pos)) return 'OF';
  return 'DH';
}

export function teamDepthCounts(candidateUids, players){
  const counts = { P: 0, SP: 0, RP: 0, C: 0, IF: 0, OF: 0, OF_FLEX: 0, BAT: 0, byPos: {} };
  for(const uid of candidateUids){
    const p = players[uid];
    if(!p || p.retired) continue;
    const pos = p.listedPosition;
    counts.byPos[pos] = (counts.byPos[pos] ?? 0) + 1;
    if(pos === 'P'){
      counts.P++;
      if(careerPitcherRole(uid) === 'SP') counts.SP++;
      else counts.RP++;
    }else{
      counts.BAT++;
      if(pos === 'C') counts.C++;
      if(INFIELD_POSITIONS.has(pos)) counts.IF++;
      if(OUTFIELD_POSITIONS.has(pos)) counts.OF++;
      if(pos === 'OF') counts.OF_FLEX++;
    }
  }
  return counts;
}

export function hasSafePostTradeDepth(beforeUids, afterUids, players){
  const before = teamDepthCounts(beforeUids, players);
  const after = teamDepthCounts(afterUids, players);
  if(after.P < 25 || after.SP < 5 || after.C < 3 || after.IF < 7 || after.OF < 6 || after.OF_FLEX < 4 || after.BAT < 18){
    return false;
  }
  for(const scarce of PRIMARY_SCARCE){
    if((before.byPos[scarce] ?? 0) >= 1 && (after.byPos[scarce] ?? 0) < 1) return false;
  }
  return true;
}

export function canRunAiTrades(career){
  if(!career?.universe || !career?.teams) return false;
  const season = career.universe.seasonLabel;
  if(career.universe.regularClosures?.[season] || career.universe.roundRobin?.[season] || career.universe.finalSeries?.[season]){
    return false;
  }
  try{
    return regularQualification(career).status === 'incomplete';
  }catch{
    return false;
  }
}

export function aiTradesThisSeason(career){
  const year = seasonYear(career?.universe?.seasonLabel);
  const managerTeam = career?.manager?.currentTeamUid;
  return (career?.universe?.tradeHistory ?? []).filter(
    t => t.year === year && t.teamUid !== managerTeam && t.rivalUid !== managerTeam
  );
}

export function executeClubTrade(career, teamUid, rivalUid, proposal){
  if(!career?.teams?.[teamUid] || !career?.teams?.[rivalUid] || teamUid === rivalUid){
    throw Error('Selecciona dos franquicias distintas válidas para el intercambio.');
  }
  const groups = tradePlayerGroups(proposal);
  if(!groups) throw Error('Paquete de jugadores inválido para el intercambio.');
  if(tradeContainsImport(career, proposal)) throw Error(IMPORT_TRADE_FORBIDDEN_MESSAGE);
  const { offeredUids, requestedUids } = groups;
  const team = career.teams[teamUid];
  const rival = career.teams[rivalUid];
  const validOwner = (club, uids) => uids.every(
    uid => club.candidatePlayerUids.includes(uid) && career.players[uid] && !career.players[uid].retired
  );
  if(!validOwner(team, offeredUids) || !validOwner(rival, requestedUids)){
    throw Error('Alguno de los jugadores ya no pertenece a la franquicia indicada.');
  }
  if(!clubPayrollFits(career, team, rival, offeredUids, requestedUids)){
    throw Error('El intercambio excede el límite presupuestario de una de las franquicias.');
  }
  const offeredPickIds = [...new Set((proposal?.offeredPickIds ?? []).filter(id => parseDraftPickId(id) && draftPickOwnerById(career, id) === teamUid))];
  const requestedPickIds = [...new Set((proposal?.requestedPickIds ?? []).filter(id => parseDraftPickId(id) && draftPickOwnerById(career, id) === rivalUid))];
  const teams = {
    ...career.teams,
    [teamUid]: updateFranchiseAfterTrade(team, rival, offeredUids, requestedUids),
    [rivalUid]: updateFranchiseAfterTrade(rival, team, requestedUids, offeredUids)
  };
  delete teams[teamUid].tradeDraft;
  delete teams[rivalUid].tradeDraft;
  const traded = new Set([...offeredUids, ...requestedUids]);
  for(const club of Object.values(teams)){
    const draftGroups = tradePlayerGroups(club.tradeDraft);
    if(draftGroups && [...draftGroups.offeredUids, ...draftGroups.requestedUids].some(uid => traded.has(uid))){
      teams[club.teamUid] = { ...club };
      delete teams[club.teamUid].tradeDraft;
    }
  }
  const year = seasonYear(career.universe.seasonLabel);
  const history = career.universe.tradeHistory ?? [];
  const last = history.at(-1);
  let practiceThrough = last?.year === year ? last.practiceThrough : '';
  for(const club of Object.values(career.teams)){
    for(const [date, session] of Object.entries(club.trainingPlan ?? {})){
      if(session.completed && date > practiceThrough) practiceThrough = date;
    }
  }
  const trade = {
    year,
    teamUid,
    rivalUid,
    ...tradePlayerFields(groups),
    ...(offeredPickIds.length ? { offeredPickIds } : {}),
    ...(requestedPickIds.length ? { requestedPickIds } : {}),
    practiceThrough
  };
  let next = {
    ...career,
    teams,
    universe: {
      ...career.universe,
      tradeHistory: [...history, trade]
    }
  };
  if(offeredPickIds.length || requestedPickIds.length){
    next = transferDraftPicks(next, [
      ...offeredPickIds.map(pickId => ({ pickId, toTeamUid: rivalUid })),
      ...requestedPickIds.map(pickId => ({ pickId, toTeamUid: teamUid }))
    ]);
  }
  return next;
}

function rationaleForSwap(groupA, groupB){
  const labels = {
    SP: 'rotación abridora',
    RP: 'relevo intermedio',
    C: 'receptoría',
    IF: 'defensa del cuadro interior',
    OF: 'cobertura en los jardines',
    DH: 'producción ofensiva'
  };
  if(groupA === groupB){
    return `Cambio de perfil directo en ${labels[groupA] ?? 'plantilla'} buscando mejor ajuste para el esquema invernal.`;
  }
  return `Intercambio de necesidades: ${labels[groupB] ?? 'profundidad'} a cambio de ${labels[groupA] ?? 'talento disponible'}.`;
}

function teamSurplusScore(counts, group){
  const baseline = { SP: 7, RP: 22, C: 4, IF: 11, OF: 9, DH: 1 };
  return (counts[group] ?? 0) - (baseline[group] ?? 2);
}

export function findAiTradeCandidates(career, { limit = 14 } = {}){
  if(!career?.teams || !career?.players) return [];
  const humanProtected = new Set([
    career.manager?.currentTeamUid,
    ...(career.universe?.onlineLeague?.humanTeamUids ?? [])
  ].filter(Boolean));
  const aiClubs = Object.values(career.teams).filter(t => t && !humanProtected.has(t.teamUid));
  if(aiClubs.length < 2) return [];
  const injured = activeInjuredPlayerUids(career);
  const recentlyTraded = tradedInCurrentSeasonUids(career);
  const standings = careerStandings(career);
  const rankByTeam = new Map(standings.map((row, idx) => [row.teamUid, idx + 1]));
  const gamesCount = (career.universe?.games ?? []).filter(g => g.season === career.universe.seasonLabel).length;
  const historyCount = (career.universe?.tradeHistory ?? []).length;
  const baseSeed = hashSeed(`${career.careerUid}:${career.universe?.seasonLabel}:${Math.floor(gamesCount / 3)}:${historyCount}`);

  const clubPools = new Map();
  const clubCounts = new Map();
  const clubNeeds = new Map();
  const clubPicks = new Map();
  for(const club of aiClubs){
    const counts = teamDepthCounts(club.candidatePlayerUids, career.players);
    const needsInfo = computeTeamNeeds(career, club.teamUid);
    const surplusSet = new Set((needsInfo.surplus ?? []).map(s => s.group));
    clubCounts.set(club.teamUid, counts);
    clubNeeds.set(club.teamUid, needsInfo);
    clubPicks.set(club.teamUid, teamOwnedDraftPicks(career, club.teamUid));
    const eligible = club.candidatePlayerUids
      .filter(uid => !injured.has(uid) && !recentlyTraded.has(uid) && !isImportPlayer(career.players[uid]))
      .map(uid => {
        const player = career.players[uid];
        const ovr = tradePlayerOvr(uid, career);
        if(!player || player.retired || ovr === null || ovr < 61 || ovr > 92) return null;
        const group = positionGroupForTrade(player);
        const needGroups = playerNeedGroups(player, ovr);
        const tierInfo = classifyTradePlayerTier(career, uid, club.teamUid);
        const inSurplus = needGroups.some(g => surplusSet.has(g));
        return {
          uid,
          player,
          ovr,
          group,
          needGroups,
          tier: tierInfo.tier,
          isStarOrAce: tierInfo.isStarOrAce,
          isProspect: tierInfo.isProspect,
          age: tierInfo.age,
          surplus: teamSurplusScore(counts, group) + (inSurplus ? 2 : 0)
        };
      })
      .filter(Boolean)
      .sort((a, b) => Number(a.isStarOrAce) - Number(b.isStarOrAce) || b.surplus - a.surplus || b.ovr - a.ovr || a.uid.localeCompare(b.uid));
    clubPools.set(club.teamUid, eligible);
  }

  const proposals = [];
  for(let i = 0; i < aiClubs.length; i++){
    for(let j = i + 1; j < aiClubs.length; j++){
      const teamA = aiClubs[i];
      const teamB = aiClubs[j];
      const poolA = clubPools.get(teamA.teamUid) ?? [];
      const poolB = clubPools.get(teamB.teamUid) ?? [];
      const needsA = clubNeeds.get(teamA.teamUid);
      const needsB = clubNeeds.get(teamB.teamUid);
      const needSetA = new Set((needsA?.needs ?? []).map(n => n.group));
      const needSetB = new Set((needsB?.needs ?? []).map(n => n.group));
      const picksA = clubPicks.get(teamA.teamUid) ?? [];
      const picksB = clubPicks.get(teamB.teamUid) ?? [];
      let pairCount = 0;

      // 1) Cambios estilo LIDOM: paquetes de rol/profundidad (2x1, 2x2 o jugador+pick) y 1x1 solo excepcional
      const rolePoolA = poolA.filter(p => !p.isStarOrAce && p.ovr >= 63 && p.ovr <= 78).slice(0, 20);
      const rolePoolB = poolB.filter(p => !p.isStarOrAce && p.ovr >= 63 && p.ovr <= 78).slice(0, 20);
      const depthPoolA = poolA.filter(p => !p.isStarOrAce && p.ovr >= 62 && p.ovr <= 71).slice(0, 12);
      const depthPoolB = poolB.filter(p => !p.isStarOrAce && p.ovr >= 62 && p.ovr <= 71).slice(0, 12);

      // 1A) Paquetes variados LIDOM: 2x1, 1x2, 2x2 y 3x2 (con picks cuando aplica, sin repetir la misma pareja)
      let rolePkgCount = 0;
      const seenArchetypes = new Set();
      for(const a1 of rolePoolA.filter(p => p.ovr >= 69).slice(0, 8)){
        const a2 = depthPoolA.find(x => x.uid !== a1.uid && x.group !== a1.group) ?? depthPoolA.find(x => x.uid !== a1.uid);
        const a3 = depthPoolA.find(x => x.uid !== a1.uid && x.uid !== a2?.uid);
        for(const b1 of rolePoolB.filter(p => p.ovr >= 69).slice(0, 8)){
          const b2 = depthPoolB.find(x => x.uid !== b1.uid && x.group !== b1.group) ?? depthPoolB.find(x => x.uid !== b1.uid);
          const pairs = [];
          if(a2 && b2 && Math.abs((a1.ovr + a2.ovr) - (b1.ovr + b2.ovr)) <= 5 && !seenArchetypes.has('2x2')){
            pairs.push({ kind: '2x2', off: [a1, a2], req: [b1, b2], bonus: 11 });
          }
          if(a2 && b1.ovr >= a1.ovr + 1 && b1.ovr <= a1.ovr + 6 && !seenArchetypes.has('2x1')){
            pairs.push({ kind: '2x1', off: [a1, a2], req: [b1], bonus: 11 });
          }
          if(b2 && a1.ovr >= b1.ovr + 1 && a1.ovr <= b1.ovr + 6 && !seenArchetypes.has('1x2')){
            pairs.push({ kind: '1x2', off: [a1], req: [b1, b2], bonus: 11 });
          }
          if(a2 && a3 && b2 && a1.ovr <= 75 && b1.ovr >= 72 && !seenArchetypes.has('3x2')){
            pairs.push({ kind: '3x2', off: [a1, a2, a3], req: [b1, b2], bonus: 10 });
          }
          for(const pkg of pairs){
            const offUids = pkg.off.map(x => x.uid);
            const reqUids = pkg.req.map(x => x.uid);
            const afterA = [...teamA.candidatePlayerUids.filter(u => !offUids.includes(u)), ...reqUids];
            const afterB = [...teamB.candidatePlayerUids.filter(u => !reqUids.includes(u)), ...offUids];
            if(!hasSafePostTradeDepth(teamA.candidatePlayerUids, afterA, career.players)) continue;
            if(!hasSafePostTradeDepth(teamB.candidatePlayerUids, afterB, career.players)) continue;
            if(!isCoherentAiTrade(career, teamA, teamB, offUids, reqUids)) continue;
            if(!clubPayrollFits(career, teamA, teamB, offUids, reqUids)) continue;

            const aCoversB = pkg.off.some(x => x.needGroups.some(g => needSetB.has(g)));
            const bCoversA = pkg.req.some(x => x.needGroups.some(g => needSetA.has(g)));
            if(!aCoversB && !bCoversA) continue;

            const offPick = (pkg.off.length < pkg.req.length || (pkg.kind === '2x2' && a1.ovr + a2.ovr + 1 <= b1.ovr + b2.ovr))
              ? picksA.find(pk => pk.round >= 3 && pk.round <= 6)
              : null;
            const reqPick = (!offPick && (pkg.req.length < pkg.off.length || (pkg.kind === '2x2' && b1.ovr + b2.ovr + 1 <= a1.ovr + a2.ovr)))
              ? picksB.find(pk => pk.round >= 3 && pk.round <= 6)
              : null;
            const jitter = (hashSeed(`${baseSeed}:pkg:${pkg.kind}:${offUids.join('+')}:${reqUids.join('+')}`) % 100) / 100;
            const fitScore = pkg.bonus
              + (aCoversB ? 4 : 0) + (bCoversA ? 4 : 0)
              + (offPick || reqPick ? 2 : 0)
              + pkg.off.reduce((s, x) => s + Math.max(0, x.surplus), 0)
              + pkg.req.reduce((s, x) => s + Math.max(0, x.surplus), 0)
              + jitter * 4;
            proposals.push({
              id: `${teamA.teamUid}:${teamB.teamUid}:${offUids.join('+')}:${reqUids.join('+')}`,
              teamUid: teamA.teamUid,
              rivalUid: teamB.teamUid,
              offeredUids: offUids,
              requestedUids: reqUids,
              offeredPickIds: offPick ? [offPick.pickId] : [],
              requestedPickIds: reqPick ? [reqPick.pickId] : [],
              offeredScore: pkg.off.reduce((s, x) => s + x.ovr, 0),
              requestedScore: pkg.req.reduce((s, x) => s + x.ovr, 0),
              multiPlayer: true,
              fitScore,
              rankA: rankByTeam.get(teamA.teamUid) ?? null,
              rankB: rankByTeam.get(teamB.teamUid) ?? null,
              rationale: `Paquete LIDOM (${pkg.kind}): ${teamA.short} y ${teamB.short} intercambian piezas de rotación, profundidad${offPick || reqPick ? ' y selección de Draft' : ''} según sus necesidades.`
            });
            seenArchetypes.add(pkg.kind);
            rolePkgCount++;
            if(rolePkgCount >= 3) break;
          }
          if(rolePkgCount >= 3) break;
        }
        if(rolePkgCount >= 3) break;
      }

      // 1B) 1-por-1 (solo excepcionalmente, máximo 1 por pareja y con prioridad reducida si no incluye pick)
      for(const a of rolePoolA){
        for(const b of rolePoolB){
          const diff = Math.abs(a.ovr - b.ovr);
          if(diff > 4) continue;
          const aCoversB = a.needGroups.some(g => needSetB.has(g));
          const bCoversA = b.needGroups.some(g => needSetA.has(g));
          if(!aCoversB && !bCoversA) continue;
          const complementary = a.group !== b.group && aCoversB && bCoversA;
          if(!complementary && diff > 2) continue;

          const offeredPickIds = [];
          const requestedPickIds = [];
          if(a.ovr + 1 <= b.ovr){
            const sweetPick = picksA.find(pk => pk.round >= 3 && pk.round <= 6);
            if(sweetPick) offeredPickIds.push(sweetPick.pickId);
            else if(diff > 2) continue;
          }else if(b.ovr + 1 <= a.ovr){
            const sweetPick = picksB.find(pk => pk.round >= 3 && pk.round <= 6);
            if(sweetPick) requestedPickIds.push(sweetPick.pickId);
            else if(diff > 2) continue;
          }else if(diff > 2){
            continue;
          }

          const afterA = [...teamA.candidatePlayerUids.filter(u => u !== a.uid), b.uid];
          const afterB = [...teamB.candidatePlayerUids.filter(u => u !== b.uid), a.uid];
          if(!hasSafePostTradeDepth(teamA.candidatePlayerUids, afterA, career.players)) continue;
          if(!hasSafePostTradeDepth(teamB.candidatePlayerUids, afterB, career.players)) continue;
          if(!isCoherentAiTrade(career, teamA, teamB, [a.uid], [b.uid])) continue;
          if(!clubPayrollFits(career, teamA, teamB, [a.uid], [b.uid])) continue;

          const hasPick = offeredPickIds.length > 0 || requestedPickIds.length > 0;
          const jitter = (hashSeed(`${baseSeed}:${a.uid}:${b.uid}`) % 100) / 100;
          const fitScore = (complementary ? 8 : 3)
            + (hasPick ? 4 : -4)
            + (aCoversB ? 2 : 0) + (bCoversA ? 2 : 0)
            + Math.max(0, a.surplus) + Math.max(0, b.surplus)
            - diff * 1.8
            + jitter * 3;
          const needLabelA = (needsA?.needs ?? []).find(n => b.needGroups.includes(n.group))?.shortLabel;
          const needLabelB = (needsB?.needs ?? []).find(n => a.needGroups.includes(n.group))?.shortLabel;
          proposals.push({
            id: `${teamA.teamUid}:${teamB.teamUid}:${a.uid}:${b.uid}`,
            teamUid: teamA.teamUid,
            rivalUid: teamB.teamUid,
            offeredUids: [a.uid],
            requestedUids: [b.uid],
            offeredPickIds,
            requestedPickIds,
            offeredScore: a.ovr,
            requestedScore: b.ovr,
            multiPlayer: hasPick,
            fitScore,
            rankA: rankByTeam.get(teamA.teamUid) ?? null,
            rankB: rankByTeam.get(teamB.teamUid) ?? null,
            rationale: (needLabelA && needLabelB)
              ? `Intercambio por necesidad: ${teamA.short} cubre ${needLabelA} y ${teamB.short} refuerza ${needLabelB}.`
              : rationaleForSwap(a.group, b.group)
          });
          pairCount++;
          if(pairCount >= 1) break;
        }
        if(pairCount >= 1) break;
      }

      // 2) Paquetes multi-jugador + pick por jugador de alto impacto o Estrella/Ace (solo tras 12+ juegos y si vendedor cede por reconstrucción)
      const regGamesCount = (career.universe?.games ?? []).filter(g => g.season === career.universe?.seasonLabel).length;
      const sellerRebuilding = regGamesCount >= 12 && Boolean(needsB?.isOutOfContention || (needsB?.rank ?? 0) >= 5 || (needsB?.needs ?? []).some(n => n.group === 'REBUILD'));
      const starsB = poolB
        .filter(p => p.ovr >= 75 && (!p.isStarOrAce || sellerRebuilding))
        .slice(0, 4);
      const regularsA = poolA
        .filter(p => !p.isStarOrAce && p.ovr >= 68 && p.ovr <= 79 && p.surplus >= -1)
        .sort((a, b) => Number(b.needGroups.some(g => needSetB.has(g))) - Number(a.needGroups.some(g => needSetB.has(g))) || b.ovr - a.ovr)
        .slice(0, 6);
      const prospectsA = poolA
        .filter(p => !p.isStarOrAce && (p.isProspect || p.ovr >= 64) && p.ovr <= 73)
        .sort((a, b) => a.age - b.age || b.ovr - a.ovr)
        .slice(0, 6);

      if(starsB.length && regularsA.length && prospectsA.length){
        for(const star of starsB){
          const starNet = star.ovr - TRADE_BASE_RATING + (star.isStarOrAce ? 6 : 0);
          const p1 = regularsA.find(r => r.uid !== star.uid);
          const p2 = prospectsA.find(pr => pr.uid !== p1?.uid);
          if(!p1 || !p2) continue;
          const offered = [p1.uid, p2.uid];
          const requested = [star.uid];
          const highPick = star.isStarOrAce
            ? picksA.find(pk => pk.round <= 2)
            : picksA.find(pk => pk.round >= 2 && pk.round <= 4);
          const offeredPickIds = highPick ? [highPick.pickId] : [];
          if(star.isStarOrAce && !offeredPickIds.length) continue;

          const packNet = (p1.ovr - TRADE_BASE_RATING) + (p2.ovr - TRADE_BASE_RATING) + (highPick ? Math.round(draftPickValue(career, highPick.pickId) * 0.45) : 0);
          if(packNet < starNet - 2) continue;

          const afterA = [...teamA.candidatePlayerUids.filter(u => !offered.includes(u)), ...requested];
          const afterB = [...teamB.candidatePlayerUids.filter(u => !requested.includes(u)), ...offered];
          if(!hasSafePostTradeDepth(teamA.candidatePlayerUids, afterA, career.players)) continue;
          if(!hasSafePostTradeDepth(teamB.candidatePlayerUids, afterB, career.players)) continue;
          if(!isCoherentAiTrade(career, teamA, teamB, offered, requested)) continue;
          if(!clubPayrollFits(career, teamA, teamB, offered, requested)) continue;

          const jitter = (hashSeed(`${baseSeed}:pack:${p1.uid}:${p2.uid}:${star.uid}`) % 100) / 100;
          proposals.push({
            id: `${teamA.teamUid}:${teamB.teamUid}:${p1.uid}+${p2.uid}:${star.uid}`,
            teamUid: teamA.teamUid,
            rivalUid: teamB.teamUid,
            offeredUids: offered,
            requestedUids: requested,
            offeredPickIds,
            requestedPickIds: [],
            offeredScore: packNet,
            requestedScore: starNet,
            multiPlayer: true,
            fitScore: (star.isStarOrAce ? 13 : 11.5) + jitter * 4 - Math.abs(packNet - starNet),
            rankA: rankByTeam.get(teamA.teamUid) ?? null,
            rankB: rankByTeam.get(teamB.teamUid) ?? null,
            rationale: star.isStarOrAce
              ? `Paquete estelar de reconstrucción (${offered.length} jugadores + pick alto) por ${star.player.name}.`
              : `Paquete multi-jugador para reforzar necesidad inmediata con ${star.player.name}.`
          });
        }
      }
    }
  }

  proposals.sort((a, b) => b.fitScore - a.fitScore || a.id.localeCompare(b.id));
  const selected = [];
  const teamAppearances = new Map();
  for(const item of proposals){
    const countA = teamAppearances.get(item.teamUid) ?? 0;
    const countB = teamAppearances.get(item.rivalUid) ?? 0;
    if(countA >= 3 || countB >= 3) continue;
    selected.push(item);
    teamAppearances.set(item.teamUid, countA + 1);
    teamAppearances.set(item.rivalUid, countB + 1);
    if(selected.length >= limit) break;
  }
  return selected.length ? selected : proposals.slice(0, limit);
}

export function findPlayerTeamRumorTargets(career, { limit = 3 } = {}){
  if(!career?.teams || !career?.players) return [];
  const ownUid = career.manager?.currentTeamUid;
  const ownTeam = career.teams[ownUid];
  if(!ownTeam) return [];
  const injured = injuredPlayerUids(career);
  const ownCounts = teamDepthCounts(ownTeam.candidatePlayerUids, career.players);
  const groupsOrder = ['C', 'IF', 'OF', 'SP', 'RP']
    .sort((a, b) => teamSurplusScore(ownCounts, a) - teamSurplusScore(ownCounts, b));

  const ownPieces = ownTeam.candidatePlayerUids
    .filter(uid => !injured.has(uid) && !isImportPlayer(career.players[uid]))
    .map(uid => ({ uid, player: career.players[uid], ovr: tradePlayerOvr(uid, career) }))
    .filter(item => item.player && !item.player.retired && item.ovr !== null && item.ovr >= 63)
    .sort((a, b) => b.ovr - a.ovr);

  const targets = [];
  const rivals = Object.values(career.teams).filter(t => t && t.teamUid !== ownUid);
  const seed = hashSeed(`${career.careerUid}:${career.universe?.seasonLabel}:${(career.universe?.games ?? []).length}`);

  for(const rival of rivals){
    const rCounts = teamDepthCounts(rival.candidatePlayerUids, career.players);
    const candidates = rival.candidatePlayerUids
      .filter(uid => !injured.has(uid) && !isImportPlayer(career.players[uid]))
      .map(uid => {
        const player = career.players[uid];
        const ovr = tradePlayerOvr(uid, career);
        if(!player || player.retired || ovr === null || ovr < 66) return null;
        const group = positionGroupForTrade(player);
        const needIdx = groupsOrder.indexOf(group);
        const fit = (needIdx >= 0 ? (5 - needIdx) * 2 : 1) + Math.max(0, teamSurplusScore(rCounts, group)) + (hashSeed(`${seed}:${uid}`) % 5);
        return { uid, player, ovr, group, fit };
      })
      .filter(Boolean)
      .sort((a, b) => b.fit - a.fit || b.ovr - a.ovr);

    const pick = candidates[0];
    if(!pick) continue;
    const mirror = ownPieces.find(piece => piece.ovr >= pick.ovr && piece.ovr <= pick.ovr + 3) ?? ownPieces[0] ?? null;
    targets.push({
      rivalUid: rival.teamUid,
      rivalName: rival.name,
      targetUid: pick.uid,
      targetPlayer: pick.player,
      targetOvr: pick.ovr,
      group: pick.group,
      suggestedOwnPlayer: mirror?.player ?? null,
      suggestedOwnOvr: mirror?.ovr ?? null,
      fit: pick.fit
    });
  }
  return targets.sort((a, b) => b.fit - a.fit).slice(0, limit);
}

export function formatClubTradeHeadline(career, trade){
  const groups = tradePlayerGroups(trade);
  if(!groups) return 'Movimiento oficial registrado en LIDOM.';
  const teamA = career.teams[trade.teamUid]?.name ?? trade.teamUid;
  const teamB = career.teams[trade.rivalUid]?.name ?? trade.rivalUid;
  const formatAssets = (uids, pickIds, viewerUid) => [
    ...uids.map(uid => career.players[uid]?.name ?? uid),
    ...(pickIds ?? []).map(k => formatDraftPickLabel(career, k, viewerUid))
  ].join(' y ');
  return `${teamA} adquiere a ${formatAssets(groups.requestedUids, trade.requestedPickIds, trade.teamUid)} desde ${teamB} a cambio de ${formatAssets(groups.offeredUids, trade.offeredPickIds, trade.rivalUid)}.`;
}

function recordAiTradeMedia(career, trade, date = ''){
  const headline = formatClubTradeHeadline(career, trade);
  const outlet = pickMediaOutlet(`${trade.teamUid}:${trade.rivalUid}:${(career.universe.tradeHistory ?? []).length}`);
  const prevReports = career.universe.pressCenter?.tradeReports ?? [];
  const report = {
    id: `pr_tr_${trade.teamUid}_${trade.rivalUid}_${(career.universe.tradeHistory ?? []).length}`,
    kind: 'ai_trade',
    outletId: outlet.id,
    outlet: outlet.name,
    date,
    headline
  };
  let next = {
    ...career,
    universe: {
      ...career.universe,
      pressCenter: {
        ...(career.universe.pressCenter ?? {}),
        tradeReports: [report, ...prevReports].slice(0, 30)
      }
    }
  };
  next = generateSocialPostsForEvent(next, { type: 'trade', date, trade });
  return next;
}

export function runAiTradeStep(career, { force = false, seedOffset = 0, date = '' } = {}){
  if(!canRunAiTrades(career)){
    return { career, executed: [], reason: 'closed-window' };
  }
  const currentAiTrades = aiTradesThisSeason(career);
  if(!force && currentAiTrades.length >= MAX_AI_TRADES_PER_SEASON){
    return { career, executed: [], reason: 'season-cap' };
  }
  if(!force){
    const season = career.universe.seasonLabel;
    const regularGamesPlayed = (career.universe.games ?? []).filter(g => g.season === season).length;
    const expectedMilestones = Math.min(
      MAX_AI_TRADES_PER_SEASON,
      Math.floor(regularGamesPlayed / AI_TRADE_GAME_INTERVAL)
    );
    if(expectedMilestones <= currentAiTrades.length){
      return { career, executed: [], reason: 'not-due' };
    }
    const needToRun = Math.min(2, expectedMilestones - currentAiTrades.length);
    let next = career;
    const executed = [];
    for(let step = 0; step < needToRun; step++){
      const candidates = findAiTradeCandidates(next, { limit: 8 });
      if(!candidates.length) break;
      const idx = hashSeed(`${next.careerUid}:${season}:${currentAiTrades.length + step}:${seedOffset}`) % Math.min(3, candidates.length);
      const chosen = candidates[idx];
      next = executeClubTrade(next, chosen.teamUid, chosen.rivalUid, {
        offeredUids: chosen.offeredUids,
        requestedUids: chosen.requestedUids,
        offeredPickIds: chosen.offeredPickIds ?? [],
        requestedPickIds: chosen.requestedPickIds ?? []
      });
      const trade = next.universe.tradeHistory.at(-1);
      next = recordAiTradeMedia(next, trade, date);
      executed.push({ trade, headline: formatClubTradeHeadline(next, trade) });
    }
    return { career: next, executed, reason: executed.length ? 'milestone-executed' : 'no-candidates' };
  }

  const candidates = findAiTradeCandidates(career, { limit: 8 });
  if(!candidates.length){
    return { career, executed: [], reason: 'no-candidates' };
  }
  const idx = hashSeed(`${career.careerUid}:${career.universe.seasonLabel}:force:${(career.universe.tradeHistory ?? []).length}:${seedOffset}`)
    % Math.min(4, candidates.length);
  const chosen = candidates[idx];
  let next = executeClubTrade(career, chosen.teamUid, chosen.rivalUid, {
    offeredUids: chosen.offeredUids,
    requestedUids: chosen.requestedUids,
    offeredPickIds: chosen.offeredPickIds ?? [],
    requestedPickIds: chosen.requestedPickIds ?? []
  });
  const trade = next.universe.tradeHistory.at(-1);
  next = recordAiTradeMedia(next, trade, date);
  return {
    career: next,
    executed: [{ trade, headline: formatClubTradeHeadline(next, trade) }],
    reason: 'forced-executed'
  };
}
