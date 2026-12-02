import {officialAttributes} from '../league/official-attributes-data.js';
import {CAREER_PITCH_PROFILE,CAREER_CONTACT_PROFILE} from './career-offense.js';

export const OFFICIAL_ATTRIBUTE_MODE='B10.12';
export const OFFICIAL_ATTRIBUTE_MODEL='CAREER_OFFENSE_B1012';
export const OFFICIAL_ATTRIBUTE_GAME='CAREER_GAME_B1012';

const DYNAMIC_RATING_KEYS=Object.freeze([
  'CON','POW','DIS','VEL_RUN','FLD','RNG','REA','ARM','ACC','POP','BLK','ROB',
  'K9','BB9','CTL','MOV','VEL_P','STA'
]);
const KEY_ALIASES=Object.freeze({
  VEL_P:'VEL_PIT',
  VEL_PIT:'VEL_P',
  BB9:'CTL',
  CTL:'BB9'
});

const clampRating=val=>Math.max(20,Math.min(99,Math.round(val)));

export function officialRating(uid,key){
  return Object.hasOwn(officialAttributes.active,uid)?officialAttributes.active[uid][key]:undefined;
}

export function effectivePlayerRating(careerOrSource,uid,key){
  if(!uid||!key)return undefined;
  const playersMap=careerOrSource&&typeof careerOrSource==='object'
    ?(careerOrSource.players&&typeof careerOrSource.players==='object'?careerOrSource.players:careerOrSource)
    :null;
  const entry=playersMap&&Object.hasOwn(playersMap,uid)?playersMap[uid]:null;
  const isPlayerObj=Boolean(entry&&(typeof entry.playerUid==='string'||typeof entry.listedPosition==='string'));
  if(entry&&!isPlayerObj&&Number.isFinite(entry[key])){
    return clampRating(entry[key]);
  }
  let base=officialRating(uid,key);
  if(base===undefined&&isPlayerObj&&entry.detailedAttributes&&typeof entry.detailedAttributes==='object'){
    if(Number.isFinite(entry.detailedAttributes[key])){
      base=entry.detailedAttributes[key];
    }else{
      const alias=KEY_ALIASES[key];
      if(alias&&Number.isFinite(entry.detailedAttributes[alias])){
        base=entry.detailedAttributes[alias];
      }
    }
  }
  if(!Number.isFinite(base))return undefined;
  const boost=isPlayerObj?(Number(entry.parallelOvrBoost??0)||0):0;
  return clampRating(base+boost);
}

export function buildMatchDynamicRatingsMap(career,teamUids=[]){
  if(!career?.players||!career?.teams)return null;
  const map={};
  let hasDynamic=false;
  for(const teamUid of teamUids){
    const team=career.teams[teamUid];
    if(!team)continue;
    for(const uid of team.candidatePlayerUids??[]){
      const player=career.players[uid];
      if(!player||player.retired)continue;
      const hasDetailed=Boolean(player.detailedAttributes&&typeof player.detailedAttributes==='object');
      const boost=Number(player.parallelOvrBoost??0)||0;
      if(!hasDetailed&&boost===0)continue;
      const resolved={};
      let count=0;
      for(const key of DYNAMIC_RATING_KEYS){
        const val=effectivePlayerRating(career,uid,key);
        if(Number.isFinite(val)){
          resolved[key]=val;
          count++;
        }
      }
      if(count>0){
        map[uid]=resolved;
        hasDynamic=true;
      }
    }
  }
  return hasDynamic?map:null;
}

const offset=(uid,key,dynamicRatings=null)=>(effectivePlayerRating(dynamicRatings,uid,key)??50)-50;
const limit=(value,max)=>Math.max(-max,Math.min(max,value));

export function officialPitchProfile(batterUid,pitcherUid,dynamicRatings=null){
  return {...CAREER_PITCH_PROFILE,
    zoneAdjustment:CAREER_PITCH_PROFILE.zoneAdjustment+limit(offset(pitcherUid,'BB9',dynamicRatings)*.00065,.023),
    outsideSwing:CAREER_PITCH_PROFILE.outsideSwing-limit(offset(batterUid,'DIS',dynamicRatings)*.00075,.025),
    whiffBase:CAREER_PITCH_PROFILE.whiffBase+limit((offset(pitcherUid,'K9',dynamicRatings)-offset(batterUid,'CON',dynamicRatings))*.00065,.035),
  };
}
export function officialContactProfile(batterUid,dynamicRatings=null){
  return {...CAREER_CONTACT_PROFILE,exitVelocityAdjustment:limit(offset(batterUid,'POW',dynamicRatings)*.075,2.5)};
}
