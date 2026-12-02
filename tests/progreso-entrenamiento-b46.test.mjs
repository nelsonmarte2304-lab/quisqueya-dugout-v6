import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {advanceCalendarSeason,careerForCalendarSeason} from '../js/league/calendar-seasons.js';
import {editTrainingDay,trainingDays,trainingProgressByArea} from '../js/league/training-plan.js';
import {renderTraining} from '../js/ui/training-screen.js';
import {validateState} from '../js/storage/validation.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const fresh=()=>createCareer({catalog,decisions,teamId:'licey',managerName:'Prueba de progreso'});
const firstWeek='2026-10-19',secondWeek='2026-10-26';
const train=(career,date,activity,intensity,completed=true)=>{
  let next=editTrainingDay(career,date,{field:'activity',value:activity});
  if(intensity)next=editTrainingDay(next,date,{field:'intensity',value:intensity});
  return completed?editTrainingDay(next,date,{field:'completed',value:true}):next;
};
const progress=(career,position,week)=>trainingProgressByArea(career.teams.team_licey.trainingPlan??{},
  trainingDays(career.universe.rosterCalendar,'team_licey'),position,week);

test('B4.6 cuenta la práctica completada del grupo por semana y acumula hasta esa semana',()=>{
  const base=fresh();
  let career=train(base,'2026-10-20','pitching','high');
  career=train(career,'2026-10-21','batting','moderate');
  career=train(career,'2026-10-22','fielding','high',false);
  career=train(career,'2026-10-23','rest');
  career=train(career,'2026-10-24','conditioning','light');
  career=train(career,'2026-10-27','pitching','moderate');
  const first=progress(career,'P',firstWeek),second=progress(career,'P',secondWeek);
  assert.deepEqual(first.map(area=>[area.activity,area.weekSessions,area.totalPoints]),[['pitching',1,3],['conditioning',1,1]]);
  assert.deepEqual(second[0],{activity:'pitching',weekSessions:1,weekPoints:2,totalSessions:2,totalPoints:5});
  assert.deepEqual(second[1],{activity:'conditioning',weekSessions:0,weekPoints:0,totalSessions:1,totalPoints:1});
  assert.deepEqual(progress(career,'C',firstWeek).map(area=>[area.activity,area.totalPoints]),[['batting',2],['fielding',0],['conditioning',1]]);
  const reopened=editTrainingDay(career,'2026-10-20',{field:'completed',value:false});
  assert.equal(progress(reopened,'P',secondWeek)[0].totalPoints,2);
  assert.deepEqual(career.players,base.players);
});

test('B4.6 muestra el progreso a partir de un guardado anterior y en la vista archivada',()=>{
  const original=train(fresh(),'2026-10-20','pitching','high');
  const saved=JSON.parse(JSON.stringify(original));
  assert.ok(validateState(saved,{catalog,decisions}).ok);
  const pitcher=Object.values(saved.players).find(player=>player.name==='Koh Nakagawa');
  const advanced=advanceCalendarSeason(saved,catalog.teams);
  const archived=careerForCalendarSeason(advanced,'2026–27');
  const html=renderTraining({career:archived,viewedSeason:'2026–27',playerUid:pitcher.playerUid,week:secondWeek},String);
  assert.match(html,/Progreso individual · Koh Nakagawa/);
  assert.match(html,/<th scope="row">Pitcheo<\/th>\s*<td>0 sesiones · 0 puntos<\/td><td>1 sesión · 3 puntos<\/td>/);
  assert.equal(progress(advanced,'P','2027-10-25')[0].totalPoints,0);
});
