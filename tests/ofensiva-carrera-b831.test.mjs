import {calibratedContactProfile,calibratedPitchProfile,CAREER_ATTRIBUTE_GAME,CAREER_ATTRIBUTE_MODEL} from '../js/engine/career-attributes-b105.js';
import {CAREER_CONTACT_PROFILE,CAREER_PITCH_PROFILE} from '../js/engine/career-offense.js';
import {attributeCalibration} from '../js/league/attribute-calibration-data.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {CAREER_OFFENSE_MODEL} from '../js/engine/career-offense.js';
import {makeDemoMatch} from '../js/engine/match-engine.js';
import {autoStepB2510} from '../js/engine/auto-simulation-b2510.js';
import {playCareerRound} from '../js/league/career-games.js';
import {validateState} from '../js/storage/validation.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url)));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');

test('B8.3.1 identifica la calibración en los resultados nuevos y detecta etiquetas incompatibles',()=>{
  const fresh=createCareer({catalog,decisions,teamId:'licey',managerName:'Ofensiva B8.3.1'});
  const date=fresh.universe.rosterCalendar[0].date;
  const played=playCareerRound(fresh,date);
  const saved=JSON.parse(JSON.stringify(played));
  assert.ok(validateState(saved,{catalog,decisions}).ok);
  for(const {model,match} of saved.universe.games){
    assert.equal(model,'CAREER_GAME_B831');
    assert.equal(match.careerOffense,CAREER_OFFENSE_MODEL);
    const events=match.events.filter(event=>['PITCH_RESOLVED','CONTACT_COMPLETED'].includes(event.type));
    assert.ok(events.length>0);
    assert.ok(events.every(event=>event.model===CAREER_OFFENSE_MODEL));
  }

  const first=saved.universe.games[0];
  first.model='CAREER_GAME_B6111';
  assert.ok(validateState(saved,{catalog,decisions}).errors.some(error=>error.code==='BLOCK1_EVENTS'));
  first.model='CAREER_GAME_B831';
  first.match.events.find(event=>event.type==='PITCH_RESOLVED').model='B22_DEMO';
  assert.ok(validateState(saved,{catalog,decisions}).errors.some(error=>error.code==='BLOCK1_EVENTS'));
});

test('B8.3.1 no activa la calibración de carrera en el lanzamiento normal del laboratorio',()=>{
  const demo=autoStepB2510(autoStepB2510(makeDemoMatch()));
  assert.equal(demo.careerOffense,undefined);
  const pitch=demo.events.find(event=>event.type==='PITCH_RESOLVED');
  assert.equal(pitch.model,'B22_DEMO');
});

test('B10.5 cambia solo partidos nuevos, valida una carrera mixta y protege las etiquetas',()=>{
  const fresh=createCareer({catalog,decisions,teamId:'licey',managerName:'Calibración B10.5'});
  const [first,second,third]=fresh.universe.rosterCalendar;
  const baseline=playCareerRound(fresh,first.date);
  let career={...baseline,universe:{...baseline.universe,attributeSimulation:true}};
  career=playCareerRound(career,second.date);
  assert.deepEqual(career.universe.games.slice(0,3),baseline.universe.games);
  const newer=career.universe.games.slice(3);
  assert.ok(newer.every(({model,match})=>model===CAREER_ATTRIBUTE_GAME&&match.careerOffense===CAREER_ATTRIBUTE_MODEL));
  const recovered=JSON.parse(JSON.stringify(career));
  assert.ok(validateState(recovered,{catalog,decisions}).ok);
  const broken=structuredClone(recovered);
  broken.universe.games[3].model='CAREER_GAME_B831';
  assert.ok(validateState(broken,{catalog,decisions}).errors.some(issue=>issue.code==='BLOCK1_EVENTS'));
  const invalid=structuredClone(recovered);
  invalid.universe.attributeSimulation='true';
  assert.ok(validateState(invalid,{catalog,decisions}).errors.some(issue=>issue.code==='ATTRIBUTE_SIMULATION'));
  recovered.universe.attributeSimulation=false;
  const continued=playCareerRound(recovered,third.date);
  assert.ok(continued.universe.games.slice(6).every(result=>result.model==='CAREER_GAME_B831'));
  assert.ok(validateState(continued,{catalog,decisions}).ok);
  assert.equal(JSON.stringify(continued.universe.games.slice(3,6)),JSON.stringify(newer));
});

test('B10.5 usa perfiles acotados y el perfil base para jugadores sin evidencia',()=>{
  const sensitivity=attributeCalibration.comparison.K9;
  assert.equal(sensitivity.sensitivitySlices,57);
  assert.ok(sensitivity.sensitivity.percentile>8&&sensitivity.sensitivity.robust>4);
  const [batter]=Object.entries(attributeCalibration.active).find(([,ratings])=>ratings.POW>55&&ratings.CON>55);
  const [pitcher,pitching]=Object.entries(attributeCalibration.active).find(([,ratings])=>ratings.K9>55);
  assert.deepEqual(calibratedPitchProfile('sin-datos',null),CAREER_PITCH_PROFILE);
  assert.deepEqual(calibratedContactProfile('sin-datos'),{...CAREER_CONTACT_PROFILE,exitVelocityAdjustment:0});
  const batting=calibratedPitchProfile(batter,null);
  assert.ok(batting.whiffBase<CAREER_PITCH_PROFILE.whiffBase);
  assert.ok(calibratedContactProfile(batter).exitVelocityAdjustment>0);
  const pitch=calibratedPitchProfile(null,pitcher);
  assert.ok(pitch.whiffBase>CAREER_PITCH_PROFILE.whiffBase);
  assert.equal(Math.sign(pitch.zoneAdjustment-CAREER_PITCH_PROFILE.zoneAdjustment),Math.sign(pitching.BB9-50));
});

