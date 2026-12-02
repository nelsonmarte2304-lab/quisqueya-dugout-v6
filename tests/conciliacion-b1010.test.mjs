import test from 'node:test';
import assert from 'node:assert/strict';
import {reconciledRatings as next} from '../js/league/career-reconciled-ratings.js';
import {hybridRatings as prev} from '../js/league/career-hybrid-ratings.js';
import {calculateOvr} from '../tools/generate-hybrid-ratings-b109.mjs';
test('B10.10 conserva las 381 identidades y recalcula el OVR con la matriz V6',()=>{
  assert.deepEqual(Object.keys(next.profiles),Object.keys(prev.profiles));
  assert.equal(Object.values(next.profiles).filter(p=>p.changes.length).length,277);
  assert.equal(Object.values(next.profiles).filter(p=>p.ovr!==p.oldOvr).length,230);
  for(const [uid,p] of Object.entries(next.profiles)){
    const base=prev.profiles[uid];
    assert.equal(p.ovrRole,base.ovrRole);
    assert.equal(p.ovr,calculateOvr(p.ovrRole,p.ratings).ovr);
    for(const key of Object.keys(p.ratings)){
      if(!['clutch','pitching_clutch','velocity'].includes(key))assert.deepEqual(p.ratings[key],base.ratings[key]);
    }
    if(base.repertoire?.approved){
      assert.deepEqual(p.repertoire,base.repertoire);
      assert.deepEqual(p.ratings.velocity,base.ratings.velocity);
    }
  }
});