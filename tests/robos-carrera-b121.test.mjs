import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {playCareerRound} from '../js/league/career-games.js';
import {validateState} from '../js/storage/validation.js';
import {renderCareerGame} from '../js/ui/career-game-screen.js';
import {CAREER_STEAL_MODEL,stealProbabilities} from '../js/engine/career-steal-ratings.js';
import {activeRepertoirePilot} from '../js/engine/career-repertoires.js';
import {careerStealDecisions} from '../js/league/career-baserunning.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const uid=name=>catalog.players.find(p=>p.name===name).playerUid;
const aggressive=uid('Cristhian Adames'),standard=uid('Marcell Ozuna');
const play={attempt:.12,success:.75};

test('B12.1 calibra intentos y éxito, y conserva el sorteo del modelo anterior',()=>{
  assert.deepEqual(stealProbabilities(play,'sin datos'),play);
  const high=stealProbabilities(play,aggressive),low=stealProbabilities(play,standard);
  assert.ok(high.attempt>low.attempt&&high.success>low.success);
  const next=s=>(Math.imul(s,1664525)+1013904223)>>>0;
  const seed=Array.from({length:5000},(_,i)=>i).find(s=>{
    const attempt=next(s)/4294967296;
    const success=next(next(s))/4294967296;
    return attempt>=play.attempt&&attempt<high.attempt&&success<high.success;
  });
  assert.ok(Number.isInteger(seed));
  const state={status:'IN_PROGRESS',count:{balls:0,strikes:0},inning:3,half:'TOP',outs:0,
    score:{home:1,away:0},plateAppearances:{home:9,away:10},bases:{first:{playerUid:aggressive},second:null,third:null}};
  assert.equal(careerStealDecisions(seed)(state),null);
  const decide=careerStealDecisions(seed);
  const active={...state,careerBaserunning:CAREER_STEAL_MODEL};
  assert.equal(decide(active),'STEAL_SECOND');
  assert.equal(decide(active),null);
  assert.equal(careerStealDecisions(seed)({...active,bases:{...active.bases,second:{playerUid:standard},third:{playerUid:standard}}}),null);
});

test('B12.1 conserva resultados previos y acepta una carrera con ambos pilotos',()=>{
  const opts={catalog,decisions};
  const review=new Map(read('revision_roster_b35.json').jugadores.map(player=>[player.id,player]));
  let career=createCareer({...opts,teamId:'licey',managerName:'Prueba B12.1'});
  career.universe.attributeSimulation=activeRepertoirePilot.mode;
  const [first,second]=career.universe.rosterCalendar;
  career=playCareerRound(career,first.date,review);
  const history=career.universe.games;
  career={...career,universe:{...career.universe,stealSimulation:CAREER_STEAL_MODEL}};
  career=playCareerRound(career,second.date,review);
  assert.deepEqual(career.universe.games.slice(0,3),history);
  const games=career.universe.games.slice(3);
  assert.ok(games.every(({model,match})=>model===activeRepertoirePilot.game&&match.careerBaserunning===CAREER_STEAL_MODEL));
  const html=renderCareerGame({fixture:second,result:games[0]},String);
  assert.match(html,/Robos con atributos · Piloto B12.1/);
  const roundTrip=JSON.parse(JSON.stringify(career));
  assert.deepEqual(validateState(roundTrip,opts).errors,[]);
  const steal=roundTrip.universe.games.slice(3).flatMap(row=>row.match.events).find(e=>e.type==='RUNNER_EVENT');
  assert.ok(steal);
  delete steal.stealModel;
  assert.equal(validateState(roundTrip,opts).ok,false);
});

