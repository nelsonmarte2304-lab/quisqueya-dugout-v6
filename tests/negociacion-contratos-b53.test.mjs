import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {assessRosterOffer,editPayrollBudget,registerRosterContract} from '../js/league/roster-contracts.js';
import {validateState} from '../js/storage/validation.js';
import {renderManagement} from '../js/ui/management-screen.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const fresh=()=>createCareer({catalog,decisions,teamId:'licey',managerName:'Prueba de negociación'});
const playerUid=name=>catalog.players.find(player=>player.name===name).playerUid;
const albert=playerUid('Albert Abreu');
const club=career=>career.teams[career.manager.currentTeamUid];
const terms=(seasonCount,perSeasonPesos)=>({seasonCount,perSeasonPesos});

test('B5.3 evalúa ofertas sin comprometer nómina y conserva los términos de una oferta aceptada',()=>{
  const career=fresh();
  const snapshot=structuredClone(career);
  const rejected=assessRosterOffer(career,albert,terms(1,300000));
  assert.equal(rejected.counter,true);
  assert.equal(rejected.responseTerms.perSeasonPesos,338000);
  assert.equal(rejected.blockedYear,null);
  const accepted=assessRosterOffer(career,albert,terms(1,345000));
  assert.equal(accepted.counter,false);
  assert.equal(accepted.responseTerms.perSeasonPesos,345000);
  assert.equal(assessRosterOffer(career,albert,terms(3,300000)).responseTerms.perSeasonPesos,304200);
  assert.equal(assessRosterOffer(career,playerUid('Koh Nakagawa'),terms(1,1)).usedNeutral,true);
  assert.deepEqual(career,snapshot);
  const signed=registerRosterContract(career,albert,rejected.responseTerms);
  assert.equal(club(signed).rosterContracts[albert][0].perSeasonPesos,338000);
  assert.ok(validateState(signed,{catalog,decisions}).ok);
});

test('B5.3 respeta el sueldo previo en una renovación y vuelve a validar el presupuesto antes de registrar',()=>{
  const signed=registerRosterContract(fresh(),albert,terms(1,350000));
  const capped=editPayrollBudget(signed,2028,349999);
  const offer=terms(2,300000);
  const assessment=assessRosterOffer(capped,albert,offer);
  assert.equal(assessment.responseTerms.startYear,2027);
  assert.equal(assessment.responseTerms.perSeasonPesos,350000);
  assert.equal(assessment.blockedYear,2028);
  assert.throws(()=>registerRosterContract(capped,albert,assessment.responseTerms),/2028–29/);
  const render=career=>renderManagement({career,playerUid:albert,contractOffer:{
    careerUid:career.careerUid,playerUid:albert,terms:offer,assessment:assessRosterOffer(career,albert,offer)
  }},String);
  assert.match(render(capped),/Estas condiciones superan el presupuesto de 2028–29/);
  assert.doesNotMatch(render(capped),/data-act="confirm-roster-offer"/);
  const uncapped=editPayrollBudget(capped,2028,350000);
  assert.match(render(uncapped),/Aceptar contraoferta/);
  assert.equal(club(uncapped).rosterContracts[albert].length,1);
});
