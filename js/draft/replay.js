import {normalizeName} from '../core/identities.js';

const storageKey='QuisqueyaDugoutV6_Draft2026';

export function draftTurns(config){
  return Array.from({length:config.rounds},(_,index)=>{
    const round=index+1;
    return config.order.map(originalTeamId=>{
      const transfer=config.transferredPicks.find(item=>item.round===round&&item.from===originalTeamId);
      return {round,originalTeamId,teamId:transfer?.to??originalTeamId};
    });
  }).flat().map((turn,index)=>({...turn,pick:index+1}));
}

export function availableProspects(config,picks,filters={}){
  const selected=new Set(picks);
  const query=normalizeName(filters.query);
  return config.prospects.filter(player=>!selected.has(player.id)
    &&(!query||normalizeName(player.name).includes(query))
    &&(!filters.position||player.position===filters.position)
    &&(!filters.organization||player.organization===filters.organization)
    &&(!filters.level||(player.level??'Pendiente')===filters.level));
}

function positionGroup(position){
  if(['P','LHP','RHP'].includes(position))return 'P';
  if(position.startsWith('C')&&position!=='CF')return 'C';
  if(position==='OF'||position==='CF')return 'OF';
  return 'IF';
}

function prospectForRival(config,picks,turns,seed){
  const turn=turns[picks.length],depth=new Map();
  const players=new Map(config.prospects.map(player=>[player.id,player]));
  for(const [index,id] of picks.entries()){
    if(turns[index].teamId!==turn.teamId)continue;
    const group=positionGroup(players.get(id).position);
    depth.set(group,(depth.get(group)??0)+1);
  }
  const levelPriority={'A+':3,'LOW-A':2,'23+':2};
  const ranked=availableProspects(config,picks).map(player=>{
    let variation=(seed^Math.imul(turn.pick,0x9e3779b9)^player.id)>>>0;
    variation=Math.imul(variation^(variation>>>16),0x45d9f3b);
    variation=Math.imul(variation^(variation>>>16),0x45d9f3b);
    variation=(variation^(variation>>>16))>>>0;
    const score=(levelPriority[player.level]??1)*100-(depth.get(positionGroup(player.position))??0)*65+variation%100;
    return {id:player.id,score};
  });
  ranked.sort((a,b)=>b.score-a.score||a.id-b.id);
  return ranked[0].id;
}

function runRivalTurns(config,session,turns){
  const picks=[...session.picks];
  while(turns[picks.length]&&turns[picks.length].teamId!==session.teamId)
    picks.push(prospectForRival(config,picks,turns,session.seed));
  return {...session,picks};
}

export function startDraft(config,teamId,seed){
  if(!config.order.includes(teamId)||!Number.isInteger(seed)||seed<0||seed>0xffffffff)
    throw Error('Selecciona una franquicia válida para iniciar el draft.');
  return runRivalTurns(config,{year:config.year,teamId,seed,picks:[]},draftTurns(config));
}

export function makeDraftPick(config,session,id){
  const turns=draftTurns(config);
  if(turns[session.picks.length]?.teamId!==session.teamId)
    throw Error('La selección requiere un turno de tu franquicia.');
  if(session.picks.includes(id)||!config.prospects.some(player=>player.id===id))
    throw Error('Ese prospecto ya no está disponible.');
  return runRivalTurns(config,{...session,picks:[...session.picks,id]},turns);
}

function validSession(config,session){
  if(!session||session.year!==config.year||!config.order.includes(session.teamId)||!Number.isInteger(session.seed)
    ||session.seed<0||session.seed>0xffffffff||!Array.isArray(session.picks))return false;
  const turns=draftTurns(config),prospects=new Set(config.prospects.map(player=>player.id));
  return session.picks.length<=turns.length&&new Set(session.picks).size===session.picks.length
    &&[...session.picks].every(id=>prospects.has(id))
    &&(session.picks.length===turns.length||turns[session.picks.length].teamId===session.teamId);
}

export function readDraft(config,storage){
  const raw=storage.getItem(storageKey);
  if(raw===null)return null;
  const session=JSON.parse(raw);
  if(!validSession(config,session))throw Error('El guardado de la prueba es inválido.');
  return session;
}

export function saveDraft(config,session,storage){
  if(!validSession(config,session))throw Error('El avance del draft es inválido.');
  storage.setItem(storageKey,JSON.stringify(session));
}
