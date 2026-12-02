/** B2.5.7: referencias secundarias únicamente de coincidencias exactas por equipo, sin validación deportiva externa. */
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const sha=b=>createHash('sha256').update(b).digest('hex');
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url)));
const source=new URL('../data/legacy/rosters_iniciales_3_3.json',import.meta.url);
const catalog=read('../data/catalogo_v6_base.json');
const legacy=JSON.parse(readFileSync(source));
const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'');
const allowed=new Set(['P','C','1B','2B','3B','SS','LF','CF','RF','OF','DH','IF']);
const rows={};
for(const player of catalog.players){
 if(player.type==='P')continue;
 const team=legacy[player.sourceTeamId];
 if(!team)continue;
 const matches=team.batters.filter(r=>norm(r[0])===norm(player.name));
 if(matches.length!==1)continue; // no asociar identidades dudosas
 const row=matches[0], secondary=row[5];
 if(!allowed.has(secondary)||secondary===player.listedPosition||secondary==='P')continue;
 rows[player.playerUid]={name:player.name,teamId:player.sourceTeamId,secondaryPositions:[secondary],
   sourceClass:'V33_LEGACY_SECONDARY_UNVERIFIED',verified:false};
}
const out={schemaVersion:1,kind:'B257_SIMULATION_ONLY_POSITION_REFERENCES',gameplayEnabled:false,
 source:{file:'data/legacy/rosters_iniciales_3_3.json',sha256:sha(readFileSync(source)),method:'Nombre normalizado y equipo idéntico, asociación única; secundaria índice 5 de la fila de bateador; sin revisión externa'},
 knownLimits:['NO SON POSICIONES OFICIALES VERIFICADAS','SOLO SE USAN EN EXHIBICIONES NUEVAS','SIN CAMBIOS EN EL CATALOGO APROBADO'],
 linkedPlayers:Object.keys(rows).length,players:rows};
const output=new URL('../data/simulation/posiciones_secundarias_b257.json',import.meta.url);
const body=JSON.stringify(out,null,2)+'\n';
if(process.argv.includes('--check')){
 if(readFileSync(output,'utf8')!==body){console.error('Referencias de posiciones no reproducibles');process.exit(1);}
 console.log('Referencias B2.5.7 reproducibles:',out.linkedPlayers);
}else{writeFileSync(output,body);console.log('Referencias B2.5.7:',out.linkedPlayers);}
