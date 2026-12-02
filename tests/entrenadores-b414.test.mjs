import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {advanceCalendarSeason,careerForCalendarSeason} from '../js/league/calendar-seasons.js';
import {careerProgressionForPlayer} from '../js/league/career-progression.js';
import {editTrainingDay,editTrainingFocus,editTrainingStaff,summarizeTrainingDays,trainingDays} from '../js/league/training-plan.js';
import {validateState} from '../js/storage/validation.js';
import {renderTraining} from '../js/ui/training-screen.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const fresh=()=>createCareer({catalog,decisions,teamId:'licey',managerName:'Prueba de entrenadores'});
const club=career=>career.teams[career.manager.currentTeamUid];
const playerNamed=(career,name)=>Object.values(career.players).find(player=>player.name===name);
const [first,second,third]=[20,21,23].map(day=>'2026-10-'+day);
const assignment={coachName:' Principal de prueba ',assistantName:' Asistente de prueba ',assistantFocus:'conditioning'};
const session=(career,date)=>club(career).trainingPlan[date];
const validate=career=>validateState(career,{catalog,decisions});

function register(career,date,activity){
  career=editTrainingDay(career,date,{field:'activity',value:activity});
  career=editTrainingDay(career,date,{field:'intensity',value:'high'});
  return editTrainingDay(career,date,{field:'completed',value:true});
}

test('B4.14 aplica dos enfoques distintos y conserva los puntos anteriores y la carga de las sesiones',()=>{
  const previous=register(editTrainingFocus(fresh(),'pitching'),first,'pitching');
  const staffed=editTrainingStaff(previous,assignment);
  assert.deepEqual(club(staffed).trainingStaff,{coachName:'Principal de prueba',
    assistant:{name:'Asistente de prueba',focus:'conditioning'}});
  assert.equal(editTrainingStaff(staffed,assignment),staffed);
  let career=register(staffed,second,'conditioning');
  career=register(career,third,'pitching');
  assert.equal(session(career,first).practiceCoach,undefined);
  assert.equal(session(career,first).practiceBonus,1);
  assert.equal(session(career,second).practiceCoach,'Asistente de prueba');
  assert.equal(session(career,third).practiceCoach,'Principal de prueba');
  const pitcher=playerNamed(career,'Albert Abreu');
  const ratings=careerProgressionForPlayer(career,pitcher);
  assert.equal(ratings.find(row=>row.activity==='pitching').practice,8);
  assert.equal(ratings.find(row=>row.activity==='conditioning').practice,4);
  const days=trainingDays(career.universe.rosterCalendar,club(career).teamUid);
  assert.equal(summarizeTrainingDays(club(career).trainingPlan,days).completedPoints,9);
  const renamed=editTrainingStaff(career,{...assignment,assistantName:'Nuevo asistente'});
  assert.equal(session(renamed,second).practiceCoach,'Asistente de prueba');
  const reopened=editTrainingDay(renamed,second,{field:'completed',value:false});
  assert.equal(session(reopened,second).practiceCoach,undefined);
  assert.equal(session(editTrainingDay(reopened,second,{field:'completed',value:true}),second).practiceCoach,'Nuevo asistente');
});

test('B4.14 valida el guardado, evita especialidades duplicadas y conserva la autoría en el archivo',()=>{
  const initial=editTrainingFocus(fresh(),'pitching');
  assert.throws(()=>editTrainingStaff(initial,{...assignment,assistantFocus:'pitching'}),/distinto/);
  assert.throws(()=>editTrainingStaff(initial,{...assignment,assistantName:''}),/nombres/);
  const staffed=editTrainingStaff(initial,assignment);
  assert.throws(()=>editTrainingFocus(staffed,'conditioning'),/distintos/);
  const completed=register(staffed,first,'conditioning');
  const saved=JSON.parse(JSON.stringify(completed));
  assert.ok(validate(saved).ok);
  const next=advanceCalendarSeason(saved,catalog.teams);
  assert.deepEqual(club(next).trainingStaff,club(saved).trainingStaff);
  const archived=careerForCalendarSeason(next,saved.universe.seasonLabel);
  const html=renderTraining({career:archived,viewedSeason:archived.universe.seasonLabel},String);
  assert.match(html,/Con Asistente de prueba/);
  assert.doesNotMatch(html,/id="training-staff-form"/);
  const invalid=structuredClone(saved);
  club(invalid).trainingStaff.assistant.focus='pitching';
  delete session(invalid,first).practiceBonus;
  const issues=validate(invalid).errors.map(issue=>issue.code);
  assert.ok(issues.includes('TRAINING_STAFF'));
  assert.ok(issues.includes('TRAINING_SESSION'));
});
