import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {playCareerRound} from '../js/league/career-games.js';
import {editDatedRoster} from '../js/league/roster-planning.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {editBattingLineup} from '../js/league/batting-lineups.js';
import {editStartingPitcher} from '../js/league/starting-rotation.js';
import {validateState} from '../js/storage/validation.js';
import {repertoirePilotForMode} from '../js/engine/career-repertoires.js';
import {reportedRepertoires} from '../js/league/reported-repertoires.js';
import {renderCareerGame} from '../js/ui/career-game-screen.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const original=repertoirePilotForMode('B11.1');
const expanded=repertoirePilotForMode('B11.2');
const options={catalog,decisions};
const starter=catalog.players.find(player=>player.name==='Adonis Medina').playerUid;

test('B11.2 conserva los doce perfiles previos y añade dos por franquicia',()=>{
  const entries=Object.entries(expanded.sample);
  assert.equal(entries.length,24);
  for(const team of catalog.teams)assert.equal(entries.filter(([,row])=>row.team===team.id).length,4);
  for(const [uid,row] of Object.entries(original.sample))assert.deepEqual(expanded.sample[uid],row);
  for(const [uid,row] of entries){
    assert.ok(row.total>=120);
    assert.ok(row.pitches.length>=3);
    assert.ok(row.pitches.reduce((sum,pitch)=>sum+pitch.count,0)>=row.total*.95);
    const report=reportedRepertoires[uid];
    assert.equal(report.source,'playball');
    assert.equal(report.protectedReference,false);
    for(const pitch of row.pitches){
      const reference=report.rows.find(item=>item.code===pitch.code);
      assert.equal(pitch.count,reference.count);
      assert.equal(pitch.meanMph,reference.meanMph);
      assert.ok(pitch.count>=10);
    }
  }
  assert.ok(!Object.hasOwn(original.sample,starter)&&Object.hasOwn(expanded.sample,starter));
});

function prepare(career,date){
  for(const list of ['weekly','daily']){
    career=editDatedRoster(career,career.universe.rosterCalendar,date,{list,playerUid:starter,included:true});
  }
  career=completeCareerRosters(career,{date}).career;
  career=editBattingLineup(career,date,{type:'fill',useCareerRatings:true});
  return editStartingPitcher(career,date,starter);
}

const setMode=(career,attributeSimulation)=>({...career,universe:{...career.universe,attributeSimulation}});

test('B11.2 conserva resultados de B11.1 y valida los eventos de la versión que jugó cada partido',()=>{
  let career=setMode(createCareer({...options,teamId:'licey',managerName:'Prueba B11.2'}),original.mode);
  const [first,second]=career.universe.rosterCalendar;
  career=playCareerRound(prepare(career,first.date),first.date);
  const history=career.universe.games;
  assert.ok(history.every(game=>game.model===original.game));
  const originalPitches=history.flatMap(game=>game.match.events).filter(e=>e.type==='PITCH_RESOLVED'&&e.pitcherUid===starter);
  assert.ok(originalPitches.length>0&&originalPitches.every(e=>e.pitch.source==='B22_DEMO_v1'));
  career=playCareerRound(prepare(setMode(career,expanded.mode),second.date),second.date);
  assert.deepEqual(career.universe.games.slice(0,history.length),history);
  const games=career.universe.games.slice(history.length);
  assert.ok(games.every(game=>game.model===expanded.game));
  const game=games.find(row=>row.match.events.some(e=>e.pitcherUid===starter&&e.pitch?.source===expanded.source));
  assert.ok(game);
  const rendered=renderCareerGame({fixture:second,result:game},String);
  assert.match(rendered,/Repertorios del partido · Piloto B11.2/);
  assert.match(rendered,/Uso de referencia/);
  const imported=JSON.parse(JSON.stringify(career));
  assert.deepEqual(validateState(imported,options).errors,[]);
  const event=imported.universe.games.slice(history.length).flatMap(game=>game.match.events)
    .find(e=>e.pitcherUid===starter&&e.pitch?.source===expanded.source);
  event.pitch.source=original.source;
  assert.equal(validateState(imported,options).ok,false);
});

