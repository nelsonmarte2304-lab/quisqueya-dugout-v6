import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const folder=new URL('../',import.meta.url);
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
test('B2510 clic real delegado a la UI ejecuta el encuentro sin contactos forzados ni errores visibles',async()=>{
  const handlers={};const app={innerHTML:'',addEventListener:(k,fn)=>handlers[k]=fn};
  const oldDocument=globalThis.document,oldFetch=globalThis.fetch,oldDB=globalThis.indexedDB;
  try{
    globalThis.document={getElementById:id=>id==='app'?app:null};
    globalThis.indexedDB=undefined;
    globalThis.fetch=async url=>({ok:true,json:async()=>JSON.parse(readFileSync(new URL(String(url),folder),'utf8'))});
    const previousLocation=globalThis.location; globalThis.location={search:'?modo=desarrollo'}; try{await import('../js/ui/app.js?test-b2510-auto-click');}finally{globalThis.location=previousLocation;}await wait(30);
    const click=(act,id)=>handlers.click({target:{closest:()=>({dataset:{act,id}})}});
    click('nav','lab');await wait(30);
    assert.match(app.innerHTML,/Rápido · Simular encuentro completo/);
    click('lab-new-short');await wait(40);
    click('lab-auto-match');
    for(let i=0;i<50&&!/Última simulación: Encuentro completo/.test(app.innerHTML);i++)await wait(50);
    assert.match(app.innerHTML,/Última simulación: Encuentro completo/);
    assert.match(app.innerHTML,/FINAL/);
    assert.match(app.innerHTML,/Batazos simulados · velocidad y ángulo/);
    assert.doesNotMatch(app.innerHTML,/Estado del partido rechazado|Error:|No se puede iniciar el Bloque/);
  }finally{globalThis.document=oldDocument;globalThis.fetch=oldFetch;globalThis.indexedDB=oldDB;}
});
