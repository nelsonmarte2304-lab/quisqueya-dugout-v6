// Ecosistema oficial de medios de comunicación dominicanos y cuentas de LIDOM en X

export const DOMINICAN_MEDIA_OUTLETS = Object.freeze([
  {
    id: 'listin_diario',
    name: 'Listín Diario',
    short: 'LD',
    handle: '@ListinDeportes',
    city: 'Santo Domingo',
    tagline: 'El periódico de los dominicanos · Béisbol Invernal',
    bg: '#0f3c78',
    accent: '#93c5fd',
    text: '#ffffff'
  },
  {
    id: 'diario_libre',
    name: 'Diario Libre',
    short: 'DL',
    handle: '@DiarioLibre',
    city: 'Santo Domingo',
    tagline: 'Cobertura en vivo de la pelota invernal',
    bg: '#047857',
    accent: '#6ee7b7',
    text: '#ffffff'
  },
  {
    id: 'cdn_deportes',
    name: 'CDN Deportes',
    short: 'CDN',
    handle: '@CDNDeportes',
    city: 'Santo Domingo',
    tagline: 'Transmisión, análisis y última hora LIDOM',
    bg: '#dc2626',
    accent: '#1d4ed8',
    text: '#ffffff'
  },
  {
    id: 'espn_deportes',
    name: 'ESPN Deportes',
    short: 'ESPN',
    handle: '@ESPNDeportes',
    city: 'Redacción Caribe',
    tagline: 'El líder mundial en deportes · Pelota Dominicana',
    bg: '#b91c1c',
    accent: '#fecaca',
    text: '#ffffff'
  },
  {
    id: 'z101_digital',
    name: 'Z101 Digital',
    short: 'Z101',
    handle: '@zaboral101',
    city: 'Santo Domingo',
    tagline: 'Grandes en los Deportes · Radio y Digital',
    bg: '#facc15',
    accent: '#0f172a',
    text: '#0f172a'
  },
  {
    id: 'el_nuevo_diario',
    name: 'El Nuevo Diario',
    short: 'END',
    handle: '@elnaboriginal',
    city: 'Santo Domingo',
    tagline: 'Actualidad deportiva y transacciones LIDOM',
    bg: '#1e3a8a',
    accent: '#fbbf24',
    text: '#ffffff'
  },
  {
    id: 'pio_deportes',
    name: 'Pío Deportes',
    short: 'PÍO',
    handle: '@PioDeportes',
    city: 'Santiago / Santo Domingo',
    tagline: 'Datos, pizarra y opinión invernal',
    bg: '#991b1b',
    accent: '#fcd34d',
    text: '#ffffff'
  },
  {
    id: 'periodico_hoy',
    name: 'Periódico Hoy',
    short: 'HOY',
    handle: '@PeriodicoHoy',
    city: 'Santo Domingo',
    tagline: 'Crónica diaria desde los seis estadios',
    bg: '#0e7490',
    accent: '#a5f3fc',
    text: '#ffffff'
  },
  {
    id: 'el_caribe',
    name: 'El Caribe',
    short: 'EC',
    handle: '@ElCaribeDO',
    city: 'Santo Domingo',
    tagline: 'Periodismo deportivo dominicano y cobertura LIDOM',
    bg: '#0097a7',
    accent: '#a5f3fc',
    text: '#ffffff'
  }
]);

export const LIDOM_X_PROFILES = Object.freeze([
  {
    id: 'lidom_rd',
    name: 'LIDOM Oficial',
    handle: '@LidomRD',
    badge: 'gold',
    role: 'Liga de Béisbol Profesional de la RD',
    category: 'oficial',
    teamUid: null,
    initials: 'LDM',
    bg: '#0f172a',
    accent: '#fbbf24',
    text: '#fbbf24',
    outletId: null
  },
  {
    id: 'listin_deportes',
    name: 'Listín Deportes',
    handle: '@ListinDeportes',
    badge: 'gold',
    role: 'Sección Deportiva · Listín Diario',
    category: 'medio',
    teamUid: null,
    initials: 'LD',
    bg: '#0f3c78',
    accent: '#93c5fd',
    text: '#ffffff',
    outletId: 'listin_diario'
  },
  {
    id: 'enrique_rojas',
    name: 'Enrique Rojas',
    handle: '@Enrique_Rojas1',
    badge: 'blue',
    role: 'Periodista · ESPN Deportes',
    category: 'analista',
    teamUid: null,
    initials: 'ER',
    bg: '#b91c1c',
    accent: '#fca5a5',
    text: '#ffffff',
    outletId: 'espn_deportes'
  },
  {
    id: 'tenchy_rod',
    name: 'Tenchy Rodríguez',
    handle: '@TenchyRod',
    badge: 'blue',
    role: 'Cronista · CDN Deportes',
    category: 'analista',
    teamUid: null,
    initials: 'TR',
    bg: '#1d4ed8',
    accent: '#ef4444',
    text: '#ffffff',
    outletId: 'cdn_deportes'
  },
  {
    id: 'antonio_puesan',
    name: 'Antonio Puesán',
    handle: '@AntonioPuesan',
    badge: 'blue',
    role: 'Analista · Diario Libre',
    category: 'analista',
    teamUid: null,
    initials: 'AP',
    bg: '#047857',
    accent: '#6ee7b7',
    text: '#ffffff',
    outletId: 'diario_libre'
  },
  {
    id: 'vian_araujo',
    name: 'Vian Araujo',
    handle: '@VianAraujo',
    badge: 'blue',
    role: 'Comentarista · Z101 Digital',
    category: 'analista',
    teamUid: null,
    initials: 'VA',
    bg: '#facc15',
    accent: '#1e293b',
    text: '#0f172a',
    outletId: 'z101_digital'
  },
  {
    id: 'junior_matrille',
    name: 'Junior Matrillé',
    handle: '@JuniorMatrille',
    badge: 'blue',
    role: 'Cronista · El Nuevo Diario',
    category: 'analista',
    teamUid: null,
    initials: 'JM',
    bg: '#1e3a8a',
    accent: '#fbbf24',
    text: '#ffffff',
    outletId: 'el_nuevo_diario'
  },
  {
    id: 'orlando_mendez',
    name: 'Orlando Méndez',
    handle: '@OrlandoMendezM',
    badge: 'blue',
    role: 'Analista de datos y sabermetría LIDOM',
    category: 'datos',
    teamUid: null,
    initials: 'OM',
    bg: '#991b1b',
    accent: '#fcd34d',
    text: '#ffffff',
    outletId: 'pio_deportes'
  },
  {
    id: 'winter_ball_data',
    name: 'WinterBall Data',
    handle: '@WinterBallData',
    badge: 'blue',
    role: 'Sabermetría y métricas avanzadas LIDOM',
    category: 'datos',
    teamUid: null,
    initials: 'WBD',
    bg: '#0f766e',
    accent: '#5eead4',
    text: '#ffffff',
    outletId: null
  },
  {
    id: 'pelota_invernal',
    name: 'Pelota Invernal RD',
    handle: '@PelotaInvernal',
    badge: 'blue',
    role: 'Cobertura y opinión · Periódico Hoy',
    category: 'medio',
    teamUid: null,
    initials: 'PI',
    bg: '#0e7490',
    accent: '#67e8f9',
    text: '#ffffff',
    outletId: 'periodico_hoy'
  },
  {
    id: 'el_caribe_deportes',
    name: 'El Caribe Deportes',
    handle: '@ElCaribeDO',
    badge: 'gold',
    role: 'Sección Deportiva · Periódico El Caribe',
    category: 'medio',
    teamUid: null,
    initials: 'EC',
    bg: '#0b3b75',
    accent: '#38bdf8',
    text: '#ffffff',
    outletId: 'el_caribe'
  },
  {
    id: 'x_licey',
    name: 'Tigres del Licey',
    handle: '@TigresdelLicey',
    badge: 'gold',
    role: 'Cuenta oficial del club · El Glorioso',
    category: 'club',
    teamUid: 'team_licey',
    initials: 'TL',
    bg: '#1d4ed8',
    accent: '#93c5fd',
    text: '#ffffff',
    outletId: null
  },
  {
    id: 'x_aguilas',
    name: 'Águilas Cibaeñas',
    handle: '@aguilascibaenas',
    badge: 'gold',
    role: 'Cuenta oficial del club · El Valle',
    category: 'club',
    teamUid: 'team_aguilas',
    initials: 'AC',
    bg: '#f59e0b',
    accent: '#fef08a',
    text: '#1c1002',
    outletId: null
  },
  {
    id: 'x_escogido',
    name: 'Leones del Escogido',
    handle: '@EscogidoBBClub',
    badge: 'gold',
    role: 'Cuenta oficial del club · La Fuerza Roja',
    category: 'club',
    teamUid: 'team_escogido',
    initials: 'LE',
    bg: '#dc2626',
    accent: '#fca5a5',
    text: '#ffffff',
    outletId: null
  },
  {
    id: 'x_estrellas',
    name: 'Estrellas Orientales',
    handle: '@EObaseballclub',
    badge: 'gold',
    role: 'Cuenta oficial del club · Los Elefantes',
    category: 'club',
    teamUid: 'team_estrellas',
    initials: 'EO',
    bg: '#059669',
    accent: '#6ee7b7',
    text: '#ffffff',
    outletId: null
  },
  {
    id: 'x_gigantes',
    name: 'Gigantes del Cibao',
    handle: '@Gigantes_Cibao',
    badge: 'gold',
    role: 'Cuenta oficial del club · San Francisco',
    category: 'club',
    teamUid: 'team_gigantes',
    initials: 'GC',
    bg: '#991b1b',
    accent: '#fbbf24',
    text: '#ffffff',
    outletId: null
  },
  {
    id: 'x_toros',
    name: 'Toros del Este',
    handle: '@TorosdelEste',
    badge: 'gold',
    role: 'Cuenta oficial del club · La Romana',
    category: 'club',
    teamUid: 'team_toros',
    initials: 'TE',
    bg: '#ea580c',
    accent: '#fde047',
    text: '#ffffff',
    outletId: null
  },
  {
    id: 'luichy_sanchez',
    name: 'Luichy Sánchez Peralta',
    handle: '@LuichySanchez',
    badge: 'blue',
    role: 'Cronista e Historiador LIDOM · Abridores y Récords',
    category: 'datos',
    teamUid: null,
    initials: 'LS',
    bg: '#1e293b',
    accent: '#f59e0b',
    text: '#fef3c7',
    outletId: null
  },
  {
    id: 'el_fanatico_rd',
    name: 'El Fanático RD',
    handle: '@ELFANATICORD',
    badge: 'blue',
    role: 'Comunidad LIDOM · Datos y Splits a la Carta',
    category: 'datos',
    teamUid: null,
    initials: 'EF',
    bg: '#0f766e',
    accent: '#99f6e4',
    text: '#ffffff',
    outletId: null
  },
  {
    id: 'kory_kosky',
    name: 'Kory Kosky',
    handle: '@kory_kosky',
    badge: null,
    role: 'Fanático icónico · Leones del Escogido',
    category: 'comunidad',
    teamUid: null,
    initials: 'KK',
    bg: '#991b1b',
    accent: '#fca5a5',
    text: '#ffffff',
    outletId: null
  },
  {
    id: 'cesar_frias',
    name: 'César Frías',
    handle: '@CesarAFrias',
    badge: null,
    role: 'Fanático referente · Tigres del Licey',
    category: 'comunidad',
    teamUid: null,
    initials: 'CF',
    bg: '#1d4ed8',
    accent: '#93c5fd',
    text: '#ffffff',
    outletId: null
  },
  {
    id: 'imjuanca',
    name: 'ImJuanca',
    handle: '@imjuanca',
    badge: 'blue',
    role: 'Creador de contenido · Béisbol y Videojuegos',
    category: 'comunidad',
    teamUid: null,
    initials: 'IJ',
    bg: '#4338ca',
    accent: '#c7d2fe',
    text: '#ffffff',
    outletId: null
  },
  {
    id: 'william_aish',
    name: 'William Aish',
    handle: '@williamaish',
    badge: 'blue',
    role: 'Insider de terreno · Lesiones, Lineups y Roster',
    category: 'analista',
    teamUid: null,
    initials: 'WA',
    bg: '#0369a1',
    accent: '#bae6fd',
    text: '#ffffff',
    outletId: null
  },
  {
    id: 'vic_baez',
    name: 'Víctor Báez',
    handle: '@VicBaezS',
    badge: 'blue',
    role: 'Insider de mercado · Trades, Rumores y Gerencia',
    category: 'analista',
    teamUid: null,
    initials: 'VB',
    bg: '#065f46',
    accent: '#6ee7b7',
    text: '#ffffff',
    outletId: null
  },
  {
    id: 'sussy_jimenez',
    name: 'Sussy Jiménez',
    handle: '@SussyJimenez',
    badge: 'blue',
    role: 'Reportera de dugout · Reacciones y Clubhouse',
    category: 'analista',
    teamUid: null,
    initials: 'SJ',
    bg: '#7e22ce',
    accent: '#e9d5ff',
    text: '#ffffff',
    outletId: null
  },
  {
    id: 'mike_deportes',
    name: 'Mike Rodríguez',
    handle: '@mikedeportes',
    badge: 'blue',
    role: 'Insider MLB / LIDOM · Permisos y Refuerzos',
    category: 'analista',
    teamUid: null,
    initials: 'MR',
    bg: '#b45309',
    accent: '#fde68a',
    text: '#ffffff',
    outletId: null
  }
]);

const OUTLETS_BY_ID = new Map(DOMINICAN_MEDIA_OUTLETS.map(o => [o.id, o]));
const OUTLETS_BY_NAME = new Map(DOMINICAN_MEDIA_OUTLETS.map(o => [o.name.toLowerCase(), o]));
const X_BY_ID = new Map(LIDOM_X_PROFILES.map(p => [p.id, p]));
const X_BY_TEAM = new Map(LIDOM_X_PROFILES.filter(p => p.teamUid).map(p => [p.teamUid, p]));

function hashIndex(seedText, len){
  let h = 2166136261;
  const s = String(seedText ?? '');
  for(let i = 0; i < s.length; i++){
    h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  }
  return ((h >>> 0) % len);
}

export function mediaOutletById(id){
  return OUTLETS_BY_ID.get(id) ?? DOMINICAN_MEDIA_OUTLETS[0];
}

export function mediaOutletByName(name){
  const key = String(name ?? '').trim().toLowerCase();
  return OUTLETS_BY_NAME.get(key) ?? null;
}

export function pickMediaOutlet(seedText){
  return DOMINICAN_MEDIA_OUTLETS[hashIndex(seedText, DOMINICAN_MEDIA_OUTLETS.length)];
}

export function xProfileById(id){
  return X_BY_ID.get(id) ?? LIDOM_X_PROFILES[0];
}

export function xProfileForTeam(teamUid){
  return X_BY_TEAM.get(teamUid) ?? null;
}
