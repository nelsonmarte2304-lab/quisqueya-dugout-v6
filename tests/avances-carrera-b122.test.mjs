import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {simulateDemoContact} from '../js/engine/contact-model.js';
import {CAREER_HIT_ADVANCE_MODEL,careerHitAdvanceShift} from '../js/engine/career-hit-advances.js';
import {CAREER_STEAL_MODEL} from '../js/engine/career-steal-ratings.js';
import {activeRepertoirePilot} from '../js/engine/career-repertoires.js';
import {createCareer} from '../js/core/game-state.js';
import {playCareerRound} from '../js/league/career-games.js';
import {validateState} from '../js/storage/validation.js';
import {renderCareerGame} from '../js/ui/career-game-screen.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const runners=catalog.players.filter(p=>p.type!=='P').sort((a,b)=>careerHitAdvanceShift(a.playerUid)-careerHitAdvanceShift(b.playerUid));
const slow=runners[0].playerUid,fast=runners.at(-1).playerUid;
const examples=[
  {hit:'SINGLE',base:'first',field:'firstToThird'},
  {hit:'SINGLE',base:'second',field:'secondScores'},
  {hit:'DOUBLE',base:'first',field:'firstScoresOnDouble'},
];

test('B12.2 ajusta las tres decisiones de avance por velocidad del corredor y mantiene el mismo hit',()=>{
  assert.ok(careerHitAdvanceShift(slow)<0&&careerHitAdvanceShift(fast)>0);
  assert.equal(careerHitAdvanceShift('sin datos'),0);
  for(const {hit,base,field} of examples){
    const simulate=(rngState,playerUid,careerHitAdvances=true)=>simulateDemoContact({
      rngState,bases:{first:null,second:null,third:null,[base]:{playerUid}},outs:0,
      fieldingSide:'away',battingSide:'home',careerHitAdvances,
    });
    let demonstrated=false;
    for(let seed=0;seed<1200;seed++){
      const a=simulate(seed,slow),b=simulate(seed,fast);
      if(a.outcome!==hit||a.advance[field]===b.advance[field])continue;
      assert.equal(b.outcome,hit);
      assert.equal(a.advance[field],false);
      assert.equal(b.advance[field],true);
      assert.equal(a.rngState,b.rngState);
      assert.deepEqual(a.contact,b.contact);
      assert.deepEqual(simulate(seed,'sin datos'),simulate(seed,'sin datos',false));
      demonstrated=true;
      break;
    }
    assert.ok(demonstrated,field);
  }
});

test('B12.2 conserva el historial, coexiste con los otros pilotos y valida los avances del partido',()=>{
  const opts={catalog,decisions};
  const review=new Map(read('revision_roster_b35.json').jugadores.map(player=>[player.id,player]));
  let career=createCareer({...opts,teamId:'licey',managerName:'Prueba B12.2'});
  career.universe.attributeSimulation=activeRepertoirePilot.mode;
  career.universe.stealSimulation=CAREER_STEAL_MODEL;
  const [first,second]=career.universe.rosterCalendar;
  career=playCareerRound(career,first.date,review);
  const previous=career.universe.games;
  career={...career,universe:{...career.universe,hitAdvanceSimulation:CAREER_HIT_ADVANCE_MODEL}};
  career=playCareerRound(career,second.date,review);
  assert.deepEqual(career.universe.games.slice(0,3),previous);
  const games=career.universe.games.slice(3);
  assert.ok(games.every(({model,match})=>model===activeRepertoirePilot.game&&match.careerBaserunning===CAREER_STEAL_MODEL&&match.careerHitAdvances===CAREER_HIT_ADVANCE_MODEL));
  const html=renderCareerGame({fixture:second,result:games[0]},String);
  assert.match(html,/Avances tras hits · Piloto B12.2/);
  assert.match(html,/De primera a home con doble/);
  const imported=JSON.parse(JSON.stringify(career));
  assert.deepEqual(validateState(imported,opts).errors,[]);
  const marked=imported.universe.games.slice(3).flatMap(row=>row.match.events).find(e=>e.extraBase);
  assert.ok(marked);
  marked.extraBase='HOME_RUN';
  assert.equal(validateState(imported,opts).ok,false);
});
