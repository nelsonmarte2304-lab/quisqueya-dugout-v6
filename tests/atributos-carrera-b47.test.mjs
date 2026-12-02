import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {advanceCalendarSeason,careerForCalendarSeason} from '../js/league/calendar-seasons.js';
import {careerProgressionForPlayer} from '../js/league/career-progression.js';
import {editTrainingDay} from '../js/league/training-plan.js';
import {renderCareerProgression} from '../js/ui/career-progression-screen.js';
import {validateState} from '../js/storage/validation.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const fresh=()=>createCareer({catalog,decisions,teamId:'licey',managerName:'Prueba de atributos'});
const byName=(career,name)=>Object.values(career.players).find(player=>player.name===name);
const train=(career,date,activity='pitching',intensity='high')=>{
  let next=editTrainingDay(career,date,{field:'activity',value:activity});
  next=editTrainingDay(next,date,{field:'intensity',value:intensity});
  return editTrainingDay(next,date,{field:'completed',value:true});
};
const rating=(career,player,area='pitching',week)=>careerProgressionForPlayer(career,player,week).find(row=>row.activity===area);

test('B4.7 aplica +1 al atributo de carrera al llegar a 10 puntos sin editar el historial ni la base',()=>{
  const original=fresh();
  const albert=byName(original,'Albert Abreu');
  let career=['2026-10-20','2026-10-21','2026-10-22'].reduce((state,date)=>train(state,date),original);
  assert.deepEqual(rating(career,albert),{activity:'pitching',label:'Control',practice:9,base:77,gain:0,value:77,isProtected:false});
  career=train(career,'2026-10-27','pitching','light');
  assert.equal(rating(career,albert).value,78);
  assert.equal(rating(career,albert,'pitching','2026-10-19').value,77);
  assert.equal(rating(career,albert,'conditioning').value,60);
  const missing=rating(career,byName(career,'Koh Nakagawa'));
  assert.equal(missing.practice,10);
  assert.equal(missing.value,null);
  const atCeiling={...albert,legacyRatings:{...albert.legacyRatings,controlRating:99}};
  assert.equal(rating(career,atCeiling).value,99);
  const guarded={...career,approvedDecisionSnapshot:{...career.approvedDecisionSnapshot,[albert.name]:{protected:true}}};
  assert.equal(rating(guarded,albert).gain,0);
  const reopened=editTrainingDay(career,'2026-10-27',{field:'completed',value:false});
  assert.equal(rating(reopened,albert).value,77);
  assert.deepEqual(career.players,original.players);
  assert.equal(career.teams.team_licey.rosterPlan,undefined);
});

test('B4.7 acumula práctica de temporadas pasadas y la consulta archivada excluye temporadas futuras',()=>{
  let career=fresh();
  for(const date of ['2026-10-20','2026-10-21','2026-10-22'])career=train(career,date,'batting','high');
  const next=advanceCalendarSeason(career,catalog.teams);
  const saved=JSON.parse(JSON.stringify(train(next,next.universe.rosterCalendar[0].date,'batting','light')));
  assert.ok(validateState(saved,{catalog,decisions}).ok);
  const leyba=byName(saved,'Domingo Leyba');
  assert.equal(rating(saved,leyba,'batting').value,82);
  const archived=careerForCalendarSeason(saved,'2026–27');
  assert.equal(rating(archived,leyba,'batting').value,81);
  assert.equal(rating(archived,leyba,'batting').practice,9);
  assert.match(renderCareerProgression(saved,leyba,String),/Bateo · 10 pts<\/td>\s*<td>81<\/td>\s*<td>\+1<\/td>\s*<td>82<\/td>/);
});
