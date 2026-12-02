import {FIELD_ROLES} from '../engine/defensive-alignment.js';
import {canBatAtPosition} from './batting-lineups.js';
import {bullpenRestriction} from './bullpen-availability.js';
import {careerBench} from './career-bench.js';
import {careerPitchingStaff} from './career-bullpen.js';
import {careerStandings,prepareFixtureForMatchday} from './career-games.js';
import {careerSeasonStats} from './career-season-stats.js';
import {playerContractRole,roleMetadata} from './contract-roles.js';
import {addCalendarDays} from './fm-calendar.js';
import {injuryForDay} from './injuries.js';
import {playerMedicalStatus} from './medical-engine.js';
import {pitcherRealtimeStamina,rotationAndFutureStarterUids} from './pitching-manager.js';
import {careerPitchingWorkload,HIGH_FATIGUE} from './pitching-workload.js';
import {playerHandedness,playerPrimaryPosition,playerSecondaryPositions,positionFamiliarity} from './player-bt-positions.js';
import {scheduleDateLabel} from './regular-schedule.js';
import {primarySponsorForTeam} from './sponsors.js';
import {teamForRosterDate} from './reentry-membership.js';
import {stadiumById,stadiumForGame} from './stadiums.js';
import {umpireCrewForMatch} from './umpires.js';
import {isFranchisePitcher} from './starting-rotation.js';
import {tradePlayerOvr} from './trade-evaluation.js';

export const MATCHDAY_BULLPEN_ROLE_ORDER=Object.freeze([
  'relevo_largo',
  'situacional',
  'intermediarios',
  'preparador',
  'cerrador_estelar',
  'depth_pitcher',
  'emergencia',
  'prospecto'
]);

const BULLPEN_ROLE_LABELS=Object.freeze({
  relevo_largo:'Relevista Largo',
  situacional:'Situacional',
  intermediarios:'Intermediario',
  preparador:'Preparador',
  cerrador_estelar:'Cerrador estelar',
  depth_pitcher:'Depth pitcher',
  emergencia:'Emergencia',
  prospecto:'Prospecto'
});

const STAGE_LABELS=Object.freeze({
  'calendar-round':'Serie Regular',
  'round-robin-title':'Round Robin',
  'final-series-title':'Serie Final',
  'regular-qualification-title':'Desempate Serie Regular',
  'round-robin-qualification-title':'Desempate Round Robin'
});

const NIGHT_CONDITIONS=Object.freeze([
  '7:15 PM · Noche despejada · 26°C · Brisa suave del Caribe',
  '7:30 PM · Cielo parcialmente nublado · 25°C · Humedad moderada',
  '7:15 PM · Noche fresca · 24°C · Viento ligero al jardín derecho',
  '7:30 PM · Noche estrellada · 27°C · Condiciones ideales de estadio'
]);

function deterministicNightWeather(date,homeTeamUid){
  let hash=2166136261;
  for(const ch of `${date}:${homeTeamUid}`){
    hash=Math.imul(hash^ch.charCodeAt(0),16777619);
  }
  return NIGHT_CONDITIONS[(hash>>>0)%NIGHT_CONDITIONS.length];
}

function formatEra(era){
  if(!Number.isFinite(era))return '—';
  return era.toFixed(2);
}

function buildStarterCard(career,team,pitcherUid,date,pitchingStatsMap){
  const player=pitcherUid?career?.players?.[pitcherUid]:null;
  if(!player){
    return {
      playerUid:null,
      name:'Por confirmar',
      hand:'D',
      ovr:null,
      era:'—',
      wins:0,
      losses:0,
      stamina:{pct:100,arrival:0,lastDate:null,status:'Listo',tone:'good'}
    };
  }
  const bt=playerHandedness(player);
  const stat=pitchingStatsMap.get(player.playerUid);
  const stamina=pitcherRealtimeStamina(career,team,player.playerUid,date);
  return {
    playerUid:player.playerUid,
    name:player.name,
    hand:bt.lanzamiento==='Z'?'Z':'D',
    ovr:tradePlayerOvr(player.playerUid)??65,
    era:stat&&(stat.outs>0||stat.IP>0)?formatEra(stat.ERA):'—',
    wins:stat?.W??0,
    losses:stat?.L??0,
    stamina
  };
}

function enrichBatterSlot(career,team,date,slot,order){
  const player=slot?.playerUid?career.players?.[slot.playerUid]:null;
  if(!player){
    return {
      order,
      position:slot.position,
      playerUid:null,
      name:null,
      ovr:null,
      bt:null,
      primaryPosition:null,
      secondaryPositions:[],
      familiarity:null,
      medical:{status:'healthy',penaltyPct:0,label:'Saludable'}
    };
  }
  const bt=playerHandedness(player);
  const familiarity=positionFamiliarity(player,slot.position);
  const medical=playerMedicalStatus(team,player.playerUid,date,career);
  return {
    order,
    position:slot.position,
    playerUid:player.playerUid,
    name:player.name,
    ovr:tradePlayerOvr(player.playerUid)??65,
    bt,
    primaryPosition:playerPrimaryPosition(player),
    secondaryPositions:playerSecondaryPositions(player),
    familiarity,
    medical
  };
}

function buildBenchEntry(career,team,date,playerUid){
  const player=career.players?.[playerUid];
  if(!player)return null;
  const bt=playerHandedness(player);
  const medical=playerMedicalStatus(team,playerUid,date,career);
  return {
    playerUid,
    name:player.name,
    listedPosition:player.listedPosition,
    primaryPosition:playerPrimaryPosition(player),
    secondaryPositions:playerSecondaryPositions(player),
    bt,
    ovr:tradePlayerOvr(playerUid)??65,
    medical,
    positions:FIELD_ROLES.filter(role=>canBatAtPosition(player,role))
  };
}

function buildBullpenList(career,team,date,dailyPitcherUids,starterUid){
  const workload=careerPitchingWorkload(career,team,date);
  const yesterday=addCalendarDays(date,-1);
  const relievers=dailyPitcherUids
    .filter(uid=>uid!==starterUid)
    .map(uid=>{
      const player=career.players?.[uid];
      if(!player)return null;
      const contract=team.rosterContracts?.[uid]?.at(-1);
      let roleId=playerContractRole(player,contract);
      if(roleId==='ace'||roleId==='rotacion_habitual'){
        roleId='relevo_largo';
      }
      const meta=roleMetadata(roleId);
      const roleLabel=BULLPEN_ROLE_LABELS[roleId]??meta.label;
      const bt=playerHandedness(player);
      const stamina=pitcherRealtimeStamina(career,team,uid,date);
      const pitchesYesterday=workload[yesterday]?.[uid]??0;
      const restriction=bullpenRestriction(team,date,uid,career);
      const canPitchToday=!restriction&&stamina.pct>30;

      let availabilityLabel=`${stamina.status} · ${stamina.pct}%`;
      let availabilityTone=stamina.tone;
      if(restriction?.type==='reserved'){
        availabilityLabel='Reservado (abridor)';
        availabilityTone='warn';
      }else if(stamina.pct<=30){
        availabilityLabel=`Fatigado / Agotado (${stamina.pct}%)`;
        availabilityTone='warn';
      }else if(pitchesYesterday>0||stamina.restLabel==='Lanzó ayer'){
        availabilityLabel=`Lanzó ayer · ${stamina.pct}%`;
        availabilityTone=stamina.pct<=54?'warn':'mid';
      }else if(stamina.pct<85){
        availabilityLabel=`${stamina.restLabel} · ${stamina.pct}%`;
        availabilityTone=stamina.tone;
      }

      return {
        playerUid:uid,
        name:player.name,
        ovr:tradePlayerOvr(uid)??65,
        bt,
        hand:bt.lanzamiento==='Z'?'Z':'D',
        roleId,
        roleLabel,
        roleColor:meta.color,
        stamina,
        pitchesYesterday,
        restriction,
        canPitchToday,
        availabilityLabel,
        availabilityTone
      };
    })
    .filter(Boolean);

  relievers.sort((a,b)=>{
    const idxA=MATCHDAY_BULLPEN_ROLE_ORDER.indexOf(a.roleId);
    const idxB=MATCHDAY_BULLPEN_ROLE_ORDER.indexOf(b.roleId);
    const rankA=idxA>=0?idxA:99;
    const rankB=idxB>=0?idxB:99;
    return rankA-rankB||b.ovr-a.ovr||a.name.localeCompare(b.name,'es');
  });
  return relievers;
}

function normalizePlayerId(uid){
  return uid!==null&&uid!==undefined?String(uid).trim():'';
}

export function resolveActiveDailyRosterUids(career,ownTeamUid,fixture,workingCareer=null){
  const date=fixture?.date??'';
  const ownTeam=career?.teams?.[ownTeamUid];
  const ownTeamForDate=ownTeam?teamForRosterDate(career,ownTeam,fixture):null;
  const candidateSet=new Set((ownTeamForDate?.candidatePlayerUids??[]).map(normalizePlayerId).filter(Boolean));
  const explicitDaily=ownTeam?.rosterPlan?.daily?.[date];
  const fallbackDaily=ownTeam?.dailyRosterUids;
  const workingDaily=workingCareer?.teams?.[ownTeamUid]?.rosterPlan?.daily?.[date];

  let rawDailyUids=[];
  if(Array.isArray(explicitDaily)&&explicitDaily.length){
    rawDailyUids=explicitDaily;
  }else if(Array.isArray(fallbackDaily)&&fallbackDaily.length){
    rawDailyUids=fallbackDaily.filter(uid=>!candidateSet.size||candidateSet.has(normalizePlayerId(uid)));
  }else if(Array.isArray(workingDaily)){
    rawDailyUids=workingDaily;
  }

  const parallelSet=new Set((ownTeam?.parallelRosterUids??[]).map(normalizePlayerId).filter(Boolean));
  const seen=new Set();
  const dailyExcludedInjured=[];
  const dailyUids=[];
  for(const rawUid of rawDailyUids){
    const uid=normalizePlayerId(rawUid);
    if(!uid||seen.has(uid)||parallelSet.has(uid))continue;
    seen.add(uid);
    const player=career?.players?.[uid];
    if(!player||player.retired)continue;
    if(injuryForDay(ownTeam,uid,date,career)||playerMedicalStatus(ownTeam,uid,date,career).status==='out'){
      dailyExcludedInjured.push({playerUid:uid,name:player.name});
      continue;
    }
    dailyUids.push(uid);
  }
  return {ownTeamForDate:ownTeamForDate??ownTeam,dailyUids,dailyExcludedInjured};
}

function buildWarningsAndValidation(preview,career,team,date){
  const outOfPositionWarnings=[];
  const questionableAlerts=[];
  const seenPlayers=new Set();
  const seenPositions=new Set();
  const dailyBatterSet=new Set((preview.dailyBatterUids??[]).map(normalizePlayerId).filter(Boolean));
  const dailyPitcherSet=new Set((preview.dailyPitcherUids??[]).map(normalizePlayerId).filter(Boolean));
  const liveDailySet=career&&preview.ownTeamUid&&preview.fixture
    ?new Set(resolveActiveDailyRosterUids(career,preview.ownTeamUid,preview.fixture,preview.workingCareer).dailyUids.map(normalizePlayerId))
    :null;
  const errors=[];

  if(!Array.isArray(preview.matchLineup)||preview.matchLineup.length!==FIELD_ROLES.length){
    errors.push(`El lineup definitivo debe tener exactamente ${FIELD_ROLES.length} bateadores.`);
  }else{
    for(const slot of preview.matchLineup){
      if(!FIELD_ROLES.includes(slot.position)){
        errors.push(`Posición defensiva inválida: ${slot.position??'vacía'}.`);
      }else if(seenPositions.has(slot.position)){
        errors.push(`Posición defensiva duplicada: ${slot.position}.`);
      }else{
        seenPositions.add(slot.position);
      }
      const uid=normalizePlayerId(slot.playerUid);
      if(!uid){
        errors.push(`Falta asignar un bateador en ${slot.position}.`);
        continue;
      }
      if(seenPlayers.has(uid)){
        errors.push(`${slot.name??uid} aparece más de una vez en el lineup.`);
      }else{
        seenPlayers.add(uid);
      }
      if(!dailyBatterSet.has(uid)||(liveDailySet&&!liveDailySet.has(uid))){
        const playerName=slot.name??career?.players?.[uid]?.name??uid;
        errors.push(`${playerName} (${slot.position}) no pertenece al Roster Diario activo de hoy y debe ser sustituido.`);
      }
      if(slot.familiarity?.tier==='OUT_OF_POSITION'){
        outOfPositionWarnings.push({
          position:slot.position,
          playerUid:uid,
          severity:slot.familiarity.severity,
          message:`${slot.name} (${slot.primaryPosition}) jugará ${slot.position} fuera de su posición natural.`
        });
      }
      if(slot.medical?.status==='questionable'){
        questionableAlerts.push({
          playerUid:uid,
          name:slot.name,
          message:`${slot.name} está Cuestionable (-${Math.round((slot.medical.penaltyPct??0.15)*100)}% atributos) por molestia física.`
        });
      }
    }
    for(const role of FIELD_ROLES){
      if(!seenPositions.has(role)){
        errors.push(`Falta cubrir la posición defensiva ${role}.`);
      }
    }
  }

  const starterUid=normalizePlayerId(preview.starterUid);
  if(!starterUid){
    errors.push('Debes asignar un abridor inscrito en el Roster Diario activo.');
  }else if(!dailyPitcherSet.has(starterUid)||(liveDailySet&&!liveDailySet.has(starterUid))){
    const pName=career?.players?.[starterUid]?.name??preview.header?.duel?.[preview.ownSide]?.name??starterUid;
    errors.push(`El abridor ${pName} no pertenece al Roster Diario activo de hoy y debe ser sustituido.`);
  }else if(team&&career){
    const starterMed=playerMedicalStatus(team,starterUid,date,career);
    if(starterMed.status==='questionable'){
      const pName=career.players?.[starterUid]?.name??starterUid;
      questionableAlerts.push({
        playerUid:starterUid,
        name:pName,
        message:`El abridor ${pName} figura Cuestionable (-${Math.round((starterMed.penaltyPct??0.15)*100)}% atributos).`
      });
    }
  }

  return {
    outOfPositionWarnings,
    questionableAlerts,
    validation:{ready:errors.length===0,errors}
  };
}

function pickBestDailyReplacement(career,position,candidates,usedSet){
  const available=candidates
    .map(normalizePlayerId)
    .filter(uid=>uid&&!usedSet.has(uid))
    .map(uid=>career.players[uid])
    .filter(p=>p&&canBatAtPosition(p,position));
  if(!available.length)return null;
  const rankFam=p=>{
    const tier=positionFamiliarity(p,position).tier;
    return tier==='PRIMARY'?0:tier==='SECONDARY'?1:2;
  };
  available.sort((a,b)=>rankFam(a)-rankFam(b)||(tradePlayerOvr(b.playerUid)??65)-(tradePlayerOvr(a.playerUid)??65)||a.name.localeCompare(b.name,'es'));
  return available[0].playerUid;
}

export function validateMatchdayPreview(preview,career=null){
  if(!preview||!Array.isArray(preview.matchLineup)){
    return {ready:false,errors:['Previa del partido no inicializada.']};
  }
  const team=career?.teams?.[preview.ownTeamUid]??null;
  return buildWarningsAndValidation(preview,career,team,preview.date).validation;
}

export function buildMatchdayPreview(career,{fixture,stage='calendar-round',reviewByUid=new Map(),preferredMode='live'}={}){
  if(!career||!fixture)throw Error('No hay partido pendiente para abrir la Previa.');
  const {fixture:resolvedFixture,clubs,workingCareer}=prepareFixtureForMatchday(career,fixture,reviewByUid);
  const date=resolvedFixture.date;
  const ownTeamUid=career.manager?.currentTeamUid;
  const ownSide=resolvedFixture.homeTeamUid===ownTeamUid?'home':resolvedFixture.awayTeamUid===ownTeamUid?'away':null;
  if(!ownSide)throw Error('El partido seleccionado no pertenece a tu franquicia.');

  const ownTeam=career.teams[ownTeamUid];
  const {ownTeamForDate,dailyUids,dailyExcludedInjured}=resolveActiveDailyRosterUids(career,ownTeamUid,resolvedFixture,workingCareer);

  const excludedStarters=new Set([...rotationAndFutureStarterUids(career,ownTeamUid,date)].map(normalizePlayerId).filter(Boolean));
  const dailyBatterUids=dailyUids.filter(uid=>{
    const player=career.players?.[uid];
    return player&&player.listedPosition!=='P'&&FIELD_ROLES.some(role=>canBatAtPosition(player,role))&&!excludedStarters.has(normalizePlayerId(uid));
  });
  const dailyPitcherUids=dailyUids.filter(uid=>isFranchisePitcher(ownTeamForDate,career.players,uid));
  const dailyBatterSet=new Set(dailyBatterUids.map(normalizePlayerId));
  const dailyPitcherSet=new Set(dailyPitcherUids.map(normalizePlayerId));

  const preloadAlerts=[];
  for(const item of dailyExcludedInjured){
    preloadAlerts.push(`Baja médica: ${item.name} fue excluido de la convocatoria de hoy.`);
  }

  const savedStarterUid=normalizePlayerId(ownTeam?.rosterPlan?.startingPitchers?.[date]??clubs[ownSide].pitcherUid);
  const starterUid=savedStarterUid&&dailyPitcherSet.has(savedStarterUid)
    ?savedStarterUid
    :(dailyPitcherUids[0]??null);
  if(savedStarterUid&&!dailyPitcherSet.has(savedStarterUid)){
    const starterName=career.players?.[savedStarterUid]?.name??savedStarterUid;
    preloadAlerts.push(`Ajuste automático de abridor: ${starterName} no está inscrito en el Roster Diario de hoy.`);
  }

  const datedLineup=ownTeam.rosterPlan?.battingLineups?.[date];
  const hasDatedLineup=Array.isArray(datedLineup)&&datedLineup.length===FIELD_ROLES.length&&datedLineup.every(s=>s?.playerUid);
  const baseSource=hasDatedLineup
    ?datedLineup
    :Array.isArray(ownTeam.generalLineup)&&ownTeam.generalLineup.length===FIELD_ROLES.length
      ?ownTeam.generalLineup
      :clubs[ownSide].lineup;

  const usedBatters=new Set();
  let expelledFromDailyCount=0;
  const slotAlerts=[];
  const preliminarySlots=FIELD_ROLES.map((fallbackRole,idx)=>{
    const raw=baseSource[idx]??{position:fallbackRole,playerUid:null};
    const pos=FIELD_ROLES.includes(raw.position)?raw.position:fallbackRole;
    const rawUid=normalizePlayerId(raw.playerUid);
    if(rawUid&&dailyBatterSet.has(rawUid)&&!usedBatters.has(rawUid)){
      usedBatters.add(rawUid);
      return {position:pos,playerUid:rawUid};
    }
    if(rawUid){
      const rawPlayer=career.players?.[rawUid];
      const isMedicalOut=Boolean(rawPlayer&&(injuryForDay(ownTeam,rawUid,date,career)||playerMedicalStatus(ownTeam,rawUid,date,career).status==='out'));
      if(!isMedicalOut)expelledFromDailyCount++;
      const reason=rawPlayer
        ?(isMedicalOut
          ?'está de baja médica hoy'
          :'no está inscrito en el Roster Diario de hoy')
        :'no está disponible';
      slotAlerts.push(`Ajuste automático en ${pos}: ${rawPlayer?.name??rawUid} ${reason}.`);
    }
    return {position:pos,playerUid:null};
  });
  if(expelledFromDailyCount>0){
    preloadAlerts.push('Se ajustaron vacantes porque algunos titulares no están en el Roster Diario de hoy.');
  }
  preloadAlerts.push(...slotAlerts);

  const resolvedSlots=preliminarySlots.map(slot=>{
    if(slot.playerUid)return slot;
    const replacement=pickBestDailyReplacement(career,slot.position,dailyBatterUids,usedBatters);
    if(replacement)usedBatters.add(normalizePlayerId(replacement));
    return {position:slot.position,playerUid:replacement};
  });

  const matchLineup=resolvedSlots.map((slot,idx)=>enrichBatterSlot(career,ownTeamForDate,date,slot,idx+1));
  const starterSet=new Set(matchLineup.map(s=>normalizePlayerId(s.playerUid)).filter(Boolean));
  const matchBench=dailyBatterUids
    .filter(uid=>!starterSet.has(normalizePlayerId(uid)))
    .map(uid=>buildBenchEntry(career,ownTeamForDate,date,uid))
    .filter(Boolean)
    .sort((a,b)=>b.ovr-a.ovr||a.name.localeCompare(b.name,'es'));

  const eligibleDailyStarters=dailyPitcherUids
    .map(uid=>buildStarterCard(career,ownTeamForDate,uid,date,new Map()))
    .sort((a,b)=>(b.ovr??0)-(a.ovr??0));

  const dailyBullpen=buildBullpenList(career,ownTeamForDate,date,dailyPitcherUids,starterUid);

  const standingsMap=new Map(careerStandings(career).map(row=>[row.teamUid,row]));
  let pitchingStatsMap=new Map();
  try{
    const phase=stage==='round-robin-title'?'roundRobin':stage==='final-series-title'?'final':'regular';
    const stats=careerSeasonStats(career,{phase});
    pitchingStatsMap=new Map((stats?.pitching??[]).map(row=>[row.playerUid,row]));
  }catch{
    pitchingStatsMap=new Map();
  }

  const awayTeam=career.teams[resolvedFixture.awayTeamUid];
  const homeTeam=career.teams[resolvedFixture.homeTeamUid];
  const awayRecord=standingsMap.get(awayTeam.teamUid)??{wins:0,losses:0};
  const homeRecord=standingsMap.get(homeTeam.teamUid)??{wins:0,losses:0};
  const stadium=stadiumById(homeTeam.stadiumId)?.name??stadiumForGame(resolvedFixture)?.name??'Estadio por confirmar';
  const dayGames=career.universe?.rosterCalendar?.find(d=>d.date===date)?.games??null;
  const umpireCrew=umpireCrewForMatch(resolvedFixture,{seasonLabel:career.universe?.seasonLabel??'',dayGames});

  const header={
    awayTeam:{teamUid:awayTeam.teamUid,name:awayTeam.name,short:awayTeam.short??awayTeam.name,wins:awayRecord.wins,losses:awayRecord.losses},
    homeTeam:{teamUid:homeTeam.teamUid,name:homeTeam.name,short:homeTeam.short??homeTeam.name,wins:homeRecord.wins,losses:homeRecord.losses},
    stadium,
    date,
    dateLabel:scheduleDateLabel(date),
    stageLabel:STAGE_LABELS[stage]??'Jornada LIDOM',
    weatherLabel:deterministicNightWeather(date,homeTeam.teamUid),
    homeSponsor:primarySponsorForTeam(homeTeam),
    umpireCrew,
    duel:{
      away:buildStarterCard(career,awayTeam,ownSide==='away'?starterUid:clubs.away.pitcherUid,date,pitchingStatsMap),
      home:buildStarterCard(career,homeTeam,ownSide==='home'?starterUid:clubs.home.pitcherUid,date,pitchingStatsMap)
    }
  };

  const preview={
    fixture:resolvedFixture,
    stage,
    preferredMode,
    date,
    ownTeamUid,
    ownSide,
    workingCareer,
    preparedClubs:clubs,
    dailyUids,
    dailyBatterUids,
    dailyPitcherUids,
    starterUid,
    matchLineup,
    matchBench,
    eligibleDailyStarters,
    dailyBullpen,
    preloadAlerts,
    umpireCrew,
    header
  };
  const checks=buildWarningsAndValidation(preview,career,ownTeam,date);
  return {...preview,...checks};
}

export function moveMatchdayBattingOrder(preview,fromIndex,toIndex){
  if(!preview||fromIndex===toIndex||fromIndex<0||toIndex<0||fromIndex>=FIELD_ROLES.length||toIndex>=FIELD_ROLES.length){
    return preview;
  }
  const next=[...preview.matchLineup];
  const [moved]=next.splice(fromIndex,1);
  next.splice(toIndex,0,moved);
  const renumbered=next.map((slot,idx)=>({...slot,order:idx+1}));
  return {
    ...preview,
    matchLineup:renumbered
  };
}

export function swapMatchdayPositions(preview,posA,posB){
  if(!preview||!posA||!posB||posA===posB)return preview;
  const idxA=preview.matchLineup.findIndex(s=>s.position===posA);
  const idxB=preview.matchLineup.findIndex(s=>s.position===posB);
  if(idxA<0||idxB<0)return preview;
  const next=preview.matchLineup.map((slot,idx)=>{
    if(idx===idxA){
      const fam=slot.playerUid?positionFamiliarity({playerUid:slot.playerUid,listedPosition:slot.primaryPosition,posicionesSecundarias:slot.secondaryPositions},posB):null;
      return {...slot,position:posB,familiarity:fam};
    }
    if(idx===idxB){
      const fam=slot.playerUid?positionFamiliarity({playerUid:slot.playerUid,listedPosition:slot.primaryPosition,posicionesSecundarias:slot.secondaryPositions},posA):null;
      return {...slot,position:posA,familiarity:fam};
    }
    return slot;
  });
  const outWarnings=[];
  for(const slot of next){
    if(slot.familiarity?.tier==='OUT_OF_POSITION'){
      outWarnings.push({
        position:slot.position,
        playerUid:slot.playerUid,
        severity:slot.familiarity.severity,
        message:`${slot.name} (${slot.primaryPosition}) jugará ${slot.position} fuera de su posición natural.`
      });
    }
  }
  return {...preview,matchLineup:next,outOfPositionWarnings:outWarnings};
}

export function substituteMatchdayBatter(preview,targetPosition,playerUid,career){
  if(!preview||!career)throw Error('Previa del partido no disponible.');
  const normUid=normalizePlayerId(playerUid);
  const dailyBatterSet=new Set((preview.dailyBatterUids??[]).map(normalizePlayerId));
  if(!normUid||!dailyBatterSet.has(normUid)){
    throw Error('Reglamento LIDOM: Solo puedes seleccionar jugadores inscritos en el Roster Diario activo.');
  }
  const targetIdx=preview.matchLineup.findIndex(s=>s.position===targetPosition);
  if(targetIdx<0)throw Error(`Posición no encontrada en el lineup: ${targetPosition}.`);

  const ownTeam=career.teams[preview.ownTeamUid];
  const existingIdx=preview.matchLineup.findIndex(s=>normalizePlayerId(s.playerUid)===normUid);
  let nextLineup;
  if(existingIdx>=0){
    const currentTargetUid=preview.matchLineup[targetIdx].playerUid;
    nextLineup=preview.matchLineup.map((slot,idx)=>{
      if(idx===targetIdx)return enrichBatterSlot(career,ownTeam,preview.date,{position:slot.position,playerUid:normUid},idx+1);
      if(idx===existingIdx)return enrichBatterSlot(career,ownTeam,preview.date,{position:slot.position,playerUid:currentTargetUid},idx+1);
      return slot;
    });
  }else{
    nextLineup=preview.matchLineup.map((slot,idx)=>idx===targetIdx
      ?enrichBatterSlot(career,ownTeam,preview.date,{position:slot.position,playerUid:normUid},idx+1)
      :slot);
  }

  const starterSet=new Set(nextLineup.map(s=>normalizePlayerId(s.playerUid)).filter(Boolean));
  const matchBench=preview.dailyBatterUids
    .filter(uid=>!starterSet.has(normalizePlayerId(uid)))
    .map(uid=>buildBenchEntry(career,ownTeam,preview.date,uid))
    .filter(Boolean)
    .sort((a,b)=>b.ovr-a.ovr||a.name.localeCompare(b.name,'es'));

  const updated={...preview,matchLineup:nextLineup,matchBench};
  const checks=buildWarningsAndValidation(updated,career,ownTeam,preview.date);
  return {...updated,...checks};
}

export function setMatchdayStarter(preview,starterUid,career){
  if(!preview||!career)throw Error('Previa del partido no disponible.');
  const normStarterUid=normalizePlayerId(starterUid);
  const dailyPitcherSet=new Set((preview.dailyPitcherUids??[]).map(normalizePlayerId));
  if(!normStarterUid||!dailyPitcherSet.has(normStarterUid)){
    throw Error('Reglamento LIDOM: Solo puedes elegir un abridor inscrito en el Roster Diario activo.');
  }
  const ownTeam=career.teams[preview.ownTeamUid];
  const dailyBullpen=buildBullpenList(career,ownTeam,preview.date,preview.dailyPitcherUids,normStarterUid);

  let pitchingStatsMap=new Map();
  try{
    const phase=preview.stage==='round-robin-title'?'roundRobin':preview.stage==='final-series-title'?'final':'regular';
    const stats=careerSeasonStats(career,{phase});
    pitchingStatsMap=new Map((stats?.pitching??[]).map(row=>[row.playerUid,row]));
  }catch{
    pitchingStatsMap=new Map();
  }

  const header={
    ...preview.header,
    duel:{
      ...preview.header.duel,
      [preview.ownSide]:buildStarterCard(career,ownTeam,normStarterUid,preview.date,pitchingStatsMap)
    }
  };
  const updated={...preview,starterUid:normStarterUid,dailyBullpen,header};
  const checks=buildWarningsAndValidation(updated,career,ownTeam,preview.date);
  return {...updated,...checks};
}

export function applyMatchdayPreviewToPrepared(career,preview){
  if(!career||!preview)throw Error('No hay Previa del Partido para confirmar.');
  const validation=validateMatchdayPreview(preview,career);
  if(!validation.ready){
    throw Error(validation.errors[0]??'Completa el lineup definitivo (9 bateadores y abridor) antes de iniciar.');
  }

  const date=preview.date;
  const ownTeamUid=preview.ownTeamUid;
  const ownTeamBase=teamForRosterDate(preview.workingCareer,preview.workingCareer.teams[ownTeamUid],preview.fixture);
  const ownTeamDaily={
    ...ownTeamBase,
    rosterPlan:{
      ...(ownTeamBase.rosterPlan??{}),
      daily:{
        ...(ownTeamBase.rosterPlan?.daily??{}),
        [date]:[...preview.dailyUids]
      }
    }
  };

  const lineup=preview.matchLineup.map(slot=>{
    const uid=normalizePlayerId(slot.playerUid);
    return {
      playerUid:uid,
      name:career.players[uid].name,
      position:slot.position
    };
  });
  const starterUid=normalizePlayerId(preview.starterUid);
  const pitchingStaff=careerPitchingStaff(preview.workingCareer,ownTeamDaily,date,starterUid);
  const staffUids=new Set(pitchingStaff.map(p=>normalizePlayerId(p.playerUid)));
  const bench=careerBench(preview.workingCareer,ownTeamDaily,date,lineup)
    .filter(player=>!staffUids.has(normalizePlayerId(player.playerUid)));

  return {
    fixture:preview.fixture,
    clubs:{
      ...preview.preparedClubs,
      [preview.ownSide]:{
        ...preview.preparedClubs[preview.ownSide],
        automatic:false,
        pitcherUid:starterUid,
        pitcherName:career.players[starterUid].name,
        pitchingStaff,
        lineup,
        bench
      }
    }
  };
}

export function applyMatchdayDrop(preview,dragPayload,dropTarget,career){
  if(!preview||!career)throw Error('Previa del partido no disponible.');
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

  const resolveSlot=item=>{
    if(item.pos){
      const idx=preview.matchLineup.findIndex(s=>s.position===item.pos);
      if(idx>=0)return {slot:preview.matchLineup[idx],idx};
    }
    if(item.index!==null&&item.index>=0&&item.index<preview.matchLineup.length){
      return {slot:preview.matchLineup[item.index],idx:item.index};
    }
    if(item.playerUid){
      const idx=preview.matchLineup.findIndex(s=>s.playerUid===item.playerUid);
      if(idx>=0)return {slot:preview.matchLineup[idx],idx};
    }
    return {slot:null,idx:-1};
  };

  let nextPreview=preview;
  let action='noop';
  let summary='';
  const affectedUids=new Set();

  if(drag.kind==='bench'&&drop.kind==='order'){
    const {slot:targetSlot}=resolveSlot(drop);
    if(!targetSlot)throw Error('Posición destino inválida en la previa.');
    if(!drag.playerUid)throw Error('Jugador de banca inválido.');
    nextPreview=substituteMatchdayBatter(preview,targetSlot.position,drag.playerUid,career);
    action='substitute-from-bench';
    const inName=career.players?.[drag.playerUid]?.name??'Jugador';
    summary=`${inName} entra en ${targetSlot.position} solo para este partido.`;
    affectedUids.add(drag.playerUid);
  }else if(drag.kind==='order'&&drop.kind==='bench'){
    const {slot:sourceSlot}=resolveSlot(drag);
    if(!sourceSlot)throw Error('Turno de origen inválido en la previa.');
    const benchUid=drop.playerUid||preview.matchBench[0]?.playerUid||'';
    if(!benchUid)throw Error('No hay bateadores disponibles en la banca del Roster Diario.');
    nextPreview=substituteMatchdayBatter(preview,sourceSlot.position,benchUid,career);
    action='substitute-to-bench';
    const inName=career.players?.[benchUid]?.name??'Jugador';
    summary=`${inName} sustituye en ${sourceSlot.position} solo para este partido.`;
    affectedUids.add(benchUid);
  }else if(drag.kind==='order'&&drop.kind==='order'){
    const from=resolveSlot(drag);
    const to=resolveSlot(drop);
    if(from.idx<0||to.idx<0)throw Error('Turno al bate inválido en la previa.');
    if(from.idx!==to.idx){
      nextPreview=moveMatchdayBattingOrder(preview,from.idx,to.idx);
      action='reorder-batting-order';
      const movedName=from.slot?.name??'Bateador';
      summary=`${movedName} movido al turno ${to.idx+1} solo para este partido.`;
      if(from.slot?.playerUid)affectedUids.add(from.slot.playerUid);
    }
  }

  const warnings=nextPreview.outOfPositionWarnings??[];
  const affectedWarnings=warnings.filter(w=>affectedUids.has(w.playerUid));
  const warning=affectedWarnings.find(w=>w.severity==='CRITICAL')??affectedWarnings[0]??null;
  return {
    preview:nextPreview,
    changed:nextPreview!==preview,
    action,
    summary,
    warning
  };
}

export function refreshMatchdayPreviewFromCareer(preview,updatedCareer,reviewByUid=new Map()){
  if(!preview||!updatedCareer)return preview;
  const date=preview.date;
  const ownTeamUid=preview.ownTeamUid;
  const ownTeam=updatedCareer.teams?.[ownTeamUid];
  if(!ownTeam)return preview;

  const {ownTeamForDate,dailyUids}=resolveActiveDailyRosterUids(updatedCareer,ownTeamUid,preview.fixture,preview.workingCareer);
  const excludedStarters=new Set([...rotationAndFutureStarterUids(updatedCareer,ownTeamUid,date)].map(normalizePlayerId).filter(Boolean));

  const dailyBatterUids=dailyUids.filter(uid=>{
    const player=updatedCareer.players?.[uid];
    return player&&player.listedPosition!=='P'&&FIELD_ROLES.some(role=>canBatAtPosition(player,role))&&!excludedStarters.has(normalizePlayerId(uid));
  });
  const dailyPitcherUids=dailyUids.filter(uid=>isFranchisePitcher(ownTeamForDate,updatedCareer.players,uid));
  const dailyBatterSet=new Set(dailyBatterUids);
  const dailyPitcherSet=new Set(dailyPitcherUids);

  const preloadAlerts=[];
  const nextLineup=preview.matchLineup.map(slot=>{
    const uid=normalizePlayerId(slot.playerUid);
    if(uid&&!dailyBatterSet.has(uid)){
      const pName=updatedCareer.players?.[uid]?.name??uid;
      preloadAlerts.push(`${pName} salió del Roster Diario de hoy y dejó libre el puesto de ${slot.position}.`);
      return enrichBatterSlot(updatedCareer,ownTeamForDate,date,{position:slot.position,playerUid:null},slot.order);
    }
    return enrichBatterSlot(updatedCareer,ownTeamForDate,date,{position:slot.position,playerUid:uid||null},slot.order);
  });

  const starterCandidate=normalizePlayerId(preview.starterUid);
  const planStarter=normalizePlayerId(ownTeam.rosterPlan?.startingPitchers?.[date]);
  const starterUid=dailyPitcherSet.has(starterCandidate)
    ?starterCandidate
    :(dailyPitcherSet.has(planStarter)?planStarter:(dailyPitcherUids[0]??null));

  const starterSet=new Set(nextLineup.map(s=>normalizePlayerId(s.playerUid)).filter(Boolean));
  const matchBench=dailyBatterUids
    .filter(uid=>!starterSet.has(uid))
    .map(uid=>buildBenchEntry(updatedCareer,ownTeamForDate,date,uid))
    .filter(Boolean)
    .sort((a,b)=>b.ovr-a.ovr||a.name.localeCompare(b.name,'es'));

  const eligibleDailyStarters=dailyPitcherUids
    .map(uid=>buildStarterCard(updatedCareer,ownTeamForDate,uid,date,new Map()))
    .sort((a,b)=>(b.ovr??0)-(a.ovr??0));

  const dailyBullpen=buildBullpenList(updatedCareer,ownTeamForDate,date,dailyPitcherUids,starterUid);

  let pitchingStatsMap=new Map();
  try{
    const phase=preview.stage==='round-robin-title'?'roundRobin':preview.stage==='final-series-title'?'final':'regular';
    const stats=careerSeasonStats(updatedCareer,updatedCareer.universe.seasonLabel,'',phase);
    pitchingStatsMap=new Map((stats?.pitching??[]).map(row=>[row.playerUid,row]));
  }catch{
    pitchingStatsMap=new Map();
  }

  const header={
    ...preview.header,
    duel:{
      ...preview.header.duel,
      [preview.ownSide]:buildStarterCard(updatedCareer,ownTeamForDate,starterUid,date,pitchingStatsMap)
    }
  };

  const nextWorkingCareer={
    ...preview.workingCareer,
    teams:{
      ...preview.workingCareer.teams,
      [ownTeamUid]:{
        ...preview.workingCareer.teams[ownTeamUid],
        rosterPlan:ownTeam.rosterPlan
      }
    }
  };

  const updated={
    ...preview,
    workingCareer:nextWorkingCareer,
    dailyUids,
    dailyBatterUids,
    dailyPitcherUids,
    starterUid,
    matchLineup:nextLineup,
    matchBench,
    eligibleDailyStarters,
    dailyBullpen,
    preloadAlerts,
    umpireCrew:preview.umpireCrew,
    header
  };
  const checks=buildWarningsAndValidation(updated,updatedCareer,ownTeam,date);
  return {...updated,...checks};
}
