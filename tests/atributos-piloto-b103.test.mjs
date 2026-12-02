import {renderPlayerProfile} from '../js/ui/player-profile-screen.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {attributeCoverage,attributePilot} from '../js/league/attribute-pilot-data.js';
import {renderAttributePilot} from '../js/ui/attribute-pilot-screen.js';

const read=path=>readFileSync(new URL('../data/'+path,import.meta.url));
const {players,teams}=JSON.parse(read('catalogo_v6_base.json'));
const source=read('references/registro_historico_v5.json');

test('B10.3 vincula doce fichas del piloto sin modificar sus valoraciones de carrera',()=>{
  const {sample,cohortSizes,sourceSha256}=attributePilot;
  assert.equal(sourceSha256,createHash('sha256').update(source).digest('hex'));
  assert.deepEqual(cohortSizes,{bateadores:118,abridores:37,relevistas:38});
  assert.equal(sample.length,12);
  assert.equal(new Set(sample.map(row=>row.playerUid)).size,12);
  assert.equal(sample.reduce((sum,row)=>sum+row.estimates.length,0),42);
  for(const {id} of teams){
    const rows=sample.filter(row=>row.teamId===id);
    assert.equal(rows.filter(row=>row.position==='P').length,1);
    assert.equal(rows.filter(row=>row.position!=='P').length,1);
  }
  const protectedNames=JSON.parse(read('approved/decisiones_protegidas.json')).players;
  for(const row of sample){
    const player=players.find(player=>player.playerUid===row.playerUid);
    assert.equal(row.name,player.name);
    assert.ok(teams.some(t=>t.id===player.sourceTeamId));
    assert.equal(player.careerRatings,null);
    assert.equal(player.effectiveRatings,null);
    assert.ok(!Object.hasOwn(protectedNames,row.name));
    for(const value of row.estimates){
      assert.ok(Number.isFinite(value.rate)&&value.rate>=0);
      for(const score of [value.percentile,value.robust]){
        assert.ok(Number.isInteger(score)&&score>=1&&score<=99);
      }
    }
  }
});

test('B10.3 calcula K/9 a partir de outs y muestra las dos estimaciones en pantalla',()=>{
  const row=attributePilot.sample.find(row=>row.name==='J.C. Mejía');
  const splits=JSON.parse(source).filter(record=>record.player_id===row.historicalId
    && record.league_id===131 && record.phase==='R' && record.group==='pitching'
    && record.season>=2023 && record.season<=2025);
  const outs=splits.reduce((sum,record)=>sum+record.stats.outs,0);
  const strikeouts=splits.reduce((sum,record)=>sum+record.stats.strikeOuts,0);
  assert.equal(row.cohort,'relevistas');
  assert.equal(row.stats.outs,outs);
  assert.equal(row.estimates.find(entry=>entry.code==='K9').rate,strikeouts*27/outs);
  const html=renderAttributePilot(teams,String);
  assert.match(html,/Estimaciones de J.C. Mejía/);
  assert.match(html,/Orden relativo/);
  assert.match(html,/Método robusto/);
});

test('B10.4 clasifica las 381 fichas y conserva las estimaciones de la muestra inicial',()=>{
  const rows=Object.values(attributeCoverage);
  assert.equal(rows.length,381);
  const playerUids=new Set(players.map(player=>player.playerUid));
  assert.ok(rows.every(row=>playerUids.has(row.playerUid)));
  const estimated=rows.filter(row=>row.status==='estimated');
  assert.equal(estimated.length,115);
  assert.equal(estimated.filter(row=>row.position==='P').length,43);
  assert.equal(estimated.reduce((sum,row)=>sum+row.estimates.length,0),388);
  assert.equal(rows.filter(row=>row.status==='small-sample').length,131);
  assert.equal(rows.filter(row=>row.status==='protected').length,2);
  assert.ok(rows.filter(row=>row.status!=='estimated').every(row=>!row.estimates));
  for(const row of attributePilot.sample)assert.equal(row,attributeCoverage[row.playerUid]);
  const power=attributePilot.sample.find(row=>row.name==='Aderlin Rodríguez').estimates.find(row=>row.code==='POW');
  assert.equal(power.percentile,93);
  assert.equal(power.robust,87);
});

test('B10.4 muestra en la ficha estimaciones nuevas y el motivo de una ficha pendiente',()=>{
  const profile=name=>renderPlayerProfile({player:players.find(player=>player.name===name)},String);
  assert.match(profile('Albert Abreu'),/aria-label="Estimaciones de Albert Abreu"/);
  const adonis=profile('Adonis Medina');
  assert.match(adonis,/Pendiente<\/strong> · Rol mixto de pitcheo/);
  assert.doesNotMatch(adonis,/aria-label="Estimaciones de Adonis Medina"/);
  assert.match(profile('Sauryn Lao'),/Revisión de decisión protegida/);
});

