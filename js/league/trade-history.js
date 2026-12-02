import {tradePlayerGroups} from './trade-player-groups.js';

const tradeFields=['year','teamUid','rivalUid','practiceThrough'];
const ALLOWED_TRADE_KEYS=new Set([...tradeFields,'offeredUid','requestedUid','offeredUids','requestedUids','offeredPickIds','requestedPickIds']);

function extractTradeGroups(trade){
  const std=tradePlayerGroups(trade);
  if(std)return std;
  if(!trade||typeof trade!=='object'||Array.isArray(trade))return null;
  const hasPickTrade=(Array.isArray(trade.offeredPickIds)&&trade.offeredPickIds.length>0)
    ||(Array.isArray(trade.requestedPickIds)&&trade.requestedPickIds.length>0);
  if(!hasPickTrade)return null;
  const offeredUids=Array.isArray(trade.offeredUids)?trade.offeredUids:[];
  const requestedUids=Array.isArray(trade.requestedUids)?trade.requestedUids:[];
  const all=[...offeredUids,...requestedUids];
  if(!all.every(uid=>typeof uid==='string'&&uid.length)||new Set(all).size!==all.length)return null;
  return {offeredUids,requestedUids};
}

export function tradeOwnership(catalog,history,currentYear,firstYear,freeAgentOwners=new Map()){
  const teamUids=new Map(catalog.teams.map(team=>[team.id,team.teamUid]));
  const owners=new Map(catalog.players.map(player=>[player.playerUid,teamUids.get(player.sourceTeamId)]));
  for(const [uid,teamUid] of freeAgentOwners)owners.set(uid,teamUid);
  if(history===undefined)return owners;
  if(!Array.isArray(history))return null;
  let year=firstYear,practiceThrough='';
  for(const trade of history){
    const groups=extractTradeGroups(trade);
    const keys=trade&&typeof trade==='object'?Object.keys(trade):[];
    if(!groups||keys.some(k=>!ALLOWED_TRADE_KEYS.has(k))||!tradeFields.every(field=>Object.hasOwn(trade,field)))
      return null;
    const {teamUid,rivalUid}=trade;
    const {offeredUids,requestedUids}=groups;
    if(!Number.isInteger(trade.year)||trade.year<year||trade.year>currentYear
      ||typeof teamUid!=='string'||typeof rivalUid!=='string'||teamUid===rivalUid
      ||!offeredUids.every(uid=>owners.get(uid)===teamUid)
      ||!requestedUids.every(uid=>owners.get(uid)===rivalUid))return null;
    const cutoff=trade.practiceThrough;
    if(cutoff!==''&&(typeof cutoff!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(cutoff)
      ||!Number.isFinite(Date.parse(cutoff))||new Date(cutoff).toISOString().slice(0,10)!==cutoff
      ||![trade.year,trade.year+1].includes(Number(cutoff.slice(0,4)))))return null;
    if(trade.year===year&&cutoff<practiceThrough)return null;
    for(const uid of offeredUids)owners.set(uid,rivalUid);
    for(const uid of requestedUids)owners.set(uid,teamUid);
    year=trade.year;
    practiceThrough=cutoff;
  }
  return owners;
}

function reversedCandidates(candidates,teamUid,trade){
  if(trade.teamUid!==teamUid&&trade.rivalUid!==teamUid)return;
  const groups=extractTradeGroups(trade);
  if(!groups)return;
  const {offeredUids,requestedUids}=groups;
  const initiated=trade.teamUid===teamUid;
  for(const uid of initiated?requestedUids:offeredUids)candidates.delete(uid);
  for(const uid of initiated?offeredUids:requestedUids)candidates.add(uid);
}

export function candidatesAtSeasonEnd(team,history,year,universe=null){
  if(!Array.isArray(team.candidatePlayerUids))return [];
  const hasLaterTrades=history?.some(trade=>trade.year>year);
  const hasUniverseHistory=Boolean(
    universe?.contractExpirations?.some(e=>e?.year>year)
    ||universe?.nativePoolSignings?.some(s=>s?.year>year)
  );
  if(!hasLaterTrades&&!hasUniverseHistory)return team.candidatePlayerUids;
  const candidates=new Set(team.candidatePlayerUids);
  for(let i=(history?.length??0)-1;i>=0&&history[i].year>year;i--)
    reversedCandidates(candidates,team.teamUid,history[i]);
  if(universe){
    const expirations=Array.isArray(universe.contractExpirations)?universe.contractExpirations:[];
    const signings=Array.isArray(universe.nativePoolSignings)?universe.nativePoolSignings:[];
    const expiredLater=new Set(expirations.filter(e=>e?.year>year).map(e=>e.playerUid));
    for(const signing of signings){
      if(signing?.teamUid===team.teamUid&&(signing.year>year||expiredLater.has(signing.playerUid))){
        candidates.delete(signing.playerUid);
      }
    }
    for(const exp of expirations){
      if(exp?.fromTeamUid===team.teamUid&&exp.year>year){
        candidates.add(exp.playerUid);
      }
    }
  }
  return [...candidates];
}

export function candidatesDuringSeason(team,history,year,universe=null){
  const candidates=new Set(candidatesAtSeasonEnd(team,history,year,universe));
  for(const trade of history??[]){
    if(trade.year!==year||(trade.teamUid!==team.teamUid&&trade.rivalUid!==team.teamUid))continue;
    const groups=extractTradeGroups(trade);
    if(!groups)continue;
    const {offeredUids,requestedUids}=groups;
    for(const uid of trade.teamUid===team.teamUid?offeredUids:requestedUids)candidates.add(uid);
  }
  return candidates;
}

export function trainingClubAtDate(history,playerUid,teamUid,viewYear,year,date){
  for(let i=(history?.length??0)-1;i>=0;i--){
    const trade=history[i];
    if(trade.year>viewYear)continue;
    if(trade.year<year||(trade.year===year&&date>trade.practiceThrough))break;
    const groups=extractTradeGroups(trade);
    if(!groups)continue;
    const {offeredUids,requestedUids}=groups;
    if(requestedUids.includes(playerUid))teamUid=trade.rivalUid;
    if(offeredUids.includes(playerUid))teamUid=trade.teamUid;
  }
  return teamUid;
}
