import test from 'node:test';
import assert from 'node:assert/strict';
import {simulateDemoPitch,DEMO_PITCH_TYPES,MODEL_VERSION,getDemoMatchup} from '../js/engine/pitch-model.js';
import {makeDemoMatch,applyMatchAction,assertValidMatch,validateMatch,activeBatter} from '../js/engine/match-engine.js';

const fresh=(seed=0x9e3779b9)=>{
  let m=makeDemoMatch({matchId:'lab-demo-test-22'});
  m.rngState=seed;
  return applyMatchAction(m,{type:'START_MATCH'});
};
const sim=(s,options={})=>applyMatchAction(s,{type:'SIMULATE_PITCH',...options});
const lastPitch=s=>[...s.events].reverse().find(e=>e.type==='PITCH_RESOLVED');

test('modelo separa explícitamente perfiles ficticios de valoraciones LIDOM',()=>{
  assert.match(MODEL_VERSION,/DEMO/);
  assert.equal(DEMO_PITCH_TYPES.length,3);
  const {pitcher,batter}=getDemoMatchup({pitchingSide:'home',battingSide:'away'});
  assert.equal(pitcher.pitches.length,3);
  assert.equal(typeof batter.contact,'number');
});
test('mismo estado RNG y opciones generan exactamente el mismo pitcheo',()=>{
  const options={rngState:234,count:{balls:1,strikes:2},pitchingSide:'home',battingSide:'away',pitchType:'AUTO',target:'EDGE',approach:'NORMAL'};
  assert.deepEqual(simulateDemoPitch(options),simulateDemoPitch(options));
  assert.equal(options.rngState,234);
});
test('selección explícita de cada pitcheo y ubicación funciona',()=>{
  for(const p of DEMO_PITCH_TYPES){
    const r=simulateDemoPitch({rngState:11,count:{balls:0,strikes:0},pitchingSide:'away',battingSide:'home',pitchType:p,target:'ZONE',approach:'PATIENT'});
    assert.equal(r.pitch.pitchType,p);
    assert.ok(r.pitch.velocityMph>70 && r.pitch.velocityMph<100);
    assert.ok(['IN_ZONE','OUT_ZONE'].includes(r.pitch.actualZone));
  }
});
test('la ubicación objetivo y disciplina afectan probabilidades, no garantizan el resultado',()=>{
  const options={rngState:55,count:{balls:1,strikes:1},pitchingSide:'home',battingSide:'away',pitchType:'FOUR_SEAM'};
  const zone=simulateDemoPitch({...options,target:'ZONE',approach:'NORMAL'});
  const chase=simulateDemoPitch({...options,target:'CHASE',approach:'NORMAL'});
  assert.ok(zone.pitch.locationProbability>chase.pitch.locationProbability);
  const patient=simulateDemoPitch({...options,target:'EDGE',approach:'PATIENT'});
  const aggressive=simulateDemoPitch({...options,target:'EDGE',approach:'AGGRESSIVE'});
  assert.ok(patient.pitch.swingProbability<aggressive.pitch.swingProbability);
});
test('modelo rechaza variantes inexistentes y semillas corruptas',()=>{
  const options={rngState:55,count:{balls:1,strikes:1},pitchingSide:'home',battingSide:'away'};
  assert.throws(()=>simulateDemoPitch({...options,pitchType:'CURVEBALL'}),/inválida/);
  assert.throws(()=>simulateDemoPitch({...options,approach:'cheating'}),/inválida/);
  assert.throws(()=>simulateDemoPitch({...options,rngState:-1}),/RNG/);
  assert.throws(()=>simulateDemoPitch({...options,count:{balls:4,strikes:1}}),/Conteo/);
  assert.throws(()=>getDemoMatchup({pitchingSide:'home',battingSide:'home'}),/inválido/);
});
test('semilla siempre avanza 6 pasos por pitcheo en cualquier rama',()=>{
  const base={count:{balls:0,strikes:0},pitchingSide:'home',battingSide:'away'};
  const outputs=Array.from({length:100},(_,rngState)=>simulateDemoPitch({...base,rngState,target:'CHASE'}));
  const sequence=seed=>{for(let i=0;i<6;i++)seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;};
  outputs.forEach((r,i)=>assert.equal(r.rngState,sequence(i)));
});
test('SIMULATE_PITCH preserva estado entrante y produce evento trazable',()=>{
  const initial=fresh();const saved=structuredClone(initial);
  const next=sim(initial,{pitchType:'SLIDER',target:'EDGE',approach:'NORMAL'});
  assert.deepEqual(initial,saved);
  assert.equal(next.pitchCounts.home,1);
  assert.equal(next.rngState,simulateDemoPitch({rngState:initial.rngState,count:initial.count,pitchingSide:'home',battingSide:'away',pitchType:'SLIDER'}).rngState);
  assert.equal(lastPitch(next).pitch.pitchType,'SLIDER');
  assert.equal(lastPitch(next).model,'B22_DEMO');
  assertValidMatch(next);
});
test('el replay de decisiones y semilla genera idéntico estado y bitácora',()=>{
  const run=()=>{
    let s=fresh(9172);
    for(let i=0;i<40&&s.status==='IN_PROGRESS';i++){
      s=sim(s,{pitchType:'AUTO',target:i%2?'CHASE':'ZONE',approach:i%3?'NORMAL':'PATIENT'});
      if(s.pendingContact)s=applyMatchAction(s,{type:'RESOLVE_PLAY',outcome:i%2?'SINGLE':'OUT'});
    }
    return s;
  };
  assert.deepEqual(run(),run());
});
test('contacto válido queda pendiente, bloquea otro pitch y no modifica turno',()=>{
  let s;
  for(let seed=0;seed<150;seed++){
    const attempt=sim(fresh(seed),{pitchType:'FOUR_SEAM',target:'ZONE',approach:'AGGRESSIVE'});
    if(attempt.pendingContact){s=attempt;break;}
  }
  assert.ok(s,'debe existir al menos una semilla que produzca contacto');
  const initialCount=s.pitchCounts.home,uid=activeBatter(s).playerUid;
  assert.equal(s.pendingContact.batterUid,uid);
  assert.equal(lastPitch(s).outcome,'FAIR_CONTACT');
  assert.throws(()=>sim(s),/pendiente/);
  assert.throws(()=>applyMatchAction(s,{type:'RESOLVE_PITCH',outcome:'BALL'}),/pendiente/);
  assert.throws(()=>applyMatchAction(s,{type:'CHANGE_PITCHER',pitcherUid:'lab-home-newpitcher'}),/pendiente/);
  assert.throws(()=>applyMatchAction(s,{type:'SUBSTITUTE_BATTER',playerUid:'lab-away-pinch',name:'Prueba'}),/pendiente/);
  assert.equal(s.pitchCounts.home,initialCount);
  assert.equal(activeBatter(s).playerUid,uid);
  assertValidMatch(s);
});
test('resolver contacto pendiente no cuenta dos veces el lanzamiento',()=>{
  let s;
  for(let seed=0;seed<150;seed++){
    const x=sim(fresh(seed),{pitchType:'FOUR_SEAM',target:'ZONE',approach:'AGGRESSIVE'});
    if(x.pendingContact){s=x;break;}
  }
  const before=s.pitchCounts.home;
  s=applyMatchAction(s,{type:'RESOLVE_PLAY',outcome:'DOUBLE'});
  assert.equal(s.pitchCounts.home,before);
  assert.equal(s.pendingContact,null);
  assert.equal(s.plateAppearances.away,1);
  assert.ok(s.bases.second);
  assert.equal(s.events.filter(e=>e.type==='CONTACT_COMPLETED').length,1);
  assertValidMatch(s);
});
test('pausa, guardado JSON y reanudación conservan el contacto pendiente',()=>{
  let s;
  for(let seed=0;seed<150;seed++){
    const x=sim(fresh(seed),{target:'ZONE',approach:'AGGRESSIVE'});
    if(x.pendingContact){s=x;break;}
  }
  s=applyMatchAction(s,{type:'PAUSE_MATCH'});
  const saved=JSON.parse(JSON.stringify(s));
  assertValidMatch(saved);
  s=applyMatchAction(saved,{type:'RESUME_MATCH'});
  assert.ok(s.pendingContact);
  s=applyMatchAction(s,{type:'RESOLVE_PLAY',outcome:'OUT'});
  assert.equal(s.outs,1);
  assertValidMatch(s);
});
test('guardado B2.1 sin campo pendingContact sigue siendo válido',()=>{
  const s=fresh();delete s.pendingContact;
  assert.equal(validateMatch(s).ok,true);
  const next=sim(s);
  assert.equal(validateMatch(next).ok,true);
});
test('validador detecta contacto pendiente corrupto o cambiado de bateador',()=>{
  let s;
  for(let seed=0;seed<150;seed++){
    const x=sim(fresh(seed),{target:'ZONE',approach:'AGGRESSIVE'});
    if(x.pendingContact){s=x;break;}
  }
  s.pendingContact.pitchSequence=999;
  assert.equal(validateMatch(s).ok,false);
});
test('1000 lanzamientos de laboratorio mantienen conteo y estados legales',()=>{
  let s=fresh(777);
  const counts={};
  for(let i=0;i<1000;i++){
    if(s.status==='FINISHED')s=fresh(i+100);
    const target=['ZONE','EDGE','CHASE'][i%3];
    s=sim(s,{pitchType:'AUTO',target,approach:['NORMAL','PATIENT','AGGRESSIVE'][i%3]});
    const outcome=lastPitch(s).outcome;
    counts[outcome]=(counts[outcome]||0)+1;
    if(s.pendingContact)s=applyMatchAction(s,{type:'RESOLVE_PLAY',outcome:i%5===0?'SINGLE':'OUT'});
    assertValidMatch(s);
  }
  assert.ok(counts.BALL>10);
  assert.ok(counts.CALLED_STRIKE>10);
  assert.ok(counts.SWINGING_STRIKE>10);
  assert.ok(counts.FOUL>10);
  assert.ok(counts.FAIR_CONTACT>10);
});
