import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {advanceCalendarSeason,careerForCalendarSeason} from '../js/league/calendar-seasons.js';
import {editTrainingDay,summarizeTrainingDays,trainingDays} from '../js/league/training-plan.js';
import {renderTraining} from '../js/ui/training-screen.js';
import {validateState} from '../js/storage/validation.js';

const read=path=>JSON.parse(readFileSync(new URL('../data/'+path,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const fresh=()=>createCareer({catalog,decisions,teamId:'licey',managerName:'Prueba de registro'});
const first='2026-10-20',second='2026-10-21',off='2026-10-22',nextWeek='2026-10-27';
const edit=(career,date,field,value)=>editTrainingDay(career,date,{field,value});
const record=(career,date,done=true)=>edit(career,date,'completed',done);
const plan=career=>career.teams.team_licey.trainingPlan;
const summary=career=>summarizeTrainingDays(plan(career),trainingDays(career.universe.rosterCalendar,'team_licey')
  .filter(day=>day.week==='2026-10-19'));
const validate=career=>validateState(career,{catalog,decisions});

test('B4.2 distingue carga pendiente y realizada y permite corregir una sesión reabierta',()=>{
  let career=fresh();
  career=edit(career,first,'activity','batting');
  career=edit(career,first,'intensity','high');
  career=edit(career,second,'activity','pitching');
  career=edit(career,second,'intensity','light');
  career=edit(career,off,'activity','rest');
  career=edit(career,nextWeek,'activity','fielding');
  assert.ok(validate(JSON.parse(JSON.stringify(career))).ok);
  assert.deepEqual(summary(career),{registered:0,scheduled:3,completedPoints:0,pendingPoints:4});
  const registered=record(record(career,first),off);
  assert.deepEqual(summary(registered),{registered:2,scheduled:3,completedPoints:3,pendingPoints:1});
  assert.equal(record(registered,first),registered);
  assert.throws(()=>edit(registered,first,'activity',''),/Reabre/);
  assert.throws(()=>edit(registered,first,'intensity','light'),/Reabre/);
  assert.throws(()=>record(registered,'2026-10-23'),/actividad/);
  const reopened=record(registered,first,false);
  assert.deepEqual(summary(reopened),{registered:1,scheduled:3,completedPoints:0,pendingPoints:4});
  const corrected=record(edit(reopened,first,'intensity','moderate'),first);
  assert.deepEqual(summary(corrected),{registered:2,scheduled:3,completedPoints:2,pendingPoints:1});
  assert.ok(validate(corrected).ok);
  assert.deepEqual(corrected.players,career.players);
  assert.equal(corrected.teams.team_licey.rosterPlan,undefined);
});

test('B4.2 conserva el estado realizado al consultar un plan archivado y valida su formato',()=>{
  const base=fresh();
  const prior=record(edit(base,off,'activity','rest'),off);
  const advanced=advanceCalendarSeason(prior,catalog.teams);
  const restored=JSON.parse(JSON.stringify(advanced));
  assert.ok(validate(restored).ok);
  const archived=careerForCalendarSeason(restored,'2026–27');
  assert.deepEqual(summary(archived),{registered:1,scheduled:1,completedPoints:0,pendingPoints:0});
  const html=renderTraining({career:archived,viewedSeason:'2026–27'},String);
  assert.match(html,/Descanso registrado/);
  assert.match(html,/Carga realizada<\/span><strong>0 pts/);
  assert.doesNotMatch(html,/training-reopen|training-register/);
  restored.universe.calendarArchive[0].teamTrainingPlans.team_licey[off].completed='sí';
  assert.ok(validate(restored).errors.some(issue=>issue.code==='TRAINING_SESSION'));
});
