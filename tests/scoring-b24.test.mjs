import test from 'node:test';
import assert from 'node:assert/strict';
import {CAREER_OFFENSE_MODEL} from '../js/engine/career-offense.js';
import {makeDemoMatch,applyMatchAction,validateMatch,pitcherPitchCounts,CAREER_PITCHING_DECISIONS,CAREER_PITCHING_DECISIONS_B93} from '../js/engine/match-engine.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
import {aggregateLabSeason} from '../js/scoring/season-aggregator.js';
import {renderLabScreen,handleLabAction} from '../js/ui/lab-screen.js';
const fresh=(id='lab-scoring-001',regulationInnings=9)=>applyMatchAction(makeDemoMatch({matchId:id,regulationInnings}),{type:'START_MATCH'});
const play=(s,outcome)=>applyMatchAction(s,{type:'RESOLVE_PLAY',outcome});
const pitch=(s,outcome)=>applyMatchAction(s,{type:'RESOLVE_PITCH',outcome});
const runner=(s,outcome)=>applyMatchAction(s,{type:'RUNNER_EVENT',outcome});
const change=(s,uid)=>applyMatchAction(s,{type:'CHANGE_PITCHER',pitcherUid:uid});
const finish=(id='lab-finish-scoring')=>{
 let s=fresh(id,1);
 s=play(s,'HOME_RUN'); // visitan, 1-0
 for(let i=0;i<3;i++)s=play(s,'OUT');
 for(let i=0;i<3;i++)s=play(s,'OUT');
 assert.equal(s.status,'FINISHED');return s;
};
const one=s=>buildBoxScore(s);

test('B2.4 reconstruye box score de triple + elevado sacrificio con RBI, sin mutar partido',()=>{
 let s=fresh();s=play(s,'TRIPLE');s=play(s,'SAC_FLY');const original=structuredClone(s);
 const b=one(s),first=b.batting.away[s.teams.away.lineup[0].playerUid],second=b.batting.away[s.teams.away.lineup[1].playerUid],p=b.pitching.home[s.teams.home.pitcherUid];
 assert.equal(first.AB,1);assert.equal(first.H,1);assert.equal(first.triples,1);assert.equal(first.R,1);assert.equal(first.TB,3);
 assert.equal(second.PA,1);assert.equal(second.AB,0);assert.equal(second.SF,1);assert.equal(second.RBI,1);
 assert.equal(p.H,1);assert.equal(p.R,1);assert.equal(p.ER,1);assert.equal(p.outs,1);assert.equal(p.IP,'0.1');assert.equal(p.ERA,27);
 assert.equal(b.score.away,1);assert.equal(b.battingTotals.away.H,1);assert.deepEqual(s,original);
});
test('boleto con bases llenas asigna RBI, BB y una sola PA al bateador; anota corredor',()=>{
 let s=fresh();for(let i=0;i<3;i++)s=play(s,'SINGLE');const uid=s.teams.away.lineup[3].playerUid;
 for(let i=0;i<4;i++)s=pitch(s,'BALL');const b=one(s);
 assert.equal(s.score.away,1);assert.equal(b.batting.away[uid].BB,1);assert.equal(b.batting.away[uid].AB,0);
 assert.equal(b.batting.away[uid].RBI,1);assert.equal(b.pitching.home[s.teams.home.pitcherUid].BB,1);
});
test('HR con corredor reconoce 2 RBI y un HR permitido, bases totales correctas',()=>{
 let s=play(fresh(),'SINGLE');const uid=s.teams.away.lineup[1].playerUid;
 s=play(s,'HOME_RUN');const b=one(s);
 assert.equal(b.batting.away[uid].RBI,2);assert.equal(b.batting.away[uid].HR,1);assert.equal(b.batting.away[uid].TB,4);
 assert.equal(b.pitching.home[s.teams.home.pitcherUid].HR,1);assert.equal(b.pitching.home[s.teams.home.pitcherUid].R,2);
});
test('GIDP suma AB y GIDP, dos outs del pitcher y cero RBI',()=>{
 let s=play(fresh(),'SINGLE');s=play(s,'DOUBLE_PLAY');const b=one(s);
 const uid=s.teams.away.lineup[1].playerUid;
 assert.equal(b.batting.away[uid].GIDP,1);assert.equal(b.batting.away[uid].AB,1);
 assert.equal(b.pitching.home[s.teams.home.pitcherUid].outs,2);
});
test('robo de base y caught stealing afectan SB/CS sin añadir PA ni pitcheos',()=>{
 let s=play(fresh(),'SINGLE');const r=s.bases.first.playerUid;
 s=runner(s,'STEAL_SECOND');s=runner(s,'CAUGHT_STEALING_THIRD');const b=one(s);
 assert.equal(b.batting.away[r].SB,1);assert.equal(b.batting.away[r].CS,1);
 assert.equal(b.pitching.home[s.teams.home.pitcherUid].outs,1);
 assert.equal(b.battingTotals.away.PA,1);assert.equal(b.pitching.home[s.teams.home.pitcherUid].NP,1);
});
test('error de fildeo con carrera posterior deja ER y ERA pendientes, sin crear hit',()=>{
 let s=fresh();s=play(s,'FIELDING_ERROR');s=play(s,'HOME_RUN');const b=one(s),p=b.pitching.home[s.teams.home.pitcherUid];
 assert.equal(b.fielding.home.E,1);assert.equal(b.battingTotals.away.H,1);
 assert.equal(p.R,2);assert.equal(p.unresolvedER,2);assert.equal(p.ERA,null);assert.ok(b.issues.some(x=>x.includes('ER no determinados')));
});
test('pasada del receptor deja ER posteriores pendientes y no confunde con hit',()=>{
 let s=play(fresh(),'TRIPLE');s=runner(s,'ADVANCE_ON_PASSED_BALL');const b=one(s);
 assert.equal(b.battingTotals.away.H,1);assert.equal(b.pitching.home[s.teams.home.pitcherUid].unresolvedER,1);
 assert.equal(b.battingTotals.away.R,1);
});
test('separación de carreras permitidas por pitcher cuando anota corredor heredado',()=>{
 let s=play(fresh(),'SINGLE'),p1=s.activePitchers.home;s=change(s,'lab_home_relevista_b24');
 s=play(s,'HOME_RUN');const b=one(s);
 assert.equal(b.pitching.home[p1].R,1);assert.equal(b.pitching.home[p1].H,1);
 assert.equal(b.pitching.home.lab_home_relevista_b24.R,1);assert.equal(b.pitching.home.lab_home_relevista_b24.H,1);
 assert.equal(b.pitching.home[p1].NP,1);assert.equal(b.pitching.home.lab_home_relevista_b24.NP,1);
});
test('boleto heredado con conteo 3-1 pertenece al pitcher previo, sin sustituir carreras',()=>{
 let s=fresh();for(const outcome of ['BALL','BALL','BALL','CALLED_STRIKE'])s=pitch(s,outcome);
 const starter=s.activePitchers.home;s=change(s,'lab_home_relevo_3_1');s=pitch(s,'BALL');
 const b=one(s),uid=s.teams.away.lineup[0].playerUid;
 assert.equal(b.pitching.home[starter].BB,1);assert.equal(b.pitching.home.lab_home_relevo_3_1.BB,0);
 assert.equal(s.bases.first.responsiblePitcherUid,starter);assert.equal(b.batting.away[uid].BB,1);
});
test('boleto heredado 2-2 pertenece al relevista, según regla del conteo',()=>{
 let s=fresh();for(const outcome of ['BALL','BALL','CALLED_STRIKE','SWINGING_STRIKE'])s=pitch(s,outcome);
 s=change(s,'lab_home_relevo_2_2');s=pitch(s,'BALL');s=pitch(s,'BALL');const b=one(s);
 assert.equal(b.pitching.home.lab_home_pitcher.BB,0);assert.equal(b.pitching.home.lab_home_relevo_2_2.BB,1);
 assert.equal(s.bases.first.responsiblePitcherUid,'lab_home_relevo_2_2');
});
test('contacto simulado resuelto cuenta un solo lanzamiento en box score',()=>{
 let pending=null;
 for(let i=0;i<100;i++){let s=fresh('lab-pending-b24-'+i);s.rngState=i;s=applyMatchAction(s,{type:'SIMULATE_PITCH'});if(s.pendingContact){pending=s;break;}}
 assert.ok(pending);
 const pitcher=pending.activePitchers.home;
 const resolved=play(pending,'OUT');assert.equal(one(resolved).pitching.home[pitcher].NP,1);
 assert.equal(one(pending).pitching.home[pitcher].NP,1);
});
test('corredor automático de extras genera carrera no limpia y pitcher responsable estadístico',()=>{
 let s=fresh('lab-extras-b24',1);for(let i=0;i<6;i++)s=play(s,'OUT');
 assert.equal(s.inning,2);assert.equal(s.bases.second.automatic,true);
 const field=s.activePitchers.home;s=play(s,'SINGLE');s=play(s,'SINGLE');const b=one(s);
 assert.equal(s.score.away,1);assert.equal(b.pitching.home[field].R,1);assert.equal(b.pitching.home[field].ER,0);
 assert.equal(b.battingTotals.away.R,1);
});
test('guardado legado sin campos RBI permite reconstruir métricas y advierte sobre crédito faltante',()=>{
 let s=play(fresh(),'TRIPLE');s=play(s,'SAC_FLY');const old=structuredClone(s);
 for(const e of old.events){if(e.type==='RUN_SCORED'){delete e.rbiBatterUid;delete e.scoringReason;}}
 assert.equal(validateMatch(old).ok,true);
 const b=one(old);assert.equal(b.battingTotals.away.R,1);assert.equal(b.battingTotals.away.H,1);
 assert.ok(b.issues.some(x=>x.includes('RBI')));
});
test('estados en curso producen box score provisional sin consolidación',()=>{
 const s=fresh();assert.equal(one(s).complete,false);
 assert.throws(()=>aggregateLabSeason([s]),/no se puede consolidar/);
});
test('temporada de laboratorio es idempotente por matchId y recalcula promedios desde acumulados',()=>{
 const oneMatch=finish('lab-finish-1');const twoMatch=finish('lab-finish-2');
 const t=aggregateLabSeason([oneMatch,oneMatch,twoMatch]);
 assert.equal(t.games,2);assert.equal(t.teams.lab_away.W,2);assert.equal(t.teams.lab_home.L,2);
 assert.equal(t.batting.lab_away_b1.H,2);assert.equal(t.batting.lab_away_b1.HR,2);assert.equal(t.batting.lab_away_b1.RBI,2);
 assert.equal(t.pitching.lab_home_pitcher.outs,6);assert.equal(t.pitching.lab_home_pitcher.IP,'2.0');
});
test('dos partidos distintos con mismo ID son conflicto y no mezclan estadísticas',()=>{
 const a=finish('lab-conflict-id'),b=structuredClone(a);b.events[0].type='MODIFIED_EVENT';
 assert.equal(validateMatch(b).ok,true);
 assert.throws(()=>aggregateLabSeason([a,b]),/Conflicto de matchId/);
});
test('UI B2.4 muestra box score, métricas y consolidación deshabilitada en partido en curso',async()=>{
 const model={labMatch:fresh(),labStore:null,labStorageError:null};
 await handleLabAction(model,'lab-play','TRIPLE');await handleLabAction(model,'lab-play-advanced','SAC_FLY');
 const html=renderLabScreen(model);
 assert.match(html,/Box score B2.4/);assert.match(html,/Bateadores ·/);assert.match(html,/Lanzadores ·/);
 assert.match(html,/data-act="lab-consolidate"  disabled/);
 assert.match(html,/BLOQUE 2.4/);
});
test('un intento de consolidar con almacenamiento de laboratorio falso no altera el partido',async()=>{
 const s=finish('lab-save-fake');const model={labMatch:s,labStore:{archiveFinal:async()=>{},getSeasonSummary:async()=>({games:1})},labStorageError:null};
 const clone=structuredClone(s);const msg=await handleLabAction(model,'lab-consolidate');
 assert.match(msg,/consolidado/);assert.equal(model.labSeasonSummary.games,1);assert.deepEqual(s,clone);
});
test('el total de outs del box score del partido terminado coincide con el registro de eventos',()=>{
 const s=finish('lab-finish-outscount'),b=one(s);
 assert.equal(b.pitching.home.lab_home_pitcher.outs,3);assert.equal(b.pitching.away.lab_away_pitcher.outs,3);
 assert.equal(b.decisions.lossStatus,'DERIVED');
});
test('ninguna estadística del laboratorio desbloquea carreras ni altera el RNG',()=>{
 let s=play(fresh(),'HOME_RUN');const seed=s.rngState;const state=structuredClone(s);
 one(s);one(s);assert.equal(s.rngState,seed);assert.deepEqual(s,state);assert.equal(one(s).kind,'LAB_ONLY');
});
test('W, L y SV de un partido completo con abridor elegible y cerrador en ventaja de 1 carrera',()=>{
 let s=fresh('lab-salvamento-completo');
 s=play(s,'HOME_RUN');
 for(let inn=1;inn<=8;inn++){
   for(let n=0;n<3;n++)s=play(s,'OUT'); // visitantes
   for(let n=0;n<3;n++)s=play(s,'OUT'); // locales
 }
 assert.equal(s.inning,9);assert.equal(s.half,'TOP');
 for(let n=0;n<3;n++)s=play(s,'OUT');
 assert.equal(s.half,'BOTTOM');
 s=change(s,'lab_away_closer');
 for(let n=0;n<3;n++)s=play(s,'OUT');
 assert.equal(s.status,'FINISHED');assert.equal(s.winner,'away');
 const b=one(s);
 assert.equal(b.decisions.winStatus,'DERIVED');assert.equal(b.decisions.winnerPitcherUid,'lab_away_pitcher');
 assert.equal(b.decisions.lossStatus,'DERIVED');assert.equal(b.decisions.loserPitcherUid,'lab_home_pitcher');
 assert.equal(b.decisions.saveStatus,'DERIVED_3_RUN_LEAD_AND_INNING');assert.equal(b.decisions.savePitcherUid,'lab_away_closer');
 assert.equal(b.pitching.away.lab_away_pitcher.W,1);assert.equal(b.pitching.away.lab_away_closer.SV,1);
 assert.equal(b.pitching.home.lab_home_pitcher.L,1);
 assert.equal(b.pitching.away.lab_away_pitcher.IP,'8.0');assert.equal(b.pitching.away.lab_away_closer.IP,'1.0');
});
test('wild pitch/passed ball de laboratorio no crea jugador fantasma ni aparenta jugada física completa',()=>{
 let s=play(fresh(),'TRIPLE');s=runner(s,'ADVANCE_ON_WILD_PITCH');
 const b=one(s);
 assert.equal(b.batting.away.UNKNOWN,undefined);assert.ok(b.issues.some(x=>x.includes('sin lanzamiento asociado')));
 assert.equal(b.pitching.home.lab_home_pitcher.WP,1);
});
test('laboratorio ofrece partido corto para probar consolidación sin simular nueve entradas',async()=>{
 const m={labMatch:makeDemoMatch({matchId:'lab-menu-b24'}),labStore:null,labStorageError:null};
 assert.match(renderLabScreen(m),/Partido corto \(1 entrada · DEMO\)/);
 await handleLabAction(m,'lab-new-short');
 assert.equal(m.labMatch.rules.regulationInnings,1);
 assert.match(m.labMatch.matchId,/^lab-demo-/);
 await handleLabAction(m,'lab-start');
 await handleLabAction(m,'lab-play','HOME_RUN');
 for(let i=0;i<6;i++)await handleLabAction(m,'lab-play','OUT');
 assert.equal(m.labMatch.status,'FINISHED');
});

test('B2528 un jonrón de dos carreras desde el empate acredita la victoria al abridor elegible',()=>{
 let s=play(play(fresh(),'SINGLE'),'HOME_RUN');
 assert.deepEqual(s.score,{home:0,away:2});
 for(let i=0;i<54;i++)s=play(s,'OUT');
 const box=buildBoxScore(s);
 assert.equal(box.decisions.winnerPitcherUid,s.teams.away.pitcherUid);
 assert.equal(box.decisions.loserPitcherUid,s.teams.home.pitcherUid);
});

test('B2528 recortar una ventaja a una carrera conserva al ganador, perdedor y salvador',()=>{
 let s=play(play(fresh(),'SINGLE'),'HOME_RUN');
 for(let i=0;i<51;i++)s=play(s,'OUT');
 assert.equal(s.half,'BOTTOM');
 assert.equal(s.inning,9);
 const reliever='lab_away_reliever_audit';
 s=play(change(s,reliever),'HOME_RUN');
 for(let i=0;i<3;i++)s=play(s,'OUT');
 const box=buildBoxScore(JSON.parse(JSON.stringify(s)));
 assert.deepEqual(s.score,{home:1,away:2});
 assert.equal(box.decisions.winnerPitcherUid,s.teams.away.pitcherUid);
 assert.equal(box.decisions.loserPitcherUid,s.teams.home.pitcherUid);
 assert.equal(box.decisions.savePitcherUid,reliever);
});

test('B2528 un boleto heredado en 2-2 se carga al relevista y en 3-2 al saliente',()=>{
 for(const balls of [2,3]){
  let s=fresh();
  for(let i=0;i<balls;i++)s=pitch(s,'BALL');
  for(let i=0;i<2;i++)s=pitch(s,'CALLED_STRIKE');
  const reliever='lab_home_reliever_audit';
  s=change(s,reliever);
  for(let i=balls;i<4;i++)s=pitch(s,'BALL');
  const uid=balls===2?reliever:s.teams.home.pitcherUid;
  assert.equal(s.bases.first.responsiblePitcherUid,uid);
  assert.equal(buildBoxScore(s).pitching.home[uid].BB,1);
 }
});

const careerScoring=match=>({...match,careerOffense:CAREER_OFFENSE_MODEL,careerPitchingDecisions:CAREER_PITCHING_DECISIONS});

test('B9.2 acredita la victoria al único relevista cuando el abridor sale temprano con ventaja',()=>{
  let match=play(fresh('lab-b92-short-starter'),'HOME_RUN');
  for(let out=0;out<21;out++)match=play(match,'OUT');
  assert.equal(one(match).pitching.away.lab_away_pitcher.outs,9);
  match=change(match,'lab_away_reliever');
  while(match.status!=='FINISHED')match=play(match,'OUT');

  const legacy=one(match);
  assert.equal(legacy.decisions.winStatus,'PENDING_OFFICIAL_SCORER');
  const updated=one(careerScoring(match));
  assert.equal(updated.decisions.winnerPitcherUid,'lab_away_reliever');
  assert.equal(updated.pitching.away.lab_away_reliever.W,1);
  assert.equal(updated.pitching.away.lab_away_reliever.SV,0);
  assert.equal(updated.pitching.home.lab_home_pitcher.L,1);
});

test('B9.2 acredita al relevista en un triunfo en el último turno',()=>{
  let match=fresh('lab-b92-walkoff');
  for(let out=0;out<48;out++)match=play(match,'OUT');
  match=change(match,'lab_home_reliever');
  for(let out=0;out<3;out++)match=play(match,'OUT');
  match=careerScoring(play(match,'HOME_RUN'));
  const before=JSON.stringify(match);
  const score=one(JSON.parse(before));
  assert.equal(score.decisions.winnerPitcherUid,'lab_home_reliever');
  assert.equal(score.pitching.home.lab_home_reliever.W,1);
  assert.equal(score.pitching.away.lab_away_pitcher.L,1);
  assert.equal(JSON.stringify(match),before);
});

test('B9.2 deja pendiente la victoria con varios relevistas tras un abridor corto',()=>{
  let match=saveScoring(play(fresh('lab-b92-ambiguous'),'HOME_RUN'));
  for(let out=0;out<21;out++)match=play(match,'OUT');
  match=change(match,'lab_away_first_reliever');
  for(let out=0;out<30;out++)match=play(match,'OUT');
  match=change(match,'lab_away_closer');
  for(let out=0;out<3;out++)match=play(match,'OUT');
  const score=one(careerScoring(match));
  assert.equal(score.decisions.winStatus,'PENDING_OFFICIAL_SCORER');
  assert.equal(score.decisions.saveStatus,'PENDING_WIN_DECISION');
  assert.equal(one(match).decisions.saveStatus,'PENDING_WIN_DECISION');
  assert.equal(Object.values(score.pitching.away).reduce((wins,pitcher)=>wins+pitcher.W,0),0);
});

test('B9.2 conserva pendiente el relevo breve que permitió carreras antes de que tomara la ventaja',()=>{
  let match=fresh('lab-b92-brief');
  for(let out=0;out<37;out++)match=play(match,'OUT');
  assert.equal(match.half,'TOP');
  assert.equal(match.inning,7);
  assert.equal(match.outs,1);
  match=change(match,'lab_home_brief');
  match=play(match,'HOME_RUN');
  for(let out=0;out<2;out++)match=play(match,'OUT');
  match=play(play(match,'SINGLE'),'HOME_RUN');
  for(let out=0;out<3;out++)match=play(match,'OUT');
  match=change(match,'lab_home_successor');
  while(match.status!=='FINISHED')match=play(match,'OUT');
  const box=one(careerScoring(match));
  assert.equal(box.decisions.winStatus,'PENDING_OFFICIAL_SCORER');
  assert.equal(box.pitching.home.lab_home_brief.W,0);
  assert.equal(box.pitching.home.lab_home_successor.W,0);
});

test('B9.2 rechaza una etiqueta desconocida o agregada a un partido del laboratorio',()=>{
  const demo=finish('lab-b92-invalid');
  assert.equal(validateMatch({...demo,careerPitchingDecisions:CAREER_PITCHING_DECISIONS}).ok,false);
  assert.equal(validateMatch({...careerScoring(demo),careerPitchingDecisions:'OTRA'}).ok,false);
});

const saveScoring=match=>({...match,careerOffense:CAREER_OFFENSE_MODEL,
  careerPitchingDecisions:CAREER_PITCHING_DECISIONS_B93});

test('B9.3 concede SV con la carrera del empate cerca aunque el relevista saque un solo out',()=>{
  const cases=[
    {lead:1,runners:0,credited:true},  // Al bate.
    {lead:3,runners:1,credited:true},  // En el círculo de espera.
    {lead:3,runners:0,credited:false}, // Un bateador más allá del círculo.
    {lead:5,runners:3,credited:true},
    {lead:6,runners:3,credited:false},
  ];
  for(const {lead,runners,credited} of cases){
    let match=saveScoring(fresh('lab-b93-tying-run'));
    for(let run=0;run<lead;run++)match=play(match,'HOME_RUN');
    for(let out=0;out<53;out++)match=play(match,'OUT');
    assert.equal(match.half,'BOTTOM');
    assert.equal(match.outs,2);
    for(let runner=0;runner<runners;runner++)match=play(match,'SINGLE');
    match=change(match,'lab_away_closer');
    assert.equal(match.events.at(-1).runnersOnEntry,runners);
    match=play(match,'OUT');
    const box=one(JSON.parse(JSON.stringify(match)));
    assert.equal(box.pitching.away.lab_away_closer.IP,'0.1');
    assert.equal(box.pitching.away.lab_away_closer.SV,Number(credited));
    assert.equal(box.decisions.saveStatus,credited?'DERIVED_TYING_RUN':'NONE_SAVE_CONDITIONS');
    assert.equal(box.decisions.winnerPitcherUid,'lab_away_pitcher');
    const {saveStatus}=one(careerScoring(match)).decisions;
    assert.equal(saveStatus,'PENDING_SAVE_CONTEXT');
  }
});

test('B9.3 concede el salvamento de tres entradas con una ventaja amplia',()=>{
  let match=saveScoring(fresh('lab-b93-long-save'));
  for(let run=0;run<6;run++)match=play(match,'HOME_RUN');
  for(let out=0;out<39;out++)match=play(match,'OUT');
  match=change(match,'lab_away_long_relief');
  while(match.status!=='FINISHED')match=play(match,'OUT');
  const box=one(match);
  assert.equal(box.decisions.saveStatus,'DERIVED_THREE_INNINGS');
  assert.equal(box.pitching.away.lab_away_long_relief.IP,'3.0');
  assert.equal(box.pitching.away.lab_away_long_relief.SV,1);
  assert.equal(one(careerScoring(match)).decisions.saveStatus,'PENDING_EFFECTIVE_THREE_INNINGS');
});

test('B9.3 el lanzador que permite el empate y gana con un walk-off no se lleva el SV',()=>{
  let match=saveScoring(fresh('lab-b93-blown'));
  for(let out=0;out<3;out++)match=play(match,'OUT');
  match=play(match,'HOME_RUN');
  for(let out=0;out<47;out++)match=play(match,'OUT');
  match=change(match,'lab_home_closer');
  match=play(play(play(match,'HOME_RUN'),'OUT'),'HOME_RUN');
  const box=one(match);
  assert.equal(box.decisions.winnerPitcherUid,'lab_home_closer');
  assert.equal(box.decisions.savePitcherUid,null);
  assert.equal(box.pitching.home.lab_home_closer.SV,0);
});

test('B9.3 exige el registro de corredores para los cambios de lanzador nuevos',()=>{
  let match=change(saveScoring(fresh('lab-b93-validation')),'lab_home_relief');
  assert.equal(validateMatch(match).ok,true);
  const altered=structuredClone(match);
  altered.events.at(-1).runnersOnEntry=4;
  assert.equal(validateMatch(altered).ok,false);
  delete altered.events.at(-1).runnersOnEntry;
  assert.equal(validateMatch(altered).ok,false);
  assert.equal(validateMatch(careerScoring(altered)).ok,true);
});

test('B9.4 carga BS al relevista y la carrera al abridor cuando el empate es de un corredor heredado',()=>{
  let match=saveScoring(fresh('lab-b94-inherited'));
  for(let out=0;out<3;out++)match=play(match,'OUT');
  match=play(match,'HOME_RUN');
  for(let out=0;out<47;out++)match=play(match,'OUT');
  match=play(match,'TRIPLE');
  match=change(match,'lab_home_blown_save');
  match=play(play(play(match,'SINGLE'),'OUT'),'HOME_RUN');

  const score=one(JSON.parse(JSON.stringify(match)));
  const starter=score.pitching.home.lab_home_pitcher;
  const relief=score.pitching.home.lab_home_blown_save;
  assert.equal(score.decisions.winnerPitcherUid,relief.playerUid);
  assert.equal(starter.R,1);
  assert.equal(starter.BS,0);
  assert.equal(relief.R,0);
  assert.equal(relief.BS,1);
  assert.equal(relief.SV,0);
  assert.equal(one(careerScoring(match)).pitching.home[relief.playerUid].BS,undefined);
});

test('B9.4 distingue una ventaja amplia de una entrada con el empate en el círculo de espera',()=>{
  for(const [lead,shouldBlow] of [[5,true],[6,false]]){
    let match=saveScoring(fresh('lab-b94-lead'));
    for(let run=0;run<lead;run++)match=play(match,'HOME_RUN');
    for(let out=0;out<53;out++)match=play(match,'OUT');
    for(let onBase=0;onBase<3;onBase++)match=play(match,'SINGLE');
    match=change(match,'lab_away_wide_relief');
    for(let run=0;run<lead-3;run++)match=play(match,'HOME_RUN');
    match=play(match,'OUT');
    if(match.status!=='FINISHED'){
      match=play(match,'HOME_RUN');
      while(match.status!=='FINISHED')match=play(match,'OUT');
    }
    const score=one(match);
    assert.equal(score.pitching.away.lab_away_wide_relief.BS,Number(shouldBlow));
  }
});

test('B9.4 puede acreditar un BS a varios relevistas, incluso con cero outs',()=>{
  let match=saveScoring(play(fresh('lab-b94-both'),'HOME_RUN'));
  for(let out=0;out<51;out++)match=play(match,'OUT');
  match=change(match,'lab_away_first_blown');
  match=play(match,'HOME_RUN');
  match=change(match,'lab_away_after_blown');
  for(let out=0;out<3;out++)match=play(match,'OUT');

  // El corredor automático ayuda a recuperar la ventaja en la décima.
  match=play(match,'SAC_BUNT');
  match=play(match,'SAC_FLY');
  match=play(match,'OUT');
  match=change(match,'lab_away_second_blown');
  match=play(match,'HOME_RUN');
  const score=one(match);
  assert.equal(score.pitching.away.lab_away_first_blown.BS,1);
  assert.equal(score.pitching.away.lab_away_second_blown.BS,1);
  assert.equal(score.pitching.away.lab_away_first_blown.outs,0);
  assert.equal(score.pitching.away.lab_away_second_blown.outs,0);
  assert.equal(score.pitching.home.lab_home_pitcher.BS,0);
});

test('B9.5 acredita dos holds al entregar la ventaja y conserva el salvamento del cerrador',()=>{
  let match=saveScoring(play(fresh('lab-b95-two-holds'),'HOME_RUN'));
  for(let out=0;out<33;out++)match=play(match,'OUT');
  match=change(match,'lab_away_first_hold');
  for(let out=0;out<12;out++)match=play(match,'OUT');
  match=change(match,'lab_away_second_hold');
  for(let out=0;out<6;out++)match=play(match,'OUT');
  match=change(match,'lab_away_save');
  for(let out=0;out<3;out++)match=play(match,'OUT');

  const box=one(JSON.parse(JSON.stringify(match)));
  assert.equal(box.pitching.away.lab_away_pitcher.W,1);
  assert.equal(box.pitching.away.lab_away_pitcher.HLD,0);
  assert.equal(box.pitching.away.lab_away_first_hold.HLD,1);
  assert.equal(box.pitching.away.lab_away_second_hold.HLD,1);
  assert.equal(box.pitching.away.lab_away_save.HLD,0);
  assert.equal(box.pitching.away.lab_away_save.SV,1);
  assert.equal(one(careerScoring(match)).pitching.away.lab_away_first_hold.HLD,null);
});

test('B9.5 conserva el hold del relevo que luego pierde por sus corredores heredados',()=>{
  let match=saveScoring(play(fresh('lab-b95-hold-and-loss'),'HOME_RUN'));
  for(let out=0;out<45;out++)match=play(match,'OUT');
  match=change(match,'lab_away_hold_loss');
  match=play(play(play(match,'OUT'),'SINGLE'),'SINGLE');
  match=change(match,'lab_away_blown');
  match=play(play(play(match,'HOME_RUN'),'OUT'),'OUT');
  for(let out=0;out<3;out++)match=play(match,'OUT');

  const box=one(match);
  const first=box.pitching.away.lab_away_hold_loss,second=box.pitching.away.lab_away_blown;
  assert.equal(first.HLD,1);
  assert.equal(first.L,1);
  assert.equal(first.BS,0);
  assert.equal(second.BS,1);
  assert.equal(second.HLD,0);
});

test('B9.5 exige un out y retiene el hold si la victoria podría corresponder al relevista',()=>{
  let match=saveScoring(play(fresh('lab-b95-short-starter'),'HOME_RUN'));
  for(let out=0;out<21;out++)match=play(match,'OUT');
  match=change(match,'lab_away_no_out');
  match=play(match,'SINGLE');
  match=change(match,'lab_away_candidate');
  for(let out=0;out<30;out++)match=play(match,'OUT');
  match=change(match,'lab_away_closer');
  for(let out=0;out<3;out++)match=play(match,'OUT');

  const box=one(match);
  assert.equal(box.decisions.winStatus,'PENDING_OFFICIAL_SCORER');
  assert.equal(box.pitching.away.lab_away_no_out.HLD,0);
  assert.equal(box.pitching.away.lab_away_candidate.HLD,null);
  assert.equal(box.pitching.away.lab_away_closer.HLD,0);
});
