import {FIELD_ROLES} from '../engine/defensive-alignment.js';
import {RULES} from '../core/rules.js';
import {playerContractRole,roleMetadata} from './contract-roles.js';
import {resolveCurrentCareerDate} from './fm-calendar.js';
import {injuryForDay} from './injuries.js';
import {playerMedicalStatus} from './medical-engine.js';
import {playerHandedness,playerPrimaryPosition,playerSecondaryPositions,positionFamiliarity} from './player-bt-positions.js';
import {moraleTier,playerMoraleValue} from './player-morale.js';
import {careerSeasonStats} from './career-season-stats.js';
import {tradePlayerOvr} from './trade-evaluation.js';
import {activeWeeklyRosterUids,rosterWeekKey,weeklyRosterLockStatus} from './weekly-roster-gate.js';
import {rosterPlanningCalendar,roundsForTeam} from './roster-planning.js';
import {rosterCounts} from './rosters.js';
import {lineupIsValid,lineupOutOfPositionWarnings} from './batting-lineups.js';
import {rotationAndFutureStarterUids} from './pitching-manager.js';
import {teamForRosterDate,usesReentryRoster} from './reentry-membership.js';

const DEF_SLOTS=FIELD_ROLES;

function resolveLineupDate(career,date=''){
  if(date)return date;
  return resolveCurrentCareerDate(career)||(career?.universe?.rosterCalendar?.[0]?.date??'');
}

export function getEligibleWeeklyBatters(career,teamUid=career?.manager?.currentTeamUid,date=''){
  const team=career?.teams?.[teamUid];
  if(!team)return [];
  const refDate=resolveLineupDate(career,date);
  const weekly=activeWeeklyRosterUids(career,teamUid,refDate);
  const excludedStarters=rotationAndFutureStarterUids(career,teamUid,refDate);
  return weekly
    .map(uid=>career.players?.[uid])
    .filter(p=>p&&!p.retired&&p.listedPosition!=='P'&&playerPrimaryPosition(p)!=='P'
      &&!excludedStarters.has(p.playerUid)
      &&(!refDate||(!injuryForDay(team,p.playerUid,refDate,career)&&playerMedicalStatus(team,p.playerUid,refDate,career).status!=='out')));
}

function buildAutoSlots(eligible){
  const remaining=[...eligible].sort((a,b)=>(tradePlayerOvr(b.playerUid)??65)-(tradePlayerOvr(a.playerUid)??65)||a.name.localeCompare(b.name,'es'));
  const used=new Set();
  const byPos=new Map();

  for(const pos of DEF_SLOTS.filter(r=>r!=='DH')){
    const pick=remaining.find(p=>!used.has(p.playerUid)&&playerPrimaryPosition(p)===pos);
    if(pick){byPos.set(pos,pick.playerUid);used.add(pick.playerUid);}
  }
  for(const pos of DEF_SLOTS.filter(r=>r!=='DH')){
    if(byPos.has(pos))continue;
    const pick=remaining.find(p=>!used.has(p.playerUid)&&playerSecondaryPositions(p).includes(pos));
    if(pick){byPos.set(pos,pick.playerUid);used.add(pick.playerUid);}
  }
  if(!byPos.has('DH')){
    const pick=remaining.find(p=>!used.has(p.playerUid));
    if(pick){byPos.set('DH',pick.playerUid);used.add(pick.playerUid);}
  }
  for(const pos of DEF_SLOTS){
    if(byPos.has(pos))continue;
    const pick=remaining.find(p=>!used.has(p.playerUid));
    if(pick){byPos.set(pos,pick.playerUid);used.add(pick.playerUid);}
  }
  return DEF_SLOTS.map(position=>({position,playerUid:byPos.get(position)??null}));
}

function validateLineupSlots(slots,players,excludedStarters=new Set()){
  if(!Array.isArray(slots)||slots.length!==DEF_SLOTS.length){
    throw Error(`La alineación debe tener exactamente ${DEF_SLOTS.length} posiciones defensivas.`);
  }
  const seenPositions=new Set();
  const seenPlayers=new Set();
  for(const slot of slots){
    const pos=slot?.position;
    if(!DEF_SLOTS.includes(pos)){
      throw Error(`Posición defensiva inválida: ${pos??'desconocida'}.`);
    }
    if(seenPositions.has(pos)){
      throw Error(`No puede haber dos jugadores en la misma posición (${pos}).`);
    }
    seenPositions.add(pos);
    const uid=slot?.playerUid??null;
    if(!uid)continue;
    if(seenPlayers.has(uid)){
      throw Error('Un jugador no puede ocupar dos turnos o posiciones al mismo tiempo.');
    }
    const player=players?.[uid];
    if(!player||player.retired||player.listedPosition==='P'||excludedStarters.has(uid)){
      throw Error('Solo los bateadores activos pueden ocupar un turno en el Lineup.');
    }
    seenPlayers.add(uid);
  }
}

function syncLineupToTeam(career,teamUid,slots,date='',replacedPlayerUid=null){
  const refDate=resolveLineupDate(career,date);
  validateLineupSlots(slots,career.players,rotationAndFutureStarterUids(career,teamUid,refDate));
  const team=career.teams[teamUid];
  const cleanSlots=slots.map(s=>({position:s.position,playerUid:s.playerUid??null}));
  const nextTeam={...team,generalLineup:cleanSlots};
  const calendar=rosterPlanningCalendar(career);
  const teamRounds=roundsForTeam(calendar,teamUid);
  const targetRound=(refDate?teamRounds.find(r=>r.date===refDate):null)
    ??(refDate?teamRounds.find(r=>r.date>=refDate):null)
    ??teamRounds[0]
    ??null;
  if(targetRound){
    const weekKey=rosterWeekKey(targetRound);
    const dailyOnly=usesReentryRoster(targetRound);
    const parallelSet=new Set(Array.isArray(team.parallelRosterUids)?team.parallelRosterUids:[]);
    const weeklyList=dailyOnly
      ?(teamForRosterDate(career,team,targetRound).candidatePlayerUids??[]).filter(uid=>!parallelSet.has(uid))
      :team.rosterPlan?.weekly?.[weekKey];
    if(Array.isArray(weeklyList)){
      const weeklySet=new Set(weeklyList);
      const slotUids=cleanSlots.map(s=>s.playerUid).filter(uid=>uid&&weeklySet.has(uid));
      const protectedUids=new Set(slotUids);
      const starterUid=team.rosterPlan?.startingPitchers?.[targetRound.date];
      if(starterUid)protectedUids.add(starterUid);
      const prevDaily=(team.rosterPlan?.daily?.[targetRound.date]??[]).filter(uid=>weeklySet.has(uid));
      let mergedDaily=[...new Set([...prevDaily,...slotUids])];

      while(rosterCounts(mergedDaily,career.players).imports>RULES.dailyImportsMax){
        let removeIdx=-1;
        if(replacedPlayerUid&&!protectedUids.has(replacedPlayerUid)){
          const idx=mergedDaily.indexOf(replacedPlayerUid);
          if(idx>=0&&career.players[replacedPlayerUid]?.legacyRatings?.nationality==='Importado')removeIdx=idx;
        }
        if(removeIdx<0){
          for(let i=mergedDaily.length-1;i>=0;i--){
            const uid=mergedDaily[i];
            if(!protectedUids.has(uid)&&career.players[uid]?.legacyRatings?.nationality==='Importado'){
              removeIdx=i;break;
            }
          }
        }
        if(removeIdx<0){
          throw Error(`El roster diario admite hasta ${RULES.dailyImportsMax} importados identificados.`);
        }
        mergedDaily.splice(removeIdx,1);
      }

      while(mergedDaily.length>RULES.dailyRosterMax){
        let removeIdx=-1;
        if(replacedPlayerUid&&!protectedUids.has(replacedPlayerUid)){
          removeIdx=mergedDaily.indexOf(replacedPlayerUid);
        }
        if(removeIdx<0){
          for(let i=mergedDaily.length-1;i>=0;i--){
            if(!protectedUids.has(mergedDaily[i])){removeIdx=i;break;}
          }
        }
        if(removeIdx<0)break;
        mergedDaily.splice(removeIdx,1);
      }

      if(lineupIsValid(cleanSlots,mergedDaily,teamForRosterDate(career,nextTeam,targetRound),career.players)){
        nextTeam.rosterPlan={
          ...(team.rosterPlan??{}),
          weekly:team.rosterPlan?.weekly??{},
          daily:{...(team.rosterPlan?.daily??{}),[targetRound.date]:mergedDaily},
          battingLineups:{...(team.rosterPlan?.battingLineups??{}),[targetRound.date]:cleanSlots}
        };
      }
    }
  }
  return {...career,teams:{...career.teams,[teamUid]:nextTeam}};
}

export function buildLineupPressNotes(career,teamUid,slots,date){
  const team=career?.teams?.[teamUid];
  if(!team)return [];
  const notes=[];
  let statsMap=new Map();
  try{
    const stats=careerSeasonStats(career,{phase:'regular'});
    statsMap=new Map((stats?.batting??[]).map(r=>[r.playerUid,r]));
  }catch{
    statsMap=new Map();
  }
  const activePlayers=slots.filter(s=>s.playerUid).map(s=>({pos:s.position,player:career.players[s.playerUid]})).filter(x=>x.player);
  const leftyCount=activePlayers.filter(x=>playerHandedness(x.player).bateo==='Z').length;
  const switchCount=activePlayers.filter(x=>playerHandedness(x.player).bateo==='A').length;
  if(leftyCount+switchCount>=4){
    notes.push({tone:'good',title:'Balance ofensivo favorable',text:`Tu orden cuenta con ${leftyCount} zurdos y ${switchCount} ambidiestros para castigar abridores derechos.`});
  }else if(leftyCount===0&&switchCount<=1){
    notes.push({tone:'warn',title:'Lineup cargado a la derecha',text:'Considera incluir un bateador zurdo o ambidiestro de la banca para equilibrar los turnos clave.'});
  }
  for(const {pos,player} of activePlayers){
    const fam=positionFamiliarity(player,pos);
    if(fam.tier==='OUT_OF_POSITION'){
      notes.push({tone:'warn',title:`Alerta defensiva en ${pos}`,text:`${player.name} (${playerPrimaryPosition(player)}) está cubriendo ${pos} fuera de su posición natural.`});
    }
    const med=date?playerMedicalStatus(team,player.playerUid,date,career):{status:'healthy'};
    if(med.status==='questionable'){
      notes.push({tone:'warn',title:`Molestia física: ${player.name}`,text:`Reportado Cuestionable (-${Math.round((med.penaltyPct??0.15)*100)}% atributos). Riesgo de agravamiento si juega.`});
    }
    const row=statsMap.get(player.playerUid);
    if(row&&row.AB>=15&&row.AVG>=0.310){
      notes.push({tone:'good',title:`En racha: ${player.name}`,text:`Batea .${String(Math.round(row.AVG*1000)).padStart(3,'0')} (${row.HR} HR, ${row.RBI} CE) en la temporada.`});
    }
  }
  if(!notes.length){
    notes.push({tone:'info',title:'Scouting estable',text:'Orden al bate listo. Arrastra jugadores en el diamante 2D o desde la banca para ajustar tu estrategia.'});
  }
  return notes.slice(0,6);
}

export function getUnifiedLineup(career,teamUid=career?.manager?.currentTeamUid,date=''){
  const team=career?.teams?.[teamUid];
  const refDate=resolveLineupDate(career,date);
  const eligible=getEligibleWeeklyBatters(career,teamUid,refDate);
  const eligibleSet=new Set(eligible.map(p=>p.playerUid));
  const rawSlots=team?.generalLineup??(refDate?team?.rosterPlan?.battingLineups?.[refDate]:null);

  let slots;
  if(Array.isArray(rawSlots)&&rawSlots.length===DEF_SLOTS.length){
    const seen=new Set();
    const cleaned=rawSlots.map(s=>{
      const valid=s.playerUid&&eligibleSet.has(s.playerUid)&&!seen.has(s.playerUid);
      if(valid)seen.add(s.playerUid);
      return {position:s.position,playerUid:valid?s.playerUid:null};
    });
    const missing=eligible.filter(p=>!seen.has(p.playerUid)).sort((a,b)=>(tradePlayerOvr(b.playerUid)??65)-(tradePlayerOvr(a.playerUid)??65));
    slots=cleaned.map(s=>{
      if(s.playerUid)return s;
      const fill=missing.shift();
      return {position:s.position,playerUid:fill?.playerUid??null};
    });
  }else{
    slots=buildAutoSlots(eligible);
  }

  const starterSet=new Set(slots.map(s=>s.playerUid).filter(Boolean));
  const enrichPlayer=(player,slotPos=null)=>{
    const ovr=tradePlayerOvr(player.playerUid)??65;
    const role=roleMetadata(playerContractRole(player,team.rosterContracts?.[player.playerUid]?.at(-1)));
    const bt=playerHandedness(player);
    const moral=playerMoraleValue(player);
    const mTier=moraleTier(moral);
    const med=refDate?playerMedicalStatus(team,player.playerUid,refDate,career):{status:'healthy',penaltyPct:0,label:'Saludable'};
    const energyPct=med.status==='questionable'?Math.max(40,100-Math.round((med.penaltyPct??0.15)*180)):Math.max(55,Math.min(100,moral+20));
    return {
      playerUid:player.playerUid,
      name:player.name,
      primaryPosition:playerPrimaryPosition(player),
      secondaryPositions:playerSecondaryPositions(player),
      ovr,
      role,
      bt,
      moral,
      mTier,
      medical:med,
      energyPct,
      familiarity:slotPos?positionFamiliarity(player,slotPos):null
    };
  };

  const enrichedSlots=slots.map((s,index)=>{
    const player=s.playerUid?career.players[s.playerUid]:null;
    return {
      index,
      order:index+1,
      position:s.position,
      playerUid:s.playerUid,
      player:player?enrichPlayer(player,s.position):null
    };
  });
  const bench=eligible
    .filter(p=>!starterSet.has(p.playerUid))
    .sort((a,b)=>(tradePlayerOvr(b.playerUid)??65)-(tradePlayerOvr(a.playerUid)??65))
    .map(p=>enrichPlayer(p));
  const weeklyCount=activeWeeklyRosterUids(career,teamUid,refDate).length;
  const lockStatus=weeklyRosterLockStatus(career,refDate);
  const pressNotes=buildLineupPressNotes(career,teamUid,slots,refDate);
  const outOfPositionWarnings=lineupOutOfPositionWarnings(slots,career.players);
  return {slots:enrichedSlots,bench,weeklyCount,eligibleCount:eligible.length,lockStatus,pressNotes,outOfPositionWarnings,date:refDate};
}

export function swapLineupFieldPositions(career,posA,posB,date=''){
  const teamUid=career?.manager?.currentTeamUid;
  if(!teamUid||!posA||!posB||posA===posB)return career;
  if(!DEF_SLOTS.includes(posA)||!DEF_SLOTS.includes(posB))throw Error('Posición defensiva inválida.');
  const state=getUnifiedLineup(career,teamUid,date);
  const slots=state.slots.map(s=>({position:s.position,playerUid:s.playerUid}));
  const idxA=slots.findIndex(s=>s.position===posA);
  const idxB=slots.findIndex(s=>s.position===posB);
  if(idxA<0||idxB<0)return career;
  [slots[idxA].position,slots[idxB].position]=[slots[idxB].position,slots[idxA].position];
  return syncLineupToTeam(career,teamUid,slots,state.date);
}

export function substituteLineupFromBench(career,targetPosition,benchPlayerUid,date=''){
  const teamUid=career?.manager?.currentTeamUid;
  const team=career?.teams?.[teamUid];
  if(!team)return career;
  const refDate=resolveLineupDate(career,date);
  const weeklySet=new Set(activeWeeklyRosterUids(career,teamUid,refDate));
  if(!weeklySet.has(benchPlayerUid)){
    const lock=weeklyRosterLockStatus(career,refDate);
    if(lock.locked){
      throw Error('Roster Semanal bloqueado hasta el próximo lunes: solo puedes usar bateadores ya inscritos en el Roster Semanal activo.');
    }
    throw Error('El jugador debe estar inscrito en el Roster Semanal activo para entrar al Lineup.');
  }
  const candidate=career.players?.[benchPlayerUid];
  const excludedStarters=rotationAndFutureStarterUids(career,teamUid,refDate);
  if(!candidate||candidate.retired||candidate.listedPosition==='P'||excludedStarters.has(benchPlayerUid)){
    throw Error('Selecciona un bateador válido del Roster Semanal.');
  }
  if(refDate&&(injuryForDay(team,benchPlayerUid,refDate,career)||playerMedicalStatus(team,benchPlayerUid,refDate,career).status==='out')){
    throw Error('El jugador está de baja médica y no puede entrar al Lineup.');
  }
  const state=getUnifiedLineup(career,teamUid,refDate);
  const slots=state.slots.map(s=>({position:s.position,playerUid:s.playerUid}));
  const targetIdx=slots.findIndex(s=>s.position===targetPosition);
  if(targetIdx<0)throw Error('Posición destino inválida en el Lineup.');
  const existingIdx=slots.findIndex(s=>s.playerUid===benchPlayerUid);
  let replacedUid=null;
  if(existingIdx>=0){
    [slots[existingIdx].playerUid,slots[targetIdx].playerUid]=[slots[targetIdx].playerUid,slots[existingIdx].playerUid];
  }else{
    replacedUid=slots[targetIdx].playerUid;
    slots[targetIdx]={...slots[targetIdx],playerUid:benchPlayerUid};
  }
  return syncLineupToTeam(career,teamUid,slots,refDate,replacedUid);
}

export function reorderBattingOrder(career,fromIndex,toIndex,date=''){
  const teamUid=career?.manager?.currentTeamUid;
  if(!teamUid||fromIndex===toIndex||fromIndex<0||toIndex<0||fromIndex>=DEF_SLOTS.length||toIndex>=DEF_SLOTS.length)return career;
  const state=getUnifiedLineup(career,teamUid,date);
  const slots=state.slots.map(s=>({position:s.position,playerUid:s.playerUid}));
  const [moved]=slots.splice(fromIndex,1);
  slots.splice(toIndex,0,moved);
  return syncLineupToTeam(career,teamUid,slots,state.date);
}

export function autoFillUnifiedLineup(career,date=''){
  const teamUid=career?.manager?.currentTeamUid;
  if(!teamUid)return career;
  const refDate=resolveLineupDate(career,date);
  const eligible=getEligibleWeeklyBatters(career,teamUid,refDate);
  const slots=buildAutoSlots(eligible);
  return syncLineupToTeam(career,teamUid,slots,refDate);
}

export function applyLineupDrop(career,dragPayload,dropTarget,date='',options={}){
  const teamUid=career?.manager?.currentTeamUid;
  if(!career||!teamUid)throw Error('Abre o crea una carrera para editar el Lineup.');
  if(options.readOnly){
    throw Error('No puedes modificar el Lineup de una temporada archivada.');
  }
  const refDate=resolveLineupDate(career,date);
  if(options.enforceWeeklyLock){
    const lockStatus=weeklyRosterLockStatus(career,refDate,options.currentDate??null);
    if(lockStatus.locked){
      throw Error('Roster Semanal bloqueado hasta el próximo lunes. No se permiten cambios mientras el roster semanal esté bloqueado.');
    }
  }
  const drag={
    kind:dragPayload?.kind??'',
    index:Number.isInteger(dragPayload?.index)?dragPayload.index:(dragPayload?.index!==undefined&&dragPayload?.index!==null&&dragPayload?.index!==''?Number(dragPayload.index):null),
    pos:dragPayload?.pos??'',
    playerUid:dragPayload?.playerUid??''
  };
  const drop={
    kind:dropTarget?.kind??'',
    index:Number.isInteger(dropTarget?.index)?dropTarget.index:(dropTarget?.index!==undefined&&dropTarget?.index!==null&&dropTarget?.index!==''?Number(dropTarget.index):null),
    pos:dropTarget?.pos??'',
    playerUid:dropTarget?.playerUid??''
  };

  const state=getUnifiedLineup(career,teamUid,refDate);
  const resolveSlot=(item)=>{
    if(item.pos){
      const idx=state.slots.findIndex(s=>s.position===item.pos);
      if(idx>=0)return {slot:state.slots[idx],idx};
    }
    if(item.index!==null&&item.index>=0&&item.index<state.slots.length){
      return {slot:state.slots[item.index],idx:item.index};
    }
    if(item.playerUid){
      const idx=state.slots.findIndex(s=>s.playerUid===item.playerUid);
      if(idx>=0)return {slot:state.slots[idx],idx};
    }
    return {slot:null,idx:-1};
  };

  let nextCareer=career;
  let action='noop';
  let summary='';
  const affectedUids=new Set();

  if(drag.kind==='bench'&&(drop.kind==='order'||drop.kind==='field')){
    const {slot:targetSlot}=resolveSlot(drop);
    if(!targetSlot)throw Error('Posición destino inválida en el Lineup.');
    if(!drag.playerUid)throw Error('Jugador de banca inválido.');
    nextCareer=substituteLineupFromBench(career,targetSlot.position,drag.playerUid,refDate);
    action='substitute-from-bench';
    const inName=career.players?.[drag.playerUid]?.name??'Jugador';
    summary=`${inName} entra al Lineup en ${targetSlot.position}.`;
    affectedUids.add(drag.playerUid);
  }else if((drag.kind==='order'||drag.kind==='field')&&drop.kind==='bench'){
    const {slot:sourceSlot}=resolveSlot(drag);
    if(!sourceSlot)throw Error('Turno de origen inválido en el Lineup.');
    const benchUid=drop.playerUid||state.bench[0]?.playerUid||'';
    if(!benchUid)throw Error('No hay bateadores disponibles en la banca para sustituir.');
    nextCareer=substituteLineupFromBench(career,sourceSlot.position,benchUid,refDate);
    action='substitute-to-bench';
    const inName=career.players?.[benchUid]?.name??'Jugador';
    summary=`${inName} sustituye en ${sourceSlot.position}; el titular pasa a la banca.`;
    affectedUids.add(benchUid);
  }else if((drag.kind==='order'||drag.kind==='field')&&drop.kind==='order'){
    const from=resolveSlot(drag);
    const to=resolveSlot(drop);
    if(from.idx<0||to.idx<0)throw Error('Turno al bate inválido.');
    if(from.idx!==to.idx){
      nextCareer=reorderBattingOrder(career,from.idx,to.idx,refDate);
      action='reorder-batting-order';
      const movedName=from.slot?.player?.name??'Bateador';
      summary=`${movedName} movido al turno ${to.idx+1} del orden al bate.`;
      if(from.slot?.playerUid)affectedUids.add(from.slot.playerUid);
    }
  }else if((drag.kind==='field'||drag.kind==='order')&&drop.kind==='field'){
    const from=resolveSlot(drag);
    const to=resolveSlot(drop);
    if(!from.slot||!to.slot)throw Error('Posición defensiva inválida en el terreno 2D.');
    if(from.slot.position!==to.slot.position){
      nextCareer=swapLineupFieldPositions(career,from.slot.position,to.slot.position,refDate);
      action='swap-field-positions';
      summary=`Posiciones defensivas intercambiadas: ${from.slot.position} ⇄ ${to.slot.position}.`;
      if(from.slot.playerUid)affectedUids.add(from.slot.playerUid);
      if(to.slot.playerUid)affectedUids.add(to.slot.playerUid);
    }
  }

  const afterState=getUnifiedLineup(nextCareer,teamUid,state.date);
  const warnings=afterState.outOfPositionWarnings??[];
  const affectedWarnings=warnings.filter(w=>affectedUids.has(w.playerUid));
  const warning=affectedWarnings.find(w=>w.severity==='CRITICAL')??affectedWarnings[0]??null;
  return {
    career:nextCareer,
    changed:nextCareer!==career,
    action,
    summary,
    warning,
    warnings
  };
}
