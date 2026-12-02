import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {advanceCalendarSeason,careerForCalendarSeason,withSeasonCalendar} from '../js/league/calendar-seasons.js';
import {FIRST_SEASON_YEAR,LEGACY_DATE_POLICY,buildDatedSchedule,scheduleIsValid,scheduleSeed} from '../js/league/regular-schedule.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {editBattingLineup} from '../js/league/batting-lineups.js';
import {editStartingPitcher} from '../js/league/starting-rotation.js';
import {editPitchingWorkload} from '../js/league/pitching-workload.js';
import {validateState} from '../js/storage/validation.js';
import {forkImportedCareer} from '../js/storage/migrations.js';
import {renderBattingLineup} from '../js/ui/batting-lineup-screen.js';
import {renderRosters} from '../js/ui/roster-screen.js';

const read=path=>JSON.parse(readFileSync(new URL('../data/'+path,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const reviewByUid=new Map(read('revision_roster_b35.json').jugadores.map(review=>[review.id,review]));
const teams=catalog.teams;
const fresh=()=>createCareer({catalog,decisions,teamId:'licey',managerName:'Prueba de calendario'});
const check=career=>validateState(career,{catalog,decisions});
const activePlan=career=>career.teams[career.manager.currentTeamUid].rosterPlan;

test('B3.14 cambia el orden entre temporadas y conserva localías y estadio compartido',()=>{
  let previous;
  const seeds=new Set();
  for(let year=2026;year<=2075;year++){
    const schedule=buildDatedSchedule(teams,year);
    assert.ok(scheduleIsValid(schedule,teams,year),String(year));
    assert.deepEqual(buildDatedSchedule(teams,year),schedule);
    assert.ok(schedule[0].date.startsWith(String(year)+'-10-'));
    const sequence=schedule.map(round=>round.games);
    if(previous)assert.notDeepEqual(sequence[0],previous[0],String(year));
    previous=sequence;
    for(const {teamUid} of teams){
      const games=sequence.flat();
      assert.equal(games.filter(game=>game.homeTeamUid===teamUid).length,25);
      assert.equal(games.filter(game=>game.awayTeamUid===teamUid).length,25);
    }
    assert.ok(schedule.every(round=>round.games.filter(game=>['team_licey','team_escogido'].includes(game.homeTeamUid)).length===1));
    seeds.add(scheduleSeed(year));
  }
  assert.equal(seeds.size,50);
});

test('B3.14 conserva calendario y planificación antiguos al preparar y recuperar otras temporadas',()=>{
  let career=fresh();
  delete career.universe.calendarSeed;
  delete career.universe.calendarDatePolicy;
  delete career.universe.rosterCalendar;
  assert.ok(check(career).ok);
  career=withSeasonCalendar(career,teams);
  const original=career.universe.rosterCalendar;
  assert.deepEqual(original,buildDatedSchedule(teams,FIRST_SEASON_YEAR,LEGACY_DATE_POLICY));
  const {date}=original[0];
  career=completeCareerRosters(career,{date,reviewByUid}).career;
  career=editBattingLineup(career,date,{type:'fill'});
  const pitcher=activePlan(career).daily[date].find(uid=>career.players[uid].listedPosition==='P');
  career=editStartingPitcher(career,date,pitcher);
  career=editPitchingWorkload(career,date,pitcher,80);
  delete career.universe.calendarSeed;
  assert.ok(check(career).ok);

  const next=advanceCalendarSeason(career,teams);
  assert.equal(next.universe.seasonLabel,'2027–28');
  assert.equal(next.careerUid,career.careerUid);
  assert.equal(activePlan(next),undefined);
  assert.equal(next.universe.gameplayEnabled,false);
  const advanced=advanceCalendarSeason(next,teams);
  const saved=forkImportedCareer(JSON.parse(JSON.stringify(advanced)),()=> 'car_b314_copy');
  assert.ok(check(saved).ok);
  assert.deepEqual(saved.universe.rosterCalendar,advanced.universe.rosterCalendar);
  const archived=careerForCalendarSeason(saved,'2026–27');
  assert.deepEqual(archived.universe.rosterCalendar,original);
  assert.deepEqual(activePlan(archived),activePlan(career));
  assert.deepEqual(careerForCalendarSeason(saved,'2027–28').universe.rosterCalendar,next.universe.rosterCalendar);
  const html=renderRosters({career:archived,store:true,readOnly:true,rosterDate:date},String);
  assert.match(html,/Solo consulta/);
  assert.doesNotMatch(html,/Guardar propuesta/);
  const archivedClub=archived.teams[archived.manager.currentTeamUid];
  const lineupHtml=renderBattingLineup(archivedClub,archivedClub.candidatePlayerUids.map(u=>archived.players[u]),date,true,String,archived);
  assert.match(lineupHtml,/Titulares · 9\/9/);
});

test('B3.14 valida el calendario guardado y las propuestas archivadas',()=>{
  const original=fresh();
  const changed=advanceCalendarSeason(original,teams);
  const shared=structuredClone(changed);
  const round=shared.universe.rosterCalendar.find(item=>item.games.some(game=>game.awayTeamUid==='team_licey'));
  const liceyAway=round.games.find(game=>game.awayTeamUid==='team_licey');
  const host=liceyAway.homeTeamUid;
  if(host!=='team_escogido'){
    liceyAway.homeTeamUid='team_licey';liceyAway.awayTeamUid=host;
  }else{
    liceyAway.homeTeamUid='team_invalid';
  }
  assert.ok(check(shared).errors.some(issue=>issue.code==='ROSTER_CALENDAR'));
  const badArchive=structuredClone(changed);
  badArchive.universe.calendarArchive[0].teamPlans.team_licey={weekly:{},daily:{'2027-10-26':[]}};
  assert.ok(check(badArchive).errors.some(issue=>issue.code==='ROSTER_DATE'));
  const badSeed=structuredClone(changed);
  badSeed.universe.calendarArchive[0].calendarSeed++;
  assert.ok(check(badSeed).errors.some(issue=>issue.code==='CALENDAR_ARCHIVE'));
});
