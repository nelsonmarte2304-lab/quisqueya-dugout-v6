import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {playCareerRound} from '../js/league/career-games.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
import {validateState} from '../js/storage/validation.js';
import {CAREER_FIELDING_MODEL,CAREER_RANGE_MODEL} from '../js/engine/career-fielding.js';
import {CAREER_HIT_ADVANCE_MODEL} from '../js/engine/career-hit-advances.js';
import {CAREER_CATCHER_STEAL_MODEL} from '../js/engine/career-steal-ratings.js';
import {activeRepertoirePilot} from '../js/engine/career-repertoires.js';

import {closeRegularSeason,playRegularTiebreak,regularQualification} from '../js/league/regular-qualification.js';
import {careerRoundRobin,playRoundRobinDay,startRoundRobin} from '../js/league/round-robin.js';
import {makeReentryPick,reentryDraftView,simulateReentryTurns,startReentryDraft} from '../js/league/reentry-draft.js';
import {closeRoundRobin,playRoundRobinTiebreak,roundRobinQualification} from '../js/league/round-robin-qualification.js';
import {finalImportDraftView,makeFinalImportPick,simulateFinalImportTurns,startFinalImportDraft} from '../js/league/final-import-draft.js';
import {careerFinalSeries,playFinalGame,startFinalSeries} from '../js/league/final-series.js';

const mode=process.argv[2]??'piloto';
assert.ok(['base','piloto','alcance'].includes(mode),'Indica base, piloto o alcance.');
const model=mode==='alcance'?CAREER_RANGE_MODEL:mode==='piloto'?CAREER_FIELDING_MODEL:undefined;
const rounds=Number(process.argv[3]??50);
assert.ok(Number.isInteger(rounds)&&rounds>=1&&rounds<=50,'Indica de 1 a 50 jornadas.');
const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const review=new Map(read('revision_roster_b35.json').jugadores.map(player=>[player.id,player]));
let career=createCareer({catalog,decisions,teamId:'licey',managerName:'Auditoría B13.1'});
career.universe.attributeSimulation=activeRepertoirePilot.mode;
career.universe.stealSimulation=CAREER_CATCHER_STEAL_MODEL;
career.universe.hitAdvanceSimulation=CAREER_HIT_ADVANCE_MODEL;
if(model)career.universe.fieldingSimulation=model;
for(const {date,round} of career.universe.rosterCalendar.slice(0,rounds)){
  career=playCareerRound(career,date,review);
  if(round%10===0)console.error(mode+' · '+round+' jornadas');
}
const recovered=JSON.parse(JSON.stringify(career));
const validation=validateState(recovered,{catalog,decisions});
assert.ok(validation.ok,JSON.stringify(validation.errors));
const totals={runs:0,errors:0,groundBalls:0,groundErrors:0,assignments:0,airBalls:0,airOuts:0,airAssignments:0};
const scores={};
for(const {match} of recovered.universe.games){
  assert.equal(match.careerFielding,model);
  const box=buildBoxScore(match);
  assert.deepEqual(box.score,match.score);
  scores[match.matchId]=[match.score.away,match.score.home].join('-');
  const errors={home:0,away:0};
  for(const event of match.events){
    if(event.type!=='BALL_IN_PLAY')continue;
    const isError=event.outcome==='FIELDING_ERROR';
    const def=event.half==='TOP'?'home':'away';
    if(isError)errors[def]++;
    if(['LINE','FLY'].includes(event.contact?.trajectory)&&event.outcome!=='HOME_RUN'){
      totals.airBalls++;
      if(['LINE_OUT','FLY_OUT','LINE_DOUBLE_PLAY','SAC_FLY'].includes(event.outcome))totals.airOuts++;
      const outfielder=event.contact.careerOutfieldFielder;
      if(model===CAREER_RANGE_MODEL){
        assert.ok(match.teams[def].lineup.some(p=>p.playerUid===outfielder?.fielderUid&&p.position===outfielder.position));
        totals.airAssignments++;
      }else assert.equal(outfielder,undefined);
    }
    if(event.contact?.trajectory!=='GROUND')continue;
    totals.groundBalls++;
    if(isError)totals.groundErrors++;
    const assignment=event.contact.careerGroundFielder;
    if(mode==='base')assert.equal(assignment,undefined);
    else{
      assert.ok(match.teams[def].lineup.some(p=>p.playerUid===assignment?.fielderUid&&p.position===assignment.position));
      totals.assignments++;
    }
  }
  for(const side of ['away','home']){
    assert.equal(errors[side],box.fielding[side].E);
    totals.errors+=errors[side];
    totals.runs+=match.score[side];
  }
}
assert.equal(Object.keys(scores).length,rounds*3);
let postseason;
if(process.argv.includes('--postemporada')){
  assert.equal(rounds,50,'La postemporada requiere 50 jornadas.');
  let post=closeRegularSeason(recovered);
  while(regularQualification(post).status==='tiebreak')post=playRegularTiebreak(post,review);
  post=startReentryDraft(startRoundRobin(post),review);
  for(let draft=reentryDraftView(post);draft.turn;draft=reentryDraftView(post)){
    post=draft.turn===post.manager.currentTeamUid?makeReentryPick(post,draft.choices[0].playerUid):simulateReentryTurns(post);
  }
  for(const day of careerRoundRobin(post).schedule)post=playRoundRobinDay(post,day.date,review);
  post=closeRoundRobin(post);
  while(roundRobinQualification(post).status==='tiebreak')post=playRoundRobinTiebreak(post,review);
  post=startFinalImportDraft(post,review);
  for(let draft=finalImportDraftView(post);draft.turn;draft=finalImportDraftView(post)){
    post=draft.turn===post.manager.currentTeamUid?makeFinalImportPick(post,draft.choices[0]?.playerUid??null):simulateFinalImportTurns(post);
  }
  post=startFinalSeries(post);
  while(!careerFinalSeries(post).champion)post=playFinalGame(post,careerFinalSeries(post).next.gameId,review);
  const final=careerFinalSeries(post),roundRobin=careerRoundRobin(post).results;
  const checked=validateState(JSON.parse(JSON.stringify(post)),{catalog,decisions});
  assert.ok(checked.ok,JSON.stringify(checked.errors));
  for(const {match} of [...roundRobin.values(),...final.games]){
    assert.equal(match.careerFielding,model);
    assert.deepEqual(buildBoxScore(match).score,match.score);
  }
  postseason={roundRobin:roundRobin.size,final:final.games.length,champion:final.champion};
}
console.log(JSON.stringify({mode,rounds,games:rounds*3,totals,scores,postseason}));

