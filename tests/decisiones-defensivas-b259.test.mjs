import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {makeScoutingMatch} from '../js/engine/scouting-match.js';
import {makeDemoMatch,applyMatchAction,validateMatch} from '../js/engine/match-engine.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
import {renderLabScreen,handleLabAction} from '../js/ui/lab-screen.js';
import {DEFENSIVE_DECISIONS_B259,plannedThrowRouteB259,defensiveParticipationB259,decideRunnerThrowB259,buildDefensiveSequenceB259} from '../js/engine/defensive-decisions-b259.js';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
const load=f=>JSON.parse(readFileSync(join(root,f),'utf8'));
const catalog=load('data/catalogo_v6_base.json'),scouting=load('data/simulation/perfiles_t061_b25.json'),physical=load('data/simulation/atributos_fisicos_b255.json'),positions=load('data/simulation/posiciones_secundarias_b257.json');
const make=(home='licey',away='aguilas',options={})=>makeScoutingMatch({matchId:'lab-b259-fielding',catalog,scouting,physicalData:physical,positionsData:positions,homeTeamId:home,awayTeamId:away,positioningRules:'B259',...options});
const start=m=>applyMatchAction(m,{type:'START_MATCH'});
const contact=s=>applyMatchAction(applyMatchAction(s,{type:'RESOLVE_PITCH',outcome:'FAIR_CONTACT',demoForcedContact:true}),{type:'SIMULATE_CONTACT'});
const bases=()=>({first:null,second:null,third:null});
const runner=(id,speed=60)=>({playerUid:id,automatic:false,responsiblePitcherUid:'pitch',speed});
const fixtureAlignment={roleToUid:{P:'p',C:'c','1B':'a','2B':'b','3B':'d',SS:'s',LF:'l',CF:'f',RF:'r',DH:'h'}};
const contactFixture={fielderAssignedRole:'CF',defenderArmDemo:60,estimatedDistanceFt:268};
const profiles={r1:{ratings:{speed:72}},r2:{ratings:{speed:64}}};
const runPlan=(opts={})=>decideRunnerThrowB259({outcome:'SINGLE',bases:{...bases(),second:runner('r2')},outs:1,
 contact:contactFixture,physicalProfiles:profiles,alignment:fixtureAlignment,rngState:123456,...opts});

test('B259 habilita la política solamente en nuevas exhibiciones; 30 enfrentamientos mantienen ARM íntegro',()=>{
 for(const h of catalog.teams)for(const a of catalog.teams)if(h.id!==a.id){
  const m=make(h.id,a.id);
  assert.equal(m.scouting.defensiveDecisionModel,DEFENSIVE_DECISIONS_B259);
  assert.equal(m.scouting.defensivePositioningModel,'B258_POSITION_AWARE_ARM_INTACT_v1');
  assert.equal(validateMatch(m).ok,true);
  for(const side of ['home','away']){
   const align=m.scouting.defensiveAlignments[side];
   assert(align.assignments.every(x=>x.penalty===null||x.penalty.armPct===0));
   assert.equal(align.assignments.find(x=>x.role==='C').listedPosition,'C');
   assert.equal(align.assignments.find(x=>x.role==='DH').eligibility,'DH_ONLY');
  }
 }
});
test('B259 conserva los guardados B258 y B257 sin activar la política nueva',()=>{
 for(const version of ['B258','B257']){
  const old=make('licey','aguilas',{positioningRules:version});
  assert.equal(old.scouting.defensiveDecisionModel,undefined);
  const played=contact(start(old));
  assert.equal(played.events.some(e=>e.type==='DEFENSIVE_SEQUENCE'),false);
  assert.equal(validateMatch(JSON.parse(JSON.stringify(played))).ok,true);
 }
});
test('B259 rutas de tiro dependen del primer defensor: 4-6-3, 5-4-3, 1-4-3 y 3U',()=>{
 assert.equal(plannedThrowRouteB259({outcome:'DOUBLE_PLAY',firstRole:'2B'}).notation,'4-6-3');
 assert.equal(plannedThrowRouteB259({outcome:'DOUBLE_PLAY',firstRole:'3B'}).notation,'5-4-3');
 assert.equal(plannedThrowRouteB259({outcome:'DOUBLE_PLAY',firstRole:'P'}).notation,'1-4-3');
 assert.equal(plannedThrowRouteB259({outcome:'GROUND_OUT',firstRole:'1B'}).notation,'3U');
 assert.equal(plannedThrowRouteB259({outcome:'FIELDING_ERROR',firstRole:'SS'}).notation,'E6');
 assert.equal(plannedThrowRouteB259({outcome:'FLY_OUT',firstRole:'CF'}).notation,'F8');
});
test('B259 cada doble matanza acredita dos putouts y asistencias de los jugadores realmente asignados',()=>{
 const p=defensiveParticipationB259({outcome:'DOUBLE_PLAY',firstRole:'SS',alignment:fixtureAlignment});
 assert.equal(p.notation,'6-4-3');
 assert.equal(p.participants.reduce((n,x)=>n+x.PO,0),2);
 assert.equal(p.participants.reduce((n,x)=>n+x.A,0),2);
 assert(p.participants.some(x=>x.uid==='s'&&x.A===1));
 assert(p.participants.some(x=>x.uid==='b'&&x.PO===1&&x.A===1));
 assert(p.participants.some(x=>x.uid==='a'&&x.PO===1));
 assert(!p.participants.some(x=>x.uid==='h'));
});
test('B259 rodado a primera sin tiro acredita out sin asistencia',()=>{
 const p=defensiveParticipationB259({outcome:'GROUND_OUT',firstRole:'1B',alignment:fixtureAlignment});
 assert.equal(p.participants.length,1);assert.equal(p.participants[0].PO,1);assert.equal(p.participants[0].A,0);
});
test('B259 un error se atribuye al defensor real y no al shortstop por defecto',()=>{
 const p=defensiveParticipationB259({outcome:'FIELDING_ERROR',firstRole:'LF',alignment:fixtureAlignment});
 assert.equal(p.notation,'E7');assert.equal(p.participants[0].uid,'l');assert.equal(p.participants[0].E,1);
});
test('B259 tiro a home puede ser seguro, out o corredor conservador según semilla',()=>{
 let safe=null,out=null,hold=null;
 for(let seed=1;seed<20000&&(!safe||!out||!hold);seed++){
  const p=runPlan({rngState:seed});
  if(p.decision.outcome==='SAFE')safe=p;
  if(p.decision.outcome==='OUT')out=p;
  if(p.decision.outcome==='HOLD')hold=p;
 }
 assert(safe&&out&&hold);
 assert(safe.advance.secondScores&&!safe.advance.secondCaughtHome);
 assert(out.advance.secondCaughtHome&&!out.advance.secondScores);
 assert.equal(hold.throwParticipation,null);
 assert.equal(out.throwParticipation.toRole,'C');
 for(const p of [safe,out,hold]){
  assert.equal(p.decision.armPenaltyApplied,0);
  assert.equal(p.decision.fielderArmUsed,60);
  assert.equal(p.decision.runnerSpeedUsed,64);
  assert.notEqual(p.rngState,p.decision.riskRoll);
 }
});
test('B259 no inventa intento de avance sin corredores o en jonrón',()=>{
 const a=decideRunnerThrowB259({outcome:'SINGLE',bases:bases(),outs:0,contact:contactFixture,physicalProfiles:profiles,alignment:fixtureAlignment,rngState:123});
 assert.equal(a.decision,null);assert.equal(a.rngState,123);
 const b=decideRunnerThrowB259({outcome:'HOME_RUN',bases:{...bases(),first:runner('r1')},outs:0,contact:contactFixture,physicalProfiles:profiles,alignment:fixtureAlignment,rngState:123});
 assert.equal(b.decision,null);
});
test('B259 brazo afecta la decisión sin modificar fuerza física ni atribuir precisión inexistente',()=>{
 const low=runPlan({contact:{...contactFixture,defenderArmDemo:25},rngState:1282});
 const high=runPlan({contact:{...contactFixture,defenderArmDemo:95},rngState:1282});
 assert(low.decision.attemptProbabilityDemo>high.decision.attemptProbabilityDemo);
 assert(low.decision.safeProbabilityDemo>high.decision.safeProbabilityDemo);
 assert.equal(high.decision.fielderArmUsed,95);
 assert.equal(low.decision.fielderArmUsed,25);
});
test('B259 tiro fallido no inventa asistencia/putout; tiro con out sí los acredita',()=>{
 const bare=buildDefensiveSequenceB259({outcome:'SINGLE',contact:contactFixture,alignment:fixtureAlignment});
 assert.equal(bare.participants.length,0);
 const safe=buildDefensiveSequenceB259({outcome:'SINGLE',contact:contactFixture,alignment:fixtureAlignment,throwParticipation:{fromRole:'CF',toRole:'C',fromUid:'f',toUid:'c',caught:false}});
 assert.equal(safe.participants.length,0);
 const caught=buildDefensiveSequenceB259({outcome:'SINGLE',contact:contactFixture,alignment:fixtureAlignment,throwParticipation:{fromRole:'CF',toRole:'C',fromUid:'f',toUid:'c',caught:true}});
 assert.equal(caught.participants.find(p=>p.uid==='f').A,1);
 assert.equal(caught.participants.find(p=>p.uid==='c').PO,1);
});
test('B259 el primer contacto registra la secuencia defensiva y mantiene el conteo de lanzamientos',()=>{
 const before=start(make());const done=contact(before);
 const seq=done.events.find(e=>e.type==='DEFENSIVE_SEQUENCE');
 const pitch=done.events.find(e=>e.type==='PITCH_RESOLVED');
 assert(seq&&seq.simulationOnly&&seq.nonOfficial&&seq.model===DEFENSIVE_DECISIONS_B259);
 assert.equal(done.events.filter(e=>e.type==='PITCH_RESOLVED').length,1);
 assert.equal(done.pitchCounts.home,1);assert(pitch.demoForcedContact);
 const box=buildBoxScore(done);
 assert.equal(box.fielding.home.PO,seq.participants.reduce((n,x)=>n+x.PO,0));
 assert.equal(box.fielding.home.A,seq.participants.reduce((n,x)=>n+x.A,0));
 assert.equal(validateMatch(done).ok,true);
});
test('B259 prueba end-to-end de corredores reales en segunda: tiro, out, bases y box score',()=>{
 let template=start(make());
 template=applyMatchAction(template,{type:'RESOLVE_PLAY',outcome:'DOUBLE'}); // corredor real en 2B
 let caught=null,safe=null;
 for(let seed=1;seed<=7000&&(!caught||!safe);seed++){
  const seeded={...template,rngState:seed};
  const after=contact(seeded),d=after.events.findLast(e=>e.type==='BASE_RUNNING_DECISION');
  if(d?.outcome==='OUT'&&!caught)caught=after;
  if(d?.outcome==='SAFE'&&!safe)safe=after;
 }
 assert(caught&&safe,'Debe existir un tiro seguro y un out reproducibles con 7,000 semillas.');
 const attempted=caught.events.findLast(e=>e.type==='BASE_RUNNING_DECISION');
 assert.equal(attempted.targetBase,'home');
 assert(caught.events.some(e=>e.type==='RUNNER_RETIRED'&&e.reason==='OUT_ON_THROW_AFTER_HIT'));
 assert(caught.events.some(e=>e.type==='OUT_RECORDED'&&e.reason==='OUT_ON_THROW_AFTER_HIT'));
 assert.equal(caught.bases.second,null);
 const scoreCaught=buildBoxScore(caught),scoreSafe=buildBoxScore(safe);
 assert.equal(scoreCaught.battingTotals.away.H,2);
 assert.equal(scoreSafe.battingTotals.away.H,2);
 assert.equal(scoreCaught.fielding.home.A>=1,true);
 assert.equal(scoreCaught.fielding.home.PO>=1,true);
 assert.equal(validateMatch(caught).ok,true);
 assert.equal(validateMatch(safe).ok,true);
 assert.equal(validateMatch(JSON.parse(JSON.stringify(caught))).ok,true);
});
test('B259 la política de guardado se valida y se rechaza si se manipula',()=>{
 const m=make();m.scouting.defensiveDecisionModel='FALSE_OFFICIAL_MODE';
 assert.equal(validateMatch(m).ok,false);
 const clean=make();clean.scouting.defensivePositioningModel='B257_POSITION_AWARE_EXPERIMENTAL_v1';
 assert.equal(validateMatch(clean).ok,false);
});
test('B259 el botón de la UI crea una exhibición con nuevo motor y muestra tiros y anotación individual',async()=>{
 const model={labMatch:makeDemoMatch({matchId:'lab-demo-test'}),catalog,scoutingData:scouting,physicalData:physical,positionsData:positions,scoutingHome:'licey',scoutingAway:'aguilas'};
 await handleLabAction(model,'lab-scout-new');
 assert.equal(model.labMatch.rules.regulationInnings,1);
 await handleLabAction(model,'lab-scout-new-long');
 assert.equal(model.labMatch.rules.regulationInnings,9);
 assert.equal(validateMatch(JSON.parse(JSON.stringify(model.labMatch))).ok,true);
 assert.equal(model.labMatch.scouting.defensiveDecisionModel,DEFENSIVE_DECISIONS_B259);
 let html=renderLabScreen(model);
 assert(html.includes('Bloque 2.5.9 · decisiones defensivas y corredores'));
 await handleLabAction(model,'lab-contact-auto');
 html=renderLabScreen(model);
 for(const phrase of ['decisiones defensivas', 'Tiros simulados','Fildeo de','VELOCIDAD DE SALIDA','ÁNGULO DE SALIDA','ARM conserva su valor físico íntegro'])assert(html.includes(phrase),phrase);
 assert.equal(validateMatch(model.labMatch).ok,true);
});
test('B259 30 exhibiciones completas terminan sin violar bases, carreras ni ARM',()=>{
 let total=0,throwDecisions=0,advanced=0;
 for(const home of catalog.teams)for(const away of catalog.teams)if(home.id!==away.id){
  let s=start(make(home.id,away.id));let i=0;
  for(;i<450&&s.status!=='FINISHED';i++){
   s=contact(s);
   if(s.events.some(e=>e.type==='BASE_RUNNING_DECISION'))advanced++;
  }
  assert.equal(s.status,'FINISHED',`${home.id}/${away.id} excede límite de 450`);
  assert.equal(validateMatch(s).ok,true);
  const b=buildBoxScore(s);
  assert.equal(b.battingTotals.away.R,s.score.away);
  assert.equal(b.battingTotals.home.R,s.score.home);
  for(const side of ['home','away']){
   assert.equal(b.fielding[side].A,Object.values(b.fielding[side].players).reduce((n,p)=>n+p.A,0));
   assert.equal(b.fielding[side].PO,Object.values(b.fielding[side].players).reduce((n,p)=>n+p.PO,0));
  }
  throwDecisions+=s.events.filter(e=>e.type==='BASE_RUNNING_DECISION').length;
  total++;
 }
 assert.equal(total,30);
 assert(throwDecisions>0);
 assert(advanced>0);
});
test('B259 información real y simulada siguen separadas; política oficial deshabilitada',()=>{
 assert.equal(load('data/simulation/politica_atributos.json').gameplayEnabled,false);
 assert.equal(physical.gameplayEnabled,false);
 assert.equal(positions.gameplayEnabled,false);
 assert.equal(make().scouting.mode,'T061_EXPERIMENTAL_ONLY');
});

test('B259 el doble play puede completarse o fallar por el brazo del relevo y la velocidad del bateador',async()=>{
 const {resolveDoublePlayAttemptB259}=await import('../js/engine/defensive-decisions-b259.js');
 const sample={outcome:'DOUBLE_PLAY',contact:{fielderAssignedRole:'SS',defenderArmDemo:55},alignment:fixtureAlignment,
  physicalProfiles:{b:{ratings:{arm:62}},hitter:{ratings:{speed:68}}},batterUid:'hitter',rngState:0};
 let complete=null,late=null;
 for(let seed=1;seed<3000&&(!complete||!late);seed++){
  const a=resolveDoublePlayAttemptB259({...sample,rngState:seed});
  if(a.decision.completed)complete=a;else late=a;
 }
 assert(complete&&late);
 assert.equal(complete.outcome,'DOUBLE_PLAY');assert.equal(complete.decision.outsExpected,2);
 assert.equal(late.outcome,'FIELDERS_CHOICE');assert.equal(late.decision.outsExpected,1);
 assert.equal(late.decision.pivotRole,'2B');assert.equal(late.decision.pivotArmUsed,62);
 assert.equal(late.decision.physicalArmPenaltyApplied,0);
 const slow=resolveDoublePlayAttemptB259({...sample,physicalProfiles:{b:{ratings:{arm:95}},hitter:{ratings:{speed:25}}},rngState:10});
 const fast=resolveDoublePlayAttemptB259({...sample,physicalProfiles:{b:{ratings:{arm:25}},hitter:{ratings:{speed:95}}},rngState:10});
 assert(slow.decision.completionProbabilityDemo>fast.decision.completionProbabilityDemo);
});

test('B259 motor integral diferencia doble play completado y tiro tarde sin inventar outs',()=>{
 let template=start(make());template=applyMatchAction(template,{type:'RESOLVE_PLAY',outcome:'SINGLE'});
 const examples={};
 for(let seed=1;seed<18000&&(!examples.yes||!examples.no);seed++){
  const result=contact({...template,rngState:seed});
  const decision=result.events.findLast(e=>e.type==='DOUBLE_PLAY_DECISION');
  if(!decision)continue;
  examples[decision.completed?'yes':'no']=result;
 }
 assert(examples.yes&&examples.no,'Debe haber un intento completado y otro tardío.');
 for(const kind of ['yes','no']){
  const s=examples[kind],d=s.events.findLast(e=>e.type==='DOUBLE_PLAY_DECISION');
  const seq=s.events.findLast(e=>e.type==='DEFENSIVE_SEQUENCE');
  const box=buildBoxScore(s);
  assert.equal(seq.outcome,d.completed?'DOUBLE_PLAY':'FIELDERS_CHOICE');
  assert.equal(seq.outsPlanned,d.completed?2:1);
  assert.equal(s.outs,d.completed?2:1);
  assert.equal(seq.participants.reduce((n,p)=>n+p.PO,0),d.completed?2:1);
  assert.equal(box.fielding.home.PO,d.completed?2:1);
  assert.equal(validateMatch(s).ok,true);
 }
});

test('B259 los ponches acreditan putout al catcher sin reducir fuerza ARM',()=>{
 let s=start(make());
 for(let n=0;n<3;n++)s=applyMatchAction(s,{type:'RESOLVE_PITCH',outcome:'SWINGING_STRIKE'});
 const box=buildBoxScore(s),uid=s.scouting.defensiveAlignments.home.roleToUid.C;
 assert.equal(box.fielding.home.PO,1);
 assert.equal(box.fielding.home.players[uid].PO,1);
 assert.equal(s.outs,1);assert.equal(validateMatch(s).ok,true);
});

test('B259 entradas extras con corredor automático y walk-off no bloquean el anotador',()=>{
 let s=start(make());
 for(let n=0;n<6;n++)s=applyMatchAction(s,{type:'RESOLVE_PLAY',outcome:'OUT'});
 assert.equal(s.inning,2);
 assert(s.events.some(e=>e.type==='AUTOMATIC_RUNNER_PLACED'));
 for(let n=0;n<3;n++)s=applyMatchAction(s,{type:'RESOLVE_PLAY',outcome:'OUT'});
 assert.equal(s.half,'BOTTOM');
 s=applyMatchAction(s,{type:'RESOLVE_PLAY',outcome:'DOUBLE'});
 assert.equal(s.status,'FINISHED');
 assert.equal(s.winner,'home');
 const box=buildBoxScore(s);
 assert.equal(box.battingTotals.home.R,s.score.home);
 assert.equal(validateMatch(s).ok,true);
});

test('B259 semilla reproducible por ID impide repetir la misma secuencia en todas las exhibiciones',()=>{
 const a=make('licey','aguilas',{matchId:'lab-b259-seed-test-a'});
 const b=make('licey','aguilas',{matchId:'lab-b259-seed-test-a'});
 const c=make('licey','aguilas',{matchId:'lab-b259-seed-test-b'});
 assert.equal(a.rngState,b.rngState);
 assert.notEqual(a.rngState,c.rngState);
 assert.deepEqual(contact(start(a)),contact(start(b)));
 const previous=make('licey','aguilas',{matchId:'lab-b259-previous-seed',positioningRules:'B258'});
 assert.equal(previous.rngState,0x9e3779b9,'B258 conserva su semilla anterior');
});

function pendingWalkOffContact(innings=1){
 let s=start(make('licey','aguilas',{regulationInnings:innings}));
 for(const outcome of ['OUT','OUT','OUT','OUT','OUT','TRIPLE'])
  s=applyMatchAction(s,{type:'RESOLVE_PLAY',outcome});
 s=applyMatchAction(s,{type:'RESOLVE_PITCH',outcome:'HBP'});
 return applyMatchAction(s,{type:'RESOLVE_PITCH',outcome:'FAIR_CONTACT',demoForcedContact:true});
}

test('B2525 un tiro a otro corredor posterior al walk-off no da out ni créditos de fildeo',()=>{
 const before=pendingWalkOffContact();
 for(const [seed,rawOutcome,modeledThrow] of [[32,'SINGLE','OUT'],[845,'DOUBLE','OUT'],[657,'DOUBLE','SAFE']]){
  const done=applyMatchAction({...before,rngState:seed},{type:'SIMULATE_CONTACT'});
  const events=done.events.slice(before.events.length);
  const decision=events.find(e=>e.type==='BASE_RUNNING_DECISION');
  assert.equal(events.find(e=>e.type==='CONTACT_COMPLETED').outcome,rawOutcome);
  assert.equal(decision.outcome,modeledThrow);
  assert.equal(decision.ignoredAfterWalkOff,true);
  assert.ok(!events.some(e=>e.type==='OUT_RECORDED'||e.type==='RUNNER_RETIRED'));
  assert.equal(events.find(e=>e.type==='DEFENSIVE_SEQUENCE').throws.length,0);
  assert.deepEqual(done.score,{home:1,away:0});
  assert.equal(done.outs,2);
  assert.equal(done.events.at(-1).reason,'WALK_OFF');
  assert.equal(events.find(e=>e.type==='BALL_IN_PLAY').outcome,'SINGLE');
  const final=JSON.parse(JSON.stringify(done));
  assert.equal(validateMatch(final).ok,true);
  const box=buildBoxScore(final);
  assert.equal(box.battingTotals.home.R,1);
  assert.equal(box.fielding.away.PO,0);
  assert.equal(box.fielding.away.A,0);
  assert.equal(box.pitching.away[before.activePitchers.away].outs,2);
  assert.match(renderLabScreen({labMatch:final,catalog}),/Tiro sin efecto por la carrera ganadora/);
 }
});

test('B2525 el mismo tiro sí cuenta cuando la carrera no termina el partido',()=>{
 const before={...pendingWalkOffContact(2),rngState:32};
 const done=applyMatchAction(before,{type:'SIMULATE_CONTACT'});
 const events=done.events.slice(before.events.length);
 assert.equal(events.find(e=>e.type==='BASE_RUNNING_DECISION').ignoredAfterWalkOff,undefined);
 assert.equal(events.find(e=>e.type==='OUT_RECORDED').outs,3);
 assert.equal(done.score.home,1);
 assert.equal(done.inning,2);
 assert.equal(done.half,'TOP');
 const box=buildBoxScore(done);
 assert.equal(box.fielding.away.PO,1);
 assert.equal(box.fielding.away.A,1);
 assert.equal(box.pitching.away[before.activePitchers.away].outs,3);
});

test('B2526 reproduce ambos órdenes automáticos desde el laboratorio',async()=>{
 const pitcherRolesData=load('data/simulation/roles_lanzadores_b2512.json');
 for(const [timing,runs,outs,pitcherOuts] of [['TAG_FIRST',0,0,3],['RUN_FIRST',1,2,2]]){
  const model={labMatch:makeDemoMatch(),catalog,scoutingData:scouting,physicalData:physical,positionsData:positions,pitcherRolesData};
  await handleLabAction(model,'lab-time-play-example',timing);
  const s=JSON.parse(JSON.stringify(model.labMatch));
  const event=s.events.find(e=>e.type==='TIME_PLAY_RESOLVED_B2522');
  assert.equal(event.timing,timing);
  assert.equal(event.scripted,false);
  assert.equal(event.estimate.model,s.scouting.timePlayModel);
  assert.equal(s.score.home,runs);
  assert.equal(s.outs,outs);
  assert.equal(s.inning,runs?1:2);
  const box=buildBoxScore(s);
  assert.equal(box.battingTotals.home.R,runs);
  assert.equal(box.pitching.away[s.activePitchers.away].outs,pitcherOuts);
  assert.equal(box.fielding.away.PO,runs?0:1);
  assert.equal(box.fielding.away.A,runs?0:1);
  assert.match(renderLabScreen({...model,labMatch:s}),/Jugada de tiempo automática/);
 }
});

test('B2527 el ritmo rápido conserva la apelación automática y acredita una sola doble matanza',async()=>{
 const model={labMatch:makeDemoMatch(),catalog,scoutingData:scouting,physicalData:physical,positionsData:positions,
  pitcherRolesData:load('data/simulation/roles_lanzadores_b2512.json')};
 await handleLabAction(model,'lab-time-play-example','RETOUCH');
 const opened=JSON.parse(JSON.stringify(model.labMatch));
 assert.equal(opened.outs,2);
 assert.equal(opened.half,'TOP');
 assert.equal(opened.events.at(-1).type,'RETOUCH_APPEAL_OPENED_B2524');
 assert.equal(opened.events.at(-1).scripted,false);
 assert.equal(validateMatch(opened).ok,true);
 for(const [appeal,runs,base] of [['SUSTAINED',0,'3B'],['NO_APPEAL',1,'1B']]){
  model.labMatch=opened;
  await handleLabAction(model,'lab-retouch-appeal',appeal);
  const result=model.labMatch,box=buildBoxScore(result);
  const seq=result.events.findLast(e=>e.type==='DEFENSIVE_SEQUENCE');
  const defender=result.scouting.defensiveAlignments.home.roleToUid[base];
  assert.equal(result.score.away,runs);
  assert.equal(result.half,'BOTTOM');
  assert.equal(box.fielding.home.DP,1);
  assert.equal(box.fielding.home.PO,2);
  assert.equal(box.fielding.home.A,1);
  assert.equal(seq.participants.find(p=>p.uid===defender).PO,1);
 }
});
