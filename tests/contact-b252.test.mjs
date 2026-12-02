import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {makeScoutingMatch} from '../js/engine/scouting-match.js';
import {makeDemoMatch,applyMatchAction,validateMatch} from '../js/engine/match-engine.js';
import {renderLabScreen} from '../js/ui/lab-screen.js';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
const catalog=JSON.parse(readFileSync(join(root,'data/catalogo_v6_base.json')));
const scouting=JSON.parse(readFileSync(join(root,'data/simulation/perfiles_t061_b25.json')));
const make=()=>makeScoutingMatch({matchId:'lab-b252-repeat-001',catalog,scouting,homeTeamId:'licey',awayTeamId:'aguilas'});
function pending(m){let s=applyMatchAction(m,{type:'START_MATCH'});for(let i=0;i<150&&!s.pendingContact&&s.status==='IN_PROGRESS';i++)s=applyMatchAction(s,{type:'SIMULATE_PITCH',pitchType:s.scouting?'AUTO':'FOUR_SEAM'});assert(s.pendingContact);return s;}
test('B2.5.2 contacto reproduce mismo resultado con misma semilla, sin añadir un pitcheo',()=>{
  const s=pending(make());const a=applyMatchAction(s,{type:'SIMULATE_CONTACT'}),b=applyMatchAction(structuredClone(s),{type:'SIMULATE_CONTACT'});
  assert.deepEqual(a,b);
  assert.equal(a.events.filter(x=>x.type==='PITCH_RESOLVED').length,s.events.filter(x=>x.type==='PITCH_RESOLVED').length);
});
test('B2.5.2 atributos canónicos y scouting permanecen idénticos al simular',()=>{
  const s=pending(make()),snapshot=JSON.stringify(s.scouting);const after=applyMatchAction(s,{type:'SIMULATE_CONTACT'});
  assert.equal(JSON.stringify(after.scouting),snapshot);
  assert.equal(validateMatch(after).ok,true);
});
test('B2.5.2 historial de batazos persiste en serialización y muestra unidades',()=>{
  const after=applyMatchAction(pending(make()),{type:'SIMULATE_CONTACT'});
  const restored=JSON.parse(JSON.stringify(after));
  const html=renderLabScreen({labMatch:restored,catalog,scoutingData:scouting});
  const contact=restored.events.findLast(e=>e.type==='CONTACT_COMPLETED');
  assert(html.includes(`${contact.contact.exitVelocityMph} mph`));
  assert(html.includes(`${contact.contact.launchAngleDeg}°`));
  assert(html.includes('FICTICIO T-061'));
});
test('B2.5.2 mantiene modelo demo previo para partidos ficticios',()=>{
  const after=applyMatchAction(pending(makeDemoMatch({matchId:'lab-b252-demo-002'})),{type:'SIMULATE_CONTACT'});
  const contact=after.events.findLast(e=>e.type==='CONTACT_COMPLETED');
  assert.equal(contact.model,'B23_DEMO');
  assert.equal(contact.contact.model,'B23_DEMO_v1');
});
test('B2.5.2 rechaza contacto sin evento pendiente y no altera el estado anterior',()=>{
  const start=applyMatchAction(make(),{type:'START_MATCH'});const before=JSON.stringify(start);
  assert.throws(()=>applyMatchAction(start,{type:'SIMULATE_CONTACT'}),/contacto válido pendiente/);
  assert.equal(JSON.stringify(start),before);
});
