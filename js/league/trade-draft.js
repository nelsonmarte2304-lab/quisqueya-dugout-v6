import {seasonYear} from './calendar-seasons.js';
import {contractForYear,payrollBudgetYears,payrollForYear} from './roster-contracts.js';
import {IMPORT_TRADE_FORBIDDEN_MESSAGE,isImportPlayer} from './rosters.js';
import {sameTradePlayers,tradePlayerFields,tradePlayerGroups} from './trade-player-groups.js';

export {IMPORT_TRADE_FORBIDDEN_MESSAGE};

export function tradeContainsImport(career,draft){
  if(!draft||typeof draft!=='object')return false;
  const groups=tradePlayerGroups(draft);
  const uids=groups
    ?[...groups.offeredUids,...groups.requestedUids]
    :[
      ...(Array.isArray(draft.offeredUids)?draft.offeredUids:typeof draft.offeredUid==='string'?[draft.offeredUid]:[]),
      ...(Array.isArray(draft.requestedUids)?draft.requestedUids:typeof draft.requestedUid==='string'?[draft.requestedUid]:[])
    ];
  return uids.some(uid=>isImportPlayer(career?.players?.[uid]));
}

function rosterCandidate(career,team,uid){
  return typeof uid==='string'&&Array.isArray(team?.candidatePlayerUids)
    &&team.candidatePlayerUids.includes(uid)&&Object.hasOwn(career.players,uid)
    &&career.players[uid]&&!career.players[uid].retired;
}

export function rivalTeamForPlayer(career,team,uid){
  return Object.values(career.teams).find(rival=>rival&&rival.teamUid!==team.teamUid
    &&rosterCandidate(career,rival,uid));
}

export function validTradeDraft(career,team,draft=team.tradeDraft){
  if(draft===undefined)return !Object.hasOwn(team,'tradeDraft');
  if(tradeContainsImport(career,draft))return false;
  const groups=tradePlayerGroups(draft);
  if(!groups||Object.keys(draft).length!==2)return false;
  const {offeredUids,requestedUids}=groups;
  const rival=rivalTeamForPlayer(career,team,requestedUids[0]);
  return !!rival&&offeredUids.every(uid=>rosterCandidate(career,team,uid))
    &&requestedUids.every(uid=>rosterCandidate(career,rival,uid));
}

export function editTradeDraft(career,draft){
  const teamUid=career.manager.currentTeamUid;
  const team=career.teams[teamUid];
  if(draft!==null){
    const groups=draft?tradePlayerGroups(draft):null;
    if(!draft||!groups||Object.keys(draft).length!==2)
      throw Error('Elige de uno a cuatro jugadores distintos de tu equipo y de una sola franquicia rival.');
    if(tradeContainsImport(career,draft))
      throw Error(IMPORT_TRADE_FORBIDDEN_MESSAGE);
    if(!validTradeDraft(career,team,draft))
      throw Error('Elige de uno a cuatro jugadores distintos de tu equipo y de una sola franquicia rival.');
  }
  if(draft===null&&!Object.hasOwn(team,'tradeDraft'))return career;
  if(draft&&sameTradePlayers(draft,team.tradeDraft))return career;
  const next={...team};
  if(draft===null)delete next.tradeDraft;
  else next.tradeDraft=tradePlayerFields(tradePlayerGroups(draft));
  return {...career,teams:{...career.teams,[teamUid]:next}};
}

export function tradePayrollProjection(career,team,draft){
  const {offeredUids,requestedUids}=tradePlayerGroups(draft);
  const rival=rivalTeamForPlayer(career,team,requestedUids[0]);
  const year=seasonYear(career.universe.seasonLabel);
  const contractTotal=(club,uids,season)=>uids.reduce((sum,uid)=>sum+
    BigInt(contractForYear(club.rosterContracts?.[uid]??[],season)?.perSeasonPesos??0),0n);
  const projection=(club,season,outgoing,incoming)=>{
    const payroll=payrollForYear(club,season);
    const projected=payroll-outgoing+incoming;
    const limit=club.payrollBudgets?.[season];
    return {payroll,projected,overBudget:limit!==undefined&&projected>BigInt(limit)};
  };
  return payrollBudgetYears(year).flatMap(season=>{
    const outgoing=contractTotal(team,offeredUids,season);
    const incoming=contractTotal(rival,requestedUids,season);
    if(season!==year&&!outgoing&&!incoming)return [];
    return [{season,own:projection(team,season,outgoing,incoming),
      rival:projection(rival,season,incoming,outgoing)}];
  });
}
