import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {advanceCalendarSeason,careerForCalendarSeason} from '../js/league/calendar-seasons.js';
import {dominicanWinterHoliday} from '../js/league/dominican-winter-holidays.js';
import {buildDatedSchedule,LEGACY_DATE_POLICY,REST_DAYS_POLICY,scheduleIsValid} from '../js/league/regular-schedule.js';
import {editDatedRoster} from '../js/league/roster-planning.js';
import {validateState} from '../js/storage/validation.js';
import {renderSchedule} from '../js/ui/schedule-screen.js';

const read=path=>JSON.parse(readFileSync(new URL('../data/'+path,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const teams=catalog.teams;
const fresh=()=>createCareer({catalog,decisions,teamId:'licey',managerName:'Prueba de feriados'});

test('B3.16 programa lunes o jueves solo en feriados y conserva los cruces',()=>{
  for(let year=2026;year<=2075;year++){
    const next=buildDatedSchedule(teams,year);
    const old=buildDatedSchedule(teams,year,LEGACY_DATE_POLICY);
    assert.ok(scheduleIsValid(next,teams,year));
    assert.deepEqual(next.map(round=>round.games),old.map(round=>round.games));
    assert.ok(next.every(({date})=>![1,4].includes(new Date(date).getUTCDay())||dominicanWinterHoliday(date)));
  }
  const calendar=buildDatedSchedule(teams,2026);
  const dates=calendar.map(round=>round.date);
  assert.ok(dates.includes('2026-11-09'));
  assert.ok(!dates.includes('2026-11-02'));
  assert.ok(!dates.includes('2026-10-22'));
  assert.ok(buildDatedSchedule(teams,2031).some(round=>round.date==='2031-12-25'));
  assert.equal(dominicanWinterHoliday('2026-11-06'),null);
  assert.equal(dominicanWinterHoliday('2026-11-09'),'Día de la Constitución');
  assert.equal(dominicanWinterHoliday('2030-11-04'),'Día de la Constitución');
  assert.equal(dominicanWinterHoliday('2031-12-25'),'Navidad');
  assert.equal(dominicanWinterHoliday('2032-01-01'),'Año Nuevo');
  assert.match(renderSchedule(teams,'',String,{calendar}),/Día de la Constitución \(feriado\)/);
});

test('B3.16 conserva los jueves preparados en guardados anteriores y aplica la pauta en la próxima temporada',()=>{
  let legacy=fresh();
  legacy.universe.rosterCalendar=buildDatedSchedule(teams,2026,LEGACY_DATE_POLICY);
  delete legacy.universe.calendarDatePolicy;
  const oldDate='2026-10-22';
  const uid=legacy.teams.team_licey.candidatePlayerUids[0];
  for(const list of ['weekly','daily']){
    legacy=editDatedRoster(legacy,[],oldDate,{list,playerUid:uid,included:true});
  }
  assert.ok(validateState(legacy,{catalog,decisions}).ok);
  const advanced=advanceCalendarSeason(legacy,teams);
  assert.equal(advanced.universe.calendarDatePolicy,REST_DAYS_POLICY);
  assert.equal(advanced.universe.calendarArchive[0].calendarDatePolicy,LEGACY_DATE_POLICY);
  const restored=JSON.parse(JSON.stringify(advanced));
  assert.ok(validateState(restored,{catalog,decisions}).ok);
  const archived=careerForCalendarSeason(restored,'2026–27');
  assert.deepEqual(archived.universe.rosterCalendar,legacy.universe.rosterCalendar);
  assert.deepEqual(archived.teams.team_licey.rosterPlan.daily[oldDate],[uid]);
  assert.ok(restored.universe.rosterCalendar.every(({date})=>![1,4].includes(new Date(date).getUTCDay())||dominicanWinterHoliday(date)));
});
