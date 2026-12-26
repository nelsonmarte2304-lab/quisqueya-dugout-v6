/**
 * Quisqueya Dugout V6 B2.1: núcleo DETERMINISTA de partidos de laboratorio.
 * No usa ratings, no simula probabilidades ni modifica carreras V6.
 * Todos los outcomes son jugadas explícitas de prueba, NO anotación oficial.
 */
import {CAREER_CONTACT_PROFILE,CAREER_OFFENSE_MODEL,CAREER_PITCH_PROFILE} from './career-offense.js';
import {canReplaceCareerStarter} from './career-lineup-changes.js';
import {calibratedContactProfile,calibratedPitchProfile,CAREER_ATTRIBUTE_MODEL} from './career-attributes-b105.js';
import {effectivePlayerRating,officialContactProfile,officialPitchProfile,OFFICIAL_ATTRIBUTE_MODEL} from './career-attributes-official.js';
import {stadiumForTeam} from '../league/stadiums.js';
import {expandedContactProfile,expandedPitchProfile,EXPANDED_ATTRIBUTE_MODEL} from './career-attributes-b107.js';
import {CAREER_RANGE_MODEL,isCareerFieldingModel,outOfPositionPenalty} from './career-fielding.js';
import {platoonAdjustment} from '../league/player-bt-positions.js';
import {isCareerStealStrategy,stealStyleForTeam} from './career-steal-strategy.js';
import {CAREER_HIT_ADVANCE_MODEL,extraBaseAfterHit} from './career-hit-advances.js';
import {CAREER_CATCHER_STEAL_MODEL,careerCatcherUid,isCareerStealModel,stealProbabilities} from './career-steal-ratings.js';
import {CAREER_BUNT_CALLS,canCallCareerBunt,canCallHitAndRun,canIssueCareerIntentionalWalk,canVisitCareerPitcher,
  careerMoundVisitActive,pitchAroundTarget,resolveCareerBunt} from './career-game-tactics.js';
import {validatePilotPitchEvent} from './repertoire-pilot-b111.js';
import {repertoirePilotForOffense} from './career-repertoires.js';
import {simulateDemoPitch} from './pitch-model.js';
import {simulateScoutingPitch} from './scouting-pitch-model.js';
import {planAdvancedPlay,ADVANCED_PLAY_OUTCOMES} from './play-resolver.js';
import {simulateDemoContact} from './contact-model.js';
import {simulatePositionedContact} from './positioned-contact-model.js';
import {ALIGNMENT_MODEL,FIELD_ROLES} from './defensive-alignment.js';
import {DEFENSIVE_DECISIONS_B259,TIME_PLAY_MODEL_B2526,estimateTimePlayB2526,RETOUCH_APPEAL_MODEL_B2527,simulateEarlyDepartureB2527,POSITION_NUMBERS,decideRunnerThrowB259,buildDefensiveSequenceB259,resolveDoublePlayAttemptB259} from './defensive-decisions-b259.js';
import {BULLPEN_MODEL_B2511,DAILY_ROSTER_MODEL_B2511,DAILY_ROSTER_LIMIT_B2511,AVAILABILITY_REASONS_B2511,rosterAvailabilityB2511} from './bullpen-b2511.js';
import {pitcherChangeEligibilityB2512,PITCHER_RULES_B2512,ROLE_MODEL_B2512} from './pitcher-rules-b2512.js';
import {SUBSTITUTION_MODEL_B2513,availableBenchB2513,replaceAlignmentPlayerB2513,swapDefensivePositionsB2513} from './substitutions-b2513.js';
import {MANAGER_AI_MODEL_B2514} from './manager-ai-b2514.js';
import {ADVANCED_SUB_MODEL_B2517,PENDING_ELIGIBILITY_B2517,canPinchForRoleB2517,canRemoveStartingDHB2517,stagePinchB2517,coverPendingB2517,PITCHER_BATTING_FALLBACK_B2517} from './advanced-substitutions-b2517.js';
import {DOUBLE_SWITCH_MODEL_B2518,planDoubleSwitchB2518,validDoubleSwitchHistory} from './double-switch-b2518.js';
import {defensiveAssignmentB2513,refreshAlignmentB2513} from './substitutions-b2513.js';
import {ALIGNMENT_B257,POSITION_MODEL_B257,ALIGNMENT_B258,POSITION_MODEL_B258,positionEligibility,positionEligibilityB258} from './position-aware-alignment.js';
import {isClutchSituation,moralePerformanceShift} from '../league/player-morale.js';
import {TACTICAL_INSTRUCTION_CATALOG} from '../league/bench-coach.js';
import {playerHandedness} from '../league/player-bt-positions.js';
import {umpireZoneAdjustment} from '../league/umpires.js';
import {isValidDefensiveFormation,isValidFormationSetup,normalizeFormationSetup} from './defensive-positioning.js';
import {challengerInfoForPitch,evaluateBorderlinePitch,shouldAutoTriggerAbs} from './abs-challenge.js';
import {isOfficialRainGame,RAIN_COOLING_MODIFIER} from '../league/weather-reschedule.js';
export const MATCH_SCHEMA_VERSION = 1;
export const CAREER_PITCHING_DECISIONS = 'B92_PITCHING_DECISIONS_V1';
export const CAREER_PITCHING_DECISIONS_B93 = 'B93_PITCHING_DECISIONS_V2';
export const MATCH_STATES = Object.freeze(['PRE_GAME','IN_PROGRESS','PAUSED','FINISHED']);
export const PLAY_OUTCOMES = Object.freeze(['OUT','SINGLE','DOUBLE','TRIPLE','HOME_RUN',...ADVANCED_PLAY_OUTCOMES]);
export const RUNNER_EVENTS = Object.freeze(['STEAL_SECOND','STEAL_THIRD','STEAL_HOME','CAUGHT_STEALING_SECOND','CAUGHT_STEALING_THIRD','CAUGHT_STEALING_HOME','ATTEMPT_STEAL_HOME','ADVANCE_ON_WILD_PITCH','ADVANCE_ON_PASSED_BALL']);
// Solo DEMO: porcentaje sin calibrar, no representa una probabilidad real de LIDOM.
export const DEMO_HOME_STEAL_SUCCESS_PROBABILITY = 0.12;
export const PITCH_OUTCOMES = Object.freeze(['BALL','CALLED_STRIKE','SWINGING_STRIKE','FOUL','HBP']);
const own = (x,k)=>Object.prototype.hasOwnProperty.call(x,k);
const plain = x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const int=(x,min,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const clone=x=>structuredClone(x);
const fail=m=>{throw new Error(m);};

export function makeDemoMatch({matchId='lab-partido-001',regulationInnings=9,automaticRunnerExtras=true}={}) {
  const team=(side,name)=>({teamUid:`lab_${side}`,name,lineup:Array.from({length:9},(_,i)=>({playerUid:`lab_${side}_b${i+1}`,name:`${name} · bateador ${i+1}`})),pitcherUid:`lab_${side}_pitcher`});
  return createMatch({matchId,home:team('home','Azules'),away:team('away','Rojos'),regulationInnings,automaticRunnerExtras});
}
export function createMatch({matchId,home,away,regulationInnings=9,automaticRunnerExtras=true}={}) {
  if(typeof matchId!=='string'||!/^lab-[a-zA-Z0-9_-]{3,80}$/.test(matchId))fail('ID de partido de laboratorio inválido.');
  for(const [side,t] of [['home',home],['away',away]]){
    if(!plain(t)||typeof t.teamUid!=='string'||!t.teamUid||typeof t.name!=='string'||!t.name.trim()||!Array.isArray(t.lineup)||t.lineup.length!==9||typeof t.pitcherUid!=='string'||!t.pitcherUid)fail(`Alineación ${side} inválida: se exigen 9 bateadores y un pitcher.`);
    for(const p of t.lineup)if(!plain(p)||typeof p.playerUid!=='string'||!p.playerUid||typeof p.name!=='string'||!p.name.trim())fail(`Bateador inválido en ${side}.`);
    if(new Set(t.lineup.map(p=>p.playerUid)).size!==9)fail(`Bateador repetido en ${side}.`);
  }
  if(home.teamUid===away.teamUid)fail('Los equipos no pueden ser idénticos.');
  const all=[...home.lineup,...away.lineup].map(p=>p.playerUid);
  if(new Set(all).size!==18)fail('Los jugadores de ambos equipos deben ser distintos.');
  if(!int(regulationInnings,1,30)||typeof automaticRunnerExtras!=='boolean')fail('Reglas del partido de prueba inválidas.');
  const state={schemaVersion:MATCH_SCHEMA_VERSION,kind:'B21_LAB_ONLY',matchId,status:'PRE_GAME',
    rules:{regulationInnings,automaticRunnerExtras},teams:{home:{...clone(home),initialLineup:clone(home.lineup)},away:{...clone(away),initialLineup:clone(away.lineup)}},
    inning:1,half:'TOP',outs:0,count:{balls:0,strikes:0},bases:{first:null,second:null,third:null},
    score:{home:0,away:0},innings:{home:[],away:[]},battingOrderIndex:{home:0,away:0},
    activePitchers:{home:home.pitcherUid,away:away.pitcherUid},pitchCounts:{home:0,away:0},
    plateAppearances:{home:0,away:0},winner:null,events:[],nextSequence:1,
    replayChallenges:{home:2,away:2},pendingReplayReview:null,
    rngState:0x9e3779b9,pendingContact:null};
  assertValidMatch(state);return state;
}
export function battingSide(state){return state.half==='TOP'?'away':'home';}
export function fieldingSide(state){return state.half==='TOP'?'home':'away';}
export function activeBatter(state){const s=battingSide(state);return state.teams[s].lineup[state.battingOrderIndex[s]];}

/**
 * Conteo por pitcher reconstruido desde el registro de eventos (fuente auditable).
 * Conserva compatibilidad con guardados B2.1/B2.2/B2.3: los anteriores registraban
 * pitchCounts por equipo, pero las jugadas manuales no incluían pitcherUid.
 * En esas jugadas identificamos al pitcher vigente en el momento histórico de la jugada.
 * Un contacto de B2.2 + su resolución B2.3 es UN único lanzamiento.
 */
export function pitcherPitchCounts(state){
  if(state?.compacted===true&&state.compactedPitchCounts&&typeof state.compactedPitchCounts==='object'){
    return Object.assign(Object.create(null),state.compactedPitchCounts);
  }
  const counts=Object.create(null);
  const active={home:state.teams.home.pitcherUid,away:state.teams.away.pitcherUid};
  counts[active.home]=0;counts[active.away]=0;
  let completedContact=false;
  for(const e of state.events){
    if(e.type==='PITCHER_CHANGED'){
      const side=e.teamUid===state.teams.home.teamUid?'home':e.teamUid===state.teams.away.teamUid?'away':null;
      if(side){active[side]=e.newPitcherUid;counts[e.newPitcherUid]??=0;}
    }else if(e.type==='PITCH_RESOLVED'){
      counts[e.pitcherUid]=(counts[e.pitcherUid]??0)+1;
    }else if(e.type==='CONTACT_COMPLETED'){
      // El lanzamiento ya se contó en PITCH_RESOLVED; evitar contarlo otra vez.
      completedContact=true;
    }else if(e.type==='BALL_IN_PLAY'){
      if(!completedContact){
        const side=e.half==='TOP'?'home':'away';
        const uid=active[side];
        counts[uid]=(counts[uid]??0)+1;
      }
      completedContact=false;
    }
  }
  return counts;
}

const event=(s,type,data={})=>s.events.push({eventId:`${s.matchId}:${s.nextSequence}`,sequence:s.nextSequence++,type,inning:s.inning,half:s.half,...clone(data)});
const emptyBases=()=>({first:null,second:null,third:null});
const runner=(playerUid,pitcherUid,automatic=false)=>({playerUid,responsiblePitcherUid:pitcherUid,automatic});
function beginHalf(s){s.outs=0;s.count={balls:0,strikes:0};s.bases=emptyBases();const side=battingSide(s);s.innings[side][s.inning-1]=0;
  event(s,'HALF_STARTED',{battingTeamUid:s.teams[side].teamUid});
  if(s.inning>s.rules.regulationInnings&&s.rules.automaticRunnerExtras){
    const order=s.battingOrderIndex[side];const last=s.teams[side].lineup[(order+8)%9];
    s.bases.second=runner(last.playerUid,null,true);
    event(s,'AUTOMATIC_RUNNER_PLACED',{base:'second',runnerUid:last.playerUid,earnedRunEligible:false,statisticalPitcherUid:s.activePitchers[fieldingSide(s)]});
  }
}
function finishGame(s,reason){s.pendingContact=null;s.status='FINISHED';s.winner=s.score.home>s.score.away?'home':'away';s.count={balls:0,strikes:0};event(s,'MATCH_FINISHED',{reason,winner:s.winner,score:clone(s.score)});}
function completePendingOnHalfEndB2517(s,side){
  const advanced=s.scouting?.advancedSubB2517;
  if(advanced?.model!==ADVANCED_SUB_MODEL_B2517)return;
  for(const pending of [...advanced.pending[side]]){
    const available=availableBenchB2513(s,side).filter(uid=>{
      const phys=s.scouting.physicalProfiles[uid];
      const fit=positionEligibilityB258(phys.position,s.scouting.substitutionB2513.secondaryPositions[uid]||[],pending.role);
      return fit.class==='PRIMARY'||fit.class==='SECONDARY_UNVERIFIED';
    });
    if(!available.length){
      if(pending.required)fail('No hay receptor suplente para completar la sustitución encadenada.');
      advanced.pending[side]=advanced.pending[side].filter(x=>x!==pending);
      event(s,'DEFENSIVE_CHAIN_RETAINED_EMERGENCY_B2517',{side,role:pending.role,playerUid:pending.uid,reason:'SIN_DEFENSOR_NATURAL_DISPONIBLE'});
      continue;
    }
    const uid=available.sort((a,b)=>{
      const rating=x=>s.scouting.physicalProfiles[x].ratings;
      return (rating(b).reach+rating(b).glove)-(rating(a).reach+rating(a).glove)||a.localeCompare(b);
    })[0];
    const {original}=coverPendingB2517(s,side,pending.role,uid);
    event(s,'PLAYER_SUBSTITUTED_B2513',{teamUid:s.teams[side].teamUid,side,kind:'DEFENSE',
      slot:pending.slot,fromUid:original.playerUid,toUid:uid,toName:s.teams[side].lineup[pending.slot-1].name,
      role:pending.role,newEligibility:s.scouting.defensiveAlignments[side].assignments.find(x=>x.uid===uid)?.eligibility,
      positionPenalty:s.scouting.defensiveAlignments[side].assignments.find(x=>x.uid===uid)?.penalty,
      armIntact:true,chain:'AUTO_COVER_B2517',countPreserved:clone(s.count)});
  }
}
function endHalf(s){const batting=battingSide(s);const completed={inning:s.inning,half:s.half};event(s,'HALF_FINISHED',{...completed});
  s.count={balls:0,strikes:0};s.bases=emptyBases();s.outs=0;
  completePendingOnHalfEndB2517(s,batting);
  if(completed.half==='TOP'){
    if(completed.inning>=s.rules.regulationInnings&&s.score.home>s.score.away){finishGame(s,'HOME_LEADS_AFTER_TOP');return;}
    s.half='BOTTOM';beginHalf(s);
  } else {
    if(completed.inning>=s.rules.regulationInnings&&s.score.home!==s.score.away){finishGame(s,'COMPLETED_INNING');return;}
    s.half='TOP';s.inning++;beginHalf(s);
  }
}
function awardOut(s,reason,detail={}){s.outs++;event(s,'OUT_RECORDED',{reason,outs:s.outs,...detail});if(s.outs===3)endHalf(s);}
function walkResponsiblePitcher(s){
  // Regla de relevo durante la cuenta: si el relevista completa un boleto heredado
  // con 2-0, 2-1 o 3 bolas, el boleto se carga al pitcher anterior.
  const currentBatterUid=activeBatter(s).playerUid;
  for(let i=s.events.length-1;i>=0;i--){
    const e=s.events[i];
    if(e.type==='PLATE_APPEARANCE_ENDED'||e.type==='HALF_STARTED')break;
    if(e.type==='PITCHER_CHANGED'&&e.batterUid===currentBatterUid&&e.countAtChange){
      const c=e.countAtChange;
      if((c.balls===2&&c.strikes<=1)||c.balls===3)return e.previousPitcherUid;
    }
  }
  return s.activePitchers[fieldingSide(s)];
}
function nextBatter(s,result,{creditedPitcherUid=null}={}){const side=battingSide(s),batter=activeBatter(s);
  s.plateAppearances[side]++;
  event(s,'PLATE_APPEARANCE_ENDED',{batterUid:batter.playerUid,result,...(creditedPitcherUid?{creditedPitcherUid}:{})});
  s.battingOrderIndex[side]=(s.battingOrderIndex[side]+1)%9;
  s.count={balls:0,strikes:0};
  const activeP=s.activePitchers?.[fieldingSide(s)];
  if(activeP&&s.rainDelayCooling?.[activeP]){
    s.rainDelayCooling[activeP].battersRemaining--;
    if(s.rainDelayCooling[activeP].battersRemaining<=0){
      delete s.rainDelayCooling[activeP];
      if(!Object.keys(s.rainDelayCooling).length)delete s.rainDelayCooling;
    }
  }
}
function addRun(s,r,{rbiBatterUid=null,scoringReason=null,extraBase,earnedRunOriginOverride=null}={}){const side=battingSide(s);s.score[side]++;s.innings[side][s.inning-1]++;
  event(s,'RUN_SCORED',{runnerUid:r.playerUid,automaticRunner:r.automatic,responsiblePitcherUid:r.responsiblePitcherUid,
    rbiBatterUid,scoringReason,...(extraBase?{extraBase}:{}),earnedRunOrigin:earnedRunOriginOverride??(r.reachedOnError?'REACHED_ON_ERROR':(r.automatic?'AUTOMATIC_RUNNER':'ORDINARY'))});}
function afterPa(s){if(s.status!=='IN_PROGRESS')return;
  if(s.half==='BOTTOM'&&s.inning>=s.rules.regulationInnings&&s.score.home>s.score.away){finishGame(s,'WALK_OFF');return;}
  if(s.outs===3)endHalf(s);
}
function retire(s,reason){nextBatter(s,reason);awardOut(s,reason);}
function forcedAdvance(s,reason){const prior=clone(s.bases),p=reason==='WALK'?walkResponsiblePitcher(s):s.activePitchers[fieldingSide(s)],batter=activeBatter(s);
  if(prior.first){if(prior.second){if(prior.third)addRun(s,prior.third,{rbiBatterUid:batter.playerUid,scoringReason:reason});s.bases.third=prior.second;}
    s.bases.second=prior.first;}
  s.bases.first=runner(batter.playerUid,p);
  event(s,'BATTER_AWARDED_FIRST',{batterUid:batter.playerUid,reason});
  nextBatter(s,reason,{creditedPitcherUid:p});afterPa(s);
}
// Escenario guionizado: el corredor de primera ya pasó por segunda cuando lo tocan en tercera.
export function canResolveTimePlayB2522(s){
  return s.status==='IN_PROGRESS'&&!s.pendingContact&&s.outs===2&&
    !!s.bases.first&&!s.bases.second&&!!s.bases.third;
}
function hit(s,outcome,{advance={},contact=null,timing=null,timingEvidence=null}={}){
  const b=activeBatter(s),side=fieldingSide(s),steps={SINGLE:1,DOUBLE:2,TRIPLE:3,HOME_RUN:4}[outcome];
  const before=s.bases,after=emptyBases(),names=['first','second','third'];
  const movements=[],thrownOuts=[];
  for(let i=2;i>=0;i--){
    const r=before[names[i]];if(!r)continue;
    const caught=(outcome==='SINGLE'&&i===1&&advance.secondCaughtHome)?'home':
      (outcome==='SINGLE'&&i===0&&advance.firstCaughtThird&&!after.third)?'third':
      (outcome==='DOUBLE'&&i===0&&advance.firstCaughtHome)?'home':null;
    if(caught){thrownOuts.push({runnerUid:r.playerUid,from:names[i],to:caught});continue;}
    let destination=i+steps;
    if(outcome==='SINGLE'&&i===1&&advance.secondScores)destination=3;
    if(outcome==='SINGLE'&&i===0&&advance.firstToThird&&!after.third)destination=2;
    if(outcome==='DOUBLE'&&i===0&&advance.firstScoresOnDouble)destination=3;
    if(destination<3){
      if(after[names[destination]])fail('Avance de corredores generó una colisión de bases.');
      after[names[destination]]=r;
    }
    if(timing==='TAG_FIRST'&&destination>=3)continue;
    movements.push({runner:r,from:i,to:destination});
  }
  const canWalkOff=s.half==='BOTTOM'&&s.inning>=s.rules.regulationInnings;
  const winningMove=canWalkOff&&outcome!=='HOME_RUN'
    ? movements.filter(move=>move.to>=3)[s.score.away-s.score.home]
    : null;
  // 9.06(f): el crédito se limita a lo recorrido por el corredor ganador
  // y a las bases alcanzadas por el bateador en el resultado de la simulación.
  const credited=winningMove?[null,'SINGLE','DOUBLE','TRIPLE'][Math.min(steps,3-winningMove.from)]:outcome;
  event(s,'BALL_IN_PLAY',{batterUid:b.playerUid,pitcherUid:s.activePitchers[side],outcome:credited,
    ...(credited!==outcome?{originalHitOutcome:outcome}:{}),
    scripted:!contact,...(contact?{contact,advanceDecision:advance}:{})});
  for(const move of movements){
    const extraBase=s.careerHitAdvances&&contact?extraBaseAfterHit(outcome,move.from,move.to):undefined;
    if(move.to>=3){
      if(winningMove&&s.score.home>s.score.away)continue;
      addRun(s,move.runner,{rbiBatterUid:b.playerUid,scoringReason:credited,extraBase});
    }else if(contact){
      event(s,'RUNNER_ADVANCED',{runnerUid:move.runner.playerUid,from:names[move.from],to:names[move.to],reason:outcome,...(extraBase?{extraBase}:{})});
    }
  }
  const newRunner=runner(b.playerUid,s.activePitchers[side]);
  if(steps===4)addRun(s,newRunner,{rbiBatterUid:b.playerUid,scoringReason:outcome});
  else{
    if(after[names[steps-1]])fail('El corredor-bateador no puede compartir base.');
    after[names[steps-1]]=newRunner;
  }
  const endsBeforeTag=timing==='RUN_FIRST'&&!!winningMove;
  if(endsBeforeTag)after.second=before.first;
  s.bases=after;nextBatter(s,credited);
  if(timing){
    event(s,'TIME_PLAY_RESOLVED_B2522',{timing,runnerUid:before.third.playerUid,
      taggedRunnerUid:before.first.playerUid,runCounted:timing==='RUN_FIRST',tagCounted:!endsBeforeTag,
      scripted:!timingEvidence,...(timingEvidence?{estimate:timingEvidence}:{})});
  }
  if(endsBeforeTag){afterPa(s);return;}
  for(const retired of thrownOuts){
    event(s,'RUNNER_RETIRED',{runnerUid:retired.runnerUid,atBase:retired.to,reason:'OUT_ON_THROW_AFTER_HIT',fromBase:retired.from,nonOfficial:true});
    awardOut(s,'OUT_ON_THROW_AFTER_HIT',{retiredRunnerUid:retired.runnerUid,atBase:retired.to,nonOfficial:true});
  }
  afterPa(s);
}
export function canResolveRetouchAppealB2523(s){
  return s.status==='IN_PROGRESS'&&!s.pendingContact&&s.outs===1&&
    !!s.bases.first&&!s.bases.second&&!!s.bases.third&&
    (s.half==='TOP'||s.inning<s.rules.regulationInnings);
}
const RETOUCH_APPEAL_OPEN='RETOUCH_APPEAL_OPENED_B2524';
export function pendingRetouchAppealB2524(s){
  const latest=Array.isArray(s.events)?s.events.at(-1):null;
  return latest?.type===RETOUCH_APPEAL_OPEN?latest:null;
}
function recordAdvancedOut(s,outcome,notation,retired){
  event(s,'RUNNER_RETIRED',{runnerUid:retired.runnerUid,atBase:retired.base,reason:retired.description});
  awardOut(s,outcome,{retiredRunnerUid:retired.runnerUid,fieldersNotation:notation});
}
function openRetouchAppeal(s,{contact=null,roll=null}={}){
  const batterUid=activeBatter(s).playerUid,pitcherUid=s.activePitchers[fieldingSide(s)];
  const outcome='LINE_DOUBLE_PLAY';
  event(s,'BALL_IN_PLAY',{batterUid,pitcherUid,outcome,scripted:!contact,...(contact?{contact}:{})});
  nextBatter(s,outcome);
  const notation=contact?'L'+POSITION_NUMBERS[contact.fielderAssignedRole]:'L6';
  recordAdvancedOut(s,outcome,notation,{runnerUid:batterUid,base:'air',description:'LINE_CAUGHT'});
  event(s,RETOUCH_APPEAL_OPEN,{batterUid,runnerFromThirdUid:s.bases.third.playerUid,
    apparentThirdOutUid:s.bases.first.playerUid,scripted:!contact,
    ...(contact?{fielderRole:contact.fielderAssignedRole,appealRoll:roll}:{})});
}
function recordAdvancedResult(s,outcome,plan,notation,batterUid,opened=null,errorFielder=null){
  event(s,'DEFENSIVE_PLAY',{outcome,notation,outsOnPlay:plan.retired.length,
    retired:clone(plan.retired),error:plan.error,hit:plan.hit,offenseAdvanced:plan.scored.map(r=>r.playerUid),
    ...(errorFielder?{errorFielderUid:errorFielder.uid,errorFielderRole:errorFielder.role}:{})});
  s.bases=plan.after;
  if(!opened)nextBatter(s,outcome);
  for(const r of plan.scored)addRun(s,r,{rbiBatterUid:outcome==='FIELDING_ERROR'?null:batterUid,scoringReason:outcome});
  if(plan.appeal)event(s,'RETOUCH_APPEAL_RESOLVED_B2523',{
    ...plan.appeal,scripted:opened?.scripted??true,...(opened?{openedSequence:opened.sequence}:{})});
  for(const retired of opened?plan.retired.slice(1):plan.retired)recordAdvancedOut(s,outcome,notation,retired);
  afterPa(s);
}
function advancedBattedPlay(s,outcome,{contact=null,retouchAppeal=null,cutAtHome=false}={}){
  const batter=activeBatter(s),pitcherUid=s.activePitchers[fieldingSide(s)];
  const plan=planAdvancedPlay({outcome,occupied:s.bases,outs:s.outs,batter:batter.playerUid,pitcherUid,retouchAppeal,cutAtHome});
  event(s,'BALL_IN_PLAY',{batterUid:batter.playerUid,pitcherUid,outcome,scripted:!contact,...(contact?{contact}:{})});
  const positionNumbers={P:1,C:2,'1B':3,'2B':4,'3B':5,SS:6,LF:7,CF:8,RF:9};
  const careerFielder=contact?.careerGroundFielder??contact?.careerOutfieldFielder??null;
  const activeRole=contact?.model==='B256_POSITIONED_PROVISIONAL'?contact.fielderAssignedRole:careerFielder?.position;
  const assignedNumber=activeRole?positionNumbers[activeRole]:null;
  const pivotFor=role=>['SS','3B','LF'].includes(role)?4:6;
  const dpFinishFor=role=>role==='1B'?1:3;
  const notationLegacy=assignedNumber&&['GROUND_OUT','LINE_OUT','FLY_OUT','SAC_FLY','FIELDING_ERROR','INFIELD_FLY','FIELDERS_CHOICE','DOUBLE_PLAY'].includes(outcome)?
    (outcome==='GROUND_OUT'?`${assignedNumber}${assignedNumber===3?'':'-3'}`:
     outcome==='FIELDERS_CHOICE'?`FC ${assignedNumber}-${pivotFor(activeRole)}`:
     outcome==='DOUBLE_PLAY'?`${assignedNumber}-${pivotFor(activeRole)}-${dpFinishFor(activeRole)}`:
     outcome==='LINE_OUT'?`L${assignedNumber}`:outcome==='FIELDING_ERROR'?`E${assignedNumber}`:
     outcome==='SAC_FLY'?`SF${assignedNumber}`:outcome==='INFIELD_FLY'?`IF${assignedNumber}`:`F${assignedNumber}`):plan.notation;
  const notation=contact?.defensiveSequence?.notation||notationLegacy;
  const errorFielder=outcome==='FIELDING_ERROR'&&careerFielder?{uid:careerFielder.fielderUid,role:careerFielder.position}:null;
  recordAdvancedResult(s,outcome,plan,notation,batter.playerUid,null,errorFielder);
}
function applyBattedBall(s,outcome,options={}){
  if(['OUT','GROUND_OUT','FLY_OUT','LINE_OUT'].includes(outcome)){
    if(outcome!=='OUT')advancedBattedPlay(s,outcome,options);
    else{event(s,'BALL_IN_PLAY',{batterUid:activeBatter(s).playerUid,pitcherUid:s.activePitchers[fieldingSide(s)],outcome:'OUT',scripted:!options.contact,...(options.contact?{contact:options.contact}:{})});retire(s,'BATTED_OUT');}
  }else if(ADVANCED_PLAY_OUTCOMES.includes(outcome))advancedBattedPlay(s,outcome,options);
  else hit(s,outcome,options);
}
/** Jugadas de corredores explícitas y sin pitcheo. No representan anotación oficial. */
function runnerEvent(s,outcome,careerDecision,pitchSequence){
  if(!RUNNER_EVENTS.includes(outcome))fail('Evento de corredor desconocido.');
  const before=clone(s.bases),hasRunner=Object.values(before).some(Boolean);
  if(!hasRunner)fail(['ATTEMPT_STEAL_HOME','CAUGHT_STEALING_HOME','STEAL_HOME'].includes(outcome)?'No hay corredor en tercera para intentar robar home.':'La jugada necesita un corredor en las bases.');
  const isAdvance=outcome==='ADVANCE_ON_WILD_PITCH'||outcome==='ADVANCE_ON_PASSED_BALL';
  if(isAdvance){
    s.bases={first:null,second:before.first,third:before.second};
    event(s,'RUNNER_EVENT',{outcome,scripted:true,pitchCounted:false,
      warning:'Evento aislado de prueba: no se simuló lanzamiento ni conteo.'});
    if(before.third)addRun(s,before.third);
    afterPa(s);return;
  }
  let resolved=outcome,roll=null;
  if(outcome==='ATTEMPT_STEAL_HOME'){
    if(!before.third)fail('No hay corredor en tercera para intentar robar home.');
    // RNG compartido con lanzamientos/contactos para reproducibilidad tras guardar.
    s.rngState=(Math.imul(s.rngState,1664525)+1013904223)>>>0;
    roll=s.rngState/4294967296;
    resolved=roll<DEMO_HOME_STEAL_SUCCESS_PROBABILITY?'STEAL_HOME':'CAUGHT_STEALING_HOME';
  }
  const from=resolved.includes('SECOND')?'first':resolved.includes('THIRD')?'second':'third';
  const to=resolved.includes('SECOND')?'second':resolved.includes('THIRD')?'third':'home';
  if(!before[from])fail(`No hay corredor en ${from}.`);
  if(to!=='home'&&before[to])fail('La base de destino está ocupada.');
  s.bases[from]=null;
  const stealStyle=stealStyleForTeam(s.careerStealStrategy,s.teams[battingSide(s)].teamUid);
  event(s,'RUNNER_EVENT',{outcome:resolved,runnerUid:before[from].playerUid,from,to,
    scripted:outcome!=='ATTEMPT_STEAL_HOME',pitchCounted:false,
    ...(careerDecision==='MANUAL'&&s.careerOffense?{careerDecision}:{}),
    ...(careerDecision==='HIT_AND_RUN'?{careerDecision,pitchSequence}:{}),
    ...(stealStyle?{stealStyle}:{}),
    ...(s.careerBaserunning?{stealModel:s.careerBaserunning}:{}),
    ...(s.careerBaserunning===CAREER_CATCHER_STEAL_MODEL?{catcherUid:careerCatcherUid(s.teams[fieldingSide(s)])}:{}),
    ...(roll===null?{}:{requestedOutcome:outcome,model:'B23_HOME_STEAL_DEMO',
      successProbabilityDemo:DEMO_HOME_STEAL_SUCCESS_PROBABILITY,rollDemo:roll})});
  if(resolved.startsWith('CAUGHT_STEALING')){
    awardOut(s,'CAUGHT_STEALING',{retiredRunnerUid:before[from].playerUid});
  }else if(to==='home'){
    addRun(s,before[from]);afterPa(s);
  }else s.bases[to]=before[from];
}
/** Acciones transaccionales: el estado de entrada nunca cambia. */
export function applyMatchAction(state,action){
  assertValidMatch(state);
  if(!plain(action)||typeof action.type!=='string')fail('Acción inválida.');
  const opened=pendingRetouchAppealB2524(state);
  if(opened&&action.type!=='DECIDE_RETOUCH_APPEAL_B2524')
    fail('Resuelve primero la apelación pendiente.');
  const s=clone(state);
  if(action.type==='START_MATCH'){
    if(s.status!=='PRE_GAME')fail('Solo se puede iniciar un partido nuevo.');
    s.status='IN_PROGRESS';event(s,'MATCH_STARTED');beginHalf(s);
  } else if(action.type==='PAUSE_MATCH'){
    if(s.status!=='IN_PROGRESS')fail('Solo se puede pausar un partido en curso.');
    s.status='PAUSED';event(s,'MATCH_PAUSED');
  } else if(action.type==='RESUME_MATCH'){
    if(s.status!=='PAUSED')fail('Solo se puede reanudar un partido pausado.');
    s.status='IN_PROGRESS';event(s,'MATCH_RESUMED');
  } else if(action.type==='SET_PLAYER_AVAILABILITY_B2511'){
    if(!['PRE_GAME','IN_PROGRESS','PAUSED'].includes(s.status))fail('El partido no permite cambios de disponibilidad.');
    const side=action.side,uid=action.playerUid,reason=action.reason??null;
    const daily=s.scouting?.dailyRosterB2511;
    if(daily?.model!==DAILY_ROSTER_MODEL_B2511)fail('Este guardado no incluye roster diario experimental B2.5.11.');
    if(!['home','away'].includes(side)||!daily[side].includes(uid))fail('Jugador fuera del roster diario experimental.');
    if(reason!==null&&!AVAILABILITY_REASONS_B2511.includes(reason))fail('Motivo de bloqueo no permitido o no acreditado.');
    if(reason!==null&&s.scouting?.advancedSubB2517?.pending?.[side]?.some(q=>q.role==='C')&&
      availableBenchB2513(s,side).includes(uid)&&
      s.scouting.physicalProfiles?.[uid]?.position==='C'&&
      availableBenchB2513(s,side).filter(x=>x!==uid&&positionEligibilityB258(s.scouting.physicalProfiles[x].position,
        s.scouting.substitutionB2513.secondaryPositions[x]||[],'C').class!=='FORBIDDEN_CATCHER').length===0)
      fail('No se puede bloquear al último receptor habilitado mientras hay una cadena C pendiente.');
    const onField=s.activePitchers[side]===uid||s.teams[side].lineup.some(x=>x.playerUid===uid);
    if(onField)fail('No puedes bloquear a un jugador que está actualmente en el terreno.');
    if(reason===null)delete daily.blocked[side][uid];
    else daily.blocked[side][uid]=reason;
    event(s,'PLAYER_AVAILABILITY_CHANGED',{teamUid:s.teams[side].teamUid,playerUid:uid,reason,source:'MANAGER_LAB_ONLY'});
  } else if(action.type==='CHANGE_PITCHER'){
    if(s.status!=='IN_PROGRESS')fail('El partido no está en curso.');
    if(s.pendingContact)fail('Primero resuelve el batazo pendiente antes de sustituir al pitcher.');
    const side=fieldingSide(s),uid=action.pitcherUid;
    const threeBatterRule=pitcherChangeEligibilityB2512(s,side);
    if(!threeBatterRule.allowed)fail(`Regla de tres bateadores: faltan ${threeBatterRule.remaining} apariciones al plato completas para relevar, salvo final de media entrada o lesión incapacitante acreditada.`);
    if(typeof uid!=='string'||!/^[a-zA-Z0-9_-]{3,80}$/.test(uid)||uid===s.activePitchers[side])fail('Identificador de nuevo pitcher inválido.');
    if(Object.values(s.teams).some(t=>t.lineup.some(p=>p.playerUid===uid)))fail('El pitcher de prueba no puede utilizar un UID de bateador.');
    const used=[s.teams[side].pitcherUid,s.activePitchers[side==='home'?'away':'home'],...s.events.filter(e=>e.type==='PITCHER_CHANGED'&&e.teamUid===s.teams[side].teamUid).flatMap(e=>[e.previousPitcherUid,e.newPitcherUid])];
    if(used.includes(uid))fail('No se permite reingresar a un lanzador sustituido ni utilizar al pitcher rival.');
    if(s.scouting){
      const pool=s.scouting.bullpenB2511;
      if(!pool)fail('B2.5: relevistas reales no habilitados sin selección validada de atributos.');
      if(pool?.model!==BULLPEN_MODEL_B2511||!pool[side].includes(uid)||!s.scouting.pitchers?.[uid]||!s.scouting.physicalProfiles?.[uid])
        fail('Relevista sin identidad, equipo o atributos T-061 validados.');
      if(s.scouting.pitcherUseB2512?.model===ROLE_MODEL_B2512&&s.scouting.pitcherUseB2512.protectedRotation[side].includes(uid))
        fail('Abridor reservado para la rotación: no puede entrar desde el bullpen experimental.');
      if(s.scouting.dailyRosterB2511&&!rosterAvailabilityB2511(s,side,uid).available)
        fail('Relevista bloqueado por descanso del dirigente o fuera del roster diario.');
    }
    const before=s.activePitchers[side];s.activePitchers[side]=uid;
    const dh=s.scouting?.advancedSubB2517?.dh?.[side];
    if(dh?.active===false){
      const slot=dh.pitcherSlot;
      if(!int(slot,0,8)||s.teams[side].lineup[slot].playerUid!==before)fail('Turno del pitcher incoherente tras pérdida del DH.');
      const name=s.scouting.pitcherNames?.[uid]||uid;
      s.teams[side].lineup[slot]={playerUid:uid,name};
      s.scouting.batters[uid]={...PITCHER_BATTING_FALLBACK_B2517};
      event(s,'PITCHER_BATTING_ORDER_B2517',{teamUid:s.teams[side].teamUid,side,slot:slot+1,fromUid:before,toUid:uid,toName:name,
        note:'ATRIBUTOS_DE_BATEO_FICTICIOS_DE_LABORATORIO'});
    }
    if(s.scouting){
      const alignment=s.scouting.defensiveAlignments?.[side];
      if(alignment){alignment.roleToUid.P=uid;delete alignment.playerRoles[before];alignment.playerRoles[uid]='P';}
    }
    event(s,'PITCHER_CHANGED',{teamUid:s.teams[side].teamUid,previousPitcherUid:before,newPitcherUid:uid,countAtChange:clone(s.count),batterUid:activeBatter(s).playerUid,
      ...(action.careerDecision==='MANUAL'&&s.careerOffense?{careerDecision:'MANUAL'}:{}),
      ...(s.careerPitchingDecisions===CAREER_PITCHING_DECISIONS_B93
        ? {runnersOnEntry:Object.values(s.bases).filter(Boolean).length} : {}),
      ...(s.scouting?{model:BULLPEN_MODEL_B2511,decision:action.decision==='AUTOMATIC_B2511'?'AUTOMATIC_B2511':'MANUAL_B2511'}:{}),
      ...(threeBatterRule.enforced?{minimumBattersRule:PITCHER_RULES_B2512,battersFacedBeforeChange:threeBatterRule.faced,betweenInningsExemption:threeBatterRule.betweenInnings}:{})});
  } else if(action.type==='DOUBLE_SWITCH_B2518'){
    // DOBLE CAMBIO ATÓMICO: ambos sustitutos se validan ANTES de modificar el estado.
    // Solo equipos a la defensa sin DH; no modifica la normativa de los guardados anteriores.
    const plan=planDoubleSwitchB2518(s,action);
    const {side,oldPitcher,oldFielder,role,pitcherSlot,fieldSlot,newPitcher,newFielder,
      newPitcherName,newFielderName,eligibility}=plan;
    const team=s.teams[side],alignment=s.scouting.defensiveAlignments[side];
    // El relevista toma el slot ofensivo del antiguo defensor; el defensor entrante
    // ocupa el viejo slot del pitcher. En el campo cada uno cubre su puesto correcto.
    team.lineup[pitcherSlot]={playerUid:newFielder,name:newFielderName};
    team.lineup[fieldSlot]={playerUid:newPitcher,name:newPitcherName};
    const former=alignment.assignments.find(x=>x.role===role);
    const next=defensiveAssignmentB2513(s,side,newFielder,role);
    alignment.assignments[alignment.assignments.indexOf(former)]=next;
    alignment.roleToUid[role]=newFielder;
    delete alignment.playerRoles[oldFielder];alignment.playerRoles[newFielder]=role;
    alignment.roleToUid.P=newPitcher;
    delete alignment.playerRoles[oldPitcher];alignment.playerRoles[newPitcher]='P';
    refreshAlignmentB2513(alignment);
    s.activePitchers[side]=newPitcher;
    s.scouting.advancedSubB2517.dh[side].pitcherSlot=fieldSlot;
    s.scouting.batters[newPitcher]={...PITCHER_BATTING_FALLBACK_B2517};
    // Dos entradas separadas y ordenadas para preservar el box score original
    // (Sale / Entra), más un evento agregado de auditoría.
    event(s,'PLAYER_SUBSTITUTED_B2513',{teamUid:team.teamUid,side,kind:'DEFENSE',
      slot:pitcherSlot+1,fromUid:oldPitcher,toUid:newFielder,toName:newFielderName,
      role,newEligibility:next.eligibility,positionPenalty:next.penalty,armIntact:true,
      chain:'DOUBLE_SWITCH_B2518',countPreserved:clone(s.count)});
    event(s,'PITCHER_BATTING_ORDER_B2517',{teamUid:team.teamUid,side,
      slot:fieldSlot+1,fromUid:oldFielder,toUid:newPitcher,toName:newPitcherName,
      note:'DOBLE_CAMBIO_B2518_PITCHER_BATEO_FICTICIO_LAB'});
    event(s,'PITCHER_CHANGED',{teamUid:team.teamUid,previousPitcherUid:oldPitcher,newPitcherUid:newPitcher,
      countAtChange:clone(s.count),batterUid:activeBatter(s).playerUid,
      model:BULLPEN_MODEL_B2511,decision:'MANUAL_B2518',
      ...(eligibility.enforced?{minimumBattersRule:PITCHER_RULES_B2512,battersFacedBeforeChange:eligibility.faced,
        betweenInningsExemption:eligibility.betweenInnings}:{}),doubleSwitch:true});
    event(s,'DOUBLE_SWITCH_COMPLETED_B2518',{teamUid:team.teamUid,side,
      oldPitcherUid:oldPitcher,newPitcherUid:newPitcher,oldFielderUid:oldFielder,
      newFielderUid:newFielder,oldPitcherSlot:pitcherSlot+1,newPitcherSlot:fieldSlot+1,
      newFielderSlot:pitcherSlot+1,fieldRole:role,armIntact:true,dhLostPermanent:true});
  } else if(action.type==='SET_MANAGER_AI_B2514'){
    if(!['PRE_GAME','IN_PROGRESS','PAUSED'].includes(s.status))fail('El partido no permite cambiar la dirección automática.');
    const ai=s.scouting?.managerAIB2514;
    if(ai?.model!==MANAGER_AI_MODEL_B2514)fail('Este partido no tiene la dirección experimental B2.5.14.');
    if(!['home','away'].includes(action.side)||typeof action.enabled!=='boolean')fail('Control de dirigente inválido.');
    ai.enabled[action.side]=action.enabled;
    event(s,'MANAGER_AI_CONTROL_B2514',{side:action.side,enabled:action.enabled,simulationOnly:true});
  } else if(action.type==='SUBSTITUTE_PLAYER_B2513'){
    if(s.status!=='IN_PROGRESS'||s.pendingContact)fail('Solo se permiten sustituciones durante juego activo y sin contacto pendiente.');
    if(s.scouting?.substitutionB2513?.model!==SUBSTITUTION_MODEL_B2513)fail('Este guardado no incluye las sustituciones T-061 B2.5.13.');
    const kind=action.kind,side=kind==='DEFENSE'?fieldingSide(s):battingSide(s);
    if(!['PH','PR','DEFENSE'].includes(kind))fail('Tipo de sustitución no reconocido.');
    const uid=action.playerUid;
    if(!availableBenchB2513(s,side).includes(uid))fail('Suplente no elegible: fuera del roster, reservado, titular o ya participó.');
    const name=s.scouting.substitutionB2513.names?.[uid]||s.scouting.benchNamesB2513?.[uid];
    // La identidad legible se conserva en la instantánea de la exhibición.
    if(typeof name!=='string'||!name.trim())fail('Sustituto sin nombre validado en el roster de laboratorio.');
    let slot,base=null,old,role;
    if(kind==='PH'){
      slot=s.battingOrderIndex[side];old=s.teams[side].lineup[slot];
    }else if(kind==='PR'){
      base=action.base;
      if(!['first','second','third'].includes(base)||!s.bases[base])fail('No existe corredor en esa base.');
      const oldUid=s.bases[base].playerUid;
      slot=s.teams[side].lineup.findIndex(p=>p.playerUid===oldUid);
      if(slot<0)fail('El corredor no pertenece a la alineación actual.');
      old=s.teams[side].lineup[slot];
    }else{
      role=action.role;
      if(!FIELD_ROLES.includes(role)||role==='DH')fail('Selecciona un puesto defensivo válido distinto de DH.');
      const oldUid=s.scouting.defensiveAlignments?.[side]?.roleToUid?.[role];
      slot=s.teams[side].lineup.findIndex(p=>p.playerUid===oldUid);
      if(slot<0)fail('No puede sustituirse a P por el sistema de cambios defensivos.');
      old=s.teams[side].lineup[slot];
    }
    const advanced=s.scouting.advancedSubB2517;
    const advancedOn=advanced?.model===ADVANCED_SUB_MODEL_B2517;
    const inheritedRole=kind==='DEFENSE'?role:s.scouting.defensiveAlignments[side].playerRoles[old.playerUid];
    if(advancedOn&&['PH','PR'].includes(kind)&&inheritedRole==='DH'&&
      !canRemoveStartingDHB2517(s,side)&&old.playerUid===advanced.dh[side].starterUid)
      fail('Regla DH: el designado titular debe completar una aparición al plato, salvo cambio del pitcher rival.');
    if(advancedOn&&['PH','PR'].includes(kind)&&!canPinchForRoleB2517(s,side,uid,inheritedRole))
      fail('Emergente no elegible: el pitcher no puede ser sustituido por este sistema, y catcher requiere otro receptor C habilitado.');
    if(advancedOn&&advanced.pending[side].some(q=>q.role==='C')&&
      inheritedRole!=='C'&&['PH','PR'].includes(kind)&&
      positionEligibilityB258(s.scouting.physicalProfiles[uid].position,s.scouting.substitutionB2513.secondaryPositions[uid]||[],'C').class!=='FORBIDDEN_CATCHER'&&
      availableBenchB2513(s,side).filter(x=>x!==uid&&positionEligibilityB258(s.scouting.physicalProfiles[x].position,
        s.scouting.substitutionB2513.secondaryPositions[x]||[],'C').class!=='FORBIDDEN_CATCHER').length===0)
      fail('Debe reservarse el último catcher C del banco para la cobertura encadenada.');
    s.teams[side].lineup[slot]={playerUid:uid,name};
    // Si el suplente hereda C sin experiencia, el cambio entero se rechaza;
    // el DH permanece DH, pues perderlo requeriría modelar al pitcher en el orden.
    let change;
    if(advancedOn&&['PH','PR'].includes(kind)){
      const previous=s.scouting.defensiveAlignments[side].assignments.find(x=>x.uid===old.playerUid);
      stagePinchB2517(s,side,old.playerUid,uid,inheritedRole);
      const next=s.scouting.defensiveAlignments[side].assignments.find(x=>x.uid===uid);
      change={fromRole:previous.role,assignment:next};
    }else change=replaceAlignmentPlayerB2513(s,side,old.playerUid,uid);
    if(kind==='PR')s.bases[base].playerUid=uid; // mantener pitcher responsable y origen de carrera
    event(s,'PLAYER_SUBSTITUTED_B2513',{teamUid:s.teams[side].teamUid,side,kind,slot:slot+1,
      fromUid:old.playerUid,toUid:uid,toName:name,role:change.fromRole,
      ...(base?{base,preservedRunnerResponsibility:true}:{}),countPreserved:clone(s.count),
      newEligibility:change.assignment.eligibility,positionPenalty:change.assignment.penalty,armIntact:true,
      ...(advancedOn&&advanced.pending[side].some(x=>x.uid===uid)?{chainPending:true}:{}),
      ...(['AUTOMATIC_B2514','MANUAL_ADVICE_B2514'].includes(action.decision)?{decision:action.decision,strategicReason:typeof action.strategicReason==='string'?action.strategicReason.slice(0,200):'ESTRATEGIA_PROVISIONAL'}:{}),
      ...(kind==='DEFENSE'&&s.events.some(e=>e.type==='PLAYER_SUBSTITUTED_B2513'&&e.toUid===old.playerUid&&['PH','PR'].includes(e.kind))?
        {chain:'PH_PR_TO_DEFENSE_B2514'}:{})});
  } else if(action.type==='COMPLETE_DEFENSIVE_CHAIN_B2517'){
    if(s.status!=='IN_PROGRESS'||s.pendingContact||s.scouting?.advancedSubB2517?.model!==ADVANCED_SUB_MODEL_B2517)
      fail('Esta exhibición no admite cubrir la sustitución en este momento.');
    const side=battingSide(s),role=action.role,uid=action.playerUid;
    const pending=s.scouting.advancedSubB2517.pending[side].find(x=>x.role===role);
    if(!pending)fail('No hay sustitución encadenada pendiente en este puesto.');
    if(activeBatter(s).playerUid===pending.uid)fail('El emergente debe terminar su turno antes de ser sustituido.');
    const {original}=coverPendingB2517(s,side,role,uid);
    event(s,'PLAYER_SUBSTITUTED_B2513',{teamUid:s.teams[side].teamUid,side,kind:'DEFENSE',
      slot:pending.slot,fromUid:original.playerUid,toUid:uid,toName:s.teams[side].lineup[pending.slot-1].name,role,
      newEligibility:s.scouting.defensiveAlignments[side].assignments.find(x=>x.uid===uid).eligibility,
      positionPenalty:s.scouting.defensiveAlignments[side].assignments.find(x=>x.uid===uid).penalty,
      armIntact:true,chain:'MANUAL_COVER_B2517',countPreserved:clone(s.count)});
  } else if(action.type==='DH_MOVES_TO_FIELD_B2517'){
    if(s.status!=='IN_PROGRESS'||s.pendingContact||s.scouting?.advancedSubB2517?.model!==ADVANCED_SUB_MODEL_B2517)
      fail('El cambio avanzado del DH solo está disponible en la nueva exhibición activa.');
    const side=fieldingSide(s),dh=s.scouting.advancedSubB2517.dh[side],role=action.role;
    if(!dh.active)fail('Este equipo ya perdió su bateador designado; no puede recuperarlo.');
    if(!canRemoveStartingDHB2517(s,side))fail('Regla DH: el designado titular debe completar una aparición al plato, salvo relevo del pitcher rival.');
    if(!FIELD_ROLES.includes(role)||role==='DH')fail('Para esta transición experimental elige un puesto defensivo distinto de DH.');
    const alignment=s.scouting.defensiveAlignments[side];
    const dhUid=alignment.roleToUid.DH,oldUid=alignment.roleToUid[role];
    const slot=s.teams[side].lineup.findIndex(x=>x.playerUid===oldUid);
    if(slot<0)fail('Puesto sin bateador actual para sustituir.');
    const eligibility=positionEligibilityB258(s.scouting.physicalProfiles[dhUid].position,
      s.scouting.substitutionB2513.secondaryPositions[dhUid]||[],role);
    if(eligibility.class==='FORBIDDEN_CATCHER')fail('El DH no tiene experiencia C registrada.');
    const pitcherUid=s.activePitchers[side],pitcherName=s.scouting.pitcherNames?.[pitcherUid]||pitcherUid;
    s.teams[side].lineup[slot]={playerUid:pitcherUid,name:pitcherName};
    s.scouting.batters[pitcherUid]={...PITCHER_BATTING_FALLBACK_B2517};
    const old=alignment.assignments.find(x=>x.role===role);
    const newRec={uid:dhUid,name:s.teams[side].lineup.find(x=>x.playerUid===dhUid).name,role,
      listedPosition:s.scouting.physicalProfiles[dhUid].position,
      secondaryPositions:[...(s.scouting.substitutionB2513.secondaryPositions[dhUid]||[])],
      eligibility:eligibility.class,sourceClass:eligibility.source,penalty:eligibility.penalty,
      provisional:['EMERGENCY','SECONDARY_UNVERIFIED'].includes(eligibility.class)};
    alignment.assignments[alignment.assignments.indexOf(old)]=newRec;
    alignment.assignments=alignment.assignments.filter(x=>x.role!=='DH');
    alignment.roleToUid[role]=dhUid;delete alignment.roleToUid.DH;
    delete alignment.playerRoles[oldUid];alignment.playerRoles[dhUid]=role;
    // La posición P ya está ocupada por el pitcher activo, ahora también bateador.
    const count=(a,predicate)=>a.filter(predicate).length;
    alignment.numberOutOfPosition=count(alignment.assignments,x=>x.eligibility==='EMERGENCY');
    alignment.numberSecondaries=count(alignment.assignments,x=>x.eligibility==='SECONDARY_UNVERIFIED');
    dh.active=false;dh.pitcherSlot=slot;
    event(s,'DH_FIELD_TRANSITION_B2517',{teamUid:s.teams[side].teamUid,side,slot:slot+1,
      fromUid:oldUid,toUid:pitcherUid,toName:pitcherName,dhUid,role,
      armIntact:true,dhLostPermanent:true,battingProfile:'SYNTHETIC_NOT_OBSERVED'});
  } else if(action.type==='SWAP_DEFENSIVE_POSITIONS_B2513'){
    if(s.status!=='IN_PROGRESS'||s.pendingContact)fail('La defensa solo se modifica durante juego activo sin contacto pendiente.');
    if(s.scouting?.substitutionB2513?.model!==SUBSTITUTION_MODEL_B2513)fail('Este guardado no permite cambios de posición B2.5.13.');
    const side=fieldingSide(s);
    const outcome=swapDefensivePositionsB2513(s,side,action.roleA,action.roleB);
    event(s,'DEFENSIVE_POSITIONS_SWAPPED_B2513',{teamUid:s.teams[side].teamUid,side,...outcome,armIntact:true});
  } else if(action.type==='CAREER_DEFENSIVE_SWAP'){
    if(!s.careerOffense||s.scouting||s.status!=='IN_PROGRESS'||s.pendingContact)fail('El cambio defensivo requiere un partido de carrera en curso.');
    const side=['away','home'].find(sd=>s.teams[sd].teamUid===action.teamUid)??fieldingSide(s);
    const team=s.teams[side];
    const {roleA,roleB}=action;
    if(!FIELD_ROLES.includes(roleA)||!FIELD_ROLES.includes(roleB)||roleA===roleB)fail('Posiciones defensivas inválidas para permutar.');
    const idxA=team.lineup.findIndex(p=>p.position===roleA);
    const idxB=team.lineup.findIndex(p=>p.position===roleB);
    if(idxA<0||idxB<0)fail('No se encontraron ambos puestos en el lineup activo.');
    const playerA=team.lineup[idxA],playerB=team.lineup[idxB];
    team.lineup[idxA]={...playerA,position:roleB};
    team.lineup[idxB]={...playerB,position:roleA};
    event(s,'CAREER_DEFENSIVE_SWAPPED',{
      side,teamUid:team.teamUid,
      slotA:idxA+1,slotB:idxB+1,
      playerAUid:playerA.playerUid,playerAName:playerA.name,fromRoleA:roleA,toRoleA:roleB,
      playerBUid:playerB.playerUid,playerBName:playerB.name,fromRoleB:roleB,toRoleB:roleA
    });
  } else if(action.type==='CAREER_SUBSTITUTE'){
    if(!s.careerOffense||s.scouting||s.status!=='IN_PROGRESS'||s.pendingContact)fail('El cambio requiere un partido de carrera en curso.');
    const {kind,playerUid,base,role}=action;
    if(!['PH','PR','DEFENSE'].includes(kind))fail('Tipo de cambio inválido.');
    const bench=s.careerBench??action.bench;
    const side=kind==='DEFENSE'
      ?(['away','home'].find(sd=>s.teams[sd].teamUid===bench?.teamUid)??fieldingSide(s))
      :battingSide(s);
    const team=s.teams[side];
    const incoming=bench?.players?.find(player=>player.playerUid===playerUid);
    const used=[...team.initialLineup.map(player=>player.playerUid),
      ...s.events.filter(event=>event.type==='CAREER_PLAYER_SUBSTITUTED').map(event=>event.toUid)];
    if(bench?.teamUid!==team.teamUid||!incoming||used.includes(playerUid))fail('Ese suplente no está disponible.');
    const slot=kind==='PH'?s.battingOrderIndex[side]:kind==='PR'
      ?team.lineup.findIndex(player=>player.playerUid===s.bases[base]?.playerUid)
      :team.lineup.findIndex(player=>player.position===role);
    const old=team.lineup[slot];
    if(!old||!incoming.positions.includes(old.position)||(kind!=='DEFENSE'&&!canReplaceCareerStarter(s,side,slot)))
      fail('El cambio debe mantener un jugador elegible en el puesto.');
    if(kind==='PH'&&Object.values(s.bases).some(runner=>runner?.playerUid===old.playerUid))
      fail('El jugador ya está en base.');
    s.careerBench=clone(bench);
    team.lineup[slot]={...old,playerUid,name:incoming.name};
    if(kind==='PR')s.bases[base].playerUid=playerUid;
    event(s,'CAREER_PLAYER_SUBSTITUTED',{side,kind,teamUid:team.teamUid,slot:slot+1,
      fromUid:old.playerUid,toUid:playerUid,toName:incoming.name,position:old.position,
      ...(kind==='PR'?{base}:{}),countPreserved:clone(s.count)});
  } else if(action.type==='SUBSTITUTE_BATTER'){
    if(s.scouting)fail('B2.5: emergentes reales no habilitados sin selección validada de atributos.');
    if(s.status!=='IN_PROGRESS')fail('El partido no está en curso.');
    if(s.pendingContact)fail('Primero resuelve el batazo pendiente antes de sustituir al bateador.');
    const side=battingSide(s),slot=s.battingOrderIndex[side];const old=s.teams[side].lineup[slot];
    const uid=action.playerUid,name=action.name;
    if(typeof uid!=='string'||!/^[a-zA-Z0-9_-]{3,80}$/.test(uid)||typeof name!=='string'||!name.trim()||name.length>90)fail('Sustituto de bateo inválido.');
    const previous=[...Object.values(s.teams).flatMap(t=>t.initialLineup.map(p=>p.playerUid)),...Object.values(s.teams).flatMap(t=>t.lineup.map(p=>p.playerUid)),...s.events.filter(e=>e.type==='BATTER_SUBSTITUTED').flatMap(e=>[e.fromUid,e.toUid])];
    if(previous.includes(uid)||Object.values(s.activePitchers).includes(uid))fail('El sustituto ya participó o su UID está ocupado. No se permite reingresar.');
    s.teams[side].lineup[slot]={playerUid:uid,name:name.trim()};
    event(s,'BATTER_SUBSTITUTED',{teamUid:s.teams[side].teamUid,slot:slot+1,fromUid:old.playerUid,toUid:uid,countPreserved:clone(s.count)});
  } else if(action.type==='SET_DEFENSIVE_FORMATION'){
    if(!['PRE_GAME','IN_PROGRESS'].includes(s.status)||s.pendingContact)fail('La formación defensiva solo puede ajustarse antes o durante el juego sin contacto pendiente.');
    if(!isValidDefensiveFormation(action.formation))fail('Formación defensiva inválida.');
    const unit=action.unit??'both';
    if(!['infield','outfield','both'].includes(unit))fail('Unidad defensiva inválida (infield, outfield o both).');
    const currentSetup=normalizeFormationSetup(s.defensiveFormation);
    s.defensiveFormation={
      infield:unit!=='outfield'?action.formation:currentSetup.infield,
      outfield:unit!=='infield'?action.formation:currentSetup.outfield
    };
  } else if(action.type==='CAREER_INTENTIONAL_WALK'){
    if(!s.careerOffense||s.scouting||s.status!=='IN_PROGRESS'||!canIssueCareerIntentionalWalk(s))
      fail('La base intencional requiere un turno en juego sin contacto pendiente.');
    const side=fieldingSide(s);
    event(s,'CAREER_INTENTIONAL_WALK',{teamUid:s.teams[side].teamUid,pitcherUid:s.activePitchers[side],batterUid:activeBatter(s).playerUid,
      countAtOrder:clone(s.count),forcedRun:Object.values(s.bases).every(Boolean)});
    forcedAdvance(s,'WALK');
  } else if(action.type==='CAREER_MOUND_VISIT'){
    if(!s.careerOffense||s.scouting||!canVisitCareerPitcher(s))
      fail('Límite de visitas agotado: máximo 1 visita al montículo sin cambio por partido (una vez por lanzador). Cualquier nueva subida obliga a cambiar de lanzador.');
    const side=fieldingSide(s);
    event(s,'CAREER_MOUND_VISIT',{teamUid:s.teams[side].teamUid,pitcherUid:s.activePitchers[side]});
  } else if(action.type==='APPLY_RAIN_DELAY'){
    if(s.status!=='IN_PROGRESS')fail('El retraso por lluvia requiere un partido en curso.');
    const minutes=int(action.minutes,5,180)?action.minutes:35;
    s.rainDelayCooling={
      [s.activePitchers.home]:{...RAIN_COOLING_MODIFIER},
      [s.activePitchers.away]:{...RAIN_COOLING_MODIFIER}
    };
    event(s,'RAIN_DELAY',{minutes,cooledPitchers:{home:s.activePitchers.home,away:s.activePitchers.away}});
  } else if(action.type==='CALL_RAIN_OFFICIAL'){
    if(s.status!=='IN_PROGRESS')fail('El partido debe estar en curso para declararse juego legal oficial.');
    if(!isOfficialRainGame(s))fail('No se han completado las entradas mínimas sin empate para declarar juego oficial por lluvia.');
    finishGame(s,'RAIN_OFFICIAL_GAME');
  } else if(action.type==='SUSPEND_FOR_RAIN'){
    if(s.status!=='IN_PROGRESS')fail('Solo un partido en curso puede suspenderse por lluvia.');
    if(isOfficialRainGame(s))fail('El partido ya alcanzó estatus de juego legal oficial; debe cerrarse con marcador definitivo.');
    s.rules.regulationInnings=9;
    s.suspendedRain={
      originalDate:action.date??null,
      inning:s.inning,
      half:s.half,
      outs:s.outs,
      count:clone(s.count),
      score:clone(s.score),
      bases:clone(s.bases)
    };
    event(s,'GAME_SUSPENDED_RAIN',s.suspendedRain);
    s.status='PAUSED';
  } else if(action.type==='RESUME_SUSPENDED_GAME'){
    if(s.status!=='PAUSED'||!s.suspendedRain)fail('No hay un juego suspendido por lluvia para reanudar.');
    s.rules.regulationInnings=9;
    s.status='IN_PROGRESS';
    event(s,'GAME_RESUMED_RAIN',{resumedDate:action.resumedDate??null});
  } else if(action.type==='RESOLVE_PITCH'||action.type==='SIMULATE_PITCH'){
    if(s.status!=='IN_PROGRESS')fail('El partido no está en curso.');
    if(s.pendingContact)fail('Hay un batazo pendiente de resolver; no se admite otro lanzamiento.');
    const isSimulated=action.type==='SIMULATE_PITCH';
    const before=clone(s.count),b=activeBatter(s),pitcherUid=s.activePitchers[fieldingSide(s)];
    const repertoire=repertoirePilotForOffense(s.careerOffense);
    const {careerCall,careerDefense}=action,half=s.half;
    const bunt=CAREER_BUNT_CALLS.includes(careerCall);
    const availableCall=careerCall==='TAKE'||(bunt?canCallCareerBunt(s,careerCall):careerCall==='HIT_AND_RUN'&&canCallHitAndRun(s));
    if(careerCall!==undefined&&(!isSimulated||!s.careerOffense||s.scouting
      ||!availableCall))
      fail('Esa orden al bate no está disponible en esta situación.');
    if(careerDefense!==undefined&&(careerDefense!=='PITCH_AROUND'||!isSimulated||!s.careerOffense||s.scouting))
      fail('Esa orden de pitcheo no está disponible.');
    const moundVisit=!!s.careerOffense&&careerMoundVisitActive(s.events,pitcherUid);
    const basePitchProfile=s.careerOffense===OFFICIAL_ATTRIBUTE_MODEL||repertoire?officialPitchProfile(b.playerUid,pitcherUid,s.careerDynamicRatings)
      :s.careerOffense===EXPANDED_ATTRIBUTE_MODEL?expandedPitchProfile(b.playerUid,pitcherUid,pitcherUid===s.teams[fieldingSide(s)].pitcherUid)
      :s.careerOffense===CAREER_ATTRIBUTE_MODEL?calibratedPitchProfile(b.playerUid,pitcherUid===s.teams[fieldingSide(s)].pitcherUid?null:pitcherUid)
      :s.careerOffense===CAREER_OFFENSE_MODEL?CAREER_PITCH_PROFILE:null;
    let pitchProfile=basePitchProfile;
    const mgrBoosts=s.careerManagerBoosts;
    const ownBatting=Boolean(mgrBoosts&&s.teams[battingSide(s)]?.teamUid===mgrBoosts.teamUid);
    const ownFielding=Boolean(mgrBoosts&&s.teams[fieldingSide(s)]?.teamUid===mgrBoosts.teamUid);
    if(pitchProfile&&s.careerOffense){
      const basePlatoon=platoonAdjustment(b.playerUid,pitcherUid);
      const platoonMult=(mgrBoosts?.platoonMultiplier>1&&((basePlatoon.advantage==='BATTER'&&ownBatting)||(basePlatoon.advantage==='PITCHER'&&ownFielding)))
        ?mgrBoosts.platoonMultiplier:1;
      pitchProfile={
        ...pitchProfile,
        whiffBase:(pitchProfile.whiffBase??0.19)+basePlatoon.whiffShift*platoonMult,
        zoneAdjustment:(pitchProfile.zoneAdjustment??-0.115)+basePlatoon.zoneShift*platoonMult
      };
    }
    if(basePitchProfile&&s.careerMorale){
      const clutch=isClutchSituation(s);
      const batterShift=moralePerformanceShift(s.careerMorale[b.playerUid],clutch);
      const pitcherShift=moralePerformanceShift(s.careerMorale[pitcherUid],clutch);
      if(batterShift!==0||pitcherShift!==0){
        pitchProfile={
          ...basePitchProfile,
          whiffBase:(basePitchProfile.whiffBase??0.19)-batterShift,
          zoneAdjustment:(basePitchProfile.zoneAdjustment??-0.115)+pitcherShift
        };
      }
    }
    if(pitchProfile&&mgrBoosts?.rookieClutchShift>0&&isClutchSituation(s)){
      const rookieSet=new Set(mgrBoosts.rookieUids??[]);
      const batRookie=ownBatting&&rookieSet.has(b.playerUid)?mgrBoosts.rookieClutchShift:0;
      const pitRookie=ownFielding&&rookieSet.has(pitcherUid)?mgrBoosts.rookieClutchShift:0;
      if(batRookie||pitRookie){
        pitchProfile={
          ...pitchProfile,
          whiffBase:(pitchProfile.whiffBase??0.19)-batRookie,
          zoneAdjustment:(pitchProfile.zoneAdjustment??-0.115)+pitRookie
        };
      }
    }
    if(pitchProfile&&s.careerTactics&&s.teams[fieldingSide(s)]?.teamUid===s.careerTactics.teamUid){
      const tacticInst=s.careerTactics.instructions?.[b.playerUid];
      const tactic=tacticInst?TACTICAL_INSTRUCTION_CATALOG[tacticInst.type]:null;
      if(tactic){
        pitchProfile={
          ...pitchProfile,
          whiffBase:(pitchProfile.whiffBase??0.19)+(tactic.whiffShift??0),
          zoneAdjustment:(pitchProfile.zoneAdjustment??-0.115)+(tactic.zoneShift??0)
        };
      }
    }
    const rainCooling=s.rainDelayCooling?.[pitcherUid]??null;
    if(pitchProfile&&rainCooling){
      pitchProfile={
        ...pitchProfile,
        whiffBase:(pitchProfile.whiffBase??0.19)+(rainCooling.whiffShift??0),
        zoneAdjustment:(pitchProfile.zoneAdjustment??-0.115)+(rainCooling.zoneShift??0)
      };
    }
    if(pitchProfile&&s.careerBoxOffice?.hostileCrowdActive&&fieldingSide(s)==='away'&&pitcherUid!==s.teams.away.pitcherUid){
      pitchProfile={
        ...pitchProfile,
        zoneAdjustment:(pitchProfile.zoneAdjustment??-0.115)+(s.careerBoxOffice.visitorRelieverZoneShift??-0.032)
      };
    }
    const moundVisitMultiplier=(ownFielding&&mgrBoosts?.moundVisitControlMultiplier>1)?mgrBoosts.moundVisitControlMultiplier:1;
    const homeUmpire=s.umpireCrew?.Home??null;
    const batterHandInfo=homeUmpire?playerHandedness(b.playerUid):null;
    const pitcherHandInfo=homeUmpire?playerHandedness(pitcherUid):null;
    const oppositeHanded=Boolean(batterHandInfo&&pitcherHandInfo&&batterHandInfo.bateo!=='A'&&batterHandInfo.bateo!==pitcherHandInfo.lanzamiento);
    const umpireEffect=homeUmpire
      ?umpireZoneAdjustment(homeUmpire,{
        target:careerDefense?pitchAroundTarget(before):(action.target??'EDGE'),
        count:before,
        pitchType:action.pitchType??'FOUR_SEAM',
        oppositeHanded
      })
      :null;
    const simulation=isSimulated?(s.scouting?.mode==='T061_EXPERIMENTAL_ONLY'
      ?simulateScoutingPitch({rngState:s.rngState,count:before,
        pitcher:s.scouting.pitchers[pitcherUid],batter:s.scouting.batters[b.playerUid],observedPitchReference:s.scouting.pitchReferences?.[pitcherUid]??null,
        pitchType:action.pitchType,target:action.target,approach:action.approach})
      :simulateDemoPitch({rngState:s.rngState,count:before,pitchingSide:fieldingSide(s),battingSide:battingSide(s),pitchType:action.pitchType,
        target:careerDefense?pitchAroundTarget(before):action.target,approach:action.approach,
        pilotPitches:repertoire?.sample[pitcherUid]?.pitches,pilotSource:repertoire?.source,
        pilotCountWeights:repertoire?.countWeights,
        careerCall,moundVisit,moundVisitMultiplier,
        warmupEffect:action.warmupEffect??null,
        rainCoolingEffect:rainCooling,
        umpireEffect,
        profile:pitchProfile})):null;
    const rawOutcome=isSimulated?simulation.outcome:action.outcome;
    if(!isSimulated&&!PITCH_OUTCOMES.includes(rawOutcome)&&!(rawOutcome==='FAIR_CONTACT'&&action.demoForcedContact===true))fail('Resultado de lanzamiento inválido.');
    if(isSimulated)s.rngState=simulation.rngState;
    s.pitchCounts[fieldingSide(s)]++;
    const sequence=s.nextSequence;

    let outcome=rawOutcome;
    let absChallengeMeta=null;
    let absEventData=null;
    if(isSimulated&&s.careerOffense&&homeUmpire&&s.absChallenges&&['CALLED_STRIKE','BALL'].includes(rawOutcome)){
      const challenger=challengerInfoForPitch(s,rawOutcome);
      const remainingBefore=s.absChallenges[challenger.challengerSide]??0;
      const isUserTeam=Boolean(s.careerUserTeamUid&&s.teams[challenger.challengerSide]?.teamUid===s.careerUserTeamUid);
      const absZoneReadBonus=isUserTeam?(mgrBoosts?.absZoneReadBonus??0):0;
      const absEval=evaluateBorderlinePitch(simulation.pitch,rawOutcome,homeUmpire,{absZoneReadBonus});
      const baseVision=effectivePlayerRating(s.careerDynamicRatings,challenger.challengerUid,'DIS')??50;
      const catcherRec=challenger.challengerRole==='CATCHER'
        ?(effectivePlayerRating(s.careerDynamicRatings,challenger.challengerUid,'BLK')??effectivePlayerRating(s.careerDynamicRatings,challenger.challengerUid,'FLD')??baseVision)
        :baseVision;
      const playerVision=challenger.challengerRole==='CATCHER'
        ?Math.round(baseVision*0.65+catcherRec*0.35)
        :baseVision;
      const manualReq=action.absChallengeRequest;
      const manualTriggered=Boolean(manualReq&&manualReq.side===challenger.challengerSide&&remainingBefore>0&&absEval.borderline);
      const autoTriggered=!manualReq&&!action.skipAutoAbs&&shouldAutoTriggerAbs(absEval,{
        count:before,
        isUserTeam,
        remainingChallenges:remainingBefore,
        absZoneReadBonus,
        playerVision,
        rolls:simulation.pitch?.rolls
      });
      if(manualTriggered||autoTriggered){
        outcome=absEval.finalOutcome;
        const remainingAfter=absEval.overturned?remainingBefore:Math.max(0,remainingBefore-1);
        s.absChallenges[challenger.challengerSide]=remainingAfter;
        absChallengeMeta={
          triggered:true,
          manual:manualTriggered,
          calledOutcome:rawOutcome,
          finalOutcome:outcome,
          overturned:absEval.overturned,
          challengerSide:challenger.challengerSide,
          challengerRole:challenger.challengerRole,
          challengerName:challenger.challengerName,
          remainingAfter
        };
        absEventData={
          pitchSequence:sequence,
          batterUid:b.playerUid,
          pitcherUid,
          countBefore:before,
          calledOutcome:rawOutcome,
          finalOutcome:outcome,
          overturned:absEval.overturned,
          trueZone:absEval.trueZone,
          laserPoint:absEval.laserPoint,
          marginMm:absEval.marginMm,
          marginLabel:absEval.marginLabel,
          challengerSide:challenger.challengerSide,
          challengerRole:challenger.challengerRole,
          challengerUid:challenger.challengerUid,
          challengerName:challenger.challengerName,
          umpireId:homeUmpire.id,
          umpireName:homeUmpire.name,
          umpireTendency:homeUmpire.tendencyLabel,
          remainingBefore,
          remainingAfter,
          manual:manualTriggered
        };
      }
    }

    event(s,'PITCH_RESOLVED',{batterUid:b.playerUid,pitcherUid,outcome,countBefore:before,
      ...(absChallengeMeta?{calledOutcome:rawOutcome,absChallenge:absChallengeMeta}:{}),
      ...(careerCall?{careerCall}:{}),
      ...(careerDefense?{careerDefense}:{}),
      ...(isSimulated?{model:s.scouting?'B25_T061_EXPERIMENTAL':s.careerOffense??'B22_DEMO',pitch:simulation.pitch}:{model:'B21_SCRIPTED',...(action.demoForcedContact===true&&outcome==='FAIR_CONTACT'?{demoForcedContact:true,nonPredictive:true}:{})})});
    if(absEventData){
      event(s,'ABS_CHALLENGE_RESOLVED',absEventData);
    }
    if(outcome==='FAIR_CONTACT'){
      // B2.2 decide el contacto. B2.3 aún no resuelve trayectorias, fildeo ni avances.
      // La jugada debe completarse explícitamente en el laboratorio sin contabilizar otro lanzamiento.
      s.pendingContact={pitchSequence:sequence,batterUid:b.playerUid,pitcherUid};
      event(s,'CONTACT_PENDING',{pitchSequence:sequence,batterUid:b.playerUid,pitcherUid});
    }else if(outcome==='BALL'){
      if(s.count.balls===3)forcedAdvance(s,'WALK');
      else{
        s.count.balls++;
        if(isSimulated&&s.careerOffense&&(s.bases.first||s.bases.second||s.bases.third)){
          const wpRoll=simulation?.pitch?.rolls?.[5];
          if(Number.isFinite(wpRoll)){
            const ctl=effectivePlayerRating(s.careerDynamicRatings,pitcherUid,'CTL')??effectivePlayerRating(s.careerDynamicRatings,pitcherUid,'BB9')??50;
            const isStarter=pitcherUid===s.teams[fieldingSide(s)].pitcherUid;
            const pitcherPitches=s.events.filter(ev=>ev.type==='PITCH_RESOLVED'&&ev.pitcherUid===pitcherUid).length;
            const fatigueThreshold=isStarter?85:28;
            const fatigueBoost=pitcherPitches>fatigueThreshold?Math.min(0.014,(pitcherPitches-fatigueThreshold)*0.0007):0;
            const catcherUid=careerCatcherUid(s.teams[fieldingSide(s)]);
            const blk=catcherUid?(effectivePlayerRating(s.careerDynamicRatings,catcherUid,'BLK')??effectivePlayerRating(s.careerDynamicRatings,catcherUid,'FLD')??50):50;
            const catcherPenalty=catcherUid?outOfPositionPenalty(catcherUid,'C'):{pbMultiplier:1,tier:'PRIMARY'};
            const catcherOutOfPosition=catcherPenalty.tier==='OUT_OF_POSITION';
            const wpChance=Math.max(0.006,Math.min(0.036,0.014+(50-ctl)*0.00024+fatigueBoost));
            const pbChance=Math.max(0.003,Math.min(0.085,(0.006+(50-blk)*0.00018)*catcherPenalty.pbMultiplier));
            if(wpRoll<wpChance+pbChance){
              const wpOutcome=wpRoll<wpChance?'ADVANCE_ON_WILD_PITCH':'ADVANCE_ON_PASSED_BALL';
              const prevBases=clone(s.bases);
              const nextBases={first:null,second:null,third:null};
              const decRoll=Number.isFinite(simulation?.pitch?.rolls?.[2])?simulation.pitch.rolls[2]:0.5;
              const moved=[],held=[];
              const baseOrder=[['third','home',1.37],['second','third',1.73],['first','second',1.13]];
              const backstopDelta=Number.isFinite(s.parkFactors?.backstopAdvanceDelta)?s.parkFactors.backstopAdvanceDelta:0;
              for(const [fromBase,toBase,mult] of baseOrder){
                const r=prevBases[fromBase];
                if(!r)continue;
                const blocked=toBase!=='home'&&!!nextBases[toBase];
                const velRun=effectivePlayerRating(s.careerDynamicRatings,r.playerUid,'VEL_RUN')??50;
                const advChance=Math.max(0.18,Math.min(0.96,0.68+(velRun-50)*0.0085-(fromBase==='third'?0.14:0)+(catcherOutOfPosition?0.16:0)+backstopDelta));
                const baseRoll=(decRoll*mult)%1;
                if(!blocked&&baseRoll<advChance){
                  if(toBase!=='home')nextBases[toBase]=r;
                  moved.push({runnerUid:r.playerUid,from:fromBase,to:toBase});
                }else{
                  nextBases[fromBase]=r;
                  held.push({runnerUid:r.playerUid,base:fromBase});
                }
              }
              s.bases=nextBases;
              event(s,'CAREER_RUNNER_ADVANCE',{outcome:wpOutcome,pitcherUid,...(catcherUid?{catcherUid}:{}),
                ...(Number.isFinite(s.parkFactors?.backstopDistanceFt)?{backstopDistanceFt:s.parkFactors.backstopDistanceFt}:{}),
                catcherOutOfPosition,moved,held,scripted:false,pitchCounted:true});
              if(moved.some(m=>m.to==='home')&&prevBases.third){
                addRun(s,prevBases.third,{scoringReason:wpOutcome,
                  earnedRunOriginOverride:wpOutcome==='ADVANCE_ON_PASSED_BALL'?'PASSED_BALL':null});
              }
              afterPa(s);
            }
          }
        }
      }
    }else if(outcome==='HBP'){forcedAdvance(s,'HBP');}
    else if(outcome==='FOUL'){
      if(bunt&&s.count.strikes===2)retire(s,'STRIKEOUT_SWINGING');
      else s.count.strikes=Math.min(2,s.count.strikes+1);
    }
    else if(s.count.strikes===2)retire(s,outcome==='CALLED_STRIKE'?'STRIKEOUT_CALLED':'STRIKEOUT_SWINGING');
    else s.count.strikes++;
    if(careerCall==='HIT_AND_RUN'&&outcome==='SWINGING_STRIKE'&&s.half===half&&s.status==='IN_PROGRESS'){
      const catcherUid=s.careerBaserunning===CAREER_CATCHER_STEAL_MODEL?careerCatcherUid(s.teams[fieldingSide(s)]):undefined;
      const base={attempt:1,success:.63};
      const chance=isCareerStealModel(s.careerBaserunning)?stealProbabilities(base,s.bases.first.playerUid,catcherUid,{dynamicRatings:s.careerDynamicRatings}):base;
      s.rngState=(Math.imul(s.rngState,1664525)+1013904223)>>>0;
      const outcome=s.rngState/4294967296<chance.success?'STEAL_SECOND':'CAUGHT_STEALING_SECOND';
      runnerEvent(s,outcome,'HIT_AND_RUN',sequence);
    }
  }else if(action.type==='OPEN_RETOUCH_APPEAL_B2524'){
    if(!canResolveRetouchAppealB2523(s))fail('La jugada de apelación requiere un out, primera y tercera ocupadas, segunda libre y ninguna jugada pendiente, fuera de la baja final.');
    s.pitchCounts[fieldingSide(s)]++;
    openRetouchAppeal(s);
  }else if(action.type==='DECIDE_RETOUCH_APPEAL_B2524'){
    if(!opened)fail('No hay una apelación abierta para resolver.');
    if(!['NO_APPEAL','SUSTAINED'].includes(action.appeal))fail('Resultado de apelación inválido.');
    const outcome='LINE_DOUBLE_PLAY';
    const plan=planAdvancedPlay({outcome,occupied:s.bases,outs:s.outs-1,batter:opened.batterUid,
      pitcherUid:s.activePitchers[fieldingSide(s)],retouchAppeal:action.appeal});
    let notation=plan.notation;
    if(!opened.scripted){
      const side=fieldingSide(s);
      const sequence=buildDefensiveSequenceB259({outcome,contact:{fielderAssignedRole:opened.fielderRole},
        alignment:s.scouting.defensiveAlignments[side],retouchTarget:plan.appeal.sustained?'3B':'1B'});
      notation=sequence.notation;
      event(s,'DEFENSIVE_SEQUENCE',{outcome,defendingTeamUid:s.teams[side].teamUid,...sequence,fieldingSide:side});
    }
    recordAdvancedResult(s,outcome,plan,notation,opened.batterUid,opened);
  }else if(action.type==='RESOLVE_RETOUCH_APPEAL_B2523'){
    if(!canResolveRetouchAppealB2523(s))
      fail('Apelación guionizada: requiere un out, corredores en primera y tercera, segunda libre y debe jugarse en la alta o en una baja previa a la última entrada reglamentaria.');
    if(!['NO_APPEAL','SUSTAINED'].includes(action.appeal))fail('Resultado de apelación inválido.');
    s.pitchCounts[fieldingSide(s)]++;
    advancedBattedPlay(s,'LINE_DOUBLE_PLAY',{retouchAppeal:action.appeal});
  }else if(action.type==='RESOLVE_TIME_PLAY_B2522'){
    if(!canResolveTimePlayB2522(s))
      fail('Jugada de tiempo: requiere dos outs, corredores en primera y tercera, segunda libre y ningún batazo pendiente.');
    if(!['RUN_FIRST','TAG_FIRST'].includes(action.timing))fail('Orden de llegada inválido para la jugada de tiempo.');
    s.pitchCounts[fieldingSide(s)]++;
    hit(s,'SINGLE',{advance:{firstCaughtThird:true},timing:action.timing});
  }else if(action.type==='RESOLVE_PLAY'){
    if(s.status!=='IN_PROGRESS')fail('El partido no está en curso.');
    if(!PLAY_OUTCOMES.includes(action.outcome))fail('Jugada de prueba inválida.');
    if(s.pendingContact){
      event(s,'CONTACT_COMPLETED',{pitchSequence:s.pendingContact.pitchSequence,batterUid:s.pendingContact.batterUid,scriptedResult:action.outcome});
      s.pendingContact=null;
    }else s.pitchCounts[fieldingSide(s)]++;
    applyBattedBall(s,action.outcome);
  }else if(action.type==='SIMULATE_CONTACT'){
    if(s.status!=='IN_PROGRESS')fail('El partido no está en curso.');
    if(!s.pendingContact)fail('Se requiere contacto válido pendiente para simular el batazo.');
    const physicalProfiles=s.scouting?.physicalProfiles;
    const physical=physicalProfiles?{
      batter:physicalProfiles[activeBatter(s).playerUid]?.ratings,
      fielders:[...s.teams[fieldingSide(s)].lineup.map(p=>p.playerUid),s.activePitchers[fieldingSide(s)]]
        .map(uid=>{const align=s.scouting?.defensiveAlignments?.[fieldingSide(s)];const assignment=align?.assignments?.find(a=>a.uid===uid);return {...physicalProfiles[uid],uid,assignedRole:align?.playerRoles?.[uid]||null,listedPosition:physicalProfiles[uid]?.position||'UT',assignmentPenalty:assignment?.penalty||null,assignmentEligibility:assignment?.eligibility||null};}).filter(x=>x.ratings),
      runnerSpeeds:Object.fromEntries(['first','second','third'].map(k=>[k,
        s.bases[k]?physicalProfiles[s.bases[k].playerUid]?.ratings?.speed??null:null]))
    }:null;
    const positionAware=!!(physical&&[POSITION_MODEL_B257,POSITION_MODEL_B258].includes(s.scouting?.defensivePositioningModel)&&s.scouting?.defensiveAlignments?.[fieldingSide(s)]);
    const isPositioned=positionAware||!!(physical&&s.scouting?.defensivePositioningModel==='B256_POSITIONING_EXPERIMENTAL_v1'&&s.scouting?.defensiveAlignments?.[fieldingSide(s)]);
    const call=s.events[s.pendingContact.pitchSequence-1]?.careerCall;
    const careerInfield=isCareerFieldingModel(s.careerFielding)?s.teams[fieldingSide(s)].lineup:null;
    const baseContactProfile=s.careerOffense===OFFICIAL_ATTRIBUTE_MODEL||repertoirePilotForOffense(s.careerOffense)?officialContactProfile(s.pendingContact.batterUid,s.careerDynamicRatings)
      :s.careerOffense===EXPANDED_ATTRIBUTE_MODEL?expandedContactProfile(s.pendingContact.batterUid)
      :s.careerOffense===CAREER_ATTRIBUTE_MODEL?calibratedContactProfile(s.pendingContact.batterUid)
      :s.careerOffense===CAREER_OFFENSE_MODEL?CAREER_CONTACT_PROFILE:null;
    let contactProfile=baseContactProfile;
    const mgrBoosts=s.careerManagerBoosts;
    const ownBatting=Boolean(mgrBoosts&&s.teams[battingSide(s)]?.teamUid===mgrBoosts.teamUid);
    const ownFielding=Boolean(mgrBoosts&&s.teams[fieldingSide(s)]?.teamUid===mgrBoosts.teamUid);
    if(contactProfile&&s.careerOffense){
      const platoon=platoonAdjustment(s.pendingContact.batterUid,s.pendingContact.pitcherUid);
      const platoonMult=(mgrBoosts?.platoonMultiplier>1&&((platoon.advantage==='BATTER'&&ownBatting)||(platoon.advantage==='PITCHER'&&ownFielding)))
        ?mgrBoosts.platoonMultiplier:1;
      contactProfile={
        ...contactProfile,
        exitVelocityAdjustment:(contactProfile.exitVelocityAdjustment??0)+platoon.exitVeloShift*platoonMult
      };
    }
    if(baseContactProfile&&s.careerMorale){
      const batterShift=moralePerformanceShift(s.careerMorale[s.pendingContact.batterUid],isClutchSituation(s));
      if(batterShift!==0){
        contactProfile={
          ...baseContactProfile,
          exitVelocityAdjustment:(baseContactProfile.exitVelocityAdjustment??0)+batterShift*40
        };
      }
    }
    if(contactProfile&&ownBatting&&mgrBoosts?.rookieClutchShift>0&&isClutchSituation(s)&&(mgrBoosts.rookieUids??[]).includes(s.pendingContact.batterUid)){
      contactProfile={
        ...contactProfile,
        exitVelocityAdjustment:(contactProfile.exitVelocityAdjustment??0)+mgrBoosts.rookieClutchShift*40
      };
    }
    if(contactProfile&&s.parkFactors){
      contactProfile={
        ...contactProfile,
        fenceAdjustment:(contactProfile.fenceAdjustment??0)+(s.parkFactors.fenceAdjustmentDelta??0),
        exitVelocityAdjustment:(contactProfile.exitVelocityAdjustment??0)+(s.parkFactors.exitVelocityDelta??0),
        fieldingAdjustment:(contactProfile.fieldingAdjustment??0)+(s.parkFactors.fieldingDelta??0)
      };
    }
    if(contactProfile&&s.homeInfrastructureOffenseBonus&&battingSide(s)==='home'){
      contactProfile={
        ...contactProfile,
        exitVelocityAdjustment:(contactProfile.exitVelocityAdjustment??0)+s.homeInfrastructureOffenseBonus
      };
    }
    if(contactProfile&&s.careerTactics&&s.teams[fieldingSide(s)]?.teamUid===s.careerTactics.teamUid){
      const tacticInst=s.careerTactics.instructions?.[s.pendingContact.batterUid];
      const tactic=tacticInst?TACTICAL_INSTRUCTION_CATALOG[tacticInst.type]:null;
      if(tactic&&tactic.exitVeloShift){
        contactProfile={
          ...contactProfile,
          exitVelocityAdjustment:(contactProfile.exitVelocityAdjustment??0)+tactic.exitVeloShift
        };
      }
    }
    const baserunningSpeedMultiplier=(ownBatting&&mgrBoosts?.baserunningSpeedMultiplier>1)?mgrBoosts.baserunningSpeedMultiplier:1;
    const rawBatterSpeed=s.careerOffense?(effectivePlayerRating(s.careerDynamicRatings,s.pendingContact.batterUid,'VEL_RUN')??null):null;
    const boostedBatterSpeed=(rawBatterSpeed!==null&&baserunningSpeedMultiplier>1)
      ?Math.min(99,Math.round(rawBatterSpeed*baserunningSpeedMultiplier))
      :rawBatterSpeed;
    const raw=(isPositioned?simulatePositionedContact:simulateDemoContact)({rngState:s.rngState,bases:s.bases,outs:s.outs,
      fieldingSide:fieldingSide(s),battingSide:battingSide(s),physical,
      careerHitAdvances:s.careerHitAdvances===CAREER_HIT_ADVANCE_MODEL,
      hitAndRun:call==='HIT_AND_RUN',
      careerInfield,
      fieldingLineup:s.careerOffense?s.teams[fieldingSide(s)].lineup:null,
      careerRange:s.careerFielding===CAREER_RANGE_MODEL,
      batterSpeed:boostedBatterSpeed,
      baserunningSpeedMultiplier,
      dynamicRatings:s.careerDynamicRatings,
      stadiumCenterFt:s.careerOffense?(stadiumForTeam(s.teams.home.teamUid)?.dimensions?.centerField??null):null,
      defensiveFormation:action.defensiveFormation??s.defensiveFormation??'NORMAL',
      profile:contactProfile});
    const simulation=CAREER_BUNT_CALLS.includes(call)?{rngState:raw.rngState,...resolveCareerBunt({
      call,batterUid:s.pendingContact.batterUid,bases:s.bases,contact:raw.contact,lineup:careerInfield,dynamicRatings:s.careerDynamicRatings
    })}:raw;
    const useB259=s.scouting?.defensiveDecisionModel===DEFENSIVE_DECISIONS_B259;
    const align=s.scouting?.defensiveAlignments?.[fieldingSide(s)];
    const doublePlay=useB259?resolveDoublePlayAttemptB259({outcome:simulation.outcome,
      contact:simulation.contact,alignment:align,physicalProfiles:s.scouting.physicalProfiles,
      batterUid:activeBatter(s).playerUid,rngState:simulation.rngState}):null;
    const resolvedOutcome=doublePlay?.outcome??simulation.outcome;
    const decision=useB259?decideRunnerThrowB259({outcome:resolvedOutcome,bases:s.bases,outs:s.outs,
      contact:simulation.contact,alignment:align,physicalProfiles:s.scouting.physicalProfiles,rngState:doublePlay.rngState}):null;
    const timing=s.scouting?.timePlayModel===TIME_PLAY_MODEL_B2526
      ? estimateTimePlayB2526({outcome:resolvedOutcome,bases:s.bases,outs:s.outs,decision:decision?.decision,
        physicalProfiles,rngState:decision?.rngState})
      : null;
    s.rngState=timing?.rngState??decision?.rngState??simulation.rngState;
    // B2.5.6 usa un motor territorial SINTÉTICO en exhibiciones nuevas.
    // Guardados antiguos conservan exactamente B2.3/B2.5.5 para compatibilidad.
    const provisional=!!s.scouting;
    const model=positionAware?(s.scouting.defensivePositioningModel===POSITION_MODEL_B258?'B258_POSITION_AWARE_ARM_INTACT_PROVISIONAL':'B257_POSITION_AWARE_PROVISIONAL'):isPositioned?'B256_POSITIONED_PROVISIONAL':physical?'B255_PHYSICAL_PROVISIONAL':(provisional?'B252_SCOUTING_PROVISIONAL':s.careerOffense??'B23_DEMO');
    // Los avances ordinarios de los corredores adelantados preceden al tiro disputado.
    // Si ya producen el walk-off, el intento adicional no modifica la jugada anotada.
    const ordinaryRuns=Number(!!s.bases.third)+Number(resolvedOutcome==='DOUBLE'&&!!s.bases.second);
    const throwAfterWalkOff=timing?.timing!=='TAG_FIRST'&&!!decision?.throwParticipation&&s.half==='BOTTOM'&&
      s.inning>=s.rules.regulationInnings&&s.score.home+ordinaryRuns>s.score.away;
    const appealCandidate=resolvedOutcome==='LINE_DOUBLE_PLAY'&&
      s.scouting?.retouchAppealModel===RETOUCH_APPEAL_MODEL_B2527&&
      canResolveRetouchAppealB2523({...s,pendingContact:null})?simulateEarlyDepartureB2527(s.rngState):null;
    if(appealCandidate)s.rngState=appealCandidate.rngState;
    const sequence=useB259&&!appealCandidate?.eligible?buildDefensiveSequenceB259({outcome:resolvedOutcome,contact:simulation.contact,alignment:align,
      throwParticipation:throwAfterWalkOff?null:decision.throwParticipation}):null;
    const contact=provisional?{...simulation.contact,...(doublePlay?.decision?{doublePlayDecision:doublePlay.decision}:{}),...(sequence?{defensiveSequence:sequence}:{}),model,sourceModel:isPositioned?'B256_POSITIONED_CONTACT_v1':'B23_DEMO_v1',
      measurement:'SIMULATED_NOT_OBSERVED',defensiveAttributes:physical?'T061_LEGACY_LIDOM_INDIRECT_POSITION_FALLBACK':'FICTITIOUS_SHARED_DEMO',
      calibratedForLidom:false}:simulation.contact;
    event(s,'CONTACT_COMPLETED',{pitchSequence:s.pendingContact.pitchSequence,batterUid:s.pendingContact.batterUid,
      model,outcome:resolvedOutcome,contact});
    s.pendingContact=null;
    if(appealCandidate?.eligible){
      openRetouchAppeal(s,{contact,roll:appealCandidate.roll});
      assertValidMatch(s);return s;
    }
    if(useB259){
      if(doublePlay.decision)event(s,'DOUBLE_PLAY_DECISION',doublePlay.decision);
      if(decision.decision)event(s,'BASE_RUNNING_DECISION',{
        ...decision.decision,...(throwAfterWalkOff?{ignoredAfterWalkOff:true}:{})});
      event(s,'DEFENSIVE_SEQUENCE',{outcome:resolvedOutcome,defendingTeamUid:s.teams[fieldingSide(s)].teamUid,
        ...sequence,fieldingSide:fieldingSide(s)});
    }
    const advance=useB259?decision.advance:simulation.advance;
    applyBattedBall(s,resolvedOutcome,{advance:throwAfterWalkOff?{}:advance,contact,
      cutAtHome:Boolean(contact?.cutAtHome),
      timing:timing?.timing,timingEvidence:timing?.evidence});
  }else if(action.type==='RUNNER_EVENT'){
    if(s.status!=='IN_PROGRESS')fail('El partido no está en curso.');
    if(s.pendingContact)fail('Primero resuelve el batazo pendiente antes de mover corredores.');
    runnerEvent(s,action.outcome,action.careerDecision);
  }else if(action.type==='CHANGE_PITCHER_INJURY'){
    if(s.status!=='IN_PROGRESS')fail('El partido no está en curso.');
    const side=fieldingSide(s);
    const before=s.activePitchers[side],uid=action.pitcherUid;
    if(!uid||uid===before)fail('Elige un lanzador distinto para sustituir por lesión.');
    s.activePitchers[side]=uid;
    event(s,'PITCHER_CHANGED',{teamUid:s.teams[side].teamUid,previousPitcherUid:before,newPitcherUid:uid,
      countAtChange:clone(s.count),batterUid:activeBatter(s).playerUid,
      ...(action.careerDecision==='MANUAL'?{careerDecision:'MANUAL'}:{}),
      injuryExemption:true,
      ...(s.careerPitchingDecisions===CAREER_PITCHING_DECISIONS_B93
        ? {runnersOnEntry:Object.values(s.bases).filter(Boolean).length} : {})});
  }else fail('Acción no compatible con B2.3.');
  assertValidMatch(s);return s;
}
export function validateMatch(state){const errors=[];const check=(ok,message)=>{if(!ok)errors.push(message);};
  if(!plain(state))return {ok:false,errors:['Estado de partido inválido.']};
  check(state.schemaVersion===MATCH_SCHEMA_VERSION,'Esquema incompatible.');
  check(state.kind==='B21_LAB_ONLY','No es un partido de laboratorio B2.1.');
  check(typeof state.matchId==='string'&&/^lab-[a-zA-Z0-9_-]{3,80}$/.test(state.matchId),'ID de partido inválido.');
  check(MATCH_STATES.includes(state.status),'Estado de partido desconocido.');
  check(plain(state.rules)&&int(state.rules.regulationInnings,1,30)&&typeof state.rules.automaticRunnerExtras==='boolean','Reglas inválidas.');
  check(int(state.inning,1)&&['TOP','BOTTOM'].includes(state.half),'Entrada inválida.');
  check(int(state.outs,0,2),'Cantidad de outs inválida.');
  check(plain(state.count)&&int(state.count.balls,0,3)&&int(state.count.strikes,0,2),'Conteo inválido.');
  check(plain(state.score)&&int(state.score.home,0)&&int(state.score.away,0),'Marcador inválido.');
  check(plain(state.teams)&&plain(state.teams.home)&&plain(state.teams.away),'Equipos inválidos.');
  if(plain(state.teams)&&plain(state.teams.home)&&plain(state.teams.away)){
    check(state.teams.home.teamUid!==state.teams.away.teamUid,'Equipos repetidos.');
    const ids=[];
    for(const side of ['home','away']){
      const t=state.teams[side];check(typeof t.teamUid==='string'&&!!t.teamUid&&typeof t.name==='string'&&!!t.name,'Identidad de equipo inválida.');
      check(Array.isArray(t.lineup)&&t.lineup.length===9,'Alineación incompleta.');
      check(Array.isArray(t.initialLineup)&&t.initialLineup.length===9,'Alineación inicial incompleta.');
      if(Array.isArray(t.lineup))for(const p of t.lineup){check(plain(p)&&typeof p.playerUid==='string'&&!!p.playerUid&&typeof p.name==='string'&&!!p.name,'Identidad de bateador inválida.');if(p?.playerUid)ids.push(p.playerUid);}
    }
    check(ids.length===18&&new Set(ids).size===18,'Jugadores repetidos.');
  }
  check(plain(state.battingOrderIndex)&&int(state.battingOrderIndex.home,0,8)&&int(state.battingOrderIndex.away,0,8),'Orden de bateo inválido.');
  const repertoire=repertoirePilotForOffense(state.careerOffense);
  const careerOffense=!!repertoire||[CAREER_OFFENSE_MODEL,CAREER_ATTRIBUTE_MODEL,EXPANDED_ATTRIBUTE_MODEL,OFFICIAL_ATTRIBUTE_MODEL].includes(state.careerOffense);
  check(state.careerOffense===undefined||(careerOffense&&state.scouting===undefined),'Modelo ofensivo de carrera inválido.');
  check(state.careerFielding===undefined||(isCareerFieldingModel(state.careerFielding)&&careerOffense&&
    state.scouting===undefined&&state.careerPitchingDecisions===CAREER_PITCHING_DECISIONS_B93),'Modelo de fildeo de carrera inválido.');
  const strategy=state.careerStealStrategy;
  check(strategy===undefined||(plain(strategy)&&isCareerStealStrategy(strategy.style)&&strategy.style!=='balanced'&&careerOffense&&
    state.scouting===undefined&&state.careerPitchingDecisions===CAREER_PITCHING_DECISIONS_B93&&typeof strategy.teamUid==='string'&&
    [state.teams?.home?.teamUid,state.teams?.away?.teamUid].includes(strategy.teamUid)),'Estrategia de robos del partido inválida.');
  check(state.careerHitAdvances===undefined||(state.careerHitAdvances===CAREER_HIT_ADVANCE_MODEL&&careerOffense&&state.scouting===undefined&&state.careerPitchingDecisions===CAREER_PITCHING_DECISIONS_B93),'Modelo de avances tras hit inválido.');
  check(state.careerBaserunning===undefined||(isCareerStealModel(state.careerBaserunning)&&careerOffense&&state.scouting===undefined&&state.careerPitchingDecisions===CAREER_PITCHING_DECISIONS_B93),'Modelo de robos de carrera inválido.');
  check(state.defensiveFormation===undefined||isValidFormationSetup(state.defensiveFormation),'Formación defensiva inválida.');
  check(state.absChallenges===undefined||(plain(state.absChallenges)&&int(state.absChallenges.home,0,2)&&int(state.absChallenges.away,0,2)),'Conteo de retos ABS inválido.');
  check(state.careerPitchingDecisions===undefined||(
    [CAREER_PITCHING_DECISIONS,CAREER_PITCHING_DECISIONS_B93].includes(state.careerPitchingDecisions)&&
    careerOffense
  ),'Modelo de decisiones de pitcheo inválido.');
  check(plain(state.activePitchers)&&typeof state.activePitchers.home==='string'&&!!state.activePitchers.home&&typeof state.activePitchers.away==='string'&&!!state.activePitchers.away,'Pitchers inválidos.');
  check(plain(state.pitchCounts)&&int(state.pitchCounts.home,0)&&int(state.pitchCounts.away,0),'Conteos de lanzamientos inválidos.');
  check(plain(state.plateAppearances)&&int(state.plateAppearances.home,0)&&int(state.plateAppearances.away,0),'Apariciones al plato inválidas.');
  check(plain(state.bases)&&['first','second','third'].every(b=>own(state.bases,b)),'Bases inválidas.');
  if(plain(state.bases)){
    const occupants=['first','second','third'].map(b=>state.bases[b]);
    const ids=[];
    for(const p of occupants){if(p!==null){check(plain(p)&&typeof p.playerUid==='string'&&!!p.playerUid&&typeof p.automatic==='boolean'&&(p.responsiblePitcherUid===null||typeof p.responsiblePitcherUid==='string'),'Corredor inválido.');if(p?.playerUid)ids.push(p.playerUid);}}
    check(new Set(ids).size===ids.length,'Corredor duplicado en bases.');
  }
  check(plain(state.innings)&&Array.isArray(state.innings.home)&&Array.isArray(state.innings.away),'Registro por entrada inválido.');
  if(plain(state.innings)&&Array.isArray(state.innings.home)&&Array.isArray(state.innings.away)&&plain(state.score)){
    for(const side of ['home','away'])check(state.innings[side].every(x=>int(x,0))&&state.innings[side].reduce((a,b)=>a+b,0)===state.score[side],'Incoherencia de carreras y entradas.');
  }
  check(Array.isArray(state.events)&&int(state.nextSequence,1),'Eventos inválidos.');
  if(Array.isArray(state.events))check(state.events.every((e,i)=>plain(e)&&e.sequence===i+1&&e.eventId===`${state.matchId}:${i+1}`)&&state.nextSequence===state.events.length+1,'Secuencia de eventos corrupta.');
  if(repertoire&&Array.isArray(state.events)){
    check(state.events.every(e=>e?.type!=='PITCH_RESOLVED'||validatePilotPitchEvent(e,repertoire)),
      'Repertorio o velocidad del piloto de carrera inválidos.');
  }
  if(state.careerPitchingDecisions===CAREER_PITCHING_DECISIONS_B93&&Array.isArray(state.events)){
    check(state.events.every(e=>e?.type!=='PITCHER_CHANGED'||int(e.runnersOnEntry,0,3)),
      'Cantidad de corredores al entrar al relevo inválida.');
  }
  const openAppeal=pendingRetouchAppealB2524(state);
  if(openAppeal){
    const catchOut=state.events.at(-2),appearance=state.events.at(-4);
    check(state.status==='IN_PROGRESS'&&state.outs===2&&!state.pendingContact&&
      !!state.bases?.first&&!!state.bases?.third&&
      state.bases?.first?.playerUid===openAppeal.apparentThirdOutUid&&
      state.bases?.third?.playerUid===openAppeal.runnerFromThirdUid&&!state.bases?.second&&
      openAppeal.inning===state.inning&&openAppeal.half===state.half&&
      (state.half==='TOP'||state.inning<state.rules?.regulationInnings)&&
      typeof openAppeal.batterUid==='string'&&(openAppeal.scripted===true||
        (openAppeal.scripted===false&&state.scouting?.retouchAppealModel===RETOUCH_APPEAL_MODEL_B2527&&
          Object.hasOwn(POSITION_NUMBERS,openAppeal.fielderRole)&&openAppeal.fielderRole!=='DH'&&
          Number.isFinite(openAppeal.appealRoll)&&openAppeal.appealRoll>=0&&openAppeal.appealRoll<.18))&&
      catchOut?.type==='OUT_RECORDED'&&catchOut.outs===2&&catchOut.reason==='LINE_DOUBLE_PLAY'&&
      catchOut.retiredRunnerUid===openAppeal.batterUid&&
      appearance?.type==='PLATE_APPEARANCE_ENDED'&&appearance.result==='LINE_DOUBLE_PLAY'&&
      appearance.batterUid===openAppeal.batterUid,
      'Apelación pendiente incoherente con la captura y los corredores.');
  }
  check(int(state.rngState,0,0xffffffff),'Semilla inválida.');
  // Campo opcional para conservar compatibilidad con guardados B2.1 anteriores.
  if(state.pendingContact!==undefined&&state.pendingContact!==null){
    const p=state.pendingContact;
    check(plain(p)&&int(p.pitchSequence,1)&&typeof p.batterUid==='string'&&!!p.batterUid&&typeof p.pitcherUid==='string'&&!!p.pitcherUid,'Contacto pendiente inválido.');
    check(['IN_PROGRESS','PAUSED'].includes(state.status),'Contacto pendiente fuera de partido activo.');
    if(plain(p)&&plain(state.teams)&&['home','away'].every(x=>plain(state.teams[x]))&&plain(state.battingOrderIndex)&&plain(state.activePitchers)){
      const side=state.half==='TOP'?'away':'home',field=state.half==='TOP'?'home':'away';
      check(state.teams[side].lineup?.[state.battingOrderIndex[side]]?.playerUid===p.batterUid,'Bateador del contacto pendiente no coincide.');
      check(state.activePitchers[field]===p.pitcherUid,'Lanzador del contacto pendiente no coincide.');
      check(Array.isArray(state.events)&&state.events.some(e=>e.sequence===p.pitchSequence&&e.type==='PITCH_RESOLVED'&&e.outcome==='FAIR_CONTACT'),'Contacto pendiente sin lanzamiento origen.');
    }
  }
  // Comprobación adicional para el formato opcional B2.5; no afecta estados B2.1–B2.4.
  if(state.scouting!==undefined){
    const p=state.scouting;
    check(plain(p)&&p.mode==='T061_EXPERIMENTAL_ONLY'&&p.revision==='T061_B25_EXPERIMENTAL_v1'&&/^[0-9a-f]{64}$/.test(p.sourceCsvSha256||''),'Datos de scouting de laboratorio inválidos.');
    if(plain(p)){
      if(p.bullpenB2511!==undefined){
        const pool=p.bullpenB2511;
        check(pool?.model===BULLPEN_MODEL_B2511&&pool.simulationOnly===true&&pool.officialRoster===false,
          'B2.5.11: identificación del bullpen experimental inválida.');
        const seen=[];
        for(const side of ['home','away']){
          const ownPool=pool?.[side];
          check(Array.isArray(ownPool)&&ownPool.length<=DAILY_ROSTER_LIMIT_B2511&&ownPool.every(uid=>typeof uid==='string'&&!!uid),
            'B2.5.11: bullpen incompleto o corrupto: '+side);
          if(Array.isArray(ownPool))for(const uid of ownPool){
            seen.push(uid);
            const stats=p.pitchers?.[uid],physical=p.physicalProfiles?.[uid];
            check(plain(stats)&&int(stats.control,0,100)&&int(stats.ponches,0,100)&&
              (stats.resistencia===undefined||int(stats.resistencia,0,100))&&plain(physical)&&physical.position==='P',
              'B2.5.11: relevista sin ficha válida: '+uid);
          }
          const active=state.activePitchers?.[side];
          const used=state.events?.filter(e=>e.type==='PITCHER_CHANGED'&&e.teamUid===state.teams[side].teamUid)||[];
          check(active===state.teams[side].pitcherUid||Array.isArray(ownPool)&&ownPool.includes(active),
            'B2.5.11: lanzador activo ajeno al bullpen: '+side);
          check(used.every(e=>ownPool?.includes(e.newPitcherUid)), 'B2.5.11: cambio a lanzador no registrado.');
        }
        check(new Set(seen).size===seen.length&&!seen.includes(state.teams.home.pitcherUid)&&!seen.includes(state.teams.away.pitcherUid),
          'B2.5.11: relevistas repetidos o abridores reutilizados.');
      }
      if(p.dailyRosterB2511!==undefined){
        const daily=p.dailyRosterB2511;
        check(daily?.model===DAILY_ROSTER_MODEL_B2511&&daily.limit===DAILY_ROSTER_LIMIT_B2511&&
          daily.simulationOnly===true&&daily.officialRoster===false&&daily.importEligibility==='NOT_VERIFIED_T061_LAB_ONLY'&&
          plain(daily.bench)&&plain(daily.blocked)&&p.bullpenB2511?.model===BULLPEN_MODEL_B2511,
          'B2.5.11: roster diario experimental inválido.');
        const everyUid=[];
        for(const side of ['home','away']){
          const ids=daily?.[side],bench=daily?.bench?.[side],blocked=daily?.blocked?.[side];
          check(Array.isArray(ids)&&ids.length<=DAILY_ROSTER_LIMIT_B2511&&ids.length>=10&&
            ids.every(uid=>typeof uid==='string'&&!!uid)&&new Set(ids).size===ids.length&&
            Array.isArray(bench)&&bench.every(uid=>ids.includes(uid))&&new Set(bench).size===bench.length&&
            plain(blocked)&&Object.entries(blocked).every(([uid,reason])=>ids.includes(uid)&&AVAILABILITY_REASONS_B2511.includes(reason))&&
            [...state.teams[side].lineup.map(x=>x.playerUid),state.activePitchers[side],state.teams[side].pitcherUid,
              ...(p.bullpenB2511?.[side]||[])].every(uid=>ids.includes(uid)),
            'B2.5.11: roster supera 28, tiene duplicados o faltan titulares y relevistas: '+side);
          if(Array.isArray(ids))everyUid.push(...ids);
          const expectedUids=[...state.teams[side].initialLineup.map(x=>x.playerUid),state.teams[side].pitcherUid,
            ...(p.bullpenB2511?.[side]||[]),...(Array.isArray(bench)?bench:[])];
          check(Array.isArray(ids)&&ids.length===expectedUids.length&&
            expectedUids.every(uid=>ids.includes(uid))&&expectedUids.every(uid=>
              plain(p.physicalProfiles?.[uid])&&(plain(p.batters?.[uid])||plain(p.pitchers?.[uid]))),
            'B2.5.11: el roster incluye jugadores ajenos a las identidades T-061 o le faltan fichas: '+side);
          const onField=[...state.teams[side].lineup.map(x=>x.playerUid),state.activePitchers[side]];
          if(plain(blocked))check(onField.every(uid=>!Object.hasOwn(blocked,uid)),
            'B2.5.11: un jugador que está en campo no puede estar bloqueado: '+side);
        }
        check(new Set(everyUid).size===everyUid.length,'B2.5.11: jugadores repetidos entre rosters diarios.');
      }
      if(p.managerAIB2514!==undefined){
        const ai=p.managerAIB2514;
        check(ai?.model===MANAGER_AI_MODEL_B2514&&ai.simulationOnly===true&&ai.officialRoster===false&&
          ai.policy==='MANAGER_USER_CONTROLLED_T061_B2514'&&plain(ai.enabled)&&
          typeof ai.enabled.home==='boolean'&&typeof ai.enabled.away==='boolean'&&
          p.substitutionB2513?.model===SUBSTITUTION_MODEL_B2513,
          'B2.5.14: dirección automática sin política T-061 válida.');
        if(plain(ai?.enabled))for(const side of ['home','away']){
          const history=(state.events||[]).filter(e=>e.type==='MANAGER_AI_CONTROL_B2514'&&e.side===side);
          check(history.every(e=>typeof e.enabled==='boolean'&&e.simulationOnly===true),
            'B2.5.14: eventos de control del dirigente corruptos.');
          check((history.length?history.at(-1).enabled:false)===ai.enabled[side],
            'B2.5.14: habilitación de dirigente no coincide con eventos.');
        }
      }
      if(p.doubleSwitchB2518!==undefined){
        check(p.doubleSwitchB2518?.model===DOUBLE_SWITCH_MODEL_B2518&&p.doubleSwitchB2518.simulationOnly===true&&
          p.doubleSwitchB2518.officialRoster===false&&p.doubleSwitchB2518.dhRequiredLost===true&&
          p.advancedSubB2517?.model===ADVANCED_SUB_MODEL_B2517,
          'B2.5.18: política de doble cambio experimental corrupta.');
      }
      check(validDoubleSwitchHistory(state),
        'B2.5.18: historial de doble cambio incompleto o alterado.');
      if(p.advancedSubB2517!==undefined){
        const adv=p.advancedSubB2517;
        check(adv?.model===ADVANCED_SUB_MODEL_B2517&&adv.simulationOnly===true&&adv.officialRoster===false&&
          p.substitutionB2513?.model===SUBSTITUTION_MODEL_B2513&&plain(adv.pending)&&plain(adv.dh),
          'B2.5.17: configuración de sustituciones avanzadas incompatible.');
        for(const side of ['home','away']){
          const pending=adv.pending?.[side],dh=adv.dh?.[side];
          check(Array.isArray(pending)&&dh&&typeof dh.starterUid==='string'&&
            state.teams[side].initialLineup.some(x=>x.playerUid===dh.starterUid)&&typeof dh.active==='boolean'&&
            (dh.active?dh.pitcherSlot===null:int(dh.pitcherSlot,0,8))&&
            pending.every(x=>FIELD_ROLES.includes(x.role)&&x.role!=='DH'&&
              int(x.slot,1,9)&&state.teams[side].lineup[x.slot-1]?.playerUid===x.uid&&
              p.defensiveAlignments?.[side]?.roleToUid[x.role]===x.uid&&typeof x.required==='boolean')&&
            (side!==fieldingSide(state)||state.status==='FINISHED'||pending.length===0),
            'B2.5.17: cadena sin resolver o DH sin registro válido.');
          if(dh?.active===false)check(p.defensiveAlignments?.[side]?.roleToUid?.DH===undefined&&
            state.teams[side].lineup[dh.pitcherSlot].playerUid===state.activePitchers[side]&&
            p.batters?.[state.activePitchers[side]]?.contacto===PITCHER_BATTING_FALLBACK_B2517.contacto,
            'B2.5.17: DH perdido pero pitcher no batea en su orden.');
        }
      }
      if(p.substitutionB2513!==undefined){
        const sub=p.substitutionB2513,daily=p.dailyRosterB2511;
        check(sub?.model===SUBSTITUTION_MODEL_B2513&&sub.simulationOnly===true&&sub.officialRoster===false&&
          sub.positionReferenceHash===p.positionReferenceHash&&sub.dhPolicy==='DH_REMAINS_DH_NO_ROLE_SWAP'&&
          plain(sub.names)&&plain(sub.secondaryPositions)&&p.defensivePositioningModel===POSITION_MODEL_B258&&daily?.model===DAILY_ROSTER_MODEL_B2511,
          'B2.5.13: sistema de sustituciones sin referencias válidas.');
        for(const side of ['home','away']){
          const original=state.teams[side].initialLineup.map(x=>x.playerUid),bench=daily?.bench?.[side]||[];
          const substitutionEvents=(state.events||[]).filter(e=>e.side===side&&['PLAYER_SUBSTITUTED_B2513','DH_FIELD_TRANSITION_B2517','PITCHER_BATTING_ORDER_B2517'].includes(e.type));
          const seen=new Set(original),lineup=[...original];
          for(const e of substitutionEvents){
            const slot=e.slot-1,entry=e.toUid;
            const special=e.type!=='PLAYER_SUBSTITUTED_B2513';
            check(int(slot,0,8)&&lineup[slot]===e.fromUid&&!seen.has(entry)&&
              (special?(p.advancedSubB2517?.model===ADVANCED_SUB_MODEL_B2517&&p.pitchers?.[entry]):
              (bench.includes(entry)&&['PH','PR','DEFENSE'].includes(e.kind)&&sub.names?.[entry]===e.toName&&e.armIntact===true&&
              (e.decision===undefined||['AUTOMATIC_B2514','MANUAL_ADVICE_B2514'].includes(e.decision)&&p.managerAIB2514?.model===MANAGER_AI_MODEL_B2514))),
              'B2.5.13: historial de sustituciones inconsistente.');
            if(int(slot,0,8))lineup[slot]=entry;
            seen.add(entry);
          }
          check(lineup.every((uid,i)=>state.teams[side].lineup[i]?.playerUid===uid),
            'B2.5.13: orden al bate no concuerda con sustituciones.');
          const players=[...original,...bench];
          check(players.every(uid=>typeof sub.names?.[uid]==='string'&&sub.names[uid].length>0&&
            Array.isArray(sub.secondaryPositions?.[uid])&&
            sub.secondaryPositions[uid].every(x=>typeof x==='string'&&x.length<=4)),
            'B2.5.13: referencias de elegibilidad de suplentes incompletas.');
        }
      }
      if(p.pitcherUseB2512!==undefined){
        const usage=p.pitcherUseB2512;
        check(usage?.model===ROLE_MODEL_B2512&&usage.rules===PITCHER_RULES_B2512&&usage.simulationOnly===true&&usage.officialRoster===false&&usage.crossGameFatigueEnabled===false&&
          plain(usage.sourceHashes)&&plain(usage.roles)&&plain(usage.protectedRotation)&&plain(usage.uncertainExcluded)&&p.dailyRosterB2511?.model===DAILY_ROSTER_MODEL_B2511,
          'B2.5.12: normas del bullpen o fuente de roles inválidas.');
        for(const side of ['home','away']){
          const protectedIds=usage.protectedRotation?.[side],uncertainIds=usage.uncertainExcluded?.[side];
          check(Array.isArray(protectedIds)&&new Set(protectedIds).size===protectedIds.length&&
            protectedIds.every(uid=>typeof uid==='string'&&!p.bullpenB2511?.[side]?.includes(uid)&&!p.dailyRosterB2511?.[side]?.includes(uid)&&usage.roles?.[uid]?.classification==='STARTER_PROTECTED')&&
            Array.isArray(uncertainIds)&&new Set(uncertainIds).size===uncertainIds.length&&uncertainIds.every(uid=>!p.bullpenB2511?.[side]?.includes(uid)&&!p.dailyRosterB2511?.[side]?.includes(uid)&&usage.roles?.[uid]?.classification==='ROLE_UNKNOWN')&&
            [state.teams[side].pitcherUid,...(p.bullpenB2511?.[side]||[])].every(uid=>plain(usage.roles?.[uid]))&&
            (p.bullpenB2511?.[side]||[]).every(uid=>usage.roles?.[uid]?.classification==='RELIEVER_REFERENCE'),
            'B2.5.12: abridor protegido inscrito indebidamente en bullpen: '+side);
        }
      }
      if(p.physicalProfiles!==undefined){
        check(p.physicalModel==='B255_PROXIES_v1'&&plain(p.physicalSourceHashes),'Modelo de físicos no documentado.');
        for(const side of ['home','away'])for(const player of [...(state.teams?.[side]?.lineup||[]),{playerUid:state.activePitchers?.[side]}]){
          const record=p.physicalProfiles?.[player.playerUid];
          check(plain(record)&&plain(record.ratings)&&['speed','glove','reach','arm','power'].every(k=>int(record.ratings?.[k],0,99))&&plain(record.provenance),'Perfil físico corrupto de '+player.playerUid);
        }
      }
      if(p.retouchAppealModel!==undefined){
        check(p.retouchAppealModel===RETOUCH_APPEAL_MODEL_B2527&&p.defensiveDecisionModel===DEFENSIVE_DECISIONS_B259,
          'Modelo de apelación experimental inválido.');
      }
      if(p.timePlayModel!==undefined){
        check(p.timePlayModel===TIME_PLAY_MODEL_B2526&&p.defensiveDecisionModel===DEFENSIVE_DECISIONS_B259,
          'Modelo provisional de jugada de tiempo inválido.');
      }
      if(p.defensiveDecisionModel!==undefined){
        check(p.defensiveDecisionModel===DEFENSIVE_DECISIONS_B259&&p.defensivePositioningModel===POSITION_MODEL_B258,
          'B2.5.9: política defensiva de guardado inválida.');
      }
      if(p.defensiveAlignments!==undefined){
        check(['B256_POSITIONING_EXPERIMENTAL_v1',POSITION_MODEL_B257,POSITION_MODEL_B258].includes(p.defensivePositioningModel)&&plain(p.physicalProfiles)&&plain(p.defensiveAlignments),'Cuadro defensivo provisional sin procedencia.');
        const strictPositions=[POSITION_MODEL_B257,POSITION_MODEL_B258].includes(p.defensivePositioningModel);
        const isB258=p.defensivePositioningModel===POSITION_MODEL_B258;
        if(strictPositions)check(/^[0-9a-f]{64}$/.test(p.positionReferenceHash||''),'Referencia de posiciones B2.5.7 sin hash.');
        for(const side of ['home','away']){
          const a=p.defensiveAlignments?.[side],team=state.teams?.[side];
          const noDh=p.advancedSubB2517?.dh?.[side]?.active===false;
          const expected=[...(team?.lineup||[]).map(x=>x.playerUid),state.activePitchers?.[side]];
          const assigned=['P',...FIELD_ROLES.filter(role=>!noDh||role!=='DH')].map(role=>a?.roleToUid?.[role]);
          check(a?.kind===(isB258?ALIGNMENT_B258:strictPositions?ALIGNMENT_B257:ALIGNMENT_MODEL)&&a?.simulationOnly===true&&a?.provisional===true&&assigned.length===(noDh?9:10)&&
            new Set(assigned).size===(noDh?9:10)&&expected.length===10&&assigned.every(uid=>expected.includes(uid))&&
            new Set(expected).size===(noDh?9:10)&&
            a.roleToUid?.P===state.activePitchers?.[side]&&FIELD_ROLES.filter(role=>!noDh||role!=='DH').every(role=>a.playerRoles?.[a.roleToUid[role]]===role)&&
            Array.isArray(a.assignments)&&a.assignments.length===(noDh?8:9)&&
            a.assignments.every(rec=>a.roleToUid[rec.role]===rec.uid&&rec.listedPosition===p.physicalProfiles[rec.uid]?.position&&
              typeof rec.name==='string'&&rec.name===team.lineup.find(x=>x.playerUid===rec.uid)?.name),
            'Cuadro defensivo provisional inválido: '+side);
          if(strictPositions)check(a?.sourceHash===p.positionReferenceHash&&a?.selectionMethod==='GLOBAL_MINIMUM_OUT_OF_POSITION_WITH_ALL_ELIGIBLE_BATTERS'&&
            a?.numberOutOfPosition===a?.assignments?.filter(x=>x.eligibility==='EMERGENCY').length&&
            a?.numberSecondaries===a?.assignments?.filter(x=>x.eligibility==='SECONDARY_UNVERIFIED').length&&
            a?.assignments?.every(x=>Array.isArray(x.secondaryPositions)&&
              (['PRIMARY','SECONDARY_UNVERIFIED','EMERGENCY','DH_ONLY'].includes(x.eligibility)||
                (x.eligibility===PENDING_ELIGIBILITY_B2517&&p.advancedSubB2517?.pending?.[side]?.some(q=>q.uid===x.uid&&q.role===x.role)))&&
              (()=>{const expected=(isB258?positionEligibilityB258:positionEligibility)(x.listedPosition,x.secondaryPositions,x.role);return x.eligibility===PENDING_ELIGIBILITY_B2517?expected.class==='FORBIDDEN_CATCHER':
                expected.class===x.eligibility&&expected.source===x.sourceClass&&JSON.stringify(expected.penalty)===JSON.stringify(x.penalty);})())&&
            (a?.assignments?.find(x=>x.role==='C')?.eligibility!=='EMERGENCY'),
            'B2.5.7: posiciones o penalizaciones manipuladas: '+side);
        }
      }
      for(const side of ['home','away']){
        const uid=state.activePitchers?.[side];const profile=p.pitchers?.[uid];
        check(plain(profile)&&['control','ponches'].every(k=>int(profile?.[k],0,100)),'Lanzador sin atributos de scouting.');
        for(const batter of state.teams?.[side]?.lineup||[]){
          const b=p.batters?.[batter.playerUid];
          check(plain(b)&&['contacto','disciplina','evitar_ponches'].every(k=>int(b?.[k],0,100)),'Bateador sin atributos de scouting.');
        }
      }
    }
  }
  check(state.status==='FINISHED'?['home','away'].includes(state.winner)&&state.score.home!==state.score.away:state.winner===null,'Ganador inválido.');
  if(state.status==='PRE_GAME')check(state.events?.every(e=>
    (e.type==='PLAYER_AVAILABILITY_CHANGED'&&state.scouting?.dailyRosterB2511?.model===DAILY_ROSTER_MODEL_B2511)||
    (e.type==='MANAGER_AI_CONTROL_B2514'&&state.scouting?.managerAIB2514?.model===MANAGER_AI_MODEL_B2514)
  )===true,'Partido nuevo con eventos.');
  return {ok:errors.length===0,errors};
}
export function assertValidMatch(s){const v=validateMatch(s);if(!v.ok)fail('Estado del partido rechazado: '+v.errors.join(' | '));return s;}
