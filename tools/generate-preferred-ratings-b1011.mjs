import {readFileSync,writeFileSync} from 'node:fs';
import {reconciledRatings as previous} from '../js/league/career-reconciled-ratings.js';
const raw=JSON.parse(readFileSync(new URL('../data/references/conciliacion_atributos_b1010.json',import.meta.url)));
const known=new Map();
for(const row of raw.snapshot){
  if(!row.uid||!Object.hasOwn(previous.profiles,row.uid))continue;
  if(known.has(row.uid))throw Error('UID externo repetido: '+row.uid);
  known.set(row.uid,row);
}
const profiles=Object.fromEntries(Object.entries(previous.profiles).map(([uid,p])=>{
  const ext=known.get(uid);
  if(!ext||!Number.isInteger(ext.ovr)||ext.ovr<40||ext.ovr>99||
    (p.identity.id!=null&&ext.id!=null&&p.identity.id!==ext.id)){
    throw Error('Ficha externa incompatible: '+uid);
  }
  const ratings={};
  for(const [code,value] of Object.entries(ext.attributes)){
    if(!Object.hasOwn(previous.labels,code)||!Number.isInteger(value)||value<0||value>99)throw Error('Atributo externo inválido: '+uid+' '+code);
    const old=p.ratings[code];
    ratings[code]=p.repertoire?.approved&&['velocity','break'].includes(code)
      ?{...old,sample:{...old.sample,origin:'Referencia protegida'}}
      :{value,source:'external',sample:{origin:'Valoración externa',metric:'Nota del archivo original'}};
  }
  return [uid,{...p,ratings,ovr:ext.ovr,externalRole:ext.role,previousReconciledOvr:p.ovr}];
}));
const rows=Object.values(profiles);
const summary={...previous.summary,
  byTeam:Object.fromEntries([...Map.groupBy(rows,p=>p.teamId)].map(([team,players])=>[team,{
    total:players.length,ovr:Number((players.reduce((sum,p)=>sum+p.ovr,0)/players.length).toFixed(2)),
  }])),
};
writeFileSync(new URL('../js/league/career-preferred-ratings.js',import.meta.url),
  '// Generado por tools/generate-preferred-ratings-b1011.mjs.\nexport const preferredRatings='+
  JSON.stringify({labels:previous.labels,profiles,summary})+';\n');
console.log('OVR externos adoptados: '+rows.length);
