/** B2.5.17 · Secuencias diferidas y DH, SOLO laboratorio T-061. */
import {availableBenchB2513,eligibleBenchForRoleB2513,replaceAlignmentPlayerB2513,refreshAlignmentB2513,defensiveAssignmentB2513} from './substitutions-b2513.js';
import {positionEligibilityB258} from './position-aware-alignment.js';
export const ADVANCED_SUB_MODEL_B2517='B2517_CHAINED_SUBSTITUTIONS_DH_v1';
export const PENDING_ELIGIBILITY_B2517='PENDING_COVERAGE_B2517';
export function canPinchForRoleB2517(state,side,uid,role){
  if(!availableBenchB2513(state,side).includes(uid)||role==='P')return false;
  const p=state.scouting.physicalProfiles[uid];
  const cls=positionEligibilityB258(p.position,state.scouting.substitutionB2513.secondaryPositions[uid]||[],role).class;
  // Un emergente sin experiencia C solo puede entrar si queda OTRO catcher apto para defender.
  if(role==='C'&&cls==='FORBIDDEN_CATCHER')return eligibleBenchForRoleB2513(state,side,'C').some(x=>x!==uid);
  return true;
}
export function stagePinchB2517(state,side,oldUid,newUid,role){
  const p=state.scouting.advancedSubB2517;
  const phys=state.scouting.physicalProfiles[newUid];
  const eligibility=positionEligibilityB258(phys.position,state.scouting.substitutionB2513.secondaryPositions[newUid]||[],role);
  if(eligibility.class==='FORBIDDEN_CATCHER'){
    const a=state.scouting.defensiveAlignments[side];
    const old=a.assignments.find(x=>x.uid===oldUid);
    if(!old||role!=='C')throw Error('La cobertura provisional solo se permite para catcher pendiente.');
    const tmp={uid:newUid,name:state.teams[side].lineup.find(x=>x.playerUid===newUid).name,
      role,listedPosition:phys.position,secondaryPositions:[...(state.scouting.substitutionB2513.secondaryPositions[newUid]||[])],
      eligibility:PENDING_ELIGIBILITY_B2517,sourceClass:'OFFENSE_ONLY_NOT_FIELDED',penalty:null,provisional:true};
    a.assignments[a.assignments.indexOf(old)]=tmp;
    a.roleToUid.C=newUid;delete a.playerRoles[oldUid];a.playerRoles[newUid]='C';refreshAlignmentB2513(a);
  }else replaceAlignmentPlayerB2513(state,side,oldUid,newUid);
  if(eligibility.class==='EMERGENCY'||eligibility.class==='FORBIDDEN_CATCHER'){
    p.pending[side].push({role,uid:newUid,slot:state.teams[side].lineup.findIndex(x=>x.playerUid===newUid)+1,
      required:role==='C',reason:'PINCH_NOT_NATURAL_POSITION'});
  }
  return eligibility.class;
}
export function coverPendingB2517(state,side,role,uid){
  const p=state.scouting?.advancedSubB2517;
  const pending=p?.pending?.[side]?.find(x=>x.role===role);
  if(!pending)throw Error('No existe sustitución encadenada pendiente en ese puesto.');
  if(!eligibleBenchForRoleB2513(state,side,role).includes(uid))throw Error('Defensor no habilitado para completar la cadena.');
  const original=state.teams[side].lineup[pending.slot-1];
  if(original?.playerUid!==pending.uid)throw Error('El emergente pendiente ya no ocupa su turno.');
  if(Object.values(state.bases).some(b=>b?.playerUid===pending.uid))throw Error('Un corredor en base no puede ser retirado antes de terminar la jugada ofensiva.');
  state.teams[side].lineup[pending.slot-1]={playerUid:uid,name:state.scouting.substitutionB2513.names[uid]};
  const alignment=state.scouting.defensiveAlignments[side];
  if(alignment.assignments.some(x=>x.uid===pending.uid&&x.eligibility===PENDING_ELIGIBILITY_B2517)){
    const temp=alignment.assignments.find(x=>x.uid===pending.uid);
    const created=defensiveAssignmentB2513(state,side,uid,role);
    alignment.assignments[alignment.assignments.indexOf(temp)]=created;
    alignment.roleToUid[role]=uid;
    delete alignment.playerRoles[pending.uid];alignment.playerRoles[uid]=role;
    refreshAlignmentB2513(alignment);
  } else replaceAlignmentPlayerB2513(state,side,pending.uid,uid);
  p.pending[side]=p.pending[side].filter(x=>x!==pending);
  return {pending,original};
}
export const PITCHER_BATTING_FALLBACK_B2517=Object.freeze({contacto:20,disciplina:25,evitar_ponches:25});

/** Regla 5.11: el DH titular debe completar una PA, salvo relevo del pitcher rival. */
export function canRemoveStartingDHB2517(state,side){
 const dh=state.scouting?.advancedSubB2517?.dh?.[side];
 if(!dh?.active)return false;
 const first=dh.starterUid;
 if(state.events.some(e=>e.type==='PLATE_APPEARANCE_ENDED'&&e.batterUid===first))return true;
 const opponent=side==='home'?'away':'home';
 return state.events.some(e=>e.type==='PITCHER_CHANGED'&&e.teamUid===state.teams[opponent].teamUid);
}
