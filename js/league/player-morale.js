import {isVeteranOrStar,readManagerProfile} from '../core/manager-profile.js';
import {CONTRACT_ROLES,NO_COMPLAINT_ROLES,playerContractRole} from './contract-roles.js';
import {injuryForDay} from './injuries.js';
import {tradePlayerOvr} from './trade-evaluation.js';

export const DEFAULT_PLAYER_MORALE = 68;

export const MORALE_TIERS = Object.freeze([
  Object.freeze({ code: 'euforico', label: 'Eufórico', min: 80, max: 100 }),
  Object.freeze({ code: 'contento', label: 'Contento', min: 65, max: 79 }),
  Object.freeze({ code: 'normal', label: 'Normal', min: 40, max: 64 }),
  Object.freeze({ code: 'inquieto', label: 'Inquieto', min: 26, max: 39 }),
  Object.freeze({ code: 'descontento', label: 'Descontento', min: 0, max: 25 })
]);

export function clampMorale(value){
  if(!Number.isFinite(value)) return DEFAULT_PLAYER_MORALE;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function initialPlayerMorale(player, isOwnTeam = false, managerProfile = null, seasonLabel = ''){
  if(!isOwnTeam || !managerProfile?.modifiers) return DEFAULT_PLAYER_MORALE;
  const mult = managerProfile.modifiers.baseMoraleMultiplier ?? 1;
  if(mult <= 1) return DEFAULT_PLAYER_MORALE;
  const ovr = tradePlayerOvr(player?.playerUid);
  const vetBonus = isVeteranOrStar(player, ovr, seasonLabel) ? (managerProfile.modifiers.veteranLeadershipBonus ?? 0) : 0;
  return clampMorale(Math.round(DEFAULT_PLAYER_MORALE * mult) + vetBonus);
}

export function computeTeamTalkMoraleDelta(baseDelta, career){
  if(!Number.isFinite(baseDelta) || baseDelta <= 0) return baseDelta;
  const mult = readManagerProfile(career).modifiers.teamTalkMultiplier ?? 1;
  if(mult <= 1) return baseDelta;
  return Math.min(10, Math.max(baseDelta + 1, Math.round(baseDelta * mult)));
}

export function readPlayerFormBoost(career, playerUid){
  if(!career?.universe?.clubhouseTalks?.formBoostsByUid || !playerUid) return null;
  const entry = career.universe.clubhouseTalks.formBoostsByUid[playerUid];
  if(!entry || !Number.isFinite(entry.gamesLeft) || entry.gamesLeft <= 0) return null;
  return entry;
}

export function playerMoraleValue(player){
  return Number.isFinite(player?.moral) ? clampMorale(player.moral) : DEFAULT_PLAYER_MORALE;
}

export function moraleTier(value){
  const score = clampMorale(value);
  return MORALE_TIERS.find(tier => score >= tier.min && score <= tier.max) ?? MORALE_TIERS[2];
}

export function clubhouseChemistry(career, teamUid = career?.manager?.currentTeamUid){
  const team = career?.teams?.[teamUid];
  if(!team) return { average: DEFAULT_PLAYER_MORALE, tier: moraleTier(DEFAULT_PLAYER_MORALE), unhappyCount: 0, euphoricCount: 0, total: 0 };
  const active = (team.candidatePlayerUids ?? [])
    .map(uid => career.players?.[uid])
    .filter(p => p && !p.retired);
  if(!active.length){
    return { average: DEFAULT_PLAYER_MORALE, tier: moraleTier(DEFAULT_PLAYER_MORALE), unhappyCount: 0, euphoricCount: 0, total: 0 };
  }
  let sum = 0;
  let unhappyCount = 0;
  let euphoricCount = 0;
  for(const p of active){
    const m = playerMoraleValue(p);
    sum += m;
    if(m <= 25) unhappyCount++;
    else if(m >= 80) euphoricCount++;
  }
  const average = Math.round(sum / active.length);
  return {
    average,
    tier: moraleTier(average),
    unhappyCount,
    euphoricCount,
    total: active.length
  };
}

export function isClutchSituation(matchState){
  if(!matchState) return false;
  const diff = Math.abs((matchState.score?.home ?? 0) - (matchState.score?.away ?? 0));
  if((matchState.inning ?? 1) >= 7 && diff <= 2) return true;
  if((matchState.bases?.second || matchState.bases?.third) && diff <= 3) return true;
  return false;
}

export function moralePerformanceShift(morale, isClutch = false){
  if(!Number.isFinite(morale)) return 0;
  const score = clampMorale(morale);
  if(score <= 25) return -0.03;
  if(isClutch && score >= 90) return 0.03;
  if(isClutch && score >= 80) return 0.02;
  return 0;
}

export function teamRecentStreak(career, teamUid){
  const season = career?.universe?.seasonLabel;
  if(!season || !teamUid) return { type: null, count: 0 };
  const allGames = [
    ...(career.universe?.games ?? []).filter(g => g.season === season),
    ...(career.universe?.roundRobin?.[season]?.games ?? []),
    ...(career.universe?.finalSeries?.[season]?.games ?? [])
  ];
  const teamGames = allGames.filter(g =>
    g?.match?.status === 'FINISHED' &&
    (g.match.teams?.home?.teamUid === teamUid || g.match.teams?.away?.teamUid === teamUid)
  );
  if(!teamGames.length) return { type: null, count: 0 };

  let streakType = null;
  let count = 0;
  for(let i = teamGames.length - 1; i >= 0; i--){
    const g = teamGames[i];
    const side = g.match.teams.home.teamUid === teamUid ? 'home' : 'away';
    const won = g.match.winner === side;
    const result = won ? 'W' : 'L';
    if(streakType === null){
      streakType = result;
      count = 1;
    }else if(streakType === result){
      count++;
    }else{
      break;
    }
  }
  return { type: streakType, count };
}

export function adjustPlayerMorale(career, playerUid, delta){
  const player = career?.players?.[playerUid];
  if(!player || !Number.isFinite(delta) || delta === 0) return career;
  const nextMorale = clampMorale(playerMoraleValue(player) + delta);
  if(nextMorale === player.moral) return career;
  return {
    ...career,
    players: {
      ...career.players,
      [playerUid]: { ...player, moral: nextMorale }
    }
  };
}

export function adjustTeamMorale(career, teamUid, delta){
  const team = career?.teams?.[teamUid];
  if(!team || !Number.isFinite(delta) || delta === 0) return career;
  const nextPlayers = { ...career.players };
  let changed = false;
  for(const uid of team.candidatePlayerUids ?? []){
    const p = nextPlayers[uid];
    if(!p || p.retired) continue;
    const nextMorale = clampMorale(playerMoraleValue(p) + delta);
    if(nextMorale !== p.moral){
      nextPlayers[uid] = { ...p, moral: nextMorale };
      changed = true;
    }
  }
  return changed ? { ...career, players: nextPlayers } : career;
}

function matchParticipantsForSide(match, side){
  if(match?.compacted === true && Array.isArray(match.compactedParticipantsBySide?.[side])){
    return new Set(match.compactedParticipantsBySide[side]);
  }
  const set = new Set();
  const team = match?.teams?.[side];
  if(!team) return set;
  if(team.pitcherUid) set.add(team.pitcherUid);
  for(const p of team.initialLineup ?? []){
    if(p?.playerUid) set.add(p.playerUid);
  }
  for(const e of match.events ?? []){
    if(e.type === 'PITCHER_CHANGED' && e.side === side && e.newPitcherUid) set.add(e.newPitcherUid);
    if(e.type === 'CAREER_PLAYER_SUBSTITUTED' && e.side === side && e.toUid) set.add(e.toUid);
  }
  return set;
}

export function applyPostGameMorale(career, completedGames = [], currentDate = ''){
  if(!career?.players || !career?.teams || !completedGames.length){
    return { career, discontentUids: [] };
  }
  const prevTracker = career.universe?.moraleTracker ?? {};
  const benchStreaks = { ...(prevTracker.benchStreaks ?? {}) };
  const alertCooldownByUid = { ...(prevTracker.alertCooldownByUid ?? {}) };
  const nextPlayers = { ...career.players };
  const affectedTeams = new Set();
  const ownTeamUid = career.manager?.currentTeamUid;
  const ownProfile = readManagerProfile(career);
  const seasonLabel = career.universe?.seasonLabel ?? '';

  for(const game of completedGames){
    const match = game?.match;
    if(!match || match.status !== 'FINISHED') continue;
    const gameDate = game.date ?? currentDate;
    for(const side of ['away', 'home']){
      const teamUid = match.teams?.[side]?.teamUid;
      const team = career.teams[teamUid];
      if(!team) continue;
      affectedTeams.add(teamUid);
      const isOwn = teamUid === ownTeamUid && (ownProfile.modifiers.baseMoraleMultiplier ?? 1) > 1;
      const played = matchParticipantsForSide(match, side);
      for(const uid of team.candidatePlayerUids ?? []){
        const player = nextPlayers[uid];
        if(!player || player.retired) continue;
        let delta = 0;
        if(played.has(uid)){
          benchStreaks[uid] = 0;
          delta += 2;
        }else if(!gameDate || !injuryForDay(team, uid, gameDate, career)){
          const contract = team.rosterContracts?.[uid]?.at(-1);
          const roleId = playerContractRole(player, contract);
          if(NO_COMPLAINT_ROLES.has(roleId)){
            benchStreaks[uid] = 0;
          }else{
            benchStreaks[uid] = (benchStreaks[uid] ?? 0) + 1;
            const roleMeta = CONTRACT_ROLES[roleId];
            const ovr = tradePlayerOvr(uid) ?? 65;
            const tolerance = Math.min(roleMeta?.benchToleranceDays ?? 5, ovr >= 75 ? 4 : 99);
            if(benchStreaks[uid] >= tolerance){
              const basePenalty = roleMeta?.moralePenalty ?? 4;
              const softened = isOwn && isVeteranOrStar(player, ovr, seasonLabel)
                ? Math.max(1, Math.round(basePenalty * 0.75))
                : basePenalty;
              delta -= softened;
            }
          }
        }
        if(delta !== 0){
          nextPlayers[uid] = { ...player, moral: clampMorale(playerMoraleValue(player) + delta) };
        }
      }
    }
  }

  // Impacto por rachas del club
  for(const teamUid of affectedTeams){
    const streak = teamRecentStreak(career, teamUid);
    let streakDelta = 0;
    if(streak.type === 'W' && streak.count >= 2){
      streakDelta = streak.count >= 3 ? 3 : 2;
    }else if(streak.type === 'L' && streak.count >= 2){
      streakDelta = streak.count >= 3 ? -3 : -2;
    }
    if(streakDelta !== 0){
      const team = career.teams[teamUid];
      const isOwn = teamUid === ownTeamUid && (ownProfile.modifiers.baseMoraleMultiplier ?? 1) > 1;
      for(const uid of team?.candidatePlayerUids ?? []){
        const player = nextPlayers[uid];
        if(!player || player.retired) continue;
        const vetBonus = isOwn && streakDelta > 0 && isVeteranOrStar(player, tradePlayerOvr(uid), seasonLabel) ? 1 : 0;
        nextPlayers[uid] = { ...player, moral: clampMorale(playerMoraleValue(player) + streakDelta + vetBonus) };
      }
    }
  }

  const ownTeam = career.teams[career.manager?.currentTeamUid];
  const discontentUids = [];
  if(ownTeam){
    for(const uid of ownTeam.candidatePlayerUids ?? []){
      const player = nextPlayers[uid];
      if(player && !player.retired && playerMoraleValue(player) <= 25){
        discontentUids.push(uid);
      }
    }
  }

  // Decaer estado de forma temporal de charlas de clubhouse tras partidos jugados
  let nextClubhouseTalks = career.universe?.clubhouseTalks;
  const existingBoosts = nextClubhouseTalks?.formBoostsByUid;
  if(existingBoosts && typeof existingBoosts === 'object'){
    const affectedPlayerUids = new Set();
    for(const teamUid of affectedTeams){
      for(const uid of career.teams?.[teamUid]?.candidatePlayerUids ?? []){
        affectedPlayerUids.add(uid);
      }
    }
    let boostsChanged = false;
    const nextBoosts = {};
    for(const [uid, entry] of Object.entries(existingBoosts)){
      if(!entry || !Number.isFinite(entry.gamesLeft) || entry.gamesLeft <= 0){
        boostsChanged = true;
        continue;
      }
      if(affectedPlayerUids.has(uid)){
        boostsChanged = true;
        const left = entry.gamesLeft - 1;
        if(left > 0){
          nextBoosts[uid] = { ...entry, gamesLeft: left };
        }
      }else{
        nextBoosts[uid] = entry;
      }
    }
    if(boostsChanged){
      nextClubhouseTalks = {
        ...nextClubhouseTalks,
        formBoostsByUid: nextBoosts
      };
    }
  }

  return {
    career: {
      ...career,
      players: nextPlayers,
      universe: {
        ...career.universe,
        moraleTracker: { benchStreaks, alertCooldownByUid },
        ...(nextClubhouseTalks !== undefined ? { clubhouseTalks: nextClubhouseTalks } : {})
      }
    },
    discontentUids
  };
}

export function buildMatchMoraleMap(career, teamUids = []){
  if(!career?.players || !career?.teams) return null;
  const map = {};
  let hasActive = false;
  for(const teamUid of teamUids){
    const team = career.teams[teamUid];
    if(!team) continue;
    for(const uid of team.candidatePlayerUids ?? []){
      const p = career.players[uid];
      if(!p || p.retired) continue;
      const m = playerMoraleValue(p);
      const form = readPlayerFormBoost(career, uid);
      const effectiveMorale = form ? clampMorale(m + (form.moraleMatchBonus ?? form.delta * 5)) : m;
      if(effectiveMorale >= 80 || effectiveMorale <= 25){
        map[uid] = effectiveMorale;
        hasActive = true;
      }
    }
  }
  return hasActive ? map : null;
}
