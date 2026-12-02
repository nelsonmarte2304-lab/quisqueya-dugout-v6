import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeScoutingMatch} from '../js/engine/scouting-match.js';
import {applyMatchAction} from '../js/engine/match-engine.js';
import {renderLabScreen} from '../js/ui/lab-screen.js';
import {eligibleBenchForRoleB2513} from '../js/engine/substitutions-b2513.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const data=p=>JSON.parse(read(p));
const [catalog,scouting,physical,positions,roles]=['data/catalogo_v6_base.json','data/simulation/perfiles_t061_b25.json','data/simulation/atributos_fisicos_b255.json','data/simulation/posiciones_secundarias_b257.json','data/simulation/roles_lanzadores_b2512.json'].map(data);
const create=()=>makeScoutingMatch({matchId:'lab-boxscore-b2518',catalog,scouting,physicalData:physical,positionsData:positions,pitcherRolesData:roles,homeTeamId:'licey',awayTeamId:'aguilas',positioningRules:'B259',experimentalBullpen:true});
const render=s=>renderLabScreen({labMatch:s,catalog,scoutingData:scouting,physicalData:physical,positionsData:positions,pitcherRolesData:roles});
const rowPosition=(html,uid)=>[...html.matchAll(/<tr [^>]*data-player-uid="([^"]+)"[^>]*>([\s\S]*?)<\/tr>/g)]
  .find(([,playerUid])=>playerUid===uid)?.[2]
  .match(/<td class="lab-box-position"><abbr title="[^"]+">([^<]+)<\/abbr>/)?.[1];
const box=html=>html.match(/<section class="card lab-box-score"[\s\S]*?<\/section>/)?.[0]||'';
test('B5.3 el box incluye los 18 titulares sin esperar un solo batazo',()=>{
 const s=create(), html=box(render(s));
 assert.match(html,/BLOQUE 2\.5\.28 ACTIVO · 9 titulares por equipo/);
 assert.match(html,/data-box-build="2\.5\.28"/);
 assert.equal((html.match(/class="lab-lineup-starter"/g)||[]).length,18);
 assert.doesNotMatch(html,/Sin bateadores con eventos/);
 assert.doesNotMatch(html,/Estadísticas derivadas de eventos, actualizadas al instante/);
 assert.match(html,/Bateadores · Águilas Cibaeñas · 9 titulares/);
 assert.match(html,/Bateadores · Tigres del Licey · 9 titulares/);
 assert.equal((html.match(/>Pos\.<\/th>/g)||[]).length,4);
 for(const side of ['home','away']){
  const {playerRoles}=s.scouting.defensiveAlignments[side];
  for(const {playerUid} of s.teams[side].lineup){
   assert.equal(rowPosition(html,playerUid),playerRoles[playerUid],playerUid);
  }
 }
});
test('B2.5.28 box tras PH mantiene al titular y agrega Entra y Sale en su cupo',()=>{
 let s=applyMatchAction(create(),{type:'START_MATCH'});
 const out=s.teams.away.lineup[0],role=s.scouting.defensiveAlignments.away.playerRoles[out.playerUid];
 const uid=eligibleBenchForRoleB2513(s,'away',role)[0];assert(uid);
 s=applyMatchAction(s,{type:'SUBSTITUTE_PLAYER_B2513',kind:'PH',playerUid:uid});
 const html=box(render(s));
 assert.equal((html.match(/class="lab-lineup-starter"/g)||[]).length,18);
 assert.equal((html.match(/class="lab-lineup-sub"/g)||[]).length,1);
 assert.match(html,/Sale/);
 assert.match(html,/Entra · Bateador/);
 assert.match(html,/9 titulares \+ 1 sustituto\(s\)/);
});
test('B2.5.28 box muestra la posición intercambiada y la conserva al salir el defensor',()=>{
 let s=applyMatchAction(create(),{type:'START_MATCH'});
 const {roleToUid}=s.scouting.defensiveAlignments.home;
 const before=roleToUid['2B'],other=roleToUid.SS;
 s=applyMatchAction(s,{type:'SWAP_DEFENSIVE_POSITIONS_B2513',roleA:'2B',roleB:'SS'});
 let html=box(render(s));
 assert.equal(rowPosition(html,before),'SS');
 assert.equal(rowPosition(html,other),'2B');
 const incoming=eligibleBenchForRoleB2513(s,'home','SS')[0];assert(incoming);
 s=applyMatchAction(s,{type:'SUBSTITUTE_PLAYER_B2513',kind:'DEFENSE',role:'SS',playerUid:incoming});
 s=applyMatchAction(s,{type:'RESOLVE_PITCH',outcome:'BALL'});
 html=box(render(JSON.parse(JSON.stringify(s))));
 assert.equal(rowPosition(html,before),'SS');
 assert.equal(rowPosition(html,incoming),'SS');
 assert.match(html,/<td class="lab-box-position"><abbr title="Lanzador">P<\/abbr><\/td>/);
});
test('B2.5.28 manifiesta claramente la entrega y evita caché de index CSS y JS',()=>{
 const index=read('index.html'),server=read('servidor_local.py'),ui=read('js/ui/app.js');
 assert.match(index,/Bloque 17\.4/);
 assert.match(index,/app\.js\?bloque=17\.4/);
 assert.match(index,/lab\.css\?bloque=17\.4/);
 assert.match(ui,/V6 · Bloque 17\.4/);
 assert.match(server,/Cache-Control.*no-store/);
 assert.match(server,/8269/);
 assert.match(server,/verificar-bloque/);
});
