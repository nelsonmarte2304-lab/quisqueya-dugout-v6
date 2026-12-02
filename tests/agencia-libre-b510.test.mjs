import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {normalizeName} from '../js/core/identities.js';
import {advanceCalendarSeason,seasonYear} from '../js/league/calendar-seasons.js';
import {careerProgressionForPlayer} from '../js/league/career-progression.js';
import {editPayrollBudget,payrollForYear} from '../js/league/roster-contracts.js';
import {editTrainingDay} from '../js/league/training-plan.js';
import {assessFreeAgentOffer,availableFreeAgents,signFreeAgent} from '../js/league/free-agency.js';
import {validateState} from '../js/storage/validation.js';
import {FREE_AGENTS} from '../data/draft/free-agents-2026.js';
import {renderFreeAgency,renderFreeAgentRows} from '../js/ui/free-agency-screen.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const fresh=()=>createCareer({managerName:'Prueba de agencia libre',teamId:'licey',catalog,decisions});
const uid=FREE_AGENTS.find(player=>player.name==='Dailoui Abad').uid;
const club=career=>career.teams[career.manager.currentTeamUid];
const check=career=>assert.deepEqual(validateState(career,{catalog,decisions}).errors,[]);
const terms={seasonCount:2,perSeasonPesos:250000};

test('B5.10 confirma una contraoferta y añade el jugador a la reserva y la nómina de la carrera',()=>{
  const original=fresh(),year=seasonYear(original.universe.seasonLabel);
  const snapshot=structuredClone(original);
  assert.equal(availableFreeAgents(original).length,34);
  assert.equal(new Set(FREE_AGENTS.map(agent=>normalizeName(agent.name))).size,34);
  const offer=assessFreeAgentOffer(original,uid,terms);
  assert.equal(offer.counter,true);
  assert.equal(offer.responseTerms.perSeasonPesos,313500);
  assert.deepEqual(original,snapshot);
  const signed=signFreeAgent(original,uid,terms,offer.responseTerms);
  assert.equal(signed.players[uid].sourceTeamId,null);
  assert.equal(signed.players[uid].legacyRatings,null);
  assert.equal(signed.players[uid].listedPosition,'P');
  assert.ok(club(signed).candidatePlayerUids.includes(uid));
  assert.ok(!club(signed).weeklyRosterUids.includes(uid));
  assert.equal(payrollForYear(club(signed),year),313500n);
  assert.equal(payrollForYear(club(signed),year+1),313500n);
  assert.equal(availableFreeAgents(signed).length,33);
  assert.throws(()=>signFreeAgent(signed,uid,terms,offer.responseTerms),/no está disponible/);
  check(JSON.parse(JSON.stringify(signed)));
  const broken=structuredClone(signed);
  delete club(broken).rosterContracts[uid];
  assert.ok(validateState(broken,{catalog,decisions}).errors.some(issue=>issue.code==='FREE_AGENT_CONTRACT'));
  delete broken.universe.freeAgentSignings;
  assert.ok(validateState(broken,{catalog,decisions}).errors.some(issue=>issue.code==='FREE_AGENT_SIGNINGS'));
});

test('B5.10 no firma si la oferta cambia o un presupuesto futuro queda corto',()=>{
  const career=fresh(),year=seasonYear(career.universe.seasonLabel);
  const offer=assessFreeAgentOffer(career,uid,terms);
  const capped=editPayrollBudget(career,year+1,300000);
  const snapshot=structuredClone(capped);
  assert.equal(assessFreeAgentOffer(capped,uid,terms).blockedYear,year+1);
  assert.throws(()=>signFreeAgent(capped,uid,terms,offer.responseTerms),/presupuesto/);
  assert.throws(()=>signFreeAgent(career,uid,{...terms,seasonCount:1},offer.responseTerms),/condiciones cambiaron/);
  assert.deepEqual(capped,snapshot);
});

test('B5.10 conserva el fichaje al avanzar y excluye las prácticas previas y las otras ediciones',()=>{
  let career=fresh();
  const [first,second]=career.universe.rosterCalendar.map(round=>round.date);
  const complete=(career,date)=>editTrainingDay(editTrainingDay(career,date,{field:'activity',value:'pitching'}),date,{field:'completed',value:true});
  career=complete(career,first);
  const accepted={seasonCount:1,perSeasonPesos:450000};
  const offer=assessFreeAgentOffer(career,uid,accepted);
  assert.equal(offer.counter,false);
  career=signFreeAgent(career,uid,accepted,offer.responseTerms);
  const practice=career=>careerProgressionForPlayer(career,career.players[uid]).find(row=>row.activity==='pitching').practice;
  assert.equal(practice(career),0);
  career=complete(career,second);
  assert.equal(practice(career),2);
  const next=advanceCalendarSeason(career,catalog.teams);
  check(next);
  assert.ok(club(next).candidatePlayerUids.includes(uid));
  assert.equal(practice(next),2);
  assert.deepEqual(availableFreeAgents(next),[]);
});

test('B5.10.1 permite consultar y filtrar la lista histórica sin carrera y en temporadas posteriores',()=>{
  const career=fresh();
  for(const opened of [null,advanceCalendarSeason(career,catalog.teams)]){
    const view=renderFreeAgency({career:opened,agencyQuery:''},value=>String(value??''));
    assert.match(view,/34 agentes libres en la lista histórica/);
    assert.match(view,/id="agency-search"/);
    assert.doesNotMatch(view,/data-act="agency-open"/);
    const filtered=renderFreeAgentRows(opened,'nicolas de la cruz',String,false);
    assert.match(filtered,/1 agente libre en la lista histórica/);
    assert.match(filtered,/Nicolás de la Cruz/);
    assert.doesNotMatch(filtered,/Dailoui Abad/);
  }
  assert.match(renderFreeAgency({career,agencyQuery:''},String),/data-act="agency-open"/);
});
