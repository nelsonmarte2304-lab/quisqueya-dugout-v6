import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {editCareerRoster,rosterCounts,rosterIssues} from '../js/league/rosters.js';
import {validateState} from '../js/storage/validation.js';
import {forkImportedCareer} from '../js/storage/migrations.js';

const read=path=>JSON.parse(readFileSync(new URL('../data/'+path,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const sources={catalog,decisions};
const fresh=()=>createCareer({...sources,teamId:'licey',managerName:'Dirigente de pruebas'});
const team=career=>career.teams[career.manager.currentTeamUid];
const toggle=(career,list,playerUid,included=true)=>editCareerRoster(career,{list,playerUid,included});

test('B3.4 roster semanal y diario son propuestas independientes de la simulación',()=>{
  const base=fresh(),uid=team(base).candidatePlayerUids[0];
  assert.throws(()=>toggle(base,'daily',uid),/selecciónalo primero/);
  const selected=toggle(toggle(base,'weekly',uid),'daily',uid);
  assert.deepEqual(team(selected).weeklyRosterUids,[uid]);
  assert.deepEqual(team(selected).dailyRosterUids,[uid]);
  assert.equal(toggle(selected,'daily',uid),selected);
  assert.equal(selected.universe.gameplayEnabled,false);
  assert.deepEqual(selected.events,[]);
  assert.deepEqual(team(base).weeklyRosterUids,[]);
  const removed=toggle(selected,'weekly',uid,false);
  assert.deepEqual(team(removed).weeklyRosterUids,[]);
  assert.deepEqual(team(removed).dailyRosterUids,[]);
  assert.deepEqual(team(selected).dailyRosterUids,[uid]);
});

test('B3.4 respeta los límites de 50 y 28 y protege la pertenencia a la franquicia',()=>{
  let career=fresh();
  const [outsider]=career.teams.team_aguilas.candidatePlayerUids;
  const candidates=team(career).candidatePlayerUids;
  assert.throws(()=>toggle(career,'weekly',outsider),/catálogo de tu franquicia/);
  for(const uid of candidates.slice(0,50))career=toggle(career,'weekly',uid);
  assert.throws(()=>toggle(career,'weekly',candidates[50]),/hasta 50 jugadores/);
  for(const uid of candidates.slice(0,28))career=toggle(career,'daily',uid);
  assert.throws(()=>toggle(career,'daily',candidates[28]),/hasta 28 jugadores/);
  const tampered=structuredClone(career);
  team(tampered).weeklyRosterUids=[outsider];
  assert.ok(validateState(tampered,sources).errors.some(issue=>issue.code==='ROSTER_TEAM'));
  team(tampered).weeklyRosterUids={};
  assert.ok(validateState(tampered,sources).errors.some(issue=>issue.code==='ROSTER_FORMAT'));
});

test('B3.4 distingue importados identificados de nacionalidades por verificar',()=>{
  const candidates=Array.from({length:12},(_,index)=>'player_'+index);
  const players=Object.fromEntries(candidates.map((uid,index)=>[uid,{
    name:uid,legacyRatings:index===11?null:{nationality:'Importado'}
  }]));
  const proposal={candidatePlayerUids:candidates,weeklyRosterUids:candidates,dailyRosterUids:candidates.slice(0,9)};
  assert.deepEqual(rosterCounts(proposal.weeklyRosterUids,players),{imports:11,unverified:1});
  assert.deepEqual(rosterIssues(proposal,players).map(issue=>issue.code),['WEEKLY_IMPORTS','DAILY_IMPORTS']);
});

test('B3.4 abre guardados vacíos anteriores y conserva la propuesta al importar como copia',()=>{
  const legacy=JSON.parse(JSON.stringify(fresh()));
  assert.equal(validateState(legacy,sources).ok,true);
  const [player]=team(legacy).candidatePlayerUids;
  const saved=JSON.parse(JSON.stringify(toggle(toggle(legacy,'weekly',player),'daily',player)));
  const copy=forkImportedCareer(saved,()=> 'car_b34_copy');
  assert.equal(validateState(copy,sources).ok,true);
  assert.deepEqual(team(copy).dailyRosterUids,[player]);
  assert.notEqual(copy.careerUid,saved.careerUid);
  assert.deepEqual(copy.approvedDecisionSnapshot,legacy.approvedDecisionSnapshot);
});
