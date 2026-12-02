import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {playCareerRound} from '../js/league/career-games.js';
import {validateState} from '../js/storage/validation.js';
import {renderCareerGame} from '../js/ui/career-game-screen.js';
import {CAREER_CATCHER_STEAL_MODEL} from '../js/engine/career-steal-ratings.js';
import {careerStealDecisions} from '../js/league/career-baserunning.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');

test('B12.4 cambia los intentos del equipo dirigido y conserva el sorteo rival ante las mismas oportunidades',()=>{
  const simulate=style=>{
    const decide=careerStealDecisions(73930);
    const results={TOP:[],BOTTOM:[]};
    for(let turn=0;turn<320;turn++){
      for(const half of ['TOP','BOTTOM']){
        const state={status:'IN_PROGRESS',count:{balls:0,strikes:0},inning:3,half,outs:0,
          score:{away:0,home:0},plateAppearances:{away:turn,home:turn},
          bases:{first:{playerUid:'sin datos'},second:null,third:null},
          teams:{home:{teamUid:'equipo-dirigido'},away:{teamUid:'rival'}},
          ...(style?{careerStealStrategy:{style,teamUid:'equipo-dirigido'}}:{})};
        results[half].push(decide(state));
      }
    }
    return results;
  };
  const balanced=simulate(),conservative=simulate('conservative'),aggressive=simulate('aggressive');
  assert.deepEqual(conservative.TOP,balanced.TOP);
  assert.deepEqual(aggressive.TOP,balanced.TOP);
  const total=run=>run.BOTTOM.filter(Boolean).length;
  assert.ok(total(conservative)<total(balanced)&&total(balanced)<total(aggressive));
  for(const [turn,outcome] of balanced.BOTTOM.entries()){
    if(outcome)assert.equal(aggressive.BOTTOM[turn],outcome);
  }
});

test('B12.4 mantiene los partidos previos y registra la estrategia en un solo equipo',()=>{
  const options={catalog,decisions};
  const review=new Map(read('revision_roster_b35.json').jugadores.map(player=>[player.id,player]));
  let career=createCareer({...options,teamId:'licey',managerName:'Prueba B12.4'});
  const teamUid=career.manager.currentTeamUid;
  career.universe.stealSimulation=CAREER_CATCHER_STEAL_MODEL;
  const [first,second]=career.universe.rosterCalendar;
  career=playCareerRound(career,first.date,review);
  const history=career.universe.games;
  career={...career,manager:{...career.manager,stealStrategy:'aggressive'}};
  career=playCareerRound(career,second.date,review);
  assert.deepEqual(career.universe.games.slice(0,3),history);
  const newGames=career.universe.games.slice(3);
  const controlled=newGames.find(({match})=>match.careerStealStrategy);
  assert.deepEqual(controlled.match.careerStealStrategy,{teamUid,style:'aggressive'});
  assert.equal(newGames.filter(({match})=>match.careerStealStrategy).length,1);
  const managedHalf=controlled.match.teams.home.teamUid===teamUid?'BOTTOM':'TOP';
  for(const event of controlled.match.events.filter(e=>e.type==='RUNNER_EVENT')){
    assert.equal(event.stealStyle,event.half===managedHalf?'aggressive':undefined);
  }
  assert.match(renderCareerGame({fixture:second,result:controlled},String),/Estrategia de robos · Tigres del Licey · Agresiva/);
  const imported=JSON.parse(JSON.stringify(career));
  assert.deepEqual(validateState(imported,options).errors,[]);
  imported.manager.stealStrategy='desconocida';
  assert.ok(validateState(imported,options).errors.some(e=>e.code==='STEAL_STRATEGY'));
  imported.manager.stealStrategy='balanced';
  const game=imported.universe.games.find(row=>row.match.careerStealStrategy);
  game.match.careerStealStrategy.teamUid='equipo-ajeno';
  assert.equal(validateState(imported,options).ok,false);
});

