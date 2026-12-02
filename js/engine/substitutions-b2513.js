/**
 * Bloque 2.5.13: sustituciones T-061 exclusivamente experimentales.
 * Las identidades, posiciones secundarias y penalizaciones son snapshots del
 * laboratorio; no constituyen roster oficial. ARM permanece intacto (B258).
 */
import {FIELD_ROLES} from './defensive-alignment.js';
import {positionEligibilityB258,POSITION_MODEL_B258} from './position-aware-alignment.js';
import {DAILY_ROSTER_MODEL_B2511} from './bullpen-b2511.js';
export const SUBSTITUTION_MODEL_B2513='B2513_T061_IN_GAME_SUBSTITUTIONS_v1';
const playableRoles=new Set(FIELD_ROLES.filter(x=>x!=='DH'));

/** Solo suplentes inicialmente inscritos; excluye titulares, participantes y reservados. */
export function availableBenchB2513(state,side){
  const daily=state.scouting?.dailyRosterB2511,config=state.scouting?.substitutionB2513;
  if(config?.model!==SUBSTITUTION_MODEL_B2513||daily?.model!==DAILY_ROSTER_MODEL_B2511||!['home','away'].includes(side))return [];
  const field=new Set([...state.teams[side].lineup.map(p=>p.playerUid),state.activePitchers[side]]);
  const used=new Set([...state.teams[side].initialLineup.map(p=>p.playerUid),state.teams[side].pitcherUid,
    ...state.events.filter(e=>e.type==='PLAYER_SUBSTITUTED_B2513'&&e.side===side).map(e=>e.toUid)]);
  return daily.bench[side].filter(uid=>daily[side].includes(uid)&&!field.has(uid)&&!used.has(uid)&&
    !Object.hasOwn(daily.blocked[side],uid)&&!!state.scouting.batters?.[uid]&&!!state.scouting.physicalProfiles?.[uid]);
}

/** Opciones que pueden HEREDAR la posición activa sin crear un catcher ilegal. */
export function eligibleBenchForRoleB2513(state,side,role){
  if(!FIELD_ROLES.includes(role))return [];
  return availableBenchB2513(state,side).filter(uid=>{
    const physical=state.scouting.physicalProfiles[uid];
    const other=state.scouting.substitutionB2513.secondaryPositions[uid]||[];
    return positionEligibilityB258(physical.position,other,role).class!=='FORBIDDEN_CATCHER';
  });
}
/** Construye un registro posicional nuevo SIN tocar ratings físicos originales. */
export function defensiveAssignmentB2513(state,side,uid,role){
  if(!FIELD_ROLES.includes(role))throw Error('Puesto defensivo desconocido.');
  const rec=state.scouting?.physicalProfiles?.[uid];
  const name=state.teams[side].lineup.find(p=>p.playerUid===uid)?.name;
  if(!rec||!name||rec.position==='P')throw Error('Jugador sin perfil o no está en la alineación.');
  const secondary=state.scouting.substitutionB2513.secondaryPositions[uid]||[];
  const eligibility=positionEligibilityB258(rec.position,secondary,role);
  if(eligibility.class==='FORBIDDEN_CATCHER')throw Error('No se permite un receptor sin posición C registrada.');
  return {uid,name,role,listedPosition:rec.position,secondaryPositions:[...secondary],
    eligibility:eligibility.class,sourceClass:eligibility.source,penalty:eligibility.penalty,
    provisional:['EMERGENCY','SECONDARY_UNVERIFIED'].includes(eligibility.class)};
}
export function refreshAlignmentB2513(alignment){
  alignment.numberOutOfPosition=alignment.assignments.filter(x=>x.eligibility==='EMERGENCY').length;
  alignment.numberSecondaries=alignment.assignments.filter(x=>x.eligibility==='SECONDARY_UNVERIFIED').length;
}
export function replaceAlignmentPlayerB2513(state,side,fromUid,toUid){
  if(state.scouting?.defensivePositioningModel!==POSITION_MODEL_B258)throw Error('La exhibición no utiliza norma de posiciones B258.');
  const alignment=state.scouting.defensiveAlignments?.[side];
  const old=alignment?.assignments?.find(a=>a.uid===fromUid);
  if(!old)throw Error('No se encontró el puesto del jugador sustituido.');
  const entry=defensiveAssignmentB2513(state,side,toUid,old.role);
  alignment.assignments[alignment.assignments.indexOf(old)]=entry;
  alignment.roleToUid[old.role]=toUid;delete alignment.playerRoles[fromUid];alignment.playerRoles[toUid]=old.role;
  refreshAlignmentB2513(alignment);return {fromRole:old.role,assignment:entry};
}
export function swapDefensivePositionsB2513(state,side,roleA,roleB){
  if(!playableRoles.has(roleA)||!playableRoles.has(roleB)||roleA===roleB)
    throw Error('Selecciona dos posiciones defensivas distintas; DH y P no pueden intercambiarse.');
  const alignment=state.scouting?.defensiveAlignments?.[side];
  if(!alignment)throw Error('No hay cuadro defensivo experimental.');
  const oldA=alignment.assignments.find(a=>a.role===roleA),oldB=alignment.assignments.find(a=>a.role===roleB);
  if(!oldA||!oldB)throw Error('Posiciones defensivas incompletas.');
  const newA=defensiveAssignmentB2513(state,side,oldB.uid,roleA);
  const newB=defensiveAssignmentB2513(state,side,oldA.uid,roleB);
  alignment.assignments[alignment.assignments.indexOf(oldA)]=newA;
  alignment.assignments[alignment.assignments.indexOf(oldB)]=newB;
  alignment.roleToUid[roleA]=oldB.uid;alignment.roleToUid[roleB]=oldA.uid;
  alignment.playerRoles[oldA.uid]=roleB;alignment.playerRoles[oldB.uid]=roleA;
  refreshAlignmentB2513(alignment);
  return {roleA,roleB,playerA:oldA.uid,playerB:oldB.uid,eligibilityA:newA.eligibility,eligibilityB:newB.eligibility};
}
