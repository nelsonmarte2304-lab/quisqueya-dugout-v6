import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDemoMatch,applyMatchAction,validateMatch} from '../js/engine/match-engine.js';
import {makeScoutingMatch} from '../js/engine/scouting-match.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
import {battingOrderHistoryB2515} from '../js/scoring/batting-order-b2515.js';
import {renderLabScreen} from '../js/ui/lab-screen.js';
import {eligibleBenchForRoleB2513} from '../js/engine/substitutions-b2513.js';
const data=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const [catalog,scouting,physical,positions,roles]=['data/catalogo_v6_base.json','data/simulation/perfiles_t061_b25.json','data/simulation/atributos_fisicos_b255.json','data/simulation/posiciones_secundarias_b257.json','data/simulation/roles_lanzadores_b2512.json'].map(data);
const demo=()=>makeDemoMatch({matchId:'lab-boxscore-b2515-demo'});
const exhibition=()=>makeScoutingMatch({matchId:'lab-b2515-boxscore',catalog,scouting,physicalData:physical,positionsData:positions,pitcherRolesData:roles,homeTeamId:'licey',awayTeamId:'aguilas',positioningRules:'B259',experimentalBullpen:true});
const started=()=>applyMatchAction(exhibition(),{type:'START_MATCH'});
const ph=(s,uid)=>applyMatchAction(s,{type:'SUBSTITUTE_PLAYER_B2513',kind:'PH',playerUid:uid});
const pr=(s,base,uid)=>applyMatchAction(s,{type:'SUBSTITUTE_PLAYER_B2513',kind:'PR',base,playerUid:uid});
const r=(s,side)=>battingOrderHistoryB2515(s,buildBoxScore(s),side);
const render=s=>renderLabScreen({labMatch:s,catalog,scoutingData:scouting,physicalData:physical,positionsData:positions,pitcherRolesData:roles});
const playerCount=html=>(html.match(/class="lab-lineup-(?:starter|sub)"/g)||[]).length;

test('B2515 box score conserva 9 titulares para ambos equipos antes de empezar, todos con cero',()=>{
 const s=exhibition(),snap=structuredClone(s),box=buildBoxScore(s);
 for(const side of ['home','away']){
  const lineup=battingOrderHistoryB2515(s,box,side);
  assert.equal(lineup.length,9);assert.deepEqual(lineup.map(x=>x.slot),[1,2,3,4,5,6,7,8,9]);
  for(const [i,g] of lineup.entries()){
   assert.equal(g.participants.length,1);const b=g.participants[0];
   assert.equal(b.name,s.teams[side].initialLineup[i].name);assert.equal(b.isStarter,true);
   assert.equal(b.stats.PA,0);assert.equal(b.stats.AB,0);assert.equal(b.stats.H,0);
  }
 }
 assert.deepEqual(s,snap);
 const html=render(s);assert.equal(playerCount(html),18);assert.match(html,/Titulares en negrita/);
});
test('B2515 antes de que participen no oculta a los titulares sin estadísticas',()=>{
 const s=applyMatchAction(exhibition(),{type:'START_MATCH'});
 s.events;const html=render(s);assert.equal(playerCount(html),18);
 for(const side of ['home','away'])for(const p of s.teams[side].initialLineup)assert(html.includes(p.name.replaceAll('&','&amp;')));
});
test('B2515 PH aparece justo debajo del titular que salió y respeta sus estadísticas',()=>{
 let s=started(),from=s.teams.away.lineup[0];
 const role=s.scouting.defensiveAlignments.away.playerRoles[from.playerUid];
 const uid=eligibleBenchForRoleB2513(s,'away',role)[0];assert(uid);
 s=ph(s,uid);
 const lineup=r(s,'away');assert.equal(lineup[0].participants.length,2);
 assert.equal(lineup[0].participants[0].playerUid,from.playerUid);
 assert.equal(lineup[0].participants[0].isStarter,true);
 assert.equal(lineup[0].participants[0].isCurrent,false);
 assert.equal(lineup[0].participants[1].playerUid,uid);
 assert.equal(lineup[0].participants[1].entryKind,'PH');
 assert.equal(lineup[0].participants[1].isCurrent,true);
 assert.equal(lineup.flatMap(g=>g.participants).length,10);
 const html=render(s);
 const former=html.indexOf(`data-player-uid="${from.playerUid}"`);
 const replacement=html.indexOf(`data-player-uid="${uid}"`);
 assert(former>=0&&replacement>former);assert.match(html.slice(former,replacement),/Sale/);
 assert.match(html.slice(replacement,replacement+400),/Entra · Bateador/);
 assert.equal(playerCount(html),19);
});
test('B2515 PR conserva la carrera y el slot del bateador que salió',()=>{
 let s=started();s=applyMatchAction(s,{type:'RESOLVE_PITCH',outcome:'HBP'});
 const old=s.bases.first.playerUid,slot=s.teams.away.lineup.findIndex(p=>p.playerUid===old);
 const role=s.scouting.defensiveAlignments.away.playerRoles[old];const uid=eligibleBenchForRoleB2513(s,'away',role)[0];assert(uid);
 s=pr(s,'first',uid);
 const participants=r(s,'away')[slot].participants;
 assert.equal(participants.length,2);assert.equal(participants[0].stats.PA,1);assert.equal(participants[1].stats.PA,0);
 assert.equal(participants[1].entryKind,'PR');
 const html=render(s);assert.match(html,/Entra · Corredor/);assert.equal(playerCount(html),19);
 const box=buildBoxScore(s);assert.equal(box.battingTotals.away.PA,1);
});
test('B2515 cambios defensivos también figuran en su cupo, aunque no hayan bateado',()=>{
 let s=started();const role='1B';const originalUid=s.scouting.defensiveAlignments.home.roleToUid[role];
 const uid=eligibleBenchForRoleB2513(s,'home',role)[0];assert(uid);
 s=applyMatchAction(s,{type:'SUBSTITUTE_PLAYER_B2513',kind:'DEFENSE',role,playerUid:uid});
 const slot=s.teams.home.initialLineup.findIndex(p=>p.playerUid===originalUid);
 assert(slot>=0);const group=r(s,'home')[slot];assert.equal(group.participants.length,2);
 assert.equal(group.participants[1].entryKind,'DEFENSE');assert.equal(group.participants[1].stats.PA,0);
 assert.match(render(s),/Entra · Defensa/);
});
test('B2515 refleja cadenas de sustitución del mismo cupo, sin duplicar o borrar historial',()=>{
 let s=started(),uid0=s.teams.away.lineup[0].playerUid;
 const role=s.scouting.defensiveAlignments.away.playerRoles[uid0];
 const uid1=eligibleBenchForRoleB2513(s,'away',role)[0];s=ph(s,uid1);
 // El laboratorio aún requiere oportunidad defensiva para el segundo cambio:
 // la proyección debe respetar exactamente los dos eventos y un tercer actor.
 const uid2='test_uid_segmento_3';
 const secondEvent=s.events.find(e=>e.type==='PLAYER_SUBSTITUTED_B2513');
 const box=buildBoxScore(s);
 const synthetic=structuredClone(s);synthetic.teams.away.lineup[0]={playerUid:uid2,name:'Reemplazo de prueba'};
 synthetic.events.push({...secondEvent,sequence:synthetic.nextSequence++,fromUid:uid1,toUid:uid2,toName:'Reemplazo de prueba',kind:'DEFENSE'});
 // Se comprueba la proyección de un registro de eventos, no la legalidad del juego falsificado.
 const rows=battingOrderHistoryB2515(synthetic,box,'away')[0].participants;
 assert.deepEqual(rows.map(p=>p.playerUid),[uid0,uid1,uid2]);
 assert.deepEqual(rows.map(p=>p.isCurrent),[false,false,true]);
 assert(rows[0].isStarter&&!rows[1].isStarter&&!rows[2].isStarter);
});
test('B2515 cambios de posición no alteran ni añaden filas a la alineación',()=>{
 let s=started();s=applyMatchAction(s,{type:'SWAP_DEFENSIVE_POSITIONS_B2513',roleA:'2B',roleB:'SS'});
 for(const side of ['home','away'])assert.equal(r(s,side).flatMap(g=>g.participants).length,9);
 assert.equal(playerCount(render(s)),18);
});
test('B2515 guardado JSON produce mismo box score y mismo historial, sin recalcular stats',()=>{
 let s=started();const old=s.teams.away.lineup[0].playerUid,role=s.scouting.defensiveAlignments.away.playerRoles[old];
 s=ph(s,eligibleBenchForRoleB2513(s,'away',role)[0]);
 s=applyMatchAction(s,{type:'RESOLVE_PITCH',outcome:'HBP'});
 const restored=JSON.parse(JSON.stringify(s));assert.equal(validateMatch(restored).ok,true);
 for(const side of ['home','away'])assert.deepEqual(r(s,side),r(restored,side));
 assert.deepEqual(buildBoxScore(s).battingTotals,buildBoxScore(restored).battingTotals);
});
test('B2515 partidos DEMO y guardados sin módulo T061 también muestran 9 titulares',()=>{
 let s=applyMatchAction(demo(),{type:'START_MATCH'});
 assert.equal(r(s,'away').length,9);assert.equal(playerCount(render(s)),18);
 s=applyMatchAction(s,{type:'SUBSTITUTE_BATTER',playerUid:'lab_b2515_sub',name:'Emergente demo'});
 const group=r(s,'away')[0];assert.equal(group.participants.length,2);
 assert.equal(group.participants[1].name,'Emergente demo');assert.equal(playerCount(render(s)),19);
 assert.deepEqual(group.participants.map(p=>p.position),[null,'PH']);
});
test('B2515 valida side y no permite HTML inyectado a través de nombre en plantilla',()=>{
 const s=demo();s.teams.away.initialLineup[0].name='<img src=x onerror=alert(1)>';
 s.teams.away.lineup[0].name=s.teams.away.initialLineup[0].name;
 assert.throws(()=>r(s,'third'),/Equipo/);
 const html=render(s);assert(!html.includes('<img src=x onerror=alert(1)>'));
 assert(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
});
