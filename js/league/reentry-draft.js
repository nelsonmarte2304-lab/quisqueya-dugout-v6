import {regularQualification} from './regular-qualification.js';
import {careerForCalendarSeason,seasonYear} from './calendar-seasons.js';
import {candidatesDuringSeason} from './trade-history.js';
import {rosterConditionReference,rosterNationality} from './rosters.js';
import {injuryForDay} from './injuries.js';
import {playerMedicalStatus} from './medical-engine.js';
import {REENTRY_ROUNDS,REENTRY_TURNS} from './reentry-membership.js';
import {tradePlayerOvr} from './trade-evaluation.js';

const model='B67_REENTRY_DRAFT_v1';
const maxImports=3;
const minNatives=REENTRY_ROUNDS-maxImports;
const orders=[[0,1,2,3],[1,0,3,2],[2,3,0,1],[3,2,1,0]];
const slots=teams=>Array.from({length:REENTRY_ROUNDS},(_,round)=>
  orders[round%orders.length].map(index=>teams[index])).flat();
const seasonDraft=career=>career.universe.reentryDrafts?.[career.universe.seasonLabel];
const playedSemifinal=career=>career.universe.roundRobin?.[career.universe.seasonLabel]?.games.length>0;

function counts(picks,teamUid){
  const own=picks.filter(pick=>pick.teamUid===teamUid);
  return {natives:own.filter(pick=>pick.condition==='Nativo').length,imports:own.filter(pick=>pick.condition==='Importado').length};
}

function canFinish(teams,picks,pool){
  const used=new Set(picks.map(pick=>pick.playerUid));
  const natives=pool.filter(p=>p.condition==='Nativo'&&!used.has(p.playerUid)).length;
  const imports=pool.length-used.size-natives;
  let neededNatives=0,importCapacity=0;
  for(const uid of teams){
    const current=counts(picks,uid);
    if(current.imports>maxImports)return false;
    neededNatives+=Math.max(0,minNatives-current.natives);
    importCapacity+=Math.min(maxImports-current.imports,REENTRY_ROUNDS-current.natives-current.imports);
  }
  return natives>=neededNatives&&natives+Math.min(imports,importCapacity)>=REENTRY_TURNS-picks.length;
}

function legalChoices(teams,draft){
  const teamUid=slots(teams)[draft.picks.length];
  if(!teamUid)return [];
  const used=new Set(draft.picks.map(pick=>pick.playerUid));
  return draft.pool.filter(player=>!used.has(player.playerUid)
    &&canFinish(teams,[...draft.picks,{teamUid,...player}],draft.pool));
}

export function reentryDraftView(career){
  const qualification=regularQualification(career);
  if(qualification.status!=='qualified')return null;
  const teams=qualification.qualified,draft=seasonDraft(career);
  if(!draft)return {teams,legacy:playedSemifinal(career),picks:[]};
  const order=slots(teams),turn=order[draft.picks.length]??null;
  const choices=legalChoices(teams,draft);
  const legalSet=new Set(choices.map(c=>c.playerUid));
  const usedSet=new Set(draft.picks.map(p=>p.playerUid));
  const turnCounts=turn?counts(draft.picks,turn):null;
  const availablePool=draft.pool.filter(p=>!usedSet.has(p.playerUid)).map(item=>{
    const legal=legalSet.has(item.playerUid);
    let blockedReason=null;
    if(!legal&&turn){
      if(item.condition==='Importado'&&turnCounts.imports>=maxImports){
        blockedReason='Máximo de 3 importados alcanzado (debes completar al menos 3 nativos)';
      }else if(item.condition==='Importado'){
        blockedReason='Bloqueado por cuota reglamentaria (mínimo 3 nativos en 6 rondas)';
      }else{
        blockedReason='Bloqueado por restricción de cupos del sorteo';
      }
    }
    return {...item,legal,blockedReason};
  });
  const schedule=order.map((teamUid,idx)=>({
    pickNo:idx+1,
    round:Math.floor(idx/teams.length)+1,
    teamUid,
    completed:idx<draft.picks.length,
    onClock:Boolean(turn)&&idx===draft.picks.length,
    pickEntry:draft.picks[idx]??null
  }));
  return {teams,picks:draft.picks,turn,pool:draft.pool,choices,availablePool,schedule,
    started:true,complete:!turn,rounds:REENTRY_ROUNDS,totalPicks:REENTRY_TURNS,minNatives,maxImports,
    round:Math.min(REENTRY_ROUNDS,Math.floor(draft.picks.length/teams.length)+1),
    progress:teams.map(teamUid=>({teamUid,...counts(draft.picks,teamUid)}))};
}

function saveDraft(career,draft){
  const {universe}=career;
  return {...career,universe:{...universe,reentryDrafts:{...universe.reentryDrafts,[universe.seasonLabel]:draft}}};
}

export function startReentryDraft(career,reviewByUid){
  const qualification=regularQualification(career);
  if(qualification.status!=='qualified'||seasonDraft(career)||playedSemifinal(career))
    throw Error('El Draft de Reingreso se inicia una sola vez, antes de jugar el Round Robin.');
  const date=qualification.fixtures.at(-1)?.date??career.universe.rosterCalendar.at(-1).date;
  const pool=[];
  for(const team of Object.values(career.teams)){
    if(qualification.qualified.includes(team.teamUid))continue;
    const parallelSet=new Set(team.parallelRosterUids??[]);
    for(const playerUid of team.candidatePlayerUids){
      if(parallelSet.has(playerUid))continue;
      const player=career.players[playerUid];
      const {condition,source}=rosterConditionReference(player,reviewByUid?.get(playerUid));
      if(!player||player.retired||condition==='Por verificar'||injuryForDay(team,playerUid,date,career)
        ||playerMedicalStatus(team,playerUid,date,career).status==='out')continue;
      pool.push({playerUid,sourceTeamUid:team.teamUid,condition,source});
    }
  }
  if(!canFinish(qualification.qualified,[],pool))
    throw Error('El grupo disponible no alcanza para completar 24 selecciones y el mínimo de nativos.');
  return saveDraft(career,{model,pool,picks:[]});
}

export function makeReentryPick(career,playerUid){
  const view=reentryDraftView(career);
  if(!view?.turn||view.turn!==career.manager.currentTeamUid||playedSemifinal(career))
    throw Error('Espera el turno de tu franquicia para elegir.');
  const choice=view.choices.find(player=>player.playerUid===playerUid);
  if(!choice)throw Error('El jugador ya fue elegido o esta selección impediría cumplir los cupos.');
  const draft=seasonDraft(career);
  return saveDraft(career,{...draft,picks:[...draft.picks,{teamUid:view.turn,...choice}]});
}

function chooseAiReentryPick(career,teams,draft,picks,teamUid){
  const armNeeded=picks.filter(p=>p.teamUid===teamUid&&career.players[p.playerUid].listedPosition==='P').length<2;
  const rating=item=>{
    const player=career.players[item.playerUid],pitcher=player.listedPosition==='P';
    const ovr=tradePlayerOvr(item.playerUid,career);
    const skill=Number.isFinite(ovr)?ovr:(pitcher?player.legacyRatings?.controlRating:player.legacyRatings?.contactRating??player.legacyRatings?.contact);
    return (pitcher===armNeeded?100:0)+(Number.isFinite(skill)?skill:0);
  };
  const choice=legalChoices(teams,{...draft,picks}).sort((a,b)=>
    (rating(b)||0)-(rating(a)||0)||career.players[a.playerUid].name.localeCompare(career.players[b.playerUid].name,'es')
    ||a.playerUid.localeCompare(b.playerUid))[0];
  if(!choice)throw Error('Ninguna selección disponible cumple los cupos.');
  return choice;
}

export function simulateReentryOnePick(career,{allowUserAuto=false}={}){
  const view=reentryDraftView(career);
  if(!view?.turn||playedSemifinal(career))throw Error('El Draft de Reingreso no está activo.');
  if(!allowUserAuto&&view.turn===career.manager.currentTeamUid)
    throw Error('El turno actual requiere tu elección.');
  const draft=seasonDraft(career),picks=[...draft.picks];
  const choice=chooseAiReentryPick(career,view.teams,draft,picks,view.turn);
  picks.push({teamUid:view.turn,...choice});
  return saveDraft(career,{...draft,picks});
}

export function simulateReentryTurns(career){
  const view=reentryDraftView(career);
  if(!view?.turn||view.turn===career.manager.currentTeamUid||playedSemifinal(career))
    throw Error('El turno actual requiere tu elección o el draft ya terminó.');
  const draft=seasonDraft(career),picks=[...draft.picks];
  const order=slots(view.teams);
  while(order[picks.length]&&order[picks.length]!==career.manager.currentTeamUid){
    const teamUid=order[picks.length];
    const choice=chooseAiReentryPick(career,view.teams,draft,picks,teamUid);
    picks.push({teamUid,...choice});
  }
  return saveDraft(career,{...draft,picks});
}

export function simulateReentryRound(career,{autoPickUser=true}={}){
  const view=reentryDraftView(career);
  if(!view?.started||playedSemifinal(career))throw Error('Inicia el Draft de Reingreso primero.');
  if(view.complete)return career;
  const draft=seasonDraft(career),picks=[...draft.picks],order=slots(view.teams);
  const targetRound=Math.floor(picks.length/view.teams.length)+1;
  while(order[picks.length]&&Math.floor(picks.length/view.teams.length)+1===targetRound){
    const teamUid=order[picks.length];
    if(!autoPickUser&&teamUid===career.manager.currentTeamUid)break;
    const choice=chooseAiReentryPick(career,view.teams,draft,picks,teamUid);
    picks.push({teamUid,...choice});
  }
  return saveDraft(career,{...draft,picks});
}

export function simulateReentryComplete(career){
  const view=reentryDraftView(career);
  if(!view?.started||playedSemifinal(career))throw Error('Inicia el Draft de Reingreso primero.');
  if(view.complete)return career;
  const draft=seasonDraft(career),picks=[...draft.picks],order=slots(view.teams);
  while(order[picks.length]){
    const teamUid=order[picks.length];
    const choice=chooseAiReentryPick(career,view.teams,draft,picks,teamUid);
    picks.push({teamUid,...choice});
  }
  return saveDraft(career,{...draft,picks});
}

export function reentryDraftIssues(career){
  const drafts=career.universe?.reentryDrafts;
  const invalid={code:'REENTRY_DRAFT',message:'El Draft de Reingreso contiene selecciones, equipos o cupos inválidos.'};
  if(drafts===undefined)return [];
  if(!drafts||typeof drafts!=='object'||Array.isArray(drafts))return [invalid];
  const issues=[];
  for(const [season,draft] of Object.entries(drafts)){
    try{
      const viewed=careerForCalendarSeason(career,season),year=seasonYear(season);
      if(viewed.universe.seasonLabel!==season||draft.model!==model||!Array.isArray(draft.pool)
        ||!Array.isArray(draft.picks)||draft.picks.length>REENTRY_TURNS)throw Error();
      const qualification=regularQualification(viewed);
      if(qualification.status!=='qualified')throw Error();
      const teams=qualification.qualified;
      const actual=Object.values(viewed.teams).filter(team=>!teams.includes(team.teamUid));
      const owners=new Map(actual.map(team=>[team.teamUid,
        candidatesDuringSeason(career.teams[team.teamUid],career.universe.tradeHistory,year,career.universe)]));
      const players=new Map();
      for(const item of draft.pool){
        const {playerUid,sourceTeamUid,condition,source}=item;
        if(!owners.get(sourceTeamUid)?.has(playerUid)||!viewed.players[playerUid]||players.has(playerUid)
          ||!['Nativo','Importado'].includes(condition)||!['Documentada','Heredada'].includes(source)
          ||(source==='Heredada'&&rosterNationality(viewed.players[playerUid])!==condition))throw Error();
        players.set(playerUid,item);
      }
      const order=slots(teams),picked=new Set();
      for(const [index,pick] of draft.picks.entries()){
        const available=players.get(pick.playerUid);
        if(!available||picked.has(pick.playerUid)||pick.teamUid!==order[index]
          ||pick.condition!==available.condition||pick.source!==available.source||pick.sourceTeamUid!==available.sourceTeamUid)throw Error();
        picked.add(pick.playerUid);
      }
      if(!canFinish(teams,draft.picks,draft.pool)||(playedSemifinal(viewed)&&draft.picks.length!==REENTRY_TURNS))throw Error();
    }catch{
      issues.push(invalid);
    }
  }
  return issues;
}
