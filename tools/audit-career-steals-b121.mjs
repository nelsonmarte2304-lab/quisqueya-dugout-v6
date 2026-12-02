import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {playCareerRound} from '../js/league/career-games.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
import {validateState} from '../js/storage/validation.js';
import {CAREER_STEAL_MODEL} from '../js/engine/career-steal-ratings.js';
import {activeRepertoirePilot} from '../js/engine/career-repertoires.js';

const mode=process.argv[2]??'piloto';
assert.ok(['base','piloto'].includes(mode),'Indica base o piloto.');
const rounds=Number(process.argv[3]??50);
assert.ok(Number.isInteger(rounds)&&rounds>=1&&rounds<=50,'Indica de 1 a 50 jornadas.');
const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const review=new Map(read('revision_roster_b35.json').jugadores.map(player=>[player.id,player]));
let career=createCareer({catalog,decisions,teamId:'licey',managerName:'Auditoría de robos B12.1'});
career.universe.attributeSimulation=activeRepertoirePilot.mode;
if(mode==='piloto')career.universe.stealSimulation=CAREER_STEAL_MODEL;
for(const {date,round} of career.universe.rosterCalendar.slice(0,rounds)){
  career=playCareerRound(career,date,review);
  if(round%10===0)console.error(mode+' · '+round+' jornadas');
}
const recovered=JSON.parse(JSON.stringify(career));
const validation=validateState(recovered,{catalog,decisions});
assert.ok(validation.ok,JSON.stringify(validation.errors));
const totals={runs:0,steals:0,caught:0,second:{steals:0,caught:0},third:{steals:0,caught:0}};
const scores={};
for(const {model,match} of recovered.universe.games){
  assert.equal(model,activeRepertoirePilot.game);
  assert.equal(match.careerBaserunning,mode==='piloto'?CAREER_STEAL_MODEL:undefined);
  const box=buildBoxScore(match);
  scores[match.matchId]=[match.score.away,match.score.home].join('-');
  let steals=0,caught=0;
  for(const event of match.events){
    if(event.type!=='RUNNER_EVENT')continue;
    const count=event.outcome.startsWith('STEAL_')?'steals':'caught';
    if(count==='steals')steals++;
    else caught++;
    totals[event.to][count]++;
  }
  const batting=[...Object.values(box.batting.away),...Object.values(box.batting.home)];
  assert.equal(batting.reduce((sum,row)=>sum+row.SB,0),steals);
  assert.equal(batting.reduce((sum,row)=>sum+row.CS,0),caught);
  totals.runs+=match.score.away+match.score.home;
  totals.steals+=steals;
  totals.caught+=caught;
}
assert.equal(Object.keys(scores).length,rounds*3);
console.log(JSON.stringify({mode,rounds,games:rounds*3,totals,scores}));

