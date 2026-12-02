import test from 'node:test';
import assert from 'node:assert/strict';
import {makeDemoMatch,applyMatchAction,validateMatch,pitcherPitchCounts,DEMO_HOME_STEAL_SUCCESS_PROBABILITY} from '../js/engine/match-engine.js';
import {renderLabScreen,handleLabAction} from '../js/ui/lab-screen.js';

const fresh=(id='lab-ajustes-b231')=>applyMatchAction(makeDemoMatch({matchId:id}),{type:'START_MATCH'});
const play=(s,outcome)=>applyMatchAction(s,{type:'RESOLVE_PLAY',outcome});
const pitch=(s,outcome)=>applyMatchAction(s,{type:'RESOLVE_PITCH',outcome});
const runner=(s,outcome)=>applyMatchAction(s,{type:'RUNNER_EVENT',outcome});
const uid=s=>s.activePitchers[s.half==='TOP'?'home':'away'];
const toThird=()=>play(fresh(),'TRIPLE');
const model=s=>({labMatch:s,labStore:null,labStorageError:null});

function sumCounts(s){return Object.values(pitcherPitchCounts(s)).reduce((a,b)=>a+b,0);}
test('contador de pitcher de inicio incluye pitcheos explícitos y batazos guionizados sin afectar suma del equipo',()=>{
  let s=fresh();s=pitch(s,'BALL');s=pitch(s,'FOUL');s=play(s,'SINGLE');
  assert.equal(pitcherPitchCounts(s)[uid(s)],3);
  assert.equal(s.pitchCounts.home,3);
  assert.equal(sumCounts(s),3);
  assert.match(renderLabScreen(model(s)),/Lanzamientos del pitcher actual<\/span><strong>3<\/strong>/);
  assert.doesNotMatch(renderLabScreen(model(s)),/Lanzamientos por equipo/);
});
test('el relevista empieza en 0; primer pitcher conserva su cuenta y team total se mantiene',()=>{
  let s=fresh();s=pitch(s,'BALL');s=play(s,'DOUBLE');
  const starter=s.activePitchers.home;
  s=applyMatchAction(s,{type:'CHANGE_PITCHER',pitcherUid:'lab_home_relevo_5'});
  assert.equal(pitcherPitchCounts(s).lab_home_relevo_5,0);
  assert.match(renderLabScreen(model(s)),/Lanzamientos del pitcher actual<\/span><strong>0<\/strong>/);
  s=pitch(s,'CALLED_STRIKE');s=play(s,'SINGLE');
  assert.equal(pitcherPitchCounts(s)[starter],2);
  assert.equal(pitcherPitchCounts(s).lab_home_relevo_5,2);
  assert.equal(s.pitchCounts.home,4);
  assert.equal(sumCounts(s),4);
  assert.match(renderLabScreen(model(s)),/Lanzamientos del pitcher actual<\/span><strong>2<\/strong>/);
});
test('un contacto automático se cuenta una sola vez al resolverse, incluso si se completó guionizado',()=>{
  let pending=null;
  for(let i=0;i<90;i++){
    let s=fresh(`lab-ajuste-contacto-${i}`);s.rngState=i;
    s=applyMatchAction(s,{type:'SIMULATE_PITCH',pitchType:'AUTO',target:'ZONE',approach:'AGGRESSIVE'});
    if(s.pendingContact){pending=s;break;}
  }
  assert.ok(pending,'Se debe encontrar un contacto');
  const pitcher=uid(pending);
  assert.equal(pitcherPitchCounts(pending)[pitcher],1);
  for(const mode of ['scripted','automatic']){
    const s=mode==='scripted'?play(pending,'OUT'):applyMatchAction(pending,{type:'SIMULATE_CONTACT'});
    assert.equal(pitcherPitchCounts(s)[pitcher],1);
    assert.equal(sumCounts(s),1);
    assert.equal(s.pitchCounts.home,1);
  }
});
test('reconstruye correctamente contadores de un guardado anterior B2.1/B2.2/B2.3 sin campos nuevos',()=>{
  let s=fresh();s=pitch(s,'BALL');s=play(s,'SINGLE');
  s=applyMatchAction(s,{type:'CHANGE_PITCHER',pitcherUid:'lab_home_nuevo'});
  s=play(s,'OUT');
  const backup=JSON.parse(JSON.stringify(s));
  assert.equal(validateMatch(backup).ok,true);
  assert.deepEqual({...pitcherPitchCounts(backup)},{lab_home_pitcher:2,lab_away_pitcher:0,lab_home_nuevo:1});
  assert.equal(s.pitchCounts.home,3);
});
test('opción manual de out robando home: tercera vacía, out sin carrera ni PA ni pitcheo',()=>{
  let s=toThird(),other=JSON.parse(JSON.stringify(s));
  assert.equal(s.bases.third!==null,true);
  const pa=s.plateAppearances.away,count=s.pitchCounts.home,rng=s.rngState;
  s=runner(s,'CAUGHT_STEALING_HOME');
  assert.equal(s.bases.third,null);assert.equal(s.outs,1);assert.equal(s.score.away,0);
  assert.equal(s.pitchCounts.home,count);assert.equal(s.plateAppearances.away,pa);
  assert.equal(s.rngState,rng);
  assert.equal(s.events.find(e=>e.type==='RUNNER_EVENT').outcome,'CAUGHT_STEALING_HOME');
  assert.equal(s.events.filter(e=>e.type==='OUT_RECORDED').length,1);
  assert.equal(other.bases.third!==null,true);
});
test('out robando home con 2 outs concluye media entrada sin contar otra PA',()=>{
  let s=toThird();s=play(play(s,'OUT'),'OUT');
  const pa=s.plateAppearances.away,pitchTotal=s.pitchCounts.home;
  s=runner(s,'CAUGHT_STEALING_HOME');
  assert.equal(s.half,'BOTTOM');assert.equal(s.outs,0);assert.equal(s.score.away,0);
  assert.equal(s.plateAppearances.away,pa);assert.equal(s.pitchCounts.home,pitchTotal);
});
test('intento de home rechaza tercera vacía sin consumir RNG ni mutar estado',()=>{
  const s=fresh(),before=structuredClone(s);
  assert.throws(()=>runner(s,'ATTEMPT_STEAL_HOME'),/tercera/);
  assert.deepEqual(s,before);
  assert.throws(()=>runner(s,'CAUGHT_STEALING_HOME'),/tercera|corredor/);
});
test('intento aleatorio se reproduce con igual semilla y guardado serializado',()=>{
  let s=toThird();s.rngState=2026;
  const original=structuredClone(s);
  const a=runner(s,'ATTEMPT_STEAL_HOME'),b=runner(JSON.parse(JSON.stringify(s)),'ATTEMPT_STEAL_HOME');
  assert.deepEqual(a,b);assert.deepEqual(s,original);
  assert.equal(validateMatch(a).ok,true);
  const ev=a.events.find(e=>e.requestedOutcome==='ATTEMPT_STEAL_HOME');
  assert.ok(ev);assert.equal(ev.model,'B23_HOME_STEAL_DEMO');
  assert.equal(ev.pitchCounted,false);assert.equal(ev.scripted,false);
  assert.equal(ev.successProbabilityDemo,DEMO_HOME_STEAL_SUCCESS_PROBABILITY);
  assert.ok(['STEAL_HOME','CAUGHT_STEALING_HOME'].includes(ev.outcome));
  assert.equal(a.score.away+(a.events.some(e=>e.type==='OUT_RECORDED')?1:0),1);
});
test('un intento tiene alto riesgo de out DE PRUEBA, no una tasa LIDOM',()=>{
  const s=toThird();let success=0,fail=0;
  // Semillas variadas: cada intento consume una sola muestra determinista.
  for(let i=0;i<500;i++){
    const attempt=structuredClone(s);attempt.rngState=(Math.imul(i,2718281)+1)>>>0;
    const result=runner(attempt,'ATTEMPT_STEAL_HOME');
    const ev=result.events.find(e=>e.requestedOutcome==='ATTEMPT_STEAL_HOME');
    if(ev.outcome==='STEAL_HOME')success++; else fail++;
  }
  assert.ok(fail>success,`Fallidos ${fail}, exitosos ${success}`);
  assert.ok(success>0,'El éxito también debe ser alcanzable');
});
test('el robo home exitoso guionizado se conserva y admite walk-off',()=>{
  let s=toThird();s=runner(s,'STEAL_HOME');
  assert.equal(s.score.away,1);assert.equal(s.bases.third,null);
  assert.equal(s.outs,0);
});
test('UI diferencia intento, robo exitoso y out; botones se deshabilitan sin tercera',async()=>{
  const m=model(fresh());
  for(const outcome of ['ATTEMPT_STEAL_HOME','STEAL_HOME','CAUGHT_STEALING_HOME']){
    assert.match(renderLabScreen(m),new RegExp(`data-id="${outcome}" disabled`));
  }
  await handleLabAction(m,'lab-play','TRIPLE');
  for(const outcome of ['ATTEMPT_STEAL_HOME','STEAL_HOME','CAUGHT_STEALING_HOME']){
    assert.match(renderLabScreen(m),new RegExp(`data-id="${outcome}" (?!disabled)`));
  }
  await handleLabAction(m,'lab-runner','CAUGHT_STEALING_HOME');
  assert.equal(m.labMatch.outs,1);
  assert.match(renderLabScreen(m),/Out robando home/);
});
