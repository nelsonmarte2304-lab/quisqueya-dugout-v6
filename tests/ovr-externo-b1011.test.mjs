import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {preferredRatings} from '../js/league/career-preferred-ratings.js';
import {reconciledRatings} from '../js/league/career-reconciled-ratings.js';

test('B10.11 muestra los 381 OVR originales de la valoración externa',()=>{
  const source=JSON.parse(fs.readFileSync(new URL('../data/references/conciliacion_atributos_b1010.json',import.meta.url)));
  assert.equal(Object.keys(preferredRatings.profiles).length,444);
  let matched=0;
  for(const [uid,profile] of Object.entries(preferredRatings.profiles)){
    const row=source.snapshot.find(entry=>entry.uid===uid);
    if(!row)continue;
    matched++;
    assert.equal(profile.ovr,row.ovr);
    assert.equal(profile.externalRole,row.role);
    assert.deepEqual(profile.repertoire,reconciledRatings.profiles[uid].repertoire);
    for(const [key,value] of Object.entries(row.attributes)){
      if(profile.repertoire?.approved&&['velocity','break'].includes(key)){
        assert.equal(profile.ratings[key].value,reconciledRatings.profiles[uid].ratings[key].value);
      }else assert.equal(profile.ratings[key].value,value);
    }
  }
  assert.equal(matched,381);
});
