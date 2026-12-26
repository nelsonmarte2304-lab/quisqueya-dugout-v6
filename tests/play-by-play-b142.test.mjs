import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {careerFixture,careerSeasonResults,createCareerGameSession,playCareerGame,prepareCareerGame,recordCareerGame} from '../js/league/career-games.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
import {validateState} from '../js/storage/validation.js';
import {CAREER_CATCHER_STEAL_MODEL} from '../js/engine/career-steal-ratings.js';
import {CAREER_RANGE_MODEL} from '../js/engine/career-fielding.js';
import {renderCareerGame,renderLiveBoxScore} from '../js/ui/career-game-screen.js';
import {liveCommentary,liveSituation} from '../js/ui/career-live-commentary.js';
import {applyMatchAction} from '../js/engine/match-engine.js';
import {renderCareerLive} from '../js/ui/career-live-screen.js';

const read=path=>JSON.parse(readFileSync(new URL('../data/'+path,import.meta.url)));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const career=createCareer({managerName:'Play by Play',teamId:'licey',catalog,decisions});
const date=career.universe.rosterCalendar[0].date;
const prepared=prepareCareerGame(career,date);

test('Los pasos interactivos sin cambios tácticos conservan el resultado y los eventos de la simulación directa',()=>{
  const session=createCareerGameSession(career,prepared);
  assert.equal(session.state.status,'PRE_GAME');
  assert.equal(session.advance('pitch'),null);
  assert.equal(session.state.events.filter(event=>event.type==='PITCH_RESOLVED').length,1);
  assert.equal(session.state.pendingContact,null);
  session.advance('play');
  assert.ok(session.state.events.some(event=>event.type==='PLATE_APPEARANCE_ENDED'));
  session.advance('half');
  assert.equal(session.state.half,'BOTTOM');
  const result=session.advance('finish');
  assert.deepEqual(result,playCareerGame(career,date).universe.games[0]);
  assert.equal(session.advance('finish'),result);
  assert.equal(career.universe.games.length,0);
});

test('Las decisiones propias se guardan con Box Score válido y sin duplicar partidos anteriores',()=>{
  const played=playCareerGame(career,date);
  const nextDate=career.universe.rosterCalendar[1].date;
  const fixture=careerFixture(played,nextDate);
  const session=createCareerGameSession(played,prepareCareerGame(played,fixture.date));
  for(let i=0;i<3;i++)session.advance('half',{approach:'AGGRESSIVE',target:'CHASE'});
  const result=session.advance('finish');
  assert.notDeepEqual(result.match.events,playCareerGame(played,nextDate).universe.games.at(-1).match.events);
  const updated=recordCareerGame(played,result);
  const restored=JSON.parse(JSON.stringify(updated));
  assert.equal(validateState(restored,{catalog,decisions}).ok,true);
  assert.equal(careerSeasonResults(restored).size,2);
  assert.deepEqual(restored.universe.games[0],played.universe.games[0]);
  assert.deepEqual(buildBoxScore(restored.universe.games[1].match).score,result.match.score);
  assert.throws(()=>recordCareerGame(restored,result),/no se puede guardar/);
});

test('B14.3 dirige lanzamientos, relevos, robos y cambios con el roster de carrera',()=>{
  const managed={...career,universe:{...career.universe,attributeSimulation:'B11.4',
    fieldingSimulation:CAREER_RANGE_MODEL,stealSimulation:CAREER_CATCHER_STEAL_MODEL}};
  const preview=prepareCareerGame(managed,date);
  const session=createCareerGameSession(managed,preview);
  const options={manageOwnBullpen:false,manageOwnSteals:false};
  const called=new Set();
  for(let i=0;i<90&&called.size<6;i++){
    const {pitches,relievers,steals,substitutions}=session.decisions;
    const entry=substitutions.find(entry=>!called.has(entry.kind));
    if(entry){
      const {kind,base,player,choices}=entry;
      session.decide('substitution',{kind,base,role:player.position,playerUid:choices[0].playerUid});
      called.add(kind);
    }else if(relievers.length>1&&!called.has('relief')){
      session.decide('relief',relievers.at(-1).playerUid);
      called.add('relief');
      assert.throws(()=>session.decide('relief',relievers.at(-1).playerUid),/no está disponible/);
    }else if(steals.length&&!called.has('steal')){
      session.decide('steal',steals[0]);
      called.add('steal');
    }else if(pitches.length&&!called.has('pitch')){
      session.advance('pitch',{...options,pitchType:pitches.at(-1)});
      assert.equal(session.state.events.findLast(event=>event.type==='PITCH_RESOLVED').pitch.pitchType,pitches.at(-1));
      called.add('pitch');
    }else session.advance('play',options);
  }
  assert.deepEqual([...called].sort(),['DEFENSE','PH','PR','pitch','relief','steal']);
  const result=session.advance('finish');
  const updated=recordCareerGame(managed,result);
  const validated=validateState(JSON.parse(JSON.stringify(updated)),{catalog,decisions});
  assert.equal(validated.ok,true,JSON.stringify(validated.errors??validated.issues));
  const box=buildBoxScore(result.match);
  const changes=result.match.events.filter(event=>event.type==='CAREER_PLAYER_SUBSTITUTED');
  for(const event of changes){
    assert.ok(box.batting[event.side][event.fromUid]);
    assert.equal(box.batting[event.side][event.toUid].name,event.toName);
  }
  const scoreScreen=renderCareerGame({fixture:preview.fixture,result,technical:false},String);
  for(const event of changes)assert.ok(scoreScreen.includes(event.toName));
  const invalid=structuredClone(updated);
  const manual=invalid.universe.games[0].match.events.find(event=>event.type==='PITCHER_CHANGED'&&event.careerDecision==='MANUAL');
  manual.careerDecision='AUTOMATIC';
  assert.equal(validateState(invalid,{catalog,decisions}).ok,false);
});

test('B14.4 guarda las decisiones tácticas y su efecto con eventos, Box Score y narración coherentes',()=>{
  const managed={...career,universe:{...career.universe,attributeSimulation:'B11.4',
    fieldingSimulation:CAREER_RANGE_MODEL,stealSimulation:CAREER_CATCHER_STEAL_MODEL}};
  const preview=prepareCareerGame(managed,date);
  const session=createCareerGameSession(managed,preview);
  const manual={manageOwnBullpen:false,manageOwnSteals:false};
  assert.throws(()=>session.decide('visit'));
  const called=new Set();
  for(let i=0;i<115&&called.size<4;i++){
    const {visit,hitAndRun,take,intentionalWalk}=session.decisions;
    if(visit&&!called.has('visit')){
      const before=session.state.pitchCounts;
      session.decide('visit');
      assert.deepEqual(session.state.pitchCounts,before);
      assert.throws(()=>session.decide('visit'),/una vez por lanzador/);
      called.add('visit');
    }else if(hitAndRun&&!called.has('hitAndRun')){
      session.decide('call','HIT_AND_RUN');
      called.add('hitAndRun');
    }else if(intentionalWalk&&!called.has('walk')){
      const before=session.state.pitchCounts;
      session.decide('intentional-walk');
      assert.deepEqual(session.state.pitchCounts,before);
      assert.ok(session.state.bases.first);
      called.add('walk');
    }else if(take&&!called.has('take')){
      session.decide('call','TAKE');
      called.add('take');
    }else if(session.state.status==='FINISHED')break;
    else session.advance('play',manual);
  }
  assert.deepEqual([...called].sort(),['hitAndRun','take','visit','walk']);
  const result=session.advance('finish');
  const {events}=result.match;
  const visit=events.find(event=>event.type==='CAREER_MOUND_VISIT');
  const after=events.filter(event=>event.type==='PITCH_RESOLVED'&&event.pitcherUid===visit.pitcherUid&&event.sequence>visit.sequence);
  assert.ok(after.length>=3);
  assert.deepEqual(after.slice(0,3).map(event=>event.pitch.moundVisit),[true,true,undefined]);
  const hitAndRun=events.find(event=>event.careerCall==='HIT_AND_RUN');
  assert.equal(hitAndRun.pitch.swingProbability,1);
  assert.equal(events.find(event=>event.careerCall==='TAKE').pitch.swingProbability,0);
  const saved=recordCareerGame(managed,result);
  assert.equal(validateState(JSON.parse(JSON.stringify(saved)),{catalog,decisions}).ok,true);
  const forged=structuredClone(saved);
  const forgedVisit=forged.universe.games[0].match.events.find(event=>event.type==='CAREER_MOUND_VISIT');
  forgedVisit.teamUid='equipo_distinto';
  assert.equal(validateState(forged,{catalog,decisions}).ok,false);
  assert.match(renderCareerGame({fixture:preview.fixture,result,technical:false},String),/Órdenes del dirigente/);
  assert.match(liveCommentary(visit,()=> 'Lanzador'),/coach de pitcheo.*lomita/);
  const side=result.match.teams.home.teamUid===career.manager.currentTeamUid?'TOP':'BOTTOM';
  const hits=[1,2,3].map(sequence=>({sequence,type:'BALL_IN_PLAY',outcome:'SINGLE',pitcherUid:visit.pitcherUid,inning:4,half:side}));
  const situation=liveSituation({...result.match,inning:4,half:side,status:'IN_PROGRESS',events:hits},
    {ownAtBat:false,pitch:visit.pitcherUid,pitchCount:52,decisions:{visit:true,relievers:[]},name:()=> 'Lanzador'});
  assert.match(situation.title,/Le están dando duro/);
});

test('El bateo y corrido resuelve foul, contacto y tiro del receptor si falla el swing',()=>{
  const session=createCareerGameSession(career,prepared);
  const manual={manageOwnBullpen:false,manageOwnSteals:false};
  for(let i=0;i<70&&!session.decisions.hitAndRun;i++)session.advance('play',manual);
  assert.ok(session.decisions.hitAndRun);
  const state=session.state;
  const seen=new Set();
  for(let seed=0;seed<140&&seen.size<4;seed++){
    const launched=applyMatchAction({...state,rngState:Math.imul(seed,1640531527)>>>0},
      {type:'SIMULATE_PITCH',careerCall:'HIT_AND_RUN'});
    const pitch=launched.events[state.events.length];
    const steal=launched.events.slice(state.events.length).find(event=>event.type==='RUNNER_EVENT');
    if(pitch.outcome==='SWINGING_STRIKE'){
      assert.equal(steal.pitchSequence,pitch.sequence);
      seen.add(steal.outcome);
    }else if(pitch.outcome==='FOUL'){
      assert.equal(steal,undefined);
      assert.deepEqual(launched.bases,state.bases);
      seen.add('FOUL');
    }else if(pitch.outcome==='FAIR_CONTACT'){
      const resolved=applyMatchAction(launched,{type:'SIMULATE_CONTACT'});
      assert.ok(resolved.events.some(event=>event.type==='CONTACT_COMPLETED'&&event.pitchSequence===pitch.sequence));
      seen.add('FAIR_CONTACT');
    }
  }
  assert.deepEqual([...seen].sort(),['CAUGHT_STEALING_SECOND','FAIR_CONTACT','FOUL','STEAL_SECOND']);
});

test('B14.5 actualiza el Box Score en juego y guarda el pitcheo cuidadoso y los toques',()=>{
  const managed={...career,universe:{...career.universe,attributeSimulation:'B11.4',
    fieldingSimulation:CAREER_RANGE_MODEL}};
  const preview=prepareCareerGame(managed,date);
  const session=createCareerGameSession(managed,preview);
  const manual={manageOwnBullpen:false,manageOwnSteals:false};
  assert.match(renderLiveBoxScore(session.state,String),/Box Score en vivo/);
  assert.equal(session.state.events.length,0);
  let askedPitchAround=false,askedBunt=false;
  for(let i=0;i<65&&!(askedPitchAround&&askedBunt);i++){
    const {pitchAround,bunts}=session.decisions;
    if(!askedPitchAround&&pitchAround){
      const start=session.state.events.length;
      session.decide('pitch-around');
      const events=session.state.events.slice(start);
      assert.ok(events.some(event=>event.type==='PLATE_APPEARANCE_ENDED'));
      assert.ok(events.filter(event=>event.type==='PITCH_RESOLVED').every(event=>event.careerDefense==='PITCH_AROUND'));
      askedPitchAround=true;
    }else if(!askedBunt&&bunts.length){
      const length=session.state.events.length;
      session.decide('call',bunts.at(-1));
      askedBunt=session.state.events.slice(length).some(event=>event.type==='CONTACT_COMPLETED'&&event.contact.bunt);
    }else session.advance('play',manual);
  }
  assert.ok(askedBunt&&askedPitchAround);
  const inning=session.state.inning;
  session.advance('inning',manual);
  assert.equal(session.state.inning,inning+1);
  assert.equal(session.state.half,'TOP');
  const html=renderLiveBoxScore(session.state,String);
  assert.match(html,/Carreras.*Hits.*Errores/);
  assert.match(html,/Lanz\./);
  const finalized=session.advance('finish');
  const saved=recordCareerGame(managed,finalized);
  assert.equal(validateState(JSON.parse(JSON.stringify(saved)),{catalog,decisions}).ok,true);
});

test('El toque puede embasar, sacrificar, anotar desde tercera o ponchar con foul',()=>{
  const session=createCareerGameSession(career,prepared);
  for(let i=0;i<65&&!session.decisions.bunts.includes('SAC_BUNT');i++)session.advance('play',{manageOwnSteals:false});
  assert.ok(session.decisions.bunts.includes('SAC_BUNT'));
  const normal=session.state;
  const runner=normal.bases.first??normal.bases.second;
  const squeeze={...normal,bases:{first:null,second:null,third:runner}};
  for(const [call,state,outcome] of [['BUNT_HIT',normal,'SINGLE'],['SAC_BUNT',normal,'SAC_BUNT'],['SAFETY_SQUEEZE',squeeze,'SAC_BUNT']]){
    let resolved;
    for(let i=0;i<200&&!resolved;i++){
      const pitched=applyMatchAction({...state,rngState:Math.imul(i,1640531527)>>>0},{type:'SIMULATE_PITCH',careerCall:call});
      if(pitched.pendingContact){
        const next=applyMatchAction(pitched,{type:'SIMULATE_CONTACT'});
        if(next.events.slice(state.events.length).some(event=>event.type==='BALL_IN_PLAY'&&event.outcome===outcome))resolved=next;
      }
    }
    assert.ok(resolved,call);
    if(call==='SAFETY_SQUEEZE')assert.equal(resolved.score[normal.half==='TOP'?'away':'home'],normal.score[normal.half==='TOP'?'away':'home']+1);
    if(outcome==='SAC_BUNT')assert.ok(resolved.events.slice(state.events.length).some(event=>event.type==='PLATE_APPEARANCE_ENDED'&&event.result==='SAC_BUNT'));
  }
  assert.throws(()=>applyMatchAction(normal,{type:'SIMULATE_PITCH',careerCall:'SAFETY_SQUEEZE'}),/no está disponible/);
  const twoStrike={...normal,count:{balls:0,strikes:2}};
  let foul;
  for(let i=0;i<100&&!foul;i++){
    const pitched=applyMatchAction({...twoStrike,rngState:Math.imul(i,1640531527)>>>0},{type:'SIMULATE_PITCH',careerCall:'BUNT_HIT'});
    if(pitched.events[normal.events.length].outcome==='FOUL')foul=pitched;
  }
  assert.ok(foul.events.slice(normal.events.length).some(event=>event.type==='PLATE_APPEARANCE_ENDED'&&event.result==='STRIKEOUT_SWINGING'));
});

test('B14.6 muestra los nueve defensores y la resistencia baja al lanzar y se recalcula al relevar',()=>{
  const session=createCareerGameSession(career,prepared);
  const manual={manageOwnBullpen:false,manageOwnSteals:false};
  const starting=session.pitcherCondition;
  assert.equal(starting.pitches,0);
  assert.ok(starting.remainingPercent>0);
  session.advance('pitch',manual);
  assert.equal(session.pitcherCondition.pitches,1);
  assert.ok(session.pitcherCondition.remainingPercent<=starting.remainingPercent);
  const rendered=renderCareerLive({fixture:prepared.fixture,session,teamUid:career.manager.currentTeamUid,
    choices:{pitchType:'AUTO',target:'EDGE',approach:'NORMAL'}},String);
  assert.equal((rendered.match(/data-position=/g)??[]).length,9);
  assert.match(rendered,/Resistencia actual/);
  for(let i=0;i<60&&!session.decisions.relievers.length;i++)session.advance('play',manual);
  const reliever=session.decisions.relievers[0];
  assert.ok(reliever);
  session.decide('relief',reliever.playerUid);
  assert.equal(session.pitcherCondition.pitches,0);
  assert.equal(session.pitcherCondition.stamina,reliever.stamina);
  assert.equal(session.pitcherCondition.arrival,reliever.arrival);
  assert.ok(session.pitcherCondition.budget<=45);
});

test('B14.6 concede base intencional en conteo iniciado y registra la carrera forzada con bases llenas',()=>{
  const session=createCareerGameSession(career,prepared);
  const manual={manageOwnBullpen:false,manageOwnSteals:false};
  for(let i=0;i<70&&!(session.decisions.intentionalWalk&&(session.state.count.balls||session.state.count.strikes));i++)
    session.advance('pitch',manual);
  assert.ok(session.decisions.intentionalWalk);
  const before=session.state;
  assert.ok(before.count.balls||before.count.strikes);
  const batting=before.half==='TOP'?'away':'home',fielding=batting==='away'?'home':'away';
  const batter=before.teams[batting].lineup[before.battingOrderIndex[batting]];
  session.decide('intentional-walk');
  assert.deepEqual(session.state.pitchCounts,before.pitchCounts);
  const box=buildBoxScore(session.state);
  assert.equal(box.batting[batting][batter.playerUid].IBB,1);
  assert.equal(box.pitching[fielding][before.activePitchers[fielding]].IBB,1);
  const loaded={...before,bases:Object.fromEntries(['first','second','third'].map((base,index)=>[base,
    {playerUid:before.teams[batting].lineup[(before.battingOrderIndex[batting]+index+1)%9].playerUid,
      responsiblePitcherUid:before.activePitchers[fielding],automatic:false,reachedOnError:false}]))};
  const forced=applyMatchAction(loaded,{type:'CAREER_INTENTIONAL_WALK'});
  assert.equal(forced.score[batting],loaded.score[batting]+1);
  assert.equal(forced.events.findLast(event=>event.type==='CAREER_INTENTIONAL_WALK').forcedRun,true);
  const forcedBox=buildBoxScore(forced);
  assert.equal(forcedBox.batting[batting][batter.playerUid].RBI,1);
  assert.equal(forcedBox.pitching[fielding][before.activePitchers[fielding]].IBB,1);
  const played=session.advance('finish');
  assert.equal(validateState(recordCareerGame(career,played),{catalog,decisions}).ok,true);
});

test('POR BATEAR y PRÓXIMOS usan battingOrderIndex real al iniciar la 2da entrada',()=>{
  const session=createCareerGameSession(career,prepared);
  const manual={manageOwnBullpen:false,manageOwnSteals:false};
  for(let i=0;i<60&&!(session.state.inning===2&&session.state.half==='TOP');i++){
    session.advance('half',manual);
  }
  const st=session.state;
  assert.equal(st.inning,2);
  assert.equal(st.half,'TOP');
  const idx=st.battingOrderIndex.away;
  assert.ok(idx>0,'El índice al abrir la 2da entrada debe avanzar más allá del 1ro del lineup');
  const lineup=st.teams.away.lineup;
  const due0=lineup[idx%lineup.length];
  const due1=lineup[(idx+1)%lineup.length];
  const due2=lineup[(idx+2)%lineup.length];
  const html=renderCareerLive({fixture:prepared.fixture,session,teamUid:career.manager.currentTeamUid,
    choices:{pitchType:'AUTO',target:'EDGE',approach:'NORMAL'}},String);
  const dueStart=html.indexOf('<div class="pbrd-dueup-overlay"');
  const dueEnd=html.indexOf('<div class="pbrd-ondeck-bar">');
  const dueUpSection=dueStart>=0&&dueEnd>dueStart?html.slice(dueStart,dueEnd):html;
  assert.ok(dueUpSection.includes(`1. ${due0.name}`),'POR BATEAR debe iniciar con el bateador real de battingOrderIndex');
  assert.ok(dueUpSection.includes(`2. ${due1.name}`),'POR BATEAR debe mostrar al 2do en turno');
  assert.ok(dueUpSection.includes(`3. ${due2.name}`),'POR BATEAR debe mostrar al 3ro en turno');
  const onDeckBar=html.match(/<div class="pbrd-ondeck-bar">[\s\S]*?<\/div>/)?.[0]??'';
  assert.ok(onDeckBar.includes(due1.name)&&onDeckBar.includes(due2.name),'PRÓXIMOS debe mostrar a los 2 siguientes bateadores reales');
});
