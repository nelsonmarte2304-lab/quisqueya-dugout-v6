import test from 'node:test';
import assert from 'node:assert/strict';
import {makeDemoMatch,createMatch,applyMatchAction,assertValidMatch,validateMatch,activeBatter} from '../js/engine/match-engine.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
const base=()=>makeDemoMatch({matchId:'lab-tests-b21'});
const action=(s,type,outcome)=>applyMatchAction(s,{type,...(outcome?{outcome}:{})});
const start=()=>action(base(),'START_MATCH');
const pitch=(s,outcome)=>action(s,'RESOLVE_PITCH',outcome);
const play=(s,outcome)=>action(s,'RESOLVE_PLAY',outcome);
const outs=(s,n=3)=>{for(let i=0;i<n;i++)s=play(s,'OUT');return s;};
const to9top=()=>{let s=start();for(let i=0;i<16;i++)s=outs(s);assert.equal(s.inning,9);assert.equal(s.half,'TOP');return s;};
const leaveHomeAhead=()=>{let s=start();s=outs(s);s=play(s,'HOME_RUN');s=outs(s);for(let i=0;i<15;i++)s=outs(s);return s;};

test('crea partido laboratorio con equipos ficticios y 9 jugadores',()=>{const s=base();assert.equal(s.status,'PRE_GAME');assert.equal(s.teams.home.lineup.length,9);assert.equal(validateMatch(s).ok,true);});
test('no modifica el estado de entrada',()=>{const before=start();const copy=structuredClone(before);const after=pitch(before,'BALL');assert.deepEqual(before,copy);assert.equal(after.count.balls,1);assert.equal(after.events.at(-1).sequence,after.events.length);});
test('rechaza alineación duplicada',()=>{const s=base();assert.throws(()=>createMatch({matchId:'lab-duplicate',home:s.teams.home,away:{...s.teams.away,lineup:s.teams.home.lineup}}),/jugadores.*distintos/i);});
test('no acepta jugadas antes de comenzar ni luego de finalizar',()=>{assert.throws(()=>play(base(),'SINGLE'),/no está en curso/);const s=leaveHomeAhead();assert.equal(s.status,'FINISHED');assert.throws(()=>play(s,'OUT'),/no está en curso/);});
test('iniciar y pausar/reanudar preserva corredores y conteo',()=>{let s=start();s=play(s,'SINGLE');s=pitch(s,'BALL');s=action(s,'PAUSE_MATCH');assert.throws(()=>pitch(s,'FOUL'),/no está en curso/);const saved=JSON.parse(JSON.stringify(s));s=action(saved,'RESUME_MATCH');assert.equal(s.count.balls,1);assert.ok(s.bases.first);assert.equal(s.status,'IN_PROGRESS');});
test('3 outs producen cambio de mitad sin dejar outs 3',()=>{let s=outs(start());assert.equal(s.inning,1);assert.equal(s.half,'BOTTOM');assert.equal(s.outs,0);assert.equal(s.innings.away[0],0);assert.equal(s.innings.home[0],0);});
test('nueve entradas empatadas llegan a extra innings',()=>{let s=to9top();s=outs(s);s=outs(s);assert.equal(s.inning,10);assert.equal(s.half,'TOP');assert.ok(s.bases.second?.automatic);});
test('con ventaja local, el partido finaliza después de la alta de novena',()=>{const s=leaveHomeAhead();assert.equal(s.status,'FINISHED');assert.equal(s.winner,'home');assert.equal(s.inning,9);assert.equal(s.half,'TOP');assert.equal(s.innings.home.length,8);});
test('victoria visitante se declara solo tras la baja de novena',()=>{let s=start();s=play(s,'HOME_RUN');for(let i=0;i<17;i++)s=outs(s);assert.equal(s.half,'BOTTOM');assert.equal(s.inning,9);assert.equal(s.status,'IN_PROGRESS');s=outs(s);assert.equal(s.status,'FINISHED');assert.equal(s.winner,'away');});
test('walk-off en baja de novena sin necesidad de 3 outs',()=>{let s=to9top();s=outs(s);s=play(s,'HOME_RUN');assert.equal(s.status,'FINISHED');assert.equal(s.winner,'home');assert.equal(s.outs,0);assert.equal(s.score.home,1);});
test('jonrón con bases llenas suma cuatro carreras y limpia bases',()=>{let s=start();for(let i=0;i<3;i++)s=play(s,'SINGLE');s=play(s,'HOME_RUN');assert.equal(s.score.away,4);assert.equal(s.innings.away[0],4);assert.equal(s.bases.first,null);assert.equal(s.bases.second,null);assert.equal(s.bases.third,null);assert.equal(s.events.filter(e=>e.type==='RUN_SCORED').length,4);});
test('walk con bases llenas mueve forzados y suma una carrera',()=>{let s=start();for(let i=0;i<3;i++)s=play(s,'SINGLE');for(let i=0;i<4;i++)s=pitch(s,'BALL');assert.equal(s.score.away,1);assert.ok(s.bases.first);assert.ok(s.bases.second);assert.ok(s.bases.third);assert.equal(s.count.balls,0);});
test('walk con corredor solo en tercera no lo empuja',()=>{let s=start();s=play(s,'TRIPLE');for(let i=0;i<4;i++)s=pitch(s,'BALL');assert.equal(s.score.away,0);assert.ok(s.bases.third);assert.ok(s.bases.first);});
test('foul con dos strikes no produce ponche',()=>{let s=start();s=pitch(s,'CALLED_STRIKE');s=pitch(s,'FOUL');s=pitch(s,'FOUL');assert.equal(s.count.strikes,2);assert.equal(s.outs,0);});
test('tercer strike cierra turno, aumenta out y avanza orden',()=>{let s=start();for(let i=0;i<3;i++)s=pitch(s,'SWINGING_STRIKE');assert.equal(s.outs,1);assert.equal(s.battingOrderIndex.away,1);assert.equal(s.plateAppearances.away,1);});
test('HBP otorga primera y crea PA terminada',()=>{let s=start();s=pitch(s,'HBP');assert.ok(s.bases.first);assert.equal(s.plateAppearances.away,1);});
test('jonrón para ganar por walk-off con 2 corredores cuenta todas las carreras',()=>{let s=to9top();s=outs(s);s=play(s,'SINGLE');s=play(s,'SINGLE');s=play(s,'HOME_RUN');assert.equal(s.score.home,3);assert.equal(s.status,'FINISHED');});
test('corredor automático en décima no se confunde con jugador al bate',()=>{let s=to9top();s=outs(s);s=outs(s);assert.equal(s.bases.second?.automatic,true);assert.equal(s.bases.second?.responsiblePitcherUid,null);assert.equal(s.bases.second?.playerUid,s.teams.away.lineup[(s.battingOrderIndex.away+8)%9].playerUid);s=play(s,'SINGLE');assert.equal(s.score.away,0);s=play(s,'SINGLE');assert.equal(s.score.away,1);assert.equal(s.events.filter(e=>e.type==='RUN_SCORED').at(-1).automaticRunner,true);});
test('extras sin corredor automático cuando la regla está apagada',()=>{let s=makeDemoMatch({matchId:'lab-extras-off',automaticRunnerExtras:false});s=action(s,'START_MATCH');for(let i=0;i<18;i++)s=outs(s);assert.equal(s.inning,10);assert.equal(s.bases.second,null);});
test('cambio de pitcher conserva corredores y atribución al pitcher anterior',()=>{let s=start();s=play(s,'SINGLE');const old=s.bases.first.responsiblePitcherUid;s=applyMatchAction(s,{type:'CHANGE_PITCHER',pitcherUid:'lab_home_reliever_2'});assert.equal(s.bases.first.responsiblePitcherUid,old);s=play(s,'HOME_RUN');assert.equal(s.events.filter(e=>e.type==='RUN_SCORED')[0].responsiblePitcherUid,old);assert.equal(s.events.filter(e=>e.type==='RUN_SCORED')[1].responsiblePitcherUid,'lab_home_reliever_2');});
test('acciones inválidas son atómicas e inmutables',()=>{let s=start();const original=structuredClone(s);assert.throws(()=>applyMatchAction(s,{type:'RESOLVE_PLAY',outcome:'TRIPLE_PLAY'}));assert.deepEqual(s,original);});
test('replay JSON con acciones idénticas conserva eventos y marcador',()=>{const actions=[{type:'START_MATCH'},...['BALL','FOUL'].map(outcome=>({type:'RESOLVE_PITCH',outcome})),{type:'RESOLVE_PLAY',outcome:'DOUBLE'},{type:'RESOLVE_PLAY',outcome:'OUT'}];const run=()=>actions.reduce(applyMatchAction,base());assert.deepEqual(JSON.parse(JSON.stringify(run())),JSON.parse(JSON.stringify(run())));});
test('se detecta corrupción de carreras y secuencia de eventos',()=>{const s=start();s.score.home=10;assert.equal(validateMatch(s).ok,false);const t=start();t.events[0].eventId='false';assert.equal(validateMatch(t).ok,false);});
test('la victoria después de una base por bolas con bases llenas termina el partido',()=>{let s=to9top();s=outs(s);for(let i=0;i<3;i++)s=play(s,'SINGLE');for(let i=0;i<4;i++)s=pitch(s,'BALL');assert.equal(s.status,'FINISHED');assert.equal(s.score.home,1);});

test('no permite reingreso de pitcher sustituido ni usar al pitcher contrario',()=>{
 let s=start();const initial=s.activePitchers.home;
 s=applyMatchAction(s,{type:'CHANGE_PITCHER',pitcherUid:'lab_home_rp_first'});
 assert.throws(()=>applyMatchAction(s,{type:'CHANGE_PITCHER',pitcherUid:initial}),/reingresar/);
 assert.throws(()=>applyMatchAction(s,{type:'CHANGE_PITCHER',pitcherUid:s.activePitchers.away}),/pitcher rival/);
});
test('el bateador permanece hasta terminar PA y el noveno rota al primero',()=>{
 let s=start();const first=activeBatter(s).playerUid;
 s=pitch(s,'BALL');assert.equal(activeBatter(s).playerUid,first);
 for(let i=0;i<9;i++)s=play(s,'SINGLE');
 assert.equal(activeBatter(s).playerUid,first);
 assert.equal(s.plateAppearances.away,9);
});
test('doble con corredor en primera lo lleva a tercera y bateador a segunda',()=>{
 let s=start();s=play(s,'SINGLE');s=play(s,'DOUBLE');
 assert.ok(s.bases.third);assert.ok(s.bases.second);assert.equal(s.bases.first,null);
 assert.equal(s.score.away,0);
});
test('triple con corredores en primera y segunda anota dos y deja bateador en tercera',()=>{
 let s=start();s=play(s,'SINGLE');s=play(s,'SINGLE');s=play(s,'TRIPLE');
 assert.equal(s.score.away,2);assert.ok(s.bases.third);assert.equal(s.bases.first,null);
});
test('si un relevista entra con conteo comenzado no se reinicia el conteo',()=>{
 let s=start();s=pitch(s,'BALL');s=pitch(s,'CALLED_STRIKE');s=applyMatchAction(s,{type:'CHANGE_PITCHER',pitcherUid:'lab_home_fresh'});
 assert.deepEqual(s.count,{balls:1,strikes:1});
});
test('no se puede pausar o reanudar desde un estado incompatible',()=>{
 assert.throws(()=>action(base(),'PAUSE_MATCH'),/en curso/);
 assert.throws(()=>action(start(),'RESUME_MATCH'),/pausado/);
});
test('100 secuencias de jugadas aleatorias conservan invariantes',()=>{
 let seed=1234567;
 const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;};
 const moves=['OUT','SINGLE','DOUBLE','TRIPLE','HOME_RUN'];
 for(let run=0;run<100;run++){
   let s=action(makeDemoMatch({matchId:`lab-fuzz-${run}`,regulationInnings:run%2?3:9,automaticRunnerExtras:run%3!==0}),'START_MATCH');
   for(let j=0;j<120&&s.status!=='FINISHED';j++){
     const n=next()%10;
     if(n<5)s=play(s,moves[n]);
     else if(n<9)s=pitch(s,['BALL','CALLED_STRIKE','SWINGING_STRIKE','FOUL'][n-5]);
     else s=pitch(s,'HBP');
     assertValidMatch(s);
   }
 }
});

test('bateador emergente conserva el conteo y la posición del turno',()=>{
 let s=start();s=pitch(s,'BALL');const old=activeBatter(s).playerUid;
 s=applyMatchAction(s,{type:'SUBSTITUTE_BATTER',playerUid:'lab_away_pinch_99',name:'Emergente 99'});
 assert.equal(s.teams.away.initialLineup[0].playerUid,old);
 assert.equal(activeBatter(s).playerUid,'lab_away_pinch_99');
 assert.deepEqual(s.count,{balls:1,strikes:0});
 s=play(s,'SINGLE');assert.equal(s.bases.first.playerUid,'lab_away_pinch_99');
 assert.throws(()=>applyMatchAction(s,{type:'SUBSTITUTE_BATTER',playerUid:old,name:'Regreso'}),/reingresar/);
});
test('dos sustitutos no pueden repetir UID ni usar UID de otro equipo',()=>{
 let s=start();
 assert.throws(()=>applyMatchAction(s,{type:'SUBSTITUTE_BATTER',playerUid:s.teams.home.lineup[0].playerUid,name:'Falso'}),/reingresar/);
 s=applyMatchAction(s,{type:'SUBSTITUTE_BATTER',playerUid:'lab_pinch_one',name:'Primero'});
 assert.throws(()=>applyMatchAction(s,{type:'SUBSTITUTE_BATTER',playerUid:'lab_pinch_one',name:'Repetido'}),/reingresar/);
});

test('walk-off limita las bases del hit al avance del corredor ganador',()=>{
  const bottom=outs(to9top());
  const cases=[
    {setup:'TRIPLE',batted:'DOUBLE',credited:'SINGLE',totalBases:1,category:'singles'},
    {setup:'DOUBLE',batted:'TRIPLE',credited:'DOUBLE',totalBases:2,category:'doubles'},
    {setup:'SINGLE',batted:'TRIPLE',credited:'TRIPLE',totalBases:3,category:'triples'}
  ];
  for(const {setup,batted,credited,totalBases,category} of cases){
    const before=play(bottom,setup);
    const batter=activeBatter(before).playerUid;
    const finished=play(before,batted);
    const restored=JSON.parse(JSON.stringify(finished));
    assertValidMatch(restored);
    assert.equal(restored.score.home,1);
    assert.equal(restored.events.at(-1).reason,'WALK_OFF');
    const hit=restored.events.findLast(event=>event.type==='BALL_IN_PLAY');
    assert.equal(hit.outcome,credited);
    assert.equal(hit.originalHitOutcome,credited===batted?undefined:batted);
    assert.equal(restored.events.findLast(event=>event.type==='PLATE_APPEARANCE_ENDED').result,credited);
    const box=buildBoxScore(restored);
    assert.deepEqual(box,buildBoxScore(finished));
    const line=box.batting.home[batter];
    assert.equal(line.TB,totalBases);
    assert.equal(line[category],1);
    assert.equal(line.SLG,Number((totalBases/line.AB).toFixed(3)));
    assert.equal(line.OPS,Number(((1+totalBases)/line.AB).toFixed(3)));
    assert.equal(line.RBI,1);
    assert.equal(box.battingTotals.home.R,1);
    assert.equal(box.pitching.away[restored.activePitchers.away].H,2);
  }
});

test('walk-off con desventaja usa al corredor de la victoria en vez del empate',()=>{
  let s=outs(play(to9top(),'HOME_RUN'));
  for(let i=0;i<3;i++)s=play(s,'SINGLE');
  const batter=activeBatter(s).playerUid,winner=s.bases.second.playerUid;
  s=play(s,'TRIPLE');
  const runs=s.events.filter(event=>event.type==='RUN_SCORED'&&event.half==='BOTTOM');
  assert.equal(runs.length,2);
  assert.equal(runs.at(-1).runnerUid,winner);
  assert.equal(s.events.at(-1).reason,'WALK_OFF');
  assert.deepEqual(s.score,{home:2,away:1});
  const line=buildBoxScore(s).batting.home[batter];
  assert.equal(line.doubles,1);
  assert.equal(line.TB,2);
  assert.equal(line.RBI,2);
});

test('el jonrón de walk-off conserva todas las carreras y sus cuatro bases',()=>{
  const s=play(play(play(outs(to9top()),'SINGLE'),'SINGLE'),'SINGLE');
  const batter=activeBatter(s).playerUid;
  const finished=play(s,'HOME_RUN');
  assert.deepEqual(finished.score,{home:4,away:0});
  const line=buildBoxScore(finished).batting.home[batter];
  assert.equal(line.HR,1);
  assert.equal(line.TB,4);
  assert.equal(line.RBI,4);
});

test('el contacto simulado conserva el doble original y acredita el sencillo ganador',()=>{
  const s=play(outs(to9top()),'TRIPLE');
  const pending=applyMatchAction(s,{type:'RESOLVE_PITCH',outcome:'FAIR_CONTACT',demoForcedContact:true});
  pending.rngState=3; // Semilla reproducible de un doble en el modelo de contacto DEMO.
  const finished=action(pending,'SIMULATE_CONTACT');
  const contact=finished.events.findLast(event=>event.type==='CONTACT_COMPLETED');
  const hit=finished.events.findLast(event=>event.type==='BALL_IN_PLAY');
  assert.equal(contact.outcome,'DOUBLE');
  assert.equal(hit.originalHitOutcome,'DOUBLE');
  assert.equal(hit.outcome,'SINGLE');
  assert.equal(hit.scripted,false);
  assert.equal(finished.events.at(-1).reason,'WALK_OFF');
});

const timePlaySituation=s=>pitch(play(outs(s,2),'TRIPLE'),'HBP');
const timePlay=(s,timing)=>applyMatchAction(s,{type:'RESOLVE_TIME_PLAY_B2522',timing});

test('jugada de tiempo cuenta la carrera y empujada solo si home precede al toque',()=>{
  const before=timePlaySituation(start());
  const batter=activeBatter(before).playerUid,pitcher=before.activePitchers.home;
  for(const [timing,expected] of [['RUN_FIRST',1],['TAG_FIRST',0]]){
    const result=timePlay(before,timing);
    const events=result.events.slice(before.events.length);
    assert.equal(result.half,'BOTTOM');
    assert.equal(result.score.away,expected);
    assert.equal(events.filter(e=>e.type==='RUN_SCORED').length,expected);
    const tag=events.find(e=>e.type==='OUT_RECORDED');
    assert.equal(tag.outs,3);
    assert.equal(tag.atBase,'third');
    assert.equal(tag.retiredRunnerUid,before.bases.first.playerUid);
    if(expected)assert.ok(events.find(e=>e.type==='RUN_SCORED').sequence<tag.sequence);
    const decision=events.find(e=>e.type==='TIME_PLAY_RESOLVED_B2522');
    assert.equal(decision.runnerUid,before.bases.third.playerUid);
    assert.equal(decision.runCounted,!!expected);
    assert.equal(decision.tagCounted,true);
    const box=buildBoxScore(assertValidMatch(JSON.parse(JSON.stringify(result))));
    assert.equal(box.batting.away[batter].singles,1);
    assert.equal(box.batting.away[batter].RBI,expected);
    assert.equal(box.pitching.home[pitcher].R,expected);
    assert.equal(box.pitching.home[pitcher].NP,before.pitchCounts.home+1);
    assert.equal(box.pitching.home[pitcher].outs,3);
  }
});

test('home primero cierra el partido antes del toque y toque primero lleva a extras',()=>{
  const before=timePlaySituation(outs(to9top()));
  const won=timePlay(before,'RUN_FIRST');
  const wonEvents=won.events.slice(before.events.length);
  assert.equal(won.status,'FINISHED');
  assert.equal(won.winner,'home');
  assert.equal(won.outs,2);
  assert.equal(wonEvents.at(-1).reason,'WALK_OFF');
  assert.equal(wonEvents.find(e=>e.type==='TIME_PLAY_RESOLVED_B2522').tagCounted,false);
  assert.ok(!wonEvents.some(e=>e.type==='RUNNER_RETIRED'||e.type==='OUT_RECORDED'));
  assert.equal(won.bases.second.playerUid,before.bases.first.playerUid);
  const extra=timePlay(before,'TAG_FIRST');
  assert.deepEqual(extra.score,{home:0,away:0});
  assert.equal(extra.status,'IN_PROGRESS');
  assert.equal(extra.inning,10);
  assert.equal(extra.half,'TOP');
  assert.equal(extra.bases.second.automatic,true);
});

test('la jugada de tiempo valida ocupación, outs, contacto pendiente y orden de llegada',()=>{
  const initial=start(),valid=timePlaySituation(initial);
  const full=pitch(valid,'HBP');
  const pending=applyMatchAction(valid,{type:'RESOLVE_PITCH',outcome:'FAIR_CONTACT',demoForcedContact:true});
  for(const state of [initial,full,pending,action(valid,'PAUSE_MATCH')]){
    const snapshot=structuredClone(state);
    assert.throws(()=>timePlay(state,'RUN_FIRST'),/requiere dos outs/);
    assert.deepEqual(state,snapshot);
  }
  assert.throws(()=>timePlay(valid,'UNKNOWN'),/Orden de llegada inválido/);
});

const appealSituation=s=>pitch(play(outs(s,1),'TRIPLE'),'HBP');
const retouchAppeal=(s,appeal)=>applyMatchAction(s,{type:'RESOLVE_RETOUCH_APPEAL_B2523',appeal});

test('la apelación elimina la carrera y reemplaza el tercer out sin sumar un cuarto',()=>{
  const before=appealSituation(start());
  const first=before.bases.first.playerUid,third=before.bases.third.playerUid;
  const batter=activeBatter(before).playerUid,pitcher=before.activePitchers.home;
  for(const [appeal,expectedRun,lastRunner,base] of [
    ['NO_APPEAL',1,first,'first'],['SUSTAINED',0,third,'third']
  ]){
    const result=retouchAppeal(before,appeal);
    const events=result.events.slice(before.events.length);
    assert.equal(result.half,'BOTTOM');
    assert.equal(result.score.away,expectedRun);
    assert.equal(result.innings.away[0],expectedRun);
    const decision=events.find(e=>e.type==='RETOUCH_APPEAL_RESOLVED_B2523');
    assert.equal(decision.apparentThirdOutUid,first);
    assert.equal(decision.runnerFromThirdUid,third);
    assert.equal(decision.creditedThirdOutUid,lastRunner);
    assert.equal(decision.runCounted,!!expectedRun);
    const outs=events.filter(e=>e.type==='OUT_RECORDED');
    assert.deepEqual(outs.map(e=>e.outs),[2,3]);
    assert.deepEqual(outs.map(e=>e.retiredRunnerUid),[batter,lastRunner]);
    assert.equal(events.findLast(e=>e.type==='RUNNER_RETIRED').atBase,base);
    assert.equal(events.filter(e=>e.type==='RUN_SCORED').length,expectedRun);
    const box=buildBoxScore(assertValidMatch(JSON.parse(JSON.stringify(result))));
    assert.equal(box.batting.away[batter].AB,1);
    assert.equal(box.batting.away[batter].H,0);
    // Regla aplicada al ejemplo MLB: la empujada cuenta si la carrera es admitida.
    assert.equal(box.batting.away[batter].RBI,expectedRun);
    assert.equal(box.pitching.home[pitcher].outs,3);
    assert.equal(box.pitching.home[pitcher].R,expectedRun);
    assert.equal(box.pitching.home[pitcher].NP,before.pitchCounts.home+1);
    assert.equal(box.fielding.home.DP,1);
  }
});

test('el doble play de línea habitual conserva su resolución',()=>{
  const before=appealSituation(start());
  const result=play(before,'LINE_DOUBLE_PLAY');
  assert.equal(result.score.away,0);
  assert.equal(result.events.findLast(e=>e.type==='RUNNER_RETIRED').atBase,'first');
  assert.ok(!result.events.some(e=>e.type==='RETOUCH_APPEAL_RESOLVED_B2523'));
});

test('la apelación guionizada rechaza escenarios incompatibles sin tocar la partida',()=>{
  const before=appealSituation(start());
  const loaded=pitch(before,'HBP');
  const pending=applyMatchAction(before,{type:'RESOLVE_PITCH',outcome:'FAIR_CONTACT',demoForcedContact:true});
  const finalBottom=appealSituation(outs(to9top()));
  for(const state of [start(),loaded,pending,outs(before,1),finalBottom]){
    const snapshot=structuredClone(state);
    assert.throws(()=>retouchAppeal(state,'SUSTAINED'),/Apelación guionizada/);
    assert.deepEqual(state,snapshot);
  }
  assert.throws(()=>retouchAppeal(before,'UNKNOWN'),/Resultado de apelación inválido/);
});

const openAppeal=s=>applyMatchAction(s,{type:'OPEN_RETOUCH_APPEAL_B2524'});
const decideAppeal=(s,appeal)=>applyMatchAction(s,{type:'DECIDE_RETOUCH_APPEAL_B2524',appeal});

test('la apelación abierta acredita la captura y deja pendientes la carrera y el tercer out',()=>{
  const before=appealSituation(start());
  const opened=openAppeal(before);
  assert.equal(opened.half,'TOP');
  assert.equal(opened.outs,2);
  assert.deepEqual(opened.score,before.score);
  assert.equal(opened.plateAppearances.away,before.plateAppearances.away+1);
  assert.equal(opened.pitchCounts.home,before.pitchCounts.home+1);
  assert.equal(opened.events.at(-1).type,'RETOUCH_APPEAL_OPENED_B2524');
  const box=buildBoxScore(opened);
  assert.equal(box.pitching.home[opened.activePitchers.home].outs,2);
  assert.equal(box.fielding.home.DP,0);
  assert.equal(box.batting.away[activeBatter(before).playerUid].RBI,0);
});

test('ambas decisiones tras recuperar la apelación coinciden con el box score de la jugada directa',()=>{
  const before=appealSituation(start());
  const opened=assertValidMatch(JSON.parse(JSON.stringify(openAppeal(before))));
  for(const appeal of ['NO_APPEAL','SUSTAINED']){
    const resumed=decideAppeal(opened,appeal);
    const immediate=retouchAppeal(before,appeal);
    for(const key of ['score','innings','pitchCounts','plateAppearances','bases','outs','half'])
      assert.deepEqual(resumed[key],immediate[key]);
    const {eventCount:resumedCount,...resumedBox}=buildBoxScore(resumed);
    const {eventCount:immediateCount,...immediateBox}=buildBoxScore(immediate);
    assert.deepEqual(resumedBox,immediateBox);
    assert.equal(resumedCount,immediateCount+1);
    const resolution=resumed.events.find(e=>e.openedSequence===opened.events.at(-1).sequence);
    assert.equal(resolution.type,'RETOUCH_APPEAL_RESOLVED_B2523');
    assert.throws(()=>decideAppeal(resumed,appeal),/No hay una apelación abierta/);
  }
});

test('durante la apelación se bloquean otras acciones y se rechazan datos corruptos',()=>{
  const before=appealSituation(start());
  const opened=openAppeal(before),snapshot=structuredClone(opened);
  assert.throws(()=>openAppeal(start()),/requiere un out/);
  assert.throws(()=>openAppeal(opened),/Resuelve primero/);
  assert.throws(()=>pitch(opened,'BALL'),/Resuelve primero/);
  assert.throws(()=>action(opened,'PAUSE_MATCH'),/Resuelve primero/);
  assert.throws(()=>decideAppeal(opened,'UNKNOWN'),/Resultado de apelación inválido/);
  assert.throws(()=>decideAppeal(before,'SUSTAINED'),/No hay una apelación abierta/);
  assert.deepEqual(opened,snapshot);
  const corrupt=structuredClone(opened);
  corrupt.events.at(-1).runnerFromThirdUid='otro-corredor';
  assert.ok(validateMatch(corrupt).errors.some(e=>e.includes('Apelación pendiente incoherente')));
});
