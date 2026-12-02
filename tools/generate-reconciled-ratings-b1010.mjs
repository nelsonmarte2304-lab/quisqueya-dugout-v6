import {writeFileSync} from 'node:fs';
import {hybridRatings as baseline} from '../js/league/career-hybrid-ratings.js';
import {read,summerRows,risp,splits,sum,ratio,shrink,scale,combine,factor,leagues,calculateOvr} from './generate-hybrid-ratings-b109.mjs';

const external=read('conciliacion_atributos_b1010.json');
const externalByUid=new Map(external.snapshot.filter(row=>row.uid).map(row=>[row.uid,row]));
const situations=Map.groupBy(external.situations,row=>row.id);
const motion=Map.groupBy(external.motion,row=>row.id);

function reconcile(uid,current){
  const other=externalByUid.get(uid);
  const id=current.identity.id;
  const changes=[];
  const ratings={...current.ratings};
  let repertoire=current.repertoire;
  if(id!=null&&other?.id===id){
    const pitcher=current.position==='P';
    const group=pitcher?'pitching':'hitting';
    const {level,years}=summerRows(id,group);
    const summer=(situations.get(id)??[]).filter(row=>row.sport===level&&years.has(row.year)&&row.family===group);
    const summerAb=sum(summer,'ab');
    if(summerAb){
      const menOn=pitcher?splits.filter(row=>row.id===id&&row.split==='ron'):[];
      const winter=menOn.length?menOn:risp.filter(row=>row.playerId===id&&row.group===group);
      const ab=sum(winter,'ab');
      const winterAvg=ratio(sum(winter,menOn.length?'h':'hits'),ab);
      const summerAvg=shrink(ratio(sum(summer,'h'),summerAb),summerAb,.245,40);
      const mixed=combine(winterAvg==null?null:shrink(winterAvg,ab,.245,40),summerAvg,factor[level],pitcher);
      const key=pitcher?'pitching_clutch':'clutch';
      const metric=pitcher?(menOn.length?'AVG permitido con corredores en base':'AVG permitido RISP como aproximación'):'AVG RISP';
      ratings[key]={value:pitcher?scale(mixed,.350,.170):scale(mixed,.170,.350),source:'stats',
        sample:{origin:ab?'LIDOM 35% + '+leagues[level]+' 65%':leagues[level],
          metric:metric+' · LIDOM '+ab+' AB · verano '+summerAb+' AB'}};
      changes.push(pitcher?'Clutch de pitcheo':'Clutch de bateo');
    }
    const recentMotion=pitcher&&!repertoire?.approved?(motion.get(id)??[]):[];
    if(recentMotion.length){
      repertoire={season:2026,origin:'Baseball Savant · MLB regular 2026',
        rows:recentMotion.map(({id:ignored,...row})=>row)};
      const fastball=repertoire.rows.filter(row=>['FF','SI','FC'].includes(row.code)).sort((a,b)=>b.samples-a.samples)[0];
      if(fastball){
        ratings.velocity={value:scale(fastball.mph,88,101,40,99),source:'stats',
          sample:{origin:repertoire.origin,metric:fastball.mph+' mph · promedio publicado'}};
      }
      changes.push('Repertorio medido 2026');
    }
  }
  return {...current,ratings,repertoire,changes,externalOvr:other?.ovr??null,oldOvr:current.ovr,
    ...calculateOvr(current.ovrRole,ratings),supported:calculateOvr(current.ovrRole,Object.fromEntries(
      Object.entries(ratings).map(([key,rating])=>[key,{value:rating.source==='stats'?100:0}])
    )).base};
}

const profiles=Object.fromEntries(Object.entries(baseline.profiles).map(([uid,row])=>[uid,reconcile(uid,row)]));
const rows=Object.values(profiles);
const hasEvidence=row=>Object.values(row.ratings).some(item=>item.source==='stats');
const summary={...baseline.summary,withEvidence:rows.filter(hasEvidence).length,
  withoutEvidence:rows.filter(row=>!hasEvidence(row)).length,
  estimates:rows.flatMap(row=>Object.values(row.ratings)).filter(row=>row.source==='stats').length,
  neutral:rows.flatMap(row=>Object.values(row.ratings)).filter(row=>row.source==='neutral').length,
  repertoires:rows.filter(row=>row.repertoire?.origin).length,
  byTeam:Object.fromEntries([...Map.groupBy(rows,row=>row.teamId)].map(([team,players])=>[team,{
    ...baseline.summary.byTeam[team],evidence:players.filter(hasEvidence).length,
    ovr:Number((sum(players,'ovr')/players.length).toFixed(2)),
    evidenceShare:Number((sum(players,'supported')/players.length).toFixed(1)),
  }])),
};
for(const row of rows)row.supported=Math.round(row.supported);
writeFileSync(new URL('../js/league/career-reconciled-ratings.js',import.meta.url),
  '// Generado por tools/generate-reconciled-ratings-b1010.mjs.\nexport const reconciledRatings='+
  JSON.stringify({labels:baseline.labels,profiles,summary})+';\n');
const compared=Object.entries(profiles).map(([uid,p])=>({uid,...p,roleExternal:externalByUid.get(uid)?.role}));
const excluded=external.snapshot.filter(row=>!row.uid||!Object.hasOwn(profiles,row.uid));
const csv=value=>{
  const text=String(value??'');
  return '"'+(typeof value==='string'&&/^[=+@-]/.test(text)?"'"+text:text).replaceAll('"','""')+'"';
};
writeFileSync(new URL('../REVISION_OVR_B10_10.csv',import.meta.url),'\uFEFF'+[
  ['UID','Jugador','Equipo','Rol V6','Rol externo','OVR B10.9','OVR externo','OVR conciliado','Cambio','Evidencia incorporada'],
  ...compared.map(r=>[r.uid,r.name,r.teamId,r.ovrRole,r.roleExternal,r.oldOvr,r.externalOvr,r.ovr,r.ovr-r.oldOvr,r.changes.join(' / ')]),
  ...excluded.map(r=>['',r.name,r.team,'',r.role,'',r.ovr,'','','Fuera del catálogo V6']),
].map(row=>row.map(csv).join(',')).join('\r\n')+'\r\n');
console.log(JSON.stringify({
  linked:compared.filter(row=>row.externalOvr!=null).length,
  playersUpdated:compared.filter(row=>row.changes.length).length,
  ovrChanged:compared.filter(row=>row.ovr!==row.oldOvr).length,
  clutchBat:compared.filter(row=>row.changes.includes('Clutch de bateo')).length,
  clutchPitch:compared.filter(row=>row.changes.includes('Clutch de pitcheo')).length,
  repertoires:compared.filter(row=>row.changes.includes('Repertorio medido 2026')).length,
  excluded:excluded.map(row=>row.name),externalSha256:external.externalSha256,
},null,2));
