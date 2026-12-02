import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {FIRST_SEASON_YEAR,LEGACY_DATE_POLICY,buildDatedSchedule} from '../js/league/regular-schedule.js';
import {editDatedRoster} from '../js/league/roster-planning.js';
import {editStartingPitcher,hasShortStarterRest,starterRest} from '../js/league/starting-rotation.js';
import {renderSchedule} from '../js/ui/schedule-screen.js';
import {renderPitchingScreen} from '../js/ui/pitching-screen.js';
import {validateState} from '../js/storage/validation.js';

const read=path=>JSON.parse(readFileSync(new URL('../data/'+path,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const calendar=buildDatedSchedule(catalog.teams,FIRST_SEASON_YEAR,LEGACY_DATE_POLICY);
const [first,second,,,,sunday,tuesday]=calendar;
const fresh=()=>{
  const career=createCareer({catalog,decisions,teamId:'licey',managerName:'Dirigente de pruebas'});
  career.universe.rosterCalendar=structuredClone(calendar);
  career.universe.calendarDatePolicy=LEGACY_DATE_POLICY;
  return career;
};
const team=career=>career.teams[career.manager.currentTeamUid];
const valid=career=>validateState(career,{catalog,decisions});
const edit=(career,round,list,playerUid,included=true)=>
  editDatedRoster(career,calendar,round.date,{list,playerUid,included});
const plan=(career,round,uid)=>edit(edit(career,round,'weekly',uid),round,'daily',uid);
const assign=(career,round,uid)=>editStartingPitcher(career,round.date,uid);
const starters=career=>team(career).rosterPlan.startingPitchers;

test('B3.7 solo asigna lanzadores del diario y reemplaza o elimina un abridor sin duplicar la fecha',()=>{
  const base=fresh();
  const [pitcher,other]=team(base).candidatePlayerUids.filter(uid=>base.players[uid].listedPosition==='P');
  const batter=team(base).candidatePlayerUids.find(uid=>base.players[uid].listedPosition!=='P');
  const ready=plan(plan(base,first,pitcher),first,batter);
  assert.throws(()=>assign(ready,first,batter),/lanzador incluido/);
  assert.throws(()=>assign(ready,first,other),/lanzador incluido/);
  assert.throws(()=>editStartingPitcher(ready,first.week,pitcher),/jornada con roster/);
  const assigned=assign(ready,first,pitcher);
  assert.equal(assign(assigned,first,pitcher),assigned);
  const replacement=assign(plan(assigned,first,other),first,other);
  assert.deepEqual(starters(replacement),{[first.date]:other});
  assert.deepEqual(starters(assign(replacement,first,null)),{});
  assert.equal(team(ready).rosterPlan.startingPitchers,undefined);
});

test('B3.7 calcula descanso anterior y siguiente incluso al asignar fuera de orden',()=>{
  const base=fresh();
  const pitcher=team(base).candidatePlayerUids.find(uid=>base.players[uid].listedPosition==='P');
  let career=plan(plan(plan(base,first,pitcher),second,pitcher),sunday,pitcher);
  career=assign(assign(career,sunday,pitcher),first,pitcher);
  assert.equal(starterRest(starters(career),first.date,pitcher).next.days,4);
  assert.equal(hasShortStarterRest(starterRest(starters(career),first.date,pitcher)),false);
  assert.deepEqual(starterRest(starters(career),second.date,pitcher),{
    previous:{date:first.date,days:0},next:{date:sunday.date,days:3}
  });
  career=assign(assign(plan(career,tuesday,pitcher),tuesday,pitcher),second,pitcher);
  assert.equal(starterRest(starters(career),tuesday.date,pitcher).previous.days,1);
  const restored=JSON.parse(JSON.stringify(career));
  assert.ok(valid(restored).ok);
  const html=renderPitchingScreen({career:restored,rosterDate:second.date,logos:{}},String);
  assert.match(html,/Rotación Abridora/);
  assert.equal(starterRest(starters(restored),second.date,pitcher).previous.days,0);
  assert.equal(hasShortStarterRest(starterRest(starters(restored),second.date,pitcher)),true);
  const schedule=renderSchedule(catalog.teams,'team_licey',String,{
    careerTeamUid:'team_licey',starters:starters(restored),players:restored.players
  });
  assert.ok(schedule.includes(restored.players[pitcher].name+' · descanso corto'));
});

test('B3.7 acepta carreras B3.6, limpia aperturas al retirar jugadores y rechaza guardados inconsistentes',()=>{
  const base=fresh();
  const pitcher=team(base).candidatePlayerUids.find(uid=>base.players[uid].listedPosition==='P');
  let career=[first,second,tuesday].reduce((state,round)=>plan(state,round,pitcher),base);
  assert.ok(valid(JSON.parse(JSON.stringify(career))).ok);
  career=[first,second,tuesday].reduce((state,round)=>assign(state,round,pitcher),career);
  assert.deepEqual(starters(edit(career,first,'daily',pitcher,false)),{[second.date]:pitcher,[tuesday.date]:pitcher});
  const edited=edit(career,second,'weekly',pitcher,false);
  assert.deepEqual(starters(edited),{[tuesday.date]:pitcher});
  assert.ok(valid(edited).ok);
  const tampered=structuredClone(career);
  team(tampered).rosterPlan.daily[first.date]=[];
  assert.ok(valid(tampered).errors.some(issue=>issue.code==='STARTER_ELIGIBILITY'));
  delete starters(tampered)[first.date];
  starters(tampered)[first.week]=pitcher;
  assert.ok(valid(tampered).errors.some(issue=>issue.code==='STARTER_ELIGIBILITY'));
});
