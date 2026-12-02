import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {editInjuryPeriod} from '../js/league/injuries.js';
import {editPitchingWorkload} from '../js/league/pitching-workload.js';
import {editDatedRoster} from '../js/league/roster-planning.js';
import {suggestStartingPitcher} from '../js/league/starter-proposal.js';
import {editStartingPitcher} from '../js/league/starting-rotation.js';
import {editTrainingDay,editTrainingFocus} from '../js/league/training-plan.js';
import {validateState} from '../js/storage/validation.js';
import {renderPitchingScreen} from '../js/ui/pitching-screen.js';
import {renderRosters} from '../js/ui/roster-screen.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const fresh=()=>createCareer({catalog,decisions,teamId:'licey',managerName:'Prueba de abridor'});
const club=career=>career.teams[career.manager.currentTeamUid];
const uid=name=>catalog.players.find(player=>player.name===name).playerUid;
const albert=uid('Albert Abreu'),nico=uid('Nico Tellache'),koh=uid('Koh Nakagawa');
const first='2026-10-20',second='2026-10-21';
const include=(career,date,playerUid)=>['weekly','daily'].reduce((state,list)=>
  editDatedRoster(state,[],date,{list,playerUid,included:true}),career);

test('B4.18 sugiere el mejor Control disponible y descarta carga alta, bajas y descanso corto',()=>{
  let career=fresh();
  for(const date of [first,second])for(const playerUid of [albert,nico,koh])career=include(career,date,playerUid);
  assert.deepEqual(suggestStartingPitcher(career,second),{name:'Nico Tellache',playerUid:nico,control:83,arrival:0});
  const tooSoon=editStartingPitcher(career,first,nico);
  assert.equal(suggestStartingPitcher(tooSoon,second).playerUid,albert);
  const nextOpening=editStartingPitcher(career,second,nico);
  assert.equal(suggestStartingPitcher(nextOpening,first).playerUid,albert);
  const fatigued=editPitchingWorkload(career,first,nico,100);
  assert.equal(suggestStartingPitcher(fatigued,second).playerUid,albert);
  const injured=editInjuryPeriod(fatigued,albert,second,'2026-10-23');
  assert.equal(suggestStartingPitcher(injured,second).control,null);
  assert.equal(suggestStartingPitcher(injured,second).playerUid,koh);
  assert.equal(suggestStartingPitcher(career,'2026-10-22'),null);
  const assigned=editStartingPitcher(career,second,albert);
  assert.equal(suggestStartingPitcher(assigned,second),null);
  assert.equal(club(assigned).rosterPlan.startingPitchers[second],albert);
  assert.doesNotMatch(renderRosters({career:assigned,rosterDate:second},String),/data-act="suggest-starter"/);
  assert.match(renderPitchingScreen({career,rosterDate:second,logos:{}},String),/Rotación Abridora/);
  assert.ok(validateState(JSON.parse(JSON.stringify(assigned)),{catalog,decisions}).ok);
});

test('B4.18 aplica la mejora de Control desde el día siguiente a lograrla',()=>{
  const cutoff='2026-10-24',following='2026-10-25';
  let career=editTrainingFocus(fresh(),'pitching');
  career=editInjuryPeriod(career,albert,first,cutoff);
  for(const date of [20,21,22,23,24].map(day=>'2026-10-'+day)){
    career=editTrainingDay(career,date,{field:'activity',value:'pitching'});
    career=editTrainingDay(career,date,{field:'intensity',value:'high'});
    career=editTrainingDay(career,date,{field:'completed',value:true});
  }
  for(const date of [cutoff,following])for(const playerUid of [nico,albert])career=include(career,date,playerUid);
  // El último entrenamiento eleva a Nico de 84 a 85 para el 25.
  career=editPitchingWorkload(include(career,'2026-10-23',nico),'2026-10-23',nico,30);
  assert.equal(suggestStartingPitcher(career,cutoff).playerUid,nico);
  assert.equal(suggestStartingPitcher(career,cutoff).control,84);
  assert.equal(suggestStartingPitcher(career,following).playerUid,nico);
  assert.equal(suggestStartingPitcher(career,following).control,85);
  const reopened=editTrainingDay(career,cutoff,{field:'completed',value:false});
  assert.equal(suggestStartingPitcher(reopened,following).control,84);
  assert.equal(career.players[nico].legacyRatings.controlRating,83);
});

test('B14.7 deja a los cerradores en el bullpen y usa un relevista solo si falta un abridor elegible',()=>{
  const wander=uid('Wander Suero');
  const onlyCloser=include(fresh(),first,wander);
  assert.equal(suggestStartingPitcher(onlyCloser,first),null);
  const withReliever=include(onlyCloser,first,koh);
  assert.equal(suggestStartingPitcher(withReliever,first).playerUid,koh);
  const withStarter=include(withReliever,first,albert);
  assert.equal(suggestStartingPitcher(withStarter,first).playerUid,albert);
  assert.match(renderPitchingScreen({career:withStarter,rosterDate:first,section:'bullpen',logos:{}},String),/Wander Suero/);
  // La elección manual del dueño de la franquicia se conserva.
  assert.equal(club(editStartingPitcher(withStarter,first,wander)).rosterPlan.startingPitchers[first],wander);
});
