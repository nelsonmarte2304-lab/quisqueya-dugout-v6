import {attributeCalibration} from '../league/attribute-calibration-data.js';
import {CAREER_CONTACT_PROFILE,CAREER_PITCH_PROFILE} from './career-offense.js';

export const CAREER_ATTRIBUTE_MODEL='CAREER_OFFENSE_B105';
export const CAREER_ATTRIBUTE_GAME='CAREER_GAME_B105';

const active=attributeCalibration.active;
const offset=(uid,key)=>uid&&Object.hasOwn(active,uid)?(active[uid][key]??50)-50:0;
const limit=(value,max)=>Math.max(-max,Math.min(max,value));

export function calibratedPitchProfile(batterUid,pitcherUid){
  return {
    ...CAREER_PITCH_PROFILE,
    zoneAdjustment:CAREER_PITCH_PROFILE.zoneAdjustment+limit(offset(pitcherUid,'BB9')*0.0008,0.025),
    outsideSwing:CAREER_PITCH_PROFILE.outsideSwing-limit(offset(batterUid,'DIS')*0.001,0.03),
    whiffBase:CAREER_PITCH_PROFILE.whiffBase+
      limit((offset(pitcherUid,'K9')-offset(batterUid,'CON'))*0.0008,0.035),
  };
}

export function calibratedContactProfile(batterUid){
  return {...CAREER_CONTACT_PROFILE,exitVelocityAdjustment:limit(offset(batterUid,'POW')*0.09,2.5)};
}
