import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {simulateDemoContact} from '../js/engine/contact-model.js';
import {CAREER_FIELDING_MODEL,careerGroundFielder,careerGroundErrorShift} from '../js/engine/career-fielding.js';
import {CAREER_CATCHER_STEAL_MODEL} from '../js/engine/career-steal-ratings.js';
import {createCareer} from '../js/core/game-state.js';
import {playCareerRound} from '../js/league/career-games.js';
import {validateState} from '../js/storage/validation.js';
import {renderCareerGame} from '../js/ui/career-game-screen.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const fielders=catalog.players.filter(p=>p.type!=='P').sort((a,b)=>careerGroundErrorShift(a.playerUid)-careerGroundErrorShift(b.playerUid));
const strong=fielders[0].playerUid,weak=fielders.at(-1).playerUid;
const positions=['3B','SS','2B','1B'];
const infield=uid=>positions.map(position=>({position,playerUid:uid}));

test('B13.1 asigna rodados por dirección y usa Fildeo en la probabilidad de error',()=>{
  assert.deepEqual([.04,.18,.50,.83].map(roll=>careerGroundFielder(infield(strong),roll).position),positions);
  assert.ok(careerGroundErrorShift(strong)<0&&careerGroundErrorShift(weak)>0);
  assert.equal(careerGroundErrorShift('sin datos'),0);
  const simulate=(rngState,careerInfield)=>simulateDemoContact({rngState,bases:{first:null,second:null,third:null},
    outs:0,fieldingSide:'away',battingSide:'home',careerInfield});
  let difference=false,otherTrajectory=false;
  for(let seed=0;seed<1400&&(!difference||!otherTrajectory);seed++){
    const base=simulate(seed,null),a=simulate(seed,infield(strong)),b=simulate(seed,infield(weak));
    if(base.contact.trajectory!=='GROUND'){
      assert.deepEqual(a,base);
      assert.deepEqual(b,base);
      otherTrajectory=true;
    }else if(a.outcome!==b.outcome){
      assert.equal(a.outcome,'GROUND_OUT');
      assert.equal(b.outcome,'FIELDING_ERROR');
      assert.equal(a.rngState,b.rngState);
      assert.deepEqual(a.contact.rolls,b.contact.rolls);
      assert.equal(a.contact.careerGroundFielder.fielderUid,strong);
      assert.equal(b.contact.careerGroundFielder.fielderUid,weak);
      difference=true;
    }
  }
  assert.ok(difference&&otherTrajectory);
});

test('B13.1 conserva partidos anteriores y valida al defensor del rodado en los nuevos',()=>{
  const options={catalog,decisions};
  const review=new Map(read('revision_roster_b35.json').jugadores.map(player=>[player.id,player]));
  let career=createCareer({...options,teamId:'licey',managerName:'Prueba B13.1'});
  career.manager.stealStrategy='aggressive';
  career.universe.stealSimulation=CAREER_CATCHER_STEAL_MODEL;
  const [first,second]=career.universe.rosterCalendar;
  career=playCareerRound(career,first.date,review);
  const history=career.universe.games;
  career={...career,universe:{...career.universe,fieldingSimulation:CAREER_FIELDING_MODEL}};
  career=playCareerRound(career,second.date,review);
  assert.deepEqual(career.universe.games.slice(0,3),history);
  const games=career.universe.games.slice(3);
  assert.ok(games.every(({match})=>match.careerFielding===CAREER_FIELDING_MODEL&&match.careerBaserunning===CAREER_CATCHER_STEAL_MODEL));
  const html=renderCareerGame({fixture:second,result:games[0]},String);
  assert.match(html,/Fildeo en rodados · Piloto B13.1/);
  assert.match(html,/Rodados asignados/);
  const imported=JSON.parse(JSON.stringify(career));
  assert.deepEqual(validateState(imported,options).errors,[]);
  const ball=imported.universe.games.slice(3).flatMap(row=>row.match.events).find(e=>e.type==='BALL_IN_PLAY'&&e.contact?.careerGroundFielder);
  assert.ok(ball);
  ball.contact.careerGroundFielder.fielderUid='defensor-ajeno';
  assert.equal(validateState(imported,options).ok,false);
});
