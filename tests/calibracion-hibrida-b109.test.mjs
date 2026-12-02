import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateOvr,combine,scale,weights} from '../tools/generate-hybrid-ratings-b109.mjs';
import {hybridRatings} from '../js/league/career-hybrid-ratings.js';
test('B10.9 respeta interpolación, factores 35/65 y pesos por puesto',()=>{
  assert.deepEqual([scale(.18,.18,.34),scale(.26,.18,.34),scale(.34,.18,.34)],[25,62,99]);
  assert.deepEqual([scale(11.5,11.5,5.5),scale(5.5,11.5,5.5)],[25,99]);
  assert.ok(Math.abs(combine(.25,.300,.85)-(.35*.25+.65*.300*.85))<1e-10);
  assert.equal(combine(null,3,.75,true),4);
  assert.ok(Object.values(weights).every(row=>row.reduce((a,b)=>a+b,0)===100));
  const m={contact_r:{value:99},contact_l:{value:25}};
  assert.equal(calculateOvr('DH',m).base,57.85);
  assert.equal(calculateOvr('DH',m).ovr,71);
});
test('B10.9 mantiene 381 fichas y suaviza un turno frente a una mano',()=>{
  const p=Object.values(hybridRatings.profiles);
  assert.equal(p.length,381);
  assert.ok(p.every(row=>row.ovr>=40&&row.ovr<=99&&Object.values(row.ratings).every(r=>Number.isInteger(r.value)&&r.value>=0&&r.value<=99)));
  const alex=p.find(p=>p.name==='Alex Ramírez');
  assert.ok(alex.ratings.contact_r.sample.metric.includes('LIDOM suavizado'));
  assert.ok(alex.ratings.contact_r.value<99);
  const abreu=p.find(p=>p.name==='Albert Abreu');
  assert.match(abreu.ratings.pitching_clutch.sample.metric,/hombres en base/);
  const lao=p.find(p=>p.name==='Sauryn Lao');
  assert.equal(lao.repertoire.velocity,87);
  assert.equal(lao.ratings.velocity.source,'protected');
});
