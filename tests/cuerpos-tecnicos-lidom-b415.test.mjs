import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {advanceCalendarSeason} from '../js/league/calendar-seasons.js';
import {referenceStaff} from '../js/league/reference-staff.js';
import {editTrainingDay,editTrainingFocus,editTrainingStaff,useReferenceTrainingStaff} from '../js/league/training-plan.js';
import {validateState} from '../js/storage/validation.js';
import {renderReferenceStaff} from '../js/ui/reference-staff-screen.js';
import {renderTraining} from '../js/ui/training-screen.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const fresh=teamId=>createCareer({catalog,decisions,teamId,managerName:'Dirigente de prueba'});
const club=career=>career.teams[career.manager.currentTeamUid];

test('B4.15 cada franquicia tiene un cuerpo técnico documentado y sus dos coaches se pueden aplicar al plan',()=>{
  assert.equal(catalog.teams.length,6);
  for(const team of catalog.teams){
    const staff=referenceStaff(team.teamUid);
    assert.ok(staff.manager&&staff.pitching&&staff.batting&&staff.others.length>=10);
    assert.equal(new URL(staff.source).protocol,'https:');
    const names=[staff.manager,staff.pitching,staff.batting,...staff.others.map(([name])=>name)];
    assert.equal(new Set(names).size,names.length);
    const html=renderReferenceStaff(team.teamUid,String);
    assert.ok(html.includes(staff.source)&&html.includes(staff.manager)&&html.includes(staff.pitching));
    const original=fresh(team.id),updated=useReferenceTrainingStaff(original);
    assert.deepEqual(updated.manager,original.manager);
    assert.equal(club(updated).trainingFocus,'pitching');
    assert.deepEqual(club(updated).trainingStaff,{coachName:staff.pitching,assistant:{name:staff.batting,focus:'batting'}});
    assert.equal(useReferenceTrainingStaff(updated),updated);
    assert.ok(validateState(updated,{catalog,decisions}).ok);
  }
});

test('B4.15 cargar los coaches es explícito, conserva el historial y se limita a la temporada documentada',()=>{
  let career=editTrainingFocus(fresh('licey'),'fielding');
  career=editTrainingStaff(career,{coachName:'Principal previo',assistantName:'Asistente previo',assistantFocus:'pitching'});
  const date='2026-10-20';
  career=editTrainingDay(career,date,{field:'activity',value:'pitching'});
  career=editTrainingDay(career,date,{field:'completed',value:true});
  assert.match(renderTraining({career},String),/Cargar coaches de pitcheo y bateo/);
  assert.equal(club(career).trainingStaff.assistant.name,'Asistente previo');
  const updated=useReferenceTrainingStaff(career);
  assert.equal(club(updated).trainingPlan[date].practiceCoach,'Asistente previo');
  const next=advanceCalendarSeason(updated,catalog.teams);
  assert.doesNotMatch(renderTraining({career:next},String),/Cargar coaches de pitcheo y bateo/);
  assert.throws(()=>useReferenceTrainingStaff(next),/temporada/);
});

test('B4.19 ofrece entrenadores reales de la franquicia y conserva nombres personalizados',()=>{
  let career=editTrainingFocus(fresh('licey'),'pitching');
  career=editTrainingStaff(career,{coachName:'Coach anterior',assistantName:'José Umbría',assistantFocus:'batting'});
  const html=renderTraining({career},String);
  const picker=(field)=>html.match(new RegExp('<select[^>]*name="'+field+'Choice"[\\s\\S]*?<\\/select>'))?.[0];
  const principal=picker('coachName'),assistant=picker('assistantName');
  assert.match(principal,/<option value="César Cabral"\s*>/);
  assert.match(principal,/<option value="custom" selected>/);
  assert.match(assistant,/<option value="José Umbría" selected>/);
  assert.doesNotMatch(principal,/Yunesky Maya|Gilbert Gómez/);
  assert.match(html,/name="coachName"[^>]*value="Coach anterior"/s);
  assert.doesNotMatch(renderTraining({career:advanceCalendarSeason(career,catalog.teams)},String),/coachNameChoice/);
});

test('B4.16 muestra el relevo de Águilas y conserva el dirigente de inicio en su contexto',()=>{
  const staff=referenceStaff('team_aguilas');
  const html=renderReferenceStaff('team_aguilas',String);
  assert.ok(html.includes(staff.managerChange.source));
  assert.match(html,/Francisco Cervelli<\/strong> · Dirigente nombrado el <time datetime="2026-11-19">/);
  assert.match(html,/Luis «Pipe» Urueta<\/dt><dd class="small">Dirigente al inicio de temporada/);
  assert.doesNotMatch(renderReferenceStaff('team_licey',String),/anuncio del relevo/);
  const career=useReferenceTrainingStaff(fresh('aguilas'));
  assert.equal(club(career).trainingStaff.coachName,'Yunesky Maya');
  assert.equal(club(career).trainingStaff.assistant.name,'Ricardo Nanita');
});
