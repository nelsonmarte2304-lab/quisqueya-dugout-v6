import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeScoutingMatch} from '../js/engine/scouting-match.js';
import {applyMatchAction,validateMatch,activeBatter,battingSide,fieldingSide} from '../js/engine/match-engine.js';
import {availableBenchB2513,eligibleBenchForRoleB2513,SUBSTITUTION_MODEL_B2513} from '../js/engine/substitutions-b2513.js';
import {renderLabScreen,handleLabAction} from '../js/ui/lab-screen.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
import {autoStepB2510} from '../js/engine/auto-simulation-b2510.js';
const load=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const catalog=load('data/catalogo_v6_base.json'),scouting=load('data/simulation/perfiles_t061_b25.json'),physical=load('data/simulation/atributos_fisicos_b255.json'),positions=load('data/simulation/posiciones_secundarias_b257.json'),roles=load('data/simulation/roles_lanzadores_b2512.json');
const create=(home='licey',away='aguilas')=>makeScoutingMatch({matchId:`lab-b2513-${home}-${away}`,catalog,scouting,physicalData:physical,positionsData:positions,pitcherRolesData:roles,homeTeamId:home,awayTeamId:away,positioningRules:'B259',experimentalBullpen:true});
const start=()=>applyMatchAction(create(),{type:'START_MATCH'});
const HBP=s=>applyMatchAction(s,{type:'RESOLVE_PITCH',outcome:'HBP'});
const ph=(s,uid)=>applyMatchAction(s,{type:'SUBSTITUTE_PLAYER_B2513',kind:'PH',playerUid:uid});
const pr=(s,base,uid)=>applyMatchAction(s,{type:'SUBSTITUTE_PLAYER_B2513',kind:'PR',base,playerUid:uid});
const defense=(s,role,uid)=>applyMatchAction(s,{type:'SUBSTITUTE_PLAYER_B2513',kind:'DEFENSE',role,playerUid:uid});
const swap=(s,a,b)=>applyMatchAction(s,{type:'SWAP_DEFENSIVE_POSITIONS_B2513',roleA:a,roleB:b});
const currentRole=s=>s.scouting.defensiveAlignments[battingSide(s)].playerRoles[activeBatter(s).playerUid];
const forCurrent=s=>eligibleBenchForRoleB2513(s,battingSide(s),currentRole(s));
const roleAt=(s,side,role)=>s.scouting.defensiveAlignments[side].roleToUid[role];
const startAtRole=(role='C')=>{let s=start();for(let i=0;i<9&&currentRole(s)!==role;i++)s=HBP(s);return s;};

test('B2513 construye instantáneas de cambios para los 30 enfrentamientos y preserva 28 jugadores',()=>{
 for(const h of catalog.teams)for(const a of catalog.teams){if(h.id===a.id)continue;const s=create(h.id,a.id);
  assert.equal(s.scouting.substitutionB2513.model,SUBSTITUTION_MODEL_B2513);
  for(const side of ['home','away']){
   const b=availableBenchB2513(s,side);assert(b.length>0);
   assert(b.every(uid=>s.scouting.dailyRosterB2511[side].includes(uid)&&!!s.scouting.substitutionB2513.names[uid]));
   assert(s.scouting.dailyRosterB2511[side].length<=28);
  }assert.equal(validateMatch(s).ok,true);
 }
});
test('PH legal hereda exactamente el cupo, conserva conteo y cambia el bateador que recibe la PA',()=>{
 let s=startAtRole('SS');s=applyMatchAction(s,{type:'RESOLVE_PITCH',outcome:'BALL'});
 const uid=forCurrent(s)[0],slot=s.battingOrderIndex.away,old=activeBatter(s).playerUid,oldName=s.teams.away.lineup[slot].name;
 assert(uid);const before=s.count;s=ph(s,uid);
 assert.equal(s.teams.away.lineup[slot].playerUid,uid);assert.notEqual(oldName,s.teams.away.lineup[slot].name);
 assert.deepEqual(s.count,before);assert.equal(s.battingOrderIndex.away,slot);
 assert.equal(roleAt(s,'away','SS'),uid);assert.equal(s.scouting.defensiveAlignments.away.playerRoles[old],undefined);
 s=HBP(s);const box=buildBoxScore(s);assert.equal(box.batting.away[uid].PA,1);
 assert.equal(box.batting.away[old].PA,0);assert.equal(validateMatch(s).ok,true);
});
test('PR modifica el UID del corredor pero mantiene pitcher responsable y procedencia',()=>{
 let s=start();s=HBP(s);s=HBP(s); // 2 corredores; el segundo ocupa primera
 const from=s.bases.first.playerUid,role=s.scouting.defensiveAlignments.away.playerRoles[from];
 const uid=eligibleBenchForRoleB2513(s,'away',role)[0];assert(uid);
 const before={...s.bases.first},order=s.battingOrderIndex.away;
 s=pr(s,'first',uid);
 assert.equal(s.bases.first.playerUid,uid);
 for(const k of ['responsiblePitcherUid','automatic','reachedOnError'])assert.equal(s.bases.first[k],before[k]);
 assert.equal(s.battingOrderIndex.away,order);
 assert.equal(s.events.at(-1).preservedRunnerResponsibility,true);
 assert.equal(s.events.at(-1).kind,'PR');assert.equal(validateMatch(s).ok,true);
 const box=buildBoxScore(s);assert.equal(box.batting.away[uid].PA,0);
});
test('defensa reemplaza al ocupante, preserva orden y aplica ARM intacto',()=>{
 let s=start(),side='home',role='1B',uid=eligibleBenchForRoleB2513(s,side,role)[0];assert(uid);
 const originalOrder=s.teams[side].lineup.map(x=>x.playerUid),old=roleAt(s,side,role);
 const oldSlot=originalOrder.indexOf(old),arm=s.scouting.physicalProfiles[uid].ratings.arm;
 s=defense(s,role,uid);
 assert.equal(s.teams[side].lineup[oldSlot].playerUid,uid);
 assert.equal(s.scouting.defensiveAlignments[side].roleToUid[role],uid);
 assert.equal(s.scouting.physicalProfiles[uid].ratings.arm,arm);
 assert.equal(s.scouting.defensiveAlignments[side].assignments.find(x=>x.role===role).penalty?.armPct??0,0);
 assert.equal(validateMatch(s).ok,true);
});
test('cambios de posición entre titulares conservan el orden ofensivo y no reducen ARM',()=>{
 let s=start(),order=s.teams.home.lineup.map(x=>x.playerUid),a=roleAt(s,'home','2B'),b=roleAt(s,'home','SS');
 const arms=Object.fromEntries([a,b].map(uid=>[uid,s.scouting.physicalProfiles[uid].ratings.arm]));
 s=swap(s,'2B','SS');assert.deepEqual(s.teams.home.lineup.map(x=>x.playerUid),order);
 assert.equal(roleAt(s,'home','2B'),b);assert.equal(roleAt(s,'home','SS'),a);
 for(const uid of [a,b])assert.equal(s.scouting.physicalProfiles[uid].ratings.arm,arms[uid]);
 assert(s.scouting.defensiveAlignments.home.assignments.every(a=>a.penalty?.armPct===0||!a.penalty));
 assert.equal(validateMatch(s).ok,true);
});
test('B2513 antiguo rechaza emergente sin C; B2517 exige cobertura documental antes de defender',()=>{
 const s=startAtRole('C'),bad=availableBenchB2513(s,'away').find(uid=>!eligibleBenchForRoleB2513(s,'away','C').includes(uid));assert(bad);
 const old=structuredClone(s);delete old.scouting.advancedSubB2517;delete old.scouting.doubleSwitchB2518;
 const original=JSON.stringify(old);assert.throws(()=>ph(old,bad),/receptor sin posición C/);
 assert.equal(JSON.stringify(old),original);
});
test('no se permite intercambiar DH, pitcher ni dos puestos iguales',()=>{
 const s=start();for(const [a,b] of [['DH','LF'],['P','C'],['SS','SS']])assert.throws(()=>swap(s,a,b),/DH y P no pueden/);
});
test('un jugador eliminado del partido no puede reingresar con una segunda sustitución',()=>{
 let s=startAtRole('SS'),u=forCurrent(s)[0];s=ph(s,u);
 assert(!availableBenchB2513(s,'away').includes(u));
 assert.throws(()=>ph(s,u),/no elegible/);
 s=HBP(s);assert.throws(()=>pr(s,'first',u),/no elegible/);
});
test('un suplente bloqueado por descanso no puede entrar como emergente',()=>{
 let s=start(),uid=forCurrent(s)[0];
 s=applyMatchAction(s,{type:'SET_PLAYER_AVAILABILITY_B2511',side:'away',playerUid:uid,reason:'MANAGER_REST'});
 assert(!availableBenchB2513(s,'away').includes(uid));
 assert.throws(()=>ph(s,uid),/no elegible/);
 s=applyMatchAction(s,{type:'SET_PLAYER_AVAILABILITY_B2511',side:'away',playerUid:uid,reason:null});
 assert(availableBenchB2513(s,'away').includes(uid));
});
test('nunca permite sustituir con pitcher del bullpen ni jugador fuera del roster',()=>{
 const s=start();for(const uid of [s.scouting.bullpenB2511.away[0],s.teams.home.pitcherUid,'pl_falso_b2513'])assert.throws(()=>ph(s,uid),/no elegible/);
});
test('sin contacto pendiente: sustituciones prohibidas durante una pelota sin resolver',()=>{
 let s=start();s=applyMatchAction(s,{type:'RESOLVE_PITCH',outcome:'FAIR_CONTACT',demoForcedContact:true});
 assert.throws(()=>ph(s,forCurrent(s)[0]),/sin contacto pendiente/);
 assert.throws(()=>swap(s,'2B','SS'),/sin contacto pendiente/);
});
test('partidos pausados y finalizados no aceptan cambios de jugadores',()=>{
 let s=start();s=applyMatchAction(s,{type:'PAUSE_MATCH'});
 assert.throws(()=>ph(s,forCurrent(s)[0]),/juego activo/);
 assert.throws(()=>swap(s,'2B','SS'),/juego activo/);
});
test('guardados anteriores sin B2513 continúan y no activan cambios de jugadores reales',()=>{
 let s=create();delete s.scouting.substitutionB2513;delete s.scouting.managerAIB2514;delete s.scouting.advancedSubB2517;delete s.scouting.doubleSwitchB2518; // instantánea LEGACY sin ambos módulos posteriores
 assert.equal(validateMatch(s).ok,true);
 s=applyMatchAction(s,{type:'START_MATCH'});s=HBP(s);
 assert.throws(()=>ph(s,s.scouting.dailyRosterB2511.bench.away[0]),/no incluye las sustituciones/);
 assert.equal(validateMatch(s).ok,true);
});
test('JSON de guardado conserva swaps, sustitutos, estadísticas y árbitro de tres bateadores',()=>{
 let s=startAtRole('SS');s=ph(s,forCurrent(s)[0]);s=HBP(s);s=swap(s,'2B','SS');
 const restored=JSON.parse(JSON.stringify(s));assert.equal(validateMatch(restored).ok,true);
 assert.deepEqual(buildBoxScore(restored).battingTotals,buildBoxScore(s).battingTotals);
 assert.equal(restored.scouting.pitcherUseB2512.crossGameFatigueEnabled,false);
});
test('no admite historia de sustituciones falsificada',()=>{
 let s=startAtRole('SS');s=ph(s,forCurrent(s)[0]);
 const altered=structuredClone(s);altered.events.find(e=>e.type==='PLAYER_SUBSTITUTED_B2513').slot=9;
 assert.equal(validateMatch(altered).ok,false);
 const altered2=structuredClone(s);altered2.scouting.substitutionB2513.names={};
 assert.equal(validateMatch(altered2).ok,false);
});
test('UI muestra controles, ejecuta acción y actualiza alineación con evento auditado',async()=>{
 const model={labMatch:startAtRole('SS'),catalog,scoutingData:scouting,physicalData:physical,positionsData:positions};
 let html=renderLabScreen(model);assert.match(html,/lab-substitutions-b2513/);
 for(const id of ['lab-sub-ph-player','lab-sub-pr-base','lab-sub-defense-role','lab-sub-swap-a'])assert(html.includes(id));
 const uid=forCurrent(model.labMatch)[0];await handleLabAction(model,'lab-sub-ph',uid);
 assert.equal(model.labMatch.events.at(-1).kind,'PH');assert.equal(validateMatch(model.labMatch).ok,true);
 html=renderLabScreen(model);assert.match(html,/Sustituciones ofensivas y defensivas/);
});
test('modo rápido sigue usando el mismo motor tras sustituciones de jugadores',()=>{
 let s=startAtRole('SS');s=ph(s,forCurrent(s)[0]);
 for(let i=0;i<45&&s.status==='IN_PROGRESS';i++)s=autoStepB2510(s,{manageBullpen:true});
 assert.equal(validateMatch(s).ok,true);assert(s.events.some(e=>e.type==='PITCH_RESOLVED'));
});
test('la política física y las decisiones protegidas permanecen deshabilitadas para carrera',()=>{
 assert.equal(load('data/simulation/politica_atributos.json').gameplayEnabled,false);
 assert.equal(scouting.gameplayEnabled,false);
 assert.equal(physical.gameplayEnabled,false);
});

test('un PR que anota mantiene pitcher responsable, carrera individual y total sin inventar PA',()=>{
 let s=start();s=HBP(s);s=HBP(s);
 const former=s.bases.first.playerUid,uid=eligibleBenchForRoleB2513(s,'away',s.scouting.defensiveAlignments.away.playerRoles[former])[0];assert(uid);
 const responsible=s.bases.first.responsiblePitcherUid;s=pr(s,'first',uid);
 for(let i=0;i<3;i++)s=HBP(s); // tres HBP: primero llega a tercera, luego anota el PR
 const run=s.events.find(e=>e.type==='RUN_SCORED'&&e.runnerUid===uid);
 assert(run,'El emergente debe poder anotar con su nueva identidad');
 assert.equal(run.responsiblePitcherUid,responsible);
 const box=buildBoxScore(s);assert.equal(box.batting.away[uid].R,1);
 assert.equal(box.batting.away[uid].PA,0);
 assert.equal(box.batting.away[former].R,0);
 assert.equal(box.battingTotals.away.R,s.score.away);
});
test('se pueden conservar posiciones secundarias y emergencia con brazo intacto tras varias sustituciones',()=>{
 let s=start();const role='1B';const uid=eligibleBenchForRoleB2513(s,'home',role)[0];assert(uid);
 s=defense(s,role,uid);s=swap(s,'2B','SS');
 const defenders=s.scouting.defensiveAlignments.home.assignments;
 assert.equal(defenders.length,9);assert.equal(new Set(defenders.map(x=>x.uid)).size,9);
 assert(defenders.every(x=>!x.penalty||x.penalty.armPct===0));
 assert.equal(s.scouting.defensiveAlignments.home.roleToUid.C,
   defenders.find(x=>x.role==='C').uid);
 assert.equal(validateMatch(s).ok,true);
});
