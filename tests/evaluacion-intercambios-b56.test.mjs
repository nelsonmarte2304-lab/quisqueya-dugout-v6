import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {seasonYear} from '../js/league/calendar-seasons.js';
import {editPayrollBudget,registerRosterContract} from '../js/league/roster-contracts.js';
import {editTradeDraft} from '../js/league/trade-draft.js';
import {assessTradeDraft} from '../js/league/trade-evaluation.js';
import {availableFreeAgents,assessFreeAgentOffer,signFreeAgent} from '../js/league/free-agency.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const fresh=()=>createCareer({managerName:'Prueba respuesta rival',teamId:'licey',catalog,decisions});
const uid=name=>catalog.players.find(player=>player.name===name).playerUid;
const juniorLake=uid('Junior Lake');
const club=career=>career.teams[career.manager.currentTeamUid];
const withDraft=(career,name)=>editTradeDraft(career,{offeredUid:uid(name),requestedUid:juniorLake});
const assess=career=>assessTradeDraft(career,club(career));

test('B14.9 evalúa el OVR oficial desde la perspectiva del rival sin mutar el borrador',()=>{
  const original=fresh();
  const stronger=withDraft(original,'Sergio Alcántara');
  const snapshot=structuredClone(stronger);
  const accepted=assess(stronger);
  assert.equal(accepted.outcome,'interested');
  assert.equal(accepted.offeredScore,80);
  assert.equal(accepted.requestedScore,77);
  assert.deepEqual(stronger,snapshot);
  assert.deepEqual(assess(JSON.parse(JSON.stringify(stronger))),accepted);
  const changedWithOvr=assess(withDraft(original,'Albert Abreu'));
  assert.equal(changedWithOvr.outcome,'interested');
  assert.equal(changedWithOvr.offeredScore,81);
  const declined=assess(withDraft(original,'Andrew Pérez'));
  assert.equal(declined.outcome,'declined');
  assert.equal(declined.offeredScore,69);
  assert.throws(()=>assess(original),/borrador válido/);
});

test('B14.9 evalúa a quien tiene OVR oficial y deja pendiente al agente libre sin OVR',()=>{
  const drafted=withDraft(fresh(),'Kevin Alcántara');
  const assessment=assess(drafted);
  assert.equal(assessment.outcome,'interested');
  assert.equal(assessment.offeredScore,80);
  assert.equal(assessment.requestedScore,77);
  assert.equal(drafted.players[uid('Kevin Alcántara')].legacyRatings,null);
  const initial=fresh(),agent=availableFreeAgents(initial).find(player=>player.name==='Dailoui Abad');
  const terms={seasonCount:1,perSeasonPesos:350000};
  const {responseTerms}=assessFreeAgentOffer(initial,agent.uid,terms);
  const signed=signFreeAgent(initial,agent.uid,terms,responseTerms);
  const pending=assess(editTradeDraft(signed,{offeredUid:agent.uid,requestedUid:juniorLake}));
  assert.equal(pending.outcome,'pending-ratings');
  assert.equal(pending.offeredScore,null);
  assert.equal(pending.requestedScore,77);
});

test('B5.6 prioriza los límites de ambos equipos y detecta excesos en temporadas futuras',()=>{
  const original=fresh(),year=seasonYear(original.universe.seasonLabel);
  const rival=catalog.teams.find(team=>team.id==='escogido');
  const asRival=career=>({...career,manager:{...career.manager,currentTeamUid:rival.teamUid}});
  const restoreManager=career=>({...career,manager:original.manager});
  const signed=registerRosterContract(original,uid('Sergio Alcántara'),{seasonCount:2,perSeasonPesos:350000});
  const limited=restoreManager(editPayrollBudget(asRival(signed),year+1,300000));
  const assessment=assess(withDraft(limited,'Sergio Alcántara'));
  assert.equal(assessment.outcome,'over-budget');
  assert.deepEqual(assessment.overBudget,[{season:year+1,teamName:rival.name}]);
  const rivalSigned=restoreManager(registerRosterContract(asRival(original),juniorLake,{seasonCount:1,perSeasonPesos:150000}));
  const ownLimited=editPayrollBudget(rivalSigned,year,100000);
  assert.deepEqual(assess(withDraft(ownLimited,'Kevin Alcántara')).overBudget,[{season:year,teamName:club(original).name}]);
  const equalLimit=editPayrollBudget(ownLimited,year,150000);
  assert.equal(assess(withDraft(equalLimit,'Kevin Alcántara')).outcome,'interested');
});
