import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeScoutingMatch} from '../js/engine/scouting-match.js';
import {applyMatchAction,validateMatch,activeBatter,battingSide,fieldingSide} from '../js/engine/match-engine.js';
import {MANAGER_AI_MODEL_B2514,adviseManagerB2514,managerProposalsB2514,managerAIEnabledB2514} from '../js/engine/manager-ai-b2514.js';
import {canRemoveStartingDHB2517} from '../js/engine/advanced-substitutions-b2517.js';
import {autoStepB2510,makeAutoSessionB2510,advanceAutoBatchB2510} from '../js/engine/auto-simulation-b2510.js';
import {eligibleBenchForRoleB2513,availableBenchB2513} from '../js/engine/substitutions-b2513.js';
import {renderLabScreen,handleLabAction} from '../js/ui/lab-screen.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
const load=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url)));
const catalog=load('data/catalogo_v6_base.json'),scouting=load('data/simulation/perfiles_t061_b25.json'),physical=load('data/simulation/atributos_fisicos_b255.json'),positions=load('data/simulation/posiciones_secundarias_b257.json'),roles=load('data/simulation/roles_lanzadores_b2512.json');
const create=(home='licey',away='aguilas')=>makeScoutingMatch({matchId:`lab-b2514-${home}-${away}`,catalog,scouting,physicalData:physical,positionsData:positions,pitcherRolesData:roles,homeTeamId:home,awayTeamId:away,positioningRules:'B259',experimentalBullpen:true});
const start=()=>applyMatchAction(create(),{type:'START_MATCH'});
const toggle=(s,side,enabled=true)=>applyMatchAction(s,{type:'SET_MANAGER_AI_B2514',side,enabled});
const HBP=s=>applyMatchAction(s,{type:'RESOLVE_PITCH',outcome:'HBP'});
const advancePastStartingDH=s=>{
  let cur=s;
  for(let i=0;i<9;i++){
    const side=battingSide(cur),bat=activeBatter(cur);
    const role=cur.scouting.defensiveAlignments[side].playerRoles[bat.playerUid];
    if(!(role==='DH'&&cur.scouting?.advancedSubB2517?.dh?.[side]?.active===true&&
      bat.playerUid===cur.scouting.advancedSubB2517.dh[side].starterUid&&!canRemoveStartingDHB2517(cur,side)))break;
    cur=HBP(cur);
  }
  return cur;
};
const bestPH=(s,side='away')=>{
 const role=s.scouting.defensiveAlignments[side].playerRoles[activeBatter(s).playerUid];
 return eligibleBenchForRoleB2513(s,side,role)[0];
};

test('B2514 disponible para 30 duelos; IA desactivada por defecto y roster 28',()=>{
 for(const home of catalog.teams)for(const away of catalog.teams){if(home.id===away.id)continue;
  const s=create(home.id,away.id);
  assert.equal(s.scouting.managerAIB2514.model,MANAGER_AI_MODEL_B2514);
  assert.deepEqual(s.scouting.managerAIB2514.enabled,{home:false,away:false});
  assert.equal(adviseManagerB2514(s,{onlyEnabled:true}),null);
  assert(s.scouting.dailyRosterB2511.home.length<=28&&s.scouting.dailyRosterB2511.away.length<=28);
  assert.equal(validateMatch(s).ok,true);
 }
});
test('control del dirigente IA se guarda por equipo, es reversible y no se activa solo',()=>{
 let s=create();s=toggle(s,'away');assert(managerAIEnabledB2514(s,'away'));assert(!managerAIEnabledB2514(s,'home'));
 s=toggle(s,'away',false);assert.equal(managerAIEnabledB2514(s,'away'),false);
 const restored=JSON.parse(JSON.stringify(s));assert.equal(validateMatch(restored).ok,true);
 assert.throws(()=>toggle(s,'outsider'),/inválido/);
});
test('no se permite falsificar el estado de IA sin el evento de control',()=>{
 let s=toggle(create(),'away');const copy=structuredClone(s);copy.scouting.managerAIB2514.enabled.away=false;
 assert.equal(validateMatch(copy).ok,false);
 const copy2=structuredClone(s);copy2.scouting.managerAIB2514.policy='TRAMPA';assert.equal(validateMatch(copy2).ok,false);
});
test('guardados de B2513 sin módulo B2514 conservan las sustituciones y simulación',()=>{
 let s=create();delete s.scouting.managerAIB2514;
 assert.equal(validateMatch(s).ok,true);s=applyMatchAction(s,{type:'START_MATCH'});
 assert.equal(autoStepB2510(s,{manageManager:true}).status,'IN_PROGRESS');
 assert.throws(()=>toggle(s,'away'),/no tiene la dirección/);
});
test('recomendación de PH usa atributos de bateo parciales y no OVR; IA solo actúa si habilitada',()=>{
 let s=advancePastStartingDH(HBP(HBP(HBP(start())))); // avanzar hasta un bateador elegible para PH (no DH inicial protegido)
 const side=battingSide(s),batter=activeBatter(s).playerUid,uid=bestPH(s);assert(uid);
 const bench=s.scouting.batters[uid];for(const key of ['contacto','disciplina','evitar_ponches'])bench[key]=99;
 for(const key of ['contacto','disciplina','evitar_ponches'])s.scouting.batters[batter][key]=5;
 for(const base of ['first','second','third'])s.scouting.physicalProfiles[s.bases[base].playerUid].ratings.speed=99;
 for(const b of availableBenchB2513(s,side))s.scouting.physicalProfiles[b].ratings.speed=45;
 const recommendation=adviseManagerB2514(s);assert(recommendation);assert.equal(recommendation.kind,'PH');
 const before=autoStepB2510(s,{manageManager:true});assert.equal(before.events.some(e=>e.decision==='AUTOMATIC_B2514'),false);
 s=toggle(s,side);const after=autoStepB2510(s,{manageManager:true});
 assert.equal(after.events.at(-1).kind,'PH');assert.equal(after.events.at(-1).decision,'AUTOMATIC_B2514');
 assert.equal(after.battingOrderIndex[side],s.battingOrderIndex[side]);assert.equal(validateMatch(after).ok,true);
 assert.equal(after.events.at(-1).armIntact,true);
 // No reencadenar infinitamente PH en el mismo tramo.
 assert.equal(managerProposalsB2514(after).some(p=>p.kind==='PH'&&p.side===side),false);
});
test('PR oportuno mantiene lanzador responsable, avanza exactamente el mismo cupo',()=>{
 let s=HBP(HBP(start()));const side=battingSide(s);
 for(const base of ['second','first'])s.scouting.physicalProfiles[s.bases[base].playerUid].ratings.speed=8;
 const chosen=availableBenchB2513(s,side)[0];assert(chosen);
 for(const uid of availableBenchB2513(s,side))s.scouting.physicalProfiles[uid].ratings.speed=92;
 const advice=adviseManagerB2514(s);assert.equal(advice.kind,'PR');assert.equal(advice.base,'second');
 const old={...s.bases.second};s=toggle(s,side);const after=autoStepB2510(s);
 assert.equal(after.events.at(-1).kind,'PR');assert.equal(after.bases.second.responsiblePitcherUid,old.responsiblePitcherUid);
 assert.equal(after.bases.second.automatic,old.automatic);assert.equal(validateMatch(after).ok,true);
});
test('la IA nunca utiliza suplentes reservados ni inventa catchers',()=>{
 let s=HBP(HBP(start())),side=battingSide(s);const first=bestPH(s);assert(first);
 for(const base of ['first','second'])s.scouting.physicalProfiles[s.bases[base].playerUid].ratings.speed=99;
 s=applyMatchAction(s,{type:'SET_PLAYER_AVAILABILITY_B2511',side,playerUid:first,reason:'MANAGER_REST'});
 for(const uid of availableBenchB2513(s,side))assert.notEqual(uid,first);
 for(const p of managerProposalsB2514(s))assert.notEqual(p.action.playerUid,first);
 const catchers=eligibleBenchForRoleB2513(s,side,'C');
 for(const p of managerProposalsB2514(s))if(p.role==='C')assert(catchers.includes(p.action.playerUid));
});
test('defensa de marcador apretado recomienda defensores apropiados y conserva ARM',()=>{
 let s=start();const side=fieldingSide(s),role='LF';
 s.score[side]=1;s.innings[side]=[1]; // escenario sintético controlado para probar política, no un partido real
 const original=s.scouting.defensiveAlignments[side].roleToUid[role];
 const candidate=eligibleBenchForRoleB2513(s,side,role)[0];assert(candidate);
 s.scouting.physicalProfiles[original].ratings.reach=5;s.scouting.physicalProfiles[original].ratings.glove=5;
 for(const uid of availableBenchB2513(s,side)){
  s.scouting.physicalProfiles[uid].ratings.reach=98;s.scouting.physicalProfiles[uid].ratings.glove=98;
 }
 const options=managerProposalsB2514(s).filter(p=>p.kind==='DEFENSE'&&p.side===side);
 assert(options.length);
 s=toggle(s,side);const after=autoStepB2510(s);
 assert.equal(after.events.at(-1).kind,'DEFENSE');assert.equal(after.events.at(-1).armIntact,true);
 assert.equal(validateMatch(after).ok,true);
});
test('la IA no usa suplentes cuando se cierra el partido o queda contacto pendiente',()=>{
 let s=start();s=applyMatchAction(s,{type:'RESOLVE_PITCH',outcome:'FAIR_CONTACT',demoForcedContact:true});
 assert.deepEqual(managerProposalsB2514(s),[]);
 s=applyMatchAction(s,{type:'SIMULATE_CONTACT'});assert.equal(validateMatch(s).ok,true);
});
test('interfaz muestra controles por equipo, modifica IA y conserva configuración',async()=>{
 const model={labMatch:create(),catalog,scoutingData:scouting,physicalData:physical,positionsData:positions};
 let html=renderLabScreen(model);assert.match(html,/lab-manager-b2514/);
 assert.match(html,/Activar dirigente IA/);
 await handleLabAction(model,'lab-manager-toggle','away');
 assert(managerAIEnabledB2514(model.labMatch,'away'));
 html=renderLabScreen(model);assert.match(html,/Desactivar dirigente IA/);
 assert.equal(validateMatch(model.labMatch).ok,true);
});
test('partido completo con IA activada preserva integridad de carreras y anotación',()=>{
 let s=create();s=toggle(toggle(s,'home'),'away');let session=makeAutoSessionB2510(s,'MATCH'),total=0;
 while(s.status!=='FINISHED'&&total<7000){const b=advanceAutoBatchB2510(s,{session,maxActions:32,manageBullpen:true,manageManager:true});s=b.state;total+=b.actions;}
 assert.equal(s.status,'FINISHED');assert.equal(validateMatch(s).ok,true);
 assert.equal(buildBoxScore(s).complete,true);
 assert.equal(s.scouting.managerAIB2514.enabled.home,true);assert.equal(s.scouting.managerAIB2514.enabled.away,true);
});
test('aceptar un consejo manual no se registra falsamente como sustitución automática',async()=>{
 let s=advancePastStartingDH(HBP(HBP(HBP(start())))); // evitar sustituir el DH titular antes de su primer turno
 const side=battingSide(s),batter=activeBatter(s).playerUid,uid=bestPH(s);assert(uid);
 for(const key of ['contacto','disciplina','evitar_ponches']){
  s.scouting.batters[uid][key]=99;s.scouting.batters[batter][key]=5;
 }
 for(const base of ['first','second','third'])s.scouting.physicalProfiles[s.bases[base].playerUid].ratings.speed=99;
 for(const b of availableBenchB2513(s,side))s.scouting.physicalProfiles[b].ratings.speed=40;
 const model={labMatch:s,catalog,scoutingData:scouting,physicalData:physical,positionsData:positions};
 assert.equal(adviseManagerB2514(s).kind,'PH');
 await handleLabAction(model,'lab-manager-apply');
 const latest=model.labMatch.events.at(-1);
 assert.equal(latest.decision,'MANUAL_ADVICE_B2514');
 assert.equal(latest.kind,'PH');
 assert.equal(managerProposalsB2514(model.labMatch).some(p=>p.kind==='PH'),false);
 assert.equal(validateMatch(model.labMatch).ok,true);
});
