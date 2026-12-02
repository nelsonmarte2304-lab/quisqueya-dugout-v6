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
import {renderExpandedRatings} from '../js/ui/career-expanded-ratings-screen.js';
import {renderCareerGame} from '../js/ui/career-game-screen.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const previous=repertoirePilotForMode('B11.2');
const pilot=repertoirePilotForMode('B11.3');
const uid=name=>catalog.players.find(player=>player.name===name).playerUid;
const supported=new Set(['FF','SI','FT','FC','SL','ST','CU','KC','CH','FS']);

test('B11.3 cubre todas las muestras elegibles y mantiene los repertorios de B11.2',()=>{
  assert.equal(Object.keys(pilot.sample).length,135);
  for(const [uid,row] of Object.entries(previous.sample))assert.deepEqual(pilot.sample[uid],row);
  for(const player of catalog.players){
    const report=reportedRepertoires[player.playerUid];
    const pitches=report?.rows?.filter(p=>p.count>=10&&supported.has(p.code)&&Number.isFinite(p.meanMph))??[];
    const retained=pitches.reduce((sum,p)=>sum+p.count,0);
    const eligible=report?.source==='playball'&&!report.protectedReference&&report.total>=120&&pitches.length>=3&&retained>=report.total*.95;
    const profile=pilot.sample[player.playerUid];
    assert.equal(!!profile,eligible,player.name);
    if(profile)assert.deepEqual(profile.pitches,pitches.map(({code,name,count,meanMph})=>({code,name,count,meanMph})));
  }
  for(const name of ['Sauryn Lao','Deury Carrasco','Marino Santy','José Cruz']){
    assert.equal(Object.hasOwn(pilot.sample,uid(name)),false);
    assert.match(renderExpandedRatings(uid(name),String),/Piloto B11\.4 · usa el repertorio genérico/);
  }
  assert.match(renderExpandedRatings(uid('Luis Gil'),String),/Piloto B11\.4 · disponible/);
});

function prepare(career,date,starter){
  for(const list of ['weekly','daily']){
    career=editDatedRoster(career,career.universe.rosterCalendar,date,{list,playerUid:starter,included:true});
  }
  career=completeCareerRosters(career,{date}).career;
  career=editBattingLineup(career,date,{type:'fill',useCareerRatings:true});
  return editStartingPitcher(career,date,starter);
}

test('B11.3 conserva los Box Score guardados en B11.2 y aplica las adiciones a partidos nuevos',()=>{
  const opts={catalog,decisions};
  let career=createCareer({...opts,teamId:'licey',managerName:'Prueba B11.3'});
  career.universe.attributeSimulation=previous.mode;
  const [first,second]=career.universe.rosterCalendar;
  const starter=uid('Luis Gil');
  career=playCareerRound(prepare(career,first.date,starter),first.date);
  const oldGames=career.universe.games;
  const oldPitches=oldGames.flatMap(g=>g.match.events).filter(e=>e.type==='PITCH_RESOLVED'&&e.pitcherUid===starter);
  assert.ok(oldPitches.length>0&&oldPitches.every(e=>e.pitch.source==='B22_DEMO_v1'));
  career={...career,universe:{...career.universe,attributeSimulation:pilot.mode}};
  career=playCareerRound(prepare(career,second.date,starter),second.date);
  assert.deepEqual(career.universe.games.slice(0,3),oldGames);
  const games=career.universe.games.slice(3);
  assert.ok(games.every(game=>game.model===pilot.game));
  const game=games.find(g=>g.match.events.some(e=>e.pitcherUid===starter&&e.pitch?.source===pilot.source));
  assert.ok(game);
  assert.match(renderCareerGame({fixture:second,result:game},String),/Repertorios del partido · Piloto B11.3/);
  const roundTrip=JSON.parse(JSON.stringify(career));
  assert.deepEqual(validateState(roundTrip,opts).errors,[]);
  const pitch=roundTrip.universe.games.slice(3).flatMap(g=>g.match.events)
    .find(e=>e.pitcherUid===starter&&e.pitch?.source===pilot.source);
  pitch.pitch.source=previous.source;
  assert.equal(validateState(roundTrip,opts).ok,false);
});