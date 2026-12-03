import {pruneBattingLineups} from './batting-lineups.js';
import {seasonYear} from './calendar-seasons.js';
import {playerContractRole,roleMetadata} from './contract-roles.js';
import {withDefaultLeagueContracts} from './default-contracts.js';
import {careerFinalSeries} from './final-series.js';
import {appendInboxMessage} from './inbox.js';
import {evaluateHallOfFameInductions} from './hall-of-fame.js';
import {playerPrimaryPosition} from './player-bt-positions.js';
import {playerAgeInSeason} from './player-ages.js';
import {activeRookieDraftYear,careerRookieDraftView} from './rookie-draft.js';
import {contractForYear,contractYearsRemaining} from './roster-contracts.js';
import {rosterNationality} from './rosters.js';
import {generateSocialPostsForEvent} from './social-feed.js';
import {tradePlayerOvr} from './trade-evaluation.js';
import {tradePlayerGroups} from './trade-player-groups.js';

export const march15DateForYear = year => `${year}-03-15`;
export const rookieDraftDateForYear = year => `${year}-09-15`;

function hashSeed(text){
  let h = 2166136261;
  const str = String(text ?? '');
  for(let i = 0; i < str.length; i++){
    h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  }
  return (h >>> 0) || 1;
}

function pruneTeamReferences(team, activeSet){
  const filterList = list => Array.isArray(list) ? list.filter(uid => activeSet.has(uid)) : list;
  const next = {
    ...team,
    weeklyRosterUids: filterList(team.weeklyRosterUids ?? []),
    dailyRosterUids: filterList(team.dailyRosterUids ?? [])
  };
  if(Array.isArray(team.untouchablePlayerUids)){
    next.untouchablePlayerUids = filterList(team.untouchablePlayerUids);
  }
  if(Array.isArray(team.parallelRosterUids)){
    next.parallelRosterUids = filterList(team.parallelRosterUids);
  }
  if(team.rosterPlan && typeof team.rosterPlan === 'object'){
    const cleanMap = map => Object.fromEntries(
      Object.entries(map ?? {}).map(([k, list]) => [k, filterList(list)])
    );
    const cleanDaily = cleanMap(team.rosterPlan.daily);
    const rosterPlan = {
      ...team.rosterPlan,
      weekly: cleanMap(team.rosterPlan.weekly),
      daily: cleanDaily
    };
    if(team.rosterPlan.startingPitchers){
      rosterPlan.startingPitchers = Object.fromEntries(
        Object.entries(team.rosterPlan.startingPitchers).filter(([, uid]) => activeSet.has(uid))
      );
    }
    if(team.rosterPlan.battingLineups){
      rosterPlan.battingLineups = pruneBattingLineups(team.rosterPlan.battingLineups, cleanDaily);
    }
    next.rosterPlan = rosterPlan;
  }
  if(team.tradeDraft){
    const groups = tradePlayerGroups(team.tradeDraft);
    const hasMissing = !groups || [...groups.offeredUids, ...groups.requestedUids].some(uid => !activeSet.has(uid));
    if(hasMissing){
      delete next.tradeDraft;
    }
  }
  return next;
}

export function processOffseasonRetirements(career, targetYear, effectiveDate = ''){
  if(!career?.teams || !career?.players) return { career, retiredUids: [] };
  const nextPlayers = { ...career.players };
  const nextTeams = {};
  const retiredUids = [];
  const retiredNames = [];
  const careerUid = career.careerUid ?? 'qd';

  for(const [teamUid, team] of Object.entries(career.teams)){
    const candidates = [...(team.candidatePlayerUids ?? [])];
    const activeCountInitial = candidates.filter(uid => nextPlayers[uid] && !nextPlayers[uid].retired).length;
    let remainingActive = activeCountInitial;
    const teamActiveSet = new Set();

    for(const uid of candidates){
      const p = nextPlayers[uid];
      if(!p || p.retired) continue;
      const age = playerAgeInSeason(p, { universe: { seasonLabel: String(targetYear) } });
      let shouldRetire = false;
      if(age !== null && remainingActive > 24){
        if(age >= 42){
          shouldRetire = true;
        }else if(age >= 38){
          const pct = age === 38 ? 15 : age === 39 ? 30 : age === 40 ? 50 : 75;
          shouldRetire = (hashSeed(`${careerUid}:retire:${targetYear}:${uid}`) % 100) < pct;
        }
      }
      if(shouldRetire){
        nextPlayers[uid] = { ...p, retired: true, retiredYear: targetYear };
        retiredUids.push(uid);
        retiredNames.push(p.name);
        remainingActive--;
      }else{
        teamActiveSet.add(uid);
      }
    }
    nextTeams[teamUid] = pruneTeamReferences(team, teamActiveSet);
  }

  if(!retiredUids.length){
    return { career, retiredUids: [] };
  }

  let next = {
    ...career,
    players: nextPlayers,
    teams: nextTeams,
    universe: {
      ...career.universe,
      offseason: {
        ...(career.universe?.offseason ?? {}),
        lastRetiredUids: retiredUids
      }
    }
  };

  next = appendInboxMessage(next, {
    id: `msg_retirements_${targetYear}`,
    date: effectiveDate || march15DateForYear(targetYear),
    category: 'board',
    priority: 'normal',
    sender: 'Oficina de la Liga · Retiros',
    subject: `Retiros oficiales (${targetYear}): ${retiredUids.length} veterano(s) cuelgan los spikes`,
    body: `Tras el cierre de campaña, los siguientes jugadores anunciaron su retiro oficial del béisbol profesional: ${retiredNames.slice(0, 8).join(', ')}.`,
    read: false,
    resolved: true
  });

  next = evaluateHallOfFameInductions(next, retiredUids, targetYear).career;

  return { career: next, retiredUids };
}

export function readOffseasonState(career){
  const raw = career?.universe?.offseason ?? {};
  const seasonLabel = career?.universe?.seasonLabel ?? '';
  const startYear = seasonYear(seasonLabel) ?? 2026;
  const nextYear = startYear + 1;
  const fin = (() => { try { return careerFinalSeries(career); } catch { return null; } })();
  const active = Boolean(fin?.champion);
  const march15Date = march15DateForYear(nextYear);
  const draftDate = rookieDraftDateForYear(nextYear);
  const processedYears = Array.isArray(raw.march15ProcessedYears) ? raw.march15ProcessedYears : [];
  const march15Processed = processedYears.includes(nextYear);
  const draftYear = activeRookieDraftYear(career) ?? nextYear;
  const draftView = careerRookieDraftView(career, draftYear);
  return {
    seasonLabel,
    startYear,
    nextYear,
    active,
    march15Date,
    draftDate,
    march15Processed,
    march15ProcessedYears: processedYears,
    draftYear,
    draftStarted: Boolean(draftView?.started),
    draftComplete: Boolean(draftView?.complete),
    releasedCount: Number(raw.lastReleasedCount ?? 0)
  };
}

export function offseasonStageForCareer(career, currentDate){
  const state = readOffseasonState(career);
  if(!state.active) return 'in-season';
  if(!state.march15Processed){
    return currentDate >= state.march15Date ? 'march-15-cutoff' : 'pre-cutoff';
  }
  if(state.draftComplete) return 'ready-for-next-season';
  return currentDate >= state.draftDate ? 'rookie-draft' : 'pre-draft';
}

export function processMarch15ContractCutoff(career, cutoffDate = ''){
  if(!career?.universe || !career?.teams) return { career, processed: false, releasedUids: [], decrementedCount: 0 };
  const state = readOffseasonState(career);
  const targetYear = cutoffDate && /^\d{4}-\d{2}-\d{2}$/.test(cutoffDate)
    ? Number(cutoffDate.slice(0, 4))
    : state.nextYear;
  const effectiveDate = cutoffDate || march15DateForYear(targetYear);

  if(state.march15ProcessedYears.includes(targetYear)){
    return { career, processed: false, releasedUids: [], decrementedCount: 0 };
  }

  let next = career;
  const hasAnyContracts = Object.values(next.teams).every(t => t.rosterContracts && Object.keys(t.rosterContracts).length > 0);
  if(!hasAnyContracts){
    next = withDefaultLeagueContracts(next, { overwriteMissingOnly: true });
  }
  const retirementStep = processOffseasonRetirements(next, targetYear, effectiveDate);
  next = retirementStep.career;

  const nextTeams = {};
  const releasedUids = [];
  const newExpirations = [];
  const newFreeAgents = [];
  const existingPool = Array.isArray(next.universe.freeAgentPool) ? next.universe.freeAgentPool : [];
  const poolSet = new Set(existingPool.map(p => p.uid));
  const currentSeasonYear = seasonYear(next.universe.seasonLabel) ?? (targetYear - 1);
  let decrementedCount = 0;

  for(const [teamUid, team] of Object.entries(next.teams)){
    const candidates = [...(team.candidatePlayerUids ?? [])];
    const contracts = { ...(team.rosterContracts ?? {}) };
    const kept = [];

    for(let idx = 0; idx < candidates.length; idx++){
      const playerUid = candidates[idx];
      const player = next.players?.[playerUid];
      const history = contracts[playerUid];
      if(!player || player.retired || !Array.isArray(history) || !history.length){
        kept.push(playerUid);
        continue;
      }
      const remaining = contractYearsRemaining(history, currentSeasonYear);
      const nextRemaining = Math.max(0, remaining - 1);
      decrementedCount += 1;

      const remainingAfter = candidates.length - idx - 1;
      if(nextRemaining === 0 && (kept.length + remainingAfter) >= 24){
        releasedUids.push(playerUid);
        delete contracts[playerUid];
        newExpirations.push({ playerUid, fromTeamUid: teamUid, year: targetYear, date: effectiveDate });
        if(rosterNationality(player) !== 'Importado' && !poolSet.has(playerUid)){
          poolSet.add(playerUid);
          newFreeAgents.push({
            uid: playerUid,
            fromTeamUid: teamUid,
            releasedYear: targetYear,
            releasedDate: effectiveDate
          });
        }
      }else{
        const lastIdx = history.length - 1;
        const retainedYears = nextRemaining === 0 ? 1 : nextRemaining;
        const updatedLast = { ...history[lastIdx], yearsRemaining: retainedYears };
        contracts[playerUid] = [...history.slice(0, lastIdx), updatedLast];
        kept.push(playerUid);
      }
    }

    const activeKeptSet = new Set(kept.filter(uid => next.players?.[uid] && !next.players[uid].retired));
    nextTeams[teamUid] = {
      ...pruneTeamReferences(team, activeKeptSet),
      candidatePlayerUids: kept,
      rosterContracts: contracts
    };
  }

  const topReleasedNames = newFreeAgents
    .slice(0, 5)
    .map(item => next.players[item.uid]?.name)
    .filter(Boolean);

  next = {
    ...next,
    teams: nextTeams,
    universe: {
      ...next.universe,
      contractExpirations: [...(next.universe.contractExpirations ?? []), ...newExpirations],
      freeAgentPool: [...existingPool, ...newFreeAgents],
      offseason: {
        ...(next.universe.offseason ?? {}),
        march15ProcessedYears: [...state.march15ProcessedYears, targetYear],
        lastCutoffDate: effectiveDate,
        lastReleasedCount: releasedUids.length
      }
    }
  };

  const inboxMsg = {
    id: `msg_march15_${targetYear}`,
    date: effectiveDate,
    category: 'board',
    priority: 'normal',
    sender: 'Oficina de Contratos · LIDOM',
    subject: `Corte contractual del 15 de marzo (${targetYear}): ${releasedUids.length} jugadores a Agencia Libre`,
    body: `Se ejecutó el ajuste anual del 15 de marzo sobre ${decrementedCount} contratos activos (-1 año restante). ${releasedUids.length} peloteros finalizaron su vínculo y pasaron a la Agencia Libre${topReleasedNames.length ? ` (destacados: ${topReleasedNames.join(', ')})` : ''}. Los novatos bajo contrato de reserva de 6–7 años permanecen protegidos.`,
    read: false,
    resolved: true
  };
  next = appendInboxMessage(next, inboxMsg);

  next = generateSocialPostsForEvent(next, {
    type: 'offseason',
    date: effectiveDate,
    offseason: {
      kind: 'march15',
      year: targetYear,
      releasedCount: releasedUids.length,
      releasedPlayers: newFreeAgents.slice(0, 6).map(item => ({
        uid: item.uid,
        name: next.players[item.uid]?.name ?? item.uid,
        fromTeamUid: item.fromTeamUid,
        position: next.players[item.uid]?.listedPosition ?? ''
      }))
    }
  });

  return { career: next, processed: true, releasedUids, decrementedCount };
}

const pesosFmt = new Intl.NumberFormat('es-DO', { style: 'currency', currency: 'DOP', maximumFractionDigits: 0 });

export function buildSeasonEndExpiringContractsEmail(career, date = ''){
  if(!career?.universe || !career?.teams) return null;
  const ownUid = career.manager?.currentTeamUid;
  const team = career.teams[ownUid];
  if(!team) return null;

  const seasonLabel = career.universe.seasonLabel ?? '';
  const currentYear = seasonYear(seasonLabel) ?? 2026;
  const nextYear = currentYear + 1;
  const march15Date = march15DateForYear(nextYear);
  const contracts = team.rosterContracts ?? {};

  const players = [];
  for(const uid of team.candidatePlayerUids ?? []){
    const player = career.players?.[uid];
    if(!player || player.retired) continue;
    const history = contracts[uid];
    if(!Array.isArray(history) || !history.length) continue;
    if(contractYearsRemaining(history, currentYear) !== 1) continue;

    const age = playerAgeInSeason(player, career);
    const position = playerPrimaryPosition(player);
    const ovr = tradePlayerOvr(uid) ?? 65;
    const activeContract = contractForYear(history, currentYear) ?? history.at(-1);
    const salaryPesos = activeContract?.perSeasonPesos ?? 0;
    const roleId = playerContractRole(player, activeContract);
    const roleLabel = roleMetadata(roleId).label;
    players.push({
      playerUid: uid,
      name: player.name,
      age,
      position,
      ovr,
      salaryPesos,
      roleId,
      roleLabel,
      yearsRemaining: 1
    });
  }

  players.sort((a, b) => b.ovr - a.ovr || b.salaryPesos - a.salaryPesos || a.name.localeCompare(b.name, 'es'));

  const effectiveDate = date || career.universe.fmClock?.date || `${nextYear}-01-30`;
  const lines = players.length
    ? players.map(p => `• ${p.name} (${p.position}${p.age !== null ? `, ${p.age} años` : ''} · OVR ${p.ovr} · ${p.roleLabel}) — Salario: ${pesosFmt.format(p.salaryPesos)}`).join('\n')
    : 'Ningún jugador de tu plantilla vence contrato en este corte del 15 de marzo.';

  return {
    id: `msg_season_end_expiring_${seasonLabel}_${ownUid}`,
    date: effectiveDate,
    category: 'board',
    priority: players.length ? 'urgent' : 'normal',
    sender: `Gerencia General y Contratos · ${team.name}`,
    subject: `Cierre de temporada ${seasonLabel}: ${players.length} ${players.length === 1 ? 'contrato vence' : 'contratos vencen'} el 15 de marzo`,
    body: `Concluida oficialmente la temporada ${seasonLabel}, te remitimos el informe ejecutivo de los jugadores de ${team.name} cuyo contrato vence en el próximo corte anual del 15 de marzo (${march15Date}). Si no son renovados antes del corte, pasarán a la Agencia Libre:\n\n${lines}`,
    read: false,
    resolved: true,
    expiringContractsReport: {
      seasonLabel,
      march15Date,
      teamUid: ownUid,
      players
    }
  };
}

export function notifySeasonEndExpiringContracts(career, date = ''){
  const inboxMessage = buildSeasonEndExpiringContractsEmail(career, date);
  if(!inboxMessage) return { career, inboxMessage: null };
  return {
    career: appendInboxMessage(career, inboxMessage),
    inboxMessage
  };
}
