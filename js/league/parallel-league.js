import {RULES} from '../core/rules.js';
import {pruneBattingLineups} from './batting-lineups.js';
import {regularQualification} from './regular-qualification.js';
import {playerAgeInSeason} from './player-ages.js';
import {isImportPlayer} from './rosters.js';
import {buildRookieDetailedAttributes} from './rookie-draft.js';
import {tradePlayerOvr} from './trade-evaluation.js';

export const PARALLEL_ROSTER_MAX = 25;
export const BIG_ROSTER_RESERVE_MAX = 115;
export const PARALLEL_MAX_DEMOTE_AGE = 23;

export const PARALLEL_FOCUSES = Object.freeze({
  contact_discipline: { id: 'contact_discipline', label: 'Contacto y Disciplina', kind: 'batter' },
  power: { id: 'power', label: 'Poder al Bate', kind: 'batter' },
  speed_defense: { id: 'speed_defense', label: 'Velocidad y Defensa', kind: 'batter' },
  command_repertoire: { id: 'command_repertoire', label: 'Comando y Repertorio', kind: 'pitcher' },
  secondary_position: { id: 'secondary_position', label: 'Entrenar Posición Secundaria', kind: 'batter' }
});

const SECONDARY_FALLBACKS = Object.freeze({
  C: ['1B'],
  '1B': ['LF', 'RF'],
  '2B': ['SS', '3B'],
  '3B': ['1B', '2B', 'SS'],
  SS: ['2B', '3B'],
  LF: ['CF', 'RF'],
  CF: ['LF', 'RF'],
  RF: ['LF', 'CF'],
  OF: ['1B', 'DH'],
  DH: ['1B']
});

function hashSeed(str){
  let h = 2166136261;
  const s = String(str ?? '');
  for(let i = 0; i < s.length; i++){
    h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  }
  return (h >>> 0) || 1;
}

function clamp(v, min, max){
  return Math.max(min, Math.min(max, Math.round(v)));
}

export function parallelPlayerOvr(player){
  if(!player) return 60;
  const base = tradePlayerOvr(player.playerUid);
  const boost = Number(player.parallelOvrBoost ?? 0) || 0;
  if(base !== null) return Math.min(99, base + boost);
  return clamp(Number(player.legacyRatings?.ovr ?? 62), 40, 99);
}

export function parallelPlayerPotential(player){
  const ovr = parallelPlayerOvr(player);
  const pot = Number(player?.legacyRatings?.potential ?? (ovr + 6));
  return Math.max(ovr, clamp(pot, ovr, 99));
}

export function defaultFocusForPlayer(player){
  return player?.listedPosition === 'P' ? 'command_repertoire' : 'contact_discipline';
}

export function isEligibleForParallelLeague(player){
  if(!player || player.retired || isImportPlayer(player)) return false;
  const age = Number(playerAgeInSeason(player) ?? 26);
  if(age <= PARALLEL_MAX_DEMOTE_AGE) return true;
  if(player.draftYear || player.rolContrato === 'prospecto') return true;
  if(['Rookie', 'Clase A', 'Clase A+'].includes(player.legacyRatings?.level)) return true;
  return false;
}

export function readParallelLeagueState(career){
  const seasonLabel = career?.universe?.seasonLabel ?? RULES.seasonLabel;
  const raw = career?.universe?.parallelLeague;
  const baseStandings = Object.fromEntries(
    Object.keys(career?.teams ?? {}).map(teamUid => [teamUid, { wins: 0, losses: 0, rs: 0, ra: 0 }])
  );
  if(!raw || raw.seasonLabel !== seasonLabel){
    return {
      seasonLabel,
      standings: baseStandings,
      playerStats: {},
      focusByUid: raw?.focusByUid ?? {},
      progressByUid: raw?.progressByUid ?? {},
      lastSimulatedDate: ''
    };
  }
  return {
    seasonLabel,
    standings: { ...baseStandings, ...(raw.standings ?? {}) },
    playerStats: raw.playerStats ?? {},
    focusByUid: raw.focusByUid ?? {},
    progressByUid: raw.progressByUid ?? {},
    lastSimulatedDate: raw.lastSimulatedDate ?? ''
  };
}

export function teamParallelRosterUids(team){
  return Array.isArray(team?.parallelRosterUids) ? team.parallelRosterUids : [];
}

export function teamBigRosterUids(team, players = {}){
  const parallel = new Set(teamParallelRosterUids(team));
  return (team?.candidatePlayerUids ?? []).filter(uid => !parallel.has(uid) && players[uid] && !players[uid].retired);
}

function removeFromBigRosterPlans(team, playerUid){
  const weeklyRosterUids = (team.weeklyRosterUids ?? []).filter(u => u !== playerUid);
  const dailyRosterUids = (team.dailyRosterUids ?? []).filter(u => u !== playerUid);
  const plan = team.rosterPlan;
  if(!plan){
    return { weeklyRosterUids, dailyRosterUids };
  }
  const cleanMap = map => Object.fromEntries(
    Object.entries(map ?? {}).map(([k, list]) => [k, Array.isArray(list) ? list.filter(u => u !== playerUid) : list])
  );
  const daily = cleanMap(plan.daily);
  const rosterPlan = {
    ...plan,
    weekly: cleanMap(plan.weekly),
    daily
  };
  if(plan.startingPitchers){
    rosterPlan.startingPitchers = Object.fromEntries(
      Object.entries(plan.startingPitchers).filter(([, uid]) => uid !== playerUid)
    );
  }
  if(plan.battingLineups){
    rosterPlan.battingLineups = pruneBattingLineups(plan.battingLineups, daily);
  }
  return { weeklyRosterUids, dailyRosterUids, rosterPlan };
}

export function sendToParallelLeague(career, playerUid, teamUid = career?.manager?.currentTeamUid){
  const team = career?.teams?.[teamUid];
  const player = career?.players?.[playerUid];
  if(!team || !player || player.retired){
    throw Error('Selecciona un jugador válido de la franquicia.');
  }
  if(!team.candidatePlayerUids?.includes(playerUid)){
    throw Error('El jugador no pertenece a esta franquicia.');
  }
  if(isImportPlayer(player)){
    throw Error('Los jugadores importados no pueden enviarse a la Liga Paralela.');
  }
  if(!isEligibleForParallelLeague(player)){
    throw Error('Solo jugadores jóvenes (≤ 23 años) o estatus prospecto/novato pueden bajar a Liga Paralela.');
  }
  const currentParallel = teamParallelRosterUids(team);
  if(currentParallel.includes(playerUid)){
    throw Error(`${player.name} ya se encuentra en la Liga Paralela.`);
  }
  if(currentParallel.length >= PARALLEL_ROSTER_MAX){
    throw Error(`La Liga Paralela alcanzó su límite de ${PARALLEL_ROSTER_MAX} cupos.`);
  }

  const pl = readParallelLeagueState(career);
  const focus = pl.focusByUid[playerUid] ?? defaultFocusForPlayer(player);
  const planUpdates = removeFromBigRosterPlans(team, playerUid);

  return {
    ...career,
    teams: {
      ...career.teams,
      [teamUid]: {
        ...team,
        ...planUpdates,
        parallelRosterUids: [...currentParallel, playerUid]
      }
    },
    universe: {
      ...career.universe,
      parallelLeague: {
        ...pl,
        focusByUid: { ...pl.focusByUid, [playerUid]: focus }
      }
    }
  };
}

export function promoteFromParallelLeague(career, playerUid, teamUid = career?.manager?.currentTeamUid){
  const team = career?.teams?.[teamUid];
  const player = career?.players?.[playerUid];
  if(!team || !player || player.retired){
    throw Error('Selecciona un jugador válido de la Liga Paralela.');
  }
  const currentParallel = teamParallelRosterUids(team);
  if(!currentParallel.includes(playerUid)){
    throw Error(`${player.name} no está asignado a la Liga Paralela.`);
  }
  const bigCount = teamBigRosterUids(team, career.players).length;
  if(bigCount >= BIG_ROSTER_RESERVE_MAX){
    throw Error(`El Roster Grande está lleno (${bigCount}/${BIG_ROSTER_RESERVE_MAX}). Envía un joven a Liga Paralela primero.`);
  }

  return {
    ...career,
    teams: {
      ...career.teams,
      [teamUid]: {
        ...team,
        parallelRosterUids: currentParallel.filter(u => u !== playerUid)
      }
    }
  };
}

export function setParallelTrainingFocus(career, playerUid, focusId){
  const player = career?.players?.[playerUid];
  const focus = PARALLEL_FOCUSES[focusId];
  if(!player || !focus){
    throw Error('Enfoque de desarrollo inválido.');
  }
  if(player.listedPosition === 'P' && focus.kind !== 'pitcher'){
    throw Error('Los lanzadores deben usar el enfoque de Comando y Repertorio.');
  }
  if(player.listedPosition !== 'P' && focus.kind !== 'batter'){
    throw Error('El enfoque Comando y Repertorio es exclusivo para lanzadores.');
  }
  const pl = readParallelLeagueState(career);
  return {
    ...career,
    universe: {
      ...career.universe,
      parallelLeague: {
        ...pl,
        focusByUid: { ...pl.focusByUid, [playerUid]: focusId }
      }
    }
  };
}

export function formatParallelPlayerStats(player, rawStats = {}){
  const isPitcher = player?.listedPosition === 'P';
  const jj = rawStats.jj ?? 0;
  if(isPitcher){
    const ipOuts = rawStats.ipOuts ?? 0;
    const ip = `${Math.floor(ipOuts / 3)}.${ipOuts % 3}`;
    const er = rawStats.er ?? 0;
    const k = rawStats.k ?? 0;
    const bb = rawStats.bbP ?? 0;
    const h = rawStats.hP ?? 0;
    const era = ipOuts > 0 ? ((er * 27) / ipOuts).toFixed(2) : '0.00';
    const whip = ipOuts > 0 ? (((bb + h) * 3) / ipOuts).toFixed(2) : '0.00';
    return { isPitcher: true, jj, ip, ipOuts, er, k, bb, h, era, whip, eraNum: ipOuts > 0 ? (er * 27) / ipOuts : 9.99 };
  }
  const ab = rawStats.ab ?? 0;
  const h = rawStats.h ?? 0;
  const hr = rawStats.hr ?? 0;
  const rbi = rawStats.rbi ?? 0;
  const bb = rawStats.bb ?? 0;
  const tb = rawStats.tb ?? 0;
  const avgNum = ab > 0 ? h / ab : 0;
  const obp = (ab + bb) > 0 ? (h + bb) / (ab + bb) : 0;
  const slg = ab > 0 ? tb / ab : 0;
  const opsNum = obp + slg;
  return {
    isPitcher: false,
    jj,
    ab,
    h,
    hr,
    rbi,
    bb,
    avg: avgNum.toFixed(3).replace(/^0/, ''),
    ops: opsNum.toFixed(3).replace(/^0/, ''),
    avgNum,
    opsNum
  };
}

export function isParallelProspectReady(career, playerUid){
  const player = career?.players?.[playerUid];
  if(!player || player.retired) return false;
  const ovr = parallelPlayerOvr(player);
  if(ovr >= 71) return true;
  const pl = readParallelLeagueState(career);
  const formatted = formatParallelPlayerStats(player, pl.playerStats[playerUid]);
  if(formatted.jj < 5) return false;
  if(formatted.isPitcher){
    return ovr >= 66 && formatted.ipOuts >= 15 && formatted.eraNum <= 3.40;
  }
  return ovr >= 66 && formatted.opsNum >= 0.800;
}

function applyAttributeProgression(player, focusId){
  const pot = parallelPlayerPotential(player);
  const curOvr = parallelPlayerOvr(player);
  if(curOvr >= pot) return { player, ovrGained: 0, secondaryAdded: null };

  const ratings = { ...(player.legacyRatings ?? {}) };
  const isDynamic = tradePlayerOvr(player.playerUid) === null;
  const detailed = (player.detailedAttributes || isDynamic)
    ? { ...(player.detailedAttributes ?? buildRookieDetailedAttributes(player)) }
    : null;
  let secondaryAdded = null;
  let nextSec = Array.isArray(player.posicionesSecundarias) ? [...player.posicionesSecundarias] : [];

  if(player.listedPosition === 'P'){
    ratings.controlRating = clamp((ratings.controlRating ?? curOvr) + 1, 40, 99);
    ratings.stuffRating = clamp((ratings.stuffRating ?? curOvr) + 1, 40, 99);
    ratings.staminaRating = clamp((ratings.staminaRating ?? curOvr) + 1, 40, 99);
    if(detailed){
      detailed.CTL = clamp((detailed.CTL ?? curOvr) + 1, 35, 99);
      detailed.MOV = clamp((detailed.MOV ?? curOvr) + 1, 35, 99);
      detailed.K9 = clamp((detailed.K9 ?? curOvr) + 1, 35, 99);
      detailed.VEL_PIT = clamp((detailed.VEL_PIT ?? curOvr) + 1, 35, 99);
      detailed.STA = clamp((detailed.STA ?? curOvr) + 1, 35, 99);
    }
  }else if(focusId === 'power'){
    ratings.powerRating = clamp((ratings.powerRating ?? curOvr) + 2, 40, 99);
    ratings.contact = clamp((ratings.contact ?? curOvr) + 1, 40, 99);
    if(detailed){
      detailed.POW = clamp((detailed.POW ?? curOvr) + 2, 35, 99);
      detailed.CON = clamp((detailed.CON ?? curOvr) + 1, 35, 99);
    }
  }else if(focusId === 'speed_defense'){
    ratings.speed = clamp((ratings.speed ?? curOvr) + 2, 40, 99);
    ratings.fielding = clamp((ratings.fielding ?? curOvr) + 2, 40, 99);
    ratings.armRating = clamp((ratings.armRating ?? curOvr) + 1, 40, 99);
    if(detailed){
      detailed.VEL_RUN = clamp((detailed.VEL_RUN ?? curOvr) + 2, 35, 99);
      detailed.ROB = clamp((detailed.ROB ?? curOvr) + 1, 30, 99);
      detailed.FLD = clamp((detailed.FLD ?? curOvr) + 2, 35, 99);
      detailed.RNG = clamp((detailed.RNG ?? curOvr) + 1, 35, 99);
      detailed.ARM = clamp((detailed.ARM ?? curOvr) + 1, 35, 99);
    }
  }else if(focusId === 'secondary_position'){
    ratings.fielding = clamp((ratings.fielding ?? curOvr) + 1, 40, 99);
    if(detailed){
      detailed.FLD = clamp((detailed.FLD ?? curOvr) + 1, 35, 99);
      detailed.REA = clamp((detailed.REA ?? curOvr) + 1, 35, 99);
    }
    const candidates = SECONDARY_FALLBACKS[player.listedPosition] ?? ['DH'];
    const candidate = candidates.find(pos => !nextSec.includes(pos));
    if(candidate){
      nextSec.push(candidate);
      secondaryAdded = candidate;
    }
  }else{
    ratings.contact = clamp((ratings.contact ?? curOvr) + 2, 40, 99);
    ratings.contactRating = clamp((ratings.contactRating ?? curOvr) + 2, 40, 99);
    if(detailed){
      detailed.CON = clamp((detailed.CON ?? curOvr) + 2, 35, 99);
      detailed.DIS = clamp((detailed.DIS ?? curOvr) + 1, 35, 99);
      detailed.VIS = clamp((detailed.VIS ?? curOvr) + 1, 35, 99);
    }
  }

  const nextBoost = !isDynamic
    ? (Number(player.parallelOvrBoost ?? 0) + 1)
    : player.parallelOvrBoost;
  if(isDynamic){
    ratings.ovr = Math.min(pot, curOvr + 1);
  }

  return {
    player: {
      ...player,
      legacyRatings: ratings,
      ...(detailed ? { detailedAttributes: detailed } : {}),
      ...(nextBoost !== undefined ? { parallelOvrBoost: nextBoost } : {}),
      posicionesSecundarias: nextSec
    },
    ovrGained: 1,
    secondaryAdded
  };
}

export function simulateParallelLeagueDay(career, currentDate){
  if(!career?.teams || !career?.players || !currentDate) return { career, inboxMessages: [] };
  const season = career.universe?.seasonLabel;
  if(career.universe?.regularClosures?.[season]) return { career, inboxMessages: [] };
  try{
    if(regularQualification(career).status !== 'incomplete') return { career, inboxMessages: [] };
  }catch{
    return { career, inboxMessages: [] };
  }

  const pl = readParallelLeagueState(career);
  if(pl.lastSimulatedDate === currentDate) return { career, inboxMessages: [] };

  const teamUids = Object.keys(career.teams);
  const standings = { ...pl.standings };
  const playerStats = { ...pl.playerStats };
  const focusByUid = { ...pl.focusByUid };
  const progressByUid = { ...pl.progressByUid };
  const nextPlayers = { ...career.players };
  let nextTeams = { ...career.teams };
  const inboxMessages = [];

  // Emparejar los 6 equipos filiales en 3 juegos diarios
  const offset = hashSeed(`${career.careerUid}:${currentDate}:pl`) % teamUids.length;
  const rotated = [...teamUids.slice(offset), ...teamUids.slice(0, offset)];
  for(let i = 0; i + 1 < rotated.length; i += 2){
    const homeUid = rotated[i];
    const awayUid = rotated[i + 1];
    const hStrength = teamParallelRosterUids(nextTeams[homeUid]).reduce((s, u) => s + parallelPlayerOvr(nextPlayers[u]), 0);
    const aStrength = teamParallelRosterUids(nextTeams[awayUid]).reduce((s, u) => s + parallelPlayerOvr(nextPlayers[u]), 0);
    const seed = hashSeed(`${career.careerUid}:${currentDate}:${homeUid}:${awayUid}`);
    const hRuns = 2 + (seed % 7) + (hStrength > aStrength ? 1 : 0);
    const aRuns = 2 + ((seed >>> 4) % 7) + (aStrength > hStrength ? 1 : 0);
    const finalH = hRuns === aRuns ? hRuns + 1 : hRuns;
    const hRow = standings[homeUid] ?? { wins: 0, losses: 0, rs: 0, ra: 0 };
    const aRow = standings[awayUid] ?? { wins: 0, losses: 0, rs: 0, ra: 0 };
    standings[homeUid] = {
      wins: hRow.wins + (finalH > aRuns ? 1 : 0),
      losses: hRow.losses + (finalH > aRuns ? 0 : 1),
      rs: hRow.rs + finalH,
      ra: hRow.ra + aRuns
    };
    standings[awayUid] = {
      wins: aRow.wins + (aRuns > finalH ? 1 : 0),
      losses: aRow.losses + (aRuns > finalH ? 0 : 1),
      rs: aRow.rs + aRuns,
      ra: aRow.ra + finalH
    };
  }

  const ownUid = career.manager?.currentTeamUid;

  for(const teamUid of teamUids){
    const pUids = teamParallelRosterUids(nextTeams[teamUid]);
    for(const uid of pUids){
      const p = nextPlayers[uid];
      if(!p || p.retired) continue;
      const ovr = parallelPlayerOvr(p);
      const seed = hashSeed(`${career.careerUid}:${currentDate}:${uid}`);
      const prev = playerStats[uid] ?? { jj: 0, ab: 0, h: 0, hr: 0, rbi: 0, bb: 0, tb: 0, ipOuts: 0, er: 0, k: 0, bbP: 0, hP: 0 };

      if(p.listedPosition === 'P'){
        const outs = 6 + (seed % 7); // 2.0 to 4.0 IP
        const er = (seed >>> 3) % (ovr >= 70 ? 2 : 3);
        const k = Math.max(1, Math.round(outs / 3) + ((seed >>> 5) % 3) + (ovr >= 72 ? 1 : 0));
        const bbP = (seed >>> 7) % 3;
        const hP = Math.max(1, Math.round(outs / 3) + ((seed >>> 9) % 2));
        playerStats[uid] = {
          ...prev,
          jj: prev.jj + 1,
          ipOuts: prev.ipOuts + outs,
          er: prev.er + er,
          k: prev.k + k,
          bbP: prev.bbP + bbP,
          hP: prev.hP + hP
        };
      }else{
        const ab = 3 + (seed % 2);
        const hitRoll = (seed >>> 4) % 100;
        const hitRate = Math.min(42, Math.max(18, Math.round((ovr - 45) * 0.95)));
        const h = hitRoll < hitRate ? (hitRoll < 10 ? 2 : 1) : 0;
        const hr = h > 0 && ((seed >>> 7) % 100) < (ovr >= 70 ? 18 : 10) ? 1 : 0;
        const rbi = hr + (h > 0 && ((seed >>> 9) % 3 === 0) ? 1 : 0);
        const bb = ((seed >>> 11) % 5 === 0) ? 1 : 0;
        const tb = h + (hr * 3);
        playerStats[uid] = {
          ...prev,
          jj: prev.jj + 1,
          ab: prev.ab + ab,
          h: prev.h + h,
          hr: prev.hr + hr,
          rbi: prev.rbi + rbi,
          bb: prev.bb + bb,
          tb: prev.tb + tb
        };
      }

      // Progresión acelerada por juego en Liga Paralela
      const focusId = focusByUid[uid] ?? defaultFocusForPlayer(p);
      focusByUid[uid] = focusId;
      const prog = progressByUid[uid] ?? { xp: 0, ovrGained: 0, lastAlertSeason: '' };
      const xpGain = 2 + (seed % 2); // 2 a 3 XP por jornada
      let nextXp = prog.xp + xpGain;
      let nextOvrGained = prog.ovrGained;
      if(nextXp >= 4){
        nextXp -= 4;
        const grown = applyAttributeProgression(p, focusId);
        nextPlayers[uid] = grown.player;
        nextOvrGained += grown.ovrGained;
      }
      progressByUid[uid] = { ...prog, xp: nextXp, ovrGained: nextOvrGained };
    }
  }

  let updatedCareer = {
    ...career,
    players: nextPlayers,
    teams: nextTeams,
    universe: {
      ...career.universe,
      parallelLeague: {
        seasonLabel: season,
        standings,
        playerStats,
        focusByUid,
        progressByUid,
        lastSimulatedDate: currentDate
      }
    }
  };

  // Avisos de "Listo para Debutar" para el usuario
  if(ownUid && updatedCareer.teams[ownUid]){
    for(const uid of teamParallelRosterUids(updatedCareer.teams[ownUid])){
      const prog = updatedCareer.universe.parallelLeague.progressByUid[uid];
      if(prog?.lastAlertSeason === season) continue;
      if(isParallelProspectReady(updatedCareer, uid)){
        const p = updatedCareer.players[uid];
        const ovr = parallelPlayerOvr(p);
        updatedCareer.universe.parallelLeague.progressByUid[uid] = { ...prog, lastAlertSeason: season };
        inboxMessages.push({
          id: `msg_pl_ready_${uid}_${season}`,
          date: currentDate,
          category: 'parallel_league',
          priority: 'normal',
          sender: 'Coordinador de Liga Paralela',
          subject: `${p.name} está Listo para Debutar en LIDOM`,
          body: `${p.name} (${p.listedPosition}, OVR ${ovr}) ha mostrado un desarrollo sobresaliente en la Liga Paralela y está listo para recibir el llamado al Equipo Grande cuando decidas subirlo en Rosters → Liga Paralela.`,
          read: false,
          resolved: false,
          playerUid: uid
        });
      }
    }
  }

  // Promociones automáticas de la IA ante lesiones o bajas en sus equipos
  for(const teamUid of teamUids){
    if(teamUid === ownUid) continue;
    const club = updatedCareer.teams[teamUid];
    const injuredCount = (club?.injuryPeriods ?? []).length;
    const pUids = teamParallelRosterUids(club);
    if(injuredCount > 0 && pUids.length > 0){
      const readyUid = pUids
        .filter(u => isParallelProspectReady(updatedCareer, u))
        .sort((a, b) => parallelPlayerOvr(updatedCareer.players[b]) - parallelPlayerOvr(updatedCareer.players[a]))[0];
      if(readyUid && teamBigRosterUids(club, updatedCareer.players).length < BIG_ROSTER_RESERVE_MAX){
        updatedCareer = promoteFromParallelLeague(updatedCareer, readyUid, teamUid);
      }
    }
  }

  return { career: updatedCareer, inboxMessages };
}

export function parallelLeagueStandingsRows(career){
  const pl = readParallelLeagueState(career);
  return Object.entries(pl.standings)
    .map(([teamUid, row]) => {
      const wins = row.wins ?? 0;
      const losses = row.losses ?? 0;
      const total = wins + losses;
      const pct = total > 0 ? wins / total : 0;
      return {
        teamUid,
        name: career?.teams?.[teamUid]?.name ?? teamUid,
        wins,
        losses,
        pct,
        rs: row.rs ?? 0,
        ra: row.ra ?? 0
      };
    })
    .sort((a, b) => b.pct - a.pct || b.wins - a.wins || (b.rs - b.ra) - (a.rs - a.ra));
}

export function migrateSavedRookiesToParallelLeague(state){
  if(!state || typeof state !== 'object' || !state.teams || !state.players) return state;

  const rookieSignings = Array.isArray(state.universe?.rookieDraftSignings)
    ? state.universe.rookieDraftSignings
    : [];
  const draftedUids = new Set(rookieSignings.map(s => s?.playerUid).filter(Boolean));
  for(const [uid, p] of Object.entries(state.players)){
    if(!p || typeof p !== 'object') continue;
    if(p.rolContrato === 'prospecto' || p.draftOrigin || uid.startsWith('rookie_')){
      draftedUids.add(uid);
    }
  }

  let playersChanged = false;
  const nextPlayers = { ...state.players };
  for(const uid of draftedUids){
    const p = nextPlayers[uid];
    if(!p || p.retired || p.detailedAttributes) continue;
    nextPlayers[uid] = {
      ...p,
      detailedAttributes: buildRookieDetailedAttributes(p)
    };
    playersChanged = true;
  }

  const alreadyMigrated = Boolean(state.universe?.parallelLeague?.rookieMigrationDone);
  if(alreadyMigrated || draftedUids.size === 0){
    return playersChanged ? { ...state, players: nextPlayers } : state;
  }

  const pl = readParallelLeagueState(state);
  const focusByUid = { ...pl.focusByUid };
  const nextTeams = { ...state.teams };
  let teamsChanged = false;

  for(const [teamUid, team] of Object.entries(state.teams)){
    if(!team || !Array.isArray(team.candidatePlayerUids)) continue;
    const currentParallel = teamParallelRosterUids(team);
    const parallelSet = new Set(currentParallel);
    const toMove = team.candidatePlayerUids.filter(uid => {
      if(!draftedUids.has(uid) || parallelSet.has(uid)) return false;
      const p = nextPlayers[uid];
      return p && !p.retired && !isImportPlayer(p);
    });

    if(!toMove.length) continue;

    let updatedTeam = { ...team };
    const nextParallel = [...currentParallel];
    for(const uid of toMove){
      if(nextParallel.length >= PARALLEL_ROSTER_MAX) break;
      nextParallel.push(uid);
      parallelSet.add(uid);
      const planUpdates = removeFromBigRosterPlans(updatedTeam, uid);
      updatedTeam = { ...updatedTeam, ...planUpdates };
      if(!focusByUid[uid]){
        focusByUid[uid] = defaultFocusForPlayer(nextPlayers[uid]);
      }
    }
    updatedTeam.parallelRosterUids = nextParallel;
    nextTeams[teamUid] = updatedTeam;
    teamsChanged = true;
  }

  return {
    ...state,
    players: playersChanged ? nextPlayers : state.players,
    teams: teamsChanged ? nextTeams : state.teams,
    universe: {
      ...state.universe,
      parallelLeague: {
        ...pl,
        focusByUid,
        rookieMigrationDone: true
      }
    }
  };
}
