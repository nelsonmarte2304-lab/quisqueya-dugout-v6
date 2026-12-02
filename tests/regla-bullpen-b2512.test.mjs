import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeScoutingMatch} from '../js/engine/scouting-match.js';
import {applyMatchAction,fieldingSide,validateMatch} from '../js/engine/match-engine.js';
import {pitcherChangeEligibilityB2512,PITCHER_RULES_B2512} from '../js/engine/pitcher-rules-b2512.js';
import {availableRelieversB2511,adviseReliefB2511} from '../js/engine/bullpen-b2511.js';
import {renderLabScreen} from '../js/ui/lab-screen.js';
const load=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const catalog=load('data/catalogo_v6_base.json');
const scouting=load('data/simulation/perfiles_t061_b25.json');
const physical=load('data/simulation/atributos_fisicos_b255.json');
const positions=load('data/simulation/posiciones_secundarias_b257.json');
const roles=load('data/simulation/roles_lanzadores_b2512.json');
const make=(homeTeamId='licey',awayTeamId='aguilas')=>makeScoutingMatch({matchId:'lab-b2512-'+homeTeamId+'-'+awayTeamId,catalog,scouting,physicalData:physical,positionsData:positions,pitcherRolesData:roles,homeTeamId,awayTeamId,positioningRules:'B259',experimentalBullpen:true});
const begin=()=>applyMatchAction(make(),{type:'START_MATCH'});
const HBP=s=>applyMatchAction(s,{type:'RESOLVE_PITCH',outcome:'HBP'});
const OUT=s=>applyMatchAction(s,{type:'RESOLVE_PLAY',outcome:'OUT'});
const relieve=s=>applyMatchAction(s,{type:'CHANGE_PITCHER',pitcherUid:availableRelieversB2511(s)[0]});
test('B2512 selecciona abridores protegidos y excluye futuros posibles abridores del bullpen en 30 enfrentamientos',()=>{
 for(const h of catalog.teams)for(const a of catalog.teams){if(h.id===a.id)continue;const m=make(h.id,a.id);
  for(const side of ['home','away']){
   const use=m.scouting.pitcherUseB2512,pool=m.scouting.bullpenB2511[side],protectedUids=use.protectedRotation[side];
   assert.equal(use.rules,PITCHER_RULES_B2512);
   assert(protectedUids.every(uid=>!pool.includes(uid)&&!m.scouting.dailyRosterB2511[side].includes(uid)));
   assert(pool.every(uid=>use.roles[uid].classification==='RELIEVER_REFERENCE'));
   assert(use.uncertainExcluded[side].every(uid=>!pool.includes(uid)&&!m.scouting.dailyRosterB2511[side].includes(uid)));
   assert(m.scouting.dailyRosterB2511[side].length<=28);
   const p=m.teams[side].pitcherUid;assert(use.roles[p]);
  } assert.equal(validateMatch(m).ok,true);
 }
});
test('B2512 impide relevar hasta terminar tres PA, incluso con muchos pitcheos',()=>{
 let s=begin();const uid=s.activePitchers.home;
 assert.equal(pitcherChangeEligibilityB2512(s,'home').remaining,3);
 assert.throws(()=>relieve(s),/Regla de tres bateadores/);
 s=applyMatchAction(s,{type:'RESOLVE_PITCH',outcome:'BALL'});
 assert.equal(pitcherChangeEligibilityB2512(s,'home').remaining,3);
 for(let i=0;i<2;i++)s=HBP(s);
 assert.equal(pitcherChangeEligibilityB2512(s,'home').faced,2);
 assert.throws(()=>relieve(s),/faltan 1/);
 s=HBP(s);assert.equal(pitcherChangeEligibilityB2512(s,'home').remaining,0);
 s=relieve(s);assert.notEqual(s.activePitchers.home,uid);
 assert.equal(pitcherChangeEligibilityB2512(s,'home').faced,0);
 assert.throws(()=>relieve(s),/Regla de tres bateadores/);
 assert.equal(validateMatch(s).ok,true);
});
test('B2512 relevo autorizado luego de terminar media entrada con menos de 3 PA al regresar a defender',()=>{
 let x=begin();for(let i=0;i<3;i++)x=HBP(x);
 x=OUT(x);
 x=OUT(x);
 const firstReliever=availableRelieversB2511(x)[0];x=applyMatchAction(x,{type:'CHANGE_PITCHER',pitcherUid:firstReliever});
 x=OUT(x); // finaliza TOP; pitcher enfrentó 1 PA
 assert.equal(x.half,'BOTTOM');
 // Termina bottom (el lanzador visitante no entra en la cuenta del relevista local)
 for(let i=0;i<3;i++)x=OUT(x);
 assert.equal(x.half,'TOP');
 const elig=pitcherChangeEligibilityB2512(x,'home');assert.equal(elig.faced,1);assert.equal(elig.betweenInnings,true);
 assert.equal(elig.allowed,true);x=relieve(x);assert.equal(validateMatch(x).ok,true);
});
test('B2512 si el pitcher regresa al inning y vuelve a lanzar, debe completar PA pendientes',()=>{
 let x=begin();for(let i=0;i<3;i++)x=HBP(x);for(let i=0;i<2;i++)x=OUT(x);
 x=relieve(x);x=OUT(x);
 for(let i=0;i<3;i++)x=OUT(x);
 assert.equal(pitcherChangeEligibilityB2512(x,'home').allowed,true);
 x=applyMatchAction(x,{type:'RESOLVE_PITCH',outcome:'BALL'});
 assert.equal(pitcherChangeEligibilityB2512(x,'home').betweenInnings,false);
 assert.throws(()=>relieve(x),/Regla de tres bateadores/);
 x=HBP(x);x=HBP(x);assert.equal(pitcherChangeEligibilityB2512(x,'home').allowed,true);
});
test('B2512 IA, UI y guardados respetan bloqueo por turnos y muestran motivo',()=>{
 let s=begin();let a=adviseReliefB2511(s);assert.equal(a.eligibility.allowed,false);assert.equal(a.shouldChange,false);
 const model={labMatch:s,catalog,scoutingData:scouting,physicalData:physical,positionsData:positions};
 const html=renderLabScreen(model);
 assert.match(html,/BLOQUEADO · 0\/3 PA/);
 assert.match(html,/Abridores protegidos para la rotación/);
 assert.equal(validateMatch(JSON.parse(JSON.stringify(s))).ok,true);
});
test('B2512 guardado anterior sin la regla mantiene intacto el relevo experimental B2511',()=>{
 let s=make();delete s.scouting.pitcherUseB2512;
 s=applyMatchAction(s,{type:'START_MATCH'});
 assert.equal(pitcherChangeEligibilityB2512(s,fieldingSide(s)).enforced,false);
 s=relieve(s);assert.equal(validateMatch(s).ok,true);
});
test('B2512 valida separación: no se puede introducir un abridor protegido en el pool',()=>{
 let s=make();const uid=s.scouting.pitcherUseB2512.protectedRotation.home[0];
 assert(uid,'Caso Licey reserva algún abridor');
 s.scouting.bullpenB2511.home.push(uid);
 assert.equal(validateMatch(s).ok,false);
});

test('B2512 UI no permite crear partido nuevo si falta el archivo de reglas y roles',async()=>{
 const model={catalog,scoutingData:scouting,labMatch:make(),pitcherRolesData:null};
 const {handleLabAction}=await import('../js/ui/lab-screen.js');
 await assert.rejects(handleLabAction(model,'lab-scout-new'),/se bloquea la creación/);
});
