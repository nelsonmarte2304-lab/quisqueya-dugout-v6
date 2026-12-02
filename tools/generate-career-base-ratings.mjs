import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {historicalAttributes} from '../js/league/historical-attributes.js';

const file=path=>new URL('../'+path,import.meta.url);
const read=path=>JSON.parse(readFileSync(file(path)));
const source=readFileSync(file('data/references/estadisticas_lidom_atributos_b106.json'));
const {league,phase,seasons,records}=JSON.parse(source);
if(league!==131||phase!=='R'||seasons.join()!=='2021,2022,2023,2024,2025')throw Error('Fuente LIDOM inesperada');
const {players}=read('data/catalogo_v6_base.json');
const archived=read('data/references/perfiles_381_jugadores_v5.json');
const {players:protectedPlayers}=read('data/approved/decisiones_protegidas.json');
const norm=name=>name.normalize('NFD').replace(/\p{M}|\./gu,'').toLowerCase().replace(/\s+/g,' ').trim();
const grouped=new Map();
const names=new Map();
const splits=new Set();
for(const row of records){
  const {season,group,playerId,name,teamId,position}=row;
  if(!seasons.includes(season)||!Number.isInteger(playerId)||!teamId||!name)throw Error('Registro inválido');
  const split=[season,group,playerId,teamId,position].join('/');
  if(splits.has(split))throw Error('Registro duplicado '+split);
  splits.add(split);
  const nameKey=norm(name);
  if(!names.has(nameKey))names.set(nameKey,new Set());
  names.get(nameKey).add(playerId);
  const key=playerId+'/'+group;
  if(!grouped.has(key))grouped.set(key,[]);
  grouped.get(key).push(row);
}
const counts=new Map();
const archivedByName=new Map();
for(const {name} of players){
  const key=norm(name);
  counts.set(key,(counts.get(key)??0)+1);
}
for(const row of archived){
  const key=norm(row.name);
  if(!archivedByName.has(key))archivedByName.set(key,[]);
  archivedByName.get(key).push(row);
}
const outfield=['LF','CF','RF'];
const codes={
  offense:['CON','POW','DIS','VIS','CLT_BAT','VEL_RUN','ROB','AGR','INS','AVOID_K'],
  field:['FLD','RNG','ARM','ACC','REA'],
  general:['POT','CNS','DUR'],
  pitch:['VEL_PIT','CTL','MOV','K9','BB9','H9','CMP','STA','HR9','CLT_PIT'],
  extra:{C:['BLK','POP','FRAMING'],'1B':['SCOOP'],'2B':['DOUBLE_PLAY'],SS:['DOUBLE_PLAY'],
    LF:['ROUTES'],CF:['ROUTES'],RF:['ROUTES'],OF:['ROUTES']},
};
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const outs=text=>/^\d+\.[012]$/.test(text??'')?Number.parseInt(text,10)*3+Number(text.at(-1)):null;
const groupStats=stats=>({...stats,defensiveOuts:outs(stats.innings)??NaN});
const games=(s)=>s.gamesPitched;
const attempts=s=>s.stolenBases+s.caughtStealing;
const metric={
  CON:['hitting','H/AB',s=>s.hits,s=>s.atBats,75,100,1,1],
  POW:['hitting','ISO',s=>s.totalBases-s.hits,s=>s.atBats,75,100,1,1],
  DIS:['hitting','BB sin intención / PA',s=>s.baseOnBalls-s.intentionalWalks,s=>s.plateAppearances,100,125,1,1],
  AVOID_K:['hitting','K/PA',s=>s.strikeOuts,s=>s.plateAppearances,100,125,-1,1],
  ROB:['hitting','BR/intentos de robo',s=>s.stolenBases,attempts,10,15,1,1],
  AGR:['hitting','Intentos de robo / PA',attempts,s=>s.plateAppearances,100,125,1,1],
  K9:['pitching','K/9',s=>s.strikeOuts,s=>s.outs,90,135,1,27],
  BB9:['pitching','BB/9',s=>s.baseOnBalls,s=>s.outs,90,135,-1,27],
  H9:['pitching','H/9',s=>s.hits,s=>s.outs,90,135,-1,27],
  HR9:['pitching','HR/9',s=>s.homeRuns,s=>s.outs,90,135,-1,27],
  STA:['pitching','Entradas por aparición',s=>s.outs,games,10,15,1,1/3],
  FLD:['fielding','Errores por oportunidad',s=>s.errors,s=>s.chances,60,80,-1,1],
  RNG:['fielding','(A + PO)/9 entradas',s=>s.assists+s.putOuts,s=>s.defensiveOuts,300,450,1,27],
  BLK:['fielding','Passed balls por 9 entradas',s=>s.passedBall,s=>s.defensiveOuts,360,480,-1,27],
  DOUBLE_PLAY:['fielding','Dobles matanzas por 9 entradas',s=>s.doublePlays,s=>s.defensiveOuts,300,450,1,27],
};

function observations(rows,[,label,numerator,denominator,minimum,,direction,factor]){
  let n=0,d=0,weightedN=0,weightedD=0;
  const years=new Set();
  for(const row of rows){
    const stats=groupStats(row.stats);
    const partN=numerator(stats),partD=denominator(stats);
    if(!integer(partN)||!integer(partD)||partD===0)continue;
    const weight=1-(2025-row.season)*0.15;
    n+=partN;
    d+=partD;
    weightedN+=partN*weight;
    weightedD+=partD*weight;
    years.add(row.season);
  }
  if(d<minimum)return null;
  const rate=factor*weightedN/weightedD;
  return {metric:label,n,d,rate,weightedD,direction,seasons:[...years].sort()};
}
function rowsFor(id,group,position){
  const rows=grouped.get(id+'/'+group)??[];
  if(group!=='fielding')return rows;
  return rows.filter(row=>position==='OF'?outfield.includes(row.position):row.position===position);
}
function pitchingRole(id){
  const rows=rowsFor(id,'pitching','P').filter(row=>integer(row.stats.gamesPitched)&&integer(row.stats.gamesStarted));
  const gp=rows.reduce((sum,row)=>sum+row.stats.gamesPitched,0);
  const gs=rows.reduce((sum,row)=>sum+row.stats.gamesStarted,0);
  if(gp===0)return 'sin rol histórico';
  if(gs/gp>=0.5)return 'abridor';
  if(gs/gp<=0.1)return 'relevista';
  return 'mixto';
}
const ids=[...new Set(records.map(row=>row.playerId))];
const pitchingRoles=new Map(ids.map(id=>[id,pitchingRole(id)]));
const median=values=>{
  const ordered=[...values].sort((a,b)=>a-b);
  return (ordered[Math.floor((ordered.length-1)/2)]+ordered[Math.floor(ordered.length/2)])/2;
};
const benchmarks=new Map();
function benchmark(code,position,role){
  const def=metric[code],group=def[0];
  const key=[code,group==='fielding'?position:'',group==='pitching'?role:''].join('/');
  if(benchmarks.has(key))return benchmarks.get(key);
  const cohort=ids.flatMap(id=>{
    if(group==='pitching'&&pitchingRoles.get(id)!==role)return [];
    const value=observations(rowsFor(id,group,position),def);
    return value?[value.rate]:[];
  });
  const middle=median(cohort);
  const mad=median(cohort.map(value=>Math.abs(value-middle)));
  const fallbackScale=(Math.max(...cohort)-Math.min(...cohort))/4;
  const spread=mad>0?mad*1.4826:fallbackScale;
  const result=cohort.length>=10&&spread>0?{count:cohort.length,middle,spread}:null;
  benchmarks.set(key,result);
  return result;
}

function link(player){
  const key=norm(player.name);
  const ids=names.get(key);
  const archive=archivedByName.get(key)??[];
  if(counts.get(key)!==1||ids?.size>1||archive.some(row=>row.identity_status==='AMBIGUO'))return {reason:'Identidad por conciliar'};
  if(ids?.size!==1)return {reason:'Sin coincidencia en la fuente'};
  const [id]=ids;
  const historicIds=new Set(archive.filter(row=>integer(row.player_id)).map(row=>row.player_id));
  if(historicIds.size&&(!historicIds.has(id)||historicIds.size>1))return {reason:'Identidad por conciliar'};
  return {id,reason:historicIds.has(id)?'Coincidencia por nombre e ID del archivo V5':'Coincidencia provisional por nombre único'};
}

function weightedRating(ratings,weights){
  const total=Object.values(weights).reduce((sum,value)=>sum+value,0);
  return Math.round(Object.entries(weights).reduce((sum,[code,weight])=>sum+ratings[code].value*weight,0)/total);
}
function ovrWeights(position,role){
  if(position==='P')return {K9:22,BB9:22,H9:17,HR9:12,STA:role==='abridor'?19:11,
    CTL:6,VEL_PIT:5,MOV:5,DUR:5};
  const defense={};
  if(position!=='DH')Object.assign(defense,{FLD:12,RNG:position==='CF'||position==='SS'?13:8,ARM:5,ACC:5,REA:5});
  if(position==='C')Object.assign(defense,{BLK:8,POP:8,FRAMING:4});
  if(position==='1B')defense.SCOOP=7;
  if(['2B','SS'].includes(position))defense.DOUBLE_PLAY=6;
  if(position==='OF'||outfield.includes(position))defense.ROUTES=6;
  return {CON:25,POW:position==='DH'||position==='1B'?25:18,DIS:13,AVOID_K:5,VEL_RUN:6,ROB:4,DUR:3,...defense};
}

const profiles=Object.fromEntries(players.map(player=>{
  const {playerUid,listedPosition:position,name}=player;
  const identity=link(player);
  const role=position==='P'?(pitchingRoles.get(identity.id)??'sin rol histórico'):null;
  const required=[...(position==='P'?codes.pitch:codes.offense),...(position==='DH'?[]:codes.field),
    ...codes.general,...(codes.extra[position]??[])];
  const ratings=Object.fromEntries(required.map(code=>{
    const protectedField=Object.hasOwn(protectedPlayers,name)&&['VEL_PIT','CTL','MOV'].includes(code);
    const hasEvidence=identity.id&&Object.hasOwn(metric,code)&&!protectedField;
    if(hasEvidence){
      const def=metric[code];
      const sample=observations(rowsFor(identity.id,def[0],position),def);
      const reference=sample&&benchmark(code,position,role);
      if(sample&&reference){
        const strength=sample.weightedD/(sample.weightedD+def[5]);
        const offset=16*sample.direction*(sample.rate-reference.middle)/reference.spread;
        const value=Math.round(50+Math.max(-38,Math.min(38,offset))*strength);
        return [code,{value,source:'stats',sample:{metric:sample.metric,n:sample.n,d:sample.d,
          rate:Number(sample.rate.toFixed(4)),seasons:sample.seasons,peers:reference.count}}];
      }
    }
    return [code,{value:50,source:protectedField?'protected':'neutral'}];
  }));
  const weights=ovrWeights(position,role);
  return [playerUid,{position,role,identity,ratings,ovr:weightedRating(ratings,weights)}];
}));
const extras={AVOID_K:'Evitar ponches',FRAMING:'Recepción de lanzamientos',SCOOP:'Recepción de tiros',
  DOUBLE_PLAY:'Doble matanza',ROUTES:'Lectura y rutas'};
const labels={...Object.fromEntries(historicalAttributes.map(row=>[row.code,row.name])),...extras};
const result={sourceSha256:createHash('sha256').update(source).digest('hex'),labels,profiles};
writeFileSync(file('js/league/career-base-ratings.js'),
  '// Generado por tools/generate-career-base-ratings.mjs.\nexport const careerBaseRatings='+JSON.stringify(result)+';\n');
const all=Object.values(profiles);
console.log(JSON.stringify({players:all.length,linked:all.filter(row=>row.identity.id).length,
  evidence:all.filter(row=>Object.values(row.ratings).some(value=>value.source==='stats')).length,
  withNoEvidence:all.filter(row=>Object.values(row.ratings).every(value=>value.source!=='stats')).length,
  totals:Object.groupBy(all.flatMap(row=>Object.values(row.ratings)),row=>row.source)},(key,value)=>
    ['stats','neutral','protected'].includes(key)&&Array.isArray(value)?value.length:value,2));
