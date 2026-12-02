import {IMPORT_TRADE_FORBIDDEN_MESSAGE,rivalTeamForPlayer,tradeContainsImport,tradePayrollProjection,validTradeDraft} from './trade-draft.js';
import {tradePlayerGroups} from './trade-player-groups.js';
import {officialOvr} from './official-ovr-data.js';

export const TRADE_BASE_RATING=60;

export function tradePlayerOvr(playerUid,careerOrPlayer=null){
  const catalogVal=officialOvr.byUid[playerUid];
  const hasCatalog=Number.isInteger(catalogVal)&&catalogVal>=0&&catalogVal<=99;
  const player=careerOrPlayer&&typeof careerOrPlayer==='object'
    ?(careerOrPlayer.players?careerOrPlayer.players[playerUid]:careerOrPlayer)
    :null;
  const base=hasCatalog?catalogVal:(Number.isFinite(player?.legacyRatings?.ovr)?player.legacyRatings.ovr:null);
  if(base===null)return null;
  const boost=Number(player?.parallelOvrBoost??0)||0;
  return Math.max(20,Math.min(99,Math.round(base+boost)));
}

export function assessTradeDraft(career,team){
  const draft=team.tradeDraft;
  if(draft&&tradeContainsImport(career,draft))
    throw Error(IMPORT_TRADE_FORBIDDEN_MESSAGE);
  if(!draft||!validTradeDraft(career,team))
    throw Error('Prepara un borrador válido antes de evaluarlo.');
  const {offeredUids,requestedUids}=tradePlayerGroups(draft);
  const rival=rivalTeamForPlayer(career,team,requestedUids[0]);
  const payroll=tradePayrollProjection(career,team,draft);
  const overBudget=payroll.flatMap(({season,own,rival:theirPayroll})=>[
    ...(own.overBudget?[{season,teamName:team.name}]:[]),
    ...(theirPayroll.overBudget?[{season,teamName:rival.name}]:[])
  ]);
  const multiPlayer=offeredUids.length>1||requestedUids.length>1;
  const combinedScore=uids=>{
    const scores=uids.map(uid=>tradePlayerOvr(uid,career));
    if(scores.includes(null))return null;
    return multiPlayer?scores.reduce((sum,score)=>sum+score-TRADE_BASE_RATING,0):scores[0];
  };
  const offeredScore=combinedScore(offeredUids),requestedScore=combinedScore(requestedUids);
  let outcome='pending-ratings';
  if(overBudget.length)outcome='over-budget';
  else if(offeredScore!==null&&requestedScore!==null)
    outcome=offeredScore>=requestedScore?'interested':'declined';
  return {outcome,payroll,overBudget,offeredScore,requestedScore,multiPlayer};
}
