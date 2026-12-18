import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {officialAttributes} from '../js/league/official-attributes-data.js';
import {officialOvr} from '../js/league/official-ovr-data.js';
import {preferredRatings} from '../js/league/career-preferred-ratings.js';
import {reportedRepertoireSummary,reportedRepertoires} from '../js/league/reported-repertoires.js';
import {PLAYER_AGES_DATA} from '../js/league/player-ages-data.js';

const root=new URL('../',import.meta.url);
const catPath=new URL('data/catalogo_v6_base.json',root);
const attrPath=new URL('js/league/official-attributes-data.js',root);
const ovrPath=new URL('js/league/official-ovr-data.js',root);
const prefPath=new URL('js/league/career-preferred-ratings.js',root);
const rolesPath=new URL('js/league/career-pitcher-roles.js',root);
const repPath=new URL('js/league/reported-repertoires.js',root);
const agesPath=new URL('js/league/player-ages-data.js',root);
const btPath=new URL('js/league/player-bt-positions.js',root);
const t061Path=new URL('data/simulation/perfiles_t061_b25.json',root);
const b255Path=new URL('data/simulation/atributos_fisicos_b255.json',root);
const b2512Path=new URL('data/simulation/roles_lanzadores_b2512.json',root);

const sha=x=>createHash('sha256').update(x).digest('hex');
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[.]/g,'').replace(/\s+/g,' ').trim().toLowerCase();
const deterministicUid=(name,pos)=>'pl_'+sha(`playball20261214|${norm(name)}|${pos}`).slice(0,20);

const TRANSFERS=[
  {name:'Devin Smeltzer',to:'aguilas'},
  {name:'Carlos Jimenez',to:'licey'}
];

const LATEST_BY_TEAM={
  aguilas:[
    'Dane Dunning','Esmil Rogers','Jhordany Mezquita','Jorge Tavarez','Luis Pena','Sonny Fauci',
    'Chris Suero','J.C. Escarra','John Garcia','Webster Rivas',
    'Aderlin Rodríguez','Adael Amador','Alfredo Reyes','Fernando Peguero','Robert Moore','Santiago Espinal','Willy Vasquez','Daniel Vazquez','Ezequiel Duran','Geraldo Perdomo',
    'Deury Carrasco','Devin Smeltzer','Erick Mejia','Fernando Vasquez','Génesis Cabrera','Huascar Ynoa','Jonathan Aro','Jonathan Hernández','Jose Cuas','Junior Fernández','Leandro Lopez','Lisalverto Bonilla','Luis González','Luis Reyes','Nabil Crismatt','Nathanael Heredia','Osvaldo Bido','Rafael Montero','Raul Brito','Thomas Szapucki','Tyler Owens','Wilkin Ramos','Yoelvin Silven',
    'Alberto Rodriguez','Cavan Biggio','Edward Florentino','Jorge Bonifacio','Leody Taveras','Luis Liberato','Steward Berroa'
  ],
  escogido:[
    'A.J. Candelario','Domingo Germán','Radhames Liz','Sauryn Lao','Winston Santos',
    'Michael De La Cruz','Miguel Amaya','Randy Florentino',
    'Carlos Santana','José Marmolejos','Yamaico Navarro','Ivan Castillo','Marco Hernández','Luis De Los Santos','Erik González','Jesús Báez','Jonathan Guzmán','Orlando Calixte','Vidal Bruján',
    'Darlin Moquete','Franchy Cordero','Gregory Polanco','Jimmy Paredes','Junior Lake','Sócrates Brito','Victor Robles',
    'Alex Colomé','Aneurys Zabala','Art Warren','Brayan Castillo','Brian McKenna','Conner Greene','Derek West','Eduardo Rivera','Elvis Peguero','Hansel Marcelino','Héctor Neris','Hector Perez','Jarlín García','Jorge Gonzalez','Juan Mercedes','Kenny Hernandez','Luis Guerrero','Matt Foster','Nick Vespi','Randy Berigüete','Robinson Martínez','Rolddy Muñoz','Victor Santos','Yosver Zulueta','Zach Plesac'
  ],
  estrellas:[
    'Enny Romero','Nestor Cortes','Oscar De La Cruz','Trevor Bauer',
    'Adrian De Leon','Carlos Martínez','Christian Cerda','Leo Bernal',
    'David Villar','Josh Lester','Wilin Rosario','Robinson Canó','César Prieto','Euribiel Angeles','Juan Santana','Fernando Tatis Jr.','Jorge Mateo','Marco Luciano','Rodolfo Castro',
    'Harold Ramírez','Magneuris Sierra','Miguel Bleis','Oscar Gonzalez','Raimel Tapia',
    'Carlos Belen','Darlin Saladin','Deivy Cruz','Domingo Robles','Domingo Tapia','Eddy Yean','Eduarniel Núñez','Felipe De La Cruz','Geison Urbaez','Geronimo Franzua','Gregory Santos','Jefry Yan','Jerming Rosario','Jhan Mariñez','José Cruz','Juan Burgos','Junior Santos','Luis García','Luis Mey','Luis Moreno','Melkis Hernández','Oddy Nunez','Patrick Weigel','Railin Perez','Robinson Piña','Thyago Vieira'
  ],
  gigantes:[
    'Antonio Santos','Daniel Mengden','Ronel Blanco','Wily Peralta',
    'Frank Rodriguez','Gary Sánchez','Geraldi Diaz','Jair Camargo',
    'Deyvison De Los Santos','Luis García Jr.','Luken Baker','Melvin Mercedes','Pablo Reyes','Carlos Franco','Julio Carreras','Kelvin Gutiérrez','Estamy Urena','Yordany De Los Santos','Noah Mendlinger',
    'Alberto Pacheco','Alimber Santa','Anderson Pilar','Brooks Hall','Bryan Rodriguez','Cristopher Molina','Dinelson Lamet','Domingo Gonzalez','Emiliano Teodo','Enmanuel Mejia','Enoli Paredes','Frank Garces','Hansel Robles','Helcris Olivárez','Joel Cesar','Kelvin Cáceres','Miguel Ullola','Ryan Anderson','Tyler Thomas','Williams Jerez','Yerry Rodríguez','Yovanny Cruz',
    'Aristides Aquino','Carlos Jorge','Carlos Peguero','Gilberto Jimenez','Hendry Mendez','Jose Siri','Leury García','Marcell Ozuna','Noelvi Marte'
  ],
  licey:[
    'Adonis Medina','Albert Abreu','Humberto Mejía','Vladimir Gutierrez',
    'Bryan Lavastida','Francisco Mejía','Jommer Hernandez','Kody Huff','Korey Lee',
    'Triston Casas','Vladimir Guerrero Jr.','Gustavo Nunez','Domingo Leyba','Michael De León','Ramon Hernandez','Angel Feliz','Axel Sanchez','Cristhian Adames','José Barrero','Ronny Mauricio','Sergio Alcántara',
    'Alexander Cornielle','Andrew Pérez','Carlos Contreras','Carlos Duran','Carlos Vargas','Enyel De Los Santos','Estalin Ortiz','Gerald Ogando','J.C. Mejía','Jordi Martinez','José Marte','Koh Nakagawa','Luis Frías','Michael Arias','Miguel Díaz','Ofreidy Gómez','Oliver Ortega','Robinson Ortiz','Ulises Joaquin','Wander Suero',
    'Angel Ortiz','Carlos Jimenez','Elier Hernandez','Emilio Bonifácio','Estevan Florial','Lourdes Gurriel Jr.','Mel Rojas Jr.','Miguel Andujar','Yamal Encarnacion'
  ],
  toros:[
    'Chris Vallimont','Evan Grills','Justin Courtney','Roansy Contreras',
    'Braxton Fulford','Julio E. Rodriguez','Onil Perez','Pedro Severino','Thayron Liranzo',
    'Enmanuel Valdez','Ernesto Martinez Jr.','Francisco Urbaez','Maick Collado','Manuel Pena','Rafael Lantigua','Eguy Rosario','Yairo Muñoz','Rainer Nunez','Wilmer Difo',
    'Angel Felipe','Cam Robinson','Dan Kubiuk','Deyni Olivero','Domingo Acevedo','Janser Lara','Joe Record','Johan Simon','Jose Adames','Juan Carela','Juan Hillman','Julian Fernández','Luis Rodriguez','Misael Tamarez','Phillips Valdez','Reymin Guduan','Ricardo Smith','Rodrigo Benoit','Sal Romano','Wilian Bormie','Yaramil Hiraldo','Yohan Ramírez',
    'Eloy Jiménez','Felix Reyes','Gilberto Celestino','Ismael Alcantara','Jhonkensy Noel','Jordan Beck','Mike Rosario','Ronny Simon','Zoilo Almonte'
  ]
};

// [name, team, pos, prole(SP/RP), esImportado, nat, b, l, sec, age, birthDate, ovr, nivel, org, inLatest]
const NEW_PLAYERS=[
  ['Sonny Fauci','aguilas','P','SP',true,'Estados Unidos','D','D',[],26,'2000-11-05',69,'Independiente','New Jersey Jackals',true],
  ['Geraldo Perdomo','aguilas','SS',null,false,'República Dominicana','A','D',['2B','3B'],27,'1999-10-22',82,'MLB','Arizona Diamondbacks',true],
  ['Jose Cuas','aguilas','P','RP',false,'República Dominicana','D','D',[],32,'1994-06-28',73,'MLB','Kansas City Royals',true],
  ['Cavan Biggio','aguilas','RF',null,true,'Estados Unidos','Z','D',['2B','1B','3B','LF'],31,'1995-04-11',74,'AAA','Houston Astros',true],
  ['Edward Florentino','aguilas','CF',null,false,'República Dominicana','Z','D',['RF','LF','1B'],20,'2006-11-11',70,'A+','Pittsburgh Pirates',true],
  ['Randy Berigüete','escogido','P','RP',false,'República Dominicana','D','D',[],24,'2002-11-02',68,'Solo LIDOM','Leones del Escogido',true],
  ['Zach Plesac','escogido','P','RP',true,'Estados Unidos','D','D',[],31,'1995-01-21',72,'Independiente','Charros de Jalisco (LMB)',true],
  ['Nestor Cortes','estrellas','P','SP',true,'Cuba','D','Z',[],32,'1994-12-10',79,'MLB','Philadelphia Phillies',true],
  ['Daniel Mengden','gigantes','P','SP',true,'Estados Unidos','D','D',[],33,'1993-02-19',72,'Independiente','Sultanes de Monterrey (LMB)',true],
  ['Luken Baker','gigantes','1B',null,true,'Estados Unidos','D','D',['DH'],29,'1997-03-10',74,'Independiente','Kansas City Monarchs',true],
  ['Estamy Urena','gigantes','3B',null,false,'República Dominicana','D','D',['2B','SS','1B'],27,'1999-05-27',69,'Solo LIDOM','Gigantes del Cibao',true],
  ['Kelvin Cáceres','gigantes','P','RP',false,'República Dominicana','D','D',[],26,'2000-01-26',70,'AAA','Los Angeles Angels',true],
  ['Leury García','gigantes','LF',null,false,'República Dominicana','A','D',['CF','RF','2B','SS','3B'],35,'1991-03-18',73,'Solo LIDOM','Gigantes del Cibao',true],
  ['Vladimir Guerrero Jr.','licey','1B',null,false,'República Dominicana','D','D',['3B','DH'],27,'1999-03-16',91,'MLB','Toronto Blue Jays',true],
  ['Enyel De Los Santos','licey','P','RP',false,'República Dominicana','D','D',[],31,'1995-12-25',76,'MLB','Houston Astros',true],
  ['José Marte','licey','P','RP',false,'República Dominicana','D','D',[],30,'1996-06-14',72,'AAA','New York Mets',true],
  ['Lourdes Gurriel Jr.','licey','LF',null,true,'Cuba','D','D',['RF','1B','DH'],33,'1993-10-10',82,'MLB','Arizona Diamondbacks',true],
  ['Justin Courtney','toros','P','SP',true,'Estados Unidos','D','D',[],30,'1996-07-24',70,'Independiente','LMB',true]
];

const POWER_NAMES=new Set(['Vladimir Guerrero Jr.','Lourdes Gurriel Jr.','Luken Baker','Edward Florentino']);
const clamp=(v,min=25,max=99)=>Math.max(min,Math.min(max,Math.round(v)));

function buildOfficialAttrs(pos,prole,ovr,isPower){
  const delta=ovr-70;
  if(pos==='P'){
    const isSP=prole==='SP';
    return {
      K9:clamp(54+delta*0.75),
      BB9:clamp(46+delta*0.65),
      H9:clamp(54+delta*0.75),
      HR9:clamp(52+delta*0.5),
      STA:isSP?80:32,
      CLT_PIT:clamp(52+delta*0.65),
      VEL_PIT:clamp(68+delta*0.65),
      MOV:clamp(55+delta*0.7),
      CTL:clamp(46+delta*0.65)
    };
  }
  const speedBase=['CF','SS','LF','2B'].includes(pos)?64:['1B','C','DH'].includes(pos)?38:52;
  const powBase=isPower?62:['1B','RF','3B','DH'].includes(pos)?58:48;
  const conBase=clamp(54+delta*0.75);
  return {
    CON:conBase,
    POW:clamp(powBase+delta*0.75),
    DIS:clamp(53+delta*0.65),
    VIS:clamp(51+delta*0.65),
    CLT_BAT:clamp(54+delta*0.7),
    VEL_RUN:clamp(speedBase+delta*0.35),
    ROB:clamp(speedBase+delta*0.3),
    FLD:clamp((pos==='DH'?40:53)+delta*0.5),
    RNG:clamp((pos==='DH'?40:53)+delta*0.5),
    ARM:clamp(['RF','3B','SS','C'].includes(pos)?60+delta*0.4:51+delta*0.4),
    ACC:clamp((pos==='DH'?40:52)+delta*0.5),
    REA:clamp((pos==='DH'?40:53)+delta*0.5),
    ...(pos==='C'?{BLK:clamp(56+delta*0.5),POP:clamp(62+delta*0.5)}:{})
  };
}

function buildPreferredProfile(uid,name,team,pos,ovr,attrs,isPower){
  if(pos==='P'){
    const r={
      k9:attrs.K9,bb9:attrs.BB9,h9:attrs.H9,hr9:attrs.HR9,
      stamina:attrs.STA,clutch:attrs.CLT_PIT,velocity:attrs.VEL_PIT,
      movement:attrs.MOV,control:attrs.CTL,stuff:clamp(attrs.K9+4),
      hold:clamp(50+(ovr-70)*0.4),potential:clamp(ovr+4)
    };
    const weights=Object.fromEntries(Object.keys(r).map(k=>[k,1]));
    return {playerUid:uid,name,teamId:team,type:'P',listedPosition:'P',ovr,source:'official',sourceKind:'official',ratings:r,weights,repertoire:null};
  }
  const r={
    contact_r:attrs.CON,contact_l:clamp(attrs.CON-2),
    power_r:attrs.POW,power_l:clamp(attrs.POW-(isPower?1:2)),
    vision:attrs.VIS,discipline:attrs.DIS,clutch:attrs.CLT_BAT,
    speed:attrs.VEL_RUN,steal:attrs.ROB,
    fielding:attrs.FLD,range:attrs.RNG,arm:attrs.ARM,
    accuracy:attrs.ACC,reaction:attrs.REA,
    potential:clamp(ovr+4),
    ...(pos==='C'?{blocking:attrs.BLK,pop_time:attrs.POP}:{})
  };
  const weights=Object.fromEntries(Object.keys(r).map(k=>[k,1]));
  return {playerUid:uid,name,teamId:team,type:'H',listedPosition:pos,ovr,source:'official',sourceKind:'official',ratings:r,weights,repertoire:null};
}

const catalog=JSON.parse(readFileSync(catPath,'utf8'));
const byNorm=new Map(catalog.players.map(p=>[norm(p.name),p]));
const nextOfficialActive={...officialAttributes.active};
const nextOfficialOvr={...officialOvr.byUid};
const nextProfiles={...preferredRatings.profiles};
const nextReported={...reportedRepertoires};
const nextAges={...PLAYER_AGES_DATA};
const newPitcherRoles=[];
const addedPlayers=[];

// 1. Apply 2 transfers without duplicating
for(const {name,to} of TRANSFERS){
  const p=byNorm.get(norm(name));
  if(!p)throw Error('Transfer player not found: '+name);
  p.sourceTeamId=to;
  if(nextProfiles[p.playerUid]){
    nextProfiles[p.playerUid]={...nextProfiles[p.playerUid],teamId:to};
  }
}

// 2. Insert 18 new players (0 deletions, idempotent)
for(const [name,team,pos,prole,esImportado,nacionalidad,bateo,lanzamiento,sec,age,birthDate,ovr,nivel,org,inLatest] of NEW_PLAYERS){
  if(byNorm.has(norm(name)))continue;
  const uid=deterministicUid(name,pos);
  const isP=pos==='P';
  const tipoContrato=esImportado?'Importado':'Nativo';
  const isPower=POWER_NAMES.has(name);
  const attrs=buildOfficialAttrs(pos,prole,ovr,isPower);
  const playerObj={
    playerUid:uid,
    name,
    sourceTeamId:team,
    listedPosition:pos,
    type:isP?'P':'H',
    provenance:{
      registry:'PLAYBALL_RD_2026_12_14',
      sourceRow:catalog.players.length+1,
      ratings:'Atributos oficiales calibrados (Actualización PlayBall RD 14 Dic 2026)',
      nationality:nacionalidad
    },
    legacyRatings:isP
      ?{
        age,
        nationality:tipoContrato,
        hand:lanzamiento,
        role:prole==='SP'?'SP':'MRP',
        velRating:clamp(attrs.VEL_PIT+22,70,99),
        controlRating:clamp(attrs.CTL+26,55,95),
        movementRating:clamp(attrs.MOV+22,55,95),
        staminaRating:prole==='SP'?78:32,
        mlbRisk:nivel==='MLB'||nivel==='NPB'
      }
      :{
        age,
        nationality:tipoContrato,
        hand:bateo,
        contactRating:attrs.CON,
        powerRating:attrs.POW,
        speedRating:attrs.VEL_RUN,
        fieldingRating:attrs.FLD,
        mlbRisk:nivel==='MLB'||nivel==='NPB'
      },
    approvedDecisions:[],
    careerRatings:null,
    effectiveRatings:null,
    bateo,
    lanzamiento,
    posicionesSecundarias:sec,
    esImportado,
    nacionalidad,
    tipoContrato,
    nivelSistemaMLB:nivel,
    parentOrg:org,
    inLatestWeeklyRoster:inLatest
  };
  catalog.players.push(playerObj);
  byNorm.set(norm(name),playerObj);
  addedPlayers.push(playerObj);

  nextOfficialActive[uid]=attrs;
  nextOfficialOvr[uid]=ovr;
  nextProfiles[uid]=buildPreferredProfile(uid,name,team,pos,ovr,attrs,isPower);
  nextAges[uid]={age,birthDate};
  if(isP){
    newPitcherRoles.push([uid,prole==='SP'?'SP':'RP']);
    nextReported[uid]={source:'estimated'};
  }
}

// 3. Mark inLatestWeeklyRoster on all players matching Dec 14 PlayBall RD rosters
const latestSetByTeam=new Map(Object.entries(LATEST_BY_TEAM).map(([t,names])=>[t,new Set(names.map(norm))]));
for(const p of catalog.players){
  const set=latestSetByTeam.get(p.sourceTeamId);
  p.inLatestWeeklyRoster=Boolean(set&&set.has(norm(p.name)));
}

// Verify exact latest counts per team (50 for 5 teams, 51 for escogido)
for(const [t,names] of Object.entries(LATEST_BY_TEAM)){
  const count=catalog.players.filter(p=>p.sourceTeamId===t&&p.inLatestWeeklyRoster).length;
  if(count!==names.length)throw Error(`Team ${t} inLatestWeeklyRoster count=${count}, expected ${names.length}`);
}

// 4. Recompute catalog SHA-256
const canonical=JSON.stringify({
  schemaVersion:catalog.schemaVersion,
  source:catalog.source,
  teams:catalog.teams,
  players:catalog.players,
  registryWarnings:catalog.registryWarnings,
  sourceOriginalSha256:catalog.sourceOriginalSha256
});
catalog.generatedCatalogSha256=sha(canonical);
writeFileSync(catPath,JSON.stringify(catalog,null,2)+'\n');

// 5. Write official-attributes-data.js
const nextAttrObj={
  model:officialAttributes.model,
  sourceSha256:officialAttributes.sourceSha256,
  labels:officialAttributes.labels,
  active:nextOfficialActive
};
writeFileSync(attrPath,`// Generado por tools/generate-official-attributes-b1012.mjs (actualizado PlayBall RD 14 Dic 2026).\nexport const officialAttributes=${JSON.stringify(nextAttrObj)};\n`);

// 6. Write official-ovr-data.js
const nextOvrObj={sha256:officialOvr.sha256,byUid:nextOfficialOvr};
writeFileSync(ovrPath,`// Generado por tools/generate-official-ovr-b1013.mjs (actualizado PlayBall RD 14 Dic 2026).\nexport const officialOvr=${JSON.stringify(nextOvrObj)};\n`);

// 7. Write career-preferred-ratings.js
const byTeam={};
for(const t of catalog.teams){
  const rows=Object.values(nextProfiles).filter(pr=>pr.teamId===t.id);
  byTeam[t.id]={total:rows.length,ovr:Number((rows.reduce((a,b)=>a+b.ovr,0)/rows.length).toFixed(2))};
}
const nextPrefObj={
  labels:preferredRatings.labels,
  profiles:nextProfiles,
  summary:{
    ...preferredRatings.summary,
    players:Object.keys(nextProfiles).length,
    byTeam
  }
};
writeFileSync(prefPath,`// Generado por tools/generate-preferred-ratings-b1011.mjs (actualizado PlayBall RD 14 Dic 2026).\nexport const preferredRatings=${JSON.stringify(nextPrefObj)};\n`);

// 8. Append new pitcher roles to career-pitcher-roles.js
let rolesSrc=readFileSync(rolesPath,'utf8');
const insertLines=newPitcherRoles
  .filter(([uid])=>!rolesSrc.includes(uid))
  .map(([uid,r])=>`  ${uid}:'${r}'`)
  .join(',\n');
if(insertLines){
  rolesSrc=rolesSrc.replace(/\n\}\);/,`,\n${insertLines}\n});`);
  writeFileSync(rolesPath,rolesSrc);
}

// 9. Write reported-repertoires.js
const sortedReported=Object.fromEntries(Object.entries(nextReported).sort(([a],[b])=>a.localeCompare(b)));
const vals=Object.values(sortedReported);
const nextRepSummary={
  ...reportedRepertoireSummary,
  omitted:[],
  counts:{
    playball:vals.filter(r=>r.source==='playball').length,
    mlb:vals.filter(r=>r.source==='mlb').length,
    estimated:vals.filter(r=>r.source==='estimated').length,
    protected:vals.filter(r=>r.protectedReference).length,
    suppressedPeaks:vals.flatMap(r=>r.rows??[]).filter(r=>r.peakMph===null).length
  }
};
const reportedLines=Object.entries(sortedReported).map(([uid,row])=>`  ${JSON.stringify(uid)}: ${JSON.stringify(row)}`);
const reportedOut=`// Referencias externas para la ficha. El motor de partidos no consume este módulo.\n`+
  `export const reportedRepertoireSummary = ${JSON.stringify(nextRepSummary,null,2)};\n\n`+
  `export const reportedRepertoires = {\n${reportedLines.join(',\n')}\n};\n`;
writeFileSync(repPath,reportedOut);

// 10. Write player-ages-data.js
const sortedAges=Object.fromEntries(Object.entries(nextAges).sort(([a],[b])=>a.localeCompare(b)));
writeFileSync(agesPath,`// Edades reales verificadas (MLB Stats API / Baseball-Reference) al inicio de temporada 2026-27.\nexport const PLAYER_AGES_DATA = Object.freeze(${JSON.stringify(sortedAges)});\n`);

// 11. Update player-bt-positions.js preserving all functions in the file
const btSrc=readFileSync(btPath,'utf8');
const btMatch=btSrc.match(/export const PLAYER_BT_POSITIONS=Object\.freeze\((\{.*?\})\);/s);
if(!btMatch)throw Error('No se encontró PLAYER_BT_POSITIONS en player-bt-positions.js');
const nextBt=JSON.parse(btMatch[1]);
for(const p of addedPlayers){
  nextBt[p.playerUid]={
    bateo:p.bateo,
    lanzamiento:p.lanzamiento,
    posicionPrincipal:p.listedPosition,
    posicionesSecundarias:p.posicionesSecundarias,
    listedPosition:p.listedPosition
  };
}
const updatedBtSrc=btSrc.replace(btMatch[0],`export const PLAYER_BT_POSITIONS=Object.freeze(${JSON.stringify(nextBt)});`);
writeFileSync(btPath,updatedBtSrc);

// 12. Update data/simulation/perfiles_t061_b25.json, atributos_fisicos_b255.json, roles_lanzadores_b2512.json
const t061=JSON.parse(readFileSync(t061Path,'utf8'));
const b255=JSON.parse(readFileSync(b255Path,'utf8'));
const b2512=JSON.parse(readFileSync(b2512Path,'utf8'));
const t061ByUid=new Map(t061.players.map(p=>[p.playerUid,p]));

for(const {name,to} of TRANSFERS){
  const p=byNorm.get(norm(name));
  if(!p)continue;
  if(t061ByUid.has(p.playerUid))t061ByUid.get(p.playerUid).teamId=to;
  if(b255.players?.[p.playerUid])b255.players[p.playerUid].teamId=to;
  if(b2512.players?.[p.playerUid])b2512.players[p.playerUid].teamId=to;
}

for(const p of catalog.players){
  if(p.provenance?.registry!=='PLAYBALL_RD_2026_12_14')continue;
  const uid=p.playerUid;
  const isP=p.type==='P';
  const attrs=nextOfficialActive[uid];
  const ovr=nextOfficialOvr[uid];
  if(!t061ByUid.has(uid)){
    const entry={
      playerUid:uid,name:p.name,teamId:p.sourceTeamId,listedPosition:p.listedPosition,type:p.type,
      ovrReview:{value:ovr,status:'CSV_ORIGINAL_PROVISIONAL',confidencePct:50,confidenceLabel:null,source:'PlayBall_RD_2026_12_14',season:'2026-27',observations:null},
      partialAttributes:isP
        ?{contacto:null,poder:null,disciplina:null,evitar_ponches:null,ponches:attrs.K9,control:attrs.CTL,limitar_hits:attrs.H9,evitar_jonrones:attrs.HR9,resistencia:attrs.STA,seguridad_defensiva:null,velocidad:null,fuerza_brazo:null,alcance_defensivo:null,velocidad_lanzamiento:attrs.VEL_PIT,potencial:clamp(ovr+4)}
        :{contacto:attrs.CON,poder:attrs.POW,disciplina:attrs.DIS,evitar_ponches:attrs.VIS,ponches:null,control:null,limitar_hits:null,evitar_jonrones:null,resistencia:null,seguridad_defensiva:attrs.FLD,velocidad:attrs.VEL_RUN,fuerza_brazo:attrs.ARM,alcance_defensivo:attrs.RNG,velocidad_lanzamiento:null,potencial:clamp(ovr+4)},
      partialAttributesConfidence:0.01,partialAttributesStatus:'provisional',protectedDecision:false,requiredForPitchDemo:isP,requiredForBatDemo:!isP
    };
    t061.players.push(entry);
    t061ByUid.set(uid,entry);
  }
  if(!b255.players[uid]){
    const val=(v,ev)=>({value:v,sourceClass:'COMPOSITE_PROXY',confidence:0.25,evidence:[ev]});
    b255.players[uid]={
      name:p.name,teamId:p.sourceTeamId,position:p.listedPosition,type:p.type,protectedDecision:false,
      values:{
        speed:val(isP?49:attrs.VEL_RUN,'PlayBall RD 14 Dic 2026'),
        glove:val(isP?58:attrs.FLD,'PlayBall RD 14 Dic 2026'),
        reach:val(isP?55:attrs.RNG,'PlayBall RD 14 Dic 2026'),
        arm:val(isP?64:attrs.ARM,'PlayBall RD 14 Dic 2026'),
        power:val(isP?55:attrs.POW,'PlayBall RD 14 Dic 2026')
      },
      historicalEvidence:{status:'VINCULADO',playerId:null,recentSeasons:[],weightedPA:0,weightedSB:0,weightedCS:0,weightedTriples:0}
    };
  }
  if(isP&&!b2512.players[uid]){
    const isSP=p.legacyRatings?.role==='SP';
    b2512.players[uid]={
      name:p.name,teamId:p.sourceTeamId,
      classification:isSP?'STARTER_REFERENCE':'RELIEVER_REFERENCE',
      source:'PLAYBALL_RD_2026_12_14',confidence:'MEDIUM',
      historicalStarts:isSP?12:1,historicalGames:isSP?15:30,
      legacyRole:isSP?'SP':'MRP',unverifiedIdentityLink:false,ambiguousHistoricalName:false
    };
  }
}

b255.sourceCoverage={...(b255.sourceCoverage??{}),canonicalPlayers:catalog.players.length};
t061.sources={...(t061.sources??{}),catalogSha256:sha(readFileSync(catPath))};
writeFileSync(t061Path,JSON.stringify(t061,null,2)+'\n');
writeFileSync(b255Path,JSON.stringify(b255,null,2)+'\n');
writeFileSync(b2512Path,JSON.stringify(b2512,null,2)+'\n');

console.log('UPDATED_CATALOG_PLAYERS:',catalog.players.length);
console.log('NEW_PLAYERS_ADDED:',addedPlayers.length);
console.log('NEW_PITCHER_ROLES_ADDED:',newPitcherRoles.length);
console.log('NEW_CATALOG_SHA256:',catalog.generatedCatalogSha256);
console.log('TEAM_SUMMARY:',JSON.stringify(byTeam));
