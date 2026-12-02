/**
 * Quisqueya Dugout V6 — Bloque 2.5.11.
 * Gestión experimental del bullpen T-061. NO es un roster oficial LIDOM.
 * Solo evalúa sucesos sintéticos del encuentro, conteos reproducibles y
 * atributos parciales de control/ponches/resistencia; no inventa repertorios.
 */
import {assertValidMatch,fieldingSide,pitcherPitchCounts} from './match-engine.js';
import {pitcherChangeEligibilityB2512} from './pitcher-rules-b2512.js';

export const BULLPEN_MODEL_B2511='B2511_T061_LAB_BULLPEN_v1';
export const DAILY_ROSTER_MODEL_B2511='B2511_EXPERIMENTAL_DAILY_ROSTER_28_v1';
export const DAILY_ROSTER_LIMIT_B2511=28;
export const AVAILABILITY_REASONS_B2511=Object.freeze(['MANAGER_REST']);
/** Una reserva manual no diagnostica lesiones ni suspensiones. */
export function rosterAvailabilityB2511(state,side,uid){
  const roster=state.scouting?.dailyRosterB2511;
  if(roster?.model!==DAILY_ROSTER_MODEL_B2511)return {listed:false,available:false,reason:'NO_ROSTER_LAB'};
  const listed=roster[side]?.includes(uid)===true;
  const reason=listed?(roster.blocked?.[side]?.[uid]??null):'NO_ROSTER_DIARIO';
  return {listed,available:listed&&!reason,reason};
}

const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const integer=(n,min=0,max=100)=>Number.isInteger(n)&&n>=min&&n<=max;

/** Relevistas elegibles que no han lanzado, no están alineados ni son del rival. */
export function availableRelieversB2511(state,side=fieldingSide(state)){
  assertValidMatch(state);
  if(!['home','away'].includes(side))throw Error('Lado de bullpen inválido.');
  const pool=state.scouting?.bullpenB2511;
  if(pool?.model!==BULLPEN_MODEL_B2511)return [];
  const used=new Set([state.teams.home.pitcherUid,state.teams.away.pitcherUid,
    ...state.events.filter(e=>e.type==='PITCHER_CHANGED').flatMap(e=>[e.previousPitcherUid,e.newPitcherUid]),
    ...Object.values(state.activePitchers)]);
  const daily=state.scouting?.dailyRosterB2511;
  const protectedIds=new Set(state.scouting?.pitcherUseB2512?.protectedRotation?.[side]||[]);
  return pool[side].filter(uid=>!used.has(uid)&&!protectedIds.has(uid)&&(!daily||rosterAvailabilityB2511(state,side,uid).available));
}

/** Señales del propio partido, no estadísticas históricas observadas. */
export function pitcherSignalsB2511(state,side=fieldingSide(state)){
  assertValidMatch(state);
  if(!['home','away'].includes(side))throw Error('Lado de lanzador inválido.');
  const uid=state.activePitchers[side],count=pitcherPitchCounts(state)[uid]??0;
  const events=state.events;
  const hits=events.filter(e=>e.type==='BALL_IN_PLAY'&&e.pitcherUid===uid&&['SINGLE','DOUBLE','TRIPLE','HOME_RUN'].includes(e.outcome)).length;
  const walks=events.filter(e=>e.type==='PLATE_APPEARANCE_ENDED'&&e.result==='WALK'&&e.creditedPitcherUid===uid).length;
  const hbp=events.filter(e=>e.type==='PLATE_APPEARANCE_ENDED'&&e.result==='HBP'&&e.creditedPitcherUid===uid).length;
  const runs=events.filter(e=>e.type==='RUN_SCORED'&&e.responsiblePitcherUid===uid).length;
  const strikeouts=events.filter(e=>e.type==='OUT_RECORDED'&&String(e.reason).startsWith('STRIKEOUT')&&
    // Se acredita el out al pitcher que lanzó el ponche; inspección local del evento anterior.
    (()=>{const i=events.indexOf(e);for(let j=i-1;j>=0;j--){if(events[j].type==='PITCH_RESOLVED')return events[j].pitcherUid===uid;if(events[j].type==='HALF_STARTED')break;}return false;})()).length;
  const stamina=state.scouting?.pitchers?.[uid]?.resistencia;
  const hasStamina=integer(stamina);
  // Umbral solo orientativo y conservador de una exhibición corta, NO un límite médico o real.
  const advisoryLimit=hasStamina?clamp(Math.round(24+(stamina-50)*0.24),18,36):24;
  return {pitcherUid:uid,pitches:count,hits,walks,hbp,runs,strikeouts,
    staminaSource:hasStamina?'T061_PARTIAL_PROVISIONAL':'FALLBACK_NO_STAMINA',advisoryLimit};
}

/** Recomendación determinista: carga + rivales que se han embasado + carreras.
 * No efectúa cambios por sí sola. Requiere bullpen disponible.
 */
export function adviseReliefB2511(state,side=fieldingSide(state)){
  const signals=pitcherSignalsB2511(state,side);
  const options=availableRelieversB2511(state,side);
  const inherited=state.scouting?.bullpenB2511?.model!==BULLPEN_MODEL_B2511;
  const reasons=[];
  if(signals.pitches>=signals.advisoryLimit)reasons.push('CARGA_DE_PITCHEOS');
  if(signals.pitches>=12&&signals.hits+signals.walks+signals.hbp>=3)reasons.push('EMBASADOS_ANTE_ESTE_PITCHER');
  if(signals.pitches>=10&&signals.runs>=2)reasons.push('CARRERAS_PERMITIDAS');
  const eligibility=pitcherChangeEligibilityB2512(state,side);
  const canChange=state.status==='IN_PROGRESS'&&!state.pendingContact&&options.length>0&&eligibility.allowed;
  // Para modo rápido automático, cambiar entre bateadores, no a mitad de un conteo.
  const betweenBatters=state.count.balls===0&&state.count.strikes===0;
  const suggestedUid=options[0]??null;
  return {model:BULLPEN_MODEL_B2511,signals,reasons,options,suggestedUid,eligibility,
    supported:!inherited,shouldChange:canChange&&reasons.length>0,
    autoEligible:canChange&&betweenBatters&&reasons.length>0};
}
