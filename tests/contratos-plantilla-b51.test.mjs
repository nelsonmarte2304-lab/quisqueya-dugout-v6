import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {advanceCalendarSeason} from '../js/league/calendar-seasons.js';
import {contractForYear,registerRosterContract} from '../js/league/roster-contracts.js';
import {forkImportedCareer} from '../js/storage/migrations.js';
import {validateState} from '../js/storage/validation.js';
import {renderManagement} from '../js/ui/management-screen.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const fresh=()=>createCareer({catalog,decisions,teamId:'licey',managerName:'Prueba de contratos'});
const club=career=>career.teams[career.manager.currentTeamUid];
const uid=name=>catalog.players.find(player=>player.name===name).playerUid;
const albert=uid('Albert Abreu'),francisco=uid('Francisco Mejía');
const register=(career,playerUid,seasonCount,perSeasonPesos)=>
  registerRosterContract(career,playerUid,{seasonCount,perSeasonPesos});
const validate=state=>validateState(state,{catalog,decisions});

test('B5.1 registra contratos y renovaciones cronológicas sin alterar el catálogo ni los rosters',()=>{
  const original=fresh();
  assert.equal(club(original).rosterContracts,undefined);
  assert.ok(validate(original).ok);
  assert.throws(()=>register(original,uid('Jordi Martinez')+'-ajeno',1,350000),/franquicia/);
  assert.throws(()=>register(original,albert,4,350000),/duración/);
  assert.throws(()=>register(original,albert,1,35.5),/pesos enteros/);
  const signed=register(original,albert,1,350000);
  const renewed=register(signed,albert,2,450000);
  const history=club(renewed).rosterContracts[albert];
  assert.deepEqual(history,[
    {registeredYear:2026,startYear:2026,seasonCount:1,perSeasonPesos:350000},
    {registeredYear:2026,startYear:2027,seasonCount:2,perSeasonPesos:450000}
  ]);
  assert.throws(()=>register(renewed,albert,1,550000),/próxima temporada/);
  assert.deepEqual(renewed.players,original.players);
  assert.deepEqual(club(renewed).candidatePlayerUids,club(original).candidatePlayerUids);
  assert.equal(club(renewed).rosterPlan,club(original).rosterPlan);
  const loaded=JSON.parse(JSON.stringify(renewed));
  assert.ok(validate(loaded).ok);
  assert.ok(validate(forkImportedCareer(loaded,()=> 'car_copia_b51')).ok);
  let current=advanceCalendarSeason(loaded,catalog.teams);
  assert.equal(contractForYear(club(current).rosterContracts[albert],2027).perSeasonPesos,450000);
  current=advanceCalendarSeason(advanceCalendarSeason(current,catalog.teams),catalog.teams);
  assert.equal(contractForYear(club(current).rosterContracts[albert],2029),undefined);
  const newContract=register(current,albert,1,500000);
  assert.equal(contractForYear(club(newContract).rosterContracts[albert],2029).perSeasonPesos,500000);
  assert.ok(validate(newContract).ok);
});

test('B5.1 valida contratos importados y presenta compromisos distintos por temporada',()=>{
  let career=register(fresh(),albert,1,350000);
  career=register(career,albert,2,450000);
  career=register(career,francisco,2,200000);
  const html=renderManagement({career,playerUid:albert,query:'albert'},String);
  assert.match(html,/RD\$550,000/);
  assert.match(html,/RD\$650,000/);
  assert.match(html,/Renovación registrada/);
  assert.match(html,/aria-label="Historial de contratos"/);
  assert.match(html,/data-contract-player="francisco mejia c" hidden/);
  const invalid=structuredClone(career);
  club(invalid).rosterContracts[albert][1].startYear=2026;
  assert.ok(validate(invalid).errors.some(issue=>issue.code==='ROSTER_CONTRACTS'));
  delete club(invalid).rosterContracts[albert];
  club(invalid).rosterContracts.ajeno=[{registeredYear:2026,startYear:2026,seasonCount:1,perSeasonPesos:100}];
  assert.ok(validate(invalid).errors.some(issue=>issue.code==='ROSTER_CONTRACTS'));
});
