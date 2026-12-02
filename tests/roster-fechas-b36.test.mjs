import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {FIRST_SEASON_YEAR,LEGACY_DATE_POLICY,buildDatedSchedule,buildRegularSchedule} from '../js/league/regular-schedule.js';
import {canCopyRosterProposal,editDatedRoster,rosterForRound} from '../js/league/roster-planning.js';
import {editCareerRoster} from '../js/league/rosters.js';
import {validateState} from '../js/storage/validation.js';
import {forkImportedCareer} from '../js/storage/migrations.js';
import {renderSchedule} from '../js/ui/schedule-screen.js';

const read=path=>JSON.parse(readFileSync(new URL('../data/'+path,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const fresh=()=>{
  const career=createCareer({catalog,decisions,teamId:'licey',managerName:'Dirigente de pruebas'});
  career.universe.rosterCalendar=structuredClone(calendar);
  career.universe.calendarDatePolicy=LEGACY_DATE_POLICY;
  return career;
};
const calendar=buildDatedSchedule(catalog.teams,FIRST_SEASON_YEAR,LEGACY_DATE_POLICY);
const [first,second]=calendar;
const nextWeek=calendar.find(round=>round.week!==first.week);
const team=career=>career.teams[career.manager.currentTeamUid];
const valid=career=>validateState(career,{catalog,decisions});
const set=(career,round,list,playerUid,included=true)=>
  editDatedRoster(career,calendar,round.date,{list,playerUid,included});

test('B3.6 fecha las 50 jornadas sin cambiar sus cruces ni duplicar sedes',()=>{
  assert.deepEqual(calendar.map(({round,games})=>({round,games})),buildRegularSchedule(catalog.teams));
  assert.equal(new Set(calendar.map(round=>round.date)).size,50);
  assert.equal(first.week,second.week);
  assert.notEqual(first.week,nextWeek.week);
  assert.ok(calendar.every(round=>new Date(round.date).getUTCDay()!==1));
  const html=renderSchedule(catalog.teams,'',String,{careerTeamUid:'team_licey',calendar});
  const calendarTable=html.split('aria-label="Calendario completo de la serie regular"')[1];
  assert.equal((calendarTable.match(/data-act="roster-date"/g)||[]).length,50);
  assert.match(html,new RegExp('data-id="'+first.date+'"'));
});

test('B3.6 comparte el semanal, separa los diarios y acota los retiros a una sola semana',()=>{
  const base=fresh();
  const [uid]=team(base).candidatePlayerUids;
  assert.throws(()=>set(base,first,'daily',uid),/selecciónalo primero/);
  let career=set(base,first,'weekly',uid);
  career=set(career,first,'daily',uid);
  assert.deepEqual(rosterForRound(team(career),second).weeklyRosterUids,[uid]);
  assert.deepEqual(rosterForRound(team(career),second).dailyRosterUids,[]);
  for(const round of [second,nextWeek]){
    career=set(set(career,round,'weekly',uid),round,'daily',uid);
  }
  const removed=set(career,second,'weekly',uid,false);
  assert.deepEqual(rosterForRound(team(removed),first).dailyRosterUids,[]);
  assert.deepEqual(rosterForRound(team(removed),second).dailyRosterUids,[]);
  assert.deepEqual(rosterForRound(team(removed),nextWeek).dailyRosterUids,[uid]);
  assert.deepEqual(rosterForRound(team(career),first).dailyRosterUids,[uid]);
  assert.deepEqual(team(removed).weeklyRosterUids,[]);
  assert.ok(valid(removed).ok);
});

test('B3.6 abre un guardado anterior y copia la propuesta únicamente a una fecha sin listas',()=>{
  const base=fresh(),[playerUid]=team(base).candidatePlayerUids;
  const old=JSON.parse(JSON.stringify(['weekly','daily'].reduce((career,list)=>
    editCareerRoster(career,{list,playerUid,included:true}),base)));
  delete old.universe.rosterCalendar;
  delete old.universe.calendarSeed;
  delete old.universe.calendarDatePolicy;
  assert.ok(valid(old).ok);
  assert.equal(old.universe.rosterCalendar,undefined);
  assert.ok(canCopyRosterProposal(team(old),first));
  const dated=editDatedRoster(old,calendar,first.date,null);
  assert.throws(()=>editDatedRoster(dated,calendar,second.date,null),/sin listas guardadas/);
  assert.deepEqual(rosterForRound(team(dated),first).dailyRosterUids,[playerUid]);
  assert.deepEqual(team(dated).dailyRosterUids,[playerUid]);
  const restored=forkImportedCareer(JSON.parse(JSON.stringify(dated)),()=> 'car_b36_copy');
  assert.ok(valid(restored).ok);
  assert.deepEqual(team(restored).rosterPlan,team(dated).rosterPlan);
  assert.deepEqual(restored.universe.rosterCalendar,calendar);
  assert.equal(restored.universe.gameplayEnabled,false);
});

test('B3.6 rechaza cruces alterados y diarios que incumplen fecha o pertenencia a la semana',()=>{
  const base=fresh(),[uid,outsider]=team(base).candidatePlayerUids;
  const dated=set(set(base,first,'weekly',uid),first,'daily',uid);
  const copy=()=>structuredClone(dated);
  const changed=copy();
  changed.universe.rosterCalendar[0].games[0].homeTeamUid='team_invalid';
  assert.ok(valid(changed).errors.some(issue=>issue.code==='ROSTER_CALENDAR'));
  const badDate=copy();
  team(badDate).rosterPlan.daily[first.week]=[uid];
  assert.ok(valid(badDate).errors.some(issue=>issue.code==='ROSTER_DATE'));
  const badPlayer=copy();
  team(badPlayer).rosterPlan.daily[first.date]=[outsider];
  assert.ok(valid(badPlayer).errors.some(issue=>issue.code==='DAILY_ELIGIBILITY'));
});
