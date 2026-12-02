/** Diagnóstico repetible: exhibiciones T-061, no representa simulación oficial LIDOM. */
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,join} from 'node:path';
import {makeScoutingMatch} from '../js/engine/scouting-match.js';
import {applyMatchAction,validateMatch} from '../js/engine/match-engine.js';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
const read=path=>JSON.parse(readFileSync(join(root,path),'utf8'));
const catalog=read('data/catalogo_v6_base.json'),scouting=read('data/simulation/perfiles_t061_b25.json'),physical=read('data/simulation/atributos_fisicos_b255.json'),positions=read('data/simulation/posiciones_secundarias_b257.json');
const result={block:'2.5.8',mode:'T061_EXPERIMENTAL_ONLY',matchups:0,finished:0,events:0,contacts:0,exceptionOrSecondaryContacts:0,armReductionViolations:0,invalidStates:0,failed:[]};
for(const h of catalog.teams)for(const a of catalog.teams){
 if(h.id===a.id)continue;
 result.matchups++;
 try{
  let match=makeScoutingMatch({matchId:`lab-diagnostic-${h.id}-${a.id}`,catalog,scouting,physicalData:physical,positionsData:positions,homeTeamId:h.id,awayTeamId:a.id});
  match=applyMatchAction(match,{type:'START_MATCH'});
  for(let i=0;match.status!=='FINISHED'&&i<400;i++){
   match=applyMatchAction(match,{type:'RESOLVE_PITCH',outcome:'FAIR_CONTACT',demoForcedContact:true});
   match=applyMatchAction(match,{type:'SIMULATE_CONTACT'});
   const last=match.events.findLast(e=>e.type==='CONTACT_COMPLETED');
   if(last?.contact){
    result.contacts++;
    if(last.contact.positionPenalty){
     result.exceptionOrSecondaryContacts++;
     if(last.contact.positionPenalty.armPct!==0||last.contact.defenderArmDemo!==last.contact.defensiveRatingsBeforePenalty.arm)result.armReductionViolations++;
    }
   }
  }
  if(match.status!=='FINISHED')throw Error(`Partido no terminó en ${400} contactos`);
  const restored=JSON.parse(JSON.stringify(match));
  if(!validateMatch(match).ok||!validateMatch(restored).ok)result.invalidStates++;
  result.finished++;
  result.events+=match.events.length;
 }catch(e){result.failed.push(`${h.id}/${a.id}: ${e.message}`);}
}
writeFileSync(join(root,'DIAGNOSTICO_BRAZO_B258.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result,null,2));
if(result.failed.length||result.finished!==30||result.invalidStates||result.armReductionViolations||!result.exceptionOrSecondaryContacts)process.exitCode=1;
