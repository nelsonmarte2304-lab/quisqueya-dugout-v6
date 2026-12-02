const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const isoDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)
  &&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
const hasGame=(round,teamUid)=>round.games.some(game=>game.homeTeamUid===teamUid||game.awayTeamUid===teamUid);
const overlaps=(a,b)=>a.playerUid===b.playerUid&&a.startDate<b.returnDate&&b.startDate<a.returnDate;
const afterDays=(date,days)=>new Date(Date.parse(date)+days*86400000).toISOString().slice(0,10);
const orderPeriods=(a,b)=>a.startDate.localeCompare(b.startDate)||a.playerUid.localeCompare(b.playerUid);
export const TRAINING_INJURY_DAYS=Object.freeze({elevated:2,high:4});

function injuryPeriods(team,career){
  if(!career?.universe?.tradeHistory?.length&&!reentryPicks(career).length&&!finalImportPicks(career).length)return team.injuryPeriods??[];
  return Object.values(career.teams).flatMap(club=>club.injuryPeriods??[]);
}

function autoMedicalPeriods(team,career){
  if(!career?.universe?.tradeHistory?.length&&!reentryPicks(career).length&&!finalImportPicks(career).length)return team.autoMedicalEvents??[];
  return Object.values(career.teams).flatMap(club=>club.autoMedicalEvents??[]);
}

export function injuryForDay(team,playerUid,date,career){
  return injuryPeriods(team,career).find(period=>
    period.playerUid===playerUid&&period.startDate<=date&&date<period.returnDate&&period.severity!=='questionable'
  )||autoMedicalPeriods(team,career).find(ev=>
    ev.playerUid===playerUid&&ev.startDate<=date&&date<ev.returnDate&&ev.severity!=='questionable'
  );
}

export function trainingInjuryPeriod(team,playerUid,trainingDate,level,career){
  const startDate=afterDays(trainingDate,1);
  const period={playerUid,trainingDate,startDate,returnDate:afterDays(startDate,TRAINING_INJURY_DAYS[level])};
  return injuryPeriods(team,career).some(other=>overlaps(other,period))?null:period;
}

export function editInjuryPeriod(career,playerUid,startDate,returnDate){
  const teamUid=career.manager.currentTeamUid,team=career.teams[teamUid];
  const round=rosterPlanningCalendar(career).find(day=>day.date===startDate&&hasGame(day,teamUid));
  if(!round)
    throw Error('Selecciona una jornada de la temporada actual para registrar la baja.');
  if(!teamForRosterDate(career,team,round).candidatePlayerUids.includes(playerUid))
    throw Error('Selecciona un jugador de tu franquicia.');
  const previous=team.injuryPeriods??[];
  const remaining=previous.filter(period=>period.playerUid!==playerUid||period.startDate!==startDate);
  const existing=previous.find(period=>period.playerUid===playerUid&&period.startDate===startDate);
  if(existing?.trainingDate)throw Error('Para corregir esta baja, reabre la sesión que la generó en Entrenamientos.');
  if((existing?.returnDate??null)===returnDate)return career;
  if(returnDate!==null){
    if(!isoDate(returnDate)||returnDate<=startDate)throw Error('El regreso debe ser posterior al inicio de la baja.');
    const period={playerUid,startDate,returnDate};
    if(injuryPeriods(team,career).some(other=>other!==existing&&overlaps(other,period)))
      throw Error('Ya hay una baja registrada durante esas fechas.');
    remaining.push(period);
    remaining.sort(orderPeriods);
  }
  return {...career,teams:{...career.teams,[teamUid]:{...team,injuryPeriods:remaining}}};
}

export function injuryPlanningIssues(state){
  const {rosterCalendar=[],calendarArchive=[],seasonLabel,tradeHistory}=state.universe??{};
  const currentYear=seasonYear(seasonLabel);
  const seasons=[{seasonLabel,calendar:rosterPlanningCalendar(state,rosterCalendar)},
    ...calendarArchive.map(item=>({seasonLabel:item.seasonLabel,
      calendar:rosterPlanningCalendar(careerForCalendarSeason(state,item.seasonLabel))}))];
  const issues=[];
  const allValid=[];
  for(const [uid,team] of Object.entries(state.teams)){
    const periods=team?.injuryPeriods;
    if(periods===undefined)continue;
    const dates=new Map(seasons.flatMap(season=>season.calendar.filter(round=>hasGame(round,uid))
      .map(round=>[round.date,{round,season:season.seasonLabel,year:seasonYear(season.seasonLabel)}])));
    const trainingPlans=[[currentYear,team.trainingPlan],
      ...calendarArchive.map(season=>[seasonYear(season.seasonLabel),season.teamTrainingPlans?.[uid]])];
    const usedTrainingDates=new Set();
    const valid=[];
    if(Array.isArray(periods)){
      for(const period of periods){
        if(!object(period)||typeof period.playerUid!=='string'
          ||!isoDate(period.startDate)||!isoDate(period.returnDate)||period.returnDate<=period.startDate
          ||allValid.some(other=>overlaps(other,period)))break;
        const {trainingDate,startDate,returnDate}=period;
        let year;
        if(trainingDate===undefined){
          year=dates.get(startDate)?.year;
        }else{
          if(!isoDate(trainingDate)||usedTrainingDates.has(trainingDate)||startDate!==afterDays(trainingDate,1)
            ||!Object.values(TRAINING_INJURY_DAYS).some(days=>returnDate===afterDays(startDate,days)))break;
          year=trainingPlans.find(([,plan])=>plan?.[trainingDate]?.completed===true&&plan[trainingDate].activity!=='rest')?.[0];
          usedTrainingDates.add(trainingDate);
        }
        const scheduled=dates.get(startDate);
        const borrowed=!trainingDate&&phaseRosterPicks(state,scheduled?.round,scheduled?.season)
          .some(pick=>pick.teamUid===uid&&pick.playerUid===period.playerUid);
        if(!year||(!borrowed&&!candidatesDuringSeason(team,tradeHistory,year,state.universe).has(period.playerUid)))break;
        if(trainingDate&&tradeHistory?.length){
          const owner=Object.values(state.teams).find(club=>club?.candidatePlayerUids?.includes(period.playerUid));
          if(!owner||trainingClubAtDate(tradeHistory,period.playerUid,owner.teamUid,currentYear,year,trainingDate)!==uid)break;
        }
        valid.push(period);
        allValid.push(period);
      }
    }
    if(!Array.isArray(periods)||valid.length!==periods.length)
      issues.push({code:'INJURY_PERIODS',message:'Hay bajas con jugador, fechas o intervalos inválidos.'});
  }
  return issues;
}
import {careerForCalendarSeason,seasonYear} from './calendar-seasons.js';
import {rosterPlanningCalendar} from './roster-planning.js';
import {finalImportPicks,phaseRosterPicks,reentryPicks,teamForRosterDate} from './reentry-membership.js';
import {candidatesDuringSeason,trainingClubAtDate} from './trade-history.js';

