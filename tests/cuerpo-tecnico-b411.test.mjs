import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {advanceCalendarSeason,careerForCalendarSeason} from '../js/league/calendar-seasons.js';
import {careerProgressionForPlayer} from '../js/league/career-progression.js';
import {editInjuryPeriod} from '../js/league/injuries.js';
import {editTrainingDay,editTrainingFocus,summarizeTrainingDays,trainingDays,trainingFatigueByDate} from '../js/league/training-plan.js';
import {renderTraining} from '../js/ui/training-screen.js';
import {validateState} from '../js/storage/validation.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const fresh=()=>createCareer({catalog,decisions,teamId:'licey',managerName:'Prueba de cuerpo técnico'});
const club=career=>career.teams[career.manager.currentTeamUid];
const [first,second,third]=[20,21,23].map(day=>'2026-10-'+day);
const playerNamed=(career,name)=>Object.values(career.players).find(player=>player.name===name);
const control=(career,player)=>careerProgressionForPlayer(career,player).find(row=>row.activity==='pitching');
const validate=career=>validateState(career,{catalog,decisions});

function register(career,date,activity='pitching'){
  career=editTrainingDay(career,date,{field:'activity',value:activity});
  if(activity!=='rest')career=editTrainingDay(career,date,{field:'intensity',value:'high'});
  return editTrainingDay(career,date,{field:'completed',value:true});
}

test('B4.11 el enfoque agrega un punto individual solo al registrar la especialidad y conserva la carga',()=>{
  let career=register(fresh(),first);
  const pitcher=playerNamed(career,'Albert Abreu');
  career=editTrainingFocus(career,'pitching');
  assert.equal(control(career,pitcher).practice,3);
  career=register(career,second);
  assert.equal(club(career).trainingPlan[second].practiceBonus,1);
  career=editTrainingFocus(career,'batting');
  career=register(career,third);
  assert.deepEqual([control(career,pitcher).practice,control(career,pitcher).value],[10,78]);
  const days=trainingDays(career.universe.rosterCalendar,club(career).teamUid);
  assert.equal(summarizeTrainingDays(club(career).trainingPlan,days).completedPoints,9);
  assert.equal(trainingFatigueByDate(club(career).trainingPlan,days,'P').get(third).after,9);
  const html=renderTraining({career,playerUid:pitcher.playerUid},String);
  assert.match(html,/\+1 práctica/);
  assert.match(html,/3 sesiones · 10 puntos/);
  const reopened=editTrainingDay(career,second,{field:'completed',value:false});
  assert.equal(club(reopened).trainingPlan[second].practiceBonus,undefined);
  const registered=editTrainingDay(reopened,second,{field:'completed',value:true});
  assert.equal(control(registered,pitcher).practice,9);
  assert.equal(control(registered,pitcher).value,77);
  assert.throws(()=>editTrainingFocus(registered,'rest'),/válido/);
});

test('B4.11 respeta la ausencia, valida el guardado y conserva el bono en el archivo de temporada',()=>{
  let career=register(editTrainingFocus(fresh(),'pitching'),first);
  career=register(career,second,'rest');
  const injured=playerNamed(career,'Albert Abreu'),available=playerNamed(career,'Nico Tellache');
  career=editInjuryPeriod(career,injured.playerUid,first,second);
  const saved=JSON.parse(JSON.stringify(career));
  assert.ok(validate(saved).ok);
  assert.equal(club(saved).trainingFocus,'pitching');
  assert.equal(control(saved,injured).practice,0);
  assert.equal(control(saved,available).practice,4);
  assert.equal(club(saved).trainingPlan[second].practiceBonus,undefined);
  const next=advanceCalendarSeason(saved,catalog.teams);
  assert.equal(club(next).trainingFocus,'pitching');
  assert.equal(control(next,available).practice,4);
  const archived=careerForCalendarSeason(next,saved.universe.seasonLabel);
  assert.equal(control(archived,available).practice,4);
  assert.doesNotMatch(renderTraining({career:archived,viewedSeason:archived.universe.seasonLabel},String),/id="training-focus"/);
  const invalid=structuredClone(saved);
  club(invalid).trainingFocus='rest';
  club(invalid).trainingPlan[second].practiceBonus=1;
  assert.ok(validate(invalid).errors.some(issue=>issue.code==='TRAINING_FOCUS'));
  assert.ok(validate(invalid).errors.some(issue=>issue.code==='TRAINING_SESSION'));
});
