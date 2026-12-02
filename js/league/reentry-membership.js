export const REENTRY_ROUNDS=6;
export const REENTRY_TURNS=24;

export function reentryPicks(career,season=career?.universe?.seasonLabel){
  const picks=career?.universe?.reentryDrafts?.[season]?.picks;
  return Array.isArray(picks)&&picks.length===REENTRY_TURNS?picks:[];
}

const gameIdFor=round=>round?.gameId??round?.games?.[0]?.gameId??'';
export const isRoundRobinDate=round=>gameIdFor(round).startsWith('round-robin-');
export const isFinalDate=round=>gameIdFor(round).startsWith('serie-final-');
export const usesReentryRoster=round=>isRoundRobinDate(round)||isFinalDate(round);

export function finalImportPicks(career,season=career?.universe?.seasonLabel){
  const turns=career?.universe?.finalImportDrafts?.[season]?.turns;
  return Array.isArray(turns)&&turns.length===4?turns.filter(turn=>turn?.playerUid):[];
}

export function phaseRosterPicks(career,round,season){
  if(!usesReentryRoster(round))return [];
  const picks=reentryPicks(career,season);
  if(!isFinalDate(round))return picks;
  const imports=finalImportPicks(career,season);
  const moved=new Set(imports.map(pick=>pick.playerUid));
  return [...picks.filter(pick=>!moved.has(pick.playerUid)),...imports];
}

export function teamForRosterDate(career,team,round){
  const picks=phaseRosterPicks(career,round);
  if(!picks.length)return team;
  const seen=new Set(picks.map(pick=>pick?.playerUid));
  const incoming=picks.filter(pick=>pick?.teamUid===team.teamUid).map(pick=>pick.playerUid);
  return {...team,candidatePlayerUids:[...team.candidatePlayerUids.filter(uid=>!seen.has(uid)),...incoming]};
}
