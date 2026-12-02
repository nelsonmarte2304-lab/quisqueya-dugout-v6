import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {advanceCalendarSeason,careerForCalendarSeason} from '../js/league/calendar-seasons.js';
import {careerProgressionForPlayer} from '../js/league/career-progression.js';
import {checkGamePreparation} from '../js/league/game-preparation.js';
import {editInjuryPeriod} from '../js/league/injuries.js';
import {editDatedRoster} from '../js/league/roster-planning.js';
import {editStartingPitcher} from '../js/league/starting-rotation.js';
import {editTrainingDay} from '../js/league/training-plan.js';
import {renderTraining} from '../js/ui/training-screen.js';
import {validateState} from '../js/storage/validation.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const club=career=>career.teams[career.manager.currentTeamUid];
const playerNamed=(career,name)=>Object.values(career.players).find(player=>player.name===name);
const [first,start,rest,returnDate,nextGame]=[20,21,22,23,24].map(day=>'2026-10-'+day);

function fixture(){
  let career=createCareer({catalog,decisions,teamId:'licey',managerName:'Prueba de entrenamiento y bajas'});
  for(const [date,activity,intensity] of [[first,'conditioning','high'],[start,'conditioning','high'],
    [rest,'rest',null],[returnDate,'conditioning','high'],[nextGame,'conditioning','light']]){
    career=editTrainingDay(career,date,{field:'activity',value:activity});
    if(intensity)career=editTrainingDay(career,date,{field:'intensity',value:intensity});
    career=editTrainingDay(career,date,{field:'completed',value:true});
  }
  return career;
}
const conditioning=(career,player)=>careerProgressionForPlayer(career,player).find(row=>row.activity==='conditioning');

test('B4.10 salta la práctica durante la baja, conserva descansos y reanuda la participación al regresar',()=>{
  const before=fixture(),pitcher=playerNamed(before,'Albert Abreu'),{playerUid}=pitcher;
  assert.equal(conditioning(before,pitcher).practice,10);
  const injured=editInjuryPeriod(before,playerUid,start,returnDate);
  const loaded=JSON.parse(JSON.stringify(injured));
  assert.ok(validateState(loaded,{catalog,decisions}).ok);
  assert.deepEqual(club(loaded).trainingPlan,club(before).trainingPlan);
  assert.equal(conditioning(loaded,pitcher).practice,7);
  assert.equal(conditioning(loaded,pitcher).value,60);
  assert.equal(conditioning(loaded,playerNamed(loaded,'Nico Tellache')).practice,10);
  const html=renderTraining({career:loaded,playerUid},String);
  assert.match(html,/3 sesiones · 7 puntos/);
  assert.match(html,/3 → 3 pts · De baja/);
  assert.match(html,/3 → 1 pts · De baja/);
  assert.match(html,/1 → 4 pts<\/strong>/);
  assert.match(html,/Carga realizada 10 pts/);
  assert.equal(conditioning(editInjuryPeriod(loaded,playerUid,start,null),pitcher).value,61);
});

test('B4.10 usa la fatiga individual en la previa y aplica el historial de bajas en la progresión archivada',()=>{
  const before=fixture(),pitcher=playerNamed(before,'Albert Abreu'),{playerUid}=pitcher;
  let career=editInjuryPeriod(before,playerUid,start,returnDate);
  const calendar=career.universe.rosterCalendar;
  for(const list of ['weekly','daily'])career=editDatedRoster(career,calendar,nextGame,{list,playerUid,included:true});
  career=editStartingPitcher(career,nextGame,playerUid);
  const round=calendar.find(item=>item.date===nextGame);
  const report=state=>checkGamePreparation(club(state),state.players,round).trainingFatigue[0];
  assert.equal(report(career).points,4);
  assert.equal(report(career).high,false);
  const corrected=editInjuryPeriod(career,playerUid,start,null);
  assert.equal(report(corrected).points,7);
  assert.equal(report(corrected).high,true);
  const next=advanceCalendarSeason(career,catalog.teams);
  assert.equal(conditioning(next,pitcher).practice,7);
  assert.equal(conditioning(careerForCalendarSeason(next,career.universe.seasonLabel),pitcher).practice,7);
});
