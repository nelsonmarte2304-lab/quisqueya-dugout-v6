import {RULES} from '../core/rules.js';

export const IMPORT_TRADE_FORBIDDEN_MESSAGE='Reglamento LIDOM: Los jugadores importados (refuerzos) no son elegibles para cambios entre franquicias';

export function rosterNationality(player){
  const value=player?.legacyRatings?.nationality;
  return value==='Nativo'||value==='Importado'?value:'Por verificar';
}

export function isImportPlayer(player,reviewByUid=null){
  if(!player||typeof player!=='object')return false;
  if(player.type==='IMPORTADO_INTERNACIONAL'||Boolean(player.importProfile))return true;
  if(typeof player.esImportado==='boolean')return player.esImportado;
  if(player.importado===true)return true;
  if(rosterNationality(player)==='Importado')return true;
  return reviewByUid?.get?.(player.playerUid)?.condicionLidom==='Importado';
}

export function rosterCounts(uids,players){
  const counts={imports:0,unverified:0};
  for(const uid of uids){
    const nationality=rosterNationality(players[uid]);
    if(nationality==='Importado')counts.imports++;
    if(nationality==='Por verificar')counts.unverified++;
  }
  return counts;
}

export function rosterConditionReference(player,review){
  if(review?.condicionLidom==='Nativo'||review?.condicionLidom==='Importado')
    return {condition:review.condicionLidom,source:'Documentada'};
  const condition=rosterNationality(player);
  return {condition,source:condition==='Por verificar'?null:'Heredada'};
}

export function rosterReferenceCounts(uids,players,reviewByUid){
  const counts={imports:0,inherited:0,unverified:0};
  for(const uid of uids){
    const {condition,source}=rosterConditionReference(players[uid],reviewByUid.get(uid));
    if(condition==='Importado')counts.imports++;
    if(source==='Heredada')counts.inherited++;
    if(condition==='Por verificar')counts.unverified++;
  }
  return counts;
}

export function rosterIssues(team,players,{extraDailySlots=0,requireWeekly=true}={}){
  const issues=[];
  const candidates=new Set(Array.isArray(team.candidatePlayerUids)?team.candidatePlayerUids:[]);
  const extra=Number.isInteger(extraDailySlots)&&extraDailySlots>0?extraDailySlots:0;
  const fields=[
    ['weeklyRosterUids','semanal','WEEKLY',RULES.weeklyRosterMax,RULES.weeklyImportsMax],
    ['dailyRosterUids','diario','DAILY',RULES.dailyRosterMax+extra,RULES.dailyImportsMax]
  ];
  for(const [field,label,code,sizeLimit,importLimit] of fields){
    const list=team[field];
    if(!Array.isArray(list)){
      issues.push({code:'ROSTER_FORMAT',message:`El roster ${label} debe ser una lista.`});
      continue;
    }
    if(new Set(list).size!==list.length)
      issues.push({code:'ROSTER_DUP',message:`El roster ${label} tiene jugadores repetidos.`});
    for(const uid of list){
      if(typeof uid!=='string'||!Object.hasOwn(players,uid)||!players[uid]||typeof players[uid]!=='object'||Array.isArray(players[uid]))
        issues.push({code:'ROSTER_MISSING',message:`El roster ${label} contiene una identidad inexistente.`});
      else if(!candidates.has(uid))
        issues.push({code:'ROSTER_TEAM',message:`${players[uid].name} no pertenece al catálogo de esta franquicia.`});
    }
    if(list.length>sizeLimit)
      issues.push({code:`${code}_LIMIT`,message:`El roster ${label} admite hasta ${sizeLimit} jugadores.`});
    if(rosterCounts(list.filter(uid=>typeof uid==='string'),players).imports>importLimit)
      issues.push({code:`${code}_IMPORTS`,message:`El roster ${label} admite hasta ${importLimit} importados identificados.`});
  }
  if(requireWeekly&&Array.isArray(team.dailyRosterUids)&&Array.isArray(team.weeklyRosterUids)){
    const weekly=new Set(team.weeklyRosterUids);
    if(team.dailyRosterUids.some(uid=>!weekly.has(uid)))
      issues.push({code:'DAILY_ELIGIBILITY',message:'Para incluir un jugador en el roster diario, selecciónalo primero en el semanal.'});
  }
  return issues;
}

export function editRosterLists(team,players,{list,playerUid,included},{extraDailySlots=0,requireWeekly=true}={}){
  if(!team?.candidatePlayerUids.includes(playerUid)||!Object.hasOwn(players,playerUid))
    throw Error('Selecciona un jugador del catálogo de tu franquicia.');
  if(!['weekly','daily'].includes(list)||typeof included!=='boolean')
    throw Error('Selección de roster inválida.');
  const field=list==='weekly'?'weeklyRosterUids':'dailyRosterUids';
  const selected=team[field];
  if(selected.includes(playerUid)===included)return team;
  const next={...team,[field]:included?[...selected,playerUid]:selected.filter(uid=>uid!==playerUid)};
  if(list==='weekly'&&!included)
    next.dailyRosterUids=team.dailyRosterUids.filter(uid=>uid!==playerUid);
  if(!included)return next;
  const [issue]=rosterIssues(next,players,{extraDailySlots,requireWeekly});
  if(issue)throw Error(issue.message);
  return next;
}

export function editCareerRoster(career,selection){
  const teamUid=career.manager.currentTeamUid,team=career.teams[teamUid];
  const next=editRosterLists(team,career.players,selection);
  if(next===team)return career;
  return {...career,teams:{...career.teams,[teamUid]:next}};
}
