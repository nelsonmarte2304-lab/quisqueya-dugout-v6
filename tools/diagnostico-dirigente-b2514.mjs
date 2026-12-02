/** Diagnóstico integral reproducible: todas las parejas de franquicias con IA opcional activada. */
import {readFileSync,writeFileSync} from 'node:fs';
import {makeScoutingMatch} from '../js/engine/scouting-match.js';
import {applyMatchAction,validateMatch} from '../js/engine/match-engine.js';
import {makeAutoSessionB2510,advanceAutoBatchB2510} from '../js/engine/auto-simulation-b2510.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
const load=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const catalog=load('data/catalogo_v6_base.json'),scouting=load('data/simulation/perfiles_t061_b25.json'),physical=load('data/simulation/atributos_fisicos_b255.json'),positions=load('data/simulation/posiciones_secundarias_b257.json'),roles=load('data/simulation/roles_lanzadores_b2512.json');
const report={block:'2.5.14',mode:'T061_EXPERIMENTAL_ONLY',games:0,finished:0,invalid:0,automatic:{PH:0,PR:0,DEFENSE:0},
  illegalAvailability:0,reentries:0,illegalCatcher:0,armReductions:0,boxDiscrepancies:0,maxDailyRoster:0,errors:[],
  calibration:'NOT_VALIDATED_TO_LIDOM',officialGameplayEnabled:false};
let index=0;
for(const home of catalog.teams)for(const away of catalog.teams){if(home.id===away.id)continue;
 index++;report.games++;
 try{
  let s=makeScoutingMatch({matchId:`lab-b2514-diagnostic-${index}`,catalog,scouting,physicalData:physical,positionsData:positions,pitcherRolesData:roles,homeTeamId:home.id,awayTeamId:away.id,regulationInnings:1,positioningRules:'B259',experimentalBullpen:true});
  for(const side of ['home','away'])s=applyMatchAction(s,{type:'SET_MANAGER_AI_B2514',side,enabled:true});
  const session=makeAutoSessionB2510(s,'MATCH');let actions=0;
  while(s.status!=='FINISHED'&&actions<12000){const b=advanceAutoBatchB2510(s,{session,maxActions:32,manageManager:true,manageBullpen:true});s=b.state;actions+=b.actions;if(b.done)break;}
  if(s.status==='FINISHED')report.finished++;
  const checked=validateMatch(s);if(!checked.ok){report.invalid++;report.errors.push(`${home.id}/${away.id}: ${checked.errors.join('; ')}`);}
  const box=buildBoxScore(s);
  if(['home','away'].some(side=>box.battingTotals[side].R!==s.score[side]))report.boxDiscrepancies++;
  for(const side of ['home','away']){
   const roster=s.scouting.dailyRosterB2511;report.maxDailyRoster=Math.max(report.maxDailyRoster,roster[side].length);
   report.armReductions+=s.scouting.defensiveAlignments[side].assignments.filter(a=>a.penalty?.armPct>0).length;
   const used=new Set();
   for(const e of s.events.filter(e=>e.type==='PLAYER_SUBSTITUTED_B2513'&&e.side===side)){
    if(used.has(e.toUid))report.reentries++;
    used.add(e.toUid);
    if(e.decision==='AUTOMATIC_B2514'){
     report.automatic[e.kind]++;
     if(!roster[side].includes(e.toUid)||roster.blocked[side][e.toUid])report.illegalAvailability++;
     if(e.role==='C'&&e.newEligibility==='EMERGENCY')report.illegalCatcher++;
    }
   }
  }
 }catch(e){report.errors.push(`${home.id}/${away.id}: ${e.stack||e.message}`);}
}
writeFileSync(new URL('../DIAGNOSTICO_DIRIGENTE_B2514.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
if(report.finished!==30||report.invalid||report.illegalAvailability||report.reentries||report.illegalCatcher||report.armReductions||report.boxDiscrepancies||report.maxDailyRoster>28||report.errors.length)process.exitCode=1;
