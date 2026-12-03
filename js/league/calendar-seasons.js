import {buildDatedSchedule,FIRST_SEASON_YEAR,LEGACY_DATE_POLICY,REST_DAYS_POLICY,scheduleSeed} from './regular-schedule.js';
import {candidatesAtSeasonEnd} from './trade-history.js';
import {buildJobOffers,createBoardExpectations} from './board-expectations.js';
import {advanceCoachingStaffSeason} from './coaching-staff.js';

export const seasonLabelForYear=year=>`${year}–${String(year+1).slice(-2)}`;

export function seasonYear(label){
  const match=typeof label==='string'&&/^(\d{4})[–-](\d{2})$/.exec(label);
  if(!match)return null;
  const year=Number(match[1]);
  return year>=FIRST_SEASON_YEAR&&year<9999&&String(year+1).slice(-2)===match[2]?year:null;
}

export function withSeasonCalendar(career,teams){
  const universe=career.universe;
  const year=seasonYear(universe.seasonLabel);
  if(!year)throw Error('Temporada de calendario inválida.');
  if(universe.rosterCalendar&&universe.calendarSeed!==undefined)return career;
  return {...career,universe:{...universe,
    calendarSeed:scheduleSeed(year),
    rosterCalendar:universe.rosterCalendar??buildDatedSchedule(teams,year,universe.calendarDatePolicy??LEGACY_DATE_POLICY)
  }};
}

export function advanceCalendarSeason(career,teams){
  const current=withSeasonCalendar(career,teams),{universe}=current;
  const year=seasonYear(universe.seasonLabel)+1;
  if(year>=9999)throw Error('No se puede generar otra temporada en el rango de fechas disponible.');
  const teamPlans={};
  const teamTrainingPlans={};
  const nextTeams={};
  for(const [uid,{rosterPlan,trainingPlan,injuredListUids,autoTrainingLastWeek,autoTrainingPlans,...team}] of Object.entries(current.teams)){
    if(rosterPlan)teamPlans[uid]=rosterPlan;
    if(trainingPlan)teamTrainingPlans[uid]=trainingPlan;
    nextTeams[uid]=team;
  }
  const archive={
    seasonLabel:universe.seasonLabel,calendarSeed:universe.calendarSeed,
    calendarDatePolicy:universe.calendarDatePolicy??LEGACY_DATE_POLICY,
    rosterCalendar:universe.rosterCalendar,teamPlans,
    ...(Object.keys(teamTrainingPlans).length?{teamTrainingPlans}:{})
  };
  const seasonLabel=seasonLabelForYear(year);
  const {weather:_prevWeather,pitcherEnergy:_prevEnergy,weeklyRosterSubmissions:_prevWeekly,...cleanUniverse}=universe;
  const nextState={...current,teams:nextTeams,universe:{...cleanUniverse,
    seasonLabel,rules:{...universe.rules,seasonLabel},
    calendarSeed:scheduleSeed(year),calendarDatePolicy:REST_DAYS_POLICY,rosterCalendar:buildDatedSchedule(teams,year),
    calendarArchive:[...(universe.calendarArchive??[]),archive]
  }};
  const wasFired=Boolean(universe.board?.fired&&!universe.board?.careerEnded);
  const firedFromUid=universe.board?.firedFromTeamUid??nextState.manager?.currentTeamUid;
  const preservedBoard=wasFired
    ?{...universe.board,seasonLabel,unemployed:true,
      jobOffers:universe.board.jobOffers?.length?universe.board.jobOffers:buildJobOffers(nextState,firedFromUid)}
    :createBoardExpectations(nextState);
  const nextWithBoard = {
    ...nextState,
    universe:{
      ...nextState.universe,
      board:preservedBoard
    }
  };
  return advanceCoachingStaffSeason(nextWithBoard);
}

export function careerForCalendarSeason(career,label){
  const archive=career?.universe.calendarArchive?.find(item=>item.seasonLabel===label);
  if(!archive)return career;
  const year=seasonYear(archive.seasonLabel);
  const teams=Object.fromEntries(Object.entries(career.teams).map(([uid,team])=>
    [uid,{...team,candidatePlayerUids:candidatesAtSeasonEnd(team,career.universe.tradeHistory,year,career.universe),
      rosterPlan:archive.teamPlans[uid],trainingPlan:archive.teamTrainingPlans?.[uid]}]));
  return {...career,teams,universe:{...career.universe,
    seasonLabel:archive.seasonLabel,calendarSeed:archive.calendarSeed,
    calendarDatePolicy:archive.calendarDatePolicy,rosterCalendar:archive.rosterCalendar
  }};
}
