/** B2.5.18: integración de doble cambio + 30 exhibiciones, sin datos LIDOM oficiales. */
import {readFileSync,writeFileSync} from 'node:fs';
import {makeScoutingMatch} from '../js/engine/scouting-match.js';
import {applyMatchAction,assertValidMatch} from '../js/engine/match-engine.js';
import {eligibleBenchForRoleB2513} from '../js/engine/substitutions-b2513.js';
import {makeAutoSessionB2510,advanceAutoBatchB2510} from '../js/engine/auto-simulation-b2510.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
import {battingOrderHistoryB2515} from '../js/scoring/batting-order-b2515.js';
const load=x=>JSON.parse(readFileSync(new URL('../'+x,import.meta.url),'utf8'));
const cat=load('data/catalogo_v6_base.json'),sc=load('data/simulation/perfiles_t061_b25.json'),ph=load('data/simulation/atributos_fisicos_b255.json'),pos=load('data/simulation/posiciones_secundarias_b257.json'),roles=load('data/simulation/roles_lanzadores_b2512.json');
const match=(home,away,id,innings=1)=>makeScoutingMatch({matchId:id,homeTeamId:home,awayTeamId:away,regulationInnings:innings,catalog:cat,scouting:sc,physicalData:ph,positionsData:pos,pitcherRolesData:roles,positioningRules:'B259',experimentalBullpen:true});
const action=(s,type,extras={})=>applyMatchAction(s,{type,...extras});
function finish(s,limit=15000){
 const session=makeAutoSessionB2510(s,'MATCH');let steps=0;
 while(steps<limit&&s.status!=='FINISHED'){
   const batch=advanceAutoBatchB2510(s,{session,maxActions:32,manageBullpen:true,manageManager:true});
   s=batch.state;steps+=batch.actions;if(batch.done)break;
 }
 if(s.status!=='FINISHED')throw Error('Partido no terminado tras '+steps+' pasos');
 assertValidMatch(JSON.parse(JSON.stringify(s)));
 const box=buildBoxScore(s);
 if(!box.complete||box.battingTotals.home.R!==s.score.home||box.battingTotals.away.R!==s.score.away)throw Error('Box score descuadrado');
 return {s,steps};
}
let games=0,pitches=0,contacts=0,substitutions=0;
for(const h of cat.teams)for(const a of cat.teams)if(h.id!==a.id){
 let s=match(h.id,a.id,`lab-b2518-${h.id}-${a.id}`);
 s=action(s,'SET_MANAGER_AI_B2514',{side:'home',enabled:true});
 s=action(s,'SET_MANAGER_AI_B2514',{side:'away',enabled:true});
 const r=finish(s);games++;pitches+=r.s.events.filter(e=>e.type==='PITCH_RESOLVED').length;
 contacts+=r.s.events.filter(e=>e.type==='CONTACT_COMPLETED').length;
 substitutions+=r.s.events.filter(e=>e.type==='PLAYER_SUBSTITUTED_B2513').length;
}
let s=action(match('licey','aguilas','lab-b2518-double-nine',9),'START_MATCH');
for(let i=0;i<3;i++)s=action(s,'RESOLVE_PLAY',{outcome:'OUT'});
const dh=s.scouting.defensiveAlignments.home.roleToUid.DH;
while(s.teams.home.lineup[s.battingOrderIndex.home].playerUid!==dh)s=action(s,'RESOLVE_PITCH',{outcome:'HBP'});
s=action(s,'RESOLVE_PITCH',{outcome:'HBP'});
for(let i=0;i<3;i++)s=action(s,'RESOLVE_PLAY',{outcome:'OUT'});
s=action(s,'DH_MOVES_TO_FIELD_B2517',{role:'LF'});
const newFielder=eligibleBenchForRoleB2513(s,'home','LF')[0],newPitcher=s.scouting.bullpenB2511.home[0];
if(!newFielder||!newPitcher)throw Error('Faltan suplentes para el doble cambio de diagnóstico');
s=action(s,'DOUBLE_SWITCH_B2518',{role:'LF',fielderUid:newFielder,pitcherUid:newPitcher});
const initial=structuredClone(s),history=battingOrderHistoryB2515(s,buildBoxScore(s),'home');
if(!history.some(x=>x.participants.some(p=>p.playerUid===newPitcher))||
   !history.some(x=>x.participants.some(p=>p.playerUid===newFielder)))throw Error('Doble cambio no aparece en el box score');
const long=finish(s);
const report={block:'2.5.18',simulationOnly:true,officialGameplayEnabled:false,automatedExhibitions:games,
  automatedPitches:pitches,automatedContacts:contacts,automatedPlayerSubstitutions:substitutions,
  doubleSwitchNineInnings:{completed:long.s.status==='FINISHED',steps:long.steps,
    dhRestored:long.s.scouting.advancedSubB2517.dh.home.active,
    eventCount:long.s.events.filter(e=>e.type==='DOUBLE_SWITCH_COMPLETED_B2518').length,
    catcherRegistered:!!long.s.scouting.defensiveAlignments.home.roleToUid.C,
    score:long.s.score,boxScoreValid:true,originalSnapshotValid:!!initial},
  browserVisualVerified:false};
writeFileSync(new URL('../DIAGNOSTICO_B2518.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
