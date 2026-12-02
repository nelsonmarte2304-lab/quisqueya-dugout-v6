import {effectivePlayerRating} from './career-attributes-official.js';
import {careerLineupTracker} from './career-lineup-changes.js';
import {positionFamiliarity} from '../league/player-bt-positions.js';

export const CAREER_FIELDING_MODEL='CAREER_FIELDING_B131';
export const CAREER_RANGE_MODEL='CAREER_FIELDING_B132';
export const isCareerFieldingModel=mode=>mode===CAREER_FIELDING_MODEL||mode===CAREER_RANGE_MODEL;

export function outOfPositionPenalty(playerOrUid,position){
  const fam=positionFamiliarity(playerOrUid,position);
  if(fam.tier==='PRIMARY')return {rangeShift:0,errorShift:0,pbMultiplier:1,tier:'PRIMARY'};
  if(fam.tier==='SECONDARY')return {rangeShift:-0.012,errorShift:0.005,pbMultiplier:1.15,tier:'SECONDARY'};
  if(position==='C')return {rangeShift:-0.09,errorShift:0.065,pbMultiplier:6.5,tier:'OUT_OF_POSITION'};
  if(position==='SS')return {rangeShift:-0.085,errorShift:0.060,pbMultiplier:1,tier:'OUT_OF_POSITION'};
  return {rangeShift:-0.065,errorShift:0.045,pbMultiplier:1,tier:'OUT_OF_POSITION'};
}

export function careerGroundFielder(lineup,direction){
  const position=direction<.18?'3B':direction<.50?'SS':direction<.83?'2B':'1B';
  const player=lineup.find(row=>row.position===position);
  return player?{fielderUid:player.playerUid,position}:undefined;
}

export function careerOutfieldFielder(lineup,direction){
  const position=direction<.36?'LF':direction<.67?'CF':'RF';
  const player=lineup.find(row=>row.position===position);
  return player?{fielderUid:player.playerUid,position}:undefined;
}

export function careerRangeShift(fielderUid,dynamicRatings=null){
  const range=(effectivePlayerRating(dynamicRatings,fielderUid,'RNG')??50)-50;
  const reaction=(effectivePlayerRating(dynamicRatings,fielderUid,'REA')??50)-50;
  return Math.max(-.055,Math.min(.055,range*.0010+reaction*.00065));
}

export function careerGroundErrorShift(fielderUid,dynamicRatings=null){
  const fielding=effectivePlayerRating(dynamicRatings,fielderUid,'FLD')??50;
  return Math.max(-.015,Math.min(.015,(50-fielding)*.0004));
}

export function validCareerFielding(match){
  const hasSwaps=match.events.some(event=>event.type==='CAREER_DEFENSIVE_SWAPPED');
  const tracker=(match.careerBench||hasSwaps)?careerLineupTracker(match):null;
  return match.events.every(event=>{
    if(event.type==='CAREER_PLAYER_SUBSTITUTED'||event.type==='CAREER_DEFENSIVE_SWAPPED')return tracker?.apply(event)===true;
    if(event.type!=='BALL_IN_PLAY'&&event.type!=='CONTACT_COMPLETED')return true;
    const contact=event.contact;
    const ground=contact?.careerGroundFielder;
    const outfield=contact?.careerOutfieldFielder;
    const groundBall=isCareerFieldingModel(match.careerFielding)&&contact?.trajectory==='GROUND';
    const airBall=match.careerFielding===CAREER_RANGE_MODEL&&['LINE','FLY'].includes(contact?.trajectory)&&
      event.outcome!=='HOME_RUN';
    if(!groundBall&&ground!==undefined||!airBall&&outfield!==undefined)return false;
    if(!groundBall&&!airBall)return true;
    const assignment=groundBall?ground:outfield;
    const direction=contact.rolls?.[2];
    if(!assignment||!Number.isFinite(direction)||direction<0||direction>1)return false;
    const side=event.half==='TOP'?'home':'away';
    const lineup=tracker?.lineups[side]??match.teams[side].lineup;
    // El registro redondea los sorteos a ocho decimales.
    return [direction-.0000000051,direction+.0000000051].some(value=>{
      const expected=(groundBall?careerGroundFielder:careerOutfieldFielder)(lineup,value);
      return expected&&expected.position===assignment.position&&expected.fielderUid===assignment.fielderUid;
    });
  });
}
