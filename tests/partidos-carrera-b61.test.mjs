import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {advanceCalendarSeason} from '../js/league/calendar-seasons.js';
import {careerFixture,careerResult,careerStandings,prepareCareerGame,playCareerGame} from '../js/league/career-games.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
import {validateState} from '../js/storage/validation.js';

const read=path=>JSON.parse(readFileSync(new URL('../data/'+path,import.meta.url)));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const initial=createCareer({managerName:'Prueba B6.1',teamId:'licey',catalog,decisions});
const date=initial.universe.rosterCalendar[0].date;
const played=playCareerGame(initial,date);
const result=careerResult(played,date);

test('B6.1 prepara ambos equipos sin modificar los planes ni tocar T-061',()=>{
  const {clubs}=prepareCareerGame(initial,date);
  for(const side of ['away','home']){
    assert.equal(clubs[side].lineup.length,9);
    assert.equal(new Set(clubs[side].lineup.map(p=>p.position)).size,9);
    assert.equal(initial.players[clubs[side].pitcherUid].listedPosition,'P');
  }
  assert.deepEqual(played.teams,initial.teams);
  assert.equal(result.match.scouting,undefined);
  assert.equal(initial.universe.games.length,0);
});

test('B6.1 conserva resultado, Box Score y clasificación tras exportar a JSON y avanzar temporada',()=>{
  const restored=JSON.parse(JSON.stringify(played));
  assert.equal(validateState(restored,{catalog,decisions}).ok,true);
  const box=buildBoxScore(careerResult(restored,date).match);
  assert.equal(box.complete,true);
  assert.deepEqual(box.score,result.match.score);
  assert.equal(box.battingTotals.away.R,box.score.away);
  assert.equal(careerStandings(restored).reduce((sum,row)=>sum+row.wins,0),1);
  assert.equal(careerStandings(restored).reduce((sum,row)=>sum+row.losses,0),1);
  const advanced=advanceCalendarSeason(restored,catalog.teams);
  assert.equal(validateState(advanced,{catalog,decisions}).ok,true);
  assert.deepEqual(careerResult(advanced,date,result.season),result);
  assert.ok(careerStandings(advanced).every(row=>row.pct===null));
});

test('B6.1 rechaza partidos fuera del calendario, duplicados y resultados alterados',()=>{
  assert.equal(careerFixture(initial,'2026-10-22'),null);
  assert.throws(()=>playCareerGame(initial,'2026-10-22'),/calendario actual/);
  assert.throws(()=>playCareerGame(played,date),/ya tiene un resultado/);
  const wrong=structuredClone(played);
  wrong.universe.games[0].match.score.home++;
  assert.equal(validateState(wrong,{catalog,decisions}).ok,false);
  const duplicate={...played,universe:{...played.universe,games:[result,result]}};
  assert.equal(validateState(duplicate,{catalog,decisions}).ok,false);
});
