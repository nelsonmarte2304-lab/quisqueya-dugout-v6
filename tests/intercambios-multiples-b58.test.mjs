import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {advanceCalendarSeason,careerForCalendarSeason,seasonYear} from '../js/league/calendar-seasons.js';
import {editPayrollBudget,registerRosterContract,payrollForYear} from '../js/league/roster-contracts.js';
import {editTradeDraft} from '../js/league/trade-draft.js';
import {assessTradeDraft} from '../js/league/trade-evaluation.js';
import {executeTrade} from '../js/league/trade-execution.js';
import {tradePlayerGroups} from '../js/league/trade-player-groups.js';
import {validateState} from '../js/storage/validation.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const fresh=()=>createCareer({managerName:'Prueba de intercambio múltiple',teamId:'licey',catalog,decisions});
const uid=name=>catalog.players.find(player=>player.name===name).playerUid;
const pack=(offered,requested)=>({offeredUids:offered.map(uid),requestedUids:requested.map(uid)});
const own='team_licey',rival='team_escogido';
const trade=(career,proposal)=>executeTrade(editTradeDraft(career,proposal));
const check=career=>assert.deepEqual(validateState(career,{catalog,decisions}).errors,[]);
const assess=career=>assessTradeDraft(career,career.teams[own]);
const asTeam=(career,teamUid)=>({...career,manager:{...career.manager,currentTeamUid:teamUid}});

test('B5.8 valida el máximo por equipo y la pertenencia sin mezclar rivales ni repetir identidades',()=>{
  const career=fresh();
  const {offeredUids,requestedUids}=pack(['Sergio Alcántara','Albert Abreu'],['Junior Lake']);
  for(const draft of [
    {offeredUids:[],requestedUids},
    {offeredUids,requestedUids:[]},
    {offeredUids:[offeredUids[0],offeredUids[0]],requestedUids},
    {offeredUids,requestedUids:[requestedUids[0],offeredUids[0]]},
    {offeredUids:Array(1),requestedUids},
    pack(['Sergio Alcántara','Albert Abreu','Nico Tellache','Emilio Bonifácio','Francisco Mejía'],['Junior Lake']),
    pack(['Sergio Alcántara'],['Junior Lake','Erik González','Greg Minier','Alex Colomé','Victor Santos']),
    pack(['Sergio Alcántara'],['Junior Lake','Luis González']),
    {offeredUid:offeredUids[0],requestedUids}
  ]){
    assert.throws(()=>editTradeDraft(career,draft),/uno a cuatro/);
    const malformed=structuredClone(career);
    malformed.teams[own].tradeDraft=draft;
    assert.ok(validateState(malformed,{catalog,decisions}).errors.some(issue=>issue.code==='TRADE_DRAFT'));
  }
});

test('B5.8 permite intercambios asimétricos y suma los contratos vigentes de cada paquete',()=>{
  const career=fresh(),year=seasonYear(career.universe.seasonLabel);
  const signed=registerRosterContract(career,uid('Emilio Bonifácio'),{seasonCount:2,perSeasonPesos:600000});
  const a=registerRosterContract(asTeam(signed,rival),uid('Alex Colomé'),{seasonCount:1,perSeasonPesos:400000});
  const b=asTeam(registerRosterContract(a,uid('Greg Minier'),{seasonCount:2,perSeasonPesos:350000}),own);
  const proposal=pack(['Emilio Bonifácio'],['Alex Colomé','Greg Minier']);
  const prepared=editTradeDraft(b,proposal);
  const assessment=assess(prepared);
  assert.equal(assessment.outcome,'interested');
  assert.equal(assessment.offeredScore,17);
  assert.equal(assessment.requestedScore,5);
  assert.deepEqual(assessment.payroll.map(row=>[row.own.projected,row.rival.projected]),[
    [750000n,600000n],[350000n,600000n]
  ]);
  const capped=editPayrollBudget(prepared,year,700000);
  assert.equal(assess(capped).outcome,'over-budget');
  assert.throws(()=>executeTrade(capped),/nóminas/);
  const next=executeTrade(prepared);
  assert.ok(proposal.requestedUids.every(playerUid=>next.teams[own].candidatePlayerUids.includes(playerUid)));
  assert.ok(proposal.requestedUids.every(playerUid=>Object.hasOwn(next.teams[own].rosterContracts,playerUid)));
  assert.equal(payrollForYear(next.teams[own],year),750000n);
  assert.equal(payrollForYear(next.teams[rival],year+1),600000n);
  check(next);
  const twoForOne=assess(editTradeDraft(career,pack(['Emilio Bonifácio','Kevin Alcántara'],['Junior Lake'])));
  assert.equal(twoForOne.outcome,'interested');
  assert.equal(twoForOne.offeredScore,37);
  assert.equal(twoForOne.requestedScore,17);
});

test('B5.8 conserva un intercambio anterior y permite confirmar cuatro por cuatro en la siguiente temporada',()=>{
  const older=trade(fresh(),{offeredUid:uid('Sergio Alcántara'),requestedUid:uid('Junior Lake')});
  const archiveLabel=older.universe.seasonLabel;
  const career=advanceCalendarSeason(older,catalog.teams);
  const proposal=pack(['Emilio Bonifácio','Francisco Mejía','Ronny Mauricio','Albert Abreu'],
    ['Erik González','Sócrates Brito','Franchy Cordero','Alex Colomé']);
  const next=trade(career,proposal);
  check(JSON.parse(JSON.stringify(next)));
  assert.equal(next.universe.tradeHistory[0],older.universe.tradeHistory[0]);
  assert.deepEqual(tradePlayerGroups(next.universe.tradeHistory[1]),proposal);
  const restored=careerForCalendarSeason(next,archiveLabel);
  for(const playerUid of proposal.offeredUids){
    assert.ok(next.teams[rival].candidatePlayerUids.includes(playerUid));
    assert.ok(restored.teams[own].candidatePlayerUids.includes(playerUid));
  }
  for(const playerUid of proposal.requestedUids){
    assert.ok(next.teams[own].candidatePlayerUids.includes(playerUid));
    assert.ok(restored.teams[rival].candidatePlayerUids.includes(playerUid));
  }
  assert.ok(restored.teams[own].candidatePlayerUids.includes(uid('Junior Lake')));
  const malformed=structuredClone(next);
  malformed.universe.tradeHistory[1].requestedUids.push(uid('Sergio Alcántara'));
  assert.ok(validateState(malformed,{catalog,decisions}).errors.some(issue=>issue.code==='TRADE_HISTORY'));
});
