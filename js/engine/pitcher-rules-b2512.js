/** B2.5.12: reglas de cambios y roles PROVISIONALES para NUEVAS exhibiciones T-061. */
export const PITCHER_RULES_B2512='B2512_THREE_COMPLETED_PA_OR_END_HALF_v1';
export const ROLE_MODEL_B2512='B2512_ROLES_PROVISIONAL_ROTATION_PROTECTION_v1';
/** Contabiliza turnos concluidos frente a un mismo lanzador, no lanzamientos.
 * El descanso entre innings admite un cambio antes de lanzar nuevamente, aunque faltaran PA.
 * Si vuelve al montículo y lanza en otro inning, debe completar los PA pendientes.
 */
export function pitcherChangeEligibilityB2512(state,side){
 const source=state.scouting?.pitcherUseB2512;
 if(source?.rules!==PITCHER_RULES_B2512)return {enforced:false,allowed:true,faced:0,remaining:0,betweenInnings:false};
 if(!['home','away'].includes(side))throw Error('Equipo inválido para regla de tres bateadores.');
 const pitcher=state.activePitchers[side],events=state.events||[];
 let entry=-1;
 for(let i=events.length-1;i>=0;i--){const e=events[i];
  if(e.type==='PITCHER_CHANGED'&&e.teamUid===state.teams[side].teamUid&&e.newPitcherUid===pitcher){entry=i;break;}
 }
 const seg=events.slice(entry+1);
 const fields=e=>(e.half==='TOP'?'home':'away')===side;
 const faced=seg.filter(e=>e.type==='PLATE_APPEARANCE_ENDED'&&fields(e)).length;
 const lastEnd=seg.findLastIndex(e=>e.type==='HALF_FINISHED'&&fields(e));
 const lastBegin=seg.findLastIndex(e=>e.type==='HALF_STARTED'&&fields(e));
 const afterStart=lastBegin<0?[]:seg.slice(lastBegin+1);
 const alreadyPlayed=afterStart.some(e=>fields(e)&&['PITCH_RESOLVED','BALL_IN_PLAY','RUNNER_EVENT','CONTACT_PENDING','CONTACT_COMPLETED'].includes(e.type));
 const betweenInnings=lastEnd>=0&&lastBegin>lastEnd&&!alreadyPlayed&&
   (state.half==='TOP'?'home':'away')===side;
 return {enforced:true,allowed:faced>=3||betweenInnings,faced,remaining:Math.max(0,3-faced),betweenInnings};
}
