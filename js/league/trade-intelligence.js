import {hasMlbStatus} from '../core/manager-profile.js';
import {careerStandings} from './career-games.js';
import {careerPitcherRole} from './career-pitcher-roles.js';
import {careerSeasonStats} from './career-season-stats.js';
import {playerMlbPermissionUsage} from './mlb-permissions.js';
import {playerAgeInSeason} from './player-ages.js';
import {isImportPlayer} from './rosters.js';
import {tradePlayerOvr} from './trade-evaluation.js';

export const TEAM_NEED_META = Object.freeze({
  SP: { label: 'Rotación Abridora (SP)', shortLabel: 'Abridor (SP)', target: 6, qualityFloor: 77 },
  RP_CP: { label: 'Bullpen / Cerrador (RP/CP)', shortLabel: 'Bullpen/CP', target: 16, qualityFloor: 76 },
  C: { label: 'Receptoría (C)', shortLabel: 'Receptor (C)', target: 4, qualityFloor: 73 },
  MI: { label: 'Infield Medio (2B/SS)', shortLabel: '2B/SS', target: 6, qualityFloor: 74 },
  CI: { label: 'Esquinas (1B/3B)', shortLabel: '1B/3B', target: 5, qualityFloor: 74 },
  OF: { label: 'Jardines (OF)', shortLabel: 'Jardines (OF)', target: 7, qualityFloor: 75 },
  LH_PWR: { label: 'Bate Zurdo / Poder', shortLabel: 'Bate Zurdo/Poder', target: 3, qualityFloor: 75 },
  REBUILD: { label: 'Reconstrucción / Prospectos', shortLabel: 'Prospectos', target: 5, qualityFloor: 65 }
});

const POSITIONAL_GROUPS = ['SP', 'RP_CP', 'C', 'MI', 'CI', 'OF'];
const MI_POSITIONS = new Set(['2B', 'SS', 'IF']);
const CI_POSITIONS = new Set(['1B', '3B']);
const OF_POSITIONS = new Set(['OF', 'LF', 'CF', 'RF']);

export function activeInjuredPlayerUids(career){
  const set = new Set();
  const currentDate = career?.universe?.currentDate ?? '';
  for(const club of Object.values(career?.teams ?? {})){
    for(const period of club?.injuryPeriods ?? []){
      if(!period?.playerUid) continue;
      if(currentDate && period.endDate && period.endDate < currentDate) continue;
      set.add(period.playerUid);
    }
  }
  return set;
}

export function playerNeedGroups(player, ovr = null){
  if(!player) return [];
  const pos = player.listedPosition;
  const effOvr = ovr ?? tradePlayerOvr(player.playerUid, player) ?? 60;
  const age = playerAgeInSeason(player) ?? 26;
  const groups = [];
  if(pos === 'P'){
    groups.push(careerPitcherRole(player.playerUid) === 'SP' ? 'SP' : 'RP_CP');
  }else{
    if(pos === 'C') groups.push('C');
    else if(MI_POSITIONS.has(pos)) groups.push('MI');
    else if(CI_POSITIONS.has(pos)) groups.push('CI');
    else if(OF_POSITIONS.has(pos)) groups.push('OF');
    else if(pos === 'DH') groups.push('CI');

    if(player.bateo === 'I' || player.bateo === 'A' || effOvr >= 78){
      groups.push('LH_PWR');
    }
  }
  if(age <= 23 && effOvr >= 62){
    groups.push('REBUILD');
  }
  return groups;
}

export function primaryNeedGroupForPlayer(player){
  if(!player) return 'CI';
  const pos = player.listedPosition;
  if(pos === 'P') return careerPitcherRole(player.playerUid) === 'SP' ? 'SP' : 'RP_CP';
  if(pos === 'C') return 'C';
  if(MI_POSITIONS.has(pos)) return 'MI';
  if(CI_POSITIONS.has(pos)) return 'CI';
  if(OF_POSITIONS.has(pos)) return 'OF';
  return 'LH_PWR';
}

export function classifyTradePlayerTier(career, playerUid, teamUid = null){
  const player = career?.players?.[playerUid];
  const ovr = tradePlayerOvr(playerUid, career) ?? 60;
  const age = playerAgeInSeason(player, career) ?? 26;
  const pos = player?.listedPosition ?? 'OF';
  const isPitcher = pos === 'P';
  const role = isPitcher ? careerPitcherRole(playerUid) : pos;

  let isTopTwoOnTeam = false;
  if(teamUid && career?.teams?.[teamUid]){
    const teamUids = career.teams[teamUid].candidatePlayerUids ?? [];
    const nativeSorted = teamUids
      .filter(u => {
        const p = career.players?.[u];
        return p && !p.retired && !isImportPlayer(p);
      })
      .map(u => ({ u, ovr: tradePlayerOvr(u, career) ?? 0 }))
      .sort((a, b) => b.ovr - a.ovr || a.u.localeCompare(b.u));
    isTopTwoOnTeam = nativeSorted.slice(0, 2).some(x => x.u === playerUid);
  }

  let isStarOrAce = false;
  let tier = 'Utility';
  if(isPitcher){
    isStarOrAce = ovr >= 83 || (role === 'SP' && ovr >= 81 && age <= 28) || (isTopTwoOnTeam && ovr >= 81);
    if(isStarOrAce){
      tier = 'Ace';
    }else if(role === 'SP'){
      tier = ovr >= 72 ? 'Regular' : (age <= 23 && ovr >= 62 ? 'Prospecto' : 'Utility');
    }else{
      tier = ovr >= 71 ? 'Relevista Setup' : (age <= 23 && ovr >= 62 ? 'Prospecto' : 'Utility');
    }
  }else{
    isStarOrAce = ovr >= 82 || (ovr >= 80 && age <= 26) || (isTopTwoOnTeam && ovr >= 80);
    if(isStarOrAce){
      tier = 'Estrella';
    }else if(ovr >= 72){
      tier = 'Regular';
    }else if(age <= 23 && ovr >= 62){
      tier = 'Prospecto';
    }else{
      tier = 'Utility';
    }
  }

  return {
    tier,
    isStarOrAce,
    ovr,
    age,
    role,
    isProspect: age <= 23 && ovr >= 62
  };
}

function teamProductionSignals(career, teamUid){
  const season = career?.universe?.seasonLabel;
  if(!season || !(career?.universe?.games ?? []).length){
    return { teamOps: null, teamEra: null, games: 0 };
  }
  try{
    const stats = careerSeasonStats(career, season, teamUid, 'regular');
    if(!stats.games) return { teamOps: null, teamEra: null, games: 0 };
    let ab = 0, h = 0, bb = 0, hbp = 0, sf = 0, tb = 0;
    for(const b of stats.batting){
      ab += b.AB ?? 0; h += b.H ?? 0; bb += b.BB ?? 0; hbp += b.HBP ?? 0; sf += b.SF ?? 0; tb += b.TB ?? 0;
    }
    let er = 0, outs = 0;
    for(const p of stats.pitching){
      er += p.ER ?? 0; outs += p.outs ?? 0;
    }
    const obp = (ab + bb + hbp + sf) > 0 ? (h + bb + hbp) / (ab + bb + hbp + sf) : null;
    const slg = ab > 0 ? tb / ab : null;
    const teamOps = obp !== null && slg !== null ? obp + slg : null;
    const teamEra = outs > 0 ? (er * 27) / outs : null;
    return { teamOps, teamEra, games: stats.games };
  }catch{
    return { teamOps: null, teamEra: null, games: 0 };
  }
}

export function computeTeamNeeds(career, teamUid){
  const team = career?.teams?.[teamUid];
  if(!team){
    return {
      teamUid,
      record: { wins: 0, losses: 0 },
      rank: null,
      isContender: false,
      isOutOfContention: false,
      needs: [],
      surplus: [],
      allGroupScores: {}
    };
  }

  const standings = careerStandings(career);
  const rankIdx = standings.findIndex(r => r.teamUid === teamUid);
  const row = rankIdx >= 0 ? standings[rankIdx] : null;
  const rank = rankIdx >= 0 ? rankIdx + 1 : null;
  const wins = row?.wins ?? 0;
  const losses = row?.losses ?? 0;
  const gamesPlayed = wins + losses;
  const winPct = gamesPlayed > 0 ? wins / gamesPlayed : 0.5;
  const isContender = gamesPlayed >= 4 ? (rank <= 3 || winPct >= 0.5) : true;
  const isOutOfContention = gamesPlayed >= 6 && (rank >= 5 || winPct < 0.4);

  const injured = activeInjuredPlayerUids(career);
  const players = career.players ?? {};
  const prod = teamProductionSignals(career, teamUid);

  const metrics = Object.fromEntries(POSITIONAL_GROUPS.map(g => [g, {
    healthy: 0,
    nativeHealthy: 0,
    injured: 0,
    injuredImpact: 0,
    mlbCount: 0,
    bestOvr: 0,
    ovrs: []
  }]));

  let leftyPowerCount = 0;
  let prospectCount = 0;
  let ageSum = 0;
  let ageCount = 0;
  let hasCloser = false;

  for(const uid of team.candidatePlayerUids ?? []){
    const p = players[uid];
    if(!p || p.retired) continue;
    const ovr = tradePlayerOvr(uid, career) ?? 60;
    const age = playerAgeInSeason(p, career) ?? 26;
    const isInj = injured.has(uid);
    const group = primaryNeedGroupForPlayer(p);
    const bucket = metrics[group];
    if(bucket){
      if(isInj){
        bucket.injured++;
        if(ovr >= 72) bucket.injuredImpact++;
      }else{
        bucket.healthy++;
        if(!isImportPlayer(p)) bucket.nativeHealthy++;
        if(hasMlbStatus(p, ovr)) bucket.mlbCount++;
        if(ovr > bucket.bestOvr) bucket.bestOvr = ovr;
        bucket.ovrs.push(ovr);
        if(group === 'RP_CP' && careerPitcherRole(uid) === 'CP' && ovr >= 73){
          hasCloser = true;
        }
      }
    }
    if(!isInj){
      ageSum += age;
      ageCount++;
      if(!isImportPlayer(p) && age <= 23 && ovr >= 62) prospectCount++;
      if(p.listedPosition !== 'P' && ((p.bateo === 'I' || p.bateo === 'A') && ovr >= 68 || ovr >= 79)){
        leftyPowerCount++;
      }
    }
  }

  const allGroupScores = {};
  const needList = [];
  const surplusList = [];

  for(const group of POSITIONAL_GROUPS){
    const meta = TEAM_NEED_META[group];
    const m = metrics[group];
    const deficit = meta.target - m.healthy;
    let score = deficit * 4.5;
    if(m.injured > 0) score += m.injuredImpact * 3.0 + (m.injured - m.injuredImpact) * 1.2;
    if(m.bestOvr < meta.qualityFloor) score += (meta.qualityFloor - m.bestOvr) * 0.7;
    if(group === 'RP_CP' && !hasCloser) score += 2.5;
    if(m.healthy > 0 && (m.mlbCount / m.healthy) > 0.55) score += 2.0;
    if(prod.games >= 4 && prod.teamEra !== null && prod.teamEra > 4.6 && (group === 'SP' || group === 'RP_CP')){
      score += 2.2;
    }
    if(prod.games >= 4 && prod.teamOps !== null && prod.teamOps < 0.68 && (group === 'CI' || group === 'OF')){
      score += 1.6;
    }

    const roundedScore = Math.round(score * 10) / 10;
    allGroupScores[group] = roundedScore;

    let reason = 'Profundidad justa';
    if(m.injuredImpact > 0) reason = 'Baja por lesión';
    else if(deficit > 0) reason = 'Falta de profundidad';
    else if(m.bestOvr < meta.qualityFloor) reason = 'Requiere mayor OVR';
    else if(m.healthy > 0 && (m.mlbCount / m.healthy) > 0.55) reason = 'Riesgo permiso MLB';

    needList.push({
      group,
      label: meta.label,
      shortLabel: meta.shortLabel,
      score: roundedScore,
      deficit,
      reason
    });

    const excess = m.healthy - meta.target;
    if(excess >= 1 && m.nativeHealthy >= 3 && m.injured === 0 && m.bestOvr >= meta.qualityFloor - 2){
      surplusList.push({
        group,
        label: meta.label,
        shortLabel: meta.shortLabel,
        excess,
        count: m.healthy
      });
    }
  }

  let lhScore = (TEAM_NEED_META.LH_PWR.target - leftyPowerCount) * 3.2;
  if(prod.games >= 4 && prod.teamOps !== null && prod.teamOps < 0.68) lhScore += 2.5;
  lhScore = Math.round(lhScore * 10) / 10;
  allGroupScores.LH_PWR = lhScore;
  if(lhScore > 0){
    needList.push({
      group: 'LH_PWR',
      label: TEAM_NEED_META.LH_PWR.label,
      shortLabel: TEAM_NEED_META.LH_PWR.shortLabel,
      score: lhScore,
      deficit: Math.max(0, TEAM_NEED_META.LH_PWR.target - leftyPowerCount),
      reason: 'Poca pólvora zurda'
    });
  }

  const avgAge = ageCount > 0 ? ageSum / ageCount : 26;
  let rebuildScore = 0;
  if(isOutOfContention) rebuildScore += 6.5;
  if(avgAge >= 29.5 && prospectCount < 5) rebuildScore += 3.5;
  rebuildScore = Math.round(rebuildScore * 10) / 10;
  allGroupScores.REBUILD = rebuildScore;
  if(rebuildScore > 0){
    needList.push({
      group: 'REBUILD',
      label: TEAM_NEED_META.REBUILD.label,
      shortLabel: TEAM_NEED_META.REBUILD.shortLabel,
      score: rebuildScore,
      deficit: Math.max(0, TEAM_NEED_META.REBUILD.target - prospectCount),
      reason: isOutOfContention ? 'Fuera de contención' : 'Núcleo veterano'
    });
  }

  needList.sort((a, b) => b.score - a.score || a.group.localeCompare(b.group));
  const positiveNeeds = needList.filter(n => n.score > 0);
  const needs = (positiveNeeds.length ? positiveNeeds : needList).slice(0, 3);
  surplusList.sort((a, b) => b.excess - a.excess || b.count - a.count || a.group.localeCompare(b.group));

  return {
    teamUid,
    record: { wins, losses },
    rank,
    isContender,
    isOutOfContention,
    needs,
    surplus: surplusList.slice(0, 3),
    allGroupScores
  };
}

export function tradeContextMultiplier(career, playerUid, receivingTeamUid = null){
  const p = career?.players?.[playerUid];
  if(!p) return 1;
  const ovr = tradePlayerOvr(playerUid, career) ?? 60;
  const age = playerAgeInSeason(p, career) ?? 26;
  let mult = 1;

  if(receivingTeamUid && career?.teams?.[receivingTeamUid]){
    const needs = computeTeamNeeds(career, receivingTeamUid);
    if(needs.isOutOfContention){
      if(age <= 23) mult += 0.22;
      else if(age >= 32) mult -= 0.18;
    }else if(needs.isContender){
      if(ovr >= 75 && age >= 24) mult += 0.14;
      else if(age <= 21 && ovr < 68) mult -= 0.1;
    }
    const groups = playerNeedGroups(p, ovr);
    if(needs.surplus.some(s => groups.includes(s.group))){
      mult -= 0.1;
    }
  }

  const perm = playerMlbPermissionUsage(career, playerUid, career?.universe?.currentDate ?? '');
  if(perm?.shutdown) mult -= 0.25;
  else if(perm?.warning) mult -= 0.12;

  return Math.max(0.55, Math.min(1.4, Math.round(mult * 100) / 100));
}

export function isCoherentAiTrade(career, teamA, teamB, giveA = [], giveB = []){
  const needsA = computeTeamNeeds(career, teamA.teamUid);
  const needsB = computeTeamNeeds(career, teamB.teamUid);

  const checkSeller = (sellerNeeds, outgoingUids, incomingUids) => {
    if(!sellerNeeds.isOutOfContention) return true;
    const losingTopProspect = outgoingUids.some(u => {
      const p = career.players?.[u];
      return p && (playerAgeInSeason(p, career) ?? 26) <= 23 && (tradePlayerOvr(u, career) ?? 0) >= 68;
    });
    const gettingOldVet = incomingUids.every(u => {
      const p = career.players?.[u];
      return p && (playerAgeInSeason(p, career) ?? 26) >= 32;
    });
    return !(losingTopProspect && gettingOldVet);
  };

  return checkSeller(needsA, giveA, giveB) && checkSeller(needsB, giveB, giveA);
}
