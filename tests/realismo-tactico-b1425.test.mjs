import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {validateState} from '../js/storage/validation.js';
import {
  effectiveBattingSide,
  playerHandedness,
  playerSecondaryPositions,
  platoonAdjustment,
  positionFamiliarity
} from '../js/league/player-bt-positions.js';
import {buildDatedSchedule} from '../js/league/regular-schedule.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {editBattingLineup} from '../js/league/batting-lineups.js';
import {outOfPositionPenalty} from '../js/engine/career-fielding.js';
import {applyMatchAction} from '../js/engine/match-engine.js';
import {createCareerGameSession,prepareCareerGame} from '../js/league/career-games.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
import {careerSeasonStats} from '../js/league/career-season-stats.js';
import {renderPlayerProfile} from '../js/ui/player-profile-screen.js';
import {renderBattingLineup} from '../js/ui/batting-lineup-screen.js';
import {renderMarketResults} from '../js/ui/market-screen.js';
import {renderCareerLive} from '../js/ui/career-live-screen.js';
import {narrateSpecialRunnerEvent} from '../js/ui/play-by-play-narrations.js';
import {buildRadarAnimationScript,captureRadarSnapshot,evaluateRadarFrame} from '../js/ui/career-live-radar.js';

const read=path=>JSON.parse(readFileSync(new URL('../data/'+path,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json');
const decisions=read('approved/decisiones_protegidas.json');
const reviewByUid=new Map(read('revision_roster_b35.json').jugadores.map(r=>[r.id,r]));
const career=createCareer({managerName:'Realismo',teamId:'licey',catalog,decisions});

test('Todos los jugadores del catálogo poseen B/L válido y los utilities reflejan sus posiciones secundarias',()=>{
  for(const p of catalog.players){
    assert.ok(['D','Z','A'].includes(p.bateo),`${p.name} bateo inválido: ${p.bateo}`);
    assert.ok(['D','Z'].includes(p.lanzamiento),`${p.name} lanzamiento inválido: ${p.lanzamiento}`);
    assert.ok(Array.isArray(p.posicionesSecundarias));
  }
  const brujan=catalog.players.find(p=>p.name==='Vidal Bruján');
  assert.equal(brujan.bateo,'A');
  assert.equal(brujan.lanzamiento,'D');
  for(const pos of ['2B','3B','LF','CF','RF'])assert.ok(playerSecondaryPositions(brujan).includes(pos));
  const bonifacio=catalog.players.find(p=>p.name==='Emilio Bonifácio');
  assert.equal(bonifacio.bateo,'A');
  assert.ok(playerSecondaryPositions(bonifacio).includes('2B'));
  assert.ok(playerSecondaryPositions(bonifacio).includes('CF'));
  assert.equal(positionFamiliarity(brujan,'2B').tier,'SECONDARY');
  assert.equal(positionFamiliarity(brujan,'C').tier,'OUT_OF_POSITION');
  assert.equal(positionFamiliarity(brujan,'C').severity,'CRITICAL');
});

test('El duelo platoon resuelve ambidiestros automáticamente y da ventaja ante mano contraria o Z vs Z',()=>{
  assert.equal(effectiveBattingSide('A','D'),'Z');
  assert.equal(effectiveBattingSide('A','Z'),'D');
  const swVsR=platoonAdjustment({bateo:'A',lanzamiento:'D'},{bateo:'D',lanzamiento:'D'});
  assert.equal(swVsR.advantage,'BATTER');
  assert.equal(swVsR.effectiveBatSide,'Z');
  assert.ok(swVsR.whiffShift<0&&swVsR.exitVeloShift>0);
  const lVsL=platoonAdjustment({bateo:'Z',lanzamiento:'Z'},{bateo:'Z',lanzamiento:'Z'});
  assert.equal(lVsL.advantage,'PITCHER');
  assert.ok(lVsL.whiffShift>0&&lVsL.exitVeloShift<0);
});

test('Libertad de posiciones permite receptor improvisado con alerta y penalización defensiva severa',()=>{
  const schedule=buildDatedSchedule(catalog.teams);
  const date=schedule[0].date;
  const rostered=completeCareerRosters(career,{schedule,date,reviewByUid}).career;
  const teamUid=rostered.manager.currentTeamUid;
  const daily=rostered.teams[teamUid].rosterPlan.daily[date];
  const ofPlayer=daily.map(uid=>rostered.players[uid]).find(p=>p.listedPosition==='OF');
  const edited=editBattingLineup(rostered,date,{type:'assign',position:'C',playerUid:ofPlayer.playerUid});
  const html=renderBattingLineup(edited.teams[teamUid],edited.teams[teamUid].candidatePlayerUids.map(u=>edited.players[u]),date,false,String,edited);
  assert.match(html,/Advertencia: .* está jugando fuera de posición como Receptor/);
  const pen=outOfPositionPenalty(ofPlayer,'C');
  assert.ok(pen.pbMultiplier>=5);
  assert.ok(pen.errorShift>=0.05);
  assert.ok(pen.rangeShift<=-0.08);
});

test('Sustitución en juego permite asignar fuera de posición y muestra alerta en Play by Play',()=>{
  const date=career.universe.rosterCalendar[0].date;
  const session=createCareerGameSession(career,prepareCareerGame(career,date,reviewByUid));
  session.advance('pitch',{manageOwnBullpen:false,manageOwnSteals:false});
  session.advance('half',{manageOwnBullpen:false,manageOwnSteals:false});
  const defSub=session.decisions.substitutions.find(s=>s.kind==='DEFENSE'&&s.player.position==='C');
  assert.ok(defSub);
  const oopChoice=defSub.choices.find(c=>c.outOfPosition);
  assert.ok(oopChoice,'Debe permitir elegir un jugador fuera de posición como receptor de emergencia');
  session.decide('substitution',{kind:'DEFENSE',base:null,role:'C',playerUid:oopChoice.playerUid});
  const liveHtml=renderCareerLive({
    fixture:prepareCareerGame(career,date,reviewByUid).fixture,
    session,
    teamUid:career.manager.currentTeamUid,
    choices:{pitchType:'AUTO',target:'EDGE',approach:'NORMAL'}
  },String);
  assert.match(liveHtml,/B\/L/);
  assert.match(liveHtml,/Advertencia: .* está jugando fuera de posición como Receptor/);
});

test('WP y PB se registran en Box Score, estadísticas de temporada, narración y radar 2D sin ER en PB',()=>{
  const date=career.universe.rosterCalendar[0].date;
  const prepared=prepareCareerGame(career,date,reviewByUid);
  const session=createCareerGameSession(career,prepared);
  session.advance('pitch',{manageOwnBullpen:false,manageOwnSteals:false});
  const s=structuredClone(session.state);
  const batting=s.half==='TOP'?'away':'home';
  const fielding=batting==='away'?'home':'away';
  const r3=s.teams[batting].lineup[2];
  const r1=s.teams[batting].lineup[3];
  const pitcherUid=s.activePitchers[fielding];
  const catcher=s.teams[fielding].lineup.find(p=>p.position==='C');
  s.bases={
    first:{playerUid:r1.playerUid,responsiblePitcherUid:pitcherUid,automatic:false},
    second:null,
    third:{playerUid:r3.playerUid,responsiblePitcherUid:pitcherUid,automatic:false}
  };
  const beforeSnap=captureRadarSnapshot(s,uid=>uid);
  s.events.push({
    eventId:`${s.matchId}:${s.nextSequence}`,sequence:s.nextSequence++,type:'CAREER_RUNNER_ADVANCE',
    inning:s.inning,half:s.half,outcome:'ADVANCE_ON_PASSED_BALL',pitcherUid,catcherUid:catcher.playerUid,
    catcherOutOfPosition:true,
    moved:[{runnerUid:r3.playerUid,from:'third',to:'home'}],
    held:[{runnerUid:r1.playerUid,base:'first'}],
    scripted:false,pitchCounted:true
  });
  s.score[batting]++;
  s.innings[batting][s.inning-1]++;
  s.bases.third=null;
  s.events.push({
    eventId:`${s.matchId}:${s.nextSequence}`,sequence:s.nextSequence++,type:'RUN_SCORED',
    inning:s.inning,half:s.half,runnerUid:r3.playerUid,automaticRunner:false,
    responsiblePitcherUid:pitcherUid,rbiBatterUid:null,scoringReason:'ADVANCE_ON_PASSED_BALL',
    earnedRunOrigin:'PASSED_BALL'
  });

  const box=buildBoxScore(s);
  assert.equal(box.fielding[fielding].PB,1);
  assert.equal(box.batting[fielding][catcher.playerUid].PB,1);
  assert.equal(box.pitching[fielding][pitcherUid].ER,0);
  assert.equal(box.pitching[fielding][pitcherUid].unresolvedER,0);

  const nameFn=uid=>s.teams[batting].lineup.find(p=>p.playerUid===uid)?.name??s.teams[fielding].lineup.find(p=>p.playerUid===uid)?.name??uid;
  const nar=narrateSpecialRunnerEvent(s.events.find(e=>e.type==='CAREER_RUNNER_ADVANCE'),nameFn,{match:s});
  assert.match(nar,/fuera de posición/);
  assert.match(nar,/anota desde tercera/);
  assert.match(nar,/se queda en base/);

  // Radar 2D animation for partial WP/PB (moved + held)
  const script=buildRadarAnimationScript(beforeSnap,s,nameFn);
  assert.equal(script.kind,'WILD_PITCH');
  assert.ok(script.fielderMoves.C,'El receptor debe moverse al backstop');
  const frame=evaluateRadarFrame(script,0.65);
  assert.ok(frame.runners.some(r=>r.playerUid===r3.playerUid&&r.scored));
  assert.ok(frame.runners.some(r=>r.playerUid===r1.playerUid&&r.retreatToStart));

  // Career season stats aggregation for PB & WP
  const finished={...s,status:'FINISHED',winner:batting};
  const withGame={...career,universe:{...career.universe,games:[{date,season:career.universe.seasonLabel,match:finished}]}};
  const stats=careerSeasonStats(withGame);
  const cRow=stats.batting.find(r=>r.playerUid===catcher.playerUid);
  assert.equal(cRow.PB,1);
});

test('Las fichas, mercado y compatibilidad con guardados anteriores funcionan correctamente',()=>{
  const p=catalog.players[0];
  const profHtml=renderPlayerProfile({player:p,sourceTeam:'Tigres del Licey',logos:{}},String);
  assert.match(profHtml,/B\/L \(Batea \/ Lanza\)/);
  const mktHtml=renderMarketResults(career,{query:'',teamUid:'',position:''},String,false,{});
  assert.match(mktHtml,/B\/L:/);

  const legacySave=structuredClone(career);
  legacySave.source.catalogSha256='334d3bdca2e4fee5ec3e2fda51d1a19aaea7360809aca8357ec6923692d41a4f';
  assert.equal(validateState(legacySave,{catalog,decisions}).ok,true);
});
