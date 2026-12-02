import {repertoirePilotForMode} from '../engine/career-repertoires.js';
import {officialRating,OFFICIAL_ATTRIBUTE_MODE} from '../engine/career-attributes-official.js';
import {isEligibleStarter,isFranchisePitcher} from './starting-rotation.js';
import {careerProgressionForPlayer} from './career-progression.js';
import {injuryForDay} from './injuries.js';
import {pitcherPitchCounts} from '../engine/match-engine.js';
import {rosterPlanningCalendar} from './roster-planning.js';
import {teamForRosterDate,reentryPicks,finalImportPicks} from './reentry-membership.js';

export const DAILY_RECOVERY=25;
export const HIGH_FATIGUE=40;
export const MAX_PITCHES=200;
const DAY_MS=24*60*60*1000;
const NEUTRAL_STAMINA=70;
const validCount=pitches=>Number.isInteger(pitches)&&pitches>0&&pitches<=MAX_PITCHES;
const validStamina=value=>Number.isInteger(value)&&value>=1&&value<=99;
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);

export function pitchingStamina(player){
  const value=player?.legacyRatings?.staminaRating;
  return validStamina(value)?value:null;
}

export function careerPitchingStamina(career,player,date){
  const mode=career?.universe.attributeSimulation;
  const official=mode===OFFICIAL_ATTRIBUTE_MODE||repertoirePilotForMode(mode)?officialRating(player?.playerUid,'STA'):undefined;
  if(official!==undefined)player={...player,legacyRatings:{...player.legacyRatings,staminaRating:Math.max(1,official)}};
  const base=pitchingStamina(player);
  if(!career||player?.listedPosition!=='P'||base===null)return base;
  return careerProgressionForPlayer(career,player,undefined,date)
    .find(row=>row.activity==='conditioning')?.value??base;
}

export function pitchingFatigue(workload,date,playerUid,stamina=null,options={}){
  const drainMult=Number.isFinite(options?.drainMultiplier)?options.drainMultiplier:1;
  const recMult=Number.isFinite(options?.recoveryMultiplier)?options.recoveryMultiplier:1;
  // Un punto de Stamina ajusta en 1% la carga de la salida, con 70 como referencia.
  const load=(pitches,day)=>{
    const value=typeof stamina==='function'?stamina(day):stamina;
    const rating=validStamina(value)?value:NEUTRAL_STAMINA;
    return Math.round(pitches*(100+NEUTRAL_STAMINA-rating)/100*drainMult);
  };
  let lastDate=null,points=0;
  const recover=(amount,from,to)=>Math.max(0,amount-(DAILY_RECOVERY*recMult)*((Date.parse(to)-Date.parse(from))/DAY_MS));
  for(const day of Object.keys(workload).filter(day=>day<date).sort()){
    const pitches=workload[day][playerUid];
    if(pitches===undefined)continue;
    points=(lastDate?recover(points,lastDate,day):0)+load(pitches,day);
    lastDate=day;
  }
  const arrival=lastDate?recover(points,lastDate,date):0;
  const pitches=workload[date]?.[playerUid]??null;
  return {lastDate,arrival,pitches,after:pitches===null?null:arrival+load(pitches,date)};
}

export function pitchingGames(career){
  const universe=career?.universe;
  const season=universe?.seasonLabel;
  return [...(universe?.games??[]),...(universe?.regularClosures?.[season]?.games??[]),
    ...(universe?.roundRobin?.[season]?.games??[]),...(universe?.roundRobinClosures?.[season]?.games??[]),
    ...(universe?.finalSeries?.[season]?.games??[])];
}

export function careerPitchingWorkload(career,team,date){
  const local=team.rosterPlan?.pitchingWorkload??{};
  const combined={...local};
  const candidates=new Set(team.candidatePlayerUids);
  if(career?.universe.tradeHistory?.length||reentryPicks(career).length||finalImportPicks(career).length){
    for(const club of Object.values(career.teams)){
      if(club.teamUid===team.teamUid)continue;
      for(const [day,records] of Object.entries(club.rosterPlan?.pitchingWorkload??{})){
        if(day>=date)continue;
        const totals={...combined[day]};
        for(const [uid,pitches] of Object.entries(records)){
          if(candidates.has(uid))totals[uid]=(totals[uid]??0)+pitches;
        }
        if(Object.keys(totals).length)combined[day]=totals;
      }
    }
  }
  for(const game of pitchingGames(career)){
    if(game.season!==career.universe.seasonLabel||game.date>date)continue;
    for(const [uid,pitches] of Object.entries(pitcherPitchCounts(game.match))){
      if(!pitches||!candidates.has(uid))continue;
      // El Box Score sustituye cualquier ensayo manual de ese pitcher en esa fecha.
      combined[game.date]={...combined[game.date],[uid]:pitches};
    }
  }
  return combined;
}

export function recordedGamePitches(career,date){
  const counts={};
  for(const game of pitchingGames(career)){
    if(game.season===career.universe.seasonLabel&&game.date===date)Object.assign(counts,pitcherPitchCounts(game.match));
  }
  return counts;
}

export function editPitchingWorkload(career,date,playerUid,pitches){
  const teamUid=career.manager.currentTeamUid,team=career.teams[teamUid];
  const round=rosterPlanningCalendar(career).find(item=>item.date===date);
  if(!round?.games.some(game=>game.homeTeamUid===teamUid||game.awayTeamUid===teamUid))
    throw Error('Elige una jornada con roster diario de tu franquicia.');
  if(recordedGamePitches(career,date)[playerUid]>0)throw Error('Los lanzamientos del Box Score se registran automáticamente.');
  const club=teamForRosterDate(career,team,round);
  const workload=team.rosterPlan?.pitchingWorkload??{};
  const day=workload[date]??{};
  const existing=day[playerUid];
  if(!isFranchisePitcher(club,career.players,playerUid)
    ||(existing===undefined&&!isEligibleStarter(club,career.players,date,playerUid)))
    throw Error('El nuevo registro requiere un lanzador incluido en el roster diario.');
  if(existing===undefined&&pitches!==null&&injuryForDay(team,playerUid,date,career))
    throw Error('El lanzador está de baja para esta jornada.');
  if(pitches!==null&&!validCount(pitches))throw Error(`Escribe de 1 a ${MAX_PITCHES} lanzamientos.`);
  if((existing??null)===pitches)return career;
  const nextDay={...day};
  const updated={...workload};
  if(pitches===null)delete nextDay[playerUid];
  else nextDay[playerUid]=pitches;
  if(Object.keys(nextDay).length)updated[date]=nextDay;
  else delete updated[date];
  return {...career,teams:{...career.teams,[teamUid]:{
    ...team,rosterPlan:{...team.rosterPlan,pitchingWorkload:updated}
  }}};
}

export function pitchingWorkloadIssues(team,players,dates,historicalPitchers=new Set(team.candidatePlayerUids),clubForDate=()=>team){
  const {pitchingWorkload:workload,daily}=team.rosterPlan;
  if(workload===undefined)return [];
  if(!object(workload))return [{code:'PITCHING_WORKLOAD_FORMAT',message:'La carga de lanzadores debe guardarse por jornada.'}];
  const issues=[];
  for(const [date,records] of Object.entries(workload)){
    if(!dates.has(date)||!Object.hasOwn(daily,date)||!object(records)||!Object.keys(records).length){
      issues.push({code:'PITCHING_WORKLOAD_DATE',message:'El uso de lanzadores requiere una jornada con roster diario de la franquicia.'});
      continue;
    }
    for(const [uid,pitches] of Object.entries(records)){
      if((!historicalPitchers.has(uid)&&!clubForDate(date).candidatePlayerUids.includes(uid))
        ||players[uid]?.listedPosition!=='P'||!validCount(pitches))
        issues.push({code:'PITCHING_WORKLOAD_ENTRY',message:`El registro de lanzamientos del ${date} es inválido.`});
    }
  }
  return issues;
}
