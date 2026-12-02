import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {editDatedRoster} from '../js/league/roster-planning.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {editBattingLineup} from '../js/league/batting-lineups.js';
import {editStartingPitcher} from '../js/league/starting-rotation.js';
import {playCareerRound} from '../js/league/career-games.js';
import {validateState} from '../js/storage/validation.js';
import {OFFICIAL_ATTRIBUTE_MODE,OFFICIAL_ATTRIBUTE_GAME} from '../js/engine/career-attributes-official.js';
import {REPERTOIRE_PILOT_MODE,REPERTOIRE_PILOT_GAME,REPERTOIRE_PILOT_PITCH,repertoirePilotSample,selectPilotPitch} from '../js/engine/repertoire-pilot-b111.js';
import {reportedRepertoires} from '../js/league/reported-repertoires.js';
import {renderCareerGame} from '../js/ui/career-game-screen.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const setMode=(career,attributeSimulation)=>({...career,universe:{...career.universe,attributeSimulation}});

test('B11.1 congela dos muestras de PlayBall RD por equipo y excluye referencias protegidas',()=>{
  for(const team of catalog.teams){
    assert.equal(Object.values(repertoirePilotSample).filter(row=>row.team===team.id).length,2);
  }
  for(const [uid,profile] of Object.entries(repertoirePilotSample)){
    const report=reportedRepertoires[uid];
    assert.equal(report.source,'playball');
    assert.equal(report.protectedReference,false);
    assert.ok(profile.pitches.reduce((sum,pitch)=>sum+pitch.count,0)>=profile.total*.95);
    assert.ok(profile.pitches.length>=3);
    for(const row of profile.pitches){
      const measured=report.rows.find(pitch=>pitch.code===row.code);
      assert.equal(row.count,measured.count);
      assert.equal(row.meanMph,measured.meanMph);
    }
  }
  const sample=[{code:'SI',count:75,meanMph:93},{code:'SL',count:25,meanMph:84}];
  assert.equal(selectPilotPitch(sample,.749).pitch.code,'SI');
  assert.equal(selectPilotPitch(sample,.75).pitch.code,'SL');
  assert.equal(selectPilotPitch(sample,.875).velocityMph,84);
});

test('B11.1 valida una carrera con ambos modelos y rechaza una velocidad alterada',()=>{
  let career=setMode(createCareer({catalog,decisions,teamId:'licey',managerName:'Prueba B11.1'}),OFFICIAL_ATTRIBUTE_MODE);
  const [first,second]=career.universe.rosterCalendar;
  career=playCareerRound(career,first.date);
  const history=career.universe.games;
  career=setMode(career,REPERTOIRE_PILOT_MODE);
  const starter=Object.keys(repertoirePilotSample).find(uid=>repertoirePilotSample[uid].name==='Albert Abreu');
  for(const list of ['weekly','daily']){
    career=editDatedRoster(career,career.universe.rosterCalendar,second.date,{list,playerUid:starter,included:true});
  }
  career=completeCareerRosters(career,{date:second.date}).career;
  career=editBattingLineup(career,second.date,{type:'fill',useCareerRatings:true});
  career=editStartingPitcher(career,second.date,starter);
  career=playCareerRound(career,second.date);
  assert.ok(history.every(row=>row.model===OFFICIAL_ATTRIBUTE_GAME));
  assert.deepEqual(career.universe.games.slice(0,3),history);
  const games=career.universe.games.slice(3);
  assert.ok(games.every(row=>row.model===REPERTOIRE_PILOT_GAME));
  const events=games.flatMap(row=>row.match.events.filter(event=>event.type==='PITCH_RESOLVED'));
  assert.ok(events.some(event=>event.pitch.source===REPERTOIRE_PILOT_PITCH));
  assert.ok(events.some(event=>event.pitch.source==='B22_DEMO_v1'));
  for(const event of events)assert.equal(event.pitch.source===REPERTOIRE_PILOT_PITCH,Object.hasOwn(repertoirePilotSample,event.pitcherUid));
  const game=games.find(row=>row.match.events.some(event=>event.pitch?.source===REPERTOIRE_PILOT_PITCH));
  assert.match(renderCareerGame({fixture:{date:second.date,round:2},result:game},String),/Repertorios del partido · Piloto B11.1/);
  const imported=JSON.parse(JSON.stringify(career));
  assert.deepEqual(validateState(imported,{catalog,decisions}).errors,[]);
  const tampered=imported.universe.games.flatMap(row=>row.match.events).find(event=>event.pitch?.source===REPERTOIRE_PILOT_PITCH);
  tampered.pitch.velocityMph=115;
  assert.equal(validateState(imported,{catalog,decisions}).ok,false);
});
