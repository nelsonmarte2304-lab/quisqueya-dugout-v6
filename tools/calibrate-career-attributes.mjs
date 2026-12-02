import {readFileSync,writeFileSync} from 'node:fs';
import {attributeCoverage,attributePilot} from '../js/league/attribute-pilot-data.js';

const file=path=>new URL('../'+path,import.meta.url);
const history=JSON.parse(readFileSync(file('data/references/registro_historico_v5.json')));
const metrics=[
  ['CON','hitting',s=>s.hits,s=>s.atBats,1],
  ['POW','hitting',s=>s.totalBases-s.hits,s=>s.atBats,1],
  ['DIS','hitting',s=>s.baseOnBalls-s.intentionalWalks,s=>s.plateAppearances,1],
  ['K9','pitching',s=>s.strikeOuts,s=>s.outs,1],
  ['BB9','pitching',s=>s.baseOnBalls,s=>s.outs,-1],
  ['H9','pitching',s=>s.hits,s=>s.outs,-1],
  ['HR9','pitching',s=>s.homeRuns,s=>s.outs,-1],
];
const byGroup=new Map();
for(const {season,phase,league_id,group,player_id,stats} of history){
  if(phase!=='R'||league_id!==131||season<2023||season>2025)continue;
  if(!['hitting','pitching'].includes(group))continue;
  const key=group+'/'+player_id;
  const rows=byGroup.get(key)??[];
  rows.push({season,stats});
  byGroup.set(key,rows);
}

function sum(rows,read){
  const values=rows.map(({stats})=>read(stats));
  return values.every(value=>Number.isSafeInteger(value)&&value>=0)
    ?values.reduce((total,value)=>total+value,0):NaN;
}

function sufficient(group,rows,validation=false){
  if(group==='hitting'){
    return sum(rows,s=>s.plateAppearances)>=(validation?60:100)&&sum(rows,s=>s.atBats)>=(validation?45:75);
  }
  return sum(rows,s=>s.outs)>=(validation?45:90);
}

function cohort(group,rows){
  if(group==='hitting')return 'bateadores';
  const fraction=sum(rows,s=>s.gamesStarted)/sum(rows,s=>s.gamesPitched);
  if(fraction>=0.5&&fraction<=1)return 'abridores';
  if(fraction>=0&&fraction<=0.1)return 'relevistas';
  return null;
}

const notLatest=row=>row.season<2025;
const latest=row=>row.season===2025;
const training=Object.entries(Object.fromEntries(byGroup)).flatMap(([key,rows])=>{
  const group=key.split('/')[0];
  const train=rows.filter(notLatest);
  const held=rows.filter(latest);
  const role=cohort(group,train);
  if(!role||!sufficient(group,train))return [];
  const matchingRole=role===cohort(group,held);
  return [{group,role,train,held:matchingRole&&sufficient(group,held,true)?held:null}];
});

const bounded=value=>Math.max(1,Math.min(99,Math.round(value)));
const median=ordered=>(ordered[Math.floor((ordered.length-1)/2)]+ordered[Math.floor(ordered.length/2)])/2;
const ordered=values=>[...values].sort((a,b)=>a-b);
function scale(value,distribution){
  const below=distribution.filter(entry=>entry<value).length;
  const ties=distribution.filter(entry=>entry===value).length;
  const center=median(ordered(distribution));
  const mad=median(ordered(distribution.map(entry=>Math.abs(entry-center))));
  return {
    percentile:bounded(1+98*(below+(ties-1)/2)/(distribution.length-1)),
    robust:mad>0?bounded(50+16*(value-center)/(1.4826*mad)):null,
  };
}

const round=value=>Math.round(value*100)/100;
const comparison=Object.fromEntries(metrics.map(([code,group,numerator,denominator,direction])=>{
  const rate=rows=>direction*(group==='pitching'?27:1)*sum(rows,numerator)/sum(rows,denominator);
  const differences=[];
  const sensitivity=[];
  const seasonCounts={};
  const coverage=Object.values(attributeCoverage).filter(row=>row.estimates?.some(entry=>entry.code===code));
  for(const role of group==='hitting'?['bateadores']:['abridores','relevistas']){
    const train=training.filter(record=>record.role===role).flatMap(record=>{
      const original=rate(record.train);
      const held=record.held?rate(record.held):null;
      return Number.isFinite(original)?[{original,held}]:[];
    });
    const tested=train.filter(row=>Number.isFinite(row.held));
    seasonCounts[role]=tested.length;

    for(const {original,held} of (tested.length>=10?tested:[])){
      const prediction=scale(original,train.map(row=>row.original));
      const reference=scale(held,tested.map(row=>row.held)).percentile;
      if(prediction.robust!==null)differences.push({
        percentile:Math.abs(prediction.percentile-reference),robust:Math.abs(prediction.robust-reference),
      });
    }
    const known=coverage.filter(row=>row.cohort===role);
    const peers=known.map(row=>direction*row.estimates.find(entry=>entry.code===code).rate);
    for(const row of known){
      const splits=byGroup.get(group+'/'+row.historicalId);
      const whole=scale(rate(splits),peers);
      for(const leave of [2023,2024,2025]){
        if(!splits.some(part=>part.season===leave))continue;
        const remaining=splits.filter(part=>part.season!==leave);
        if(!sufficient(group,remaining))continue;
        const reduced=scale(rate(remaining),peers);
        if(reduced.robust!==null&&whole.robust!==null)sensitivity.push({
          percentile:Math.abs(reduced.percentile-whole.percentile),robust:Math.abs(reduced.robust-whole.robust),
          nearMinimum:group==='hitting'?sum(remaining,s=>s.plateAppearances)<150:sum(remaining,s=>s.outs)<135,
        });
      }
    }
  }
  const means=(samples)=>Object.fromEntries(['percentile','robust'].map(method=>[method,
    samples.length?round(samples.reduce((sum,row)=>sum+row[method],0)/samples.length):null]));
  const mae=means(differences);
  const method=mae.percentile!==null&&mae.percentile+0.5<mae.robust?'percentile':'robust';
  const largestGaps=coverage.map(row=>{
    const values=row.estimates.find(entry=>entry.code===code);
    return {name:row.name,playerUid:row.playerUid,percentile:values.percentile,robust:values.robust,
      difference:values.robust===null?null:Math.abs(values.percentile-values.robust)};
  }).filter(row=>row.difference!==null).sort((a,b)=>b.difference-a.difference).slice(0,5);
  return [code,{method,validated:differences.length,seasonCounts,mae,
    sensitivitySlices:sensitivity.length,sensitivity:means(sensitivity),
    nearMinimum:means(sensitivity.filter(row=>row.nearMinimum)),largestGaps}];
}));

const rows=Object.values(attributeCoverage).filter(row=>row.status==='estimated');
const active={};
for(const row of rows){
  const group=row.position==='P'?'pitching':'hitting';
  const splits=byGroup.get(group+'/'+row.historicalId);
  const seasons=new Set(splits.map(part=>part.season));
  const amount=group==='pitching'?row.stats.outs:row.stats.plateAppearances;
  if(seasons.size<2||!seasons.has(2025)||amount<(group==='pitching'?135:150)||
    (group==='hitting'&&row.stats.atBats<100))continue;
  const prior=group==='pitching'?135:150;
  const ratings=Object.fromEntries(row.estimates.flatMap(entry=>{
    const reviewed=entry[comparison[entry.code].method];
    return reviewed===null||comparison[entry.code].seasonCounts[row.cohort]<10?[]:
      [[entry.code,bounded(50+(reviewed-50)*amount/(amount+prior))]];
  }));
  if(Object.keys(ratings).length)active[row.playerUid]=ratings;
}
const output={sourceSha256:attributePilot.sourceSha256,comparison,active};
writeFileSync(file('js/league/attribute-calibration-data.js'),
  '// Generado por tools/calibrate-career-attributes.mjs.\nexport const attributeCalibration='+JSON.stringify(output,null,2)+';\n');
console.log(JSON.stringify({
  active:Object.keys(active).length,
  comparisons:Object.fromEntries(Object.entries(comparison).map(([key,data])=>[key,
    [data.method,data.validated,data.mae,data.sensitivity,data.nearMinimum]])),
},null,2));
