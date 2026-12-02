import {careerForCalendarSeason} from './calendar-seasons.js';
import {careerGameIssues,careerMatchId,simulatePostRegularGame} from './career-games.js';
import {dominicanWinterHoliday} from './dominican-winter-holidays.js';
import {dayAfter,winner} from './regular-qualification.js';
import {careerRoundRobin} from './round-robin.js';
import {roundRobinQualification} from './round-robin-qualification.js';

import {finalImportDraftView} from './final-import-draft.js';

const previousModel='B69_FINAL_SERIES_v1';
const model='B692_FINAL_SERIES_v1';
const winsToClinch=4;
const savedSeries=career=>career.universe.finalSeries?.[career.universe.seasonLabel];
const weekday=date=>new Date(date+'T00:00:00Z').getUTCDay();

function finalHoliday(date){
  if(dominicanWinterHoliday(date)||date.endsWith('-01-21'))return true;
  const year=date.slice(0,4);
  if(date.slice(4,7)!=='-01')return false;
  return ['06','26'].some(day=>{
    const nominal=year+'-01-'+day;
    const offset=[0,0,-1,-2,4,3,0][weekday(nominal)];
    return date===dayAfter(nominal,offset);
  });
}

function finalFixtures(finalists,lastDate){
  const fixtures=[];
  let date=dayAfter(lastDate,2);
  for(let index=0;index<7;index++){
    while([1,4].includes(weekday(date))&&!finalHoliday(date))date=dayAfter(date);
    const [homeTeamUid,awayTeamUid]=index%2?[...finalists].reverse():finalists;
    const round=index+1;
    fixtures.push({gameId:'serie-final-'+round,round,homeTeamUid,awayTeamUid,date,
      week:dayAfter(date,-((weekday(date)+6)%7)),stageLabel:'Serie Final · Juego '+round});
    date=dayAfter(date);
  }
  return fixtures;
}

export function careerFinalSeries(career){
  const qualification=roundRobinQualification(career);
  if(qualification?.status!=='qualified')return null;
  const {finalists}=qualification;
  const saved=savedSeries(career);
  const lastDate=qualification.fixtures.at(-1)?.date??careerRoundRobin(career).schedule.at(-1).date;
  const fixtures=finalFixtures(finalists,lastDate);
  const games=saved?.games??[];
  const wins=Object.fromEntries(finalists.map(uid=>[uid,0]));
  for(const {match} of games)wins[winner(match)]++;
  const champion=finalists.find(uid=>wins[uid]>=winsToClinch)??null;
  const draft=finalImportDraftView(career);
  const draftPending=!draft.complete&&!draft.legacy;
  return {started:!!saved,finalists,fixtures,games,wins,champion,draftPending,
    next:saved&&!champion&&!draftPending?fixtures[games.length]:null};
}

function withSeries(career,games){
  const {universe}=career;
  return {...career,universe:{...universe,finalSeries:{...universe.finalSeries,
    [universe.seasonLabel]:{model:finalImportDraftView(career).legacy?previousModel:model,games}}}};
}

export function startFinalSeries(career){
  const view=careerFinalSeries(career);
  if(!view||view.started)throw Error('La Serie Final requiere dos finalistas y solo se genera una vez.');
  if(view.draftPending)throw Error('Completa el Draft de Importados antes de iniciar la Serie Final.');
  return withSeries(career,[]);
}

export function playFinalGame(career,gameId,reviewByUid,played){
  const view=careerFinalSeries(career);
  if(view?.draftPending)throw Error('Completa el Draft de Importados antes de jugar la Serie Final.');
  if(!view?.next||view.next.gameId!==gameId)throw Error('Elige el próximo juego pendiente de la Serie Final.');
  const result=simulatePostRegularGame(career,view.next,reviewByUid,played);
  return withSeries(career,[...view.games,result]);
}

export function finalSeriesCalendar(career){
  if(!savedSeries(career))return [];
  return (careerFinalSeries(career)?.fixtures??[]).map(({date,week,round,gameId,homeTeamUid,awayTeamUid})=>
    ({date,week,round,games:[{gameId,homeTeamUid,awayTeamUid}]}));
}

export function finalSeriesIssues(career){
  const seasons=career.universe?.finalSeries;
  const invalid={code:'FINAL_SERIES',message:'Calendario o resultados inválidos de la Serie Final.'};
  if(seasons===undefined)return [];
  if(!seasons||typeof seasons!=='object'||Array.isArray(seasons))return [invalid];
  const issues=[];
  for(const [season,series] of Object.entries(seasons)){
    try{
      const viewed=careerForCalendarSeason(career,season);
      if(viewed.universe.seasonLabel!==season||![model,previousModel].includes(series.model)||!Array.isArray(series.games)||series.games.length>7)
        throw Error();
      const view=careerFinalSeries(viewed);
      if(!view||series.model===model&&!finalImportDraftView(viewed).complete)throw Error();
      const wins=new Map(view.finalists.map(uid=>[uid,0]));
      for(const [index,game] of series.games.entries()){
        const fixture=view.fixtures[index];
        if(game.season!==season||game.date!==fixture.date||game.match.matchId!==careerMatchId(fixture))throw Error();
        const uid=winner(game.match),total=wins.get(uid)+1;
        if(!wins.has(uid)||total===winsToClinch&&index!==series.games.length-1)throw Error();
        wins.set(uid,total);
      }
      if(careerGameIssues({...viewed,universe:{...viewed.universe,games:series.games,
        rosterCalendar:finalSeriesCalendar(viewed)}}).length)throw Error();
    }catch{issues.push(invalid);}
  }
  return issues;
}
