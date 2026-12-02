import {seasonYear} from './calendar-seasons.js';
import {trainingClubAtDate} from './trade-history.js';
import {tradePlayerGroups} from './trade-player-groups.js';

export function canCreditAgencyPractice(career,playerUid,year,date){
  const signing=career?.universe?.freeAgentSignings?.find(entry=>entry.playerUid===playerUid);
  return !signing||year>signing.year||(year===signing.year&&date>signing.practiceThrough);
}

export function playerTrainingPlan(career,team,playerUid,archive){
  const plan=archive?archive.teamTrainingPlans?.[team.teamUid]:team.trainingPlan;
  const history=career?.universe.tradeHistory;
  const transferred=history?.some(trade=>{
    const {offeredUids,requestedUids}=tradePlayerGroups(trade);
    return offeredUids.includes(playerUid)||requestedUids.includes(playerUid);
  });
  if(!transferred&&!career?.universe?.freeAgentSignings?.some(signing=>signing.playerUid===playerUid))return plan??{};
  const viewYear=seasonYear(career.universe.seasonLabel);
  const year=archive?seasonYear(archive.seasonLabel):viewYear;
  if(!transferred)return Object.fromEntries(Object.entries(plan??{}).filter(([date])=>
    canCreditAgencyPractice(career,playerUid,year,date)));
  const result={};
  for(const [teamUid,club] of Object.entries(career.teams)){
    const sessions=archive?archive.teamTrainingPlans?.[teamUid]:club.trainingPlan;
    for(const [date,session] of Object.entries(sessions??{})){
      if(canCreditAgencyPractice(career,playerUid,year,date)
        &&trainingClubAtDate(history,playerUid,team.teamUid,viewYear,year,date)===teamUid)result[date]=session;
    }
  }
  return result;
}
