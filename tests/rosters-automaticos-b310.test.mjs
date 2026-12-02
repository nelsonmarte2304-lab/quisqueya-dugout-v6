import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {buildDatedSchedule} from '../js/league/regular-schedule.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {editDatedRoster,rosterForRound} from '../js/league/roster-planning.js';
import {rosterReferenceCounts} from '../js/league/rosters.js';
import {editStartingPitcher} from '../js/league/starting-rotation.js';
import {editPitchingWorkload} from '../js/league/pitching-workload.js';
import {validateState} from '../js/storage/validation.js';
import {renderRosters} from '../js/ui/roster-screen.js';
import {renderPitchingScreen} from '../js/ui/pitching-screen.js';

const read=path=>JSON.parse(readFileSync(new URL('../data/'+path,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const reviewByUid=new Map(read('revision_roster_b35.json').jugadores.map(review=>[review.id,review]));
const calendar=buildDatedSchedule(catalog.teams);
const [first,second,third]=calendar;
const fresh=(teamId='licey')=>createCareer({catalog,decisions,teamId,managerName:'Prueba automática'});
const team=career=>career.teams[career.manager.currentTeamUid];
const edit=(career,round,list,playerUid)=>editDatedRoster(career,calendar,round.date,{list,playerUid,included:true});
const place=(career,round,uid)=>edit(edit(career,round,'weekly',uid),round,'daily',uid);
const complete=(career,date='')=>completeCareerRosters(career,{schedule:calendar,date,reviewByUid});

test('B3.10 completa propuestas de las seis franquicias y respeta cupos y posición',()=>{
  for(const {id} of catalog.teams){
    const base=fresh(id);
    const {career,weeklyCount,dailyCount}=complete(base);
    const {weeklyRosterUids:weekly,dailyRosterUids:daily}=team(career);
    assert.equal(weeklyCount,50,id);
    assert.equal(dailyCount,28,id);
    assert.ok(weekly.every(uid=>team(base).candidatePlayerUids.includes(uid)),id);
    assert.ok(daily.every(uid=>weekly.includes(uid)),id);
    assert.ok(rosterReferenceCounts(weekly,career.players,reviewByUid).imports<=10,id);
    assert.ok(rosterReferenceCounts(daily,career.players,reviewByUid).imports<=8,id);
    assert.ok(daily.some(uid=>career.players[uid].listedPosition==='C'),id);
    assert.ok(daily.filter(uid=>career.players[uid].listedPosition==='P').length>=10,id);
    assert.equal(complete(career).career,career,id);
    assert.ok(validateState(career,{catalog,decisions}).ok,id);
  }
});

test('B3.10 conserva selecciones y abridores, limita la carga alta y mantiene los cambios en la fecha elegida',()=>{
  const base=fresh();
  const [a,b,c]=team(base).candidatePlayerUids.filter(uid=>base.players[uid].listedPosition==='P');
  let career=place(place(place(place(base,first,a),first,b),second,b),third,c);
  career=editStartingPitcher(editStartingPitcher(career,first.date,b),second.date,b);
  career=editPitchingWorkload(editPitchingWorkload(career,first.date,a,120),first.date,b,120);
  const result=complete(career,second.date).career;
  const club=team(result);
  const roster=rosterForRound(club,second);
  assert.equal(roster.dailyRosterUids.length,28);
  assert.ok(roster.dailyRosterUids.includes(b));
  assert.ok(!roster.dailyRosterUids.includes(a));
  assert.deepEqual(club.rosterPlan.daily[first.date],[a,b]);
  assert.deepEqual(club.rosterPlan.daily[third.date],[c]);
  assert.deepEqual(club.rosterPlan.startingPitchers,team(career).rosterPlan.startingPitchers);
  assert.deepEqual(club.rosterPlan.pitchingWorkload,team(career).rosterPlan.pitchingWorkload);
  assert.ok(validateState(JSON.parse(JSON.stringify(result)),{catalog,decisions}).ok);
  const pitchHtml=renderPitchingScreen({career:result,rosterDate:second.date,section:'carga'},String);
  assert.match(pitchHtml,/Abridor · Descanso corto · Uso limitado/);
  assert.match(pitchHtml,/Bullpen · disponible/);
  const outside=pitchHtml.split('<tr>').find(row=>row.includes('<th scope="row">'+career.players[a].name+'</th>'));
  assert.ok(outside.includes('Fuera del roster diario'));
});

test('B3.10 avisa si conservar la selección manual dejaría un roster sobre el cupo',()=>{
  const base=fresh();
  const imports=team(base).candidatePlayerUids.filter(uid=>reviewByUid.get(uid)?.condicionLidom==='Importado');
  const career=imports.reduce((state,uid)=>edit(state,first,'weekly',uid),base);
  assert.ok(imports.length>10);
  assert.throws(()=>complete(career,first.date),/Ajusta el cupo/);
  assert.deepEqual(team(career).rosterPlan.weekly[first.week],imports);
});
