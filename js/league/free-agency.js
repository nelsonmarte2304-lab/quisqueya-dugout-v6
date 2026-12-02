import {FREE_AGENTS,FREE_AGENT_YEAR} from '../../data/draft/free-agents-2026.js';
import {normalizeName} from '../core/identities.js';
import {hasMlbStatus,readManagerProfile} from '../core/manager-profile.js';
import {isManagerUnemployed} from './board-expectations.js';
import {seasonYear,seasonLabelForYear} from './calendar-seasons.js';
import {assessRosterOffer,registerRosterContract} from './roster-contracts.js';
import {BIG_ROSTER_RESERVE_MAX,teamBigRosterUids} from './parallel-league.js';
import {buildRookieDetailedAttributes} from './rookie-draft.js';
import {generateSocialPostsForEvent} from './social-feed.js';
import {tradePlayerOvr} from './trade-evaluation.js';

const agentsByUid=new Map(FREE_AGENTS.map(agent=>[agent.uid,agent]));
const agencyPlayer=agent=>{
  const listedPosition=agent.position.endsWith('HP')?'P':agent.position.split('/')[0];
  const age=Number.isFinite(agent.age)?agent.age:26;
  const ovr=Number.isFinite(agent.ovr)?agent.ovr:66;
  const potential=Math.max(ovr+4,74);
  return {
    playerUid:agent.uid,name:agent.name,sourceTeamId:null,
    listedPosition,
    bateo:agent.bateo??'D',lanzamiento:agent.lanzamiento??'D',
    posicionesSecundarias:agent.posicionesSecundarias??[],
    type:'AGENTE_LIBRE_2026',legacyRatings:null,
    detailedAttributes:buildRookieDetailedAttributes({uid:agent.uid,position:listedPosition,ovr,potential,legacyRatings:{age,ovr,potential}}),
    careerRatings:null,effectiveRatings:null,
    status:'CATALOGO_PENDIENTE_DE_INSCRIPCION',retired:false
  };
};

export function availableFreeAgents(career){
  if(seasonYear(career.universe.seasonLabel)!==FREE_AGENT_YEAR)return [];
  const names=new Set(Object.values(career.players).map(player=>normalizeName(player.name)));
  return FREE_AGENTS.filter(agent=>!Object.hasOwn(career.players,agent.uid)&&!names.has(normalizeName(agent.name)));
}

export function availableNativeFreeAgents(career){
  if(!career?.universe)return [];
  const modifiers=readManagerProfile(career).modifiers;
  const faMult=modifiers.freeAgentImportCostMultiplier??1;
  const mlbDiscount=modifiers.mlbNegotiationDiscount??0;
  const scaleAsk=(baseAsk,player,ovr=null)=>{
    let factor=faMult;
    if(mlbDiscount>0&&hasMlbStatus(player,ovr))factor*=(1-mlbDiscount);
    if(factor===1)return baseAsk;
    return Math.max(150000,Math.round((baseAsk*factor)/1000)*1000);
  };
  const list2026=availableFreeAgents(career).map(agent=>({
    ...agent,
    source:'2026',
    ovr:null,
    askPesos:scaleAsk(325000,agent,null)
  }));
  const owned=new Set(Object.values(career.teams??{}).flatMap(t=>t?.candidatePlayerUids??[]));
  const pool=(career.universe.freeAgentPool??[])
    .filter(item=>item?.uid&&!owned.has(item.uid)&&career.players?.[item.uid]&&!career.players[item.uid].retired)
    .map(item=>{
      const p=career.players[item.uid];
      const ovr=tradePlayerOvr(item.uid)??p.legacyRatings?.ovr??62;
      const baseAsk=Math.max(180000,Math.round((200000+ovr*12000)/10000)*10000);
      const askPesos=scaleAsk(baseAsk,p,ovr);
      return {
        uid:item.uid,
        name:p.name,
        position:p.listedPosition??'IF',
        bateo:p.bateo??'D',
        lanzamiento:p.lanzamiento??'D',
        organization:`Ex ${career.teams?.[item.fromTeamUid]?.short??'LIDOM'}`,
        level:`Libre (${item.releasedYear??'Marzo'})`,
        source:'march15',
        ovr,
        askPesos
      };
    });
  return [...pool,...list2026];
}

export function defaultNativeAskPesos(career,uid){
  const item=availableNativeFreeAgents(career).find(a=>a.uid===uid);
  return item?.askPesos??325000;
}

function stageSigning(career,uid){
  if(isManagerUnemployed(career)){
    throw Error('Estás desempleado. Acepta una oferta de trabajo antes de fichar agentes libres.');
  }
  const teamUid=career.manager.currentTeamUid,team=career.teams[teamUid];
  if(teamBigRosterUids(team,career.players).length>=BIG_ROSTER_RESERVE_MAX){
    throw Error(`El Roster Grande alcanzó el tope máximo de ${BIG_ROSTER_RESERVE_MAX} jugadores. Envía un joven a Liga Paralela o libera espacio antes de firmar.`);
  }
  const practiceThrough=Object.keys(team.trainingPlan??{}).filter(date=>team.trainingPlan[date].completed).sort().at(-1)??'';
  const poolEntry=(career.universe.freeAgentPool??[]).find(item=>item.uid===uid);
  if(poolEntry){
    const owned=Object.values(career.teams??{}).some(t=>t?.candidatePlayerUids?.includes(uid));
    if(owned||!Object.hasOwn(career.players,uid))throw Error('Ese agente libre nativo ya fue firmado o no está disponible.');
    const year=seasonYear(career.universe.seasonLabel);
    return {
      source:'march15',
      career:{
        ...career,
        teams:{...career.teams,[teamUid]:{...team,candidatePlayerUids:[...team.candidatePlayerUids,uid]}},
        universe:{
          ...career.universe,
          freeAgentPool:(career.universe.freeAgentPool??[]).filter(item=>item.uid!==uid),
          nativePoolSignings:[...(career.universe.nativePoolSignings??[]),{playerUid:uid,teamUid,year,practiceThrough}]
        }
      }
    };
  }
  const agent=availableFreeAgents(career).find(player=>player.uid===uid);
  if(!agent)throw Error('Ese jugador no está disponible en la lista de agencia libre de esta edición.');
  const signing={playerUid:uid,teamUid,year:FREE_AGENT_YEAR,practiceThrough};
  return {
    source:'2026',
    career:{
      ...career,
      players:{...career.players,[uid]:agencyPlayer(agent)},
      teams:{...career.teams,[teamUid]:{...team,candidatePlayerUids:[...team.candidatePlayerUids,uid]}},
      universe:{...career.universe,freeAgentSignings:[...(career.universe.freeAgentSignings??[]),signing]}
    }
  };
}

export function assessFreeAgentOffer(career,uid,terms){
  return assessRosterOffer(stageSigning(career,uid).career,uid,terms,{isFreeAgent:true});
}

export function signFreeAgent(career,uid,terms,expected){
  const {career:staged}=stageSigning(career,uid);
  const {responseTerms,blockedYear}=assessRosterOffer(staged,uid,terms,{isFreeAgent:true});
  if(!expected||['startYear','seasonCount','perSeasonPesos'].some(key=>expected[key]!==responseTerms[key]))
    throw Error('Las condiciones cambiaron. Evalúa la oferta antes de confirmar.');
  if(blockedYear!==null)throw Error(`El acuerdo supera el presupuesto de nómina de ${seasonLabelForYear(blockedYear)}.`);
  const teamCash=career.teams?.[career.manager.currentTeamUid]?.finances?.cash;
  if(Number.isFinite(teamCash)&&teamCash>=0&&teamCash<responseTerms.perSeasonPesos){
    throw Error('No hay suficiente caja disponible (finances.cash) para cubrir este contrato.');
  }
  let signed=registerRosterContract(staged,uid,responseTerms);
  const p=signed.players[uid];
  const teamUid=signed.manager.currentTeamUid;
  const date=signed.universe.fmClock?.date??'';
  signed=generateSocialPostsForEvent(signed,{
    type:'signing',
    date,
    signing:{
      teamUid,
      playerUid:uid,
      playerName:p?.name??uid,
      country:'República Dominicana',
      roleLabel:`${p?.listedPosition??'Nativo'} · ${responseTerms.seasonCount} ${responseTerms.seasonCount===1?'año':'años'}`,
      background:'Agencia Libre LIDOM'
    }
  });
  return signed;
}

export function validatedFreeAgentSignings(state,catalog,year,extraAllowedUids=new Set()){
  const entries=state.universe?.freeAgentSignings;
  const issue={code:'FREE_AGENT_SIGNINGS',message:'Las altas de agencia libre o los datos de sus jugadores son inválidos.'};
  const owners=new Map();
  const baseUids=new Set(catalog.players.map(player=>player.playerUid));
  const teams=new Set(catalog.teams.map(team=>team.teamUid));
  const baseNames=new Set(catalog.players.map(player=>normalizeName(player.name)));
  if(entries!==undefined&&!Array.isArray(entries))return {issue};
  for(const entry of entries??[]){
    if(!entry||typeof entry!=='object'||Array.isArray(entry)||Object.keys(entry).length!==4
      ||!['playerUid','teamUid','year','practiceThrough'].every(key=>Object.hasOwn(entry,key)))return {issue};
    const {playerUid,teamUid,practiceThrough}=entry;
    const agent=agentsByUid.get(playerUid);
    if(!agent||baseUids.has(playerUid)||baseNames.has(normalizeName(agent.name))||owners.has(playerUid)
      ||!teams.has(teamUid)||entry.year!==FREE_AGENT_YEAR||entry.year>year)return {issue};
    const firstSeason=year===FREE_AGENT_YEAR?state.universe:state.universe.calendarArchive?.[0];
    const calendar=firstSeason?.rosterCalendar;
    if(practiceThrough!==''&&(typeof practiceThrough!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(practiceThrough)
      ||!Number.isFinite(Date.parse(practiceThrough))||new Date(practiceThrough).toISOString().slice(0,10)!==practiceThrough
      ||!Array.isArray(calendar)||!calendar.length||practiceThrough<calendar[0]?.date||practiceThrough>calendar.at(-1)?.date))
      return {issue};
    const saved=Object.hasOwn(state.players,playerUid)?state.players[playerUid]:null;
    const original=agencyPlayer(agent);
    if(!saved||['playerUid','name','sourceTeamId','listedPosition','type'].some(key=>saved[key]!==original[key]))
      return {issue};
    if(saved.legacyRatings!==null&&typeof saved.legacyRatings!=='object')
      return {issue};
    owners.set(playerUid,teamUid);
  }
  if(Object.keys(state.players).some(uid=>!baseUids.has(uid)&&!owners.has(uid)&&!extraAllowedUids.has(uid)))return {issue};
  return {owners};
}

export function validatedNativePoolSignings(state,catalog,year){
  const expirations=state.universe?.contractExpirations;
  const signings=state.universe?.nativePoolSignings;
  const issue={code:'NATIVE_POOL_SIGNINGS',message:'Los movimientos de agencia libre nativa o vencimientos son inválidos.'};
  if(expirations!==undefined&&!Array.isArray(expirations))return {issue};
  if(signings!==undefined&&!Array.isArray(signings))return {issue};
  const teams=new Set(catalog.teams.map(t=>t.teamUid));
  const expired=new Set();
  for(const exp of expirations??[]){
    if(!exp||typeof exp!=='object'||!exp.playerUid||!teams.has(exp.fromTeamUid)||!Number.isInteger(exp.year)||exp.year>year+1)return {issue};
    expired.add(exp.playerUid);
  }
  const signedOwners=new Map();
  for(const s of signings??[]){
    if(!s||typeof s!=='object'||!s.playerUid||!teams.has(s.teamUid)||!Number.isInteger(s.year)||s.year>year)return {issue};
    signedOwners.set(s.playerUid,s.teamUid);
  }
  return {expired,signedOwners};
}
