import fs from 'node:fs';
import {createHash} from 'node:crypto';
const [externalFile,cacheFile]=process.argv.slice(2);
const bytes=fs.readFileSync(externalFile);
const external=JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,''));
const cache=JSON.parse(fs.readFileSync(cacheFile,'utf8').replace(/^\uFEFF/,''));
const base=JSON.parse(fs.readFileSync(new URL('../data/catalogo_v6_base.json',import.meta.url)));
const valid=new Set(base.players.map(x=>x.playerUid));
const snapshot=external.map(({player_uid_v6,mlbam_id,name,team,primary_position,ovr,level_multiplier,highest_summer_level,attributes})=>
  ({uid:player_uid_v6??null,id:mlbam_id??null,name,team,role:primary_position,ovr,multiplier:level_multiplier,summer:highest_summer_level,attributes}));
const eligible=new Set(snapshot.filter(p=>valid.has(p.uid)&&Number.isInteger(p.id)).map(p=>p.id));
const selected=new Map(), conflicts=new Set();
for(const id of eligible){
  for(const group of cache.peopleById[id]?.stats??[]){
    const family=group.group?.displayName;
    if(!['hitting','pitching'].includes(family))continue;
    for(const row of group.splits??[]){
      const year=Number(row.season),sport=row.sport?.id,split=row.split?.code;
      if(row.gameType!=='R'||year<2024||year>2026||![1,11,12,13,14].includes(sport)||
        (family==='hitting'?split!=='risp':split!=='ron')||row.player?.id!==id||!row.team?.id)continue;
      const {atBats:ab,hits:h}=row.stat??{};
      if(!Number.isInteger(ab)||ab<=0||!Number.isInteger(h)||h<0||h>ab)continue;
      const key=[id,sport,year,family,row.team.id,split].join('/');
      const old=selected.get(key);
      if(old&&(old.ab!==ab||old.h!==h))conflicts.add(key);
      selected.set(key,{id,sport,year,family,teamId:row.team.id,split,ab,h});
    }
  }
}
const motion=[];
for(const row of cache.savant.movement_2026??[]){
  const id=Number(row.pitcher_id),samples=Number(row.pitches_thrown),mph=Number(row.avg_speed);
  if(!eligible.has(id)||Number(row.year)!==2026||samples<50||!Number.isFinite(mph)||mph<45||mph>108||!(/^[A-Z]{2}$/).test(row.pitch_type))continue;
  const numeric=key=>row[key]!==undefined&&row[key]!==''&&Number.isFinite(Number(row[key]))?Number(row[key]):null;
  motion.push({id,code:row.pitch_type,samples,mph,horizontal:numeric('pitcher_break_x'),
    totalDrop:numeric('pitcher_break_z'),induced:numeric('pitcher_break_z_induced'),usage:numeric('pitch_per')==null?null:100*Number(row.pitch_per)});
}
const output={externalSha256:createHash('sha256').update(bytes).digest('hex'),snapshot,
  situations:[...selected].filter(([key])=>!conflicts.has(key)).map(([,r])=>r),motion,rejectedConflicts:conflicts.size};
fs.writeFileSync(new URL('../data/references/conciliacion_atributos_b1010.json',import.meta.url),JSON.stringify(output)+'\n');
console.log({external:snapshot.length,situations:output.situations.length,motion:motion.length,conflicts:conflicts.size});
