import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {careerBaseRatings as baseline} from '../js/league/career-base-ratings.js';
import {
  clamp,compareToCohort,compatibleRosterPosition,definitions,evidenceField,integer,median,
  normalize,outfield,role,sampleRates,
} from './attribute-evidence-b107.mjs';

const root=new URL('../',import.meta.url);
const file=path=>new URL(path,root);
const read=path=>JSON.parse(readFileSync(file(path)));
const sourceFiles=[
  'estadisticas_lidom_atributos_b106.json','estadisticas_lidom_historicas_b107.json','lidom_risp_b107.json',
  'identidades_lidom_b107.json','mlb_milb_atributos_b107.json','statcast_mediciones_b107.json',
  'statcast_movimiento_b107.json','estadisticas_lmb_b107.json','npb_atributos_b107.json',
  'mlb_milb_identificados_b107.json','cruces_documentados_b107.json','mlb_milb_cruce_final_b107.json',
  'statcast_reaccion_vision_b107.json',
];
const digests={};
const inputs=sourceFiles.map(name=>{
  const bytes=readFileSync(file('data/references/'+name));
  digests[name]=createHash('sha256').update(bytes).digest('hex');
  return JSON.parse(bytes);
});
const [recent,old,risp,rosters,other,savant,movement,mexican,npb,reviewedStats,reviewedLinks,lastStats,advanced]=inputs;
const {players}=read('data/catalogo_v6_base.json');
const {players:protectedPlayers}=read('data/approved/decisiones_protegidas.json');
const archive=read('data/references/perfiles_381_jugadores_v5.json');

function index(rows,key){
  const result=new Map();
  for(const row of rows){
    const entry=key(row);
    if(!result.has(entry))result.set(entry,[]);
    result.get(entry).push(row);
  }
  return result;
}

const archiveNames=index(archive,row=>normalize(row.name));
const catalogNames=index(players,row=>normalize(row.name));
const winterNames=index([...recent.records,...old.records],row=>normalize(row.name));
const officialNames=new Map();
for(const row of rosters.records){
  for(const alias of new Set([row.name,[row.firstName,row.lastName].join(' '),[row.useName,row.useLastName].join(' ')].map(normalize))){
    if(!alias)continue;
    if(!officialNames.has(alias))officialNames.set(alias,[]);
    officialNames.get(alias).push(row);
  }
}
const peopleById=new Map([...other.people,...reviewedStats.people,...lastStats.people].map(row=>[row.id,row]));
const explicitLinks=new Map(reviewedLinks.map(row=>[row.team+'/'+normalize(row.name),row]));
const personAliases=row=>row?[row.name,[row.firstName,row.lastName].join(' '),[row.useName,row.useLastName].join(' ')].map(normalize):[];
const single=values=>values.size===1?[...values][0]:null;

function resolveIdentity(player){
  const name=normalize(player.name);
  if(catalogNames.get(name).length!==1)return {reason:'Nombre compartido en el catálogo'};
  const confirmed=explicitLinks.get(player.sourceTeamId+'/'+name);
  if(confirmed&&compatibleRosterPosition(player.listedPosition,confirmed.position)){
    return {id:confirmed.id,reason:'Cruce documentado con el equipo y la ficha profesional',links:confirmed.links};
  }
  const fromArchive=archiveNames.get(name)??[];
  const historicalIds=new Set(fromArchive.filter(row=>row.identity_status!=='AMBIGUO'&&integer(row.player_id)).map(row=>row.player_id));
  const candidates=officialNames.get(name)??[];
  const clubCurrent=new Set(candidates.filter(row=>row.season===2026&&row.team===player.sourceTeamId&&
    compatibleRosterPosition(player.listedPosition,row.position)).map(row=>row.id));
  const winterIds=new Set((winterNames.get(name)??[]).map(row=>row.playerId));
  const officialId=single(clubCurrent);
  const archivedId=single(historicalIds);
  const oldId=single(winterIds);
  if(officialId&&(!archivedId||archivedId===officialId)){
    return {id:officialId,reason:'Roster oficial · mismo equipo y rol compatible'};
  }
  if(officialId&&archivedId&&archivedId!==officialId)return {reason:'Conflicto entre roster oficial y archivo V5'};
  if(archivedId&&personAliases(peopleById.get(archivedId)).includes(name)&&
    (!winterIds.size||winterIds.has(archivedId))&&
    compatibleRosterPosition(player.listedPosition,peopleById.get(archivedId).position)){
    return {id:archivedId,reason:'ID V5 conciliado con ficha oficial'};
  }
  if(oldId&&winterIds.size===1&&!fromArchive.some(row=>row.identity_status==='AMBIGUO')&&
    (!archivedId||archivedId===oldId)){
    return {id:oldId,reason:'Nombre único en el histórico LIDOM'};
  }
  const previous=baseline.profiles[player.playerUid].identity;
  if(previous.id&&!officialId&&!archivedId&&(!winterIds.size||winterIds.has(previous.id))){
    return {id:previous.id,reason:previous.reason};
  }
  return {reason:winterIds.size>1||historicalIds.size>1||clubCurrent.size>1?'Identidad ambigua':'Sin vínculo documental suficiente'};
}
const resolved=players.map(player=>({player,identity:resolveIdentity(player)}));
const duplicated=index(resolved.filter(row=>row.identity.id),row=>row.identity.id);
for(const {player,identity} of resolved){
  if(identity.id&&duplicated.get(identity.id).length>1){
    const previous=baseline.profiles[player.playerUid].identity;
    const owners=duplicated.get(identity.id).filter(row=>baseline.profiles[row.player.playerUid].identity.id===identity.id);
    if(owners.length!==1||previous.id!==identity.id){
      delete identity.id;
      identity.reason='Identificador compartido; por conciliar';
    }
  }
}

const approvedResolutions=resolved.filter(row=>row.identity.id);
const japanAliases=new Map([['franco maikel',596748],['polanco gregory',570256],['bauer trevor',545333]]);
const japanKeys=new Map();
const japanRows=npb.records.map(row=>{
  const name=normalize(row.name.replace(',',''));
  if(!japanKeys.has(name))japanKeys.set(name,-(japanKeys.size+1));
  return {...row,playerId:japanAliases.get(name)??japanKeys.get(name)};
});
const allRaw=[
  ...[...recent.records,...old.records].map(row=>({...row,sport:17})),
  ...risp.records.map(row=>({...row,sport:17,group:'risp-'+row.group,stats:{hits:row.hits,ab:row.ab}})),
  ...other.records,...reviewedStats.records,...lastStats.records,...mexican.records,...japanRows,
];
const splitKey=row=>[row.sport,row.group,row.playerId,row.season,row.teamId,row.position??''].join('/');
const usableRows=[];
let ambiguousSplits=0;
for(const group of index(allRaw,splitKey).values()){
  if(group.some(row=>JSON.stringify(row.stats)!==JSON.stringify(group[0].stats))){
    ambiguousSplits++;
    continue;
  }
  usableRows.push(group[0]);
}
const byIdSport=index(usableRows,row=>row.playerId+'/'+row.sport);

const measured=index(savant.records,row=>row.table+'/'+row.playerId);
const movementById=index(movement.records,row=>row.id);

function queryRecords(id,sport,group,position){
  const rows=byIdSport.get(id+'/'+sport)??[];
  return rows.filter(row=>row.group===group&&(group!=='fielding'||
    (position==='OF'?outfield.includes(row.position):row.position===position)));
}

const activeSports=[17,1,23,311,312,11,12,13,14,16];
const recentSeason=sport=>sport===23?mexican.seasons.at(-1):[17,311,312].includes(sport)?2025:other.coverage[sport].finalSeason;
const factor={17:1,1:.82,23:.70,311:.75,312:.75,11:.70,12:.59,13:.47,14:.39,16:.32};
const transferredNames={17:'LIDOM',1:'MLB',23:'Liga Mexicana de Béisbol',311:'NPB · Liga Central',312:'NPB · Liga Pacífico',
  11:'MiLB Triple A',12:'MiLB Doble A',13:'MiLB A avanzada',14:'MiLB A',16:'MiLB Rookie'};
const completeCohorts=new Map([17,23,311,312].map(sport=>[
  sport,[...new Set(usableRows.filter(row=>row.sport===sport).map(row=>row.playerId))],
]));
const knownCandidates=[...new Set(approvedResolutions.map(row=>row.identity.id))];

function roleFor(id,sport,minimumSeason){
  const rows=queryRecords(id,sport,'pitching','P').filter(row=>row.season>=minimumSeason);
  if(sport===311){
    const games=rows.reduce((sum,row)=>sum+row.stats.gamesPitched,0);
    const outs=rows.reduce((sum,row)=>sum+row.stats.outs,0);
    if(!games)return null;
    return outs/games>=12?'carga de abridor':outs/games<=7?'carga de relevista':'mixto';
  }
  return role(rows);
}
const cohorts=new Map();

function resultForCohort(code,sport,position,roleName){
  const definition=definitions[code];
  const [group]=definition;
  const specialRole=group==='pitching'||group==='risp-pitching';
  const cohortKey=[code,sport,group==='fielding'?position:'',specialRole?roleName:''].join('/');
  if(cohorts.has(cohortKey))return cohorts.get(cohortKey);
  const latest=recentSeason(sport);
  const ids=completeCohorts.get(sport)??knownCandidates;
  const eligible=ids.flatMap(id=>{
    if(specialRole&&roleName!=='nivel abierto'&&roleFor(id,sport,latest-4)!==roleName)return [];
    const sample=sampleRates(queryRecords(id,sport,group,position),definition,latest,sport!==17);
    if(!sample)return [];
    // Para hacer afirmaciones sobre el nivel actual se exige actividad en el mismo nivel en la ventana reciente.
    if(!sample.seasons.some(season=>season>=latest-(sport===17?4:2)))return [];
    return [{id,...sample}];
  });
  const opened=roleName==='nivel abierto';
  const compared=compareToCohort(eligible,{min:opened?20:sport===17?12:15,exposureFactor:factor[sport]*(opened?.70:1)});
  const result=compared?{entries:new Map(eligible.map(row=>[row.id,row])),...compared}:null;
  cohorts.set(cohortKey,result);
  return result;
}

function evidenceFromLeague(code,id,position){
  const [group]=definitions[code];
  for(const sport of activeSports){
    if(group.startsWith('risp')&&sport!==17)continue;
    const roleName=group.includes('pitching')?roleFor(id,sport,recentSeason(sport)-4):null;
    if(group.includes('pitching')&&!roleName)continue;
    const closed=resultForCohort(code,sport,position,roleName);
    const opened=!closed&&[11,12,13,14,16].includes(sport)&&['K9','BB9','H9','HR9'].includes(code);
    const cohort=opened?resultForCohort(code,sport,position,'nivel abierto'):closed;
    const sample=cohort?.entries.get(id);
    if(!sample)continue;
    return evidenceField(50+cohort.variations.get(id),transferredNames[sport],sample.metric,{
      n:sample.n,d:sample.d,rate:Number(sample.rate.toFixed(4)),seasons:sample.seasons,peers:cohort.size,
      ...(opened?{confidence:'Comparación de nivel con roles mixtos'}:{}),
    });
  }
  if(!['CON','POW','DIS','AVOID_K','K9','BB9','H9'].includes(code))return null;
  const short=[...definitions[code]];
  short[4]=group==='hitting'?35:30;
  for(const sport of activeSports){
    const seasons=recentSeason(sport);
    const roleName=group==='pitching'?roleFor(id,sport,seasons-3):null;
    if(group==='pitching'&&!roleName)continue;
    const cohort=resultForCohort(code,sport,position,roleName);
    if(!cohort)continue;
    const sample=sampleRates(queryRecords(id,sport,group,position).filter(row=>row.season>=seasons-2),short,seasons,sport!==17);
    if(!sample)continue;
    const effect=(sample.rate-cohort.center)*sample.direction/cohort.spread;
    const estimate=clamp(effect*12*sample.weightedD/(sample.weightedD+short[5])*factor[sport],-8,8);
    return evidenceField(50+estimate,transferredNames[sport],sample.metric,{
      n:sample.n,d:sample.d,rate:Number(sample.rate.toFixed(4)),seasons:sample.seasons,peers:cohort.size,confidence:'Muestra corta',
    });
  }
  return null;
}

const armColumns={1:'1b',2:'2b',3:'3b',4:'ss',5:'lf',6:'cf',7:'rf'};
const armByPosition={'1B':'1b','2B':'2b','3B':'3b',SS:'ss',LF:'lf',CF:'cf',RF:'rf'};
const measuredCache=new Map();

function measuredBenchmark(table,metric,minimum,readValue,position=''){
  const key=[table,metric,position].join('/');
  if(measuredCache.has(key))return measuredCache.get(key);
  const rows=[...savant.records,...advanced.records].filter(row=>row.table===table&&row.season>=2022);
  const summaries=[];
  for(const [id,entries] of index(rows,row=>row.playerId)){
    let denominator=0,numerator=0,weighted=0;
    const years=new Set();
    for(const row of entries){
      const sample=readValue(row.values);
      if(!sample||!Number.isFinite(sample.value)||!integer(sample.count)||sample.count<=0)continue;
      const weight=.80**(2025-row.season);
      numerator+=sample.value*sample.count*weight;
      denominator+=sample.count;
      weighted+=sample.count*weight;
      years.add(row.season);
    }
    if(denominator>=minimum&&[...years].some(year=>year>=2023)){
      summaries.push({id,n:null,d:denominator,rate:numerator/weighted,
        weightedD:weighted,prior:minimum*1.25,seasons:[...years].sort(),
        direction:table==='pop'?-1:1});
    }
  }
  const compared=compareToCohort(summaries,{min:18,exposureFactor:.82});
  const result=compared?{entries:new Map(summaries.map(row=>[row.id,row])),...compared}:null;
  measuredCache.set(key,result);
  return result;
}

function measuredEvidence(code,id,position){
  const column=armByPosition[position];
  const choices={
    VIS:['zone','Swing en zona menos swing fuera de zona (puntos %)',450,
      v=>({value:v.z_swing_percent-v.oz_swing_percent,count:v.b_total_pitches})],
    REA:['jump','Reacción de jardinero vs. liga (pies)',30,v=>({value:v.rel_league_reaction_distance,count:v.n})],
    ROUTES:['jump','Ruta de jardinero vs. liga (pies)',30,v=>({value:v.rel_league_routing_distance,count:v.n})],
    VEL_RUN:['sprint','Velocidad al correr (pies/s)',30,v=>({value:v.sprint_speed,count:v.competitive_runs})],
    POP:['pop','Pop Time a segunda (s)',12,v=>({value:v.pop_2b_sba,count:v.pop_2b_sba_count})],
    FRAMING:['framing','Carreras de recepción / 1000 pitcheos',700,v=>({value:1000*v.rv_tot/v.pitches,count:v.pitches})],
    ARM:['arm','Velocidad de tiro (mph)',40,v=>{
      if(column)return {value:v['arm_'+column],count:v['total_throws_'+column]};
      if(position!=='OF')return null;
      const rows=Object.values(armColumns).filter(item=>['lf','cf','rf'].includes(item))
        .map(item=>({value:v['arm_'+item],count:v['total_throws_'+item]}))
        .filter(({value,count})=>Number.isFinite(value)&&Number.isFinite(count)&&count>0);
      const count=rows.reduce((sum,row)=>sum+row.count,0);
      return {value:rows.reduce((sum,row)=>sum+row.count*row.value,0)/count,count};
    }],
    POW:['exit','Contacto fuerte (% de batazos)',80,v=>({value:v.ev95percent,count:v.attempts})],
  };
  if(!choices[code]||(['REA','ROUTES'].includes(code)&&position!=='OF'&&!outfield.includes(position)))return null;
  const [table,metric,min,readValue]=choices[code];
  const benchmark=measuredBenchmark(table,metric,min,readValue,table==='arm'?position:'');
  const sample=benchmark?.entries.get(id);
  if(!sample)return null;
  return evidenceField(50+benchmark.variations.get(id),'Baseball Savant · MLB',metric,{
    n:null,d:sample.d,rate:Number(sample.rate.toFixed(3)),seasons:sample.seasons,peers:benchmark.size,
  });
}

const pitches=['FF','SI','FC','SL','CH','CU','FS','KN','ST','SV','KC','EP','FO','SC','CS'];
function repertoireFor(id,name,official){
  const approved=protectedPlayers[name];
  if(approved?.approvedPitches)return {approved:true,rows:approved.approvedPitches};
  if(approved?.approvedStatcastVelocityMph!==undefined)return {approved:true,velocity:approved.approvedStatcastVelocityMph,rows:[]};
  const movementRows=(movementById.get(id)??[]).filter(row=>pitches.includes(row.pitch));
  const arsenal=(measured.get('arsenal/'+id)??[]).filter(row=>pitches.includes(row.pitch));
  const velocities=measured.get('velocity/'+id)??[];
  const latest=Math.max(...[...movementRows,...arsenal].map(row=>row.season));
  if(latest<2022){
    return official?.pitches?{published:true,links:official.links,reportedMaxMph:official.reportedMaxMph,
      rows:official.pitches.map(code=>({code}))}:null;
  }
  const velocity=velocities.find(row=>row.season===latest)?.values;
  const rows=pitches.flatMap(code=>{
    const motion=movementRows.find(row=>row.season===latest&&row.pitch===code);
    const quality=arsenal.find(row=>row.season===latest&&row.pitch===code)?.values;
    const count=motion?.samples??quality?.pitches??0;
    if(count<50)return [];
    return [{code,samples:count,mph:velocity?.[code.toLowerCase()+'_avg_speed']??null,
      horizontal:motion?.horizontal??null,totalDrop:motion?.totalDrop??null,induced:motion?.induced??null,
      usage:quality?.pitch_usage??null,whiff:quality?.whiff_percent??null,runValue100:quality?.run_value_per_100??null}];
  });
  return rows.length?{season:latest,origin:'Baseball Savant · MLB',rows}:null;
}

function repertoireVelocity(profile){
  if(!profile||profile.approved||profile.published)return null;
  const fastball=profile.rows.filter(row=>['FF','SI','FC'].includes(row.code)&&Number.isFinite(row.mph))
    .sort((a,b)=>b.samples-a.samples)[0];
  if(!fastball)return null;
  // Escala de diseño sobre una medición física; 92 mph es el punto medio de referencia del juego.
  return evidenceField(50+clamp((fastball.mph-92)*5,-40,40)*fastball.samples/(fastball.samples+100),
    profile.origin,'Velocidad promedio de '+fastball.code+' (mph)',{
      n:null,d:fastball.samples,rate:fastball.mph,seasons:[profile.season],peers:null,
    });
}

function ovrWeights(position,roleName){
  if(position==='P')return {
    K9:23,BB9:21,H9:18,HR9:13,STA:roleName==='abridor'?16:10,VEL_PIT:9,MOV:4,FLD:3,DUR:3,
  };
  const result={CON:24,POW:['1B','DH'].includes(position)?25:17,DIS:13,VIS:3,AVOID_K:4,VEL_RUN:7,ROB:4,DUR:3};
  if(position==='DH')return result;
  Object.assign(result,{FLD:12,RNG:position==='CF'||position==='SS'?13:8,ARM:6,ACC:4,REA:5});
  if(position==='C')Object.assign(result,{BLK:9,POP:7,FRAMING:8});
  if(position==='1B')result.SCOOP=7;
  if(['2B','SS'].includes(position))result.DOUBLE_PLAY=6;
  if(position==='OF'||outfield.includes(position))result.ROUTES=6;
  return result;
}

const result=Object.fromEntries(resolved.map(({player,identity})=>{
  const {playerUid,name,listedPosition:position,sourceTeamId}=player;
  const oldProfile=baseline.profiles[playerUid];
  const id=identity.id;
  const knownRole=id&&position==='P'?activeSports.map(sport=>roleFor(id,sport,recentSeason(sport)-4)).find(Boolean):null;
  const roleName=position==='P'?knownRole??'sin rol histórico':null;
  const repertoire=position==='P'?repertoireFor(id,name,explicitLinks.get(sourceTeamId+'/'+normalize(name))):null;
  const ratings={};
  for(const [code,oldRating] of Object.entries(oldProfile.ratings)){
    if(oldRating.source==='protected'){
      ratings[code]=oldRating;
      continue;
    }
    const league=id&&definitions[code]?evidenceFromLeague(code,id,position):null;
    const measuredResult=id?measuredEvidence(code,id,position):null;
    const fallback=oldRating.source==='stats'&&id===oldProfile.identity.id
      ?{...oldRating,sample:{...oldRating.sample,origin:'LIDOM · B10.6'}}:{value:50,source:'neutral'};
    let selected=league??measuredResult??fallback;
    if(code==='POW'&&league&&measuredResult){
      selected={...league,value:Math.round(.75*league.value+.25*measuredResult.value),
        supplemental:measuredResult.sample};
    }
    if(code==='VEL_PIT')selected=repertoireVelocity(repertoire)??selected;
    if(code.startsWith('CLT_')&&league){
      const initial=ratings[code==='CLT_BAT'?'CON':'H9']?.value??50;
      selected={...league,value:Math.round(initial*.6+league.value*.4)};
    }
    ratings[code]=selected;
  }
  const weights=ovrWeights(position,roleName);
  const entries=Object.entries(weights);
  const total=entries.reduce((sum,[,weight])=>sum+weight,0);
  const ovr=Math.round(entries.reduce((sum,[code,weight])=>sum+ratings[code].value*weight,0)/total);
  const supported=Math.round(100*entries.reduce((sum,[code,weight])=>
    sum+(ratings[code].source==='stats'?weight:0),0)/total);
  return [playerUid,{name,teamId:sourceTeamId,position,role:roleName,identity,ratings,repertoire,ovr,supported}];
}));

const rows=Object.values(result);
const evidenceCount=row=>Object.values(row.ratings).filter(rating=>rating.source==='stats').length;
const summary={
  players:rows.length,linked:rows.filter(row=>row.identity.id).length,withEvidence:rows.filter(evidenceCount).length,
  withoutEvidence:rows.filter(row=>!evidenceCount(row)).length,
  improved:resolved.filter(({player})=>!Object.values(baseline.profiles[player.playerUid].ratings).some(row=>row.source==='stats')&&
    evidenceCount(result[player.playerUid])).length,
  lost:resolved.filter(({player})=>Object.values(baseline.profiles[player.playerUid].ratings).some(row=>row.source==='stats')&&
    !evidenceCount(result[player.playerUid])).length,
  estimates:rows.reduce((total,row)=>total+evidenceCount(row),0),
  neutral:rows.flatMap(row=>Object.values(row.ratings)).filter(row=>row.source==='neutral').length,
  repertoires:rows.filter(row=>row.repertoire?.origin).length,
  shortEstimates:rows.flatMap(row=>Object.values(row.ratings)).filter(row=>row.sample?.confidence==='Muestra corta').length,ambiguousSplits,
  byTeam:Object.fromEntries([...index(rows,row=>row.teamId)].map(([team,teamRows])=>[team,{
    total:teamRows.length,linked:teamRows.filter(row=>row.identity.id).length,evidence:teamRows.filter(evidenceCount).length,
    ovr:Number((teamRows.reduce((sum,row)=>sum+row.ovr,0)/teamRows.length).toFixed(2)),
    evidenceShare:Number((teamRows.reduce((sum,row)=>sum+row.supported,0)/teamRows.length).toFixed(1)),
  }])),
};
const output={digests,summary,labels:baseline.labels,profiles:result};
writeFileSync(file('js/league/career-expanded-ratings.js'),
  '// Generado por tools/generate-career-attributes-b107.mjs.\nexport const expandedRatings='+JSON.stringify(output)+';\n');
console.log(JSON.stringify(summary,null,2));
