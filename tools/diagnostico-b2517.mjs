import {readFileSync,writeFileSync} from 'node:fs';
import {makeScoutingMatch} from '../js/engine/scouting-match.js';
import {applyMatchAction,validateMatch} from '../js/engine/match-engine.js';
import {makeAutoSessionB2510,advanceAutoBatchB2510} from '../js/engine/auto-simulation-b2510.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
const load=x=>JSON.parse(readFileSync(new URL('../'+x,import.meta.url),'utf8'));
const cat=load('data/catalogo_v6_base.json'),sc=load('data/simulation/perfiles_t061_b25.json'),ph=load('data/simulation/atributos_fisicos_b255.json'),pos=load('data/simulation/posiciones_secundarias_b257.json'),roles=load('data/simulation/roles_lanzadores_b2512.json');
const setup=(homeTeamId,awayTeamId,id,regulationInnings=1)=>makeScoutingMatch({matchId:id,catalog:cat,scouting:sc,physicalData:ph,positionsData:pos,pitcherRolesData:roles,homeTeamId,awayTeamId,regulationInnings,positioningRules:'B259',experimentalBullpen:true});
function finish(state,limit=9000){let s=state;const session=makeAutoSessionB2510(s,'MATCH');let steps=0;
 while(steps<limit&&s.status!=='FINISHED'){const batch=advanceAutoBatchB2510(s,{session,maxActions:32,manageBullpen:true,manageManager:true});s=batch.state;steps+=batch.actions;if(batch.done)break;}
 if(s.status!=='FINISHED')throw Error('Partido incompleto tras '+steps+' acciones');
 const v=validateMatch(JSON.parse(JSON.stringify(s)));if(!v.ok)throw Error('Estado inconsistente: '+v.errors.join('; '));
 const box=buildBoxScore(s);if(!box.complete||box.battingTotals.home.R!==s.score.home||box.battingTotals.away.R!==s.score.away)throw Error('Carreras y box score incoherentes');
 return {s,steps};}
let games=0,actions=0,contacts=0,automaticChanges=0;
for(const home of cat.teams)for(const away of cat.teams){if(home.id===away.id)continue;
 let s=setup(home.id,away.id,`lab-b2517-${home.id}-${away.id}`);
 s=applyMatchAction(s,{type:'SET_MANAGER_AI_B2514',side:'home',enabled:true});
 s=applyMatchAction(s,{type:'SET_MANAGER_AI_B2514',side:'away',enabled:true});
 const r=finish(s);games++;actions+=r.steps;contacts+=r.s.events.filter(e=>e.type==='CONTACT_COMPLETED').length;
 automaticChanges+=r.s.events.filter(e=>e.type==='PLAYER_SUBSTITUTED_B2513'&&e.decision==='AUTOMATIC_B2514').length;
}
// Juego de varias entradas: pérdida del DH con sustitución posterior y paso por motor automático.
let s=setup('licey','aguilas','lab-b2517-dh-long',9);s=applyMatchAction(s,{type:'START_MATCH'});
for(let i=0;i<3;i++)s=applyMatchAction(s,{type:'RESOLVE_PLAY',outcome:'OUT'});
const dh=s.scouting.defensiveAlignments.home.roleToUid.DH;
while(s.teams.home.lineup[s.battingOrderIndex.home].playerUid!==dh)s=applyMatchAction(s,{type:'RESOLVE_PITCH',outcome:'HBP'});
s=applyMatchAction(s,{type:'RESOLVE_PITCH',outcome:'HBP'});
for(let i=0;i<3;i++)s=applyMatchAction(s,{type:'RESOLVE_PLAY',outcome:'OUT'});
s=applyMatchAction(s,{type:'DH_MOVES_TO_FIELD_B2517',role:'LF'});
if(s.scouting.advancedSubB2517.dh.home.active)throw Error('El DH no se perdió');
const long=finish(s,15000);
const report={block:'2.5.17',simulationOnly:true,officialGameplayEnabled:false,
  exhibitionGamesCompleted:games,automatedActions:actions,contacts,aiPlayerSubstitutions:automaticChanges,
  finalBoxScoresValid:games+1,dhLostNineInningSimulation:{completed:true,steps:long.steps,
    pitcherBattingEvents:long.s.events.filter(e=>e.type==='DH_FIELD_TRANSITION_B2517'||e.type==='PITCHER_BATTING_ORDER_B2517').length,
    dhRestored:false,finalScore:long.s.score},browserVisualVerified:false};
writeFileSync(new URL('../DIAGNOSTICO_B2517.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));
