import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {advanceCalendarSeason,careerForCalendarSeason} from '../js/league/calendar-seasons.js';
import {editTrainingDay,trainingDays,trainingFatigueByDate} from '../js/league/training-plan.js';
import {renderTraining} from '../js/ui/training-screen.js';
import {validateState} from '../js/storage/validation.js';

const read=path=>JSON.parse(readFileSync(new URL('../data/'+path,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const fresh=()=>createCareer({catalog,decisions,teamId:'licey',managerName:'Prueba de fatiga'});
const first='2026-10-20',second='2026-10-21',off='2026-10-22',last='2026-10-25',nextWeek='2026-10-26';
const edit=(career,date,field,value)=>editTrainingDay(career,date,{field,value});
const record=(career,date,done=true)=>edit(career,date,'completed',done);
const plan=career=>career.teams.team_licey.trainingPlan??{};
const fatigue=career=>trainingFatigueByDate(plan(career),trainingDays(career.universe.rosterCalendar,'team_licey'));

test('B4.3 acumula fatiga por fecha y limita la recuperación al saldo disponible',()=>{
  let career=fresh();
  career=record(edit(career,off,'activity','rest'),off);
  career=edit(edit(career,second,'activity','batting'),second,'intensity','high');
  career=record(edit(edit(career,first,'activity','pitching'),first,'intensity','high'),first);
  career=record(edit(career,last,'activity','rest'),last);
  career=record(edit(career,nextWeek,'activity','rest'),nextWeek);
  const series=fatigue(career);
  assert.deepEqual(series.get(first),{before:0,after:3});
  assert.deepEqual(series.get(second),{before:3,after:3});
  assert.deepEqual(series.get(off),{before:3,after:1});
  assert.deepEqual(series.get('2026-10-23'),{before:1,after:1});
  assert.deepEqual(series.get(last),{before:1,after:0});
  assert.deepEqual(series.get(nextWeek),{before:0,after:0});
  assert.deepEqual(fatigue(record(career,off,false)).get(last),{before:3,after:1});
  assert.deepEqual(fatigue(record(career,first,false)).get(off),{before:0,after:0});
});

test('B4.3 conserva el arrastre semanal y calcula la fatiga a partir de guardados B4.2',()=>{
  let career=fresh();
  career=record(edit(edit(career,first,'activity','pitching'),first,'intensity','high'),first);
  career=record(edit(career,off,'activity','rest'),off);
  const restored=JSON.parse(JSON.stringify(career));
  assert.ok(validateState(restored,{catalog,decisions}).ok);
  assert.deepEqual(fatigue(restored).get(nextWeek),{before:1,after:1});
  const advanced=advanceCalendarSeason(restored,catalog.teams);
  const archived=careerForCalendarSeason(advanced,'2026–27');
  assert.deepEqual(fatigue(archived).get(off),{before:3,after:1});
  assert.ok([...fatigue(advanced).values()].every(day=>day.after===0));
  const html=renderTraining({career:archived,viewedSeason:'2026–27',week:nextWeek},String);
  assert.match(html,/Inicio de semana 1 pts · Cierre de semana 1 pts/);
});
