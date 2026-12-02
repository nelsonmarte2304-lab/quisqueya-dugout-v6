import {seasonYear} from './calendar-seasons.js';

export const REFERENCE_STAFF_SEASON='2026–27';

const staffs={
  team_licey:{
    source:'https://www.licey.com/licey-anuncia-staff-de-coaches-para-la-temporada-2026-27/',
    manager:'Gilbert Gómez',pitching:'Gerardo Casadiego',batting:'Josué Pérez',
    others:[
      ['Wellington Cepeda','Coach de banca'],
      ['Carlos Lugo','Planificación de juego'],
      ['César Cabral','Asistente de pitcheo'],
      ['Alexis Candelario','Coach de bullpen'],
      ['José Umbría','Asistente de bateo'],
      ['Fidel Peña','Control de calidad'],
      ['Luis Rivera','Coach de tercera base y cuadro interior'],
      ['Manny Martínez','Coach de primera base y jardineros'],
      ['César Viña','Entrenador de fuerza y acondicionamiento'],
      ['Adonis De León','Asistente de fuerza y acondicionamiento']
    ]
  },
  team_aguilas:{
    source:'https://aguiluchos.com/2026/08/24/aguilas-cibaenas-anuncian-cuerpo-tecnico-que-acompanara-al-dirigente-luis-pipe-urueta-en-temporada-2026-2027/',
    manager:'Luis «Pipe» Urueta',pitching:'Yunesky Maya',batting:'Ricardo Nanita',
    managerChange:{
      announcedOn:'2026-11-19',
      manager:'Francisco Cervelli',
      source:'https://colimdo.org/noticias/aguilas-despiden-a-luis-pipe-urueta-y-contratan-a-francisco-cervelli/'
    },
    others:[
      ['Joel Noboa','Coach de banca'],
      ['Melky Cabrera','Asistente del dirigente y coach de jardineros'],
      ['José Zapata','Asistente de pitcheo'],
      ['Julio Valdez','Coach de bullpen'],
      ['Fred Landers','Asistente de bateo'],
      ['TJ Peña','Coach de tercera base y cuadro interior'],
      ['Andy Fermín','Coach de primera base y coordinador de campo'],
      ['Junior Fermín','Instructor'],
      ['Fernando Hernández','Mentor de pitcheo'],
      ['Adrián Abreu','Coach de receptores']
    ]
  },
  team_escogido:{
    source:'https://www.escogido.com/escogido-confirma-staff-de-coaches-para-temporada-2026-27/',
    manager:'Ramón Santiago',pitching:'Hatuey Mendoza',batting:'Jorge Mejía',
    others:[
      ['Ronny Paulino','Coach de banca'],
      ['Charlie Valerio','Asistente del dirigente'],
      ['Guadalupe Jabalera','Coach de primera base'],
      ['Héctor De la Cruz','Coach de tercera base'],
      ['Roberto Girón','Coach de bullpen'],
      ['Renny Pérez','Receptor de bullpen'],
      ['Ramón Lubo','Coach'],
      ['Juan Mota','Coach'],
      ['Alex Germán','Coach'],
      ['José Miguel Mendoza','Control de calidad'],
      ['Wagner Ramírez','Asistente del cuerpo técnico'],
      ['Sammy Apolinar','Asistente de bullpen'],
      ['Edwin Beard','Coordinador ofensivo'],
      ['Pedro López','Instructor del cuadro interior'],
      ['Eddy Ramos','Asistente de pitcheo'],
      ['Iván Mercedes','Analítica en el terreno'],
      ['Perry Husband','Director de estrategia competitiva']
    ]
  },
  team_estrellas:{
    source:'https://lidom.com/estrellas-orientales/estrellas-anuncian-cuerpo-de-coaches-para-proxima-temporada-93480.html',
    manager:'Héctor Borg',pitching:'Jairo Cuevas',batting:'René Rojas',
    others:[
      ['Carlos Paulino','Asistente del dirigente y coordinador de terreno'],
      ['Carlos Valderrama','Coach de banca y corrido de bases'],
      ['Alex Concepción','Asistente de pitcheo'],
      ['Robelin Bautista','Coach de bullpen'],
      ['Rafael Peña','Estrategia de bateo'],
      ['Land Carrero','Asistente de bateo y prácticas'],
      ['Javier Roa','Práctica de bateo y asistente de receptores'],
      ['Erick Salcedo','Coach del cuadro interior'],
      ['Oscar Bernard','Coordinación estratégica y plan de juego'],
      ['Claudio Almonte','Coach de primera base y jardineros'],
      ['Ángel Rosario','Coach de tercera base y asistente de plan de juego']
    ]
  },
  team_gigantes:{
    source:'https://lidom.com/gigantes-del-cibao/miguel-cairo-encabeza-experimentado-staff-de-coaches-93888.html',
    manager:'Miguel Cairo',pitching:'Raffy Chaves',batting:'Elvis Rodríguez',
    others:[
      ['José Javier','Coach de banca'],
      ['Adrián Texidor','Asistente del dirigente'],
      ['Leyson Séptimo','Asistente de pitcheo'],
      ['Jonás Olivares','Asistente de bateo'],
      ['Uziel Viloria','Coach de primera base'],
      ['Elbis Morel','Coach de tercera base'],
      ['Carlos Pimentel','Coach de bullpen'],
      ['Robinzon Díaz','Coach de receptores'],
      ['Bonny Castillo','Coach'],
      ['Cristóbal Rodríguez','Coach']
    ]
  },
  team_toros:{
    source:'https://torosdeleste.com/noticias/toros-presentan-staff-de-coaches-2026-27-acompanaran-a-victor-estevez-2026-09-01',
    manager:'Víctor Estévez',pitching:'Jordan Norberto',batting:'Ray Willy Gómez',
    others:[
      ['Brayan Peña','Coach de banca'],
      ['José R. Díaz','Asistente de pitcheo'],
      ['Matt Wheeler','Asistente de pitcheo'],
      ['Julián Yan','Asistente de bateo'],
      ['Fleming Báez','Asistente de bateo'],
      ['Cristopher Madera','Coach de tercera base y jardineros'],
      ['Hainley Statia','Coach de primera base'],
      ['Rafael Rijo','Coach de jardineros'],
      ['Danilo Sánchez','Instructor de receptores'],
      ['Brauly Mejía','Coach']
    ]
  }
};

export function referenceStaff(teamUid,season=REFERENCE_STAFF_SEASON){
  if(seasonYear(season)!==seasonYear(REFERENCE_STAFF_SEASON)||!Object.hasOwn(staffs,teamUid))return null;
  return staffs[teamUid];
}

export function clubManagerName(career,teamUid){
  if(!teamUid)return 'Dirigente LIDOM';
  if(career?.manager?.currentTeamUid===teamUid&&career?.manager?.name)return career.manager.name;
  const staff=staffs[teamUid];
  if(staff?.manager)return staff.manager;
  const team=career?.teams?.[teamUid];
  return team?`Dirigente · ${team.short??team.name}`:'Dirigente LIDOM';
}
