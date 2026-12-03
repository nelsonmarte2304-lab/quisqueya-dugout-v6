import {FIELD_ROLES} from '../engine/defensive-alignment.js';
import {injuryForDay} from './injuries.js';
import {careerProgressionForPlayer} from './career-progression.js';
import {rosterPlanningCalendar} from './roster-planning.js';
import {teamForRosterDate} from './reentry-membership.js';
import {positionFamiliarity} from './player-bt-positions.js';
import {realLidomBatterBonus} from './lidom-real-lineups.js';
import {tradePlayerOvr} from './trade-evaluation.js';

const defaultOrder=['CF','2B','RF','DH','1B','LF','3B','SS','C'];
const outfield=new Set(['LF','CF','RF']);
const infield=new Set(['1B','2B','3B','SS']);
const defenseRatingOrder=['batting','fielding','conditioning'];
const dhRatingOrder=['batting','conditioning'];

export function battingLineupForDate(team,date){
  return team.rosterPlan?.battingLineups?.[date]??defaultOrder.map(position=>({position,playerUid:null}));
}

export function isPrimaryBattingPosition(player,position){
  return positionFamiliarity(player,position).tier==='PRIMARY';
}

export function canBatAtPosition(player,position){
  const listed=player?.listedPosition;
  if(!listed||listed==='P')return false;
  return FIELD_ROLES.includes(position);
}

export function lineupOutOfPositionWarnings(lineup,players){
  const warnings=[];
  for(const slot of lineup??[]){
    if(!slot?.playerUid)continue;
    const player=players?.[slot.playerUid];
    if(!player)continue;
    const fam=positionFamiliarity(player,slot.position);
    if(fam.tier==='OUT_OF_POSITION'){
      warnings.push({
        position:slot.position,
        playerUid:player.playerUid,
        name:player.name,
        severity:fam.severity,
        message:`Advertencia: ${player.name} está jugando fuera de posición como ${fam.positionName}`
      });
    }
  }
  return warnings;
}

export function lineupIsValid(lineup,daily,team,players){
  if(!Array.isArray(lineup)||lineup.length!==FIELD_ROLES.length||!Array.isArray(daily)
    ||!Array.isArray(team.candidatePlayerUids))return false;
  const positions=new Set(),used=new Set();
  for(const slot of lineup){
    const position=slot?.position,uid=slot?.playerUid;
    if(!FIELD_ROLES.includes(position)||positions.has(position))return false;
    positions.add(position);
    if(uid===null)continue;
    if(typeof uid!=='string'||used.has(uid)||!daily.includes(uid)||!team.candidatePlayerUids.includes(uid)
      ||!canBatAtPosition(players[uid],position))return false;
    used.add(uid);
  }
  return true;
}

function lineupCareerRatings(career,daily,date){
  return new Map(daily.filter(uid=>career.players[uid].listedPosition!=='P').map(uid=>{
    const progress=careerProgressionForPlayer(career,career.players[uid],undefined,date);
    return [uid,new Map(progress.map(({activity,value})=>[activity,value]))];
  }));
}

function compareLineupRatings(left,right,order){
  for(const area of order){
    const a=left.get(area)??null,b=right.get(area)??null;
    if(a===b)continue;
    if(a===null)return 1;
    if(b===null)return -1;
    return b-a;
  }
  return 0;
}

function fillLineup(lineup,daily,players,ratings,depthChartOrder=null,teamUid=''){
  const used=new Set(lineup.map(slot=>slot.playerUid));
  const candidates=daily.map(uid=>players[uid]).sort((a,b)=>a.name.localeCompare(b.name,'es')||a.playerUid.localeCompare(b.playerUid));
  const assigned=new Map();
  const assign=(position,eligible)=>{
    const slot=lineup.find(item=>item.position===position);
    if(slot.playerUid||assigned.has(position))return;
    const available=candidates.filter(player=>!used.has(player.playerUid)&&eligible(player,position));
    const customOrder=Array.isArray(depthChartOrder?.[position])?depthChartOrder[position]:[];
    const orderMap=customOrder.length?new Map(customOrder.map((uid,idx)=>[uid,idx])):null;
    const order=position==='DH'?dhRatingOrder:defenseRatingOrder;
    available.sort((a,b)=>{
      if(orderMap){
        const ia=orderMap.has(a.playerUid)?orderMap.get(a.playerUid):9999;
        const ib=orderMap.has(b.playerUid)?orderMap.get(b.playerUid):9999;
        if(ia!==ib)return ia-ib;
      }
      const scoreA=(tradePlayerOvr(a.playerUid)??65)+(teamUid?realLidomBatterBonus(teamUid,a):0);
      const scoreB=(tradePlayerOvr(b.playerUid)??65)+(teamUid?realLidomBatterBonus(teamUid,b):0);
      if(scoreB!==scoreA)return scoreB-scoreA;
      return ratings?compareLineupRatings(ratings.get(a.playerUid),ratings.get(b.playerUid),order):0;
    });
    const topByDepth=orderMap&&available[0]&&orderMap.has(available[0].playerUid)?available[0]:null;
    const exact=position==='DH'&&ratings?null:available.find(candidate=>candidate.listedPosition===position&&(tradePlayerOvr(candidate.playerUid)??65)>=(tradePlayerOvr(available[0]?.playerUid)??65)-3);
    const player=topByDepth??exact??available[0];
    if(player){
      assigned.set(position,player.playerUid);
      used.add(player.playerUid);
    }
  };
  // Reserva primero las posiciones de origen, luego secundarias, luego DH, y deja fuera de posición como último recurso.
  for(const position of FIELD_ROLES.filter(role=>role!=='DH'))assign(position,isPrimaryBattingPosition);
  for(const position of FIELD_ROLES.filter(role=>role!=='DH'))assign(position,(player,pos)=>positionFamiliarity(player,pos).tier==='SECONDARY');
  assign('DH',canBatAtPosition);
  for(const position of FIELD_ROLES.filter(role=>role!=='DH'))assign(position,canBatAtPosition);
  return lineup.map(slot=>assigned.has(slot.position)?{...slot,playerUid:assigned.get(slot.position)}:slot);
}

function excludedRotationAndFutureStarters(team,date=''){
  const rotation=(team?.startingRotationUids??[]).slice(0,5);
  const scheduled=Object.entries(team?.rosterPlan?.startingPitchers??{})
    .filter(([d,uid])=>uid&&(!date||d>=date))
    .map(([,uid])=>uid);
  return new Set([...rotation,...scheduled].filter(Boolean));
}

export function editBattingLineup(career,date,action){
  const teamUid=career.manager.currentTeamUid,team=career.teams[teamUid];
  const round=rosterPlanningCalendar(career).find(item=>item.date===date);
  const daily=team.rosterPlan?.daily?.[date];
  if(!round?.games.some(game=>game.homeTeamUid===teamUid||game.awayTeamUid===teamUid)||!Array.isArray(daily))
    throw Error('Elige una jornada con roster diario de tu franquicia.');
  const previous=battingLineupForDate(team,date);
  const excludedStarters=excludedRotationAndFutureStarters(team,date);
  let next=[...previous];
  if(action.type==='fill'){
    const eligible=daily.filter(uid=>!injuryForDay(team,uid,date,career)&&!excludedStarters.has(uid));
    const ratings=action.useCareerRatings?lineupCareerRatings(career,eligible,date):null;
    next=fillLineup(previous,eligible,career.players,ratings,team.depthChartOrder,teamUid);
  }else{
    const index=previous.findIndex(slot=>slot.position===action.position);
    if(index<0)throw Error('La posición de la alineación es inválida.');
    if(action.type==='assign'){
      if(previous[index].playerUid===action.playerUid)return career;
      if(action.playerUid&&excludedStarters.has(action.playerUid))throw Error('Los abridores de la rotación no pueden incluirse en el lineup al bate.');
      if(action.playerUid&&injuryForDay(team,action.playerUid,date,career))throw Error('El jugador está de baja para esta jornada.');
      next[index]={...previous[index],playerUid:action.playerUid};
    }else if(action.type==='move'&&[-1,1].includes(action.step)){
      const target=index+action.step;
      if(target<0||target>=next.length)return career;
      [next[index],next[target]]=[next[target],next[index]];
    }else{
      throw Error('El cambio de alineación es inválido.');
    }
  }
  if(next.every((slot,index)=>slot===previous[index]))return career;
  if(!lineupIsValid(next,daily,teamForRosterDate(career,team,round),career.players))
    throw Error('Usa un bateador distinto del roster diario que pueda ocupar esa posición.');
  const battingLineups={...team.rosterPlan.battingLineups,[date]:next};
  return {...career,teams:{...career.teams,[teamUid]:{
    ...team,rosterPlan:{...team.rosterPlan,battingLineups}
  }}};
}

export function pruneBattingLineups(lineups,daily){
  return Object.fromEntries(Object.entries(lineups).map(([date,lineup])=>[date,lineup.map(slot=>
    slot.playerUid&&!daily[date]?.includes(slot.playerUid)?{...slot,playerUid:null}:slot)]));
}

export function battingLineupIssues(team,players,dates,clubForDate=()=>team){
  const {battingLineups:lineups,daily}=team.rosterPlan;
  if(lineups===undefined)return [];
  if(!lineups||typeof lineups!=='object'||Array.isArray(lineups))
    return [{code:'LINEUP_FORMAT',message:'El orden al bate debe guardarse por jornada.'}];
  return Object.entries(lineups)
    .filter(([date,lineup])=>!dates.has(date)||!lineupIsValid(lineup,daily[date],clubForDate(date),players))
    .map(([date])=>({code:'LINEUP_ELIGIBILITY',message:`La alineación del ${date} contiene posiciones o bateadores inválidos.`}));
}
