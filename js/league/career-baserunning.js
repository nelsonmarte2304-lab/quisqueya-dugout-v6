import {careerStealStrategies,stealStyleForTeam} from '../engine/career-steal-strategy.js';
import {CAREER_CATCHER_STEAL_MODEL,careerCatcherUid,isCareerStealModel,stealProbabilities} from '../engine/career-steal-ratings.js';
import {battingSide,fieldingSide} from '../engine/match-engine.js';
import {careerLineupTracker} from '../engine/career-lineup-changes.js';

const second={destination:'SECOND',attempt:0.12,success:0.75};
const third={destination:'THIRD',attempt:0.045,success:0.72};

export function validCareerBaserunning(match,managerTeamUid){
  const tracker=match.careerBench?careerLineupTracker(match):null;
  return match.events.every((event,index)=>{
    if(event.type==='CAREER_PLAYER_SUBSTITUTED')return tracker?.apply(event)===true;
    if(event.extraBase!==undefined){
      if(!match.careerHitAdvances)return false;
      if(event.extraBase==='FIRST_TO_THIRD_SINGLE')
        return event.type==='RUNNER_ADVANCED'&&event.from==='first'&&event.to==='third'&&event.reason==='SINGLE';
      if(event.type!=='RUN_SCORED')return false;
      return (event.extraBase==='SECOND_TO_HOME_SINGLE'&&event.scoringReason==='SINGLE')||
        (event.extraBase==='FIRST_TO_HOME_DOUBLE'&&event.scoringReason==='DOUBLE');
    }
    if(event.type!=='RUNNER_EVENT')return true;
    if(event.half!=='TOP'&&event.half!=='BOTTOM')return false;
    if(['ADVANCE_ON_WILD_PITCH','ADVANCE_ON_PASSED_BALL'].includes(event.outcome)){
      return event.pitchCounted===true&&event.scripted===false;
    }
    const target=event.outcome?.match(/^(STEAL|CAUGHT_STEALING)_(SECOND|THIRD)$/);
    if(!target)return false;
    const secondBase=target[2]==='SECOND';
    if(event.from!==(secondBase?'first':'second')||event.to!==(secondBase?'second':'third')
      ||event.pitchCounted!==false||event.stealModel!==match.careerBaserunning)return false;
    const side=battingSide(event);
    if(event.careerDecision!==undefined){
      if(match.teams[side].teamUid!==managerTeamUid)return false;
      if(event.careerDecision==='HIT_AND_RUN'){
        const pitch=match.events[event.pitchSequence-1];
        const between=match.events.slice(event.pitchSequence,index);
        if(!secondBase||pitch?.type!=='PITCH_RESOLVED'||pitch.careerCall!=='HIT_AND_RUN'
          ||pitch.outcome!=='SWINGING_STRIKE'||pitch.half!==event.half||pitch.inning!==event.inning
          ||between.length>2||between.some(item=>!['PLATE_APPEARANCE_ENDED','OUT_RECORDED'].includes(item.type)))return false;
      }else if(event.careerDecision!=='MANUAL')return false;
    }
    const fielding=fieldingSide(event);
    const catcherUid=match.careerBaserunning===CAREER_CATCHER_STEAL_MODEL
      ?careerCatcherUid({lineup:tracker?.lineups[fielding]??match.teams[fielding].lineup}):undefined;
    if(event.catcherUid!==catcherUid||event.stealStyle!==stealStyleForTeam(match.careerStealStrategy,match.teams[side].teamUid))return false;
    if(!(tracker?.lineups[side]??match.teams[side].lineup).some(player=>player.playerUid===event.runnerUid))return false;
    const next=match.events[index+1],caught=target[1]==='CAUGHT_STEALING';
    return caught===(next?.type==='OUT_RECORDED'&&next.reason==='CAUGHT_STEALING'&&next.retiredRunnerUid===event.runnerUid);
  });
}

export function careerStealOptions(state){
  if(!['PRE_GAME','IN_PROGRESS'].includes(state.status)||state.pendingContact)return [];
  const {first,second:runnerOnSecond,third:runnerOnThird}=state.bases;
  return [first&&!runnerOnSecond?second:null,runnerOnSecond&&!runnerOnThird?third:null].filter(Boolean);
}

export function chooseCareerSteal(state,destination,roll){
  const play=careerStealOptions(state).find(play=>play.destination===destination);
  if(!play)throw Error('Ahora mismo no puedes intentar ese robo.');
  const side=battingSide(state);
  const runner=destination==='SECOND'?state.bases.first:state.bases.second;
  const catcherUid=state.careerBaserunning===CAREER_CATCHER_STEAL_MODEL?careerCatcherUid(state.teams[fieldingSide(state)]):undefined;
  const boosts=state.careerManagerBoosts;
  const speedMultiplier=(boosts?.teamUid===state.teams?.[side]?.teamUid&&boosts?.baserunningSpeedMultiplier>1)?boosts.baserunningSpeedMultiplier:1;
  const probabilities=isCareerStealModel(state.careerBaserunning)?stealProbabilities(play,runner.playerUid,catcherUid,{speedMultiplier}):play;
  return (roll<probabilities.success?'STEAL_':'CAUGHT_STEALING_')+destination;
}

export function careerStealDecisions(seed){
  let lastTurn='';
  // El dirigente usa su propia secuencia aleatoria. Una decisión de quedarse en base
  // no consume el próximo sorteo del lanzamiento.
  const next=value=>(Math.imul(value,1664525)+1013904223)>>>0;
  let extraSeed=(seed^0xa3d51971)>>>0;
  const roll=()=>{seed=next(seed);return seed/4294967296;};
  const extraRoll=()=>{extraSeed=next(extraSeed);return extraSeed/4294967296;};
  return state=>{
    if(state.status!=='IN_PROGRESS'||state.pendingContact||state.count.balls||state.count.strikes)return null;
    if(state.inning>=7&&Math.abs(state.score.home-state.score.away)>=5)return null;
    const {first,second:runnerOnSecond,third:runnerOnThird}=state.bases;
    const play=first&&!runnerOnSecond?second:runnerOnSecond&&!runnerOnThird&&state.outs<2?third:null;
    if(!play)return null;

    const side=battingSide(state);
    const turn=state.inning+':'+side+':'+state.plateAppearances[side];
    if(turn===lastTurn)return null;
    lastTurn=turn;
    const runner=play===second?first:runnerOnSecond;
    const catcherUid=state.careerBaserunning===CAREER_CATCHER_STEAL_MODEL?careerCatcherUid(state.teams[fieldingSide(state)]):undefined;
    const boosts=state.careerManagerBoosts;
    const speedMultiplier=(boosts?.teamUid===state.teams?.[side]?.teamUid&&boosts?.baserunningSpeedMultiplier>1)?boosts.baserunningSpeedMultiplier:1;
    const probabilities=isCareerStealModel(state.careerBaserunning)?stealProbabilities(play,runner.playerUid,catcherUid,{speedMultiplier}):play;
    const style=stealStyleForTeam(state.careerStealStrategy,state.teams?.[side]?.teamUid);
    const factor=careerStealStrategies[style]?.attemptFactor??1;
    const attemptRoll=roll();
    // Conserva los sorteos habituales aunque se suprima un intento. Los intentos
    // adicionales tienen su propio sorteo para no consumir el siguiente del rival.
    const baseSuccessRoll=attemptRoll<probabilities.attempt?roll():null;
    if(attemptRoll>=probabilities.attempt*factor)return null;
    const prefix=(baseSuccessRoll??extraRoll())<probabilities.success?'STEAL_':'CAUGHT_STEALING_';
    return prefix+play.destination;
  };
}
