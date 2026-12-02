/** Prueba reproducible B2513: una sustitución PH, una defensiva y 30 encuentros enteros. */
import {readFileSync,writeFileSync} from 'node:fs';
import {makeScoutingMatch} from '../js/engine/scouting-match.js';
import {applyMatchAction,validateMatch} from '../js/engine/match-engine.js';
import {eligibleBenchForRoleB2513} from '../js/engine/substitutions-b2513.js';
import {makeAutoSessionB2510,advanceAutoBatchB2510} from '../js/engine/auto-simulation-b2510.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
const load=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const catalog=load('data/catalogo_v6_base.json'),scouting=load('data/simulation/perfiles_t061_b25.json'),physical=load('data/simulation/atributos_fisicos_b255.json'),positions=load('data/simulation/posiciones_secundarias_b257.json'),roles=load('data/simulation/roles_lanzadores_b2512.json');
const report={block:'2.5.13',scope:'LAB_T061_PROVISIONAL_ONLY',games:0,completed:0,invalid:0,substitutions:0,swaps:0,unfinished:0,mismatchedRuns:0,illegalArmReductions:0,maxDailyRoster:0,errors:[],automaticDefensiveManager:false,officialGameplayEnabled:false};
let count=0;
for(const h of catalog.teams)for(const a of catalog.teams){if(h.id===a.id)continue;
 count++;report.games++;
 try{
  let s=makeScoutingMatch({matchId:`lab-b2513-diagnostic-${count}`,catalog,scouting,physicalData:physical,positionsData:positions,pitcherRolesData:roles,homeTeamId:h.id,awayTeamId:a.id,positioningRules:'B259',experimentalBullpen:true});
  s=applyMatchAction(s,{type:'START_MATCH'});
  const lineup=s.teams.away.lineup,role=s.scouting.defensiveAlignments.away.playerRoles[lineup[0].playerUid];
  const pinch=eligibleBenchForRoleB2513(s,'away',role)[0];
  if(pinch)s=applyMatchAction(s,{type:'SUBSTITUTE_PLAYER_B2513',kind:'PH',playerUid:pinch});
  const defenseUid=eligibleBenchForRoleB2513(s,'home','1B')[0];
  if(defenseUid)s=applyMatchAction(s,{type:'SUBSTITUTE_PLAYER_B2513',kind:'DEFENSE',role:'1B',playerUid:defenseUid});
  s=applyMatchAction(s,{type:'SWAP_DEFENSIVE_POSITIONS_B2513',roleA:'2B',roleB:'SS'});
  const session=makeAutoSessionB2510(s,'MATCH');let actions=0;
  while(s.status!=='FINISHED'&&actions<12000){const batch=advanceAutoBatchB2510(s,{session,maxActions:32,manageBullpen:true});s=batch.state;actions+=batch.actions;if(batch.done)break;}
  report.substitutions+=s.events.filter(e=>e.type==='PLAYER_SUBSTITUTED_B2513').length;
  report.swaps+=s.events.filter(e=>e.type==='DEFENSIVE_POSITIONS_SWAPPED_B2513').length;
  for(const side of ['home','away']){
   report.maxDailyRoster=Math.max(report.maxDailyRoster,s.scouting.dailyRosterB2511[side].length);
   report.illegalArmReductions+=s.scouting.defensiveAlignments[side].assignments.filter(x=>x.penalty?.armPct>0).length;
  }
  if(s.status==='FINISHED')report.completed++;else report.unfinished++;
  if(!validateMatch(s).ok)report.invalid++;
  const box=buildBoxScore(s);
  if(['home','away'].some(side=>box.battingTotals[side].R!==s.score[side]))report.mismatchedRuns++;
 }catch(error){report.errors.push(`${h.id}/${a.id}: ${error.stack||error.message}`);}
}
writeFileSync(new URL('../DIAGNOSTICO_SUSTITUCIONES_B2513.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
if(report.completed!==30||report.invalid||report.unfinished||report.mismatchedRuns||report.illegalArmReductions||report.errors.length||report.maxDailyRoster>28||report.swaps!==30)process.exitCode=1;
