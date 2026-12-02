import {injuryForDay} from './injuries.js';
import {rosterPlanningCalendar} from './roster-planning.js';
import {teamForRosterDate} from './reentry-membership.js';

export const TARGET_REST_DAYS=4;
const DAY_MS=24*60*60*1000;

export function isFranchisePitcher(team,players,playerUid){
  return typeof playerUid==='string'
    &&players[playerUid]?.listedPosition==='P'
    &&Array.isArray(team.candidatePlayerUids)
    &&team.candidatePlayerUids.includes(playerUid);
}

export function isEligibleStarter(team,players,date,playerUid){
  return isFranchisePitcher(team,players,playerUid)
    &&Array.isArray(team.rosterPlan?.daily?.[date])
    &&team.rosterPlan.daily[date].includes(playerUid);
}

// Cuenta días completos entre aperturas proyectadas, incluyendo días sin juego.
export function starterRest(starters,date,playerUid){
  const others=Object.keys(starters).filter(day=>day!==date&&starters[day]===playerUid).sort();
  const previous=others.findLast(day=>day<date);
  const next=others.find(day=>day>date);
  const between=(earlier,later)=>(Date.parse(later)-Date.parse(earlier))/DAY_MS-1;
  return {
    previous:previous?{date:previous,days:between(previous,date)}:null,
    next:next?{date:next,days:between(date,next)}:null,
  };
}

export function hasShortStarterRest({previous,next}){
  return [previous,next].some(interval=>interval&&interval.days<TARGET_REST_DAYS);
}

export function editStartingPitcher(career,date,playerUid){
  const teamUid=career.manager.currentTeamUid,team=career.teams[teamUid];
  const round=rosterPlanningCalendar(career).find(item=>item.date===date);
  if(!round?.games.some(game=>game.homeTeamUid===teamUid||game.awayTeamUid===teamUid))
    throw Error('Elige una jornada con roster diario de tu franquicia.');
  const startingPitchers=team.rosterPlan?.startingPitchers??{};
  if(playerUid!==null&&!isEligibleStarter(teamForRosterDate(career,team,round),career.players,date,playerUid))
    throw Error('El abridor debe ser un lanzador incluido en el roster diario.');
  if((startingPitchers[date]??null)===playerUid)return career;
  if(playerUid!==null&&injuryForDay(team,playerUid,date,career))throw Error('El lanzador está de baja para esta jornada.');
  const updated={...startingPitchers};
  if(playerUid===null)delete updated[date];
  else updated[date]=playerUid;
  return {...career,teams:{...career.teams,[teamUid]:{
    ...team,rosterPlan:{...team.rosterPlan,startingPitchers:updated}
  }}};
}

export function startingPitcherIssues(team,players,dates,clubForDate=()=>team){
  const starters=team.rosterPlan.startingPitchers;
  if(starters===undefined)return [];
  if(!starters||typeof starters!=='object'||Array.isArray(starters))
    return [{code:'STARTER_FORMAT',message:'La rotación debe guardar un abridor por fecha.'}];
  return Object.entries(starters)
    .filter(([date,uid])=>!dates.has(date)||!isEligibleStarter(clubForDate(date),players,date,uid))
    .map(([date])=>({code:'STARTER_ELIGIBILITY',message:`El abridor del ${date} debe ser un lanzador del roster diario de esa jornada.`}));
}
