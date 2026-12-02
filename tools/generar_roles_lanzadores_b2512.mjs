import fs from 'node:fs';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
const base=process.argv[2]||fileURLToPath(new URL('../',import.meta.url));
const source=(p)=>fs.readFileSync(base+'/'+p);
const catalog=JSON.parse(source('data/catalogo_v6_base.json'));
const historical=JSON.parse(source('data/references/registro_historico_v5.json'));
const norm=v=>String(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,'').replace(/ +/g,' ').trim();
const byName=new Map();
for(const row of historical){if(row.group!=='pitching'||row.phase!=='R'||row.season<2023||row.season>2025)continue;
 const k=norm(row.name),rows=byName.get(k)||[];rows.push(row);byName.set(k,rows);}
const roles={};
for(const p of catalog.players.filter(p=>p.type==='P')){
 const role=p.legacyRatings?.role||null;
 const rows=byName.get(norm(p.name))||[];
 const identities=new Set(rows.map(x=>x.player_id));
 const usable=identities.size<=1?rows:[];
 const starts=usable.reduce((s,x)=>s+(Number(x.stats?.gamesStarted)||0),0);
 const games=usable.reduce((s,x)=>s+(Number(x.stats?.gamesPitched)||0),0);
 let classification='ROLE_UNKNOWN',sourceTag='NO_VERIFIED_ROLE',confidence='LOW';
 if(role==='SP'){classification='STARTER_PROTECTED';sourceTag='LEGACY_V33_SP_UNVERIFIED';confidence='LOW';}
 else if(['MRP','SU','RP','LRP','CL','CP'].includes(role)){classification='RELIEVER_REFERENCE';sourceTag='LEGACY_V33_RP_UNVERIFIED';confidence='LOW';}
 else if(usable.length&&starts>=2&&(starts/games>=0.25||starts>=4)){
  classification='STARTER_PROTECTED';sourceTag='LIDOM_2023_2025_INDIRECT_GS';confidence='MEDIUM_PROVISIONAL';
 }else if(usable.length&&starts===0&&games>=3){classification='RELIEVER_REFERENCE';sourceTag='LIDOM_2023_2025_INDIRECT_NO_GS';confidence='MEDIUM_PROVISIONAL';}
 roles[p.playerUid]={name:p.name,teamId:p.sourceTeamId,classification,source:sourceTag,confidence,
  historicalStarts:starts,historicalGames:games,legacyRole:role,
  unverifiedIdentityLink:usable.length>0,ambiguousHistoricalName:identities.size>1};
}
const counts={};for(const p of Object.values(roles))counts[p.classification]=(counts[p.classification]||0)+1;
const out={kind:'B2512_PITCHER_ROLES_PROVISIONAL',schemaVersion:1,gameplayEnabled:false,
  sourceHashes:{catalogSha256:crypto.createHash('sha256').update(source('data/catalogo_v6_base.json')).digest('hex'),historicalSha256:crypto.createHash('sha256').update(source('data/references/registro_historico_v5.json')).digest('hex')},
  methodology:'Conservador: SP heredado V3.3 o GS de LIDOM 2023-2025 >=2 y (GS/GP>=25% o GS>=4): protegidos de bullpen. Roles RP explícitos o >=3 GP y 0 GS: relevistas. Otros: rol desconocido, permitido solo con etiqueta provisional. Vinculación histórica por nombre exacto normalizado no es identidad confirmada.',
  limitations:['ESTIMACIONES_Y_REFERENCIAS_NO_VERIFICADAS','SIN_ROTACION_CALENDARIO','SIN_FATIGA_ENTRE_PARTIDOS','SIMULACION_EXPERIMENTAL_SIN_LIDOM_OFICIAL'],counts,players:roles};
fs.writeFileSync(base+'/data/simulation/roles_lanzadores_b2512.json',JSON.stringify(out,null,2)+'\n');
console.log(JSON.stringify(counts));
