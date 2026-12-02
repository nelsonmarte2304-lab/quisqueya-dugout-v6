import {normalizeName} from '../core/identities.js';

export const MARKET_POSITIONS=['P','C','1B','2B','3B','SS','LF','CF','RF','OF','DH'];

export function marketTeams(career,teamUid=career.manager.currentTeamUid){
  return Object.values(career.teams).filter(team=>team?.teamUid&&team.teamUid!==teamUid);
}

function eligiblePlayer(career,playerUid){
  return typeof playerUid==='string'&&Object.hasOwn(career.players,playerUid)
    &&career.players[playerUid]&&!career.players[playerUid].retired;
}

export function marketEntries(career,{query='',teamUid='',position='',watchOnly=false}={}){
  const watching=new Set(career.teams[career.manager.currentTeamUid].marketWatchlist??[]);
  const terms=normalizeName(query).split(' ').filter(Boolean);
  const entries=[];
  for(const team of marketTeams(career)){
    if(teamUid&&team.teamUid!==teamUid)continue;
    for(const uid of team.candidatePlayerUids){
      if(!eligiblePlayer(career,uid))continue;
      const player=career.players[uid];
      const following=watching.has(uid);
      if(watchOnly&&!following||position&&player.listedPosition!==position)continue;
      if(terms.length){
        const name=normalizeName(player.name);
        if(!terms.every(term=>name.includes(term)))continue;
      }
      entries.push({team,player,following});
    }
  }
  return entries.sort((a,b)=>a.player.name.localeCompare(b.player.name,'es')
    ||a.player.playerUid.localeCompare(b.player.playerUid));
}

export function validMarketWatchlist(career,team){
  if(!Object.hasOwn(team,'marketWatchlist'))return true;
  const list=team.marketWatchlist;
  if(!Array.isArray(list)||new Set(list).size!==list.length)return false;
  const rivals=new Set(marketTeams(career,team.teamUid)
    .flatMap(rival=>Array.isArray(rival.candidatePlayerUids)?rival.candidatePlayerUids:[]));
  return Array.from(list).every(uid=>rivals.has(uid)&&eligiblePlayer(career,uid));
}

export function editMarketWatchlist(career,playerUid,following){
  const teamUid=career.manager.currentTeamUid;
  const team=career.teams[teamUid];
  const current=team.marketWatchlist??[];
  if(current.includes(playerUid)===following)return career;
  const marketWatchlist=following?[...current,playerUid]:current.filter(uid=>uid!==playerUid);
  const updatedTeam={...team,marketWatchlist};
  if(!validMarketWatchlist(career,updatedTeam))throw Error('Selecciona un jugador de otra franquicia para seguirlo.');
  return {...career,teams:{...career.teams,[teamUid]:updatedTeam}};
}
