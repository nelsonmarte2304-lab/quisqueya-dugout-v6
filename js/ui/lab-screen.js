import {pendingRetouchAppealB2524,canResolveRetouchAppealB2523,canResolveTimePlayB2522,makeDemoMatch,applyMatchAction,activeBatter,fieldingSide,battingSide,assertValidMatch,pitcherPitchCounts} from '../engine/match-engine.js';
import {buildBoxScore} from '../scoring/box-score.js';
import {battingOrderHistoryB2515} from '../scoring/batting-order-b2515.js';
import {makeScoutingMatch,scoutingReadiness} from '../engine/scouting-match.js';
import {makeAutoSessionB2510,advanceAutoBatchB2510} from '../engine/auto-simulation-b2510.js';
import {adviseManagerB2514,managerProposalsB2514,managerAIEnabledB2514} from '../engine/manager-ai-b2514.js';
import {adviseReliefB2511,rosterAvailabilityB2511} from '../engine/bullpen-b2511.js';
import {availableBenchB2513,eligibleBenchForRoleB2513} from '../engine/substitutions-b2513.js';
import {FIELD_ROLES} from '../engine/defensive-alignment.js';
import {ADVANCED_SUB_MODEL_B2517,canPinchForRoleB2517,canRemoveStartingDHB2517} from '../engine/advanced-substitutions-b2517.js';
import {DOUBLE_SWITCH_MODEL_B2518} from '../engine/double-switch-b2518.js';

const escape=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const baseNames={first:'1.ª',second:'2.ª',third:'3.ª'};
const statusLabel={PRE_GAME:'SIN EMPEZAR',IN_PROGRESS:'EN CURSO',PAUSED:'PAUSADO',FINISHED:'FINALIZADO'};
const outcomeLabel={FAIR_CONTACT:'Contacto válido (jugada pendiente)',BALL:'Bola',CALLED_STRIKE:'Strike cantado',SWINGING_STRIKE:'Swing fallido',FOUL:'Foul',HBP:'Pelotazo',OUT:'Out de prueba',SINGLE:'Sencillo',DOUBLE:'Doble',TRIPLE:'Triple',HOME_RUN:'Jonrón',GROUND_OUT:'Rodado out',FLY_OUT:'Elevado out',LINE_OUT:'Línea out',INFIELD_FLY:'Infield fly',LINE_DOUBLE_PLAY:'Doble play de línea',DOUBLE_PLAY:'Doble play 6-4-3',TRIPLE_PLAY:'Triple play 5-4-3',FIELDERS_CHOICE:'Jugada de selección',FIELDING_ERROR:'Error de fildeo',SAC_FLY:'Elevado de sacrificio',SAC_BUNT:'Toque de sacrificio'};
const runnerOutcomeLabel={STEAL_SECOND:'Robo de segunda exitoso',STEAL_THIRD:'Robo de tercera exitoso',STEAL_HOME:'Robo de home exitoso',CAUGHT_STEALING_SECOND:'Out robando segunda',CAUGHT_STEALING_THIRD:'Out robando tercera',CAUGHT_STEALING_HOME:'Out robando home',ADVANCE_ON_WILD_PITCH:'Avance por wild pitch',ADVANCE_ON_PASSED_BALL:'Avance por passed ball'};
const eventLabel=e=>{
  if(e.type==='BASE_RUNNING_DECISION'&&e.ignoredAfterWalkOff)return 'Decisión del corredor · Tiro sin efecto por la carrera ganadora.';
  if(e.type==='RETOUCH_APPEAL_OPENED_B2524')return 'Línea atrapada · Apelación en tercera pendiente.';
  if(e.type==='RETOUCH_APPEAL_RESOLVED_B2523'){
    return e.sustained?'Apelación en tercera · Sustituye al tercer out y anula la carrera.':
      'Sin apelación en tercera · El out en primera cierra la entrada y la carrera cuenta.';
  }
  if(e.type==='TIME_PLAY_RESOLVED_B2522'){
    const label=e.scripted?'Jugada de tiempo':'Jugada de tiempo automática';
    if(!e.runCounted)return label+' · Toque primero. La carrera no cuenta.';
    return e.tagCounted?label+' · Home primero. La carrera cuenta.':
      label+' · Home primero. La carrera gana el partido antes del toque.';
  }
  const names={MATCH_STARTED:'Inicio de partido',HALF_STARTED:'Comienza media entrada',HALF_FINISHED:'Media entrada finalizada',MATCH_FINISHED:'Partido finalizado',PITCH_RESOLVED:'Lanzamiento',BALL_IN_PLAY:'Batazo',OUT_RECORDED:'Out',PLATE_APPEARANCE_ENDED:'Fin del turno',RUN_SCORED:'¡Carrera!',BATTER_AWARDED_FIRST:'Primera base concedida',AUTOMATIC_RUNNER_PLACED:'Corredor automático en segunda',MATCH_PAUSED:'Partido pausado',MATCH_RESUMED:'Partido reanudado',PITCHER_CHANGED:'Cambio de lanzador',PLAYER_SUBSTITUTED_B2513:'Sustitución de jugador',DEFENSIVE_POSITIONS_SWAPPED_B2513:'Cambio de posiciones defensivas',BATTER_SUBSTITUTED:'Bateador emergente',PLAYER_AVAILABILITY_CHANGED:'Cambio de disponibilidad',MANAGER_AI_CONTROL_B2514:'Control del dirigente IA',CONTACT_PENDING:'Contacto por resolver',CONTACT_COMPLETED:'Contacto completado',DEFENSIVE_PLAY:'Jugada defensiva',RUNNER_RETIRED:'Corredor retirado',RUNNER_ADVANCED:'Corredor avanzó',RUNNER_EVENT:'Jugada en las bases',DOUBLE_PLAY_DECISION:'Decisión de doble matanza',BASE_RUNNING_DECISION:'Decisión del corredor',DEFENSIVE_SEQUENCE:'Secuencia de fildeo'};
  const originalHit=outcomeLabel[e.originalHitOutcome];
  const detail=e.type==='PITCH_RESOLVED'?`${outcomeLabel[e.outcome]||e.outcome}${e.pitch?' · '+(e.pitch.observedReference?e.pitch.observedReference.name+' (ref. histórica V3.3)':e.pitch.pitchType==='UNSPECIFIED'?'Modelo genérico':({FOUR_SEAM:'Recta 4S',SLIDER:'Slider',CHANGEUP:'Cambio'}[e.pitch.pitchType]||e.pitch.pitchType))+(e.pitch.observedReference?' · media '+Number(e.pitch.observedReference.meanMph).toFixed(1)+' mph (sin verificar)':e.pitch.velocityMph===null?' · velocidad no medida':' '+e.pitch.velocityMph+' mph'):''}`:e.type==='BALL_IN_PLAY'?(typeof originalHit==='string'?outcomeLabel[e.outcome]+' al cierre · batazo simulado como '+originalHit.toLowerCase():outcomeLabel[e.outcome]):e.type==='MATCH_FINISHED'?`Ganador: ${e.winner==='home'?'local':'visitante'}`:e.type==='RUN_SCORED'?`Corredor ${e.runnerUid}`:e.type==='PITCHER_CHANGED'?`Entra ${e.newPitcherUid}`:e.type==='DH_FIELD_TRANSITION_B2517'?`DH pasa a ${e.role}; pitcher entra al turno ${e.slot}. DH perdido definitivamente`:e.type==='DOUBLE_SWITCH_COMPLETED_B2518'?`Doble cambio: lanzador en turno ${e.newPitcherSlot}, ${e.fieldRole} en turno ${e.newFielderSlot}`:e.type==='PITCHER_BATTING_ORDER_B2517'?`Relevo y turno ${e.slot}: bateará ${e.toName}`:e.type==='DEFENSIVE_CHAIN_RETAINED_EMERGENCY_B2517'?`Cobertura ${e.role}: excepción defensiva conservada`:e.type==='PLAYER_SUBSTITUTED_B2513'?`${e.kind} · entra ${e.toName} (puesto ${e.role}, cupo ${e.slot})`:e.type==='DEFENSIVE_POSITIONS_SWAPPED_B2513'?`${e.roleA} ↔ ${e.roleB}`:e.type==='BATTER_SUBSTITUTED'?`Entra ${e.toUid}`:e.type==='DEFENSIVE_PLAY'?`${outcomeLabel[e.outcome]||e.outcome} · ${e.notation}`:e.type==='DEFENSIVE_SEQUENCE'?`${e.notation} · ${e.outsPlanned} out(s) planeado(s)`:e.type==='BASE_RUNNING_DECISION'?`${e.fromBase} → ${e.targetBase}: ${e.choice==='HOLD'?'se queda':e.outcome==='OUT'?'out por tiro':'llega a salvo'}`:e.type==='DOUBLE_PLAY_DECISION'?`${e.firstFielderRole} → ${e.pivotRole} → 1B: ${e.completed?'doble play completo':'tiro tarde, solo un out'}`:e.type==='RUNNER_EVENT'?`${runnerOutcomeLabel[e.outcome]||e.outcome} · ${e.runnerUid||'avance de bases'}${e.requestedOutcome==='ATTEMPT_STEAL_HOME'?' (intento DEMO)':''}`:'';
  return `${names[e.type]||e.type}${detail?' · '+detail:''}`;
};
const btn=(act,title,{id='',disabled=false,primary=false}={})=>`<button type="button" class="button ${primary?'primary':''}" data-act="${act}" ${id?`data-id="${escape(id)}"`:''} ${disabled?'disabled':''}>${escape(title)}</button>`;
export function renderLabScreen(model){const m=model.labMatch;
  if(!m)return `<section class="card"><h2 class="section-title">Laboratorio no disponible</h2><p>No se pudo inicializar un partido de prueba.</p></section>`;
  const isScouting=!!m.scouting;const readiness=model.scoutingData&&model.catalog?scoutingReadiness(model.catalog,model.scoutingData):null;
  const openAppeal=pendingRetouchAppealB2524(m);
  const isPlaying=m.status==='IN_PROGRESS'&&!openAppeal;const pending=!!m.pendingContact;const isStarted=m.status!=='PRE_GAME';const current=activeBatter(m);
  const currentPitcherUid=m.activePitchers[fieldingSide(m)];
  const currentPitchCount=pitcherPitchCounts(m)[currentPitcherUid]??0;
  const reliefAdvice=m.scouting?.bullpenB2511?adviseReliefB2511(m):null;
  const roleRules=m.scouting?.pitcherUseB2512||null;
  const daily=m.scouting?.dailyRosterB2511||null;
  const defending=fieldingSide(m);
  const rosterNames=uid=>model.catalog?.players?.find(p=>p.playerUid===uid)?.name||m.scouting?.pitcherNames?.[uid]||uid;
  const hasPitched=(side,uid)=>m.teams[side].pitcherUid===uid||m.events.some(e=>e.type==='PITCHER_CHANGED'&&e.teamUid===m.teams[side].teamUid&&(e.newPitcherUid===uid||e.previousPitcherUid===uid));
  const usedBench=(side,uid)=>m.events.some(e=>e.type==='PLAYER_SUBSTITUTED_B2513'&&e.side===side&&e.toUid===uid);
  const reserveButton=(side,uid)=>{
    const status=rosterAvailabilityB2511(m,side,uid);
    const onField=m.activePitchers[side]===uid||m.teams[side].lineup.some(p=>p.playerUid===uid);
    return btn('lab-roster-toggle',status.reason==='MANAGER_REST'?'Habilitar':'Reservar',{
      id:`${side}|${uid}`,disabled:!!openAppeal||onField||hasPitched(side,uid)||usedBench(side,uid)||m.status==='FINISHED'||!!model.labAutoBusy});
  };
  const rosterPanel=side=>{
    const slots=daily?.[side]||[],pool=m.scouting?.bullpenB2511?.[side]||[],bench=daily?.bench?.[side]||[];
    return `<details class="lab-issues" id="lab-daily-roster-b2511-${side}"><summary>Disponibilidad de ${escape(m.teams[side].name)} · ${slots.length}/28 · ${pool.filter(uid=>rosterAvailabilityB2511(m,side,uid).available&&!hasPitched(side,uid)).length} relevistas habilitados</summary><p class="small">El dirigente puede reservar relevistas y suplentes antes o durante el partido. Los titulares no pueden bloquearse mientras estén en el terreno, y los lanzadores que ya participaron no pueden reingresar. Las lesiones y suspensiones reales todavía no se registran aquí.</p>
      <div class="scroll-table"><table class="table lab-stat-table"><thead><tr><th>Jugador</th><th>Función</th><th>Estado</th><th>Acción</th></tr></thead><tbody>${[...pool,...bench].map(uid=>`<tr><td>${escape(rosterNames(uid))}</td><td>${pool.includes(uid)?(roleRules?.roles?.[uid]?.classification==='RELIEVER_REFERENCE'?'Relevista (referencia)': 'Relevista provisional · rol sin confirmar'):'Suplente'}</td><td>${rosterAvailabilityB2511(m,side,uid).reason==='MANAGER_REST'?'<strong class="tag warn">DESCANSO DEL DIRIGENTE · BLOQUEADO</strong>':m.teams[side].lineup.some(p=>p.playerUid===uid)?'<strong class="tag good">EN TERRENO</strong>':(hasPitched(side,uid)||usedBench(side,uid))?'Ya participó (sin reingreso)':'Disponible'}</td><td>${reserveButton(side,uid)}</td></tr>`).join('')}</tbody></table></div></details>`;
  };
  const substitution=m.scouting?.substitutionB2513;
  const manager=m.scouting?.managerAIB2514;
  const managerAdvice=manager?adviseManagerB2514(m):null;
  const latestManager=[...m.events].reverse().find(e=>e.type==='PLAYER_SUBSTITUTED_B2513'&&e.decision==='AUTOMATIC_B2514');
  const latestSubstitution=[...m.events].reverse().find(e=>e.type==='PLAYER_SUBSTITUTED_B2513'||e.type==='DEFENSIVE_POSITIONS_SWAPPED_B2513');
  const batting=battingSide(m),battingAlign=m.scouting?.defensiveAlignments?.[batting];
  const battingRole=battingAlign?.playerRoles?.[current.playerUid];
  const advanced=m.scouting?.advancedSubB2517?.model===ADVANCED_SUB_MODEL_B2517?m.scouting.advancedSubB2517:null;
  const pinchChoices=substitution?(advanced?availableBenchB2513(m,batting).filter(uid=>canPinchForRoleB2517(m,batting,uid,battingRole)&&
    !(battingRole==='DH'&&current.playerUid===advanced.dh[batting].starterUid&&!canRemoveStartingDHB2517(m,batting))):eligibleBenchForRoleB2513(m,batting,battingRole)):[];
  const defendingChoices=substitution?availableBenchB2513(m,defending):[];
  const occupied=['first','second','third'].filter(base=>m.bases[base]);
  const runnerOptionsByBase=Object.fromEntries(occupied.map(base=>[base,substitution?(advanced?availableBenchB2513(m,batting).filter(uid=>canPinchForRoleB2517(m,batting,uid,battingAlign?.playerRoles?.[m.bases[base].playerUid])):eligibleBenchForRoleB2513(m,batting,battingAlign?.playerRoles?.[m.bases[base].playerUid])):[]]));
  const firstOccupied=occupied.find(base=>runnerOptionsByBase[base].length)||occupied[0]||null;
  const runnerChoices=runnerOptionsByBase[firstOccupied]||[];
  const allRunnerOptions=substitution?availableBenchB2513(m,batting):[];
  const defensiveRoles=FIELD_ROLES.filter(r=>r!=='DH');
  const optionsFor=(arr,selected)=>arr.map(x=>`<option value="${escape(x)}" ${selected===x?'selected':''}>${escape(rosterNames(x))}</option>`).join('');
  const positionOptions=arr=>arr.map(role=>`<option value="${role}">${role} · ${escape(rosterNames(m.scouting.defensiveAlignments[defending].roleToUid[role]))}</option>`).join('');
  const doubleSwitchBlock=(()=>{
    if(!reliefAdvice||!isPlaying||pending||model.labAutoBusy)return 'Disponible durante un partido activo y sin batazo pendiente.';
    if(advanced?.pending[defending]?.length)return 'Completa primero las sustituciones defensivas pendientes.';
    if(!reliefAdvice.eligibility.allowed)return `Regla de tres bateadores: faltan ${reliefAdvice.eligibility.remaining} apariciones al plato o terminar la media entrada.`;
    if(!reliefAdvice.options.length)return 'No hay relevistas habilitados.';
    return '';
  })();
  const box=buildBoxScore(m);
  const pitcherName=uid=>{
    const fromScout=m.scouting?.pitcherNames?.[uid];
    if(fromScout)return fromScout;
    const fromCatalog=model.catalog?.players?.find(p=>p.playerUid===uid)?.name;
    if(fromCatalog)return fromCatalog;
    for(const side of ['home','away']){
      if(m.teams[side].pitcherUid===uid)return `Abridor de prueba · ${m.teams[side].name}`;
      if(uid.startsWith(`lab_${side}_reliever_`))return `Relevista de prueba · ${m.teams[side].name}`;
    }
    return 'Lanzador sin nombre registrado';
  };
  const pitchReference=m.scouting?.pitchReferences?.[currentPitcherUid]??null;
  const stat=v=>v===null||v===undefined?'—':Number(v).toFixed(3).replace(/^0(?=\.)/,'');
  const decisionText=value=>value==='DERIVED'||value?.startsWith('DERIVED_')?'Acreditada':value==='NONE'||value?.startsWith('NONE_')?'No corresponde':value==='PENDING'?'Por determinar':value?.startsWith('PENDING_')?'Pendiente de anotación oficial':'Sin determinar';
  const roleNames={P:'Lanzador',C:'Receptor','1B':'Primera base','2B':'Segunda base','3B':'Tercera base',SS:'Campocorto',LF:'Jardín izquierdo',CF:'Jardín central',RF:'Jardín derecho',DH:'Designado'};
  const positionNames={...roleNames,DH:'Bateador designado',PH:'Bateador emergente',PR:'Corredor emergente'};
  const positionHeader='<th class="lab-box-position" scope="col" aria-label="Posición">Pos.</th>';
  const positionCell=role=>`<td class="lab-box-position"><abbr title="${escape(positionNames[role]??'Posición sin registrar')}">${escape(role??'—')}</abbr></td>`;
  const batRows=groups=>groups.map(group=>group.participants.map((p,i)=>{
    const b=p.stats,starter=p.isStarter,exited=!p.isCurrent;
    const label=starter?(exited?'<span class="lab-lineup-mark out">Sale</span>':''):
      `<span class="lab-lineup-mark in">Entra${p.entryKind==='PR'?' · Corredor':p.entryKind==='PH'?' · Bateador':p.entryKind==='DEFENSE'?' · Defensa':''}</span>${exited?'<span class="lab-lineup-mark out">Sale</span>':''}`;
    return `<tr class="${starter?'lab-lineup-starter':'lab-lineup-sub'}" data-slot="${group.slot}" data-player-uid="${escape(p.playerUid)}"><td class="lab-lineup-player"><span class="lab-lineup-slot">${i===0?group.slot+'.':''}</span><span class="lab-lineup-identity">${starter?`<strong>${escape(p.name)}</strong>`:`<span>${escape(p.name)}</span>`}<span class="lab-lineup-labels">${label}</span></span></td>${positionCell(p.position)}<td>${b.AB}</td><td>${b.R}</td><td>${b.H}</td><td>${b.RBI}</td><td>${b.BB}</td><td>${b.SO}</td><td>${stat(b.AVG)}</td><td>${stat(b.OPS)}</td></tr>`;
  }).join('')).join('');
  const pitchRows=side=>Object.values(box.pitching[side]).filter(p=>p.NP||p.outs||p.R||p.H||p.BB).map(p=>`<tr><td>${escape(pitcherName(p.playerUid))}</td>${positionCell('P')}<td>${p.IP}</td><td>${p.H}</td><td>${p.R}</td><td>${p.unresolvedER?'Pend.':p.ER}</td><td>${p.BB}</td><td>${p.SO}</td><td>${p.NP}</td><td>${p.W}</td><td>${p.L}</td><td>${p.SV}</td><td>${p.ERA===null?'—':p.ERA.toFixed(2)}</td><td>${p.WHIP===null?'—':p.WHIP.toFixed(2)}</td></tr>`).join('')||'<tr><td colspan="14">Sin lanzadores con eventos</td></tr>';
  const lastSim=[...m.events].reverse().find(e=>e.type==='PITCH_RESOLVED'&&['B22_DEMO','B25_T061_EXPERIMENTAL'].includes(e.model));
  const lastContact=[...m.events].reverse().find(e=>e.type==='CONTACT_COMPLETED'&&e.contact&&Number.isFinite(e.contact.exitVelocityMph)&&Number.isFinite(e.contact.launchAngleDeg));
  const lastDefense=[...m.events].reverse().find(e=>e.type==='DEFENSIVE_SEQUENCE');
  const lastDoublePlay=[...m.events].reverse().find(e=>e.type==='DOUBLE_PLAY_DECISION');
  const lastRunningDecision=[...m.events].reverse().find(e=>e.type==='BASE_RUNNING_DECISION');
  const contactHistory=m.events.filter(e=>e.type==='CONTACT_COMPLETED'&&e.contact&&Number.isFinite(e.contact.exitVelocityMph)&&Number.isFinite(e.contact.launchAngleDeg));
  const physicalCurrent=m.scouting?.physicalProfiles?.[current.playerUid];
  const currentAlignment=m.scouting?.defensiveAlignments?.[fieldingSide(m)];
  const positionAware=['B257_POSITION_AWARE_EXPERIMENTAL_v1','B258_POSITION_AWARE_ARM_INTACT_v1'].includes(m.scouting?.defensivePositioningModel);
  const armIntact=m.scouting?.defensivePositioningModel==='B258_POSITION_AWARE_ARM_INTACT_v1';
  const className={PRIMARY:'Natural',SECONDARY_UNVERIFIED:'Secundaria (V3.3 sin verificar)',EMERGENCY:'EXCEPCIÓN PENALIZADA',DH_ONLY:'Designado (no fildea)'};
  const physicalCoverage=model.physicalData?.distribution||{};

  const sourceShort={LEGACY_NON_VERIFIED:'Legado V3.3',T061_PROVISIONAL:'T-061 provisional',LIDOM_INDIRECT_PROXY:'Histórico indirecto',POSITION_FALLBACK:'Respaldo por posición',COMPOSITE_PROXY:'Proxy mixto'};
  const limit=Math.max(9,m.inning);const inningRows=Array.from({length:limit},(_,i)=>i+1);
  const runs=side=>inningRows.map((inning,i)=>`<td>${m.innings[side][i]??'—'}</td>`).join('');
  const baseBox=(base,pos)=>{const runner=m.bases[base];return `<div class="lab-base lab-base-${pos} ${runner?'occupied':''}" title="${runner?'Ocupada por '+escape(runner.playerUid):'Base vacía'}"><span>${baseNames[base]}</span>${runner?`<small>${runner.automatic?'AUTOMÁTICO':'OCUPADA'}</small>`:''}</div>`;};
  return `<section class="card hero lab-hero"><div class="heading-label">BLOQUE 2.5.13 · EXPERIMENTO T-061 (BLOQUE 2.4 Y BLOQUE 2.3 COMPATIBLES)</div><h2 class="hero-title">Laboratorio de partidos</h2><p>Modo ficticio original y modo experimental de scouting con jugadores reales. <strong>Las probabilidades no están calibradas para LIDOM</strong>. Ambas opciones usan guardado independiente. No altera carreras, OVR, repertorios ni la política de simulación real.</p></section>
  ${model.labStorageError?`<div class="alert error">Guardado de laboratorio no disponible: ${escape(model.labStorageError)}. Aun puedes probar el motor en memoria.</div>`:''}
  ${readiness?`<section class="card lab-scout-panel"><div class="row-head"><h2 class="section-title">B2.5.13 · Enfrentamientos experimentales T-061</h2><span class="tag warn">NO LIDOM JUGABLE</span></div>
    <p class="small">Los nombres y atributos proceden del catálogo V6 y del visor T-061. <strong>El OVR y los repertorios históricos no modifican las probabilidades.</strong> Cuando existen observaciones heredadas V3.3, se muestra el tipo de pitcheo y su <strong>velocidad media histórica sin verificar</strong>, NO la velocidad real de una pelota simulada. En nuevas exhibiciones B2.5.9, los puestos defensivos se forman primero entre TODOS los bateadores elegibles: posición principal, secundaria heredada no verificada y SOLO excepcionalmente fuera de posición con penalización. El catcher requiere posición C registrada y el DH no fildea. <strong>El brazo ARM permanece intacto en posiciones secundarias o excepcionales.</strong> Guardados B2.5.7 anteriores conservan sus reglas previas. Estas alineaciones son de exhibición y no representan alineaciones reales. Las velocidades de salida y ángulos siguen siendo simulaciones, NO mediciones Statcast. Una alineación de exhibición no equivale a un cuadro defensivo real.</p>
    <div class="two-col">
      <label class="field"><span>Visitante</span><select class="control" id="lab-scout-away">${readiness.map(t=>`<option value="${escape(t.teamId)}" ${(model.scoutingAway||'aguilas')===t.teamId?'selected':''}>${escape(t.name)} (${t.battersReady} B / ${t.pitchersReady} P)</option>`).join('')}</select></label>
      <label class="field"><span>Local</span><select class="control" id="lab-scout-home">${readiness.map(t=>`<option value="${escape(t.teamId)}" ${(model.scoutingHome||'licey')===t.teamId?'selected':''}>${escape(t.name)} (${t.battersReady} B / ${t.pitchersReady} P)</option>`).join('')}</select></label>
    </div><div class="button-row">${btn('lab-scout-new','Crear exhibición T-061 (1 entrada)',{primary:true})}${btn('lab-scout-new-long','Crear exhibición T-061 (9 entradas)')}</div>
    <div class="statline"><span class="name">Cobertura de OVR (solo consulta)</span><strong>${model.scoutingData.players.filter(p=>p.ovrReview.value!==null).length} / ${model.scoutingData.players.length}</strong></div>
    <div class="statline"><span class="name">Atributos físicos de SIMULACIÓN</span><strong>${model.physicalData?`${Object.keys(model.physicalData.players).length} / ${model.catalog?.players?.length??Object.keys(model.physicalData.players).length}`:'No disponible (modo B2.5.5)'}</strong></div>
    ${model.positionsData?`<p class="small">Referencias secundarias V3.3 asociadas por identidad exacta: ${model.positionsData.linkedPlayers} jugadores (SIN VERIFICAR). Un juego nuevo usa sus posiciones principales y solo recurre a adaptaciones cuando es necesario.</p>`:`<p class="small">Referencias de posiciones heredadas B2.5.7 no cargadas: las nuevas exhibiciones mantienen temporalmente el motor anterior.</p>`}
    ${model.physicalData?`<p class="small">Seguridad defensiva T-061: ${physicalCoverage.glove?.T061_PROVISIONAL||0} jugadores · velocidad indirecta LIDOM: ${physicalCoverage.speed?.LIDOM_INDIRECT_PROXY||0} · velocidad heredada no verificada: ${physicalCoverage.speed?.LEGACY_NON_VERIFIED||0}. El resto recurre a posición; no hay medición directa de alcance ni brazo para la mayoría.</p>`:''}
    ${isScouting?`<div class="banner">EXHIBICIÓN CON IDENTIDADES REALES · SIN VALIDEZ OFICIAL. Bateador ${escape(current.name)}: OVR de consulta ${m.scouting.playerOVR[current.playerUid]??'Pendiente'} · Contacto ${m.scouting.batters[current.playerUid]?.contacto??'—'} · Disciplina ${m.scouting.batters[current.playerUid]?.disciplina??'—'}. Pitcher ${escape(m.scouting.pitcherNames[currentPitcherUid]||currentPitcherUid)}: control ${m.scouting.pitchers[currentPitcherUid]?.control??'—'}, ponches ${m.scouting.pitchers[currentPitcherUid]?.ponches??'—'}.</div>${pitchReference?`<details class="lab-issues"><summary>Repertorio observado de ${escape(pitcherName(currentPitcherUid))} · V3.3 (SIN VERIFICAR)</summary><p class="small">Velocidades medias y frecuencias históricas; no son velocidades instantáneas, valores aprobados ni modifican las probabilidades.</p>${pitchReference.pitches.map(x=>`<p class="small">${escape(x.name)} · ${x.meanMph.toFixed(1)} mph de media · ${x.observedUsagePct}% observado · n=${x.observedN}</p>`).join('')}</details>`:'<p class="small">Este lanzador no tiene repertorio observado utilizable vinculado de forma segura.</p>'}`:''}
    ${isScouting&&m.scouting.defensiveAlignments?`<details class="lab-issues" open><summary>Cuadro defensivo provisional · ${escape(m.teams[fieldingSide(m)].name)} (defendiendo ahora)</summary><p class="small">Asignaciones T-061 generadas automáticamente, NO son posiciones certificadas ni plantilla real. ${positionAware?`Excepciones penalizadas: ${currentAlignment?.numberOutOfPosition??0} · Secundarias no verificadas: ${currentAlignment?.numberSecondaries??0}. El receptor exige C registrada; DH no fildea. ${armIntact?'Las penalizaciones afectan alcance y guante; ARM conserva su fuerza original.':'Este guardado antiguo conserva las penalizaciones B2.5.7 en alcance, guante y brazo.'}`:`Jugadores adaptados por el motor anterior: ${currentAlignment?.numberOutOfPosition??0}. Este guardado conserva las reglas previas.`}</p><div class="scroll-table"><table class="table lab-stat-table"><thead><tr><th>Puesto asignado</th><th>Jugador</th><th>Posición listada</th><th>Estado</th><th>Penalización</th></tr></thead><tbody>${(currentAlignment?.assignments||[]).map(a=>`<tr><td>${escape(roleNames[a.role]||a.role)}</td><td>${escape(a.name)}</td><td>${escape(a.listedPosition)}</td><td>${a.eligibility==='EMERGENCY'?`<strong class="tag warn">${escape(className[a.eligibility])}</strong>`:escape(className[a.eligibility]||(a.provisional?'Adaptado':'Natural'))}</td><td>${a.penalty?`Alcance −${Math.round(a.penalty.reachPct*100)}%, guante −${Math.round(a.penalty.glovePct*100)}%, ${a.penalty.armPct===0?'brazo 0% (ARM intacto)':'brazo −'+Math.round(a.penalty.armPct*100)+'% (regla antigua)'}`:'—'}</td></tr>`).join('')}</tbody></table></div></details>`:''}
  </section>`:'<div class="alert warn">No se pudo cargar la capa de scouting T-061. Continúa disponible el laboratorio ficticio B2.4.</div>'}
  <div class="card lab-scoreboard" aria-label="Marcador del laboratorio">
    <div class="space-between lab-score-header"><span class="tag ${m.status==='IN_PROGRESS'?'good':'warn'}">${statusLabel[m.status]}</span><strong>${m.status==='FINISHED'?'FINAL':`${m.half==='TOP'?'ALTA':'BAJA'} ${m.inning}.ª`}</strong></div>
    <div class="lab-result"><div><div class="micro">VISITANTES</div><strong>${escape(m.teams.away.name)}</strong></div><span class="lab-runs">${m.score.away}</span><span class="lab-vs">–</span><span class="lab-runs">${m.score.home}</span><div class="lab-home"><div class="micro">LOCALES</div><strong>${escape(m.teams.home.name)}</strong></div></div>
    <div class="scroll-table lab-innings"><table class="table"><thead><tr><th>Equipo</th>${inningRows.map(i=>`<th>${i}</th>`).join('')}<th>C</th></tr></thead><tbody><tr><td>${escape(m.teams.away.name)}</td>${runs('away')}<td><b>${m.score.away}</b></td></tr><tr><td>${escape(m.teams.home.name)}</td>${runs('home')}<td><b>${m.score.home}</b></td></tr></tbody></table></div>
  </div>
  <section class="card lab-batted-summary" id="lab-batted-ball-report" aria-label="Velocidad y ángulo del último batazo">
    <div class="row-head"><h2 class="section-title">Último batazo · velocidad y ángulo</h2><span class="tag warn">${isScouting?'SIMULACIÓN PROVISIONAL':'SIMULACIÓN DEMO'}</span></div>
    <div class="lab-batted-highlights">
      <div class="lab-batted-metric"><span class="micro">VELOCIDAD DE SALIDA</span><strong>${lastContact?`${lastContact.contact.exitVelocityMph} <small>mph</small>`:'—'}</strong></div>
      <div class="lab-batted-metric"><span class="micro">ÁNGULO DE SALIDA</span><strong>${lastContact?`${lastContact.contact.launchAngleDeg}<small>°</small>`:'—'}</strong></div>
    </div>
    <p class="small">${lastContact?`<strong>${escape(outcomeLabel[lastContact.outcome]||lastContact.outcome)}</strong> · ${escape(lastContact.contact.trajectory)} / ${escape(lastContact.contact.sector)}. Datos simulados, no medidos.${lastContact.contact.fielderName?` Defensor: ${escape(lastContact.contact.fielderName)} (${escape(lastContact.contact.fielderAssignedRole?roleNames[lastContact.contact.fielderAssignedRole]||lastContact.contact.fielderAssignedRole:lastContact.contact.fielderPosition)}${lastContact.contact.fielderAssignedRole?', asignación provisional':''}), alcance ${lastContact.contact.defenderRangeDemo}/99, seguridad ${lastContact.contact.defenderGloveDemo}/99 y brazo ${lastContact.contact.defenderArmDemo}/99 (valores provisionales).${lastContact.contact.positionEligibility?` Puesto: ${escape(className[lastContact.contact.positionEligibility]||lastContact.contact.positionEligibility)}${lastContact.contact.positionPenalty?' (alcance y guante penalizados; '+(lastContact.contact.positionPenalty.armPct===0?'ARM intacto':'ARM sujeto a regla histórica B2.5.7')+')':''}.`:''}`:''}`:'Todavía no hay un batazo simulado. Pulsa «Simular batazo + fildeo (1 clic)» en los controles del laboratorio para generar el primero.'}</p>
    ${lastContact?.contact?.estimatedHangTimeSec?`<div class="lab-flight-viz" role="img" aria-label="Esquema orientativo de trayectoria: ${lastContact.contact.launchAngleDeg} grados, ${lastContact.contact.estimatedDistanceFt} pies estimados"><svg viewBox="0 0 360 110" width="100%" height="110" aria-hidden="true" focusable="false"><path d="M12 99 L346 99" stroke="currentColor" opacity=".35" stroke-width="1.5"/><path d="M12 99 Q${Math.round(70+Math.min(230,lastContact.contact.estimatedDistanceFt*.47))} ${Math.round(Math.max(12,94-(lastContact.contact.launchAngleDeg+15)*1.08))} ${Math.round(35+Math.min(300,lastContact.contact.estimatedDistanceFt*.73))} 99" fill="none" stroke="#eab308" stroke-width="3" stroke-dasharray="7 4"/><circle cx="12" cy="99" r="4" fill="#eab308"/></svg><p class="small">Trayectoria ilustrativa · ${lastContact.contact.estimatedDistanceFt} pies · ${lastContact.contact.estimatedHangTimeSec} s estimados. No está a escala ni es una medición.</p></div>`:''}
  </section>
  ${m.scouting?.defensiveDecisionModel?`<section class="card" id="lab-defensive-sequence-b259"><div class="row-head"><h2 class="section-title">Bloque 2.5.9 · decisiones defensivas y corredores</h2><span class="tag warn">PROVISIONAL</span></div>
  <p class="small">Secuencias y tiros estimados: NO son anotaciones oficiales ni probabilidades calibradas. ARM conserva su valor físico íntegro, también fuera de posición. Los datos originales permanecen intactos.</p>
  ${lastDefense?`<div class="statline"><span class="name">Última jugada</span><strong>${escape(lastDefense.notation)} · ${escape(outcomeLabel[lastDefense.outcome]||lastDefense.outcome)}</strong></div><div class="statline"><span class="name">Tiros simulados</span><strong>${lastDefense.throws?.length?lastDefense.throws.map(t=>`${escape(t.fromRole)} → ${escape(t.toRole)}`).join(' · '):'Sin tiro entre defensores'}</strong></div>`:'<p class="small">Simula un batazo para ver tiros, asistencias, outs y decisiones de corredores.</p>'}
  ${lastDoublePlay?`<div class="statline"><span class="name">Último intento de doble play</span><strong>${escape(lastDoublePlay.firstFielderRole)} → ${escape(lastDoublePlay.pivotRole)} → 1B · ${lastDoublePlay.completed?'Dos outs':'Un out, tiro tarde'} · ARM del relevo ${lastDoublePlay.pivotArmUsed}/99</strong></div>`:''}
  ${lastRunningDecision?`<div class="statline"><span class="name">Última decisión del corredor</span><strong>${escape(lastRunningDecision.ignoredAfterWalkOff?'Tiro sin efecto por la carrera ganadora':lastRunningDecision.choice==='HOLD'?'Se queda':lastRunningDecision.outcome==='OUT'?'Intentó avanzar · out':'Intentó avanzar · llegó a salvo')} · ${escape(lastRunningDecision.fromBase)} → ${escape(lastRunningDecision.targetBase)} · velocidad ${lastRunningDecision.runnerSpeedUsed}/99 contra ARM ${lastRunningDecision.fielderArmUsed}/99</strong></div>`:''}
  ${['home','away'].map(side=>`<h3 class="lab-subtitle">Fildeo de ${escape(m.teams[side].name)} · ${box.fielding[side].PO} PO, ${box.fielding[side].A} A, ${box.fielding[side].E} E · ${box.fielding[side].DP} DP</h3><div class="scroll-table"><table class="table lab-stat-table"><thead><tr><th>Defensor</th><th>Puesto</th><th>PO</th><th>A</th><th>E</th><th>DP</th></tr></thead><tbody>${Object.values(box.fielding[side].players).length?Object.values(box.fielding[side].players).map(f=>`<tr><td>${escape(f.name)}</td><td>${escape(f.role)}</td><td>${f.PO}</td><td>${f.A}</td><td>${f.E}</td><td>${f.DP}</td></tr>`).join(''):'<tr><td colspan="6">Todavía no hay jugadas defensivas registradas.</td></tr>'}</tbody></table></div>`).join('')}</section>`:''}
  <div class="dashboard-grid lab-grid"><section class="card"><div class="row-head"><h2 class="section-title" style="margin:0">Estado del enfrentamiento</h2><span class="tag">DE PRUEBA</span></div><div class="lab-diamond">${baseBox('second','second')}${baseBox('third','third')}${baseBox('first','first')}<div class="lab-homeplate">HOME</div></div>
    <div class="lab-counts"><div><div class="micro">BOLAS</div><strong>${m.count.balls}</strong></div><div><div class="micro">STRIKES</div><strong>${m.count.strikes}</strong></div><div><div class="micro">OUTS</div><strong>${m.outs}</strong></div></div>
    <div class="statline"><span class="name">Bateador</span><strong>${escape(current.name)}</strong></div>
    ${physicalCurrent?`<div class="statline"><span class="name">Velocidad del bateador</span><strong>${physicalCurrent.ratings.speed}/99 · ${escape(sourceShort[physicalCurrent.provenance.speed.sourceClass]||'Provisional')}</strong></div><div class="statline"><span class="name">Poder de contacto</span><strong>${physicalCurrent.ratings.power}/99 · ${escape(sourceShort[physicalCurrent.provenance.power.sourceClass]||'Provisional')}</strong></div>`:''}
    <div class="statline"><span class="name">Lanzador actual</span><strong>${escape(pitcherName(currentPitcherUid))}</strong></div>
    <div class="statline"><span class="name">Turno de bateo</span><strong>${m.battingOrderIndex[battingSide(m)]+1}.º</strong></div>
    <div class="statline"><span class="name">Lanzamientos del pitcher actual</span><strong>${currentPitchCount}</strong></div>
    ${pending?'<div class="alert warn"><strong>Contacto válido pendiente:</strong> simula trayectoria y fildeo o elige una jugada manual. No se lanzará otra pelota hasta resolverlo.</div>':''}
    ${lastSim?`<div class="lab-pitch-detail"><div class="micro">ÚLTIMO LANZAMIENTO AUTOMÁTICO · ${isScouting?'T-061 EXPERIMENTAL':'MODELO DEMO'}</div><div class="statline"><span class="name">Referencia del pitcheo</span><strong>${lastSim.pitch.observedReference?`${escape(lastSim.pitch.observedReference.name)} · ${Number(lastSim.pitch.observedReference.meanMph).toFixed(1)} mph (media observada V3.3, sin verificar)`:lastSim.pitch.velocityMph===null?'Modelo genérico · velocidad no disponible':escape(({FOUR_SEAM:'Recta 4S',SLIDER:'Slider',CHANGEUP:'Cambio'}[lastSim.pitch.pitchType]||lastSim.pitch.pitchType))+' · '+lastSim.pitch.velocityMph+' mph'}</strong></div><div class="statline"><span class="name">Modelo</span><strong>${lastSim.pitch.observedReference?'Referencias V3.3 informativas; cálculo genérico':'Experimental; sin repertorio confirmado'}</strong></div><div class="statline"><span class="name">Ubicación</span><strong>${lastSim.pitch.actualZone==='IN_ZONE'?'En zona':'Fuera de zona'}</strong></div><div class="statline"><span class="name">Resultado</span><strong>${escape(outcomeLabel[lastSim.outcome]||lastSim.outcome)}</strong></div></div>`:''}
    ${lastContact?`<div class="lab-pitch-detail"><div class="micro">ÚLTIMO BATAZO · ${['B256_POSITIONED_PROVISIONAL','B257_POSITION_AWARE_PROVISIONAL','B258_POSITION_AWARE_ARM_INTACT_PROVISIONAL'].includes(lastContact.model)?'TRAYECTORIA + POSICIONES PROVISIONALES'+(lastContact.model==='B258_POSITION_AWARE_ARM_INTACT_PROVISIONAL'?' · ARM INTACTO B2.5.8':lastContact.model==='B257_POSITION_AWARE_PROVISIONAL'?' · REGLAS HISTÓRICAS B2.5.7':''):lastContact.model==='B255_PHYSICAL_PROVISIONAL'?'ATRIBUTOS INDIVIDUALES PROVISIONALES':lastContact.model==='B252_SCOUTING_PROVISIONAL'?'MODELO FICTICIO PROVISIONAL T-061':'MODELO B2.3 DEMO'}</div><div class="statline"><span class="name">Tipo</span><strong>${escape(lastContact.contact.trajectory)} · ${escape(lastContact.contact.sector)}</strong></div><div class="statline"><span class="name">Velocidad de salida (simulada)</span><strong>${lastContact.contact.exitVelocityMph} mph</strong></div><div class="statline"><span class="name">Ángulo de salida (simulado)</span><strong>${lastContact.contact.launchAngleDeg}°</strong></div><div class="statline"><span class="name">Jugada resultante</span><strong>${escape(outcomeLabel[lastContact.outcome]||lastContact.outcome)}</strong></div>${lastContact.contact.estimatedHangTimeSec?`<div class="statline"><span class="name">Distancia / tiempo de vuelo estimados</span><strong>${lastContact.contact.estimatedDistanceFt} pies · ${lastContact.contact.estimatedHangTimeSec} s (heurística)</strong></div>`:''}</div>`:''}
  </section><section class="card"><h2 class="section-title">Controles del laboratorio</h2>
    <div class="button-row lab-buttons">${btn('lab-start','Iniciar partido',{disabled:m.status!=='PRE_GAME',primary:true})}${btn('lab-pause','Pausar',{disabled:!isPlaying})}${btn('lab-resume','Reanudar',{disabled:m.status!=='PAUSED'})}</div>
    <hr class="separator"><div class="micro" style="margin-bottom:10px">${isScouting?'B2.5.6 · Probabilidades experimentales':'BLOQUE 2.2 · Lanzamiento probabilístico DEMO'}</div>
    <p class="small">Elige estrategia y pitcheo. ${isScouting?'Usa contacto, disciplina, evitar ponches, control y ponches; no utiliza OVR, velocidad ni repertorio.':'Arquetipos ficticios; porcentajes de prueba.'} <strong>Coeficientes no calibrados para LIDOM.</strong></p>
    <label class="field"><span>Ubicación objetivo</span><select class="control" id="lab-target"><option value="ZONE" ${model.labSimulationTarget==='ZONE'?'selected':''}>Zona de strike</option><option value="EDGE" ${(model.labSimulationTarget||'EDGE')==='EDGE'?'selected':''}>Esquina / borde</option><option value="CHASE" ${model.labSimulationTarget==='CHASE'?'selected':''}>Provocar swing fuera de zona</option></select></label>
    <label class="field"><span>Estrategia del bateador</span><select class="control" id="lab-approach"><option value="NORMAL" ${(model.labApproach||'NORMAL')==='NORMAL'?'selected':''}>Normal</option><option value="PATIENT" ${model.labApproach==='PATIENT'?'selected':''}>Paciente</option><option value="AGGRESSIVE" ${model.labApproach==='AGGRESSIVE'?'selected':''}>Agresivo</option></select></label>
    <div class="button-row lab-buttons">${[['AUTO','Auto'],['FOUR_SEAM','Recta 4S'],['SLIDER','Slider'],['CHANGEUP','Cambio']].map(([value,label])=>btn('lab-sim',label,{id:value,disabled:!isPlaying||pending||(isScouting&&value!=='AUTO'),primary:value==='AUTO'})).join('')}</div>
    <hr class="separator"><div class="micro" style="margin-bottom:12px">Lanzamiento explícito (pruebas B2.1)</div><div class="button-row lab-buttons">
    ${[['BALL','Bola'],['CALLED_STRIKE','Strike cantado'],['SWINGING_STRIKE','Swing fallido'],['FOUL','Foul'],['HBP','Pelotazo']].map(([value,label])=>btn('lab-pitch',label,{id:value,disabled:!isPlaying||pending})).join('')}</div>
    <hr class="separator"><div class="micro" style="margin-bottom:12px">${pending?'Completar contacto pendiente (sin lanzamiento adicional)':'Resultado de batazo predefinido'}</div><div class="button-row lab-buttons">
    <div class="lab-auto-contact" id="lab-contact-controls">
      ${btn('lab-contact-auto',isScouting?'Simular batazo + fildeo (1 clic · PROVISIONAL)':'Simular batazo + fildeo (1 clic · DEMO)',{disabled:!!openAppeal||m.status==='PAUSED'||m.status==='FINISHED',primary:true})}
      <p class="small" id="lab-contact-guidance">${m.status==='FINISHED'?'Partido finalizado: crea una exhibición nueva para simular más batazos.':m.status==='PAUSED'?'Partido pausado: pulsa Reanudar para habilitar esta acción.':pending?'Contacto pendiente: el botón resuelve el fildeo sin lanzar otra pelota.':m.status==='PRE_GAME'?'Prueba rápida: el botón inicia la exhibición, genera un contacto guionizado y resuelve el fildeo.':'Pulsa para generar un contacto guionizado y simular su fildeo inmediatamente. No necesitas esperar un contacto aleatorio.'} Los atributos son provisionales individuales o de respaldo según la fuente; velocidad de salida y ángulo son simulados, nunca mediciones Statcast.</p>
    </div>
    ${[['OUT','Out'],['SINGLE','Sencillo'],['DOUBLE','Doble'],['TRIPLE','Triple'],['HOME_RUN','Jonrón']].map(([value,label])=>btn('lab-play',label,{id:value,disabled:!isPlaying,primary:value==='HOME_RUN'})).join('')}</div>
    ${reliefAdvice?`<div class="lab-bullpen-panel" id="lab-bullpen-b2511">
      <h3 class="lab-subtitle">Bloque 2.5.12 · Bullpen, tres bateadores y abridores protegidos</h3>
      <p class="small">Roster diario experimental de hasta 28 jugadores por equipo (no oficial), con bullpen de tamaño variable según los puestos disponibles. No acredita nacionalidad, lesiones ni suspensiones; la limitación de importados requiere verificación en la carrera principal. La resistencia T-061 es provisional. No altera ARM, OVR ni repertorios.</p>
      ${daily?`<div class="statline"><span class="name">Roster diario experimental · hasta 28 por equipo</span><strong>${daily.home.length} locales · ${daily.away.length} visitantes</strong></div>${['home','away'].map(rosterPanel).join('')}`:''}
      <div class="statline"><span class="name">Lanzador que está defendiendo</span><strong>${escape(pitcherName(currentPitcherUid))}</strong></div>
      <div class="statline"><span class="name">Lanzamientos / umbral orientativo</span><strong>${reliefAdvice.signals.pitches} / ${reliefAdvice.signals.advisoryLimit}</strong></div>
      <div class="statline"><span class="name">Rivales frente a este pitcher (simulados)</span><strong>${reliefAdvice.signals.hits} H · ${reliefAdvice.signals.walks} BB · ${reliefAdvice.signals.hbp} HBP · ${reliefAdvice.signals.runs} C</strong></div>
      ${roleRules?`<div class="statline"><span class="name">Regla de tres bateadores</span><strong>${reliefAdvice.eligibility.allowed?(reliefAdvice.eligibility.betweenInnings?'Se permite relevo al cerrar la media entrada':`Cumplida · ${reliefAdvice.eligibility.faced} PA`):`BLOQUEADO · ${reliefAdvice.eligibility.faced}/3 PA · faltan ${reliefAdvice.eligibility.remaining}`}</strong></div>
      <div class="statline"><span class="name">Abridores protegidos para la rotación</span><strong>${roleRules.protectedRotation.home.length} locales · ${roleRules.protectedRotation.away.length} visitantes (roles provisionales)</strong></div>
      <div class="statline"><span class="name">Sin rol confirmado (no ofertados como relevistas)</span><strong>${roleRules.uncertainExcluded.home.length} locales · ${roleRules.uncertainExcluded.away.length} visitantes</strong></div>
      <details class="lab-issues"><summary>Ver abridores protegidos de cada equipo</summary><p class="small">${['home','away'].map(side=>escape(m.teams[side].name)+': '+(roleRules.protectedRotation[side].map(rosterNames).map(escape).join(', ')||'sin otro abridor clasificado')).join(' | ')}. Referencias de roles sin verificación individual.</p></details>
      <p class="small">Regla de 3 <strong>apariciones al plato completas</strong>, o final de la media entrada; excepción médica solo con lesión incapacitante acreditada (sin lesiones inventadas). Los abridores identificados y jugadores de rol desconocido no aparecen en el bullpen. <strong>No hay calendario ni fatiga entre partidos todavía.</strong> Roles LIDOM indirectos y legado V3.3 sin verificación individual.</p>`:''}
      <div class="statline"><span class="name">Consejo de relevo</span><strong>${reliefAdvice.reasons.length?escape(reliefAdvice.reasons.join(' / ').replaceAll('_',' ')):'Continuar con el lanzador por ahora'}</strong></div>
      <div class="lab-bullpen-options">${reliefAdvice.options.length?reliefAdvice.options.map(uid=>btn('lab-bullpen-change','Entrar: '+pitcherName(uid)+' · control '+m.scouting.pitchers[uid].control+' / K '+m.scouting.pitchers[uid].ponches,{id:uid,disabled:!isPlaying||pending||!reliefAdvice.eligibility.allowed})).join(''):'<p class="small">No quedan relevistas habilitados o el guardado no tiene bullpen.</p>'}</div>
      <label class="lab-bullpen-toggle"><input type="checkbox" id="lab-bullpen-auto" ${model.labBullpenAuto?'checked':''} ${openAppeal||m.status==='FINISHED'?'disabled':''}/> Permitir cambios automáticos entre bateadores durante Híbrido / Rápido</label>
      <p class="small">Esta opción empieza desactivada. Los cambios automáticos se realizan únicamente entre bateadores y se registran como eventos. Se conserva el conteo de bolas/strikes al realizar un cambio manual. Si no hay relevistas disponibles, el partido continúa.</p>
    </div>`:''}
    ${substitution?`<section class="lab-bullpen-panel" id="lab-substitutions-b2513" aria-label="Sustituciones de jugadores B2.5.13">
      <h3 class="lab-subtitle">Bloque 2.5.13 · Sustituciones ofensivas y defensivas</h3>
      ${latestSubstitution?`<div class="banner"><strong>Último cambio:</strong> ${latestSubstitution.type==='PLAYER_SUBSTITUTED_B2513'?`${escape(latestSubstitution.toName)} entra por ${escape(rosterNames(latestSubstitution.fromUid))} · ${latestSubstitution.kind} · puesto ${escape(latestSubstitution.role)}. Sitio en el orden ${latestSubstitution.slot}.`:`${escape(rosterNames(latestSubstitution.playerA))} y ${escape(rosterNames(latestSubstitution.playerB))} intercambiaron ${latestSubstitution.roleA} / ${latestSubstitution.roleB} sin alterar el orden al bate.`}</div>`:''}
      <p class="small">Solo suplentes habilitados del roster diario experimental (máximo 28). Un jugador que sale NO puede reingresar. El cupo en el orden al bate se conserva; DH no fildea y no cambia de posición. Las emergencias afectan alcance y guante, <strong>nunca ARM</strong>. La IA puede realizar sustituciones estratégicas solamente cuando el usuario la habilita para ese equipo. En B2.5.17 se permite un emergente con cobertura defensiva posterior.</p>
      <div class="statline"><span class="name">Suplentes habilitados</span><strong>${availableBenchB2513(m,'away').length} visitantes · ${availableBenchB2513(m,'home').length} locales</strong></div>
      <h4 class="lab-subtitle">Bateador emergente (PH) · ${escape(m.teams[batting].name)}</h4>
      <p class="small">Sustituye a ${escape(current.name)} en el turno ${m.battingOrderIndex[batting]+1} (${battingRole||'—'}). Conserva el conteo de bolas y strikes.</p>
      <div class="two-col"><label class="field"><span>Suplente para batear</span><select id="lab-sub-ph-player" class="control">${optionsFor(pinchChoices)}</select></label><div class="field">${btn('lab-sub-ph','Introducir bateador emergente',{disabled:!isPlaying||pending||!pinchChoices.length})}</div></div>
      <h4 class="lab-subtitle">Corredor emergente (PR)</h4>
      <p class="small">El corredor entrante conserva la responsabilidad estadística del pitcher y la procedencia del corredor al que reemplaza.</p>
      <div class="two-col"><label class="field"><span>Corredor a sustituir</span><select id="lab-sub-pr-base" class="control">${occupied.map(k=>`<option value="${k}" ${k===firstOccupied?'selected':''}>${baseNames[k]} · ${escape(rosterNames(m.bases[k].playerUid))}</option>`).join('')}</select></label><label class="field"><span>Suplente corredor</span><select id="lab-sub-pr-player" class="control">${allRunnerOptions.map(uid=>`<option value="${escape(uid)}" data-bases="${occupied.filter(base=>runnerOptionsByBase[base].includes(uid)).join(',')}" ${runnerChoices.includes(uid)?'':'disabled'} ${uid===runnerChoices[0]?'selected':''}>${escape(rosterNames(uid))}</option>`).join('')}</select></label></div>
      <div class="button-row">${btn('lab-sub-pr','Introducir corredor emergente',{disabled:!isPlaying||pending||!runnerChoices.length})}</div>
      <h4 class="lab-subtitle">Sustitución defensiva · ${escape(m.teams[defending].name)}</h4>
      <div class="two-col"><label class="field"><span>Puesto a sustituir</span><select id="lab-sub-defense-role" class="control">${positionOptions(defensiveRoles)}</select></label><label class="field"><span>Suplente defensor</span><select id="lab-sub-defense-player" class="control">${optionsFor(defendingChoices)}</select></label></div>
      <div class="button-row">${btn('lab-sub-defense','Realizar sustitución defensiva',{disabled:!isPlaying||pending||!defendingChoices.length})}</div>
      <h4 class="lab-subtitle">Cambiar posiciones sin cambiar bateadores</h4>
      <div class="two-col"><label class="field"><span>Primera posición</span><select id="lab-sub-swap-a" class="control">${positionOptions(defensiveRoles)}</select></label><label class="field"><span>Segunda posición</span><select id="lab-sub-swap-b" class="control">${positionOptions(defensiveRoles.slice(1))}</select></label></div>
      <div class="button-row">${btn('lab-sub-swap','Intercambiar posiciones',{disabled:!isPlaying||pending})}</div>
      <p class="small">Los cambios se guardan como eventos del partido. Catcher exige C registrada; el sistema rechaza acciones ilegales y explica el motivo.</p>
    </section>`:''}
    ${advanced?`<section class="lab-bullpen-panel" id="lab-advanced-b2517" aria-label="Sustituciones encadenadas y bateador designado">
      <h3 class="lab-subtitle">Bloque 2.5.18 · Sustituciones encadenadas y DH</h3>
      <p class="small">Un emergente puede batear o correr sin estar preparado para su puesto defensivo. El equipo debe completar la cobertura antes de volver a defender: <strong>un jugador sin C jamás recibe lanzamientos</strong>. Si se pierde el DH, el pitcher entra al orden ofensivo con atributos de bateo ficticios de laboratorio, nunca datos reales. ARM permanece íntegro.</p>
      ${['away','home'].map(side=>`<div class="statline"><span class="name">${escape(m.teams[side].name)} · bateador designado</span><strong>${advanced.dh[side].active?'DH VIGENTE':'DH PERDIDO · pitcher batea'}</strong></div>`).join('')}
      ${advanced.pending[batting].length?advanced.pending[batting].map(q=>`<div class="banner">Cobertura pendiente ${escape(m.teams[batting].name)} · ${escape(q.role)} · emergente ${escape(rosterNames(q.uid))}. ${q.required?'Receptor C obligatorio antes de defender.':'Si no hay defensor natural, se conserva la excepción penalizada.'}</div>`).join(''): '<p class="small">No hay coberturas defensivas pendientes del equipo al bate.</p>'}
      ${advanced.pending[batting].length?`<div class="two-col"><label class="field"><span>Cobertura pendiente</span><select class="control" id="lab-chain-role">${advanced.pending[batting].map(q=>`<option value="${q.role}">${q.role} · ${escape(rosterNames(q.uid))}</option>`).join('')}</select></label><label class="field"><span>Suplente defensor</span><select class="control" id="lab-chain-player">${eligibleBenchForRoleB2513(m,batting,advanced.pending[batting][0].role).map(uid=>`<option value="${escape(uid)}">${escape(rosterNames(uid))}</option>`).join('')}</select></label></div><div class="button-row">${btn('lab-chain-cover','Completar cadena defensiva',{disabled:!isPlaying||pending||!eligibleBenchForRoleB2513(m,batting,advanced.pending[batting][0].role).length})}</div>`:''}
      <h4 class="lab-subtitle">Pérdida del DH · ${escape(m.teams[defending].name)} (equipo a la defensa)</h4>
      ${!canRemoveStartingDHB2517(m,defending)&&advanced.dh[defending].active?`<div class="banner">El DH titular todavía no completó su primera aparición al plato; no puedes retirarlo ni moverlo a la defensa salvo cambio del pitcher rival.</div>`:''}
      <p class="small">Mover al DH a una posición defensiva elimina el DH definitivamente. El lanzador entra en el puesto ofensivo del jugador sustituido. Acción excepcional e irreversible; el receptor C no se improvisa.</p>
      ${advanced.dh[defending].active?`<div class="two-col"><label class="field"><span>Puesto que ocupará el DH</span><select class="control" id="lab-dh-defense-role">${FIELD_ROLES.filter(r=>r!=='DH'&&
        (r!=='C'||m.scouting.physicalProfiles[m.scouting.defensiveAlignments[defending].roleToUid.DH].position==='C'||
        m.scouting.substitutionB2513.secondaryPositions[m.scouting.defensiveAlignments[defending].roleToUid.DH].includes('C'))).map(r=>`<option value="${r}">${r} · sale ${escape(rosterNames(m.scouting.defensiveAlignments[defending].roleToUid[r]))}</option>`).join('')}</select></label><div class="field">${btn('lab-dh-to-field','Pasar DH a la defensa · perder DH',{disabled:!isPlaying||pending||!canRemoveStartingDHB2517(m,defending)})}</div></div>`:'<p class="banner">El DH ya se perdió en este partido; no puede restablecerse.</p>'}
      <p class="small">Modelo T-061 experimental. Casos de jugadores bidireccionales y dobles cambios complejos requieren auditoría específica.</p>
    </section>`:''}
    ${m.scouting?.doubleSwitchB2518?.model===DOUBLE_SWITCH_MODEL_B2518?`<section class="lab-bullpen-panel" id="lab-double-switch-b2518" aria-label="Doble cambio experimental">
      <h3 class="lab-subtitle">Bloque 2.5.18 · Doble cambio (sin DH)</h3>
      <p class="small">Sustituye al pitcher y a un defensor <strong>en una misma decisión</strong>. El nuevo relevista hereda el turno del defensor que sale; el nuevo defensor ocupa el turno anterior del pitcher. Solo cuando el equipo <strong>ya perdió el DH</strong>. Se respeta la regla de los tres bateadores, el roster de 28, los bloqueos y ARM intacto.</p>
      ${advanced.dh[defending].active?'<div class="banner">No disponible mientras el DH esté vigente. Primero debe perderse conforme a las reglas del béisbol.</div>':`<div class="statline"><span class="name">${escape(m.teams[defending].name)} · lugar del pitcher actual</span><strong>Turno ${advanced.dh[defending].pitcherSlot+1}</strong></div>
      <div class="two-col"><label class="field"><span>Defensor que sale</span><select id="lab-double-role" class="control">${['LF',...FIELD_ROLES.filter(r=>r!=='DH'&&r!=='LF')].map(r=>`<option value="${r}">${r} · ${escape(rosterNames(m.scouting.defensiveAlignments[defending].roleToUid[r]))}</option>`).join('')}</select></label>
      <label class="field"><span>Defensor que entra</span><select id="lab-double-fielder" class="control">${availableBenchB2513(m,defending).map(uid=>{
        const roles=defensiveRoles.filter(role=>eligibleBenchForRoleB2513(m,defending,role).includes(uid));
        return `<option value="${escape(uid)}" data-roles="${roles.join(',')}" ${roles.includes('LF')?'':'disabled'}>${escape(rosterNames(uid))}</option>`;
      }).join('')}</select></label></div>
      <div class="two-col"><label class="field"><span>Relevista que entra</span><select id="lab-double-pitcher" class="control">${reliefAdvice.options.map(uid=>`<option value="${escape(uid)}">${escape(pitcherName(uid))}</option>`).join('')}</select></label><div class="field" ${doubleSwitchBlock?'data-double-switch-blocked':''}>${btn('lab-double-switch','Realizar doble cambio',{disabled:!!doubleSwitchBlock||!eligibleBenchForRoleB2513(m,defending,'LF').length})}</div></div>
      ${doubleSwitchBlock?`<p class="small">${escape(doubleSwitchBlock)}</p>`: ''}
      <p class="small">Selecciona un defensor habilitado para la posición elegida; el motor impedirá un receptor sin C. <strong>Los atributos de bateo del pitcher siguen siendo ficticios.</strong> El historial y el box score registran ambos cambios.</p>`}
      ${[...m.events].reverse().filter(e=>e.type==='DOUBLE_SWITCH_COMPLETED_B2518').slice(0,3).map(e=>`<div class="statline"><span class="name">${escape(m.teams[e.side].name)} · doble cambio</span><strong>Nuevo pitcher turno ${e.newPitcherSlot} · nuevo ${escape(e.fieldRole)} turno ${e.newFielderSlot}</strong></div>`).join('')}
    </section>`:''}
    ${manager?`<section class="lab-bullpen-panel" id="lab-manager-b2514" aria-label="Dirigente IA experimental B2.5.14">
      <h3 class="lab-subtitle">Bloque 2.5.14 · Inteligencia del dirigente (experimental)</h3>
      <p class="small">La IA <strong>solo actúa en Híbrido / Rápido</strong> cuando habilitas el equipo. Evalúa marcador, entrada, corredores y atributos parciales. No usa OVR, repertorios no verificados ni nacionalidades inventadas. Respeta suplentes reservados y receptor C obligatorio. Desactivada por defecto.</p>
      <div class="button-row">${['home','away'].map(side=>btn('lab-manager-toggle',`${managerAIEnabledB2514(m,side)?'Desactivar':'Activar'} dirigente IA · ${m.teams[side].name}`,{id:side,disabled:!!openAppeal||m.status==='FINISHED'||!!model.labAutoBusy,primary:managerAIEnabledB2514(m,side)})).join('')}</div>
      <div class="statline"><span class="name">Recomendación actual (solo si existe ventaja comprobable)</span><strong>${managerAdvice?`${escape(m.teams[managerAdvice.side].name)} · ${managerAdvice.kind} · ${escape(rosterNames(managerAdvice.action.playerUid))}`:'Continuar con la alineación actual'}</strong></div>
      ${managerAdvice?`<p class="small">${escape(managerAdvice.reason)}</p><div class="button-row">${btn('lab-manager-apply','Aplicar recomendación manualmente',{disabled:!isPlaying||pending})}</div>`:''}
      ${latestManager?`<div class="banner">Última decisión automática: ${escape(m.teams[latestManager.side].name)} · ${latestManager.kind} · ${escape(latestManager.toName)}. ${escape(latestManager.strategicReason||'Contexto del juego')} ${latestManager.chain?'· Cobertura defensiva encadenada':''}</div>`:''}
      <p class="small">Las sustituciones encadenadas básicas consisten en PH o PR seguido de un reemplazo defensivo legal en la siguiente oportunidad. El PH debe ser elegible para su puesto desde que entra; las secuencias diferidas sin cobertura inicial se atenderán en el próximo bloque. No se sustituye al DH por un defensor ni se permite receptor sin C.</p>
    </section>`:''}
    <hr class="separator"><div class="micro" style="margin-bottom:10px">BLOQUE 2.5.10 · Ritmo de simulación automática (LABORATORIO)</div>
    <p class="small">Tres ritmos con <strong>el mismo motor de pitcheos, conteos, contacto y fildeo</strong>: detallado (controles anteriores), híbrido (un turno) y rápido (media entrada o encuentro). No fuerza batazos, no inventa repertorios ni evita los outs para acortar partidos. Puede usarse en DEMO y exhibiciones T-061. Se aplicará la ubicación y el enfoque seleccionados arriba.</p>
    <div class="button-row lab-buttons" id="lab-auto-controls-b2510">${btn('lab-auto-turn','Híbrido · Simular turno completo',{disabled:!!openAppeal||m.status==='PAUSED'||m.status==='FINISHED'||!!model.labAutoBusy,primary:true})}${btn('lab-auto-half','Rápido · Simular media entrada',{disabled:!!openAppeal||m.status==='PAUSED'||m.status==='FINISHED'||!!model.labAutoBusy})}${btn('lab-auto-match','Rápido · Simular encuentro completo',{disabled:!!openAppeal||m.status==='PAUSED'||m.status==='FINISHED'||!!model.labAutoBusy})}</div>
    <p class="small" id="lab-auto-progress" aria-live="polite">${model.labAutoBusy?'Simulación automática en curso…':model.labAutoLast&&model.labAutoLast.matchId===m.matchId?`Última simulación: ${escape(model.labAutoLast.scopeLabel)} · ${model.labAutoLast.actions} operaciones · ${model.labAutoLast.completed?'objetivo completado':'límite de seguridad alcanzado'}.`:'Puedes simular sin esperar que aparezca un contacto aleatorio. Los resultados siguen siendo ficticios y reproducibles.'}</p>
    <hr class="separator"><div class="micro" style="margin-bottom:10px">B2.3 · Jugadas defensivas guionizadas</div>
    <p class="small">Los botones ejecutan jugadas completas con outs, carreras y corredor identificado. Las situaciones ilegales se deshabilitan.</p>
    <div class="button-row lab-buttons">${[['GROUND_OUT','Rodado out'],['FLY_OUT','Elevado out'],['LINE_OUT','Línea out'],['INFIELD_FLY','Infield fly'],['LINE_DOUBLE_PLAY','Doble play de línea'],['DOUBLE_PLAY','Doble play 6-4-3'],['TRIPLE_PLAY','Triple play 5-4-3'],['FIELDERS_CHOICE','Jugada de selección'],['FIELDING_ERROR','Error E6'],['SAC_FLY','Elevado sacrificio'],['SAC_BUNT','Toque sacrificio']].map(([value,label])=>btn('lab-play-advanced',label,{id:value,disabled:!isPlaying||(value==='DOUBLE_PLAY'&&(!m.bases.first||m.outs>1))||(value==='LINE_DOUBLE_PLAY'&&(!m.bases.first||m.outs>1))||(value==='INFIELD_FLY'&&(!m.bases.first||!m.bases.second||m.outs>1))||(value==='TRIPLE_PLAY'&&(!m.bases.first||!m.bases.second||m.outs!==0))||(value==='FIELDERS_CHOICE'&&!m.bases.first)||(value==='SAC_FLY'&&(!m.bases.third||m.outs>1))||(value==='SAC_BUNT'&&((!m.bases.first&&!m.bases.second&&!m.bases.third)||m.outs>1))})).join('')}</div>
    <h3 class="lab-subtitle">Jugada de tiempo</h3>
    <p class="small">Prueba con dos outs y corredores en primera y tercera. En un sencillo, compara la llegada a home con el toque al otro corredor en tercera.</p>
    <div class="button-row lab-buttons">${btn('lab-time-play','Home antes del toque',{id:'RUN_FIRST',disabled:!!openAppeal||!canResolveTimePlayB2522(m)||!!model.labAutoBusy})}${btn('lab-time-play','Toque antes de home',{id:'TAG_FIRST',disabled:!!openAppeal||!canResolveTimePlayB2522(m)||!!model.labAutoBusy})}</div>
    ${readiness&&model.positionsData&&model.physicalData?`<div class="button-row lab-buttons">${btn('lab-time-play-example','Probar en T-061 · Home primero',{id:'RUN_FIRST',disabled:!!openAppeal||!!model.labAutoBusy})}${btn('lab-time-play-example','Probar en T-061 · Toque primero',{id:'TAG_FIRST',disabled:!!openAppeal||!!model.labAutoBusy})}</div>`:''}
    <h3 class="lab-subtitle">Apelación en tercera</h3>
    ${!openAppeal&&readiness&&model.positionsData&&model.physicalData?btn('lab-time-play-example','Probar apelación automática en T-061',{id:'RETOUCH',disabled:!!model.labAutoBusy}):''}
    ${openAppeal?'<p class="banner" role="status">Apelación pendiente. La captura ya sumó el segundo out. El corredor de tercera llegó a home y hay un tercer out aparente en primera. Decide si se apela antes de cerrar la media entrada.</p>':'<p class="small">Con un out y corredores en primera y tercera, ambos salen antes de la captura. Disponible en cualquier alta y en las bajas previas a la última entrada reglamentaria.</p>'}
    <div class="button-row lab-buttons">${openAppeal?'':btn('lab-open-retouch-appeal','Jugar la línea y decidir después',{disabled:!canResolveRetouchAppealB2523(m)||!!model.labAutoBusy,primary:true})}${btn('lab-retouch-appeal','Sin apelación en tercera',{id:'NO_APPEAL',disabled:(!openAppeal&&!canResolveRetouchAppealB2523(m))||!!model.labAutoBusy})}${btn('lab-retouch-appeal','Apelar la salida de tercera',{id:'SUSTAINED',disabled:(!openAppeal&&!canResolveRetouchAppealB2523(m))||!!model.labAutoBusy})}</div>
    <hr class="separator"><div class="micro" style="margin-bottom:10px">B2.3 · Corredores (pruebas entre lanzamientos)</div>
    <p class="small">Los robos de segunda/tercera, los resultados explícitos de home y los avances son <strong>guionizados</strong>. <strong>Intentar robar home (DEMO)</strong> resuelve éxito u out con semilla reproducible y riesgo ficticio alto de out (88%); no es una tasa de LIDOM. Ninguna de estas acciones añade un lanzamiento al conteo. Wild pitch/passed ball reales se integrarán después.</p>
    <div class="button-row lab-buttons">${[['STEAL_SECOND','Robar 2.ª'],['STEAL_THIRD','Robar 3.ª'],['ATTEMPT_STEAL_HOME','Intentar robar home (DEMO)'],['STEAL_HOME','Robo home exitoso (guionado)'],['CAUGHT_STEALING_SECOND','Out robando 2.ª'],['CAUGHT_STEALING_THIRD','Out robando 3.ª'],['CAUGHT_STEALING_HOME','Out robando home (guionado)'],['ADVANCE_ON_WILD_PITCH','Avanzar por wild pitch'],['ADVANCE_ON_PASSED_BALL','Avanzar por passed ball']].map(([value,label])=>btn('lab-runner',label,{id:value,disabled:!isPlaying||pending||(value.includes('SECOND')&&(!m.bases.first||m.bases.second))||(value.includes('THIRD')&&(!m.bases.second||m.bases.third))||(['STEAL_HOME','CAUGHT_STEALING_HOME','ATTEMPT_STEAL_HOME'].includes(value)&&!m.bases.third)||(value.startsWith('ADVANCE_ON_')&&!m.bases.first&&!m.bases.second&&!m.bases.third)})).join('')}</div>
    <hr class="separator"><div class="button-row">${btn('lab-reliever','Cambiar pitcher de prueba',{disabled:!isPlaying||pending||isScouting})}${btn('lab-pinch','Bateador emergente de prueba',{disabled:!isPlaying||pending||isScouting})}</div>
    <p class="small">B2.4 añade un anotador estadístico de laboratorio. Las jugadas continúan siendo modelos didácticos; carreras limpias ambiguas y decisiones del anotador quedan pendientes.</p>
  </section></div>
  <div class="two-col lab-bottom"><section class="card"><h2 class="section-title">Guardar y recuperar</h2><div class="button-row">
  ${btn('lab-save','Guardar laboratorio',{disabled:!model.labStore,primary:true})}${btn('lab-load','Recuperar guardado',{disabled:!model.labStore})}${btn('lab-consolidate','Consolidar partido finalizado (DEMO)',{disabled:!model.labStore||m.status!=='FINISHED'})}${btn('lab-new','Nuevo partido de prueba')}${btn('lab-new-short','Partido corto (1 entrada · DEMO)')}
  </div><p class="small">El guardado se almacena en IndexedDB aislado. No modifica ninguna carrera del Bloque 1.1.</p>
  <div class="statline"><span class="name">ID del laboratorio</span><code>${escape(m.matchId)}</code></div>
  <div class="statline"><span class="name">Eventos registrados</span><strong>${m.events.length}</strong></div>
  ${m.status==='FINISHED'?`<div class="banner">Ganador: ${escape(m.teams[m.winner].name)}. No se admiten nuevas jugadas después del final.</div>`:''}</section>
  <section class="card"><h2 class="section-title">Bitácora de jugadas</h2><div class="lab-event-list" aria-label="Eventos del partido">${m.events.length?[...m.events].reverse().slice(0,15).map(e=>`<div class="lab-event"><span class="micro">#${e.sequence} · ${e.half==='TOP'?'A':'B'}${e.inning}</span><span>${escape(eventLabel(e))}</span></div>`).join(''):'<p class="small">Inicia el encuentro para registrar los primeros eventos.</p>'}</div></section></div>
  <section class="card" aria-label="Historial de batazos simulados"><div class="row-head"><h2 class="section-title">Batazos simulados · velocidad y ángulo</h2><span class="tag warn">${isScouting?'FICTICIO T-061':'DEMO'}</span></div>
    <p class="small">Registro persistente desde los eventos del partido. MPH y grados generados por el modelo didáctico, no observados ni calibrados para LIDOM.</p>
    ${contactHistory.length?`<div class="scroll-table"><table class="table lab-stat-table"><thead><tr><th>#</th><th>Bateador</th><th>Salida</th><th>Ángulo</th><th>Dirección</th><th>Defensor provisional</th><th>Posición</th><th>Distancia</th><th>Resultado</th></tr></thead><tbody>${contactHistory.map(e=>`<tr><td>${e.sequence}</td><td>${escape([...m.teams.away.lineup,...m.teams.home.lineup].find(p=>p.playerUid===e.batterUid)?.name||e.batterUid)}</td><td>${e.contact.exitVelocityMph} mph</td><td>${e.contact.launchAngleDeg}°</td><td>${escape(({LEFT:'Izquierda',CENTER:'Central',RIGHT:'Derecha'}[e.contact.sector]||e.contact.sector))}</td><td>${escape(e.contact.fielderName||'Modelo anterior')}</td><td>${escape(roleNames[e.contact.fielderAssignedRole]||e.contact.fielderAssignedRole||'—')}</td><td>${Number.isFinite(e.contact.estimatedDistanceFt)?e.contact.estimatedDistanceFt+' pies':'—'}</td><td>${escape(outcomeLabel[e.outcome]||e.outcome)}</td></tr>`).join('')}</tbody></table></div>`:'<p class="small">Todavía no hay batazos simulados.</p>'}
  </section>
  <section class="card lab-box-score" aria-label="Box score B2.4"><div class="row-head"><h2 class="section-title">Box score B2.4 · laboratorio · B2.5.28</h2><span class="tag warn">PROVISIONAL</span></div>
    <div class="lab-box-verify" data-box-build="2.5.28"><strong>BLOQUE 2.5.28 ACTIVO · 9 titulares por equipo</strong><span>Si no ves esta franja y los nueve titulares de cada equipo, estás abriendo una entrega anterior.</span></div>
    <p class="small">Alineación inicial completa (1–9) desde el comienzo. <strong>Titulares en negrita</strong>; los sustitutos aparecen debajo del jugador sustituido, con las marcas «Sale» y «Entra». Las estadísticas se conservan por jugador. Datos provisionales, no anotación oficial de LIDOM.</p>
    <div class="lab-box-totals">${['away','home'].map(side=>`<div class="statline"><strong>${escape(m.teams[side].name)}</strong><span>C ${m.score[side]} · H ${box.battingTotals[side].H} · E ${box.fielding[side].E}</span></div>`).join('')}</div>
    ${['away','home'].map(side=>{
      const groups=battingOrderHistoryB2515(m,box,side);
      const substitutes=groups.reduce((total,group)=>total+group.participants.length-1,0);
      return `<h3 class="lab-subtitle">Bateadores · ${escape(m.teams[side].name)} · 9 titulares${substitutes>0?` + ${substitutes} sustituto(s)`: ''}</h3><div class="scroll-table"><table class="table lab-stat-table"><thead><tr><th scope="col">Jugador</th>${positionHeader}<th>AB</th><th>R</th><th>H</th><th>RBI</th><th>BB</th><th>SO</th><th>AVG</th><th>OPS</th></tr></thead><tbody>${batRows(groups)}</tbody></table></div>`;
    }).join('')}
    ${['away','home'].map(side=>`<h3 class="lab-subtitle">Lanzadores · ${escape(m.teams[side].name)}</h3><div class="scroll-table"><table class="table lab-stat-table"><thead><tr><th scope="col">Pitcher</th>${positionHeader}<th>IP</th><th>H</th><th>R</th><th>ER</th><th>BB</th><th>SO</th><th>NP</th><th>W</th><th>L</th><th>SV</th><th>ERA</th><th>WHIP</th></tr></thead><tbody>${pitchRows(side)}</tbody></table></div>`).join('')}
    <div class="lab-score-meta">Decisiones de lanzadores: ${escape(decisionText(box.decisions.winStatus))} (victoria), ${escape(decisionText(box.decisions.lossStatus))} (derrota), ${escape(decisionText(box.decisions.saveStatus))} (salvamento). ${box.complete?'Partido finalizado.':'Estadísticas parciales de partido en curso.'}</div>
    ${box.issues.length?`<details class="lab-issues"><summary>${box.issues.length} advertencia(s) de anotación pendientes</summary>${box.issues.slice(0,12).map(x=>`<p class="small">${escape(x)}</p>`).join('')}</details>`:'<p class="small">Sin advertencias de anotación detectadas en la información representada.</p>'}
    <div class="lab-season-demo"><strong>Acumulado exclusivo del laboratorio</strong><p class="small">Partidos finalizados consolidados: ${model.labSeasonSummary?.games??0}. La consolidación no afecta carreras ni temporadas reales.</p></div>
  </section>
  <p class="footer-note">B2.4 incorpora box score y consolidación solo de laboratorio. <strong>La simulación oficial LIDOM sigue deshabilitada.</strong></p>`;
}
export async function handleLabAction(model,action,id){
  let s=model.labMatch;if(!s)throw Error('Partido de laboratorio no inicializado.');
  if(model.labAutoBusy)throw Error('Hay una simulación automática en curso; evita acciones simultáneas.');
  const openAppeal=pendingRetouchAppealB2524(s);
  if(openAppeal&&!['lab-save','lab-load','lab-new','lab-new-short','lab-scout-new','lab-scout-new-long','lab-retouch-appeal'].includes(action))
    throw Error('Resuelve primero la apelación pendiente.');
  if(['lab-auto-turn','lab-auto-half','lab-auto-match'].includes(action)){
    const scope={ 'lab-auto-turn':'TURN','lab-auto-half':'HALF','lab-auto-match':'MATCH'}[action];
    const scopeLabel={TURN:'Turno completo',HALF:'Media entrada',MATCH:'Encuentro completo'}[scope];
    const session=makeAutoSessionB2510(s,scope);
    model.labAutoBusy=true;
    let actions=0,completed=false,waitingForAppeal=false;
    const safetyLimit=scope==='TURN'?350:scope==='HALF'?1300:9000;
    try{
      while(actions<safetyLimit&&!completed&&!waitingForAppeal){
        const batch=advanceAutoBatchB2510(s,{session,maxActions:Math.min(32,safetyLimit-actions),
          target:model.labSimulationTarget||'EDGE',approach:model.labApproach||'NORMAL',manageBullpen:model.labBullpenAuto===true});
        s=batch.state;actions+=batch.actions;completed=batch.done;waitingForAppeal=batch.waitingForAppeal;
        // Mantener un estado válido y recuperable tras cada tanda.
        model.labMatch=s;
        const progress=typeof document!=='undefined'?document.getElementById('lab-auto-progress'):null;
        if(progress)progress.textContent=`${scopeLabel}: ${actions} operaciones · entrada ${s.inning}, ${s.half==='TOP'?'alta':'baja'} · ${s.score.away}-${s.score.home}${completed?' · terminado':''}`;
        if(!completed)await new Promise(resolve=>setTimeout(resolve,0));
      }
      model.labAutoLast={matchId:s.matchId,scopeLabel,actions,completed};
      return `${scopeLabel}: ${actions} operaciones con el motor existente. ${waitingForAppeal?'Apelación pendiente. Decide si se apela en tercera.':completed?'Objetivo alcanzado.':'Pausa preventiva por límite técnico; puedes continuar después.'} Marcador ${s.teams.away.name} ${s.score.away} — ${s.score.home} ${s.teams.home.name}. Provisional NO LIDOM.`;
    } finally {model.labAutoBusy=false;}
  }
  if(action==='lab-new'||action==='lab-new-short'){
    if(s.events.length&&!confirm('¿Descartar el estado actual en memoria y comenzar un laboratorio nuevo? El guardado previo no se borrará.'))return 'Se mantuvo el partido actual.';
    model.labCreatedCount=(model.labCreatedCount||0)+1;model.labBullpenAuto=false;
    model.labMatch=makeDemoMatch({matchId:`lab-demo-${Date.now().toString(36)}-${model.labCreatedCount}`,regulationInnings:action==='lab-new-short'?1:9});return action==='lab-new-short'?'Partido de una entrada para probar estadísticas y consolidación. No es un partido reglamentario LIDOM.':'Partido nuevo listo con ID independiente. El guardado anterior no fue sobrescrito.';
  }
  if(['lab-scout-new','lab-scout-new-long','lab-time-play-example'].includes(action)){
    const example=action==='lab-time-play-example';
    const seed=({TAG_FIRST:32,RUN_FIRST:35,RETOUCH:46})[id];
    if(example&&(![32,35,46].includes(seed)||!model.physicalData||!model.positionsData))
      throw Error('La prueba requiere perfiles físicos y posiciones experimentales.');
    const regulationInnings=action==='lab-scout-new-long'?9:1;
    if(!model.catalog||!model.scoutingData)throw Error('No se pudieron cargar el catálogo o los atributos T-061.');
    if(Object.hasOwn(model,'pitcherRolesData')&&!model.pitcherRolesData)throw Error('No se cargó la clasificación provisional de roles B2.5.12; se bloquea la creación para evitar saltarse la regla de tres bateadores.');
    if(s.events.length&&!confirm('¿Cambiar al experimento T-061? Se reemplazará el partido en memoria, pero NO se borrarán guardados.'))return 'El partido de laboratorio actual permanece abierto.';
    model.labCreatedCount=(model.labCreatedCount||0)+1;model.labBullpenAuto=false;
    let match=makeScoutingMatch({matchId:`lab-scout-${Date.now().toString(36)}-${model.labCreatedCount}`,pitcherRolesData:model.pitcherRolesData,
      catalog:model.catalog,scouting:model.scoutingData,observedPitches:model.observedPitchData,physicalData:model.physicalData,positionsData:model.positionsData,homeTeamId:example?'licey':model.scoutingHome||'licey',awayTeamId:example?'aguilas':model.scoutingAway||'aguilas',regulationInnings,automaticTimePlay:true,automaticRetouchAppeal:true,positioningRules:model.positionsData&&model.physicalData?'B259':'B258',experimentalBullpen:!!model.physicalData});
    if(example){
      match=applyMatchAction(match,{type:'START_MATCH'});
      for(const outcome of id==='RETOUCH'?['OUT','TRIPLE']:['OUT','OUT','OUT','OUT','OUT','TRIPLE'])
        match=applyMatchAction(match,{type:'RESOLVE_PLAY',outcome});
      match=applyMatchAction(match,{type:'RESOLVE_PITCH',outcome:'HBP'});
      match=applyMatchAction(match,{type:'RESOLVE_PITCH',outcome:'FAIR_CONTACT',demoForcedContact:true});
      match={...match,rngState:seed};
      match=id==='RETOUCH'
        ?advanceAutoBatchB2510(match,{session:makeAutoSessionB2510(match,'MATCH'),maxActions:32}).state
        :applyMatchAction(match,{type:'SIMULATE_CONTACT'});
    }
    model.labMatch=match;
    if(id==='RETOUCH')return 'Simulación detenida. Decide si se apela en tercera.';
    if(example)return 'Prueba reproducida. Revisa el marcador y la jugada de tiempo automática en la bitácora.';
    return regulationInnings===9?'Exhibición T-061 de 9 entradas lista.':'Exhibición T-061 de 1 entrada lista.';
  }
  if(action==='lab-save'){
    if(!model.labStore)throw Error('Almacenamiento de laboratorio no disponible.');
    await model.labStore.save(s);return 'Partido de laboratorio guardado y validado.';
  }
  if(action==='lab-consolidate'){
    if(!model.labStore)throw Error('Almacenamiento de laboratorio no disponible.');
    await model.labStore.archiveFinal(s);
    model.labSeasonSummary=await model.labStore.getSeasonSummary();
    return 'Partido finalizado consolidado sin duplicados en temporada de laboratorio.';
  }
  if(action==='lab-load'){
    if(!model.labStore)throw Error('Almacenamiento de laboratorio no disponible.');
    const restored=await model.labStore.load('lab-demo-current');if(!restored)throw Error('Aún no hay un partido de laboratorio guardado.');
    model.labMatch=restored;return 'Laboratorio recuperado y validado sin alterar las carreras.';
  }
  if(action==='lab-manager-toggle'){
    if(!s.scouting?.managerAIB2514)throw Error('Solo las exhibiciones nuevas B2.5.14 incluyen dirigente IA.');
    if(!['home','away'].includes(id))throw Error('Equipo de IA no reconocido.');
    const enabled=!managerAIEnabledB2514(s,id);
    s=applyMatchAction(s,{type:'SET_MANAGER_AI_B2514',side:id,enabled});
    model.labMatch=s;
    return `Dirigente IA ${enabled?'ACTIVADO':'DESACTIVADO'} para ${s.teams[id].name}. Solo decide en Híbrido / Rápido; los cambios manuales siguen disponibles.`;
  }
  if(action==='lab-manager-apply'){
    const suggestion=adviseManagerB2514(s);
    if(!suggestion)throw Error('No existe una sustitución estratégica justificable ahora mismo.');
    s=applyMatchAction(s,{...suggestion.action,decision:'MANUAL_ADVICE_B2514',strategicReason:suggestion.reason});
  }
  else if(action==='lab-chain-cover'){
    const read=input=>typeof document!=='undefined'?document.getElementById(input)?.value:null;
    const [role,uid]=id?String(id).split('|'):[read('lab-chain-role'),read('lab-chain-player')];
    s=applyMatchAction(s,{type:'COMPLETE_DEFENSIVE_CHAIN_B2517',role,playerUid:uid});
  }
  else if(action==='lab-double-switch'){
    const read=input=>typeof document!=='undefined'?document.getElementById(input)?.value:null;
    const [role,fielderUid,pitcherUid]=id?String(id).split('|'):[read('lab-double-role'),read('lab-double-fielder'),read('lab-double-pitcher')];
    s=applyMatchAction(s,{type:'DOUBLE_SWITCH_B2518',role,fielderUid,pitcherUid});
  }
  else if(action==='lab-dh-to-field'){
    const role=id||(typeof document!=='undefined'?document.getElementById('lab-dh-defense-role')?.value:null);
    s=applyMatchAction(s,{type:'DH_MOVES_TO_FIELD_B2517',role});
  }
  else   if(['lab-sub-ph','lab-sub-pr','lab-sub-defense','lab-sub-swap'].includes(action)){
    if(!s.scouting?.substitutionB2513)throw Error('Solo las exhibiciones nuevas B2.5.13 admiten estas sustituciones.');
    const fromUI=input=>typeof document!=='undefined'?document.getElementById(input)?.value:null;
    if(action==='lab-sub-ph'){
      const uid=id||fromUI('lab-sub-ph-player');
      s=applyMatchAction(s,{type:'SUBSTITUTE_PLAYER_B2513',kind:'PH',playerUid:uid});
    }else if(action==='lab-sub-pr'){
      const [base,uid]=id?String(id).split('|'):[fromUI('lab-sub-pr-base'),fromUI('lab-sub-pr-player')];
      s=applyMatchAction(s,{type:'SUBSTITUTE_PLAYER_B2513',kind:'PR',base,playerUid:uid});
    }else if(action==='lab-sub-defense'){
      const [role,uid]=id?String(id).split('|'):[fromUI('lab-sub-defense-role'),fromUI('lab-sub-defense-player')];
      s=applyMatchAction(s,{type:'SUBSTITUTE_PLAYER_B2513',kind:'DEFENSE',role,playerUid:uid});
    }else{
      const [roleA,roleB]=id?String(id).split('|'):[fromUI('lab-sub-swap-a'),fromUI('lab-sub-swap-b')];
      s=applyMatchAction(s,{type:'SWAP_DEFENSIVE_POSITIONS_B2513',roleA,roleB});
    }
  }
  else   if(action==='lab-roster-toggle'){
    const [side,uid]=String(id||'').split('|');
    if(!['home','away'].includes(side)||!uid)throw Error('Solicitud de disponibilidad inválida.');
    const old=rosterAvailabilityB2511(s,side,uid);
    s=applyMatchAction(s,{type:'SET_PLAYER_AVAILABILITY_B2511',side,playerUid:uid,
      reason:old.reason==='MANAGER_REST'?null:'MANAGER_REST'});
  }
  else if(action==='lab-bullpen-change'){
    if(!s.scouting?.bullpenB2511)throw Error('Este partido no tiene bullpen T-061 B2.5.12.');
    s=applyMatchAction(s,{type:'CHANGE_PITCHER',pitcherUid:id,decision:'MANUAL_B2511'});
  }
  else if(action==='lab-start')s=applyMatchAction(s,{type:'START_MATCH'});
  else if(action==='lab-pause')s=applyMatchAction(s,{type:'PAUSE_MATCH'});
  else if(action==='lab-resume')s=applyMatchAction(s,{type:'RESUME_MATCH'});
  else if(action==='lab-pitch')s=applyMatchAction(s,{type:'RESOLVE_PITCH',outcome:id});
  else if(action==='lab-sim')s=applyMatchAction(s,{type:'SIMULATE_PITCH',pitchType:id,target:model.labSimulationTarget||'EDGE',approach:model.labApproach||'NORMAL'});
  else if(action==='lab-open-retouch-appeal')s=applyMatchAction(s,{type:'OPEN_RETOUCH_APPEAL_B2524'});
  else if(action==='lab-retouch-appeal')s=applyMatchAction(s,{
    type:openAppeal?'DECIDE_RETOUCH_APPEAL_B2524':'RESOLVE_RETOUCH_APPEAL_B2523',appeal:id});
  else if(action==='lab-time-play')s=applyMatchAction(s,{type:'RESOLVE_TIME_PLAY_B2522',timing:id});
  else if(action==='lab-play'||action==='lab-play-advanced')s=applyMatchAction(s,{type:'RESOLVE_PLAY',outcome:id});
  else if(action==='lab-contact-auto'){
    // Acceso directo para validar el fildeo aunque el lanzamiento automático
    // no haya producido FAIR_CONTACT. Contacto guionizado, jamás predictivo.
    if(s.status==='PRE_GAME')s=applyMatchAction(s,{type:'START_MATCH'});
    if(s.status!=='IN_PROGRESS')throw Error('Reanuda el partido o crea otro para simular un batazo.');
    if(!s.pendingContact)s=applyMatchAction(s,{type:'RESOLVE_PITCH',outcome:'FAIR_CONTACT',demoForcedContact:true});
    s=applyMatchAction(s,{type:'SIMULATE_CONTACT'});
  }
  else if(action==='lab-runner')s=applyMatchAction(s,{type:'RUNNER_EVENT',outcome:id});
  else if(action==='lab-pinch'){
    const side=battingSide(s),count=s.events.filter(e=>e.type==='BATTER_SUBSTITUTED'&&e.teamUid===s.teams[side].teamUid).length+1;
    s=applyMatchAction(s,{type:'SUBSTITUTE_BATTER',playerUid:`lab_${side}_pinch_${count}`,name:`Emergente ${count} (${side==='home'?'local':'visitante'})`});
  }
  else if(action==='lab-reliever'){
    const side=fieldingSide(s);const count=s.events.filter(e=>e.type==='PITCHER_CHANGED'&&e.teamUid===s.teams[side].teamUid).length+1;
    s=applyMatchAction(s,{type:'CHANGE_PITCHER',pitcherUid:`lab_${side}_reliever_${count}`});
  }else throw Error('Acción de laboratorio desconocida.');
  assertValidMatch(s);model.labMatch=s;
  const latest=s.events.at(-1);
  if(latest?.type==='DOUBLE_SWITCH_COMPLETED_B2518')return `Doble cambio completado: nuevo relevista al turno ${latest.newPitcherSlot}, defensor ${latest.fieldRole} al turno ${latest.newFielderSlot}. DH sigue perdido y ARM intacto.`;
  if(latest?.type==='PLAYER_SUBSTITUTED_B2513')return `${latest.toName} entra por ${s.scouting.substitutionB2513.names[latest.fromUid]} como ${latest.kind}; posición ${latest.role}, cupo ofensivo ${latest.slot}. Cambio registrado; reingreso prohibido.`;
  if(latest?.type==='DEFENSIVE_POSITIONS_SWAPPED_B2513')return `Posiciones ${latest.roleA} y ${latest.roleB} intercambiadas sin cambiar el orden al bate. ARM intacto.`;
  return s.status==='FINISHED'?'Partido de prueba finalizado correctamente.':'Acción aplicada y estado validado.';
}
