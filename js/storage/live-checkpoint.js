import {careerMatchId,careerSeasonResults,createCareerGameSession} from '../league/career-games.js';

export const LIVE_CHECKPOINT_PREFIX='qd_v6_live_checkpoint_';
export const LIVE_ACTIVE_CAREER_KEY='qd_v6_active_career_uid';

export function liveCheckpointKey(careerUid){
  return `${LIVE_CHECKPOINT_PREFIX}${String(careerUid??'')}`;
}

export function rememberActiveCareerUid(careerUid,storage=globalThis.localStorage){
  if(!storage||!careerUid)return;
  try{storage.setItem(LIVE_ACTIVE_CAREER_KEY,String(careerUid));}catch{}
}

export function readActiveCareerUid(storage=globalThis.localStorage){
  if(!storage)return '';
  try{return String(storage.getItem(LIVE_ACTIVE_CAREER_KEY)??'');}catch{return '';}
}

export function clearActiveCareerUid(careerUid='',storage=globalThis.localStorage){
  if(!storage)return;
  try{
    if(!careerUid||storage.getItem(LIVE_ACTIVE_CAREER_KEY)===String(careerUid)){
      storage.removeItem(LIVE_ACTIVE_CAREER_KEY);
    }
  }catch{}
}

export function saveLiveGameCheckpoint(liveGame,storage=globalThis.localStorage){
  const careerUid=liveGame?.career?.careerUid;
  const state=liveGame?.session?.state;
  if(!storage||!careerUid||!state||state.status==='FINISHED'||!liveGame?.fixture||!liveGame?.clubs){
    return false;
  }
  try{
    const payload={
      version:1,
      savedAt:new Date().toISOString(),
      careerUid,
      careerRevision:liveGame.career?.revision??0,
      fixture:liveGame.fixture,
      stage:liveGame.stage??'calendar-round',
      clubs:liveGame.clubs,
      resumeState:state,
      choices:liveGame.choices??{approach:'NORMAL',target:'EDGE',pitchType:'AUTO',manageOwnBullpen:false,manageOwnSteals:false},
      speed:liveGame.speed??'normal',
      tacticalTab:liveGame.tacticalTab??'bullpen'
    };
    storage.setItem(liveCheckpointKey(careerUid),JSON.stringify(payload));
    rememberActiveCareerUid(careerUid,storage);
    return true;
  }catch{
    return false;
  }
}

export function loadLiveGameCheckpoint(careerUid,storage=globalThis.localStorage){
  if(!storage||!careerUid)return null;
  try{
    const raw=storage.getItem(liveCheckpointKey(careerUid));
    if(!raw)return null;
    const parsed=JSON.parse(raw);
    if(!parsed||parsed.version!==1||parsed.careerUid!==careerUid)return null;
    if(!parsed.fixture?.date||!parsed.clubs?.away||!parsed.clubs?.home)return null;
    if(!parsed.resumeState||typeof parsed.resumeState!=='object'||parsed.resumeState.status==='FINISHED')return null;
    return parsed;
  }catch{
    return null;
  }
}

export function clearLiveGameCheckpoint(careerUid,storage=globalThis.localStorage){
  if(!storage||!careerUid)return;
  try{storage.removeItem(liveCheckpointKey(careerUid));}catch{}
}

export function restoreLiveGameFromCheckpoint(career,checkpoint,reviewByUid=new Map(),storage=globalThis.localStorage){
  if(!career?.careerUid||!checkpoint||checkpoint.careerUid!==career.careerUid)return null;
  const id=careerMatchId(checkpoint.fixture);
  if(careerSeasonResults(career).has(id)){
    clearLiveGameCheckpoint(career.careerUid,storage);
    return null;
  }
  try{
    const session=createCareerGameSession(career,{
      fixture:checkpoint.fixture,
      clubs:checkpoint.clubs,
      resumeState:checkpoint.resumeState
    });
    return {
      fixture:checkpoint.fixture,
      stage:checkpoint.stage??'calendar-round',
      clubs:checkpoint.clubs,
      session,
      career,
      review:reviewByUid,
      choices:checkpoint.choices??{approach:'NORMAL',target:'EDGE',pitchType:'AUTO',manageOwnBullpen:false,manageOwnSteals:false},
      speed:checkpoint.speed??'normal',
      tacticalTab:checkpoint.tacticalTab??'bullpen',
      selectedDefRole:'',
      pendingAnimation:null,
      result:null
    };
  }catch{
    return null;
  }
}
