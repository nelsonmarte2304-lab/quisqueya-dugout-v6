import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {advanceCalendarSeason,careerForCalendarSeason} from '../js/league/calendar-seasons.js';
import {checkGamePreparation} from '../js/league/game-preparation.js';
import {careerPitchingStamina,editPitchingWorkload,pitchingFatigue} from '../js/league/pitching-workload.js';
import {editDatedRoster} from '../js/league/roster-planning.js';
import {editTrainingDay} from '../js/league/training-plan.js';
import {renderPitchingScreen} from '../js/ui/pitching-screen.js';
import {validateState} from '../js/storage/validation.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const fresh=()=>createCareer({catalog,decisions,teamId:'licey',managerName:'Stamina de carrera'});
const club=career=>career.teams[career.manager.currentTeamUid];
const playerNamed=(career,name)=>Object.values(career.players).find(player=>player.name===name);
const cutoff='2026-10-23',outing='2026-10-24',followingGame='2026-10-25';
const train=career=>{
  for(const [date,intensity] of [['2026-10-20','high'],['2026-10-21','high'],['2026-10-22','high'],[cutoff,'light']]){
    career=editTrainingDay(career,date,{field:'activity',value:'conditioning'});
    career=editTrainingDay(career,date,{field:'intensity',value:intensity});
    career=editTrainingDay(career,date,{field:'completed',value:true});
  }
  return career;
};

test('B4.8 aplica la Stamina disponible antes de cada salida en carga, disponibilidad y previa',()=>{
  let career=train(fresh());
  const pitcher=playerNamed(career,'Albert Abreu'),{playerUid}=pitcher;
  const {rosterCalendar}=career.universe;
  for(const date of [cutoff,outing,followingGame]){
    for(const list of ['weekly','daily'])career=editDatedRoster(career,rosterCalendar,date,{list,playerUid,included:true});
  }
  assert.equal(careerPitchingStamina(career,pitcher,cutoff),60);
  assert.equal(careerPitchingStamina(career,pitcher,outing),61);
  career=editPitchingWorkload(career,cutoff,playerUid,100);
  career=editPitchingWorkload(career,outing,playerUid,100);
  const restored=JSON.parse(JSON.stringify(career));
  assert.ok(validateState(restored,{catalog,decisions}).ok);
  const workload=club(restored).rosterPlan.pitchingWorkload;
  const fatigue=date=>pitchingFatigue(workload,date,playerUid,day=>careerPitchingStamina(restored,pitcher,day));
  assert.equal(fatigue(cutoff).after,110);
  assert.equal(fatigue(outing).arrival,85);
  assert.equal(fatigue(outing).after,194);
  const html=renderPitchingScreen({career:restored,rosterDate:outing,section:'carga'},String);
  assert.match(html,/61 · carrera \(\+1\)/);
  assert.match(html,/Carga alta · 85 pts/);
  assert.match(html,/>194 pts</);

  const singleOuting=editPitchingWorkload(editPitchingWorkload(restored,cutoff,playerUid,null),outing,playerUid,59);
  const round=rosterCalendar.find(item=>item.date===followingGame);
  const bullpenWarning=state=>checkGamePreparation(club(state),state.players,round,undefined,state)
    .warnings.some(issue=>issue.code==='BULLPEN_UNAVAILABLE');
  assert.equal(bullpenWarning(singleOuting),false);
  const reopened=editTrainingDay(singleOuting,cutoff,{field:'completed',value:false});
  assert.equal(bullpenWarning(reopened),true);
  assert.equal(pitcher.legacyRatings.staminaRating,60);
});

test('B4.8 respeta la protección, la Stamina faltante y la temporada consultada',()=>{
  const career=train(fresh());
  const pitcher=playerNamed(career,'Albert Abreu');
  assert.equal(careerPitchingStamina(career,playerNamed(career,'Koh Nakagawa'),outing),null);
  const guarded={...career,approvedDecisionSnapshot:{...career.approvedDecisionSnapshot,[pitcher.name]:{protected:true}}};
  assert.equal(careerPitchingStamina(guarded,pitcher,outing),60);
  const next=advanceCalendarSeason(career,catalog.teams);
  assert.equal(careerPitchingStamina(next,pitcher,next.universe.rosterCalendar[0].date),61);
  const archived=careerForCalendarSeason(next,career.universe.seasonLabel);
  assert.equal(careerPitchingStamina(archived,pitcher,cutoff),60);
  assert.equal(careerPitchingStamina(archived,pitcher,outing),61);
});
