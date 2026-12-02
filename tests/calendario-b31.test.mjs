import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildRegularSchedule} from '../js/league/regular-schedule.js';
import {renderSchedule} from '../js/ui/schedule-screen.js';

const {teams}=JSON.parse(readFileSync(new URL('../data/catalogo_v6_base.json',import.meta.url),'utf8'));

test('B3.1 genera 50 jornadas, 150 juegos y localía equilibrada para todos los cruces',()=>{
  const schedule=buildRegularSchedule(teams);
  assert.equal(schedule.length,50);
  const ids=teams.map(team=>team.teamUid);
  const games=schedule.flatMap(({round,games},index)=>{
    assert.equal(round,index+1);
    assert.equal(games.length,3);
    assert.deepEqual(games.flatMap(game=>[game.homeTeamUid,game.awayTeamUid]).sort(),[...ids].sort());
    return games;
  });
  assert.equal(new Set(games.map(game=>game.gameId)).size,150);
  for(const home of ids)for(const away of ids){
    const sameMatch=games.filter(game=>game.homeTeamUid===home&&game.awayTeamUid===away);
    assert.equal(sameMatch.length,home===away?0:5);
  }
  assert.deepEqual(buildRegularSchedule(structuredClone(teams)),schedule);
});

test('B3.1 la pantalla filtra 50 juegos con 25 localías y 25 visitas',()=>{
  const full=renderSchedule(teams,'',String);
  const filtered=renderSchedule(teams,teams[0].teamUid,String);
  assert.equal((full.match(/<tr>/g)||[]).length,151);
  assert.equal((filtered.match(/<tr>/g)||[]).length,51);
  assert.match(filtered,/50 juegos · 25 de local · 25 de visitante/);
  assert.throws(()=>buildRegularSchedule([...teams.slice(0,5),teams[0]]),/seis franquicias distintas/);
});

test('B3.2 Licey y Escogido comparten una sola localía por jornada y alternan sus duelos',()=>{
  const shared=teams.filter(team=>['licey','escogido'].includes(team.id)).map(team=>team.teamUid);
  assert.equal(shared.length,2);
  for(const order of [teams,[...teams].reverse()]){
    const schedule=buildRegularSchedule(order);
    for(const {round,games} of schedule)
      assert.equal(games.filter(game=>shared.includes(game.homeTeamUid)).length,1,'Jornada '+round);
    const derbies=schedule.flatMap(round=>round.games)
      .filter(game=>shared.includes(game.homeTeamUid)&&shared.includes(game.awayTeamUid));
    assert.equal(derbies.length,10);
    for(const uid of shared)assert.equal(derbies.filter(game=>game.homeTeamUid===uid).length,5);
  }
});

test('B3.3 la localía incluye rachas y cada vuelta reordena los cruces',()=>{
  const schedule=buildRegularSchedule(teams);
  for(const id of ['licey','escogido']){
    const club=teams.find(team=>team.id===id);
    const sequence=schedule.map(round=>round.games.some(game=>game.homeTeamUid===club.teamUid)?'L':'V').join('');
    assert.match(sequence,/LL/);
    assert.match(sequence,/VV/);
  }
  const signatures=Array.from({length:5},(_,index)=>JSON.stringify(schedule.slice(index*10,index*10+10)
    .map(round=>round.games.map(game=>[game.homeTeamUid,game.awayTeamUid]))));
  assert.equal(new Set(signatures).size,5);
});
