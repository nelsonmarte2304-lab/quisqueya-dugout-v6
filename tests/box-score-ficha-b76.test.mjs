import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {careerFixture,playCareerRound,prepareCareerGame} from '../js/league/career-games.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
import {gameStatPhase,renderCareerGame} from '../js/ui/career-game-screen.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url)));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const readTable=(html,id)=>html.split('id="'+id+'"')[1].split('</table>')[0];
const playerIds=table=>[...table.matchAll(/data-act="detail" data-id="([^"]+)"/g)].map(entry=>entry[1]);

test('B7.6 enlaza bateadores, abridores y relevistas del resultado conservando sus posiciones y cifras',()=>{
  const career=createCareer({catalog,decisions,teamId:'licey',managerName:'Box Score B7.6'});
  const day=career.universe.rosterCalendar[0];
  const played=playCareerRound(career,day.date);
  const result=played.universe.games.find(row=>row.match.events.some(event=>event.type==='PITCHER_CHANGED'));
  assert.ok(result);
  const {match}=result, game=day.games.find(fixture=>fixture.homeTeamUid===match.teams.home.teamUid);
  const fixture=careerFixture(career,day.date,game.gameId);
  const before=JSON.stringify(result);
  const box=buildBoxScore(match), html=renderCareerGame({fixture,result},String);

  for(const side of ['away','home']){
    const batting=readTable(html,'box-batting-'+side);
    const pitching=readTable(html,'box-pitching-'+side);
    assert.deepEqual(playerIds(batting),match.teams[side].lineup.map(slot=>slot.playerUid));
    assert.deepEqual(playerIds(pitching),Object.keys(box.pitching[side]));
    const starter=match.teams[side].pitcherUid;
    assert.match(pitching,/<td>P<\/td><td>Abridor<\/td>/);
    const slot=match.teams[side].lineup[0];
    assert.ok(batting.includes('<td>'+slot.position+'</td><td>'+box.batting[side][slot.playerUid].AB+'</td>'));
    if(Object.keys(box.pitching[side]).some(uid=>uid!==starter))assert.match(pitching,/<td>P<\/td><td>Relevo<\/td>/);
  }
  assert.match(html,/<strong>Ganador<\/strong>/);
  assert.match(html,/<strong>Perdedor<\/strong>/);
  const decision=box.decisions;
  const names=Object.values(match.teams).flatMap(team=>team.pitchingStaff);
  for(const [label,uid] of [['Ganador',decision.winnerPitcherUid],['Perdedor',decision.loserPitcherUid],['Salvamento',decision.savePitcherUid]]){
    if(uid)assert.ok(html.includes('<strong>'+label+'</strong> '+names.find(pitcher=>pitcher.playerUid===uid).name));
  }
  assert.equal(JSON.stringify(result),before);
  const preview=prepareCareerGame(career,day.date);
  assert.doesNotMatch(renderCareerGame({fixture:preview.fixture,preview},String),/data-act="detail"/);
});

test('B7.6 distingue las cinco fases que abren desde el calendario de carrera',()=>{
  assert.equal(gameStatPhase({gameId:'juego-1'}),'regular');
  assert.equal(gameStatPhase({gameId:'desempate-1',forQualification:true}),'regularTiebreak');
  assert.equal(gameStatPhase({gameId:'round-robin-1-2'}),'roundRobin');
  assert.equal(gameStatPhase({gameId:'round-robin-desempate-1'}),'roundRobinTiebreak');
  assert.equal(gameStatPhase({gameId:'serie-final-1'}),'final');
});
