import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeScoutingMatch} from '../js/engine/scouting-match.js';
import {applyMatchAction,validateMatch,activeBatter} from '../js/engine/match-engine.js';
import {DOUBLE_SWITCH_MODEL_B2518,planDoubleSwitchB2518} from '../js/engine/double-switch-b2518.js';
import {eligibleBenchForRoleB2513,availableBenchB2513} from '../js/engine/substitutions-b2513.js';
import {battingOrderHistoryB2515} from '../js/scoring/batting-order-b2515.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
import {renderLabScreen,handleLabAction} from '../js/ui/lab-screen.js';
const load=path=>JSON.parse(readFileSync(new URL('../'+path,import.meta.url),'utf8'));
const cat=load('data/catalogo_v6_base.json'),sc=load('data/simulation/perfiles_t061_b25.json'),phys=load('data/simulation/atributos_fisicos_b255.json'),pos=load('data/simulation/posiciones_secundarias_b257.json'),roles=load('data/simulation/roles_lanzadores_b2512.json');
let serial=0;
const make=(innings=9)=>makeScoutingMatch({regulationInnings:innings,matchId:'lab-double2518-'+(++serial),catalog:cat,scouting:sc,physicalData:phys,positionsData:pos,pitcherRolesData:roles,homeTeamId:'licey',awayTeamId:'aguilas',positioningRules:'B259',experimentalBullpen:true});
const act=(s,type,extras={})=>applyMatchAction(s,{type,...extras});
const ready=()=>{
 let s=act(make(),'START_MATCH');
 for(let i=0;i<3;i++)s=act(s,'RESOLVE_PLAY',{outcome:'OUT'});
 const dh=s.scouting.defensiveAlignments.home.roleToUid.DH;
 while(activeBatter(s).playerUid!==dh)s=act(s,'RESOLVE_PITCH',{outcome:'HBP'});
 s=act(s,'RESOLVE_PITCH',{outcome:'HBP'});
 for(let i=0;i<3;i++)s=act(s,'RESOLVE_PLAY',{outcome:'OUT'});
 assert.equal(s.half,'TOP');
 s=act(s,'DH_MOVES_TO_FIELD_B2517',{role:'LF'});
 assert.equal(s.scouting.advancedSubB2517.dh.home.active,false);
 return s;
};
const picks=s=>({role:'LF',fielderUid:eligibleBenchForRoleB2513(s,'home','LF')[0],pitcherUid:s.scouting.bullpenB2511.home[0]});

test('B2518 solo existe en exhibiciones nuevas, sin activar el roster LIDOM oficial',()=>{
 const s=make();assert.equal(s.scouting.doubleSwitchB2518.model,DOUBLE_SWITCH_MODEL_B2518);
 assert.equal(s.scouting.doubleSwitchB2518.officialRoster,false);
 assert.equal(validateMatch(s).ok,true);
 const old=structuredClone(s);delete old.scouting.doubleSwitchB2518;
 assert.equal(validateMatch(old).ok,true);
});
test('prohíbe dobles cambios con DH aún vigente y sin alterar el estado original',()=>{
 const s=act(make(),'START_MATCH'),p=picks(s);assert(p.fielderUid&&p.pitcherUid);
 const before=JSON.stringify(s);
 assert.throws(()=>act(s,'DOUBLE_SWITCH_B2518',p),/perdido primero el DH/);
 assert.equal(JSON.stringify(s),before);
});
test('doble cambio intercambia los turnos del relevista y defensor y conserva alineación válida',()=>{
 let s=ready(),side='home',p=picks(s);assert(p.fielderUid&&p.pitcherUid);
 const oldP=s.activePitchers.home,oldF=s.scouting.defensiveAlignments.home.roleToUid.LF;
 const originalSlot=s.scouting.advancedSubB2517.dh.home.pitcherSlot;
 const fielderSlot=s.teams.home.lineup.findIndex(x=>x.playerUid===oldF);
 const arm=s.scouting.physicalProfiles[p.fielderUid].ratings.arm;
 s=act(s,'DOUBLE_SWITCH_B2518',p);
 assert.equal(s.teams.home.lineup[originalSlot].playerUid,p.fielderUid);
 assert.equal(s.teams.home.lineup[fielderSlot].playerUid,p.pitcherUid);
 assert.equal(s.scouting.advancedSubB2517.dh.home.pitcherSlot,fielderSlot);
 assert.equal(s.activePitchers.home,p.pitcherUid);
 assert.equal(s.scouting.defensiveAlignments.home.roleToUid.P,p.pitcherUid);
 assert.equal(s.scouting.defensiveAlignments.home.roleToUid.LF,p.fielderUid);
 assert.equal(s.scouting.physicalProfiles[p.fielderUid].ratings.arm,arm);
 assert.equal(s.scouting.advancedSubB2517.dh.home.active,false);
 assert.equal(validateMatch(s).ok,true);
 const last=s.events.at(-1);assert.equal(last.type,'DOUBLE_SWITCH_COMPLETED_B2518');
 const groups=battingOrderHistoryB2515(s,buildBoxScore(s),'home');
 assert(groups[originalSlot].participants.some(x=>x.playerUid===p.fielderUid&&!x.isStarter));
 assert(groups[fielderSlot].participants.some(x=>x.playerUid===p.pitcherUid&&!x.isStarter));
 assert(groups[originalSlot].participants.some(x=>x.playerUid===oldP));
 assert(groups[fielderSlot].participants.some(x=>x.playerUid===oldF));
 assert.deepEqual(groups[originalSlot].participants.map(x=>x.position),['LF','P','LF']);
 assert.deepEqual(groups[fielderSlot].participants.map(x=>x.position),['LF','P']);
});
test('doble cambio rechaza pitcher de rotación, bloqueado, ajeno, usado y duplicado',()=>{
 const s=ready(),p=picks(s),bad=[{...p,pitcherUid:s.activePitchers.home},{...p,pitcherUid:s.teams.away.pitcherUid},{...p,pitcherUid:'inexistente'}];
 for(const q of bad)assert.throws(()=>act(s,'DOUBLE_SWITCH_B2518',q));
 const blocked=act(s,'SET_PLAYER_AVAILABILITY_B2511',{side:'home',playerUid:p.pitcherUid,reason:'MANAGER_REST'});
 assert.throws(()=>act(blocked,'DOUBLE_SWITCH_B2518',p),/bloqueado/);
 const used=act(s,'DOUBLE_SWITCH_B2518',p);
 assert.throws(()=>act(used,'DOUBLE_SWITCH_B2518',p));
});
test('captura restricciones de catcher C y defensores reservados',()=>{
 const s=ready(),p=picks(s);
 const bad=availableBenchB2513(s,'home').find(x=>!eligibleBenchForRoleB2513(s,'home','C').includes(x));
 assert(bad);assert.throws(()=>act(s,'DOUBLE_SWITCH_B2518',{...p,role:'C',fielderUid:bad}),/posición C/);
 const locked=act(s,'SET_PLAYER_AVAILABILITY_B2511',{side:'home',playerUid:p.fielderUid,reason:'MANAGER_REST'});
 assert.throws(()=>act(locked,'DOUBLE_SWITCH_B2518',p),/Defensor no elegible/);
});
test('regla de tres bateadores se respeta al intentar segundo relevo inmediatamente',()=>{
 const s=ready(),p=picks(s),first=act(s,'DOUBLE_SWITCH_B2518',p);
 const nextPitcher=first.scouting.bullpenB2511.home.find(x=>x!==p.pitcherUid);
 const nextField=eligibleBenchForRoleB2513(first,'home','RF')[0];
 assert(nextPitcher&&nextField);
 assert.throws(()=>act(first,'DOUBLE_SWITCH_B2518',{role:'RF',fielderUid:nextField,pitcherUid:nextPitcher}),/tres bateadores/);
});
test('guardado y recuperación del doble cambio conservan eventos y box score',()=>{
 const s=act(ready(),'DOUBLE_SWITCH_B2518',picks(ready()));
 assert.equal(validateMatch(JSON.parse(JSON.stringify(s))).ok,true);
 assert.equal(buildBoxScore(s).batting.home!==null,true);
});
test('no se habilita doble cambio retroactivo en un guardado anterior',()=>{
 const s=ready(),old=structuredClone(s);delete old.scouting.doubleSwitchB2518;
 assert.equal(validateMatch(old).ok,true);
 assert.throws(()=>act(old,'DOUBLE_SWITCH_B2518',picks(old)),/exhibiciones nuevas/);
});
test('panel explica regla, tiene selector, acción e historial; acción manual crea registro',async()=>{
 const s=ready(),model={labMatch:s,catalog:cat};
 let html=renderLabScreen(model);assert.match(html,/lab-double-switch/);assert.match(html,/Bloque 2.5.18/);
 assert.match(html,/doble cambio/i);
 const p=picks(s);
 await handleLabAction(model,'lab-double-switch',`${p.role}|${p.fielderUid}|${p.pitcherUid}`);
 html=renderLabScreen(model);assert.match(html,/Nuevo pitcher turno/);
 assert.equal(model.labMatch.events.at(-1).type,'DOUBLE_SWITCH_COMPLETED_B2518');
 assert.match(html,/data-double-switch-blocked/);
 assert.match(html,/Regla de tres bateadores: faltan 3 apariciones/);
 assert.match(html,/data-act="lab-double-switch"[^>]* disabled/);
});
test('historial manipulado de doble cambio se rechaza al recuperar',()=>{
 const base=ready(),s=act(base,'DOUBLE_SWITCH_B2518',picks(base));
 const bad=structuredClone(s),last=bad.events.at(-1);
 last.newPitcherSlot=last.oldPitcherSlot;
 assert.equal(validateMatch(bad).ok,false);
 const other=structuredClone(s);
 other.events.find(e=>e.type==='PITCHER_BATTING_ORDER_B2517'&&e.note?.startsWith('DOBLE_CAMBIO_B2518')).toUid='uid_falso';
 assert.equal(validateMatch(other).ok,false);
});

test('B2519 conserva el box score al recuperar un doble cambio y continuar el partido',()=>{
 const base=ready(),state=act(base,'DOUBLE_SWITCH_B2518',picks(base));
 const recovered=JSON.parse(JSON.stringify(state));
 assert.equal(validateMatch(recovered).ok,true);
 assert.deepEqual(buildBoxScore(recovered),buildBoxScore(state));
 assert.deepEqual(
   act(recovered,'RESOLVE_PLAY',{outcome:'OUT'}),
   act(state,'RESOLVE_PLAY',{outcome:'OUT'})
 );
 const html=renderLabScreen({labMatch:recovered,catalog:cat});
 const box=html.match(/<section class="card lab-box-score"[\s\S]*?<\/section>/)[0];
 assert.equal((box.match(/class="lab-lineup-starter"/g)||[]).length,18);
 assert.match(box,/Sale/);
 assert.match(box,/Entra/);
});

test('B2519 rechaza turnos, posiciones, pitcher saliente o equipo incoherentes',()=>{
 const base=ready(),state=act(base,'DOUBLE_SWITCH_B2518',picks(base));
 const changes=[
   [-4,'slot',state.events.at(-1).newPitcherSlot],
   [-4,'role','RF'],
   [-3,'slot',state.events.at(-1).oldPitcherSlot],
   [-3,'side','away'],
   [-2,'previousPitcherUid','otro-lanzador'],
   [-2,'half','BOTTOM'],
   [-1,'teamUid',state.teams.away.teamUid],
   [-1,'fieldRole','P']
 ];
 for(const [index,key,value] of changes){
   const saved=structuredClone(state);
   saved.events.at(index)[key]=value;
   assert(validateMatch(saved).errors.some(e=>e.includes('historial de doble cambio')),key);
 }
});

test('B2519 rechaza las sustituciones huérfanas aunque la secuencia siga siendo válida',()=>{
 const base=ready(),state=act(base,'DOUBLE_SWITCH_B2518',picks(base));
 const saved=structuredClone(state);
 saved.events.pop();
 saved.nextSequence--;
 assert(validateMatch(saved).errors.some(e=>e.includes('historial de doble cambio')));
});
