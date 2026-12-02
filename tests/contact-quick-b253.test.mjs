import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {makeScoutingMatch} from '../js/engine/scouting-match.js';
import {makeDemoMatch,applyMatchAction,validateMatch} from '../js/engine/match-engine.js';
import {handleLabAction,renderLabScreen} from '../js/ui/lab-screen.js';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
const data=x=>JSON.parse(readFileSync(join(root,x),'utf8'));
const catalog=data('data/catalogo_v6_base.json');
const scouting=data('data/simulation/perfiles_t061_b25.json');
const make=()=>makeScoutingMatch({matchId:'lab-b253-ui-001',catalog,scouting,homeTeamId:'licey',awayTeamId:'aguilas'});
const model=(match=make())=>({labMatch:match,catalog,scoutingData:scouting});
const pitchCount=m=>m.events.filter(e=>e.type==='PITCH_RESOLVED').length;
const contacts=m=>m.events.filter(e=>e.type==='CONTACT_COMPLETED'&&e.contact);

test('B2.5.3 botón de un clic siempre visible y habilitado antes de iniciar',()=>{
 const html=renderLabScreen(model());
 assert.match(html,/data-act="lab-contact-auto"/);
 assert.match(html,/Simular batazo \+ fildeo \(1 clic/);
 assert.match(html,/id="lab-batted-ball-report"/);
 assert.match(html,/Todavía no hay un batazo simulado/);
 const button=html.match(/<button[^>]*data-act="lab-contact-auto"[^>]*>/)?.[0];
 assert(button);assert.doesNotMatch(button,/\bdisabled\b/);
});
test('B2.5.3 un clic desde pre-game inicia y registra un bateo con velocidad y ángulo',async()=>{
 const m=model();await handleLabAction(m,'lab-contact-auto');
 assert.equal(m.labMatch.status,'IN_PROGRESS');assert.equal(pitchCount(m.labMatch),1);
 assert.equal(contacts(m.labMatch).length,1);
 const hit=contacts(m.labMatch)[0];
 assert.equal(hit.model,'B252_SCOUTING_PROVISIONAL');
 assert.equal(hit.contact.measurement,'SIMULATED_NOT_OBSERVED');
 assert.equal(hit.contact.defensiveAttributes,'FICTITIOUS_SHARED_DEMO');
 const forced=m.labMatch.events.find(e=>e.type==='PITCH_RESOLVED');
 assert.equal(forced.demoForcedContact,true);
 assert.equal(forced.nonPredictive,true);
 const html=renderLabScreen(m);
 assert.match(html,/id="lab-batted-ball-report"/);
 assert.match(html,new RegExp(String(hit.contact.exitVelocityMph)+' <small>mph<\\/small>'));
 assert.match(html,new RegExp(String(hit.contact.launchAngleDeg)+'<small>°<\\/small>'));
 assert.match(html,/Batazos simulados · velocidad y ángulo/);
 assert.equal(validateMatch(m.labMatch).ok,true);
});
test('B2.5.3 dos clics seguidos generan dos contactos y dos pitcheos sin bloqueo',async()=>{
 const m=model();await handleLabAction(m,'lab-contact-auto');await handleLabAction(m,'lab-contact-auto');
 assert.equal(pitchCount(m.labMatch),2);
 assert.equal(contacts(m.labMatch).length,2);
 assert.equal(m.labMatch.pendingContact,null);
 assert.match(renderLabScreen(m),/data-act="lab-contact-auto"/);
});
test('B2.5.3 si ya hay contacto pendiente, se resuelve sin nuevo lanzamiento',async()=>{
 const state=applyMatchAction(applyMatchAction(make(),{type:'START_MATCH'}),{type:'RESOLVE_PITCH',outcome:'FAIR_CONTACT',demoForcedContact:true});
 const m=model(state);assert(state.pendingContact);
 const before=pitchCount(state);
 await handleLabAction(m,'lab-contact-auto');
 assert.equal(pitchCount(m.labMatch),before);
 assert.equal(contacts(m.labMatch).length,1);
 assert.equal(m.labMatch.pendingContact,null);
});
test('B2.5.3 la interfaz mantiene el botón cuando el juego está iniciado sin contacto pendiente',()=>{
 const m=model(applyMatchAction(make(),{type:'START_MATCH'}));const html=renderLabScreen(m);
 const button=html.match(/<button[^>]*data-act="lab-contact-auto"[^>]*>/)?.[0];
 assert(button);assert.doesNotMatch(button,/\bdisabled\b/);
 assert.match(html,/No necesitas esperar un contacto aleatorio/);
});
test('B2.5.3 partido pausado informa el motivo y no permite alterar datos',async()=>{
 let state=applyMatchAction(make(),{type:'START_MATCH'});
 state=applyMatchAction(state,{type:'PAUSE_MATCH'});
 const m=model(state);const before=JSON.stringify(state),html=renderLabScreen(m);
 const button=html.match(/<button[^>]*data-act="lab-contact-auto"[^>]*>/)?.[0];
 assert.match(button,/\bdisabled\b/);
 assert.match(html,/Partido pausado: pulsa Reanudar/);
 await assert.rejects(()=>handleLabAction(m,'lab-contact-auto'),/Reanuda/);
 assert.equal(JSON.stringify(m.labMatch),before);
});
test('B2.5.3 el laboratorio ficticio mantiene su motor B2.3',async()=>{
 const m=model(makeDemoMatch({matchId:'lab-b253-demo-111'}));
 await handleLabAction(m,'lab-contact-auto');
 assert.equal(contacts(m.labMatch)[0].model,'B23_DEMO');
 assert.equal(contacts(m.labMatch)[0].contact.model,'B23_DEMO_v1');
});
test('B2.5.3 la simulación y la serialización no modifican los 381 atributos originales',async()=>{
 const m=model();const original=JSON.stringify(m.labMatch.scouting);
 await handleLabAction(m,'lab-contact-auto');
 assert.equal(JSON.stringify(m.labMatch.scouting),original);
 const saved=JSON.parse(JSON.stringify(m.labMatch));
 assert.equal(contacts(saved).length,1);
 assert.match(renderLabScreen(model(saved)),/Velocidad de salida/);
});

test('B2.5.3 integración de clics: UI muestra resultado en primera pulsación',async()=>{
 const handlers={},app={innerHTML:'',addEventListener:(type,fn)=>handlers[type]=fn};
 const oldDoc=globalThis.document,oldFetch=globalThis.fetch,oldDB=globalThis.indexedDB;
 try{
  globalThis.document={getElementById:id=>id==='app'?app:null};
  globalThis.indexedDB=undefined;
  globalThis.fetch=async url=>({ok:true,json:async()=>data(String(url).replace(/^\.\//,''))});
  const previousLocation=globalThis.location; globalThis.location={search:'?modo=desarrollo'}; try{await import('../js/ui/app.js?b253-ui-click');}finally{globalThis.location=previousLocation;}
  const wait=()=>new Promise(ok=>setTimeout(ok,60));
  await wait();
  const click=(act,id)=>handlers.click({target:{closest:()=>({dataset:{act,id}})}});
  click('nav','lab');await wait();
  click('lab-scout-new');await wait();
  assert.match(app.innerHTML,/Simular batazo \+ fildeo \(1 clic/);
  assert.match(app.innerHTML,/Todavía no hay un batazo simulado/);
  click('lab-contact-auto');await wait();
  assert.match(app.innerHTML,/Velocidad de salida \(simulada\)/);
  assert.match(app.innerHTML,/Ángulo de salida \(simulado\)/);
  assert.match(app.innerHTML,/SIMULACIÓN PROVISIONAL/);
  assert.doesNotMatch(app.innerHTML,/data-act="lab-contact-auto"[^>]*disabled/);
  assert.doesNotMatch(app.innerHTML,/Acción no compatible|Resultado de lanzamiento inválido/);
 } finally{
  globalThis.document=oldDoc;globalThis.fetch=oldFetch;globalThis.indexedDB=oldDB;
 }
});
