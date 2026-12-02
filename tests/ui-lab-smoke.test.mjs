import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const project=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
const tick=()=>new Promise(resolve=>setTimeout(resolve,25));

test('la UI carga y permite navegar y operar B2.1 sin navegador; sin IndexedDB',async()=>{
  const handlers={};const app={innerHTML:'',addEventListener:(k,fn)=>handlers[k]=fn};
  const oldDocument=globalThis.document,oldFetch=globalThis.fetch,oldIndexedDB=globalThis.indexedDB;
  try {
    globalThis.document={getElementById:id=>id==='app'?app:null};
    globalThis.indexedDB=undefined;
    globalThis.fetch=async url=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(project,String(url).replace(/^\.\//,'')),'utf8'))});
    const previousLocation=globalThis.location; globalThis.location={search:'?modo=desarrollo'}; try{await import('../js/ui/app.js?testb21-smoke');}finally{globalThis.location=previousLocation;}await tick();
    assert.match(app.innerHTML,/Centro de mando/);
    const click=(act,id)=>handlers.click({target:{closest:()=>({dataset:{act,id}})}});
    click('nav','lab');await tick();
    assert.match(app.innerHTML,/Laboratorio de partidos/);
    assert.match(app.innerHTML,/Iniciar partido/);
    click('lab-start');await tick();
    assert.match(app.innerHTML,/EN CURSO/);
    click('lab-play','SINGLE');await tick();
    click('lab-play','HOME_RUN');await tick();
    assert.match(app.innerHTML,/lab-runs">2</);
    assert.match(app.innerHTML,/RUN_SCORED|¡Carrera!/);
    click('lab-pause');await tick();assert.match(app.innerHTML,/PAUSADO/);
    click('lab-resume');await tick();assert.match(app.innerHTML,/EN CURSO/);
    click('nav','integrity');await tick();assert.match(app.innerHTML,/Integridad del proyecto/);
  } finally {
    globalThis.document=oldDocument;globalThis.fetch=oldFetch;globalThis.indexedDB=oldIndexedDB;
  }
});

test('la vista de jugador oculta el laboratorio y las fuentes técnicas',async()=>{
  const handlers={};
  const app={innerHTML:'',addEventListener:(name,fn)=>handlers[name]=fn};
  const old={document:globalThis.document,fetch:globalThis.fetch,indexedDB:globalThis.indexedDB,location:globalThis.location};
  const requested=[];
  try{
    globalThis.document={getElementById:id=>id==='app'?app:null};
    globalThis.indexedDB=undefined;
    globalThis.location={search:'?bloque=17.4'};
    globalThis.fetch=async url=>{
      requested.push(String(url));
      return {ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(project,String(url).replace(/^\.\//,'')),'utf8'))};
    };
    await import('../js/ui/app.js?normal-b141');await tick();
    assert.match(app.innerHTML,/Dirige en la/);
    assert.doesNotMatch(app.innerHTML,/Laboratorio|Integridad del proyecto|Bloque 17.4/);
    const click=(act,id)=>handlers.click({target:{closest:()=>({dataset:{act,id}})}});
    click('nav','lab');await tick();
    assert.match(app.innerHTML,/Dirige en la/);
    click('nav','settings');await tick();
    assert.match(app.innerHTML,/Abre una carrera para ajustar sus partidos/);
    click('nav','players');await tick();
    const uid=JSON.parse(fs.readFileSync(path.join(project,'data/catalogo_v6_base.json'),'utf8')).players[0].playerUid;
    click('detail',uid);await tick();
    assert.match(app.innerHTML,/Valoración general/);
    assert.doesNotMatch(app.innerHTML,/Identificador interno|Atributos heredados|Perfil T-061/);
    assert.ok(requested.every(url=>!url.includes('/simulation/')));
  }finally{
    Object.assign(globalThis,old);
  }
});
