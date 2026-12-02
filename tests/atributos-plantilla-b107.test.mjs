import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {expandedRatings} from '../js/league/career-expanded-ratings.js';
import {careerBaseRatings} from '../js/league/career-base-ratings.js';
import {renderExpandedRatings} from '../js/ui/career-expanded-ratings-screen.js';
import {createCareer} from '../js/core/game-state.js';
import {playCareerRound} from '../js/league/career-games.js';
import {validateState} from '../js/storage/validation.js';
import {CAREER_PITCH_PROFILE} from '../js/engine/career-offense.js';
import {expandedPitchProfile,EXPANDED_ATTRIBUTE_GAME,EXPANDED_ATTRIBUTE_MODE} from '../js/engine/career-attributes-b107.js';

const data=path=>readFileSync(new URL('../data/'+path,import.meta.url));
const catalog=JSON.parse(data('catalogo_v6_base.json'));
const decisions=JSON.parse(data('approved/decisiones_protegidas.json'));
const {profiles,summary,digests}=expandedRatings;
const entry=name=>Object.entries(profiles).find(([,row])=>row.name===name);

test('B10.7 cubre cada UID, separa la procedencia y mantiene las dos decisiones protegidas',()=>{
  assert.equal(Object.keys(profiles).length,381);
  const catalogUids=new Set(catalog.players.map(player=>player.playerUid));
  assert.ok(Object.keys(profiles).every(uid=>catalogUids.has(uid)));
  const linked=Object.values(profiles).flatMap(row=>row.identity.id?[row.identity.id]:[]);
  assert.equal(new Set(linked).size,linked.length);
  assert.equal(summary.withEvidence+summary.withoutEvidence,381);
  assert.ok(summary.withEvidence>=365);
  for(const [name,sha] of Object.entries(digests)){
    assert.equal(sha,createHash('sha256').update(data('references/'+name)).digest('hex'));
  }
  for(const [uid,row] of Object.entries(profiles)){
    assert.deepEqual(Object.keys(row.ratings),Object.keys(careerBaseRatings.profiles[uid].ratings));
    assert.ok(Number.isInteger(row.ovr)&&row.ovr>=1&&row.ovr<=99);
    for(const field of Object.values(row.ratings)){
      assert.ok(Number.isInteger(field.value)&&field.value>=1&&field.value<=99);
      if(field.source==='stats')assert.ok(field.sample.origin&&field.sample.d>0);
      else assert.equal(field.value,50);
      if(field.sample?.confidence==='Muestra corta')assert.ok(Math.abs(field.value-50)<=8);
    }
    if(row.position==='DH')assert.ok(!row.ratings.FLD&&!row.ratings.POP);
  }
  assert.equal(entry('Sauryn Lao')[1].repertoire.velocity,87);
  assert.deepEqual(entry('Deury Carrasco')[1].repertoire.rows,decisions.players['Deury Carrasco'].approvedPitches);
  assert.equal(entry('Eduardo Rivera')[1].identity.id,602993);
  assert.equal(entry('Engelth Urena')[1].identity.id,800246);
  assert.ok(entry('Albert Abreu')[1].repertoire.rows.some(row=>Number.isFinite(row.induced)));
});

test('B10.7 solo cambia partidos posteriores al encendido y conserva guardados mixtos',()=>{
  const fresh=createCareer({catalog,decisions,teamId:'licey',managerName:'Prueba B10.7'});
  const [first,second]=fresh.universe.rosterCalendar;
  const baseline=playCareerRound(fresh,first.date);
  const activated={...baseline,universe:{...baseline.universe,attributeSimulation:EXPANDED_ATTRIBUTE_MODE}};
  const played=playCareerRound(activated,second.date);
  assert.deepEqual(played.universe.games.slice(0,3),baseline.universe.games);
  assert.ok(played.universe.games.slice(3).every(row=>row.model===EXPANDED_ATTRIBUTE_GAME));
  const restored=JSON.parse(JSON.stringify(played));
  assert.ok(validateState(restored,{catalog,decisions}).ok);
  restored.universe.games[3].model='CAREER_GAME_B105';
  assert.ok(validateState(restored,{catalog,decisions}).errors.some(issue=>issue.code==='BLOCK1_EVENTS'));
});

test('B10.7 muestra respaldo y limita el ajuste del relevista que abre',()=>{
  const [uid]=entry('Albert Abreu');
  assert.match(renderExpandedRatings(uid,String),/Repertorio medido/);
  const [reliever]=Object.entries(profiles).find(([,p])=>p.role==='relevista'&&p.ratings.K9.source==='stats'&&p.ratings.K9.value>52);
  assert.deepEqual(expandedPitchProfile('sin-datos',reliever,true),CAREER_PITCH_PROFILE);
  assert.ok(expandedPitchProfile('sin-datos',reliever,false).whiffBase>CAREER_PITCH_PROFILE.whiffBase);
});
