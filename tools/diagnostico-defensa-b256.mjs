import {readFileSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {makeScoutingMatch} from '../js/engine/scouting-match.js';
import {simulatePositionedContact} from '../js/engine/positioned-contact-model.js';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
const json=f=>JSON.parse(readFileSync(join(root,f),'utf8'));
const catalog=json('data/catalogo_v6_base.json'),scouting=json('data/simulation/perfiles_t061_b25.json'),physicalBundle=json('data/simulation/atributos_fisicos_b255.json');
const outcome={},trajectory={},roles={},errors=[],angles=[],velocities=[],distances=[];
let n=0;
for(const home of catalog.teams)for(const away of catalog.teams){
 if(home.id===away.id)continue;
 const m=makeScoutingMatch({matchId:`lab-diagnostic-${home.id}-${away.id}`,catalog,scouting,physicalData:physicalBundle,homeTeamId:home.id,awayTeamId:away.id});
 const player=m.teams.away.lineup[0].playerUid,profiles=m.scouting.physicalProfiles,align=m.scouting.defensiveAlignments.home;
 const fielders=[...m.teams.home.lineup.map(p=>p.playerUid),m.teams.home.pitcherUid].map(uid=>({...profiles[uid],uid,assignedRole:align.playerRoles[uid],listedPosition:profiles[uid].position}));
 for(let i=0;i<400;i++){
  const seed=(Math.imul(i+1,2654435761)^Math.imul(catalog.teams.indexOf(home)+1,1315423911)^Math.imul(catalog.teams.indexOf(away)+1,189081202))>>>0;
  const bases={first:i%7===0?{playerUid:m.teams.away.lineup[1].playerUid}:null,second:i%11===0?{playerUid:m.teams.away.lineup[2].playerUid}:null,third:i%29===0?{playerUid:m.teams.away.lineup[3].playerUid}:null};
  const p={batter:profiles[player].ratings,fielders,runnerSpeeds:{first:profiles[m.teams.away.lineup[1].playerUid].ratings.speed,second:profiles[m.teams.away.lineup[2].playerUid].ratings.speed,third:profiles[m.teams.away.lineup[3].playerUid].ratings.speed}};
  const r=simulatePositionedContact({rngState:seed,bases,outs:i%3,fieldingSide:'home',battingSide:'away',physical:p});n++;
  outcome[r.outcome]=(outcome[r.outcome]||0)+1;
  trajectory[r.contact.trajectory]=(trajectory[r.contact.trajectory]||0)+1;
  roles[r.contact.fielderAssignedRole]=(roles[r.contact.fielderAssignedRole]||0)+1;
  if(!Number.isFinite(r.contact.estimatedDistanceFt)||!Number.isFinite(r.contact.estimatedHangTimeSec)||r.contact.estimatedHangTimeSec<=0||r.contact.fielderAssignedRole==='DH')errors.push({match:home.id+'-'+away.id,seed});
  velocities.push(r.contact.exitVelocityMph);angles.push(r.contact.launchAngleDeg);distances.push(r.contact.estimatedDistanceFt);
 }
}
const average=a=>Math.round(a.reduce((s,x)=>s+x,0)/a.length*100)/100;
const report={kind:'B256_SYNTHETIC_STRESS_NOT_LIDOM_CALIBRATION',duels:30,sampleContacts:n,averageExitVelocityMph:average(velocities),averageLaunchAngleDeg:average(angles),averageEstimatedDistanceFt:average(distances),outcomes:outcome,trajectories:trajectory,defendingRoles:roles,detectedGeometryErrors:errors.length,alerts:errors.slice(0,10),notes:['Muestra determinista de 12,000 contactos ficticios en 30 cruces, con situaciones artificiales de bases; NO son estadísticas de LIDOM.','Los modelos B2.3/B2.5.5 permanecen para partidas antiguas.','Probabilidades, trayectorias, distancias y tasas pendientes de calibración con métricas completas y evaluación fuera de muestra.']};
const dest=join(root,'DIAGNOSTICO_DEFENSA_B256.json');writeFileSync(dest,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
if(errors.length)process.exitCode=1;
