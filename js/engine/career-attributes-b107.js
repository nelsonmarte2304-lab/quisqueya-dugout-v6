import {expandedRatings} from '../league/career-expanded-ratings.js';
import {CAREER_CONTACT_PROFILE,CAREER_PITCH_PROFILE} from './career-offense.js';

export const EXPANDED_ATTRIBUTE_MODE='B10.7';
export const EXPANDED_ATTRIBUTE_MODEL='CAREER_OFFENSE_B107';
export const EXPANDED_ATTRIBUTE_GAME='CAREER_GAME_B107';

const {profiles}=expandedRatings;
function adjustment(uid,key){
  if(!Object.hasOwn(profiles,uid))return 0;
  const rating=profiles[uid].ratings[key];
  return rating?.source==='stats'?rating.value-50:0;
}
const limit=(value,max)=>Math.max(-max,Math.min(max,value));

export function expandedPitchProfile(batterUid,pitcherUid,starting){
  const role=Object.hasOwn(profiles,pitcherUid)?profiles[pitcherUid].role:null;
  const usage=starting&&role==='relevista'?0:(!starting&&role==='abridor'?0.5:1);
  return {
    ...CAREER_PITCH_PROFILE,
    zoneAdjustment:CAREER_PITCH_PROFILE.zoneAdjustment+limit(adjustment(pitcherUid,'BB9')*usage*.00065,.023),
    outsideSwing:CAREER_PITCH_PROFILE.outsideSwing-limit(adjustment(batterUid,'DIS')*.00075,.025),
    whiffBase:CAREER_PITCH_PROFILE.whiffBase+
      limit((adjustment(pitcherUid,'K9')*usage-adjustment(batterUid,'CON'))*.00065,.035),
  };
}
export function expandedContactProfile(batterUid){
  return {...CAREER_CONTACT_PROFILE,exitVelocityAdjustment:limit(adjustment(batterUid,'POW')*.075,2.5)};
}
