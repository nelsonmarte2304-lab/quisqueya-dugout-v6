import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {advanceCalendarSeason,careerForCalendarSeason} from '../js/league/calendar-seasons.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {editBattingLineup} from '../js/league/batting-lineups.js';
import {checkGamePreparation} from '../js/league/game-preparation.js';
import {editStartingPitcher} from '../js/league/starting-rotation.js';
import {editTrainingDay} from '../js/league/training-plan.js';
import {renderGamePreparation} from '../js/ui/game-preparation-screen.js';
import {validateState} from '../js/storage/validation.js';

const read=path=>JSON.parse(readFileSync(new URL('../data/'+path,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const reviewByUid=new Map(read('revision_roster_b35.json').jugadores.map(review=>[review.id,review]));
const fresh=()=>createCareer({catalog,decisions,teamId:'licey',managerName:'Prueba de previa'});
const club=career=>career.teams.team_licey;
const prepare=(career,date)=>{
  let next=completeCareerRosters(career,{date,reviewByUid}).career;
  next=editBattingLineup(next,date,{type:'fill'});
  const starter=club(next).rosterPlan.daily[date].find(uid=>next.players[uid].listedPosition==='P');
  return editStartingPitcher(next,date,starter);
};
const train=(career,date,activity,intensity,completed=true)=>{
  let next=editTrainingDay(career,date,{field:'activity',value:activity});
  if(intensity)next=editTrainingDay(next,date,{field:'intensity',value:intensity});
  if(completed)next=editTrainingDay(next,date,{field:'completed',value:true});
  return next;
};
const inspect=(career,date)=>checkGamePreparation(club(career),career.players,
  career.universe.rosterCalendar.find(round=>round.date===date),reviewByUid);

test('B4.5 advierte por puesto al llegar y preserva la alineación y la preparación completa',()=>{
  const date='2026-10-23',next='2026-10-24';
  let career=prepare(prepare(fresh(),date),next);
  career=train(career,'2026-10-20','pitching','high');
  career=train(career,'2026-10-21','conditioning','moderate');
  career=train(career,'2026-10-22','batting','high');
  career=train(career,date,'rest');
  const previousPlan=structuredClone(club(career).rosterPlan);
  const report=inspect(career,date),later=inspect(career,next);
  assert.equal(report.ready,true);
  assert.equal(report.trainingFatigue.length,10);
  assert.ok(report.trainingFatigue.every(entry=>entry.points===5&&entry.high));
  assert.ok(report.warnings.some(issue=>issue.code==='TRAINING_FATIGUE_HIGH'));
  assert.ok(later.trainingFatigue.every(entry=>entry.points===3&&!entry.high));
  assert.ok(!later.warnings.some(issue=>issue.code==='TRAINING_FATIGUE_HIGH'));
  assert.deepEqual(club(career).rosterPlan,previousPlan);
  assert.equal(club(career).rosterPlan.pitchingWorkload,undefined);
  assert.match(renderGamePreparation(report,String),/Alta/);
});

test('B4.5 la alerta distingue grupos, excluye pendientes y recalcula guardados archivados',()=>{
  const date='2026-10-23';
  let career=prepare(fresh(),date);
  career=train(career,'2026-10-20','pitching','high',false);
  career=train(career,'2026-10-21','batting','high');
  career=train(career,'2026-10-22','fielding','moderate');
  const restored=JSON.parse(JSON.stringify(career));
  assert.ok(validateState(restored,{catalog,decisions}).ok);
  const archive=careerForCalendarSeason(advanceCalendarSeason(restored,catalog.teams),'2026–27');
  const report=inspect(archive,date);
  const high=report.trainingFatigue.filter(entry=>entry.high);
  assert.equal(high.length,9);
  assert.equal(report.trainingFatigue.find(entry=>entry.position==='P').points,0);
  assert.ok(!report.warnings.find(issue=>issue.code==='TRAINING_FATIGUE_HIGH').message.includes('(P,'));
  assert.match(renderGamePreparation(report,String),/hasta el día anterior/);
  assert.deepEqual(inspect(fresh(),date).trainingFatigue,[]);
});
