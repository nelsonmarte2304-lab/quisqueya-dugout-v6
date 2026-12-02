/** Diagnóstico de 30 exhibiciones T-061 con roles y mínimo de tres turnos B2512. */
import {readFileSync,writeFileSync} from 'node:fs';
import {makeScoutingMatch} from '../js/engine/scouting-match.js';
import {makeAutoSessionB2510,advanceAutoBatchB2510} from '../js/engine/auto-simulation-b2510.js';
import {validateMatch} from '../js/engine/match-engine.js';
const load=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const catalog=load('data/catalogo_v6_base.json'),scouting=load('data/simulation/perfiles_t061_b25.json'),physical=load('data/simulation/atributos_fisicos_b255.json'),positions=load('data/simulation/posiciones_secundarias_b257.json'),roles=load('data/simulation/roles_lanzadores_b2512.json');
const report={block:'2.5.12',scope:'LAB_T061_NOT_LIDOM_CAREER',games:0,completed:0,invalid:0,pitcherChanges:0,invalidThreeBatterChanges:0,protectedStarterUsedAsReliever:0,unclassifiedPitchersUsedAsReliever:0,reentries:0,forcedContacts:0,maxRoster:0,errors:[],rotationFatigueImplemented:false};
let index=0;
for(const home of catalog.teams)for(const away of catalog.teams){if(home.id===away.id)continue;
 index++;report.games++;
 try{
  let state=makeScoutingMatch({matchId:`lab-b2512-diagnostic-${index}`,catalog,scouting,physicalData:physical,positionsData:positions,pitcherRolesData:roles,homeTeamId:home.id,awayTeamId:away.id,positioningRules:'B259',experimentalBullpen:true});
  const session=makeAutoSessionB2510(state,'MATCH');let steps=0;
  while(state.status!=='FINISHED'&&steps<10000){const batch=advanceAutoBatchB2510(state,{session,maxActions:32,manageBullpen:true});state=batch.state;steps+=batch.actions;if(batch.done)break;}
  if(state.status==='FINISHED')report.completed++;
  if(!validateMatch(state).ok)report.invalid++;
  for(const side of ['home','away']){
   report.maxRoster=Math.max(report.maxRoster,state.scouting.dailyRosterB2511[side].length);
   const changes=state.events.filter(e=>e.type==='PITCHER_CHANGED'&&e.teamUid===state.teams[side].teamUid);
   if(new Set(changes.map(e=>e.newPitcherUid)).size!==changes.length)report.reentries++;
   report.pitcherChanges+=changes.length;
   for(const e of changes){
    if(e.battersFacedBeforeChange<3&&!e.betweenInningsExemption)report.invalidThreeBatterChanges++;
    if(state.scouting.pitcherUseB2512.protectedRotation[side].includes(e.newPitcherUid))report.protectedStarterUsedAsReliever++;
    if(state.scouting.pitcherUseB2512.roles[e.newPitcherUid]?.classification!=='RELIEVER_REFERENCE')report.unclassifiedPitchersUsedAsReliever++;
   }
  }
  report.forcedContacts+=state.events.filter(e=>e.demoForcedContact).length;
 }catch(e){report.errors.push(`${home.id}-${away.id}: ${e.stack||e.message}`)}
}
writeFileSync(new URL('../DIAGNOSTICO_BULLPEN_B2512.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
if(report.completed!==30||report.invalid||report.errors.length||report.invalidThreeBatterChanges||report.protectedStarterUsedAsReliever||report.unclassifiedPitchersUsedAsReliever||report.reentries||report.forcedContacts||report.maxRoster>28)process.exitCode=1;
