import {readManagerProfile} from '../core/manager-profile.js';
import {injuryForDay,trainingInjuryPeriod} from './injuries.js';
import {seasonYear} from './calendar-seasons.js';
import {playerAgeInSeason} from './player-ages.js';
import {trainingClubAtDate} from './trade-history.js';
import {canCreditAgencyPractice,playerTrainingPlan} from './player-training-plan.js';
import {referenceStaff} from './reference-staff.js';
import {officialRating} from '../engine/career-attributes-official.js';
import {scheduleDateLabel} from './regular-schedule.js';

export const TRAINING_ACTIVITIES=Object.freeze({
  batting:'Bateo',fielding:'Defensa',pitching:'Pitcheo',conditioning:'Acondicionamiento',rest:'Descanso'
});
export const TRAINING_INTENSITIES=Object.freeze({light:'Ligera',moderate:'Moderada',high:'Alta'});
export const TRAINING_FOCUSES=Object.freeze(Object.keys(TRAINING_ACTIVITIES).filter(activity=>activity!=='rest'));
const WORK_POINTS=Object.freeze({light:1,moderate:2,high:3});
export const REST_RECOVERY_POINTS=2;
export const MAX_TRAINING_COACH_NAME_LENGTH=60;
export const TRAINING_OVERLOAD_THRESHOLDS=Object.freeze({elevated:5,high:8});
const TRAINING_INJURY_CHANCE=Object.freeze({low:0,elevated:0.005,high:0.02});
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const validCoachName=name=>typeof name==='string'&&name===name.trim()
  &&name.length>0&&name.length<=MAX_TRAINING_COACH_NAME_LENGTH&&!/[\x00-\x1f\x7f]/.test(name);
const validTrainingStaff=(staff,trainingFocus)=>object(staff)
  &&(staff.coachName===''||validCoachName(staff.coachName))
  &&(staff.assistant===null||(object(staff.assistant)&&validCoachName(staff.assistant.name)
    &&TRAINING_FOCUSES.includes(staff.assistant.focus)&&staff.assistant.focus!==trainingFocus));
const validSession=session=>object(session)&&typeof session.activity==='string'
  &&Object.hasOwn(TRAINING_ACTIVITIES,session.activity)
  &&(session.completed===undefined||typeof session.completed==='boolean')
  &&(session.practiceBonus===undefined||(session.practiceBonus===1&&session.completed===true&&TRAINING_FOCUSES.includes(session.activity)))
  &&(session.practiceCoach===undefined||(session.practiceBonus===1&&validCoachName(session.practiceCoach)))
  &&(session.activity==='rest'?session.intensity===null
    :typeof session.intensity==='string'&&Object.hasOwn(TRAINING_INTENSITIES,session.intensity));

export function trainingDays(calendar,teamUid){
  if(!calendar?.length)return [];
  const starts=new Date(calendar[0].date+'T00:00:00Z');
  const ends=calendar.at(-1).date;
  const iso=day=>day.toISOString().slice(0,10);
  const games=new Map(calendar.map(round=>[
    round.date,round.games.find(game=>game.homeTeamUid===teamUid||game.awayTeamUid===teamUid)
  ]));
  const days=[];
  for(const day=new Date(starts);iso(day)<=ends;day.setUTCDate(day.getUTCDate()+1)){
    const monday=new Date(day);
    monday.setUTCDate(day.getUTCDate()-(day.getUTCDay()+6)%7);
    const date=iso(day);
    days.push({date,week:iso(monday),game:games.get(date)});
  }
  return days;
}

export function summarizeTrainingDays(plan,days){
  const summary={registered:0,scheduled:0,completedPoints:0,pendingPoints:0};
  for(const {date} of days){
    const session=plan[date];
    if(!session)continue;
    const points=WORK_POINTS[session.intensity]??0;
    summary.scheduled++;
    if(session.completed){
      summary.registered++;
      summary.completedPoints+=points;
    }else{
      summary.pendingPoints+=points;
    }
  }
  return summary;
}

export function trainingAppliesToPosition(activity,position){
  if(!position||activity==='conditioning'||activity==='rest')return true;
  return activity==='pitching'?position==='P':position!=='P';
}

export function trainingOverloadRisk(session,fatigueBefore,position,canPractice=true){
  if(!canPractice||!position||!TRAINING_FOCUSES.includes(session?.activity)
    ||!Object.hasOwn(WORK_POINTS,session.intensity)||!trainingAppliesToPosition(session.activity,position))return null;
  const projectedFatigue=fatigueBefore+WORK_POINTS[session.intensity];
  const {elevated,high}=TRAINING_OVERLOAD_THRESHOLDS;
  const level=projectedFatigue>=high?'high':projectedFatigue>=elevated?'elevated':'low';
  return {level,projectedFatigue};
}

export function trainingProgressByArea(plan,days,position,week,beforeDate,canPractice){
  const areas=new Map(TRAINING_FOCUSES
    .filter(activity=>trainingAppliesToPosition(activity,position))
    .map(activity=>[activity,{activity,weekSessions:0,weekPoints:0,totalSessions:0,totalPoints:0}]));
  for(const day of days){
    if(day.week>week||(beforeDate&&day.date>=beforeDate))break;
    const session=plan[day.date];
    if(!session?.completed||canPractice?.(day.date)===false)continue;
    const area=areas.get(session.activity);
    if(!area)continue;
    const points=WORK_POINTS[session.intensity]+(session.practiceBonus??0);
    area.totalSessions++;
    area.totalPoints+=points;
    if(day.week===week){
      area.weekSessions++;
      area.weekPoints+=points;
    }
  }
  return [...areas.values()];
}

// Las fechas de trainingDays se recorren en orden para conservar el saldo entre semanas.
export function trainingFatigueByDate(plan,days,position=null,canPractice,options={}){
  const fatigueMult=Number.isFinite(options?.fatigueMultiplier)?options.fatigueMultiplier:1;
  const recoveryMult=Number.isFinite(options?.recoveryMultiplier)?options.recoveryMultiplier:1;
  const fatigue=new Map();
  let points=0;
  for(const {date} of days){
    const session=plan[date];
    const before=points;
    if(session?.completed&&trainingAppliesToPosition(session.activity,position)){
      if(session.activity==='rest')points=Math.max(0,Math.round((points-REST_RECOVERY_POINTS*recoveryMult)*100)/100);
      else if(canPractice?.(date)!==false)points=Math.round((points+WORK_POINTS[session.intensity]*fatigueMult)*100)/100;
    }
    fatigue.set(date,{before,after:points});
  }
  return fatigue;
}

export function editTrainingFocus(career,focus){
  if(focus!==''&&!TRAINING_FOCUSES.includes(focus))throw Error('Selecciona un enfoque de entrenamiento válido.');
  const teamUid=career.manager.currentTeamUid,team=career.teams[teamUid];
  if(focus===(team.trainingFocus??''))return career;
  if(focus&&focus===team.trainingStaff?.assistant?.focus)
    throw Error('El entrenador principal y el asistente deben tener enfoques distintos.');
  const next={...team};
  if(focus)next.trainingFocus=focus;
  else delete next.trainingFocus;
  return {...career,teams:{...career.teams,[teamUid]:next}};
}

export function editTrainingStaff(career,{coachName,assistantName,assistantFocus}){
  if([coachName,assistantName,assistantFocus].some(field=>typeof field!=='string'))
    throw Error('Completa los datos del cuerpo técnico.');
  const teamUid=career.manager.currentTeamUid,team=career.teams[teamUid];
  const name=assistantName.trim();
  const assistant=name||assistantFocus?{name,focus:assistantFocus}:null;
  const staff={coachName:coachName.trim(),assistant};
  if(!validTrainingStaff(staff,team.trainingFocus))
    throw Error('Usa nombres de hasta 60 caracteres y elige un enfoque distinto para el asistente.');
  const previous=team.trainingStaff;
  if(staff.coachName===(previous?.coachName??'')&&assistant?.name===previous?.assistant?.name
    &&assistant?.focus===previous?.assistant?.focus)return career;
  const updated={...team};
  if(staff.coachName||assistant)updated.trainingStaff=staff;
  else delete updated.trainingStaff;
  return {...career,teams:{...career.teams,[teamUid]:updated}};
}

export function useReferenceTrainingStaff(career){
  const teamUid=career.manager.currentTeamUid;
  const announced=referenceStaff(teamUid,career.universe.seasonLabel);
  if(!announced)throw Error('No hay un cuerpo técnico documentado para esta temporada.');
  const team=career.teams[teamUid],staff=team.trainingStaff;
  if(team.trainingFocus==='pitching'&&staff?.coachName===announced.pitching
    &&staff.assistant?.focus==='batting'&&staff.assistant.name===announced.batting)return career;
  const draft=editTrainingFocus(career,'');
  const assigned=editTrainingStaff(draft,{coachName:announced.pitching,assistantName:announced.batting,assistantFocus:'batting'});
  return editTrainingFocus(assigned,'pitching');
}

export function editTrainingInjurySimulation(career,enabled){
  if(typeof enabled!=='boolean')throw Error('Elige si deseas activar o desactivar las bajas simuladas.');
  const teamUid=career.manager.currentTeamUid,team=career.teams[teamUid];
  if(Boolean(team.simulateTrainingInjuries)===enabled)return career;
  return {...career,teams:{...career.teams,[teamUid]:{...team,simulateTrainingInjuries:enabled}}};
}

function injuryRoll(managerUid,teamUid,date,playerUid){
  let seed=2166136261;
  for(const character of [managerUid,teamUid,date,playerUid].join('|'))
    seed=Math.imul(seed^character.charCodeAt(0),16777619);
  seed=Math.imul(seed^(seed>>>16),0x85ebca6b);
  seed=Math.imul(seed^(seed>>>13),0xc2b2ae35);
  return ((seed^(seed>>>16))>>>0)/4294967296;
}

function injuryAfterSession(career,team,days,date,session){
  let selected=null,lowestRatio=1;
  const year=seasonYear(career.universe.seasonLabel);
  const isOwn=team.teamUid===career.manager?.currentTeamUid;
  const modifiers=isOwn?readManagerProfile(career).modifiers:null;
  const fatigueOpts=modifiers?{
    fatigueMultiplier:modifiers.fatigueAccumulationMultiplier??1,
    recoveryMultiplier:modifiers.dailyRecoveryMultiplier??1
  }:{};
  const injuryMult=modifiers?.injuryRiskMultiplier??1;
  for(const playerUid of team.candidatePlayerUids){
    if(!canCreditAgencyPractice(career,playerUid,year,date))continue;
    if(trainingClubAtDate(career.universe.tradeHistory,playerUid,team.teamUid,year,year,date)!==team.teamUid)continue;
    const player=career.players[playerUid];
    const canPractice=day=>!injuryForDay(team,playerUid,day,career);
    if(!canPractice(date)||!trainingAppliesToPosition(session.activity,player.listedPosition))continue;
    const plan=playerTrainingPlan(career,team,playerUid);
    const before=trainingFatigueByDate(plan,days,player.listedPosition,canPractice,fatigueOpts).get(date).before;
    const risk=trainingOverloadRisk(session,before,player.listedPosition);
    const chance=TRAINING_INJURY_CHANCE[risk.level]*injuryMult;
    if(chance===0)continue;
    const ratio=injuryRoll(career.manager.managerUid,team.teamUid,date,playerUid)/chance;
    if(ratio>=lowestRatio)continue;
    const period=trainingInjuryPeriod(team,playerUid,date,risk.level,career);
    if(period){
      selected=period;
      lowestRatio=ratio;
    }
  }
  return selected;
}

export function editTrainingDay(career,date,{field,value}){
  const teamUid=career.manager.currentTeamUid;
  const team=career.teams[teamUid],plan=team.trainingPlan??{};
  const days=trainingDays(career.universe.rosterCalendar,teamUid);
  const dayIndex=days.findIndex(day=>day.date===date);
  if(dayIndex<0)
    throw Error('Selecciona una fecha dentro de la temporada actual.');
  const current=plan[date];
  if(field==='completed'){
    if(!current||typeof value!=='boolean')throw Error('Elige una actividad antes de registrarla.');
    if(Boolean(current.completed)===value)return career;
    const session={...current,completed:value};
    const assistant=team.trainingStaff?.assistant;
    const leadMatches=team.trainingFocus===current.activity;
    const assistantMatches=assistant?.focus===current.activity;
    if(value&&TRAINING_FOCUSES.includes(current.activity)&&(leadMatches||assistantMatches)){
      session.practiceBonus=1;
      const name=leadMatches?team.trainingStaff?.coachName:assistant.name;
      if(name)session.practiceCoach=name;
    }else{
      delete session.practiceBonus;
      delete session.practiceCoach;
    }
    const updated=withPlan(career,teamUid,{...plan,[date]:session});
    const previous=team.injuryPeriods??[];
    const injuries=previous.filter(period=>period.trainingDate!==date);
    if(value&&team.simulateTrainingInjuries&&session.activity!=='rest'){
      const injury=injuryAfterSession(career,team,days.slice(0,dayIndex+1),date,session);
      if(injury)injuries.push(injury);
    }
    if(injuries.length===previous.length)return updated;
    return {...updated,teams:{...updated.teams,[teamUid]:{...updated.teams[teamUid],injuryPeriods:injuries}}};
  }
  if(current?.completed)throw Error('Reabre la actividad registrada para cambiarla.');
  let next;
  if(field==='activity'&&value===''){
    if(!current)return career;
    const updated={...plan};
    delete updated[date];
    return withPlan(career,teamUid,updated);
  }
  if(field==='activity'){
    next={activity:value,intensity:value==='rest'?null:current?.intensity??'moderate'};
  }else if(field==='intensity'&&current&&current.activity!=='rest'){
    next={...current,intensity:value};
  }
  if(!validSession(next))throw Error('Selecciona una actividad y una intensidad válidas.');
  if(current?.activity===next.activity&&current.intensity===next.intensity)return career;
  return withPlan(career,teamUid,{...plan,[date]:next});
}

function withPlan(career,teamUid,trainingPlan){
  return {...career,teams:{...career.teams,[teamUid]:{...career.teams[teamUid],trainingPlan}}};
}

function planIssues(plan,calendar,teamUid,season){
  if(plan===undefined)return [];
  if(!object(plan))return [{code:'TRAINING_PLAN',message:`Plan de entrenamiento inválido en ${season}.`}];
  const days=new Set(trainingDays(calendar,teamUid).map(day=>day.date));
  return Object.entries(plan).filter(([date,session])=>!days.has(date)||!validSession(session))
    .map(([date])=>({code:'TRAINING_SESSION',message:`Sesión de entrenamiento inválida en ${season} para ${date}.`}));
}

export function trainingPlanningIssues(state){
  const {rosterCalendar,calendarArchive=[],seasonLabel}=state.universe;
  const issues=Object.entries(state.teams).flatMap(([uid,team])=>
    planIssues(team?.trainingPlan,rosterCalendar,uid,seasonLabel));
  for(const team of Object.values(state.teams)){
    if(team?.trainingFocus!==undefined&&!TRAINING_FOCUSES.includes(team.trainingFocus))
      issues.push({code:'TRAINING_FOCUS',message:'Enfoque de entrenamiento inválido.'});
    if(team?.simulateTrainingInjuries!==undefined&&typeof team.simulateTrainingInjuries!=='boolean')
      issues.push({code:'TRAINING_INJURY_SIMULATION',message:'Configuración de bajas simuladas inválida.'});
    if(team?.trainingStaff!==undefined&&!validTrainingStaff(team.trainingStaff,team.trainingFocus))
      issues.push({code:'TRAINING_STAFF',message:'Cuerpo técnico de entrenamiento inválido.'});
    if(team?.autoTrainingDelegated!==undefined&&typeof team.autoTrainingDelegated!=='boolean')
      issues.push({code:'AUTO_TRAINING_DELEGATION',message:'Configuración de delegación de entrenamientos inválida.'});
    if(team?.autoTrainingLastWeek!==undefined&&typeof team.autoTrainingLastWeek!=='string')
      issues.push({code:'AUTO_TRAINING_WEEK',message:'Semana de delegación automática inválida.'});
    if(team?.autoTrainingPlans!==undefined&&!object(team.autoTrainingPlans))
      issues.push({code:'AUTO_TRAINING_PLANS',message:'Planes automáticos de entrenamiento inválidos.'});
  }
  for(const season of calendarArchive){
    const plans=season.teamTrainingPlans;
    if(plans===undefined)continue;
    if(!object(plans)||Object.keys(plans).some(uid=>!Object.hasOwn(state.teams,uid))){
      issues.push({code:'TRAINING_ARCHIVE',message:`Archivo de entrenamientos inválido en ${season.seasonLabel}.`});
      continue;
    }
    for(const [uid,plan] of Object.entries(plans))
      issues.push(...planIssues(plan,season.rosterCalendar,uid,season.seasonLabel));
  }
  return issues;
}

function playerAgeForSeason(player,seasonLabel){
  return playerAgeInSeason(player,{universe:{seasonLabel}})??26;
}

function assignPlayerAutoPlan(player,seasonLabel){
  const age=playerAgeForSeason(player,seasonLabel);
  const isPitcher=player.listedPosition==='P';
  if(age>=32){
    return {
      tier:'veteran',
      tierLabel:'Mantenimiento físico (veterano)',
      activity:'conditioning',
      intensity:'light',
      weakestAttr:isPitcher?'STA':'VEL_RUN',
      focusNote:'Acondicionamiento ligero y descanso preventivo'
    };
  }
  const intensity=age<=24?'high':'moderate';
  const tier=age<=24?'prospect':'prime';
  const tierLabel=age<=24?'Desarrollo (joven/prospecto)':'Refuerzo de rol (prime)';
  if(isPitcher){
    const vel=officialRating(player.playerUid,'VEL_P')??55;
    const ctl=officialRating(player.playerUid,'CTL')??55;
    const mov=officialRating(player.playerUid,'MOV')??55;
    const weakest=[['VEL_P',vel],['CTL',ctl],['MOV',mov]].sort((a,b)=>a[1]-b[1])[0][0];
    return {
      tier,tierLabel,activity:'pitching',intensity,weakestAttr:weakest,
      focusNote:`Pitcheo (${intensity==='high'?'alta':'moderada'}) · enfoque ${weakest}`
    };
  }
  const con=officialRating(player.playerUid,'CON')??55;
  const pow=officialRating(player.playerUid,'POW')??55;
  const fld=officialRating(player.playerUid,'FLD')??55;
  const spd=officialRating(player.playerUid,'VEL_RUN')??55;
  const weakest=[['CON',con],['POW',pow],['FLD',fld],['VEL_RUN',spd]].sort((a,b)=>a[1]-b[1])[0][0];
  const activity=weakest==='FLD'?'fielding':weakest==='VEL_RUN'?'conditioning':'batting';
  return {
    tier,tierLabel,activity,intensity,weakestAttr:weakest,
    focusNote:`${TRAINING_ACTIVITIES[activity]} (${intensity==='high'?'alta':'moderada'}) · mejora ${weakest}`
  };
}

export function runWeeklyAutoTrainingDelegation(career,currentDate,{forceWeek=''}={}){
  if(!career?.teams||!career?.universe?.rosterCalendar?.length)return {career,applied:false};
  const teamUid=career.manager?.currentTeamUid;
  const team=career.teams[teamUid];
  if(!team?.autoTrainingDelegated)return {career,applied:false};

  const days=trainingDays(career.universe.rosterCalendar,teamUid);
  if(!days.length)return {career,applied:false};
  const targetDay=forceWeek
    ?days.find(d=>d.week===forceWeek)
    :(days.find(d=>d.date===currentDate)??days.find(d=>d.date>=currentDate));
  const week=targetDay?.week;
  if(!week||(!forceWeek&&team.autoTrainingLastWeek===week))return {career,applied:false};

  const weekDays=days.filter(d=>d.week===week);
  const nextPlan={...(team.trainingPlan??{})};
  const assignments=[];
  let prospects=0,primes=0,veterans=0;

  for(const uid of team.candidatePlayerUids??[]){
    const player=career.players[uid];
    if(!player||player.retired)continue;
    if(injuryForDay(team,uid,targetDay.date,career))continue;
    const plan=assignPlayerAutoPlan(player,career.universe.seasonLabel);
    if(plan.tier==='prospect')prospects++;
    else if(plan.tier==='veteran')veterans++;
    else primes++;
    assignments.push({playerUid:uid,name:player.name,position:player.listedPosition,age:playerAgeForSeason(player,career.universe.seasonLabel),...plan});
  }

  // Determina las sesiones de equipo para los días no completados de esa semana
  const battingCount=assignments.filter(a=>a.activity==='batting').length;
  const fieldingCount=assignments.filter(a=>a.activity==='fielding').length;
  const mainPosFocus=fieldingCount>battingCount?'fielding':'batting';
  const daySchedule=[
    {activity:mainPosFocus,intensity:'moderate'},
    {activity:'pitching',intensity:'moderate'},
    {activity:'conditioning',intensity:'light'},
    {activity:'rest',intensity:null},
    {activity:mainPosFocus,intensity:prospects>=veterans?'high':'moderate'},
    {activity:'pitching',intensity:'light'},
    {activity:'rest',intensity:null}
  ];
  weekDays.forEach((day,idx)=>{
    if(nextPlan[day.date]?.completed)return;
    const slot=daySchedule[idx%daySchedule.length];
    nextPlan[day.date]={activity:slot.activity,intensity:slot.intensity};
  });

  const coachName=team.trainingStaff?.coachName||referenceStaff(teamUid,career.universe.seasonLabel)?.pitching||'Cuerpo Técnico';
  const nextAutoPlans={...(team.autoTrainingPlans??{}),[week]:assignments};
  const updatedTeam={
    ...team,
    trainingPlan:nextPlan,
    autoTrainingLastWeek:week,
    autoTrainingPlans:nextAutoPlans
  };
  const nextCareer={...career,teams:{...career.teams,[teamUid]:updatedTeam}};
  const inboxMessage={
    id:`msg_autotraining_${week}_${teamUid}`,
    date:targetDay.date,
    category:'staff',
    priority:'normal',
    sender:`${coachName} · Cuerpo Técnico`,
    subject:`Plan semanal automático asignado (Semana del ${scheduleDateLabel(week)})`,
    body:`El cuerpo técnico distribuyó el entrenamiento semanal para ${assignments.length} peloteros activos: ${prospects} jóvenes en desarrollo intensivo, ${primes} en refuerzo de rol y ${veterans} veteranos en mantenimiento físico y descanso preventivo.`,
    read:false,
    resolved:true
  };
  return {career:nextCareer,applied:true,week,coachName,assignments,inboxMessage};
}

export function editTrainingDelegation(career,enabled,currentDate=''){
  if(typeof enabled!=='boolean')throw Error('Elige si deseas delegar los entrenamientos al cuerpo técnico.');
  const teamUid=career.manager.currentTeamUid,team=career.teams[teamUid];
  const updated={...career,teams:{...career.teams,[teamUid]:{...team,autoTrainingDelegated:enabled}}};
  if(!enabled)return {career:updated,inboxMessage:null};
  const res=runWeeklyAutoTrainingDelegation(updated,currentDate||career.universe.rosterCalendar?.[0]?.date||'');
  return {career:res.career,inboxMessage:res.inboxMessage??null};
}
