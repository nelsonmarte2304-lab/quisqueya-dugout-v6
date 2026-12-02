import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {preferredRatings} from '../js/league/career-preferred-ratings.js';
const file=path=>new URL('../'+path,import.meta.url);
const bytes=readFileSync(file('data/references/Quisqueya_Dugout_Atributos_MLBShow_384.json'));
const entries=JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,''));
const expected=preferredRatings.profiles;
const byUid=Object.create(null);
const outside=[];
for(const entry of entries){
  const uid=entry.player_uid_v6;
  if(!Object.hasOwn(expected,uid)){outside.push(entry.name);continue;}
  if(Object.hasOwn(byUid,uid)||!Number.isInteger(entry.ovr)||entry.ovr<40||entry.ovr>99||
    (expected[uid].identity.id&&entry.mlbam_id&&expected[uid].identity.id!==entry.mlbam_id)){
    throw Error('OVR o identidad incompatible: '+entry.name);
  }
  byUid[uid]=entry.ovr;
}
if(Object.keys(byUid).length!==Object.keys(expected).length)throw Error('El archivo no cubre el catálogo V6');
const result={sha256:createHash('sha256').update(bytes).digest('hex'),byUid};
writeFileSync(file('js/league/official-ovr-data.js'),
  '// Generado por tools/generate-official-ovr-b1013.mjs.\nexport const officialOvr='+JSON.stringify(result)+';\n');
console.log(JSON.stringify({matched:Object.keys(byUid).length,changed:Object.keys(byUid).filter(uid=>byUid[uid]!==expected[uid].ovr).length,outside,sha256:result.sha256}));
