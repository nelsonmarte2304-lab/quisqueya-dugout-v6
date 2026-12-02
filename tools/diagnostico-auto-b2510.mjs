/** Diagnóstico reproducible del orquestador B2510. No certifica béisbol LIDOM. */
import fs from 'node:fs';
import {makeScoutingMatch} from '../js/engine/scouting-match.js';
import {makeDemoMatch,validateMatch} from '../js/engine/match-engine.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
import {makeAutoSessionB2510,advanceAutoBatchB2510} from '../js/engine/auto-simulation-b2510.js';
const read=p=>JSON.parse(fs.readFileSync(new URL(p,import.meta.url),'utf8'));
const catalog=read('../data/catalogo_v6_base.json'),scouting=read('../data/simulation/perfiles_t061_b25.json'),physical=read('../data/simulation/atributos_fisicos_b255.json'),positions=read('../data/simulation/posiciones_secundarias_b257.json');
function complete(start){let state=start,steps=0;const session=makeAutoSessionB2510(state,'MATCH');while(steps<9000){const b=advanceAutoBatchB2510(state,{session,maxActions:32});state=b.state;steps+=b.actions;if(b.done)break;}return {state,steps};}
const report={block:'2.5.10',model:'B2510_EXISTING_ENGINE_AUTOPLAY_v1',scope:'DEMO y T-061, exclusivamente laboratorio',nonOfficial:true,calibratedForLidom:false,
 exhibitionGames:0,finished:0,validMatches:0,actions:0,pitches:0,contacts:0,forcedContacts:0,armPenaltyViolations:0,boxScoreMismatches:0,errors:[],nineInningDemo:null};
for(const home of catalog.teams)for(const away of catalog.teams)if(home.id!==away.id){
 report.exhibitionGames++;
 try{
  const m=makeScoutingMatch({matchId:`lab-b2510-diagnostic-${home.id}-${away.id}`,catalog,scouting,physicalData:physical,positionsData:positions,homeTeamId:home.id,awayTeamId:away.id,regulationInnings:1,positioningRules:'B259'});
  const {state,steps}=complete(m);report.actions+=steps;
  if(state.status==='FINISHED')report.finished++;
  if(validateMatch(state).ok)report.validMatches++;
  report.pitches+=state.events.filter(e=>e.type==='PITCH_RESOLVED').length;
  report.contacts+=state.events.filter(e=>e.type==='CONTACT_COMPLETED').length;
  report.forcedContacts+=state.events.filter(e=>e.demoForcedContact).length;
  for(const side of ['home','away']){
   report.armPenaltyViolations+=state.scouting.defensiveAlignments[side].assignments.filter(a=>a.penalty?.armPct).length;
   const box=buildBoxScore(state);
   if(box.battingTotals[side].R!==state.score[side]||state.innings[side].reduce((a,b)=>a+b,0)!==state.score[side])report.boxScoreMismatches++;
  }
 }catch(error){report.errors.push(`${home.id}-${away.id}: ${error.message}`);}
}
try{
 const game=makeDemoMatch({matchId:'lab-b2510-diagnostic-9inning',regulationInnings:9});
 const {state,steps}=complete(game);
 report.nineInningDemo={finished:state.status==='FINISHED',innings:state.inning,actions:steps,score:state.score,valid:validateMatch(state).ok,events:state.events.length};
}catch(e){report.errors.push(`9 innings DEMO: ${e.message}`);}
if(report.finished!==30||report.validMatches!==30||report.errors.length||report.armPenaltyViolations||report.forcedContacts||report.boxScoreMismatches||!report.nineInningDemo?.finished||!report.nineInningDemo?.valid)throw Error('Diagnóstico B2510 inválido: '+JSON.stringify(report));
fs.writeFileSync(new URL('../DIAGNOSTICO_AUTO_B2510.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
