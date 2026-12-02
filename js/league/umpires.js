const freezeUmpire = item => Object.freeze({
  ...item,
  ...(item.zoneBias ? { zoneBias: Object.freeze({ ...item.zoneBias }) } : {})
});

export const LIDOM_HOME_UMPIRES = Object.freeze([
  {
    id: 'ump_josmar_soto',
    name: 'Josmar Soto',
    role: 'HOME',
    tendencyId: 'STRICT_SQUARE',
    tendencyLabel: 'Zona Estricta / Cuadrada',
    tendencySummary: 'Exige precisión en las esquinas; ligera ventaja al bateador disciplinado.',
    zoneBias: { baseZoneShift: -0.024, edgeZoneShift: -0.018, borderlineErrorRate: 0.14 }
  },
  {
    id: 'ump_felix_neon',
    name: 'Felix Neon',
    role: 'HOME',
    tendencyId: 'OUTSIDE_GENEROUS',
    tendencyLabel: 'Generoso en Esquina Exterior',
    tendencySummary: 'Premia pitcheos pegados a la raya de afuera contra bateadores opuestos.',
    zoneBias: { baseZoneShift: 0.008, edgeZoneShift: 0.016, oppositeHandShift: 0.022, borderlineErrorRate: 0.22 }
  },
  {
    id: 'ump_yunior_torres',
    name: 'Yunior Torres',
    role: 'HOME',
    tendencyId: 'LOW_ZONE',
    tendencyLabel: 'Zona Baja',
    tendencySummary: 'Canta strikes bajos debajo de las rodillas en sinkers y curvas.',
    zoneBias: { baseZoneShift: 0.006, sinkerCurveShift: 0.028, borderlineErrorRate: 0.20 }
  },
  {
    id: 'ump_hansel_correa',
    name: 'Hansel Correa',
    role: 'HOME',
    tendencyId: 'HIGH_ZONE',
    tendencyLabel: 'Zona Alta',
    tendencySummary: 'Favorece rectas altas en la parte superior del cuadro.',
    zoneBias: { baseZoneShift: 0.006, fastballShift: 0.026, borderlineErrorRate: 0.20 }
  },
  {
    id: 'ump_rodolfo_garcia',
    name: 'Rodolfo Garcia',
    role: 'HOME',
    tendencyId: 'WIDE_PITCHER',
    tendencyLabel: 'Zona Amplia / Amigable al Pitcher',
    tendencySummary: 'Expande ligeramente todos los bordes de la zona.',
    zoneBias: { baseZoneShift: 0.028, edgeZoneShift: 0.015, borderlineErrorRate: 0.25 }
  },
  {
    id: 'ump_ricardo_capois',
    name: 'Ricardo Capois',
    role: 'HOME',
    tendencyId: 'COMPACT_BATTER',
    tendencyLabel: 'Zona Compacta / Amigable al Bateador',
    tendencySummary: 'Aprieta los bordes en conteos llenos 3-2.',
    zoneBias: { baseZoneShift: -0.020, fullCountShift: -0.025, borderlineErrorRate: 0.18 }
  },
  {
    id: 'ump_airton_quintero',
    name: 'Airton Quintero',
    role: 'HOME',
    tendencyId: 'CONSISTENT',
    tendencyLabel: 'Consistente / Equilibrado',
    tendencySummary: 'Muy fiel al centro y bordes reglamentarios.',
    zoneBias: { baseZoneShift: 0, edgeZoneShift: 0, borderlineErrorRate: 0.10 }
  },
  {
    id: 'ump_marco_florimon',
    name: 'Marco Florimon',
    role: 'HOME',
    tendencyId: 'INSIDE_GENEROUS',
    tendencyLabel: 'Generoso en Esquina Interior',
    tendencySummary: 'Canta pitcheos cerrados adentro.',
    zoneBias: { baseZoneShift: 0.010, edgeZoneShift: 0.018, fastballShift: 0.010, borderlineErrorRate: 0.22 }
  },
  {
    id: 'ump_edward_pinales',
    name: 'Edward Pinales',
    role: 'HOME',
    tendencyId: 'STRICT_BREAKING',
    tendencyLabel: 'Estricta en Pitcheos Quebrados',
    tendencySummary: 'Pide que curvas y sliders crucen limpiamente el plato.',
    zoneBias: { baseZoneShift: -0.004, breakingShift: -0.028, borderlineErrorRate: 0.16 }
  },
  {
    id: 'ump_mariano_vizcaino',
    name: 'Mariano Vizcaino',
    role: 'HOME',
    tendencyId: 'WIDE_TWO_STRIKES',
    tendencyLabel: 'Amplia en 2 Strikes',
    tendencySummary: 'Tiende a expandir ligeramente cuando el bateador está en 2 strikes.',
    zoneBias: { baseZoneShift: 0.004, twoStrikeShift: 0.030, borderlineErrorRate: 0.23 }
  },
  {
    id: 'ump_natanael_rodriguez_garcia',
    name: 'Natanael Rodriguez Garcia',
    role: 'HOME',
    tendencyId: 'VERTICAL_ZONE',
    tendencyLabel: 'Zona Vertical',
    tendencySummary: 'Generoso arriba y abajo, estricto a los lados.',
    zoneBias: { baseZoneShift: 0.008, fastballShift: 0.014, sinkerCurveShift: 0.014, edgeZoneShift: -0.012, borderlineErrorRate: 0.21 }
  },
  {
    id: 'ump_felix_tejada',
    name: 'Felix Tejada',
    role: 'HOME',
    tendencyId: 'HORIZONTAL_ZONE',
    tendencyLabel: 'Zona Horizontal',
    tendencySummary: 'Generoso en las esquinas laterales, estricto arriba y abajo.',
    zoneBias: { baseZoneShift: 0.008, edgeZoneShift: 0.024, fastballShift: -0.008, borderlineErrorRate: 0.21 }
  }
].map(freezeUmpire));

export const LIDOM_BASE_UMPIRES = Object.freeze([
  { id: 'ump_lewin_pichardo', name: 'Lewin Pichardo', role: 'BASE' },
  { id: 'ump_luis_de_los_santos', name: 'Luis De Los Santos', role: 'BASE' },
  { id: 'ump_paul_batista', name: 'Paul Batista', role: 'BASE' },
  { id: 'ump_domingo_paulino', name: 'Domingo Paulino', role: 'BASE' },
  { id: 'ump_osvaldo_martinez', name: 'Osvaldo Martinez', role: 'BASE' },
  { id: 'ump_carlos_andujar', name: 'Carlos Andujar', role: 'BASE' },
  { id: 'ump_brian_monero', name: 'Brian Monero', role: 'BASE' },
  { id: 'ump_jose_valerio', name: 'Jose Valerio', role: 'BASE' },
  { id: 'ump_albert_urena', name: 'Albert Ureña', role: 'BASE' },
  { id: 'ump_miguel_jackson', name: 'Miguel Jackson', role: 'BASE' }
].map(freezeUmpire));

export const ALL_LIDOM_UMPIRES = Object.freeze([
  ...LIDOM_HOME_UMPIRES,
  ...LIDOM_BASE_UMPIRES
]);

const HOME_BY_ID = new Map(LIDOM_HOME_UMPIRES.map(u => [u.id, u]));

const BREAKING_PITCHES = new Set(['SLIDER', 'SL', 'CU', 'KC', 'ST', 'SV', 'FS']);
const FASTBALL_PITCHES = new Set(['FOUR_SEAM', 'FF', 'SI', 'FC', 'FA']);
const SINKER_CURVE_PITCHES = new Set(['SI', 'CU', 'KC']);

function fnv1aSeed(text) {
  let hash = 2166136261;
  for (const ch of String(text ?? '')) {
    hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
  }
  return (hash >>> 0) || 1;
}

function deterministicShuffle(items, seedInput) {
  const list = [...items];
  let seed = seedInput >>> 0;
  for (let i = list.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((seed / 4294967296) * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function resolveSlotIndex(fixture, dayGames) {
  if (Array.isArray(dayGames) && dayGames.length) {
    const idx = dayGames.findIndex(g =>
      (fixture?.gameId && g?.gameId === fixture.gameId)
      || (g?.homeTeamUid === fixture?.homeTeamUid && g?.awayTeamUid === fixture?.awayTeamUid)
    );
    if (idx >= 0) return idx;
  }
  const suffix = String(fixture?.gameId ?? '').match(/-(\d+)$/);
  if (suffix) {
    const parsed = Number(suffix[1]);
    if (Number.isInteger(parsed) && parsed >= 1) return parsed - 1;
  }
  return fnv1aSeed(`${fixture?.homeTeamUid ?? ''}:${fixture?.awayTeamUid ?? ''}`) % 3;
}

function buildDailyPools(date, seasonLabel = '') {
  const seedBase = fnv1aSeed(`lidom-umpires:${seasonLabel}:${date}`);
  const homePool = deterministicShuffle(LIDOM_HOME_UMPIRES, seedBase);
  const basePool = deterministicShuffle(LIDOM_BASE_UMPIRES, seedBase ^ 0x9e3779b9);
  return { homePool, basePool };
}

export function umpireCrewForMatch(fixture, { seasonLabel = '', dayGames = null } = {}) {
  const date = fixture?.date ?? '1970-01-01';
  const slotIndex = resolveSlotIndex(fixture, dayGames);
  const { homePool, basePool } = buildDailyPools(date, seasonLabel);

  const homeUmpire = homePool[slotIndex % homePool.length];
  const remainingHomes = homePool.filter((_, idx) => idx >= 3 || idx !== (slotIndex % homePool.length));
  const combinedBasePool = [...basePool, ...remainingHomes];

  const baseStart = slotIndex * 3;
  const pickBase = offset => {
    const candidate = combinedBasePool[(baseStart + offset) % combinedBasePool.length];
    if (candidate.id !== homeUmpire.id) return candidate;
    return combinedBasePool.find(u => u.id !== homeUmpire.id) ?? candidate;
  };

  const firstBase = pickBase(0);
  const secondBase = pickBase(1);
  const thirdBase = pickBase(2);

  const usedIds = new Set([homeUmpire.id]);
  const ensureUnique = candidate => {
    if (!usedIds.has(candidate.id)) {
      usedIds.add(candidate.id);
      return candidate;
    }
    const alt = combinedBasePool.find(u => !usedIds.has(u.id)) ?? ALL_LIDOM_UMPIRES.find(u => !usedIds.has(u.id));
    if (alt) usedIds.add(alt.id);
    return alt ?? candidate;
  };

  const b1 = ensureUnique(firstBase);
  const b2 = ensureUnique(secondBase);
  const b3 = ensureUnique(thirdBase);

  return {
    date,
    gameId: fixture?.gameId ?? `${fixture?.awayTeamUid ?? 'away'}-at-${fixture?.homeTeamUid ?? 'home'}`,
    Home: homeUmpire,
    '1B': b1,
    '2B': b2,
    '3B': b3,
    officials: [
      { position: 'Home', ...homeUmpire },
      { position: '1B', ...b1 },
      { position: '2B', ...b2 },
      { position: '3B', ...b3 }
    ]
  };
}

export function umpireCrewForDay(date, games = [], seasonLabel = '') {
  return games.map(game => umpireCrewForMatch({ ...game, date }, { seasonLabel, dayGames: games }));
}

export function umpireZoneAdjustment(homeUmpire, { target = 'EDGE', count = { balls: 0, strikes: 0 }, pitchType = 'FOUR_SEAM', oppositeHanded = false } = {}) {
  const ump = typeof homeUmpire === 'string' ? HOME_BY_ID.get(homeUmpire) : homeUmpire;
  const bias = ump?.zoneBias;
  if (!bias) {
    return {
      zoneShift: 0,
      borderlineErrorRate: 0.15,
      tendencyId: 'CONSISTENT',
      tendencyLabel: 'Consistente / Equilibrado'
    };
  }
  let shift = bias.baseZoneShift ?? 0;
  if (target === 'EDGE' && Number.isFinite(bias.edgeZoneShift)) shift += bias.edgeZoneShift;
  if (count?.strikes === 2 && Number.isFinite(bias.twoStrikeShift)) shift += bias.twoStrikeShift;
  if (count?.balls === 3 && count?.strikes === 2 && Number.isFinite(bias.fullCountShift)) shift += bias.fullCountShift;
  if (BREAKING_PITCHES.has(pitchType) && Number.isFinite(bias.breakingShift)) shift += bias.breakingShift;
  if (FASTBALL_PITCHES.has(pitchType) && Number.isFinite(bias.fastballShift)) shift += bias.fastballShift;
  if (SINKER_CURVE_PITCHES.has(pitchType) && Number.isFinite(bias.sinkerCurveShift)) shift += bias.sinkerCurveShift;
  if (oppositeHanded && Number.isFinite(bias.oppositeHandShift)) shift += bias.oppositeHandShift;

  const zoneShift = Math.max(-0.045, Math.min(0.045, Math.round(shift * 10000) / 10000));
  return {
    zoneShift,
    borderlineErrorRate: bias.borderlineErrorRate ?? 0.18,
    tendencyId: ump.tendencyId,
    tendencyLabel: ump.tendencyLabel
  };
}
