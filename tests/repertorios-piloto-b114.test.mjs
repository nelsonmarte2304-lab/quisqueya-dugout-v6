import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {playCareerRound} from '../js/league/career-games.js';
import {validateState} from '../js/storage/validation.js';
import {renderCareerGame} from '../js/ui/career-game-screen.js';
import {repertoirePilotForMode,activeRepertoirePilot as pilot} from '../js/engine/career-repertoires.js';
import {repertoireCountContext,repertoireCountWeights} from '../js/engine/repertoire-count-b114.js';
import {selectPilotPitch} from '../js/engine/repertoire-pilot-b111.js';

const previous=repertoirePilotForMode('B11.3');
const pitches=[{code:'FF',count:50,meanMph:95},{code:'SL',count:30,meanMph:85},{code:'CH',count:20,meanMph:86}];
test('B11.4 aplica un ajuste por conteo y conserva los repertorios y sus medias',()=>{
  assert.deepEqual(pilot.sample,previous.sample);
  assert.equal(repertoireCountWeights(pitches,{balls:1,strikes:1}),null);
  const three={balls:3,strikes:2};
  assert.equal(repertoireCountContext(three),'threeBalls');
  assert.equal(selectPilotPitch(pitches,.51).pitch.code,'SL');
  assert.equal(selectPilotPitch(pitches,.51,repertoireCountWeights(pitches,three)).pitch.code,'FF');
  const two={balls:2,strikes:2};
  assert.equal(repertoireCountContext(two),'twoStrikes');
  assert.equal(selectPilotPitch(pitches,.47).pitch.code,'FF');
  assert.equal(selectPilotPitch(pitches,.47,repertoireCountWeights(pitches,two)).pitch.code,'SL');
});

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const review=new Map(read('revision_roster_b35.json').jugadores.map(player=>[player.id,player]));

test('B11.4 valida el conteo y conserva los resultados previos de una carrera mixta',()=>{
  let career=createCareer({catalog,decisions,teamId:'licey',managerName:'Prueba B11.4'});
  career.universe.attributeSimulation=previous.mode;
  const [first,second]=career.universe.rosterCalendar;
  career=playCareerRound(career,first.date,review);
  const history=career.universe.games;
  career={...career,universe:{...career.universe,attributeSimulation:pilot.mode}};
  career=playCareerRound(career,second.date,review);
  assert.deepEqual(career.universe.games.slice(0,3),history);
  const newGames=career.universe.games.slice(3);
  assert.ok(newGames.every(game=>game.model===pilot.game));
  const game=newGames.find(row=>row.match.events.some(event=>event.pitch?.source===pilot.source));
  assert.ok(game);
  const html=renderCareerGame({fixture:second,result:game},String);
  assert.match(html,/Repertorios del partido · Piloto B11.4/);
  assert.match(html,/Dos strikes y hasta dos bolas/);
  const imported=JSON.parse(JSON.stringify(career));
  assert.deepEqual(validateState(imported,{catalog,decisions}).errors,[]);
  const changed=imported.universe.games.slice(3).flatMap(row=>row.match.events)
    .find(event=>event.pitch?.source===pilot.source);
  changed.countBefore.balls=4;
  assert.equal(validateState(imported,{catalog,decisions}).ok,false);
});

