import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {prepareCareerGame,playCareerGame} from '../js/league/career-games.js';
import {createMatch,applyMatchAction} from '../js/engine/match-engine.js';
import {careerPitchingStaff,changeCareerPitcher,openCareerBullpens} from '../js/league/career-bullpen.js';
import {careerPitchingWorkload,editPitchingWorkload,pitchingFatigue} from '../js/league/pitching-workload.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
import {validateState} from '../js/storage/validation.js';

const read=path=>JSON.parse(readFileSync(new URL('../data/'+path,import.meta.url)));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const review=new Map(read('revision_roster_b35.json').jugadores.map(r=>[r.id,r]));
const initial=createCareer({managerName:'Prueba de relevos',teamId:'licey',catalog,decisions});
const [first,second]=initial.universe.rosterCalendar;
const date=first.date;
const played=playCareerGame(initial,date,review);
const {match}=played.universe.games[0];
const box=buildBoxScore(match);

test('B6.2 guarda abridores y relevistas, con los lanzamientos atribuidos una sola vez',()=>{
  for(const side of ['away','home']){
    const lines=Object.values(box.pitching[side]);
    assert.ok(lines.length>1);
    assert.equal(lines[0].playerUid,match.teams[side].pitcherUid);
    assert.equal(lines.reduce((total,line)=>total+line.NP,0),match.pitchCounts[side]);
    assert.equal(new Set(lines.map(line=>line.playerUid)).size,lines.length);
  }
  const restored=JSON.parse(JSON.stringify(played));
  assert.equal(validateState(restored,{catalog,decisions}).ok,true);
  const event=restored.universe.games[0].match.events.find(e=>e.type==='PITCHER_CHANGED');
  assert.deepEqual(event.countAtChange,{balls:0,strikes:0});
  event.newPitcherUid=event.previousPitcherUid;
  assert.equal(validateState(restored,{catalog,decisions}).ok,false);
});

test('B6.2 usa los lanzamientos simulados para la carga de jornadas posteriores sin sumar registros manuales',()=>{
  const career=structuredClone(played);
  const uid=career.manager.currentTeamUid,team=career.teams[uid];
  const side=match.teams.home.teamUid===uid?'home':'away';
  const line=Object.values(box.pitching[side])[0];
  team.rosterPlan={weekly:{},daily:{},pitchingWorkload:{[date]:{[line.playerUid]:25}}};
  const workload=careerPitchingWorkload(career,team,second.date);
  assert.equal(workload[date][line.playerUid],line.NP);
  assert.ok(pitchingFatigue(workload,second.date,line.playerUid).arrival>0);
  assert.throws(()=>editPitchingWorkload(career,date,line.playerUid,25),/Box Score/);
  const nextTeam=Object.values(prepareCareerGame(career,second.date,review).clubs).find(t=>t.teamUid===uid);
  assert.ok(!nextTeam.pitchingStaff.some(p=>p.playerUid===line.playerUid));
});

test('B6.2 reserva abridores próximos y puede finalizar con un solo pitcher si el diario no tiene bullpen',()=>{
  const career=structuredClone(initial);
  const uid=career.manager.currentTeamUid,team=career.teams[uid];
  const preview=Object.values(prepareCareerGame(initial,date,review).clubs).find(t=>t.teamUid===uid);
  const [starter,reliever]=preview.pitchingStaff;
  const lineup=preview.lineup.map(({position,playerUid})=>({position,playerUid}));
  const starters=[...lineup.map(p=>p.playerUid),starter.playerUid];
  team.rosterPlan={weekly:{[first.week]:[...starters,reliever.playerUid]},daily:{[date]:[...starters,reliever.playerUid],[second.date]:[reliever.playerUid]},
    battingLineups:{[date]:lineup},startingPitchers:{[date]:starter.playerUid,[second.date]:reliever.playerUid}};
  assert.deepEqual(careerPitchingStaff(career,team,date,starter.playerUid).map(p=>p.playerUid),[starter.playerUid]);
  const result=playCareerGame(career,date,review).universe.games[0];
  const side=result.match.teams.home.teamUid===uid?'home':'away';
  assert.equal(Object.keys(buildBoxScore(result.match).pitching[side]).length,1);
});

test('B6.9.3 conserva la salida por carreras aun cuando el marcador se abre',()=>{
  const {clubs}=prepareCareerGame(initial,date,review);
  let state=applyMatchAction(createMatch({matchId:'lab-prueba-reaccion-b691',...clubs}),{type:'START_MATCH'});
  const bullpens=openCareerBullpens(state);
  const contact=outcome=>{state=applyMatchAction(state,{type:'RESOLVE_PLAY',outcome});};
  for(let i=0;i<3;i++)contact('HOME_RUN');
  assert.equal(changeCareerPitcher(state,bullpens),state);
  contact('HOME_RUN');
  assert.equal(state.score.away,4);
  assert.ok(state.pitchCounts.home<55);
  state=changeCareerPitcher(state,bullpens);
  assert.equal(state.activePitchers.home,clubs.home.pitchingStaff[1].playerUid);
  for(let i=0;i<2;i++)contact('HOME_RUN');
  assert.equal(changeCareerPitcher(state,bullpens),state);
  contact('HOME_RUN');
  state=changeCareerPitcher(state,bullpens);
  assert.equal(state.activePitchers.home,clubs.home.pitchingStaff[2].playerUid);
});

test('B6.9.2 el dirigente reacciona a tráfico y dos carreras en la quinta con el juego cerrado',()=>{
  const {clubs}=prepareCareerGame(initial,date,review);
  let state=applyMatchAction(createMatch({matchId:'lab-prueba-trafico-b692',...clubs}),{type:'START_MATCH'});
  const bullpens=openCareerBullpens(state);
  const contact=outcome=>{state=applyMatchAction(state,{type:'RESOLVE_PLAY',outcome});};
  for(let i=0;i<24;i++)contact('OUT');
  assert.equal(state.inning,5);
  contact('SINGLE');
  assert.equal(changeCareerPitcher(state,bullpens),state);
  contact('HOME_RUN');
  state=changeCareerPitcher(state,bullpens);
  assert.equal(state.score.away,2);
  assert.equal(state.activePitchers.home,clubs.home.pitchingStaff[1].playerUid);
});

test('B6.9.3 planifica relevos al entrar a la séptima y octava con el juego cerrado',()=>{
  const {clubs}=prepareCareerGame(initial,date,review);
  let state=applyMatchAction(createMatch({matchId:'lab-plan-relevos-b693',...clubs}),{type:'START_MATCH'});
  const bullpens=openCareerBullpens(state);
  const play=outcome=>{state=applyMatchAction(state,{type:'RESOLVE_PLAY',outcome});};
  const longAtBat=outcome=>{
    for(let i=0;i<3;i++)state=applyMatchAction(state,{type:'RESOLVE_PITCH',outcome:'BALL'});
    for(let i=0;i<2;i++)state=applyMatchAction(state,{type:'RESOLVE_PITCH',outcome:'FOUL'});
    play(outcome);
  };
  for(let inning=1;inning<=6;inning++){
    for(let i=0;i<3;i++)longAtBat('OUT');
    for(let i=0;i<3;i++)play('OUT');
  }
  assert.equal(state.inning,7);
  assert.equal(state.score.away,0);
  state=changeCareerPitcher(state,bullpens);
  const seventhPitcher=state.activePitchers.home;
  assert.notEqual(seventhPitcher,clubs.home.pitchingStaff[0].playerUid);
  assert.ok(clubs.home.pitchingStaff.some(p=>p.playerUid===seventhPitcher));
  longAtBat('SINGLE');
  for(let i=0;i<3;i++)longAtBat('OUT');
  for(let i=0;i<3;i++)play('OUT');
  assert.equal(state.inning,8);
  state=changeCareerPitcher(state,bullpens);
  const eighthPitcher=state.activePitchers.home;
  assert.notEqual(eighthPitcher,clubs.home.pitchingStaff[0].playerUid);
  assert.notEqual(eighthPitcher,seventhPitcher);
  assert.ok(clubs.home.pitchingStaff.some(p=>p.playerUid===eighthPitcher));
});

test('B6.12 prefiere descanso reciente aunque los lanzadores lleguen con fatiga cero',()=>{
  const uid=initial.manager.currentTeamUid;
  const team=initial.teams[uid];
  const preview=Object.values(prepareCareerGame(initial,second.date,review).clubs).find(club=>club.teamUid===uid);
  assert.ok(preview.pitchingStaff.length>=3);
  const roster=preview.pitchingStaff.map(pitcher=>pitcher.playerUid);
  const starter=roster[0];
  const teamWithPlan={...team,rosterPlan:{daily:{[second.date]:roster},startingPitchers:{}}};
  const before=careerPitchingStaff(initial,teamWithPlan,second.date,starter);
  const justPitched=before[1].playerUid;
  teamWithPlan.rosterPlan.pitchingWorkload={[date]:{[justPitched]:12}};
  const after=careerPitchingStaff(initial,teamWithPlan,second.date,starter);
  assert.equal(after.find(pitcher=>pitcher.playerUid===justPitched).arrival,0);
  assert.notEqual(after[1].playerUid,justPitched);
  assert.equal(after.length,before.length);
});
