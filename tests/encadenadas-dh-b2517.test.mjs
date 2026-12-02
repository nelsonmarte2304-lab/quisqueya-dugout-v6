import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeScoutingMatch} from '../js/engine/scouting-match.js';
import {applyMatchAction,validateMatch,battingSide,activeBatter} from '../js/engine/match-engine.js';
import {availableBenchB2513,eligibleBenchForRoleB2513} from '../js/engine/substitutions-b2513.js';
import {canPinchForRoleB2517,ADVANCED_SUB_MODEL_B2517} from '../js/engine/advanced-substitutions-b2517.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
import {battingOrderHistoryB2515} from '../js/scoring/batting-order-b2515.js';
const load=path=>JSON.parse(readFileSync(new URL('../'+path,import.meta.url),'utf8'));
const cat=load('data/catalogo_v6_base.json'),sc=load('data/simulation/perfiles_t061_b25.json'),physical=load('data/simulation/atributos_fisicos_b255.json'),pos=load('data/simulation/posiciones_secundarias_b257.json'),roles=load('data/simulation/roles_lanzadores_b2512.json');
const make=(regulationInnings=1)=>makeScoutingMatch({regulationInnings,matchId:'lab-advanced2517',catalog:cat,scouting:sc,physicalData:physical,positionsData:pos,pitcherRolesData:roles,homeTeamId:'licey',awayTeamId:'aguilas',positioningRules:'B259',experimentalBullpen:true});
const begin=()=>applyMatchAction(make(),{type:'START_MATCH'});
const act=(s,type,extra={})=>applyMatchAction(s,{type,...extra});
const beforeLegalDH=()=>begin();
const readyDH=()=>{
 let s=act(make(9),'START_MATCH');
 for(let i=0;i<3;i++)s=act(s,'RESOLVE_PLAY',{outcome:'OUT'});
 const dh=s.scouting.defensiveAlignments.home.roleToUid.DH;
 while(activeBatter(s).playerUid!==dh)s=act(s,'RESOLVE_PITCH',{outcome:'HBP'});
 s=act(s,'RESOLVE_PITCH',{outcome:'HBP'}); // PA propia del DH titular
 for(let i=0;i<3;i++)s=act(s,'RESOLVE_PLAY',{outcome:'OUT'});
 assert.equal(s.half,'TOP');assert.equal(s.inning,2);
 return s;
};

test('B2517 crea política separada; no activa la temporada real y no rompe guardados B2516',()=>{
 const s=make();assert.equal(s.scouting.advancedSubB2517.model,ADVANCED_SUB_MODEL_B2517);
 assert.equal(s.scouting.advancedSubB2517.officialRoster,false);
 const old=structuredClone(s);delete old.scouting.advancedSubB2517;delete old.scouting.doubleSwitchB2518;
 assert.equal(validateMatch(old).ok,true);assert.equal(validateMatch(s).ok,true);
});
test('PH sin C puede tomar turno ofensivo solo cuando hay un segundo catcher; no puede defender',()=>{
 let s=begin();const side=battingSide(s),role=s.scouting.defensiveAlignments[side].playerRoles[activeBatter(s).playerUid];
 assert.equal(role,'C');
 const bad=availableBenchB2513(s,side).find(uid=>!eligibleBenchForRoleB2513(s,side,'C').includes(uid));
 assert(bad);assert(canPinchForRoleB2517(s,side,bad,role));
 s=act(s,'SUBSTITUTE_PLAYER_B2513',{kind:'PH',playerUid:bad});
 const currentSlot=s.battingOrderIndex[side];
 assert.equal(battingOrderHistoryB2515(s,buildBoxScore(s),side)[currentSlot].participants.at(-1).position,'PH');
 assert.equal(s.scouting.advancedSubB2517.pending[side].length,1);
 assert.equal(s.scouting.defensiveAlignments[side].assignments.find(x=>x.role==='C').eligibility,'PENDING_COVERAGE_B2517');
 assert.equal(validateMatch(s).ok,true);
 for(let i=0;i<3;i++)s=act(s,'RESOLVE_PLAY',{outcome:'OUT'});
 assert.equal(s.scouting.advancedSubB2517.pending[side].length,0);
 assert.notEqual(s.scouting.defensiveAlignments[side].roleToUid.C,bad);
 assert.equal(s.scouting.defensiveAlignments[side].assignments.find(x=>x.role==='C').eligibility,'PRIMARY');
 assert.equal(validateMatch(s).ok,true);
 assert(s.events.some(x=>x.chain==='AUTO_COVER_B2517'));
 const positions=battingOrderHistoryB2515(s,buildBoxScore(s),side)[currentSlot].participants.map(p=>p.position);
 assert.deepEqual(positions,['C','PH','C']);
});
test('completar cadena manual tras el turno conserva el puesto y separa las estadísticas',()=>{
 let s=begin(),side='away';let role=s.scouting.defensiveAlignments[side].playerRoles[activeBatter(s).playerUid];
 const bad=availableBenchB2513(s,side).find(uid=>!eligibleBenchForRoleB2513(s,side,role).includes(uid));
 const cover=eligibleBenchForRoleB2513(s,side,role).find(uid=>uid!==bad);assert(bad&&cover);
 s=act(s,'SUBSTITUTE_PLAYER_B2513',{kind:'PH',playerUid:bad});
 assert.throws(()=>act(s,'COMPLETE_DEFENSIVE_CHAIN_B2517',{role,playerUid:cover}),/debe terminar su turno/);
 s=act(s,'RESOLVE_PLAY',{outcome:'OUT'});
 s=act(s,'COMPLETE_DEFENSIVE_CHAIN_B2517',{role,playerUid:cover});
 assert.equal(s.scouting.advancedSubB2517.pending[side].length,0);
 assert.equal(s.scouting.defensiveAlignments[side].roleToUid[role],cover);
 assert(s.events.some(e=>e.chain==='MANUAL_COVER_B2517'));
 assert.equal(buildBoxScore(s).batting[side][bad].PA,1);
 assert.equal(validateMatch(s).ok,true);
});
test('un emergente por DH hereda el DH; nunca obliga a perderlo',()=>{
 let s=act(make(9),'START_MATCH');const dhUid=s.scouting.defensiveAlignments.home.roleToUid.DH;
 const dhSlot=s.teams.home.lineup.findIndex(p=>p.playerUid===dhUid);
 // Forzar llegadas al orden con jugadas guionizadas de prueba.
 while(s.half==='TOP')s=act(s,'RESOLVE_PLAY',{outcome:'OUT'});
 while(s.battingOrderIndex.home!==dhSlot)s=act(s,'RESOLVE_PITCH',{outcome:'HBP'});
 s=act(s,'RESOLVE_PITCH',{outcome:'HBP'});
 while(s.battingOrderIndex.home!==dhSlot)s=act(s,'RESOLVE_PITCH',{outcome:'HBP'});
 const bench=availableBenchB2513(s,'home');assert(bench.length>0);
 s=act(s,'SUBSTITUTE_PLAYER_B2513',{kind:'PH',playerUid:bench[0]});
 assert.equal(s.scouting.advancedSubB2517.dh.home.active,true);
 assert.equal(s.scouting.defensiveAlignments.home.roleToUid.DH,bench[0]);
 assert.equal(validateMatch(s).ok,true);
});
test('DH puede pasar a defensa: pitcher entra al puesto reemplazado y equipo pierde DH de forma permanente',()=>{
 let s=readyDH(),side='home',align=s.scouting.defensiveAlignments.home;
 const dhUid=align.roleToUid.DH,old=align.roleToUid.LF,slot=s.teams.home.lineup.findIndex(p=>p.playerUid===old),pitcher=s.activePitchers.home;
 s=act(s,'DH_MOVES_TO_FIELD_B2517',{role:'LF'});
 assert.equal(s.scouting.advancedSubB2517.dh.home.active,false);
 assert.equal(s.scouting.advancedSubB2517.dh.home.pitcherSlot,slot);
 assert.equal(s.teams.home.lineup[slot].playerUid,pitcher);
 assert.equal(s.scouting.defensiveAlignments.home.roleToUid.LF,dhUid);
 assert.equal(s.scouting.defensiveAlignments.home.roleToUid.DH,undefined);
 assert.equal(s.scouting.batters[pitcher].contacto,20);
 assert.throws(()=>act(s,'DH_MOVES_TO_FIELD_B2517',{role:'RF'}),/ya perdió/);
 assert.equal(validateMatch(s).ok,true);
 assert(buildBoxScore(s).batting.home[pitcher]);
});
test('guardado con DH perdido se recupera; un relevo legal también ocupa el mismo turno ofensivo',()=>{
 let s=readyDH();s=act(s,'DH_MOVES_TO_FIELD_B2517',{role:'LF'});
 s=JSON.parse(JSON.stringify(s));assert.equal(validateMatch(s).ok,true);
 // 3 PA completas para autorizar cambio de pitcher.
 for(let i=0;i<3;i++)s=act(s,'RESOLVE_PITCH',{outcome:'HBP'});
 const side='home',next=s.scouting.bullpenB2511[side][0];assert(next);
 s=act(s,'CHANGE_PITCHER',{pitcherUid:next});
 const slot=s.scouting.advancedSubB2517.dh[side].pitcherSlot;
 assert.equal(s.teams[side].lineup[slot].playerUid,next);
 assert.equal(s.scouting.advancedSubB2517.dh[side].active,false);
 assert(s.events.some(e=>e.type==='PITCHER_BATTING_ORDER_B2517'));
 assert.equal(validateMatch(JSON.parse(JSON.stringify(s))).ok,true);
});
test('sin el módulo B2517 no se permiten pérdidas de DH ni cadenas retroactivas',()=>{
 let s=begin();delete s.scouting.advancedSubB2517;delete s.scouting.doubleSwitchB2518;
 assert.equal(validateMatch(s).ok,true);
 assert.throws(()=>act(s,'DH_MOVES_TO_FIELD_B2517',{role:'LF'}),/nueva exhibición/);
 assert.throws(()=>act(s,'COMPLETE_DEFENSIVE_CHAIN_B2517',{role:'C',playerUid:'x'}),/no admite/);
});

test('no se puede reservar el último catcher si existe cobertura C pendiente',()=>{
 let s=begin();const side='away',role=s.scouting.defensiveAlignments[side].playerRoles[activeBatter(s).playerUid];
 assert.equal(role,'C');
 const bad=availableBenchB2513(s,side).find(uid=>!eligibleBenchForRoleB2513(s,side,'C').includes(uid));
 s=act(s,'SUBSTITUTE_PLAYER_B2513',{kind:'PH',playerUid:bad});
 const catchers=eligibleBenchForRoleB2513(s,side,'C');assert(catchers.length>0);
 for(const uid of catchers.slice(0,-1))s=act(s,'SET_PLAYER_AVAILABILITY_B2511',{side,playerUid:uid,reason:'MANAGER_REST'});
 assert.throws(()=>act(s,'SET_PLAYER_AVAILABILITY_B2511',{side,playerUid:catchers.at(-1),reason:'MANAGER_REST'}),/último receptor/);
 assert.equal(validateMatch(s).ok,true);
});
test('un pitcher del orden por DH perdido no puede ser reemplazado como PH sin sustituir legalmente al lanzador',()=>{
 let s=readyDH();s=act(s,'DH_MOVES_TO_FIELD_B2517',{role:'LF'});
 // Desde la ofensiva posterior, nunca se ofrecerá como PH un banco de fildeadores para reemplazar el puesto P.
 while(s.half==='TOP')s=act(s,'RESOLVE_PLAY',{outcome:'OUT'});
 const slot=s.scouting.advancedSubB2517.dh.home.pitcherSlot;
 while(s.battingOrderIndex.home!==slot)s=act(s,'RESOLVE_PITCH',{outcome:'HBP'});
 assert.equal(activeBatter(s).playerUid,s.activePitchers.home);
 const replacement=availableBenchB2513(s,'home')[0];assert(replacement);
 const original=JSON.stringify(s);
 assert.throws(()=>act(s,'SUBSTITUTE_PLAYER_B2513',{kind:'PH',playerUid:replacement}),/pitcher no puede/);
 assert.equal(JSON.stringify(s),original);
});
test('box score recuerda al titular sustituido por el pitcher tras pérdida del DH',async()=>{
 let s=readyDH();s=act(s,'DH_MOVES_TO_FIELD_B2517',{role:'LF'});
 const {battingOrderHistoryB2515}=await import('../js/scoring/batting-order-b2515.js');
 const groups=battingOrderHistoryB2515(s,buildBoxScore(s),'home');
 const slot=s.scouting.advancedSubB2517.dh.home.pitcherSlot;
 const group=groups[slot];assert.equal(group.participants.length,2);
 assert.equal(group.participants[0].isStarter,true);
 assert.equal(group.participants[0].isCurrent,false);
 assert.equal(group.participants[1].playerUid,s.activePitchers.home);
 assert.equal(group.participants[1].entryKind,'PH'); // etiqueta del evento no sustituye una estadística real
});
test('panel avanzado y nuevos eventos aparecen tras una decisión de DH',async()=>{
 const {renderLabScreen}=await import('../js/ui/lab-screen.js');
 let s=readyDH(),model={labMatch:s,catalog:cat,scoutingData:sc,physicalData:physical,positionsData:pos,pitcherRolesData:roles};
 let html=renderLabScreen(model);
 assert.match(html,/lab-advanced-b2517/);
 assert.match(html,/lab-dh-to-field/);assert.match(html,/DH VIGENTE/);
 s=act(s,'DH_MOVES_TO_FIELD_B2517',{role:'LF'});model.labMatch=s;
 html=renderLabScreen(model);
 assert.match(html,/DH PERDIDO/);assert.match(html,/pitcher batea/);
 assert.match(html,/BLOQUE 2\.5\.28 ACTIVO/);
 assert.match(html,/lab-lineup-sub/);
});

test('DH titular no puede ser reemplazado ni pasar al campo antes de su primer PA (sin relevo rival)',()=>{
 let s=beforeLegalDH();
 assert.throws(()=>act(s,'DH_MOVES_TO_FIELD_B2517',{role:'LF'}),/titular debe completar/);
 for(let i=0;i<3;i++)s=act(s,'RESOLVE_PLAY',{outcome:'OUT'});
 const dh=s.scouting.defensiveAlignments.home.roleToUid.DH;
 while(activeBatter(s).playerUid!==dh)s=act(s,'RESOLVE_PITCH',{outcome:'HBP'});
 const bench=availableBenchB2513(s,'home')[0];assert(bench);
 assert.throws(()=>act(s,'SUBSTITUTE_PLAYER_B2513',{kind:'PH',playerUid:bench}),/titular debe completar/);
 assert.equal(validateMatch(s).ok,true);
});
