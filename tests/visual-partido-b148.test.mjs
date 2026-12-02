import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {officialRosterRatings} from '../js/league/official-roster-ratings.js';
import {renderMarketResults} from '../js/ui/market-screen.js';
import {renderTradeDraft} from '../js/ui/trade-draft-screen.js';
import {liveCommentaryFeed} from '../js/ui/career-live-commentary.js';
import {latestFieldPlay,pitchLocation} from '../js/ui/career-live-play.js';

const read=path=>JSON.parse(readFileSync(new URL('../data/'+path,import.meta.url)));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const career=createCareer({managerName:'Visuales',teamId:'licey',catalog,decisions});
const at=(sequence,type,properties)=>({sequence,inning:4,half:'TOP',type,...properties});
const name=uid=>uid;

test('El mercado y ambos lados del intercambio muestran el OVR oficial por UID',()=>{
  const own=career.teams[career.manager.currentTeamUid];
  const rival=Object.values(career.teams).find(team=>team.teamUid!==own.teamUid);
  const [offered,requested]=[own,rival].map(team=>career.players[team.candidatePlayerUids[0]]);
  const html=renderTradeDraft({career,tradeTargetUid:requested.playerUid},String);
  for(const {name,listedPosition,playerUid} of [offered,requested]){
    const {ovr}=officialRosterRatings.profiles[playerUid];
    assert.ok(html.includes(`${name} · ${listedPosition} · OVR ${ovr}`));
  }
  const market=renderMarketResults(career,{query:requested.name,teamUid:rival.teamUid},String,false);
  assert.ok(market.includes(`aria-label="OVR ${officialRosterRatings.profiles[requested.playerUid].ovr}"`));
});

test('Un grand slam conserva el batazo principal y junta solo las carreras que produjo',()=>{
  const events=[
    at(1,'BALL_IN_PLAY',{batterUid:'José',outcome:'HOME_RUN',contact:{sector:'LEFT',trajectory:'FLY'}}),
    ...['Juan','Luis','Pedro','José'].map((runnerUid,i)=>at(i+2,'RUN_SCORED',{runnerUid})),
    at(6,'PLATE_APPEARANCE_ENDED',{batterUid:'José',result:'HOME_RUN'}),
    at(7,'CAREER_INTENTIONAL_WALK',{batterUid:'Carlos'}),
    at(8,'RUN_SCORED',{runnerUid:'Rafael',scoringReason:'WALK'}),
    at(9,'PLATE_APPEARANCE_ENDED',{batterUid:'Carlos',result:'WALK'})
  ];
  const messages=liveCommentaryFeed(events,name);
  assert.match(messages[0],/Grand slam de José.*Juan, Luis, Pedro y José/);
  assert.doesNotMatch(messages[0],/Rafael/);
  assert.equal(messages.filter(message=>message.includes('Juan')).length,1);
  assert.ok(messages.some(message=>message.includes('Rafael')));
});

test('La visualización distingue el guante, el pique y los tiros de un doble play',()=>{
  const events=[
    at(1,'BALL_IN_PLAY',{batterUid:'A',outcome:'DOUBLE_PLAY',contact:{sector:'LEFT',trajectory:'GROUND'}}),
    at(2,'DEFENSIVE_PLAY',{notation:'6-4-3',retired:[{base:'second'},{base:'first'}]})
  ];
  const ground=latestFieldPlay(events);
  assert.match(ground.land,/Picó/);
  assert.equal(ground.throws.length,2);
  assert.deepEqual(ground.throws[0][1],ground.throws[1][0]);
  const caught=latestFieldPlay([at(3,'BALL_IN_PLAY',{batterUid:'B',outcome:'FLY_OUT',contact:{sector:'RIGHT',trajectory:'FLY'}})]);
  assert.equal(caught.caught,true);
  assert.equal(caught.throws.length,0);
  const hit=latestFieldPlay([at(4,'BALL_IN_PLAY',{batterUid:'C',outcome:'SINGLE',
    contact:{sector:'RIGHT',trajectory:'LINE',estimatedDistanceFt:180}})]);
  assert.match(hit.land,/Picó/);
  assert.notDeepEqual(hit.end,caught.end);
});

test('El cuadro refleja la zona registrada incluso con conteos y sorteos extremos',()=>{
  const inBox=({x,y})=>x>=30&&x<=70&&y>=24&&y<=76;
  for(const number of [0,.25,.5,.75,.999999]){
    const pitch={rolls:Array(6).fill(number)};
    assert.ok(inBox(pitchLocation({...pitch,actualZone:'IN_ZONE'})));
    assert.ok(!inBox(pitchLocation({...pitch,actualZone:'OUT_ZONE'})));
  }
  assert.equal(pitchLocation({}),null);
});
