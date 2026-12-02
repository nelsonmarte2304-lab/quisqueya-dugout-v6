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
const fresh=()=>createCareer({catalog,decisions,teamId:'licey',managerName:'Prueba individual'});
const [first,second,third,fourth,fifth]=['20','21','22','23','24'].map(day=>'2026-10-'+day);
const apply=(career,date,activity,intensity,done=true)=>{
  let next=editTrainingDay(career,date,{field:'activity',value:activity});
  if(intensity)next=editTrainingDay(next,date,{field:'intensity',value:intensity});
  if(done)next=editTrainingDay(next,date,{field:'completed',value:true});
  return next;
};

test('B4.4 separa los grupos y aplica acondicionamiento y descanso a todos',()=>{
  const base=fresh();
  let career=apply(base,first,'pitching','high');
  career=apply(career,second,'batting','moderate');
  career=apply(career,third,'fielding','light');
  career=apply(career,fourth,'conditioning','light');
  career=apply(career,fifth,'rest');
  career=apply(career,'2026-10-25','pitching','high',false);
  const days=trainingDays(career.universe.rosterCalendar,'team_licey');
  const plan=career.teams.team_licey.trainingPlan;
  for(const [position,expected] of [[null,[3,5,6,7,5,5]],['P',[3,3,3,4,2,2]],['C',[0,2,3,4,2,2]],['SS',[0,2,3,4,2,2]]]){
    const series=trainingFatigueByDate(plan,days,position);
    assert.deepEqual([...series.values()].slice(0,6).map(day=>day.after),expected);
  }
  assert.deepEqual(career.players,base.players);
  assert.equal(career.teams.team_licey.rosterPlan,undefined);
});

test('B4.4 deriva la vista individual de los guardados B4.3 y de los planes archivados',()=>{
  const initial=fresh();
  const [uid]=initial.teams.team_licey.candidatePlayerUids.filter(id=>initial.players[id].listedPosition==='P');
  const other=initial.teams.team_licey.candidatePlayerUids.find(id=>initial.players[id].listedPosition==='C');
  const old=JSON.parse(JSON.stringify(apply(apply(initial,first,'pitching','high'),second,'fielding','moderate')));
  assert.ok(validateState(old,{catalog,decisions}).ok);
  const archived=careerForCalendarSeason(advanceCalendarSeason(old,catalog.teams),'2026–27');
  const view=playerUid=>renderTraining({career:archived,viewedSeason:'2026–27',playerUid},String);
  const pitcher=view(uid),catcher=view(other);
  assert.ok(pitcher.includes('Fatiga de entrenamiento · '+old.players[uid].name));
  assert.match(pitcher,/Inicio de semana 0 pts · Cierre de semana 3 pts/);
  assert.ok(catcher.includes('Fatiga de entrenamiento · '+old.players[other].name));
  assert.match(catcher,/Inicio de semana 0 pts · Cierre de semana 2 pts/);
  assert.match(catcher,/0 → 0 pts · Otro grupo/);
  assert.match(view('pl_ajeno'),/Equipo completo<\/span>[\s\S]*?Inicio de semana 0 pts · Cierre de semana 5 pts/);
});
