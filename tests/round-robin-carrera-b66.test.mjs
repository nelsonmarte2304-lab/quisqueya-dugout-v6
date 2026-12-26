import {renderCareerDashboard} from '../js/ui/career-dashboard-screen.js';
import {careerDashboard} from '../js/league/career-dashboard.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {careerMatchId,careerStandings,createPostRegularGameSession} from '../js/league/career-games.js';
import {closeRegularSeason} from '../js/league/regular-qualification.js';
import {careerRoundRobin,playRoundRobinDay,roundRobinIssues,roundRobinSchedule,startRoundRobin} from '../js/league/round-robin.js';
import {stadiumForGame} from '../js/league/stadiums.js';
import {advanceCalendarSeason,careerForCalendarSeason} from '../js/league/calendar-seasons.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {battingLineupForDate,editBattingLineup} from '../js/league/batting-lineups.js';
import {editDatedRoster,rosterPlanningIssues} from '../js/league/roster-planning.js';
import {editStartingPitcher} from '../js/league/starting-rotation.js';
import {recordedGamePitches} from '../js/league/pitching-workload.js';
import {makeReentryPick,reentryDraftIssues,reentryDraftView,simulateReentryTurns,startReentryDraft} from '../js/league/reentry-draft.js';
import {closeRoundRobin,playRoundRobinTiebreak,roundRobinClosureIssues,roundRobinQualification} from '../js/league/round-robin-qualification.js';
import {careerFinalSeries,finalSeriesIssues,playFinalGame,startFinalSeries} from '../js/league/final-series.js';
import {finalImportDraftIssues,finalImportDraftView,makeFinalImportPick,simulateFinalImportTurns,startFinalImportDraft} from '../js/league/final-import-draft.js';
import {teamForRosterDate} from '../js/league/reentry-membership.js';
import {careerChampionshipHistory} from '../js/league/career-championships.js';
import {renderCareerStats} from '../js/ui/career-stats-screen.js';
import {careerSeasonStats} from '../js/league/career-season-stats.js';
import {renderFinalSeries} from '../js/ui/final-series-screen.js';
import {renderCareerGame} from '../js/ui/career-game-screen.js';

const read=path=>JSON.parse(readFileSync(new URL('../data/'+path,import.meta.url)));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const review=new Map(read('revision_roster_b35.json').jugadores.map(r=>[r.id,r]));
const fresh=()=>createCareer({managerName:'Round Robin B6.6',teamId:'licey',catalog,decisions});
const uidList=catalog.teams.map(team=>team.teamUid);

function closedCareer(){
  const career=fresh();
  for(const {date,games} of career.universe.rosterCalendar){
    for(const game of games){
      const {homeTeamUid,awayTeamUid}=game;
      const winner=uidList.indexOf(homeTeamUid)<uidList.indexOf(awayTeamUid)?'home':'away';
      const score=winner==='home'?{home:2,away:1}:{home:1,away:2};
      career.universe.games.push({date,season:career.universe.seasonLabel,match:{
        matchId:careerMatchId({...game,date}),score,winner,events:[],
        teams:{home:career.teams[homeTeamUid],away:career.teams[awayTeamUid]}
      }});
    }
  }
  return closeRegularSeason(career);
}

function draftedCareer(career){
  let state=startReentryDraft(career,review);
  while(!reentryDraftView(state).complete){
    const view=reentryDraftView(state);
    if(view.turn!==state.manager.currentTeamUid){state=simulateReentryTurns(state);continue;}
    const pitcher=view.choices.find(item=>item.condition==='Nativo'&&state.players[item.playerUid].listedPosition==='P');
    state=makeReentryPick(state,(pitcher??view.choices[0]).playerUid);
  }
  return state;
}

test('B6.6 el todos contra todos reparte seis partidos por rival con localías equilibradas',()=>{
  const teams=['team_licey','team_escogido','team_toros','team_aguilas'];
  const days=roundRobinSchedule(teams,'2026–27','2026-12-21');
  assert.equal(days.length,18);
  const orderedPairs=new Map();
  for(const day of days){
    assert.equal(day.games.length,2);
    assert.equal(new Set(day.games.flatMap(game=>[game.homeTeamUid,game.awayTeamUid])).size,4);
    assert.equal(new Set(day.games.map(game=>stadiumForGame(game).id)).size,2);
    for(const {homeTeamUid,awayTeamUid} of day.games){
      const key=homeTeamUid+':'+awayTeamUid;
      orderedPairs.set(key,(orderedPairs.get(key)??0)+1);
    }
  }
  assert.equal(orderedPairs.size,12);
  assert.ok([...orderedPairs.values()].every(n=>n===3));
  const next=roundRobinSchedule(teams,'2027–28','2027-12-21');
  const order=rounds=>rounds.map(day=>day.games.map(game=>game.homeTeamUid+':'+game.awayTeamUid));
  assert.notDeepEqual(order(days),order(next));
});

test('B6.6 simula una jornada por vez, separa la clasificación y conserva el archivo',()=>{
  assert.throws(()=>startRoundRobin(fresh()),/cuatro clasificados/);
  const closed=closedCareer(),started=startRoundRobin(draftedCareer(closed));
  const view=careerRoundRobin(started);
  const [day,nextDay]=view.schedule;
  assert.throws(()=>playRoundRobinDay(started,nextDay.date),/próxima jornada/);
  const played=playRoundRobinDay(started,day.date);
  assert.equal(careerRoundRobin(played).results.size,2);
  assert.equal(careerDashboard(played).phase.game.date,nextDay.date);
  assert.equal(careerDashboard(played).standingsLabel,'Round Robin');
  assert.ok(careerRoundRobin(played).standings.every(row=>row.wins+row.losses===1));
  assert.deepEqual(careerStandings(played),careerStandings(closed));
  const copy=JSON.parse(JSON.stringify(played));
  assert.deepEqual(roundRobinIssues(copy),[]);
  copy.universe.roundRobin[view.season].games.pop();
  assert.equal(roundRobinIssues(copy).length,1);
  const advanced=advanceCalendarSeason(played,catalog.teams);
  assert.equal(careerRoundRobin(advanced),null);
  assert.equal(careerRoundRobin(careerForCalendarSeason(advanced,view.season)).results.size,2);
  assert.deepEqual(roundRobinIssues(advanced),[]);
});

test('B6.6.1 usa solo el roster diario elegido en la semifinal y conserva las propuestas al archivar',()=>{
  const state=startRoundRobin(draftedCareer(closedCareer())),uid=state.manager.currentTeamUid;
  const [day]=careerRoundRobin(state).schedule,{date}=day;
  let career=completeCareerRosters(state,{date}).career;
  career=editBattingLineup(career,date,{type:'fill'});
  const team=career.teams[uid];
  const daily=team.rosterPlan.daily[date],bats=battingLineupForDate(team,date).map(p=>p.playerUid);
  const starter=daily.find(playerUid=>career.players[playerUid].listedPosition==='P');
  career=editStartingPitcher(career,date,starter);
  const chosen=new Set([...bats,starter]);
  for(const playerUid of daily.filter(playerUid=>!chosen.has(playerUid))){
    career=editDatedRoster(career,[],date,{list:'daily',playerUid,included:false});
  }
  assert.equal(career.universe.rosterCalendar.length,50);
  assert.equal(Object.hasOwn(career.teams[uid].rosterPlan.weekly,'round-robin:'+day.week),false);
  assert.ok(Object.hasOwn(career.teams[uid].rosterPlan.daily,date));
  assert.deepEqual(rosterPlanningIssues(career,catalog),[]);
  const played=playRoundRobinDay(career,date);
  const result=[...careerRoundRobin(played).results.values()].find(({match})=>Object.values(match.teams).some(t=>t.teamUid===uid));
  const used=Object.values(result.match.teams).find(t=>t.teamUid===uid);
  assert.equal(used.pitcherUid,starter);
  assert.deepEqual(used.pitchingStaff.map(p=>p.playerUid),[starter]);
  assert.deepEqual(used.lineup.map(p=>p.playerUid),bats);
  assert.ok(recordedGamePitches(played,date)[starter]>0);
  assert.deepEqual(rosterPlanningIssues(advanceCalendarSeason(played,catalog.teams),catalog),[]);
});

test('B14.2 registra el juego dirigido y simula el otro partido del Round Robin',()=>{
  const career=startRoundRobin(draftedCareer(closedCareer()));
  const {date,round,week,games}=careerRoundRobin(career).schedule[0];
  const teamUid=career.manager.currentTeamUid;
  const game=games.find(item=>[item.homeTeamUid,item.awayTeamUid].includes(teamUid));
  const session=createPostRegularGameSession(career,{...game,date,round,week},review);
  session.advance('play',{approach:'PATIENT',target:'CHASE'});
  const result=session.advance('finish');
  const played=playRoundRobinDay(career,date,review,result);
  assert.equal(careerRoundRobin(played).results.get(result.match.matchId),result);
  assert.equal(careerRoundRobin(played).results.size,2);
  assert.deepEqual(roundRobinIssues(played),[]);
});

test('B6.7 completa seis rondas con cupos y los refuerzos juegan únicamente con el club de destino en la semifinal',()=>{
  const closed=closedCareer(),uid=closed.manager.currentTeamUid;
  const undrafted=startRoundRobin(closed),date=careerRoundRobin(undrafted).schedule[0].date;
  assert.throws(()=>playRoundRobinDay(undrafted,date),/Draft de Reingreso/);
  assert.equal(careerDashboard(undrafted).phase.target,'reentry-title');
  const career=startRoundRobin(draftedCareer(closed));
  const view=reentryDraftView(career);
  assert.equal(view.picks.length,24);
  assert.equal(new Set(view.picks.map(pick=>pick.playerUid)).size,24);
  assert.deepEqual(view.picks.filter((_,index)=>index%4===0).map(p=>p.teamUid),
    [view.teams[0],view.teams[1],view.teams[2],view.teams[3],view.teams[0],view.teams[1]]);
  assert.ok(view.progress.every(row=>row.natives>=3&&row.imports<=3));
  assert.deepEqual(career.teams,closed.teams);
  const picked=view.picks.find(p=>p.teamUid===uid&&career.players[p.playerUid].listedPosition==='P');
  const first=career.universe.rosterCalendar[0].date;
  assert.throws(()=>editDatedRoster(career,[],first,{list:'weekly',playerUid:picked.playerUid,included:true}),/franquicia/);
  let prepared=editDatedRoster(career,[],date,{list:'daily',playerUid:picked.playerUid,included:true});
  prepared=completeCareerRosters(prepared,{date,reviewByUid:review}).career;
  prepared=editStartingPitcher(prepared,date,picked.playerUid);
  prepared=editBattingLineup(prepared,date,{type:'fill'});
  const result=playRoundRobinDay(prepared,date,review);
  const match=[...careerRoundRobin(result).results.values()].find(game=>
    Object.values(game.match.teams).some(team=>team.teamUid===uid)).match;
  assert.equal(Object.values(match.teams).find(team=>team.teamUid===uid).pitcherUid,picked.playerUid);
  assert.deepEqual(rosterPlanningIssues(result,catalog),[]);
  assert.deepEqual(reentryDraftIssues(JSON.parse(JSON.stringify(result))),[]);
  const advanced=advanceCalendarSeason(result,catalog.teams);
  assert.deepEqual(rosterPlanningIssues(advanced,catalog),[]);
  assert.deepEqual(reentryDraftIssues(advanced),[]);
  assert.equal(reentryDraftView(advanced),null);
});

function finishedRoundRobin(ranks){
  const career=startRoundRobin(draftedCareer(closedCareer()));
  const stage=careerRoundRobin(career);
  const games=career.universe.roundRobin[stage.season].games;
  const rank=uid=>ranks.findIndex(group=>group.includes(stage.teams.indexOf(uid)));
  for(const {date,games:fixtures} of stage.schedule)for(const fixture of fixtures){
    const {homeTeamUid,awayTeamUid}=fixture;
    const winner=rank(homeTeamUid)<=rank(awayTeamUid)?'home':'away';
    const score=winner==='home'?{home:7-stage.teams.indexOf(homeTeamUid),away:1}:{home:1,away:7-stage.teams.indexOf(awayTeamUid)};
    games.push({date,season:stage.season,match:{winner,score,events:[],
      matchId:careerMatchId({...fixture,date}),teams:{home:career.teams[homeTeamUid],away:career.teams[awayTeamUid]}}});
  }
  return career;
}

test('B6.8 cierra las 18 jornadas y ordena a los dos líderes empatados mediante serie particular o GRA',()=>{
  const partial=startRoundRobin(closedCareer());
  assert.throws(()=>closeRoundRobin(partial),/18 jornadas/);
  const career=finishedRoundRobin([[0,1],[2],[3]]);
  const closed=closeRoundRobin(career),view=roundRobinQualification(closed);
  assert.equal(view.status,'qualified');
  assert.deepEqual(view.finalists,careerRoundRobin(career).teams.slice(0,2));
  assert.equal(view.fixtures.length,0);
  assert.deepEqual(roundRobinClosureIssues(closed),[]);

  const stage=careerRoundRobin(career),[first,second,...others]=stage.teams;
  const matches=[...stage.results.values()].map(game=>game.match);
  function flipWin(winnerUid,loserUid){
    const match=matches.find(game=>game.teams[game.winner].teamUid===winnerUid
      &&Object.values(game.teams).some(team=>team.teamUid===loserUid));
    match.winner=match.winner==='home'?'away':'home';
    match.score=match.winner==='home'?{home:2,away:1}:{home:1,away:2};
  }
  flipWin(first,second);
  for(const other of others)flipWin(second,other);
  assert.deepEqual(roundRobinQualification(closeRoundRobin(career)).finalists,[second,first]);
});

test('B6.8 un juego extra define el segundo boleto y conserva la tabla de los 36 partidos',()=>{
  const career=finishedRoundRobin([[0],[1,2],[3]]);
  const closed=closeRoundRobin(career),before=roundRobinQualification(closed);
  assert.equal(before.status,'tiebreak');
  assert.equal(before.fixtures.length,1);
  assert.equal(before.next.homeTeamUid,careerRoundRobin(career).teams[1]);
  const final=playRoundRobinTiebreak(closed,review),view=roundRobinQualification(final);
  assert.equal(view.status,'qualified');
  const [{match}]=view.games;
  assert.equal(view.finalists[1],match.teams[match.winner].teamUid);
  assert.deepEqual(careerRoundRobin(final).standings,careerRoundRobin(career).standings);
  assert.deepEqual(roundRobinClosureIssues(JSON.parse(JSON.stringify(final))),[]);
  assert.deepEqual(roundRobinClosureIssues(advanceCalendarSeason(final,catalog.teams)),[]);
});

test('B6.8 hace dos juegos en el triple empate por segundo puesto y dos llaves en el cuádruple',()=>{
  for(const ranks of [[[0],[1,2,3]],[[0,1,2,3]]]){
    const closed=closeRoundRobin(finishedRoundRobin(ranks));
    const initial=roundRobinQualification(closed);
    assert.equal(initial.status,'tiebreak');
    const session=createPostRegularGameSession(closed,initial.next);
    session.advance('play');
    const played=session.advance('finish');
    const first=playRoundRobinTiebreak(closed,undefined,played),middle=roundRobinQualification(first);
    assert.equal(middle.games[0],played);
    assert.equal(middle.fixtures.length,2);
    const final=playRoundRobinTiebreak(first),view=roundRobinQualification(final);
    assert.equal(view.finalists.length,2);
    assert.equal(new Set(view.finalists).size,2);
    assert.deepEqual(roundRobinClosureIssues(final),[]);
  }
});

test('B6.8 concede un pase directo en un triple empate por el primer puesto y disputa el otro',()=>{
  const career=finishedRoundRobin([[0,1,2],[3]]);
  const closed=closeRoundRobin(career),before=roundRobinQualification(closed);
  assert.deepEqual(before.finalists,[careerRoundRobin(career).teams[0]]);
  assert.equal(before.fixtures.length,1);
  const final=playRoundRobinTiebreak(closed),view=roundRobinQualification(final);
  assert.equal(view.status,'qualified');
  assert.equal(view.finalists[0],before.finalists[0]);
  assert.deepEqual(roundRobinClosureIssues(final),[]);
});

function completeFinalDraft(career){
  let current=startFinalImportDraft(career,review);
  while(!finalImportDraftView(current).complete){
    const view=finalImportDraftView(current);
    current=view.turn===current.manager.currentTeamUid?makeFinalImportPick(current,null):simulateFinalImportTurns(current);
  }
  return current;
}

test('B6.9 requiere el cierre, conserva la localía y abre la final después del último desempate',()=>{
  const pre=finishedRoundRobin([[0],[1,2],[3]]);
  assert.throws(()=>startFinalSeries(pre),/dos finalistas/);
  const tiebreak=closeRoundRobin(pre);
  assert.equal(careerFinalSeries(tiebreak),null);
  const qualified=playRoundRobinTiebreak(tiebreak,review);
  const initial=careerFinalSeries(qualified);
  const [first,second]=roundRobinQualification(qualified).finalists;
  assert.deepEqual(initial.finalists,[first,second]);
  assert.equal(initial.started,false);
  assert.deepEqual(finalSeriesIssues(qualified),[]);
  const opened=startFinalSeries(completeFinalDraft(qualified)),view=careerFinalSeries(opened);
  assert.throws(()=>startFinalSeries(opened),/una vez/);
  assert.equal(view.fixtures.length,7);
  const last=roundRobinQualification(qualified).fixtures.at(-1).date;
  assert.ok(Date.parse(view.next.date)-Date.parse(last)>=2*86400000);
  assert.equal(new Set(view.fixtures.map(game=>game.date)).size,7);
  for(const [index,game] of view.fixtures.entries()){
    assert.equal(game.homeTeamUid,index%2?second:first);
    assert.equal(game.awayTeamUid,index%2?first:second);
    assert.ok(stadiumForGame(game)?.name);
    const day=new Date(game.date).getUTCDay();
    if([1,4].includes(day))assert.ok(['01-01','01-21','01-25','01-26'].includes(game.date.slice(5)));
  }
  assert.deepEqual(finalSeriesIssues(opened),[]);
});

test('B6.9 utiliza el roster diario, registra el pitcheo y conserva al campeón en el archivo',()=>{
  let career=startFinalSeries(completeFinalDraft(closeRoundRobin(finishedRoundRobin([[0],[1],[2],[3]]))));
  const {next,finalists}=careerFinalSeries(career);
  const teamUid=career.manager.currentTeamUid;
  assert.ok(finalists.includes(teamUid));
  const {career:planned}=completeCareerRosters(career,{date:next.date,reviewByUid:review});
  const daily=planned.teams[teamUid].rosterPlan.daily[next.date];
  const cut=daily.find(uid=>planned.players[uid].listedPosition==='P');
  const edited=editDatedRoster(planned,planned.universe.rosterCalendar,next.date,{list:'daily',playerUid:cut,included:false});
  assert.throws(()=>playFinalGame(edited,'serie-final-2',review),/próximo juego/);
  const session=createPostRegularGameSession(edited,next,review);
  session.advance('half',{approach:'PATIENT',target:'CHASE'});
  const result=session.advance('finish');
  career=playFinalGame(edited,next.gameId,review,result);
  assert.equal(careerFinalSeries(career).games[0],result);
  const {match}=careerFinalSeries(career).games[0];
  const side=match.teams.home.teamUid===teamUid?'home':'away';
  const used=[match.teams[side].pitcherUid,...match.teams[side].lineup.map(player=>player.playerUid),
    ...match.events.filter(event=>event.type==='PITCHER_CHANGED'&&event.side===side).map(event=>event.newPitcherUid)];
  assert.ok(used.every(uid=>daily.includes(uid)&&uid!==cut));
  assert.ok(Object.keys(recordedGamePitches(career,next.date)).length>=2);
  assert.deepEqual(rosterPlanningIssues(career,catalog),[]);
  const standings=careerRoundRobin(career).standings;
  assert.deepEqual(careerChampionshipHistory(career),{championships:[],titles:[]});
  assert.equal(careerSeasonStats(career,career.universe.seasonLabel,'','final').games,1);
  while(careerFinalSeries(career).next)career=playFinalGame(career,careerFinalSeries(career).next.gameId,review);
  const final=careerFinalSeries(career);
  assert.equal(final.wins[final.champion],4);
  assert.equal(careerDashboard(career).phase.champion,final.champion);
  assert.equal(careerDashboard(career).preparation,null);
  const html=renderFinalSeries(career,String,{archived:false,canSave:true});
  assert.ok(html.includes('Campeón · '+career.teams[final.champion].name));
  assert.doesNotMatch(html,/data-act="final-series-play"/);
  if(final.games.length<7)assert.match(html,/No fue necesario/);
  const box=renderCareerGame({fixture:final.fixtures[0],result:final.games[0]},String);
  assert.match(box,/Box Score/);
  assert.match(box,/Serie Final · Juego 1/);
  assert.match(box,/Pos\./);
  assert.ok(final.games.length>=4&&final.games.length<=7);
  assert.throws(()=>playFinalGame(career,'serie-final-7',review),/próximo juego/);
  assert.deepEqual(careerRoundRobin(career).standings,standings);
  assert.deepEqual(finalSeriesIssues(JSON.parse(JSON.stringify(career))),[]);
  const advanced=advanceCalendarSeason(career,catalog.teams);
  assert.equal(careerFinalSeries(advanced),null);
  assert.equal(careerFinalSeries(careerForCalendarSeason(advanced,career.universe.seasonLabel)).champion,final.champion);
  const season=career.universe.seasonLabel;
  const runnerUp=final.finalists.find(uid=>uid!==final.champion);
  const expectedHistory={championships:[{season,champion:final.champion,runnerUp,
    championWins:4,runnerUpWins:final.wins[runnerUp]}],titles:[[final.champion,1]]};
  assert.deepEqual(careerChampionshipHistory(career),expectedHistory);
  const restored=JSON.parse(JSON.stringify(advanced));
  assert.deepEqual(careerChampionshipHistory(restored),expectedHistory);
  const archivedStats=careerSeasonStats(restored,season,'','final');
  assert.equal(archivedStats.games,final.games.length);
  assert.equal(archivedStats.pitching.reduce((total,row)=>total+row.GS,0),final.games.length*2);
  const report=renderCareerStats(restored,archivedStats,
    {season,phase:'final',team:'',kind:'pitching',sort:'',query:''},String,expectedHistory);
  assert.match(report,/Historial de campeones/);
  assert.match(report,/Ver estadísticas de la final/);
  assert.match(report,/<option value="final" selected>Serie Final<\/option>/);
  assert.deepEqual(finalSeriesIssues(advanced),[]);
  assert.deepEqual(rosterPlanningIssues(advanced,catalog),[]);
  const broken=structuredClone(career);
  broken.universe.finalSeries[career.universe.seasonLabel].games.reverse();
  assert.equal(finalSeriesIssues(broken)[0]?.code,'FINAL_SERIES');
});

test('B6.9.2 guarda los turnos del draft y presta importados solo durante la Serie Final',()=>{
  const qualified=closeRoundRobin(finishedRoundRobin([[0],[1],[2],[3]]));
  const {finalists}=careerFinalSeries(qualified);
  const team=qualified.teams[finalists[0]];
  let career={...qualified,manager:{...qualified.manager,currentTeamUid:team.teamUid}};
  assert.throws(()=>startFinalSeries(career),/Draft de Importados/);
  career=startFinalImportDraft(career,review);
  const first=finalImportDraftView(career);
  assert.ok(first.choices.length>=4);
  const rejected=Object.values(career.players).find(player=>player.legacyRatings?.nationality==='Nativo');
  assert.throws(()=>makeFinalImportPick(career,rejected.playerUid),/disponible/);
  const choice=first.choices[0];
  career=makeFinalImportPick(career,choice.playerUid);
  assert.throws(()=>makeFinalImportPick(career,first.choices[1].playerUid),/turno/);
  career=simulateFinalImportTurns(career);
  assert.throws(()=>makeFinalImportPick(career,choice.playerUid),/disponible/);
  career=makeFinalImportPick(career,null);
  career=simulateFinalImportTurns(career);
  assert.deepEqual(finalImportDraftView(career).turns.map(turn=>turn.teamUid),[...finalists,...finalists]);
  assert.equal(finalImportDraftView(career).complete,true);
  const roundRobin={gameId:'round-robin-1'},final={gameId:'serie-final-1'};
  assert.ok(!teamForRosterDate(career,team,roundRobin).candidatePlayerUids.includes(choice.playerUid));
  assert.ok(teamForRosterDate(career,team,final).candidatePlayerUids.includes(choice.playerUid));
  assert.ok(!teamForRosterDate(career,career.teams[choice.sourceTeamUid],final).candidatePlayerUids.includes(choice.playerUid));
  assert.equal(career.teams[team.teamUid],team);
  const season=career.universe.seasonLabel;
  const next=JSON.parse(JSON.stringify(startFinalSeries(career)));
  assert.deepEqual(finalImportDraftIssues(next),[]);
  const {date}=careerFinalSeries(next).next;
  const planned=completeCareerRosters(next,{date,reviewByUid:review}).career;
  assert.ok(planned.teams[team.teamUid].rosterPlan.daily[date].includes(choice.playerUid));
  const played=playFinalGame(planned,'serie-final-1',review);
  assert.deepEqual(finalSeriesIssues(JSON.parse(JSON.stringify(played))),[]);
  const old=structuredClone(played);
  delete old.universe.finalImportDrafts;
  old.universe.finalSeries[season].model='B69_FINAL_SERIES_v1';
  assert.equal(finalImportDraftView(old).legacy,true);
  assert.equal(careerFinalSeries(old).next.round,2);
  assert.deepEqual(finalImportDraftIssues(advanceCalendarSeason(next,catalog.teams)),[]);
  next.universe.finalImportDrafts[season].turns[2].playerUid=choice.playerUid;
  assert.equal(finalImportDraftIssues(next)[0]?.code,'FINAL_IMPORT_DRAFT');
});

test('B8.2 el Centro de mando identifica al eliminado y conserva el acceso al calendario de la liga',()=>{
  const closed=closedCareer();
  const stage=careerRoundRobin(closed);
  const uid=uidList.find(teamUid=>!stage.teams.includes(teamUid));
  const viewer={...closed,manager:{...closed.manager,currentTeamUid:uid}};
  const view=careerDashboard(viewer,review);
  assert.equal(view.teamOutcome,'regular-eliminated');
  assert.equal(view.phase.target,'round-robin-title');
  assert.equal(view.preparation,null);
  assert.match(renderCareerDashboard(view,viewer.teams,String),/Tu equipo quedó eliminado en la serie regular/);

  const semifinal=finishedRoundRobin([[0],[1],[2],[3]]);
  const final=closeRoundRobin(semifinal);
  const qualified=careerRoundRobin(final).teams;
  const finalists=roundRobinQualification(final).finalists;
  const semifinalist=qualified.find(teamUid=>!finalists.includes(teamUid));
  const semifinalViewer={...final,manager:{...final.manager,currentTeamUid:semifinalist}};
  const semifinalView=careerDashboard(semifinalViewer,review);
  assert.equal(semifinalView.teamOutcome,'round-robin-eliminated');
  assert.equal(semifinalView.preparation,null);
  assert.match(renderCareerDashboard(semifinalView,semifinalViewer.teams,String),/Tu equipo quedó eliminado en el Round Robin/);
});
