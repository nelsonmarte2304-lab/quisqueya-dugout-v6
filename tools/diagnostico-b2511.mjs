import {readFileSync,writeFileSync} from 'node:fs';
import {makeScoutingMatch} from '../js/engine/scouting-match.js';
import {advanceAutoBatchB2510,makeAutoSessionB2510} from '../js/engine/auto-simulation-b2510.js';
import {validateMatch} from '../js/engine/match-engine.js';
const load=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const catalog=load('data/catalogo_v6_base.json'),scouting=load('data/simulation/perfiles_t061_b25.json');
const physical=load('data/simulation/atributos_fisicos_b255.json'),positions=load('data/simulation/posiciones_secundarias_b257.json');
const report={model:'B2511_T061_DAILY28_AND_BULLPEN',matches:0,finished:0,invalid:0,rosterOver28:0,forcedContacts:0,events:0,pitcherChanges:0,autoPitcherChanges:0,pitcherReentries:0,maxDailyRoster:0,availabilityFalsified:false,notes:'Laboratorio T061: no equivale a prueba de realismo ni a roster real LIDOM.'};
let index=0;
for(const home of catalog.teams)for(const away of catalog.teams){if(home.id===away.id)continue;index++;
 let state=makeScoutingMatch({matchId:`lab-b2511-diagnostic-${index}`,catalog,scouting,physicalData:physical,positionsData:positions,homeTeamId:home.id,awayTeamId:away.id,positioningRules:'B259',experimentalBullpen:true});
 const session=makeAutoSessionB2510(state,'MATCH');let step=0;
 while(state.status!=='FINISHED'&&step<8000){const batch=advanceAutoBatchB2510(state,{session,maxActions:32,manageBullpen:true});state=batch.state;step+=batch.actions;if(batch.done)break;}
 report.matches++;report.finished+=state.status==='FINISHED'?1:0;report.invalid+=validateMatch(state).ok?0:1;
 for(const side of ['home','away']){
   const roster=state.scouting.dailyRosterB2511[side];report.maxDailyRoster=Math.max(report.maxDailyRoster,roster.length);
   if(roster.length>28)report.rosterOver28++;
   const used=state.events.filter(e=>e.type==='PITCHER_CHANGED'&&e.teamUid===state.teams[side].teamUid).map(e=>e.newPitcherUid);
   if(new Set(used).size!==used.length)report.pitcherReentries++;
 }
 report.events+=state.events.length;
 report.forcedContacts+=state.events.filter(e=>e.demoForcedContact).length;
 report.pitcherChanges+=state.events.filter(e=>e.type==='PITCHER_CHANGED').length;
 report.autoPitcherChanges+=state.events.filter(e=>e.type==='PITCHER_CHANGED'&&e.decision==='AUTOMATIC_B2511').length;
}
const path=new URL('../DIAGNOSTICO_BULLPEN_B2511.json',import.meta.url);
writeFileSync(path,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
if(report.finished!==30||report.invalid||report.rosterOver28||report.forcedContacts||report.pitcherReentries)process.exitCode=1;
