import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {createCareerGameSession,prepareCareerGame} from '../js/league/career-games.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {autoFillUnifiedLineup} from '../js/league/lineup-manager.js';
import {officialRating} from '../js/engine/career-attributes-official.js';
import {renderCareerLive} from '../js/ui/career-live-screen.js';
import {renderLiveField} from '../js/ui/career-live-field.js';
import {
  buildHalfInningTransitionScript,
  buildRadarAnimationScript,
  buildSettledRadarState,
  captureRadarSnapshot,
  DUGOUT_POINTS,
  evaluateRadarFrame,
  resolveDugoutSides,
  STADIUM_BULLPEN_LAYOUTS,
  stadiumHasOutfieldStands
} from '../js/ui/career-live-radar.js';

const read=f=>JSON.parse(readFileSync(new URL('../data/'+f,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json');
const decisions=read('approved/decisiones_protegidas.json');
const review=new Map(read('revision_roster_b35.json').jugadores.map(r=>[r.id,r]));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function setupSession(){
  let career=withDefaultLeagueContracts(createCareer({managerName:'Inmersión PlayCast',teamId:'licey',catalog,decisions}));
  const date=career.universe.rosterCalendar.find(d=>d.games.some(g=>g.homeTeamUid==='team_licey'||g.awayTeamUid==='team_licey')).date;
  career=completeCareerRosters(career,{date,reviewByUid:review}).career;
  career=autoFillUnifiedLineup(career,date);
  const prepared=prepareCareerGame(career,date,review);
  const session=createCareerGameSession(career,prepared);
  return {career,date,prepared,session};
}

test('B14.46-1: Corredores en base muestran su velocidad real (VEL_RUN) en PlayCast y en Corredores Emergentes',()=>{
  const {career,prepared,session}=setupSession();
  const manual={manageOwnBullpen:false,manageOwnSteals:false};
  session.advance('pitch',manual);

  // Colocar a Licey al bate con un corredor en 1ra base
  while(session.state.teams[session.state.half==='TOP'?'away':'home'].teamUid!=='team_licey'){
    session.advance('half',manual);
  }
  const batSide=session.state.half==='TOP'?'away':'home';
  const fieldSide=batSide==='away'?'home':'away';
  const runner=session.state.teams[batSide].lineup[1];
  session.state.bases.first={playerUid:runner.playerUid,responsiblePitcherUid:session.state.activePitchers[fieldSide],automatic:false};

  const expectedVel=officialRating(runner.playerUid,'VEL_RUN')??50;
  const settled=buildSettledRadarState(session.state,uid=>career.players[uid]?.name??uid,{
    bullpenWarmup:session.bullpenWarmup,
    stadiumId:'quisqueya',
    ownSide:batSide
  });
  assert.equal(settled.runners.length,1);
  assert.equal(settled.runners[0].speed,expectedVel);

  const fieldHtml=renderLiveField(session.state,fieldSide,session.state.teams[batSide].lineup[0],uid=>career.players[uid]?.name??uid,esc,{
    bullpenWarmup:session.bullpenWarmup,
    stadiumId:'quisqueya',
    ownSide:batSide
  });
  assert.match(fieldHtml,new RegExp(`data-runner-base="first" data-runner-speed="${expectedVel}"`));
  assert.match(fieldHtml,new RegExp(`VEL ${expectedVel}`));

  const prHtml=renderCareerLive({
    fixture:prepared.fixture,session,teamUid:'team_licey',career,
    choices:{pitchType:'AUTO',target:'EDGE',approach:'NORMAL'},tacticalTab:'pr'
  },esc);
  assert.match(prHtml,new RegExp(`VEL ${expectedVel}`));
});

test('B14.46-2: La IA calienta su propio bullpen en contra y se refleja en PlayCast 2D y Panel de Dugout',()=>{
  const {career,prepared,session}=setupSession();
  const manual={manageOwnBullpen:false,manageOwnSteals:false};
  session.advance('pitch',manual);

  // Avanzar hasta entradas finales o cansar al lanzador rival para activar su bullpen
  for(let i=0;i<18&&session.bullpenWarmup.opponent.activeEntries.length===0;i++){
    session.advance('half',manual);
  }
  const oppWarmup=session.bullpenWarmup.opponent;
  assert.ok(oppWarmup.activeEntries.length>=1,'La IA debe activar al menos un relevista en su bullpen cuando avanza el partido/aprieto');

  const settled=buildSettledRadarState(session.state,uid=>career.players[uid]?.name??uid,{
    bullpenWarmup:session.bullpenWarmup,
    stadiumId:'cibao',
    ownSide:session.bullpenWarmup.ownSide
  });
  assert.ok(settled.opponentBullpenMounds.some(m=>m.pitcher!==null),'Debe reflejarse en opponentBullpenMounds');

  const fieldHtml=renderLiveField(session.state,session.state.half==='TOP'?'home':'away',session.state.teams[session.state.half==='TOP'?'away':'home'].lineup[0],uid=>career.players[uid]?.name??uid,esc,{
    bullpenWarmup:session.bullpenWarmup,
    stadiumId:'cibao',
    ownSide:session.bullpenWarmup.ownSide
  });
  assert.match(fieldHtml,/data-opp-bullpen-slot="(1|2)"/);

  const liveHtml=renderCareerLive({
    fixture:prepared.fixture,session,teamUid:'team_licey',career,
    choices:{pitchType:'AUTO',target:'EDGE',approach:'NORMAL'},tacticalTab:'bullpen'
  },esc);
  assert.match(liveHtml,/Bullpen Rival/);
  assert.match(liveHtml,new RegExp(oppWarmup.activeEntries[0].name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
});

test('B14.46-3: Gradas OF exclusivas del Estadio Cibao, dugouts en 1B/3B y bullpens paralelos a las líneas de foul',()=>{
  assert.equal(stadiumHasOutfieldStands('cibao'),true);
  for(const id of ['quisqueya','tetelo-vargas','julian-javier','francisco-micheli']){
    assert.equal(stadiumHasOutfieldStands(id),false,`El estadio ${id} no debe tener gradas en los jardines`);
  }

  for(const [id,layout] of Object.entries(STADIUM_BULLPEN_LAYOUTS)){
    for(const side of ['away','home']){
      assert.equal(layout[side].mounds.length,2,`${id}.${side} debe tener 2 carriles de bullpen`);
      for(const m of layout[side].mounds){
        const dx=m.plateX-m.x;
        const dy=m.plateY-m.y;
        // Paralelo a las líneas de foul (±45°, es decir |dx| === |dy|) y nunca horizontal hacia el infield
        assert.equal(Math.abs(Math.abs(dx)-Math.abs(dy))<1,true,`${id}.${side} carril ${m.slot} debe ir paralelo a la línea de foul`);
        assert.ok(dy>0,'El carril debe correr a lo largo de la línea de foul');
      }
    }
  }
  assert.ok(DUGOUT_POINTS.away.x<350&&DUGOUT_POINTS.home.x>450,'Dugouts ubicados en territorio foul de 3B y 1B');
});

test('B14.46-4: Caminata al dugout en cambio de entrada, relevo desde bullpen y final épico HR Walk-Off',()=>{
  const {career,prepared,session}=setupSession();
  const manual={manageOwnBullpen:false,manageOwnSteals:false};
  session.advance('pitch',manual);

  // 1) Transición de cambio de entrada hacia/desde el dugout
  const settledBefore=buildSettledRadarState(session.state,uid=>career.players[uid]?.name??uid,{stadiumId:'quisqueya'});
  const transition=buildHalfInningTransitionScript({half:'TOP',defenders:settledBefore.defenders,fieldingTeam:settledBefore.fieldingTeam},settledBefore);
  assert.equal(transition.kind,'INNING_CHANGE');
  assert.equal(transition.outgoingDefenders.length,9);
  assert.equal(transition.incomingDefenders.length,9);
  const frameMid=evaluateRadarFrame(transition,0.5);
  assert.ok(frameMid.transitionActors.length>=9);

  // 2) Relevo desde bullpen (PITCHER_CHANGED)
  const snapBeforeRelief=captureRadarSnapshot(session.state,uid=>career.players[uid]?.name??uid);
  const fakeReliefMatch=structuredClone(session.state);
  const outUid=fakeReliefMatch.activePitchers.home;
  const inUid=fakeReliefMatch.teams.home.pitchingStaff[1].playerUid;
  fakeReliefMatch.activePitchers.home=inUid;
  fakeReliefMatch.events.push({
    eventId:`${fakeReliefMatch.matchId}:${fakeReliefMatch.nextSequence}`,
    sequence:fakeReliefMatch.nextSequence++,
    type:'PITCHER_CHANGED',
    inning:2,
    half:'TOP',
    teamUid:fakeReliefMatch.teams.home.teamUid,
    previousPitcherUid:outUid,
    newPitcherUid:inUid,
    countAtChange:{balls:0,strikes:0},
    batterUid:fakeReliefMatch.teams.away.lineup[0].playerUid
  });
  const reliefScript=buildRadarAnimationScript(snapBeforeRelief,fakeReliefMatch,uid=>career.players[uid]?.name??uid,{stadiumId:'quisqueya'});
  assert.equal(reliefScript.kind,'PITCHER_CHANGE');
  assert.equal(reliefScript.pitcherTransition.outgoing.playerUid,outUid);
  assert.equal(reliefScript.pitcherTransition.incoming.playerUid,inUid);

  // 3) HR Walk-Off mantiene PlayCast visible con duración extendida y botón Guardar resultado
  const walkOffState=structuredClone(session.state);
  walkOffState.inning=9;
  walkOffState.half='BOTTOM';
  walkOffState.score={away:2,home:0};
  const snapWalkOff=captureRadarSnapshot(walkOffState,uid=>career.players[uid]?.name??uid);
  const homeBatter=walkOffState.teams.home.lineup[0];
  walkOffState.score={away:2,home:3};
  walkOffState.status='FINISHED';
  walkOffState.winner='home';
  walkOffState.events.push(
    {
      eventId:`${walkOffState.matchId}:${walkOffState.nextSequence}`,
      sequence:walkOffState.nextSequence++,
      type:'BALL_IN_PLAY',
      inning:9,
      half:'BOTTOM',
      batterUid:homeBatter.playerUid,
      pitcherUid:walkOffState.activePitchers.away,
      outcome:'HOME_RUN',
      contact:{sector:'CENTER',trajectory:'FLY',estimatedDistanceFt:418}
    },
    {
      eventId:`${walkOffState.matchId}:${walkOffState.nextSequence}`,
      sequence:walkOffState.nextSequence++,
      type:'MATCH_FINISHED',
      inning:9,
      half:'BOTTOM',
      winner:'home',
      reason:'WALK_OFF',
      score:{away:2,home:3}
    }
  );
  const walkOffScript=buildRadarAnimationScript(snapWalkOff,walkOffState,uid=>career.players[uid]?.name??uid,{stadiumId:'cibao'});
  assert.equal(walkOffScript.kind,'BATTED');
  assert.equal(walkOffScript.isWalkOff,true);
  assert.equal(walkOffScript.gameFinished,true);
  assert.ok(walkOffScript.baseDurationMs>=2600);
  assert.match(walkOffScript.callout.text,/WALK-OFF JONRÓN/);

  const finalHtml=renderCareerLive({
    fixture:prepared.fixture,
    session:{state:walkOffState,decisions:session.decisions,pitcherCondition:session.pitcherCondition,bullpenWarmup:session.bullpenWarmup},
    teamUid:'team_licey',
    career,
    result:{match:walkOffState},
    choices:{pitchType:'AUTO',target:'EDGE',approach:'NORMAL'}
  },esc);
  assert.match(finalHtml,/id="live-radar-canvas"/,'Debe mantener visible el canvas PlayCast 2D en el Walk-Off');
  assert.match(finalHtml,/data-act="live-save"/,'Debe mostrar el botón para guardar y abrir el Box Score');
  assert.match(finalHtml,/¡WALK-OFF!/);
  assert.equal((finalHtml.match(/data-position=/g)??[]).length,9);
});

test('B14.47: En el Estadio Quisqueya, Licey siempre ocupa 3ra (izquierda) y Escogido 1ra (derecha) sean local o visitante',()=>{
  const {career,session}=setupSession();
  const makeMatch=(awayUid,homeUid)=>{
    const s=structuredClone(session.state);
    s.teams.away.teamUid=awayUid;
    s.teams.away.name=career.teams[awayUid].name;
    s.teams.home.teamUid=homeUid;
    s.teams.home.name=career.teams[homeUid].name;
    return s;
  };

  // 1) Licey HOME vs Aguilas AWAY en Quisqueya -> Licey (home) a la izquierda (3B), Aguilas (away) a la derecha (1B)
  const m1=makeMatch('team_aguilas','team_licey');
  assert.equal(resolveDugoutSides(m1,'quisqueya').home,'left');
  assert.equal(resolveDugoutSides(m1,'quisqueya').away,'right');
  const s1=buildSettledRadarState(m1,uid=>uid,{stadiumId:'quisqueya'});
  assert.equal(s1.dugouts.home.x,DUGOUT_POINTS.away.x);
  assert.equal(s1.dugouts.away.x,DUGOUT_POINTS.home.x);
  assert.ok(s1.allBullpens.home[0].x<200,'Bullpen de Licey en Quisqueya debe ir en el lado izquierdo');
  assert.ok(s1.allBullpens.away[0].x>600,'Bullpen rival frente a Licey en Quisqueya debe ir en el lado derecho');

  // 2) Escogido HOME vs Licey AWAY en Quisqueya -> Licey (away) izquierda, Escogido (home) derecha
  const m2=makeMatch('team_licey','team_escogido');
  assert.equal(resolveDugoutSides(m2,'quisqueya').away,'left');
  assert.equal(resolveDugoutSides(m2,'quisqueya').home,'right');

  // 3) Licey HOME vs Escogido AWAY en Quisqueya -> Licey (home) izquierda, Escogido (away) derecha
  const m3=makeMatch('team_escogido','team_licey');
  assert.equal(resolveDugoutSides(m3,'quisqueya').home,'left');
  assert.equal(resolveDugoutSides(m3,'quisqueya').away,'right');

  // 4) Escogido AWAY vs Licey HOME o Escogido AWAY vs Aguilas? En Quisqueya, Escogido siempre es dueño de 1ra (derecha)
  const m4=makeMatch('team_escogido','team_toros');
  assert.equal(resolveDugoutSides(m4,'quisqueya').away,'right');
  assert.equal(resolveDugoutSides(m4,'quisqueya').home,'left');

  // 5) Fuera del Quisqueya (ej. Estadio Cibao), se cumple visitante=izquierda (3B), local=derecha (1B)
  assert.equal(resolveDugoutSides(m1,'cibao').away,'left');
  assert.equal(resolveDugoutSides(m1,'cibao').home,'right');
});

test('B14.49: app.js importa stadiumForGame desde stadiums.js para avanzar el Play by Play sin ReferenceError',()=>{
  const appSource=readFileSync(new URL('../js/ui/app.js',import.meta.url),'utf8');
  assert.match(appSource,/import\s*\{[^}]*\bstadiumForGame\b[^}]*\}\s*from\s*['"]\.\.\/league\/stadiums\.js['"]/);
  assert.match(appSource,/stadiumForGame\(game\.fixture\)/);
});

