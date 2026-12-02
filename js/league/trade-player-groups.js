export const MAX_TRADE_PLAYERS=4;

export function tradePlayerGroups(trade){
  if(!trade||typeof trade!=='object'||Array.isArray(trade))return null;
  const singular=Object.hasOwn(trade,'offeredUid')||Object.hasOwn(trade,'requestedUid');
  const plural=Object.hasOwn(trade,'offeredUids')||Object.hasOwn(trade,'requestedUids');
  if(singular===plural)return null;
  const offeredUids=singular?[trade.offeredUid]:trade.offeredUids;
  const requestedUids=singular?[trade.requestedUid]:trade.requestedUids;
  const groupValid=group=>Array.isArray(group)&&group.length>=1&&group.length<=MAX_TRADE_PLAYERS;
  if(!groupValid(offeredUids)||!groupValid(requestedUids))return null;
  const all=[...offeredUids,...requestedUids];
  if(!all.every(uid=>typeof uid==='string'&&uid.length)||new Set(all).size!==all.length)return null;
  return {offeredUids,requestedUids};
}

export function tradePlayerFields({offeredUids,requestedUids}){
  if(offeredUids.length===1&&requestedUids.length===1)
    return {offeredUid:offeredUids[0],requestedUid:requestedUids[0]};
  return {offeredUids:[...offeredUids],requestedUids:[...requestedUids]};
}

export function sameTradePlayers(left,right){
  const a=tradePlayerGroups(left),b=tradePlayerGroups(right);
  const sameGroup=(first,second)=>first.length===second.length&&first.every(uid=>second.includes(uid));
  return !!(a&&b&&sameGroup(a.offeredUids,b.offeredUids)&&sameGroup(a.requestedUids,b.requestedUids));
}
