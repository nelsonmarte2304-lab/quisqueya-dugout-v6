import {careerPitcherRole} from './career-pitcher-roles.js';
import {tradePlayerOvr} from './trade-evaluation.js';

export const CONTRACT_ROLES=Object.freeze({
  // Bateadores
  estrella:{
    id:'estrella',label:'Estrella',shortLabel:'EST',group:'batter',priority:1,
    expectsDailyPlay:true,benchToleranceDays:2,moralePenalty:6,color:'gold',
    description:'Jugador franquicia; espera jugar casi todos los días como titular indiscutible.'
  },
  titular:{
    id:'titular',label:'Titular',shortLabel:'TIT',group:'batter',priority:2,
    expectsDailyPlay:true,benchToleranceDays:4,moralePenalty:4,color:'amber',
    description:'Regular diario en su posición principal.'
  },
  habitual:{
    id:'habitual',label:'Habitual',shortLabel:'HAB',group:'batter',priority:3,
    expectsDailyPlay:false,benchToleranceDays:6,moralePenalty:3,color:'sky',
    description:'Juega 4–5 veces por semana o alterna como bateador designado/utility.'
  },
  platoon:{
    id:'platoon',label:'Platoon',shortLabel:'PLT',group:'batter',priority:4,
    expectsDailyPlay:false,benchToleranceDays:7,moralePenalty:2,color:'teal',
    description:'Juega principalmente contra lanzadores de mano contraria.'
  },
  depth:{
    id:'depth',label:'Depth',shortLabel:'DPT',group:'batter',priority:5,
    expectsDailyPlay:false,benchToleranceDays:Infinity,moralePenalty:0,color:'muted',
    description:'Suplente / banca de emergencia; acepta tener pocos turnos sin perder moral.'
  },
  prospecto:{
    id:'prospecto',label:'Prospecto',shortLabel:'PRO',group:'batter',priority:6,
    expectsDailyPlay:false,benchToleranceDays:Infinity,moralePenalty:0,color:'emerald',
    description:'Asignado automáticamente a novatos del Draft; enfocado en desarrollo y aprendizaje, no exige titularidad.'
  },

  // Pitchers Abridores
  ace:{
    id:'ace',label:'Ace',shortLabel:'ACE',group:'starter',priority:1,
    expectsDailyPlay:true,benchToleranceDays:7,moralePenalty:5,color:'gold',
    description:'#1 de la rotación; abre el Día Inaugural y cada 5to juego.'
  },
  rotacion_habitual:{
    id:'rotacion_habitual',label:'Rotación habitual',shortLabel:'ROT',group:'starter',priority:2,
    expectsDailyPlay:true,benchToleranceDays:9,moralePenalty:3,color:'amber',
    description:'Abridor regular #2 al #5 de la rotación.'
  },
  emergencia:{
    id:'emergencia',label:'Emergencia',shortLabel:'EMG',group:'starter',priority:3,
    expectsDailyPlay:false,benchToleranceDays:Infinity,moralePenalty:0,color:'muted',
    description:'Abre ante lesiones, dobles carteleras o fatiga; tolera estar en el bullpen o esperar turno.'
  },

  // Bullpen (Relevistas y Cerradores)
  cerrador_estelar:{
    id:'cerrador_estelar',label:'Cerrador estelar',shortLabel:'CL',group:'bullpen',priority:1,
    expectsDailyPlay:true,benchToleranceDays:5,moralePenalty:5,color:'gold',
    description:'Cerrador de confianza para el 9no inning; se molesta si pasa muchos juegos sin lanzar o pierde rescates.'
  },
  preparador:{
    id:'preparador',label:'Preparador',shortLabel:'SU',group:'bullpen',priority:2,
    expectsDailyPlay:true,benchToleranceDays:6,moralePenalty:3,color:'amber',
    description:'Setup man — entra en el 8vo inning para dejar el juego listo al cerrador.'
  },
  intermediarios:{
    id:'intermediarios',label:'Intermediarios',shortLabel:'MR',group:'bullpen',priority:3,
    expectsDailyPlay:false,benchToleranceDays:8,moralePenalty:2,color:'sky',
    description:'Middle relief — suelen lanzar en el 6to y 7mo inning.'
  },
  situacional:{
    id:'situacional',label:'Situacional',shortLabel:'SIT',group:'bullpen',priority:4,
    expectsDailyPlay:false,benchToleranceDays:10,moralePenalty:1,color:'teal',
    description:'Especialista situacional contra zurdos o derechos en momentos clave.'
  },
  relevo_largo:{
    id:'relevo_largo',label:'Relevo largo',shortLabel:'LR',group:'bullpen',priority:5,
    expectsDailyPlay:false,benchToleranceDays:12,moralePenalty:1,color:'indigo',
    description:'Cubre varias entradas cuando el abridor sale temprano.'
  },
  depth_pitcher:{
    id:'depth_pitcher',label:'Depth',shortLabel:'DPT',group:'bullpen',priority:6,
    expectsDailyPlay:false,benchToleranceDays:Infinity,moralePenalty:0,color:'muted',
    description:'Brazo de reserva o mop-up; tolera estar en espera sin perder moral.'
  }
});

export const NO_COMPLAINT_ROLES=new Set(['depth','prospecto','emergencia','depth_pitcher']);

export function isPitcherStarter(player){
  if(!player||player.listedPosition!=='P')return false;
  const pbRole=player.playerUid?careerPitcherRole(player.playerUid):null;
  if(pbRole==='SP')return true;
  if(pbRole==='RP'||pbRole==='CP')return false;
  const stamina=player.legacyRatings?.staminaRating??player.legacyRatings?.stamina??50;
  const roleTag=String(player.pitchingRole??player.role??'').toUpperCase();
  if(roleTag==='SP'||roleTag==='STARTER')return true;
  if(roleTag==='RP'||roleTag==='CL'||roleTag==='RELIEVER')return false;
  return stamina>=58;
}

export function playerRoleGroup(player){
  if(!player||player.listedPosition!=='P')return 'batter';
  return isPitcherStarter(player)?'starter':'bullpen';
}

export function rolesForPlayer(player){
  if(!player||player.listedPosition!=='P'){
    return Object.values(CONTRACT_ROLES).filter(r=>r.group==='batter');
  }
  const pitcherRoles=Object.values(CONTRACT_ROLES).filter(r=>r.group==='starter'||r.group==='bullpen');
  if(player.rolContrato==='prospecto')return [...pitcherRoles,CONTRACT_ROLES.prospecto];
  return pitcherRoles;
}

export function roleMetadata(roleId){
  return CONTRACT_ROLES[roleId]??CONTRACT_ROLES.depth;
}

export function inferContractRole(player,ovrOverride=null,contract=null){
  if(contract?.rookieReserve||player?.draftYear){
    return 'prospecto';
  }
  const ovr=Number.isFinite(ovrOverride)?ovrOverride:(player?.playerUid?(tradePlayerOvr(player.playerUid)??65):65);
  const age=Number(player?.age??25);
  if(!player||player.listedPosition!=='P'){
    if(age<=21&&ovr<66)return 'prospecto';
    if(ovr>=80)return 'estrella';
    if(ovr>=73)return 'titular';
    if(ovr>=68)return 'habitual';
    if(ovr>=64)return 'platoon';
    return 'depth';
  }
  const pbRole=player.playerUid?careerPitcherRole(player.playerUid):null;
  if(pbRole==='SP'||(!pbRole&&isPitcherStarter(player))){
    if(ovr>=80)return 'ace';
    if(ovr>=70)return 'rotacion_habitual';
    return 'emergencia';
  }
  if(pbRole==='CP'){
    return ovr>=78?'cerrador_estelar':'preparador';
  }
  if(ovr>=75)return 'preparador';
  if(ovr>=69)return 'intermediarios';
  if(ovr>=64){
    const stamina=player.legacyRatings?.staminaRating??50;
    return stamina>=52?'relevo_largo':'situacional';
  }
  return 'depth_pitcher';
}

export function playerContractRole(player,contract=null){
  const explicit=contract?.rolContrato??player?.rolContrato;
  const isManual=Boolean(contract?.rolContratoManual||player?.rolContratoManual);
  if(explicit&&Object.hasOwn(CONTRACT_ROLES,explicit)){
    if(!isManual&&player?.listedPosition==='P'){
      const pbRole=player.playerUid?careerPitcherRole(player.playerUid):null;
      const group=CONTRACT_ROLES[explicit].group;
      if((pbRole==='SP'&&group!=='starter'&&explicit!=='prospecto')
        ||(pbRole==='RP'&&(group==='starter'||explicit==='cerrador_estelar'))
        ||(pbRole==='CP'&&group==='starter')){
        return inferContractRole(player,null,contract);
      }
    }
    return explicit;
  }
  return inferContractRole(player,null,contract);
}

export function assignContractRole(career,playerUid,roleId){
  if(!Object.hasOwn(CONTRACT_ROLES,roleId)){
    throw Error('El rol contractual seleccionado no es válido.');
  }
  const player=career?.players?.[playerUid];
  if(!player)throw Error('Jugador no encontrado para asignar rol.');
  const teamUid=career.manager?.currentTeamUid;
  const team=career.teams?.[teamUid];
  const nextPlayers={...career.players,[playerUid]:{...player,rolContrato:roleId,rolContratoManual:true}};
  let nextTeams=career.teams;
  if(team&&team.rosterContracts?.[playerUid]?.length){
    const history=team.rosterContracts[playerUid];
    const lastIdx=history.length-1;
    const updatedHistory=history.map((c,i)=>i===lastIdx?{...c,rolContrato:roleId,rolContratoManual:true}:c);
    nextTeams={...career.teams,[teamUid]:{...team,rosterContracts:{...team.rosterContracts,[playerUid]:updatedHistory}}};
  }
  return {...career,players:nextPlayers,teams:nextTeams};
}

export function renderRolesGuideHtml(){
  const groups=[
    {title:'Bateadores',roles:Object.values(CONTRACT_ROLES).filter(r=>r.group==='batter')},
    {title:'Pitchers Abridores',roles:Object.values(CONTRACT_ROLES).filter(r=>r.group==='starter')},
    {title:'Bullpen (Relevistas y Cerradores)',roles:Object.values(CONTRACT_ROLES).filter(r=>r.group==='bullpen')}
  ];
  return `<details class="roles-guide">
    <summary class="roles-guide-toggle" title="Ver explicación de los roles jerárquicos de plantilla">ℹ️ Guía de Roles</summary>
    <div class="roles-guide-panel">
      <div class="roles-guide-head">
        <strong>Jerarquía de Roles LIDOM</strong>
        <span>Define las expectativas de tiempo de juego, moral en la banca y uso automático del bullpen.</span>
      </div>
      <div class="roles-guide-grid">
        ${groups.map(g=>`<section class="roles-guide-group">
          <h4>${g.title}</h4>
          <ul>
            ${g.roles.map(r=>`<li><span class="role-badge role-${r.color}">${r.label}</span> <span>${r.description}</span></li>`).join('')}
          </ul>
        </section>`).join('')}
      </div>
    </div>
  </details>`;
}
