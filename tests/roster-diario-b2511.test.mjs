import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeScoutingMatch} from '../js/engine/scouting-match.js';
import {applyMatchAction,validateMatch,fieldingSide} from '../js/engine/match-engine.js';
import {rosterAvailabilityB2511,availableRelieversB2511,adviseReliefB2511,DAILY_ROSTER_MODEL_B2511} from '../js/engine/bullpen-b2511.js';
import {autoStepB2510} from '../js/engine/auto-simulation-b2510.js';
import {renderLabScreen,handleLabAction} from '../js/ui/lab-screen.js';
const load=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const catalog=load('data/catalogo_v6_base.json');
const scouting=load('data/simulation/perfiles_t061_b25.json');
const physical=load('data/simulation/atributos_fisicos_b255.json');
const positions=load('data/simulation/posiciones_secundarias_b257.json');
const create=(homeTeamId='licey',awayTeamId='aguilas')=>makeScoutingMatch({matchId:'lab-roster-'+homeTeamId+'-'+awayTeamId,catalog,scouting,physicalData:physical,positionsData:positions,homeTeamId,awayTeamId,positioningRules:'B259',experimentalBullpen:true});

test('B2511 crea rosters experimentales de 28 con bullpen variable, suplentes y sin repetidos para seis equipos',()=>{
 for(const home of catalog.teams){for(const away of catalog.teams){if(home.id===away.id)continue;
  const m=create(home.id,away.id),d=m.scouting.dailyRosterB2511;
  assert.equal(d.model,DAILY_ROSTER_MODEL_B2511);
  assert.equal(d.officialRoster,false);assert.equal(d.importEligibility,'NOT_VERIFIED_T061_LAB_ONLY');
  for(const side of ['home','away']){
   assert(d[side].length<=28);assert(d[side].length>=10);
   assert.equal(new Set(d[side]).size,d[side].length);
   assert(m.teams[side].lineup.every(x=>d[side].includes(x.playerUid)));
   assert(d[side].includes(m.teams[side].pitcherUid));
   assert(m.scouting.bullpenB2511[side].every(uid=>d[side].includes(uid)));
   assert(d.bench[side].every(uid=>d[side].includes(uid)));
   assert(m.scouting.bullpenB2511[side].length>4,'No hay límite fijo de 4 relevistas');
  }
  assert.equal(validateMatch(m).ok,true);
 }}
});

test('B2511 permite reservar y reactivar a un relevista elegible con evento auditable',()=>{
 let s=create(),uid=s.scouting.bullpenB2511.home[0];
 const before=JSON.stringify(s);
 s=applyMatchAction(s,{type:'SET_PLAYER_AVAILABILITY_B2511',side:'home',playerUid:uid,reason:'MANAGER_REST'});
 assert.equal(rosterAvailabilityB2511(s,'home',uid).available,false);
 assert.equal(s.events.at(-1).type,'PLAYER_AVAILABILITY_CHANGED');
 assert.equal(availableRelieversB2511(s,'home').includes(uid),false);
 assert.equal(validateMatch(s).ok,true);assert.equal(JSON.stringify(create()),before);
 s=applyMatchAction(s,{type:'SET_PLAYER_AVAILABILITY_B2511',side:'home',playerUid:uid,reason:null});
 assert.equal(rosterAvailabilityB2511(s,'home',uid).available,true);
 assert.equal(availableRelieversB2511(s,'home').includes(uid),true);
});

test('B2511 bloquea la sustitución manual cuando el relevista está reservado y la permite al habilitarlo',()=>{
 let s=create(),uid=s.scouting.bullpenB2511.home[0];
 s=applyMatchAction(s,{type:'SET_PLAYER_AVAILABILITY_B2511',side:'home',playerUid:uid,reason:'MANAGER_REST'});
 s=applyMatchAction(s,{type:'START_MATCH'});
 assert.throws(()=>applyMatchAction(s,{type:'CHANGE_PITCHER',pitcherUid:uid}),/bloqueado/);
 s=applyMatchAction(s,{type:'SET_PLAYER_AVAILABILITY_B2511',side:'home',playerUid:uid,reason:null});
 s=applyMatchAction(s,{type:'CHANGE_PITCHER',pitcherUid:uid});
 assert.equal(s.activePitchers.home,uid);
 assert.equal(validateMatch(s).ok,true);
 assert(!availableRelieversB2511(s).includes(uid));
 assert.throws(()=>applyMatchAction(s,{type:'SET_PLAYER_AVAILABILITY_B2511',side:'home',playerUid:uid,reason:'MANAGER_REST'}),/actualmente en el terreno/);
});

test('B2511 no deja reservar titular, usar jugador fuera del roster ni inventar lesiones',()=>{
 const s=create();const starter=s.teams.home.pitcherUid;
 assert.throws(()=>applyMatchAction(s,{type:'SET_PLAYER_AVAILABILITY_B2511',side:'home',playerUid:starter,reason:'MANAGER_REST'}),/actualmente en el terreno/);
 assert.throws(()=>applyMatchAction(s,{type:'SET_PLAYER_AVAILABILITY_B2511',side:'away',playerUid:starter,reason:'MANAGER_REST'}),/fuera del roster/);
 const uid=s.scouting.bullpenB2511.home[0];
 assert.throws(()=>applyMatchAction(s,{type:'SET_PLAYER_AVAILABILITY_B2511',side:'home',playerUid:uid,reason:'SUSPENDED'}),/no permitido/);
 assert.throws(()=>applyMatchAction(s,{type:'SET_PLAYER_AVAILABILITY_B2511',side:'home',playerUid:uid,reason:'INJURED'}),/no permitido/);
});

test('B2511 avisa cuando un relevista está reservado y nunca lo sugiere para relevar',()=>{
 let s=create();let uid=s.scouting.bullpenB2511.home[0];
 s=applyMatchAction(s,{type:'SET_PLAYER_AVAILABILITY_B2511',side:'home',playerUid:uid,reason:'MANAGER_REST'});
 s=applyMatchAction(s,{type:'START_MATCH'});
 const advice=adviseReliefB2511(s);
 assert(!advice.options.includes(uid));assert.notEqual(advice.suggestedUid,uid);
 const next=autoStepB2510(s,{manageBullpen:true});
 assert.notEqual(next.events.at(-1).type,'PITCHER_CHANGED');
 assert.equal(validateMatch(next).ok,true);
});

test('B2511 permite bloquear suplentes sin modificar atributos originales y queda guardado en JSON',()=>{
 let s=create(),uid=s.scouting.dailyRosterB2511.bench.away[0];
 const physicalBefore=JSON.stringify(s.scouting.physicalProfiles[uid]);
 s=applyMatchAction(s,{type:'SET_PLAYER_AVAILABILITY_B2511',side:'away',playerUid:uid,reason:'MANAGER_REST'});
 assert.equal(rosterAvailabilityB2511(s,'away',uid).reason,'MANAGER_REST');
 assert.equal(JSON.stringify(s.scouting.physicalProfiles[uid]),physicalBefore);
 const restored=JSON.parse(JSON.stringify(s));assert.equal(validateMatch(restored).ok,true);
 assert.equal(rosterAvailabilityB2511(restored,'away',uid).available,false);
 assert.equal(load('data/simulation/politica_atributos.json').gameplayEnabled,false);
});

test('B2511 validación rechaza un roster de más de 28, repetidos, miembros ausentes y bloqueos a titulares',()=>{
 const m=create();let s=structuredClone(m);
 s.scouting.dailyRosterB2511.home.push('pl_extra_fake_10');
 assert.equal(validateMatch(s).ok,false);
 s=structuredClone(m);s.scouting.dailyRosterB2511.home.push(s.scouting.dailyRosterB2511.home[0]);
 assert.equal(validateMatch(s).ok,false);
 s=structuredClone(m);s.scouting.dailyRosterB2511.home=s.scouting.dailyRosterB2511.home.filter(u=>u!==m.teams.home.pitcherUid);
 assert.equal(validateMatch(s).ok,false);
 s=structuredClone(m);s.scouting.dailyRosterB2511.blocked.home[m.teams.home.pitcherUid]='MANAGER_REST';
 assert.equal(validateMatch(s).ok,false);
});

test('B2511 UI muestra roster, motivo de reserva y no muestra cifra fija de cuatro relevistas',async()=>{
 const model={labMatch:create(),catalog,scoutingData:scouting,physicalData:physical,positionsData:positions};
 let html=renderLabScreen(model);
 assert.match(html,/roster diario experimental de hasta 28/i);
 assert.match(html,/lab-daily-roster-b2511/);
 assert.match(html,/lab-roster-toggle/);
 assert.doesNotMatch(html,/hasta 4 relevistas/);
 const uid=model.labMatch.scouting.bullpenB2511.home[0];
 await handleLabAction(model,'lab-roster-toggle',`home|${uid}`);
 html=renderLabScreen(model);
 assert.match(html,/DESCANSO DEL DIRIGENTE · BLOQUEADO/);
 assert(!availableRelieversB2511(model.labMatch,'home').includes(uid));
 await handleLabAction(model,'lab-roster-toggle',`home|${uid}`);
 assert(availableRelieversB2511(model.labMatch,'home').includes(uid));
});

test('B2511 guardados anteriores sin roster experimental conservan el bullpen y el motor antiguos',()=>{
 let s=create();delete s.scouting.dailyRosterB2511;delete s.scouting.substitutionB2513;delete s.scouting.managerAIB2514;delete s.scouting.advancedSubB2517;delete s.scouting.doubleSwitchB2518; // simular archivo real anterior a B2511
 assert.equal(validateMatch(s).ok,true);
 s=applyMatchAction(s,{type:'START_MATCH'});
 const uid=s.scouting.bullpenB2511.home[0];
 s=applyMatchAction(s,{type:'CHANGE_PITCHER',pitcherUid:uid});
 assert.equal(s.activePitchers.home,uid);
 assert.equal(validateMatch(s).ok,true);
});

test('B2511 el cambio automático elige un relevista habilitado y nunca al reservado',()=>{
 let s=create(),blockedUid=s.scouting.bullpenB2511.home[0];
 s=applyMatchAction(s,{type:'SET_PLAYER_AVAILABILITY_B2511',side:'home',playerUid:blockedUid,reason:'MANAGER_REST'});
 s=applyMatchAction(s,{type:'START_MATCH'});
 for(let i=0;i<20;i++)s=applyMatchAction(s,{type:'RESOLVE_PITCH',outcome:'HBP'});
 const advice=adviseReliefB2511(s);
 assert.equal(advice.shouldChange,true);assert.equal(advice.autoEligible,true);
 assert.notEqual(advice.suggestedUid,blockedUid);
 const next=autoStepB2510(s,{manageBullpen:true});
 assert.equal(next.events.at(-1).type,'PITCHER_CHANGED');
 assert.equal(next.events.at(-1).decision,'AUTOMATIC_B2511');
 assert.notEqual(next.activePitchers.home,blockedUid);
 assert.equal(validateMatch(next).ok,true);
});

test('B2511 nunca improvisa relevista si todos los del roster están reservados',()=>{
 let s=create();const pool=s.scouting.bullpenB2511.home;
 for(const uid of pool)s=applyMatchAction(s,{type:'SET_PLAYER_AVAILABILITY_B2511',side:'home',playerUid:uid,reason:'MANAGER_REST'});
 s=applyMatchAction(s,{type:'START_MATCH'});
 for(let i=0;i<20;i++)s=applyMatchAction(s,{type:'RESOLVE_PITCH',outcome:'HBP'});
 assert.equal(adviseReliefB2511(s).shouldChange,false);
 assert.equal(availableRelieversB2511(s).length,0);
 const next=autoStepB2510(s,{manageBullpen:true});
 assert.equal(next.events.at(-1).type,'PITCH_RESOLVED');
 assert.equal(next.activePitchers.home,s.activePitchers.home);
 assert.equal(validateMatch(next).ok,true);
});
