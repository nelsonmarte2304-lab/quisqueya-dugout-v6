import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {buildDatedSchedule} from '../js/league/regular-schedule.js';
import {editDatedRoster} from '../js/league/roster-planning.js';
import {editPitchingWorkload,pitchingFatigue,pitchingStamina} from '../js/league/pitching-workload.js';
import {validateState} from '../js/storage/validation.js';
import {renderPitchingScreen} from '../js/ui/pitching-screen.js';

const read=path=>JSON.parse(readFileSync(new URL('../data/'+path,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const calendar=buildDatedSchedule(catalog.teams);
const [first,second,third]=calendar;

test('B3.9 Stamina cambia la carga de cada salida y conserva 25 puntos de recuperación diaria',()=>{
  const uid='pitcher',history={[first.date]:{[uid]:80}};
  for(const [rating,after,arrival] of [[60,88,63],[70,80,55],[80,72,47],[99,57,32]]){
    assert.equal(pitchingFatigue(history,first.date,uid,rating).after,after);
    assert.equal(pitchingFatigue(history,second.date,uid,rating).arrival,arrival);
    assert.equal(pitchingFatigue(history,third.date,uid,rating).arrival,Math.max(0,arrival-50));
  }
  const repeated={...history,[second.date]:{[uid]:40}};
  assert.equal(pitchingFatigue(repeated,second.date,uid,80).after,83);
  assert.equal(pitchingFatigue(repeated,third.date,uid,80).arrival,33);
  for(const rating of [undefined,null,0,100,'80',80.5,NaN]){
    assert.equal(pitchingFatigue(history,second.date,uid,rating).arrival,55);
  }
  assert.equal(pitchingStamina({legacyRatings:{staminaRating:0},careerRatings:{staminaRating:90}}),null);
});

test('B3.9 lee Stamina heredada en el roster y recalcula un guardado con conteos de B3.8',()=>{
  let career=createCareer({catalog,decisions,teamId:'licey',managerName:'Prueba de Stamina'});
  for(const name of ['Albert Abreu','Nico Tellache','Koh Nakagawa']){
    const {playerUid}=Object.values(career.players).find(player=>player.name===name);
    for(const list of ['weekly','daily']){
      career=editDatedRoster(career,calendar,first.date,{list,playerUid,included:true});
    }
    career=editPitchingWorkload(career,first.date,playerUid,80);
  }
  const restored=JSON.parse(JSON.stringify(career));
  assert.ok(validateState(restored,{catalog,decisions}).ok);
  const saved=restored.teams[restored.manager.currentTeamUid].rosterPlan.pitchingWorkload[first.date];
  assert.deepEqual(Object.values(saved),[80,80,80]);
  const html=renderPitchingScreen({career:restored,rosterDate:second.date,section:'carga'},String);
  for(const [name,rating,points] of [['Albert Abreu','60 · heredada','63'],['Nico Tellache','80 · heredada','47'],['Koh Nakagawa','Sin dato · carga neutra','55']]){
    const row=html.split('<tr>').find(segment=>segment.includes('<th scope="row">'+name+'</th>'));
    assert.ok(row?.includes(rating),name);
    assert.ok(row.includes('Carga alta · '+points+' pts'),name);
  }
});
