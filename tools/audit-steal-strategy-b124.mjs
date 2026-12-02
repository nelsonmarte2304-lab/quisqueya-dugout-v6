import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {playCareerRound} from '../js/league/career-games.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
import {validateState} from '../js/storage/validation.js';
import {CAREER_HIT_ADVANCE_MODEL} from '../js/engine/career-hit-advances.js';
import {CAREER_CATCHER_STEAL_MODEL} from '../js/engine/career-steal-ratings.js';
import {isCareerStealStrategy} from '../js/engine/career-steal-strategy.js';
import {activeRepertoirePilot} from '../js/engine/career-repertoires.js';

const style=process.argv[2]??'balanced';
assert.ok(isCareerStealStrategy(style),'Indica conservative, balanced o aggressive.');
const rounds=Number(process.argv[3]??50);
assert.ok(Number.isInteger(rounds)&&rounds>=1&&rounds<=50,'Indica de 1 a 50 jornadas.');
const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const review=new Map(read('revision_roster_b35.json').jugadores.map(player=>[player.id,player]));
let career=createCareer({catalog,decisions,teamId:'licey',managerName:'Auditoría B12.4'});
const teamUid=career.manager.currentTeamUid;
career.manager.stealStrategy=style;
career.universe.attributeSimulation=activeRepertoirePilot.mode;
career.universe.stealSimulation=CAREER_CATCHER_STEAL_MODEL;
career.universe.hitAdvanceSimulation=CAREER_HIT_ADVANCE_MODEL;
for(const {date,round} of career.universe.rosterCalendar.slice(0,rounds)){
  career=playCareerRound(career,date,review);
  if(round%10===0)console.error(style+' · '+round+' jornadas');
}
const recovered=JSON.parse(JSON.stringify(career));
const validation=validateState(recovered,{catalog,decisions});
assert.ok(validation.ok,JSON.stringify(validation.errors));
const totals={managedGames:0,managedRuns:0,managedSteals:0,managedCaught:0,restSteals:0,restCaught:0};
const scores={};
for(const {match} of recovered.universe.games){
  const box=buildBoxScore(match);
  assert.deepEqual(box.score,match.score);
  scores[match.matchId]=[match.score.away,match.score.home].join('-');
  const sides=['away','home'];
  const managed=sides.find(side=>match.teams[side].teamUid===teamUid);
  const recorded=managed&&style!=='balanced'?{teamUid,style}:undefined;
  assert.deepEqual(match.careerStealStrategy,recorded);
  if(managed){
    totals.managedGames++;
    totals.managedRuns+=match.score[managed];
  }
  for(const side of sides){
    const batting=Object.values(box.batting[side]);
    const steals=batting.reduce((sum,row)=>sum+row.SB,0);
    const caught=batting.reduce((sum,row)=>sum+row.CS,0);
    const attempts=match.events.filter(event=>event.type==='RUNNER_EVENT'&&event.half===(side==='away'?'TOP':'BOTTOM'));
    assert.equal(steals,attempts.filter(event=>event.outcome.startsWith('STEAL_')).length);
    assert.equal(caught,attempts.length-steals);
    const group=side===managed?'managed':'rest';
    totals[group+'Steals']+=steals;
    totals[group+'Caught']+=caught;
  }
  for(const event of match.events){
    if(event.type!=='RUNNER_EVENT')continue;
    assert.equal(event.stealStyle,recorded&&(event.half==='TOP'?'away':'home')===managed?style:undefined);
  }
}
assert.equal(totals.managedGames,rounds);
assert.equal(Object.keys(scores).length,rounds*3);
console.log(JSON.stringify({style,rounds,games:rounds*3,totals,scores}));

