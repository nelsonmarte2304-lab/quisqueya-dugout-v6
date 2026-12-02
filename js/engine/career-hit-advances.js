import {effectivePlayerRating} from './career-attributes-official.js';

export const CAREER_HIT_ADVANCE_MODEL='CAREER_HIT_ADVANCES_B122';

export function careerHitAdvanceShift(uid,speedMultiplier=1,dynamicRatings=null){
  const base=effectivePlayerRating(dynamicRatings,uid,'VEL_RUN')??50;
  const mult=Number.isFinite(speedMultiplier)&&speedMultiplier>0?speedMultiplier:1;
  const speed=mult===1?base:Math.min(99,Math.round(base*mult));
  return Math.max(-.12,Math.min(.12,(speed-50)*.003));
}

export function extraBaseAfterHit(hit,from,to){
  if(hit==='SINGLE'&&from===0&&to===2)return 'FIRST_TO_THIRD_SINGLE';
  if(hit==='SINGLE'&&from===1&&to===3)return 'SECOND_TO_HOME_SINGLE';
  if(hit==='DOUBLE'&&from===0&&to===3)return 'FIRST_TO_HOME_DOUBLE';
  return undefined;
}
