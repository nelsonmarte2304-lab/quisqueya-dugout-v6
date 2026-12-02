export const sportNames={1:'MLB',11:'Triple A',12:'Doble A',13:'Clase A avanzada',14:'Clase A',16:'Rookie',17:'LIDOM'};
export const outfield=['LF','CF','RF'];
export const normalize=name=>(name??'').normalize('NFD').replace(/\p{M}|\./gu,'')
  .toLowerCase().replace(/[’']/g,'').replace(/[-\s]+/g,' ').trim();
export const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
export const integer=value=>Number.isSafeInteger(value)&&value>=0;
export const median=values=>{
  const ordered=[...values].sort((a,b)=>a-b);
  const middle=Math.floor(ordered.length/2);
  return ordered.length%2?ordered[middle]:(ordered[middle-1]+ordered[middle])/2;
};
export const attempt=stats=>stats.stolenBases+stats.caughtStealing;
const defensOuts=innings=>/^\d+\.[012]$/.test(innings??'')
  ?Number.parseInt(innings,10)*3+Number(innings.at(-1)):NaN;
const opportunities=stats=>defensOuts(stats.innings);

export const definitions={
  CON:['hitting','H/AB',s=>s.hits,s=>s.atBats,70,105,1,1],
  POW:['hitting','ISO',s=>s.totalBases-s.hits,s=>s.atBats,70,110,1,1],
  DIS:['hitting','BB sin intención / PA',s=>s.baseOnBalls-s.intentionalWalks,s=>s.plateAppearances,90,130,1,1],
  AVOID_K:['hitting','K/PA',s=>s.strikeOuts,s=>s.plateAppearances,90,130,-1,1],
  ROB:['hitting','BR/intentos',s=>s.stolenBases,attempt,9,16,1,1],
  AGR:['hitting','Intentos de robo / PA',attempt,s=>s.plateAppearances,85,125,1,1],
  K9:['pitching','K/9',s=>s.strikeOuts,s=>s.outs,75,125,1,27],
  BB9:['pitching','BB/9',s=>s.baseOnBalls,s=>s.outs,75,125,-1,27],
  H9:['pitching','H/9',s=>s.hits,s=>s.outs,75,130,-1,27],
  HR9:['pitching','HR/9',s=>s.homeRuns,s=>s.outs,100,170,-1,27],
  STA:['pitching','Entradas por salida',s=>s.outs,s=>s.gamesPitched,10,16,1,1/3],
  FLD:['fielding','Errores por oportunidad',s=>s.errors,s=>s.chances,55,80,-1,1],
  RNG:['fielding','(A + PO)/9 entradas',s=>s.assists+s.putOuts,opportunities,280,450,1,27],
  BLK:['fielding','Pasboles por 9 entradas',s=>s.passedBall,opportunities,350,500,-1,27],
  DOUBLE_PLAY:['fielding','Dobles matanzas por 9 entradas',s=>s.doublePlays,opportunities,300,450,1,27],
  CLT_BAT:['risp-hitting','AVG con corredores en 2.ª o 3.ª',s=>s.hits,s=>s.ab,55,120,1,1],
  CLT_PIT:['risp-pitching','AVG permitido con corredores en 2.ª o 3.ª',s=>s.hits,s=>s.ab,50,115,-1,1],
};

export function sampleRates(rows,definition,latest,transferred=false){
  const [,metric,numerator,denominator,min,prior,direction,factor]=definition;
  let n=0,d=0,weightedN=0,weightedD=0;
  const seasons=new Set();
  for(const row of rows){
    const partN=numerator(row.stats),partD=denominator(row.stats);
    // Las partes sin numerador o denominador quedan fuera de ambos lados.
    if(!integer(partN)||!integer(partD)||partD===0||row.season>latest)continue;
    const weight=(transferred?0.72:0.82)**(latest-row.season);
    n+=partN;d+=partD;weightedN+=partN*weight;weightedD+=partD*weight;
    seasons.add(row.season);
  }
  if(d<min||weightedD<min*0.55)return null;
  return {metric,n,d,weightedD,rate:factor*weightedN/weightedD,seasons:[...seasons].sort(),prior,direction};
}

export function compareToCohort(samples,{min=12,exposureFactor=1,spreadFactor=1}={}){
  if(samples.length<min)return null;
  const values=samples.map(row=>row.rate);
  const center=median(values);
  const mad=median(values.map(rate=>Math.abs(rate-center)));
  const ordered=[...values].sort((a,b)=>a-b);
  const percentile=q=>ordered[Math.floor((ordered.length-1)*q)];
  const fallback=(percentile(.90)-percentile(.10))/2.56;
  const spread=mad>0?mad*1.4826:fallback;
  if(!(spread>0))return null;
  const variations=new Map(samples.map(sample=>{
    const strength=sample.weightedD/(sample.weightedD+sample.prior);
    const estimate=clamp(23*sample.direction*(sample.rate-center)/spread,-47,47);
    return [sample.id,estimate*strength*exposureFactor*spreadFactor];
  }));
  return {size:samples.length,center,spread,variations};
}

export function role(rows){
  let games=0,starts=0;
  for(const {stats} of rows){
    if(integer(stats.gamesPitched)&&integer(stats.gamesStarted)&&stats.gamesStarted<=stats.gamesPitched){
      games+=stats.gamesPitched;starts+=stats.gamesStarted;
    }
  }
  if(!games)return null;
  return starts/games>=.5?'abridor':starts/games<=.1?'relevista':'mixto';
}

export function compatibleRosterPosition(first,second){
  if(first==='P'||second==='P')return first===second;
  return ['C','1B','2B','3B','SS','LF','CF','RF','OF','DH','IF','X'].includes(first)&&
    ['C','1B','2B','3B','SS','LF','CF','RF','OF','DH','IF','X'].includes(second);
}

export function evidenceField(value,origin,metric,sample){
  return {value:Math.round(clamp(value,1,99)),source:'stats',sample:{origin,metric,...sample}};
}
