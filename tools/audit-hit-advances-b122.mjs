import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {playCareerRound} from '../js/league/career-games.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
import {validateState} from '../js/storage/validation.js';
import {CAREER_HIT_ADVANCE_MODEL} from '../js/engine/career-hit-advances.js';
import {CAREER_STEAL_MODEL} from '../js/engine/career-steal-ratings.js';
import {activeRepertoirePilot} from '../js/engine/career-repertoires.js';

const mode=process.argv[2]??'piloto';
assert.ok(['base','piloto'].includes(mode),'Indica base o piloto.');
const rounds=Number(process.argv[3]??50);
assert.ok(Number.isInteger(rounds)&&rounds>=1&&rounds<=50,'Indica de 1 a 50 jornadas.');
const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const review=new Map(read('revision_roster_b35.json').jugadores.map(player=>[player.id,player]));
let career=createCareer({catalog,decisions,teamId:'licey',managerName:'Auditoría B12.2'});
career.universe.attributeSimulation=activeRepertoirePilot.mode;
career.universe.stealSimulation=CAREER_STEAL_MODEL;
if(mode==='piloto')career.universe.hitAdvanceSimulation=CAREER_HIT_ADVANCE_MODEL;
for(const {date,round} of career.universe.rosterCalendar.slice(0,rounds)){
  career=playCareerRound(career,date,review);
  if(round%10===0)console.error(mode+' · '+round+' jornadas');
}
const recovered=JSON.parse(JSON.stringify(career));
const validation=validateState(recovered,{catalog,decisions});
assert.ok(validation.ok,JSON.stringify(validation.errors));
const totals={runs:0,firstToThird:0,secondScoringDecisions:0,firstScoringDecisions:0,scoredFromSecond:0,scoredFromFirst:0};
const scores={};
for(const {model,match} of recovered.universe.games){
  assert.equal(model,activeRepertoirePilot.game);
  assert.equal(match.careerBaserunning,CAREER_STEAL_MODEL);
  assert.equal(match.careerHitAdvances,mode==='piloto'?CAREER_HIT_ADVANCE_MODEL:undefined);
  const box=buildBoxScore(match);
  assert.deepEqual(box.score,match.score);
  scores[match.matchId]=[match.score.away,match.score.home].join('-');
  for(const side of ['away','home']){
    assert.equal(box.battingTotals[side].R,match.score[side]);
    totals.runs+=match.score[side];
  }
  for(const event of match.events){
    if(event.type==='RUNNER_ADVANCED'&&event.from==='first'&&event.to==='third'&&event.reason==='SINGLE'){
      assert.equal(event.extraBase,mode==='piloto'?'FIRST_TO_THIRD_SINGLE':undefined);
      totals.firstToThird++;
    }
    if(event.type==='BALL_IN_PLAY'){
      if(event.advanceDecision?.secondScores)totals.secondScoringDecisions++;
      if(event.advanceDecision?.firstScoresOnDouble)totals.firstScoringDecisions++;
    }
    if(event.extraBase==='SECOND_TO_HOME_SINGLE')totals.scoredFromSecond++;
    if(event.extraBase==='FIRST_TO_HOME_DOUBLE')totals.scoredFromFirst++;
  }
}
assert.equal(Object.keys(scores).length,rounds*3);
console.log(JSON.stringify({mode,rounds,games:rounds*3,totals,scores}));

