import {effectivePlayerRating} from './career-attributes-official.js';

export const CAREER_STEAL_MODEL='CAREER_STEALS_B121';
export const CAREER_CATCHER_STEAL_MODEL='CAREER_STEALS_B123';
export const isCareerStealModel=mode=>mode===CAREER_STEAL_MODEL||mode===CAREER_CATCHER_STEAL_MODEL;
export const careerCatcherUid=team=>team?.lineup.find(player=>player.position==='C')?.playerUid;
const limit=(value,max)=>Math.max(-max,Math.min(value,max));

export function stealProbabilities(play,runnerUid,catcherUid,{speedMultiplier=1,dynamicRatings=null}={}){
  const mult=Number.isFinite(speedMultiplier)&&speedMultiplier>0?speedMultiplier:1;
  const rawSteal=effectivePlayerRating(dynamicRatings,runnerUid,'ROB')??50;
  const rawSpeed=effectivePlayerRating(dynamicRatings,runnerUid,'VEL_RUN')??50;
  const steal=(mult===1?rawSteal:Math.min(99,Math.round(rawSteal*mult)))-50;
  const speed=(mult===1?rawSpeed:Math.min(99,Math.round(rawSpeed*mult)))-50;
  const arm=(effectivePlayerRating(dynamicRatings,catcherUid,'ARM')??50)-50;
  const accuracy=(effectivePlayerRating(dynamicRatings,catcherUid,'ACC')??50)-50;
  const pop=(effectivePlayerRating(dynamicRatings,catcherUid,'POP')??50)-50;
  return {
    attempt:play.attempt*(1+limit(steal*.012,.45)),
    success:play.success+limit(steal*.0018+speed*.0016,.11)-limit(arm*.0014+accuracy*.0012+pop*.0012,.11),
  };
}
