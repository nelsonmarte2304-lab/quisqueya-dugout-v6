import test from 'node:test';
import assert from 'node:assert/strict';
import {makeDemoMatch} from '../js/engine/match-engine.js';
import {renderLabScreen,handleLabAction} from '../js/ui/lab-screen.js';

const fresh=()=>({labMatch:makeDemoMatch({matchId:'lab-demo-current'}),labStore:null,labStorageError:null,labSimulationTarget:'ZONE',labApproach:'AGGRESSIVE'});

test('laboratorio B2.2 presenta controles y advierte no calibración',()=>{
  const html=renderLabScreen(fresh());
  assert.match(html,/BLOQUE 2.2/);
  assert.match(html,/no calibrados|no calibrado/i);
  assert.match(html,/lab-target/);
  assert.match(html,/lab-approach/);
  for(const type of ['AUTO','FOUR_SEAM','SLIDER','CHANGEUP'])assert.match(html,new RegExp(`data-act="lab-sim" data-id="${type}"`));
});

test('acciones de UI pueden producir un lanzamiento automático sin alterar carreras',async()=>{
  const model=fresh();
  await handleLabAction(model,'lab-start');
  await handleLabAction(model,'lab-sim','SLIDER');
  assert.equal(model.labMatch.pitchCounts.home,1);
  assert.match(renderLabScreen(model),/ÚLTIMO LANZAMIENTO AUTOMÁTICO/);
  const e=model.labMatch.events.find(x=>x.type==='PITCH_RESOLVED'&&x.model==='B22_DEMO');
  assert.ok(e);
  assert.equal(e.pitch.pitchType,'SLIDER');
  if(model.labMatch.pendingContact){
    const html=renderLabScreen(model);
    assert.match(html,/Contacto válido pendiente/);
    assert.match(html,/Completar contacto pendiente/);
    await handleLabAction(model,'lab-play','SINGLE');
    assert.equal(model.labMatch.pitchCounts.home,1);
  }
});

test('el guardado y recuperación pueden transportar un lanzamiento simulado pendiente',async()=>{
  const store={row:null,async save(s){this.row=structuredClone(s);},async load(){return structuredClone(this.row);}};
  const model={...fresh(),labStore:store};
  await handleLabAction(model,'lab-start');
  let done=false;
  for(let i=0;i<60;i++){
    await handleLabAction(model,'lab-sim','FOUR_SEAM');
    if(model.labMatch.pendingContact){done=true;break;}
    if(model.labMatch.status==='FINISHED')break;
  }
  assert.equal(done,true);
  await handleLabAction(model,'lab-save');
  const original=structuredClone(model.labMatch);
  await handleLabAction(model,'lab-pause');
  await handleLabAction(model,'lab-load');
  assert.deepEqual(model.labMatch,original);
  await handleLabAction(model,'lab-play','OUT');
  assert.equal(model.labMatch.pendingContact,null);
});
