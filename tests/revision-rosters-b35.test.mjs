import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {editCareerRoster,rosterConditionReference,rosterReferenceCounts} from '../js/league/rosters.js';
import {validateState} from '../js/storage/validation.js';
import {renderRosters} from '../js/ui/roster-screen.js';

const read=path=>JSON.parse(readFileSync(new URL('../data/'+path,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json');
const decisions=read('approved/decisiones_protegidas.json');
const {jugadores}=read('revision_roster_b35.json');
const reviewByUid=new Map(jugadores.map(review=>[review.id,review]));
const escape=text=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');

test('B3.5 asocia las 328 fichas al catálogo intacto y conserva por separado las condiciones',()=>{
  const byUid=new Map(catalog.players.map(player=>[player.playerUid,player]));
  const teamNames=new Set(catalog.teams.map(team=>team.name));
  assert.equal(jugadores.length,328);
  for(const review of jugadores){
    const player=byUid.get(review.id);
    assert.ok(player,review.id);
    assert.equal(review.jugador,player.name);
    assert.ok(teamNames.has(review.equipo),review.equipo);
    assert.ok(review.paisNacimiento && review.nacimientoFuentes.length);
    assert.ok(!review.condicionLidom || review.condicionFuentes.length);
    assert.ok(!review.nacionalidadPublicada || review.nacionalidadFuentes.length);
  }
  const greg=jugadores.find(review=>review.jugador==='Greg Minier');
  assert.equal(greg.paisNacimiento,'Estados Unidos');
  assert.deepEqual(rosterConditionReference(null,greg),{condition:'Nativo',source:'Documentada'});
  const unresolved=jugadores.find(review=>!review.condicionLidom);
  assert.deepEqual(rosterConditionReference(null,unresolved),{condition:'Por verificar',source:null});
  assert.deepEqual(rosterConditionReference({legacyRatings:{nationality:'Importado'}}),
    {condition:'Importado',source:'Heredada'});
});

test('B3.5 avisa de cupos documentados y mantiene válidos los borradores de B3.4',()=>{
  let career=createCareer({catalog,decisions,teamId:'licey',managerName:'Dirigente de pruebas'});
  const team=career.teams[career.manager.currentTeamUid];
  const imports=team.candidatePlayerUids.filter(uid=>reviewByUid.get(uid)?.condicionLidom==='Importado');
  assert.equal(imports.length,11);
  for(const playerUid of imports){
    career=editCareerRoster(career,{list:'weekly',playerUid,included:true});
  }
  for(const playerUid of imports.slice(0,9)){
    career=editCareerRoster(career,{list:'daily',playerUid,included:true});
  }
  const restored=JSON.parse(JSON.stringify(career));
  assert.ok(validateState(restored,{catalog,decisions}).ok);
  assert.equal(restored.universe.gameplayEnabled,false);
  assert.deepEqual(rosterReferenceCounts(imports,restored.players,reviewByUid),
    {imports:11,inherited:0,unverified:0});
  const html=renderRosters({career:restored,store:true,rosterReviewByUid:reviewByUid},escape);
  assert.match(html,/Importados de referencia 11\/10/);
  assert.match(html,/Importados de referencia 9\/8/);
  assert.match(html,/roster semanal supera el cupo/);
  assert.match(html,/roster diario supera el cupo/);
  assert.match(html,/Koh Nakagawa/);
  assert.match(html,/<summary>Japón<\/summary>/);
  assert.match(html,/Nacionalidad publicada · Japonesa/);
  assert.match(html,/koh-nakagawa-sera-el-japones/);
  const fallback=renderRosters({career:restored,store:true},escape);
  assert.match(fallback,/La revisión documental no está disponible/);
  assert.match(fallback,/Importados de referencia 0\/10/);
  assert.doesNotMatch(fallback,/supera el cupo/);
});
