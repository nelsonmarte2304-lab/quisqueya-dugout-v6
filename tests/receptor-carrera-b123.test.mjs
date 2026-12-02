import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {playCareerRound} from '../js/league/career-games.js';
import {validateState} from '../js/storage/validation.js';
import {renderCareerGame} from '../js/ui/career-game-screen.js';
import {CAREER_HIT_ADVANCE_MODEL} from '../js/engine/career-hit-advances.js';
import {CAREER_STEAL_MODEL,CAREER_CATCHER_STEAL_MODEL,careerCatcherUid,stealProbabilities} from '../js/engine/career-steal-ratings.js';
import {careerStealDecisions} from '../js/league/career-baserunning.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const runner=catalog.players.find(p=>p.name==='Cristhian Adames').playerUid;
const play={attempt:.12,success:.75};
const ranked=catalog.players.filter(p=>p.listedPosition==='C').map(({playerUid})=>({playerUid,...stealProbabilities(play,runner,playerUid)}))
  .sort((a,b)=>a.success-b.success);
const strong=ranked[0],weak=ranked.at(-1);

test('B12.3 usa el receptor que está detrás del plato sin cambiar la probabilidad del intento',()=>{
  const base=stealProbabilities(play,runner);
  assert.equal(strong.attempt,base.attempt);
  assert.equal(weak.attempt,base.attempt);
  assert.ok(strong.success<base.success&&base.success<weak.success);
  const next=s=>(Math.imul(s,1664525)+1013904223)>>>0;
  const seed=Array.from({length:9000},(_,i)=>i).find(s=>{
    const attempt=next(s)/4294967296;
    const finish=next(next(s))/4294967296;
    return attempt<base.attempt&&finish>=strong.success&&finish<weak.success;
  });
  assert.ok(Number.isInteger(seed));
  const withCatcher=(playerUid,careerBaserunning)=>({
    careerBaserunning,status:'IN_PROGRESS',count:{balls:0,strikes:0},inning:3,half:'TOP',outs:0,
    score:{home:1,away:0},plateAppearances:{home:9,away:10},bases:{first:{playerUid:runner},second:null,third:null},
    teams:{home:{lineup:[{playerUid,position:'C'}]}},
  });
  assert.equal(careerStealDecisions(seed)(withCatcher(strong.playerUid,CAREER_CATCHER_STEAL_MODEL)),'CAUGHT_STEALING_SECOND');
  assert.equal(careerStealDecisions(seed)(withCatcher(weak.playerUid,CAREER_CATCHER_STEAL_MODEL)),'STEAL_SECOND');
  assert.equal(careerStealDecisions(seed)(withCatcher(strong.playerUid,CAREER_STEAL_MODEL)),
    careerStealDecisions(seed)(withCatcher(weak.playerUid,CAREER_STEAL_MODEL)));
});

test('B12.3 preserva los robos antiguos y valida la identidad del receptor en los nuevos',()=>{
  const options={catalog,decisions};
  const review=new Map(read('revision_roster_b35.json').jugadores.map(player=>[player.id,player]));
  let career=createCareer({...options,teamId:'licey',managerName:'Prueba B12.3'});
  career.universe.stealSimulation=CAREER_STEAL_MODEL;
  career.universe.hitAdvanceSimulation=CAREER_HIT_ADVANCE_MODEL;
  const [first,second]=career.universe.rosterCalendar;
  career=playCareerRound(career,first.date,review);
  const history=career.universe.games;
  career={...career,universe:{...career.universe,stealSimulation:CAREER_CATCHER_STEAL_MODEL}};
  career=playCareerRound(career,second.date,review);
  assert.deepEqual(career.universe.games.slice(0,3),history);
  const games=career.universe.games.slice(3);
  assert.ok(games.every(({match})=>match.careerBaserunning===CAREER_CATCHER_STEAL_MODEL&&match.careerHitAdvances===CAREER_HIT_ADVANCE_MODEL));
  const html=renderCareerGame({fixture:second,result:games[0]},String);
  assert.match(html,/Robos frente al receptor · Piloto B12.3/);
  assert.match(html,/Robos permitidos/);
  const imported=JSON.parse(JSON.stringify(career));
  assert.deepEqual(validateState(imported,options).errors,[]);
  const match=imported.universe.games.slice(3).map(row=>row.match).find(m=>m.events.some(e=>e.type==='RUNNER_EVENT'));
  assert.ok(match);
  const attempt=match.events.find(e=>e.type==='RUNNER_EVENT');
  assert.equal(attempt.catcherUid,careerCatcherUid(match.teams[attempt.half==='TOP'?'home':'away']));
  attempt.catcherUid=careerCatcherUid(match.teams[attempt.half==='TOP'?'away':'home']);
  assert.equal(validateState(imported,options).ok,false);
});

