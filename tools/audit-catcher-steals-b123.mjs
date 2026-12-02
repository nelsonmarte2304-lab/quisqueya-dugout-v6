import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {playCareerRound} from '../js/league/career-games.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
import {validateState} from '../js/storage/validation.js';
import {CAREER_HIT_ADVANCE_MODEL} from '../js/engine/career-hit-advances.js';
import {CAREER_STEAL_MODEL,CAREER_CATCHER_STEAL_MODEL,careerCatcherUid} from '../js/engine/career-steal-ratings.js';
import {activeRepertoirePilot} from '../js/engine/career-repertoires.js';

const mode=process.argv[2]??'piloto';
assert.ok(['base','piloto'].includes(mode),'Indica base o piloto.');
const model=mode==='base'?CAREER_STEAL_MODEL:CAREER_CATCHER_STEAL_MODEL;
const rounds=Number(process.argv[3]??50);
assert.ok(Number.isInteger(rounds)&&rounds>=1&&rounds<=50,'Indica de 1 a 50 jornadas.');
const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const review=new Map(read('revision_roster_b35.json').jugadores.map(player=>[player.id,player]));
let career=createCareer({catalog,decisions,teamId:'licey',managerName:'Auditoría B12.3'});
career.universe.attributeSimulation=activeRepertoirePilot.mode;
career.universe.stealSimulation=model;
career.universe.hitAdvanceSimulation=CAREER_HIT_ADVANCE_MODEL;
for(const {date,round} of career.universe.rosterCalendar.slice(0,rounds)){
  career=playCareerRound(career,date,review);
  if(round%10===0)console.error(mode+' · '+round+' jornadas');
}
const recovered=JSON.parse(JSON.stringify(career));
const validation=validateState(recovered,{catalog,decisions});
assert.ok(validation.ok,JSON.stringify(validation.errors));
const totals={runs:0,steals:0,caught:0,withCatcher:0,second:{steals:0,caught:0},third:{steals:0,caught:0}};
const scores={};
for(const entry of recovered.universe.games){
  const {match}=entry;
  assert.equal(entry.model,activeRepertoirePilot.game);
  assert.equal(match.careerBaserunning,model);
  assert.equal(match.careerHitAdvances,CAREER_HIT_ADVANCE_MODEL);
  const box=buildBoxScore(match);
  assert.deepEqual(box.score,match.score);
  scores[match.matchId]=[match.score.away,match.score.home].join('-');
  let steals=0,caught=0;
  for(const event of match.events){
    if(event.type!=='RUNNER_EVENT')continue;
    const count=event.outcome.startsWith('STEAL_')?'steals':'caught';
    if(count==='steals')steals++;
    else caught++;
    totals[event.to][count]++;
    const side=event.half==='TOP'?'home':'away';
    assert.equal(event.catcherUid,mode==='piloto'?careerCatcherUid(match.teams[side]):undefined);
    if(event.catcherUid)totals.withCatcher++;
  }
  const batting=[...Object.values(box.batting.away),...Object.values(box.batting.home)];
  assert.equal(batting.reduce((sum,row)=>sum+row.SB,0),steals);
  assert.equal(batting.reduce((sum,row)=>sum+row.CS,0),caught);
  totals.runs+=match.score.away+match.score.home;
  totals.steals+=steals;
  totals.caught+=caught;
}
if(mode==='piloto')assert.equal(totals.withCatcher,totals.steals+totals.caught);
assert.equal(Object.keys(scores).length,rounds*3);
console.log(JSON.stringify({mode,rounds,games:rounds*3,totals,scores}));

