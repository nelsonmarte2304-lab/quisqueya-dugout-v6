/** Reproducible synthetic unit-contact stress test. NOT LIDOM calibration. */
import {readFileSync,writeFileSync} from 'node:fs';
import {makeScoutingMatch} from '../js/engine/scouting-match.js';
import {simulateDemoContact} from '../js/engine/contact-model.js';
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),'utf8'));
const catalog=read('../data/catalogo_v6_base.json'),scouting=read('../data/simulation/perfiles_t061_b25.json'),physicalData=read('../data/simulation/atributos_fisicos_b255.json');
let outcomes={},ev=0,angleSum=0,fielderIds=new Set(),seed=0x1234abcd,count=0;
for(const home of catalog.teams)for(const away of catalog.teams){
 if(home.id===away.id)continue;
 const match=makeScoutingMatch({matchId:`lab-diag-${home.id}-${away.id}`,catalog,scouting,physicalData,homeTeamId:home.id,awayTeamId:away.id});
 const ps=match.scouting.physicalProfiles;
 for(let n=0;n<400;n++){
  const batt=match.teams.away.lineup[n%9];
  const fielders=[...match.teams.home.lineup.map(p=>p.playerUid),match.teams.home.pitcherUid].map(uid=>({...ps[uid],uid}));
  const first=n%3===0?{playerUid:match.teams.away.lineup[(n+1)%9].playerUid}:null;
  const second=n%4===0?{playerUid:match.teams.away.lineup[(n+2)%9].playerUid}:null;
  const bases={first,second,third:null};
  const contact=simulateDemoContact({rngState:seed,bases,outs:n%3,fieldingSide:'home',battingSide:'away',
   physical:{batter:ps[batt.playerUid].ratings,fielders,runnerSpeeds:{first:first?ps[first.playerUid].ratings.speed:null,second:second?ps[second.playerUid].ratings.speed:null}}});
  seed=contact.rngState;outcomes[contact.outcome]=(outcomes[contact.outcome]||0)+1;
  const {exitVelocityMph,launchAngleDeg,fielderUid}=contact.contact;
  if(!Number.isFinite(exitVelocityMph)||!Number.isFinite(launchAngleDeg)||!fielderUid)throw Error('Simulación física produjo contacto inválido');
  ev+=exitVelocityMph;angleSum+=launchAngleDeg;fielderIds.add(fielderUid);count++;
 }
}
const result={kind:'B255_SYNTHETIC_CONTACT_STRESS_NOT_LIDOM_CALIBRATION',testContacts:count,teams:6,duels:30,perDuel:400,
 avgExitVelocityMph:Number((ev/count).toFixed(2)),avgLaunchAngleDeg:Number((angleSum/count).toFixed(2)),
 chosenFielderIds:fielderIds.size,outcomes,warning:'Sample is 12,000 generic simulated contacts with arbitrary base situations. It cannot be interpreted as official batting, hit, homer or error rates for LIDOM.'};
console.log(JSON.stringify(result,null,2));
if(process.argv.includes('--write'))writeFileSync(new URL('../DIAGNOSTICO_FISICO_B255.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
