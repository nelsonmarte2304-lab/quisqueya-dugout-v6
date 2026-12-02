import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {FIRST_SEASON_YEAR,LEGACY_DATE_POLICY,buildDatedSchedule} from '../js/league/regular-schedule.js';
import {editDatedRoster} from '../js/league/roster-planning.js';
import {editStartingPitcher} from '../js/league/starting-rotation.js';
import {editPitchingWorkload,pitchingFatigue} from '../js/league/pitching-workload.js';
import {validateState} from '../js/storage/validation.js';
import {renderRosters} from '../js/ui/roster-screen.js';
import {renderPitchingScreen} from '../js/ui/pitching-screen.js';

const read=path=>JSON.parse(readFileSync(new URL('../data/'+path,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const calendar=buildDatedSchedule(catalog.teams,FIRST_SEASON_YEAR,LEGACY_DATE_POLICY);
const [first,second,third]=calendar;
const sunday=calendar[5],tuesday=calendar[6];
const fresh=()=>{
  const career=createCareer({catalog,decisions,teamId:'licey',managerName:'Dirigente de pruebas'});
  career.universe.rosterCalendar=structuredClone(calendar);
  career.universe.calendarDatePolicy=LEGACY_DATE_POLICY;
  return career;
};
const team=career=>career.teams[career.manager.currentTeamUid];
const pitchers=career=>team(career).candidatePlayerUids.filter(uid=>career.players[uid].listedPosition==='P');
const select=(career,round,uid,list,included=true)=>editDatedRoster(career,calendar,round.date,{list,playerUid:uid,included});
const plan=(career,round,uid)=>select(select(career,round,uid,'weekly'),round,uid,'daily');
const log=(career,round,uid,pitches)=>editPitchingWorkload(career,round.date,uid,pitches);
const workload=career=>team(career).rosterPlan.pitchingWorkload;
const fatigue=(career,round,uid)=>pitchingFatigue(workload(career),round.date,uid);
const validate=career=>validateState(career,{catalog,decisions});

test('B3.8 acumula lanzamientos en orden cronológico, recupera cada día y aísla jugadores',()=>{
  const base=fresh(),[a,b]=pitchers(base);
  let career=plan(plan(plan(plan(base,first,a),second,a),first,b),sunday,a);
  career=log(log(log(log(career,second,a,20),sunday,a,80),first,b,25),first,a,80);
  assert.deepEqual(fatigue(career,first,a),{lastDate:null,arrival:0,pitches:80,after:80});
  assert.deepEqual(fatigue(career,second,a),{lastDate:first.date,arrival:55,pitches:20,after:75});
  assert.deepEqual(fatigue(career,third,a),{lastDate:second.date,arrival:50,pitches:null,after:null});
  assert.equal(fatigue(career,second,b).arrival,0);
  assert.equal(fatigue(career,sunday,a).arrival,0);
  assert.equal(fatigue(career,tuesday,a).arrival,30);
  assert.equal(fatigue(log(career,first,a,60),third,a).arrival,30);
  const removed=log(career,first,a,null);
  assert.equal(fatigue(removed,second,a).arrival,0);
  assert.deepEqual(workload(removed)[first.date],{[b]:25});
  assert.equal(fatigue(career,second,a).arrival,55);
});

test('B3.8 distingue plan de abridores y uso manual y conserva el historial al retirar un jugador',()=>{
  const base=fresh(),[a,b]=pitchers(base);
  let career=editStartingPitcher(plan(base,first,a),first.date,a);
  assert.ok(validate(JSON.parse(JSON.stringify(career))).ok);
  assert.equal(workload(career),undefined);
  assert.equal(pitchingFatigue({},second.date,a).lastDate,null);
  assert.throws(()=>log(career,first,b,80),/roster diario/);
  assert.throws(()=>log(career,first,a,201),/1 a 200/);
  assert.throws(()=>log(career,first,a,12.5),/1 a 200/);
  assert.throws(()=>editPitchingWorkload(career,first.week,a,10),/jornada/);
  career=log(career,first,a,80);
  assert.equal(log(career,first,a,80),career);
  const removed=select(career,first,a,'weekly',false);
  assert.deepEqual(team(removed).rosterPlan.startingPitchers,{});
  assert.equal(fatigue(removed,second,a).arrival,55);
  assert.ok(validate(JSON.parse(JSON.stringify(removed))).ok);
  assert.equal(fatigue(log(removed,first,a,60),second,a).arrival,35);
  assert.deepEqual(workload(log(removed,first,a,null)),{});
});

test('B3.8 muestra la carga y rechaza cifras, fichas o fechas inválidas de un guardado',()=>{
  const base=fresh(),a=pitchers(base).find(uid=>base.players[uid].legacyRatings?.staminaRating==null);
  const career=log(plan(base,first,a),first,a,80);
  const html=renderPitchingScreen({career,rosterDate:second.date,section:'carga'},String);
  assert.match(html,/Carga alta · 55 pts/);
  assert.match(html,/Fuera del roster diario/);
  const later=renderPitchingScreen({career,rosterDate:tuesday.date,section:'carga'},String);
  assert.match(later,/Recuperado · 0 pts/);
  const bad=structuredClone(career);
  workload(bad)[first.date][a]=0;
  assert.ok(validate(bad).errors.some(issue=>issue.code==='PITCHING_WORKLOAD_ENTRY'));
  delete workload(bad)[first.date];
  workload(bad)[first.week]={[a]:80};
  assert.ok(validate(bad).errors.some(issue=>issue.code==='PITCHING_WORKLOAD_DATE'));
  delete workload(bad)[first.week];
  const batter=team(base).candidatePlayerUids.find(uid=>base.players[uid].listedPosition!=='P');
  workload(bad)[first.date]={[batter]:80};
  assert.ok(validate(bad).errors.some(issue=>issue.code==='PITCHING_WORKLOAD_ENTRY'));
});
