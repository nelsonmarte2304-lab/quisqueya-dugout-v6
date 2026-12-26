import {FIRST_SEASON_YEAR,LEGACY_DATE_POLICY,REST_DAYS_POLICY,scheduleIsValid,scheduleSeed} from './regular-schedule.js';
import {careerForCalendarSeason,seasonYear} from './calendar-seasons.js';
import {editRosterLists,rosterIssues} from './rosters.js';
import {startingPitcherIssues} from './starting-rotation.js';
import {pitchingWorkloadIssues} from './pitching-workload.js';
import {battingLineupIssues,pruneBattingLineups} from './batting-lineups.js';
import {injuryForDay} from './injuries.js';
import {candidatesAtSeasonEnd,candidatesDuringSeason} from './trade-history.js';
import {careerRoundRobin} from './round-robin.js';
import {roundRobinTiebreakCalendar} from './round-robin-qualification.js';
import {isFinalDate,isRoundRobinDate,teamForRosterDate,usesReentryRoster} from './reentry-membership.js';
import {finalSeriesCalendar} from './final-series.js';
import {weeklyRosterLockStatus} from './weekly-roster-gate.js';
export {isRoundRobinDate} from './reentry-membership.js';

const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const rosterWeek=round=>isRoundRobinDate(round)?'round-robin:'+round.week
  :isFinalDate(round)?'serie-final:'+round.week:round.week;

export function rosterPlanningCalendar(career,fallback=[]){
  const {universe}=career,regular=universe.rosterCalendar??fallback;
  if(!universe.roundRobin?.[universe.seasonLabel])return regular;
  try{
    const stage=careerRoundRobin(career);
    return stage?.started?[...regular,...stage.schedule,...roundRobinTiebreakCalendar(career),...finalSeriesCalendar(career)]:regular;
  }catch{
    // El validador de Round Robin informa cualquier guardado de la fase inválido.
    return regular;
  }
}

export function roundsForTeam(schedule,teamUid){
  return schedule.filter(round=>round.games.some(game=>game.homeTeamUid===teamUid||game.awayTeamUid===teamUid));
}

export function rosterForRound(team,round,career){
  return {
    ...teamForRosterDate(career,team,round),
    weeklyRosterUids:team.rosterPlan?.weekly[rosterWeek(round)]??[],
    dailyRosterUids:team.rosterPlan?.daily[round.date]??[]
  };
}

export function canCopyRosterProposal(team,round){
  const {weekly={},daily={}}=team.rosterPlan??{};
  if(round&&usesReentryRoster(round)){
    return !Object.hasOwn(daily,round.date)&&team.dailyRosterUids.length>0;
  }
  return !Object.hasOwn(weekly,rosterWeek(round))&&!Object.hasOwn(daily,round.date)
    && team.weeklyRosterUids.length>0;
}

export function editDatedRoster(career,schedule,date,selection,options={}){
  const teamUid=career.manager.currentTeamUid,team=career.teams[teamUid];
  const calendar=rosterPlanningCalendar(career,schedule);
  const round=roundsForTeam(calendar,teamUid).find(item=>item.date===date);
  if(!round)throw Error('Selecciona una fecha con partido de tu franquicia.');
  const dailyOnly=usesReentryRoster(round);
  if(dailyOnly&&selection?.list==='weekly'){
    throw Error('Reglamento LIDOM: A partir del Round Robin solo se utiliza Roster Diario (sin Roster Semanal).');
  }
  if(selection?.list==='weekly'&&!options?.bypassWeeklyLock){
    const lock=weeklyRosterLockStatus(career,date,options?.currentDate??null);
    if(lock.submitted||lock.midweekPassed||(options?.enforceWeeklyLock&&lock.locked)){
      throw Error('Roster Semanal bloqueado hasta el próximo lunes. Solo se permite sustitución médica por lesión grave.');
    }
  }
  const {weekly={},daily={}}=team.rosterPlan??{};
  const proposal=rosterForRound(team,round,career);
  const week=rosterWeek(round);
  let next;
  if(selection===null){
    if(!canCopyRosterProposal(team,round))throw Error(dailyOnly?'Solo se puede copiar a una jornada sin roster diario guardado.':'Solo se puede copiar a una semana y un día sin listas guardadas.');
    const candidates=new Set(proposal.candidatePlayerUids);
    next={...team,
      weeklyRosterUids:dailyOnly?proposal.weeklyRosterUids:team.weeklyRosterUids.filter(uid=>candidates.has(uid)),
      dailyRosterUids:team.dailyRosterUids.filter(uid=>candidates.has(uid)&&!injuryForDay(team,uid,date,career))};
  }else{
    if(selection.list==='daily'&&selection.included&&!proposal.dailyRosterUids.includes(selection.playerUid)
      &&injuryForDay(team,selection.playerUid,date,career))throw Error('El jugador está de baja para esta jornada.');
    const extraDailySlots=(round.games??[]).filter(g=>g.homeTeamUid===teamUid||g.awayTeamUid===teamUid).length>=2?1:0;
    next=editRosterLists(proposal,career.players,selection,{extraDailySlots,requireWeekly:!dailyOnly});
    if(next===proposal)return career;
  }
  const updatedWeekly={...weekly};
  const updatedDaily={...daily};
  if(!dailyOnly&&selection?.list!=='daily')updatedWeekly[week]=next.weeklyRosterUids;
  if(selection===null||selection.list==='daily')updatedDaily[date]=next.dailyRosterUids;
  if(selection?.list==='weekly'&&!selection.included){
    for(const item of calendar){
      if(rosterWeek(item)===week&&Object.hasOwn(updatedDaily,item.date))
        updatedDaily[item.date]=updatedDaily[item.date].filter(uid=>uid!==selection.playerUid);
    }
  }
  const rosterPlan={...team.rosterPlan,weekly:updatedWeekly,daily:updatedDaily};
  if(rosterPlan.startingPitchers){
    rosterPlan.startingPitchers=Object.fromEntries(Object.entries(rosterPlan.startingPitchers)
      .filter(([day,uid])=>updatedDaily[day]?.includes(uid)));
  }
  if(selection?.included===false&&rosterPlan.battingLineups)
    rosterPlan.battingLineups=pruneBattingLineups(rosterPlan.battingLineups,updatedDaily);
  return {
    ...career,
    universe:{...career.universe,rosterCalendar:career.universe.rosterCalendar??schedule},
    teams:{...career.teams,[teamUid]:{...team,rosterPlan}}
  };
}

function teamPlanningIssues(plannedTeams,calendar,players,history,year,career){
  const issues=[];
  for(const team of plannedTeams){
    const plan=team.rosterPlan;
    if(!object(plan)||!object(plan.weekly)||!object(plan.daily)){
      issues.push({code:'ROSTER_PLAN_FORMAT',message:'La planificación de roster debe incluir listas por semana y por día.'});
      continue;
    }
    const rounds=roundsForTeam(calendar,team.teamUid);
    const weeks=new Map(rounds.map(round=>[rosterWeek(round),round]));
    const dates=new Map(rounds.map(round=>[round.date,round]));
    for(const [week,uids] of Object.entries(plan.weekly)){
      if(!weeks.has(week))issues.push({code:'ROSTER_WEEK',message:'Semana fuera del calendario de la franquicia.'});
      else issues.push(...rosterIssues({...teamForRosterDate(career,team,weeks.get(week)),weeklyRosterUids:uids,dailyRosterUids:[]},players));
    }
    for(const [date,uids] of Object.entries(plan.daily)){
      const round=dates.get(date);
      const dailyOnly=Boolean(round&&usesReentryRoster(round));
      if(!round||(!dailyOnly&&!Object.hasOwn(plan.weekly,rosterWeek(round)))){
        issues.push({code:'ROSTER_DATE',message:'El roster diario requiere una fecha de partido y una propuesta semanal.'});
      }else{
        const extraDailySlots=(round.games??[]).filter(g=>g.homeTeamUid===team.teamUid||g.awayTeamUid===team.teamUid).length>=2?1:0;
        issues.push(...rosterIssues({...rosterForRound(team,round,career),dailyRosterUids:uids},players,{extraDailySlots,requireWeekly:!dailyOnly}));
      }
    }
    const clubForDate=date=>teamForRosterDate(career,team,dates.get(date));
    issues.push(...startingPitcherIssues(team,players,dates,clubForDate));
    const historicalPitchers=candidatesDuringSeason(team,history?.filter(trade=>trade.year<=year),year,career.universe);
    issues.push(...pitchingWorkloadIssues(team,players,dates,historicalPitchers,clubForDate));
    issues.push(...battingLineupIssues(team,players,dates,clubForDate));
  }
  return issues;
}

export function rosterPlanningIssues(state,catalog){
  const {seasonLabel,rosterCalendar:calendar,calendarSeed,calendarDatePolicy,calendarArchive:archive=[],tradeHistory}=state.universe??{};
  const year=seasonYear(seasonLabel);
  const invalidCalendar={code:'ROSTER_CALENDAR',message:'El calendario no coincide con la temporada o sus reglas de jornadas.'};
  const invalidArchive={code:'CALENDAR_ARCHIVE',message:'El archivo de temporadas anteriores es inválido.'};
  if(!year)return [invalidCalendar];
  const plannedTeams=Object.values(state.teams).filter(team=>team?.rosterPlan!==undefined);
  const validLegacy=year===FIRST_SEASON_YEAR&&calendar===undefined&&calendarSeed===undefined&&calendarDatePolicy===undefined&&!plannedTeams.length;
  const validSeed=calendarSeed===scheduleSeed(year)||(year===FIRST_SEASON_YEAR&&calendarSeed===undefined);
  const policy=calendarDatePolicy??LEGACY_DATE_POLICY;
  const policies=[LEGACY_DATE_POLICY,REST_DAYS_POLICY];
  if(!validLegacy&&(!validSeed||!policies.includes(policy)||!scheduleIsValid(calendar,catalog.teams,year,policy)))return [invalidCalendar];
  if(!Array.isArray(archive)||archive.length!==year-FIRST_SEASON_YEAR)return [invalidArchive];
  const issues=teamPlanningIssues(plannedTeams,rosterPlanningCalendar(state),state.players,tradeHistory,year,state);
  for(const [index,item] of archive.entries()){
    const archivedYear=FIRST_SEASON_YEAR+index;
    const archivedPolicy=item?.calendarDatePolicy??LEGACY_DATE_POLICY;
    if(seasonYear(item?.seasonLabel)!==archivedYear||item.calendarSeed!==scheduleSeed(archivedYear)
      ||!policies.includes(archivedPolicy)||!scheduleIsValid(item.rosterCalendar,catalog.teams,archivedYear,archivedPolicy)
      ||!object(item.teamPlans))
      return [invalidArchive];
    const archivedTeams=[];
    for(const [uid,rosterPlan] of Object.entries(item.teamPlans)){
      if(!Object.hasOwn(state.teams,uid))return [invalidArchive];
      const team=state.teams[uid];
      if(!team)return [invalidArchive];
      archivedTeams.push({...team,candidatePlayerUids:candidatesAtSeasonEnd(team,tradeHistory,archivedYear,state.universe),rosterPlan});
    }
    const viewed=careerForCalendarSeason(state,item.seasonLabel);
    issues.push(...teamPlanningIssues(archivedTeams,rosterPlanningCalendar(viewed),state.players,tradeHistory,archivedYear,viewed));
  }
  return issues;
}
