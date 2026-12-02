import {stadiumForTeam} from './stadiums.js';
import {FRANCHISE_ECONOMICS} from './sponsors.js';

export const HOSTILE_CROWD_OCCUPANCY_THRESHOLD = 90;
export const VISITOR_RELIEVER_CONTROL_PENALTY = -0.032;

export const TICKET_PRICE_TIERS = Object.freeze({
  popular: Object.freeze({
    id: 'popular',
    label: 'Popular',
    description: 'Boletas accesibles para llenar las gradas (+18% asistencia, -22% precio).',
    priceMultiplier: 0.78,
    attendanceMultiplier: 1.18
  }),
  estandar: Object.freeze({
    id: 'estandar',
    label: 'Estándar',
    description: 'Tarifa equilibrada de temporada regular LIDOM.',
    priceMultiplier: 1.00,
    attendanceMultiplier: 1.00
  }),
  premium: Object.freeze({
    id: 'premium',
    label: 'Premium',
    description: 'Mayor margen por boleta (+32% precio, -20% asistencia).',
    priceMultiplier: 1.32,
    attendanceMultiplier: 0.80
  })
});

export const THEME_NIGHTS = Object.freeze({
  none: Object.freeze({
    id: 'none',
    label: 'Sin noche temática',
    description: 'Jornada regular sin promoción especial.',
    attendanceBonus: 0,
    promoCostPesos: 0,
    matchPairs: Object.freeze([]),
    matchExtraBonus: 0
  }),
  clasico_eterno: Object.freeze({
    id: 'clasico_eterno',
    label: 'Clásico Eterno',
    description: 'Enfrentamientos históricos de la capital y rivalidad clásica (+16% base, +8% ante Licey/Escogido/Águilas).',
    attendanceBonus: 0.16,
    promoCostPesos: 120_000,
    matchPairs: Object.freeze([['team_licey', 'team_escogido'], ['team_licey', 'team_aguilas']]),
    matchExtraBonus: 0.08
  }),
  series_cibao: Object.freeze({
    id: 'series_cibao',
    label: 'Series del Cibao',
    description: 'Fiesta regional cibaeña (+14% base, +8% en choques Águilas vs Gigantes o Licey).',
    attendanceBonus: 0.14,
    promoCostPesos: 95_000,
    matchPairs: Object.freeze([['team_aguilas', 'team_gigantes'], ['team_aguilas', 'team_licey']]),
    matchExtraBonus: 0.08
  }),
  noche_fanaticada: Object.freeze({
    id: 'noche_fanaticada',
    label: 'Noche de Fanaticada',
    description: 'Activación para toda la afición (+15% asistencia en cualquier serie).',
    attendanceBonus: 0.15,
    promoCostPesos: 80_000,
    matchPairs: Object.freeze([]),
    matchExtraBonus: 0
  })
});

const RIVALRY_TABLE = Object.freeze([
  { pair: ['team_licey', 'team_escogido'], factor: 1.28, label: 'Clásico de la Capital' },
  { pair: ['team_licey', 'team_aguilas'], factor: 1.26, label: 'Clásico Nacional' },
  { pair: ['team_aguilas', 'team_gigantes'], factor: 1.20, label: 'Derby del Cibao' },
  { pair: ['team_estrellas', 'team_toros'], factor: 1.18, label: 'Serie del Este' },
  { pair: ['team_escogido', 'team_aguilas'], factor: 1.14, label: 'Rivalidad Tradicional' }
]);

function samePair(a, b, pair){
  return (pair[0] === a && pair[1] === b) || (pair[0] === b && pair[1] === a);
}

export function rivalryFactor(homeTeamUid, awayTeamUid){
  if(!homeTeamUid || !awayTeamUid || homeTeamUid === awayTeamUid){
    return { factor: 1.0, label: 'Serie Regular' };
  }
  const hit = RIVALRY_TABLE.find(item => samePair(homeTeamUid, awayTeamUid, item.pair));
  return hit ? { factor: hit.factor, label: hit.label } : { factor: 1.0, label: 'Serie Regular' };
}

export function standingsAttendanceBonus(career, homeTeamUid, awayTeamUid){
  const teams = Object.keys(career?.teams ?? {});
  if(!teams.length) return 0;
  const stats = new Map(teams.map(uid => [uid, { uid, wins: 0, losses: 0, pct: 0.5 }]));
  const season = career?.universe?.seasonLabel;
  for(const g of career?.universe?.games ?? []){
    if(season && g.season !== season) continue;
    const winner = g.match?.winner;
    const home = g.match?.teams?.home?.teamUid;
    const away = g.match?.teams?.away?.teamUid;
    if(!winner || !stats.has(home) || !stats.has(away)) continue;
    if(winner === 'home'){
      stats.get(home).wins++;
      stats.get(away).losses++;
    }else{
      stats.get(away).wins++;
      stats.get(home).losses++;
    }
  }
  for(const row of stats.values()){
    const total = row.wins + row.losses;
    row.pct = total > 0 ? row.wins / total : 0.5;
  }
  const ranked = [...stats.values()].sort((a, b) => b.pct - a.pct || a.uid.localeCompare(b.uid));
  const homeRank = ranked.findIndex(r => r.uid === homeTeamUid);
  const awayRank = ranked.findIndex(r => r.uid === awayTeamUid);
  let bonus = 0;
  if(homeRank === 0) bonus += 0.10;
  else if(homeRank === 1) bonus += 0.06;
  else if(homeRank >= 4) bonus -= 0.08;
  if(awayRank >= 0 && awayRank <= 1) bonus += 0.05;
  return Math.round(bonus * 1000) / 1000;
}

export function readTeamBoxOffice(team){
  const raw = team?.boxOffice;
  const priceTier = raw && Object.hasOwn(TICKET_PRICE_TIERS, raw.priceTier) ? raw.priceTier : 'estandar';
  const themeNight = raw && Object.hasOwn(THEME_NIGHTS, raw.themeNight) ? raw.themeNight : 'none';
  return { priceTier, themeNight };
}

export function setTeamBoxOffice(career, { teamUid = career?.manager?.currentTeamUid, priceTier, themeNight } = {}){
  if(!career?.teams?.[teamUid]) throw Error('Franquicia no encontrada para configurar taquilla.');
  const current = readTeamBoxOffice(career.teams[teamUid]);
  const nextPrice = priceTier !== undefined ? priceTier : current.priceTier;
  const nextTheme = themeNight !== undefined ? themeNight : current.themeNight;
  if(!Object.hasOwn(TICKET_PRICE_TIERS, nextPrice)) throw Error('Nivel de precios inválido.');
  if(!Object.hasOwn(THEME_NIGHTS, nextTheme)) throw Error('Noche temática inválida.');
  return {
    ...career,
    teams: {
      ...career.teams,
      [teamUid]: {
        ...career.teams[teamUid],
        boxOffice: { priceTier: nextPrice, themeNight: nextTheme }
      }
    }
  };
}

export function calculateGameBoxOffice(career, fixture, { priceTierOverride = null, themeNightOverride = null } = {}){
  const homeTeamUid = fixture?.homeTeamUid ?? fixture?.match?.teams?.home?.teamUid;
  const awayTeamUid = fixture?.awayTeamUid ?? fixture?.match?.teams?.away?.teamUid;
  const homeTeam = career?.teams?.[homeTeamUid];
  const stadium = stadiumForTeam(homeTeamUid);
  const capacity = stadium?.capacity ?? 10000;
  const econ = FRANCHISE_ECONOMICS[homeTeamUid] ?? FRANCHISE_ECONOMICS.team_licey;
  const config = readTeamBoxOffice(homeTeam);
  const priceTier = priceTierOverride && Object.hasOwn(TICKET_PRICE_TIERS, priceTierOverride) ? priceTierOverride : config.priceTier;
  const themeNight = themeNightOverride && Object.hasOwn(THEME_NIGHTS, themeNightOverride) ? themeNightOverride : config.themeNight;
  const tierSpec = TICKET_PRICE_TIERS[priceTier];
  const themeSpec = THEME_NIGHTS[themeNight];
  const rivalry = rivalryFactor(homeTeamUid, awayTeamUid);
  const tableBonus = standingsAttendanceBonus(career, homeTeamUid, awayTeamUid);
  const themePairBonus = themeSpec.matchPairs.some(pair => samePair(homeTeamUid, awayTeamUid, pair))
    ? themeSpec.matchExtraBonus
    : 0;

  // Base de ocupación realista por franquicia (60%–72%) modulada por rivalidad, tabla, precios y noche temática.
  const baseOccupancy = 0.54 + ((econ.prestige ?? 75) - 70) * 0.006;
  const rawOccupancy = (baseOccupancy + tableBonus) * rivalry.factor * tierSpec.attendanceMultiplier * (1 + themeSpec.attendanceBonus + themePairBonus);
  const occupancyRate = Math.max(0.25, Math.min(1.0, Math.round(rawOccupancy * 1000) / 1000));
  const attendance = Math.min(capacity, Math.max(500, Math.round(capacity * occupancyRate)));
  const occupancyPct = Math.round((attendance / capacity) * 1000) / 10;

  // Valor base por entrada ajustado para alinear la escala económica LIDOM con FRANCHISE_ECONOMICS
  const baseTicketBaseline = econ.ticketPerHomeGamePesos / Math.max(1, Math.round(capacity * 0.65));
  const grossRevenuePesos = Math.round(attendance * baseTicketBaseline * tierSpec.priceMultiplier);
  const promoCostPesos = themeSpec.promoCostPesos;
  const netRevenuePesos = Math.max(0, grossRevenuePesos - promoCostPesos);
  const hostileCrowdActive = occupancyPct > HOSTILE_CROWD_OCCUPANCY_THRESHOLD;

  return {
    homeTeamUid,
    awayTeamUid,
    stadiumId: stadium?.id ?? null,
    stadiumName: stadium?.name ?? 'Estadio LIDOM',
    capacity,
    attendance,
    occupancyRate,
    occupancyPct,
    priceTier,
    priceLabel: tierSpec.label,
    themeNight,
    themeLabel: themeSpec.label,
    rivalryLabel: rivalry.label,
    rivalryFactor: rivalry.factor,
    grossRevenuePesos,
    promoCostPesos,
    netRevenuePesos,
    hostileCrowdActive,
    visitorRelieverZoneShift: hostileCrowdActive ? VISITOR_RELIEVER_CONTROL_PENALTY : 0
  };
}
