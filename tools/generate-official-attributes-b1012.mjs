import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {historicalAttributes} from '../js/league/historical-attributes.js';
const at=path=>new URL('../'+path,import.meta.url);
const raw=readFileSync(at('data/references/Quisqueya_Dugout_V6_Engine_Active_381.json'));
const official=JSON.parse(raw);
const {players}=JSON.parse(readFileSync(at('data/catalogo_v6_base.json')));
const arms='K9 BB9 H9 HR9 STA CLT_PIT VEL_PIT MOV CTL'.split(' ').sort().join();
const bats='CON POW DIS VIS CLT_BAT VEL_RUN ROB FLD RNG ARM ACC REA'.split(' ').sort().join();
const catchers='CON POW DIS VIS CLT_BAT VEL_RUN ROB FLD RNG ARM ACC REA BLK POP'.split(' ').sort().join();
if(official.playersCount!==players.length||Object.keys(official.active).length!==players.length)throw Error('Cobertura oficial distinta del catálogo');
for(const player of players){
  if(!Object.hasOwn(official.active,player.playerUid))throw Error('Falta UID '+player.playerUid);
  const row=official.active[player.playerUid];
  const expected=player.listedPosition==='P'?arms:player.listedPosition==='C'?catchers:bats;
  if(Object.keys(row).sort().join()!==expected||
    !Object.values(row).every(value=>Number.isInteger(value)&&value>=0&&value<=99)){
      throw Error('Atributos oficiales inválidos para '+player.name);
  }
}
const labels=Object.fromEntries(historicalAttributes.map(({code,name})=>[code,name]));
const sourceSha256=createHash('sha256').update(raw).digest('hex');
writeFileSync(at('js/league/official-attributes-data.js'),
  '// Generado por tools/generate-official-attributes-b1012.mjs.\nexport const officialAttributes='+
  JSON.stringify({model:official.model,sourceSha256,labels,active:official.active})+';\n');
console.log(sourceSha256);
