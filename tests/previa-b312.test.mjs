import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {buildDatedSchedule} from '../js/league/regular-schedule.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {editBattingLineup} from '../js/league/batting-lineups.js';
import {checkGamePreparation} from '../js/league/game-preparation.js';
import {editDatedRoster} from '../js/league/roster-planning.js';
import {editStartingPitcher} from '../js/league/starting-rotation.js';
import {editPitchingWorkload} from '../js/league/pitching-workload.js';
import {validateState} from '../js/storage/validation.js';
import {renderRosters} from '../js/ui/roster-screen.js';
import {renderSchedule} from '../js/ui/schedule-screen.js';

const read=path=>JSON.parse(readFileSync(new URL('../data/'+path,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const reviewByUid=new Map(read('revision_roster_b35.json').jugadores.map(review=>[review.id,review]));
const schedule=buildDatedSchedule(catalog.teams),[first,second]=schedule;
const fresh=()=>createCareer({catalog,decisions,teamId:'licey',managerName:'Prueba de previa'});
const team=career=>career.teams[career.manager.currentTeamUid];
const inspect=(career,round=first)=>checkGamePreparation(team(career),career.players,round,reviewByUid);
const roster=(career,round)=>completeCareerRosters(career,{schedule,date:round.date,reviewByUid}).career;
const fill=(career,round)=>editBattingLineup(career,round.date,{type:'fill'});
const firstPitcher=(career,round)=>team(career).rosterPlan.daily[round.date].find(uid=>career.players[uid].listedPosition==='P');
const codes=issues=>issues.map(issue=>issue.code);

test('B3.12 indica qué falta y cambia de estado en la fecha correcta',()=>{
  const base=fresh();
  assert.deepEqual(codes(inspect(base).pending),['WEEKLY_EMPTY','DAILY_EMPTY','STARTER_MISSING','LINEUP_OPEN']);
  const preparedRoster=roster(base,first);
  assert.deepEqual(codes(inspect(preparedRoster).pending),['STARTER_MISSING','LINEUP_OPEN']);
  const withBatters=fill(preparedRoster,first);
  assert.deepEqual(codes(inspect(withBatters).pending),['STARTER_MISSING']);
  const ready=editStartingPitcher(withBatters,first.date,firstPitcher(withBatters,first));
  assert.equal(inspect(ready).ready,true);
  assert.equal(inspect(ready,second).ready,false);
  const round=team(ready).rosterPlan;
  const calendar=renderSchedule(catalog.teams,'team_licey',String,{
    careerTeamUid:'team_licey',careerTeam:team(ready),players:ready.players,reviewByUid,
    starters:round.startingPitchers,battingLineups:round.battingLineups
  });
  assert.match(calendar,/<td>9\/9<\/td>\s*<td>Completa<\/td>/);
  const html=renderRosters({career:ready,store:true,rosterDate:first.date,rosterCalendar:schedule,rosterReviewByUid:reviewByUid},String);
  assert.match(html,/Preparación completa/);
  const catcher=round.battingLineups[first.date].find(slot=>slot.position==='C');
  const edited=editDatedRoster(ready,schedule,first.date,{list:'daily',playerUid:catcher.playerUid,included:false});
  assert.deepEqual(codes(inspect(edited).pending),['LINEUP_OPEN']);
  assert.match(inspect(edited).pending[0].message,/\(C\)/);
});

test('B3.12 deja los cupos de referencia excedidos como pendientes sin impedir guardar el borrador',()=>{
  const base=fresh();
  const imports=team(base).candidatePlayerUids.filter(uid=>reviewByUid.get(uid)?.condicionLidom==='Importado');
  let proposed=base;
  for(const playerUid of imports)proposed=editDatedRoster(proposed,schedule,first.date,{list:'weekly',playerUid,included:true});
  for(const playerUid of imports.slice(0,9))proposed=editDatedRoster(proposed,schedule,first.date,{list:'daily',playerUid,included:true});
  assert.equal(validateState(proposed,{catalog,decisions}).ok,true);
  assert.ok(codes(inspect(proposed).pending).includes('WEEKLY_IMPORTS'));
  assert.ok(codes(inspect(proposed).pending).includes('DAILY_IMPORTS'));
});

test('B3.12 muestra carga alta y descanso corto como avisos que acompañan una preparación completa',()=>{
  let career=fill(roster(roster(fresh(),first),second),second);
  const pitcher=firstPitcher(career,first);
  career=editStartingPitcher(editStartingPitcher(career,first.date,pitcher),second.date,pitcher);
  career=editPitchingWorkload(career,first.date,pitcher,120);
  const report=inspect(career,second);
  assert.equal(report.ready,true);
  assert.ok(codes(report.warnings).includes('STARTER_HIGH_LOAD'));
  assert.ok(codes(report.warnings).includes('STARTER_SHORT_REST'));
  assert.deepEqual(inspect(JSON.parse(JSON.stringify(career)),second),report);
});
