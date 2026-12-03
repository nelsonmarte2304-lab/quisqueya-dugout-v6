import {careerProgressionForPlayer} from './career-progression.js';
import {injuryForDay} from './injuries.js';
import {careerPitchingStamina,HIGH_FATIGUE,careerPitchingWorkload,pitchingFatigue,pitchingGames} from './pitching-workload.js';
import {hasShortStarterRest,isFranchisePitcher,starterRest} from './starting-rotation.js';
import {rosterPlanningCalendar} from './roster-planning.js';
import {teamForRosterDate} from './reentry-membership.js';
import {careerPitcherRole} from './career-pitcher-roles.js';
import {realLidomStarterBonus} from './lidom-real-lineups.js';
import {computePitcherEnergy} from './pitcher-energy.js';
import {tradePlayerOvr} from './trade-evaluation.js';

export function suggestStartingPitcher(career,date){
  const round=rosterPlanningCalendar(career).find(item=>item.date===date);
  if(!round)return null;
  const team=teamForRosterDate(career,career.teams[career.manager.currentTeamUid],round);
  const {daily={},startingPitchers={}}=team.rosterPlan??{};
  if(startingPitchers[date])return null;
  const pitchingWorkload=careerPitchingWorkload(career,team,date);
  const recentStarts=new Map();
  for(const game of pitchingGames(career)){
    if(game.season!==career.universe.seasonLabel||game.date>=date)continue;
    for(const club of Object.values(game.match.teams)){
      const uid=club.pitcherUid;
      if(uid&&(!recentStarts.has(uid)||recentStarts.get(uid)<game.date))recentStarts.set(uid,game.date);
    }
  }
  const candidates=[];
  for(const playerUid of daily[date]??[]){
    const role=careerPitcherRole(playerUid);
    if(role==='CP'||!isFranchisePitcher(team,career.players,playerUid)||injuryForDay(team,playerUid,date,career)
      ||hasShortStarterRest(starterRest(startingPitchers,date,playerUid)))continue;
    const lastStart=recentStarts.get(playerUid);
    if(lastStart&&hasShortStarterRest(starterRest({[lastStart]:playerUid},date,playerUid)))continue;
    const player=career.players[playerUid];
    const {arrival}=pitchingFatigue(pitchingWorkload,date,playerUid,day=>careerPitchingStamina(career,player,day));
    const energy=computePitcherEnergy(career,team,playerUid,date);
    if(arrival>=HIGH_FATIGUE||(energy?.pct??100)<70)continue;
    const control=careerProgressionForPlayer(career,player,undefined,date).find(row=>row.activity==='pitching')?.value??null;
    const ovr=tradePlayerOvr(playerUid,career)??65;
    const managerScore=ovr+realLidomStarterBonus(team.teamUid,player);
    candidates.push({role,playerUid,name:player.name,control,arrival,ovr,managerScore,pct:energy?.pct??100});
  }
  const priority={SP:0,RP:1};
  candidates.sort((a,b)=>(priority[a.role]??2)-(priority[b.role]??2)
    ||(b.managerScore-a.managerScore)
    ||(b.ovr-a.ovr)
    ||(b.control??0)-(a.control??0)||a.arrival-b.arrival
    ||a.name.localeCompare(b.name,'es')||a.playerUid.localeCompare(b.playerUid));
  if(!candidates.length)return null;
  const {playerUid,name,control,arrival}=candidates[0];
  return {playerUid,name,control,arrival};
}
