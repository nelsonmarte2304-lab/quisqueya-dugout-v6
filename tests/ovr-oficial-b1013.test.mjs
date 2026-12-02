import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {officialRosterRatings} from '../js/league/official-roster-ratings.js';
import {officialAttributes} from '../js/league/official-attributes-data.js';
test('B10.13 muestra el OVR entregado para las 381 fichas originales y las altas 2026 (444) y conserva sus atributos oficiales',()=>{
  const raw=JSON.parse(readFileSync(new URL('../data/references/Quisqueya_Dugout_Atributos_MLBShow_384.json',import.meta.url),'utf8').replace(/^\uFEFF/,''));
  const byUid=new Map(raw.map(row=>[row.player_uid_v6,row.ovr]));
  const profiles=Object.entries(officialRosterRatings.profiles);
  assert.equal(profiles.length,444);
  for(const [uid,row] of profiles){
    if(byUid.has(uid))assert.equal(row.ovr,byUid.get(uid));
    assert.deepEqual(Object.fromEntries(Object.entries(row.ratings).map(([k,v])=>[k,v.value])),officialAttributes.active[uid]);
  }
  assert.equal(profiles.find(([,p])=>p.name==='Jordi Martinez')[1].ovr,71);
});
