import {careerRoundRobin} from './round-robin.js';
import {careerForCalendarSeason} from './calendar-seasons.js';
import {careerGameIssues,careerMatchId,simulatePostRegularGame} from './career-games.js';
import {dayAfter,orderTeams,teamTable,winner} from './regular-qualification.js';
import {stadiumForGame} from './stadiums.js';

const model='B68_ROUND_ROBIN_CLOSURE_v1';
const savedClosure=career=>career.universe.roundRobinClosures?.[career.universe.seasonLabel];

export function roundRobinQualification(career){
  const stage=careerRoundRobin(career);
  if(!stage?.complete)return null;
  const closure=savedClosure(career),games=closure?.games??[];
  const results=[...stage.results.values()];
  const totals=teamTable(results,stage.teams);
  const groups=[...Map.groupBy(stage.standings,row=>row.wins).values()].map(group=>group.map(row=>row.teamUid));
  const seed=stage.season+results.map(result=>result.match.score.home+':'+result.match.score.away).join('/');
  const ranked=(teams,generalFirst=false)=>orderTeams(teams,results,totals,seed,generalFirst);
  const finalists=[],fixtures=[];
  const firstDate=dayAfter(stage.schedule.at(-1).date);
  function add(homeTeamUid,awayTeamUid,date){
    while(fixtures.some(game=>game.date===date&&stadiumForGame(game)?.id===stadiumForGame({homeTeamUid})?.id))
      date=dayAfter(date);
    const index=fixtures.length,weekday=new Date(date+'T00:00:00Z').getUTCDay();
    fixtures.push({gameId:'round-robin-desempate-'+(index+1),round:stage.schedule.length+index+1,
      homeTeamUid,awayTeamUid,date,week:dayAfter(date,-((weekday+6)%7)),stageLabel:'Desempate del Round Robin'});
    return games[index]?.match;
  }
  function single(a,b,date){
    const [home,away]=ranked([a,b]);
    const match=add(home,away,date);
    if(match)finalists.push(winner(match));
  }
  const leaders=groups[0],second=groups[1];
  if(leaders.length===4){
    const ranking=ranked(leaders),[a,b,c,d]=ranking;
    const first=add(a,d,firstDate),last=add(b,c,firstDate);
    const won=[first,last].filter(Boolean).map(winner);
    finalists.push(...ranking.filter(uid=>won.includes(uid)));
  }else if(leaders.length===3){
    const dominates=leaders.find(uid=>leaders.filter(other=>other!==uid).every(other=>{
      const pair=teamTable(results,[uid,other]);
      return pair.get(uid).wins>pair.get(other).wins;
    }));
    const direct=dominates??ranked(leaders,true)[0];
    const [a,b]=leaders.filter(uid=>uid!==direct);
    finalists.push(direct);
    single(a,b,firstDate);
  }else if(leaders.length===2){
    finalists.push(...ranked(leaders));
  }else{
    finalists.push(leaders[0]);
    if(second.length===1)finalists.push(second[0]);
    else if(second.length===2)single(...second,firstDate);
    else{
      const [bye,b,c]=ranked(second);
      const opening=ranked([b,c]);
      const match=add(...opening,firstDate);
      if(match){
        const final=add(bye,winner(match),dayAfter(firstDate));
        if(final)finalists.push(winner(final));
      }
    }
  }
  return {status:!closure?'ready':finalists.length===2?'qualified':'tiebreak',
    finalists,fixtures,games,next:fixtures[games.length]??null};
}

function withClosure(career,closure){
  const {universe}=career;
  return {...career,universe:{...universe,
    roundRobinClosures:{...universe.roundRobinClosures,[universe.seasonLabel]:closure}}};
}

export function closeRoundRobin(career){
  if(roundRobinQualification(career)?.status!=='ready')throw Error('Completa las 18 jornadas antes de cerrar el Round Robin.');
  return withClosure(career,{model,games:[]});
}

export function playRoundRobinTiebreak(career,reviewByUid,played){
  const view=roundRobinQualification(career);
  if(view?.status!=='tiebreak'||!view.next)throw Error('No hay un desempate pendiente del Round Robin.');
  const result=simulatePostRegularGame(career,view.next,reviewByUid,played);
  return withClosure(career,{model,games:[...view.games,result]});
}

function tiebreakCalendar(fixtures){
  return [...Map.groupBy(fixtures,fixture=>fixture.date).values()].map(group=>{
    const {date,week,round}=group[0];
    const games=group.map(({gameId,homeTeamUid,awayTeamUid})=>({gameId,homeTeamUid,awayTeamUid}));
    return {date,week,round,games};
  });
}

export function roundRobinTiebreakCalendar(career){
  if(!savedClosure(career))return [];
  return tiebreakCalendar(roundRobinQualification(career)?.fixtures??[]);
}

export function roundRobinClosureIssues(career){
  const closures=career.universe?.roundRobinClosures;
  const invalid={code:'ROUND_ROBIN_CLOSURE',message:'Cierre o desempate inválido del Round Robin.'};
  if(closures===undefined)return [];
  if(!closures||typeof closures!=='object'||Array.isArray(closures))return [invalid];
  const issues=[];
  for(const [season,closure] of Object.entries(closures)){
    try{
      const viewed=careerForCalendarSeason(career,season);
      if(viewed.universe.seasonLabel!==season||closure.model!==model||!Array.isArray(closure.games)||closure.games.length>2)
        throw Error();
      const view=roundRobinQualification(viewed);
      if(!view||closure.games.length>view.fixtures.length||closure.games.some((game,index)=>
        game.season!==season||game.date!==view.fixtures[index].date||game.match.matchId!==careerMatchId(view.fixtures[index])))throw Error();
      if(careerGameIssues({...viewed,universe:{...viewed.universe,games:closure.games,
        rosterCalendar:tiebreakCalendar(view.fixtures)}}).length)throw Error();
    }catch{issues.push(invalid);}
  }
  return issues;
}
