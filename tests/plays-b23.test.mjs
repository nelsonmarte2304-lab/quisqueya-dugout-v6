import test from 'node:test';
import assert from 'node:assert/strict';
import {makeDemoMatch,applyMatchAction,assertValidMatch,validateMatch,activeBatter} from '../js/engine/match-engine.js';
import {simulateDemoContact,CONTACT_MODEL_VERSION} from '../js/engine/contact-model.js';
import {planAdvancedPlay} from '../js/engine/play-resolver.js';
import {renderLabScreen,handleLabAction} from '../js/ui/lab-screen.js';

const fresh=(seed=0x9e3779b9,id='lab-tests-b23')=>{const s=makeDemoMatch({matchId:id});s.rngState=seed;return applyMatchAction(s,{type:'START_MATCH'});};
const action=(s,type,outcome)=>applyMatchAction(s,{type,...(outcome?{outcome}:{})});
const play=(s,outcome)=>action(s,'RESOLVE_PLAY',outcome);
const runner=(s,outcome)=>action(s,'RUNNER_EVENT',outcome);
const outs=(s,n=3)=>{for(let i=0;i<n;i++)s=play(s,'OUT');return s;};
const loaded=()=>['SINGLE','SINGLE','SINGLE'].reduce(play,fresh());
const findPending=()=>{for(let i=0;i<200;i++){const x=action(fresh(i),'SIMULATE_PITCH');if(x.pendingContact)return x;}throw Error('No se encontró contacto DEMO.');};
const scoreEvents=s=>s.events.filter(e=>e.type==='RUN_SCORED');

test('B2.3: la planificación defensiva es pura e inmutable',()=>{
 let s=play(fresh(),'SINGLE');const original=structuredClone(s.bases);
 const plan=planAdvancedPlay({outcome:'DOUBLE_PLAY',occupied:s.bases,outs:s.outs,batter:activeBatter(s).playerUid,pitcherUid:s.activePitchers.home});
 assert.deepEqual(s.bases,original);assert.equal(plan.retired.length,2);assert.equal(plan.notation,'6-4-3');
});
test('doble play 6-4-3 retira exactamente a corredor y bateador, una PA, un lanzamiento',()=>{
 let s=play(fresh(),'SINGLE');const runnerUid=s.bases.first.playerUid;
 const before=s.pitchCounts.home,pa=s.plateAppearances.away;
 s=play(s,'DOUBLE_PLAY');assert.equal(s.outs,2);assert.equal(s.bases.first,null);
 assert.equal(s.pitchCounts.home,before+1);assert.equal(s.plateAppearances.away,pa+1);
 const defensive=s.events.find(e=>e.type==='DEFENSIVE_PLAY');
 assert.deepEqual(defensive.retired.map(x=>x.runnerUid),[runnerUid,s.teams.away.lineup[1].playerUid]);
 assert.equal(defensive.notation,'6-4-3');assert.equal(s.events.filter(e=>e.type==='OUT_RECORDED').length,2);
 assertValidMatch(s);
});
test('doble play con un out termina la media entrada sin cuatro outs',()=>{
 let s=play(fresh(),'OUT');s=play(s,'SINGLE');s=play(s,'DOUBLE_PLAY');
 assert.equal(s.half,'BOTTOM');assert.equal(s.inning,1);assert.equal(s.outs,0);
 assert.equal(s.events.filter(e=>e.type==='OUT_RECORDED').length,3);
});
test('doble play inválido se rechaza sin tocar el estado',()=>{
 const s=fresh(),before=structuredClone(s);
 assert.throws(()=>play(s,'DOUBLE_PLAY'),/Doble play/);assert.deepEqual(s,before);
 let b=play(s,'SINGLE');b=outs(b,2);assert.throws(()=>play(b,'DOUBLE_PLAY'),/Doble play/);
});
test('triple play 5-4-3 con corredores primera/segunda y cero outs',()=>{
 let s=play(play(fresh(),'SINGLE'),'SINGLE');const bat=activeBatter(s).playerUid;
 s=play(s,'TRIPLE_PLAY');assert.equal(s.half,'BOTTOM');assert.equal(s.outs,0);
 assert.equal(s.plateAppearances.away,3);
 const ev=s.events.find(e=>e.type==='DEFENSIVE_PLAY');assert.equal(ev.notation,'5-4-3');
 assert.equal(ev.outsOnPlay,3);assert.equal(ev.retired.at(-1).runnerUid,bat);
 assert.equal(s.score.away,0);assertValidMatch(s);
});
test('triple play no permitido con un out o sin corredor en segunda',()=>{
 assert.throws(()=>play(play(fresh(),'SINGLE'),'TRIPLE_PLAY'),/Triple play/);
 let s=play(fresh(),'OUT');s=play(s,'SINGLE');s=play(s,'SINGLE');
 assert.throws(()=>play(s,'TRIPLE_PLAY'),/Triple play/);
});
test('fielder choice retira al corredor forzado sin regalar un hit',()=>{
 let s=play(fresh(),'SINGLE');const r=s.bases.first.playerUid,batter=activeBatter(s).playerUid;
 s=play(s,'FIELDERS_CHOICE');assert.equal(s.outs,1);assert.equal(s.bases.first.playerUid,batter);
 assert.equal(s.events.find(e=>e.type==='DEFENSIVE_PLAY').hit,false);
 assert.equal(s.events.find(e=>e.type==='RUNNER_RETIRED').runnerUid,r);
});
test('error defensivo llena bases por avances forzados y reconoce carrera en llenas',()=>{
 let s=loaded();const before=structuredClone(s.bases),pitcher=s.activePitchers.home;
 s=play(s,'FIELDING_ERROR');assert.equal(s.score.away,1);
 assert.equal(s.bases.third.playerUid,before.second.playerUid);
 assert.equal(s.bases.second.playerUid,before.first.playerUid);
 assert.equal(s.bases.first.playerUid,s.teams.away.lineup[3].playerUid);
 assert.equal(scoreEvents(s)[0].responsiblePitcherUid,pitcher);
 const playLog=s.events.find(e=>e.type==='DEFENSIVE_PLAY');assert.equal(playLog.error,true);assert.equal(playLog.notation,'E6');
});
test('elevado de sacrificio anota desde tercera y acredita un out',()=>{
 let s=play(fresh(),'TRIPLE');const uid=s.bases.third.playerUid;
 s=play(s,'SAC_FLY');assert.equal(s.score.away,1);assert.equal(s.outs,1);
 assert.equal(scoreEvents(s)[0].runnerUid,uid);
 assert.equal(s.events.filter(e=>e.type==='PLATE_APPEARANCE_ENDED').length,2);
});
test('elevado de sacrificio inválido: dos outs o sin tercera',()=>{
 assert.throws(()=>play(fresh(),'SAC_FLY'),/Elevado de sacrificio/);
 let s=play(fresh(),'TRIPLE');s=outs(s,2);
 assert.throws(()=>play(s,'SAC_FLY'),/Elevado de sacrificio/);
});
test('toque de sacrificio mueve tres corredores y anota de tercera',()=>{
 let s=loaded();const prior=structuredClone(s.bases);
 s=play(s,'SAC_BUNT');assert.equal(s.outs,1);assert.equal(s.score.away,1);
 assert.equal(s.bases.third.playerUid,prior.second.playerUid);
 assert.equal(s.bases.second.playerUid,prior.first.playerUid);
 assert.equal(s.bases.first,null);
});
test('rodado, línea y elevado de out registran 1 out y ningún hit',()=>{
 for(const outcome of ['GROUND_OUT','LINE_OUT','FLY_OUT']){
  let s=play(fresh(),outcome);assert.equal(s.outs,1);assert.equal(s.score.away,0);
  assert.equal(s.events.find(e=>e.type==='DEFENSIVE_PLAY').hit,false);
 }
});
test('robo legal de segunda y tercera conserva conteo y turno',()=>{
 let s=play(fresh(),'SINGLE');s=action(s,'RESOLVE_PITCH','BALL');const count=structuredClone(s.count);
 const batter=activeBatter(s).playerUid,pitches=s.pitchCounts.home;
 s=runner(s,'STEAL_SECOND');assert.ok(s.bases.second);assert.equal(s.bases.first,null);
 s=runner(s,'STEAL_THIRD');assert.ok(s.bases.third);assert.deepEqual(s.count,count);
 assert.equal(activeBatter(s).playerUid,batter);assert.equal(s.pitchCounts.home,pitches);
});
test('atrapado robando tercera con dos outs cierra entrada sin PA extra',()=>{
 let s=play(fresh(),'DOUBLE');s=outs(s,2);
 const pa=s.plateAppearances.away;
 s=runner(s,'CAUGHT_STEALING_THIRD');
 assert.equal(s.half,'BOTTOM');assert.equal(s.outs,0);assert.equal(s.plateAppearances.away,pa);
 assert.equal(s.events.filter(e=>e.type==='OUT_RECORDED').length,3);
});
test('un destino ocupado bloquea robo y conserva estado',()=>{
 let s=play(play(fresh(),'SINGLE'),'SINGLE');const before=structuredClone(s);
 assert.throws(()=>runner(s,'STEAL_SECOND'),/destino.*ocupada/i);
 assert.deepEqual(s,before);
});
test('wild pitch / passed ball de laboratorio mueven corredores simultáneamente',()=>{
 for(const outcome of ['ADVANCE_ON_WILD_PITCH','ADVANCE_ON_PASSED_BALL']){
  let s=loaded();const prev=structuredClone(s.bases),pitches=s.pitchCounts.home;
  s=runner(s,outcome);assert.equal(s.score.away,1);
  assert.equal(s.bases.third.playerUid,prev.second.playerUid);
  assert.equal(s.bases.second.playerUid,prev.first.playerUid);
  assert.equal(s.bases.first,null);assert.equal(s.pitchCounts.home,pitches);
  assert.equal(s.events.find(e=>e.type==='RUNNER_EVENT').pitchCounted,false);
 }
});
test('un robo de home permite walkoff sin consumir la PA',()=>{
 let s=fresh();for(let i=0;i<16;i++)s=outs(s);
 s=outs(s);assert.equal(s.half,'BOTTOM');assert.equal(s.inning,9);
 s=play(s,'TRIPLE');const pa=s.plateAppearances.home;
 s=runner(s,'STEAL_HOME');assert.equal(s.status,'FINISHED');assert.equal(s.winner,'home');
 assert.equal(s.plateAppearances.home,pa);assert.equal(s.score.home,1);
});
test('contact-model B2.3 siempre devuelve trazas, geometría y resultado reconocido',()=>{
 let s=fresh();const original=structuredClone(s);
 const x=simulateDemoContact({rngState:s.rngState,bases:s.bases,outs:s.outs,fieldingSide:'home',battingSide:'away'});
 const y=simulateDemoContact({rngState:s.rngState,bases:s.bases,outs:s.outs,fieldingSide:'home',battingSide:'away'});
 assert.deepEqual(x,y);assert.deepEqual(s,original);assert.equal(x.contact.model,CONTACT_MODEL_VERSION);
 assert.equal(x.contact.rolls.length,6);assert.ok(x.contact.exitVelocityMph>=55&&x.contact.exitVelocityMph<=114);
 assert.ok(['GROUND','LINE','FLY','POPUP'].includes(x.contact.trajectory));
 assert.ok(['LEFT','CENTER','RIGHT'].includes(x.contact.sector));
});
test('modelo de contacto rechaza estados corruptos',()=>{
 const arg={rngState:1,bases:{first:null,second:null,third:null},outs:0,fieldingSide:'home',battingSide:'away'};
 assert.throws(()=>simulateDemoContact({...arg,rngState:-1}),/Semilla/);
 assert.throws(()=>simulateDemoContact({...arg,fieldingSide:'home',battingSide:'home'}),/Equipos/);
 assert.throws(()=>simulateDemoContact({...arg,outs:3}),/Situación/);
});
test('SIMULATE_CONTACT exige contacto pendiente y no admite doble resolución',()=>{
 let s=findPending(),pitches=s.pitchCounts.home;
 const original=structuredClone(s);
 s=applyMatchAction(s,{type:'SIMULATE_CONTACT'});
 assert.equal(s.pendingContact,null);assert.equal(s.pitchCounts.home,pitches);
 assert.ok(s.events.find(e=>e.type==='CONTACT_COMPLETED'&&e.model==='B23_DEMO'));
 assert.ok(s.events.find(e=>e.type==='BALL_IN_PLAY'&&e.contact?.model===CONTACT_MODEL_VERSION));
 assert.deepEqual(original.pendingContact,findPending().pendingContact);
 assert.throws(()=>applyMatchAction(s,{type:'SIMULATE_CONTACT'}),/contacto válido pendiente/);
 assertValidMatch(s);
});
test('contacto ya pendiente impide acciones de corredores',()=>{
 const s=findPending(),original=structuredClone(s);
 assert.throws(()=>runner(s,'STEAL_SECOND'),/pendiente/);
 assert.deepEqual(s,original);
});
test('pausar, serializar y cargar un contacto pendiente B2.3 conserva RNG',()=>{
 let s=findPending();s=action(s,'PAUSE_MATCH');const json=JSON.parse(JSON.stringify(s));
 assert.equal(validateMatch(json).ok,true);s=action(json,'RESUME_MATCH');
 const first=applyMatchAction(s,{type:'SIMULATE_CONTACT'});
 const second=applyMatchAction(s,{type:'SIMULATE_CONTACT'});
 assert.deepEqual(first,second);assertValidMatch(first);
});
test('laboratorio expone las jugadas avanzadas y contacto automático',async()=>{
 const model={labMatch:makeDemoMatch({matchId:'lab-demo-current'}),labStore:null,labStorageError:null};
 assert.match(renderLabScreen(model),/BLOQUE 2.3/);
 await handleLabAction(model,'lab-start');
 assert.match(renderLabScreen(model),/data-id="DOUBLE_PLAY"/);
 await handleLabAction(model,'lab-play','SINGLE');
 await handleLabAction(model,'lab-play-advanced','DOUBLE_PLAY');
 assert.equal(model.labMatch.outs,2);
 await handleLabAction(model,'lab-play','SINGLE');
 assert.match(renderLabScreen(model),/data-act="lab-runner"/);
 await handleLabAction(model,'lab-runner','STEAL_SECOND');
 assert.ok(model.labMatch.bases.second);
});
test('fuzz de 5000 contactos aleatorios en partidos variados no rompe invariantes',()=>{
 let s=fresh(243,'lab-b23-fuzz');
 for(let i=0;i<5000;i++){
  if(s.status==='FINISHED')s=fresh(243+i,`lab-b23-fuzz-${i}`);
  // Inyectar un contacto pendiente legítimo sin depender de la probabilidad de swing.
  // El modelo se prueba desde la acción pública, después de SIMULATE_PITCH real.
  s=applyMatchAction(s,{type:'SIMULATE_PITCH',pitchType:'AUTO',target:'ZONE',approach:'AGGRESSIVE'});
  if(s.pendingContact)s=applyMatchAction(s,{type:'SIMULATE_CONTACT'});
  assertValidMatch(s);
  assert.equal(scoreEvents(s).length,s.score.home+s.score.away);
  assert.equal(s.events.filter(e=>e.type==='RUN_SCORED').length,s.score.home+s.score.away);
 }
});
test('infield fly solo se admite con primera y segunda ocupadas y menos de dos outs',()=>{
 let s=play(play(fresh(),'SINGLE'),'SINGLE');const before=structuredClone(s.bases);
 s=play(s,'INFIELD_FLY');assert.equal(s.outs,1);assert.deepEqual(s.bases,before);
 assert.equal(s.events.find(e=>e.type==='DEFENSIVE_PLAY').notation,'IF6');
 assert.throws(()=>play(fresh(),'INFIELD_FLY'),/Infield fly/);
});
test('doble play de línea retira al bateador y dobla al corredor en primera',()=>{
 let s=play(fresh(),'SINGLE');const runnerUid=s.bases.first.playerUid;
 s=play(s,'LINE_DOUBLE_PLAY');assert.equal(s.outs,2);
 assert.equal(s.bases.first,null);
 const p=s.events.find(e=>e.type==='DEFENSIVE_PLAY');
 assert.equal(p.notation,'L6-3');assert.equal(p.retired[1].runnerUid,runnerUid);
});
