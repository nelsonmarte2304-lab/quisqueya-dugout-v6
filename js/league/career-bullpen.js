import {readManagerProfile} from '../core/manager-profile.js';
import {applyMatchAction,fieldingSide,pitcherPitchCounts} from '../engine/match-engine.js';
import {RULES} from '../core/rules.js';
import {careerPitchingStamina,careerPitchingWorkload,HIGH_FATIGUE,pitchingFatigue,pitchingGames} from './pitching-workload.js';
import {bullpenRestriction} from './bullpen-availability.js';
import {playerContractRole} from './contract-roles.js';
import {hasShortStarterRest,isFranchisePitcher,starterRest} from './starting-rotation.js';

const sides=['away','home'];
const defense=event=>event.half==='TOP'?'home':'away';
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

export function careerPitchingStaff(career,team,date,starterUid,{includeFatigued=false}={}){
  const workload=careerPitchingWorkload(career,team,date);
  const {daily}=team.rosterPlan;
  const isOwnTeam=Boolean(team?.teamUid&&team.teamUid===career?.manager?.currentTeamUid);
  const modifiers=readManagerProfile(career).modifiers;
  const fatigueOpts=isOwnTeam?{
    drainMultiplier:modifiers.pitcherStaminaDrainMultiplier??1,
    recoveryMultiplier:modifiers.dailyRecoveryMultiplier??1
  }:{};
  const snapshot=playerUid=>{
    const player=career.players[playerUid];
    const staminaForDay=day=>careerPitchingStamina(career,player,day);
    const explicitRole=team.rosterContracts?.[playerUid]?.at(-1)?.rolContrato??player.rolContrato;
    const arrival=pitchingFatigue(workload,date,playerUid,staminaForDay,fatigueOpts).arrival;
    return {playerUid,name:player.name,...(explicitRole?{rolContrato:explicitRole}:{}),stamina:staminaForDay(date),
      arrival,...(arrival>=HIGH_FATIGUE?{fatigued:true}:{})};
  };
  const recentStarts=new Set();
  if(!includeFatigued){
    for(const game of pitchingGames(career)){
      if(game.season!==career.universe.seasonLabel||game.date>=date)continue;
      const club=Object.values(game.match.teams).find(c=>c.teamUid===team.teamUid);
      const uid=club?.pitcherUid;
      if(uid&&hasShortStarterRest(starterRest({[game.date]:uid},date,uid)))recentStarts.add(uid);
    }
  }
  const bullpen=(daily[date]??[]).filter(uid=>uid!==starterUid
    &&isFranchisePitcher(team,career.players,uid)
    &&!bullpenRestriction(team,date,uid,career)
    &&!recentStarts.has(uid))
    .map(snapshot).filter(p=>includeFatigued||p.arrival<HIGH_FATIGUE);
  const recentDays=Array.from({length:7},(_,index)=>
    new Date(Date.parse(date)-(index+1)*86400000).toISOString().slice(0,10));
  const order=new Map(bullpen.map(({playerUid})=>{
    const past=recentDays.map(day=>workload[day]?.[playerUid]??0);
    let tie=2166136261;
    for(const char of date+playerUid)tie=Math.imul(tie^char.charCodeAt(0),16777619);
    return [playerUid,{
      yesterday:Number(past[0]>0),outings:past.filter(pitches=>pitches>0).length,
      pitches:past.reduce((total,pitches)=>total+pitches,0),tie:tie>>>0
    }];
  }));
  bullpen.sort((a,b)=>{
    const left=order.get(a.playerUid),right=order.get(b.playerUid);
    return Number(Boolean(a.fatigued))-Number(Boolean(b.fatigued))
      ||left.yesterday-right.yesterday||left.outings-right.outings||a.arrival-b.arrival
      ||left.pitches-right.pitches||(b.stamina??70)-(a.stamina??70)
      ||left.tie-right.tie||a.playerUid.localeCompare(b.playerUid);
  });
  return [snapshot(starterUid),...bullpen];
}

function reliefLimit(pitcher,starter){
  const endurance=(pitcher.stamina??70)-70;
  const fatigue=Math.floor(pitcher.arrival*0.6);
  return starter?clamp(Math.round(90+endurance*0.6)-fatigue,55,110)
    :clamp(Math.round(30+endurance*0.25)-fatigue,15,45);
}

export function careerPitcherCondition(state,bullpens){
  const side=fieldingSide(state),outing=bullpens[side];
  const pitcher=outing.staff[outing.index];
  const starter=outing.index===0;
  const pitches=state.pitchCounts[side]-outing.pitchesBeforeEntry;
  const budget=reliefLimit(pitcher,starter);
  const restedBudget=reliefLimit({...pitcher,arrival:0},starter);
  const remainingPercent=Math.round(100*Math.max(0,budget-pitches)/restedBudget);
  return {pitches,budget,remainingPercent,stamina:pitcher.stamina,arrival:pitcher.arrival};
}

const reachedBase=new Set(['SINGLE','DOUBLE','TRIPLE','HOME_RUN','WALK','HBP','FIELDING_ERROR']);

function scoreAt(events,end){
  const score={away:0,home:0};
  for(let i=0;i<end;i++){
    const event=events[i];
    if(event.type==='RUN_SCORED')score[event.half==='TOP'?'away':'home']++;
  }
  return score;
}

function reachedOutingLimit(events,pitcher,starter,pitches,start,end,{policy,side,inning,score,relieversLeft,next}) {
  const planned=policy===3;
  const depth=relieversLeft>=2;
  const limit=reliefLimit(pitcher,starter)-(planned&&depth?(starter?8:7):0);
  if(pitches>=limit)return true;
  if(!policy)return false;

  const margin=policy>=2?(score??scoreAt(events,end)):null;
  const lead=margin?margin[side]-margin[side==='home'?'away':'home']:0;
  const runLimit=(starter?4:3)+(policy===2&&Math.abs(lead)>=6?1:0);
  let charged=0,chargedThisInning=0,batters=0,battersThisInning=0;
  const recent=[];
  for(let i=start;i<end;i++){
    const event=events[i];
    if(defense(event)!==side)continue;
    if(event.type==='RUN_SCORED'&&!event.automaticRunner&&event.responsiblePitcherUid===pitcher.playerUid){
      charged++;
      if(event.inning===inning)chargedThisInning++;
    }
    if(policy>=2&&event.type==='PLATE_APPEARANCE_ENDED'){
      batters++;
      if(event.inning===inning){
        battersThisInning++;
        recent.push(reachedBase.has(event.result));
        if(recent.length>3)recent.shift();
      }
    }
  }
  if(charged>=runLimit)return true;
  if(policy<2)return false;
  const traffic=recent.filter(Boolean).length>=2;
  if(Math.abs(lead)<=2&&inning>=(starter?5:7)&&chargedThisInning>=2&&traffic)return true;
  if(!planned)return Math.abs(lead)<=2&&starter&&inning>=7&&batters>=18
    &&pitches>=limit-12&&(battersThisInning===0||traffic);

  // El relevo planificado solo se adelanta con un brazo fresco para recibir la entrada.
  if(!next||next.arrival>=20||Math.abs(lead)>3)return false;
  if(starter)return depth&&inning>=7&&batters>=18&&pitches>=limit-14&&(battersThisInning===0||traffic);
  return inning>=8&&(depth||inning>=9)&&batters>=3&&battersThisInning===0&&pitches>=13;
}

function canEndOuting(events,side,start,inning,end=events.length){
  let faced=0;
  let finishedHalf=false;
  for(let i=start;i<end;i++){
    const e=events[i];
    if(defense(e)!==side)continue;
    if(e.type==='PLATE_APPEARANCE_ENDED')faced++;
    if(e.type==='HALF_FINISHED')finishedHalf=true;
    if(e.inning===inning&&e.type==='PITCH_RESOLVED')finishedHalf=false;
  }
  return faced>=3||finishedHalf;
}

export function careerThreeBatterStatus(state,bullpens,side=fieldingSide(state)){
  const outing=bullpens?.[side];
  if(!outing)return {allowed:true,battersFaced:0,remaining:0,finishedHalf:false,isReliever:false};
  let faced=0,finishedHalf=false;
  for(let i=outing.firstEvent;i<state.events.length;i++){
    const e=state.events[i];
    if(defense(e)!==side)continue;
    if(e.type==='PLATE_APPEARANCE_ENDED')faced++;
    if(e.type==='HALF_FINISHED')finishedHalf=true;
    if(e.inning===state.inning&&e.type==='PITCH_RESOLVED')finishedHalf=false;
  }
  return {
    allowed:faced>=3||finishedHalf,
    battersFaced:faced,
    remaining:Math.max(0,3-faced),
    finishedHalf,
    isReliever:outing.index>0
  };
}

export function openCareerBullpens(state){
  return Object.fromEntries(sides.map(side=>[side,{
    index:0,pitchesBeforeEntry:0,firstEvent:0,staff:[...state.teams[side].pitchingStaff]
  }]));
}

export function careerReliefOptions(state,bullpens){
  if(state.status!=='IN_PROGRESS'||state.pendingContact||state.count.balls||state.count.strikes)return [];
  const side=fieldingSide(state),outing=bullpens[side];
  return canEndOuting(state.events,side,outing.firstEvent,state.inning)?outing.staff.slice(outing.index+1):[];
}

export function selectBullpenRelieverByRole(choices,{inning=7,score=null,side='home',isStarterOut=false}={}){
  if(!Array.isArray(choices)||!choices.length)return null;
  if(!choices.some(c=>c.rolContrato))return choices[0];
  const ownRuns=score?(side==='home'?score.home:score.away):0;
  const oppRuns=score?(side==='home'?score.away:score.home):0;
  const diff=ownRuns-oppRuns;
  const blowout=Math.abs(diff)>=5;
  let priority;
  if(inning>=9&&diff>0&&diff<=3){
    priority=['cerrador_estelar','preparador','intermediarios','situacional','relevo_largo','depth_pitcher','emergencia'];
  }else if(inning===8&&diff>=-2&&diff<=4){
    priority=['preparador','intermediarios','situacional','cerrador_estelar','relevo_largo','depth_pitcher','emergencia'];
  }else if(inning<=5&&isStarterOut){
    priority=['relevo_largo','emergencia','intermediarios','depth_pitcher','situacional','preparador','cerrador_estelar'];
  }else if(blowout){
    priority=['depth_pitcher','emergencia','relevo_largo','intermediarios','situacional','preparador','cerrador_estelar'];
  }else{
    priority=['intermediarios','situacional','preparador','relevo_largo','depth_pitcher','emergencia','cerrador_estelar'];
  }
  const fresh=choices.filter(c=>!c.fatigued&&(c.arrival??0)<HIGH_FATIGUE);
  const pool=fresh.length?fresh:choices;
  for(const role of priority){
    const found=pool.find(c=>c.rolContrato===role);
    if(found)return found;
  }
  return pool[0];
}

export function changeCareerPitcher(state,bullpens,chosenUid,{injuryExemption=false}={}){
  const side=fieldingSide(state),outing=bullpens[side];
  const choices=injuryExemption
    ?outing.staff.slice(outing.index+1)
    :careerReliefOptions(state,bullpens);
  const next=outing.staff[outing.index+1];
  const pitches=state.pitchCounts[side];
  const chosen=choices.find(p=>p.playerUid===chosenUid);
  if(chosenUid&&!chosen)throw Error('El relevista no está disponible. Espera el fin del turno y cumple la regla de tres bateadores o fin de media entrada.');
  const autoNext=chosen??selectBullpenRelieverByRole(choices,{
    inning:state.inning,score:state.score,side,isStarterOut:outing.index===0
  })??next;
  if(!chosen&&(!choices.length||!reachedOutingLimit(state.events,outing.staff[outing.index],outing.index===0,
    pitches-outing.pitchesBeforeEntry,outing.firstEvent,state.events.length,
    {policy:3,side,inning:state.inning,score:state.score,relieversLeft:choices.length,next:autoNext})))return state;
  const picked=chosen??autoNext;
  const actionType=injuryExemption?'CHANGE_PITCHER_INJURY':'CHANGE_PITCHER';
  const updated=applyMatchAction(state,{type:actionType,pitcherUid:picked.playerUid,careerDecision:chosen?'MANUAL':undefined});
  if(picked&&picked!==next){
    const idx=outing.staff.indexOf(picked);
    if(idx>-1){outing.staff.splice(idx,1);outing.staff.splice(outing.index+1,0,picked);}
  }
  outing.index++;
  outing.pitchesBeforeEntry=pitches;
  outing.firstEvent=updated.events.length;
  return updated;
}

export function validCareerPitching(match,players,withBullpen,policy=0,managerTeamUid){
  const seen=new Set();
  const pitchCounts=withBullpen?pitcherPitchCounts(match):null;
  for(const side of sides){
    const team=match.teams[side],staff=team.pitchingStaff;
    const changes=match.events.filter(event=>event.type==='PITCHER_CHANGED'&&event.teamUid===team.teamUid);
    if(!withBullpen){
      if(staff!==undefined||changes.length||match.activePitchers[side]!==team.pitcherUid)return false;
      continue;
    }
    const maxDaily=RULES.dailyRosterMax+(match.isDoubleheader?1:0);
    if(!Array.isArray(staff)||staff.length<1||staff.length+team.lineup.length>maxDaily
      ||staff[0]?.playerUid!==team.pitcherUid)return false;
    for(const [index,entry] of staff.entries()){
      const player=players[entry?.playerUid];
      if(player?.listedPosition!=='P'||entry.name!==player.name||seen.has(entry.playerUid)
        ||(entry.stamina!==null&&(!Number.isInteger(entry.stamina)||entry.stamina<1||entry.stamina>99))
        ||!Number.isSafeInteger(entry.arrival)||entry.arrival<0||(index>0&&entry.arrival>=HIGH_FATIGUE&&!entry.fatigued&&policy!==3))return false;
      seen.add(entry.playerUid);
    }
    let firstEvent=0;
    const queue=[...staff];
    for(const [index,event] of changes.entries()){
      const end=event.sequence-1;
      const manual=event.careerDecision==='MANUAL';
      const hasRoles=queue.some(entry=>entry.rolContrato);
      const nextIndex=(manual||hasRoles)?queue.findIndex((entry,i)=>i>index&&entry.playerUid===event.newPitcherUid):index+1;
      if(event.previousPitcherUid!==queue[index]?.playerUid||event.newPitcherUid!==queue[nextIndex]?.playerUid
        ||(event.careerDecision!==undefined&&(!manual||policy!==3||team.teamUid!==managerTeamUid))
        ||(!manual&&!event.injuryExemption&&!reachedOutingLimit(match.events,queue[index],index===0,pitchCounts[event.previousPitcherUid],firstEvent,end,
          {policy,side,inning:event.inning,relieversLeft:queue.length-1-index,next:queue[nextIndex]}))
        ||defense(event)!==side||(!event.injuryExemption&&(event.countAtChange?.balls!==0||event.countAtChange?.strikes!==0))
        ||match.events[end]!==event||(!event.injuryExemption&&!canEndOuting(match.events,side,firstEvent,event.inning,end)))return false;
      firstEvent=end+1;
      const [next]=queue.splice(nextIndex,1);
      queue.splice(index+1,0,next);
    }
    if(match.activePitchers[side]!==queue[changes.length]?.playerUid)return false;
  }
  return match.events.filter(event=>event.type==='PITCHER_CHANGED')
    .every(event=>sides.some(side=>match.teams[side].teamUid===event.teamUid));
}
