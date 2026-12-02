import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {advanceCalendarSeason} from '../js/league/calendar-seasons.js';
import {editPayrollBudget,registerRosterContract} from '../js/league/roster-contracts.js';
import {renderManagement,matchesContractFilter} from '../js/ui/management-screen.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url)));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const fresh=()=>createCareer({catalog,decisions,teamId:'licey',managerName:'Gerencia B7.5'});
const uid=name=>catalog.players.find(player=>player.name===name).playerUid;
const summary=(html,field)=>html.match(new RegExp('data-summary="'+field+'">([^<]+)'))?.[1];
const register=(career,name,seasonCount,perSeasonPesos)=>
  registerRosterContract(career,uid(name),{seasonCount,perSeasonPesos});
const render=(career,filters={})=>renderManagement({career,...filters},String);

test('B7.5 separa cobertura y vencimientos de la nómina, incluso con límite cero',()=>{
  const original=fresh();
  const blank=render(original);
  assert.equal(summary(blank,'available'),'Sin límite');
  assert.equal(summary(blank,'expiring'),'0');
  assert.match(summary(render(editPayrollBudget(original,2026,0)),'available'),/\$0$/);

  let career=editPayrollBudget(original,2026,900000);
  career=register(career,'Albert Abreu',1,350000);
  career=register(career,'Francisco Mejía',1,200000);
  const term=render(career);
  assert.match(summary(term,'covered'),/^2 de /);
  assert.equal(summary(term,'expiring'),'2');
  assert.match(summary(term,'committed'),/550,000/);
  assert.match(summary(term,'available'),/350,000/);
  for(const id of ['market','agency','draft'])assert.match(term,new RegExp('data-act="nav" data-id="'+id+'"'));

  career=register(career,'Albert Abreu',2,450000);
  assert.equal(summary(render(career),'expiring'),'1');
  const serialized=JSON.stringify(career);
  const filtered=render(career,{contractFilter:'expiring',query:'MEJÍA'});
  assert.match(filtered,/data-contract-status="expiring" data-contract-player="francisco mejia c" >/);
  assert.match(filtered,/data-contract-status="covered" data-contract-player="albert abreu p" hidden/);
  assert.equal(JSON.stringify(career),serialized);

  const advanced=advanceCalendarSeason(JSON.parse(serialized),catalog.teams);
  const renewed=render(advanced);
  assert.match(summary(renewed,'covered'),/^1 de /);
  assert.match(summary(renewed,'committed'),/450,000/);
  assert.equal(summary(renewed,'available'),'Sin límite');
  assert.match(renewed,/data-contract-status="uncovered" data-contract-player="francisco mejia c"/);
  assert.equal(matchesContractFilter('francisco mejia c','uncovered','mejia','expiring'),false);
});
