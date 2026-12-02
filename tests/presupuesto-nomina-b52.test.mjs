import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {advanceCalendarSeason} from '../js/league/calendar-seasons.js';
import {editPayrollBudget,payrollForYear,registerRosterContract} from '../js/league/roster-contracts.js';
import {validateState} from '../js/storage/validation.js';
import {renderManagement} from '../js/ui/management-screen.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const fresh=()=>createCareer({catalog,decisions,teamId:'licey',managerName:'Presupuesto de prueba'});
const club=career=>career.teams[career.manager.currentTeamUid];
const uid=name=>catalog.players.find(player=>player.name===name).playerUid;
const register=(career,playerUid,seasonCount,perSeasonPesos)=>
  registerRosterContract(career,playerUid,{seasonCount,perSeasonPesos});
const albert=uid('Albert Abreu'),francisco=uid('Francisco Mejía');
const validate=state=>validateState(state,{catalog,decisions});

test('B5.2 valida cada temporada de la renovación y acepta un acuerdo que agota el límite exacto',()=>{
  let career=register(fresh(),albert,1,350000);
  assert.ok(validate(career).ok);
  career=editPayrollBudget(career,2027,600000);
  career=editPayrollBudget(career,2029,400000);
  assert.throws(()=>register(career,albert,3,450000),/2029–30/);
  assert.equal(payrollForYear(club(career),2027),0n);
  assert.throws(()=>editPayrollBudget(career,2026,349999),/ya comprometidos/);
  career=editPayrollBudget(career,2029,450000);
  career=register(career,albert,3,450000);
  assert.equal(payrollForYear(club(career),2026),350000n);
  assert.equal(payrollForYear(club(career),2029),450000n);
  const restored=JSON.parse(JSON.stringify(career));
  assert.ok(validate(restored).ok);
  const next=advanceCalendarSeason(restored,catalog.teams);
  assert.equal(club(next).payrollBudgets[2027],600000);
  assert.equal(payrollForYear(club(next),2027),450000n);
  assert.throws(()=>editPayrollBudget(next,2026,500000),/horizonte/);
  assert.match(renderManagement({career:next},String),/RD\$150,000/);
});

test('B5.2 distingue límite cero de temporada sin límite y rechaza importes incoherentes al importar',()=>{
  const original=fresh();
  let career=editPayrollBudget(original,2026,0);
  assert.throws(()=>register(career,albert,1,1),/supera el presupuesto/);
  assert.throws(()=>editPayrollBudget(career,2030,800),/horizonte/);
  assert.throws(()=>editPayrollBudget(career,2026,0.5),/pesos enteros/);
  career=editPayrollBudget(career,2026,null);
  assert.equal(club(career).payrollBudgets[2026],undefined);
  assert.equal(club(original).payrollBudgets,undefined);
  career=register(career,albert,1,Number.MAX_SAFE_INTEGER);
  career=register(career,francisco,1,Number.MAX_SAFE_INTEGER);
  assert.equal(payrollForYear(club(career),2026),2n*BigInt(Number.MAX_SAFE_INTEGER));
  assert.ok(validate(career).ok);
  const invalid=structuredClone(career);
  club(invalid).payrollBudgets[2026]=Number.MAX_SAFE_INTEGER;
  assert.ok(validate(invalid).errors.some(issue=>issue.code==='PAYROLL_BUDGET_EXCEEDED'));
  club(invalid).payrollBudgets={2027:'800'};
  assert.ok(validate(invalid).errors.some(issue=>issue.code==='PAYROLL_BUDGET'));
});
