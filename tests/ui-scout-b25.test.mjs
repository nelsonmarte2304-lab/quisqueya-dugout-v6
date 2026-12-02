import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {makeScoutingMatch} from '../js/engine/scouting-match.js';
const project=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=file=>JSON.parse(fs.readFileSync(path.join(project,file),'utf8'));
const catalog=read('data/catalogo_v6_base.json'),scouting=read('data/simulation/perfiles_t061_b25.json');
const pause=()=>new Promise(resolve=>setTimeout(resolve,40));

test('30 combinaciones de equipos reales distintos generan partido experimental válido',()=>{
  for(const home of catalog.teams)for(const away of catalog.teams){
    if(home.id===away.id)continue;
    const s=makeScoutingMatch({matchId:`lab-all-${home.id}-${away.id}`,catalog,scouting,homeTeamId:home.id,awayTeamId:away.id});
    assert.equal(s.teams.home.name,home.name);assert.equal(s.teams.away.name,away.name);
    assert.equal(Object.keys(s.scouting.batters).length,18);assert.equal(Object.keys(s.scouting.pitchers).length,2);
  }
});

test('jugadores con decisiones protegidas no aparecen en plantillas de exhibición automática',()=>{
  for(const home of catalog.teams)for(const away of catalog.teams){
    if(home.id===away.id)continue;
    const s=makeScoutingMatch({matchId:`lab-protected-${home.id}-${away.id}`,catalog,scouting,homeTeamId:home.id,awayTeamId:away.id});
    const used=[...Object.values(s.teams).flatMap(t=>t.lineup.map(p=>p.playerUid)),...Object.values(s.activePitchers)];
    for(const uid of used)assert.equal(scouting.players.find(p=>p.playerUid===uid).protectedDecision,false);
  }
});

test('UI B2.5.1 selecciona franquicias, inicia exhibición y muestra la referencia de pitcheo',async()=>{
  const handlers={},app={innerHTML:'',addEventListener:(k,fn)=>handlers[k]=fn};
  const oldDocument=globalThis.document,oldFetch=globalThis.fetch,oldIndexedDB=globalThis.indexedDB;
  try{
    globalThis.document={getElementById:id=>id==='app'?app:null};
    globalThis.indexedDB=undefined;
    globalThis.fetch=async url=>({ok:true,json:async()=>read(String(url).replace(/^\.\//,''))});
    const previousLocation=globalThis.location; globalThis.location={search:'?modo=desarrollo'}; try{await import('../js/ui/app.js?b25-scout-smoke');}finally{globalThis.location=previousLocation;}await pause();
    const click=(act,id)=>handlers.click({target:{closest:()=>({dataset:{act,id}})}});
    const change=(id,value)=>handlers.change({target:{id,value}});
    click('nav','lab');await pause();assert.match(app.innerHTML,/Crear exhibición T-061/);
    const button={closest:()=>({}),disabled:true};
    const catcher={value:'receiver',dataset:{roles:'C'}},fielder={value:'fielder',dataset:{roles:'LF'}};
    const options={options:[fielder,catcher],value:'fielder'};
    globalThis.document.querySelector=()=>button;
    globalThis.document.getElementById=id=>({'lab-double-fielder':options,'lab-double-pitcher':{value:'reliever'}}[id]??null);
    await change('lab-double-role','C');
    assert.equal(options.value,'receiver');
    assert.equal(button.disabled,true);
    assert.equal(fielder.disabled,true);
    assert.equal(catcher.disabled,false);
    button.closest=()=>null;
    await change('lab-double-role','LF');
    assert.equal(options.value,'fielder');
    assert.equal(button.disabled,false);
    change('lab-scout-home','toros');change('lab-scout-away','escogido');
    click('lab-scout-new');await pause();
    assert.match(app.innerHTML,/EXHIBICIÓN CON IDENTIDADES REALES/);
    assert.match(app.innerHTML,/Toros del Este/);assert.match(app.innerHTML,/Leones del Escogido/);
    click('lab-start');await pause();
    click('lab-sim','AUTO');await pause();
    assert.match(app.innerHTML,/media observada V3\.3, sin verificar/);
    assert.match(app.innerHTML,/T-061 EXPERIMENTAL/);
    assert.doesNotMatch(app.innerHTML,/NaN mph|undefined mph|null mph/);
  }finally{
    globalThis.document=oldDocument;globalThis.fetch=oldFetch;globalThis.indexedDB=oldIndexedDB;
  }
});
