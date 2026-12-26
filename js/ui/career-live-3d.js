/**
 * Quisqueya Dugout V6 · Play by Play 3D WebGL (Edición Oficial LIDOM Copa Banreservas).
 * - Cero resplandor cegador: sin sprites ni conos aditivos; UnrealBloomPass calibrado (threshold 0.94, strength 0.16, radius 0.24).
 * - Gradas escalonadas reales 3D con butacas por sección, pasillos, barandas y palcos techados + público 3D alineado.
 * - Terreno reglamentario MLB/LIDOM estanco (arco de 95 pies detrás de 1B y 3B + isla de césped con cutouts + montículo de 18 pies) sin z-fighting.
 * - Uniformes reales Home y Away HD (1024x1024) de los 6 equipos de LIDOM (rayas, raglán, vivos laterales, tipografía, gorras/cascos).
 * - Pizarras electrónicas dinámicas R-H-E por inning + velocidad MPH + bateador al turno y patrocinadores reales de LIDOM.
 */
import {
  THREE,
  SkeletonUtils,
  RoomEnvironment,
  OrbitControls,
  GLTFLoader,
  Line2,
  LineMaterial,
  LineGeometry,
  LineSegments2,
  LineSegmentsGeometry,
  EffectComposer,
  RenderPass,
  UnrealBloomPass,
  ShaderPass,
  SMAAPass,
  OutputPass
} from '../vendor/three-addons.js';
import {
  BASE_POINTS,
  RADAR_SPEEDS,
  buildSettledRadarState,
  evaluateRadarFrame,
  shortSurname
} from './career-live-radar.js';
import { pitchLocation } from './career-live-play.js';
import { pitchNames } from './career-live-commentary.js';
import { readTeamLogos } from './team-logos.js';
import { stadiumForGame } from '../league/stadiums.js';

const SCALE_XZ = 38.8 / (BASE_POINTS.home.y - BASE_POINTS.second.y);
const SCALE_Y = 0.14;
const SZ_Z = -0.21;
const SZ_HALF_W = 0.22;
const SZ_BOTTOM = 0.50;
const SZ_TOP = 1.08;
const SZ_CENTER_Y = (SZ_BOTTOM + SZ_TOP) * 0.5;
const SZ_HALF_H = (SZ_TOP - SZ_BOTTOM) * 0.5;

const SKIN_TONES = ['#8d5b3b', '#6d4128', '#b8825a', '#a66f4b'];
export const CAMERA_PRESETS_3D = Object.freeze(['home', 'tv', 'zone', 'dugout', 'tactical']);

/** Catálogo oficial de uniformes Home (Local) y Away (Visitante) de las 6 franquicias de LIDOM. */
export const LIDOM_OFFICIAL_UNIFORMS = Object.freeze({
  team_licey: {
    monogram: 'L',
    home: {
      jerseyBase: '#f8fafc', pinstripes: '#1d4ed8', raglan: null, placket: '#1d4ed8', collar: '#1e3a8a',
      wordmark: 'LICEY', wordColor: '#1d4ed8', wordOutline: '#0f172a', numColor: '#1d4ed8', numOutline: '#0f172a',
      undersleeve: '#1d4ed8', pantsBase: '#f8fafc', pantsPinstripes: '#1d4ed8', pantsPiping: '#1d4ed8',
      socks: '#1d4ed8', belt: '#0f172a', capCrown: '#1d4ed8', capVisor: '#1d4ed8', helmet: '#16389c', monoColor: '#ffffff'
    },
    away: {
      jerseyBase: '#163da8', pinstripes: null, raglan: '#102c7a', placket: '#ffffff', collar: '#ffffff',
      wordmark: 'LICEY', wordColor: '#ffffff', wordOutline: '#93c5fd', numColor: '#ffffff', numOutline: '#0f172a',
      undersleeve: '#0f2563', pantsBase: '#cbd5e1', pantsPinstripes: null, pantsPiping: '#1d4ed8',
      socks: '#1d4ed8', belt: '#0f172a', capCrown: '#1d4ed8', capVisor: '#1d4ed8', helmet: '#16389c', monoColor: '#ffffff'
    }
  },
  team_escogido: {
    monogram: 'E',
    home: {
      jerseyBase: '#fafaf9', pinstripes: '#dc2626', raglan: null, placket: '#dc2626', collar: '#111827',
      wordmark: 'ESCOGIDO', wordColor: '#dc2626', wordOutline: '#111827', numColor: '#dc2626', numOutline: '#111827',
      undersleeve: '#dc2626', pantsBase: '#fafaf9', pantsPinstripes: '#dc2626', pantsPiping: '#dc2626',
      socks: '#dc2626', belt: '#111827', capCrown: '#dc2626', capVisor: '#dc2626', helmet: '#b91c1c', monoColor: '#ffffff'
    },
    away: {
      jerseyBase: '#cbd5e1', pinstripes: null, raglan: '#b91c1c', placket: '#dc2626', collar: '#111827',
      wordmark: 'ESCOGIDO', wordColor: '#dc2626', wordOutline: '#ffffff', numColor: '#dc2626', numOutline: '#111827',
      undersleeve: '#991b1b', pantsBase: '#cbd5e1', pantsPinstripes: null, pantsPiping: '#dc2626',
      socks: '#b91c1c', belt: '#111827', capCrown: '#dc2626', capVisor: '#111827', helmet: '#991b1b', monoColor: '#ffffff'
    }
  },
  team_aguilas: {
    monogram: 'AC',
    home: {
      jerseyBase: '#facc15', pinstripes: null, raglan: '#18181b', placket: '#18181b', collar: '#18181b',
      wordmark: 'ÁGUILAS', wordColor: '#18181b', wordOutline: '#ffffff', numColor: '#18181b', numOutline: '#ffffff',
      undersleeve: '#18181b', pantsBase: '#f8fafc', pantsPinstripes: null, pantsPiping: '#eab308',
      socks: '#18181b', belt: '#18181b', capCrown: '#18181b', capVisor: '#facc15', helmet: '#18181b', monoColor: '#facc15'
    },
    away: {
      jerseyBase: '#18181b', pinstripes: null, raglan: '#ca8a04', placket: '#facc15', collar: '#facc15',
      wordmark: 'ÁGUILAS', wordColor: '#facc15', wordOutline: '#ffffff', numColor: '#facc15', numOutline: '#ffffff',
      undersleeve: '#eab308', pantsBase: '#cbd5e1', pantsPinstripes: null, pantsPiping: '#18181b',
      socks: '#18181b', belt: '#18181b', capCrown: '#18181b', capVisor: '#18181b', helmet: '#18181b', monoColor: '#facc15'
    }
  },
  team_estrellas: {
    monogram: 'EO',
    home: {
      jerseyBase: '#f8fafc', pinstripes: '#059669', raglan: null, placket: '#059669', collar: '#064e3b',
      wordmark: 'ESTRELLAS', wordColor: '#047857', wordOutline: '#111827', numColor: '#047857', numOutline: '#111827',
      undersleeve: '#047857', pantsBase: '#f8fafc', pantsPinstripes: '#059669', pantsPiping: '#059669',
      socks: '#047857', belt: '#111827', capCrown: '#047857', capVisor: '#047857', helmet: '#065f46', monoColor: '#ffffff'
    },
    away: {
      jerseyBase: '#065f46', pinstripes: null, raglan: '#022c22', placket: '#6ee7b7', collar: '#ffffff',
      wordmark: 'SAN PEDRO', wordColor: '#ffffff', wordOutline: '#111827', numColor: '#ffffff', numOutline: '#111827',
      undersleeve: '#022c22', pantsBase: '#cbd5e1', pantsPinstripes: null, pantsPiping: '#059669',
      socks: '#065f46', belt: '#111827', capCrown: '#065f46', capVisor: '#111827', helmet: '#064e3b', monoColor: '#facc15'
    }
  },
  team_toros: {
    monogram: 'TE',
    home: {
      jerseyBase: '#fafaf9', pinstripes: null, raglan: '#ea580c', placket: '#ea580c', collar: '#111827',
      wordmark: 'TOROS', wordColor: '#ea580c', wordOutline: '#111827', numColor: '#111827', numOutline: '#ea580c',
      undersleeve: '#111827', pantsBase: '#fafaf9', pantsPinstripes: null, pantsPiping: '#ea580c',
      socks: '#ea580c', belt: '#111827', capCrown: '#111827', capVisor: '#ea580c', helmet: '#111827', monoColor: '#ea580c'
    },
    away: {
      jerseyBase: '#ea580c', pinstripes: null, raglan: '#111827', placket: '#111827', collar: '#ffffff',
      wordmark: 'TOROS', wordColor: '#ffffff', wordOutline: '#111827', numColor: '#ffffff', numOutline: '#111827',
      undersleeve: '#111827', pantsBase: '#cbd5e1', pantsPinstripes: null, pantsPiping: '#ea580c',
      socks: '#111827', belt: '#111827', capCrown: '#111827', capVisor: '#111827', helmet: '#c2410c', monoColor: '#ffffff'
    }
  },
  team_gigantes: {
    monogram: 'GC',
    home: {
      jerseyBase: '#fafaf9', pinstripes: null, raglan: null, placket: '#7f1d1d', collar: '#eab308',
      wordmark: 'GIGANTES', wordColor: '#7f1d1d', wordOutline: '#eab308', numColor: '#7f1d1d', numOutline: '#111827',
      undersleeve: '#7f1d1d', pantsBase: '#fafaf9', pantsPinstripes: null, pantsPiping: '#7f1d1d',
      socks: '#7f1d1d', belt: '#111827', capCrown: '#6b101b', capVisor: '#6b101b', helmet: '#5c0d17', monoColor: '#facc15'
    },
    away: {
      jerseyBase: '#6b101b', pinstripes: null, raglan: '#1c1917', placket: '#facc15', collar: '#facc15',
      wordmark: 'GIGANTES', wordColor: '#ffffff', wordOutline: '#facc15', numColor: '#facc15', numOutline: '#111827',
      undersleeve: '#1c1917', pantsBase: '#cbd5e1', pantsPinstripes: null, pantsPiping: '#6b101b',
      socks: '#6b101b', belt: '#111827', capCrown: '#6b101b', capVisor: '#1c1917', helmet: '#5c0d17', monoColor: '#facc15'
    }
  }
});

const QUISQUEYA_THEME = {
  id: 'quisqueya',
  name: 'Estadio Quisqueya Juan Marichal',
  city: 'Santo Domingo',
  wallRadius: 107.6,
  wallRadiusCf: 111.4,
  wallRadiusRf: 107.6,
  foulDist: 76.2,
  backstopM: 17.1,
  dims: ['335', '385', '411', '385', '335'],
  wallColor: 0x0d422e,
  trimColor: 0xfacc15,
  grassLight: '#1e8c45',
  grassDark: '#146a33',
  dirtColor: '#9e5d32',
  clayColor: '#86421f',
  accentHex: '#38bdf8',
  grandstand: { lowRows: 8, highRows: 12, roofWingLen: 30.0, wingLen: 62.0, wingRows: 13, vomitoryIndices: [1, 3, 5, 7, 9] },
  bleacherArcs: [],
  upperDeckFull: false
};
const CIBAO_THEME = {
  id: 'cibao',
  name: 'Estadio Cibao',
  city: 'Santiago',
  wallRadius: 102.0,
  wallRadiusCf: 103.2,
  wallRadiusRf: 102.0,
  foulDist: 72.1,
  backstopM: 15.8,
  dims: ['335', '375', '385', '375', '335'],
  wallColor: 0x134229,
  trimColor: 0xf59e0b,
  grassLight: '#229148',
  grassDark: '#166e35',
  dirtColor: '#a46236',
  clayColor: '#8c4620',
  accentHex: '#facc15',
  grandstand: { lowRows: 8, highRows: 12, roofWingLen: 32.0, wingLen: 68.0, wingRows: 14, vomitoryIndices: [1, 3, 5, 7, 9] },
  bleacherArcs: [
    [-43, -19, 104.0, 118.2, 3.4, 9.2, 12],
    [19, 43, 104.0, 118.2, 3.4, 9.2, 12]
  ],
  upperDeckFull: false
};
const TETELO_THEME = {
  id: 'tetelo-vargas',
  name: 'Estadio Tetelo Vargas',
  city: 'San Pedro de Macorís',
  wallRadius: 102.0,
  wallRadiusCf: 103.0,
  wallRadiusRf: 102.0,
  foulDist: 72.1,
  backstopM: 11.6,
  dims: ['335', '375', '385', '375', '335'],
  wallColor: 0x064e3b,
  trimColor: 0xfacc15,
  grassLight: '#1c8843',
  grassDark: '#136731',
  dirtColor: '#985930',
  clayColor: '#803f1d',
  accentHex: '#22c55e',
  grandstand: { lowRows: 6, highRows: 9, roofWingLen: 22.0, wingLen: 48.0, wingRows: 10, vomitoryIndices: [1, 3, 5] },
  bleacherArcs: [],
  upperDeckFull: false
};
const JULIAN_THEME = {
  id: 'julian-javier',
  name: 'Estadio Julián Javier',
  city: 'San Francisco de Macorís',
  wallRadius: 102.5,
  wallRadiusCf: 103.0,
  wallRadiusRf: 98.2,
  foulDist: 71.0,
  backstopM: 13.4,
  dims: ['335', '375', '385', '365', '330'],
  wallColor: 0x4c1120,
  trimColor: 0xfbbf24,
  grassLight: '#1f8a45',
  grassDark: '#156933',
  dirtColor: '#9c5d33',
  clayColor: '#85431f',
  accentHex: '#fbbf24',
  grandstand: { lowRows: 7, highRows: 11, roofWingLen: 25.0, wingLen: 56.0, wingRows: 11, vomitoryIndices: [1, 3, 5, 7] },
  bleacherArcs: [],
  upperDeckFull: false
};
const MICHELI_THEME = {
  id: 'francisco-micheli',
  name: 'Estadio Francisco A. Micheli',
  city: 'La Romana',
  wallRadius: 103.5,
  wallRadiusCf: 105.0,
  wallRadiusRf: 103.5,
  foulDist: 73.2,
  backstopM: 14.6,
  dims: ['330', '380', '390', '380', '330'],
  wallColor: 0x113a26,
  trimColor: 0xf97316,
  grassLight: '#218e47',
  grassDark: '#166c34',
  dirtColor: '#a66538',
  clayColor: '#8e4822',
  accentHex: '#fb923c',
  grandstand: { lowRows: 7, highRows: 10, roofWingLen: 25.0, wingLen: 56.0, wingRows: 11, vomitoryIndices: [1, 3, 5, 7] },
  bleacherArcs: [],
  upperDeckFull: false
};

export const STADIUM_THEMES_3D = Object.freeze({
  quisqueya: QUISQUEYA_THEME,
  cibao: CIBAO_THEME,
  'tetelo-vargas': TETELO_THEME,
  tetelo: TETELO_THEME,
  'julian-javier': JULIAN_THEME,
  julian_javier: JULIAN_THEME,
  'francisco-micheli': MICHELI_THEME,
  francisco_micheli: MICHELI_THEME
});

export function radarToWorld3D(x = BASE_POINTS.home.x, y = BASE_POINTS.home.y, z = 0) {
  const wx = (x - BASE_POINTS.home.x) * SCALE_XZ;
  const wz = (y - BASE_POINTS.home.y) * SCALE_XZ;
  const wy = Math.max(0, z * SCALE_Y);
  return { x: Number(wx.toFixed(3)), y: Number(wy.toFixed(3)), z: Number(wz.toFixed(3)) };
}

export function computePitchCrossing3D(pitch) {
  const spot = pitchLocation(pitch) ?? { x: 50, y: 50, inside: true };
  const plateX = ((spot.x - 50) / 18) * SZ_HALF_W;
  const plateY = Math.max(0.14, SZ_CENTER_Y - ((spot.y - 50) / 24) * SZ_HALF_H);
  return {
    plateX: Number(plateX.toFixed(4)),
    plateY: Number(plateY.toFixed(4)),
    inside: Boolean(spot.inside),
    spot
  };
}

export function extractLatestPitch3D(match) {
  const events = match?.events ?? [];
  const lastHalfIdx = events.findLastIndex(e => e.type === 'HALF_STARTED');
  const slice = lastHalfIdx >= 0 ? events.slice(lastHalfIdx + 1) : events;
  let lastPaIdx = -1;
  for (let i = slice.length - 2; i >= 0; i--) {
    if (slice[i].type === 'PLATE_APPEARANCE_ENDED') {
      lastPaIdx = i;
      break;
    }
  }
  const paEvents = lastPaIdx >= 0 ? slice.slice(lastPaIdx + 1) : slice;
  const pitches = paEvents.filter(e => e.type === 'PITCH_RESOLVED' && e.pitch);
  const latest = pitches.at(-1) ?? null;
  const lastBatted = slice.findLast(e => e.type === 'BALL_IN_PLAY' && e.contact) ?? null;
  return {
    pitches,
    latest,
    lastBatted,
    crossing: latest ? computePitchCrossing3D(latest.pitch) : null
  };
}

/** Extrae línea completa por entradas + R, H, E en tiempo real para las pizarras 3D del estadio. */
export function computeLiveScoreboardStats(match) {
  const events = match?.events ?? [];
  const hits = { away: 0, home: 0 };
  const errors = { away: 0, home: 0 };
  const runsByInning = { away: new Map(), home: new Map() };
  const playedHalves = new Set();
  const hasBallInPlay = events.some(ev => ev.type === 'BALL_IN_PLAY');
  const hasDefPlay = events.some(ev => ev.type === 'DEFENSIVE_PLAY');
  let curInning = 1;
  let curHalf = 'TOP';

  for (const ev of events) {
    if (ev.type === 'HALF_STARTED') {
      curInning = ev.inning ?? curInning;
      curHalf = ev.half ?? curHalf;
      playedHalves.add(`${curInning}:${curHalf}`);
    }
    const inn = ev.inning ?? curInning;
    const hlf = ev.half ?? curHalf;
    const batSide = hlf === 'TOP' ? 'away' : 'home';
    const defSide = batSide === 'away' ? 'home' : 'away';

    if (ev.type === 'BALL_IN_PLAY') {
      if (['SINGLE', 'DOUBLE', 'TRIPLE', 'HOME_RUN'].includes(ev.outcome)) hits[batSide]++;
      if (!hasDefPlay && (ev.outcome === 'FIELDING_ERROR' || ev.error)) errors[defSide]++;
    } else if (ev.type === 'DEFENSIVE_PLAY') {
      if (hasDefPlay && ev.error) errors[defSide]++;
    } else if (ev.type === 'PLATE_APPEARANCE_ENDED') {
      if (!hasBallInPlay && ['SINGLE', 'DOUBLE', 'TRIPLE', 'HOME_RUN'].includes(ev.result)) hits[batSide]++;
      if (!hasDefPlay && !hasBallInPlay && ev.result === 'FIELDING_ERROR') errors[defSide]++;
    } else if (ev.type === 'RUN_SCORED') {
      runsByInning[batSide].set(inn, (runsByInning[batSide].get(inn) ?? 0) + 1);
    }
  }

  const activeInning = match?.inning ?? curInning ?? 1;
  const activeHalf = match?.half ?? curHalf ?? 'TOP';
  playedHalves.add(`${activeInning}:${activeHalf}`);
  const maxInn = Math.max(9, activeInning);
  const startInn = maxInn > 9 ? maxInn - 8 : 1;
  const inningCols = [];
  for (let i = startInn; i <= maxInn; i++) {
    const awayPlayed = playedHalves.has(`${i}:TOP`) || i < activeInning;
    const homePlayed = playedHalves.has(`${i}:BOTTOM`) || i < activeInning;
    inningCols.push({
      inning: i,
      away: awayPlayed ? (runsByInning.away.get(i) ?? 0) : '',
      home: homePlayed ? (runsByInning.home.get(i) ?? 0) : ''
    });
  }

  return {
    inningCols,
    R: { away: match?.score?.away ?? 0, home: match?.score?.home ?? 0 },
    H: hits,
    E: errors
  };
}

function hashUid(str = 'qd') {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  }
  return h >>> 0;
}

export function selectPitchClip3D({ hasRunners = false, pitcherUid = 'P', pitchType = 'FF' } = {}) {
  const h = hashUid(pitcherUid);
  const isSidearmer = (h % 8 === 0) || ((h % 4 === 0) && (pitchType === 'SL' || pitchType === 'SI'));
  if (isSidearmer) return 'PitchSidearm';
  if (hasRunners) return 'PitchStretch';
  return 'PitchDelivery';
}

export function selectSwingVariant3D({ script = null, pitchInfo = null, isLeft = false } = {}) {
  const suf = isLeft ? '_L' : '';
  const pOutcome = pitchInfo?.latest?.outcome ?? '';
  const calloutTxt = typeof script?.callout?.text === 'string' ? script.callout.text : '';
  if (pOutcome === 'HBP' || calloutTxt === 'PELOTAZO') return { clip: 'BatterFlinch', brokenBat: false, isSwing: false };
  if (script?.batted?.bunt || calloutTxt.includes('TOQUE')) return { clip: `BatterBunt${suf}`, brokenBat: false, isSwing: true };
  if (script?.batted) {
    const ev = pitchInfo?.lastBatted?.contact?.exitVelocityMph ?? 92;
    if (!script.batted.homeRun && ev < 75) {
      return { clip: `BatSwingBroken${suf}`, brokenBat: true, isSwing: true };
    }
    return { clip: `BatSwing${suf}`, brokenBat: false, isSwing: true };
  }
  if (script?.kind === 'FOUL' || pOutcome === 'FOUL') {
    return { clip: `BatSwing${suf}`, brokenBat: false, isSwing: true };
  }
  if (pOutcome === 'SWINGING_STRIKE' || (script?.kind === 'STRIKEOUT' && pOutcome !== 'CALLED_STRIKE')) {
    return { clip: `BatSwingMiss${suf}`, brokenBat: false, isSwing: true };
  }
  return { clip: `BatStance${suf}`, brokenBat: false, isSwing: false };
}

export function selectFielderClip3D({ role, active, script, worldZ = -25, rawT = 0, flightEnd = 0.6, isThrowActive = false, throwToFirst = false, moveDx = 0 } = {}) {
  const batted = script?.batted;
  const pickupEnd = script?.phases?.pickupEnd ?? flightEnd;
  const isError = Boolean(batted?.isError);
  const errorType = batted?.errorType ?? null;
  const isPrimary = Boolean(batted?.primaryRole && role === batted.primaryRole);

  // Realistic 3-type fielding errors
  if (isError && isPrimary) {
    if (errorType === 'GROUND_BOBBLE') {
      if (rawT >= flightEnd - 0.06 && rawT <= flightEnd + 0.10) return 'FielderBobble';
      if (rawT > flightEnd + 0.10 && rawT <= pickupEnd + 0.04 && !isThrowActive) return 'FielderScoop';
    } else if (errorType === 'DROPPED_FLY') {
      if (rawT >= flightEnd - 0.06 && rawT <= flightEnd + 0.12) return 'FielderDrop';
      if (rawT > flightEnd + 0.12 && rawT <= pickupEnd + 0.04 && !isThrowActive) return 'FielderScoop';
    }
  }
  const wildThrow = script?.throws?.find(th => th.isWildThrow);
  if (isError && errorType === 'THROWING_ERROR' && wildThrow && isThrowActive) {
    const coverRole = batted?.primaryRole === '1B' ? '2B' : '1B';
    if (role === coverRole && rawT >= wildThrow.startT + 0.04) {
      return rawT >= wildThrow.endT - 0.08 ? 'FielderJump' : 'FirstBaseStretch';
    }
  }

  // Catch windows (preserve existing contract for Dive / Jump)
  const isCatchWindow = Boolean(batted?.caught && active && rawT >= flightEnd - 0.08 && rawT <= flightEnd + 0.14);
  if (isCatchWindow && batted?.shape === 'LINE') return 'FielderDive';
  if (isCatchWindow && worldZ < -67) return 'FielderJump';
  if (isCatchWindow && ['LF', 'CF', 'RF'].includes(role) && ['FLY', 'POPUP'].includes(batted?.shape)) {
    return 'OutfieldCatch';
  }

  // Tag play on steal
  if (script?.kind === 'STEAL' && active && rawT >= 0.62 && rawT <= 0.88 && ['SS', '2B', '3B', 'C'].includes(role)) {
    return 'FielderTag';
  }

  // Double play pivot in the middle infield
  if (isThrowActive && active && ['SS', '2B'].includes(role) && (script?.throws?.length ?? 0) >= 2) {
    return 'DoublePlayPivot';
  }

  if (active && !isThrowActive && batted?.shape === 'GROUND' && rawT >= flightEnd - 0.12 && rawT <= flightEnd + 0.06 && moveDx < -0.4) {
    return 'FielderBackhand';
  }
  if (isThrowActive && active) {
    const charging = Boolean(batted?.isInfieldHit || batted?.bunt || (worldZ > -16.5 && ['3B', 'SS', '2B', 'P'].includes(role)));
    return charging ? 'FielderRunThrow' : 'FielderThrow';
  }
  if (throwToFirst && role === '1B' && !active) return 'FirstBaseStretch';
  return null;
}

export function selectSlideClip3D({ speed = 50, kind = 'BATTED', idx = 0 } = {}) {
  if (kind === 'STEAL' || kind === 'WILD_PITCH' || speed >= 62 || idx % 2 === 1) {
    return 'RunnerSlideHeadFirst';
  }
  return 'RunnerSlide';
}

export function isWebGLAvailable() {
  if (typeof globalThis.document === 'undefined') return false;
  try {
    const canvas = globalThis.document.createElement('canvas');
    return Boolean(
      globalThis.WebGLRenderingContext &&
      (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

/* ---------------- Post-Procesado: Depth SSAO + Color Grading Nitidez Sin Resplandor ---------------- */
const LIDOMAtmosphereShader = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    cameraNear: { value: 0.2 },
    cameraFar: { value: 650.0 },
    resolution: { value: new THREE.Vector2(800, 500) },
    aoStrength: { value: 0.36 },
    isDay: { value: 0.0 }
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform float cameraNear;
    uniform float cameraFar;
    uniform vec2 resolution;
    uniform float aoStrength;
    uniform float isDay;
    varying vec2 vUv;

    float linearDepth(vec2 coord) {
      float z = texture2D(tDepth, coord).x;
      return (2.0 * cameraNear) / (cameraFar + cameraNear - z * (cameraFar - cameraNear));
    }

    void main() {
      vec4 base = texture2D(tDiffuse, vUv);
      float dCenter = texture2D(tDepth, vUv).x;
      float ao = 1.0;

      if (dCenter < 0.9985) {
        float cLin = linearDepth(vUv);
        vec2 texel = 1.55 / resolution;
        float occ = 0.0;
        occ += max(0.0, cLin - linearDepth(vUv + vec2( texel.x,  0.0)));
        occ += max(0.0, cLin - linearDepth(vUv + vec2(-texel.x,  0.0)));
        occ += max(0.0, cLin - linearDepth(vUv + vec2( 0.0,  texel.y)));
        occ += max(0.0, cLin - linearDepth(vUv + vec2( 0.0, -texel.y)));
        occ += max(0.0, cLin - linearDepth(vUv + vec2( texel.x,  texel.y) * 1.35));
        occ += max(0.0, cLin - linearDepth(vUv + vec2(-texel.x,  texel.y) * 1.35));
        occ += max(0.0, cLin - linearDepth(vUv + vec2( texel.x, -texel.y) * 1.35));
        occ += max(0.0, cLin - linearDepth(vUv + vec2(-texel.x, -texel.y) * 1.35));
        ao = clamp(1.0 - occ * 32.0 * aoStrength, 0.65, 1.0);
      }

      vec3 col = base.rgb * ao;
      float peak = max(col.r, max(col.g, col.b));

      // Si NO es un punto emisor HDR de las torres (peak < 1.15), limitar a <= 0.90 para que JAMÁS dispare el Bloom
      if (peak < 1.15) {
        col = pow(max(col, vec3(0.0)), vec3(isDay > 0.5 ? 1.03 : 1.06));
        float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = mix(vec3(luma), col, isDay > 0.5 ? 1.14 : 1.18);
        col = min(col, vec3(0.90));
      }

      vec2 centered = vUv - 0.5;
      float vig = 1.0 - dot(centered, centered) * 0.20;
      col *= clamp(vig, 0.85, 1.0);

      gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
    }
  `
};

let singleton = null;
let currentCameraPreset = 'home';
let currentLightMode = 'night';
let baseAssetsPromise = null;
let loadedBaseAssets = null;
const stadiumGltfCache = new Map();
const stadiumPromiseCache = new Map();
const jerseyTextureCache = new Map();
const pantsTextureCache = new Map();
const capTextureCache = new Map();
const headTextureCache = new Map();
const gloveTextureCache = new Map();
const batTextureCache = new Map();
const catcherGearTextureCache = new Map();
const zoneNumberTextureCache = new Map();
const pbrGroundCache = new Map();

function loadOneGltf(url) {
  const loader = new GLTFLoader();
  return new Promise(resolve => loader.load(url, resolve, undefined, () => resolve(null)));
}

function loadStadiumGltf(stadiumId = 'quisqueya') {
  if (stadiumGltfCache.has(stadiumId)) return Promise.resolve(stadiumGltfCache.get(stadiumId));
  if (stadiumPromiseCache.has(stadiumId)) return stadiumPromiseCache.get(stadiumId);
  const p = loadOneGltf(`./assets/3d/stadium_${stadiumId}.glb`).then(async gltf => {
    const resolved = gltf ?? await loadOneGltf('./assets/3d/lidom_stadium.glb');
    stadiumGltfCache.set(stadiumId, resolved);
    return resolved;
  });
  stadiumPromiseCache.set(stadiumId, p);
  return p;
}

function loadAll3DAssets(stadiumId = 'quisqueya') {
  if (!baseAssetsPromise) {
    baseAssetsPromise = Promise.all([
      loadOneGltf('./assets/3d/baseball_player.glb'),
      loadOneGltf('./assets/3d/baseball_kit.glb')
    ]).then(([playerGltf, kitGltf]) => {
      const kit = {};
      if (kitGltf?.scene) {
        kitGltf.scene.traverse(obj => {
          if (obj.isMesh && obj.name) {
            obj.geometry.computeVertexNormals();
            kit[obj.name] = obj.geometry;
          }
        });
      }
      loadedBaseAssets = { playerGltf, kit };
      return loadedBaseAssets;
    });
  }
  return Promise.all([baseAssetsPromise, loadStadiumGltf(stadiumId)]).then(([base, stadiumGltf]) => ({
    ...base,
    stadiumGltf,
    stadiumId
  }));
}

function createSkyDomeTexture(mode) {
  const c = globalThis.document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  if (mode === 'day') {
    grad.addColorStop(0.00, '#1562bd');
    grad.addColorStop(0.32, '#2d82d4');
    grad.addColorStop(0.50, '#54ace8');
    grad.addColorStop(0.60, '#b5ddf5');
    grad.addColorStop(0.68, '#dceef9');
    grad.addColorStop(0.74, '#79937e');
    grad.addColorStop(1.00, '#3e5444');
  } else {
    grad.addColorStop(0.00, '#040a18');
    grad.addColorStop(0.34, '#08142c');
    grad.addColorStop(0.52, '#0d1f42');
    grad.addColorStop(0.63, '#1a2f52');
    grad.addColorStop(0.69, '#2b3954');
    grad.addColorStop(0.74, '#131d2d');
    grad.addColorStop(1.00, '#090e18');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  if (mode === 'day') {
    // Suave brillo solar difuso (sin superar RGB ~235 para no disparar Bloom)
    const sunG = ctx.createRadialGradient(240, 118, 8, 240, 118, 125);
    sunG.addColorStop(0, 'rgba(235, 232, 210, 0.55)');
    sunG.addColorStop(0.45, 'rgba(220, 232, 245, 0.20)');
    sunG.addColorStop(1, 'rgba(220, 232, 245, 0.0)');
    ctx.fillStyle = sunG;
    ctx.fillRect(100, 0, 280, 250);

    // Nubes cúmulus multicapa con sombra inferior suave y envolvimiento horizontal
    for (let i = 0; i < 24; i++) {
      const cx = (i * 137) % 1024;
      const cy = 185 + ((i * 37) % 115);
      const rx = 52 + (i % 4) * 24;
      const ry = 13 + (i % 3) * 5;
      for (const ox of [cx, cx - 1024, cx + 1024]) {
        ctx.fillStyle = 'rgba(130, 158, 186, 0.22)';
        ctx.beginPath();
        ctx.ellipse(ox, cy + 5, rx * 0.96, ry * 0.88, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(234, 240, 246, 0.28)';
        ctx.beginPath();
        ctx.ellipse(ox, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(ox - rx * 0.34, cy - 3, rx * 0.56, ry * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    // Resplandor urbano caribeño muy sutil en la banda del horizonte
    const glowG = ctx.createLinearGradient(0, 290, 0, 360);
    glowG.addColorStop(0, 'rgba(56, 98, 158, 0.0)');
    glowG.addColorStop(0.55, 'rgba(180, 128, 72, 0.14)');
    glowG.addColorStop(1, 'rgba(26, 47, 82, 0.0)');
    ctx.fillStyle = glowG;
    ctx.fillRect(0, 290, 1024, 70);

    // Estrellas sutiles en el hemisferio superior
    for (let i = 0; i < 110; i++) {
      const sx = (i * 197 + 31) % 1020;
      const sy = 14 + ((i * 83) % 210);
      const a = 0.18 + ((i * 29) % 45) / 100;
      const sz = i % 9 === 0 ? 2.0 : (i % 4 === 0 ? 1.4 : 1.0);
      ctx.fillStyle = `rgba(222, 236, 255, ${a})`;
      ctx.fillRect(sx, sy, sz, sz);
    }
    // Luna discreta
    const moonG = ctx.createRadialGradient(780, 108, 4, 780, 108, 36);
    moonG.addColorStop(0, 'rgba(218, 226, 236, 0.72)');
    moonG.addColorStop(0.28, 'rgba(180, 200, 230, 0.25)');
    moonG.addColorStop(1, 'rgba(180, 200, 230, 0.0)');
    ctx.fillStyle = moonG;
    ctx.fillRect(740, 68, 80, 80);

    // Nubes nocturnas tenues
    ctx.fillStyle = 'rgba(24, 44, 78, 0.28)';
    for (let i = 0; i < 14; i++) {
      const cx = (i * 179) % 1024;
      const cy = 225 + ((i * 41) % 78);
      ctx.beginPath();
      ctx.ellipse(cx, cy, 68 + (i % 3) * 24, 12 + (i % 2) * 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getConcretePBRTextures(isDark = false) {
  const key = `concrete_v1|${isDark ? 1 : 0}`;
  if (pbrGroundCache.has(key)) return pbrGroundCache.get(key);

  const c = globalThis.document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = isDark ? '#b8bec8' : '#d4d8de';
  ctx.fillRect(0, 0, 512, 512);

  // Juntas de encofrado de concreto
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let y = 0; y < 512; y += 128) ctx.fillRect(0, y, 512, 3);
  for (let x = 0; x < 512; x += 256) ctx.fillRect(x, 0, 2, 512);
  // Grano mineral fino y desgaste vertical sutil
  for (let i = 0; i < 7000; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.055)' : 'rgba(15,23,42,0.065)';
    ctx.fillRect((i * 157) % 512, (i * 263) % 512, 2, i % 5 === 0 ? 4 : 2);
  }

  const bc = globalThis.document.createElement('canvas');
  bc.width = 512;
  bc.height = 512;
  const bctx = bc.getContext('2d');
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#484848';
  for (let y = 0; y < 512; y += 128) bctx.fillRect(0, y, 512, 3);
  for (let i = 0; i < 6500; i++) {
    bctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.16)';
    bctx.fillRect((i * 173) % 512, (i * 281) % 512, 2, 2);
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  const res = { map, bumpMap };
  pbrGroundCache.set(key, res);
  return res;
}

function getRoofCorrugatedPBRTextures() {
  const key = 'roof_corrugated_v1';
  if (pbrGroundCache.has(key)) return pbrGroundCache.get(key);

  const c = globalThis.document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d8dde4';
  ctx.fillRect(0, 0, 512, 512);

  for (let x = 0; x < 512; x += 16) {
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(x, 0, 6, 512);
    ctx.fillStyle = 'rgba(15,23,42,0.16)';
    ctx.fillRect(x + 8, 0, 6, 512);
  }
  for (let y = 0; y < 512; y += 256) {
    ctx.fillStyle = 'rgba(0,0,0,0.09)';
    ctx.fillRect(0, y, 512, 3);
  }

  const bc = globalThis.document.createElement('canvas');
  bc.width = 512;
  bc.height = 512;
  const bctx = bc.getContext('2d');
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 16) {
    bctx.fillStyle = '#b4b4b4';
    bctx.fillRect(x, 0, 7, 512);
    bctx.fillStyle = '#505050';
    bctx.fillRect(x + 8, 0, 7, 512);
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  const res = { map, bumpMap };
  pbrGroundCache.set(key, res);
  return res;
}

function getAsphaltPBRTextures() {
  const key = 'asphalt_v1';
  if (pbrGroundCache.has(key)) return pbrGroundCache.get(key);

  const c = globalThis.document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c4c9d0';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 9500; i++) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.12)';
    ctx.fillRect((i * 149) % 512, (i * 277) % 512, 2, 2);
  }
  ctx.fillStyle = 'rgba(248,250,252,0.14)';
  ctx.fillRect(24, 240, 120, 6);
  ctx.fillRect(280, 240, 120, 6);

  const bc = globalThis.document.createElement('canvas');
  bc.width = 512;
  bc.height = 512;
  const bctx = bc.getContext('2d');
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    bctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.20)' : 'rgba(0,0,0,0.20)';
    bctx.fillRect((i * 167) % 512, (i * 293) % 512, 2, 2);
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  const res = { map, bumpMap };
  pbrGroundCache.set(key, res);
  return res;
}

function getFoliageTerrainPBRTextures(isHill = false) {
  const key = `foliage_terrain_v1|${isHill ? 1 : 0}`;
  if (pbrGroundCache.has(key)) return pbrGroundCache.get(key);

  const c = globalThis.document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = isHill ? '#c9d4c6' : '#cfd6cb';
  ctx.fillRect(0, 0, 512, 512);

  for (let p = 0; p < 28; p++) {
    const px = ((p * 149) % 440) + 36;
    const py = ((p * 211) % 440) + 36;
    const rad = 26 + (p % 4) * 18;
    const g = ctx.createRadialGradient(px, py, 3, px, py, rad);
    g.addColorStop(0, p % 2 === 0 ? 'rgba(20,60,20,0.16)' : 'rgba(180,210,160,0.10)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 6500; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(220,245,200,0.06)' : 'rgba(10,30,10,0.08)';
    ctx.fillRect((i * 193) % 512, (i * 307) % 512, 2, 3);
  }

  const bc = globalThis.document.createElement('canvas');
  bc.width = 512;
  bc.height = 512;
  const bctx = bc.getContext('2d');
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 7000; i++) {
    bctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.22)';
    bctx.fillRect((i * 181) % 512, (i * 269) % 512, 3, 3);
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  const res = { map, bumpMap };
  pbrGroundCache.set(key, res);
  return res;
}

function getStonePBRTextures() {
  const key = 'stone_travertine_v1';
  if (pbrGroundCache.has(key)) return pbrGroundCache.get(key);

  const c = globalThis.document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e5e2da';
  ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = 'rgba(120,110,95,0.10)';
  for (let y = 0; y < 512; y += 64) ctx.fillRect(0, y, 512, 2);
  for (let i = 0; i < 4500; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(90,80,68,0.06)';
    ctx.fillRect((i * 151) % 512, (i * 239) % 512, 4, 2);
  }

  const bc = globalThis.document.createElement('canvas');
  bc.width = 512;
  bc.height = 512;
  const bctx = bc.getContext('2d');
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#5a5a5a';
  for (let y = 0; y < 512; y += 64) bctx.fillRect(0, y, 512, 2);

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  const res = { map, bumpMap };
  pbrGroundCache.set(key, res);
  return res;
}

function getDirtWearTexture() {
  const key = 'dirt_wear_v1';
  if (pbrGroundCache.has(key)) return pbrGroundCache.get(key);
  const c = globalThis.document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0, 'rgba(66, 30, 12, 0.72)');
  g.addColorStop(0.55, 'rgba(78, 38, 16, 0.35)');
  g.addColorStop(1, 'rgba(78, 38, 16, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  pbrGroundCache.set(key, tex);
  return tex;
}

function getFabricBumpTexture() {
  const key = 'fabric_weave_v1';
  if (pbrGroundCache.has(key)) return pbrGroundCache.get(key);
  const c = globalThis.document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 4) {
    for (let x = 0; x < 256; x += 4) {
      ctx.fillStyle = ((x + y) % 8 === 0) ? '#989898' : '#6a6a6a';
      ctx.fillRect(x, y, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  pbrGroundCache.set(key, tex);
  return tex;
}

function getContactShadowTexture() {
  const key = 'contact_shadow_v1';
  if (pbrGroundCache.has(key)) return pbrGroundCache.get(key);
  const c = globalThis.document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.86)');
  g.addColorStop(0.45, 'rgba(0, 0, 0, 0.42)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  pbrGroundCache.set(key, tex);
  return tex;
}

function getLightBeamTexture() {
  const key = 'light_beam_v1';
  if (pbrGroundCache.has(key)) return pbrGroundCache.get(key);
  const c = globalThis.document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.00, 'rgba(255, 246, 214, 0.72)');
  g.addColorStop(0.32, 'rgba(255, 244, 210, 0.28)');
  g.addColorStop(0.75, 'rgba(255, 242, 205, 0.07)');
  g.addColorStop(1.00, 'rgba(255, 242, 205, 0.00)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  pbrGroundCache.set(key, tex);
  return tex;
}

function getGrassPBRTextures(theme) {
  const key = `grass_v3|${theme.grassLight}|${theme.grassDark}`;
  if (pbrGroundCache.has(key)) return pbrGroundCache.get(key);

  const c = globalThis.document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');
  // Mezclar con tonos naturales de grama caribeña para evitar verdes saturados o cuadros pixelados
  const naturalLight = new THREE.Color('#2f7a32');
  const naturalDark = new THREE.Color('#225c24');
  const colLight = new THREE.Color(theme.grassLight).lerp(naturalLight, 0.48);
  const colDark = new THREE.Color(theme.grassDark).lerp(naturalDark, 0.48);
  const midColor = colLight.clone().lerp(colDark, 0.5);
  const softLight = '#' + colLight.clone().lerp(midColor, 0.35).getHexString();
  const softDark = '#' + colDark.clone().lerp(midColor, 0.35).getHexString();

  // Base uniforme y franjas anchas profesionales de béisbol (2 pasadas por tile de 13.3 m -> ~4.7 m de ancho a 45°)
  ctx.fillStyle = softDark;
  ctx.fillRect(0, 0, 1024, 1024);

  const drawDiagBand = (offset, bandW, col, alpha) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = col;
    for (let k = -2048; k <= 2048; k += 512) {
      ctx.beginPath();
      ctx.moveTo(k + offset, 0);
      ctx.lineTo(k + offset + bandW, 0);
      ctx.lineTo(k + offset + bandW + 1024, 1024);
      ctx.lineTo(k + offset + 1024, 1024);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  };
  drawDiagBand(0, 256, softLight, 0.92);

  // Segundo corte cruzado sutil (35%) para efecto diamante profesional
  ctx.save();
  ctx.globalAlpha = 0.24;
  ctx.fillStyle = softLight;
  for (let k = -1024; k <= 2048; k += 512) {
    ctx.beginPath();
    ctx.moveTo(k, 1024);
    ctx.lineTo(k + 256, 1024);
    ctx.lineTo(k + 256 + 1024, 0);
    ctx.lineTo(k + 1024, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Grano fino orgánico de briznas de césped
  for (let i = 0; i < 14000; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(220,250,195,0.035)' : 'rgba(4,24,8,0.045)';
    ctx.fillRect((i * 197) % 1024, (i * 313) % 1024, 2, 4);
  }

  const bc = globalThis.document.createElement('canvas');
  bc.width = 512;
  bc.height = 512;
  const bctx = bc.getContext('2d');
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 8000; i++) {
    bctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)';
    bctx.fillRect((i * 179) % 512, (i * 293) % 512, 2, 3);
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  const res = { map, bumpMap };
  pbrGroundCache.set(key, res);
  return res;
}

function getDirtPBRTextures(baseHex, isClay = false) {
  const key = `dirt_v3|${baseHex}|${isClay ? 1 : 0}`;
  if (pbrGroundCache.has(key)) return pbrGroundCache.get(key);

  const c = globalThis.document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  for (let p = 0; p < 24; p++) {
    const px = ((p * 137) % 440) + 36;
    const py = ((p * 193) % 440) + 36;
    const rad = 28 + (p % 4) * 18;
    const g = ctx.createRadialGradient(px, py, 4, px, py, rad);
    g.addColorStop(0, isClay ? 'rgba(42,16,6,0.22)' : 'rgba(55,24,8,0.16)');
    g.addColorStop(1, 'rgba(55,24,8,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }
  // Líneas sutiles de rastrillado/peinado del cuadro interior
  if (!isClay) {
    ctx.fillStyle = 'rgba(255, 224, 188, 0.032)';
    for (let y = 0; y < 512; y += 8) ctx.fillRect(0, y, 512, 2);
  }
  for (let i = 0; i < 9500; i++) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,224,188,0.04)' : 'rgba(35,14,4,0.11)';
    ctx.fillRect((i * 131) % 512, (i * 257) % 512, i % 4 === 0 ? 3 : 2, 2);
  }

  const bc = globalThis.document.createElement('canvas');
  bc.width = 512;
  bc.height = 512;
  const bctx = bc.getContext('2d');
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);
  if (!isClay) {
    bctx.fillStyle = 'rgba(255,255,255,0.07)';
    for (let y = 0; y < 512; y += 8) bctx.fillRect(0, y, 512, 2);
  }
  for (let i = 0; i < 8000; i++) {
    bctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.18)';
    bctx.fillRect((i * 149) % 512, (i * 271) % 512, 2, 2);
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  const res = { map, bumpMap };
  pbrGroundCache.set(key, res);
  return res;
}

function getLeatherBumpTexture() {
  const key = 'leather_pebble_v1';
  if (pbrGroundCache.has(key)) return pbrGroundCache.get(key);
  const c = globalThis.document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  // Grano granular de cuero (pebbled grain)
  for (let i = 0; i < 4800; i++) {
    const x = (i * 157 + (i >> 3) * 19) % 256;
    const y = (i * 263 + (i >> 4) * 13) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.18)';
    ctx.fillRect(x, y, i % 5 === 0 ? 3 : 2, i % 4 === 0 ? 3 : 2);
  }
  // Costuras y líneas de cordones
  ctx.strokeStyle = '#404040';
  ctx.lineWidth = 3;
  for (let y = 32; y < 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  ctx.strokeStyle = '#c8c8c8';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  for (let y = 30; y < 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  pbrGroundCache.set(key, tex);
  return tex;
}

function getGloveTexture(variant = 0, teamAccentHex = '#1d4ed8') {
  const v = ((variant % 3) + 3) % 3;
  const accent = v === 2 ? String(teamAccentHex || '#1d4ed8') : 'none';
  const key = `glove_v1|${v}|${accent}`;
  if (gloveTextureCache.has(key)) return gloveTextureCache.get(key);
  const c = globalThis.document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const schemes = [
    { base: '#6b3c1c', pocket: '#46240e', lace: '#361b09', welting: '#8c5328' }, // Marrón clásico
    { base: '#b97c3e', pocket: '#8a5520', lace: '#5c3610', welting: '#d19858' }, // Miel / tan
    { base: '#1b1f26', pocket: '#101318', lace: accent === 'none' ? '#334155' : accent, welting: accent === 'none' ? '#475569' : accent } // Negro con ribete del equipo
  ];
  const sc = schemes[v];
  ctx.fillStyle = sc.base;
  ctx.fillRect(0, 0, 256, 256);
  // Sombreado de bolsillo / palma
  const pg = ctx.createRadialGradient(128, 128, 18, 128, 128, 118);
  pg.addColorStop(0, sc.pocket);
  pg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = pg;
  ctx.fillRect(0, 0, 256, 256);
  // Grano sutil de cuero
  for (let i = 0; i < 3200; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect((i * 149) % 256, (i * 227) % 256, 2, 2);
  }
  // Ribetes (welting) y cordones (lacing)
  ctx.strokeStyle = sc.welting;
  ctx.lineWidth = 4;
  for (let y = 32; y < 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  ctx.strokeStyle = sc.lace;
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 6]);
  for (let y = 32; y < 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y - 3);
    ctx.lineTo(256, y - 3);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // Puntadas finas verticales
  ctx.fillStyle = sc.lace;
  for (let x = 20; x < 256; x += 48) {
    for (let y = 10; y < 256; y += 16) {
      ctx.fillRect(x, y, 2, 7);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  gloveTextureCache.set(key, tex);
  return tex;
}

function getWoodBatBumpTexture() {
  const key = 'wood_bat_bump_v1';
  if (pbrGroundCache.has(key)) return pbrGroundCache.get(key);
  const c = globalThis.document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  // Vetas longitudinales finas de madera
  for (let y = 0; y < 186; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.14)';
    ctx.fillRect(0, y, 256, 2);
  }
  // Cinta/grip en espiral en el tercio inferior (mango)
  for (let y = 186; y < 256; y += 6) {
    ctx.fillStyle = '#b8b8b8';
    ctx.fillRect(0, y, 256, 3);
    ctx.fillStyle = '#484848';
    ctx.fillRect(0, y + 3, 256, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  pbrGroundCache.set(key, tex);
  return tex;
}

function getWoodBatTexture(variant = 0) {
  const v = ((variant % 4) + 4) % 4;
  const key = `wood_bat_v2|${v}`;
  if (batTextureCache.has(key)) return batTextureCache.get(key);
  const c = globalThis.document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  let grainCol = 'rgba(70,35,12,0.16)';
  let ringCol = 'rgba(15,23,42,0.55)';
  let gripA = '#1c1917';
  let gripB = '#2f2926';
  if (v === 0) {
    // Arce natural
    g.addColorStop(0.0, '#e5bf82');
    g.addColorStop(0.62, '#c8924a');
    g.addColorStop(0.73, '#1f1814');
    g.addColorStop(1.0, '#14100d');
    grainCol = 'rgba(92,50,18,0.16)';
    ringCol = '#92400e';
  } else if (v === 1) {
    // Negro mate
    g.addColorStop(0.0, '#2a282b');
    g.addColorStop(0.68, '#171618');
    g.addColorStop(1.0, '#0f0e10');
    grainCol = 'rgba(255,255,255,0.04)';
    ringCol = '#d4af37';
    gripA = '#0c0c0e';
    gripB = '#27272a';
  } else if (v === 2) {
    // Dos tonos: barril oscuro / mango natural
    g.addColorStop(0.0, '#241812');
    g.addColorStop(0.46, '#1a120d');
    g.addColorStop(0.49, '#d8aa6a');
    g.addColorStop(0.73, '#c8924a');
    g.addColorStop(0.75, '#1b1512');
    g.addColorStop(1.0, '#120e0c');
    grainCol = 'rgba(80,44,18,0.14)';
    ringCol = '#eab308';
  } else {
    // Caoba
    g.addColorStop(0.0, '#7c341f');
    g.addColorStop(0.62, '#4d1c0e');
    g.addColorStop(0.73, '#1a110d');
    g.addColorStop(1.0, '#100a08');
    grainCol = 'rgba(28,8,4,0.22)';
    ringCol = '#fef3c7';
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  // Vetas realistas
  ctx.fillStyle = grainCol;
  for (let y = 0; y < 186; y += 5) {
    ctx.fillRect(0, y, 256, y % 15 === 0 ? 2 : 1);
  }
  // Aro de marca / transición
  ctx.fillStyle = ringCol;
  ctx.fillRect(0, 122, 256, 4);
  // Cinta/grip en el mango
  for (let y = 186; y < 256; y += 6) {
    ctx.fillStyle = (Math.floor(y / 6) % 2 === 0) ? gripA : gripB;
    ctx.fillRect(0, y, 256, 6);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  batTextureCache.set(key, tex);
  return tex;
}

function createWoodBatTexture() {
  return getWoodBatTexture(0);
}

function getCatcherPadBumpTexture() {
  const key = 'catcher_pad_bump_v1';
  if (pbrGroundCache.has(key)) return pbrGroundCache.get(key);
  const c = globalThis.document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#787878';
  ctx.fillRect(0, 0, 256, 256);
  // Segmentos acolchados horizontales
  for (let y = 16; y < 256; y += 36) {
    const sg = ctx.createLinearGradient(0, y, 0, y + 32);
    sg.addColorStop(0, '#444444');
    sg.addColorStop(0.25, '#c0c0c0');
    sg.addColorStop(0.75, '#b8b8b8');
    sg.addColorStop(1, '#3e3e3e');
    ctx.fillStyle = sg;
    ctx.fillRect(8, y, 240, 32);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  pbrGroundCache.set(key, tex);
  return tex;
}

function getCatcherGearTexture(uSpec) {
  const pri = uSpec?.capCrown || '#1d4ed8';
  const sec = uSpec?.placket || uSpec?.collar || '#0f172a';
  const trim = uSpec?.monoColor || '#facc15';
  const key = `catcher_gear_v1|${pri}|${sec}|${trim}`;
  if (catcherGearTextureCache.has(key)) return catcherGearTextureCache.get(key);
  const c = globalThis.document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = pri;
  ctx.fillRect(0, 0, 256, 256);
  // Paneles acolchados con color secundario y ribete
  for (let y = 14; y < 256; y += 36) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, y - 3, 256, 4);
    ctx.fillStyle = sec;
    ctx.fillRect(28, y + 3, 200, 22);
    ctx.fillStyle = pri;
    ctx.fillRect(42, y + 6, 172, 16);
  }
  // Correas laterales oscuras y línea central de acento
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 20, 256);
  ctx.fillRect(236, 0, 20, 256);
  ctx.fillStyle = trim;
  ctx.fillRect(123, 0, 10, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  catcherGearTextureCache.set(key, tex);
  return tex;
}

function computePlayerBuild3D(playerUid = 'qd', role = 'fielder') {
  if (role === 'umpire') return { scaleXZ: 1.0, scaleY: 1.0 };
  const h = hashUid(playerUid || role || 'qd');
  let scaleY = 0.955 + ((h % 100) / 100) * 0.095;
  let scaleXZ = 0.965 + (((h >>> 8) % 100) / 100) * 0.075;
  if (role === 'pitcher' || role === '1B') scaleY += 0.015;
  if (role === 'catcher' || role === '1B') scaleXZ += 0.015;
  if (role === 'catcher' || role === '2B' || role === 'SS') scaleY -= 0.01;
  return {
    scaleXZ: THREE.MathUtils.clamp(Number(scaleXZ.toFixed(3)), 0.95, 1.06),
    scaleY: THREE.MathUtils.clamp(Number(scaleY.toFixed(3)), 0.95, 1.06)
  };
}

function getBrickPBRTextures() {
  const key = 'brick_wall_v1';
  if (pbrGroundCache.has(key)) return pbrGroundCache.get(key);
  const c = globalThis.document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c8bfb5'; // Mortero claro
  ctx.fillRect(0, 0, 512, 512);
  const rows = 16;
  const cols = 8;
  const bh = 512 / rows;
  const bw = 512 / cols;
  const tones = ['#8b3424', '#7a2b1d', '#963d2c', '#6e261b', '#833021'];
  for (let r = 0; r < rows; r++) {
    const off = (r % 2 === 0) ? 0 : bw * 0.5;
    for (let col = -1; col <= cols; col++) {
      const x = col * bw + off + 2;
      const y = r * bh + 2;
      ctx.fillStyle = tones[(r * 7 + col * 3 + 16) % tones.length];
      ctx.fillRect(x, y, bw - 4, bh - 4);
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      ctx.fillRect(x, y + bh - 8, bw - 4, 4);
    }
  }
  const bc = globalThis.document.createElement('canvas');
  bc.width = 512;
  bc.height = 512;
  const bctx = bc.getContext('2d');
  bctx.fillStyle = '#404040';
  bctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#b8b8b8';
  for (let r = 0; r < rows; r++) {
    const off = (r % 2 === 0) ? 0 : bw * 0.5;
    for (let col = -1; col <= cols; col++) {
      bctx.fillRect(col * bw + off + 2, r * bh + 2, bw - 4, bh - 4);
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  const res = { map, bumpMap };
  pbrGroundCache.set(key, res);
  return res;
}

/** Público 3D Animado alineado exactamente a la herradura C¹-continua + alas 1B/3B + recortes de vomitorios + bleachers reales. */
function createAnimatedCrowd3D(scene, theme) {
  const specs = [];
  const gs = theme?.grandstand ?? { lowRows: 7, highRows: 11, roofWingLen: 26.0, wingLen: 56.0, wingRows: 11, vomitoryIndices: [1, 3, 5, 7] };
  const rFront = (theme?.backstopM ?? 14.6) + 0.55;
  const wingLen = gs.wingLen;
  const roofWingLen = gs.roofWingLen;
  const arcLen = rFront * (Math.PI * 0.5);
  const totalLen = 2.0 * wingLen + arcLen;
  const roofU0 = wingLen - roofWingLen;
  const roofU1 = wingLen + arcLen + roofWingLen;
  const s2 = Math.SQRT2;

  const evalHorseshoeXZ = (u, d) => {
    const R = rFront + d;
    if (u <= wingLen) {
      const s = wingLen - u;
      return { x: -(R + s) / s2, z: -(s - R) / s2 };
    }
    if (u <= wingLen + arcLen) {
      const t = (u - wingLen) / arcLen;
      const ang = THREE.MathUtils.degToRad(225 - 90 * t);
      return { x: Math.sin(ang) * R, z: -Math.cos(ang) * R };
    }
    const s = u - (wingLen + arcLen);
    return { x: (R + s) / s2, z: -(s - R) / s2 };
  };

  const dr = 0.85;
  const dzLow = 0.30;
  const dzHigh = 0.36;
  const crossW = 1.80;
  const zBaseLow = 1.12;
  const zCross = zBaseLow + gs.lowRows * dzLow;
  const dHighStart = gs.lowRows * dr + crossW;
  const bayW = 8.4;
  const centralLen = roofU1 - roofU0;
  const nCentral = Math.max(7, Math.round(centralLen / bayW));
  const cStep = centralLen / nCentral;
  const aisleW = 1.05;
  const vomSet = new Set(gs.vomitoryIndices ?? [1, 3, 5, 7]);

  // A) Tendido Central (Palcos bajos + Preferencias altas con recorte de vomitorios)
  for (let bi = 0; bi < nCentral; bi++) {
    const bu0 = roofU0 + bi * cStep;
    const bu1 = bu0 + cStep;
    const su0 = bu0 + aisleW * 0.5 + 0.35;
    const su1 = bu1 - aisleW * 0.5 - 0.35;
    const seatsPerRow = Math.max(4, Math.floor((su1 - su0) / 0.92));
    const isVomBay = vomSet.has(bi) && bi > 0 && bi < nCentral - 1;

    for (let st = 0; st < gs.lowRows; st++) {
      const d = (st + 0.42) * dr;
      const y = zBaseLow + (st + 1) * dzLow + 0.42;
      for (let c = 0; c < seatsPerRow; c++) {
        const u = THREE.MathUtils.lerp(su0, su1, (c + 0.5) / seatsPerRow);
        const pt = evalHorseshoeXZ(u, d);
        specs.push({ x: pt.x, y, z: pt.z, rotY: Math.atan2(-pt.x, -pt.z), phase: (st * 1.3 + bi * 0.9 + c * 0.57) % (Math.PI * 2), seed: (st * 41 + bi * 23 + c * 17) >>> 0 });
      }
    }
    for (let st = 0; st < gs.highRows; st++) {
      if (isVomBay && st < 5) continue;
      const d = dHighStart + (st + 0.42) * dr;
      const y = zCross + 0.55 + (st + 1) * dzHigh + 0.42;
      for (let c = 0; c < seatsPerRow; c++) {
        const u = THREE.MathUtils.lerp(su0, su1, (c + 0.5) / seatsPerRow);
        const pt = evalHorseshoeXZ(u, d);
        specs.push({ x: pt.x, y, z: pt.z, rotY: Math.atan2(-pt.x, -pt.z), phase: (st * 1.5 + bi * 0.8 + c * 0.61) % (Math.PI * 2), seed: ((st + 10) * 43 + bi * 29 + c * 19) >>> 0 });
      }
    }
  }

  // B) Alas Laterales Descubiertas (Ampliaciones / Bleachers laterales por 3B y 1B)
  for (const [wu0, wu1] of [[0.0, roofU0], [roofU1, totalLen]]) {
    const wLen = wu1 - wu0;
    if (wLen < 2.0) continue;
    const nWb = Math.max(3, Math.round(wLen / 7.8));
    const wbStep = wLen / nWb;
    for (let bi = 0; bi < nWb; bi++) {
      const su0 = wu0 + bi * wbStep + aisleW * 0.45 + 0.3;
      const su1 = wu0 + (bi + 1) * wbStep - aisleW * 0.45 - 0.3;
      const seatsPerRow = Math.max(3, Math.floor((su1 - su0) / 1.05));
      for (let st = 0; st < gs.wingRows; st++) {
        const d = (st + 0.45) * dr;
        const y = zBaseLow + (st + 1) * 0.34 + 0.42;
        for (let c = 0; c < seatsPerRow; c++) {
          const u = THREE.MathUtils.lerp(su0, su1, (c + 0.5) / seatsPerRow);
          const pt = evalHorseshoeXZ(u, d);
          specs.push({ x: pt.x, y, z: pt.z, rotY: Math.atan2(-pt.x, -pt.z), phase: (st * 1.2 + bi * 0.7 + c * 0.53) % (Math.PI * 2), seed: (st * 37 + bi * 31 + c * 13 + 700) >>> 0 });
        }
      }
    }
  }

  // C) Bleachers Escalonados detrás de la barda (solo Estadio Cibao LF y RF)
  for (const entry of theme.bleacherArcs ?? []) {
    const [b0, b1, rIn, rOut, z0, z1, steps = 12] = entry;
    const secs = Math.max(3, Math.round(Math.abs(b1 - b0) / 8));
    const drB = (rOut - rIn) / steps;
    const dzB = (z1 - z0) / steps;
    const secDeg = (b1 - b0) / secs;
    for (let sec = 0; sec < secs; sec++) {
      const s0 = b0 + sec * secDeg + secDeg * 0.08;
      const s1 = b0 + (sec + 1) * secDeg - secDeg * 0.08;
      for (let st = 0; st < steps; st++) {
        const rad = rIn + (st + 0.52) * drB;
        const y = z0 + (st + 1) * dzB + 0.40;
        for (let c = 0; c < 5; c++) {
          const ang = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(s0, s1, (c + 0.5) / 5));
          const x = Math.sin(ang) * rad;
          const z = -Math.cos(ang) * rad;
          specs.push({ x, y, z, rotY: Math.atan2(-x, -z), phase: (st * 1.4 + sec * 0.9 + c * 0.57) % (Math.PI * 2), seed: (st * 41 + sec * 23 + c * 17 + 1500) >>> 0 });
        }
      }
    }
  }

  const count = specs.length;
  const torsoGeo = new THREE.BoxGeometry(0.38, 0.40, 0.24);
  const torsoMat = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0.02 });
  const torsoMesh = new THREE.InstancedMesh(torsoGeo, torsoMat, count);
  torsoMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  torsoMesh.castShadow = false;
  torsoMesh.receiveShadow = true;
  scene.add(torsoMesh);

  const headGeo = new THREE.SphereGeometry(0.125, 7, 6);
  const headMat = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.0 });
  const headMesh = new THREE.InstancedMesh(headGeo, headMat, count);
  headMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  headMesh.castShadow = false;
  headMesh.receiveShadow = true;
  scene.add(headMesh);

  // Geometría ligera de gorra de béisbol (corona + visera frontal orientada en +Z)
  const capCrown = new THREE.CylinderGeometry(0.128, 0.136, 0.09, 8);
  capCrown.translate(0, 0.045, 0);
  const capVisor = new THREE.BoxGeometry(0.20, 0.025, 0.14);
  capVisor.translate(0, 0.005, 0.12);
  const cPos = capCrown.attributes.position.array;
  const vPos = capVisor.attributes.position.array;
  const capGeo = new THREE.BufferGeometry();
  const mergedPos = new Float32Array(cPos.length + vPos.length);
  mergedPos.set(cPos, 0);
  mergedPos.set(vPos, cPos.length);
  const cIdx = capCrown.index ? Array.from(capCrown.index.array) : [];
  const vOffset = cPos.length / 3;
  const vIdx = capVisor.index ? Array.from(capVisor.index.array).map(n => n + vOffset) : [];
  capGeo.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
  capGeo.setIndex([...cIdx, ...vIdx]);
  capGeo.computeVertexNormals();
  capCrown.dispose();
  capVisor.dispose();

  const capMat = new THREE.MeshStandardMaterial({ roughness: 0.65, metalness: 0.02 });
  const capMesh = new THREE.InstancedMesh(capGeo, capMat, count);
  capMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  capMesh.castShadow = false;
  capMesh.receiveShadow = true;
  scene.add(capMesh);

  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();
  const skinTmp = new THREE.Color();
  const capTmp = new THREE.Color();
  let lastColorKey = '';

  const updateColors = (homePal, awayPal, attendancePct = 72) => {
    const cKey = `${homePal?.primary}|${awayPal?.primary}|${Math.round(attendancePct)}`;
    if (cKey === lastColorKey) return;
    lastColorKey = cKey;
    const hPri = new THREE.Color(homePal?.primary ?? '#1d4ed8').lerp(new THREE.Color('#475569'), 0.28);
    const aPri = new THREE.Color(awayPal?.primary ?? '#dc2626').lerp(new THREE.Color('#475569'), 0.28);
    const palette = [hPri, hPri, hPri, '#e2e8f0', '#cbd5e1', '#334155', '#1e3a5f', '#475569', '#1f2937', aPri];
    const capPalette = [hPri, hPri, '#0f172a', '#1e293b', '#e2e8f0', aPri];
    for (let i = 0; i < count; i++) {
      const sp = specs[i];
      const hMix = Math.imul(sp.seed ^ (i * 2654435761), 1597334677) >>> 0;
      sp.present = (hMix % 100) < Math.max(28, attendancePct);
      sp.hasCap = sp.present && (((hMix >>> 4) % 100) < 58);
      sp.jx = (((hMix >>> 8) % 15) - 7) * 0.01;
      sp.jz = (((hMix >>> 12) % 9) - 4) * 0.008;
      sp.jrot = (((hMix >>> 16) % 15) - 7) * 0.02;
      const col = palette[(hMix >>> 20) % palette.length];
      colorTmp.set(col);
      torsoMesh.setColorAt(i, colorTmp);
      skinTmp.set(SKIN_TONES[(hMix >>> 24) % SKIN_TONES.length]);
      headMesh.setColorAt(i, skinTmp);
      capTmp.set(capPalette[(hMix >>> 27) % capPalette.length]);
      capMesh.setColorAt(i, capTmp);
    }
    if (torsoMesh.instanceColor) torsoMesh.instanceColor.needsUpdate = true;
    if (headMesh.instanceColor) headMesh.instanceColor.needsUpdate = true;
    if (capMesh.instanceColor) capMesh.instanceColor.needsUpdate = true;
  };

  const updateAnim = (timeSec, excitement = 0.0) => {
    const amp = 0.03 + excitement * 0.22;
    const freq = 3.0 + excitement * 6.0;
    for (let i = 0; i < count; i++) {
      const sp = specs[i];
      if (sp.present === false) {
        dummy.position.set(0, -60, 0);
        dummy.scale.setScalar(0.001);
        dummy.updateMatrix();
        torsoMesh.setMatrixAt(i, dummy.matrix);
        headMesh.setMatrixAt(i, dummy.matrix);
        capMesh.setMatrixAt(i, dummy.matrix);
        continue;
      }
      const bounce = Math.max(0, Math.sin(timeSec * freq + sp.phase)) * amp;
      const sway = Math.sin(timeSec * 1.8 + sp.phase) * (0.06 + excitement * 0.14);
      const hScale = 0.92 + (sp.seed % 5) * 0.04;
      const wScale = 0.92 + ((sp.seed >> 3) % 5) * 0.045;
      const px = sp.x + (sp.jx ?? 0);
      const pz = sp.z + (sp.jz ?? 0);
      const ry = sp.rotY + (sp.jrot ?? 0) + sway;
      dummy.position.set(px, sp.y + bounce, pz);
      dummy.rotation.set(0, ry, 0);
      dummy.scale.set(wScale, hScale * (1.0 + bounce * 0.22), 1.0);
      dummy.updateMatrix();
      torsoMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px, sp.y + 0.28 * hScale + bounce, pz);
      dummy.rotation.set(0, ry, 0);
      dummy.scale.setScalar(hScale);
      dummy.updateMatrix();
      headMesh.setMatrixAt(i, dummy.matrix);

      if (sp.hasCap) {
        dummy.position.set(px, sp.y + 0.34 * hScale + bounce, pz);
        dummy.rotation.set(0, ry, 0);
        dummy.scale.setScalar(hScale);
      } else {
        dummy.position.set(0, -60, 0);
        dummy.scale.setScalar(0.001);
      }
      dummy.updateMatrix();
      capMesh.setMatrixAt(i, dummy.matrix);
    }
    torsoMesh.instanceMatrix.needsUpdate = true;
    headMesh.instanceMatrix.needsUpdate = true;
    capMesh.instanceMatrix.needsUpdate = true;
  };

  updateColors(null, null, 72);
  updateAnim(0, 0);
  return { torsoMesh, headMesh, capMesh, updateColors, updateAnim, count };
}

function createSkylineTextures(isDay, stadiumId = 'quisqueya') {
  const isUrbanCore = stadiumId === 'quisqueya';
  const c = globalThis.document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = isDay ? '#6d7f94' : '#0e1624';
  ctx.fillRect(0, 0, 512, 512);

  const ec = globalThis.document.createElement('canvas');
  ec.width = 512;
  ec.height = 512;
  const ectx = ec.getContext('2d');
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 512, 512);

  // Bandas horizontales de entrepiso / cornisas arquitectónicas
  for (let y = 0; y < 512; y += 32) {
    ctx.fillStyle = isDay ? 'rgba(148,163,184,0.22)' : 'rgba(28,39,56,0.52)';
    ctx.fillRect(0, y, 512, 4);
  }
  const baseDensity = isUrbanCore ? 20 : 10;
  for (let gy = 0; gy < 16; gy++) {
    const y = 10 + gy * 32;
    const floorHash = (Math.imul(gy + 11, 2654435761) >>> 24) % 10;
    const floorActive = isUrbanCore ? floorHash <= 6 : floorHash <= 4;
    for (let gx = 0; gx < 21; gx++) {
      const x = 10 + gx * 24;
      const h = (Math.imul((gx + 3) * 374761393 + (gy + 7) * 668265263 + (isUrbanCore ? 17 : 97), 1274126177) >>> 16) & 255;
      if (isDay) {
        const shade = h % 5;
        ctx.fillStyle = shade === 0 ? '#93b4d4' : (shade <= 2 ? '#58728c' : '#43586e');
        ctx.fillRect(x, y, 14, 18);
        ctx.fillStyle = 'rgba(226,238,248,0.20)';
        ctx.fillRect(x, y, 14, 4);
      } else {
        // Irregularizar encendido para evitar franjas verticales repetitivas detrás de bleachers
        const colSkip = !isUrbanCore && ((gx + gy * 3) % 5 === 0);
        const lit = floorActive && !colSkip && (h % 100) < baseDensity;
        if (lit) {
          const winCol = h % 5 === 0 ? '#89aecf' : (h % 2 === 0 ? '#c9a662' : '#d6cab0');
          ctx.fillStyle = winCol;
          ctx.fillRect(x, y, 14, 18);
          ectx.fillStyle = winCol;
          ectx.fillRect(x, y, 14, 18);
        } else {
          ctx.fillStyle = (h % 3 === 0) ? '#152034' : '#0f1928';
          ctx.fillRect(x, y, 14, 18);
        }
      }
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.flipY = false;
  map.colorSpace = THREE.SRGBColorSpace;

  const emissiveMap = new THREE.CanvasTexture(ec);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.flipY = false;
  emissiveMap.colorSpace = THREE.SRGBColorSpace;

  return { map, emissiveMap };
}

function createPressBoxGlassTextures(isDay) {
  const c = globalThis.document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  const ec = globalThis.document.createElement('canvas');
  ec.width = 512;
  ec.height = 128;
  const ectx = ec.getContext('2d');
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 512, 128);

  if (isDay) {
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0.0, '#78add6');
    g.addColorStop(0.45, '#3b6d96');
    g.addColorStop(0.58, '#284a6b');
    g.addColorStop(1.0, '#182f46');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = 'rgba(215, 236, 252, 0.16)';
    for (let x = 20; x < 512; x += 96) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 36, 0);
      ctx.lineTo(x + 4, 128);
      ctx.lineTo(x - 28, 128);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    ctx.fillStyle = '#0c1829';
    ctx.fillRect(0, 0, 512, 128);
    // Cabinas de transmisión/radio iluminadas de noche
    const booths = 8;
    const bw = 512 / booths;
    for (let i = 0; i < booths; i++) {
      const lit = i !== 3 && i !== 6;
      const x0 = i * bw + 4;
      const w0 = bw - 8;
      if (lit) {
        const bg = ctx.createLinearGradient(0, 14, 0, 114);
        const warm = i % 2 === 0;
        bg.addColorStop(0, warm ? '#ffe5b0' : '#cde6ff');
        bg.addColorStop(0.65, warm ? '#c79753' : '#6c9ec7');
        bg.addColorStop(1, '#261e16');
        ctx.fillStyle = bg;
        ctx.fillRect(x0, 14, w0, 100);
        ectx.fillStyle = warm ? '#b88d4f' : '#628fb5';
        ectx.fillRect(x0, 14, w0, 100);
        // Siluetas sutiles de escritorio/monitores/locutores
        ctx.fillStyle = 'rgba(15,23,42,0.75)';
        ctx.fillRect(x0 + 4, 84, w0 - 8, 30);
        ctx.fillRect(x0 + w0 * 0.25, 58, 10, 26);
        ctx.fillRect(x0 + w0 * 0.62, 60, 10, 24);
        ectx.fillStyle = '#000000';
        ectx.fillRect(x0 + 4, 86, w0 - 8, 28);
      } else {
        ctx.fillStyle = '#122036';
        ctx.fillRect(x0, 14, w0, 100);
      }
    }
  }
  // Montantes verticales oscuros
  ctx.fillStyle = '#0f172a';
  ectx.fillStyle = '#000000';
  for (let x = 0; x < 512; x += 64) {
    ctx.fillRect(x, 0, 4, 128);
    ectx.fillRect(x, 0, 4, 128);
  }
  ctx.fillRect(0, 0, 512, 8);
  ctx.fillRect(0, 120, 512, 8);

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.repeat.set(3, 1);
  map.colorSpace = THREE.SRGBColorSpace;
  const emissiveMap = new THREE.CanvasTexture(ec);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.ClampToEdgeWrapping;
  emissiveMap.repeat.set(3, 1);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
}

function getGrassDirtLipTexture() {
  const key = 'grass_dirt_lip_v1';
  if (pbrGroundCache.has(key)) return pbrGroundCache.get(key);
  const c = globalThis.document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0.00, 'rgba(20, 58, 22, 0.0)');
  g.addColorStop(0.30, 'rgba(20, 58, 22, 0.36)');
  g.addColorStop(0.50, 'rgba(42, 22, 10, 0.62)');
  g.addColorStop(0.70, 'rgba(84, 46, 22, 0.30)');
  g.addColorStop(1.00, 'rgba(84, 46, 22, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 128);
  // Pequeña irregularidad orgánica en el borde
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(18,46,16,0.18)' : 'rgba(56,28,12,0.18)';
    ctx.fillRect((i * 29) % 64, 34 + ((i * 43) % 60), 2, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  pbrGroundCache.set(key, tex);
  return tex;
}

function makeRibbonLoopGeometry(pointsXZ, width = 0.42, y = 0.0085, closed = false) {
  const n = pointsXZ.length;
  if (n < 2) return null;
  const count = closed ? n + 1 : n;
  const positions = [];
  const uvs = [];
  const indices = [];
  let accLen = 0;
  for (let i = 0; i < count; i++) {
    const pPrev = pointsXZ[(i - 1 + n) % n];
    const pCur = pointsXZ[i % n];
    const pNext = pointsXZ[(i + 1) % n];
    if (i > 0) accLen += Math.hypot(pCur[0] - pPrev[0], pCur[1] - pPrev[1]);
    let tx, tz;
    if (!closed && i === 0) {
      tx = pNext[0] - pCur[0];
      tz = pNext[1] - pCur[1];
    } else if (!closed && i === n - 1) {
      tx = pCur[0] - pPrev[0];
      tz = pCur[1] - pPrev[1];
    } else {
      tx = pNext[0] - pPrev[0];
      tz = pNext[1] - pPrev[1];
    }
    const len = Math.hypot(tx, tz) || 1;
    const nx = (-tz / len) * (width * 0.5);
    const nz = (tx / len) * (width * 0.5);
    positions.push(pCur[0] - nx, y, pCur[1] - nz);
    positions.push(pCur[0] + nx, y, pCur[1] + nz);
    const u = accLen * 0.25;
    uvs.push(u, 0, u, 1);
    if (i < count - 1) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function getMoundDetailTextures(clayHex = '#86421f') {
  const key = `mound_detail_v1|${clayHex}`;
  if (pbrGroundCache.has(key)) return pbrGroundCache.get(key);
  const c = globalThis.document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = clayHex;
  ctx.fillRect(0, 0, 512, 512);
  // Círculos concéntricos de arcilla compactada
  for (let r = 240; r >= 28; r -= 26) {
    ctx.strokeStyle = r % 52 === 0 ? 'rgba(42,16,6,0.16)' : 'rgba(210,145,98,0.08)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(256, 256, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Huella de caída / trinchera del lanzador hacia Home Plate (+Y en mapa)
  for (const fx of [224, 256, 288]) {
    const fg = ctx.createRadialGradient(fx, 355, 6, fx, 355, 42);
    fg.addColorStop(0, 'rgba(34,12,4,0.48)');
    fg.addColorStop(1, 'rgba(34,12,4,0.0)');
    ctx.fillStyle = fg;
    ctx.fillRect(fx - 46, 310, 92, 92);
  }
  // Zona de apoyo junto a la goma
  const rubberG = ctx.createRadialGradient(256, 256, 12, 256, 256, 68);
  rubberG.addColorStop(0, 'rgba(44,18,6,0.34)');
  rubberG.addColorStop(1, 'rgba(44,18,6,0.0)');
  ctx.fillStyle = rubberG;
  ctx.fillRect(184, 184, 144, 144);
  // Grano mineral fino (sin brillo)
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(235,190,150,0.05)' : 'rgba(30,12,4,0.14)';
    ctx.fillRect((i * 151) % 512, (i * 271) % 512, 2, 2);
  }
  const bc = globalThis.document.createElement('canvas');
  bc.width = 512;
  bc.height = 512;
  const bctx = bc.getContext('2d');
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#525252';
  bctx.beginPath();
  bctx.ellipse(256, 355, 48, 22, 0, 0, Math.PI * 2);
  bctx.fill();
  for (let i = 0; i < 8000; i++) {
    bctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.20)' : 'rgba(0,0,0,0.20)';
    bctx.fillRect((i * 139) % 512, (i * 263) % 512, 2, 2);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const bumpMap = new THREE.CanvasTexture(bc);
  const res = { map, bumpMap };
  pbrGroundCache.set(key, res);
  return res;
}

function getZonePitchMarkerTexture(num = 1, tone = 'strike') {
  const n = Math.max(1, Math.min(20, Number(num) || 1));
  const key = `znum_v1|${n}|${tone}`;
  if (zoneNumberTextureCache.has(key)) return zoneNumberTextureCache.get(key);
  const c = globalThis.document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const fillCol = tone === 'contact' ? 'rgba(56,189,248,0.82)' : tone === 'ball' ? 'rgba(34,197,94,0.80)' : 'rgba(239,68,68,0.82)';
  ctx.beginPath();
  ctx.arc(32, 32, 26, 0, Math.PI * 2);
  ctx.fillStyle = fillCol;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(n), 32, 33);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  zoneNumberTextureCache.set(key, tex);
  return tex;
}

function createBullpenFigures3D(scene, theme) {
  const group = new THREE.Group();
  group.name = 'BullpenFigures3D';
  const id = theme?.id ?? 'quisqueya';
  const ofLf = theme?.wallRadius ?? 105;
  const ofCf = theme?.wallRadiusCf ?? ofLf;
  const ofRf = theme?.wallRadiusRf ?? ofLf;

  let slots = [];
  if (id === 'cibao') {
    const r = ofCf + 4.8;
    const a = THREE.MathUtils.degToRad(13);
    slots = [
      { x: -Math.sin(a) * r, z: -Math.cos(a) * r, rotY: a + Math.PI * 0.5, side: 'home' },
      { x: Math.sin(a) * r, z: -Math.cos(a) * r, rotY: -a - Math.PI * 0.5, side: 'away' }
    ];
  } else if (id === 'quisqueya') {
    const a = THREE.MathUtils.degToRad(-25);
    const r = (ofLf + ofCf) * 0.5 + 4.5;
    slots = [
      { x: Math.sin(a) * r, z: -Math.cos(a) * r, rotY: -a - Math.PI * 0.5, side: 'home' },
      { x: 54.5, z: -43.0, rotY: -Math.PI * 0.25, side: 'away' }
    ];
  } else if (id === 'tetelo-vargas' || id === 'francisco-micheli') {
    const a = THREE.MathUtils.degToRad(37.5);
    slots = [
      { x: -Math.sin(a) * (ofLf + 4.8), z: -Math.cos(a) * (ofLf + 4.8), rotY: a + Math.PI * 0.5, side: 'home' },
      { x: Math.sin(a) * (ofRf + 4.8), z: -Math.cos(a) * (ofRf + 4.8), rotY: -a - Math.PI * 0.5, side: 'away' }
    ];
  } else {
    // julian-javier
    slots = [
      { x: -50.5, z: -43.5, rotY: Math.PI * 0.25, side: 'home' },
      { x: 50.5, z: -43.5, rotY: -Math.PI * 0.25, side: 'away' }
    ];
  }

  const torsoGeo = new THREE.CylinderGeometry(0.18, 0.20, 0.62, 8);
  const legGeo = new THREE.CylinderGeometry(0.08, 0.07, 0.72, 6);
  const armGeo = new THREE.CylinderGeometry(0.055, 0.045, 0.56, 6);
  const headGeo = new THREE.SphereGeometry(0.125, 8, 6);
  const capGeo = new THREE.CylinderGeometry(0.128, 0.135, 0.08, 8);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0x8d5b3b, roughness: 0.68 });
  const makeSideMats = defaultPri => ({
    jersey: new THREE.MeshStandardMaterial({ color: defaultPri, roughness: 0.74 }),
    pants: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.78 }),
    cap: new THREE.MeshStandardMaterial({ color: defaultPri, roughness: 0.52 })
  });
  const sideMats = {
    home: makeSideMats(0x1d4ed8),
    away: makeSideMats(0xdc2626)
  };

  const figures = [];
  for (const sl of slots) {
    const bpRoot = new THREE.Group();
    bpRoot.position.set(sl.x, 0.04, sl.z);
    bpRoot.rotation.y = sl.rotY;
    const mats = sideMats[sl.side];

    // Relevista en montículo del bullpen (z local +6.2 aprox hacia el plato del bullpen)
    const pGrp = new THREE.Group();
    pGrp.position.set(-1.1, 0.22, 5.8);
    const pTorso = new THREE.Mesh(torsoGeo, mats.jersey);
    pTorso.position.y = 1.05;
    const pLegL = new THREE.Mesh(legGeo, mats.pants);
    pLegL.position.set(-0.10, 0.42, 0);
    const pLegR = new THREE.Mesh(legGeo, mats.pants);
    pLegR.position.set(0.10, 0.42, 0);
    const pArmR = new THREE.Mesh(armGeo, mats.jersey);
    pArmR.position.set(0.24, 1.18, 0.05);
    const pHead = new THREE.Mesh(headGeo, skinMat);
    pHead.position.y = 1.50;
    const pCap = new THREE.Mesh(capGeo, mats.cap);
    pCap.position.y = 1.58;
    pGrp.add(pTorso, pLegL, pLegR, pArmR, pHead, pCap);
    pGrp.rotation.y = Math.PI;
    bpRoot.add(pGrp);

    // Receptor del bullpen en cuclillas frente al relevista
    const cGrp = new THREE.Group();
    cGrp.position.set(-1.1, 0.02, -5.6);
    const cTorso = new THREE.Mesh(torsoGeo, mats.jersey);
    cTorso.position.y = 0.68;
    cTorso.scale.y = 0.85;
    const cLegL = new THREE.Mesh(legGeo, mats.pants);
    cLegL.position.set(-0.14, 0.28, 0.14);
    cLegL.rotation.x = 0.65;
    const cLegR = new THREE.Mesh(legGeo, mats.pants);
    cLegR.position.set(0.14, 0.28, 0.14);
    cLegR.rotation.x = 0.65;
    const cHead = new THREE.Mesh(headGeo, skinMat);
    cHead.position.y = 1.08;
    const cCap = new THREE.Mesh(capGeo, mats.cap);
    cCap.position.y = 1.16;
    cGrp.add(cTorso, cLegL, cLegR, cHead, cCap);
    bpRoot.add(cGrp);

    group.add(bpRoot);
    figures.push({ side: sl.side, pArmR, pTorso, pLegL, phase: sl.side === 'home' ? 0.0 : 1.7 });
  }
  scene.add(group);

  let lastColorKey = '';
  const updateColors = (homeSpec, awaySpec) => {
    const k = `${homeSpec?.capCrown}|${homeSpec?.jerseyBase}|${awaySpec?.capCrown}|${awaySpec?.jerseyBase}`;
    if (k === lastColorKey) return;
    lastColorKey = k;
    if (homeSpec) {
      sideMats.home.jersey.color.set(homeSpec.jerseyBase || '#1d4ed8');
      sideMats.home.pants.color.set(homeSpec.pantsBase || '#f1f5f9');
      sideMats.home.cap.color.set(homeSpec.capCrown || '#1d4ed8');
    }
    if (awaySpec) {
      sideMats.away.jersey.color.set(awaySpec.jerseyBase || '#dc2626');
      sideMats.away.pants.color.set(awaySpec.pantsBase || '#cbd5e1');
      sideMats.away.cap.color.set(awaySpec.capCrown || '#dc2626');
    }
  };
  const updateAnim = (timeSec, warming = false) => {
    const speed = warming ? 2.4 : 0.7;
    const amp = warming ? 0.85 : 0.22;
    for (const f of figures) {
      const s = Math.sin(timeSec * speed + f.phase);
      f.pArmR.rotation.x = -0.35 + s * amp;
      f.pTorso.rotation.x = Math.max(0, s) * (warming ? 0.14 : 0.03);
      f.pLegL.rotation.x = Math.max(0, -s) * (warming ? 0.28 : 0.05);
    }
  };
  const dispose = () => {
    torsoGeo.dispose();
    legGeo.dispose();
    armGeo.dispose();
    headGeo.dispose();
    capGeo.dispose();
    skinMat.dispose();
    for (const s of ['home', 'away']) {
      sideMats[s].jersey.dispose();
      sideMats[s].pants.dispose();
      sideMats[s].cap.dispose();
    }
  };
  return { group, updateColors, updateAnim, dispose };
}

function detectRainWeather3D(match, state) {
  if (state?.weatherRain === true) return true;
  const wLabel = String(state?.weatherLabel ?? match?.weatherLabel ?? '').toLowerCase();
  if (wLabel.includes('lluvia') || wLabel.includes('llovizna') || wLabel.includes('tormenta')) return true;
  if (match?.rainDelayCooling && Object.keys(match.rainDelayCooling).length > 0) return true;
  const evs = match?.events ?? [];
  const start = Math.max(0, evs.length - 25);
  for (let i = evs.length - 1; i >= start; i--) {
    if (evs[i]?.type === 'RAIN_DELAY' || evs[i]?.type === 'GAME_RESUMED_RAIN') return true;
  }
  return false;
}

function createRainSystem3D(scene) {
  const COUNT = 520;
  const geo = new THREE.CylinderGeometry(0.008, 0.008, 0.82, 4);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xcbe4ff,
    transparent: true,
    opacity: 0.34,
    depthWrite: false
  });
  const mesh = new THREE.InstancedMesh(geo, mat, COUNT);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);

  const drops = Array.from({ length: COUNT }, (_, i) => ({
    x: (((i * 197) % 1000) / 1000 - 0.5) * 90,
    y: ((i * 313) % 1000) / 1000 * 32,
    z: -48 + ((i * 251) % 1000) / 1000 * 78,
    speed: 22 + (i % 7) * 1.8
  }));
  const dummy = new THREE.Object3D();
  dummy.rotation.z = 0.09;

  const update = (dt, active) => {
    mesh.visible = Boolean(active);
    if (!active) return;
    for (let i = 0; i < COUNT; i++) {
      const d = drops[i];
      d.y -= d.speed * dt;
      d.x -= 2.1 * dt;
      if (d.y < 0.0) {
        d.y = 30.0 + (i % 5);
        d.x = (((i * 197) % 1000) / 1000 - 0.5) * 90;
      }
      dummy.position.set(d.x, d.y, d.z);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  const dispose = () => {
    geo.dispose();
    mat.dispose();
  };
  return { mesh, update, dispose };
}

/* ---------------- Patrocinadores Reales de LIDOM en Vallas, Backstop, Dugouts y Pizarras ---------------- */
const SPONSOR_LOGO_URLS = Object.freeze({
  banreservas: './assets/sponsors/banreservas.png',
  presidente: './assets/sponsors/presidente.svg',
  claro: './assets/sponsors/claro.svg',
  altice: './assets/sponsors/altice.png',
  popular: './assets/sponsors/popular.png',
  induveca: './assets/sponsors/induveca.svg',
  total: './assets/sponsors/total.svg',
  gatorade: './assets/sponsors/gatorade.svg'
});

const brandImgCache = new Map();

function getBrandImage(url, onLoad) {
  if (!url || typeof globalThis.Image === 'undefined') return null;
  let entry = brandImgCache.get(url);
  if (!entry) {
    entry = { img: new globalThis.Image(), loaded: false, failed: false, listeners: new Set() };
    brandImgCache.set(url, entry);
    entry.img.onload = () => {
      entry.loaded = true;
      for (const cb of entry.listeners) {
        try { cb(); } catch {}
      }
      entry.listeners.clear();
    };
    entry.img.onerror = () => {
      entry.failed = true;
      entry.listeners.clear();
    };
    entry.img.src = url;
  }
  if (entry.loaded) return entry.img;
  if (!entry.failed && typeof onLoad === 'function') entry.listeners.add(onLoad);
  return null;
}

function drawRoundedRectPath(ctx, x, y, w, h, r = 10) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawImageContain(ctx, img, x, y, w, h, { pad = 0, pillBg = null, pillRadius = 10, circleClip = false, border = null, stretchX = 1.0 } = {}) {
  if (!img || !img.width || !img.height) return false;
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const sx = Math.max(0.25, stretchX || 1.0);
  const availW = Math.max(4, (w - pad * 2) * sx);
  const availH = Math.max(4, h - pad * 2);
  const scale = Math.min(availW / iw, availH / ih);
  const dw = (iw * scale) / sx;
  const dh = ih * scale;
  const dx = x + (w - dw) * 0.5;
  const dy = y + (h - dh) * 0.5;

  // Cuando hay compensación de estiramiento en vallas anchas, ceñir la placa alrededor del logo
  const boxX = (sx > 1.05 && !circleClip) ? Math.max(x, dx - pad * 0.8) : x;
  const boxY = (sx > 1.05 && !circleClip) ? Math.max(y, dy - pad * 0.5) : y;
  const boxW = (sx > 1.05 && !circleClip) ? Math.min(w, dw + pad * 1.6) : w;
  const boxH = (sx > 1.05 && !circleClip) ? Math.min(h, dh + pad * 1.0) : h;

  ctx.save();
  if (circleClip) {
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;
    const r = Math.min(w, h) * 0.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    if (pillBg) {
      ctx.fillStyle = pillBg;
      ctx.fill();
    }
    ctx.clip();
  } else if (pillBg) {
    drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, pillRadius);
    ctx.fillStyle = pillBg;
    ctx.fill();
  }

  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();

  if (border) {
    ctx.save();
    ctx.strokeStyle = border;
    ctx.lineWidth = 3;
    if (circleClip) {
      ctx.beginPath();
      ctx.arc(x + w * 0.5, y + h * 0.5, Math.min(w, h) * 0.5, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, pillRadius);
      ctx.stroke();
    }
    ctx.restore();
  }
  return true;
}

function drawSponsorPanel(ctx, x, y, w, h, brand, onAssetReady = null, stretchX = 1.0) {
  ctx.save();
  ctx.fillStyle = brand.bg;
  ctx.fillRect(x, y, w, h);

  if (brand.stripe) {
    ctx.fillStyle = brand.stripe;
    ctx.fillRect(x, y + h - Math.max(8, h * 0.11), w, Math.max(8, h * 0.11));
    ctx.fillRect(x, y, w, Math.max(5, h * 0.05));
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.26)';
  ctx.lineWidth = 3;
  ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);

  const logoImg = brand.logoKey ? getBrandImage(SPONSOR_LOGO_URLS[brand.logoKey], onAssetReady) : null;
  if (logoImg) {
    const padX = Math.max(10, w * 0.05);
    const padY = Math.max(8, h * 0.12);
    const boxX = x + padX;
    const boxY = y + padY;
    const boxW = Math.max(16, w - padX * 2);
    const boxH = Math.max(16, h - padY * 2);
    drawImageContain(ctx, logoImg, boxX, boxY, boxW, boxH, {
      pad: Math.max(4, Math.min(boxW, boxH) * 0.08),
      pillBg: brand.logoBg ?? null,
      pillRadius: Math.min(14, boxH * 0.18),
      stretchX
    });
    ctx.restore();
    return;
  }

  ctx.fillStyle = brand.fg;
  const mainSize = Math.min(Math.floor(h * 0.34), Math.floor((w * 0.82) / Math.max(5, brand.title.length * 0.62)));
  ctx.font = `900 ${Math.max(18, mainSize)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(brand.title, x + w * 0.50, y + (brand.sub ? h * 0.43 : h * 0.50), w * 0.88);

  if (brand.sub) {
    ctx.fillStyle = brand.subColor ?? '#fde047';
    ctx.font = `bold ${Math.max(12, Math.floor(h * 0.13))}px sans-serif`;
    ctx.fillText(brand.sub, x + w * 0.50, y + h * 0.74, w * 0.88);
  }
  ctx.restore();
}

const LIDOM_SPONSOR_BRANDS = Object.freeze({
  banreservas: { logoKey: 'banreservas', logoBg: 'rgba(255,255,255,0.96)', title: 'BANRESERVAS', sub: 'EL BANCO DE TODOS LOS DOMINICANOS', bg: '#002e5d', fg: '#ffffff', stripe: '#009fe3', subColor: '#7dd3fc' },
  presidente:  { logoKey: 'presidente',  logoBg: 'rgba(255,255,255,0.94)', title: 'PRESIDENTE',  sub: 'EL SABOR DE LA PELOTA',           bg: '#006233', fg: '#ffffff', stripe: '#c8102e', subColor: '#fde047' },
  claro:       { logoKey: 'claro',       logoBg: null,                      title: 'CLARO 5G',    sub: 'LA RED DONDE TODO ES POSIBLE',     bg: '#c8102e', fg: '#ffffff', stripe: '#8b0000', subColor: '#fef08a' },
  altice:      { logoKey: 'altice',      logoBg: 'rgba(255,255,255,0.96)', title: 'ALTICE',      sub: 'CONECTA TU PASIÓN · FIBRA',        bg: '#090d16', fg: '#ffffff', stripe: '#00c8ff', subColor: '#38bdf8' },
  popular:     { logoKey: 'popular',     logoBg: 'rgba(255,255,255,0.96)', title: 'POPULAR',     sub: 'A TU LADO SIEMPRE',                bg: '#002554', fg: '#ffffff', stripe: '#f37021', subColor: '#fdba74' },
  induveca:    { logoKey: 'induveca',    logoBg: 'rgba(255,255,255,0.95)', title: 'INDUVECA',    sub: 'ORGULLO DOMINICANO',               bg: '#b91c1c', fg: '#ffffff', stripe: '#1e3a8a', subColor: '#fde047' },
  total:       { logoKey: 'total',       logoBg: 'rgba(255,255,255,0.96)', title: 'TotalEnergies', sub: 'ENERGÍA EN CADA JUGADA',         bg: '#1e293b', fg: '#ffffff', stripe: '#ef4444', subColor: '#fbbf24' },
  gatorade:    { logoKey: 'gatorade',    logoBg: 'rgba(255,255,255,0.95)', title: 'GATORADE',    sub: 'HIDRATADOR OFICIAL LIDOM',         bg: '#ea580c', fg: '#ffffff', stripe: '#16a34a', subColor: '#fef08a' }
});

function createFasciaTexture(theme) {
  const c = globalThis.document.createElement('canvas');
  c.width = 2048;
  c.height = 128;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;

  const paint = () => {
    ctx.fillStyle = '#061326';
    ctx.fillRect(0, 0, 2048, 128);
    ctx.fillStyle = theme.accentHex ?? '#38bdf8';
    ctx.fillRect(0, 0, 2048, 9);
    ctx.fillRect(0, 119, 2048, 9);

    const bLogo = getBrandImage(SPONSOR_LOGO_URLS.banreservas, paint);
    const pLogo = getBrandImage(SPONSOR_LOGO_URLS.presidente, paint);
    const cLogo = getBrandImage(SPONSOR_LOGO_URLS.claro, paint);
    const popLogo = getBrandImage(SPONSOR_LOGO_URLS.popular, paint);

    const slots = [
      { img: bLogo, x: 36, w: 230, bg: 'rgba(255,255,255,0.95)' },
      { img: pLogo, x: 300, w: 170, bg: 'rgba(255,255,255,0.94)' },
      { img: cLogo, x: 1560, w: 130, bg: null },
      { img: popLogo, x: 1730, w: 270, bg: 'rgba(255,255,255,0.95)' }
    ];
    for (const s of slots) {
      if (s.img) drawImageContain(ctx, s.img, s.x, 18, s.w, 92, { pad: 6, pillBg: s.bg, pillRadius: 10, stretchX: 1.6 });
    }

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`COPA BANRESERVAS ★ ${theme.name.toUpperCase()}`, 1015, 64, 980);
    tex.needsUpdate = true;
  };
  paint();
  return tex;
}

function createDugoutBillboardTexture(variant = '1B') {
  const key = `dugout_ad_${variant}`;
  if (pbrGroundCache.has(key)) return pbrGroundCache.get(key);
  const c = globalThis.document.createElement('canvas');
  c.width = 1024;
  c.height = 128;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  const paint = () => {
    if (variant === '1B') {
      drawSponsorPanel(ctx, 0, 0, 512, 128, LIDOM_SPONSOR_BRANDS.banreservas, paint, 2.2);
      drawSponsorPanel(ctx, 512, 0, 512, 128, LIDOM_SPONSOR_BRANDS.claro, paint, 2.2);
    } else {
      drawSponsorPanel(ctx, 0, 0, 512, 128, LIDOM_SPONSOR_BRANDS.presidente, paint, 2.2);
      drawSponsorPanel(ctx, 512, 0, 512, 128, LIDOM_SPONSOR_BRANDS.gatorade, paint, 2.2);
    }
    tex.needsUpdate = true;
  };
  paint();
  pbrGroundCache.set(key, tex);
  return tex;
}

function createScoreboardCrownTexture() {
  if (pbrGroundCache.has('crown_ad')) return pbrGroundCache.get('crown_ad');
  const c = globalThis.document.createElement('canvas');
  c.width = 1024;
  c.height = 128;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  const paint = () => {
    ctx.fillStyle = '#002855';
    ctx.fillRect(0, 0, 1024, 128);
    ctx.fillStyle = '#009fe3';
    ctx.fillRect(0, 0, 1024, 8);
    ctx.fillRect(0, 114, 1024, 14);
    ctx.strokeStyle = 'rgba(255,255,255,0.30)';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, 1020, 124);

    const lidomImg = getBrandImage(readTeamLogos()?.lidom_logo, paint);
    const banImg = getBrandImage(SPONSOR_LOGO_URLS.banreservas, paint);
    const presImg = getBrandImage(SPONSOR_LOGO_URLS.presidente, paint);

    let drewAny = false;
    if (lidomImg) {
      drewAny = true;
      drawImageContain(ctx, lidomImg, 28, 16, 126, 94, { pad: 6, pillBg: 'rgba(255,255,255,0.96)', pillRadius: 10, stretchX: 1.6 });
    }
    if (banImg) {
      drewAny = true;
      drawImageContain(ctx, banImg, 262, 14, 500, 98, { pad: 8, pillBg: 'rgba(255,255,255,0.97)', pillRadius: 12, stretchX: 1.6 });
    }
    if (presImg) {
      drewAny = true;
      drawImageContain(ctx, presImg, 868, 16, 128, 94, { pad: 6, pillBg: 'rgba(255,255,255,0.96)', pillRadius: 10, stretchX: 1.6 });
    }
    if (!drewAny) {
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 44px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('COPA BANRESERVAS · LIDOM', 512, 64);
    }
    tex.needsUpdate = true;
  };
  paint();
  pbrGroundCache.set('crown_ad', tex);
  return tex;
}

function createTowerSponsorTexture(side = 'L') {
  const key = `tower_ad_${side}`;
  if (pbrGroundCache.has(key)) return pbrGroundCache.get(key);
  const c = globalThis.document.createElement('canvas');
  c.width = 256;
  c.height = 768;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  const paint = () => {
    if (side === 'L') {
      drawSponsorPanel(ctx, 0, 0, 256, 384, LIDOM_SPONSOR_BRANDS.claro, paint);
      drawSponsorPanel(ctx, 0, 384, 256, 384, LIDOM_SPONSOR_BRANDS.popular, paint);
    } else {
      drawSponsorPanel(ctx, 0, 0, 256, 384, LIDOM_SPONSOR_BRANDS.presidente, paint);
      drawSponsorPanel(ctx, 0, 384, 256, 384, LIDOM_SPONSOR_BRANDS.induveca, paint);
    }
    tex.needsUpdate = true;
  };
  paint();
  pbrGroundCache.set(key, tex);
  return tex;
}

function createDominicanFlagTexture() {
  const c = globalThis.document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 160);
  ctx.fillStyle = '#002d62';
  ctx.fillRect(0, 0, 112, 68);
  ctx.fillRect(144, 92, 112, 68);
  ctx.fillStyle = '#ce1126';
  ctx.fillRect(144, 0, 112, 68);
  ctx.fillRect(0, 92, 112, 68);
  ctx.fillStyle = '#166534';
  ctx.fillRect(120, 72, 16, 16);
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDominicanFlagWaveTexture() {
  const c = globalThis.document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 160);
  // Cuarteles oficiales RD (azul arriba-izq junto al asta, rojo arriba-der, rojo abajo-izq, azul abajo-der)
  ctx.fillStyle = '#002d62';
  ctx.fillRect(0, 0, 112, 66);
  ctx.fillRect(144, 94, 112, 66);
  ctx.fillStyle = '#ce1126';
  ctx.fillRect(144, 0, 112, 66);
  ctx.fillRect(0, 94, 112, 66);
  // Escudo central simplificado
  ctx.fillStyle = '#166534';
  ctx.beginPath();
  ctx.arc(128, 80, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(120, 72, 16, 16);
  ctx.fillStyle = '#002d62';
  ctx.fillRect(120, 72, 8, 8);
  ctx.fillStyle = '#ce1126';
  ctx.fillRect(128, 72, 8, 8);
  ctx.fillRect(120, 80, 8, 8);
  ctx.fillStyle = '#002d62';
  ctx.fillRect(128, 80, 8, 8);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(122, 64, 12, 4);
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBackstopBannerTexture() {
  const c = globalThis.document.createElement('canvas');
  c.width = 2048;
  c.height = 256;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  const list = [
    LIDOM_SPONSOR_BRANDS.banreservas,
    LIDOM_SPONSOR_BRANDS.presidente,
    LIDOM_SPONSOR_BRANDS.claro,
    LIDOM_SPONSOR_BRANDS.popular,
    LIDOM_SPONSOR_BRANDS.gatorade,
    LIDOM_SPONSOR_BRANDS.induveca
  ];
  const pw = 2048 / list.length;
  const paint = () => {
    ctx.fillStyle = '#091528';
    ctx.fillRect(0, 0, 2048, 256);
    list.forEach((b, i) => drawSponsorPanel(ctx, i * pw + 5, 10, pw - 10, 236, b, paint, 2.0));
    tex.needsUpdate = true;
  };
  paint();
  return tex;
}

function createOutfieldWallBannerTexture(theme) {
  const c = globalThis.document.createElement('canvas');
  c.width = 4096;
  c.height = 256;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  const wallHex = '#' + (theme?.wallColor ?? 0x0e4430).toString(16).padStart(6, '0');
  const dims = theme?.dims ?? ['335', '385', '411', '385', '335'];
  const slots = [
    { type: 'dist', val: dims[0] },
    { type: 'ad', brand: LIDOM_SPONSOR_BRANDS.banreservas },
    { type: 'ad', brand: LIDOM_SPONSOR_BRANDS.presidente },
    { type: 'dist', val: dims[1] },
    { type: 'ad', brand: LIDOM_SPONSOR_BRANDS.claro },
    { type: 'ad', brand: LIDOM_SPONSOR_BRANDS.popular },
    { type: 'dist', val: dims[2] },
    { type: 'ad', brand: LIDOM_SPONSOR_BRANDS.induveca },
    { type: 'ad', brand: LIDOM_SPONSOR_BRANDS.total },
    { type: 'dist', val: dims[3] },
    { type: 'ad', brand: LIDOM_SPONSOR_BRANDS.altice },
    { type: 'ad', brand: LIDOM_SPONSOR_BRANDS.gatorade },
    { type: 'dist', val: dims[4] }
  ];
  const totalUnits = slots.reduce((s, x) => s + (x.type === 'dist' ? 0.55 : 1.15), 0);

  const paint = () => {
    ctx.fillStyle = wallHex;
    ctx.fillRect(0, 0, 4096, 256);
    let curX = 0;
    for (const sl of slots) {
      const w = ((sl.type === 'dist' ? 0.55 : 1.15) / totalUnits) * 4096;
      if (sl.type === 'dist') {
        ctx.fillStyle = wallHex;
        ctx.fillRect(curX + 4, 8, w - 8, 240);
        ctx.strokeStyle = 'rgba(250,204,21,0.55)';
        ctx.lineWidth = 4;
        ctx.strokeRect(curX + 4, 8, w - 8, 240);
        ctx.save();
        ctx.translate(curX + w * 0.5, 128);
        ctx.scale(1 / 2.75, 1);
        ctx.fillStyle = '#facc15';
        ctx.font = '900 72px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(sl.val, 0, -14);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 26px sans-serif';
        ctx.fillText('PIES', 0, 52);
        ctx.restore();
      } else {
        drawSponsorPanel(ctx, curX + 4, 8, w - 8, 240, sl.brand, paint, 2.75);
      }
      curX += w;
    }
    tex.needsUpdate = true;
  };
  paint();
  return tex;
}

/* ---------------- Uniformes Oficiales LIDOM HD (Home / Away · 1024x1024) ---------------- */
export function resolveTeamUniformSpec(teamUid, isHome = true, fallbackPal = null) {
  const club = LIDOM_OFFICIAL_UNIFORMS[teamUid];
  if (club) {
    return { ...(isHome ? club.home : club.away), monogram: club.monogram, isHome };
  }
  const pri = fallbackPal?.primary ?? '#1d4ed8';
  const sec = fallbackPal?.secondary ?? '#93c5fd';
  const sh = fallbackPal?.short ?? 'LID';
  return isHome ? {
    jerseyBase: '#f8fafc', pinstripes: null, raglan: null, placket: pri, collar: pri,
    wordmark: sh, wordColor: pri, wordOutline: '#0f172a', numColor: pri, numOutline: '#0f172a',
    undersleeve: pri, pantsBase: '#f8fafc', pantsPinstripes: null, pantsPiping: pri,
    socks: pri, belt: '#0f172a', capCrown: pri, capVisor: pri, helmet: pri, monoColor: '#ffffff', monogram: sh, isHome: true
  } : {
    jerseyBase: pri, pinstripes: null, raglan: null, placket: sec, collar: '#ffffff',
    wordmark: sh, wordColor: '#ffffff', wordOutline: '#0f172a', numColor: '#ffffff', numOutline: '#0f172a',
    undersleeve: sec, pantsBase: '#cbd5e1', pantsPinstripes: null, pantsPiping: pri,
    socks: pri, belt: '#0f172a', capCrown: pri, capVisor: pri, helmet: pri, monoColor: '#ffffff', monogram: sh, isHome: false
  };
}

function getJerseyTexture(uSpec, jerseyNum = 23, surname = '') {
  const cleanName = String(surname || '').toUpperCase().slice(0, 12);
  const key = `${uSpec.jerseyBase}|${uSpec.pinstripes}|${uSpec.raglan}|${uSpec.wordmark}|${jerseyNum}|${cleanName}`;
  if (jerseyTextureCache.has(key)) return jerseyTextureCache.get(key);

  const c = globalThis.document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');

  // Base de tela deportiva con micro-tejido y sombreado anatómico suave
  ctx.fillStyle = uSpec.jerseyBase;
  ctx.fillRect(0, 0, 1024, 1024);

  // Micro-malla atlética sutil
  ctx.fillStyle = 'rgba(15,23,42,0.03)';
  for (let y = 0; y < 1024; y += 8) {
    for (let x = (y % 16 === 0 ? 0 : 4); x < 1024; x += 8) {
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // Sombreado anatómico sutil en costados, cintura y bajo cuello para dar volumen
  const torsoShade = ctx.createLinearGradient(0, 0, 1024, 0);
  torsoShade.addColorStop(0.00, 'rgba(15,23,42,0.10)');
  torsoShade.addColorStop(0.14, 'rgba(15,23,42,0.00)');
  torsoShade.addColorStop(0.36, 'rgba(15,23,42,0.00)');
  torsoShade.addColorStop(0.50, 'rgba(15,23,42,0.10)');
  torsoShade.addColorStop(0.64, 'rgba(15,23,42,0.00)');
  torsoShade.addColorStop(0.86, 'rgba(15,23,42,0.00)');
  torsoShade.addColorStop(1.00, 'rgba(15,23,42,0.10)');
  ctx.fillStyle = torsoShade;
  ctx.fillRect(0, 0, 1024, 1024);

  const waistShade = ctx.createLinearGradient(0, 740, 0, 1024);
  waistShade.addColorStop(0, 'rgba(15,23,42,0.0)');
  waistShade.addColorStop(1, 'rgba(15,23,42,0.12)');
  ctx.fillStyle = waistShade;
  ctx.fillRect(0, 740, 1024, 284);

  // Rayas clásicas (Pinstripes: Licey, Escogido, Estrellas Local)
  if (uSpec.pinstripes) {
    ctx.fillStyle = uSpec.pinstripes;
    for (let x = 8; x < 1024; x += 28) {
      ctx.globalAlpha = 0.72;
      ctx.fillRect(x, 0, 3.5, 1024);
    }
    ctx.globalAlpha = 1.0;
  }

  // Mangas Raglán / Hombros contrastantes + Puños de manga
  if (uSpec.raglan) {
    ctx.fillStyle = uSpec.raglan;
    ctx.fillRect(0, 0, 1024, 128);
    // Bloques laterales de hombro (u=0.0 / 1.0 izq y u=0.50 der)
    ctx.fillRect(0, 0, 110, 310);
    ctx.fillRect(914, 0, 110, 310);
    ctx.fillRect(402, 0, 220, 310);
  }

  // Parche lateral discreto de liga en manga/hombro
  ctx.fillStyle = uSpec.placket;
  ctx.fillRect(46, 175, 42, 42);
  ctx.fillStyle = uSpec.collar;
  ctx.fillRect(52, 181, 30, 30);

  // Cuello y vivos centrales de botonadura (frente en x = 256, espalda en x = 768)
  ctx.fillStyle = uSpec.collar;
  ctx.fillRect(0, 0, 1024, 42);
  ctx.fillStyle = 'rgba(15,23,42,0.14)';
  ctx.fillRect(0, 42, 1024, 12);
  ctx.fillStyle = uSpec.placket;
  ctx.fillRect(244, 36, 7, 988);
  ctx.fillRect(261, 36, 7, 988);
  // Doble pespunte fino junto a botonadura
  ctx.fillStyle = 'rgba(15,23,42,0.20)';
  ctx.fillRect(239, 44, 2, 960);
  ctx.fillRect(271, 44, 2, 960);
  // Botones frontales con sombra sutil
  for (let by = 90; by < 940; by += 115) {
    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    ctx.beginPath();
    ctx.arc(257, by + 2, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = uSpec.collar;
    ctx.beginPath();
    ctx.arc(256, by, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Ribete de puño inferior
  ctx.fillStyle = uSpec.placket;
  ctx.fillRect(0, 984, 1024, 24);

  // Tipografía oficial en el pecho (frente x = 256, espejado en U por el cilindro)
  ctx.save();
  ctx.translate(256, 365);
  ctx.scale(-1, 1);
  const wFont = uSpec.wordmark.length >= 8 ? 78 : 96;
  ctx.font = `900 italic ${wFont}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = uSpec.wordOutline;
  ctx.lineWidth = 13;
  ctx.strokeText(uSpec.wordmark, 0, 0);
  ctx.fillStyle = uSpec.wordColor;
  ctx.fillText(uSpec.wordmark, 0, 0);
  // Subrayado clásico estilo cola de script beisbolero
  ctx.fillStyle = uSpec.wordColor;
  ctx.fillRect(-130, 44, 260, 8);

  // Número frontal pequeño debajo a la izquierda del pecho (estilo LIDOM/MLB)
  ctx.font = '900 72px sans-serif';
  ctx.lineWidth = 8;
  ctx.strokeStyle = uSpec.numOutline;
  ctx.strokeText(String(jerseyNum), 76, 128);
  ctx.fillStyle = uSpec.numColor;
  ctx.fillText(String(jerseyNum), 76, 128);
  ctx.restore();

  // Apellido + Número grande en la espalda (x = 768)
  ctx.save();
  ctx.translate(768, 455);
  ctx.scale(-1, 1);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  if (cleanName) {
    ctx.font = '900 54px sans-serif';
    ctx.strokeStyle = uSpec.numOutline;
    ctx.lineWidth = 9;
    ctx.strokeText(cleanName, 0, -165);
    ctx.fillStyle = uSpec.numColor;
    ctx.fillText(cleanName, 0, -165);
  }
  ctx.font = '900 245px sans-serif';
  ctx.strokeStyle = uSpec.numOutline;
  ctx.lineWidth = 18;
  ctx.strokeText(String(jerseyNum), 0, 25);
  ctx.fillStyle = uSpec.numColor;
  ctx.fillText(String(jerseyNum), 0, 25);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  jerseyTextureCache.set(key, tex);
  return tex;
}

function getPantsTexture(uSpec) {
  const key = `${uSpec.pantsBase}|${uSpec.pantsPinstripes}|${uSpec.pantsPiping}`;
  if (pantsTextureCache.has(key)) return pantsTextureCache.get(key);

  const c = globalThis.document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = uSpec.pantsBase;
  ctx.fillRect(0, 0, 512, 512);

  // Micro-tejido deportivo y pliegues suaves en rodillas/muslos
  ctx.fillStyle = 'rgba(15,23,42,0.028)';
  for (let y = 0; y < 512; y += 6) {
    for (let x = (y % 12 === 0 ? 0 : 3); x < 512; x += 6) {
      ctx.fillRect(x, y, 2, 2);
    }
  }
  const foldG = ctx.createLinearGradient(0, 180, 0, 360);
  foldG.addColorStop(0, 'rgba(15,23,42,0.0)');
  foldG.addColorStop(0.5, 'rgba(15,23,42,0.07)');
  foldG.addColorStop(1, 'rgba(15,23,42,0.0)');
  ctx.fillStyle = foldG;
  ctx.fillRect(0, 180, 512, 180);

  if (uSpec.pantsPinstripes) {
    ctx.fillStyle = uSpec.pantsPinstripes;
    ctx.globalAlpha = 0.65;
    for (let x = 6; x < 512; x += 20) ctx.fillRect(x, 0, 2.5, 512);
    ctx.globalAlpha = 1.0;
  }

  // Cintura superior y presillas discretas
  ctx.fillStyle = 'rgba(15,23,42,0.12)';
  ctx.fillRect(0, 0, 512, 22);
  for (let lx = 56; lx < 512; lx += 102) {
    ctx.fillStyle = uSpec.pantsPiping;
    ctx.fillRect(lx, 2, 8, 22);
  }

  // Vivos laterales exteriores en ambos muslos/piernas (costuras laterales u=0.0/1.0 y u=0.50)
  ctx.fillStyle = uSpec.pantsPiping;
  ctx.fillRect(0, 0, 10, 512);
  ctx.fillRect(502, 0, 10, 512);
  ctx.fillRect(248, 0, 16, 512);

  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  pantsTextureCache.set(key, tex);
  return tex;
}

function getCapTexture(uSpec) {
  const key = `${uSpec.capCrown}|${uSpec.capVisor}|${uSpec.monogram}|${uSpec.monoColor}`;
  if (capTextureCache.has(key)) return capTextureCache.get(key);

  const c = globalThis.document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = uSpec.capCrown;
  ctx.fillRect(0, 0, 256, 256);
  // Visera y borde inferior
  ctx.fillStyle = uSpec.capVisor;
  ctx.fillRect(0, 185, 256, 71);
  // Monograma oficial en la frente de la corona (u=0.25 -> x=64)
  ctx.save();
  ctx.translate(64, 118);
  ctx.scale(-1, 1);
  ctx.fillStyle = uSpec.monoColor;
  ctx.font = '900 68px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(uSpec.monogram, 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  capTextureCache.set(key, tex);
  return tex;
}

function getHeadTexture(skinHex, faceVariant = 0) {
  const fv = ((faceVariant % 8) + 8) % 8;
  const key = `head_v3|${skinHex}|${fv}`;
  if (headTextureCache.has(key)) return headTextureCache.get(key);
  const c = globalThis.document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, 256, 256);

  // Sombreado anatómico suave en cuello, mandíbula, sienes y pómulos
  const jawG = ctx.createLinearGradient(0, 148, 0, 256);
  jawG.addColorStop(0, 'rgba(0,0,0,0.0)');
  jawG.addColorStop(0.38, 'rgba(20,10,4,0.14)');
  jawG.addColorStop(1, 'rgba(12,6,2,0.34)');
  ctx.fillStyle = jawG;
  ctx.fillRect(0, 148, 256, 108);

  const cheekG = ctx.createRadialGradient(66, 126, 6, 66, 126, 52);
  cheekG.addColorStop(0, 'rgba(255,220,190,0.08)');
  cheekG.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = cheekG;
  ctx.fillRect(10, 74, 112, 104);

  // Corte de cabello (4 estilos según variante)
  const hairStyle = fv % 4;
  ctx.fillStyle = fv === 6 ? '#261d17' : '#161210';
  if (hairStyle === 0) {
    // Clásico corto
    ctx.fillRect(0, 0, 256, 66);
    ctx.fillRect(122, 0, 134, 148);
    ctx.fillStyle = 'rgba(24,20,18,0.28)';
    ctx.fillRect(0, 66, 122, 7);
  } else if (hairStyle === 1) {
    // Fade alto en sienes y nuca
    ctx.fillRect(0, 0, 256, 52);
    ctx.fillRect(126, 0, 130, 118);
    const fadeG = ctx.createLinearGradient(0, 114, 0, 152);
    fadeG.addColorStop(0, 'rgba(22,18,16,0.55)');
    fadeG.addColorStop(1, 'rgba(22,18,16,0.0)');
    ctx.fillStyle = fadeG;
    ctx.fillRect(126, 114, 130, 38);
  } else if (hairStyle === 2) {
    // Más lleno / ondulado atrás
    ctx.fillRect(0, 0, 256, 72);
    ctx.fillRect(118, 0, 138, 162);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    for (let y = 18; y < 154; y += 18) ctx.fillRect(120, y, 132, 3);
  } else {
    // Rapado deportivo suave
    ctx.fillStyle = 'rgba(22,18,16,0.58)';
    ctx.fillRect(0, 0, 256, 58);
    ctx.fillRect(124, 0, 132, 136);
  }

  // Patillas sutiles
  ctx.fillStyle = 'rgba(20,16,14,0.42)';
  ctx.fillRect(104, 70, 12, 46);

  // Cejas expresivas y ojos proporcionados
  ctx.fillStyle = '#18110d';
  ctx.fillRect(40, 99, 20, 4.5);
  ctx.fillRect(72, 99, 20, 4.5);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(44, 110, 12, 6.5);
  ctx.fillRect(76, 110, 12, 6.5);
  ctx.fillStyle = '#1c1410';
  ctx.fillRect(47, 110, 6, 6.5);
  ctx.fillRect(79, 110, 6, 6.5);

  // Eye-black anti-reflejo opcional en 2 variantes
  if (fv === 2 || fv === 5) {
    ctx.fillStyle = 'rgba(12,12,14,0.72)';
    ctx.fillRect(43, 120, 14, 4);
    ctx.fillRect(75, 120, 14, 4);
  }

  // Puente nasal y sombra bajo nariz
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  ctx.fillRect(60, 108, 2, 22);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(61, 131, 11, 4.5);

  // Labios / boca
  ctx.fillStyle = 'rgba(38,16,10,0.28)';
  ctx.fillRect(54, 149, 24, 4);

  // Variación de vello facial (barba / bigote / perilla / sombra)
  const beardColor = 'rgba(18,14,12,0.82)';
  if (fv === 1 || fv === 6) {
    // Barba incipiente (stubble)
    ctx.fillStyle = 'rgba(20,16,14,0.24)';
    ctx.fillRect(36, 142, 60, 32);
  } else if (fv === 2) {
    // Perilla + bigote fino
    ctx.fillStyle = beardColor;
    ctx.fillRect(52, 140, 28, 5);
    ctx.fillRect(54, 155, 24, 18);
    ctx.fillRect(50, 145, 4, 14);
    ctx.fillRect(78, 145, 4, 14);
  } else if (fv === 3 || fv === 7) {
    // Barba corta perfilada
    ctx.fillStyle = beardColor;
    ctx.fillRect(34, 142, 64, 30);
    ctx.fillRect(32, 112, 6, 36);
    ctx.fillRect(94, 112, 6, 36);
    // Dejar boca visible
    ctx.fillStyle = 'rgba(38,16,10,0.34)';
    ctx.fillRect(54, 148, 24, 4.5);
  } else if (fv === 4) {
    // Bigote clásico
    ctx.fillStyle = beardColor;
    ctx.fillRect(48, 139, 36, 6);
  } else if (fv === 5) {
    // Candado fino en barbilla
    ctx.fillStyle = beardColor;
    ctx.fillRect(57, 155, 18, 16);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  headTextureCache.set(key, tex);
  return tex;
}

function createBaseballTexture() {
  const c = globalThis.document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(148,163,184,0.10)' : 'rgba(255,255,255,0.18)';
    ctx.fillRect((i * 73) % 256, (i * 41) % 128, 2, 2);
  }
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(64, 64, 42, -0.95, 0.95);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(192, 64, 42, Math.PI - 0.95, Math.PI + 0.95);
  ctx.stroke();

  // Puntadas rojas en V a lo largo de ambas costuras
  ctx.lineWidth = 2;
  for (let a = -0.88; a <= 0.88; a += 0.16) {
    const x1 = 64 + Math.cos(a) * 42;
    const y1 = 64 + Math.sin(a) * 42;
    ctx.beginPath();
    ctx.moveTo(x1 - 5, y1 - 3);
    ctx.lineTo(x1 + 5, y1 + 3);
    ctx.stroke();

    const a2 = Math.PI + a;
    const x2 = 192 + Math.cos(a2) * 42;
    const y2 = 64 + Math.sin(a2) * 42;
    ctx.beginPath();
    ctx.moveTo(x2 - 5, y2 + 3);
    ctx.lineTo(x2 + 5, y2 - 3);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getOnDeckMatTexture(theme) {
  const key = `ondeck_v1|${theme?.id ?? 'default'}`;
  if (pbrGroundCache.has(key)) return pbrGroundCache.get(key);
  const c = globalThis.document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  const paint = () => {
    ctx.fillStyle = '#14532d';
    ctx.fillRect(0, 0, 256, 256);
    ctx.beginPath();
    ctx.arc(128, 128, 122, 0, Math.PI * 2);
    ctx.fillStyle = '#166534';
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = theme?.accentHex ?? '#facc15';
    ctx.stroke();

    const lidomImg = getBrandImage(readTeamLogos()?.lidom_logo, paint);
    if (lidomImg) {
      drawImageContain(ctx, lidomImg, 44, 44, 168, 168, { pad: 8, pillBg: 'rgba(255,255,255,0.92)', circleClip: true });
    }
    tex.needsUpdate = true;
  };
  paint();
  pbrGroundCache.set(key, tex);
  return tex;
}

/* ---------------- Pizarra Gigante Dinámica R-H-E por Inning + Auxiliar ---------------- */
function createJumbotronTexture(flipY = true) {
  const c = globalThis.document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = flipY;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return { canvas: c, ctx: c.getContext('2d'), texture: tex };
}

function createAuxScoreboardTexture() {
  const c = globalThis.document.createElement('canvas');
  c.width = 1024;
  c.height = 320;
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return { canvas: c, ctx: c.getContext('2d'), texture: tex };
}

function paintJumbotron(jb, auxJb, sbData, theme, isHomeRunFlash = false) {
  const teamLogos = readTeamLogos();
  const repaintAll = () => paintJumbotron(jb, auxJb, sbData, theme, isHomeRunFlash);

  const awayLogoImg = sbData.awayTeamUid ? getBrandImage(teamLogos?.[sbData.awayTeamUid], repaintAll) : null;
  const homeLogoImg = sbData.homeTeamUid ? getBrandImage(teamLogos?.[sbData.homeTeamUid], repaintAll) : null;
  const lidomLogoImg = getBrandImage(teamLogos?.lidom_logo, repaintAll);
  const banImg = getBrandImage(SPONSOR_LOGO_URLS.banreservas, repaintAll);
  const presImg = getBrandImage(SPONSOR_LOGO_URLS.presidente, repaintAll);
  const claroImg = getBrandImage(SPONSOR_LOGO_URLS.claro, repaintAll);

  if (jb?.ctx) {
    const { ctx, canvas, texture } = jb;
    const W = canvas.width, H = canvas.height;
    const awayShort = (sbData.awayShort ?? 'VIS').toUpperCase().slice(0, 4);
    const homeShort = (sbData.homeShort ?? 'LOC').toUpperCase().slice(0, 4);
    const awayCol = sbData.awayColor ?? '#1d4ed8';
    const homeCol = sbData.homeColor ?? '#dc2626';
    const inn = sbData.inning ?? 1;
    const arrow = sbData.half === 'BOTTOM' ? '▼' : '▲';
    const balls = sbData.count?.balls ?? 0;
    const strikes = sbData.count?.strikes ?? 0;
    const outs = sbData.outs ?? 0;
    const live = sbData.liveStats;

    ctx.fillStyle = isHomeRunFlash ? '#2e1065' : '#030916';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = isHomeRunFlash ? '#facc15' : (theme.accentHex ?? '#38bdf8');
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, W - 10, H - 10);

    // Franja superior con logos reales Banreservas + Presidente y nombre del estadio centrado
    ctx.fillStyle = '#00244d';
    ctx.fillRect(10, 10, W - 20, 64);
    ctx.fillStyle = '#00a8ff';
    ctx.fillRect(10, 70, W - 20, 5);
    if (banImg) {
      drawImageContain(ctx, banImg, 18, 15, 196, 52, { pad: 5, pillBg: 'rgba(255,255,255,0.95)', pillRadius: 8 });
    } else {
      ctx.fillStyle = '#facc15';
      ctx.font = '900 22px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('BANRESERVAS', 24, 48);
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(theme.name.toUpperCase(), 512, 48, 560);
    if (presImg) {
      drawImageContain(ctx, presImg, 810, 15, 196, 52, { pad: 5, pillBg: 'rgba(255,255,255,0.94)', pillRadius: 8 });
    } else {
      ctx.fillStyle = '#4ade80';
      ctx.font = '900 22px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('PRESIDENTE', W - 24, 48);
    }

    if (isHomeRunFlash) {
      if (awayLogoImg) drawImageContain(ctx, awayLogoImg, 54, 156, 130, 130, { pad: 8, pillBg: '#ffffff', circleClip: true, border: awayCol });
      if (homeLogoImg) drawImageContain(ctx, homeLogoImg, W - 184, 156, 130, 130, { pad: 8, pillBg: '#ffffff', circleClip: true, border: homeCol });
      ctx.fillStyle = '#facc15';
      ctx.font = '900 108px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('¡CUADRANGULAR!', W / 2, 232, 610);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 46px sans-serif';
      ctx.fillText(`${awayShort} ${live.R.away}   ·   ${homeShort} ${live.R.home}`, W / 2, 336);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 32px sans-serif';
      const hrStat = sbData.battedEvMph ? `  ·  ${Math.round(sbData.battedEvMph)} MPH${sbData.battedDistFt ? ` / ${Math.round(sbData.battedDistFt)} FT` : ''}` : '';
      ctx.fillText(`BATEADOR: ${(sbData.batterName || '').toUpperCase()}${hrStat}`, W / 2, 424, 920);
      texture.needsUpdate = true;
    } else {
      // Tabla de Entradas 1..9 + R H E (columna de equipo compacta con logo real + sigla)
      const cols = live.inningCols;
      const teamColW = 172;
      const cellW = 60;
      const rheX = teamColW + cols.length * cellW + 12;
      const rheW = 92;

      // Encabezado de columnas
      ctx.fillStyle = '#091830';
      ctx.fillRect(16, 84, W - 32, 46);
      if (lidomLogoImg) {
        drawImageContain(ctx, lidomLogoImg, 24, 88, 42, 38, { pad: 2, pillBg: '#ffffff', pillRadius: 6 });
      }
      ctx.fillStyle = '#fde047';
      ctx.font = '900 26px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${arrow} ${inn}`, lidomLogoImg ? 78 : 28, 116);
      ctx.textAlign = 'center';
      cols.forEach((cObj, idx) => {
        const cx = teamColW + idx * cellW + cellW * 0.5;
        ctx.fillStyle = cObj.inning === inn ? '#facc15' : '#e2e8f0';
        ctx.font = '900 25px sans-serif';
        ctx.fillText(String(cObj.inning), cx, 115);
      });
      ['R', 'H', 'E'].forEach((lbl, idx) => {
        ctx.fillStyle = lbl === 'R' ? '#facc15' : '#38bdf8';
        ctx.font = '900 28px sans-serif';
        ctx.fillText(lbl, rheX + idx * rheW + rheW * 0.5, 115);
      });

      // Filas Visitante y Local (Logo en medalla circular + sigla corta)
      const rows = [
        { side: 'away', short: awayShort, col: awayCol, logo: awayLogoImg, y: 138, active: sbData.half === 'TOP' },
        { side: 'home', short: homeShort, col: homeCol, logo: homeLogoImg, y: 224, active: sbData.half === 'BOTTOM' }
      ];
      for (const r of rows) {
        ctx.fillStyle = r.active ? 'rgba(30,64,175,0.62)' : 'rgba(11,19,36,0.92)';
        ctx.fillRect(16, r.y, W - 32, 78);
        ctx.strokeStyle = 'rgba(148,163,184,0.22)';
        ctx.lineWidth = 2;
        ctx.strokeRect(16, r.y, W - 32, 78);
        ctx.fillStyle = r.col;
        ctx.fillRect(16, r.y, 12, 78);

        if (r.logo) {
          drawImageContain(ctx, r.logo, 36, r.y + 8, 62, 62, { pad: 5, pillBg: '#ffffff', circleClip: true, border: r.col });
        }
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 32px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(r.short, r.logo ? 106 : 38, r.y + 50, 62);

        // Carreras por inning
        ctx.textAlign = 'center';
        ctx.font = '900 36px monospace';
        cols.forEach((cObj, idx) => {
          const cx = teamColW + idx * cellW + cellW * 0.5;
          const isCurCell = cObj.inning === inn && r.active;
          if (isCurCell) {
            ctx.strokeStyle = '#facc15';
            ctx.lineWidth = 3;
            ctx.strokeRect(teamColW + idx * cellW + 4, r.y + 7, cellW - 8, 64);
          }
          const val = r.side === 'away' ? cObj.away : cObj.home;
          ctx.fillStyle = val === '' ? '#64748b' : (val > 0 ? '#fde047' : '#f8fafc');
          ctx.fillText(val === '' ? '·' : String(val), cx, r.y + 51);
        });

        // Totales R - H - E
        const tot = [live.R[r.side], live.H[r.side], live.E[r.side]];
        tot.forEach((tv, idx) => {
          ctx.fillStyle = idx === 0 ? 'rgba(250,204,21,0.22)' : 'rgba(56,189,248,0.14)';
          ctx.fillRect(rheX + idx * rheW + 3, r.y + 5, rheW - 6, 68);
          ctx.fillStyle = idx === 0 ? '#fde047' : '#ffffff';
          ctx.font = '900 46px sans-serif';
          ctx.fillText(String(tv), rheX + idx * rheW + rheW * 0.5, r.y + 54);
        });
      }

      // Franja inferior en vivo: Bateador al turno | Conteo B-S-O LED | Diamante | Radar MPH con Logo Claro
      ctx.fillStyle = '#07142b';
      ctx.fillRect(16, 314, W - 32, 182);
      ctx.strokeStyle = 'rgba(56,189,248,0.48)';
      ctx.lineWidth = 3;
      ctx.strokeRect(16, 314, W - 32, 182);

      // Al Bate
      ctx.fillStyle = '#38bdf8';
      ctx.font = '900 22px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('AL TURNO', 34, 348);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 38px sans-serif';
      ctx.fillText((sbData.batterName || 'BATEADOR').toUpperCase().slice(0, 17), 34, 396, 440);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '900 24px sans-serif';
      ctx.fillText(`${sbData.batterPos || 'BD'} · LANZA: ${(sbData.pitcherName || '').toUpperCase().slice(0, 15)}`, 34, 434, 440);
      if (sbData.battedEvMph) {
        const distPart = sbData.battedDistFt ? `  ·  DIST ${Math.round(sbData.battedDistFt)} FT` : '';
        ctx.fillStyle = 'rgba(250,204,21,0.18)';
        ctx.fillRect(32, 450, 420, 34);
        ctx.strokeStyle = 'rgba(250,204,21,0.55)';
        ctx.lineWidth = 2;
        ctx.strokeRect(32, 450, 420, 34);
        ctx.fillStyle = '#fde047';
        ctx.font = '900 21px sans-serif';
        ctx.fillText(`STATCAST: EV ${Math.round(sbData.battedEvMph)} MPH${distPart}`, 44, 474, 400);
      }

      // Luces LED B - S - O
      const drawDots = (label, val, max, yPos, onCol) => {
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '900 28px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(label, 494, yPos + 10);
        for (let i = 0; i < max; i++) {
          ctx.beginPath();
          ctx.arc(544 + i * 35, yPos, 13, 0, Math.PI * 2);
          ctx.fillStyle = i < val ? onCol : '#1e293b';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.45)';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
      };
      drawDots('B', balls, 3, 356, '#22c55e');
      drawDots('S', strikes, 2, 405, '#facc15');
      drawDots('O', outs, 2, 454, '#ef4444');

      // Diamante de bases en pantalla gigante
      const drawBase = (bx, by, occ) => {
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = occ ? '#facc15' : '#1e293b';
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 3;
        ctx.fillRect(-14, -14, 28, 28);
        ctx.strokeRect(-14, -14, 28, 28);
        ctx.restore();
      };
      drawBase(715, 376, Boolean(sbData.bases?.second));
      drawBase(744, 405, Boolean(sbData.bases?.first));
      drawBase(686, 405, Boolean(sbData.bases?.third));

      // Pistola de Radar MPH con Logo Claro real
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(790, 328, 204, 154);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 4;
      ctx.strokeRect(790, 328, 204, 154);
      if (claroImg) {
        drawImageContain(ctx, claroImg, 806, 334, 172, 36, { pad: 2, pillBg: 'rgba(255,255,255,0.95)', pillRadius: 6 });
      } else {
        ctx.fillStyle = '#fde047';
        ctx.font = '900 20px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('RADAR CLARO', 892, 356, 186);
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 60px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(sbData.pitchMph ? `${sbData.pitchMph}` : '--', 892, 422);
      ctx.fillStyle = '#fee2e2';
      ctx.font = '900 20px sans-serif';
      ctx.fillText(sbData.pitchMph ? `MPH · ${(sbData.pitchLabel || '').toUpperCase().slice(0, 10)}` : 'ESPERANDO ENVÍO', 892, 464, 186);

      texture.needsUpdate = true;
    }
  }

  // Pizarra Auxiliar del Jardín Derecho / Central con logos reales
  if (auxJb?.ctx) {
    const { ctx, canvas, texture } = auxJb;
    const live = sbData.liveStats;
    const awayShort = (sbData.awayShort ?? 'VIS').toUpperCase().slice(0, 4);
    const homeShort = (sbData.homeShort ?? 'LOC').toUpperCase().slice(0, 4);
    const awayCol = sbData.awayColor ?? '#1d4ed8';
    const homeCol = sbData.homeColor ?? '#dc2626';

    ctx.fillStyle = '#041022';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);

    ctx.fillStyle = '#002e5d';
    ctx.fillRect(10, 10, canvas.width - 20, 56);
    if (banImg) {
      drawImageContain(ctx, banImg, 22, 15, 196, 46, { pad: 4, pillBg: 'rgba(255,255,255,0.95)', pillRadius: 8 });
    }
    ctx.fillStyle = '#fde047';
    ctx.font = '900 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${sbData.half === 'BOTTOM' ? '▼' : '▲'} ENTRADA ${sbData.inning ?? 1}  ·  OUTS: ${sbData.outs ?? 0}`, banImg ? 610 : canvas.width / 2, 47, 740);

    const paintAuxRow = (shortTxt, side, logoImg, col, y) => {
      if (logoImg) {
        drawImageContain(ctx, logoImg, 36, y - 48, 64, 64, { pad: 5, pillBg: '#ffffff', circleClip: true, border: col });
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 46px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(shortTxt, logoImg ? 114 : 44, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#facc15';
      ctx.fillText(`C:${live.R[side]}`, 480, y);
      ctx.fillStyle = '#38bdf8';
      ctx.fillText(`H:${live.H[side]}`, 700, y);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(`E:${live.E[side]}`, 920, y);
    };
    paintAuxRow(awayShort, 'away', awayLogoImg, awayCol, 144);
    paintAuxRow(homeShort, 'home', homeLogoImg, homeCol, 228);

    ctx.fillStyle = '#22c55e';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    const mphTxt = sbData.pitchMph ? `  |  ÚLTIMO ENVÍO: ${sbData.pitchMph} MPH` : '';
    ctx.fillText(`CONTEO ${sbData.count?.balls ?? 0}-${sbData.count?.strikes ?? 0}${mphTxt}`, canvas.width / 2, 292);
    texture.needsUpdate = true;
  }
}

/* ---------------- Geometría Reglamentaria MLB/LIDOM de Respaldo (95 pies + Cutouts, 0 Z-Fighting) ---------------- */
function makeScaledShapeGeometry(shape, uvScale = 0.08) {
  const geo = new THREE.ShapeGeometry(shape, 28);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const uvs = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uvs.setXY(i, pos.getX(i) * uvScale, pos.getZ(i) * uvScale);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildFallbackOfficialGround(scene, theme, grassMat, dirtMat, clayMat) {
  const group = new THREE.Group();
  group.name = 'FallbackOfficialGround';
  // En Shape 2D antes de rotateX(-PI/2): (x, y_shape) se transforma a (x, 0, -y_shape) -> y_shape = -z_world (positivo hacia CF!)
  const s2 = Math.SQRT2;
  const L = 19.40 * s2;
  const d = 0.9144;
  const Rcut = 3.9624;
  const uCut = Math.sqrt(Rcut * Rcut - d * d);
  const uvToXY = (u, v) => [(u - v) / s2, (u + v) / s2];

  const innerPts = [];
  const pushArc = (cu, cv, a0, a1, steps = 14) => {
    for (let i = 0; i <= steps; i++) {
      const a = a0 + (a1 - a0) * (i / steps);
      innerPts.push(uvToXY(cu + Rcut * Math.cos(a), cv + Rcut * Math.sin(a)));
    }
  };
  pushArc(L, 0, Math.atan2(d, -uCut), Math.atan2(uCut, -d));
  pushArc(L, L, Math.atan2(-uCut, -d), Math.atan2(-d, -uCut));
  pushArc(0, L, Math.atan2(-d, uCut), Math.atan2(-uCut, d));
  pushArc(0, 0, Math.atan2(uCut, d), Math.atan2(d, uCut));

  const innerGrassShape = new THREE.Shape(innerPts.map(([x, y]) => new THREE.Vector2(x, y)));
  const moundHole = new THREE.Path();
  moundHole.absarc(0, 18.44, 2.7432, 0, Math.PI * 2, true);
  innerGrassShape.holes.push(moundHole);

  const innerGrassMesh = new THREE.Mesh(makeScaledShapeGeometry(innerGrassShape), grassMat);
  innerGrassMesh.position.y = 0.004;
  innerGrassMesh.receiveShadow = true;
  group.add(innerGrassMesh);

  // Arco continuo reglamentario de 95 pies (28.956 m) pasando ~11 m detrás de 1B y 3B
  const Rin = 28.956;
  const foulShift = 1.485;
  const kVal = foulShift + 18.44;
  const xEnd = 0.5 * (kVal + Math.sqrt(2 * Rin * Rin - kVal * kVal));
  const yEnd = xEnd - foulShift;
  const thMax = Math.atan2(xEnd, yEnd - 18.44);

  const skinPts = [];
  for (let i = 0; i <= 64; i++) {
    const th = -thMax + (2 * thMax) * (i / 64);
    skinPts.push(new THREE.Vector2(Math.sin(th) * Rin, 18.44 + Math.cos(th) * Rin));
  }
  const xHm = 0.5 * (foulShift + Math.sqrt(2 * Rcut * Rcut - foulShift * foulShift));
  skinPts.push(new THREE.Vector2(xHm, xHm - foulShift));
  skinPts.push(new THREE.Vector2(4.15, 0.35));
  for (let i = 0; i <= 16; i++) {
    const ba = THREE.MathUtils.degToRad(146 + (68 * i) / 16);
    skinPts.push(new THREE.Vector2(Math.sin(ba) * 7.44, Math.cos(ba) * 7.44));
  }
  skinPts.push(new THREE.Vector2(-4.15, 0.35));
  skinPts.push(new THREE.Vector2(-xHm, xHm - foulShift));

  const skinnedShape = new THREE.Shape(skinPts);
  const innerHolePath = new THREE.Path(innerPts.slice().reverse().map(([x, y]) => new THREE.Vector2(x, y)));
  skinnedShape.holes.push(innerHolePath);
  const skinnedMesh = new THREE.Mesh(makeScaledShapeGeometry(skinnedShape), dirtMat);
  skinnedMesh.position.y = 0.004;
  skinnedMesh.receiveShadow = true;
  group.add(skinnedMesh);

  // Césped exterior con agujero exacto del Skinned Infield (0 solapamiento)
  const ofR = theme?.wallRadius ?? 105;
  const outerField = new THREE.Shape();
  outerField.absarc(0, 18, ofR + 28, 0, Math.PI * 2, false);
  outerField.holes.push(new THREE.Path(skinPts.slice().reverse()));
  const mainGrass = new THREE.Mesh(makeScaledShapeGeometry(outerField), grassMat);
  mainGrass.position.y = 0.003;
  mainGrass.receiveShadow = true;
  group.add(mainGrass);

  const moundProfile = [
    new THREE.Vector2(0, 0.258),
    new THREE.Vector2(0.88, 0.256),
    new THREE.Vector2(1.78, 0.140),
    new THREE.Vector2(2.7432, 0.004)
  ];
  const mound = new THREE.Mesh(new THREE.LatheGeometry(moundProfile, 32), clayMat);
  mound.position.set(0, 0, -18.44);
  mound.receiveShadow = true;
  group.add(mound);

  scene.add(group);
  return group;
}

function makeXZStripGeometry(x1, z1, x2, z2, width, y = 0.016) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz) || 1;
  const nx = (-dz / len) * (width * 0.5);
  const nz = (dx / len) * (width * 0.5);
  const p = [
    x1 - nx, y, z1 - nz,
    x2 - nx, y, z2 - nz,
    x2 + nx, y, z2 + nz,
    x1 - nx, y, z1 - nz,
    x2 + nx, y, z2 + nz,
    x1 + nx, y, z1 + nz
  ];
  const u = [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  geo.computeVertexNormals();
  return geo;
}

function createMvpActor(assets, { primaryHex = '#1d4ed8', secondaryHex = '#93c5fd', pantsHex = '#f1f5f9', role = 'fielder' } = {}) {
  const playerGltf = assets?.playerGltf;
  const root = new THREE.Group();

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.54, 18),
    new THREE.MeshBasicMaterial({ map: getContactShadowTexture(), transparent: true, opacity: 0.62, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.018;
  root.add(shadow);

  const fabricBump = getFabricBumpTexture();
  const jerseyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, bumpMap: fabricBump, bumpScale: 0.012, roughness: 0.74, metalness: 0.02 });
  const underMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(secondaryHex), roughness: 0.56 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0xffffff, bumpMap: fabricBump, bumpScale: 0.012, roughness: 0.78, metalness: 0.01 });
  const socksMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(primaryHex), roughness: 0.68 });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.28, metalness: 0.42 });
  const cleatMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.32, metalness: 0.16 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: getHeadTexture(SKIN_TONES[0], 0), roughness: 0.54 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.44 });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: getGloveTexture(0, primaryHex),
    bumpMap: getLeatherBumpTexture(),
    bumpScale: 0.022,
    roughness: 0.78,
    metalness: 0.02,
    envMapIntensity: 0.24
  });
  const catcherGearMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    bumpMap: getCatcherPadBumpTexture(),
    bumpScale: 0.025,
    roughness: 0.60,
    metalness: 0.06,
    envMapIntensity: 0.28
  });
  const catcherMaskShellMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(primaryHex),
    roughness: 0.22,
    metalness: 0.06,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
    envMapIntensity: 0.85
  });
  const catcherMaskCageMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.32,
    metalness: 0.78
  });
  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.15,
    metalness: 0.06,
    clearcoat: 0.95,
    clearcoatRoughness: 0.09,
    envMapIntensity: 1.15
  });
  const woodBatMat = new THREE.MeshPhysicalMaterial({
    map: getWoodBatTexture(0),
    bumpMap: getWoodBatBumpTexture(),
    bumpScale: 0.016,
    roughness: 0.30,
    metalness: 0.02,
    clearcoat: 0.45,
    clearcoatRoughness: 0.18,
    envMapIntensity: 0.65
  });

  let mixer = null;
  const actions = {};
  let modelRoot = null;
  let batRMesh = null;
  let batLMesh = null;

  if (playerGltf?.scene) {
    modelRoot = SkeletonUtils.clone(playerGltf.scene);
    modelRoot.traverse(obj => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (obj.name === 'Gear_Cap') obj.visible = (role === 'pitcher' || role === 'fielder' || role === 'umpire');
        else if (obj.name === 'Gear_Helmet') obj.visible = (role === 'batter' || role === 'runner');
        else if (obj.name === 'Gear_CatcherMask') obj.visible = (role === 'catcher');
        else if (obj.name === 'Gear_ChestProtector') obj.visible = (role === 'catcher');
        else if (obj.name === 'Gear_ShinGuard_L' || obj.name === 'Gear_ShinGuard_R') obj.visible = (role === 'catcher');
        else if (obj.name === 'Gear_Glove') obj.visible = (role === 'pitcher' || role === 'fielder');
        else if (obj.name === 'Gear_Mitt') obj.visible = (role === 'catcher');
        else if (obj.name === 'Gear_Bat') { obj.visible = (role === 'batter'); batRMesh = obj; }
        else if (obj.name === 'Gear_Bat_L') { obj.visible = false; batLMesh = obj; }

        // Interceptar equipamiento del receptor ANTES del mapeo genérico (evita heredar capMat con monograma)
        if (obj.name === 'Gear_ChestProtector' || obj.name === 'Gear_ShinGuard_L' || obj.name === 'Gear_ShinGuard_R') {
          obj.material = catcherGearMat;
          return;
        }
        if (obj.name === 'Gear_CatcherMask') {
          const mapMaskMat = m => (m?.name === 'Mat_MaskCage' ? catcherMaskCageMat : catcherMaskShellMat);
          obj.material = Array.isArray(obj.material) ? obj.material.map(mapMaskMat) : mapMaskMat(obj.material);
          return;
        }
        if (obj.name === 'Gear_Glove' || obj.name === 'Gear_Mitt') {
          obj.material = gloveMat;
          return;
        }

        const mapMat = m => {
          if (!m) return jerseyMat;
          if (m.name === 'Mat_Jersey') return jerseyMat;
          if (m.name === 'Mat_Undersleeve') return underMat;
          if (m.name === 'Mat_Pants') return pantsMat;
          if (m.name === 'Mat_Socks') return socksMat;
          if (m.name === 'Mat_Belt') return beltMat;
          if (m.name === 'Mat_Cleats') return cleatMat;
          if (m.name === 'Mat_Skin') return skinMat;
          if (m.name === 'Mat_Cap') return capMat;
          if (m.name === 'Mat_Helmet') return helmetMat;
          if (m.name === 'Mat_Wood') return woodBatMat;
          if (m.name === 'Mat_Leather' || m.name === 'Mat_Mitt') return gloveMat;
          return m;
        };
        obj.material = Array.isArray(obj.material) ? obj.material.map(mapMat) : mapMat(obj.material);
      }
    });
    root.add(modelRoot);

    mixer = new THREE.AnimationMixer(modelRoot);
    const oneShotClips = new Set([
      'PitchDelivery', 'PitchStretch', 'PitchSidearm', 'PitcherPickoff', 'PitcherFrustrated',
      'BatSwing', 'BatSwing_L', 'BatSwingMiss', 'BatSwingMiss_L', 'BatSwingBroken', 'BatSwingBroken_L',
      'BatterFlinch', 'BatterFrustrated',
      'BatterCheckSwing', 'BatterCheckSwing_L', 'BatterWalk', 'BatterWalk_L', 'BatterBatFlip', 'BatterBatFlip_L',
      'CatcherFrame', 'CatcherBlock', 'CatcherPopThrow',
      'RunnerSlide', 'RunnerSlideHeadFirst',
      'FielderThrow', 'FielderBackhand', 'FielderRunThrow', 'FielderDive', 'FielderJump',
      'FielderBobble', 'FielderDrop', 'FielderScoop', 'OutfieldCatch', 'DoublePlayPivot', 'FielderTag',
      'FirstBaseStretch', 'UmpirePunchout', 'UmpireSafe', 'UmpireOut', 'HomeRunTrot', 'PitcherFistPump'
    ]);
    for (const clip of playerGltf.animations ?? []) {
      const key = clip.name;
      const act = mixer.clipAction(clip);
      if (oneShotClips.has(key)) {
        act.setLoop(THREE.LoopOnce, 1);
        act.clampWhenFinished = true;
      }
      actions[key] = act;
    }
    const startClip = role === 'catcher' ? 'CatcherSquat'
      : role === 'batter' ? 'BatStance'
      : (role === 'fielder' ? 'FielderReady' : 'Idle');
    if (actions[startClip]) actions[startClip].play();
  } else {
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.95, 6, 10), jerseyMat);
    body.position.y = 0.95;
    body.castShadow = true;
    root.add(body);
  }

  if (role === 'umpire') {
    jerseyMat.color.set('#0f172a');
    pantsMat.color.set('#334155');
    capMat.color.set('#0f172a');
    underMat.color.set('#1e293b');
  }

  return {
    root,
    modelRoot,
    role,
    batRMesh,
    batLMesh,
    mixer,
    actions,
    activeAction: null,
    jerseyMat,
    underMat,
    pantsMat,
    socksMat,
    beltMat,
    capMat,
    helmetMat,
    skinMat,
    gloveMat,
    woodBatMat,
    catcherGearMat,
    catcherMaskShellMat,
    catcherMaskCageMat,
    prevX: null,
    prevZ: null,
    lastTexKey: ''
  };
}

function setActorUniform(actor, teamUid, isHome, fallbackPalette, playerUid = '', playerSurname = '') {
  if (!actor) return;
  const uSpec = resolveTeamUniformSpec(teamUid, isHome, fallbackPalette);
  const h = hashUid(playerUid || uSpec.wordmark);
  const jerseyNum = (h % 68) + 1;
  const skinHex = SKIN_TONES[h % SKIN_TONES.length];
  const faceVariant = (h >>> 10) % 8;
  const gloveVariant = (h >>> 4) % 3;
  const batVariant = (h >>> 6) % 4;
  const surnameClean = shortSurname(playerSurname || '').replace(/…/g, '');
  const key = `${teamUid}|${isHome ? 'H' : 'A'}|${jerseyNum}|${skinHex}|${faceVariant}|${gloveVariant}|${batVariant}|${surnameClean}|${actor.role}`;
  if (actor.lastTexKey !== key) {
    actor.lastTexKey = key;
    actor.jerseyMat.color.set('#ffffff');
    actor.jerseyMat.map = getJerseyTexture(uSpec, jerseyNum, surnameClean === 'Jugador' ? '' : surnameClean);
    actor.jerseyMat.needsUpdate = true;

    actor.pantsMat.color.set('#ffffff');
    actor.pantsMat.map = getPantsTexture(uSpec);
    actor.pantsMat.needsUpdate = true;

    const capTex = getCapTexture(uSpec);
    actor.capMat.color.set('#ffffff');
    actor.capMat.map = capTex;
    actor.capMat.needsUpdate = true;

    actor.helmetMat.color.set('#ffffff');
    actor.helmetMat.map = capTex;
    actor.helmetMat.needsUpdate = true;

    actor.skinMat.map = getHeadTexture(skinHex, faceVariant);
    actor.skinMat.needsUpdate = true;

    if (actor.gloveMat) {
      const gloveAccent = uSpec.placket !== '#ffffff' ? uSpec.placket : uSpec.capCrown;
      actor.gloveMat.map = getGloveTexture(gloveVariant, gloveAccent);
      actor.gloveMat.needsUpdate = true;
    }
    if (actor.woodBatMat) {
      actor.woodBatMat.map = getWoodBatTexture(batVariant);
      actor.woodBatMat.roughness = batVariant === 1 ? 0.44 : 0.28;
      actor.woodBatMat.clearcoat = batVariant === 1 ? 0.12 : 0.46;
      actor.woodBatMat.needsUpdate = true;
    }
    if (actor.catcherGearMat) {
      actor.catcherGearMat.map = getCatcherGearTexture(uSpec);
      actor.catcherGearMat.needsUpdate = true;
    }
    if (actor.catcherMaskShellMat) {
      actor.catcherMaskShellMat.color.set(uSpec.helmet || uSpec.capCrown);
    }
    if (actor.modelRoot) {
      const { scaleXZ, scaleY } = computePlayerBuild3D(playerUid || uSpec.wordmark, actor.role);
      actor.modelRoot.scale.set(scaleXZ, scaleY, scaleXZ);
    }

    actor.socksMat.color.set(uSpec.socks);
    actor.underMat.color.set(uSpec.undersleeve);
    actor.beltMat?.color.set(uSpec.belt);
  }
}

function playClip(actor, name, { timeScale = 1, fade = 0.14, restart = false } = {}) {
  if (!actor?.mixer) return;
  const resolved = actor.actions[name] ? name : (name.endsWith('_L') && actor.actions[name.slice(0, -2)] ? name.slice(0, -2) : null);
  if (!resolved) return;
  const nextAct = actor.actions[resolved];
  nextAct.timeScale = timeScale;
  if (actor.activeAction === resolved && !restart) return;
  const prevAct = actor.activeAction ? actor.actions[actor.activeAction] : null;
  nextAct.reset().play();
  if (prevAct && prevAct !== nextAct) prevAct.crossFadeTo(nextAct, fade, true);
  actor.activeAction = resolved;
}

function createParticlePool(scene) {
  const MAX_PARTICLES = 340;
  const geo = new THREE.SphereGeometry(0.10, 8, 6);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.88 });
  const mesh = new THREE.InstancedMesh(geo, mat, MAX_PARTICLES);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  scene.add(mesh);

  const particles = Array.from({ length: MAX_PARTICLES }, () => ({
    active: false, life: 0, maxLife: 1,
    x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0,
    scale: 1, endScale: 0.05, gravity: 9.8, drag: 0.0,
    color: new THREE.Color(0xffffff)
  }));
  const dummy = new THREE.Object3D();

  const spawnBurst = (cx, cy, cz, count, {
    speed = 4, up = 4, gravity = 9.8, life = 0.7, scale = 1, endScale = 0.05, drag = 0.0, colors = [0xfacc15]
  } = {}) => {
    let spawned = 0;
    for (const p of particles) {
      if (p.active) continue;
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.28 + Math.random() * 0.72) * speed;
      p.active = true;
      p.life = 0;
      p.maxLife = life * (0.75 + Math.random() * 0.5);
      p.x = cx + (Math.random() - 0.5) * 0.35;
      p.y = cy + (Math.random() - 0.5) * 0.20;
      p.z = cz + (Math.random() - 0.5) * 0.35;
      p.vx = Math.cos(ang) * spd;
      p.vy = up * (0.45 + Math.random() * 0.75);
      p.vz = Math.sin(ang) * spd;
      p.gravity = gravity;
      p.drag = drag;
      p.scale = scale;
      p.endScale = endScale;
      p.color.setHex(colors[spawned % colors.length]);
      spawned++;
      if (spawned >= count) break;
    }
  };

  const spawnSmoke = (cx, cy, cz, count = 12, { tint = [0xcbd5e1, 0x94a3b8, 0xfef3c7], scale = 1.5, life = 1.5 } = {}) => {
    spawnBurst(cx, cy, cz, count, {
      speed: 2.0, up: 3.2, gravity: -1.3, drag: 1.4, life, scale, endScale: scale * 2.5, colors: tint
    });
  };

  const update = dt => {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = particles[i];
      if (!p.active) {
        dummy.position.set(0, -50, 0);
        dummy.scale.setScalar(0.001);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        dummy.position.set(0, -50, 0);
        dummy.scale.setScalar(0.001);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }
      if (p.drag > 0) {
        const damp = Math.max(0.5, 1 - p.drag * dt);
        p.vx *= damp;
        p.vz *= damp;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.04, p.y + p.vy * dt);
      p.z += p.vz * dt;
      const u = p.life / p.maxLife;
      const s = THREE.MathUtils.lerp(p.scale, p.endScale, u);
      dummy.position.set(p.x, p.y, p.z);
      dummy.scale.setScalar(Math.max(0.01, s));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, p.color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };

  return { spawnBurst, spawnSmoke, update };
}

function buildStadiumScene(theme, assets, lightMode, envMap) {
  const scene = new THREE.Scene();
  const isDay = lightMode === 'day';
  const skyTex = createSkyDomeTexture(lightMode);
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(520, 32, 20),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false })
  );
  skyDome.position.set(0, -20, 0);
  scene.add(skyDome);
  const baseFogDensity = isDay ? 0.00145 : 0.00165;
  scene.background = new THREE.Color(isDay ? '#8ec5eb' : '#081326');
  scene.fog = new THREE.FogExp2(isDay ? '#b8daf0' : '#0d1b34', baseFogDensity);
  if (envMap) {
    scene.environment = envMap;
    scene.environmentIntensity = isDay ? 0.42 : 0.30;
  }

  // Iluminación nítida, alto contraste y CERO destellos / sprites / conos cegadores
  const hemi = new THREE.HemisphereLight(
    isDay ? 0xdbeafe : 0x4f86d8,
    isDay ? 0x123d1c : 0x081a10,
    isDay ? 0.56 : 0.40
  );
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(isDay ? 0xfff7e2 : 0xfff2db, isDay ? 1.95 : 1.72);
  keyLight.position.set(isDay ? 42 : 36, isDay ? 78 : 60, isDay ? 22 : 26);
  keyLight.target.position.set(0, 0, -28);
  scene.add(keyLight.target);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 10;
  keyLight.shadow.camera.far = 240;
  keyLight.shadow.camera.left = -92;
  keyLight.shadow.camera.right = 92;
  keyLight.shadow.camera.top = 92;
  keyLight.shadow.camera.bottom = -92;
  keyLight.shadow.bias = -0.00045;
  keyLight.shadow.normalBias = 0.022;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(isDay ? 0xdbeafe : 0x38bdf8, isDay ? 0.34 : 0.62);
  rimLight.position.set(-44, 42, -62);
  scene.add(rimLight);

  const stadiumFill = new THREE.DirectionalLight(0xfde68a, isDay ? 0.16 : 0.28);
  stadiumFill.position.set(0, 34, -92);
  scene.add(stadiumFill);

  const grassPbr = getGrassPBRTextures(theme);
  const dirtPbr = getDirtPBRTextures(theme.dirtColor, false);
  const clayPbr = getDirtPBRTextures(theme.clayColor ?? '#86421f', true);
  const concretePbr = getConcretePBRTextures(false);
  const concreteDarkPbr = getConcretePBRTextures(true);
  const brickPbr = getBrickPBRTextures();
  const roofPbr = getRoofCorrugatedPBRTextures();
  const asphaltPbr = getAsphaltPBRTextures();
  const extTerrainPbr = getFoliageTerrainPBRTextures(false);
  const hillTerrainPbr = getFoliageTerrainPBRTextures(true);
  const stonePbr = getStonePBRTextures();
  const lightBeamTex = getLightBeamTexture();

  const grassMat = new THREE.MeshStandardMaterial({
    map: grassPbr.map,
    bumpMap: grassPbr.bumpMap,
    bumpScale: 0.028,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.22,
    side: THREE.DoubleSide
  });
  const dirtMat = new THREE.MeshStandardMaterial({
    map: dirtPbr.map,
    bumpMap: dirtPbr.bumpMap,
    bumpScale: 0.026,
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.18,
    side: THREE.DoubleSide
  });
  const clayMat = new THREE.MeshStandardMaterial({
    map: clayPbr.map,
    bumpMap: clayPbr.bumpMap,
    bumpScale: 0.022,
    roughness: 0.91,
    metalness: 0.0,
    envMapIntensity: 0.20,
    side: THREE.DoubleSide
  });

  // Terreno de respaldo por si el .glb tarda unos ms; se desactiva apenas carga la malla estanca de Blender
  const fallbackGround = buildFallbackOfficialGround(scene, theme, grassMat, dirtMat, clayMat);

  // Círculos de espera con emblema oficial LIDOM
  const onDeckMat = new THREE.MeshStandardMaterial({
    map: getOnDeckMatTexture(theme),
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.2
  });
  for (const ox of [-9.5, 9.5]) {
    const od = new THREE.Mesh(new THREE.CircleGeometry(1.22, 24), onDeckMat);
    od.rotation.x = -Math.PI / 2;
    od.position.set(ox, 0.014, 1.4);
    od.receiveShadow = true;
    scene.add(od);
  }

  // Parches sutiles de desgaste de arcilla en cajas de bateo, receptor, frente del montículo y bases
  const dirtWearMat = new THREE.MeshBasicMaterial({
    map: getDirtWearTexture(),
    transparent: true,
    opacity: 0.42,
    depthWrite: false
  });
  for (const [wx, wy, wz, wr] of [
    [-0.82, 0.014, 0.0, 0.95],
    [ 0.82, 0.014, 0.0, 0.95],
    [ 0.0,  0.014, 1.12, 0.88],
    [ 0.0,  0.260, -18.02, 0.50],
    [19.4,  0.013, -19.4, 1.35],
    [ 0.0,  0.013, -38.8, 1.35],
    [-19.4, 0.013, -19.4, 1.35]
  ]) {
    const wm = new THREE.Mesh(new THREE.CircleGeometry(wr, 20), dirtWearMat);
    wm.rotation.x = -Math.PI / 2;
    wm.position.set(wx, wy, wz);
    scene.add(wm);
  }

  const rubber = new THREE.Mesh(
    new THREE.BoxGeometry(0.61, 0.03, 0.15),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.36 })
  );
  rubber.position.set(0, 0.265, -18.44);
  scene.add(rubber);

  // Bolsa de resina blanca detrás de la goma del montículo
  const rosinBag = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.05, 0.11),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.88 })
  );
  rosinBag.position.set(0.48, 0.24, -19.22);
  rosinBag.rotation.y = 0.42;
  scene.add(rosinBag);

  // Detalle concéntrico compactado y huella de caída en el montículo de arcilla (sin brillo especular)
  const moundDetailTex = getMoundDetailTextures(theme.clayColor ?? '#86421f');
  const moundCapMat = new THREE.MeshStandardMaterial({
    map: moundDetailTex.map,
    bumpMap: moundDetailTex.bumpMap,
    bumpScale: 0.024,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.12,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  });
  const moundCapGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0.01, 0.261),
    new THREE.Vector2(0.88, 0.258),
    new THREE.Vector2(1.45, 0.197),
    new THREE.Vector2(2.15, 0.097),
    new THREE.Vector2(2.743, 0.008)
  ], 36);
  const moundCapMesh = new THREE.Mesh(moundCapGeo, moundCapMat);
  moundCapMesh.position.set(0, 0, -18.44);
  moundCapMesh.receiveShadow = true;
  scene.add(moundCapMesh);

  // Transición suave césped ↔ tierra (edging / lip) sin z-fighting
  const lipMat = new THREE.MeshBasicMaterial({
    map: getGrassDirtLipTexture(),
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  });
  const addLip = (pts, width, y = 0.009, closed = false) => {
    const geo = makeRibbonLoopGeometry(pts, width, y, closed);
    if (!geo) return;
    const m = new THREE.Mesh(geo, lipMat);
    scene.add(m);
  };
  // 1) Arco exterior de tierra del infield (95 pies)
  const infieldArcPts = [];
  for (let i = 0; i <= 52; i++) {
    const th = THREE.MathUtils.degToRad(-74 + 148 * (i / 52));
    infieldArcPts.push([Math.sin(th) * 28.956, -(18.44 + Math.cos(th) * 28.956)]);
  }
  addLip(infieldArcPts, 0.52, 0.009, false);
  // 2) Perímetro del montículo de arcilla
  const moundEdgePts = [];
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    moundEdgePts.push([Math.cos(a) * 2.74, -18.44 + Math.sin(a) * 2.74]);
  }
  addLip(moundEdgePts, 0.34, 0.0095, true);
  // 3) Círculo del plato (home plate)
  const homeEdgePts = [];
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    homeEdgePts.push([Math.cos(a) * 3.94, Math.sin(a) * 3.94]);
  }
  addLip(homeEdgePts, 0.32, 0.0095, true);
  // 4) Borde interior del warning track
  const ofLf = theme?.wallRadius ?? 107.6;
  const ofCf = theme?.wallRadiusCf ?? ofLf;
  const ofRf = theme?.wallRadiusRf ?? ofLf;
  const wtEdgePts = [];
  for (let i = 0; i <= 48; i++) {
    const t = i / 48;
    const a = THREE.MathUtils.degToRad(-45 + 90 * t);
    const rad = t <= 0.5
      ? ofLf + (ofCf - ofLf) * Math.sin(t * 2 * Math.PI * 0.5)
      : ofCf + (ofRf - ofCf) * (1 - Math.cos((t - 0.5) * 2 * Math.PI * 0.5));
    const ri = rad - 5.4;
    wtEdgePts.push([Math.sin(a) * ri, -Math.cos(a) * ri]);
  }
  addLip(wtEdgePts, 0.58, 0.009, false);

  const chalkMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.78, side: THREE.DoubleSide });
  const addChalk = (x1, z1, x2, z2, w = 0.075) => {
    const m = new THREE.Mesh(makeXZStripGeometry(x1, z1, x2, z2, w, 0.016), chalkMat);
    m.receiveShadow = true;
    scene.add(m);
  };
  const fd = theme?.foulDist ?? 76.2;
  addChalk(0.32, -0.32, fd, -fd, 0.085);
  addChalk(-0.32, -0.32, -fd, -fd, 0.085);
  // Carril de corredor hacia primera base
  addChalk(10.2, -9.3, 19.8, -18.9, 0.055);
  for (const bx of [-0.82, 0.82]) {
    const xL = bx - 0.56, xR = bx + 0.56, zF = -0.92, zB = 0.90;
    addChalk(xL, zF, xR, zF, 0.055);
    addChalk(xL, zB, xR, zB, 0.055);
    addChalk(xL, zF, xL, zB, 0.055);
    addChalk(xR, zF, xR, zB, 0.055);
  }
  addChalk(-0.55, 0.55, -0.55, 1.95, 0.05);
  addChalk(0.55, 0.55, 0.55, 1.95, 0.05);
  addChalk(-0.55, 1.95, 0.55, 1.95, 0.05);
  for (const sgn of [-1, 1]) {
    addChalk(sgn * 22.2, -17.2, sgn * 22.2, -21.2, 0.05);
    addChalk(sgn * 22.2, -17.2, sgn * 23.6, -17.2, 0.05);
    addChalk(sgn * 22.2, -21.2, sgn * 23.6, -21.2, 0.05);
  }

  const kit = assets?.kit ?? {};
  const whiteBaseMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42 });
  const plate = new THREE.Mesh(kit.HomePlate ?? new THREE.BoxGeometry(0.43, 0.03, 0.43), whiteBaseMat);
  plate.position.set(0, 0.018, 0);
  plate.receiveShadow = true;
  scene.add(plate);

  for (const [bx, bz] of [[19.4, -19.4], [0, -38.8], [-19.4, -19.4]]) {
    const bag = new THREE.Mesh(kit.BaseBag ?? new THREE.BoxGeometry(0.38, 0.075, 0.38), whiteBaseMat);
    bag.position.set(bx, 0.022, bz);
    bag.rotation.y = Math.PI / 4;
    bag.castShadow = true;
    bag.receiveShadow = true;
    scene.add(bag);
  }

  const backstopTex = createBackstopBannerTexture();
  const wallTex = createOutfieldWallBannerTexture(theme);
  const fasciaTex = createFasciaTexture(theme);
  const skylineTex = createSkylineTextures(isDay, theme.id);
  const pressBoxTex = createPressBoxGlassTextures(isDay);
  const flagWaveTex = createDominicanFlagWaveTexture();
  const dugoutAd1B = createDugoutBillboardTexture('1B');
  const dugoutAd3B = createDugoutBillboardTexture('3B');
  const crownAdTex = createScoreboardCrownTexture();
  const towerAdLTex = createTowerSponsorTexture('L');
  const towerAdRTex = createTowerSponsorTexture('R');
  const auxScoreboard = createAuxScoreboardTexture();

  let flagMesh = null;
  let flagWave = null;
  let hasBlenderField = false;
  const lightEmissiveMats = [];
  const skylineMats = [];
  const pressBoxMats = [];
  const monumentMats = [];
  const aviationBeaconMats = [];
  const lightBeams = [];
  const shadowCasterPrefixes = [
    'DugoutRoof', 'DugoutBack', 'StadiumRoofCanopy', 'LightMast_',
    'OutfieldWall', 'JumbotronFrame', 'PalmTrunk', 'PalmLeaf',
    'OuterTreeCanopy', 'MonumentoCol', 'Bullpen_'
  ];

  if (assets?.stadiumGltf?.scene) {
    const stadium = assets.stadiumGltf.scene.clone(true);
    stadium.traverse(obj => {
      if (obj.isMesh) {
        obj.receiveShadow = true;
        if (shadowCasterPrefixes.some(p => obj.name?.startsWith(p))) {
          obj.castShadow = true;
        }
        const mName = obj.material?.name ?? '';
        if (mName === 'Mat_FieldGrass') {
          obj.material = grassMat;
          hasBlenderField = true;
        } else if (mName === 'Mat_InfieldDirt') {
          obj.material = dirtMat;
          hasBlenderField = true;
        } else if (mName === 'Mat_MoundClay' || mName === 'Mat_BullpenClay') {
          obj.material = clayMat;
        } else if (mName === 'Mat_Concrete') {
          obj.material = obj.material.clone();
          obj.material.map = concretePbr.map;
          obj.material.bumpMap = concretePbr.bumpMap;
          obj.material.bumpScale = 0.032;
          obj.material.roughness = 0.88;
          obj.material.metalness = 0.02;
          obj.material.envMapIntensity = 0.22;
          obj.material.needsUpdate = true;
        } else if (mName === 'Mat_ConcreteDark') {
          obj.material = obj.material.clone();
          obj.material.map = concreteDarkPbr.map;
          obj.material.bumpMap = concreteDarkPbr.bumpMap;
          obj.material.bumpScale = 0.034;
          obj.material.roughness = 0.90;
          obj.material.metalness = 0.02;
          obj.material.envMapIntensity = 0.20;
          obj.material.needsUpdate = true;
        } else if (mName === 'Mat_BrickWall') {
          obj.material = obj.material.clone();
          obj.material.map = brickPbr.map;
          obj.material.bumpMap = brickPbr.bumpMap;
          obj.material.bumpScale = 0.048;
          obj.material.roughness = 0.88;
          obj.material.metalness = 0.02;
          obj.material.envMapIntensity = 0.18;
          obj.material.needsUpdate = true;
        } else if (mName === 'Mat_Roof') {
          obj.material = obj.material.clone();
          obj.material.map = roofPbr.map;
          obj.material.bumpMap = roofPbr.bumpMap;
          obj.material.bumpScale = 0.042;
          obj.material.roughness = 0.48;
          obj.material.metalness = 0.30;
          obj.material.envMapIntensity = 0.44;
          obj.material.needsUpdate = true;
        } else if (mName === 'Mat_BackstopWall') {
          obj.material = new THREE.MeshStandardMaterial({ map: backstopTex, roughness: 0.58, side: THREE.DoubleSide });
        } else if (mName === 'Mat_WallPad') {
          obj.material = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.66, side: THREE.DoubleSide });
        } else if (mName === 'Mat_FasciaRibbon') {
          obj.material = new THREE.MeshBasicMaterial({ map: fasciaTex, side: THREE.DoubleSide });
        } else if (mName === 'Mat_DugoutAd_1B') {
          obj.material = new THREE.MeshStandardMaterial({ map: dugoutAd1B, roughness: 0.45, side: THREE.DoubleSide });
        } else if (mName === 'Mat_DugoutAd_3B') {
          obj.material = new THREE.MeshStandardMaterial({ map: dugoutAd3B, roughness: 0.45, side: THREE.DoubleSide });
        } else if (mName === 'Mat_ScoreboardCrownAd') {
          obj.material = new THREE.MeshBasicMaterial({ map: crownAdTex, side: THREE.DoubleSide });
        } else if (mName === 'Mat_ScoreboardTowerAdL') {
          obj.material = new THREE.MeshStandardMaterial({ map: towerAdLTex, roughness: 0.42, side: THREE.DoubleSide });
        } else if (mName === 'Mat_ScoreboardTowerAdR') {
          obj.material = new THREE.MeshStandardMaterial({ map: towerAdRTex, roughness: 0.42, side: THREE.DoubleSide });
        } else if (mName === 'Mat_AuxScoreboardScreen') {
          obj.material = new THREE.MeshBasicMaterial({ map: auxScoreboard.texture, side: THREE.DoubleSide });
        } else if (mName === 'Mat_Skyline') {
          obj.material = new THREE.MeshStandardMaterial({
            map: skylineTex.map,
            emissiveMap: skylineTex.emissiveMap,
            emissive: 0xffffff,
            emissiveIntensity: isDay ? 0.0 : (theme.id === 'quisqueya' ? 0.66 : 0.46),
            roughness: 0.80,
            metalness: 0.08,
            envMapIntensity: 0.25
          });
          skylineMats.push(obj.material);
        } else if (mName === 'Mat_Glass') {
          obj.material = new THREE.MeshStandardMaterial({
            map: pressBoxTex.map,
            emissiveMap: pressBoxTex.emissiveMap,
            emissive: 0xffffff,
            emissiveIntensity: isDay ? 0.0 : 0.42,
            roughness: isDay ? 0.14 : 0.28,
            metalness: isDay ? 0.42 : 0.22,
            envMapIntensity: isDay ? 0.65 : 0.30,
            side: THREE.DoubleSide
          });
          pressBoxMats.push(obj.material);
        } else if (mName === 'Mat_AviationRed') {
          obj.material = new THREE.MeshBasicMaterial({
            color: isDay ? 0x6b1d1d : 0xd92626
          });
          aviationBeaconMats.push(obj.material);
        } else if (mName === 'Mat_FlagRD') {
          // Reemplazar cubo rígido Flag_RD por malla subdividida ondeando por vértices
          obj.updateWorldMatrix(true, false);
          const fBox = new THREE.Box3().setFromObject(obj);
          const fCenter = new THREE.Vector3();
          fBox.getCenter(fCenter);
          obj.visible = false;
          const flagGeo = new THREE.PlaneGeometry(4.4, 2.7, 20, 8);
          const flagMat = new THREE.MeshStandardMaterial({
            map: flagWaveTex,
            roughness: 0.64,
            metalness: 0.0,
            side: THREE.DoubleSide
          });
          const fWaveMesh = new THREE.Mesh(flagGeo, flagMat);
          fWaveMesh.position.copy(fCenter);
          scene.add(fWaveMesh);
          flagMesh = fWaveMesh;
          flagWave = {
            mesh: fWaveMesh,
            basePos: Float32Array.from(flagGeo.attributes.position.array),
            width: 4.4
          };
        } else if (mName === 'Mat_YellowPad') {
          obj.material = obj.material.clone();
          obj.material.color.setHex(theme.trimColor);
        } else if (mName === 'Mat_ExteriorGround') {
          obj.material = obj.material.clone();
          obj.material.map = extTerrainPbr.map;
          obj.material.bumpMap = extTerrainPbr.bumpMap;
          obj.material.bumpScale = 0.05;
          obj.material.roughness = 0.94;
          obj.material.metalness = 0.0;
          obj.material.envMapIntensity = 0.15;
          obj.material.needsUpdate = true;
        } else if (mName === 'Mat_HillGreen' || mName === 'Mat_ForestDeep') {
          obj.material = obj.material.clone();
          obj.material.map = hillTerrainPbr.map;
          obj.material.bumpMap = hillTerrainPbr.bumpMap;
          obj.material.bumpScale = 0.05;
          obj.material.roughness = 0.94;
          obj.material.metalness = 0.0;
          obj.material.envMapIntensity = 0.15;
          obj.material.needsUpdate = true;
        } else if (mName === 'Mat_Asphalt') {
          obj.material = obj.material.clone();
          obj.material.map = asphaltPbr.map;
          obj.material.bumpMap = asphaltPbr.bumpMap;
          obj.material.bumpScale = 0.035;
          obj.material.roughness = 0.93;
          obj.material.metalness = 0.0;
          obj.material.envMapIntensity = 0.16;
          obj.material.needsUpdate = true;
        } else if (mName === 'Mat_MonumentWhite') {
          obj.material = obj.material.clone();
          obj.material.map = stonePbr.map;
          obj.material.bumpMap = stonePbr.bumpMap;
          obj.material.bumpScale = 0.024;
          obj.material.roughness = 0.68;
          obj.material.metalness = 0.0;
          obj.material.envMapIntensity = 0.24;
          obj.material.emissive = new THREE.Color(0xffe0b2);
          obj.material.emissiveIntensity = isDay ? 0.0 : 0.16;
          obj.material.needsUpdate = true;
          monumentMats.push(obj.material);
        } else if (mName === 'Mat_LightEmissive') {
          // ÚNICO elemento con valor HDR > 0.94 para un brillo puntual limpio en las torres altas
          obj.material = new THREE.MeshBasicMaterial({ color: isDay ? new THREE.Color(0.9, 0.9, 0.9) : new THREE.Color(1.38, 1.32, 1.15) });
          lightEmissiveMats.push(obj.material);
        }

        // Haces atmosféricos nocturnos muy sutiles (no aditivos, cero bloom) bajo cada luminaria
        if (obj.name?.startsWith('LightHead_')) {
          obj.updateWorldMatrix(true, false);
          const box = new THREE.Box3().setFromObject(obj);
          const headCenter = new THREE.Vector3();
          box.getCenter(headCenter);
          const targetPt = new THREE.Vector3(0, 4, -34);
          const dir = new THREE.Vector3().subVectors(targetPt, headCenter).normalize();
          const beamLen = 42.0;
          const beamGeo = new THREE.CylinderGeometry(2.5, 17.5, beamLen, 14, 1, true);
          const beamMat = new THREE.MeshBasicMaterial({
            map: lightBeamTex,
            color: 0xfff3d4,
            transparent: true,
            opacity: 0.055,
            depthWrite: false,
            side: THREE.DoubleSide,
            fog: false,
            blending: THREE.NormalBlending
          });
          const beam = new THREE.Mesh(beamGeo, beamMat);
          beam.position.copy(headCenter).addScaledVector(dir, beamLen * 0.5);
          beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
          beam.visible = !isDay;
          beam.renderOrder = 2;
          scene.add(beam);
          lightBeams.push(beam);
        }
      }
    });
    scene.add(stadium);
  }

  if (hasBlenderField) {
    fallbackGround.visible = false;
  }

  const crowd3D = createAnimatedCrowd3D(scene, theme);
  const bullpenFigures = createBullpenFigures3D(scene, theme);
  const rainSystem = createRainSystem3D(scene);

  // Pantalla Gigante Principal HD (1024x512, color <= 1.0 para cero bloom borroso y lectura cristalina)
  const scoreboard = createJumbotronTexture(true);
  const sbMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(24.4, 11.2),
    new THREE.MeshBasicMaterial({ map: scoreboard.texture })
  );
  sbMesh.position.set(-27.75, 15.0, -((theme?.wallRadius ?? 107.6) + 4.15));
  sbMesh.rotation.y = Math.PI * (15 / 180);
  scene.add(sbMesh);

  const w = SZ_HALF_W, b = SZ_BOTTOM, t = SZ_TOP;
  const szGeo = new LineSegmentsGeometry();
  szGeo.setPositions([-w, b, SZ_Z, w, b, SZ_Z, w, b, SZ_Z, w, t, SZ_Z, w, t, SZ_Z, -w, t, SZ_Z, -w, t, SZ_Z, -w, b, SZ_Z]);
  const szMat = new LineMaterial({ color: 0xffffff, linewidth: 1.85, transparent: true, opacity: 0.68, resolution: new THREE.Vector2(800, 500) });
  scene.add(new LineSegments2(szGeo, szMat));

  const w1 = -w + (2 * w) / 3;
  const w2 = w - (2 * w) / 3;
  const h1 = b + (t - b) / 3;
  const h2 = t - (t - b) / 3;
  const szGridGeo = new LineSegmentsGeometry();
  szGridGeo.setPositions([w1, b, SZ_Z, w1, t, SZ_Z, w2, b, SZ_Z, w2, t, SZ_Z, -w, h1, SZ_Z, w, h1, SZ_Z, -w, h2, SZ_Z, w, h2, SZ_Z]);
  const szGridMat = new LineMaterial({ color: 0xffffff, linewidth: 1.0, transparent: true, opacity: 0.24, resolution: new THREE.Vector2(800, 500) });
  scene.add(new LineSegments2(szGridGeo, szGridMat));

  const szFill = new THREE.Mesh(
    new THREE.PlaneGeometry(SZ_HALF_W * 2, SZ_TOP - SZ_BOTTOM),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.04, side: THREE.DoubleSide, depthWrite: false })
  );
  szFill.position.set(0, SZ_CENTER_Y, SZ_Z);
  scene.add(szFill);

  const zoneDotGroup = new THREE.Group();
  const zoneDotCore = new THREE.Mesh(new THREE.CircleGeometry(0.036, 20), new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide }));
  const zoneDotRing = new THREE.Mesh(new THREE.RingGeometry(0.038, 0.054, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
  zoneDotGroup.add(zoneDotCore, zoneDotRing);
  zoneDotGroup.position.set(0, SZ_CENTER_Y, SZ_Z + 0.008);
  zoneDotGroup.visible = false;
  scene.add(zoneDotGroup);

  // Pool de marcadores fantasma numerados para pitcheos previos del turno (estilo Statcast)
  const zoneHistoryGeo = new THREE.CircleGeometry(0.032, 18);
  const zoneHistoryMarkers = Array.from({ length: 10 }, () => {
    const m = new THREE.Mesh(
      zoneHistoryGeo,
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false })
    );
    m.visible = false;
    m.position.set(0, SZ_CENTER_Y, SZ_Z + 0.005);
    scene.add(m);
    return m;
  });

  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.074, 20, 16),
    new THREE.MeshStandardMaterial({ map: createBaseballTexture(), roughness: 0.30 })
  );
  ball.castShadow = true;
  ball.visible = false;
  scene.add(ball);

  const ballShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.24, 16),
    new THREE.MeshBasicMaterial({ map: getContactShadowTexture(), transparent: true, opacity: 0.56, depthWrite: false })
  );
  ballShadow.rotation.x = -Math.PI / 2;
  ballShadow.position.y = 0.020;
  ballShadow.visible = false;
  scene.add(ballShadow);

  const trailMat = new LineMaterial({ color: 0xffffff, linewidth: 4.0, transparent: true, opacity: 0.92, resolution: new THREE.Vector2(800, 500) });
  const trailGeo = new LineGeometry();
  trailGeo.setPositions([0, 0, 0, 0, 0, 0]);
  const trailLine = new Line2(trailGeo, trailMat);
  trailLine.frustumCulled = false;
  trailLine.visible = false;
  scene.add(trailLine);

  const woodPbrMat = new THREE.MeshPhysicalMaterial({
    map: createWoodBatTexture(),
    roughness: 0.25,
    clearcoat: 0.9,
    clearcoatRoughness: 0.14
  });
  const droppedBat = new THREE.Mesh(
    kit.WoodBat ?? new THREE.CylinderGeometry(0.03, 0.015, 0.86, 12),
    woodPbrMat
  );
  droppedBat.rotation.set(Math.PI * 0.5, 0, 0.65);
  droppedBat.position.set(-0.95, 0.05, 0.45);
  droppedBat.visible = false;
  scene.add(droppedBat);

  const brokenBatBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.033, 0.018, 0.52, 12),
    woodPbrMat
  );
  brokenBatBarrel.castShadow = true;
  brokenBatBarrel.visible = false;
  scene.add(brokenBatBarrel);

  const particles = createParticlePool(scene);

  const pitcher = createMvpActor(assets, { role: 'pitcher' });
  const relieverActor = createMvpActor(assets, { role: 'pitcher' });
  relieverActor.root.visible = false;
  const catcher = createMvpActor(assets, { role: 'catcher' });
  const batter = createMvpActor(assets, { role: 'batter' });
  const umpireHome = createMvpActor(assets, { primaryHex: '#0f172a', secondaryHex: '#334155', pantsHex: '#334155', role: 'umpire' });
  const umpireBase = createMvpActor(assets, { primaryHex: '#0f172a', secondaryHex: '#334155', pantsHex: '#334155', role: 'umpire' });
  umpireHome.root.position.set(0, 0.012, 2.08);
  umpireHome.root.rotation.y = Math.PI;
  umpireBase.root.position.set(4.5, 0.012, -31.5);
  umpireBase.root.lookAt(0, 0.012, 0);
  scene.add(pitcher.root, relieverActor.root, catcher.root, batter.root, umpireHome.root, umpireBase.root);

  const defenders = new Map();
  for (const role of ['1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF']) {
    const actor = createMvpActor(assets, { role: 'fielder' });
    defenders.set(role, actor);
    scene.add(actor.root);
  }
  const runners = Array.from({ length: 4 }, () => {
    const r = createMvpActor(assets, { role: 'runner' });
    r.root.visible = false;
    scene.add(r.root);
    return r;
  });

  return {
    scene,
    stadiumId: theme.id,
    skyDome,
    lights: { hemi, keyLight, rimLight, stadiumFill },
    lightEmissiveMats,
    lightBeams,
    skylineMats,
    pressBoxMats,
    monumentMats,
    aviationBeaconMats,
    skyTex,
    skylineTex,
    pressBoxTex,
    scoreboard,
    auxScoreboard,
    flagMesh,
    flagWave,
    crowd3D,
    bullpenFigures,
    rainSystem,
    particles,
    szGeo,
    szMat,
    szGridGeo,
    szGridMat,
    trailMat,
    trailLine,
    trailGeo,
    zoneDotGroup,
    zoneDotCore,
    zoneHistoryGeo,
    zoneHistoryMarkers,
    ball,
    ballShadow,
    droppedBat,
    brokenBatBarrel,
    pitcher,
    relieverActor,
    catcher,
    batter,
    umpireHome,
    umpireBase,
    defenders,
    runners
  };
}

function pitchBreakOffset(pitchType, pitcherLeft) {
  const s = pitcherLeft ? -1 : 1;
  switch (pitchType) {
    case 'SI':
    case 'FT': return { bx: -0.16 * s, by: -0.05 };
    case 'SL': return { bx: 0.19 * s, by: -0.08 };
    case 'FC': return { bx: 0.09 * s, by: 0.03 };
    case 'CU':
    case 'KC': return { bx: 0.12 * s, by: 0.27 };
    case 'CH':
    case 'SP': return { bx: -0.14 * s, by: -0.10 };
    case 'FF':
    default:   return { bx: -0.04 * s, by: 0.11 };
  }
}

function computePitchArcPoints(uMax, { crossing, pitchType, pitcherLeft, isSidearm = false }) {
  const sideSign = pitcherLeft ? 1 : -1;
  const relX = isSidearm ? sideSign * 0.64 : sideSign * 0.36;
  const relY = isSidearm ? 1.32 : 1.84;
  const relZ = -17.2;
  const endX = crossing?.plateX ?? 0;
  const endY = crossing?.plateY ?? 0.78;
  const endZ = SZ_Z;
  const { bx, by } = pitchBreakOffset(pitchType, pitcherLeft);

  const pts = [];
  const steps = 22;
  for (let i = 0; i <= steps; i++) {
    const u = (i / steps) * Math.max(0.02, Math.min(1, uMax));
    const px = THREE.MathUtils.lerp(relX, endX, u) + Math.sin(u * Math.PI) * (isSidearm ? bx * 1.25 : bx);
    const py = THREE.MathUtils.lerp(relY, endY, u) + Math.sin(u * Math.PI) * by + (1 - u) * 0.07;
    const pz = THREE.MathUtils.lerp(relZ, endZ, u);
    pts.push(px, py, pz);
  }
  return pts;
}

export function cameraPresetConfig(preset, batHand = 'D', backstopM = 14.6) {
  if (preset === 'tv') {
    return { pos: new THREE.Vector3(-2.1, 4.4, -39.5), look: new THREE.Vector3(0.05, 1.05, 0.4), fov: 22 };
  }
  if (preset === 'zone') {
    const ox = batHand === 'Z' ? -0.14 : 0.14;
    return { pos: new THREE.Vector3(ox, 1.64, 2.35), look: new THREE.Vector3(0, 0.68, -4.5), fov: 40 };
  }
  if (preset === 'dugout') {
    return { pos: new THREE.Vector3(14.5, 2.25, -6.4), look: new THREE.Vector3(-0.2, 1.05, -7.8), fov: 50 };
  }
  if (preset === 'tactical') {
    // Mantener la cámara despejada frente/debajo del voladizo del techo según profundidad real del backstop
    const zCam = Math.min(18.5, Math.max(10.5, (backstopM ?? 14.6) - 0.8));
    return { pos: new THREE.Vector3(0, 12.2, zCam), look: new THREE.Vector3(0, 3.8, -32.0), fov: 56 };
  }
  const ox = batHand === 'Z' ? -0.38 : 0.38;
  return { pos: new THREE.Vector3(ox, 1.92, 4.05), look: new THREE.Vector3(0, 0.74, -14.0), fov: 42 };
}

function selectPlayCamera(script, frame, bw) {
  if (script?.kind === 'PITCHER_CHANGE') {
    return {
      pos: new THREE.Vector3(14.5, 2.8, -10.5),
      look: new THREE.Vector3(0, 1.25, -18.44),
      fov: 40
    };
  }
  if (script?.batted?.homeRun) {
    const side = bw.x >= 0 ? -2.4 : 2.4;
    return {
      pos: new THREE.Vector3(side, 3.1, 6.2),
      look: new THREE.Vector3(bw.x * 0.78, Math.min(20, Math.max(3.2, bw.y * 0.72)), Math.min(-18, bw.z * 0.86)),
      fov: 46
    };
  }
  if (script?.kind === 'STEAL') {
    return {
      pos: new THREE.Vector3(11.5, 4.6, -6.0),
      look: new THREE.Vector3(bw.x * 0.5, 0.85, -24.5),
      fov: 41
    };
  }
  if (script?.kind === 'WILD_PITCH') {
    return {
      pos: new THREE.Vector3(7.2, 4.4, 8.8),
      look: new THREE.Vector3(0, 0.95, -3.5),
      fov: 43
    };
  }
  if (script?.batted?.bunt) {
    return {
      pos: new THREE.Vector3(5.2, 4.2, 6.2),
      look: new THREE.Vector3(bw.x * 0.45, 0.6, -9.5),
      fov: 40
    };
  }
  if (script?.batted?.shape === 'GROUND') {
    const camX = bw.x >= 0 ? -6.2 : 6.2;
    return {
      pos: new THREE.Vector3(camX, 8.4, 11.2),
      look: new THREE.Vector3(bw.x * 0.58, 0.8, Math.min(-12, bw.z * 0.68)),
      fov: 44
    };
  }
  if (script?.batted?.shape === 'LINE') {
    const camX = bw.x >= 0 ? -11.8 : 11.8;
    return {
      pos: new THREE.Vector3(camX, 6.8, 6.6),
      look: new THREE.Vector3(bw.x * 0.68, Math.min(5, bw.y * 0.45), Math.min(-14, bw.z * 0.74)),
      fov: 45
    };
  }
  return {
    pos: new THREE.Vector3(bw.x * 0.20, 12.4, 14.2),
    look: new THREE.Vector3(bw.x * 0.62, Math.min(8.5, bw.y * 0.48), Math.min(-12, bw.z * 0.74)),
    fov: 45
  };
}

function createPostComposer(renderer, camera, w, h) {
  try {
    const depthTexture = new THREE.DepthTexture(w, h);
    depthTexture.type = THREE.UnsignedIntType;
    const rt = new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      type: THREE.HalfFloatType,
      depthBuffer: true,
      depthTexture
    });
    const composer = new EffectComposer(renderer, rt);
    composer.renderTarget2.depthTexture = null;
    composer.renderTarget2.depthBuffer = false;
    composer.readBuffer = composer.renderTarget1;
    composer.writeBuffer = composer.renderTarget2;
    const renderPass = new RenderPass(new THREE.Scene(), camera);
    const atmoPass = new ShaderPass(LIDOMAtmosphereShader);
    atmoPass.uniforms.tDepth.value = depthTexture;
    atmoPass.uniforms.cameraNear.value = camera.near;
    atmoPass.uniforms.cameraFar.value = camera.far;
    atmoPass.uniforms.resolution.value.set(w, h);

    // Calibrado exacto solicitado: threshold 0.94, strength 0.16, radius 0.24 (CERO resplandor en campo/cielo)
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.16, 0.24, 0.94);
    const smaaPass = new SMAAPass(w, h);
    const outputPass = new OutputPass();
    outputPass.needsSwap = false;

    composer.addPass(renderPass);
    composer.addPass(atmoPass);
    composer.addPass(bloomPass);
    composer.addPass(smaaPass);
    composer.addPass(outputPass);
    return { composer, renderPass, atmoPass, bloomPass, smaaPass, depthTexture, rt };
  } catch {
    return null;
  }
}

function ensureSingleton() {
  if (singleton || !isWebGLAvailable()) return singleton;
  const canvas = globalThis.document.createElement('canvas');
  canvas.className = 'qd-3d-canvas';
  canvas.id = 'live-3d-canvas';
  canvas.setAttribute('aria-label', 'Transmisión 3D del estadio LIDOM');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  let envMap = null;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
  } catch {}

  const camera = new THREE.PerspectiveCamera(42, 800 / 500, 0.2, 650);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.485;
  controls.minDistance = 1.8;
  controls.maxDistance = 135;

  const post = createPostComposer(renderer, camera, Math.round(800 * dpr), Math.round(500 * dpr));

  const telemetryBadge = globalThis.document.createElement('div');
  telemetryBadge.className = 'qd-3d-telemetry';

  const hudBadge = globalThis.document.createElement('div');
  hudBadge.className = 'qd-3d-callout';
  hudBadge.style.display = 'none';

  let userOrbiting = false;
  controls.addEventListener('start', () => { userOrbiting = true; });
  canvas.addEventListener('webglcontextlost', ev => {
    ev.preventDefault();
    if (singleton) singleton.contextLost = true;
  });

  singleton = {
    canvas,
    telemetryBadge,
    hudBadge,
    renderer,
    envMap,
    post,
    canvasW: 0,
    canvasH: 0,
    canvasDpr: 0,
    postW: 0,
    postH: 0,
    camera,
    controls,
    get userOrbiting() { return userOrbiting; },
    set userOrbiting(v) { userOrbiting = v; },
    stadiumId: null,
    lightMode: null,
    world: null,
    rafId: 0,
    contextLost: false,
    lastPresetApplied: null,
    contactFxFired: false,
    brokenBatFxFired: false,
    hrFxStage: 0,
    diveFxFired: false,
    wpFxFired: false,
    errorFxFired: false,
    slideFxFired: new Set(),
    cameraRoll: 0,
    cameraShake: 0,
    excitement: 0,
    lastRoot: null,
    lastState: null,
    lastScript: null,
    lastOptions: null
  };
  return singleton;
}

function collectProtectedResources() {
  const prot = new Set();
  if (singleton?.envMap) prot.add(singleton.envMap);
  for (const tex of [
    ...jerseyTextureCache.values(),
    ...pantsTextureCache.values(),
    ...capTextureCache.values(),
    ...headTextureCache.values(),
    ...gloveTextureCache.values(),
    ...batTextureCache.values(),
    ...catcherGearTextureCache.values(),
    ...zoneNumberTextureCache.values()
  ]) {
    if (tex) prot.add(tex);
  }
  for (const entry of pbrGroundCache.values()) {
    if (!entry) continue;
    if (entry.isTexture) prot.add(entry);
    if (entry.map) prot.add(entry.map);
    if (entry.bumpMap) prot.add(entry.bumpMap);
    if (entry.roughnessMap) prot.add(entry.roughnessMap);
  }
  const addSceneResources = sc => {
    sc?.traverse?.(obj => {
      if (obj.geometry) prot.add(obj.geometry);
      const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
      for (const m of mats) {
        if (!m) continue;
        prot.add(m);
        for (const k of ['map', 'bumpMap', 'roughnessMap', 'normalMap', 'emissiveMap', 'alphaMap']) {
          if (m[k]) prot.add(m[k]);
        }
      }
    });
  };
  addSceneResources(loadedBaseAssets?.playerGltf?.scene);
  if (loadedBaseAssets?.kit) {
    for (const g of Object.values(loadedBaseAssets.kit)) {
      if (g) prot.add(g);
    }
  }
  for (const g of stadiumGltfCache.values()) addSceneResources(g?.scene);
  return prot;
}

function disposeWorld3D(world) {
  if (!world) return;
  const prot = collectProtectedResources();
  const actors = [
    world.pitcher, world.relieverActor, world.catcher, world.batter,
    world.umpireHome, world.umpireBase,
    ...(world.defenders?.values?.() ?? []),
    ...(world.runners ?? [])
  ];
  for (const a of actors) a?.mixer?.stopAllAction?.();

  world.scene?.traverse?.(obj => {
    if (obj.geometry && !prot.has(obj.geometry)) {
      obj.geometry.dispose?.();
    }
    const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
    for (const m of mats) {
      if (!m || prot.has(m)) continue;
      for (const k of ['map', 'bumpMap', 'roughnessMap', 'normalMap', 'emissiveMap', 'alphaMap']) {
        if (m[k] && !prot.has(m[k])) m[k].dispose?.();
      }
      m.dispose?.();
    }
  });

  if (world.crowd3D) {
    world.crowd3D.torsoMesh?.geometry?.dispose?.();
    world.crowd3D.torsoMesh?.material?.dispose?.();
    world.crowd3D.headMesh?.geometry?.dispose?.();
    world.crowd3D.headMesh?.material?.dispose?.();
    world.crowd3D.capMesh?.geometry?.dispose?.();
    world.crowd3D.capMesh?.material?.dispose?.();
  }
  if (world.bullpenFigures) world.bullpenFigures.dispose?.();
  if (world.rainSystem) world.rainSystem.dispose?.();
  if (world.skyTex && !prot.has(world.skyTex)) world.skyTex.dispose?.();
  if (world.skylineTex) {
    if (world.skylineTex.map && !prot.has(world.skylineTex.map)) world.skylineTex.map.dispose?.();
    if (world.skylineTex.emissiveMap && !prot.has(world.skylineTex.emissiveMap)) world.skylineTex.emissiveMap.dispose?.();
  }
  if (world.pressBoxTex) {
    if (world.pressBoxTex.map && !prot.has(world.pressBoxTex.map)) world.pressBoxTex.map.dispose?.();
    if (world.pressBoxTex.emissiveMap && !prot.has(world.pressBoxTex.emissiveMap)) world.pressBoxTex.emissiveMap.dispose?.();
  }
  world.zoneHistoryGeo?.dispose?.();
  for (const m of world.zoneHistoryMarkers ?? []) m?.material?.dispose?.();
  if (world.scoreboard?.texture) world.scoreboard.texture.dispose?.();
  if (world.auxScoreboard?.texture) world.auxScoreboard.texture.dispose?.();
  world.szGeo?.dispose?.();
  world.szMat?.dispose?.();
  world.szGridGeo?.dispose?.();
  world.szGridMat?.dispose?.();
  world.trailGeo?.dispose?.();
  world.trailMat?.dispose?.();
}

function syncPostLightingUniforms(s, mode) {
  if (!s) return;
  const isDay = mode === 'day';
  s.renderer.toneMappingExposure = isDay ? 1.02 : 1.06;
  if (s.post) {
    s.post.atmoPass.uniforms.isDay.value = isDay ? 1.0 : 0.0;
    s.post.bloomPass.threshold = 0.94;
    s.post.bloomPass.strength = isDay ? 0.05 : 0.16;
    s.post.bloomPass.radius = 0.24;
  }
}

function applyLightingModeToWorld(s, mode) {
  if (!s?.world) return;
  const isDay = mode === 'day';
  const { world } = s;
  const newSkyTex = createSkyDomeTexture(mode);
  if (world.skyTex && world.skyTex !== newSkyTex) world.skyTex.dispose?.();
  world.skyTex = newSkyTex;
  if (world.skyDome?.material) {
    world.skyDome.material.map = newSkyTex;
    world.skyDome.material.needsUpdate = true;
  }
  if (world.scene.background?.isColor) {
    world.scene.background.set(isDay ? '#8ec5eb' : '#081326');
  } else {
    world.scene.background = new THREE.Color(isDay ? '#8ec5eb' : '#081326');
  }
  if (world.scene.fog) {
    world.scene.fog.color.set(isDay ? '#b8daf0' : '#0d1b34');
    world.scene.fog.density = isDay ? 0.00145 : 0.00165;
  }
  world.scene.environmentIntensity = isDay ? 0.42 : 0.30;

  if (world.lights) {
    const { hemi, keyLight, rimLight, stadiumFill } = world.lights;
    if (hemi) {
      hemi.color.setHex(isDay ? 0xdbeafe : 0x4f86d8);
      hemi.groundColor.setHex(isDay ? 0x123d1c : 0x081a10);
      hemi.intensity = isDay ? 0.56 : 0.40;
    }
    if (keyLight) {
      keyLight.position.set(isDay ? 42 : 36, isDay ? 78 : 60, isDay ? 22 : 26);
      keyLight.color.setHex(isDay ? 0xfff7e2 : 0xfff2db);
      keyLight.intensity = isDay ? 1.95 : 1.72;
    }
    if (rimLight) {
      rimLight.color.setHex(isDay ? 0xdbeafe : 0x38bdf8);
      rimLight.intensity = isDay ? 0.34 : 0.62;
    }
    if (stadiumFill) {
      stadiumFill.intensity = isDay ? 0.16 : 0.28;
    }
  }

  for (const mat of world.lightEmissiveMats ?? []) {
    if (isDay) mat.color.setRGB(0.9, 0.9, 0.9);
    else mat.color.setRGB(1.38, 1.32, 1.15);
  }
  for (const beam of world.lightBeams ?? []) {
    beam.visible = !isDay;
  }
  if ((world.skylineMats?.length ?? 0) > 0) {
    const newSkylineTex = createSkylineTextures(isDay, world.stadiumId ?? 'quisqueya');
    if (world.skylineTex) {
      if (world.skylineTex.map && world.skylineTex.map !== newSkylineTex.map) world.skylineTex.map.dispose?.();
      if (world.skylineTex.emissiveMap && world.skylineTex.emissiveMap !== newSkylineTex.emissiveMap) world.skylineTex.emissiveMap.dispose?.();
    }
    world.skylineTex = newSkylineTex;
    for (const mat of world.skylineMats) {
      mat.map = newSkylineTex.map;
      mat.emissiveMap = newSkylineTex.emissiveMap;
      mat.emissiveIntensity = isDay ? 0.0 : (world.stadiumId === 'quisqueya' ? 0.66 : 0.46);
      mat.needsUpdate = true;
    }
  }
  if ((world.pressBoxMats?.length ?? 0) > 0) {
    const newPbTex = createPressBoxGlassTextures(isDay);
    if (world.pressBoxTex) {
      if (world.pressBoxTex.map && world.pressBoxTex.map !== newPbTex.map) world.pressBoxTex.map.dispose?.();
      if (world.pressBoxTex.emissiveMap && world.pressBoxTex.emissiveMap !== newPbTex.emissiveMap) world.pressBoxTex.emissiveMap.dispose?.();
    }
    world.pressBoxTex = newPbTex;
    for (const mat of world.pressBoxMats) {
      mat.map = newPbTex.map;
      mat.emissiveMap = newPbTex.emissiveMap;
      mat.emissiveIntensity = isDay ? 0.0 : 0.42;
      mat.roughness = isDay ? 0.14 : 0.28;
      mat.metalness = isDay ? 0.42 : 0.22;
      mat.needsUpdate = true;
    }
  }
  for (const mat of world.monumentMats ?? []) {
    mat.emissiveIntensity = isDay ? 0.0 : 0.16;
  }
  for (const mat of world.aviationBeaconMats ?? []) {
    mat.color.setHex(isDay ? 0x6b1d1d : 0xd92626);
  }

  syncPostLightingUniforms(s, mode);
  s.lightMode = mode;
}

function syncLive3DSize(s, mount) {
  if (!s || !s.world) return true;
  const rectW = mount?.clientWidth || 0;
  const rectH = mount?.clientHeight || 0;
  if (rectW < 10 && s.canvasW > 0) return false;
  const w = rectW >= 10 ? Math.max(320, Math.round(rectW)) : 760;
  const h = (rectW >= 10 && rectH > 120) ? Math.round(rectH) : Math.max(240, Math.round(w * (10 / 16)));
  const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
  if (s.canvasW !== w || s.canvasH !== h || s.canvasDpr !== dpr) {
    s.canvasW = w;
    s.canvasH = h;
    s.canvasDpr = dpr;
    s.renderer.setPixelRatio(dpr);
    s.renderer.setSize(w, h, false);
    s.camera.aspect = w / h;
    s.camera.updateProjectionMatrix();
    s.world.szMat.resolution.set(w, h);
    s.world.szGridMat?.resolution.set(w, h);
    s.world.trailMat.resolution.set(w, h);
  }
  const pw = Math.max(1, Math.floor(w * dpr));
  const ph = Math.max(1, Math.floor(h * dpr));
  if (s.post && (s.postW !== pw || s.postH !== ph)) {
    s.postW = pw;
    s.postH = ph;
    s.post.composer.setPixelRatio(dpr);
    s.post.composer.setSize(w, h);
    s.post.composer.renderTarget2.depthTexture = null;
    s.post.composer.renderTarget2.depthBuffer = false;
    s.post.composer.readBuffer = s.post.composer.renderTarget1;
    s.post.composer.writeBuffer = s.post.composer.renderTarget2;
    s.post.atmoPass.uniforms.tDepth.value = s.post.composer.renderTarget1.depthTexture;
    s.post.atmoPass.uniforms.resolution.value.set(pw, ph);
    s.post.bloomPass.setSize(pw, ph);
    s.post.smaaPass.setSize(pw, ph);
  }
  return true;
}

export function setLive3DCameraPreset(preset = 'home') {
  currentCameraPreset = CAMERA_PRESETS_3D.includes(preset) ? preset : 'home';
  if (singleton) {
    singleton.userOrbiting = false;
    singleton.lastPresetApplied = null;
  }
}

export function setLive3DLightingMode(mode = 'night') {
  currentLightMode = mode === 'day' ? 'day' : 'night';
  if (singleton?.world) {
    applyLightingModeToWorld(singleton, currentLightMode);
  }
}

export function cancelLiveField3D() {
  if (singleton?.rafId && typeof globalThis.cancelAnimationFrame === 'function') {
    globalThis.cancelAnimationFrame(singleton.rafId);
    singleton.rafId = 0;
  }
}

export function detachLiveField3DCanvas() {
  for (const el of [singleton?.canvas, singleton?.telemetryBadge, singleton?.hudBadge]) {
    if (el?.parentNode) el.parentNode.removeChild(el);
  }
}

function updateLocomotion(actor, tx, ty, tz, dt, idleLookX, idleLookZ, idleClip = 'FielderReady', slideClip = null) {
  if (actor.prevX === null || actor.prevZ === null || dt <= 0.0001) {
    actor.prevX = tx;
    actor.prevZ = tz;
    actor.root.position.set(tx, ty, tz);
    playClip(actor, idleClip);
    actor.root.lookAt(idleLookX, ty, idleLookZ);
    return 0;
  }
  const vx = (tx - actor.prevX) / dt;
  const vz = (tz - actor.prevZ) / dt;
  const speed = Math.hypot(vx, vz);
  actor.prevX = tx;
  actor.prevZ = tz;
  actor.root.position.set(tx, ty, tz);

  if (slideClip) {
    if (speed > 0.18) actor.root.rotation.y = Math.atan2(vx, vz);
    playClip(actor, slideClip, { timeScale: 1.25 });
  } else if (speed > 0.35) {
    actor.root.rotation.y = Math.atan2(vx, vz);
    playClip(actor, 'Run', { timeScale: THREE.MathUtils.clamp(speed / 4.8, 0.78, 1.70) });
  } else {
    playClip(actor, idleClip);
    actor.root.lookAt(idleLookX, ty, idleLookZ);
  }
  return vx;
}

function applyFrameToWorld(s, frame, settled, pitchInfo, rawT, dt, isPlaying, script, timeSec) {
  const { world } = s;
  const defPal = settled?.fieldingTeam?.palette;
  const batPal = settled?.battingTeam?.palette;
  const defTeamUid = settled?.fieldingTeam?.teamUid ?? '';
  const batTeamUid = settled?.battingTeam?.teamUid ?? '';
  const awayIsBat = settled?.half === 'TOP';
  const defIsHome = awayIsBat;
  const batIsHome = !awayIsBat;

  const pDef = settled?.defenders?.find(d => d.role === 'P');
  const cDef = settled?.defenders?.find(d => d.role === 'C');
  const pitcherUid = pDef?.playerUid ?? 'P';
  const catcherUid = cDef?.playerUid ?? 'C';
  const batterUid = settled?.batter?.playerUid ?? 'BAT';

  setActorUniform(world.pitcher, defTeamUid, defIsHome, defPal, pitcherUid, pDef?.surname ?? pDef?.name);
  setActorUniform(world.catcher, defTeamUid, defIsHome, defPal, catcherUid, cDef?.surname ?? cDef?.name);
  setActorUniform(world.batter, batTeamUid, batIsHome, batPal, batterUid, settled?.batter?.surname ?? settled?.batter?.name);

  if (world.crowd3D) {
    const homePal = awayIsBat ? defPal : batPal;
    const awayPal = awayIsBat ? batPal : defPal;
    world.crowd3D.updateColors(homePal, awayPal, settled?.attendancePct ?? 72);

    let targetExcite = 0.04;
    if (isPlaying) {
      if (script?.batted?.homeRun || script?.isWalkOff) targetExcite = 1.0;
      else if (script?.batted?.isHit || script?.kind === 'STEAL') targetExcite = 0.65;
      else if (script?.kind === 'STRIKEOUT') targetExcite = 0.55;
    }
    if ((settled?.runners?.length ?? 0) >= 2 && (settled?.outs ?? 0) === 2) {
      targetExcite = Math.max(targetExcite, 0.35);
    }
    s.excitement = THREE.MathUtils.lerp(s.excitement, targetExcite, Math.min(1, dt * 4.5));
    world.crowd3D.updateAnim(timeSec, s.excitement);
  }

  // Cielo 3D vivo: desplazamiento lentísimo de nubes en día (imperceptible pero vivo)
  if (world.skyDome) {
    world.skyDome.rotation.y = (timeSec * (s.lightMode === 'day' ? 0.0045 : 0.0004)) % (Math.PI * 2);
  }

  // Bandera dominicana animada por vértices (ondeo suave progresivo desde el asta)
  if (world.flagWave) {
    const pos = world.flagWave.mesh.geometry.attributes.position;
    const base = world.flagWave.basePos;
    const hw = world.flagWave.width * 0.5;
    for (let i = 0; i < pos.count; i++) {
      const i3 = i * 3;
      const bx = base[i3];
      const by = base[i3 + 1];
      const u = THREE.MathUtils.clamp((bx + hw) / world.flagWave.width, 0, 1);
      const wave = Math.sin(u * 4.8 - timeSec * 4.2 + by * 0.7) * 0.24 * u;
      const ripple = Math.sin(u * 9.5 - timeSec * 6.5) * 0.05 * u * u;
      pos.setZ(i, wave + ripple);
      pos.setY(i, by + Math.sin(u * 3.6 - timeSec * 3.0) * 0.055 * u);
    }
    pos.needsUpdate = true;
    world.flagWave.mesh.geometry.computeVertexNormals();
  } else if (world.flagMesh) {
    world.flagMesh.rotation.y = Math.sin(timeSec * 3.4) * 0.14;
  }

  // Parpadeo discreto de balizas rojas de aviación de noche (siempre bajo el umbral de bloom)
  if ((world.aviationBeaconMats?.length ?? 0) > 0 && s.lightMode !== 'day') {
    const blink = Math.sin(timeSec * 2.4) > 0.2 ? 0xd92626 : 0x5c1111;
    for (const mat of world.aviationBeaconMats) mat.color.setHex(blink);
  }

  // Bullpens vivos con los uniformes reales de local/visitante
  if (world.bullpenFigures) {
    const homeUid = awayIsBat ? defTeamUid : batTeamUid;
    const awayUid = awayIsBat ? batTeamUid : defTeamUid;
    const homePal = awayIsBat ? defPal : batPal;
    const awayPal = awayIsBat ? batPal : defPal;
    world.bullpenFigures.updateColors(
      resolveTeamUniformSpec(homeUid, true, homePal),
      resolveTeamUniformSpec(awayUid, false, awayPal)
    );
    const warming = Boolean((settled?.bullpenMounds ?? []).some(m => m.pitcher) || (settled?.opponentBullpenMounds ?? []).some(m => m.pitcher));
    world.bullpenFigures.updateAnim(timeSec, warming);
  }

  // Efecto climático de lluvia 3D ligero y ambiente nublado
  if (world.rainSystem) {
    const raining = Boolean(s.rainActive);
    world.rainSystem.update(dt, raining);
    if (world.scene?.fog) {
      const targetDensity = raining ? 0.0034 : (s.lightMode === 'day' ? 0.00145 : 0.00165);
      world.scene.fog.density = THREE.MathUtils.lerp(world.scene.fog.density, targetDensity, Math.min(1, dt * 3.0));
    }
    if (world.lights?.keyLight) {
      const baseKey = s.lightMode === 'day' ? 1.95 : 1.72;
      const targetKey = raining ? baseKey * 0.72 : baseKey;
      world.lights.keyLight.intensity = THREE.MathUtils.lerp(world.lights.keyLight.intensity, targetKey, Math.min(1, dt * 3.0));
    }
  }

  const pEv = pitchInfo?.latest;
  const pType = pEv?.pitch?.pitchType ?? 'FF';
  const pLeft = pEv?.pitch?.pitcherHand === 'Z';
  const hasRunners = (settled?.runners?.length ?? 0) > 0;
  const pitchClipName = selectPitchClip3D({ hasRunners, pitcherUid, pitchType: pType });
  const isSidearm = pitchClipName === 'PitchSidearm';
  const pitchEnd = frame.pitchEnd ?? 0.45;

  // 1. Lanzador
  if (isPlaying && script?.kind === 'PITCHER_CHANGE' && (frame.transitionActors?.length ?? 0) > 0) {
    const outAct = frame.transitionActors.find(a => !a.active);
    const inAct = frame.transitionActors.find(a => a.active);
    if (outAct) {
      const op = radarToWorld3D(outAct.x, outAct.y, 0);
      world.pitcher.root.visible = true;
      updateLocomotion(world.pitcher, op.x, 0.015, op.z, dt, op.x, op.z, 'Idle');
    } else {
      world.pitcher.root.visible = false;
    }
    if (inAct) {
      setActorUniform(world.relieverActor, defTeamUid, defIsHome, defPal, script.pitcherTransition?.incoming?.playerUid ?? pitcherUid, inAct.surname);
      const ip = radarToWorld3D(inAct.x, inAct.y, 0);
      world.relieverActor.root.visible = true;
      updateLocomotion(world.relieverActor, ip.x, 0.025, ip.z, dt, 0, 0, 'Idle');
      world.relieverActor.mixer?.update(dt);
    }
  } else {
    world.relieverActor.root.visible = false;
    world.pitcher.root.visible = true;
    world.pitcher.root.position.set(0, 0.255, -18.44);
    world.pitcher.root.rotation.y = 0;
    const isClutchK = Boolean(isPlaying && script?.kind === 'STRIKEOUT' && rawT >= pitchEnd + 0.06 && (hasRunners || script?.halfChanged || (settled?.outs ?? 0) >= 2));
    const isHrAllowed = Boolean(isPlaying && script?.batted?.homeRun && rawT >= (script?.phases?.flightEnd ?? 0.6));
    if (isPlaying && frame.phase === 'pitch' && !script?.pitch?.skipPitch) {
      playClip(world.pitcher, pitchClipName, { timeScale: pitchClipName === 'PitchStretch' ? 1.25 : 1.15 });
    } else if (isClutchK) {
      playClip(world.pitcher, 'PitcherFistPump', { timeScale: 1.15 });
    } else if (isHrAllowed) {
      playClip(world.pitcher, 'PitcherFrustrated', { timeScale: 1.0 });
    } else if (!isPlaying) {
      playClip(world.pitcher, hasRunners ? 'PitchStretch' : 'Idle', { timeScale: hasRunners ? 0.0 : 1.0 });
    }
  }
  world.pitcher.mixer?.update(dt);

  // 2. Receptor + Umpire (con profundidad real del backstop en WILD_PITCH / PASSED_BALL)
  if (isPlaying && script?.kind === 'WILD_PITCH') {
    const bsDepth = s.currentBackstopM ?? 14.6;
    const chaseZ = Math.min(bsDepth - 1.2, Math.max(4.5, bsDepth * 0.72));
    if (rawT < 0.30) {
      world.catcher.root.position.set(0, 0.012, 1.08);
      world.catcher.root.rotation.y = Math.PI;
      playClip(world.catcher, 'CatcherBlock', { timeScale: 1.25 });
    } else {
      const wpRun = rawT < 0.65;
      const cz = THREE.MathUtils.lerp(1.08, chaseZ, Math.min(1, (rawT - 0.25) / 0.35));
      world.catcher.root.position.set(0.35, 0.012, cz);
      world.catcher.root.rotation.y = wpRun ? 0 : Math.PI;
      playClip(world.catcher, wpRun ? 'Run' : 'FielderThrow', { timeScale: 1.35 });
    }
    if (rawT >= 0.45 && !s.wpFxFired) {
      s.wpFxFired = true;
      world.particles.spawnSmoke(0.2, 0.20, Math.min(bsDepth - 0.8, chaseZ + 0.4), 10, { tint: [0xa46438, 0xc88a5b], scale: 0.9, life: 0.9 });
    }
  } else if (isPlaying && script?.kind === 'STEAL' && rawT >= 0.24 && rawT <= 0.68) {
    world.catcher.root.position.set(0, 0.012, 0.84);
    world.catcher.root.rotation.y = Math.PI;
    playClip(world.catcher, 'CatcherPopThrow', { timeScale: 1.38 });
  } else if (isPlaying && ['PITCH', 'STRIKEOUT', 'WALK'].includes(script?.kind) && rawT >= pitchEnd - 0.06 && rawT <= pitchEnd + 0.22) {
    world.catcher.root.position.set(0, 0.012, 1.08);
    world.catcher.root.rotation.y = Math.PI;
    playClip(world.catcher, 'CatcherFrame', { timeScale: 1.15 });
  } else {
    world.catcher.root.position.set(0, 0.012, 1.08);
    world.catcher.root.rotation.y = Math.PI;
    playClip(world.catcher, 'CatcherSquat');
  }
  world.catcher.root.visible = !(currentCameraPreset === 'zone' && !(isPlaying && script?.kind === 'WILD_PITCH'));
  world.catcher.mixer?.update(dt);

  world.umpireHome.root.visible = ['tv', 'tactical', 'dugout'].includes(currentCameraPreset);
  if (isPlaying && script?.kind === 'STRIKEOUT' && rawT >= pitchEnd) {
    playClip(world.umpireHome, 'UmpirePunchout', { timeScale: 1.25 });
  } else {
    playClip(world.umpireHome, 'Idle');
  }
  world.umpireHome.mixer?.update(dt);
  if (isPlaying && script?.kind === 'STEAL' && rawT >= 0.78) {
    const isCS = Boolean(script?.callout?.text?.includes('OUT'));
    playClip(world.umpireBase, isCS ? 'UmpireOut' : 'UmpireSafe', { timeScale: 1.2 });
  } else if (isPlaying && script?.batted?.isError && rawT >= (script?.phases?.flightEnd ?? 0.55) + 0.16) {
    playClip(world.umpireBase, 'UmpireSafe', { timeScale: 1.15 });
  } else if (isPlaying && (script?.throws?.some(t => t.isOutThrow) ?? false) && rawT >= 0.80) {
    playClip(world.umpireBase, 'UmpireOut', { timeScale: 1.2 });
  } else {
    playClip(world.umpireBase, 'Idle');
  }
  world.umpireBase.mixer?.update(dt);

  // 3. Bateador + Swings + Bate Roto + Pirotecnia de HR
  const isHrAdmire = Boolean(isPlaying && script?.batted?.homeRun && rawT >= pitchEnd && rawT < pitchEnd + 0.13);
  const batterRunning = Boolean(frame.hasBatted && rawT >= (script?.batted?.homeRun ? pitchEnd + 0.13 : pitchEnd));
  const batHand = frame.batter?.battingHand ?? settled?.batter?.battingHand ?? 'D';
  const isLeft = batHand === 'Z';
  world.batter.root.visible = !batterRunning;
  world.droppedBat.visible = batterRunning;

  const swingVar = selectSwingVariant3D({ script, pitchInfo, isLeft });
  const exitVel = pitchInfo?.lastBatted?.contact?.exitVelocityMph ?? 90;

  if (isPlaying && frame.hasBatted && rawT >= pitchEnd - 0.03 && !s.contactFxFired) {
    s.contactFxFired = true;
    const isRocket = exitVel >= 98 || script?.batted?.homeRun;
    world.particles.spawnBurst(0, 0.84, SZ_Z, isRocket ? 24 : 14, {
      speed: isRocket ? 7.2 : 4.8,
      up: isRocket ? 4.2 : 3.0,
      gravity: 10,
      life: 0.45,
      scale: isRocket ? 1.0 : 0.75,
      colors: isRocket ? [0xfef08a, 0xffffff, 0xf97316, 0x38bdf8] : [0xfef08a, 0xffffff]
    });
    if (isRocket) {
      s.cameraShake = Math.min(0.24, (exitVel - 92) * 0.014);
    }
    if (swingVar.brokenBat && !s.brokenBatFxFired) {
      s.brokenBatFxFired = true;
      world.particles.spawnBurst(0, 0.86, SZ_Z - 0.2, 14, {
        speed: 4.8, up: 3.8, gravity: 11, life: 0.65, scale: 0.7, colors: [0xd69e5c, 0xfef3c7, 0x92400e]
      });
    }
  }

  if (isPlaying && swingVar.brokenBat && rawT >= pitchEnd && rawT <= 0.92) {
    const bu = (rawT - pitchEnd) / Math.max(0.1, 0.92 - pitchEnd);
    const sideDir = isLeft ? -1 : 1;
    world.brokenBatBarrel.visible = true;
    world.brokenBatBarrel.position.set(
      sideDir * bu * 5.2,
      Math.max(0.06, 0.95 + Math.sin(bu * Math.PI) * 2.4 - bu * 0.9),
      -bu * 9.5
    );
    world.brokenBatBarrel.rotation.set(bu * 14.0, bu * 6.0, bu * 11.0);
  } else {
    world.brokenBatBarrel.visible = false;
  }

  if (isPlaying && script?.batted?.homeRun) {
    const cfZ = -(s.currentWallCf ?? 105) - 3;
    // Pulsación breve de celebración en los focos de las torres de iluminación
    if (s.lightMode !== 'day' && (world.lightEmissiveMats?.length ?? 0) > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 16.0);
      for (const mat of world.lightEmissiveMats) {
        mat.color.setRGB(
          THREE.MathUtils.lerp(1.38, 1.85, pulse),
          THREE.MathUtils.lerp(1.32, 1.72, pulse),
          THREE.MathUtils.lerp(1.15, 1.38, pulse)
        );
      }
    }
    if (rawT >= 0.40 && s.hrFxStage < 1) {
      s.hrFxStage = 1;
      world.particles.spawnBurst(-20, 22, cfZ, 38, { speed: 14, up: 9, gravity: 5.2, life: 1.35, scale: 1.8, colors: [0xfacc15, 0x38bdf8, 0xef4444, 0xffffff] });
      world.particles.spawnSmoke(-20, 12, cfZ, 12);
    }
    if (rawT >= 0.50 && s.hrFxStage < 2) {
      s.hrFxStage = 2;
      world.particles.spawnBurst(0, 28, cfZ - 2, 46, { speed: 15, up: 11, gravity: 5.0, life: 1.45, scale: 2.0, colors: [0xfef08a, 0x22c55e, 0xf97316, 0xffffff] });
      world.particles.spawnSmoke(0, 14, cfZ - 2, 14);
    }
    if (rawT >= 0.60 && s.hrFxStage < 3) {
      s.hrFxStage = 3;
      world.particles.spawnBurst(20, 24, cfZ, 38, { speed: 14, up: 9, gravity: 5.2, life: 1.35, scale: 1.8, colors: [0xfacc15, 0xa855f7, 0x38bdf8, 0xffffff] });
      world.particles.spawnSmoke(20, 12, cfZ, 12);
    }
    if (rawT >= 0.72 && s.hrFxStage < 4) {
      s.hrFxStage = 4;
      world.particles.spawnBurst(0, 32, cfZ - 4, 42, { speed: 16, up: 10, gravity: 4.8, life: 1.5, scale: 1.6, colors: [0xffffff, 0xfacc15, 0x38bdf8] });
      world.particles.spawnSmoke(-10, 16, cfZ - 2, 10);
      world.particles.spawnSmoke(10, 16, cfZ - 2, 10);
    }
  } else if (s.lightMode !== 'day' && (world.lightEmissiveMats?.length ?? 0) > 0) {
    // Restaurar luminarias de torre a su intensidad HDR calibrada normal
    for (const mat of world.lightEmissiveMats) {
      if (Math.abs(mat.color.r - 1.38) > 0.01) {
        mat.color.setRGB(1.38, 1.32, 1.15);
      }
    }
  }

  if (!batterRunning) {
    const batX = isLeft ? 0.80 : -0.80;
    world.batter.root.position.set(batX, 0.012, -0.10);
    world.batter.root.rotation.y = isLeft ? -Math.PI * 0.5 : Math.PI * 0.5;
    world.batter.root.scale.set(1, 1, 1);
    if (world.batter.batRMesh) world.batter.batRMesh.visible = !isLeft;
    if (world.batter.batLMesh) world.batter.batLMesh.visible = isLeft;

    const isCheckSwing = Boolean(isPlaying && script?.kind === 'PITCH' && pEv?.outcome === 'BALL' && rawT >= pitchEnd - 0.14 && rawT <= pitchEnd + 0.18 && (pEv?.pitch?.actualZone === 'EDGE_ZONE'));
    if (isHrAdmire) {
      playClip(world.batter, exitVel >= 100 ? (isLeft ? 'BatterBatFlip_L' : 'BatterBatFlip') : 'HomeRunTrot', { timeScale: 1.15 });
    } else if (isPlaying && script?.kind === 'WALK' && rawT >= pitchEnd + 0.04) {
      playClip(world.batter, isLeft ? 'BatterWalk_L' : 'BatterWalk', { timeScale: 1.08 });
    } else if (isPlaying && script?.kind === 'STRIKEOUT' && rawT >= pitchEnd + 0.14) {
      playClip(world.batter, 'BatterFrustrated', { timeScale: 1.1 });
    } else if (isPlaying && swingVar.clip === 'BatterFlinch' && rawT >= pitchEnd - 0.16) {
      playClip(world.batter, 'BatterFlinch', { timeScale: 1.2 });
    } else if (isCheckSwing) {
      playClip(world.batter, isLeft ? 'BatterCheckSwing_L' : 'BatterCheckSwing', { timeScale: 1.2 });
    } else if (isPlaying && swingVar.clip.startsWith('BatterBunt') && rawT >= pitchEnd - 0.28) {
      playClip(world.batter, swingVar.clip, { timeScale: 1.1 });
    } else if (isPlaying && swingVar.isSwing && rawT >= pitchEnd - 0.14) {
      playClip(world.batter, swingVar.clip, { timeScale: 1.42 });
    } else {
      playClip(world.batter, isLeft ? 'BatStance_L' : 'BatStance', { timeScale: 1.0 });
    }
    world.batter.mixer?.update(dt);
  }

  // 4. Defensores
  const isThrowActive = Boolean(isPlaying && frame.ball?.visible && frame.ball.mode === 'throw');
  const flightEnd = script?.phases?.flightEnd ?? 0.65;
  const ballW = frame.ball?.visible ? radarToWorld3D(frame.ball.x, frame.ball.y, frame.ball.z ?? 6) : null;
  const throwToFirst = Boolean(isThrowActive && ballW && Math.hypot(ballW.x - 19.4, ballW.z + 19.4) < 12.0);

  for (const def of frame.defenders ?? []) {
    if (def.role === 'P' || def.role === 'C') continue;
    const actor = world.defenders.get(def.role);
    if (!actor) continue;
    setActorUniform(actor, defTeamUid, defIsHome, defPal, def.playerUid ?? def.role, def.surname ?? def.name);
    const rx = def.x ?? def.homePos?.x;
    const ry = def.y ?? def.homePos?.y;
    if (!Number.isFinite(rx) || !Number.isFinite(ry)) continue;
    const p = radarToWorld3D(rx, ry, 0);
    const moveDx = actor.prevX !== null && dt > 0.0001 ? (p.x - actor.prevX) / dt : 0;

    const specialClip = isPlaying ? selectFielderClip3D({
      role: def.role,
      active: Boolean(def.active),
      script,
      worldZ: p.z,
      rawT,
      flightEnd,
      isThrowActive,
      throwToFirst,
      moveDx
    }) : null;

    if (specialClip) {
      playClip(actor, specialClip, { timeScale: 1.28 });
      actor.prevX = p.x;
      actor.prevZ = p.z;
      actor.root.position.set(p.x, 0.012, p.z);
      if (ballW && (isThrowActive || specialClip === 'FirstBaseStretch')) {
        actor.root.lookAt(ballW.x, 0.012, ballW.z);
      } else {
        actor.root.lookAt(0, 0.012, 0);
      }
      if (specialClip === 'FielderDive' && !s.diveFxFired) {
        s.diveFxFired = true;
        world.particles.spawnBurst(p.x, 0.16, p.z, 16, { speed: 4.0, up: 2.2, gravity: 8, life: 0.65, scale: 1.1, colors: [0x22c55e, 0xa46438] });
      }
      if ((specialClip === 'FielderBobble' || specialClip === 'FielderDrop') && !s.errorFxFired) {
        s.errorFxFired = true;
        world.particles.spawnBurst(p.x, 0.65, p.z, 14, { speed: 3.4, up: 2.8, gravity: 9, life: 0.55, scale: 0.85, colors: [0xfb923c, 0xfef3c7, 0xa46438] });
        world.particles.spawnSmoke(p.x, 0.18, p.z, 7, { tint: [0xc88a5b, 0xfb923c], scale: 0.75, life: 0.8 });
      }
    } else {
      updateLocomotion(actor, p.x, 0.012, p.z, dt, 0, 0, 'FielderReady', null);
    }
    actor.mixer?.update(dt);
  }

  // Dust / spark burst at missed base for THROWING_ERROR
  if (isPlaying && script?.batted?.isError && script?.batted?.errorType === 'THROWING_ERROR' && !s.errorFxFired) {
    const wt = script?.throws?.find(th => th.isWildThrow);
    if (wt && rawT >= wt.endT - 0.06) {
      s.errorFxFired = true;
      const wp = radarToWorld3D(wt.to.x, wt.to.y, 0);
      world.particles.spawnBurst(wp.x, 0.45, wp.z, 16, { speed: 4.2, up: 2.6, gravity: 9, life: 0.60, scale: 0.9, colors: [0xfb923c, 0xfef08a, 0xa46438] });
      world.particles.spawnSmoke(wp.x, 0.16, wp.z, 8, { tint: [0xc88a5b, 0xfb923c], scale: 0.85, life: 0.9 });
    }
  }

  // 5. Corredores
  const activeRunners = frame.runners ?? [];
  world.runners.forEach((actor, idx) => {
    const r = activeRunners[idx];
    if (!r || (r.isBatter && !batterRunning && frame.phase === 'pitch')) {
      actor.root.visible = false;
      actor.prevX = null;
      actor.prevZ = null;
      return;
    }
    const baseFallback = BASE_POINTS[r.base];
    const rx = r.x ?? baseFallback?.x;
    const ry = r.y ?? baseFallback?.y;
    if (!Number.isFinite(rx) || !Number.isFinite(ry)) {
      actor.root.visible = false;
      return;
    }
    actor.root.visible = true;
    setActorUniform(actor, batTeamUid, batIsHome, batPal, r.playerUid ?? `R${idx}`, r.surname ?? r.name);
    const p = radarToWorld3D(rx, ry, 0);
    const multiBase = (r.path?.length ?? 0) >= 3 || script?.kind === 'STEAL' || script?.kind === 'WILD_PITCH';
    const isSliding = Boolean(isPlaying && multiBase && !r.scored && rawT > 0.76 && rawT < 0.96);
    const chosenSlide = isSliding ? selectSlideClip3D({ speed: r.speed ?? 55, kind: script?.kind, idx }) : null;

    if (isSliding && !s.slideFxFired.has(idx)) {
      s.slideFxFired.add(idx);
      world.particles.spawnBurst(p.x, 0.12, p.z, 14, { speed: 3.8, up: 2.0, gravity: 7, life: 0.65, scale: 1.0, colors: [0xa46438, 0xc88a5b, 0x8d522a] });
      world.particles.spawnSmoke(p.x, 0.20, p.z, 8, { tint: [0xc88a5b, 0xa46438, 0xd6b494], scale: 0.9, life: 1.0 });
    }
    updateLocomotion(actor, p.x, 0.012, p.z, dt, 0, -18.44, !isPlaying ? 'RunnerLeadOff' : 'Idle', chosenSlide);
    actor.mixer?.update(dt);
  });

  // 6. Pelota, Spin, Estelas y Zona
  const b = frame.ball;
  const crossing = pitchInfo?.crossing;
  const pitchVel = pEv?.pitch?.velocityMph ?? 92;
  const isHeater = pitchVel >= 95.5 && ['FF', 'SI', 'FT', 'FC'].includes(pType);
  const isBreaker = ['SL', 'CU', 'KC'].includes(pType);
  const pitchTrailColor = isHeater ? 0xffb03b : isBreaker ? 0x7dd3fc : 0xfde8ea;

  const updateBallShadow = (lx, ly, lz) => {
    const hNorm = THREE.MathUtils.clamp((ly - 0.09) / 22.0, 0, 1);
    world.ballShadow.position.set(lx, 0.020, lz);
    world.ballShadow.scale.setScalar(THREE.MathUtils.lerp(0.66, 2.35, Math.sqrt(hNorm)));
    if (world.ballShadow.material) {
      world.ballShadow.material.opacity = THREE.MathUtils.lerp(0.64, 0.10, Math.pow(hNorm, 0.72));
    }
    world.ballShadow.visible = true;
  };

  if (b?.visible && b.mode === 'pitch') {
    const pitchU = Math.min(1, rawT / Math.max(0.01, pitchEnd));
    const flightU = THREE.MathUtils.clamp((pitchU - 0.34) / 0.66, 0, 1);
    if (flightU > 0) {
      const pts = computePitchArcPoints(flightU, { crossing, pitchType: pType, pitcherLeft: pLeft, isSidearm });
      world.trailGeo.setPositions(pts);
      world.trailMat.color.setHex(pitchTrailColor);
      world.trailMat.linewidth = isHeater ? 4.8 : 3.6;
      world.trailLine.visible = true;
      const lx = pts[pts.length - 3], ly = pts[pts.length - 2], lz = pts[pts.length - 1];
      world.ball.visible = true;
      world.ball.position.set(lx, ly, lz);
      const spinRpm = isBreaker ? 28 : 22;
      world.ball.rotation.x += dt * spinRpm * (isBreaker ? 1 : -1);
      world.ball.rotation.z += dt * (isBreaker ? 18 : 4);
      updateBallShadow(lx, ly, lz);
    } else {
      world.ball.visible = false;
      world.ballShadow.visible = false;
      world.trailLine.visible = false;
    }
    world.zoneDotGroup.visible = flightU >= 0.96 && Boolean(crossing);
  } else if (b?.visible) {
    const bp = radarToWorld3D(b.x, b.y, b.z ?? 6);
    world.ball.visible = true;
    const ballY = Math.max(0.09, bp.y);
    world.ball.position.set(bp.x, ballY, bp.z);
    world.ball.rotation.x -= dt * 24;
    world.ball.rotation.y += dt * 9;
    updateBallShadow(bp.x, ballY, bp.z);

    const trail = b.trail ?? [];
    if (trail.length > 1) {
      const tPts = [];
      for (const pt of trail) {
        const tp = radarToWorld3D(pt.x, pt.y, pt.z ?? 6);
        tPts.push(tp.x, Math.max(0.09, tp.y), tp.z);
      }
      world.trailGeo.setPositions(tPts);
      const isPowerHit = Boolean(script?.batted?.homeRun || exitVel >= 100);
      const isErrorBall = Boolean(b.isWildThrow || b.mode === 'bobble');
      world.trailMat.color.setHex(isErrorBall ? 0xfb923c : (b.mode === 'throw' ? (b.isRelay ? 0x38bdf8 : 0xe2e8f0) : (isPowerHit ? 0xff9e2c : 0xfacc15)));
      world.trailMat.linewidth = (isPowerHit || isErrorBall) ? 5.0 : 3.8;
      world.trailLine.visible = true;
    } else {
      world.trailLine.visible = false;
    }
  } else {
    world.ball.visible = false;
    world.ballShadow.visible = false;
    if (crossing && pEv) {
      const pts = computePitchArcPoints(1, { crossing, pitchType: pType, pitcherLeft: pLeft, isSidearm });
      world.trailGeo.setPositions(pts);
      world.trailMat.color.setHex(pitchTrailColor);
      world.trailMat.linewidth = 3.6;
      world.trailLine.visible = true;
      world.zoneDotGroup.visible = true;
    } else {
      world.trailLine.visible = false;
      world.zoneDotGroup.visible = false;
    }
  }

  if (crossing && pEv) {
    const isBall = pEv.outcome === 'BALL' || pEv.outcome === 'HBP';
    const isContact = pEv.outcome === 'FAIR_CONTACT';
    world.zoneDotCore.material.color.set(isContact ? 0x38bdf8 : isBall ? 0x22c55e : 0xef4444);
    world.zoneDotGroup.position.set(crossing.plateX, crossing.plateY, SZ_Z + 0.008);
  }

  // Marcadores fantasma numerados de lanzamientos previos del mismo turno dentro de la zona 3×3
  const historyPool = world.zoneHistoryMarkers ?? [];
  const prevPitches = (pitchInfo?.pitches?.length ?? 0) > 1
    ? pitchInfo.pitches.slice(0, -1).slice(-historyPool.length)
    : [];
  const baseIdx = Math.max(0, (pitchInfo?.pitches?.length ?? 0) - 1 - prevPitches.length);
  for (let i = 0; i < historyPool.length; i++) {
    const marker = historyPool[i];
    const pPrev = prevPitches[i];
    if (!pPrev?.pitch) {
      marker.visible = false;
      continue;
    }
    const cross = computePitchCrossing3D(pPrev.pitch);
    const tone = pPrev.outcome === 'FAIR_CONTACT'
      ? 'contact'
      : (pPrev.outcome === 'BALL' || pPrev.outcome === 'HBP') ? 'ball' : 'strike';
    const numTex = getZonePitchMarkerTexture(baseIdx + i + 1, tone);
    if (marker.material.map !== numTex) {
      marker.material.map = numTex;
      marker.material.needsUpdate = true;
    }
    marker.position.set(cross.plateX, cross.plateY, SZ_Z + 0.005);
    marker.visible = true;
  }

  world.particles.update(dt);

  const calloutText = typeof frame.effects?.callout === 'string'
    ? frame.effects.callout
    : (frame.effects?.callout?.text ?? '');
  if (calloutText) {
    s.hudBadge.textContent = calloutText;
    s.hudBadge.style.display = 'inline-flex';
  } else {
    s.hudBadge.style.display = 'none';
  }
}

export function computeLive3DDurationMs(script, speed = 'normal', { isReplay = false } = {}) {
  if (!script) return 0;
  const effectiveSpeed = (isReplay && speed === 'instant') ? 'normal' : speed;
  if (effectiveSpeed === 'instant') return 0;
  const scale = RADAR_SPEEDS[effectiveSpeed]?.scale ?? 1;
  const rawBaseMs = script?.baseDurationMs ?? 0;
  const isPitchAnim = ['PITCH', 'STRIKEOUT', 'FOUL'].includes(script.kind);
  return Math.max(isPitchAnim ? 1150 * scale : rawBaseMs * scale, 220);
}

export function replayLastLiveField3D(rootOverride = null, stateOverride = null) {
  const s = singleton;
  const root = rootOverride ?? s?.lastRoot;
  const state = stateOverride ?? s?.lastState;
  const script = s?.lastScript ?? state?.lastAnimation ?? null;
  if (!root || !state || !script) return false;
  state.pendingAnimation = script;
  return mountLiveField3D(root, state, {
    ...(s?.lastOptions ?? {}),
    cameraPreset: currentCameraPreset,
    lightMode: currentLightMode,
    speed: state?.speed ?? s?.lastOptions?.speed ?? 'normal',
    isReplay: true
  });
}

export function mountLiveField3D(root, state, { cameraPreset = 'home', lightMode = 'night', speed = 'normal', isReplay = false } = {}) {
  const mount = root?.querySelector?.('#live-3d-mount');
  if (!mount) return false;
  const s = ensureSingleton();
  if (!s || s.contextLost) return false;

  if (currentCameraPreset !== cameraPreset) setLive3DCameraPreset(cameraPreset);
  if (currentLightMode !== (lightMode === 'day' ? 'day' : 'night')) setLive3DLightingMode(lightMode);

  const match = state?.session?.state ?? state?.currentWatchedMatch?.snapshot?.state ?? null;
  if (!match) return false;

  const stadiumId = stadiumForGame(state?.fixture)?.id ?? state?.fixture?.stadiumId ?? 'quisqueya';
  const theme = STADIUM_THEMES_3D[stadiumId] ?? STADIUM_THEMES_3D.quisqueya;
  s.currentWallCf = theme.wallRadiusCf ?? theme.wallRadius;
  s.currentBackstopM = theme.backstopM ?? 14.6;

  const cachedStadium = stadiumGltfCache.get(theme.id) ?? null;
  const curAssets = loadedBaseAssets ? { ...loadedBaseAssets, stadiumGltf: cachedStadium } : null;

  if (s.stadiumId !== theme.id || !s.world || (curAssets?.stadiumGltf && !s.world.assetsApplied)) {
    disposeWorld3D(s.world);
    s.world = buildStadiumScene(theme, curAssets, currentLightMode, s.envMap);
    s.world.assetsApplied = Boolean(curAssets?.playerGltf && curAssets?.stadiumGltf);
    s.stadiumId = theme.id;
    s.lightMode = currentLightMode;
  } else if (s.lightMode !== currentLightMode) {
    applyLightingModeToWorld(s, currentLightMode);
  }

  loadAll3DAssets(theme.id).then(assets => {
    if (assets?.stadiumGltf && singleton?.world && singleton.stadiumId === theme.id && !singleton.world.assetsApplied) {
      disposeWorld3D(singleton.world);
      singleton.world = buildStadiumScene(theme, assets, currentLightMode, singleton.envMap);
      singleton.world.assetsApplied = Boolean(assets?.playerGltf && assets?.stadiumGltf);
      singleton.lightMode = currentLightMode;
      syncLive3DSize(singleton, mount);
      if (singleton.lastSbPayload) {
        paintJumbotron(singleton.world.scoreboard, singleton.world.auxScoreboard, singleton.lastSbPayload, theme, false);
      }
    }
  });

  if (s.canvas.parentNode !== mount) {
    mount.innerHTML = '';
    mount.appendChild(s.canvas);
    mount.appendChild(s.telemetryBadge);
    mount.appendChild(s.hudBadge);
  }

  syncLive3DSize(s, mount);
  syncPostLightingUniforms(s, currentLightMode);

  const radarCanvas = root.querySelector?.('#live-radar-canvas');
  let settled = null;
  try { settled = radarCanvas?.dataset?.radar ? JSON.parse(radarCanvas.dataset.radar) : null; } catch {}
  if (!settled) settled = buildSettledRadarState(match, uid => uid, { stadiumId: theme.id });

  const pitchInfo = extractLatestPitch3D(match);
  const script = state?.pendingAnimation ?? null;
  if (state?.pendingAnimation) {
    s.lastScript = state.pendingAnimation;
    state.lastAnimation = state.pendingAnimation;
    state.pendingAnimation = null;
  } else if (!s.lastScript && state?.lastAnimation) {
    s.lastScript = state.lastAnimation;
  }
  s.lastRoot = root;
  s.lastState = state;
  s.lastOptions = {
    cameraPreset,
    lightMode,
    speed: isReplay ? (state?.speed ?? s.lastOptions?.speed ?? speed) : speed
  };

  const latestP = pitchInfo.latest;
  const lastBatted = pitchInfo.lastBatted;
  const liveStats = computeLiveScoreboardStats(match);
  const batSide = match.half === 'BOTTOM' ? 'home' : 'away';
  const curSlot = match.battingOrderIndex?.[batSide] ?? 0;
  const curLineupBatter = match.teams?.[batSide]?.lineup?.[curSlot];
  const curPitcherDef = settled?.defenders?.find(d => d.role === 'P');

  const sbPayload = {
    awayTeamUid: match.teams?.away?.teamUid ?? state?.fixture?.awayTeamUid ?? (settled?.half === 'TOP' ? settled?.battingTeam?.teamUid : settled?.fieldingTeam?.teamUid) ?? '',
    homeTeamUid: match.teams?.home?.teamUid ?? state?.fixture?.homeTeamUid ?? (settled?.half === 'BOTTOM' ? settled?.battingTeam?.teamUid : settled?.fieldingTeam?.teamUid) ?? '',
    awayShort: match.teams?.away?.short ?? (settled?.half === 'TOP' ? settled?.battingTeam?.palette?.short : settled?.fieldingTeam?.palette?.short) ?? 'VIS',
    homeShort: match.teams?.home?.short ?? (settled?.half === 'BOTTOM' ? settled?.battingTeam?.palette?.short : settled?.fieldingTeam?.palette?.short) ?? 'LOC',
    awayName: match.teams?.away?.name ?? 'Visitante',
    homeName: match.teams?.home?.name ?? 'Local',
    awayColor: (settled?.half === 'TOP' ? settled?.battingTeam?.palette?.primary : settled?.fieldingTeam?.palette?.primary) ?? '#1d4ed8',
    homeColor: (settled?.half === 'BOTTOM' ? settled?.battingTeam?.palette?.primary : settled?.fieldingTeam?.palette?.primary) ?? '#dc2626',
    inning: match.inning,
    half: match.half,
    count: match.count,
    outs: match.outs,
    bases: match.bases,
    batterName: settled?.batter?.name ?? curLineupBatter?.name ?? 'Bateador',
    batterPos: curLineupBatter?.position ?? 'BD',
    pitcherName: curPitcherDef?.surname ?? curPitcherDef?.name ?? 'Lanzador',
    pitchMph: latestP?.pitch?.velocityMph ? Number(latestP.pitch.velocityMph).toFixed(1) : '',
    pitchLabel: latestP ? (pitchNames?.[latestP.pitch?.pitchType] ?? latestP.pitch?.pitchType ?? '') : '',
    battedEvMph: (script?.batted || lastBatted?.contact) ? (lastBatted?.contact?.exitVelocityMph ?? null) : null,
    battedDistFt: (script?.batted || lastBatted?.contact) ? (lastBatted?.contact?.estimatedDistanceFt ?? null) : null,
    liveStats
  };
  s.rainActive = detectRainWeather3D(match, state);
  s.lastSbPayload = sbPayload;
  paintJumbotron(s.world.scoreboard, s.world.auxScoreboard, sbPayload, theme, Boolean(script?.batted?.homeRun));

  const exitVelMph = lastBatted?.contact?.exitVelocityMph ?? 90;
  if (script?.batted && lastBatted?.contact) {
    const evMph = lastBatted.contact.exitVelocityMph ? `${Math.round(lastBatted.contact.exitVelocityMph)} mph` : '';
    const distFt = lastBatted.contact.estimatedDistanceFt ? `${Math.round(lastBatted.contact.estimatedDistanceFt)} ft` : '';
    s.telemetryBadge.innerHTML = `<strong>Batazo ${evMph}${distFt ? ` · ${distFt}` : ''}</strong><small>${theme.name} · Copa Banreservas</small>`;
  } else if (latestP) {
    const pName = pitchNames?.[latestP.pitch?.pitchType] ?? latestP.pitch?.pitchType ?? 'Pitcheo';
    const mph = latestP.pitch?.velocityMph ? `${latestP.pitch.velocityMph} mph` : '';
    const resMap = { BALL: 'Bola', CALLED_STRIKE: 'Strike cantado', SWINGING_STRIKE: 'Strike abanicado', FOUL: 'Foul', FAIR_CONTACT: 'En juego', HBP: 'Golpeado' };
    s.telemetryBadge.innerHTML = `<strong>${pName} ${mph} · ${resMap[latestP.outcome] ?? latestP.outcome}</strong><small>${theme.name} · Copa Banreservas</small>`;
  } else {
    s.telemetryBadge.innerHTML = `<strong>${theme.name}</strong><small>${theme.city ?? 'LIDOM'} · Copa Banreservas</small>`;
  }

  const duration = computeLive3DDurationMs(script, speed, { isReplay });

  if (script) {
    s.userOrbiting = false;
    s.contactFxFired = false;
    s.brokenBatFxFired = false;
    s.hrFxStage = 0;
    s.diveFxFired = false;
    s.wpFxFired = false;
    s.errorFxFired = false;
    s.slideFxFired.clear();
  }

  const batHand = settled?.batter?.battingHand ?? 'D';
  const presetCfg = cameraPresetConfig(currentCameraPreset, batHand, s.currentBackstopM);
  if (!s.userOrbiting && s.lastPresetApplied !== currentCameraPreset) {
    s.camera.position.copy(presetCfg.pos);
    s.camera.up.set(0, 1, 0);
    s.camera.fov = presetCfg.fov;
    s.camera.updateProjectionMatrix();
    s.controls.target.copy(presetCfg.look);
    s.controls.update();
    s.lastPresetApplied = currentCameraPreset;
  }

  cancelLiveField3D();
  const startTime = globalThis.performance?.now?.() ?? Date.now();
  let lastTickTime = startTime;

  const tick = now => {
    syncLive3DSize(s, mount);
    const curNow = now ?? Date.now();
    const dt = Math.min(0.05, Math.max(0.001, (curNow - lastTickTime) / 1000));
    lastTickTime = curNow;
    const timeSec = curNow * 0.001;

    const elapsed = Math.max(0, curNow - startTime);
    const rawT = duration > 0 ? Math.min(1, elapsed / duration) : 1;
    const isPlaying = Boolean(script && duration > 0 && rawT < 1);

    const activeSettled = (script && !isPlaying) ? (script.settledAfter ?? settled) : settled;
    const frame = isPlaying
      ? {
          ...evaluateRadarFrame(script, rawT),
          pitchEnd: script.phases?.pitchEnd ?? 0.56,
          hasBatted: Boolean(script.batted),
          batter: script.batter
        }
      : {
          phase: 'idle',
          pitchEnd: 0.56,
          hasBatted: false,
          ball: { visible: false },
          defenders: activeSettled.defenders ?? [],
          runners: activeSettled.runners ?? [],
          batter: activeSettled.batter,
          effects: null
        };

    applyFrameToWorld(s, frame, activeSettled, pitchInfo, rawT, dt, isPlaying, script, timeSec);

    if (!s.userOrbiting) {
      const followPlay = isPlaying && (
        script?.kind === 'PITCHER_CHANGE' ||
        (((script?.batted && frame.phase !== 'pitch') || script?.kind === 'STEAL' || script?.kind === 'WILD_PITCH') && frame.ball?.visible && frame.ball.mode !== 'pitch')
      );
      if (followPlay) {
        const bw = frame.ball?.visible ? radarToWorld3D(frame.ball.x, frame.ball.y, frame.ball.z ?? 6) : { x: 0, y: 1, z: -18 };
        const dirCam = selectPlayCamera(script, frame, bw);
        s.camera.position.lerp(dirCam.pos, 0.11);
        s.controls.target.lerp(dirCam.look, 0.13);

        const evFactor = script?.batted ? THREE.MathUtils.clamp((exitVelMph - 88) / 26, 0, 1) : 0;
        const targetRoll = THREE.MathUtils.clamp((bw.x / 55) * 0.055 * evFactor, -0.055, 0.055);
        s.cameraRoll = THREE.MathUtils.lerp(s.cameraRoll, targetRoll, 0.12);

        if (Math.abs(s.camera.fov - dirCam.fov) > 0.3) {
          s.camera.fov = THREE.MathUtils.lerp(s.camera.fov, dirCam.fov, 0.12);
          s.camera.updateProjectionMatrix();
        }
      } else {
        s.cameraRoll = THREE.MathUtils.lerp(s.cameraRoll, 0, 0.18);
        const cfg = cameraPresetConfig(currentCameraPreset, batHand, s.currentBackstopM);
        if (s.lastPresetApplied !== currentCameraPreset) {
          s.camera.position.copy(cfg.pos);
          s.controls.target.copy(cfg.look);
          s.camera.fov = cfg.fov;
          s.camera.updateProjectionMatrix();
          s.lastPresetApplied = currentCameraPreset;
        } else {
          s.camera.position.lerp(cfg.pos, 0.18);
          s.controls.target.lerp(cfg.look, 0.18);
        }
      }

      if (s.cameraShake > 0.002) {
        s.camera.position.x += Math.sin(timeSec * 58) * s.cameraShake;
        s.camera.position.y += Math.cos(timeSec * 64) * s.cameraShake * 0.7;
        s.cameraShake *= Math.max(0, 1 - dt * 8.5);
      } else {
        s.cameraShake = 0;
      }
      s.camera.up.set(Math.sin(s.cameraRoll), Math.cos(s.cameraRoll), 0);
    } else {
      s.camera.up.set(0, 1, 0);
    }

    s.controls.update();

    if (s.post) {
      try {
        s.post.composer.readBuffer = s.post.composer.renderTarget1;
        s.post.composer.writeBuffer = s.post.composer.renderTarget2;
        s.post.atmoPass.uniforms.tDepth.value = s.post.composer.renderTarget1.depthTexture;
        s.post.renderPass.scene = s.world.scene;
        s.post.composer.render();
      } catch {
        s.post = null;
        s.renderer.render(s.world.scene, s.camera);
      }
    } else {
      s.renderer.render(s.world.scene, s.camera);
    }

    if (mount.isConnected) {
      s.rafId = globalThis.requestAnimationFrame(tick);
    } else {
      s.rafId = 0;
    }
  };

  if ((mount?.clientWidth || 0) >= 10) {
    tick(startTime);
  } else {
    s.rafId = globalThis.requestAnimationFrame(tick);
  }
  return true;
}
