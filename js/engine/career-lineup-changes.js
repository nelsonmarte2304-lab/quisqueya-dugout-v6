export function careerLineupTracker(match){
  const lineups=Object.fromEntries(['away','home'].map(side=>[side,match.teams[side].initialLineup.map(p=>({...p}))]));
  return {
    lineups,
    apply(event){
      if(event.type==='CAREER_DEFENSIVE_SWAPPED'){
        const lineup=lineups[event.side];
        const idxA=event.slotA-1,idxB=event.slotB-1;
        const slotA=lineup?.[idxA],slotB=lineup?.[idxB];
        if(!slotA||!slotB||slotA.playerUid!==event.playerAUid||slotB.playerUid!==event.playerBUid
          ||slotA.position!==event.fromRoleA||slotB.position!==event.fromRoleB)return false;
        lineup[idxA]={...slotA,position:event.toRoleA};
        lineup[idxB]={...slotB,position:event.toRoleB};
        return true;
      }
      const lineup=lineups[event.side],index=event.slot-1;
      if(!lineup||lineup[index]?.playerUid!==event.fromUid)return false;
      lineup[index]={...lineup[index],playerUid:event.toUid,name:event.toName};
      return true;
    }
  };
}

export function canReplaceCareerStarter(match,side,slot,events=match.events){
  const player=match.teams[side].initialLineup[slot];
  if(player.position!=='DH')return true;
  const opponent=match.teams[side==='home'?'away':'home'];
  return events.some(event=>(event.type==='PLATE_APPEARANCE_ENDED'&&event.batterUid===player.playerUid)
    ||(event.type==='PITCHER_CHANGED'&&event.teamUid===opponent.teamUid));
}
