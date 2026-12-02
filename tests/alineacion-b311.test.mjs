import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {buildDatedSchedule} from '../js/league/regular-schedule.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {editDatedRoster} from '../js/league/roster-planning.js';
import {battingLineupForDate,canBatAtPosition,editBattingLineup,lineupOutOfPositionWarnings} from '../js/league/batting-lineups.js';
import {validateState} from '../js/storage/validation.js';
import {renderBattingLineup} from '../js/ui/batting-lineup-screen.js';

const read=path=>JSON.parse(readFileSync(new URL('../data/'+path,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const reviewByUid=new Map(read('revision_roster_b35.json').jugadores.map(review=>[review.id,review]));
const schedule=buildDatedSchedule(catalog.teams),[first,second]=schedule;
const nextWeek=schedule[6];
const team=career=>career.teams[career.manager.currentTeamUid];
const lineup=(career,round)=>battingLineupForDate(team(career),round.date);
const valid=career=>validateState(career,{catalog,decisions});
const roster=(career,round)=>completeCareerRosters(career,{schedule,date:round.date,reviewByUid}).career;
const fresh=(teamId='licey')=>createCareer({catalog,decisions,teamId,managerName:'Prueba de alineación'});
const assign=(career,round,position,playerUid)=>editBattingLineup(career,round.date,{type:'assign',position,playerUid});
const fill=(career,round)=>editBattingLineup(career,round.date,{type:'fill'});

test('B3.11 completa nueve titulares para las seis franquicias desde el diario',()=>{
  for(const {id} of catalog.teams){
    const old=roster(fresh(id),first);
    assert.ok(valid(old).ok,id);
    assert.equal(team(old).rosterPlan.battingLineups,undefined,id);
    const filled=fill(old,first),slots=lineup(filled,first);
    assert.equal(new Set(slots.map(slot=>slot.position)).size,9,id);
    assert.equal(new Set(slots.map(slot=>slot.playerUid)).size,9,id);
    for(const {position,playerUid} of slots){
      assert.ok(team(filled).rosterPlan.daily[first.date].includes(playerUid),id);
      assert.ok(canBatAtPosition(filled.players[playerUid],position),id);
    }
    assert.equal(filled.players[slots.find(slot=>slot.position==='C').playerUid].listedPosition,'C');
    if(id==='estrellas'){
      const secondBase=slots.find(slot=>slot.position==='2B');
      assert.equal(canBatAtPosition(filled.players[secondBase.playerUid],'2B'),true);
      const html=renderBattingLineup(team(filled),team(filled).candidatePlayerUids.map(u=>filled.players[u]),first.date,false,String,filled);
      assert.ok(html.includes('2B'));
    }
    assert.ok(valid(JSON.parse(JSON.stringify(filled))).ok,id);
    assert.equal(fill(filled,first),filled,id);
  }
});

test('B3.11 guarda el orden por fecha, mantiene cambios manuales y rechaza duplicados y sustituciones inválidas',()=>{
  const base=roster(fresh(),first);
  const daily=team(base).rosterPlan.daily[first.date];
  const catcher=daily.find(uid=>base.players[uid].listedPosition==='C');
  const pitcher=daily.find(uid=>base.players[uid].listedPosition==='P');
  const infielder=daily.find(uid=>base.players[uid].listedPosition==='2B');
  const outsider=team(base).candidatePlayerUids.find(uid=>!daily.includes(uid)&&base.players[uid].listedPosition!=='P');
  const oopLineup=assign(base,first,'C',infielder);
  const warnings=lineupOutOfPositionWarnings(lineup(oopLineup,first),oopLineup.players);
  assert.ok(warnings.some(w=>w.position==='C'&&w.severity==='CRITICAL'&&/fuera de posición como Receptor/.test(w.message)));
  assert.throws(()=>assign(base,first,'DH',pitcher),/posición/);
  assert.throws(()=>assign(base,first,'DH',outsider),/posición/);
  const drafted=assign(base,first,'C',catcher);
  assert.throws(()=>assign(drafted,first,'DH',catcher),/distinto/);
  const filled=fill(drafted,first);
  const moved=editBattingLineup(filled,first.date,{type:'move',position:'2B',step:-1});
  assert.equal(lineup(moved,first)[0].position,'2B');
  assert.equal(lineup(moved,first).find(slot=>slot.position==='C').playerUid,catcher);
  assert.ok(lineup(moved,second).every(slot=>slot.playerUid===null));
  assert.ok(valid(JSON.parse(JSON.stringify(moved))).ok);
  const tampered=structuredClone(moved);
  lineup(tampered,first).find(slot=>slot.position==='DH').playerUid=catcher;
  assert.ok(valid(tampered).errors.some(issue=>issue.code==='LINEUP_ELIGIBILITY'));
  const fakePosition=structuredClone(moved);
  fakePosition.players[catcher].listedPosition='3B';
  assert.ok(valid(fakePosition).errors.some(issue=>issue.code==='PROTECTED_IDENTITY'));
});

test('B3.11 retira las asignaciones afectadas por cambios de roster y conserva las demás semanas',()=>{
  const initial=[first,second,nextWeek].reduce((state,round)=>fill(roster(state,round),round),fresh());
  const playerUid=lineup(initial,first).find(slot=>slot.position==='C').playerUid;
  const remove=(round,list)=>editDatedRoster(initial,schedule,round.date,{list,playerUid,included:false});
  const daily=remove(first,'daily');
  assert.ok(!lineup(daily,first).some(slot=>slot.playerUid===playerUid));
  assert.deepEqual(lineup(daily,second),lineup(initial,second));
  const weekly=remove(first,'weekly');
  for(const round of [first,second])assert.ok(!lineup(weekly,round).some(slot=>slot.playerUid===playerUid));
  assert.deepEqual(lineup(weekly,nextWeek),lineup(initial,nextWeek));
  assert.ok(valid(weekly).ok);
});
