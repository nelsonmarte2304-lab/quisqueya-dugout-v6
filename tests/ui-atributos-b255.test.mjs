import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
const read=p=>JSON.parse(readFileSync(join(root,p),'utf8'));
const pause=()=>new Promise(r=>setTimeout(r,80));
test('B2.5.5 aplicación completa: carga JSON físico, crea exhibición, botón, datos y historial',async()=>{
 const handlers={},app={innerHTML:'',addEventListener:(k,fn)=>handlers[k]=fn};
 const doc=globalThis.document,f=globalThis.fetch,idb=globalThis.indexedDB;
 try{
  globalThis.document={getElementById:x=>x==='app'?app:null};
  globalThis.indexedDB=undefined;
  globalThis.fetch=async url=>({ok:true,json:async()=>read(String(url).replace(/^\.\//,''))});
  const previousLocation=globalThis.location; globalThis.location={search:'?modo=desarrollo'}; try{await import('../js/ui/app.js?b255-physical-ui');}finally{globalThis.location=previousLocation;}await pause();
  const click=(act,id)=>handlers.click({target:{closest:()=>({dataset:{act,id}})}});
  click('nav','lab');await pause();
  assert.match(app.innerHTML,/Atributos físicos de SIMULACIÓN/);
  assert.match(app.innerHTML,/462 \/ 462/);
  click('lab-scout-new');await pause();
  assert.match(app.innerHTML,/Velocidad del bateador/);
  assert.match(app.innerHTML,/Poder de contacto/);
  click('lab-contact-auto');await pause();
  assert.match(app.innerHTML,/TRAYECTORIA \+ POSICIONES PROVISIONALES/);
  assert.match(app.innerHTML,/Defensor: /);
  assert.match(app.innerHTML,/Defensor provisional/);
  assert.match(app.innerHTML,/Batazos simulados · velocidad y ángulo/);
  assert.doesNotMatch(app.innerHTML,/Cannot access|undefined mph|NaN mph/);
 }finally{globalThis.document=doc;globalThis.fetch=f;globalThis.indexedDB=idb;}
});
test('B2.5.5 ficha del jugador permite consultar procedencia de cada atributo',async()=>{
 const handlers={},app={innerHTML:'',addEventListener:(k,fn)=>handlers[k]=fn};
 const doc=globalThis.document,f=globalThis.fetch,idb=globalThis.indexedDB;
 try{
  globalThis.document={getElementById:x=>x==='app'?app:null};
  globalThis.indexedDB=undefined;
  globalThis.fetch=async url=>({ok:true,json:async()=>read(String(url).replace(/^\.\//,''))});
  const previousLocation=globalThis.location; globalThis.location={search:'?modo=desarrollo'}; try{await import('../js/ui/app.js?b255-details-ui');}finally{globalThis.location=previousLocation;}await pause();
  const click=(act,id)=>handlers.click({target:{closest:()=>({dataset:{act,id}})}});
  click('nav','players');await pause();
  const uid=read('data/catalogo_v6_base.json').players.find(p=>p.name==='Emilio Bonifácio').playerUid;
  click('detail',uid);await pause();
  for(const txt of ['Atributos de simulación','Velocidad','Alcance','Fuerza de brazo','confianza','Legado V3.3'])assert(app.innerHTML.includes(txt),txt);
 }finally{globalThis.document=doc;globalThis.fetch=f;globalThis.indexedDB=idb;}
});
