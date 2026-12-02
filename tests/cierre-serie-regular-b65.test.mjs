import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {careerMatchId,careerStandings,createPostRegularGameSession} from '../js/league/career-games.js';
import {careerSeasonStats} from '../js/league/career-season-stats.js';
import {advanceCalendarSeason} from '../js/league/calendar-seasons.js';
import {closeRegularSeason,playRegularTiebreak,regularClosureIssues,regularQualification} from '../js/league/regular-qualification.js';

const read=path=>JSON.parse(readFileSync(new URL('../data/'+path,import.meta.url)));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const career=()=>createCareer({managerName:'Cierre B6.5',teamId:'licey',catalog,decisions});

// Resultados de tabla deliberadamente sintéticos para cubrir combinaciones de empate.
function completed(groups){
  const state=career();
  const clubs=Object.keys(state.teams);
  const rank=clubs.map((_,i)=>groups.findIndex(group=>group.includes(i)));
  for(const day of state.universe.rosterCalendar){
    for(const game of day.games){
      const home=clubs.indexOf(game.homeTeamUid),away=clubs.indexOf(game.awayTeamUid);
      const winner=rank[home]<=rank[away]?'home':'away';
      const score=winner==='home'?{home:6-home,away:0}:{home:0,away:6-away};
      const match={winner,score,matchId:careerMatchId({...game,date:day.date}),events:[],
        teams:{home:state.teams[game.homeTeamUid],away:state.teams[game.awayTeamUid]}};
      state.universe.games.push({match,date:day.date,season:state.universe.seasonLabel});
    }
  }
  return state;
}

test('B6.5 exige todos los cruces y guarda los cuatro cupos sin inventar juegos extra',()=>{
  assert.throws(()=>closeRegularSeason(career()),/Completa la serie/);
  const state=completed([[0],[1],[2],[3],[4],[5]]);
  assert.equal(regularQualification(state).status,'ready');
  const closed=closeRegularSeason(state);
  const result=regularQualification(closed);
  assert.equal(result.status,'qualified');
  assert.deepEqual(result.qualified,Object.keys(state.teams).slice(0,4));
  assert.deepEqual(result.fixtures,[]);
  assert.equal(regularClosureIssues(closed).length,0);
  assert.throws(()=>closeRegularSeason(closed),/cierre/);
});

test('B6.5 juega el cuarto boleto en el terreno y conserva intactos los 150 partidos regulares',()=>{
  const state=completed([[0],[1],[2],[3,4],[5]]);
  const closed=closeRegularSeason(state), pending=regularQualification(closed);
  assert.equal(pending.status,'tiebreak');
  assert.equal(pending.qualified.length,3);
  assert.equal(pending.fixtures.length,1);
  const session=createPostRegularGameSession(closed,pending.fixtures[0]);
  session.advance('pitch');
  const played=session.advance('finish');
  const finished=playRegularTiebreak(closed,undefined,played);
  const [extra]=finished.universe.regularClosures[finished.universe.seasonLabel].games;
  assert.equal(extra,played);
  assert.equal(extra.match.status,'FINISHED');
  assert.equal(regularQualification(finished).qualified.at(-1),extra.match.teams[extra.match.winner].teamUid);
  assert.deepEqual(careerStandings(finished),careerStandings(state));
  assert.equal(regularClosureIssues(JSON.parse(JSON.stringify(finished))).length,0);
  assert.equal(regularClosureIssues(advanceCalendarSeason(finished,catalog.teams)).length,0);
  const altered=structuredClone(finished);
  altered.universe.regularClosures[altered.universe.seasonLabel].games[0].date='2026-10-20';
  assert.equal(regularClosureIssues(altered).length,1);
  assert.throws(()=>playRegularTiebreak(finished),/desempate listo/);
});

test('B6.5 deja un equipo libre en el triple empate por el cuarto puesto',()=>{
  const state=closeRegularSeason(completed([[0],[1],[2],[3,4,5]]));
  const before=regularQualification(state);
  const next=playRegularTiebreak(state);
  const result=regularQualification(next);
  assert.equal(result.qualified.length,3);
  assert.equal(result.fixtures.length,2);
  const {homeTeamUid,awayTeamUid}=before.fixtures[0];
  assert.ok(![homeTeamUid,awayTeamUid].includes(result.fixtures[1].homeTeamUid));
  assert.ok(result.fixtures[1].date>before.fixtures[0].date);
  const final=playRegularTiebreak(next);
  assert.equal(regularQualification(final).qualified.length,4);
  assert.equal(regularClosureIssues(final).length,0);
});

test('B6.5 resuelve los dos boletos de un empate cuádruple sin compartir sede el mismo día',()=>{
  const clubs=Object.keys(career().teams);
  const shared=['team_licey','team_escogido'].map(uid=>clubs.indexOf(uid));
  const others=[0,1,2,3,4,5].filter(index=>!shared.includes(index));
  const state=completed([[others[0]],[others[1]],[...shared,...others.slice(2)]]);
  for(const {match} of state.universe.games){
    if(shared.includes(clubs.indexOf(match.teams[match.winner].teamUid)))match.score[match.winner]=100;
  }
  const closed=closeRegularSeason(state);
  const [one,two]=regularQualification(closed).fixtures;
  assert.deepEqual(new Set([one.homeTeamUid,two.homeTeamUid]),new Set(['team_licey','team_escogido']));
  assert.notEqual(one.date,two.date);
  const final=playRegularTiebreak(playRegularTiebreak(closed));
  assert.equal(regularQualification(final).status,'qualified');
  assert.equal(regularClosureIssues(final).length,0);
});


test('B6.12 resuelve cinco por tres puestos y seis por cuatro con dos partidos de desempate',()=>{
  for(const groups of [[[0],[1,2,3,4,5]],[[0,1,2,3,4,5]]]){
    const state=completed(groups);
    assert.equal(regularQualification(state).status,'ready');
    const closed=closeRegularSeason(state);
    const pending=regularQualification(closed);
    assert.equal(pending.status,'tiebreak');
    assert.equal(pending.qualified.length,2);
    assert.equal(pending.fixtures.length,2);
    const played=[...pending.qualified,...pending.fixtures.flatMap(game=>[game.homeTeamUid,game.awayTeamUid])];
    assert.equal(new Set(played).size,6);
    const finished=playRegularTiebreak(playRegularTiebreak(closed));
    const after=regularQualification(finished);
    assert.equal(after.status,'qualified');
    assert.equal(new Set(after.qualified).size,4);
    assert.deepEqual(careerStandings(finished),careerStandings(state));
    assert.deepEqual(regularClosureIssues(JSON.parse(JSON.stringify(finished))),[]);
  }
  assert.equal(careerSeasonStats(career()).games,0);
});
