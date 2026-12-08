import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {makeScoutingMatch} from '../js/engine/scouting-match.js';
import {validatePhysicalBundle,PHYSICAL_RATING_KEYS} from '../js/engine/physical-profiles.js';
import {applyMatchAction,validateMatch} from '../js/engine/match-engine.js';
import {simulateDemoContact} from '../js/engine/contact-model.js';
import {renderLabScreen,handleLabAction} from '../js/ui/lab-screen.js';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
const json=p=>JSON.parse(readFileSync(join(root,p),'utf8'));
const catalog=json('data/catalogo_v6_base.json'),scouting=json('data/simulation/perfiles_t061_b25.json'),physical=json('data/simulation/atributos_fisicos_b255.json');
const make=(phys=physical)=>makeScoutingMatch({matchId:'lab-b255-real-001',homeTeamId:'licey',awayTeamId:'aguilas',catalog,scouting,physicalData:phys,regulationInnings:1});
const immediate=m=>{const s=applyMatchAction(m,{type:'START_MATCH'});const hit=applyMatchAction(s,{type:'RESOLVE_PITCH',outcome:'FAIR_CONTACT',demoForcedContact:true});return applyMatchAction(hit,{type:'SIMULATE_CONTACT'});};

test('B2.5.5 catálogo de 381 jugadores físicos con identificadores íntegros',()=>{
 assert.equal(Object.keys(physical.players).length,catalog.players.length);
 assert.equal(validatePhysicalBundle(catalog,scouting,physical),true);
 assert.equal(physical.gameplayEnabled,false);
 assert.equal(physical.sourceCoverage.sourceRows,4660);
 for(const p of catalog.players){
   const row=physical.players[p.playerUid];
   assert.equal(row.name,p.name);assert.equal(row.teamId,p.sourceTeamId);
   for(const k of PHYSICAL_RATING_KEYS){assert(Number.isInteger(row.values[k].value));assert(row.values[k].value>=0&&row.values[k].value<=99);assert(row.values[k].sourceClass);}
 }
});
test('B2.5.5 fuentes y distribución no reportan verificaciones inexistentes',()=>{
 assert.equal(physical.distribution.glove.T061_PROVISIONAL,131);
 assert.equal(physical.distribution.speed.LIDOM_INDIRECT_PROXY,73);
 assert.equal(physical.distribution.speed.LEGACY_NON_VERIFIED,28);
 assert.equal(physical.distribution.speed.POSITION_FALLBACK,280);
 assert.equal(physical.distribution.arm.POSITION_FALLBACK,353);
 assert.equal(physical.distribution.reach.COMPOSITE_PROXY,381);
});
test('B2.5.5 identidad histórica ambigua permanece sin asociar estadísticas',()=>{
 const row=Object.values(physical.players).find(x=>x.name==='Deury Carrasco');assert(row);
 assert.equal(row.historicalEvidence.playerId,null);
 assert.deepEqual(row.historicalEvidence.recentSeasons,[]);
});
test('B2.5.5 protege el catálogo y decisión individual; rechaza alteraciones de origen y rating',()=>{
 const row=Object.entries(physical.players).find(([,v])=>v.protectedDecision);
 assert(row);
 const incorrect=structuredClone(physical);incorrect.players[row[0]].name='Nombre alterado';
 assert.throws(()=>validatePhysicalBundle(catalog,scouting,incorrect),/identidad/);
 incorrect.players[row[0]].name=row[1].name;incorrect.players[row[0]].values.speed.value=111;
 assert.throws(()=>validatePhysicalBundle(catalog,scouting,incorrect),/rating físico/);
});
test('B2.5.5 seis franquicias y treinta enfrentamientos contienen 20 perfiles físicos autónomos',()=>{
 for(const home of catalog.teams)for(const away of catalog.teams){
  if(home.id===away.id)continue;
  const m=makeScoutingMatch({matchId:`lab-b255-${home.id}-${away.id}`,catalog,scouting,physicalData:physical,homeTeamId:home.id,awayTeamId:away.id});
  assert.equal(Object.keys(m.scouting.physicalProfiles).length,20);assert.equal(validateMatch(m).ok,true);
  const all=[...m.teams.home.lineup,...m.teams.away.lineup].map(p=>p.playerUid);
  for(const uid of all){assert(m.scouting.physicalProfiles[uid].ratings.speed>0);assert.equal(physical.players[uid].protectedDecision,false);}
 }
});
test('B2.5.5 contacto real registra defensores con valores distintos por jugador',()=>{
 const m=immediate(make());const contact=m.events.findLast(e=>e.type==='CONTACT_COMPLETED');
 assert.equal(validateMatch(m).ok,true);
 assert.equal(contact.model,'B256_POSITIONED_PROVISIONAL');
 assert.equal(contact.contact.measurement,'SIMULATED_NOT_OBSERVED');
 assert.equal(contact.contact.calibratedForLidom,false);
 assert.equal(contact.contact.defensiveAttributes,'T061_LEGACY_LIDOM_INDIRECT_POSITION_FALLBACK');
 assert(contact.contact.fielderName);assert(contact.contact.fielderPosition);
 const chosen=m.scouting.physicalProfiles[contact.contact.fielderUid];assert(chosen);
 assert.equal(contact.contact.defenderRangeDemo,chosen.ratings.reach);
 assert.equal(contact.contact.defenderGloveDemo,chosen.ratings.glove);
 assert.equal(contact.contact.defenderArmDemo,chosen.ratings.arm);
});
test('B2.5.5 poder individual cambia mph, sin alterar seis consumos RNG ni ángulo',()=>{
 const opts={rngState:171,bases:{first:null,second:null,third:null},outs:0,fieldingSide:'home',battingSide:'away'};
 const low=simulateDemoContact({...opts,physical:{batter:{speed:55,power:40},fielders:[{uid:'a',name:'Defensor A',position:'OF',ratings:{reach:60,glove:60,arm:60}}]}});
 const high=simulateDemoContact({...opts,physical:{batter:{speed:55,power:90},fielders:[{uid:'a',name:'Defensor A',position:'OF',ratings:{reach:60,glove:60,arm:60}}]}});
 assert(high.contact.exitVelocityMph>low.contact.exitVelocityMph);
 assert.equal(high.rngState,low.rngState);
 assert.equal(high.contact.launchAngleDeg,low.contact.launchAngleDeg);
});
test('B2.5.5 alcance individual modifica probabilidad de fildeo',()=>{
 const base={rngState:222,bases:{first:null,second:null,third:null},outs:0,fieldingSide:'home',battingSide:'away'};
 const physical={batter:{power:60,speed:60},fielders:[{uid:'a',name:'Defensor A',position:'OF',ratings:{reach:36,glove:60,arm:60}}]};
 const low=simulateDemoContact({...base,physical});
 physical.fielders[0].ratings.reach=88;
 const high=simulateDemoContact({...base,physical});
 assert(high.contact.fieldingChanceDemo>low.contact.fieldingChanceDemo);
 assert.equal(high.contact.defenderRangeDemo,88);
 assert.equal(low.contact.defenderRangeDemo,36);
});
test('B2.5.5 velocidad del corredor en segunda influye en avance; no usa velocidad del bateador',()=>{
 const bases={first:null,second:{playerUid:'runner'},third:null};
 let found=false;
 for(let seed=1;seed<20000;seed++){
  const opts={rngState:seed,bases,outs:0,fieldingSide:'home',battingSide:'away'};
  const physical={batter:{power:55,speed:65},fielders:[{uid:'p',name:'A',position:'OF',ratings:{reach:48,glove:60,arm:60}}],runnerSpeeds:{second:25}};
  const slow=simulateDemoContact({...opts,physical});
  physical.runnerSpeeds.second=95;
  const fast=simulateDemoContact({...opts,physical});
  if(slow.outcome==='SINGLE'&&slow.advance.secondScores!==fast.advance.secondScores){
   assert.equal(slow.advance.secondScores,false);assert.equal(fast.advance.secondScores,true);
   assert.equal(slow.contact.battingSpeedUsed,fast.contact.battingSpeedUsed);found=true;break;
  }
 }
 assert.equal(found,true,'No se halló caso reproducible que distinga velocidades de corredores');
});
test('B2.5.5 partido nuevo es repetible y se conserva al serializar',()=>{
 const first=immediate(make()),second=immediate(make());
 assert.deepEqual(first,second);
 const again=JSON.parse(JSON.stringify(first));assert.equal(validateMatch(again).ok,true);
 assert.deepEqual(again.scouting.physicalProfiles,first.scouting.physicalProfiles);
});
test('B2.5.5 guardado viejo sin capa B2.5.5 conserva motor provisional anterior',()=>{
 const old=immediate(make(null)),evt=old.events.findLast(x=>x.type==='CONTACT_COMPLETED');
 assert.equal(evt.model,'B252_SCOUTING_PROVISIONAL');
 assert.equal(validateMatch(old).ok,true);
 const restored=JSON.parse(JSON.stringify(old));assert.equal(validateMatch(restored).ok,true);
});
test('B2.5.5 acción rápida y UI muestra atributos reales del modelo de simulación',async()=>{
 const model={labMatch:make(),catalog,scoutingData:scouting,physicalData:physical};
 await handleLabAction(model,'lab-contact-auto');
 const html=renderLabScreen(model);assert.match(html,/Atributos físicos de SIMULACIÓN/);
 assert.match(html,/462 \/ 462/);assert.match(html,/Velocidad de salida/);assert.match(html,/Ángulo de salida/);
 assert.match(html,/Defensor provisional/);
 assert.match(html,/B256_POSITIONED_PROVISIONAL|TRAYECTORIA \+ POSICIONES PROVISIONALES/);
 assert.match(html,/data-act="lab-contact-auto"/);
});
