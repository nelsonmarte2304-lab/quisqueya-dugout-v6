import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {buildPositionAwareLineup,validatePositionReferences,positionEligibility,ALIGNMENT_B257,POSITION_MODEL_B257} from '../js/engine/position-aware-alignment.js';
import {makeScoutingMatch} from '../js/engine/scouting-match.js';
import {applyMatchAction,validateMatch} from '../js/engine/match-engine.js';
import {renderLabScreen,handleLabAction} from '../js/ui/lab-screen.js';
import {simulatePositionedContact} from '../js/engine/positioned-contact-model.js';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
const file=p=>readFileSync(join(root,p));
const read=p=>JSON.parse(file(p));
const catalog=read('data/catalogo_v6_base.json'),scouting=read('data/simulation/perfiles_t061_b25.json'),physical=read('data/simulation/atributos_fisicos_b255.json'),positions=read('data/simulation/posiciones_secundarias_b257.json');
const make=(home='licey',away='aguilas',options={})=>makeScoutingMatch({matchId:'lab-b257-positioned',catalog,scouting,physicalData:physical,positionsData:positions,homeTeamId:home,awayTeamId:away,positioningRules:'B257',...options});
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
const makeFiltered=(teamId,pos,home='licey',away='aguilas',options={})=>{
 const b=withoutNatural(teamId,pos);
 return {b,match:makeScoutingMatch({matchId:'lab-b257-positioned',catalog:b.catalog,scouting:b.scouting,physicalData:b.physical,positionsData:b.positions,homeTeamId:home,awayTeamId:away,positioningRules:'B257',...options})};
};
const one=m=>applyMatchAction(applyMatchAction(applyMatchAction(m,{type:'START_MATCH'}),{type:'RESOLVE_PITCH',outcome:'FAIR_CONTACT',demoForcedContact:true}),{type:'SIMULATE_CONTACT'});

test('B2.5.7 referencias secundarias reproducibles, con fuente íntegra y sin activar LIDOM jugable',()=>{
 assert.equal(validatePositionReferences(catalog,positions),true);
 assert.equal(positions.gameplayEnabled,false);
 assert.equal(createHash('sha256').update(file('data/legacy/rosters_iniciales_3_3.json')).digest('hex'),positions.source.sha256);
 assert(positions.linkedPlayers>0&&positions.linkedPlayers<catalog.players.length);
 execFileSync(process.execPath,['tools/build-positions-b257.mjs','--check'],{cwd:root});
});
test('B2.5.7 posiciones primarias, secundarias sin verificar y emergencias son clases distintas',()=>{
 assert.equal(positionEligibility('OF',[], 'CF').class,'PRIMARY');
 assert.equal(positionEligibility('SS',['2B'],'2B').class,'SECONDARY_UNVERIFIED');
 assert.equal(positionEligibility('SS',[],'2B').class,'EMERGENCY');
 assert.equal(positionEligibility('DH',[],'C').class,'FORBIDDEN_CATCHER');
 assert.equal(positionEligibility('C',[],'C').class,'PRIMARY');
 assert.equal(positionEligibility('C',[],'DH').class,'DH_ONLY');
});
test('B2.5.7 no asigna a cualquiera como catcher aunque sea necesario completar 9 plazas',()=>{
 const team=catalog.teams[0];const candidates=scouting.players.filter(p=>p.teamId===team.id&&p.type==='B'&&!p.protectedDecision&&Number.isInteger(p.partialAttributes.contacto));
 const noCatch=candidates.filter(p=>physical.players[p.playerUid]?.position!=='C'&&!positions.players[p.playerUid]?.secondaryPositions?.includes('C'));
 assert(noCatch.length>=9);
 const pitcher=scouting.players.find(p=>p.teamId===team.id&&p.type==='P'&&!p.protectedDecision&&Number.isInteger(p.partialAttributes.control));
 assert.throws(()=>buildPositionAwareLineup({candidates:noCatch,pitcherUid:pitcher.playerUid,physicalData:physical,positionReferences:positions}),/no hay receptor apto/);
});
test('B2.5.7 selección global de 9 desde 21+ candidatos corrige preselección por confianza',()=>{
 for(const t of catalog.teams){
  const away=catalog.teams.find(x=>x.id!==t.id);
  const m=make(t.id,away.id);
  const a=m.scouting.defensiveAlignments.home;
  assert.equal(a.kind,ALIGNMENT_B257);
  assert.equal(m.scouting.defensivePositioningModel,POSITION_MODEL_B257);
  assert(a.assignments.length===9);
  assert(a.assignments.find(x=>x.role==='C').eligibility!=='EMERGENCY');
  assert.equal(a.assignments.find(x=>x.role==='DH').penalty,null);
  assert.equal(a.assignments.find(x=>x.role==='DH').eligibility,'DH_ONLY');
  assert.equal(validateMatch(m).ok,true);
 }
});
test('B2.5.7 Licey: ausencia de 1B apto genera una excepción identificada con penalización',()=>{
 const a=makeFiltered('licey','1B','licey').match.scouting.defensiveAlignments.home;
 const first=a.assignments.find(x=>x.role==='1B');
 assert.equal(first.eligibility,'EMERGENCY');
 assert(first.penalty.reachPct>=.2&&first.penalty.glovePct>=.2);
 assert.equal(a.numberOutOfPosition,1);
 assert(a.assignments.filter(x=>x.role==='C'&&x.listedPosition==='C').length===1);
});
test('B2.5.7 Estrellas: usa secundaria documentada V3.3 sin verificar, evita emergencia',()=>{
 const a=makeFiltered('estrellas','2B','estrellas','licey').match.scouting.defensiveAlignments.home;
 const second=a.assignments.find(x=>x.role==='2B');
 assert.equal(second.eligibility,'SECONDARY_UNVERIFIED');
 assert.equal(second.sourceClass,'V33_LEGACY_SECONDARY_UNVERIFIED');
 assert.equal(a.numberOutOfPosition,0);
 assert(a.numberSecondaries>=1);
});
test('B2.5.7 no inventa fuera de posición si el equipo tiene alternativas primarias',()=>{
 for(const team of ['aguilas','escogido','gigantes','toros']){
  const a=make(team,'licey').scouting.defensiveAlignments.home;
  assert.equal(a.numberOutOfPosition,0,team);
  assert(a.assignments.filter(x=>x.role!=='DH').every(x=>x.eligibility==='PRIMARY'||x.eligibility==='SECONDARY_UNVERIFIED'));
 }
});
test('B2.5.7 30 enfrentamientos posibles con P, receptor apto, cuadro completo, sin duplicaciones y DH fuera',()=>{
 for(const h of catalog.teams)for(const a of catalog.teams)if(h.id!==a.id){
  const m=make(h.id,a.id);assert.equal(validateMatch(m).ok,true);
  for(const side of ['home','away']){
   const align=m.scouting.defensiveAlignments[side];
   assert.equal(align.roleToUid.P,m.teams[side].pitcherUid);
   assert.equal(new Set(Object.values(align.roleToUid)).size,10);
   assert.equal(align.assignments.find(x=>x.role==='C').listedPosition,'C');
   assert.equal(align.assignments.filter(x=>x.role==='DH').length,1);
   assert.equal(align.numberOutOfPosition,align.assignments.filter(x=>x.eligibility==='EMERGENCY').length);
  }
 }
});
test('B2.5.7 la penalización reduce alcance, guante y brazo usados, no altera ratings originales',()=>{
 const f=(role,overrides={})=>({uid:role,name:role,assignedRole:role,listedPosition:role,ratings:{reach:85,glove:80,arm:75},provenance:{},...overrides});
 const base=['P','C','1B','2B','3B','SS','LF','CF','RF','DH'].map(x=>f(x));
 const upgraded=structuredClone(base);
 const emergency=upgraded.find(x=>x.assignedRole==='1B');
 emergency.listedPosition='SS';emergency.assignmentEligibility='EMERGENCY';emergency.assignmentPenalty=positionEligibility('SS',[],'1B').penalty;
 const simulate=fielders=>simulatePositionedContact({rngState:1,bases:{first:null,second:null,third:null},outs:0,fieldingSide:'home',battingSide:'away',physical:{batter:{power:45,speed:55},fielders,runnerSpeeds:{}}});
 let found=false;
 for(let seed=1;seed<900;seed++){
  const fn=fielders=>simulatePositionedContact({rngState:seed,bases:{first:null,second:null,third:null},outs:0,fieldingSide:'home',battingSide:'away',physical:{batter:{power:45,speed:55},fielders,runnerSpeeds:{}}});
  const normal=fn(base),penalized=fn(upgraded);
  if(penalized.contact.fielderAssignedRole!=='1B')continue;
  assert(penalized.contact.defenderRangeDemo<normal.contact.defenderRangeDemo);
  assert(penalized.contact.defenderGloveDemo<normal.contact.defenderGloveDemo);
  assert(penalized.contact.defenderArmDemo<normal.contact.defenderArmDemo);
  assert(penalized.contact.fieldingChanceDemo<normal.contact.fieldingChanceDemo);
  assert.equal(penalized.contact.defensiveRatingsBeforePenalty.arm,75);
  assert.equal(emergency.ratings.arm,75);
  assert.equal(penalized.contact.positionEligibility,'EMERGENCY');
  found=true;break;
 }
 assert.equal(found,true);
});
test('B2.5.7 nuevos eventos llevan el modelo y la procedencia de puesto sin alterar el conteo de pitcheos',()=>{
 const before=applyMatchAction(applyMatchAction(make(),{type:'START_MATCH'}),{type:'RESOLVE_PITCH',outcome:'FAIR_CONTACT',demoForcedContact:true});
 const next=applyMatchAction(before,{type:'SIMULATE_CONTACT'});
 const e=next.events.findLast(x=>x.type==='CONTACT_COMPLETED');
 assert.equal(next.pitchCounts.home,before.pitchCounts.home);
 assert.equal(e.model,'B257_POSITION_AWARE_PROVISIONAL');
 assert.equal(e.contact.measurement,'SIMULATED_NOT_OBSERVED');
 assert(e.contact.positionEligibility);
 assert.equal(validateMatch(next).ok,true);
});
test('B2.5.7 validación rechaza cuadro de catcher manipulado y penalización omitida',()=>{
 const m=makeFiltered('licey','1B').match;const a=structuredClone(m);
 a.scouting.defensiveAlignments.home.assignments.find(x=>x.role==='1B').penalty=null;
 assert.equal(validateMatch(a).ok,false);
 const b=structuredClone(m);
 b.scouting.defensiveAlignments.home.assignments.find(x=>x.role==='C').eligibility='EMERGENCY';
 assert.equal(validateMatch(b).ok,false);
 assert.equal(validateMatch(m).ok,true);
});
test('B2.5.7 partidas nuevas mantienen integridad tras guardado y recuperación',()=>{
 const m=one(make());
 const restored=JSON.parse(JSON.stringify(m));
 assert.equal(validateMatch(restored).ok,true);
 assert.deepEqual(m.scouting.defensiveAlignments,restored.scouting.defensiveAlignments);
});
test('B2.5.7 partidas B2.5.6 sin referencias siguen usando su asignador anterior sin penalización nueva',()=>{
 const m=makeScoutingMatch({matchId:'lab-legacy-b256',catalog,scouting,physicalData:physical,homeTeamId:'licey',awayTeamId:'aguilas'});
 assert.equal(m.scouting.defensivePositioningModel,'B256_POSITIONING_EXPERIMENTAL_v1');
 assert.equal(m.scouting.defensiveAlignments.home.kind,'B256_PROVISIONAL_ALIGNMENT_v1');
 assert.equal(validateMatch(one(m)).ok,true);
});
test('B2.5.7 pantalla muestra posiciones, excepciones, castigos y contacto de un clic',async()=>{
 const {b,match}=makeFiltered('licey','1B');
 const model={labMatch:match,catalog:b.catalog,scoutingData:b.scouting,physicalData:b.physical,positionsData:b.positions};
 await handleLabAction(model,'lab-contact-auto');
 const html=renderLabScreen(model);
 for(const phrase of ['BLOQUE 2.5.10','EXCEPCIÓN PENALIZADA','Secundarias no verificadas','Alcance −24%','guante −22%','brazo −18%','Batazos simulados · velocidad y ángulo','Simular batazo + fildeo (1 clic · PROVISIONAL)'])assert(html.includes(phrase),phrase);
 assert(html.includes('Designado (no fildea)'));
});
test('B2.5.7 referencias secundarios con jugador de otro equipo son rechazadas',()=>{
 const fake=structuredClone(positions),uid=Object.keys(fake.players)[0];fake.players[uid].teamId='otro';
 assert.throws(()=>validatePositionReferences(catalog,fake),/mal vinculada/);
});
