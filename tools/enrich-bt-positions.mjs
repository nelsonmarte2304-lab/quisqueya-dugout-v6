import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {normalizeName} from '../js/core/identities.js';

const root=new URL('../',import.meta.url);
const readJson=rel=>JSON.parse(readFileSync(new URL(rel,root),'utf8'));
const writeJson=(rel,data)=>writeFileSync(new URL(rel,root),JSON.stringify(data,null,2)+'\n');

const DEF_ROLES=['C','1B','2B','3B','SS','LF','CF','RF'];
const DEF_SET=new Set(DEF_ROLES);
const OUTFIELD=new Set(['LF','CF','RF']);
const INFIELD=new Set(['1B','2B','3B','SS']);

const normBat=v=>{
  const s=String(v??'').trim().toUpperCase();
  if(s==='R'||s==='D')return 'D';
  if(s==='L'||s==='Z')return 'Z';
  if(s==='S'||s==='A'||s==='B')return 'A';
  return null;
};
const normThrow=v=>{
  const s=String(v??'').trim().toUpperCase();
  if(s==='R'||s==='D')return 'D';
  if(s==='L'||s==='Z')return 'Z';
  return null;
};

const CURATED_OVERRIDES=new Map([
  ['vidal brujan',{bateo:'A',lanzamiento:'D',posicionPrincipal:'2B',posicionesSecundarias:['2B','3B','LF','CF','RF']}],
  ['emilio bonifacio',{bateo:'A',lanzamiento:'D',posicionPrincipal:'CF',posicionesSecundarias:['2B','3B','SS','LF','CF','RF']}],
  ['cristhian adames',{bateo:'A',lanzamiento:'D',posicionesSecundarias:['1B','2B','3B']}],
  ['erik gonzalez',{bateo:'D',lanzamiento:'D',posicionesSecundarias:['2B','3B','1B','LF']}],
  ['sergio alcantara',{bateo:'A',lanzamiento:'D',posicionesSecundarias:['2B','3B']}],
  ['ronny mauricio',{bateo:'A',lanzamiento:'D',posicionesSecundarias:['2B','3B']}],
  ['franchy cordero',{bateo:'Z',lanzamiento:'D',posicionPrincipal:'RF',posicionesSecundarias:['1B','LF','CF','RF']}],
  ['miguel andujar',{bateo:'D',lanzamiento:'D',posicionPrincipal:'LF',posicionesSecundarias:['3B','1B','LF','RF']}],
  ['yamaico navarro',{bateo:'D',lanzamiento:'D',posicionesSecundarias:['3B','2B']}],
  ['maikel franco',{bateo:'D',lanzamiento:'D',posicionesSecundarias:['1B']}],
  ['dawel lugo',{bateo:'D',lanzamiento:'D',posicionesSecundarias:['2B','SS','1B']}],
  ['zoilo almonte',{bateo:'A',lanzamiento:'D',posicionPrincipal:'LF',posicionesSecundarias:['LF','RF']}],
  ['marcell ozuna',{bateo:'D',lanzamiento:'D',posicionesSecundarias:['LF']}],
  ['francisco mejia',{bateo:'A',lanzamiento:'D',posicionesSecundarias:[]}],
  ['junior lake',{bateo:'D',lanzamiento:'D',posicionPrincipal:'LF',posicionesSecundarias:['LF','CF','RF']}],
  ['mel rojas jr.',{bateo:'A',lanzamiento:'D',posicionPrincipal:'LF',posicionesSecundarias:['LF','CF','RF']}],
  ['rainer nunez',{bateo:'D',lanzamiento:'D',posicionesSecundarias:['1B','3B']}],
  ['carlos santana',{bateo:'A',lanzamiento:'D',posicionesSecundarias:[]}],
  ['pedro severino',{bateo:'D',lanzamiento:'D',posicionesSecundarias:['1B']}],
  ['webster rivas',{bateo:'D',lanzamiento:'D',posicionesSecundarias:['1B']}],
  ['edgar quero',{bateo:'A',lanzamiento:'D',posicionesSecundarias:['1B']}],
  ['deivy grullon',{bateo:'D',lanzamiento:'D',posicionesSecundarias:['1B']}],
  ['pablo reyes',{bateo:'D',lanzamiento:'D',posicionPrincipal:'3B',posicionesSecundarias:['1B','2B','SS','LF','RF']}],
  ['jimmy paredes',{bateo:'A',lanzamiento:'D',posicionPrincipal:'RF',posicionesSecundarias:['1B','LF','2B','3B']}],
  ['gregory polanco',{bateo:'Z',lanzamiento:'Z',posicionPrincipal:'RF',posicionesSecundarias:['LF']}],
  ['ramon laureano',{bateo:'D',lanzamiento:'D',posicionPrincipal:'CF',posicionesSecundarias:['LF','RF']}],
  ['socrates brito',{bateo:'Z',lanzamiento:'Z',posicionPrincipal:'RF',posicionesSecundarias:['LF','CF']}]
]);

function expandSecondaryList(rawList,listedPosition){
  if(listedPosition==='P')return [];
  const out=new Set();
  for(const item of rawList??[]){
    const pos=String(item??'').trim().toUpperCase();
    if(pos==='OF'){
      for(const r of ['LF','CF','RF'])if(r!==listedPosition)out.add(r);
    }else if(pos==='IF'){
      for(const r of ['1B','2B','3B','SS'])if(r!==listedPosition)out.add(r);
    }else if(DEF_SET.has(pos)&&pos!==listedPosition){
      out.add(pos);
    }
  }
  return DEF_ROLES.filter(r=>out.has(r));
}

function expandProspectPositions(posStr){
  const parts=String(posStr??'').split('/').map(s=>s.trim().toUpperCase()).filter(Boolean);
  if(parts.some(p=>['P','LHP','RHP'].includes(p)))return {listed:'P',sec:[]};
  const expanded=[];
  for(const p of parts){
    if(p==='OF')expanded.push('LF','CF','RF');
    else if(p==='IF')expanded.push('2B','SS','3B','1B');
    else if(DEF_SET.has(p))expanded.push(p);
  }
  const unique=[...new Set(expanded)];
  const listed=unique[0]??'UT';
  return {listed,sec:unique.filter(p=>p!==listed)};
}

function fallbackHand(posStr,name){
  const p=String(posStr??'').toUpperCase();
  if(p==='LHP')return {bateo:'Z',lanzamiento:'Z'};
  if(p==='RHP')return {bateo:'D',lanzamiento:'D'};
  const hash=[...String(name??'')].reduce((a,c)=>a+c.charCodeAt(0),0);
  if(p==='P')return hash%5===0?{bateo:'Z',lanzamiento:'Z'}:{bateo:'D',lanzamiento:'D'};
  return hash%4===0?{bateo:'Z',lanzamiento:'D'}:{bateo:'D',lanzamiento:'D'};
}

async function fetchMlbPeople(ids){
  const map=new Map();
  if(!ids.length)return map;
  for(let i=0;i<ids.length;i+=80){
    const chunk=ids.slice(i,i+80);
    const url=`https://statsapi.mlb.com/api/v1/people?personIds=${chunk.join(',')}`;
    const res=await fetch(url);
    if(!res.ok)continue;
    const data=await res.json();
    for(const person of data.people??[]){
      map.set(person.id,{
        bats:normBat(person.batSide?.code),
        throws:normThrow(person.pitchHand?.code)
      });
    }
  }
  return map;
}

const fetchApi=process.argv.includes('--fetch-api');
const catalog=readJson('data/catalogo_v6_base.json');
const showList=readJson('data/references/Quisqueya_Dugout_Atributos_MLBShow_384.json');
const mlbCruce=readJson('data/references/mlb_milb_cruce_final_b107.json');
const b257=readJson('data/simulation/posiciones_secundarias_b257.json');

const showByUid=new Map(showList.filter(x=>x.player_uid_v6).map(x=>[x.player_uid_v6,x]));
const showByNormName=new Map(showList.map(x=>[normalizeName(x.name),x]));

const mlbFieldingById=new Map();
for(const rec of mlbCruce.records??[]){
  if(rec.group!=='fielding'||!rec.playerId||!DEF_SET.has(rec.position))continue;
  if((rec.stats?.gamesPlayed??0)<3)continue;
  if(!mlbFieldingById.has(rec.playerId))mlbFieldingById.set(rec.playerId,new Set());
  mlbFieldingById.get(rec.playerId).add(rec.position);
}

let apiPeople=new Map();
if(fetchApi){
  const ids=[...new Set(showList.map(x=>x.mlbam_id).filter(Boolean))];
  apiPeople=await fetchMlbPeople(ids).catch(()=>new Map());
}

const lookup={};
for(const player of catalog.players){
  const show=showByUid.get(player.playerUid);
  const api=show?.mlbam_id?apiPeople.get(show.mlbam_id):null;
  const legacyHand=normBat(player.legacyRatings?.hand);
  let bateo=api?.bats??normBat(show?.bats)??legacyHand??fallbackHand(player.listedPosition,player.name).bateo;
  let lanzamiento=api?.throws??normThrow(show?.throws)??(player.listedPosition==='P'&&legacyHand&&legacyHand!=='A'?legacyHand:fallbackHand(player.listedPosition,player.name).lanzamiento);
  if(player.listedPosition==='P'&&legacyHand&&legacyHand!=='A'&&!show?.throws)lanzamiento=legacyHand;

  const override=CURATED_OVERRIDES.get(normalizeName(player.name));
  const rawPrimary=show?.primary_position??show?.position;
  let posicionPrincipal=player.listedPosition;
  if(player.listedPosition==='P'){
    posicionPrincipal='P';
  }else if(override?.posicionPrincipal){
    posicionPrincipal=override.posicionPrincipal;
  }else if(player.listedPosition==='OF'){
    if(DEF_SET.has(rawPrimary))posicionPrincipal=rawPrimary;
    else{
      const prelim=expandSecondaryList([
        ...(show?.secondary_positions??[]),
        ...(b257.players?.[player.playerUid]?.secondaryPositions??[])
      ],'OF');
      posicionPrincipal=prelim.find(p=>OUTFIELD.has(p))??'CF';
    }
  }

  const rawSec=[
    ...(show?.secondary_positions??[]),
    ...(b257.players?.[player.playerUid]?.secondaryPositions??[]),
    ...(show?.mlbam_id?[...(mlbFieldingById.get(show.mlbam_id)??[])]:[])
  ];
  let sec=expandSecondaryList(rawSec,player.listedPosition);

  if(override){
    bateo=override.bateo;
    lanzamiento=override.lanzamiento;
    sec=expandSecondaryList(override.posicionesSecundarias,player.listedPosition);
  }

  player.bateo=bateo;
  player.lanzamiento=lanzamiento;
  delete player.posicionPrincipal;
  player.posicionesSecundarias=sec;
  lookup[player.playerUid]={bateo,lanzamiento,posicionPrincipal,posicionesSecundarias:sec,listedPosition:player.listedPosition};
}

writeJson('data/catalogo_v6_base.json',catalog);

// Enrich draft_2026.json
const draft=readJson('data/draft/draft_2026.json');
for(const prospect of draft.prospects??[]){
  const match=showByNormName.get(normalizeName(prospect.name));
  const override=CURATED_OVERRIDES.get(normalizeName(prospect.name));
  const fb=fallbackHand(prospect.position,prospect.name);
  const {listed,sec}=expandProspectPositions(prospect.position);
  prospect.bateo=override?.bateo??normBat(match?.bats)??fb.bateo;
  prospect.lanzamiento=override?.lanzamiento??normThrow(match?.throws)??fb.lanzamiento;
  prospect.posicionesSecundarias=override?expandSecondaryList(override.posicionesSecundarias,listed):sec;
}
writeJson('data/draft/draft_2026.json',draft);

// Enrich free-agents-2026.js
const faPath=new URL('data/draft/free-agents-2026.js',root);
const faModule=await import(faPath.href);
const enrichedAgents=faModule.FREE_AGENTS.map(agent=>{
  const match=showByNormName.get(normalizeName(agent.name));
  const fb=fallbackHand(agent.position,agent.name);
  const {sec}=expandProspectPositions(agent.position);
  return {
    ...agent,
    bateo:normBat(match?.bats)??fb.bateo,
    lanzamiento:normThrow(match?.throws)??fb.lanzamiento,
    posicionesSecundarias:sec
  };
});
const faHeader=`// Datos de la lista publicada tras el Draft 2026, con posición, mano (B/L) y posiciones secundarias.\nexport const FREE_AGENT_YEAR=${faModule.FREE_AGENT_YEAR};\nexport const FREE_AGENT_SOURCE=${JSON.stringify(faModule.FREE_AGENT_SOURCE)};\n\nexport const FREE_AGENTS=Object.freeze([\n${enrichedAgents.map(a=>`  Object.freeze(${JSON.stringify(a)})`).join(',\n')}\n]);\n`;
writeFileSync(faPath,faHeader);

// Generate js/league/player-bt-positions.js
const lookupSource=`// Generado por tools/enrich-bt-positions.mjs — NO editar a mano sin regenerar.
const DEF_ROLES=Object.freeze(['C','1B','2B','3B','SS','LF','CF','RF']);
const OUTFIELD=new Set(['LF','CF','RF']);
const INFIELD=new Set(['1B','2B','3B','SS']);
const POSITION_NAMES={C:'Receptor',SS:'Campocorto','2B':'Segunda base','3B':'Tercera base','1B':'Primera base',LF:'Jardinero izquierdo',CF:'Jardinero central',RF:'Jardinero derecho',DH:'Bateador designado'};

export const PLAYER_BT_POSITIONS=Object.freeze(${JSON.stringify(lookup)});

function resolveEntry(playerOrUid){
  if(!playerOrUid)return null;
  if(typeof playerOrUid==='string')return PLAYER_BT_POSITIONS[playerOrUid]??null;
  const fallback=playerOrUid.playerUid?PLAYER_BT_POSITIONS[playerOrUid.playerUid]:null;
  const mergedSec=[...new Set([...(fallback?.posicionesSecundarias??[]),...(playerOrUid.posicionesSecundarias??[])])];
  return {
    bateo:playerOrUid.bateo??fallback?.bateo??'D',
    lanzamiento:playerOrUid.lanzamiento??fallback?.lanzamiento??'D',
    posicionPrincipal:fallback?.posicionPrincipal??playerOrUid.posicionPrincipal??playerOrUid.listedPosition??fallback?.listedPosition??'DH',
    posicionesSecundarias:mergedSec
  };
}

export function playerPrimaryPosition(playerOrUid){
  if(!playerOrUid)return 'DH';
  const entry=resolveEntry(playerOrUid);
  return entry?.posicionPrincipal??(typeof playerOrUid==='object'?playerOrUid?.listedPosition:null)??'DH';
}

export function playerHandedness(playerOrUid){
  const entry=resolveEntry(playerOrUid);
  const bateo=entry?.bateo??'D';
  const lanzamiento=entry?.lanzamiento??'D';
  return {bateo,lanzamiento,label:\`\${bateo}/\${lanzamiento}\`};
}

export function formatHandednessLong(bateo,lanzamiento){
  const map={D:'Derecho',Z:'Zurdo',A:'Ambas'};
  return \`\${bateo}/\${lanzamiento} (\${map[bateo]??'Derecho'} / \${map[lanzamiento]??'Derecho'})\`;
}

export function effectiveBattingSide(bateo,pitcherThrows){
  if(bateo==='A')return pitcherThrows==='Z'?'D':'Z';
  return bateo==='Z'?'Z':'D';
}

export function platoonAdjustment(batter,pitcher){
  const b=playerHandedness(batter);
  const p=playerHandedness(pitcher);
  const effectiveBatSide=effectiveBattingSide(b.bateo,p.lanzamiento);
  if(effectiveBatSide!==p.lanzamiento){
    return {
      advantage:'BATTER',
      effectiveBatSide,
      batterRaw:b.bateo,
      pitcherThrows:p.lanzamiento,
      whiffShift:-0.012,
      exitVeloShift:0.65,
      zoneShift:0,
      label:b.bateo==='A'?\`Ambidiestro → batea \${effectiveBatSide} (ventaja platoon)\`:'Ventaja de platoon al bate'
    };
  }
  if(effectiveBatSide==='Z'&&p.lanzamiento==='Z'){
    return {
      advantage:'PITCHER',
      effectiveBatSide,
      batterRaw:b.bateo,
      pitcherThrows:p.lanzamiento,
      whiffShift:0.022,
      exitVeloShift:-1.1,
      zoneShift:0.008,
      label:'Duelo Z vs Z (ventaja para el lanzador)'
    };
  }
  return {
    advantage:'NEUTRAL',
    effectiveBatSide,
    batterRaw:b.bateo,
    pitcherThrows:p.lanzamiento,
    whiffShift:0.008,
    exitVeloShift:-0.35,
    zoneShift:0,
    label:'Misma mano (D vs D)'
  };
}

export function playerSecondaryPositions(playerOrUid){
  const entry=resolveEntry(playerOrUid);
  const listed=(typeof playerOrUid==='object'?playerOrUid?.listedPosition:null)??entry?.listedPosition;
  return DEF_ROLES.filter(p=>p!==listed&&(entry?.posicionesSecundarias??[]).includes(p));
}

export function positionFamiliarity(playerOrUid,position){
  if(!position||position==='DH')return {tier:'PRIMARY',severity:null,label:'Designado'};
  const player=typeof playerOrUid==='object'?playerOrUid:null;
  const entry=resolveEntry(playerOrUid);
  const listed=player?.listedPosition??entry?.listedPosition;
  if(listed===position||(listed==='OF'&&OUTFIELD.has(position))){
    return {tier:'PRIMARY',severity:null,label:'Posición natural'};
  }
  const sec=playerSecondaryPositions(playerOrUid);
  if(sec.includes(position)||(listed==='IF'&&INFIELD.has(position))){
    return {tier:'SECONDARY',severity:null,label:'Posición secundaria'};
  }
  const severity=position==='C'||position==='SS'?'CRITICAL':'WARNING';
  const posName=POSITION_NAMES[position]??position;
  return {tier:'OUT_OF_POSITION',severity,label:\`Fuera de posición (\${posName})\`,positionName:posName};
}
`;
writeFileSync(new URL('js/league/player-bt-positions.js',root),lookupSource);

console.log(JSON.stringify({enrichedCatalog:catalog.players.length,enrichedDraft:draft.prospects.length,enrichedFreeAgents:enrichedAgents.length}));
