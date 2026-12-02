import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {officialAttributes} from '../js/league/official-attributes-data.js';
import {officialRosterRatings} from '../js/league/official-roster-ratings.js';

import {createCareer} from '../js/core/game-state.js';
import {playCareerRound} from '../js/league/career-games.js';
import {validateState} from '../js/storage/validation.js';
import {OFFICIAL_ATTRIBUTE_MODE,OFFICIAL_ATTRIBUTE_GAME,officialPitchProfile} from '../js/engine/career-attributes-official.js';
import {careerPitchingStamina} from '../js/league/pitching-workload.js';
const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url)));
test('B10.12 conserva cada atributo oficial',()=>{
  const source=read('references/Quisqueya_Dugout_V6_Engine_Active_381.json');
  assert.equal(Object.keys(source.active).length,381);
  for(const [uid,ratings] of Object.entries(source.active)){
    assert.deepEqual(officialAttributes.active[uid],ratings);
  }
  for(const [uid,row] of Object.entries(officialRosterRatings.profiles)){
    assert.deepEqual(Object.fromEntries(Object.entries(row.ratings).map(([key,r])=>[key,r.value])),officialAttributes.active[uid]);
  }
});
test('B10.12 usa la Stamina oficial y simula partidos nuevos con guardado compatible',()=>{
  const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
  const career=createCareer({catalog,decisions,teamId:'licey',managerName:'Prueba oficial'});
  const [first,second]=career.universe.rosterCalendar;
  const prior=playCareerRound(career,first.date);
  const official={...prior,universe:{...prior.universe,attributeSimulation:OFFICIAL_ATTRIBUTE_MODE}};
  const player=catalog.players.find(p=>p.name==='Joan Adon');
  assert.equal(careerPitchingStamina(official,official.players[player.playerUid],second.date),82);
  assert.ok(officialPitchProfile('sin datos',player.playerUid).zoneAdjustment<officialPitchProfile('sin datos','sin datos').zoneAdjustment);
  const played=playCareerRound(official,second.date);
  assert.deepEqual(played.universe.games.slice(0,3),prior.universe.games);
  assert.ok(played.universe.games.slice(3).every(row=>row.model===OFFICIAL_ATTRIBUTE_GAME));
  assert.ok(validateState(JSON.parse(JSON.stringify(played)),{catalog,decisions}).ok);
});