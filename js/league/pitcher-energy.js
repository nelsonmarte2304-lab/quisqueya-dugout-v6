import {readManagerProfile} from '../core/manager-profile.js';
import {pitcherPitchCounts} from '../engine/match-engine.js';
import {careerMatchId} from './career-games.js';
import {careerPitcherRole} from './career-pitcher-roles.js';
import {infrastructureBonuses} from './club-infrastructure.js';
import {coachingStaffBonuses} from './coaching-staff.js';
import {isPitcherStarter} from './contract-roles.js';
import {careerPitchingStamina,pitchingGames} from './pitching-workload.js';
import {finalImportPicks,reentryPicks} from './reentry-membership.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const SP_DAILY_RECOVERY = 19.5; // +18% a +22% diario para abridores (4–5 días de descanso tras apertura)
const RP_DAILY_RECOVERY = 27.5; // +25% a +30% diario para relevistas
const OVERNIGHT_RECOVERY = 5;

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

export function energyStatusFromPct(pct){
  if(pct >= 85) return { status: 'Listo', tone: 'good' };
  if(pct >= 55) return { status: 'Disponible', tone: 'mid' };
  if(pct >= 31) return { status: 'Fatigado', tone: 'warn' };
  return { status: 'Agotado', tone: 'bad' };
}

export function resolvePitcherEnergyDate(career, explicitDate = ''){
  if(explicitDate) return explicitDate;
  const clockDate = career?.universe?.careerClock?.currentDate;
  if(typeof clockDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(clockDate)){
    return clockDate;
  }
  const played = pitchingGames(career)
    .filter(g => g?.season === career?.universe?.seasonLabel && typeof g?.date === 'string')
    .map(g => g.date)
    .sort();
  const calendar = career?.universe?.rosterCalendar ?? [];
  if(played.length){
    const lastPlayed = played[played.length - 1];
    // Si todos los juegos de esa fecha regular ya terminaron, buscar la siguiente fecha pendiente si no hay careerClock
    const playedIds = new Set(
      (career?.universe?.games ?? [])
        .filter(g => g.season === career?.universe?.seasonLabel)
        .map(g => g.match?.matchId)
    );
    const nextPending = calendar.find(day =>
      day.date >= lastPlayed && day.games.some(gm => !playedIds.has(careerMatchId({ ...gm, date: day.date })))
    );
    return nextPending?.date ?? lastPlayed;
  }
  return calendar[0]?.date ?? '';
}

function collectPitcherOutings(career, team, playerUid, refDate){
  const byDate = new Map();

  // 1) Registros manuales / heredados en pitchingWorkload de cualquier club si perteneció o pertenece al equipo
  if(career?.teams){
    for(const club of Object.values(career.teams)){
      const wl = club?.rosterPlan?.pitchingWorkload ?? {};
      for(const [day, records] of Object.entries(wl)){
        if(refDate && day > refDate) continue;
        const pitches = records?.[playerUid];
        if(Number.isInteger(pitches) && pitches > 0){
          const prev = byDate.get(day);
          byDate.set(day, {
            pitches: (prev?.pitches ?? 0) + pitches,
            startedGame: Boolean(prev?.startedGame)
          });
        }
      }
    }
  }

  // 2) Resultados reales de partidos simulados o jugados en Play by Play (temporada actual)
  const season = career?.universe?.seasonLabel;
  for(const game of pitchingGames(career)){
    if(!game?.match || game.season !== season) continue;
    if(refDate && game.date > refDate) continue;
    const counts = pitcherPitchCounts(game.match);
    const pitches = counts[playerUid] ?? 0;
    if(pitches <= 0) continue;
    const startedGame = game.match.teams?.home?.pitcherUid === playerUid
      || game.match.teams?.away?.pitcherUid === playerUid;
    const prev = byDate.get(game.date);
    byDate.set(game.date, {
      pitches: (prev?.pitches ?? 0) + pitches,
      startedGame: Boolean(prev?.startedGame || startedGame)
    });
  }

  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, info]) => ({ date, ...info }));
}

function formatRestLabel(daysSinceLast, restDays, pct, lastWasStarter){
  if(daysSinceLast === null) return 'Descansado';
  if(daysSinceLast <= 0) return 'Lanzó hoy';
  if(daysSinceLast === 1) return 'Lanzó ayer';
  const fullyRestedThreshold = lastWasStarter ? 4 : 2;
  if(pct >= 100 && restDays >= fullyRestedThreshold) return 'Descansado';
  return restDays === 1 ? '1 día desc.' : `${restDays} días desc.`;
}

export function computePitcherEnergy(career, team, playerUid, date = ''){
  const player = career?.players?.[playerUid];
  if(!player || player.listedPosition !== 'P'){
    return {
      pct: 100,
      energia: 100,
      staminaActual: 100,
      arrival: 0,
      lastDate: null,
      restDays: null,
      restLabel: 'Descansado',
      status: 'Listo',
      tone: 'good',
      pitchesLastOuting: 0
    };
  }

  const refDate = resolvePitcherEnergyDate(career, date);
  if(!refDate){
    return {
      pct: 100,
      energia: 100,
      staminaActual: 100,
      arrival: 0,
      lastDate: null,
      restDays: null,
      restLabel: 'Descansado',
      status: 'Listo',
      tone: 'good',
      pitchesLastOuting: 0
    };
  }

  const outings = collectPitcherOutings(career, team, playerUid, refDate);
  if(!outings.length){
    return {
      pct: 100,
      energia: 100,
      staminaActual: 100,
      arrival: 0,
      lastDate: null,
      restDays: null,
      restLabel: 'Descansado',
      status: 'Listo',
      tone: 'good',
      pitchesLastOuting: 0
    };
  }

  const isStarterRole = careerPitcherRole(playerUid) === 'SP'
    || isPitcherStarter(player)
    || Boolean(team?.startingRotationUids?.includes(playerUid));

  const isOwnTeam = Boolean(team?.teamUid && team.teamUid === career?.manager?.currentTeamUid);
  const modifiers = readManagerProfile(career).modifiers;
  const infraFatigue = 1 - (infrastructureBonuses(team).fatigueReductionPct ?? 0);
  const staffBonus = team?.teamUid ? coachingStaffBonuses(career, team.teamUid) : {};
  const drainMult = (isOwnTeam ? (modifiers.pitcherStaminaDrainMultiplier ?? 1) : 1) * infraFatigue;
  const recMult = (isOwnTeam ? (modifiers.dailyRecoveryMultiplier ?? 1) : 1)
    * (1 + (staffBonus.dailyRecoveryBonus ?? 0) + (isStarterRole ? (staffBonus.starterRecoveryBonus ?? 0) : 0));

  let energy = 100;
  let prevDate = null;
  let lastWasStarter = isStarterRole;
  let lastPitches = 0;

  for(const outing of outings){
    let daysBetween = null;
    if(prevDate){
      daysBetween = Math.max(0, Math.round((Date.parse(outing.date) - Date.parse(prevDate)) / DAY_MS));
      if(daysBetween >= 1){
        const offDays = Math.max(0, daysBetween - 1);
        const rate = (lastWasStarter ? SP_DAILY_RECOVERY : RP_DAILY_RECOVERY) * recMult;
        energy = Math.min(100, energy + OVERNIGHT_RECOVERY * recMult + offDays * rate);
      }
    }

    const sta = careerPitchingStamina(career, player, outing.date) ?? 70;
    const staFactor = clamp(1 - (sta - 70) * 0.004, 0.85, 1.15);
    const treatAsStarter = outing.startedGame || (isStarterRole && outing.pitches >= 45) || outing.pitches >= 55;

    let drain;
    if(treatAsStarter){
      drain = (22 + outing.pitches * 0.68) * staFactor;
    }else{
      const consecutivePenalty = daysBetween === 1 ? 5 : 0;
      drain = (16 + outing.pitches * 1.15) * staFactor + consecutivePenalty;
    }
    drain *= drainMult;

    energy = clamp(energy - drain, 8, 96);
    prevDate = outing.date;
    lastWasStarter = treatAsStarter;
    lastPitches = outing.pitches;
  }

  const daysSinceLast = Math.max(0, Math.round((Date.parse(refDate) - Date.parse(prevDate)) / DAY_MS));
  let finalEnergy = energy;
  if(daysSinceLast >= 1){
    const offDays = Math.max(0, daysSinceLast - 1);
    const rate = (lastWasStarter ? SP_DAILY_RECOVERY : RP_DAILY_RECOVERY) * recMult;
    finalEnergy = Math.min(100, energy + OVERNIGHT_RECOVERY * recMult + offDays * rate);
  }

  const pct = clamp(Math.round(finalEnergy), 5, 100);
  const restDays = daysSinceLast === 0 ? 0 : Math.max(0, daysSinceLast - 1);
  const restLabel = formatRestLabel(daysSinceLast, restDays, pct, lastWasStarter);
  const { status, tone } = energyStatusFromPct(pct);

  return {
    pct,
    energia: pct,
    staminaActual: pct,
    arrival: Math.max(0, 100 - pct),
    lastDate: prevDate,
    restDays,
    restLabel,
    status,
    tone,
    pitchesLastOuting: lastPitches
  };
}

export function syncPitcherEnergyState(career, explicitDate = ''){
  if(!career?.universe || !career?.teams || !career?.players) return career;
  const refDate = resolvePitcherEnergyDate(career, explicitDate);
  if(!refDate) return career;

  const pitcherEnergy = {};
  const extraTeamByUid = new Map();
  for(const pick of [...reentryPicks(career), ...finalImportPicks(career)]){
    if(pick?.playerUid && pick?.teamUid) extraTeamByUid.set(pick.playerUid, pick.teamUid);
  }

  for(const club of Object.values(career.teams)){
    for(const uid of club.candidatePlayerUids ?? []){
      if(career.players[uid]?.listedPosition !== 'P') continue;
      const ownerClub = extraTeamByUid.has(uid) ? (career.teams[extraTeamByUid.get(uid)] ?? club) : club;
      const snap = computePitcherEnergy(career, ownerClub, uid, refDate);
      pitcherEnergy[uid] = {
        pct: snap.pct,
        energia: snap.energia,
        staminaActual: snap.staminaActual,
        ultimoJuego: snap.lastDate,
        diasDescanso: snap.restDays,
        restLabel: snap.restLabel,
        status: snap.status
      };
    }
  }

  return {
    ...career,
    universe: {
      ...career.universe,
      pitcherEnergy
    }
  };
}
