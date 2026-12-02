import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDemoMatch,applyMatchAction,validateMatch} from '../js/engine/match-engine.js';
import {makeScoutingMatch} from '../js/engine/scouting-match.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
import {makeAutoSessionB2510,autoStepB2510,advanceAutoBatchB2510,isAutoGoalReachedB2510} from '../js/engine/auto-simulation-b2510.js';
import {renderLabScreen,handleLabAction} from '../js/ui/lab-screen.js';
const root=new URL('../',import.meta.url);
const load=name=>JSON.parse(readFileSync(new URL(name,root),'utf8'));
const catalog=load('data/catalogo_v6_base.json');
const scouting=load('data/simulation/perfiles_t061_b25.json');
const physical=load('data/simulation/atributos_fisicos_b255.json');
const positions=load('data/simulation/posiciones_secundarias_b257.json');
let counter=0;
const demo=(inn=1)=>makeDemoMatch({matchId:`lab-b2510-demo-${++counter}`,regulationInnings:inn});
const exhibition=()=>makeScoutingMatch({matchId:`lab-b2510-scout-${++counter}`,catalog,scouting,physicalData:physical,positionsData:positions,homeTeamId:'licey',awayTeamId:'aguilas',regulationInnings:1,positioningRules:'B259'});
function run(start,scope,{target='EDGE',approach='NORMAL',limit=9000}={}){
 const session=makeAutoSessionB2510(start,scope);let state=start,steps=0;
 while(steps<limit){const batch=advanceAutoBatchB2510(state,{session,maxActions:Math.min(32,limit-steps),target,approach});state=batch.state;steps+=batch.actions;if(batch.done)return {state,steps,session};}
 throw Error('Meta no se alcanzó en límite de acciones '+steps);
}

test('B2510 simula un turno completo partiendo de PRE_GAME, sin contacto guionizado',()=>{
 const old=demo(),snapshot=JSON.stringify(old),{state,steps}=run(old,'TURN');
 assert.equal(JSON.stringify(old),snapshot);
 assert.equal(state.plateAppearances.away,1);assert.equal(state.plateAppearances.home,0);
 assert.equal(state.events.filter(e=>e.type==='PLATE_APPEARANCE_ENDED').length,1);
 assert(!state.events.some(e=>e.demoForcedContact));
 assert(state.events.some(e=>e.type==='PITCH_RESOLVED'&&e.model==='B22_DEMO'));
 assert.equal(validateMatch(state).ok,true);assert(steps>=2);
});

test('B2510 deja la media entrada justo al cambio de lado o fin de juego',()=>{
 const m=demo(),{state,steps}=run(m,'HALF');
 assert.equal(state.half,'BOTTOM');assert.equal(state.inning,1);assert.equal(state.status,'IN_PROGRESS');
 assert.equal(state.events.filter(e=>e.type==='HALF_FINISHED').length,1);
 assert(!state.events.some(e=>e.type==='PITCH_RESOLVED'&&e.half==='BOTTOM'));
 assert(steps>2);assert.equal(validateMatch(state).ok,true);
});

test('B2510 partido completo con marcador y box score coherentes en DEMO',()=>{
 const {state}=run(demo(),'MATCH');
 assert.equal(state.status,'FINISHED');assert.notEqual(state.score.home,state.score.away);
 assert.equal(state.events.filter(e=>e.type==='MATCH_FINISHED').length,1);
 assert.equal(state.innings.home.reduce((x,y)=>x+y,0),state.score.home);
 assert.equal(state.innings.away.reduce((x,y)=>x+y,0),state.score.away);
 assert.equal(validateMatch(state).ok,true);
 const box=buildBoxScore(state);
 assert.equal(box.complete,true);assert.equal(box.battingTotals.home.R,state.score.home);
 assert.equal(box.battingTotals.away.R,state.score.away);
});

test('B2510 usa exactamente los mismos eventos que pasos manuales automáticos',()=>{
 const initial=demo();const session=makeAutoSessionB2510(initial,'TURN');
 const result=advanceAutoBatchB2510(initial,{session,maxActions:32});
 let byHand=initial;
 for(let i=0;i<result.actions;i++)byHand=autoStepB2510(byHand);
 assert.deepEqual(result.state,byHand);
 assert.equal(result.done,true);
});

test('B2510 atiende contacto pendiente sin contar lanzamiento extra',()=>{
 let game=applyMatchAction(demo(),{type:'START_MATCH'});
 game=applyMatchAction(game,{type:'RESOLVE_PITCH',outcome:'FAIR_CONTACT',demoForcedContact:true});
 assert(game.pendingContact);const prevPitches=game.pitchCounts.home;
 const result=autoStepB2510(game);
 assert.equal(result.pitchCounts.home,prevPitches);
 assert.equal(result.pendingContact,null);
 assert.equal(result.events.filter(e=>e.type==='CONTACT_COMPLETED').length,1);
 assert.equal(validateMatch(result).ok,true);
});

test('B2510 exhibición T-061 nueva llega a final sin alterar ARM ni datos originales',()=>{
 const initial=exhibition(),snapshot=JSON.stringify(initial.scouting.physicalProfiles);
 const {state,steps}=run(initial,'MATCH');
 assert.equal(state.status,'FINISHED');assert.equal(validateMatch(state).ok,true);
 assert.equal(JSON.stringify(state.scouting.physicalProfiles),snapshot);
 assert.equal(state.scouting.defensiveDecisionModel,'B259_FIELDING_AND_BASERUNNING_PROVISIONAL_v1');
 const contacts=state.events.filter(e=>e.type==='CONTACT_COMPLETED');assert(contacts.length>0);
 assert(contacts.every(e=>e.contact.measurement==='SIMULATED_NOT_OBSERVED'));
 assert(!state.events.some(e=>e.demoForcedContact));assert(steps>10);
 assert.equal(load('data/simulation/politica_atributos.json').gameplayEnabled,false);
});

test('B2510 admite las tres estrategias existentes y mantiene la reproducibilidad entre tandas',()=>{
 const start=demo();const session=makeAutoSessionB2510(start,'HALF');
 const batch=advanceAutoBatchB2510(start,{session,maxActions:4,target:'CHASE',approach:'PATIENT'});
 assert.equal(batch.actions,4);
 let joined=batch.state;while(!isAutoGoalReachedB2510(joined,session))joined=advanceAutoBatchB2510(joined,{session,maxActions:32,target:'CHASE',approach:'PATIENT'}).state;
 const one=run(start,'HALF',{target:'CHASE',approach:'PATIENT'}).state;
 assert.deepEqual(joined,one);
});

test('B2510 controla pausa, sesiones ajenas, límites y estrategias inválidas',()=>{
 const state=demo();const session=makeAutoSessionB2510(state,'TURN');
 assert.throws(()=>makeAutoSessionB2510(state,'INVALIDO'),/Objetivo/);
 assert.throws(()=>advanceAutoBatchB2510(state,{session,maxActions:65}),/Tamaño/);
 assert.throws(()=>advanceAutoBatchB2510(state,{session,target:'PITCHEO_REAL'}),/Estrategia/);
 assert.throws(()=>advanceAutoBatchB2510(demo(),{session}),/perteneciente a otro partido/);
 const playing=applyMatchAction(state,{type:'START_MATCH'});
 const paused=applyMatchAction(playing,{type:'PAUSE_MATCH'});
 assert.throws(()=>makeAutoSessionB2510(paused,'MATCH'),/Reanuda/);
 assert.throws(()=>advanceAutoBatchB2510(paused,{session}),/pausado/);
});

test('B2510 muestra tres ritmos de simulación en la pantalla',()=>{
 const html=renderLabScreen({labMatch:exhibition(),catalog,scoutingData:scouting,physicalData:physical,positionsData:positions});
 for(const text of ['BLOQUE 2.5.10','Híbrido · Simular turno completo','Rápido · Simular media entrada','Rápido · Simular encuentro completo','lab-auto-progress'])assert(html.includes(text),text);
 assert(!html.includes('Simular contacto + fildeo B2.3'));
});

test('B2510 acciones de UI simulan turno y media entrada sin botones guionizados',async()=>{
 const model={labMatch:exhibition(),catalog,scoutingData:scouting,physicalData:physical,positionsData:positions};
 const first=await handleLabAction(model,'lab-auto-turn');
 assert.match(first,/Turno completo/);assert.equal(model.labMatch.plateAppearances.away,1);
 assert.equal(model.labAutoLast.completed,true);assert.equal(model.labAutoBusy,false);
 const second=await handleLabAction(model,'lab-auto-half');
 assert.match(second,/Media entrada/);assert.equal(model.labMatch.half,'BOTTOM');
 assert.equal(validateMatch(model.labMatch).ok,true);
 assert.match(renderLabScreen(model),/Última simulación:/);
});

test('B2510 acción de UI termina el encuentro completo y respeta el resultado',async()=>{
 const model={labMatch:exhibition(),catalog,scoutingData:scouting,physicalData:physical,positionsData:positions};
 const message=await handleLabAction(model,'lab-auto-match');
 assert.match(message,/Encuentro completo/);
 assert.equal(model.labMatch.status,'FINISHED');
 assert.equal(model.labAutoLast.completed,true);
 assert.equal(model.labAutoBusy,false);
 assert.equal(validateMatch(model.labMatch).ok,true);
 assert.match(renderLabScreen(model),/FINAL/);
});

test('B2510 demuestra integridad y ausencia de cambios en datos fuente',()=>{
 const game=exhibition();assert.equal(game.scouting.defensivePositioningModel,'B258_POSITION_AWARE_ARM_INTACT_v1');
 assert(game.scouting.defensiveAlignments.home.assignments.every(a=>(a.penalty?.armPct??0)===0));
 assert.equal(catalog.players.length,444);
 assert.equal(physical.gameplayEnabled,false);assert.equal(positions.gameplayEnabled,false);
});

test('B2510 cubre los 30 enfrentamientos completos T-061 con el mismo motor',()=>{
 let finished=0,totalContacts=0,totalPitch=0;
 for(const home of catalog.teams)for(const away of catalog.teams)if(home.id!==away.id){
  const m=makeScoutingMatch({matchId:`lab-b2510-auto-${home.id}-${away.id}`,catalog,scouting,physicalData:physical,positionsData:positions,homeTeamId:home.id,awayTeamId:away.id,regulationInnings:1,positioningRules:'B259'});
  const {state,steps}=run(m,'MATCH');
  assert.equal(validateMatch(state).ok,true);assert.equal(state.status,'FINISHED');assert(steps>=6);
  assert.equal(buildBoxScore(state).complete,true);
  assert(state.events.every(e=>!e.demoForcedContact));
  assert(state.scouting.defensiveAlignments.home.assignments.every(a=>(a.penalty?.armPct??0)===0));
  totalContacts+=state.events.filter(e=>e.type==='CONTACT_COMPLETED').length;
  totalPitch+=state.events.filter(e=>e.type==='PITCH_RESOLVED').length;
  finished++;
 }
 assert.equal(finished,30);assert(totalContacts>150);assert(totalPitch>350);
});

test('B2510 partido DEMO de 9 entradas completo respeta el box score y los cambios de mitad',()=>{
 const {state,steps}=run(demo(9),'MATCH');
 assert.equal(state.status,'FINISHED');assert(state.inning>=9);assert(steps>100);
 assert(state.events.filter(e=>e.type==='HALF_FINISHED').length>=17);
 assert.equal(buildBoxScore(state).complete,true);
 assert.equal(validateMatch(state).ok,true);
});


test('B2510 permite recuperar un estado intermedio serializado y continuar sin alterar el motor',()=>{
 const initial=exhibition(),first=run(initial,'TURN').state;
 const restored=JSON.parse(JSON.stringify(first));
 assert.equal(validateMatch(restored).ok,true);
 const result=run(restored,'HALF').state;
 assert.equal(result.half,'BOTTOM');
 assert.equal(validateMatch(result).ok,true);
 assert.equal(restored.half,'TOP');
 assert(restored.events.length<result.events.length);
 assert.equal(result.scouting.defensiveDecisionModel,initial.scouting.defensiveDecisionModel);
});

test('B2510 permite usar un laboratorio heredado B258 sin cambiar su política defensiva',()=>{
 const legacy=makeScoutingMatch({matchId:'lab-b2510-legacy-b258',catalog,scouting,physicalData:physical,positionsData:positions,homeTeamId:'estrellas',awayTeamId:'gigantes',regulationInnings:1,positioningRules:'B258'});
 assert.equal(legacy.scouting.defensiveDecisionModel,undefined);
 const {state}=run(legacy,'HALF');
 assert.equal(state.scouting.defensiveDecisionModel,undefined);
 assert.equal(state.scouting.defensivePositioningModel,legacy.scouting.defensivePositioningModel);
 assert.equal(validateMatch(state).ok,true);
});
