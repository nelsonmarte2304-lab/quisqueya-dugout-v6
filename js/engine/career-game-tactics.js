import {effectivePlayerRating} from './career-attributes-official.js';
import {careerGroundFielder} from './career-fielding.js';

export const MOUND_VISIT_PITCHES=2;
export const MOUND_VISIT_ZONE_BOOST=.075;
export const MAX_MOUND_VISITS_PER_GAME=1;

const batting=event=>event.half==='TOP'?'away':'home';
const fielding=event=>event.half==='TOP'?'home':'away';
export const CAREER_BUNT_CALLS=['BUNT_HIT','SAC_BUNT','SAFETY_SQUEEZE'];

export function canCallCareerBunt(match,call){
  if(!['PRE_GAME','IN_PROGRESS'].includes(match.status)||match.pendingContact)return false;
  const {first,second,third}=match.bases;
  if(call==='BUNT_HIT')return true;
  if(match.outs>=2)return false;
  if(call==='SAFETY_SQUEEZE')return !!third;
  return call==='SAC_BUNT'&&!third&&!!(first||second);
}

export function resolveCareerBunt({call,batterUid,bases,contact,lineup,dynamicRatings=null}){
  const [touch, , direction, , play]=contact.rolls;
  const speed=effectivePlayerRating(dynamicRatings,batterUid,'VEL_RUN')??50;
  const error=play<.045;
  const surpriseHit=play<.045+(call==='BUNT_HIT'?.23+(speed-50)*.0025:.055);
  const placed=touch<(call==='SAFETY_SQUEEZE'?.65:.78);
  const outcome=error?'FIELDING_ERROR':surpriseHit?'SINGLE':call!=='BUNT_HIT'&&placed?'SAC_BUNT'
    :bases.first&&touch>.86?'FIELDERS_CHOICE':'GROUND_OUT';
  const fielder=lineup?careerGroundFielder(lineup,direction):undefined;
  return {outcome,advance:{},contact:{
    model:contact.model,rolls:contact.rolls,trajectory:'GROUND',bunt:call,
    exitVelocityMph:Math.round(32+touch*36),launchAngleDeg:Math.round(-21+direction*25),
    ...(fielder?{careerGroundFielder:fielder}:{})
  }};
}

export function canCallHitAndRun(match){
  return match.status==='IN_PROGRESS'&&!match.pendingContact&&match.outs<2
    &&!!match.bases.first&&!match.bases.second;
}

export function canVisitCareerPitcher(match){
  const side=fielding(match);
  const teamUid=match.teams?.[side]?.teamUid;
  const pitcherUid=match.activePitchers[side];
  return match.status==='IN_PROGRESS'&&!match.pendingContact
    &&match.count.balls===0&&match.count.strikes===0
    &&match.events.some(event=>event.type==='PITCH_RESOLVED'&&event.pitcherUid===pitcherUid)
    &&!match.events.some(event=>event.type==='CAREER_MOUND_VISIT'&&(event.teamUid===teamUid||event.pitcherUid===pitcherUid));
}

export function careerMoundVisitStatus(match,teamUid){
  const visits=match?.events?.filter(event=>event.type==='CAREER_MOUND_VISIT'&&event.teamUid===teamUid)??[];
  const used=visits.length;
  const remaining=Math.max(0,MAX_MOUND_VISITS_PER_GAME-used);
  const usedThisInning=visits.filter(event=>event.inning===match.inning&&event.half===match.half).length;
  const ownFielding=match?.teams?.[fielding(match)]?.teamUid===teamUid;
  const canVisit=Boolean(ownFielding&&remaining>0&&canVisitCareerPitcher(match));
  return {
    limit:MAX_MOUND_VISITS_PER_GAME,
    used,
    remaining,
    usedThisInning,
    canVisit,
    mustChangePitcher:used>=MAX_MOUND_VISITS_PER_GAME||usedThisInning>=1
  };
}

export function canIssueCareerIntentionalWalk(match){
  return ['PRE_GAME','IN_PROGRESS'].includes(match.status)&&!match.pendingContact;
}

export function careerMoundVisitActive(events,pitcherUid){
  let pitches=0;
  for(let i=events.length-1;i>=0;i--){
    const event=events[i];
    if(event.pitcherUid!==pitcherUid)continue;
    if(event.type==='PITCH_RESOLVED'&&++pitches>=MOUND_VISIT_PITCHES)return false;
    if(event.type==='CAREER_MOUND_VISIT')return true;
  }
  return false;
}

export function validCareerGameTactics(match,managerTeamUid){
  const visited=new Map(),visitedTeams=new Set(),pitched=new Set(),active={home:match.teams.home.pitcherUid,away:match.teams.away.pitcherUid};
  for(const event of match.events){
    const side=fielding(event);
    if(event.type==='PITCHER_CHANGED')active[side]=event.newPitcherUid;
    if(event.type==='CAREER_INTENTIONAL_WALK'){
      const after=match.events.slice(event.sequence,event.sequence+4);
      if(event.teamUid!==managerTeamUid||event.teamUid!==match.teams[side].teamUid
        ||active[side]!==event.pitcherUid||!after.some(item=>item.type==='BATTER_AWARDED_FIRST'
          &&item.reason==='WALK'&&item.batterUid===event.batterUid)
        ||!after.some(item=>item.type==='PLATE_APPEARANCE_ENDED'
          &&item.result==='WALK'&&item.batterUid===event.batterUid))return false;
      if(event.countAtOrder!==undefined){
        const {balls,strikes}=event.countAtOrder;
        const forcedRun=after[0]?.type==='RUN_SCORED'&&after[0].scoringReason==='WALK';
        if(!Number.isInteger(balls)||balls<0||balls>3||!Number.isInteger(strikes)||strikes<0||strikes>2
          ||event.forcedRun!==forcedRun)return false;
      }
    }
    if(event.type==='CAREER_MOUND_VISIT'){
      if(event.pitcherUid!==active[side]||!pitched.has(event.pitcherUid)||visited.has(event.pitcherUid)
        ||visitedTeams.has(event.teamUid)
        ||event.teamUid!==managerTeamUid||event.teamUid!==match.teams[side].teamUid)return false;
      visited.set(event.pitcherUid,MOUND_VISIT_PITCHES);
      visitedTeams.add(event.teamUid);
    }else if(event.type==='PITCH_RESOLVED'){
      pitched.add(event.pitcherUid);
      const remaining=visited.get(event.pitcherUid)??0;
      if(event.pitch?.moundVisit!==(remaining>0?true:undefined))return false;
      if(remaining)visited.set(event.pitcherUid,remaining-1);
      if(event.careerDefense!==undefined&&(event.careerDefense!=='PITCH_AROUND'
        ||match.teams[side].teamUid!==managerTeamUid
        ||event.pitch?.target!==pitchAroundTarget(event.countBefore)))return false;
      if(event.careerCall!==undefined){
        if(match.teams[batting(event)].teamUid!==managerTeamUid)return false;
        if(event.careerCall==='TAKE'){
          if(!['CALLED_STRIKE','BALL','HBP'].includes(event.outcome)||event.pitch?.swingProbability!==0)return false;
        }else if(event.careerCall==='HIT_AND_RUN'){
          if(['CALLED_STRIKE','BALL'].includes(event.outcome)||event.pitch?.swingProbability!==1)return false;
        }else if(!CAREER_BUNT_CALLS.includes(event.careerCall))return false;
      }
    }else if(event.type==='CONTACT_COMPLETED'){
      const call=match.events[event.pitchSequence-1]?.careerCall;
      const bunt=CAREER_BUNT_CALLS.includes(call);
      if(event.contact?.bunt!==(bunt?call:undefined))return false;
      if(bunt&&!['SINGLE','SAC_BUNT','GROUND_OUT','FIELDERS_CHOICE','FIELDING_ERROR'].includes(event.outcome))return false;
    }
  }
  return true;
}

export function pitchAroundTarget(count){
  return count?.balls>=3||!count?.strikes?'EDGE':'CHASE';
}
