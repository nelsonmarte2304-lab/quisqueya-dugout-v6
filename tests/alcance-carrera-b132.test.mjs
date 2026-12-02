import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {simulateDemoContact} from '../js/engine/contact-model.js';
import {CAREER_FIELDING_MODEL,CAREER_RANGE_MODEL,careerOutfieldFielder,careerRangeShift} from '../js/engine/career-fielding.js';
import {createCareer} from '../js/core/game-state.js';
import {playCareerRound} from '../js/league/career-games.js';
import {validateState} from '../js/storage/validation.js';
import {renderCareerGame} from '../js/ui/career-game-screen.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');

test('B13.2 asigna los jardines y convierte un elevado en out con el mismo sorteo',()=>{
  const fielders=catalog.players.filter(p=>p.type!=='P').sort((a,b)=>careerRangeShift(a.playerUid)-careerRangeShift(b.playerUid));
  const weak=fielders[0].playerUid,strong=fielders.at(-1).playerUid;
  const positions=['LF','CF','RF'];
  const lineup=playerUid=>positions.map(position=>({position,playerUid}));
  assert.deepEqual([.08,.36,.67].map(direction=>careerOutfieldFielder(lineup(strong),direction).position),positions);
  assert.ok(careerRangeShift(weak)<0&&careerRangeShift(strong)>0);
  assert.equal(careerRangeShift('sin datos'),0);
  let difference=false,popup=false,homeRun=false;
  for(let rngState=0;rngState<1800&&(!difference||!popup||!homeRun);rngState++){
    const common={rngState,bases:{first:null,second:null,third:null},outs:0,fieldingSide:'away',battingSide:'home',careerRange:true};
    const a=simulateDemoContact({...common,careerInfield:lineup(weak)});
    const b=simulateDemoContact({...common,careerInfield:lineup(strong)});
    if(a.contact.trajectory==='POPUP'){assert.deepEqual(a,b);popup=true;}
    if(a.outcome==='HOME_RUN'){
      assert.equal(b.outcome,'HOME_RUN');
      assert.equal(b.contact.careerOutfieldFielder,undefined);
      homeRun=true;
    }
    if(a.contact.trajectory==='FLY'&&a.outcome!==b.outcome){
      assert.ok(['SINGLE','DOUBLE','TRIPLE'].includes(a.outcome));
      assert.equal(b.outcome,'FLY_OUT');
      assert.deepEqual(a.contact.rolls,b.contact.rolls);
      assert.equal(a.contact.launchAngleDeg,b.contact.launchAngleDeg);
      difference=true;
    }
  }
  assert.ok(difference&&popup&&homeRun);
});

test('B13.2 conserva resultados B13.1 y valida el jardinero asignado en los partidos nuevos',()=>{
  const options={catalog,decisions};
  const review=new Map(read('revision_roster_b35.json').jugadores.map(player=>[player.id,player]));
  let career=createCareer({...options,teamId:'licey',managerName:'Prueba B13.2'});
  career.universe.fieldingSimulation=CAREER_FIELDING_MODEL;
  const [first,second]=career.universe.rosterCalendar;
  career=playCareerRound(career,first.date,review);
  const history=career.universe.games;
  career={...career,universe:{...career.universe,fieldingSimulation:CAREER_RANGE_MODEL}};
  career=playCareerRound(career,second.date,review);
  assert.deepEqual(career.universe.games.slice(0,3),history);
  const game=career.universe.games[3];
  const html=renderCareerGame({fixture:second,result:game},String);
  assert.match(html,/Fildeo en rodados · Piloto B13.2/);
  assert.match(html,/Cobertura de los jardines · Piloto B13.2/);
  const imported=JSON.parse(JSON.stringify(career));
  assert.deepEqual(validateState(imported,options).errors,[]);
  const event=imported.universe.games.slice(3).flatMap(row=>row.match.events)
    .find(e=>e.type==='BALL_IN_PLAY'&&e.contact?.careerOutfieldFielder);
  assert.ok(event);
  event.contact.careerOutfieldFielder.position='SS';
  assert.equal(validateState(imported,options).ok,false);
});
