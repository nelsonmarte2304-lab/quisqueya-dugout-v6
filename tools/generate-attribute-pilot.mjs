import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';

const source=path=>readFileSync(new URL('../'+path,import.meta.url));
const v5=source('data/references/registro_historico_v5.json');
const {players,teams}=JSON.parse(source('data/catalogo_v6_base.json'));
const protectedNames=JSON.parse(source('data/approved/decisiones_protegidas.json')).players;
const normalize=name=>name.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim().replace(/\s+/g,' ');
const hittingFields=['plateAppearances','atBats','hits','totalBases','baseOnBalls','intentionalWalks'];
const pitchingFields=['outs','gamesPitched','gamesStarted','strikeOuts','baseOnBalls','hits','homeRuns'];

const records=new Map();
const idsByName=new Map();
const splits=new Set();
for(const row of JSON.parse(v5)){
  const {season,phase,league_id,group,player_id,name,team_id,stats}=row;
  if(phase!=='R'||league_id!==131||season<2023||season>2025)continue;
  if(!['hitting','pitching'].includes(group))continue;
  const split=[season,group,player_id,team_id].join('/');
  if(splits.has(split))throw new Error('Registro histórico repetido: '+split);
  splits.add(split);
  const key=group+'/'+player_id;
  const fields=group==='hitting'?hittingFields:pitchingFields;
  const totals=records.get(key)??{group,id:player_id,stats:Object.fromEntries(fields.map(field=>[field,0])),complete:true};
  const normalized=normalize(name);
  if(!idsByName.has(normalized))idsByName.set(normalized,new Set());
  idsByName.get(normalized).add(player_id);
  if(!fields.every(field=>Number.isSafeInteger(stats?.[field])&&stats[field]>=0)){
    totals.complete=false;
  }else{
    for(const field of fields)totals.stats[field]+=stats[field];
  }
  records.set(key,totals);
}

const metrics={
  bateadores:[
    ['CON','H/AB',true,s=>s.hits/s.atBats],
    ['POW','ISO',true,s=>(s.totalBases-s.hits)/s.atBats],
    ['DIS','(BB − IBB)/PA',true,s=>(s.baseOnBalls-s.intentionalWalks)/s.plateAppearances],
  ],
  pitcheo:[
    ['K9','K/9',true,s=>27*s.strikeOuts/s.outs],
    ['BB9','BB/9',false,s=>27*s.baseOnBalls/s.outs],
    ['H9','H/9',false,s=>27*s.hits/s.outs],
    ['HR9','HR/9',false,s=>27*s.homeRuns/s.outs],
  ],
};
const cohorts={bateadores:[],abridores:[],relevistas:[]};
for(const record of records.values()){
  if(!record.complete)continue;
  const s=record.stats;
  if(record.group==='hitting'){
    if(s.plateAppearances>=100&&s.atBats>=75&&s.atBats<=s.plateAppearances&&
      s.hits<=s.atBats&&s.totalBases>=s.hits&&s.intentionalWalks<=s.baseOnBalls){
      cohorts.bateadores.push({...record,cohort:'bateadores'});
    }
  }else if(s.outs>=90&&s.gamesPitched>0&&s.gamesStarted<=s.gamesPitched){
    const share=s.gamesStarted/s.gamesPitched;
    if(share>=0.5)cohorts.abridores.push({...record,cohort:'abridores'});
    if(share<=0.1)cohorts.relevistas.push({...record,cohort:'relevistas'});
  }
}

const median=sorted=>(sorted[Math.floor((sorted.length-1)/2)]+sorted[Math.floor(sorted.length/2)])/2;
const bounded=value=>Math.max(1,Math.min(99,Math.round(value)));
function compare(value,values,higherIsBetter){
  const direction=higherIsBetter?1:-1;
  const ordered=values.map(item=>direction*item).sort((a,b)=>a-b);
  const target=value*direction;
  const below=ordered.filter(item=>item<target).length;
  const tied=ordered.filter(item=>item===target).length;
  const center=median(ordered);
  const mad=median(ordered.map(item=>Math.abs(item-center)).sort((a,b)=>a-b));
  return {
    percentile:bounded(1+98*(below+(tied-1)/2)/(ordered.length-1)),
    robust:mad>0?bounded(50+16*(target-center)/(1.4826*mad)):null,
  };
}

const eligible=new Map(Object.values(cohorts).flat().map(row=>[row.group+'/'+row.id,row]));
const normalizedCatalogCounts=new Map();
for(const player of players){
  const name=normalize(player.name);
  normalizedCatalogCounts.set(name,(normalizedCatalogCounts.get(name)??0)+1);
}
const protectedKeys=new Set(Object.keys(protectedNames).map(normalize));
const entries=players.map(player=>{
  const nameKey=normalize(player.name);
  const ids=idsByName.get(nameKey);
  const {playerUid,name,sourceTeamId:teamId,listedPosition:position}=player;
  const base={playerUid,name,teamId,position};
  if(protectedKeys.has(nameKey))return {...base,status:'protected'};
  if(normalizedCatalogCounts.get(nameKey)!==1||ids?.size>1)return {...base,status:'ambiguous'};
  if(!ids?.size)return {...base,status:'no-record'};
  const historicalId=[...ids][0];
  const group=position==='P'?'pitching':'hitting';
  const key=group+'/'+historicalId;
  const record=records.get(key);
  if(!record)return {...base,status:'no-role-record'};
  if(!record.complete)return {...base,status:'incomplete'};
  const stats=record.stats;
  const matched={...base,historicalId,stats};
  if(group==='hitting'?stats.plateAppearances<100||stats.atBats<75:stats.outs<90){
    return {...matched,status:'small-sample'};
  }
  const row=eligible.get(key);
  if(!row)return {...matched,status:group==='pitching'&&stats.gamesPitched>0&&stats.gamesStarted<=stats.gamesPitched
    ?'mixed-role':'incomplete'};
  const peers=cohorts[row.cohort];
  if(peers.length<10)return {...matched,status:'small-cohort'};
  const fields=metrics[group==='hitting'?'bateadores':'pitcheo'];
  return {
    ...matched,status:'estimated',cohort:row.cohort,
    estimates:fields.map(([code,metric,higherIsBetter,rate])=>{
      const value=rate(stats);
      return {code,metric,rate:value,...compare(value,peers.map(peer=>rate(peer.stats)),higherIsBetter)};
    }),
  };
});

const estimates=entries.filter(row=>row.status==='estimated');
const sampleUids=teams.flatMap(team=>['hitting','pitching'].flatMap(group=>{
  const candidates=estimates.filter(row=>row.teamId===team.id&&(row.position==='P')===(group==='pitching'));
  const size=row=>row.stats.outs??row.stats.plateAppearances;
  candidates.sort((a,b)=>size(b)-size(a)||(a.playerUid<b.playerUid?-1:1));
  return candidates.slice(0,1).map(row=>row.playerUid);
}));
const result={
  sourceSha256:createHash('sha256').update(v5).digest('hex'),
  cohortSizes:Object.fromEntries(Object.entries(cohorts).map(([cohort,rows])=>[cohort,rows.length])),
};
const byUid=Object.fromEntries(entries.map(row=>[row.playerUid,row]));
writeFileSync(new URL('../js/league/attribute-pilot-data.js',import.meta.url),
  '// Generado por tools/generate-attribute-pilot.mjs.\n'+
  'export const attributeCoverage='+JSON.stringify(byUid,null,2)+';\n'+
  'const pilotMeta='+JSON.stringify(result,null,2)+';\n'+
  'const sampleUids='+JSON.stringify(sampleUids,null,2)+';\n'+
  'export const attributePilot={...pilotMeta,sample:sampleUids.map(uid=>attributeCoverage[uid])};\n');
console.log(JSON.stringify({
  cohorts:result.cohortSizes,
  statuses:Object.fromEntries([...new Set(entries.map(row=>row.status))]
    .map(status=>[status,entries.filter(row=>row.status===status).length])),
  estimates:estimates.reduce((sum,row)=>sum+row.estimates.length,0),
},null,2));
