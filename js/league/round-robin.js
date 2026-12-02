import {RULES} from '../core/rules.js';
import {careerGameIssues,careerMatchId,simulatePostRegularGame} from './career-games.js';
import {careerForCalendarSeason,seasonYear} from './calendar-seasons.js';
import {scheduleSeed} from './regular-schedule.js';
import {regularQualification} from './regular-qualification.js';
import {stadiumForGame} from './stadiums.js';
import {dominicanWinterHoliday} from './dominican-winter-holidays.js';
import {reentryPicks} from './reentry-membership.js';

const model='B66_ROUND_ROBIN_v1';
const pairings=[[[0,3],[1,2]],[[0,2],[3,1]],[[0,1],[2,3]]];
const sharedUid='quisqueya';
const sharesPark=uid=>stadiumForGame({homeTeamUid:uid})?.id===sharedUid;
const iso=day=>day.toISOString().slice(0,10);

export function roundRobinSchedule(qualified,season,afterDate){
  if(qualified.length!==RULES.roundRobinTeams||new Set(qualified).size!==RULES.roundRobinTeams)
    throw Error('El Round Robin requiere cuatro franquicias distintas.');
  const day=new Date(afterDate+'T00:00:00Z');
  let seed=scheduleSeed(seasonYear(season)),last=-1;
  const rounds=[];
  for(let cycle=0;cycle<RULES.roundRobinGamesPerTeam/3;cycle++){
    const order=[0,1,2];
    for(let i=order.length-1;i>0;i--){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const index=Math.floor(seed/0x100000000*(i+1));
      [order[i],order[index]]=[order[index],order[i]];
    }
    if(order[0]===last)[order[0],order[1]]=[order[1],order[0]];
    last=order.at(-1);
    for(const pairIndex of order){
      do{
        day.setUTCDate(day.getUTCDate()+1);
      }while([1,4].includes(day.getUTCDay())&&!dominicanWinterHoliday(iso(day)));
      const week=new Date(day);
      week.setUTCDate(week.getUTCDate()-(week.getUTCDay()+6)%7);
      const round=rounds.length+1;
      const matches=pairings[pairIndex].map(pair=>pair.map(index=>qualified[index]));
      const splitQuisqueya=matches.every(pair=>pair.filter(sharesPark).length===1);
      const games=matches.map(([a,b],index)=>{
        const aHosts=splitQuisqueya?(sharesPark(a)===(index===cycle%2)):(cycle+pairIndex+index)%2===0;
        const [homeTeamUid,awayTeamUid]=aHosts?[a,b]:[b,a];
        return {gameId:`round-robin-${round}-${index+1}`,homeTeamUid,awayTeamUid};
      });
      rounds.push({round,date:iso(day),week:iso(week),games});
    }
  }
  return rounds;
}

export function careerRoundRobin(career){
  const qualification=regularQualification(career);
  if(qualification.status!=='qualified')return null;
  const season=career.universe.seasonLabel,teams=qualification.qualified;
  const afterDate=qualification.fixtures.at(-1)?.date??career.universe.rosterCalendar.at(-1).date;
  const schedule=roundRobinSchedule(teams,season,afterDate);
  const stage=career.universe.roundRobin?.[season];
  const results=new Map((stage?.games??[]).map(result=>[result.match.matchId,result]));
  const rows=new Map(teams.map(teamUid=>[teamUid,{teamUid,wins:0,losses:0,pct:null}]));
  for(const {match} of results.values()){
    for(const side of ['home','away']){
      const row=rows.get(match.teams[side].teamUid);
      if(match.winner===side)row.wins++;
      else row.losses++;
      row.pct=row.wins/(row.wins+row.losses);
    }
  }
  const standings=[...rows.values()].sort((a,b)=>(b.pct??-1)-(a.pct??-1)||b.wins-a.wins||teams.indexOf(a.teamUid)-teams.indexOf(b.teamUid));
  return {season,teams,schedule,results,standings,started:!!stage,complete:results.size===schedule.length*2};
}

export function roundRobinFixture(stage,date,gameId){
  const day=stage?.schedule.find(item=>item.date===date);
  const game=day?.games.find(item=>item.gameId===gameId);
  return game?{...game,date,round:day.round,week:day.week}:null;
}

function saveStage(career,stage){
  const {universe}=career;
  return {...career,universe:{...universe,
    roundRobin:{...universe.roundRobin,[universe.seasonLabel]:stage}}};
}

export function startRoundRobin(career){
  const view=careerRoundRobin(career);
  if(!view||view.started)throw Error('Se requieren cuatro clasificados de una serie regular cerrada.');
  return saveStage(career,{model,games:[]});
}

export function playRoundRobinDay(career,date,reviewByUid,playedGame){
  const stage=careerRoundRobin(career);
  const day=stage?.schedule[stage.results.size/2];
  if(!stage?.started||!day||day.date!==date)
    throw Error('Selecciona la próxima jornada pendiente del Round Robin.');
  if(!stage.results.size&&!reentryPicks(career).length)
    throw Error('Completa el Draft de Reingreso antes de jugar la primera jornada.');
  const fixtures=day.games.map(game=>({...game,date,round:day.round,week:day.week}));
  if(playedGame&&!fixtures.some(game=>careerMatchId(game)===playedGame.match?.matchId))
    throw Error('El resultado no corresponde a esta jornada del Round Robin.');
  let next=career;
  for(const fixture of fixtures){
    const played=simulatePostRegularGame(next,fixture,reviewByUid,
      careerMatchId(fixture)===playedGame?.match?.matchId?playedGame:undefined);
    next=saveStage(next,{model,games:[...next.universe.roundRobin[stage.season].games,played]});
  }
  return next;
}

export function roundRobinIssues(career){
  const stages=career.universe?.roundRobin;
  if(stages===undefined)return [];
  const invalid={code:'ROUND_ROBIN',message:'Calendario o resultados inválidos del Round Robin.'};
  if(!stages||typeof stages!=='object'||Array.isArray(stages))return [invalid];
  const issues=[];
  for(const [season,stage] of Object.entries(stages)){
    try{
      const viewed=careerForCalendarSeason(career,season);
      if(viewed.universe.seasonLabel!==season||stage.model!==model||!Array.isArray(stage.games)||stage.games.length%2)
        throw Error();
      const view=careerRoundRobin(viewed);
      const fixtures=view.schedule.flatMap(({date,games})=>games.map(game=>({...game,date})));
      if(stage.games.length>fixtures.length||stage.games.some((game,index)=>game.season!==season||game.date!==fixtures[index].date
        ||game.match.matchId!==careerMatchId(fixtures[index])))throw Error();
      if(careerGameIssues({...viewed,universe:{...viewed.universe,games:stage.games,rosterCalendar:view.schedule}}).length)
        throw Error();
    }catch{
      issues.push(invalid);
    }
  }
  return issues;
}
