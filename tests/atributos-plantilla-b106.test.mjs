import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {careerBaseRatings} from '../js/league/career-base-ratings.js';
import {renderBaseRatings,renderBaseRatingsSummary} from '../js/ui/career-base-ratings-screen.js';

const data=path=>readFileSync(new URL('../data/'+path,import.meta.url));
const {players}=JSON.parse(data('catalogo_v6_base.json'));
const source=data('references/estadisticas_lidom_atributos_b106.json');
const {profiles,sourceSha256}=careerBaseRatings;
const profile=name=>profiles[players.find(player=>player.name===name).playerUid];

test('B10.6 produce una ficha por UID, conserva datos de origen y marca las bases neutrales',()=>{
  assert.equal(sourceSha256,createHash('sha256').update(source).digest('hex'));
  assert.equal(Object.keys(profiles).length,381);
  const byUid=new Map(players.map(player=>[player.playerUid,player]));
  assert.ok(Object.keys(profiles).every(uid=>byUid.has(uid)));
  assert.equal(Object.values(profiles).filter(row=>Object.values(row.ratings).some(rating=>rating.source==='stats')).length,195);
  for(const [uid,row] of Object.entries(profiles)){
    const player=byUid.get(uid);
    assert.equal(row.position,player.listedPosition);
    assert.equal(player.careerRatings,null);
    assert.ok(Number.isInteger(row.ovr)&&row.ovr>=1&&row.ovr<=99);
    for(const rating of Object.values(row.ratings)){
      assert.ok(Number.isInteger(rating.value)&&rating.value>=1&&rating.value<=99);
      if(rating.source==='stats')assert.ok(rating.sample.peers>=10&&rating.sample.d>0);
      else assert.equal(rating.value,50);
    }
    if(row.position==='DH')assert.ok(!row.ratings.FLD&&!row.ratings.POP);
  }
  for(const name of ['Sauryn Lao','Deury Carrasco']){
    assert.ok(['VEL_PIT','CTL','MOV'].every(code=>profile(name).ratings[code].source==='protected'));
  }
  assert.equal(profile('Francisco Mejía').ratings.BLK.source,'stats');
  assert.equal(profile('Francisco Mejía').ratings.POP.source,'neutral');
});

test('B10.6 usa los outs reales para las tasas y presenta evidencia y procedencia',()=>{
  const player=players.find(player=>player.name==='Albert Abreu');
  const row=profiles[player.playerUid];
  const {sample}=row.ratings.K9;
  const splits=JSON.parse(source).records.filter(item=>item.playerId===row.identity.id
    &&item.group==='pitching'&&Number.isInteger(item.stats.outs)&&item.stats.outs>0);
  assert.equal(sample.d,splits.reduce((sum,item)=>sum+item.stats.outs,0));
  const weighted=key=>splits.reduce((sum,item)=>sum+item.stats[key]*(1-(2025-item.season)*0.15),0);
  assert.equal(sample.rate,Number((27*weighted('strikeOuts')/weighted('outs')).toFixed(4)));
  assert.match(renderBaseRatings(player.playerUid,String),/OVR 49/);
  assert.match(renderBaseRatings(player.playerUid,String),/Estimación con registro/);
  assert.match(renderBaseRatingsSummary(),/381 fichas.*195 con al menos una valoración/);
  assert.equal(renderBaseRatings('agente-no-calibrado',String),'');
});
