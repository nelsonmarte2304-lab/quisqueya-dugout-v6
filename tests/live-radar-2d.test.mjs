import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {createCareerGameSession,prepareCareerGame} from '../js/league/career-games.js';
import {applyMatchAction} from '../js/engine/match-engine.js';
import {renderCareerLive} from '../js/ui/career-live-screen.js';
import {
  BASE_POINTS,
  batterBoxPoint,
  buildRadarAnimationScript,
  buildSettledRadarState,
  captureRadarSnapshot,
  DEFENDER_HOME,
  evaluateRadarFrame,
  shortSurname
} from '../js/ui/career-live-radar.js';

const read=path=>JSON.parse(readFileSync(new URL('../data/'+path,import.meta.url)));
const catalog=read('catalogo_v6_base.json');
const decisions=read('approved/decisiones_protegidas.json');
const career=createCareer({managerName:'Radar 2D',teamId:'licey',catalog,decisions});
const date=career.universe.rosterCalendar[0].date;
const prepared=prepareCareerGame(career,date);

function makeNameFn(match){
  const map=new Map(Object.values(match.teams).flatMap(t=>[...t.initialLineup,...t.lineup,...t.pitchingStaff]).map(p=>[p.playerUid,p.name]));
  return uid=>map.get(uid)??uid;
}

test('shortSurname extrae apellidos simples y compuestos dominicanos sin sufijos',()=>{
  assert.equal(shortSurname('Juan Soto'),'Soto');
  assert.equal(shortSurname('Elly De La Cruz'),'De La Cruz');
  assert.equal(shortSurname('José Ramírez Jr.'),'Ramírez');
  assert.equal(shortSurname('Vladimir Guerrero II'),'Guerrero');
});

test('buildSettledRadarState genera los 9 defensores con paleta del club y el bateador activo',()=>{
  const session=createCareerGameSession(career,prepared);
  session.advance('pitch',{manageOwnBullpen:false,manageOwnSteals:false});
  const state=session.state;
  const settled=buildSettledRadarState(state,makeNameFn(state));
  assert.equal(settled.defenders.length,9);
  assert.deepEqual(settled.defenders.map(d=>d.role),['P','C','1B','2B','3B','SS','LF','CF','RF']);
  assert.ok(settled.batter.playerUid);
  assert.ok(settled.fieldingTeam.palette.primary.startsWith('#'));
  assert.ok(settled.battingTeam.palette.primary.startsWith('#'));
});

test('buildRadarAnimationScript cubre ponche, boleto con bases llenas, doble play, jonrón, robo y cambio de entrada',()=>{
  const session=createCareerGameSession(career,prepared);
  const nameFn=makeNameFn(session.state);
  session.advance('pitch',{manageOwnBullpen:false,manageOwnSteals:false});
  const baseState=session.state;

  // 1. Ponche (Fase 1 solamente)
  const twoStrikes={...structuredClone(baseState),count:{balls:1,strikes:2}};
  const kSnap=captureRadarSnapshot(twoStrikes,nameFn);
  const kAfter=applyMatchAction(twoStrikes,{type:'RESOLVE_PITCH',outcome:'SWINGING_STRIKE'});
  const kScript=buildRadarAnimationScript(kSnap,kAfter,nameFn);
  assert.equal(kScript.kind,'STRIKEOUT');
  assert.equal(kScript.batted,null);
  assert.match(kScript.callout.text,/PONCHE/);

  // 2. Boleto con bases llenas (carrera forzada)
  const fielding=baseState.half==='TOP'?'home':'away';
  const batting=baseState.half==='TOP'?'away':'home';
  const lineup=baseState.teams[batting].lineup;
  const loaded={
    ...structuredClone(baseState),
    count:{balls:3,strikes:1},
    bases:{
      first:{playerUid:lineup[1].playerUid,responsiblePitcherUid:baseState.activePitchers[fielding],automatic:false},
      second:{playerUid:lineup[2].playerUid,responsiblePitcherUid:baseState.activePitchers[fielding],automatic:false},
      third:{playerUid:lineup[3].playerUid,responsiblePitcherUid:baseState.activePitchers[fielding],automatic:false}
    }
  };
  const bbSnap=captureRadarSnapshot(loaded,nameFn);
  const bbAfter=applyMatchAction(loaded,{type:'RESOLVE_PITCH',outcome:'BALL'});
  const bbScript=buildRadarAnimationScript(bbSnap,bbAfter,nameFn);
  assert.equal(bbScript.kind,'WALK');
  assert.equal(bbScript.runnerPaths.length,4);
  assert.equal(bbScript.runnerPaths.filter(r=>r.scored).length,1);

  // 3. Doble play 6-4-3 (2 tiros encadenados + 2 outs)
  const dpState={
    ...structuredClone(baseState),
    outs:0,
    bases:{first:{playerUid:lineup[1].playerUid,responsiblePitcherUid:baseState.activePitchers[fielding],automatic:false},second:null,third:null}
  };
  const dpSnap=captureRadarSnapshot(dpState,nameFn);
  const dpAfter=applyMatchAction(dpState,{type:'RESOLVE_PLAY',outcome:'DOUBLE_PLAY'});
  const dpScript=buildRadarAnimationScript(dpSnap,dpAfter,nameFn);
  assert.equal(dpScript.kind,'BATTED');
  assert.equal(dpScript.batted.shape,'GROUND');
  assert.equal(dpScript.throws.length,2);
  assert.equal(dpScript.runnerPaths.filter(r=>r.outAtBase).length,2);

  // 4. Jonrón: arco elevado y aterrizaje más allá de la cerca
  const hrSnap=captureRadarSnapshot(loaded,nameFn);
  const hrAfter=applyMatchAction(loaded,{type:'RESOLVE_PLAY',outcome:'HOME_RUN'});
  const hrScript=buildRadarAnimationScript(hrSnap,hrAfter,nameFn);
  assert.equal(hrScript.kind,'BATTED');
  assert.equal(hrScript.batted.homeRun,true);
  assert.ok(hrScript.batted.target.y<80,'HR debe aterrizar detrás de la cerca');
  assert.equal(hrScript.runnerPaths.filter(r=>r.scored).length,4);

  const midFly=evaluateRadarFrame(hrScript,0.43);
  assert.ok(midFly.ball.z>80,'Pelota elevada debe tener altura en el punto medio');
  assert.ok(midFly.ball.scale>1.3,'Pelota elevada debe aumentar su escala en el aire');
  assert.equal(midFly.phase,'flight');

  // 5. Robo de base
  const stealState={
    ...structuredClone(baseState),
    bases:{first:{playerUid:lineup[1].playerUid,responsiblePitcherUid:baseState.activePitchers[fielding],automatic:false},second:null,third:null}
  };
  const stealSnap=captureRadarSnapshot(stealState,nameFn);
  const stealAfter=applyMatchAction(stealState,{type:'RUNNER_EVENT',outcome:'STEAL_SECOND'});
  const stealScript=buildRadarAnimationScript(stealSnap,stealAfter,nameFn);
  assert.equal(stealScript.kind,'STEAL');
  assert.equal(stealScript.throws.length,1);

  // 6. Tercer out con cambio de media entrada
  const thirdOutState={...structuredClone(baseState),outs:2};
  const thirdSnap=captureRadarSnapshot(thirdOutState,nameFn);
  const thirdAfter=applyMatchAction(thirdOutState,{type:'RESOLVE_PLAY',outcome:'GROUND_OUT'});
  const thirdScript=buildRadarAnimationScript(thirdSnap,thirdAfter,nameFn);
  assert.equal(thirdScript.halfChanged,true);
  assert.notEqual(thirdScript.settledAfter.half,thirdSnap.half);
});

test('evaluateRadarFrame produce coordenadas finitas en las 3 fases sin NaN',()=>{
  const session=createCareerGameSession(career,prepared);
  const nameFn=makeNameFn(session.state);
  session.advance('pitch',{manageOwnBullpen:false,manageOwnSteals:false});
  const snap=captureRadarSnapshot(session.state,nameFn);
  const after=applyMatchAction(session.state,{type:'RESOLVE_PLAY',outcome:'DOUBLE'});
  const script=buildRadarAnimationScript(snap,after,nameFn);
  for(const t of [0,0.12,0.42,0.78,1]){
    const frame=evaluateRadarFrame(script,t);
    assert.ok(Number.isFinite(frame.ball.x)&&Number.isFinite(frame.ball.y));
    assert.equal(frame.defenders.length,9);
    for(const def of frame.defenders){
      assert.ok(Number.isFinite(def.x)&&Number.isFinite(def.y));
    }
    for(const r of frame.runners){
      assert.ok(Number.isFinite(r.x)&&Number.isFinite(r.y));
    }
  }
});

test('renderCareerLive incluye el canvas 2D, controles de velocidad y elimina líneas estáticas',()=>{
  const session=createCareerGameSession(career,prepared);
  const html=renderCareerLive({
    fixture:prepared.fixture,
    session,
    teamUid:career.manager.currentTeamUid,
    choices:{pitchType:'AUTO',target:'EDGE',approach:'NORMAL'},
    speed:'fast'
  },String);
  assert.match(html,/id="live-radar-canvas"/);
  assert.match(html,/data-act="live-speed" data-id="normal"/);
  assert.match(html,/data-act="live-speed" data-id="fast" aria-pressed="true"/);
  assert.match(html,/data-act="live-speed" data-id="instant"/);
  assert.equal((html.match(/data-position=/g)??[]).length,9);
  assert.doesNotMatch(html,/id="live-trajectory"/);
  assert.doesNotMatch(html,/live-landing/);
  assert.doesNotMatch(html,/live-trajectory-legend/);
});

test('los hits muestran pique libre lejos del defensor y el bateador llega quieto antes del tiro',()=>{
  const session=createCareerGameSession(career,prepared);
  const nameFn=makeNameFn(session.state);
  session.advance('pitch',{manageOwnBullpen:false,manageOwnSteals:false});
  const baseState=session.state;

  // 1. Sencillo de rodado por el hueco (no infield hit): debe asignarse al jardinero, picar libre y rebotar
  const gSnap=captureRadarSnapshot(baseState,nameFn);
  const gAfter=structuredClone(baseState);
  gAfter.events.push({
    sequence:baseState.nextSequence,
    type:'BALL_IN_PLAY',
    inning:baseState.inning,
    half:baseState.half,
    batterUid:gSnap.settled.batter.playerUid,
    outcome:'SINGLE',
    contact:{trajectory:'GROUND',sector:'LEFT',careerGroundFielder:{position:'3B'}}
  });
  const gScript=buildRadarAnimationScript(gSnap,gAfter,nameFn);
  assert.equal(gScript.batted.primaryRole,'LF');
  assert.equal(gScript.batted.hasBounce,true);
  assert.notDeepEqual(gScript.batted.target,gScript.batted.pickupTarget);
  const gLandFrame=evaluateRadarFrame(gScript,gScript.phases.flightEnd);
  const lfAtLand=gLandFrame.defenders.find(d=>d.role==='LF');
  assert.ok(Math.hypot(lfAtLand.x-gScript.batted.target.x,lfAtLand.y-gScript.batted.target.y)>25);
  assert.ok(gLandFrame.effects.bounceRing);
  assert.equal(gLandFrame.effects.catchRing,null);

  // 2. Infield hit: el tiro a primera llega después de que el bateador ya pisó 1B
  const ihAfter=structuredClone(baseState);
  ihAfter.events.push({
    sequence:baseState.nextSequence,
    type:'BALL_IN_PLAY',
    inning:baseState.inning,
    half:baseState.half,
    batterUid:gSnap.settled.batter.playerUid,
    outcome:'SINGLE',
    contact:{trajectory:'GROUND',sector:'CENTER',playVariant:'INFIELD_HIT',careerGroundFielder:{position:'SS'}}
  });
  const ihScript=buildRadarAnimationScript(gSnap,ihAfter,nameFn);
  assert.equal(ihScript.batted.primaryRole,'SS');
  const ihBatter=ihScript.runnerPaths.find(r=>r.isBatter);
  assert.ok(ihBatter.endT<ihScript.throws[0].endT);

  // 3. Sencillos, dobles y triples en el aire caen en huecos (>= 55px de LF/CF/RF) y llegan antes del relevo
  const outfields=[DEFENDER_HOME.LF,DEFENDER_HOME.CF,DEFENDER_HOME.RF];
  for(const outcome of ['SINGLE','DOUBLE','TRIPLE']){
    for(const sector of ['LEFT','CENTER','RIGHT']){
      const after=structuredClone(baseState);
      after.events.push({
        sequence:baseState.nextSequence+1,
        type:'BALL_IN_PLAY',
        inning:baseState.inning,
        half:baseState.half,
        batterUid:gSnap.settled.batter.playerUid,
        outcome,
        contact:{trajectory:'FLY',sector}
      });
      const script=buildRadarAnimationScript(gSnap,after,nameFn);
      assert.equal(script.batted.hasBounce,true);
      for(const ofPos of outfields){
        assert.ok(Math.hypot(script.batted.target.x-ofPos.x,script.batted.target.y-ofPos.y)>=55,
          `${outcome} ${sector} cayó muy cerca de un jardinero`);
      }
      const batter=script.runnerPaths.find(r=>r.isBatter);
      assert.ok(batter.endT<=script.throws[0].endT,`${outcome} ${sector} debe llegar antes o junto al relevo`);
    }
  }

  // 4. Fly out sí debe atraparse en el aire sin rebote
  const flyAfter=applyMatchAction(baseState,{type:'RESOLVE_PLAY',outcome:'FLY_OUT'});
  const flyScript=buildRadarAnimationScript(gSnap,flyAfter,nameFn);
  assert.equal(flyScript.batted.hasBounce,false);
  const flyCatch=evaluateRadarFrame(flyScript,flyScript.phases.flightEnd);
  const catcherDef=flyCatch.defenders.find(d=>d.role===flyScript.batted.primaryRole);
  assert.ok(Math.hypot(catcherDef.x-flyScript.batted.target.x,catcherDef.y-flyScript.batted.target.y)<2);
  assert.ok(flyCatch.effects.catchRing);
  assert.equal(flyCatch.effects.bounceRing,null);
});

test('bateadores zurdos y ambidiestros frente a derechos se ubican en la caja izquierda en el radar 2D',()=>{
  const session=createCareerGameSession(career,prepared);
  session.advance('pitch',{manageOwnBullpen:false,manageOwnSteals:false});
  const base=session.state;
  const batting=base.half==='TOP'?'away':'home';
  const fielding=base.half==='TOP'?'home':'away';

  const makeMatchWithHands=(batHand,throwHand)=>{
    const m=structuredClone(base);
    const slot=m.battingOrderIndex[batting];
    m.teams[batting].lineup[slot]={
      ...m.teams[batting].lineup[slot],
      playerUid:`custom_bat_${batHand}`,
      name:`Bateador ${batHand}`,
      bateo:batHand
    };
    const pUid=m.activePitchers[fielding];
    m.teams[fielding].pitchingStaff=m.teams[fielding].pitchingStaff.map(p=>
      p.playerUid===pUid?{...p,lanzamiento:throwHand}:p
    );
    return m;
  };

  // 1. Derecho (D) -> caja derecha (x=364)
  const rightMatch=makeMatchWithHands('D','D');
  const rightSettled=buildSettledRadarState(rightMatch,makeNameFn(rightMatch));
  assert.equal(rightSettled.batter.battingHand,'D');
  assert.deepEqual(rightSettled.batter.boxPos,BASE_POINTS.batterBoxRight);
  assert.equal(batterBoxPoint(rightSettled.batter.battingHand).x,364);

  // 2. Zurdo (Z) -> caja izquierda (x=436), tanto en estado fijo como en animacion y HBP
  const leftMatch=makeMatchWithHands('Z','D');
  const leftNameFn=makeNameFn(leftMatch);
  const leftSettled=buildSettledRadarState(leftMatch,leftNameFn);
  assert.equal(leftSettled.batter.battingHand,'Z');
  assert.deepEqual(leftSettled.batter.boxPos,BASE_POINTS.batterBoxLeft);
  assert.equal(leftSettled.batter.boxPos.x,436);

  const leftSnap=captureRadarSnapshot(leftMatch,leftNameFn);
  const pitchAfter=applyMatchAction(leftMatch,{type:'RESOLVE_PITCH',outcome:'BALL'});
  const pitchScript=buildRadarAnimationScript(leftSnap,pitchAfter,leftNameFn);
  const frame=evaluateRadarFrame(pitchScript,0.25);
  const batterRunner=frame.runners.find(r=>r.isBatter);
  assert.equal(batterRunner.x,436);
  assert.equal(batterRunner.y,522);

  const hbpAfter=applyMatchAction(leftMatch,{type:'RESOLVE_PITCH',outcome:'HBP'});
  const hbpScript=buildRadarAnimationScript(leftSnap,hbpAfter,leftNameFn);
  assert.equal(hbpScript.pitch.to.x,436);

  // 3. Ambidiestro (A): batea a la zurda vs derecho (x=436) y a la derecha vs zurdo (x=364)
  const switchVsR=makeMatchWithHands('A','D');
  const swR=buildSettledRadarState(switchVsR,makeNameFn(switchVsR));
  assert.equal(swR.batter.battingHand,'Z');
  assert.equal(swR.batter.boxPos.x,436);

  const switchVsL=makeMatchWithHands('A','Z');
  const swL=buildSettledRadarState(switchVsL,makeNameFn(switchVsL));
  assert.equal(swL.batter.battingHand,'D');
  assert.equal(swL.batter.boxPos.x,364);
});

test('rodado con corredor en 1ra avanza al corredor forzado y FC por 2B tira a segunda con notación FC 4-6',()=>{
  const session=createCareerGameSession(career,prepared);
  session.advance('pitch',{manageOwnBullpen:false,manageOwnSteals:false});
  const base=session.state;
  const nameFn=makeNameFn(base);
  const batting=base.half==='TOP'?'away':'home';
  const fielding=base.half==='TOP'?'home':'away';
  const lineup=base.teams[batting].lineup;
  const pitcherUid=base.activePitchers[fielding];

  // 1. GROUND_OUT con corredor en 1ra (< 2 outs): corredor avanza a 2da en estado y animación
  const goState={
    ...structuredClone(base),
    outs:0,
    bases:{first:{playerUid:lineup[1].playerUid,responsiblePitcherUid:pitcherUid,automatic:false},second:null,third:null}
  };
  const goSnap=captureRadarSnapshot(goState,nameFn);
  const goAfter=applyMatchAction(goState,{type:'RESOLVE_PLAY',outcome:'GROUND_OUT'});
  assert.equal(goAfter.bases.first,null);
  assert.equal(goAfter.bases.second?.playerUid,lineup[1].playerUid);
  const goScript=buildRadarAnimationScript(goSnap,goAfter,nameFn);
  const goRunner=goScript.runnerPaths.find(r=>r.playerUid===lineup[1].playerUid);
  assert.deepEqual(goRunner.path,['first','second']);

  // 2. GROUND_OUT con bases llenas y 2 outs: no anota carrera, cierra entrada y anima al corredor de 1ra hacia 2da
  const twoOutLoaded={
    ...structuredClone(base),
    outs:2,
    bases:{
      first:{playerUid:lineup[1].playerUid,responsiblePitcherUid:pitcherUid,automatic:false},
      second:{playerUid:lineup[2].playerUid,responsiblePitcherUid:pitcherUid,automatic:false},
      third:{playerUid:lineup[3].playerUid,responsiblePitcherUid:pitcherUid,automatic:false}
    }
  };
  const twoOutSnap=captureRadarSnapshot(twoOutLoaded,nameFn);
  const twoOutAfter=applyMatchAction(twoOutLoaded,{type:'RESOLVE_PLAY',outcome:'GROUND_OUT'});
  assert.deepEqual(twoOutAfter.score,twoOutLoaded.score);
  assert.notEqual(twoOutAfter.half,twoOutLoaded.half);
  const twoOutScript=buildRadarAnimationScript(twoOutSnap,twoOutAfter,nameFn);
  const twoOutR1=twoOutScript.runnerPaths.find(r=>r.playerUid===lineup[1].playerUid);
  assert.deepEqual(twoOutR1.path,['first','second']);

  // 3. FIELDERS_CHOICE por 2B en SIMULATE_CONTACT: notación FC 4-6, tiro hacia 2da base, corredor de 1ra out y bateador a salvo en 1ra
  let fcSnap=null,fcAfter=null;
  for(let seed=1;seed<8000;seed++){
    const cand={
      ...structuredClone(base),
      careerFielding:'CAREER_FIELDING_B132',
      rngState:seed,
      outs:0,
      bases:{first:{playerUid:lineup[1].playerUid,responsiblePitcherUid:pitcherUid,automatic:false},second:null,third:null}
    };
    const pitched=applyMatchAction(cand,{type:'SIMULATE_PITCH'});
    if(!pitched.pendingContact)continue;
    const res=applyMatchAction(pitched,{type:'SIMULATE_CONTACT'});
    const bp=res.events.findLast(e=>e.type==='BALL_IN_PLAY');
    if(bp?.outcome==='FIELDERS_CHOICE'&&bp?.contact?.careerGroundFielder?.position==='2B'){
      fcSnap=captureRadarSnapshot(pitched,nameFn);
      fcAfter=res;
      break;
    }
  }
  assert.ok(fcAfter,'Debe encontrarse un contacto FC fildeado por 2B');
  const defPlay=fcAfter.events.findLast(e=>e.type==='DEFENSIVE_PLAY');
  assert.equal(defPlay.notation,'FC 4-6');
  assert.equal(fcAfter.bases.first?.playerUid,fcSnap.settled.batter.playerUid);
  assert.equal(fcAfter.bases.second,null);
  const fcScript=buildRadarAnimationScript(fcSnap,fcAfter,nameFn);
  assert.equal(fcScript.batted.primaryRole,'2B');
  assert.equal(fcScript.throws[0].targetBase,'second');
  assert.deepEqual(fcScript.throws[0].to,BASE_POINTS.second);
});
