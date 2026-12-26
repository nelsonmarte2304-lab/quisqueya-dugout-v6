import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {battingLineupForDate,editBattingLineup} from '../js/league/batting-lineups.js';
import {careerProgressionForPlayer} from '../js/league/career-progression.js';
import {editInjuryPeriod} from '../js/league/injuries.js';
import {editDatedRoster} from '../js/league/roster-planning.js';
import {editTrainingDay,editTrainingFocus} from '../js/league/training-plan.js';
import {validateState} from '../js/storage/validation.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const fresh=teamId=>createCareer({catalog,decisions,teamId,managerName:'Prueba de alineación por atributos'});
const club=career=>career.teams[career.manager.currentTeamUid];
const uid=name=>catalog.players.find(player=>player.name===name).playerUid;
const lineup=(career,date)=>Object.fromEntries(battingLineupForDate(club(career),date).map(slot=>[slot.position,slot.playerUid]));
const ranked=(career,date)=>editBattingLineup(career,date,{type:'fill',useCareerRatings:true});
const include=(career,date,playerUid)=>['weekly','daily'].reduce((updated,list)=>
  editDatedRoster(updated,[],date,{list,playerUid,included:true}),career);

test('B4.17 completa solo puestos libres, prioriza atributos disponibles y excluye lesionados',()=>{
  const first='2026-10-20';
  const bryan=uid('Bryan Lavastida'),francisco=uid('Francisco Mejía'),maxwell=uid('Maxwell Romero Jr.');
  const career=[bryan,francisco,maxwell].reduce((state,playerUid)=>include(state,first,playerUid),fresh('licey'));
  assert.equal(lineup(editBattingLineup(career,first,{type:'fill'}),first).C,francisco);
  assert.equal(lineup(ranked(career,first),first).C,francisco);
  const manual=editBattingLineup(career,first,{type:'assign',position:'C',playerUid:bryan});
  const filled=ranked(manual,first);
  assert.equal(lineup(filled,first).C,bryan);
  assert.equal(lineup(filled,first).DH,francisco);
  assert.deepEqual(battingLineupForDate(club(filled),first).map(slot=>slot.position),
    battingLineupForDate(club(manual),first).map(slot=>slot.position));
  assert.ok(validateState(JSON.parse(JSON.stringify(filled)),{catalog,decisions}).ok);
  const injured=editInjuryPeriod(career,francisco,first,'2026-10-21');
  assert.ok(!Object.values(lineup(ranked(injured,first),first)).includes(francisco));
});

test('B4.17 usa el Fildeo de carrera con la fecha de corte de cada jornada',()=>{
  const lake=uid('Junior Lake'),brito=uid('Sócrates Brito');
  const first='2026-10-20',before='2026-10-24',after='2026-10-25';
  let career=editTrainingFocus(fresh('escogido'),'fielding');
  career=editInjuryPeriod(career,brito,first,before);
  for(const date of [20,21,22,23,24].map(day=>'2026-10-'+day)){
    career=editTrainingDay(career,date,{field:'activity',value:'fielding'});
    career=editTrainingDay(career,date,{field:'intensity',value:'high'});
    career=editTrainingDay(career,date,{field:'completed',value:true});
  }
  for(const date of [before,after])for(const playerUid of [lake,brito])career=include(career,date,playerUid);
  assert.equal(lineup(ranked(career,before),before).LF,brito);
  assert.equal(lineup(ranked(career,after),after).LF,brito);
  const lakeFielding=(c,d)=>careerProgressionForPlayer(c,c.players[lake],undefined,d).find(r=>r.activity==='fielding').value;
  assert.equal(lakeFielding(career,before),84);
  assert.equal(lakeFielding(career,after),85);
  const reopened=editTrainingDay(career,before,{field:'completed',value:false});
  assert.equal(lakeFielding(reopened,after),84);
  assert.equal(career.players[lake].legacyRatings.fielding,83);
});
