/**
 * Quisqueya Dugout V6 — Bloque 2.5.10.
 * Ritmo automático SOLO en laboratorios (DEMO y T-061 experimental).
 * NO produce resultados propios: usa el motor de pitcheos y contacto existente.
 * Las reglas y estadísticas oficiales de carrera siguen deshabilitadas.
 */
import {applyMatchAction,assertValidMatch,pendingRetouchAppealB2524} from './match-engine.js';
import {adviseReliefB2511} from './bullpen-b2511.js';
import {adviseManagerB2514} from './manager-ai-b2514.js';
export const AUTO_SIM_MODEL_B2510='B2510_EXISTING_ENGINE_AUTOPLAY_v1';
export const AUTO_SIM_SCOPES_B2510=Object.freeze(['TURN','HALF','MATCH']);
const totalPa=s=>s.plateAppearances.home+s.plateAppearances.away;
const validOptions=(target,approach)=>['ZONE','EDGE','CHASE'].includes(target)&&['NORMAL','PATIENT','AGGRESSIVE'].includes(approach);

/** Ancla inmutable del objetivo. Se comparte entre bloques de ejecución sin resetear el turno. */
export function makeAutoSessionB2510(state,scope){
  assertValidMatch(state);
  if(!AUTO_SIM_SCOPES_B2510.includes(scope))throw Error('Objetivo de simulación automática desconocido.');
  if(state.status==='PAUSED')throw Error('Reanuda el partido antes de simular automáticamente.');
  if(state.status==='FINISHED')throw Error('El partido ya terminó; inicia otra exhibición.');
  return Object.freeze({model:AUTO_SIM_MODEL_B2510,scope,matchId:state.matchId,
    initialPA:totalPa(state),initialHalf:state.half,initialInning:state.inning});
}

export function isAutoGoalReachedB2510(state,session){
  if(state.status==='FINISHED')return true;
  if(session.scope==='TURN')return totalPa(state)>session.initialPA;
  if(session.scope==='HALF')return state.half!==session.initialHalf||state.inning!==session.initialInning;
  return false;
}

/** Cada paso equivale a iniciar el encuentro, completar contacto pendiente,
 * o lanzar UNA pelota sintética, sin omitir el conteo ni los turnos.
 */
export function autoStepB2510(state,{target='EDGE',approach='NORMAL',pitchType='AUTO',manageBullpen=false,manageManager=true,careerCall,careerDefense,warmupEffect,defensiveFormation,absChallengeRequest,skipAutoAbs=false}={}){
  assertValidMatch(state);
  if(!validOptions(target,approach))throw Error('Estrategia automática de laboratorio inválida.');
  if(state.status==='PRE_GAME')return applyMatchAction(state,{type:'START_MATCH'});
  if(state.status!=='IN_PROGRESS')throw Error('El partido no permite jugadas automáticas en este estado.');
  if(state.pendingContact)return applyMatchAction(state,{type:'SIMULATE_CONTACT',...(defensiveFormation?{defensiveFormation}:{})});
  if(manageManager===true&&state.scouting?.managerAIB2514){
    const advice=adviseManagerB2514(state,{onlyEnabled:true});
    if(advice)return applyMatchAction(state,{...advice.action,strategicReason:advice.reason});
  }
  if(manageBullpen===true&&state.scouting?.bullpenB2511){
    const advice=adviseReliefB2511(state);
    if(advice.autoEligible)return applyMatchAction(state,{type:'CHANGE_PITCHER',pitcherUid:advice.suggestedUid,decision:'AUTOMATIC_B2511'});
  }
  return applyMatchAction(state,{type:'SIMULATE_PITCH',pitchType,target,approach,careerCall,careerDefense,...(warmupEffect?{warmupEffect}:{}),...(absChallengeRequest?{absChallengeRequest}:{}),...(skipAutoAbs?{skipAutoAbs:true}:{})});
}

/** Una tanda corta para que la UI pueda ceder control al navegador.
 * No modifica el estado original ni agrega eventos de control ajenos al béisbol.
 */
export function advanceAutoBatchB2510(state,{session,maxActions=32,target='EDGE',approach='NORMAL',manageBullpen=false,manageManager=true}={}){
  assertValidMatch(state);
  if(session?.model!==AUTO_SIM_MODEL_B2510||!AUTO_SIM_SCOPES_B2510.includes(session.scope)||session.matchId!==state.matchId)
    throw Error('Sesión de simulación automática inválida o perteneciente a otro partido.');
  if(!Number.isInteger(maxActions)||maxActions<1||maxActions>64)throw Error('Tamaño de tanda automático inválido.');
  if(!validOptions(target,approach))throw Error('Estrategia automática inválida.');
  if(state.status==='PAUSED')throw Error('El partido está pausado.');
  let s=state,actions=0;
  while(actions<maxActions&&!pendingRetouchAppealB2524(s)&&!isAutoGoalReachedB2510(s,session)){
    s=autoStepB2510(s,{target,approach,manageBullpen,manageManager});actions++;
  }
  return {state:s,actions,waitingForAppeal:!!pendingRetouchAppealB2524(s),done:isAutoGoalReachedB2510(s,session),
    status:s.status,scope:session.scope,model:AUTO_SIM_MODEL_B2510};
}
