import {bullpenRestriction} from './bullpen-availability.js';
import {RULES} from '../core/rules.js';
import {battingLineupForDate,isPrimaryBattingPosition,lineupIsValid} from './batting-lineups.js';
import {HIGH_FATIGUE,pitchingFatigue,careerPitchingStamina,careerPitchingWorkload} from './pitching-workload.js';
import {rosterForRound} from './roster-planning.js';
import {rosterIssues,rosterReferenceCounts} from './rosters.js';
import {hasShortStarterRest,isEligibleStarter,isFranchisePitcher,starterRest} from './starting-rotation.js';
import {trainingFatigueByDate} from './training-plan.js';
import {injuryForDay} from './injuries.js';
import {playerTrainingPlan} from './player-training-plan.js';
import {isDoubleheaderDateForTeam} from './weather-reschedule.js';
import {usesReentryRoster} from './reentry-membership.js';

export const TRAINING_FATIGUE_WARNING_POINTS=5;

function reportTrainingFatigue(team,date,players,starters,career){
  return starters.map(({position,playerUid})=>{
    const player=players[playerUid];
    const plan=playerTrainingPlan(career,team,playerUid);
    const days=Object.keys(plan).filter(day=>day<date).sort().map(date=>({date}));
    days.push({date});
    const canPractice=day=>!injuryForDay(team,playerUid,day,career);
    const points=trainingFatigueByDate(plan,days,player.listedPosition,canPractice).get(date).before;
    return {position,name:player.name,points,high:points>=TRAINING_FATIGUE_WARNING_POINTS};
  });
}

export function checkGamePreparation(team,players,round,reviewByUid=new Map(),career){
  const {date}=round;
  const dailyOnly=usesReentryRoster(round);
  const proposal=rosterForRound(team,round,career);
  const weekly=Array.isArray(proposal.weeklyRosterUids)?proposal.weeklyRosterUids:[];
  const daily=Array.isArray(proposal.dailyRosterUids)?proposal.dailyRosterUids:[];
  const extraDailySlots=(round.doubleheader||(career&&isDoubleheaderDateForTeam(career,date,team.teamUid)))?1:0;
  const pending=rosterIssues(proposal,players,{extraDailySlots,requireWeekly:!dailyOnly});
  const warnings=[];
  const add=(list,code,message)=>list.push({code,message});
  if(!dailyOnly&&!weekly.length)add(pending,'WEEKLY_EMPTY','Agrega jugadores al roster semanal.');
  if(!daily.length)add(pending,'DAILY_EMPTY','Agrega jugadores al roster diario de esta jornada.');
  const unavailable=daily.filter(uid=>injuryForDay(team,uid,date,career));
  if(unavailable.length)add(pending,'DAILY_INJURED',
    `Retira del roster diario a los jugadores de baja: ${unavailable.map(uid=>players[uid].name).join(', ')}.`);

  const weeklyRef=dailyOnly?{imports:0,inherited:0,unverified:0}:rosterReferenceCounts(weekly,players,reviewByUid);
  const dailyRef=rosterReferenceCounts(daily,players,reviewByUid);
  for(const [label,code,counts,max] of [
    ...(!dailyOnly?[['semanal','WEEKLY_IMPORTS',weeklyRef,RULES.weeklyImportsMax]]:[]),
    ['diario','DAILY_IMPORTS',dailyRef,RULES.dailyImportsMax],
  ]){
    if(counts.imports>max&&!pending.some(issue=>issue.code===code))
      add(pending,code,`Reduce los importados de referencia del roster ${label} a ${max} o menos.`);
  }
  if(weeklyRef.unverified||weeklyRef.inherited||dailyRef.unverified||dailyRef.inherited){
    add(warnings,'ROSTER_REFERENCE',dailyOnly
      ?`Condición por verificar en el diario: ${dailyRef.unverified}. Clasificación heredada en el diario: ${dailyRef.inherited}.`
      :`Condición por verificar: ${weeklyRef.unverified} en el semanal y ${dailyRef.unverified} en el diario. Clasificación heredada: ${weeklyRef.inherited} en el semanal y ${dailyRef.inherited} en el diario.`);
  }

  const starters=team.rosterPlan?.startingPitchers??{};
  const starterUid=starters[date];
  const canStart=isEligibleStarter(proposal,players,date,starterUid);
  if(!canStart)add(pending,'STARTER_MISSING','Asigna un abridor incluido en el roster diario.');
  const workload=careerPitchingWorkload(career,proposal,date);
  const load=uid=>pitchingFatigue(workload,date,uid,day=>careerPitchingStamina(career,players[uid],day)).arrival;
  if(canStart&&hasShortStarterRest(starterRest(starters,date,starterUid)))
    add(warnings,'STARTER_SHORT_REST','El abridor tiene descanso corto entre aperturas planificadas.');
  if(canStart&&load(starterUid)>=HIGH_FATIGUE)
    add(warnings,'STARTER_HIGH_LOAD','El abridor llega con carga alta por lanzamientos en partidos.');
  if(daily.length&&!daily.some(uid=>uid!==starterUid&&isFranchisePitcher(proposal,players,uid)
    &&!bullpenRestriction(proposal,date,uid,career)&&load(uid)<HIGH_FATIGUE))
    add(warnings,'BULLPEN_UNAVAILABLE','El roster diario no tiene relevistas disponibles por carga, bajas o aperturas próximas.');

  const lineup=battingLineupForDate(team,date);
  const selected=canStart?[{position:'P',playerUid:starterUid}]:[];
  if(!lineupIsValid(lineup,daily,proposal,players)){
    add(pending,'LINEUP_INVALID','Revisa las posiciones y los jugadores seleccionados en la alineación.');
  }else{
    selected.push(...lineup.filter(slot=>slot.playerUid));
    const empty=lineup.filter(slot=>!slot.playerUid).map(slot=>slot.position);
    const provisional=lineup.filter(({position,playerUid})=>
      playerUid&&position!=='DH'&&!isPrimaryBattingPosition(players[playerUid],position));
    if(empty.length)add(pending,'LINEUP_OPEN',`Completa los puestos del orden al bate que faltan (${empty.join(', ')}).`);
    if(provisional.length)add(warnings,'OUT_OF_POSITION',
      `Puestos fuera de posición de origen: ${provisional.map(slot=>slot.position).join(', ')}.`);
  }
  const trainingFatigue=reportTrainingFatigue(team,date,players,selected,career);
  const high=trainingFatigue.filter(player=>player.high);
  if(high.length)add(warnings,'TRAINING_FATIGUE_HIGH',
    `Fatiga alta de entrenamiento al llegar: ${high.map(player=>`${player.name} (${player.position}, ${player.points} pts)`).join(', ')}.`);
  return {ready:pending.length===0,pending,warnings,trainingFatigue};
}
