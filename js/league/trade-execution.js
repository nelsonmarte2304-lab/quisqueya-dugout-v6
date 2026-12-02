import {pruneBattingLineups} from './batting-lineups.js';
import {seasonYear} from './calendar-seasons.js';
import {IMPORT_TRADE_FORBIDDEN_MESSAGE,rivalTeamForPlayer,tradeContainsImport} from './trade-draft.js';
import {assessTradeDraft} from './trade-evaluation.js';
import {tradePlayerFields,tradePlayerGroups} from './trade-player-groups.js';

function withoutPlayers(list,group){
  return list.some(uid=>group.includes(uid))?list.filter(uid=>!group.includes(uid)):list;
}

function removeFromPlans(team,outgoing){
  const plan=team.rosterPlan;
  if(!plan)return {};
  const clean=lists=>Object.fromEntries(Object.entries(lists).map(([date,list])=>[date,withoutPlayers(list,outgoing)]));
  const daily=clean(plan.daily);
  const rosterPlan={...plan,weekly:clean(plan.weekly),daily};
  if(plan.startingPitchers)
    rosterPlan.startingPitchers=Object.fromEntries(Object.entries(plan.startingPitchers).filter(([,uid])=>!outgoing.includes(uid)));
  if(plan.battingLineups)rosterPlan.battingLineups=pruneBattingLineups(plan.battingLineups,daily);
  return {rosterPlan};
}

function updateFranchise(team,partner,outgoing,incoming){
  const updated={...team,
    candidatePlayerUids:[...withoutPlayers(team.candidatePlayerUids,outgoing),...incoming],
    weeklyRosterUids:withoutPlayers(team.weeklyRosterUids,outgoing),
    dailyRosterUids:withoutPlayers(team.dailyRosterUids,outgoing),
    ...removeFromPlans(team,outgoing)};
  const incomingContracts=incoming.filter(uid=>Object.hasOwn(partner.rosterContracts??{},uid));
  if(team.rosterContracts||incomingContracts.length){
    updated.rosterContracts={...team.rosterContracts};
    for(const uid of outgoing)delete updated.rosterContracts[uid];
    for(const uid of incomingContracts)updated.rosterContracts[uid]=partner.rosterContracts[uid];
  }
  if(team.marketWatchlist)updated.marketWatchlist=withoutPlayers(team.marketWatchlist,incoming);
  return updated;
}

export function executeTrade(career){
  const teamUid=career.manager.currentTeamUid,team=career.teams[teamUid];
  const draft=team.tradeDraft;
  if(draft&&tradeContainsImport(career,draft))throw Error(IMPORT_TRADE_FORBIDDEN_MESSAGE);
  const assessment=assessTradeDraft(career,team);
  if(assessment.outcome!=='interested')throw Error('La propuesta necesita el visto bueno vigente del rival y espacio en ambas nóminas.');
  const groups=tradePlayerGroups(draft);
  const {offeredUids,requestedUids}=groups;
  const rival=rivalTeamForPlayer(career,team,requestedUids[0]);
  const teams={...career.teams,
    [teamUid]:updateFranchise(team,rival,offeredUids,requestedUids),
    [rival.teamUid]:updateFranchise(rival,team,requestedUids,offeredUids)};
  delete teams[teamUid].tradeDraft;
  const traded=new Set([...offeredUids,...requestedUids]);
  for(const club of Object.values(teams)){
    const draftGroups=tradePlayerGroups(club.tradeDraft);
    if(draftGroups&&[...draftGroups.offeredUids,...draftGroups.requestedUids].some(uid=>traded.has(uid))){
      teams[club.teamUid]={...club};
      delete teams[club.teamUid].tradeDraft;
    }
  }
  const year=seasonYear(career.universe.seasonLabel);
  const history=career.universe.tradeHistory??[];
  const last=history.at(-1);
  let practiceThrough=last?.year===year?last.practiceThrough:'';
  for(const club of Object.values(career.teams)){
    for(const [date,session] of Object.entries(club.trainingPlan??{})){
      if(session.completed&&date>practiceThrough)practiceThrough=date;
    }
  }
  const trade={year,teamUid,rivalUid:rival.teamUid,...tradePlayerFields(groups),practiceThrough};
  return {...career,teams,universe:{...career.universe,tradeHistory:[...history,trade]}};
}
