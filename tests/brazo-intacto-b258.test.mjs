import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,join} from 'node:path';
import {makeScoutingMatch} from '../js/engine/scouting-match.js';
import {validateMatch,applyMatchAction} from '../js/engine/match-engine.js';
import {positionEligibility,positionEligibilityB258,POSITION_MODEL_B258,ALIGNMENT_B258,POSITION_MODEL_B257,ALIGNMENT_B257} from '../js/engine/position-aware-alignment.js';
import {simulatePositionedContact} from '../js/engine/positioned-contact-model.js';
import {renderLabScreen,handleLabAction} from '../js/ui/lab-screen.js';
const dir=dirname(dirname(fileURLToPath(import.meta.url)));
const load=f=>JSON.parse(readFileSync(join(dir,f),'utf8'));
const catalog=load('data/catalogo_v6_base.json');
const scouting=load('data/simulation/perfiles_t061_b25.json');
const physical=load('data/simulation/atributos_fisicos_b255.json');
const positions=load('data/simulation/posiciones_secundarias_b257.json');
const make=(home='licey',away='aguilas',opts={})=>makeScoutingMatch({matchId:'lab-b258-arm-test',catalog,scouting,physicalData:physical,positionsData:positions,homeTeamId:home,awayTeamId:away,...opts});
const withoutNatural=(teamId,pos)=>{
 const drop=new Set(catalog.players.filter(p=>p.sourceTeamId===teamId&&p.listedPosition===pos).map(p=>p.playerUid));
 const filteredPlayers=catalog.players.filter(p=>!drop.has(p.playerUid));
 const filteredPositions=Object.fromEntries(Object.entries(positions.players).filter(([u])=>!drop.has(u)));
 return {
  catalog:{...catalog,players:filteredPlayers},
  scouting:{...scouting,players:scouting.players.filter(p=>!drop.has(p.playerUid))},
  physical:{...physical,sourceCoverage:{...physical.sourceCoverage,canonicalPlayers:filteredPlayers.length},players:Object.fromEntries(Object.entries(physical.players).filter(([u])=>!drop.has(u)))},
  positions:{...positions,linkedPlayers:Object.keys(filteredPositions).length,players:filteredPositions}
 };
};
const makeFiltered=(teamId,pos,home='licey',away='aguilas',opts={})=>{
 const b=withoutNatural(teamId,pos);
 return {b,match:makeScoutingMatch({matchId:'lab-b258-arm-test',catalog:b.catalog,scouting:b.scouting,physicalData:b.physical,positionsData:b.positions,homeTeamId:home,awayTeamId:away,...opts})};
};
const completed=m=>applyMatchAction(applyMatchAction(applyMatchAction(m,{type:'START_MATCH'}),{type:'RESOLVE_PITCH',outcome:'FAIR_CONTACT',demoForcedContact:true}),{type:'SIMULATE_CONTACT'});

test('B2.5.8 las posiciones naturales no reciben penalización y ARM permanece igual',()=>{
 for(const role of ['C','1B','2B','3B','SS','LF','CF','RF']){
  const a=positionEligibilityB258(role,[],role);
  assert.equal(a.class,'PRIMARY');assert.equal(a.penalty,null);
 }
});

test('B2.5.8 secundarias y emergencias conservan 100% de fuerza ARM; mantienen alcance y guante reducidos',()=>{
 const secondary=positionEligibilityB258('SS',['2B'],'2B'),emergency=positionEligibilityB258('SS',[],'1B');
 assert.equal(secondary.class,'SECONDARY_UNVERIFIED');
 assert.deepEqual(secondary.penalty,{reachPct:.045,glovePct:.05,armPct:0});
 assert.equal(emergency.class,'EMERGENCY');
 assert.deepEqual(emergency.penalty,{reachPct:.24,glovePct:.22,armPct:0});
 assert.equal(positionEligibility('SS',[],'1B').penalty.armPct,.18,'B257 remains available for old saves');
});

test('B2.5.8 30 encuentros nuevos de 6 equipos tienen referencia B258, campo válido y ARM sin castigo',()=>{
 for(const h of catalog.teams)for(const a of catalog.teams)if(h.id!==a.id){
  const match=make(h.id,a.id);
  assert.equal(match.scouting.defensivePositioningModel,POSITION_MODEL_B258);
  assert.equal(validateMatch(match).ok,true,`${h.id} vs ${a.id}`);
  for(const side of ['home','away']){
   const align=match.scouting.defensiveAlignments[side];
   assert.equal(align.kind,ALIGNMENT_B258);
   assert(align.assignments.every(rec=>rec.penalty===null||rec.penalty.armPct===0));
   assert.equal(align.assignments.find(r=>r.role==='C').eligibility,'PRIMARY');
   assert.equal(align.assignments.find(r=>r.role==='DH').penalty,null);
  }
 }
});

test('B2.5.8 Licey mantiene emergencia 1B, Estrellas secundaria 2B y ninguno reduce ARM',()=>{
 const a=makeFiltered('licey','1B').match.scouting.defensiveAlignments.home.assignments.find(x=>x.role==='1B');
 assert.equal(a.eligibility,'EMERGENCY');assert.deepEqual(a.penalty,{reachPct:.24,glovePct:.22,armPct:0});
 const e=makeFiltered('estrellas','2B','estrellas','licey').match.scouting.defensiveAlignments.home.assignments.find(x=>x.role==='2B');
 assert.equal(e.eligibility,'SECONDARY_UNVERIFIED');assert.deepEqual(e.penalty,{reachPct:.045,glovePct:.05,armPct:0});
});

test('B2.5.8 el motor de contacto reduce alcance y guante pero nunca el brazo efectivo del defensor',()=>{
 const f=role=>({uid:role,name:role,assignedRole:role,listedPosition:role,ratings:{reach:90,glove:80,arm:76},provenance:{}});
 const base=['P','C','1B','2B','3B','SS','LF','CF','RF','DH'].map(f);
 const altered=structuredClone(base),first=altered.find(x=>x.assignedRole==='1B');
 first.listedPosition='SS';first.assignmentEligibility='EMERGENCY';first.assignmentPenalty=positionEligibilityB258('SS',[],'1B').penalty;
 const simulate=(fielders,seed)=>simulatePositionedContact({rngState:seed,bases:{first:null,second:null,third:null},outs:0,fieldingSide:'home',battingSide:'away',physical:{batter:{power:50,speed:55},fielders,runnerSpeeds:{}}});
 let matched=0;
 for(let seed=1;seed<2000;seed++){
  const original=simulate(base,seed),emergency=simulate(altered,seed);
  if(emergency.contact.fielderAssignedRole!=='1B')continue;
  assert.equal(emergency.contact.defenderArmDemo,original.contact.defenderArmDemo);
  assert.equal(emergency.contact.defenderArmDemo,76);
  assert(emergency.contact.defenderRangeDemo<original.contact.defenderRangeDemo);
  assert(emergency.contact.defenderGloveDemo<original.contact.defenderGloveDemo);
  assert.equal(emergency.contact.positionPenalty.armPct,0);
  assert.equal(emergency.contact.defensiveRatingsBeforePenalty.arm,76);
  matched++;
  if(matched===10)break;
 }
 assert.equal(matched,10);
 assert.equal(first.ratings.arm,76);
});

test('B2.5.8 evento de contacto y sus ratings persistidos conservan ARM íntegro',()=>{
 const match=make();
 const future=completed(match);
 const event=future.events.findLast(e=>e.type==='CONTACT_COMPLETED');
 assert.equal(event.model,'B258_POSITION_AWARE_ARM_INTACT_PROVISIONAL');
 assert.equal(event.contact.measurement,'SIMULATED_NOT_OBSERVED');
 if(event.contact.positionPenalty){
  assert.equal(event.contact.defenderArmDemo,event.contact.defensiveRatingsBeforePenalty.arm);
  assert.equal(event.contact.positionPenalty.armPct,0);
 }
 assert.equal(validateMatch(JSON.parse(JSON.stringify(future))).ok,true);
});

test('B2.5.8 comprobación de integridad rechaza modificar una penalización de brazo o borrar su procedencia',()=>{
 const original=makeFiltered('licey','1B').match,altered=structuredClone(original);
 const first=altered.scouting.defensiveAlignments.home.assignments.find(x=>x.eligibility==='EMERGENCY');
 assert(first);
 first.penalty.armPct=.18;
 assert.equal(validateMatch(altered).ok,false);
 const missing=structuredClone(original);
 delete missing.scouting.defensiveAlignments.home.assignments.find(x=>x.eligibility==='EMERGENCY').penalty.armPct;
 assert.equal(validateMatch(missing).ok,false);
 assert.equal(validateMatch(original).ok,true);
});

test('B2.5.8 partidas históricas B2.5.7 se validan y sus acciones conservan el motor de ese guardado',()=>{
 const legacy=makeFiltered('licey','1B','licey','aguilas',{positioningRules:'B257'}).match;
 assert.equal(legacy.scouting.defensivePositioningModel,POSITION_MODEL_B257);
 assert.equal(legacy.scouting.defensiveAlignments.home.kind,ALIGNMENT_B257);
 const record=legacy.scouting.defensiveAlignments.home.assignments.find(x=>x.eligibility==='EMERGENCY');
 assert.equal(record.penalty.armPct,.18);
 assert.equal(validateMatch(JSON.parse(JSON.stringify(legacy))).ok,true);
 assert.equal(validateMatch(completed(legacy)).ok,true);
});

test('B2.5.8 muestra ARM intacto, tabla y botón; genera el primer batazo sin problemas',async()=>{
 const {b,match}=makeFiltered('licey','1B');
 const model={labMatch:match,catalog:b.catalog,scoutingData:b.scouting,physicalData:b.physical,positionsData:b.positions};
 let html=renderLabScreen(model);
 for(const label of ['BLOQUE 2.5.10','EXCEPCIÓN PENALIZADA','brazo 0% (ARM intacto)','ARM conserva su fuerza original','Simular batazo + fildeo (1 clic · PROVISIONAL)'])assert(html.includes(label),label);
 assert(!html.includes('brazo −18%'));
 await handleLabAction(model,'lab-contact-auto');
 html=renderLabScreen(model);
 assert(html.includes('Batazos simulados · velocidad y ángulo'));
 assert.equal(validateMatch(model.labMatch).ok,true);
});

test('B2.5.8 no convierte datos provisionales en estadísticas oficiales ni habilita carrera LIDOM',()=>{
 const game=make();
 assert.equal(positions.gameplayEnabled,false);
 assert.equal(physical.gameplayEnabled,false);
 assert.equal(load('data/simulation/politica_atributos.json').gameplayEnabled,false);
 assert.equal(game.scouting.mode,'T061_EXPERIMENTAL_ONLY');
 assert(game.scouting.limitations.includes('NO CAREER GAMEPLAY'));
});
