/**
 * Quisqueya Dugout V6 — Bloque 2.5.14.
 * Asesor determinista de sustituciones DEL LABORATORIO T-061, no de temporada.
 * No usa OVR, handedness inferida ni datos de rendimiento LIDOM inexistentes.
 * Las decisiones solo proponen acciones que valida match-engine.js B2.5.13.
 */
import {battingSide,fieldingSide,activeBatter} from './match-engine.js';
import {availableBenchB2513,eligibleBenchForRoleB2513} from './substitutions-b2513.js';
import {positionEligibilityB258} from './position-aware-alignment.js';
import {canRemoveStartingDHB2517} from './advanced-substitutions-b2517.js';

export const MANAGER_AI_MODEL_B2514='B2514_T061_STRATEGIC_MANAGER_v1';
const SIDES=['away','home'];
const BASES=['third','second','first'];
const DEF_ROLES=['C','1B','2B','3B','SS','LF','CF','RF'];
const clamp=(v,low,high)=>Math.min(high,Math.max(low,Number(v)||0));

export function managerAIEnabledB2514(state,side){
  return SIDES.includes(side)&&state.scouting?.managerAIB2514?.model===MANAGER_AI_MODEL_B2514&&
    state.scouting.managerAIB2514.enabled[side]===true;
}
function benchRating(state,uid){
  const b=state.scouting.batters[uid],physical=state.scouting.physicalProfiles[uid]?.ratings;
  if(!b||!physical)return 0;
  // La confianza es limitada: los valores son indicadores PROVISIONALES.
  return .44*b.contacto+.32*b.disciplina+.14*b.evitar_ponches+.10*physical.power;
}
function defenseRating(state,uid,role){
  const physical=state.scouting.physicalProfiles[uid],secondary=state.scouting.substitutionB2513.secondaryPositions[uid]||[];
  const fit=positionEligibilityB258(physical.position,secondary,role);
  if(fit.class==='FORBIDDEN_CATCHER')return -Infinity;
  const rating=physical.ratings,penalty=fit.penalty||{reachPct:0,glovePct:0};
  // ARM no se penaliza ni se utiliza para justificar sustituciones por posición.
  return .55*rating.reach*(1-penalty.reachPct)+.45*rating.glove*(1-penalty.glovePct);
}
function effectiveDefense(state,side,role){
  const uid=state.scouting.defensiveAlignments[side].roleToUid[role];
  return defenseRating(state,uid,role);
}
function eventWindow(state){
  const ix=state.events.findLastIndex(e=>e.type==='HALF_STARTED');
  return state.events.slice(ix+1);
}
function kindUsed(state,side,kind){
  return eventWindow(state).some(e=>e.type==='PLAYER_SUBSTITUTED_B2513'&&e.side===side&&
    e.kind===kind); // incluye decisiones manuales: la IA no deshace elecciones del usuario
}
const chooseHighest=(arr,score)=>arr.map(uid=>({uid,score:score(uid)}))
  .sort((a,b)=>b.score-a.score||a.uid.localeCompare(b.uid))[0]||null;
const proposal=(side,kind,playerUid,details={})=>({model:MANAGER_AI_MODEL_B2514,side,kind,
  action:{type:'SUBSTITUTE_PLAYER_B2513',kind,playerUid,decision:'AUTOMATIC_B2514',
    ...(details.base?{base:details.base}:{}),...(details.role?{role:details.role}:{})},
  ...details});
/**
 * Lista breve de propuestas ordenada por valor estratégico.
 * Un aconsejo NUNCA cambia estado, no toma control sin habilitación expresa.
 */
export function managerProposalsB2514(state){
  if(state.status!=='IN_PROGRESS'||state.pendingContact||
    state.scouting?.managerAIB2514?.model!==MANAGER_AI_MODEL_B2514||
    !state.scouting?.substitutionB2513||!state.scouting?.physicalProfiles)return [];
  const batting=battingSide(state),fielding=fieldingSide(state);
  const late=state.inning>=Math.max(1,state.rules.regulationInnings-1);
  const advantage=state.score[batting]-state.score[fielding];
  const tight=Math.abs(advantage)<=3;
  const countClear=state.count.balls===0&&state.count.strikes===0;
  const suggestions=[];
  // Corredores emergentes: contexto de anotación cercano y mejora material de velocidad.
  if(late&&tight&&countClear&&!kindUsed(state,batting,'PR')){
    for(const base of BASES){
      const runner=state.bases[base];if(!runner)continue;
      const role=state.scouting.defensiveAlignments[batting].playerRoles[runner.playerUid];
      if(!role)continue;
      const options=eligibleBenchForRoleB2513(state,batting,role);
      const best=chooseHighest(options,uid=>state.scouting.physicalProfiles[uid].ratings.speed);
      const speed=state.scouting.physicalProfiles[runner.playerUid]?.ratings.speed??50;
      const gain=(best?.score??-Infinity)-speed;
      if(gain>=15){suggestions.push(proposal(batting,'PR',best.uid,{base,gain:Math.round(gain),priority:110+gain,
        reason:`Corredor en ${base}; velocidad provisional +${Math.round(gain)}; marcador ajustado.`}));break;}
    }
  }
  // PH: el turno está por empezar; no sustituir a alguien a mitad de su conteo.
  // Comparar SOLO atributos parciales, sin usar repertorios ni splits no verificados.
  if(late&&tight&&countClear&&(advantage<0||state.bases.second||state.bases.third)&&!kindUsed(state,batting,'PH')){
    const batter=activeBatter(state),role=state.scouting.defensiveAlignments[batting].playerRoles[batter.playerUid];
    if(role&&!(role==='DH'&&state.scouting?.advancedSubB2517?.dh?.[batting]?.active===true&&
      batter.playerUid===state.scouting.advancedSubB2517.dh[batting].starterUid&&!canRemoveStartingDHB2517(state,batting))){
      const choices=eligibleBenchForRoleB2513(state,batting,role);
      const best=chooseHighest(choices,uid=>{
        const defense=defenseRating(state,uid,role),baseline=effectiveDefense(state,batting,role);
        return benchRating(state,uid)-Math.max(0,baseline-defense)*.20;
      });
      const gain=(best?.score??-Infinity)-benchRating(state,batter.playerUid);
      if(gain>=8)suggestions.push(proposal(batting,'PH',best.uid,{role,gain:+gain.toFixed(1),priority:95+gain,
        reason:`Turno crucial: mejora ofensiva provisional +${gain.toFixed(1)}; puesto ${role} cubierto legalmente.`}));
    }
  }
  // Defensa tardía: preservar ventaja o cubrir al PH/PR entrante si la defensa mejora.
  // El catcher requiere C documental y jamás se recurre a un pitcher ni al DH.
  const defendingLeads=state.score[fielding]>state.score[batting];
  if(late&&countClear&&!kindUsed(state,fielding,'DEFENSE')){
    let best=null;
    for(const role of DEF_ROLES){
      const currentUid=state.scouting.defensiveAlignments[fielding].roleToUid[role];
      const recentEmergent=state.events.some(e=>e.type==='PLAYER_SUBSTITUTED_B2513'&&e.side===fielding&&
        ['PH','PR'].includes(e.kind)&&e.toUid===currentUid);
      if(!defendingLeads&&!recentEmergent)continue;
      const currentScore=effectiveDefense(state,fielding,role);
      const candidate=chooseHighest(eligibleBenchForRoleB2513(state,fielding,role),uid=>defenseRating(state,uid,role));
      if(!candidate)continue;
      const gain=candidate.score-currentScore;
      const minimum=recentEmergent?8:13;
      if(gain<minimum)continue;
      const value=gain+(recentEmergent?12:0);
      if(!best||value>best.value)best={uid:candidate.uid,role,gain,value,cover:recentEmergent};
    }
    if(best)suggestions.push(proposal(fielding,'DEFENSE',best.uid,{role:best.role,gain:+best.gain.toFixed(1),priority:70+best.value,
      chain:best.cover?'PH_PR_TO_DEFENSE_B2514':null,
      reason:best.cover?`Cobertura defensiva posterior a un emergente: ${best.role}, mejora +${best.gain.toFixed(1)}.`:
        `Protección de ventaja: ${best.role}, mejora defensiva provisional +${best.gain.toFixed(1)}.`}));
  }
  return suggestions.sort((a,b)=>b.priority-a.priority||a.side.localeCompare(b.side)||a.kind.localeCompare(b.kind));
}
/** Devuelve UNA propuesta, sin asumir que ambos equipos son de la IA. */
export function adviseManagerB2514(state,{onlyEnabled=false}={}){
  const options=managerProposalsB2514(state).filter(p=>!onlyEnabled||managerAIEnabledB2514(state,p.side));
  return options[0]||null;
}
