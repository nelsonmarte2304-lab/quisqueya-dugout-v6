/** Diagnóstico reproducible de simulaciones LAB B259; no calibración LIDOM. */
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';
import {makeScoutingMatch} from '../js/engine/scouting-match.js';
import {applyMatchAction,validateMatch} from '../js/engine/match-engine.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const load=p=>JSON.parse(readFileSync(resolve(root,p),'utf8'));
const catalog=load('data/catalogo_v6_base.json'),scouting=load('data/simulation/perfiles_t061_b25.json');
const physical=load('data/simulation/atributos_fisicos_b255.json'),positions=load('data/simulation/posiciones_secundarias_b257.json');
const result={block:'2.5.9',simulationMode:'T061_EXPERIMENTAL_ONLY',nonOfficial:true,
 matchups:0,finished:0,contacts:0,outsOnBattedBalls:0,assistsFromFielding:0,
 errorsOnFieldedBalls:0,doublePlayAttempts:0,doublePlayCompleted:0,doublePlayLate:0,
 runnerDecisions:0,runnerAttempts:0,runnerSafe:0,runnerThrownOut:0,runnerHeld:0,
 armPenaltyViolations:0,invalidStates:0,boxScoreRunMismatches:0,failures:[]};
for(const home of catalog.teams)for(const away of catalog.teams)if(home.id!==away.id){
 const id=`lab-b259-diagnostic-${home.id}-${away.id}`;
 try{
  let m=makeScoutingMatch({matchId:id,catalog,scouting,physicalData:physical,positionsData:positions,
    homeTeamId:home.id,awayTeamId:away.id,positioningRules:'B259'});
  m=applyMatchAction(m,{type:'START_MATCH'});
  for(let i=0;i<450&&m.status!=='FINISHED';i++){
   m=applyMatchAction(m,{type:'RESOLVE_PITCH',outcome:'FAIR_CONTACT',demoForcedContact:true});
   m=applyMatchAction(m,{type:'SIMULATE_CONTACT'});
   if(!validateMatch(m).ok){result.invalidStates++;throw Error('Estado inválido tras contacto');}
  }
  if(m.status!=='FINISHED')throw Error('Partido no terminó en 450 contactos');
  const box=buildBoxScore(m);
  for(const side of ['home','away'])if(box.battingTotals[side].R!==m.score[side]){result.boxScoreRunMismatches++;throw Error('Descuadre en anotador');}
  for(const e of m.events){
   if(e.type==='CONTACT_COMPLETED'&&e.contact){
    result.contacts++;
    if(e.contact.positionPenalty&&e.contact.positionPenalty.armPct!==0)result.armPenaltyViolations++;
    if(e.contact.positionPenalty&&e.contact.defensiveRatingsBeforePenalty?.arm!==e.contact.defenderArmDemo)result.armPenaltyViolations++;
   }
   if(e.type==='DEFENSIVE_SEQUENCE'){
    result.outsOnBattedBalls+=e.participants.reduce((s,f)=>s+f.PO,0);
    result.assistsFromFielding+=e.participants.reduce((s,f)=>s+f.A,0);
    result.errorsOnFieldedBalls+=e.participants.reduce((s,f)=>s+f.E,0);
   }
   if(e.type==='DOUBLE_PLAY_DECISION'){
    result.doublePlayAttempts++;
    if(e.completed)result.doublePlayCompleted++;else result.doublePlayLate++;
    if(e.physicalArmPenaltyApplied!==0)result.armPenaltyViolations++;
   }
   if(e.type==='BASE_RUNNING_DECISION'){
    result.runnerDecisions++;
    if(e.choice==='HOLD')result.runnerHeld++;
    else{result.runnerAttempts++;if(e.outcome==='SAFE')result.runnerSafe++;else result.runnerThrownOut++;}
    if(e.armPenaltyApplied!==0)result.armPenaltyViolations++;
   }
  }
  result.matchups++;result.finished++;
 }catch(err){result.failures.push(`${home.id} vs ${away.id}: ${err.message}`);}
}
if(result.invalidStates||result.boxScoreRunMismatches||result.armPenaltyViolations||result.failures.length||result.finished!==30){
 console.error(JSON.stringify(result,null,2));process.exitCode=1;
}else{
 writeFileSync(resolve(root,'DIAGNOSTICO_DEFENSIVO_B259.json'),JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify(result,null,2));
}
