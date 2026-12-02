import {readFileSync,writeFileSync} from 'node:fs';
import {expandedRatings} from '../js/league/career-expanded-ratings.js';
const read=file=>JSON.parse(readFileSync(new URL('../data/references/'+file,import.meta.url)));
const catalog=JSON.parse(readFileSync(new URL('../data/catalogo_v6_base.json',import.meta.url)));
const lidom=read('estadisticas_lidom_atributos_b106.json').records.filter(r=>r.season>=2023);
const overseas=['mlb_milb_atributos_b107.json','mlb_milb_identificados_b107.json','mlb_milb_cruce_final_b107.json']
  .flatMap(file=>read(file).records);
const splits=read('lidom_splits_b109.json');
const summerSplits=read('verano_splits_b109.json');
const oaa=read('statcast_oaa_b109.json');
const risp=read('lidom_risp_b107.json').records.filter(r=>r.season>=2023);
const factor={1:1,11:.85,12:.75,13:.65,14:.65};
const leagues={1:'MLB',11:'AAA',12:'AA',13:'A+',14:'A'};
export const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export const scale=(v,lo,hi,outLo=25,outHi=99)=>Math.round(outLo+(outHi-outLo)*clamp((v-lo)/(hi-lo),0,1));
export const combine=(winter,summer,multiplier=1,inverse=false)=>{
  const translated=summer==null?null:inverse?summer/multiplier:summer*multiplier;
  return winter==null?translated:translated==null?winter:.35*winter+.65*translated;
};
export const weights={
  C:[22,20,12,6,22,14,4], '1B':[26,32,16,8,10,4,4], '2B':[26,18,14,6,20,6,10],
  '3B':[24,26,14,8,14,10,4],SS:[22,16,12,6,24,10,10],LF:[26,28,14,8,10,8,6],
  RF:[26,28,14,8,10,8,6],CF:[24,20,14,6,16,8,12],DH:[34,36,20,10,0,0,0],
  SP:[22,22,16,16,10,8,6],RP:[26,28,18,2,10,12,4],
};
const labels={contact_r:'Contacto vs D',contact_l:'Contacto vs Z',power_r:'Poder vs D',power_l:'Poder vs Z',vision:'Visión',
  discipline:'Disciplina',clutch:'Clutch de bateo',speed:'Velocidad de carrera',stealing:'Robo',fielding:'Fildeo',reaction:'Reacción',
  arm_strength:'Fuerza de brazo',arm_accuracy:'Precisión de brazo',stamina:'Resistencia',h_per_9:'H/9',k_per_9:'K/9',
  bb_per_9:'BB/9',hr_per_9:'HR/9',pitching_clutch:'Clutch de pitcheo',velocity:'Velocidad de pitcheo',break:'Quiebre'};
const sum=(rows,key)=>rows.reduce((n,row)=>n+(Number.isFinite(row[key])?row[key]:0),0);
const ratio=(a,b)=>b>0?a/b:null;
const unique=rows=>[...new Map(rows.map(r=>[[r.season,r.sport,r.teamId,r.group,r.position,r.split].join('/'),r])).values()];
function summerRows(id,group){
  const eligible=unique(overseas.filter(x=>x.playerId===id&&x.group===group&&x.season>=2024&&x.season<=2026&&factor[x.sport]));
  const exposure=group==='hitting'?'plateAppearances':'outs';
  const latest=Math.max(...eligible.filter(r=>r.stats[exposure]>0).map(r=>r.season));
  const current=eligible.filter(r=>r.season>=latest-1);
  const levels=[1,11,12,13,14].filter(s=>current.some(r=>r.sport===s&&r.stats[exposure]>0));
  const level=levels.find(s=>sum(current.filter(r=>r.sport===s).map(r=>r.stats),exposure)>=(group==='hitting'?40:45))??levels[0];
  const selected=current.filter(r=>r.sport===level);
  return {level,rows:selected.map(r=>r.stats),years:new Set(selected.map(r=>r.season))};
}
function hitting(rows){
  const ab=sum(rows,'atBats'),pa=sum(rows,'plateAppearances'),hits=sum(rows,'hits');
  return {ab,pa,avg:ratio(hits,ab),iso:ratio(sum(rows,'totalBases')-hits,ab),
    k:ratio(sum(rows,'strikeOuts'),pa),bb:ratio(sum(rows,'baseOnBalls'),pa),
    attempts:sum(rows,'stolenBases')+sum(rows,'caughtStealing'), steals:sum(rows,'stolenBases')};
}
function pitching(rows){
  const outs=sum(rows,'outs'),games=sum(rows,'gamesPitched'),starts=sum(rows,'gamesStarted');
  return {outs,games,starts,ip:ratio(outs,games*3),h:ratio(27*sum(rows,'hits'),outs),k:ratio(27*sum(rows,'strikeOuts'),outs),
    bb:ratio(27*sum(rows,'baseOnBalls'),outs),hr:ratio(27*sum(rows,'homeRuns'),outs)};
}
const shrink=(v,n,mean,min)=>v==null?mean:n>=min?v:(v*n+mean*(min-n))/min;
const average=(a,b)=>(a+b)/2;
function weightedValue(position,v){
  const hand=(key)=>.65*v(key+'_r')+.35*v(key+'_l');
  const pitcher=position==='SP'||position==='RP';
  const values=pitcher?[v('h_per_9'),v('k_per_9'),v('bb_per_9'),v('stamina'),v('hr_per_9'),v('pitching_clutch'),average(v('velocity'),v('break'))]
    :[hand('contact'),hand('power'),average(v('vision'),v('discipline')),v('clutch'),average(v('fielding'),v('reaction')),
      average(v('arm_strength'),v('arm_accuracy')),v('speed')];
  return values.reduce((sum,value,i)=>sum+value*weights[position][i]/100,0);
}
export function calculateOvr(position,ratings){
  const raw=weightedValue(position,key=>ratings[key]?.value??50);
  return {base:Number(raw.toFixed(2)),ovr:clamp(Math.round(raw+13),40,99)};
}
function calculate(player){
  const ref=expandedRatings.profiles[player.playerUid],id=ref.identity.id,position=player.listedPosition;
  const role=position==='P'?(ref.role==='abridor'||ref.role==='carga de abridor'?'SP':'RP'):position==='OF'?'LF':position;
  const group=position==='P'?'pitching':'hitting';
  const winter=unique(lidom.filter(r=>r.playerId===id&&r.group===group)).map(r=>r.stats);
  const {level,rows:summer,years}=summerRows(id,group);
  const ratings={};
  const put=(code,value,origin,detail)=>{ratings[code]={value:clamp(Math.round(value),0,99),
    source:origin==='Referencia neutral'?'neutral':origin==='Decisión protegida'?'protected':'stats',sample:{origin,metric:detail}};};
  const mixed=(winterValue,summerValue,inverse=false)=>combine(winterValue,summerValue,factor[level]??1,inverse);
  const origin=(a,b)=>a!=null&&b!=null?'LIDOM 35% + '+leagues[level]+' 65%':b!=null?leagues[level]:a!=null?'LIDOM':'Referencia neutral';
  const fromRate=(code,a,b,lo,hi,prior,n,min,metric,inverse=false)=>{
    const winterAdjusted=a==null&&b!=null?null:shrink(a,n,prior,min);
    const context=a!=null&&n<min?' · LIDOM suavizado por muestra corta':'';
    put(code,scale(mixed(winterAdjusted,b,inverse),lo,hi),origin(a,b),metric+context);
  };
  const observed=(code,prior,detail)=>{
    const reference=ref.ratings[prior];
    if(reference?.source==='stats')put(code,reference.value,reference.sample.origin,detail);
    else put(code,50,'Referencia neutral',detail);
  };
  const situation=(field)=>risp.filter(row=>row.playerId===id&&row.group===field);
  if(group==='hitting'){
    const h=hitting(winter),s=hitting(summer);
    for(const [hand,split] of [['r','vr'],['l','vl']]){
      const byHand=splits.filter(row=>row.id===id&&row.split===split);
      const ab=sum(byHand,'ab'),hits=sum(byHand,'h'),validTb=byHand.length&&byHand.every(row=>Number.isFinite(row.tb));
      const wa=ratio(hits,ab),wi=validTb?ratio(sum(byHand,'tb')-hits,ab):null;
      const matches=unique(summerSplits.filter(row=>row.id===id&&row.sport===level&&years.has(row.season)&&row.split===split));
      const summerAb=sum(matches,'ab'),summerH=sum(matches,'h');
      const directAvg=ratio(summerH,summerAb);
      const directIso=matches.length&&matches.every(row=>Number.isFinite(row.tb))?ratio(sum(matches,'tb')-summerH,summerAb):null;
      const summerAvg=directAvg==null?s.avg:shrink(directAvg,summerAb,s.avg??.245,40);
      const summerIso=directIso==null?s.iso:shrink(directIso,summerAb,s.iso??.110,40);
      const note=(direct,global)=>direct!=null?' · Verano por mano '+summerAb+' AB':global!=null?' · Verano global como estimación':'';
      fromRate('contact_'+hand,wa??h.avg,summerAvg,.180,.340,.245,wa==null?h.ab:ab,40,
        (wa==null?'AVG LIDOM global si disponible':'AVG LIDOM por mano · '+ab+' AB')+note(directAvg,s.avg));
      fromRate('power_'+hand,wi??h.iso,summerIso,.050,.280,.110,wi==null?h.ab:ab,40,
        (wi==null?'ISO LIDOM global si disponible':'ISO LIDOM por mano · '+ab+' AB')+note(directIso,s.iso));
    }
    fromRate('vision',h.k,s.k,.35,.08,.22,h.ab,40,'Ponches por aparición',true);
    fromRate('discipline',h.bb,s.bb,.03,.16,.08,h.ab,40,'Boletos por aparición');
    const r=situation('hitting'),ab=sum(r,'ab'),a=ratio(sum(r,'hits'),ab);
    put('clutch',scale(shrink(a,ab,.245,40),.170,.350),a==null?'Referencia neutral':'LIDOM','AVG RISP · '+ab+' AB');
    const tries=h.attempts+s.attempts,steals=h.steals+s.steals;
    put('stealing',scale(shrink(ratio(steals,tries),tries,.70,15),.5,.88),tries?'LIDOM / verano':'Referencia neutral','Robos · '+steals+'/'+tries+' intentos');
    if(ref.ratings.VEL_RUN?.source==='stats')observed('speed','VEL_RUN','Velocidad de carrera medida');
    else{
      const pa=h.pa+s.pa;
      const full=readHistoricalById.get(id)??[];
      const trips=sum(full,'triples');
      const evidence=pa>0||full.length>0;
      const sprint=50+clamp((shrink(ratio(tries,pa),pa,.04,150)-.04)*280+(shrink(ratio(trips,sum(full,'atBats')),sum(full,'atBats'),.006,150)-.006)*650,-20,30);
      put('speed',sprint,evidence?'Indicador de juego':'Referencia neutral','Triples por AB de LIDOM e intentos de robo por PA');
    }
    const base={SS:70,CF:70,'2B':65,'3B':65,C:65,LF:55,RF:55,'1B':45,DH:50}[role]??55;
    const field=ref.ratings.FLD?.sample;
    const range=ref.ratings.RNG?.sample;
    const errorRate=field?.metric==='Errores por oportunidad'?field.rate:null;
    const fldAdjust=errorRate==null?0:clamp((.035-errorRate)*320,-14,14);
    const assists=fieldingById.get(id)?.filter(r=>position==='OF'?['LF','CF','RF'].includes(r.position):r.position===position).map(r=>r.stats)??[];
    const chances=sum(assists,'chances');
    const armAdjust=chances>=55?clamp((ratio(sum(assists,'assists'),chances)-.22)*24,-7,7):0;
    const df=(code,old,value,detail)=>{
      const measured=ref.ratings[old]?.sample?.origin?.includes('Baseball Savant');
      if(measured)observed(code,old,detail);
      else put(code,value,errorRate!=null||chances>=55?'Base posicional ajustada':'Referencia neutral',detail);
    };
    if(role!=='DH'){
      const measured=oaa.filter(item=>item.id===id&&(item.position===position||position==='OF'&&['LF','CF','RF','OF'].includes(item.position)))
        .sort((a,b)=>b.year-a.year)[0];
      if(measured)put('fielding',base+clamp(measured.oaa*1.8,-22,24),'Baseball Savant · MLB','OAA '+measured.oaa+' · '+measured.year+' · '+measured.position);
      else df('fielding','FLD',base+fldAdjust,'Posición y tasa de errores');
      df('reaction','REA',base+fldAdjust*.5+(range?clamp((ref.ratings.RNG.value-50)*.25,-7,7):0),'Posición, fildeo y alcance');
      df('arm_strength','ARM',base+armAdjust,'Medición de brazo o asistencias por oportunidad');
      df('arm_accuracy','ACC',base+fldAdjust*.75+armAdjust*.35,'Indicador de precisión por errores y asistencias');
    }
  }else{
    const h=pitching(winter),s=pitching(summer);
    for(const [code,key,lo,hi,prior,inv] of [
      ['h_per_9','h',11.5,5.5,8.7,true],['k_per_9','k',4.5,13,8,false],
      ['bb_per_9','bb',5.5,1.2,3.5,true],['hr_per_9','hr',2,.3,.95,true],
    ])fromRate(code,h[key],s[key],lo,hi,prior,h.outs,45,labels[code],inv);
    const innings=mixed(h.ip,s.ip)??(role==='SP'?4.5:1);
    put('stamina',scale(innings,1,6+2/3,25,95),origin(h.ip,s.ip),'Entradas por aparición');
    const on=splits.filter(r=>r.id===id&&r.split==='ron'),situ=on.length?on:situation('pitching');
    const ab=sum(situ,'ab'),a=ratio(sum(situ,on.length?'h':'hits'),ab);
    put('pitching_clutch',scale(shrink(a,ab,.245,40),.350,.170),a==null?'Referencia neutral':'LIDOM',
      (on.length?'AVG permitido con hombres en base':'AVG permitido RISP como aproximación')+' · '+ab+' AB');
    const repertoire=ref.repertoire;
    const fast=repertoire?.rows.filter(row=>['FF','SI','FC'].includes(row.code)&&Number.isFinite(row.mph))
      .sort((a,b)=>b.samples-a.samples)[0];
    const approved=repertoire?.velocity??repertoire?.rows.find(row=>row.code==='FF')?.speedMphRange?.reduce((a,b)=>a+b/2,0);
    const mph=approved??fast?.mph;
    put('velocity',mph==null?50:scale(mph,88,101,40,99),approved!=null?'Decisión protegida':fast?repertoire.origin:'Referencia neutral',
      mph==null?'Sin promedio documentado':mph+' mph · '+(approved!=null?'referencia aprobada':'promedio publicado'));
    const breaking=repertoire?.approved?[]:repertoire?.rows.filter(p=>['SL','CU','ST','KC','SV','KN'].includes(p.code)&&
      Number.isFinite(p.whiff)&&p.samples>=50)??[];
    const volume=sum(breaking,'samples');
    const whiff=ratio(breaking.reduce((n,p)=>n+p.whiff*p.samples,0),volume);
    put('break',whiff==null?50:scale(whiff,15,45),whiff==null?'Referencia neutral':repertoire.origin,
      whiff==null?'Sin indicador comparable de quiebre':'Swings fallidos de rompientes como indicador indirecto · '+volume+' lanzamientos');
  }
  return {...ref,ratings,role:position==='P'?role:null,ovrRole:role,...calculateOvr(role,ratings),
    supported:Math.round(weightedValue(role,key=>ratings[key]?.source==='stats'?100:0))};
}
const readHistoricalById=Map.groupBy(read('registro_historico_v5.json').filter(r=>r.season>=2023&&r.phase==='R'&&r.league_id===131&&r.group==='hitting').map(r=>({...r.stats,playerId:r.player_id})),r=>r.playerId);
const fieldingById=Map.groupBy(lidom.filter(row=>row.group==='fielding'),r=>r.playerId);
if(process.argv[1]?.endsWith('generate-hybrid-ratings-b109.mjs')){
  const profiles=Object.fromEntries(catalog.players.map(p=>[p.playerUid,calculate(p)]));
  const all=Object.values(profiles);
  const summary={...expandedRatings.summary,withEvidence:all.filter(p=>Object.values(p.ratings).some(r=>r.source==='stats')).length};
  summary.withoutEvidence=all.length-summary.withEvidence;
  summary.byTeam=Object.fromEntries([...Map.groupBy(all,p=>p.teamId)].map(([key,rows])=>[key,{
    total:rows.length,linked:rows.filter(p=>p.identity.id).length,evidence:rows.filter(p=>Object.values(p.ratings).some(r=>r.source==='stats')).length,
    ovr:Number((sum(rows,'ovr')/rows.length).toFixed(2)),evidenceShare:Number((sum(rows,'supported')/rows.length).toFixed(1)),
  }]));
  for(const key of ['improved','lost','shortEstimates','ambiguousSplits'])delete summary[key];
  summary.estimates=all.flatMap(p=>Object.values(p.ratings)).filter(r=>r.source==='stats').length;
  summary.neutral=all.flatMap(p=>Object.values(p.ratings)).filter(r=>r.source==='neutral').length;
  writeFileSync(new URL('../js/league/career-hybrid-ratings.js',import.meta.url),
    '// Generado por tools/generate-hybrid-ratings-b109.mjs.\nexport const hybridRatings='+JSON.stringify({labels,profiles,summary})+';\n');
  console.log(JSON.stringify({total:all.length,minimum:Math.min(...all.map(p=>p.ovr)),maximum:Math.max(...all.map(p=>p.ovr)),
    above88:all.filter(p=>p.ovr>=88).length,regulars:all.filter(p=>p.ovr>=72&&p.ovr<=79).length,summary},null,2));
}

export {read,summerRows,risp,splits,sum,ratio,shrink,factor,leagues};
