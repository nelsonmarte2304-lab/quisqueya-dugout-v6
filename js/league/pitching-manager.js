import {careerMatchId,careerSeasonResults} from './career-games.js';
import {careerPitcherRole} from './career-pitcher-roles.js';
import {assignContractRole,isPitcherStarter,playerContractRole,roleMetadata} from './contract-roles.js';
import {resolveCurrentCareerDate} from './fm-calendar.js';
import {injuryForDay} from './injuries.js';
import {playerMedicalStatus} from './medical-engine.js';
import {careerPitchingStamina,careerPitchingWorkload,HIGH_FATIGUE,pitchingFatigue} from './pitching-workload.js';
import {computePitcherEnergy} from './pitcher-energy.js';
import {playerHandedness} from './player-bt-positions.js';
import {rosterPlanningCalendar,roundsForTeam} from './roster-planning.js';
import {tradePlayerOvr} from './trade-evaluation.js';
import {realLidomStarterBonus} from './lidom-real-lineups.js';
import {activeWeeklyRosterUids} from './weekly-roster-gate.js';

export const BULLPEN_ROLE_GROUPS=Object.freeze([
  Object.freeze({id:'relevo_largo',title:'Relevistas Largos',subtitle:'2+ innings / relevo extendido',roles:['relevo_largo']}),
  Object.freeze({id:'situacional_intermedio',title:'Situacionales / Intermedios',subtitle:'6to y 7mo inning · match-ups clave',roles:['intermediarios','situacional']}),
  Object.freeze({id:'preparador',title:'Preparadores (Setup)',subtitle:'8vo inning · puente al cerrador',roles:['preparador']}),
  Object.freeze({id:'cerrador_estelar',title:'Cerrador Estelar',subtitle:'9no inning · oportunidades de rescate',roles:['cerrador_estelar']}),
  Object.freeze({id:'depth',title:'Depth Pitchers',subtitle:'Brazo de reserva / mop-up',roles:['depth_pitcher','emergencia','prospecto']})
]);

function resolvePitchingDate(career,date=''){
  if(date)return date;
  return resolveCurrentCareerDate(career)||(career?.universe?.rosterCalendar?.[0]?.date??'');
}

export function pitcherRealtimeStamina(career,team,playerUid,date=''){
  const refDate=resolvePitchingDate(career,date);
  return computePitcherEnergy(career,team,playerUid,refDate);
}

export function getEligibleWeeklyPitchers(career,teamUid=career?.manager?.currentTeamUid,date=''){
  const team=career?.teams?.[teamUid];
  if(!team)return [];
  const refDate=resolvePitchingDate(career,date);
  const weekly=activeWeeklyRosterUids(career,teamUid,refDate);
  return weekly
    .map(uid=>career.players?.[uid])
    .filter(p=>p&&!p.retired&&p.listedPosition==='P'
      &&(!refDate||(!injuryForDay(team,p.playerUid,refDate,career)&&playerMedicalStatus(team,p.playerUid,refDate,career).status!=='out')));
}

export function upcomingGamesForTeam(career,teamUid=career?.manager?.currentTeamUid,fromDate='',count=5){
  if(!career?.universe)return [];
  const refDate=resolvePitchingDate(career,fromDate);
  const calendar=rosterPlanningCalendar(career);
  const rounds=roundsForTeam(calendar,teamUid);
  const results=careerSeasonResults(career);
  const upcoming=[];
  for(const round of rounds){
    if(refDate&&round.date<refDate)continue;
    const game=round.games.find(g=>g.homeTeamUid===teamUid||g.awayTeamUid===teamUid);
    if(!game)continue;
    if(results.has(careerMatchId({...game,date:round.date})))continue;
    const isHome=game.homeTeamUid===teamUid;
    const opponentUid=isHome?game.awayTeamUid:game.homeTeamUid;
    const opponent=career.teams?.[opponentUid];
    upcoming.push({
      date:round.date,
      round:round.round,
      isHome,
      opponentUid,
      opponentName:opponent?.name??opponentUid,
      opponentShort:opponent?.short??opponentUid
    });
    if(upcoming.length>=count)break;
  }
  return upcoming;
}

function buildDefaultRotationUids(eligible,teamUid=''){
  const byQuality=(a,b)=>{
    const sa=(tradePlayerOvr(a.playerUid)??65)+(teamUid?realLidomStarterBonus(teamUid,a):0);
    const sb=(tradePlayerOvr(b.playerUid)??65)+(teamUid?realLidomStarterBonus(teamUid,b):0);
    if(sb!==sa)return sb-sa;
    return (tradePlayerOvr(b.playerUid)??65)-(tradePlayerOvr(a.playerUid)??65);
  };
  const starters=eligible.filter(p=>careerPitcherRole(p.playerUid)==='SP'||isPitcherStarter(p)).sort(byQuality);
  const others=eligible.filter(p=>!starters.some(s=>s.playerUid===p.playerUid)).sort(byQuality);
  return [...starters,...others].slice(0,5).map(p=>p.playerUid);
}

export function getStartingRotation(career,teamUid=career?.manager?.currentTeamUid,date=''){
  const team=career?.teams?.[teamUid];
  const refDate=resolvePitchingDate(career,date);
  const eligible=getEligibleWeeklyPitchers(career,teamUid,refDate);
  const eligibleSet=new Set(eligible.map(p=>p.playerUid));
  const saved=(team?.startingRotationUids??[]).filter(uid=>eligibleSet.has(uid));
  const defaults=buildDefaultRotationUids(eligible,teamUid);
  const rotationUids=[...new Set([...saved,...defaults])].slice(0,5);
  const upcoming=upcomingGamesForTeam(career,teamUid,refDate,5);

  const slots=Array.from({length:5},(_,index)=>{
    const uid=rotationUids[index]??null;
    const player=uid?career.players[uid]:null;
    const ovr=uid?(tradePlayerOvr(uid)??65):null;
    const roleId=player?playerContractRole(player,team.rosterContracts?.[uid]?.at(-1)):null;
    return {
      slot:index+1,
      label:`SP${index+1}`,
      playerUid:uid,
      player,
      ovr,
      role:roleId?roleMetadata(roleId):null,
      bt:player?playerHandedness(player):null,
      stamina:uid?pitcherRealtimeStamina(career,team,uid,refDate):null,
      projectedGame:upcoming[index]??null
    };
  });

  const rotationSet=new Set(rotationUids);
  const availablePool=eligible
    .filter(p=>!rotationSet.has(p.playerUid))
    .sort((a,b)=>(tradePlayerOvr(b.playerUid)??65)-(tradePlayerOvr(a.playerUid)??65))
    .map(p=>({playerUid:p.playerUid,name:p.name,ovr:tradePlayerOvr(p.playerUid)??65,pbRole:careerPitcherRole(p.playerUid)}));

  return {slots,rotationUids,availablePool,eligibleCount:eligible.length,date:refDate};
}

export function rotationAndFutureStarterUids(career,teamUid=career?.manager?.currentTeamUid,date=''){
  const team=career?.teams?.[teamUid];
  if(!team)return new Set();
  const refDate=resolvePitchingDate(career,date);
  const rot=getStartingRotation(career,teamUid,refDate).rotationUids;
  const scheduled=Object.entries(team.rosterPlan?.startingPitchers??{})
    .filter(([d,uid])=>uid&&(!refDate||d>=refDate))
    .map(([,uid])=>uid);
  return new Set([...(team.startingRotationUids??[]).slice(0,5),...rot,...scheduled].filter(Boolean));
}

function syncRotationToTeam(career,teamUid,rotationUids,date=''){
  const team=career.teams[teamUid];
  const refDate=resolvePitchingDate(career,date);
  const nextTeam={...team,startingRotationUids:rotationUids};
  const sp1=rotationUids[0];
  if(sp1&&refDate&&(team.rosterPlan?.daily?.[refDate]??[]).includes(sp1)){
    nextTeam.rosterPlan={
      ...(team.rosterPlan??{}),
      startingPitchers:{...(team.rosterPlan?.startingPitchers??{}),[refDate]:sp1}
    };
  }
  return {...career,teams:{...career.teams,[teamUid]:nextTeam}};
}

export function setRotationSlot(career,slotIndex,playerUid,date=''){
  const teamUid=career?.manager?.currentTeamUid;
  if(!teamUid||slotIndex<0||slotIndex>4)throw Error('Plaza de rotación inválida.');
  const refDate=resolvePitchingDate(career,date);
  const eligible=getEligibleWeeklyPitchers(career,teamUid,refDate);
  if(!eligible.some(p=>p.playerUid===playerUid)){
    throw Error('Solo puedes asignar lanzadores inscritos en el Roster Semanal activo.');
  }
  const current=getStartingRotation(career,teamUid,refDate).rotationUids;
  const next=[...current];
  const existingIdx=next.indexOf(playerUid);
  if(existingIdx>=0&&existingIdx<next.length){
    [next[existingIdx],next[slotIndex]]=[next[slotIndex],next[existingIdx]];
  }else{
    next[slotIndex]=playerUid;
  }
  return syncRotationToTeam(career,teamUid,next.filter(Boolean),refDate);
}

export function reorderRotation(career,fromIndex,toIndex,date=''){
  const teamUid=career?.manager?.currentTeamUid;
  if(!teamUid||fromIndex===toIndex||fromIndex<0||toIndex<0||fromIndex>4||toIndex>4)return career;
  const state=getStartingRotation(career,teamUid,date);
  const next=[...state.rotationUids];
  if(fromIndex>=next.length||toIndex>=next.length)return career;
  const [moved]=next.splice(fromIndex,1);
  next.splice(toIndex,0,moved);
  return syncRotationToTeam(career,teamUid,next,state.date);
}

export function advanceRotationAfterGame(career,teamUid,starterUid){
  const team=career?.teams?.[teamUid];
  if(!team||!starterUid)return career;
  const current=getStartingRotation(career,teamUid,'').rotationUids;
  if(!current.length)return career;
  const idx=current.indexOf(starterUid);
  let rotated;
  if(idx>=0){
    rotated=[...current.slice(0,idx),...current.slice(idx+1),starterUid];
  }else{
    rotated=[...current.slice(0,4),starterUid];
  }
  return {
    ...career,
    teams:{
      ...career.teams,
      [teamUid]:{...team,startingRotationUids:rotated}
    }
  };
}

export function getBullpenByRoles(career,teamUid=career?.manager?.currentTeamUid,date=''){
  const team=career?.teams?.[teamUid];
  const refDate=resolvePitchingDate(career,date);
  const eligible=getEligibleWeeklyPitchers(career,teamUid,refDate);
  const rotationSet=new Set(getStartingRotation(career,teamUid,refDate).rotationUids);
  const relievers=eligible.filter(p=>!rotationSet.has(p.playerUid));

  const enriched=relievers.map(player=>{
    const contract=team.rosterContracts?.[player.playerUid]?.at(-1);
    let roleId=playerContractRole(player,contract);
    if(roleId==='ace'||roleId==='rotacion_habitual'){
      roleId='relevo_largo';
    }
    const stamina=pitcherRealtimeStamina(career,team,player.playerUid,refDate);
    return {
      playerUid:player.playerUid,
      name:player.name,
      ovr:tradePlayerOvr(player.playerUid)??65,
      bt:playerHandedness(player),
      roleId,
      role:roleMetadata(roleId),
      stamina,
      availableToday:stamina.arrival<HIGH_FATIGUE,
      medical:refDate?playerMedicalStatus(team,player.playerUid,refDate,career):{status:'healthy'}
    };
  }).sort((a,b)=>b.ovr-a.ovr||a.name.localeCompare(b.name,'es'));

  const groups=BULLPEN_ROLE_GROUPS.map(group=>({
    ...group,
    pitchers:enriched.filter(p=>group.roles.includes(p.roleId))
  }));
  return {groups,totalRelievers:enriched.length,date:refDate};
}

export function assignBullpenPitcherRole(career,playerUid,roleId,date=''){
  const teamUid=career?.manager?.currentTeamUid;
  const refDate=resolvePitchingDate(career,date);
  const eligible=getEligibleWeeklyPitchers(career,teamUid,refDate);
  if(!eligible.some(p=>p.playerUid===playerUid)){
    throw Error('Solo puedes asignar roles a lanzadores del Roster Semanal activo.');
  }
  return assignContractRole(career,playerUid,roleId);
}
