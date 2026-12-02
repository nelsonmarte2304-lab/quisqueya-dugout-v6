/** B2.5.18 · Doble cambio tradicional, exclusivo de exhibiciones T-061 que YA perdieron DH.
 * Valida conjuntamente ambos sustitutos y las dos casillas del orden antes de modificar.
 * El brazo ARM no se penaliza; la experiencia posicional sí puede penalizar alcance/guante.
 */
import {FIELD_ROLES} from './defensive-alignment.js';
import {availableBenchB2513,eligibleBenchForRoleB2513} from './substitutions-b2513.js';
import {rosterAvailabilityB2511,BULLPEN_MODEL_B2511} from './bullpen-b2511.js';
import {pitcherChangeEligibilityB2512,ROLE_MODEL_B2512} from './pitcher-rules-b2512.js';
import {ADVANCED_SUB_MODEL_B2517} from './advanced-substitutions-b2517.js';
export const DOUBLE_SWITCH_MODEL_B2518='B2518_ATOMIC_DOUBLE_SWITCH_AFTER_DH_LOSS_v1';

export function planDoubleSwitchB2518(s,{pitcherUid,fielderUid,role}={}){
  const sc=s.scouting,side=s.half==='TOP'?'home':'away';
  if(s.status!=='IN_PROGRESS'||s.pendingContact)throw Error('Doble cambio: requiere partido activo, a la defensa y sin contacto pendiente.');
  if(sc?.doubleSwitchB2518?.model!==DOUBLE_SWITCH_MODEL_B2518||sc?.advancedSubB2517?.model!==ADVANCED_SUB_MODEL_B2517)
    throw Error('Doble cambio B2.5.18 solo disponible en exhibiciones nuevas.');
  const dh=sc.advancedSubB2517.dh[side];
  if(dh.active!==false)throw Error('El doble cambio con pitcher al bate requiere haber perdido primero el DH.');
  if(!FIELD_ROLES.includes(role)||role==='DH'||role==='P')throw Error('Elige una posición defensiva válida distinta de P y DH.');
  if(sc.advancedSubB2517.pending[side]?.length)throw Error('Completa primero las cadenas defensivas pendientes.');
  const eligibility=pitcherChangeEligibilityB2512(s,side);
  if(!eligibility.allowed)throw Error(`Regla de tres bateadores: faltan ${eligibility.remaining} apariciones al plato o terminar la media entrada.`);
  const oldPitcher=s.activePitchers[side],lineup=s.teams[side].lineup,alignment=sc.defensiveAlignments[side];
  const oldFielder=alignment.roleToUid[role],pitcherSlot=dh.pitcherSlot,fieldSlot=lineup.findIndex(x=>x.playerUid===oldFielder);
  if(!Number.isInteger(pitcherSlot)||pitcherSlot<0||pitcherSlot>8||lineup[pitcherSlot]?.playerUid!==oldPitcher||fieldSlot<0||fieldSlot===pitcherSlot)
    throw Error('Orden al bate incoherente: pitcher y defensor deben ocupar lugares distintos.');
  if(!availableBenchB2513(s,side).includes(fielderUid)||!eligibleBenchForRoleB2513(s,side,role).includes(fielderUid))
    throw Error('Defensor no elegible, bloqueado, usado o sin posición C registrada.');
  const pitcherPool=sc.bullpenB2511;
  if(pitcherPool?.model!==BULLPEN_MODEL_B2511||!pitcherPool[side].includes(pitcherUid)||!sc.pitchers?.[pitcherUid]||!sc.physicalProfiles?.[pitcherUid])
    throw Error('Relevista sin identidad o atributos experimentales validados.');
  if(sc.pitcherUseB2512?.model===ROLE_MODEL_B2512&&sc.pitcherUseB2512.protectedRotation[side].includes(pitcherUid))
    throw Error('Abridor protegido para su próxima apertura.');
  if(!rosterAvailabilityB2511(s,side,pitcherUid).available)
    throw Error('Relevista bloqueado o fuera del roster diario experimental.');
  if(Object.values(s.teams).some(t=>t.lineup.some(x=>x.playerUid===pitcherUid))||
      Object.values(s.activePitchers).includes(pitcherUid)||
      Object.values(s.teams).some(t=>t.pitcherUid===pitcherUid)||
      s.events.some(e=>e.type==='PITCHER_CHANGED'&&[e.previousPitcherUid,e.newPitcherUid].includes(pitcherUid)))
    throw Error('No se permite reingresar o duplicar a un pitcher.');
  if(typeof sc.substitutionB2513.names?.[fielderUid]!=='string'||!sc.pitcherNames?.[pitcherUid])throw Error('Faltan nombres legibles de los dos sustitutos.');
  return {side,oldPitcher,oldFielder,role,pitcherSlot,fieldSlot,newPitcher:pitcherUid,newFielder:fielderUid,
    newPitcherName:sc.pitcherNames[pitcherUid],newFielderName:sc.substitutionB2513.names[fielderUid],eligibility};
}

const COMPLETED='DOUBLE_SWITCH_COMPLETED_B2518';
const BATTING_NOTE='DOBLE_CAMBIO_B2518_PITCHER_BATEO_FICTICIO_LAB';

export function validDoubleSwitchHistory(state){
  const events=state.events;
  if(!Array.isArray(events))return false;
  return events.every((entry,index)=>{
    if(entry?.chain==='DOUBLE_SWITCH_B2518'&&events[index+3]?.type!==COMPLETED)return false;
    if(entry?.note===BATTING_NOTE&&events[index+2]?.type!==COMPLETED)return false;
    if((entry?.doubleSwitch===true||entry?.decision==='MANUAL_B2518')&&events[index+1]?.type!==COMPLETED)return false;
    if(entry?.type!==COMPLETED)return true;

    const defender=events[index-3],batting=events[index-2],pitcher=events[index-1];
    const {side,teamUid,fieldRole,oldPitcherSlot,newPitcherSlot,newFielderSlot}=entry;
    const validSlot=slot=>Number.isInteger(slot)&&slot>=1&&slot<=9;
    const participants=[entry.oldPitcherUid,entry.newPitcherUid,entry.oldFielderUid,entry.newFielderUid];
    return state.scouting?.doubleSwitchB2518?.model===DOUBLE_SWITCH_MODEL_B2518&&
      ['TOP','BOTTOM'].includes(entry.half)&&side===(entry.half==='TOP'?'home':'away')&&state.teams?.[side]?.teamUid===teamUid&&
      state.scouting.advancedSubB2517?.dh?.[side]?.active===false&&
      entry.dhLostPermanent===true&&entry.armIntact===true&&
      FIELD_ROLES.includes(fieldRole)&&fieldRole!=='DH'&&fieldRole!=='P'&&
      participants.every(uid=>typeof uid==='string'&&uid.length>0)&&new Set(participants).size===4&&
      validSlot(oldPitcherSlot)&&validSlot(newPitcherSlot)&&oldPitcherSlot!==newPitcherSlot&&
      newFielderSlot===oldPitcherSlot&&
      [defender,batting,pitcher].every(event=>event&&event.teamUid===teamUid&&event.inning===entry.inning&&event.half===entry.half)&&
      defender.type==='PLAYER_SUBSTITUTED_B2513'&&defender.kind==='DEFENSE'&&
      defender.side===side&&defender.slot===newFielderSlot&&defender.role===fieldRole&&defender.armIntact===true&&
      defender.fromUid===entry.oldPitcherUid&&defender.toUid===entry.newFielderUid&&defender.chain==='DOUBLE_SWITCH_B2518'&&
      batting.type==='PITCHER_BATTING_ORDER_B2517'&&batting.side===side&&batting.slot===newPitcherSlot&&
      batting.fromUid===entry.oldFielderUid&&batting.toUid===entry.newPitcherUid&&batting.note===BATTING_NOTE&&
      pitcher.type==='PITCHER_CHANGED'&&pitcher.doubleSwitch===true&&pitcher.decision==='MANUAL_B2518'&&
      pitcher.previousPitcherUid===entry.oldPitcherUid&&pitcher.newPitcherUid===entry.newPitcherUid;
  });
}
