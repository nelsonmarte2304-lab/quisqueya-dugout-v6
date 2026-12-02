import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createCareer} from '../js/core/game-state.js';
import {advanceCalendarSeason} from '../js/league/calendar-seasons.js';
import {careerFixture,careerMatchId,careerSeasonResults,careerStandings,playCareerRound} from '../js/league/career-games.js';
import {recordedGamePitches} from '../js/league/pitching-workload.js';
import {pitcherPitchCounts} from '../js/engine/match-engine.js';
import {validateState} from '../js/storage/validation.js';

const read=path=>JSON.parse(readFileSync(new URL('../data/'+path,import.meta.url)));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const initial=createCareer({managerName:'Jornada de prueba',teamId:'licey',catalog,decisions});
const round=initial.universe.rosterCalendar[0],date=round.date;
// Partido guardado por el simulador anterior al ajuste de bullpen.
const previous=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/partido-historico-b63.json.gz',import.meta.url))));
const legacy={...initial,universe:{...initial.universe,games:[{...previous,model:'CAREER_REGULAR_B62'}]}};
const full=playCareerRound(legacy,date);

test('B6.3 completa los dos partidos pendientes y conserva el partido anterior de B6.2',()=>{
  assert.deepEqual(full.universe.games[0],legacy.universe.games[0]);
  assert.equal(legacy.universe.games.length,1);
  const results=careerSeasonResults(full);
  assert.equal(results.size,3);
  for(const game of round.games){
    const fixture=careerFixture(full,date,game.gameId);
    assert.equal(results.get(careerMatchId(fixture)).match.status,'FINISHED');
  }
  const standings=careerStandings(full);
  assert.ok(standings.every(row=>row.wins+row.losses===1));
  assert.equal(standings.reduce((sum,row)=>sum+row.wins,0),3);
  assert.throws(()=>playCareerRound(full,date),/ya está completa/);
});

test('B6.3 conserva las tres hojas de anotación, la carga y la clasificación al restaurar y archivar',()=>{
  const restored=JSON.parse(JSON.stringify(full));
  assert.equal(validateState(restored,{catalog,decisions}).ok,true);
  const recorded=recordedGamePitches(restored,date);
  for(const {match} of restored.universe.games){
    for(const [uid,pitches] of Object.entries(pitcherPitchCounts(match)))assert.equal(recorded[uid],pitches);
  }
  const next=advanceCalendarSeason(restored,catalog.teams);
  assert.equal(validateState(next,{catalog,decisions}).ok,true);
  assert.equal(careerSeasonResults(next).size,0);
  assert.equal(careerStandings(next,restored.universe.seasonLabel).reduce((sum,row)=>sum+row.wins,0),3);
  const invalid={...restored,universe:{...restored.universe,games:[...restored.universe.games,restored.universe.games[1]]}};
  assert.equal(validateState(invalid,{catalog,decisions}).ok,false);
});

test('B6.3 no agrega resultados parciales si falla la preparación de un partido de la jornada',()=>{
  const career=structuredClone(initial);
  const team=career.teams[round.games.at(-1).homeTeamUid];
  team.candidatePlayerUids=team.candidatePlayerUids.filter(uid=>career.players[uid].listedPosition!=='P');
  assert.throws(()=>playCareerRound(career,date),/abridor/);
  assert.equal(career.universe.games.length,0);
  assert.throws(()=>playCareerRound(career,'2026-10-22'),/calendario actual/);
});
