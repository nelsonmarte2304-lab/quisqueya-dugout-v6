import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {editInjuryPeriod} from '../js/league/injuries.js';
import {editTrainingDay,editTrainingFocus,trainingOverloadRisk} from '../js/league/training-plan.js';
import {renderTraining} from '../js/ui/training-screen.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const playerUid=catalog.players.find(player=>player.name==='Albert Abreu').playerUid;

test('B4.12 clasifica el riesgo por la fatiga proyectada y lo limita a sesiones aplicables',()=>{
  const high={activity:'pitching',intensity:'high',practiceBonus:1};
  for(const [before,level] of [[0,'low'],[1,'low'],[2,'elevated'],[4,'elevated'],[5,'high']]){
    assert.deepEqual(trainingOverloadRisk(high,before,'P'),{level,projectedFatigue:before+3});
  }
  assert.equal(trainingOverloadRisk(high,6,'P',false),null);
  assert.equal(trainingOverloadRisk(high,6,'CF'),null);
  assert.equal(trainingOverloadRisk(high,6),null);
  assert.equal(trainingOverloadRisk({activity:'rest',intensity:null},6,'P'),null);
  assert.equal(trainingOverloadRisk(undefined,6,'P'),null);
});

test('B4.12 muestra el riesgo de un plan pendiente y lo actualiza con la intensidad, el descanso y las bajas',()=>{
  let career=createCareer({catalog,decisions,teamId:'licey',managerName:'Prueba de sobrecarga'});
  career=editTrainingFocus(career,'pitching');
  const pending='2026-10-23';
  for(const date of ['2026-10-20','2026-10-21',pending]){
    career=editTrainingDay(career,date,{field:'activity',value:'pitching'});
    career=editTrainingDay(career,date,{field:'intensity',value:'high'});
    if(date!==pending)career=editTrainingDay(career,date,{field:'completed',value:true});
  }
  const render=()=>renderTraining({career,playerUid},String);
  const row=()=>render().match(new RegExp('data-training-card="'+pending+'"[\\s\\S]*?<\\/article>'))?.[0];
  assert.match(row(),/Alto · 9 pts/);
  assert.match(row(),/6 → 6 pts/);
  assert.match(render(),/Carga realizada<\/span><strong>6 pts<\/strong><small>Carga pendiente 3 pts/);
  assert.doesNotMatch(renderTraining({career},String),/Riesgo de sobrecarga/);
  career=editTrainingDay(career,pending,{field:'intensity',value:'light'});
  assert.match(row(),/Elevado · 7 pts/);
  career=editTrainingDay(career,'2026-10-22',{field:'activity',value:'rest'});
  career=editTrainingDay(career,'2026-10-22',{field:'completed',value:true});
  assert.match(row(),/Elevado · 5 pts/);
  career=editInjuryPeriod(career,playerUid,pending,'2026-10-24');
  assert.match(row(),/De baja/);
  assert.match(row(),/<span>Riesgo<\/span><strong class="">—<\/strong>/);
});
