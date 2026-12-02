import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {careerFixture,createCareerGameSession,prepareCareerGame,recordCareerGame} from '../js/league/career-games.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {autoFillUnifiedLineup} from '../js/league/lineup-manager.js';
import {classifyWarmupTemperature,warmupPitchModifier} from '../js/league/live-bullpen-warmup.js';
import {simulateDemoPitch} from '../js/engine/pitch-model.js';
import {outOfPositionPenalty} from '../js/engine/career-fielding.js';
import {validateState} from '../js/storage/validation.js';
import {renderCareerLive} from '../js/ui/career-live-screen.js';
import {renderLiveField} from '../js/ui/career-live-field.js';
import {buildSettledRadarState} from '../js/ui/career-live-radar.js';
import {renderLiveBoxScore} from '../js/ui/career-game-screen.js';

const read=f=>JSON.parse(readFileSync(new URL('../data/'+f,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json');
const decisions=read('approved/decisiones_protegidas.json');
const review=new Map(read('revision_roster_b35.json').jugadores.map(r=>[r.id,r]));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function setupSession(){
  let career=withDefaultLeagueContracts(createCareer({managerName:'Dirigente Táctico',teamId:'licey',catalog,decisions}));
  const date=career.universe.rosterCalendar.find(d=>d.games.some(g=>g.homeTeamUid==='team_licey'||g.awayTeamUid==='team_licey')).date;
  career=completeCareerRosters(career,{date,reviewByUid:review}).career;
  career=autoFillUnifiedLineup(career,date);
  const prepared=prepareCareerGame(career,date,review);
  const session=createCareerGameSession(career,prepared);
  return {career,date,prepared,session};
}

function advanceToOwnFielding(session){
  const manual={manageOwnBullpen:false,manageOwnSteals:false};
  session.advance('pitch',manual);
  const teamUid=session.state.teams.home.teamUid==='team_licey'?'team_licey':'team_licey';
  for(let i=0;i<24;i++){
    const fielding=session.state.half==='TOP'?'home':'away';
    if(session.state.teams[fielding].teamUid===teamUid)break;
    session.advance('half',manual);
  }
  return manual;
}

test('B14.45-1: Calentamiento de bullpen penaliza al entrar Frío, bonifica al entrar Caliente y drena stamina si se sobrecalienta',()=>{
  const coldMod=warmupPitchModifier('COLD');
  const hotMod=warmupPitchModifier('HOT');
  assert.ok(coldMod.zoneShift<0&&coldMod.whiffShift<0&&coldMod.velocityShiftMph<0);
  assert.ok(hotMod.zoneShift>0&&hotMod.whiffShift>0&&hotMod.velocityShiftMph>0);

  const basePitch=simulateDemoPitch({rngState:123456,count:{balls:0,strikes:0},pitchingSide:'home',battingSide:'away'});
  const coldPitch=simulateDemoPitch({rngState:123456,count:{balls:0,strikes:0},pitchingSide:'home',battingSide:'away',warmupEffect:coldMod});
  const hotPitch=simulateDemoPitch({rngState:123456,count:{balls:0,strikes:0},pitchingSide:'home',battingSide:'away',warmupEffect:hotMod});

  assert.ok(coldPitch.pitch.velocityMph<basePitch.pitch.velocityMph);
  assert.ok(coldPitch.pitch.locationProbability<basePitch.pitch.locationProbability);
  assert.ok(coldPitch.pitch.whiffGivenSwing<basePitch.pitch.whiffGivenSwing);
  assert.ok(hotPitch.pitch.velocityMph>basePitch.pitch.velocityMph);
  assert.ok(hotPitch.pitch.locationProbability>basePitch.pitch.locationProbability);
  assert.ok(hotPitch.pitch.whiffGivenSwing>basePitch.pitch.whiffGivenSwing);

  // Probar sobrecalentamiento real en sesión de juego (>100% / >1.5 entradas)
  const {session}=setupSession();
  const manual=advanceToOwnFielding(session);
  const relievers=session.decisions.allRelievers;
  assert.ok(relievers.length>=2);
  const rp=relievers[0];
  const baseArrival=rp.arrival;
  const baseStamina=rp.stamina;

  session.decide('bullpen-warmup',rp.playerUid);
  // Avanzar varias medias entradas hasta superar 100% y 1.5 entradas calentando
  for(let i=0;i<4;i++){
    session.advance('half',manual);
  }
  const snap=session.bullpenWarmup.byUid[rp.playerUid];
  assert.equal(classifyWarmupTemperature(snap.temperature).status,'OVERHEATED');
  assert.ok(snap.staminaPenalty>0,'Dejarlo demasiado tiempo calentando debe acumular penalización de stamina');

  // Asegurar que estamos a la defensa para traerlo al montículo
  for(let i=0;i<6;i++){
    const fielding=session.state.half==='TOP'?'home':'away';
    if(session.state.teams[fielding].teamUid==='team_licey'&&session.decisions.relievers.some(r=>r.playerUid===rp.playerUid))break;
    session.advance('half',manual);
  }
  session.decide('relief',rp.playerUid);
  assert.ok(session.pitcherCondition.arrival>baseArrival,'La carga de llegada debe aumentar por sobrecalentamiento');
  if(Number.isFinite(baseStamina)){
    assert.ok(session.pitcherCondition.stamina<baseStamina,'La stamina efectiva debe reducirse por sobrecalentamiento');
  }
});

test('B14.45-2: Máximo 2 plazas simultáneas en bullpen y reflejo inmediato en PlayCast 2D del estadio',()=>{
  const {career,prepared,session}=setupSession();
  advanceToOwnFielding(session);
  const relievers=session.decisions.allRelievers;
  assert.ok(relievers.length>=3,'Se requieren al menos 3 relevistas disponibles');

  session.decide('bullpen-warmup',relievers[0].playerUid);
  session.decide('bullpen-warmup',relievers[1].playerUid);
  assert.equal(session.bullpenWarmup.activeEntries.length,2);
  assert.throws(()=>session.decide('bullpen-warmup',relievers[2].playerUid),/Máximo 2 lanzadores/);

  const settled=buildSettledRadarState(session.state,uid=>career.players[uid]?.name??uid,{
    bullpenWarmup:session.bullpenWarmup,
    stadiumId:'quisqueya'
  });
  assert.equal(settled.bullpenMounds.length,2);
  assert.equal(settled.bullpenMounds[0].pitcher.playerUid,relievers[0].playerUid);
  assert.equal(settled.bullpenMounds[1].pitcher.playerUid,relievers[1].playerUid);

  const fieldHtml=renderLiveField(session.state,'home',session.state.teams.away.lineup[0],uid=>career.players[uid]?.name??uid,esc,{
    bullpenWarmup:session.bullpenWarmup,
    stadiumId:'quisqueya'
  });
  assert.match(fieldHtml,/data-bullpen-slot="1"/);
  assert.match(fieldHtml,/data-bullpen-slot="2"/);
  assert.equal((fieldHtml.match(/data-position=/g)??[]).length,9);

  // Sentar uno libera la plaza para un tercero
  session.decide('bullpen-sit',relievers[0].playerUid);
  session.decide('bullpen-warmup',relievers[2].playerUid);
  assert.equal(session.bullpenWarmup.slots[0].playerUid,relievers[2].playerUid);

  const liveHtml=renderCareerLive({
    fixture:prepared.fixture,session,teamUid:'team_licey',career,
    choices:{pitchType:'AUTO',target:'EDGE',approach:'NORMAL'},tacticalTab:'bullpen'
  },esc);
  assert.equal((liveHtml.match(/data-position=/g)??[]).length,9);
  assert.match(liveHtml,/Bullpen & Calentamiento/);
});

test('B14.45-3: Coach de pitcheo tiene máximo 1 visita por partido y regla de 3 bateadores bloquea relevo anticipado',()=>{
  const {career,prepared,session}=setupSession();
  const manual=advanceToOwnFielding(session);
  session.advance('pitch',manual);

  // Completar el turno si el conteo quedó iniciado para quedar en 0-0
  while(session.state.count.balls>0||session.state.count.strikes>0){
    session.advance('play',manual);
  }
  for(let i=0;i<6;i++){
    const fielding=session.state.half==='TOP'?'home':'away';
    if(session.state.teams[fielding].teamUid==='team_licey'&&session.decisions.visit)break;
    session.advance('pitch',manual);
    while(session.state.count.balls>0||session.state.count.strikes>0)session.advance('play',manual);
  }

  assert.equal(session.decisions.moundVisitStatus.remaining,1);
  assert.equal(session.decisions.visit,true);
  session.decide('visit');

  assert.equal(session.decisions.moundVisitStatus.remaining,0);
  assert.equal(session.decisions.moundVisitStatus.mustChangePitcher,true);
  assert.equal(session.decisions.visit,false);
  assert.throws(()=>session.decide('visit'),/una vez por lanzador/);

  const htmlAfterVisit=renderCareerLive({
    fixture:prepared.fixture,session,teamUid:'team_licey',career,
    choices:{pitchType:'AUTO',target:'EDGE',approach:'NORMAL'}
  },esc);
  assert.match(htmlAfterVisit,/Visitas al montículo restantes: 0/);
  assert.match(htmlAfterVisit,/0 visitas disponibles/);
  assert.match(htmlAfterVisit,/data-act="live-visit" disabled/);

  // Avanzar hasta que el abridor cumpla 3 bateadores o fin de media entrada (en defensa y conteo 0-0) para habilitar relevo
  for(let i=0;i<15;i++){
    const fielding=session.state.half==='TOP'?'home':'away';
    if(session.state.teams[fielding].teamUid==='team_licey'&&session.decisions.relievers.length>0)break;
    session.advance('play',manual);
  }
  const rp=session.decisions.relievers[0];
  assert.ok(rp,'Debe haber relevistas disponibles tras cumplir 3 bateadores o fin de media entrada');
  session.decide('relief',rp.playerUid);
  assert.equal(session.decisions.threeBatterStatus.allowed,false);
  assert.equal(session.decisions.threeBatterStatus.remaining,3);
  assert.equal(session.decisions.relievers.length,0);
  assert.throws(()=>session.decide('relief',session.decisions.allRelievers[0].playerUid),/tres bateadores/);

  // También verificar que al cambiar de lanzador sigue sin poder hacerse otra visita (límite 1 por partido)
  session.advance('pitch',manual);
  while(session.state.count.balls>0||session.state.count.strikes>0)session.advance('play',manual);
  assert.equal(session.decisions.moundVisitStatus.remaining,0);
  assert.throws(()=>session.decide('visit'),/Límite de visitas agotado/);
});

test('B14.45-4: Cambios Defensivos permiten libertad total de posición, aplican penalización OOP y actualizan PlayCast y BoxScore',()=>{
  const {career,date,prepared,session}=setupSession();
  const manual=advanceToOwnFielding(session);
  session.advance('pitch',manual);
  while(session.state.count.balls>0||session.state.count.strikes>0)session.advance('play',manual);

  const ownSide=session.state.teams.home.teamUid==='team_licey'?'home':'away';
  const beforeBenchLen=session.decisions.availableBench.length;
  const ssBefore=session.state.teams[ownSide].lineup.find(p=>p.position==='SS');
  const cBefore=session.state.teams[ownSide].lineup.find(p=>p.position==='C');
  const dhBefore=session.state.teams[ownSide].lineup.find(p=>p.position==='DH');
  const lfBefore=session.state.teams[ownSide].lineup.find(p=>p.position==='LF');

  // 1) Permutar SS <-> C y DH <-> LF sin gastar banca
  session.decide('defensive-swap',{roleA:'SS',roleB:'C'});
  session.decide('defensive-swap',{roleA:'DH',roleB:'LF'});
  assert.equal(session.decisions.availableBench.length,beforeBenchLen,'Permutar posiciones no debe gastar sustituciones de banca');

  const afterSwapLineup=session.state.teams[ownSide].lineup;
  assert.equal(afterSwapLineup.find(p=>p.position==='C').playerUid,ssBefore.playerUid);
  assert.equal(afterSwapLineup.find(p=>p.position==='SS').playerUid,cBefore.playerUid);
  assert.equal(afterSwapLineup.find(p=>p.position==='LF').playerUid,dhBefore.playerUid);
  assert.equal(afterSwapLineup.find(p=>p.position==='DH').playerUid,lfBefore.playerUid);

  // 2) Traer reemplazo defensivo del Roster Diario a cualquier posición (ej. jardinero a C o cualquier bateador a SS)
  const benchPlayer=session.decisions.availableBench.find(p=>p.listedPosition==='OF')??session.decisions.availableBench[0];
  assert.ok(benchPlayer);
  session.decide('substitution',{kind:'DEFENSE',role:'C',playerUid:benchPlayer.playerUid});
  assert.equal(session.state.teams[ownSide].lineup.find(p=>p.position==='C').playerUid,benchPlayer.playerUid);

  const oop=outOfPositionPenalty(benchPlayer,'C');
  if(oop.tier==='OUT_OF_POSITION'){
    assert.ok(oop.rangeShift<0&&oop.errorShift>0);
  }

  // Verificar sincronización en PlayCast 2D y Box Score
  const fieldHtml=renderLiveField(session.state,ownSide,session.state.teams[ownSide==='home'?'away':'home'].lineup[0],uid=>career.players[uid]?.name??uid,esc,{});
  assert.match(fieldHtml,new RegExp(`data-position="C">C: ${benchPlayer.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}`));
  assert.match(fieldHtml,new RegExp(`data-position="LF">LF: ${dhBefore.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}`));

  const boxHtml=renderLiveBoxScore(session.state,esc);
  assert.match(boxHtml,new RegExp(benchPlayer.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));

  // Finalizar el partido y verificar que validateState lo acepta al 100%
  const result=session.advance('finish');
  const saved=recordCareerGame(career,result);
  const validation=validateState(JSON.parse(JSON.stringify(saved)),{catalog,decisions});
  assert.equal(validation.ok,true,JSON.stringify(validation.errors));
});
