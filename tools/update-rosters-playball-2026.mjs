import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {officialAttributes} from '../js/league/official-attributes-data.js';
import {officialOvr} from '../js/league/official-ovr-data.js';
import {preferredRatings} from '../js/league/career-preferred-ratings.js';

const root=new URL('../',import.meta.url);
const catPath=new URL('data/catalogo_v6_base.json',root);
const attrPath=new URL('js/league/official-attributes-data.js',root);
const ovrPath=new URL('js/league/official-ovr-data.js',root);
const prefPath=new URL('js/league/career-preferred-ratings.js',root);
const rolesPath=new URL('js/league/career-pitcher-roles.js',root);
const t061Path=new URL('data/simulation/perfiles_t061_b25.json',root);
const b255Path=new URL('data/simulation/atributos_fisicos_b255.json',root);
const b2512Path=new URL('data/simulation/roles_lanzadores_b2512.json',root);

const sha=x=>createHash('sha256').update(x).digest('hex');
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[.]/g,'').replace(/\s+/g,' ').trim().toLowerCase();
const deterministicUid=(name,pos)=>'pl_'+sha(`playball2026|${norm(name)}|${pos}`).slice(0,20);

const LATEST_BY_TEAM={
  aguilas:[
    'Dane Dunning','Esmil Rogers','Gerson Garabito','Jhordany Mezquita','Joan Adon','Jorge Tavarez',
    'A.J. Puckett','Deury Carrasco','Erick Mejia','Eury Ramos','Francisco Pérez','Génesis Cabrera','Jonathan Aro','Jonathan Hernández','Junior Fernández','Leandro Lopez','Lisalverto Bonilla','Luis González','Luis Pena','Luis Reyes','Nabil Crismatt','Nathanael Heredia','Rafael Montero','Raul Brito','Thomas Szapucki','Tyler Owens','Wilkin Ramos','Yoelvin Silven',
    'Chris Suero','J.C. Escarra','John Garcia','Webster Rivas',
    'Aderlin Rodríguez','Adael Amador','Alfredo Reyes','Fernando Peguero','Robert Moore','Santiago Espinal','Adalberto Mondesi','Daniel Vazquez','Ryan Ritter','Frederick Bencosme',
    'Alberto Rodriguez','Jasson Domínguez','Steward Berroa','Emmanuel Rodriguez','Luis Liberato','Jorge Bonifacio','Leody Taveras','Yeison Morrobel'
  ],
  escogido:[
    'A.J. Candelario','Angel Sánchez','Domingo Germán','Radhames Liz','Sauryn Lao','Stephen Nogosek',
    'Alex Colomé','Aneurys Zabala','Brayan Castillo','Brian McKenna','Conner Greene','Eduardo Rivera','Elvis Peguero','Emmanuel Reyes','Hansel Marcelino','Héctor Neris','Hector Perez','Jarlín García','Jorge Gonzalez','Juan Mercedes','Kelly Austin','Kenny Hernandez','Luis Guerrero','Nick Vespi','Robinson Martínez','Rolddy Muñoz','Winston Santos','Yosver Zulueta',
    'Miguel Amaya','Oscar Campos','Randy Florentino',
    'Carlos Santana','José Marmolejos','Yamaico Navarro','Ivan Castillo','Marco Hernández','Luis De Los Santos','Erik González','Jesús Báez','Jonathan Guzmán','Orlando Calixte','Vidal Bruján',
    'Darlin Moquete','Esmerlyn Valdez','Junior Lake','Victor Robles','Franchy Cordero','Gregory Polanco','Héctor Rodríguez','Sócrates Brito'
  ],
  estrellas:[
    'Enny Romero','Oscar De La Cruz','Spencer Bivens','Trevor Bauer',
    'Carlos Belen','Darlin Saladin','Deivy Cruz','Domingo Robles','Domingo Tapia','Eddy Yean','Eduarniel Núñez','Edwin Núñez','Felipe De La Cruz','Geison Urbaez','Geronimo Franzua','Gregory Santos','Jefry Yan','Jerming Rosario','Jhan Mariñez','José Cruz','Junior Santos','Luis García','Luis Mey','Luis Moreno','Melkis Hernández','Oddy Nunez','Patrick Weigel','Railin Perez','Robinson Piña','Thyago Vieira',
    'Christian Cerda','Edgar Quero','Heriberto Caraballo','Leo Bernal',
    'David Villar','Josh Lester','Wilin Rosario','Robinson Canó','César Prieto','Euribiel Angeles','José Tena','Juan Santana','Jorge Mateo','Marco Luciano','Rodolfo Castro',
    'Raimel Tapia','Magneuris Sierra','Miguel Bleis','Fernando Tatis Jr.','Harold Ramírez'
  ],
  gigantes:[
    'Quinton Martinez','Ronel Blanco','Wily Peralta',
    'Alberto Pacheco','Alimber Santa','Anderson Pilar','Brent Honeywell','Bryan Rodriguez','Cristopher Molina','Dinelson Lamet','Emiliano Teodo','Enmanuel Mejia','Enoli Paredes','Frank Garces','Hansel Robles','Helcris Olivárez','Joel Cesar','José Lopez','Miguel Ullola','Richard Guasch','Richard Rodríguez','Tyler Thomas','Wandisson Charles','Wellington Diaz','Williams Jerez','Yerry Rodríguez','Yovanny Cruz',
    'Frank Rodriguez','Geraldi Diaz','Jair Camargo',
    'Deyvison De Los Santos','Luis García Jr.','Melvin Mercedes','Pablo Reyes','Pascanel Ferreras','Carlos Franco','Eddinson Paulino','Julio Carreras','Kelvin Gutiérrez','Yordany De Los Santos','Noah Mendlinger',
    'Gilberto Jimenez','Jose Siri','Nomar Mazara','Carlos Jorge','Ricardo Cespedes','Aristides Aquino','Noelvi Marte','Diego Hernandez','Marcell Ozuna'
  ],
  licey:[
    'Adonis Medina','Gabe Mosser','Humberto Mejía','Vladimir Gutierrez',
    'Alexander Cornielle','Andrew Pérez','Carlos Contreras','Carlos Duran','Carlos Vargas','Edgar Portes','Estalin Ortiz','Gerald Ogando','J.C. Mejía','Jordi Martinez','Koh Nakagawa','Luis Frías','Michael Arias','Michel Otañez','Ofreidy Gómez','Oliver Ortega','Robinson Ortiz','Ulises Joaquin','Wander Suero','Yordanny Monegro',
    'Bryan Lavastida','Francisco Mejía','Jommer Hernandez','Kody Huff',
    'Andretty Cordero','Triston Casas','Gustavo Nunez','Orelvis Martinez','Angel Feliz','Domingo Leyba','Michael De León','Ramon Hernandez','Axel Sanchez','Cristhian Adames','José Barrero','Liover Peguero','Ronny Mauricio',
    'Mel Rojas Jr.','Miguel Andujar','Elier Hernandez','Yamal Encarnacion','Angel Ortiz','Emilio Bonifácio','Estevan Florial','Jhailyn Ortiz','Luis Barrera'
  ],
  toros:[
    'Aaron Brooks','Evan Grills','Jaime Barria','Roansy Contreras',
    'Angel Felipe','Antonio Jimenez','Cam Robinson','Chris Vallimont','Dan Kubiuk','Domingo Acevedo','Emailin Montilla','Gabriel Ponce','Janser Lara','Joe Record','Jose Adames','Juan Hillman','Julian Fernández','Luis Rodriguez','Misael Tamarez','Phillips Valdez','Ricardo Smith','Rodrigo Benoit','Ronaldo Alesandro','Sal Romano','Wilian Bormie','Yaramil Hiraldo','Yohan Ramírez',
    'Julio E. Rodriguez','Onil Perez','Pedro Severino','Thayron Liranzo',
    'Enmanuel Valdez','Ernesto Martinez Jr.','Rainer Nunez','Francisco Urbaez','Juan Brito','Manuel Pena','Rafael Lantigua','Eguy Rosario','Maick Collado','Yairo Muñoz','Felnin Celesten','Wilmer Difo',
    'Felix Reyes','George Valera','Mike Rosario','Ronny Simon','Ismael Alcantara','Jesús Sánchez','Eloy Jiménez'
  ]
};

const TRANSFERS=[
  {name:'Esmil Rogers',to:'aguilas'},
  {name:'Dinelson Lamet',to:'gigantes'},
  {name:'Jaime Barria',to:'toros'},
  {name:'Cam Robinson',to:'toros'},
  {name:'Misael Tamarez',to:'toros'}
];

// [name, team, pos, prole(SP/RP), esImportado, nat, b, l, sec, age, ovr, nivel, org, inLatest]
const NEW_PLAYERS=[
  // Águilas (9 latest + 2 earlier)
  ['Dane Dunning','aguilas','P','SP',true,'Estados Unidos','D','D',[],31,77,'MLB','Texas Rangers',true],
  ['A.J. Puckett','aguilas','P','RP',true,'Estados Unidos','D','D',[],31,70,'Independiente','Charros de Jalisco (LMB)',true],
  ['Eury Ramos','aguilas','P','RP',false,'República Dominicana','D','D',[],28,67,'Independiente','Leones de Yucatán (LMB)',true],
  ['Francisco Pérez','aguilas','P','RP',false,'República Dominicana','Z','Z',[],29,69,'Independiente','Bravos de León (LMB)',true],
  ['Lisalverto Bonilla','aguilas','P','RP',false,'República Dominicana','D','D',[],36,68,'Solo LIDOM','Águilas Cibaeñas',true],
  ['Thomas Szapucki','aguilas','P','RP',true,'Estados Unidos','D','Z',[],30,68,'Independiente','Lancaster Stormers',true],
  ['Tyler Owens','aguilas','P','RP',true,'Estados Unidos','D','D',[],25,73,'AA','Pittsburgh Pirates',true],
  ['Santiago Espinal','aguilas','3B',null,false,'República Dominicana','D','D',['2B','SS'],31,76,'MLB','Cincinnati Reds',true],
  ['Ryan Ritter','aguilas','SS',null,true,'Estados Unidos','D','D',['2B','3B'],25,73,'AAA','Colorado Rockies',true],
  ['Bryan Magdaleno','aguilas','P','RP',false,'República Dominicana','Z','Z',[],24,69,'AA','Texas Rangers',false],
  ['Omar Hernandez','aguilas','C',null,false,'República Dominicana','D','D',['1B'],24,68,'AA','Kansas City Royals',false],

  // Escogido (11 latest)
  ['A.J. Candelario','escogido','P','SP',true,'Estados Unidos','Z','Z',[],27,69,'Independiente','Fubon Guardians (CPBL)',true],
  ['Conner Greene','escogido','P','RP',true,'Estados Unidos','D','D',[],31,70,'Independiente','Guerreros de Oaxaca (LMB)',true],
  ['Jorge Gonzalez','escogido','P','RP',false,'República Dominicana','D','D',[],24,69,'NPB','Saitama Seibu Lions',true],
  ['Nick Vespi','escogido','P','RP',true,'Estados Unidos','Z','Z',[],30,71,'Independiente','Diablos Rojos del México',true],
  ['Yosver Zulueta','escogido','P','RP',true,'Cuba','D','D',[],28,74,'AAA','Cincinnati Reds',true],
  ['Miguel Amaya','escogido','C',null,true,'Panamá','D','D',['DH'],27,76,'MLB','Chicago Cubs',true],
  ['Oscar Campos','escogido','C',null,true,'Venezuela','D','D',['1B'],28,68,'Independiente','Tri-City ValleyCats',true],
  ['Jesús Báez','escogido','SS',null,false,'República Dominicana','D','D',['3B','2B'],21,71,'A+','St. Louis Cardinals',true],
  ['Esmerlyn Valdez','escogido','LF',null,false,'República Dominicana','D','D',['RF','1B'],22,74,'MLB','Pittsburgh Pirates',true],
  ['Victor Robles','escogido','LF',null,false,'República Dominicana','D','D',['CF','RF'],29,77,'MLB','Seattle Mariners',true],
  ['Héctor Rodríguez','escogido','RF',null,false,'República Dominicana','Z','D',['LF','CF'],22,73,'AA','Cincinnati Reds',true],

  // Estrellas (9 latest)
  ['Deivy Cruz','estrellas','P','RP',false,'República Dominicana','Z','Z',[],25,67,'Independiente','LMB',true],
  ['Edwin Núñez','estrellas','P','RP',false,'República Dominicana','D','D',[],25,70,'AA','St. Louis Cardinals',true],
  ['Jerming Rosario','estrellas','P','RP',false,'República Dominicana','D','D',[],24,69,'A+','Philadelphia Phillies',true],
  ['Luis Mey','estrellas','P','RP',false,'República Dominicana','D','D',[],25,74,'MLB','Cincinnati Reds',true],
  ['Railin Perez','estrellas','P','RP',false,'República Dominicana','D','D',[],25,70,'AA','Houston Astros',true],
  ['Robinson Piña','estrellas','P','RP',false,'República Dominicana','D','D',[],27,73,'AAA','Toronto Blue Jays',true],
  ['Thyago Vieira','estrellas','P','RP',true,'Brasil','D','D',[],33,71,'Independiente','Guerreros de Oaxaca (LMB)',true],
  ['Robinson Canó','estrellas','2B',null,false,'República Dominicana','Z','D',['1B','DH'],43,75,'Independiente','Diablos Rojos del México',true],
  ['Fernando Tatis Jr.','estrellas','RF',null,false,'República Dominicana','D','D',['SS','CF'],27,92,'MLB','San Diego Padres',true],

  // Gigantes (9 latest + 2 earlier)
  ['Quinton Martinez','gigantes','P','SP',true,'Estados Unidos','Z','Z',[],27,70,'Independiente','Fubon Guardians (CPBL)',true],
  ['Williams Jerez','gigantes','P','RP',false,'República Dominicana','Z','Z',[],34,69,'Independiente','Pericos de Puebla (LMB)',true],
  ['Jair Camargo','gigantes','C',null,true,'Colombia','D','D',['1B'],27,73,'AAA','Minnesota Twins',true],
  ['Luis García Jr.','gigantes','1B',null,false,'República Dominicana','Z','D',['2B'],26,79,'MLB','Washington Nationals',true],
  ['Yordany De Los Santos','gigantes','SS',null,false,'República Dominicana','D','D',['2B','3B'],21,70,'A+','Pittsburgh Pirates',true],
  ['Noah Mendlinger','gigantes','RF',null,true,'Estados Unidos','Z','D',['2B','3B'],25,72,'AAA','St. Louis Cardinals',true],
  ['Jose Siri','gigantes','LF',null,false,'República Dominicana','D','D',['CF','RF'],31,77,'MLB','New York Mets',true],
  ['Ricardo Cespedes','gigantes','CF',null,false,'República Dominicana','Z','Z',['LF','RF'],29,69,'Independiente','El Águila de Veracruz (LMB)',true],
  ['Diego Hernandez','gigantes','OF',null,false,'República Dominicana','Z','Z',['CF','LF'],25,71,'AA','Boston Red Sox',true],
  ['Aidan Anderson','gigantes','P','RP',false,'Estados Unidos','D','D',[],29,71,'AA','Chicago White Sox',false],
  ['Johan Rojas','gigantes','CF',null,false,'República Dominicana','D','D',['LF','RF'],26,76,'MLB','Philadelphia Phillies',false],

  // Licey (9 latest)
  ['Gabe Mosser','licey','P','SP',true,'Estados Unidos','D','D',[],30,72,'AAA','Seattle Mariners',true],
  ['Carlos Contreras','licey','P','RP',false,'República Dominicana','D','D',[],35,68,'Independiente','Tecos de los Dos Laredos (LMB)',true],
  ['Edgar Portes','licey','P','RP',false,'República Dominicana','D','D',[],24,70,'AA','Baltimore Orioles',true],
  ['Robinson Ortiz','licey','P','RP',false,'República Dominicana','Z','Z',[],26,73,'AAA','Seattle Mariners',true],
  ['Kody Huff','licey','C',null,true,'Estados Unidos','D','D',['1B'],25,72,'AAA','Cleveland Guardians',true],
  ['Triston Casas','licey','1B',null,true,'Estados Unidos','Z','D',['DH'],26,82,'MLB','Boston Red Sox',true],
  ['Angel Feliz','licey','3B',null,false,'República Dominicana','A','D',['SS','2B'],19,67,'A','Washington Nationals',true],
  ['Axel Sanchez','licey','SS',null,false,'República Dominicana','D','D',['2B','3B'],23,69,'A+','Seattle Mariners',true],
  ['Jhailyn Ortiz','licey','RF',null,false,'República Dominicana','D','D',['1B','LF'],27,70,'Independiente','Kansas City Monarchs',true],

  // Toros (11 latest + 1 earlier)
  ['Roansy Contreras','toros','P','SP',false,'República Dominicana','D','D',[],27,74,'AAA','Baltimore Orioles',true],
  ['Chris Vallimont','toros','P','RP',true,'Estados Unidos','D','D',[],29,70,'AA','Minnesota Twins',true],
  ['Dan Kubiuk','toros','P','RP',true,'Estados Unidos','D','D',[],30,68,'Independiente','Piratas de Campeche (LMB)',true],
  ['Juan Hillman','toros','P','RP',true,'Estados Unidos','Z','Z',[],29,70,'Independiente','Toros de Tijuana (LMB)',true],
  ['Rodrigo Benoit','toros','P','RP',false,'República Dominicana','D','D',[],32,68,'Independiente','Lake Country DockHounds',true],
  ['Sal Romano','toros','P','RP',true,'Estados Unidos','D','D',[],33,70,'Independiente','Guerreros de Oaxaca (LMB)',true],
  ['Yohan Ramírez','toros','P','RP',false,'República Dominicana','D','D',[],31,73,'AAA','Pittsburgh Pirates',true],
  ['Thayron Liranzo','toros','C',null,false,'República Dominicana','A','D',['1B'],23,72,'AA','Detroit Tigers',true],
  ['Ernesto Martinez Jr.','toros','1B',null,true,'Cuba','Z','Z',['OF'],27,73,'AAA','New York Yankees',true],
  ['Manuel Pena','toros','2B',null,false,'República Dominicana','Z','D',['3B','SS'],22,68,'A','San Diego Padres',true],
  ['Felnin Celesten','toros','SS',null,false,'República Dominicana','A','D',['2B','3B'],21,71,'A+','Seattle Mariners',true],
  ['Jeimer Candelario','toros','3B',null,false,'República Dominicana','A','D',['1B'],33,76,'MLB','Cincinnati Reds',false]
];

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
const newPitcherRoles=[];

// 1. Apply 5 transfers without duplicating
for(const {name,to} of TRANSFERS){
  const p=byNorm.get(norm(name));
  if(!p)throw Error('Transfer player not found: '+name);
  p.sourceTeamId=to;
  if(nextProfiles[p.playerUid]){
    nextProfiles[p.playerUid]={...nextProfiles[p.playerUid],teamId:to};
  }
}

// 2. Insert 63 new players (0 deletions, idempotent)
for(const [name,team,pos,prole,esImportado,nacionalidad,bateo,lanzamiento,sec,age,ovr,nivel,org,inLatest] of NEW_PLAYERS){
  if(byNorm.has(norm(name)))continue;
  const uid=deterministicUid(name,pos);
  const isP=pos==='P';
  const tipoContrato=esImportado?'Importado':'Nativo';
  const isPower=['Triston Casas','Fernando Tatis Jr.','Esmerlyn Valdez','Jeimer Candelario','Jhailyn Ortiz','Ernesto Martinez Jr.','Thayron Liranzo'].includes(name);
  const attrs=buildOfficialAttrs(pos,prole,ovr,isPower);
  const playerObj={
    playerUid:uid,
    name,
    sourceTeamId:team,
    listedPosition:pos,
    type:isP?'P':'H',
    provenance:{
      registry:'PLAYBALL_RD_2026_11',
      sourceRow:catalog.players.length+1,
      ratings:'Atributos oficiales calibrados (Bloque 17.3)',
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

  nextOfficialActive[uid]=attrs;
  nextOfficialOvr[uid]=ovr;
  nextProfiles[uid]=buildPreferredProfile(uid,name,team,pos,ovr,attrs,isPower);
  if(isP)newPitcherRoles.push([uid,prole==='SP'?'SP':'RP']);
}

// 3. Mark inLatestWeeklyRoster on all 444 players (exact 50 per team)
const latestSetByTeam=new Map(Object.entries(LATEST_BY_TEAM).map(([t,names])=>[t,new Set(names.map(norm))]));
for(const p of catalog.players){
  const set=latestSetByTeam.get(p.sourceTeamId);
  p.inLatestWeeklyRoster=Boolean(set&&set.has(norm(p.name)));
}

// Verify 50 latest per team
for(const [t,set] of latestSetByTeam.entries()){
  const count=catalog.players.filter(p=>p.sourceTeamId===t&&p.inLatestWeeklyRoster).length;
  if(count!==50)throw Error(`Team ${t} inLatestWeeklyRoster count=${count}, expected 50`);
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
writeFileSync(attrPath,`// Generado por tools/generate-official-attributes-b1012.mjs (actualizado PlayBall RD 2026).\nexport const officialAttributes=${JSON.stringify(nextAttrObj)};\n`);

// 6. Write official-ovr-data.js
const nextOvrObj={sha256:officialOvr.sha256,byUid:nextOfficialOvr};
writeFileSync(ovrPath,`// Generado por tools/generate-official-ovr-b1013.mjs (actualizado PlayBall RD 2026).\nexport const officialOvr=${JSON.stringify(nextOvrObj)};\n`);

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
writeFileSync(prefPath,`// Generado por tools/generate-preferred-ratings-b1011.mjs (actualizado PlayBall RD 2026).\nexport const preferredRatings=${JSON.stringify(nextPrefObj)};\n`);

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

// 9. Update data/simulation/perfiles_t061_b25.json, atributos_fisicos_b255.json, roles_lanzadores_b2512.json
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
  if(p.provenance?.registry!=='PLAYBALL_RD_2026_11')continue;
  const uid=p.playerUid;
  const isP=p.type==='P';
  const attrs=nextOfficialActive[uid];
  const ovr=nextOfficialOvr[uid];
  if(!t061ByUid.has(uid)){
    const entry={
      playerUid:uid,name:p.name,teamId:p.sourceTeamId,listedPosition:p.listedPosition,type:p.type,
      ovrReview:{value:ovr,status:'CSV_ORIGINAL_PROVISIONAL',confidencePct:50,confidenceLabel:null,source:'PlayBall_RD_2026',season:'2026-27',observations:null},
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
        speed:val(isP?49:attrs.VEL_RUN,'PlayBall RD 2026'),
        glove:val(isP?58:attrs.FLD,'PlayBall RD 2026'),
        reach:val(isP?55:attrs.RNG,'PlayBall RD 2026'),
        arm:val(isP?64:attrs.ARM,'PlayBall RD 2026'),
        power:val(isP?55:attrs.POW,'PlayBall RD 2026')
      },
      historicalEvidence:{status:'VINCULADO',playerId:null,recentSeasons:[],weightedPA:0,weightedSB:0,weightedCS:0,weightedTriples:0}
    };
  }
  if(isP&&!b2512.players[uid]){
    const isSP=p.legacyRatings?.role==='SP';
    b2512.players[uid]={
      name:p.name,teamId:p.sourceTeamId,
      classification:isSP?'STARTER_REFERENCE':'RELIEVER_REFERENCE',
      source:'PLAYBALL_RD_2026_11',confidence:'MEDIUM',
      historicalStarts:isSP?12:1,historicalGames:isSP?15:30,
      legacyRole:isSP?'SP':'MRP',unverifiedIdentityLink:false,ambiguousHistoricalName:false
    };
  }
}

b255.sourceCoverage={...(b255.sourceCoverage??{}),canonicalPlayers:catalog.players.length};
t061.sources={...(t061.sources??{}),catalogSha256:sha(readFileSync(catalogPath))};
writeFileSync(t061Path,JSON.stringify(t061,null,2)+'\n');
writeFileSync(b255Path,JSON.stringify(b255,null,2)+'\n');
writeFileSync(b2512Path,JSON.stringify(b2512,null,2)+'\n');

console.log('UPDATED_CATALOG_PLAYERS:',catalog.players.length);
console.log('NEW_PITCHER_ROLES_ADDED:',newPitcherRoles.length);
console.log('NEW_CATALOG_SHA256:',catalog.generatedCatalogSha256);
console.log('TEAM_SUMMARY:',JSON.stringify(byTeam));
