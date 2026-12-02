import {RULES} from '../core/rules.js';
import {careerGameIssues,careerMatchId,careerSeasonResults,simulatePostRegularGame} from './career-games.js';
import {careerForCalendarSeason} from './calendar-seasons.js';
import {stadiumForGame} from './stadiums.js';

const oneDay=86400000;
export const dayAfter=(date,days=1)=>new Date(Date.parse(date)+days*oneDay).toISOString().slice(0,10);
export const winner=match=>match.teams[match.winner].teamUid;
const loser=match=>match.teams[match.winner==='home'?'away':'home'].teamUid;
const model='B65_REGULAR_CLOSURE_v1';

export function teamTable(matches,teamUids){
  const rows=new Map(teamUids.map(uid=>[uid,{wins:0,runs:0,allowed:0}]));
  for(const {match} of matches){
    const home=rows.get(match.teams.home.teamUid),away=rows.get(match.teams.away.teamUid);
    if(!home||!away)continue;
    rows.get(winner(match)).wins++;
    home.runs+=match.score.home;home.allowed+=match.score.away;
    away.runs+=match.score.away;away.allowed+=match.score.home;
  }
  return rows;
}

function compareGRA(a,b){
  // Comparación exacta sin redondeos. Con carreras anotadas y cero permitidas, el cociente supera al finito.
  if(a.allowed===0||b.allowed===0)return Number(b.allowed===0)-Number(a.allowed===0);
  return b.runs*a.allowed-a.runs*b.allowed;
}

function drawNumber(seed,uid){
  let hash=2166136261;
  for(const char of uid+seed)hash=Math.imul(hash^char.charCodeAt(0),16777619);
  return hash>>>0;
}

export function orderTeams(group,results,table,seed,generalFirst=false){
  const direct=teamTable(results,group);
  const choices=group.map(uid=>({uid,lot:drawNumber(seed,uid)}));
  choices.sort((a,b)=>(generalFirst?0:direct.get(b.uid).wins-direct.get(a.uid).wins)
    ||compareGRA(table.get(a.uid),table.get(b.uid))||a.lot-b.lot||a.uid.localeCompare(b.uid));
  return choices.map(item=>item.uid);
}

export function regularQualification(career){
  const season=career.universe.seasonLabel;
  const closure=career.universe.regularClosures?.[season];
  const calendar=career.universe.rosterCalendar??[];
  const saved=careerSeasonResults(career);
  const entries=calendar.flatMap(({date,games})=>games.map(game=>saved.get(careerMatchId({...game,date}))));
  const results=entries.filter(Boolean);
  const progress={played:results.length,total:entries.length};
  if(!entries.length||entries.length!==results.length)return {...progress,status:'incomplete'};
  const teams=Object.keys(career.teams);
  const table=teamTable(results,teams);
  const groups=Map.groupBy(teams,uid=>table.get(uid).wins);
  const ordered=[...groups.entries()].sort(([a],[b])=>b-a).map(([,group])=>group);
  const seed=season+results.map(result=>result.match.score.home+':'+result.match.score.away).join('/');
  const bound=RULES.roundRobinTeams;
  const qualified=[];
  const fixtures=[];
  let groupAtCut=[];
  for(const group of ordered){
    if(qualified.length===bound)break;
    if(qualified.length+group.length>bound){groupAtCut=group;break;}
    qualified.push(...orderTeams(group,results,table,seed));
  }
  const result={...progress,qualified,fixtures,groupAtCut,remaining:bound-qualified.length,closed:!!closure};
  if(!groupAtCut.length)return {...result,status:closure?'qualified':'ready'};
  const count=groupAtCut.length,places=result.remaining;
  const played=closure?.games??[];
  const seedOrder=orderTeams(groupAtCut,results,table,seed,count>=4);
  const firstDate=dayAfter(calendar.at(-1).date);
  function add(homeTeamUid,awayTeamUid,date){
    const home={homeTeamUid,awayTeamUid};
    // Si Licey y Escogido son locales, la segunda llave se juega al día siguiente.
    while(fixtures.some(item=>item.date===date&&stadiumForGame(item)?.id===stadiumForGame(home)?.id))date=dayAfter(date);
    const index=fixtures.length;
    const time=new Date(date+'T00:00:00Z').getUTCDay();
    const fixture={...home,date,week:dayAfter(date,-((time+6)%7)),round:calendar.length+index+1,
      gameId:'desempate-'+(index+1),forQualification:true};
    fixtures.push(fixture);
    return played[index]?.match??null;
  }
  function seriesHost(a,b,date){
    const [home,away]=orderTeams([a,b],results,table,seed);
    return add(home,away,date);
  }
  if(count===2){
    const game=seriesHost(...seedOrder,firstDate);
    if(game)qualified.push(winner(game));
  }else if(count===3&&places===1){
    const [bye,a,b]=seedOrder;
    const first=seriesHost(a,b,firstDate);
    if(first){
      const last=add(bye,winner(first),dayAfter(firstDate));
      if(last)qualified.push(winner(last));
    }
  }else if(count===3&&places===2){
    const beatsBoth=groupAtCut.find(uid=>groupAtCut.filter(other=>other!==uid).every(other=>{
      const pair=teamTable(results,[uid,other]);
      return pair.get(uid).wins>pair.get(other).wins;
    }));
    const direct=beatsBoth??orderTeams(groupAtCut,results,table,seed,true)[0];
    const [a,b]=seedOrder.filter(uid=>uid!==direct);
    qualified.push(direct);
    const game=seriesHost(a,b,firstDate);
    if(game)qualified.push(winner(game));
  }else if((count===4&&(places===2||places===3))||(count===5&&(places===3||places===4))
    ||(count===6&&places===4)){
    // Los clubes de mayor GRA que exceden las cuatro plazas de las llaves pasan directamente.
    const direct=count-4;
    qualified.push(...seedOrder.slice(0,direct));
    const candidates=seedOrder.slice(direct);
    const first=add(candidates[0],candidates[3],firstDate);
    const second=add(candidates[1],candidates[2],firstDate);
    const winners=[first,second].filter(Boolean).map(winner);
    qualified.push(...seedOrder.filter(uid=>winners.includes(uid)));
    if(first&&second&&qualified.length<bound){
      const last=seriesHost(loser(first),loser(second),dayAfter(fixtures.at(-1).date));
      if(last)qualified.push(winner(last));
    }
  }else{
    return {...result,status:'review'};
  }
  return {...result,remaining:bound-qualified.length,
    status:!closure?'ready':qualified.length===bound?'qualified':'tiebreak'};
}

function withClosure(career,closure){
  const {universe}=career;
  return {...career,universe:{...universe,
    regularClosures:{...universe.regularClosures,[universe.seasonLabel]:closure}}};
}

export function closeRegularSeason(career){
  if(regularQualification(career).status!=='ready')throw Error('Completa la serie regular antes de registrar el cierre.');
  return withClosure(career,{model,games:[]});
}

export function playRegularTiebreak(career,reviewByUid,played){
  const state=regularQualification(career);
  if(state.status!=='tiebreak')throw Error('Esta temporada no tiene un desempate listo para jugar.');
  const closure=career.universe.regularClosures[career.universe.seasonLabel];
  const result=simulatePostRegularGame(career,state.fixtures[closure.games.length],reviewByUid,played);
  return withClosure(career,{...closure,games:[...closure.games,result]});
}

export function regularClosureIssues(career){
  const closures=career.universe?.regularClosures;
  if(closures===undefined)return [];
  const invalid={code:'REGULAR_CLOSURE',message:'Cierre de serie regular o resultado de desempate inválido.'};
  if(!closures||typeof closures!=='object'||Array.isArray(closures))return [invalid];
  const issues=[];
  for(const [season,closure] of Object.entries(closures)){
    try{
      const viewed=careerForCalendarSeason(career,season);
      if(viewed.universe.seasonLabel!==season||closure.model!==model||!Array.isArray(closure.games)||closure.games.length>3)
        throw Error();
      const state=regularQualification(viewed);
      if(!['tiebreak','qualified'].includes(state.status)||closure.games.length>state.fixtures.length
        ||closure.games.some((game,index)=>game.season!==season||game.date!==state.fixtures[index].date
          ||game.match.matchId!==careerMatchId(state.fixtures[index])))throw Error();
      const calendar=state.fixtures.map(({date,week,round,...game})=>({date,week,round,games:[game]}));
      // El validador de partidos busca todos los cruces de una fecha en una sola jornada.
      const days=[...Map.groupBy(calendar,day=>day.date).values()].map(group=>
        ({...group[0],games:group.flatMap(day=>day.games)}));
      if(careerGameIssues({...viewed,universe:{...viewed.universe,games:closure.games,rosterCalendar:days}}).length)
        throw Error();
    }catch{
      issues.push(invalid);
    }
  }
  return issues;
}
