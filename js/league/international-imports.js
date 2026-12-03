import {hasMlbStatus,readManagerProfile} from '../core/manager-profile.js';
import {RULES} from '../core/rules.js';
import {seasonLabelForYear,seasonYear} from './calendar-seasons.js';
import {pickMediaOutlet} from './media-ecosystem.js';
import {payrollForYear} from './roster-contracts.js';
import {rosterNationality} from './rosters.js';
import {generateSocialPostsForEvent} from './social-feed.js';
import {franchiseEconomics} from './sponsors.js';

export const IMPORT_ROLES = Object.freeze({
  TITULAR: { id: 'TITULAR', label: 'Titular indiscutible' },
  ABRIDOR: { id: 'ABRIDOR', label: 'Abridor de rotación' },
  CERRADOR: { id: 'CERRADOR', label: 'Cerrador' },
  UTILITY: { id: 'UTILITY', label: 'Utility / Rol mixto' }
});

export const IMPORT_EXIT_CLAUSES = Object.freeze({
  FULL_SEASON: { id: 'FULL_SEASON', label: 'Temporada completa (Oct–Ene)' },
  THIRTY_DAY: { id: 'THIRTY_DAY', label: 'Contrato de 30 días (Renovable)' },
  MLB_OUT_DEC: { id: 'MLB_OUT_DEC', label: 'Cláusula de salida MLB (Hasta dic.)' },
  ASIA_MEX_OUT: { id: 'ASIA_MEX_OUT', label: 'Cláusula de salida Asia / México' }
});

const IMPORT_SEED_POOL = Object.freeze([
  { id: 'imp_usa_1', name: 'Trevor Callaghan', country: 'USA', flag: '🇺🇸', pos: 'P', roleHint: 'SP', b: 'D', t: 'D', sec: [], bg: 'AAA (Pacific Coast)', ovr: 79, ratings: { controlRating: 76, staminaRating: 78, age: 28 }, ask: 2800000, prefRole: 'ABRIDOR', prefClause: 'FULL_SEASON', bio: 'Derecho de sinker pesado con 115 IP en Triple-A.' },
  { id: 'imp_usa_2', name: 'Brock Halloway', country: 'USA', flag: '🇺🇸', pos: '1B', roleHint: 'BAT', b: 'Z', t: 'Z', sec: ['LF'], bg: 'AAA / Atlantic League', ovr: 77, ratings: { contact: 73, power: 82, fielding: 64, speed: 52, age: 29 }, ask: 2550000, prefRole: 'TITULAR', prefClause: 'FULL_SEASON', bio: 'Bateador zurdo de poder hacia la banda contraria, 24 HR en Ligas Independientes.' },
  { id: 'imp_usa_3', name: 'Caleb Whitmore', country: 'USA', flag: '🇺🇸', pos: 'P', roleHint: 'RP', b: 'Z', t: 'Z', sec: [], bg: 'AAA (International)', ovr: 76, ratings: { controlRating: 75, staminaRating: 48, age: 27 }, ask: 2250000, prefRole: 'CERRADOR', prefClause: 'MLB_OUT_DEC', bio: 'Relevista zurdo de recta 96 mph y slider cortante para el noveno inning.' },
  { id: 'imp_usa_4', name: 'Mason Kowalski', country: 'USA', flag: '🇺🇸', pos: 'C', roleHint: 'BAT', b: 'D', t: 'D', sec: ['1B'], bg: 'AAA (International)', ovr: 74, ratings: { contact: 70, power: 72, fielding: 78, speed: 46, age: 30 }, ask: 2050000, prefRole: 'TITULAR', prefClause: 'FULL_SEASON', bio: 'Receptor defensivo élite con gran manejo de pitcheo invernal.' },
  { id: 'imp_ven_1', name: 'Gabriel Arreaza', country: 'Venezuela', flag: '🇻🇪', pos: 'SS', roleHint: 'BAT', b: 'A', t: 'D', sec: ['2B', '3B'], bg: 'LVBP / AAA', ovr: 78, ratings: { contact: 79, power: 66, fielding: 80, speed: 75, age: 27 }, ask: 2650000, prefRole: 'TITULAR', prefClause: 'FULL_SEASON', bio: 'Campocorto ambidiestro de manos rápidas con experiencia en Serie del Caribe.' },
  { id: 'imp_ven_2', name: 'Yosmar Briceño', country: 'Venezuela', flag: '🇻🇪', pos: 'P', roleHint: 'SP', b: 'D', t: 'D', sec: [], bg: 'LVBP / AA-AAA', ovr: 75, ratings: { controlRating: 74, staminaRating: 75, age: 29 }, ask: 2150000, prefRole: 'ABRIDOR', prefClause: 'FULL_SEASON', bio: 'Abridor veterano con comando fino de cambio y curva en estadios caribeños.' },
  { id: 'imp_ven_3', name: 'Kelvis Zambrano', country: 'Venezuela', flag: '🇻🇪', pos: 'OF', roleHint: 'BAT', b: 'Z', t: 'D', sec: ['LF', 'CF', 'RF'], bg: 'LVBP / LMB', ovr: 75, ratings: { contact: 76, power: 71, fielding: 74, speed: 78, age: 26 }, ask: 2100000, prefRole: 'TITULAR', prefClause: 'FULL_SEASON', bio: 'Jardinero primer bate de alto OBP y velocidad en las bases.' },
  { id: 'imp_ven_4', name: 'Diógenes Montilla', country: 'Venezuela', flag: '🇻🇪', pos: '3B', roleHint: 'BAT', b: 'D', t: 'D', sec: ['1B', '2B'], bg: 'LVBP / Indep.', ovr: 72, ratings: { contact: 72, power: 70, fielding: 71, speed: 60, age: 31 }, ask: 1700000, prefRole: 'UTILITY', prefClause: 'FULL_SEASON', bio: 'Bateador derecho oportuno capaz de cubrir las esquinas del cuadro.' },
  { id: 'imp_pur_1', name: 'Jafet Quiñones', country: 'Puerto Rico', flag: '🇵🇷', pos: '2B', roleHint: 'BAT', b: 'D', t: 'D', sec: ['SS', 'LF'], bg: 'LBPRC / AAA', ovr: 76, ratings: { contact: 77, power: 68, fielding: 76, speed: 74, age: 28 }, ask: 2300000, prefRole: 'TITULAR', prefClause: 'FULL_SEASON', bio: 'Segunda base boricua de contacto constante y doble play seguro.' },
  { id: 'imp_pur_2', name: 'Osvaldo Benítez', country: 'Puerto Rico', flag: '🇵🇷', pos: 'P', roleHint: 'RP', b: 'D', t: 'D', sec: [], bg: 'LBPRC / AAA', ovr: 74, ratings: { controlRating: 73, staminaRating: 45, age: 28 }, ask: 1850000, prefRole: 'CERRADOR', prefClause: 'FULL_SEASON', bio: 'Preparador/cerrador con splitter efectivo frente a bateadores zurdos.' },
  { id: 'imp_pur_3', name: 'Yadier Collazo', country: 'Puerto Rico', flag: '🇵🇷', pos: 'OF', roleHint: 'BAT', b: 'A', t: 'D', sec: ['CF', 'RF'], bg: 'LBPRC / AA', ovr: 73, ratings: { contact: 71, power: 73, fielding: 75, speed: 76, age: 25 }, ask: 1800000, prefRole: 'UTILITY', prefClause: 'MLB_OUT_DEC', bio: 'Jardinero ambidiestro con brazo potente desde el derecho.' },
  { id: 'imp_cub_1', name: 'Lázaro Cárdenas', country: 'Cuba', flag: '🇨🇺', pos: 'OF', roleHint: 'BAT', b: 'D', t: 'D', sec: ['LF', 'RF'], bg: 'Serie Nacional / LMB', ovr: 80, ratings: { contact: 78, power: 83, fielding: 72, speed: 70, age: 29 }, ask: 3100000, prefRole: 'TITULAR', prefClause: 'FULL_SEASON', bio: 'Toletero cubano de impacto inmediato en el corazón del lineup.' },
  { id: 'imp_cub_2', name: 'Yoandri Céspedes', country: 'Cuba', flag: '🇨🇺', pos: 'P', roleHint: 'SP', b: 'Z', t: 'Z', sec: [], bg: 'LMB / Indep.', ovr: 78, ratings: { controlRating: 77, staminaRating: 76, age: 30 }, ask: 2750000, prefRole: 'ABRIDOR', prefClause: 'FULL_SEASON', bio: 'Abridor zurdo con cambio de velocidad engañador y temple en juegos grandes.' },
  { id: 'imp_cub_3', name: 'Dariel Valdés', country: 'Cuba', flag: '🇨🇺', pos: '1B', roleHint: 'BAT', b: 'Z', t: 'D', sec: ['DH', 'RF'], bg: 'LMB / AAA', ovr: 75, ratings: { contact: 75, power: 77, fielding: 66, speed: 54, age: 31 }, ask: 2150000, prefRole: 'TITULAR', prefClause: 'FULL_SEASON', bio: 'Inicialista zurdo disciplinado en el plato con poder al jardín derecho.' },
  { id: 'imp_mex_1', name: 'Mateo Villalobos', country: 'México', flag: '🇲🇽', pos: 'P', roleHint: 'SP', b: 'D', t: 'D', sec: [], bg: 'LMB / LMP', ovr: 77, ratings: { controlRating: 78, staminaRating: 74, age: 28 }, ask: 2450000, prefRole: 'ABRIDOR', prefClause: 'FULL_SEASON', bio: 'Control milimétrico en la zona baja, líder en boletos por cada nueve en LMB.' },
  { id: 'imp_mex_2', name: 'Emiliano Garza', country: 'México', flag: '🇲🇽', pos: 'P', roleHint: 'RP', b: 'D', t: 'D', sec: [], bg: 'LMB / LMP', ovr: 75, ratings: { controlRating: 76, staminaRating: 44, age: 27 }, ask: 2050000, prefRole: 'CERRADOR', prefClause: 'FULL_SEASON', bio: 'Cerrador derecho con 29 salvamentos en la Liga Mexicana de Béisbol.' },
  { id: 'imp_mex_3', name: 'Sebastián Ibarra', country: 'México', flag: '🇲🇽', pos: '3B', roleHint: 'BAT', b: 'D', t: 'D', sec: ['2B', 'SS'], bg: 'LMB / LMP', ovr: 73, ratings: { contact: 74, power: 69, fielding: 75, speed: 66, age: 26 }, ask: 1850000, prefRole: 'UTILITY', prefClause: 'FULL_SEASON', bio: 'Infielder versátil con guante seguro en la esquina caliente.' },
  { id: 'imp_jpn_1', name: 'Haruto Takahashi', country: 'Japón', flag: '🇯🇵', pos: 'P', roleHint: 'SP', b: 'Z', t: 'Z', sec: [], bg: 'NPB (Pacific League)', ovr: 81, ratings: { controlRating: 82, staminaRating: 78, age: 28 }, ask: 3400000, prefRole: 'ABRIDOR', prefClause: 'FULL_SEASON', bio: 'Zurdo japonés con forkball devastador y comando de élite en la NPB.' },
  { id: 'imp_jpn_2', name: 'Kenji Morimoto', country: 'Japón', flag: '🇯🇵', pos: 'P', roleHint: 'RP', b: 'D', t: 'D', sec: [], bg: 'NPB (Central League)', ovr: 78, ratings: { controlRating: 79, staminaRating: 46, age: 29 }, ask: 2650000, prefRole: 'CERRADOR', prefClause: 'MLB_OUT_DEC', bio: 'Relevista japonés de recta cortada y alta tasa de ponches.' },
  { id: 'imp_jpn_3', name: 'Renji Watanabe', country: 'Japón', flag: '🇯🇵', pos: 'OF', roleHint: 'BAT', b: 'Z', t: 'D', sec: ['LF', 'CF', '2B'], bg: 'NPB / Indep.', ovr: 76, ratings: { contact: 81, power: 62, fielding: 79, speed: 82, age: 26 }, ask: 2350000, prefRole: 'TITULAR', prefClause: 'FULL_SEASON', bio: 'Chocador de bola zurdo incansable con defensa élite en los jardines.' },
  { id: 'imp_usa_5', name: 'Dylan Carmichael', country: 'USA', flag: '🇺🇸', pos: 'OF', roleHint: 'BAT', b: 'D', t: 'D', sec: ['CF', 'RF'], bg: 'AAA (Pacific Coast)', ovr: 72, ratings: { contact: 69, power: 76, fielding: 71, speed: 72, age: 27 }, ask: 1750000, prefRole: 'UTILITY', prefClause: 'MLB_OUT_DEC', bio: 'Jardinero atlético con capacidad para batear extrabases en los callejones.' },
  { id: 'imp_cub_4', name: 'Rogelio Espinosa', country: 'Cuba', flag: '🇨🇺', pos: 'P', roleHint: 'RP', b: 'Z', t: 'Z', sec: [], bg: 'Serie Nacional / Indep.', ovr: 71, ratings: { controlRating: 70, staminaRating: 50, age: 30 }, ask: 1550000, prefRole: 'UTILITY', prefClause: 'FULL_SEASON', bio: 'Zurdo especialista situacional para dominar bateadores de poder.' },
  { id: 'imp_ven_5', name: 'Andrés Salcedo', country: 'Venezuela', flag: '🇻🇪', pos: 'C', roleHint: 'BAT', b: 'A', t: 'D', sec: ['1B'], bg: 'LVBP / AA', ovr: 71, ratings: { contact: 71, power: 66, fielding: 74, speed: 50, age: 28 }, ask: 1500000, prefRole: 'UTILITY', prefClause: 'FULL_SEASON', bio: 'Receptor ambidiestro con experiencia llamando juegos en postemporada.' },
  { id: 'imp_mex_4', name: 'Rodrigo Salgado', country: 'México', flag: '🇲🇽', pos: '1B', roleHint: 'BAT', b: 'D', t: 'D', sec: ['3B', 'LF'], bg: 'LMB / LMP', ovr: 70, ratings: { contact: 70, power: 74, fielding: 65, speed: 49, age: 32 }, ask: 1450000, prefRole: 'UTILITY', prefClause: 'FULL_SEASON', bio: 'Bateador emergente y designado de fuerza comprobada.' }
]);

function hashSeed(text){
  let h = 2166136261;
  const str = String(text ?? '');
  for(let i = 0; i < str.length; i++){
    h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  }
  return (h >>> 0) || 1;
}

export function generateInternationalImportPool(career){
  const teams = Object.values(career?.teams ?? {});
  const season = career?.universe?.seasonLabel ?? '2026–27';
  const careerId = career?.careerUid ?? 'preview';
  return IMPORT_SEED_POOL.map(item => {
    const uid = `imp_${item.id}`;
    const compTeams = teams.length
      ? [teams[hashSeed(`${careerId}:${season}:${uid}:1`) % teams.length]?.teamUid].filter(Boolean)
      : [];
    return {
      ...item,
      uid,
      playerUid: uid,
      listedPosition: item.pos,
      bateo: item.b,
      lanzamiento: item.t,
      posicionesSecundarias: item.sec,
      competingTeamUids: compTeams,
      winterClauseLabel: (IMPORT_EXIT_CLAUSES[item.prefClause]?.label ?? 'Temporada completa'),
      durationDays: item.prefClause === 'THIRTY_DAY' ? 30 : 90
    };
  });
}

const POOL_BY_UID = new Map(IMPORT_SEED_POOL.map(item => [`imp_${item.id}`, item]));

export function internationalImportPlayerObject(item){
  const legacyRatings = {
    ...item.ratings,
    nationality: 'Importado'
  };
  return {
    playerUid: item.uid ?? `imp_${item.id}`,
    name: item.name,
    sourceTeamId: null,
    listedPosition: item.pos,
    bateo: item.b,
    lanzamiento: item.t,
    posicionesSecundarias: [...item.sec],
    esImportado: true,
    nacionalidad: item.country,
    tipoContrato: 'Importado',
    type: 'IMPORTADO_INTERNACIONAL',
    legacyRatings,
    careerRatings: null,
    effectiveRatings: null,
    status: 'CATALOGO_PENDIENTE_DE_INSCRIPCION',
    retired: false,
    importProfile: {
      country: item.country,
      flag: item.flag,
      background: item.bg,
      ovr: item.ovr,
      roleHint: item.roleHint
    }
  };
}

export function availableInternationalImports(career){
  const signed = new Set((career?.universe?.internationalImportSignings ?? []).map(s => s.playerUid));
  return generateInternationalImportPool(career).filter(
    item => !signed.has(item.uid) && !Object.hasOwn(career?.players ?? {}, item.uid)
  );
}

export function teamActiveImportCount(career, teamUid){
  const team = career?.teams?.[teamUid];
  if(!team) return 0;
  const year = seasonYear(career?.universe?.seasonLabel);
  const ownedSet = new Set(team.candidatePlayerUids ?? []);
  const currentDate = career?.universe?.currentDate ?? '';
  const injuredSet = new Set(
    (team.injuryPeriods ?? [])
      .filter(p => p?.playerUid && (!currentDate || !p.returnDate || p.returnDate > currentDate))
      .map(p => p.playerUid)
  );
  const weekly = (team.weeklyRosterUids ?? []).filter(uid => rosterNationality(career.players[uid]) === 'Importado').length;
  const signedThisYear = (career?.universe?.internationalImportSignings ?? [])
    .filter(s => s.teamUid === teamUid && s.year === year && ownedSet.has(s.playerUid) && !career.players?.[s.playerUid]?.retired && !injuredSet.has(s.playerUid))
    .length;
  return Math.max(weekly, signedThisYear);
}

export function evaluateImportOffer(career, importUid, terms = {}, { teamUid = career?.manager?.currentTeamUid } = {}){
  const pool = availableInternationalImports(career);
  const target = pool.find(item => item.uid === importUid);
  if(!target) throw Error('Ese refuerzo importado ya no está disponible.');
  const team = career?.teams?.[teamUid];
  if(!team) throw Error('Franquicia inválida.');
  const year = seasonYear(career.universe.seasonLabel);
  if(year === null) throw Error('Temporada inválida.');

  const perSeasonPesos = Number(terms.perSeasonPesos ?? target.ask);
  const promisedRole = IMPORT_ROLES[terms.promisedRole] ? terms.promisedRole : target.prefRole;
  const exitClause = IMPORT_EXIT_CLAUSES[terms.exitClause] ? terms.exitClause : target.prefClause;
  const performanceBonusPesos = Math.max(0, Math.round(Number(terms.performanceBonusPesos ?? 0)));

  if(!Number.isSafeInteger(perSeasonPesos) || perSeasonPesos < 500000){
    throw Error('Ofrece un sueldo válido de al menos RD$500,000.');
  }

  const currentImports = teamActiveImportCount(career, teamUid);
  const maxImports = RULES.weeklyImportsMax;
  const budgetLimit = team.payrollBudgets?.[year];
  const committed = payrollForYear(team, year);
  const bonusBudgetWeight = Math.round(performanceBonusPesos * 0.6);
  const effectiveBudgetCost = BigInt(perSeasonPesos + bonusBudgetWeight);
  const overBudget = budgetLimit !== undefined && (committed + effectiveBudgetCost > BigInt(budgetLimit));

  const econ = franchiseEconomics(teamUid);
  const prestigeBonus = (econ.prestige - 80) * 0.004; // -1.6% .. +4%
  const roleMatches = (target.roleHint === 'SP' && promisedRole === 'ABRIDOR')
    || (target.roleHint === 'RP' && promisedRole === 'CERRADOR')
    || (target.roleHint === 'BAT' && promisedRole === 'TITULAR');
  const rolePenalty = roleMatches ? -0.03 : promisedRole === 'UTILITY' && target.ovr >= 76 ? 0.14 : 0.04;
  const clauseAdjustment = exitClause === 'MLB_OUT_DEC' ? -0.05 : 0.03;
  const competitionBoost = target.competingTeamUids.some(id => id !== teamUid) ? 0.06 : 0;

  let managerCostFactor = 1;
  if(teamUid === career?.manager?.currentTeamUid){
    const modifiers = readManagerProfile(career).modifiers;
    managerCostFactor *= (modifiers.freeAgentImportCostMultiplier ?? 1);
    if((modifiers.mlbNegotiationDiscount ?? 0) > 0 && hasMlbStatus(target, target.ovr)){
      managerCostFactor *= (1 - modifiers.mlbNegotiationDiscount);
    }
  }
  const requiredPackage = Math.round(target.ask * (1 + rolePenalty + clauseAdjustment + competitionBoost - prestigeBonus) * managerCostFactor);
  const effectiveOffer = perSeasonPesos + Math.round(performanceBonusPesos * 0.6);

  const competingTeams = target.competingTeamUids
    .filter(id => id !== teamUid && career.teams[id])
    .map(id => career.teams[id].name);

  let blockedReason = null;
  if(currentImports >= maxImports){
    blockedReason = `Tu franquicia ya alcanzó el tope oficial de ${maxImports} importados permitidos.`;
  }else if(overBudget){
    blockedReason = `El sueldo supera el presupuesto disponible de ${seasonLabelForYear(year)}.`;
  }

  let status = 'ACCEPTED';
  let reason = `${target.name} acepta el paquete contractual (${IMPORT_ROLES[promisedRole].label}, ${IMPORT_EXIT_CLAUSES[exitClause].label}).`;
  let counterSalary = perSeasonPesos;

  if(effectiveOffer < Math.round(requiredPackage * 0.72) || (target.ovr >= 78 && promisedRole === 'UTILITY' && effectiveOffer < requiredPackage)){
    status = 'REJECTED';
    reason = `${target.name} rechaza la propuesta: considera insuficiente el salario o el rol (${IMPORT_ROLES[promisedRole].label}) frente al interés de otros clubes.`;
    counterSalary = requiredPackage;
  }else if(effectiveOffer < requiredPackage){
    status = 'COUNTER';
    counterSalary = Math.max(perSeasonPesos + 50000, Math.round((requiredPackage - Math.round(performanceBonusPesos * 0.6)) / 50000) * 50000);
    reason = `${target.name} valora el interés de ${team.name}, pero solicita elevar el sueldo base a ${new Intl.NumberFormat('es-DO', { style: 'currency', currency: 'DOP', maximumFractionDigits: 0 }).format(counterSalary)}.`;
  }

  const responseTerms = {
    perSeasonPesos: status === 'ACCEPTED' ? perSeasonPesos : counterSalary,
    promisedRole,
    exitClause,
    performanceBonusPesos,
    monthlyPesos: Math.round((status === 'ACCEPTED' ? perSeasonPesos : counterSalary) / 2.5)
  };

  return {
    status,
    reason,
    responseTerms,
    competingTeams,
    blockedReason,
    currentImports,
    maxImports,
    canSign: status === 'ACCEPTED' && !blockedReason,
    canAcceptCounter: status === 'COUNTER' && (budgetLimit === undefined || (committed + BigInt(counterSalary + bonusBudgetWeight) <= BigInt(budgetLimit))) && currentImports < maxImports
  };
}

export function signInternationalImport(career, importUid, terms = {}, { teamUid = career?.manager?.currentTeamUid, date = '' } = {}){
  const evaluation = evaluateImportOffer(career, importUid, terms, { teamUid });
  if(evaluation.status === 'REJECTED') throw Error(evaluation.reason);
  if(evaluation.blockedReason) throw Error(evaluation.blockedReason);

  const target = availableInternationalImports(career).find(item => item.uid === importUid);
  const year = seasonYear(career.universe.seasonLabel);
  const team = career.teams[teamUid];
  const playerObj = internationalImportPlayerObject(target);
  const finalTerms = evaluation.responseTerms;

  const contract = {
    registeredYear: year,
    startYear: year,
    seasonCount: 1,
    perSeasonPesos: finalTerms.perSeasonPesos,
    promisedRole: finalTerms.promisedRole,
    exitClause: finalTerms.exitClause,
    signedDate: date || career.universe.currentDate || career.universe?.rosterCalendar?.[0]?.date || '2026-10-16',
    performanceBonusPesos: finalTerms.performanceBonusPesos
  };

  const practiceThrough = Object.keys(team.trainingPlan ?? {})
    .filter(d => team.trainingPlan[d].completed).sort().at(-1) ?? '';

  const signing = {
    playerUid: importUid,
    teamUid,
    year,
    practiceThrough
  };

  const outlet = pickMediaOutlet(`${importUid}:${teamUid}:${date}`);
  const roleLabel = IMPORT_ROLES[finalTerms.promisedRole]?.label ?? finalTerms.promisedRole;
  const pressReport = {
    id: `pr_imp_${importUid}_${teamUid}`,
    kind: 'import_signing',
    outletId: outlet.id,
    outlet: outlet.name,
    date: date || '',
    headline: `${team.name} firma al importado ${target.name} (${target.country}) como ${roleLabel}`
  };

  const prevReports = career.universe.pressCenter?.tradeReports ?? [];
  let next = {
    ...career,
    players: { ...career.players, [importUid]: playerObj },
    teams: {
      ...career.teams,
      [teamUid]: {
        ...team,
        candidatePlayerUids: [...team.candidatePlayerUids, importUid],
        rosterContracts: {
          ...(team.rosterContracts ?? {}),
          [importUid]: [contract]
        }
      }
    },
    universe: {
      ...career.universe,
      internationalImportSignings: [...(career.universe.internationalImportSignings ?? []), signing],
      pressCenter: {
        ...(career.universe.pressCenter ?? {}),
        tradeReports: [pressReport, ...prevReports].slice(0, 30)
      }
    }
  };

  next = generateSocialPostsForEvent(next, {
    type: 'signing',
    date,
    signing: {
      teamUid,
      playerUid: importUid,
      playerName: target.name,
      country: target.country,
      roleLabel,
      background: target.bg
    }
  });

  return { career: next, signing, player: playerObj, contract, pressReport };
}

export function runAiImportSignings(career, currentDate = '', { force = false } = {}){
  if(!career?.teams || !career?.universe) return { career, signed: [] };
  const year = seasonYear(career.universe.seasonLabel);
  if(year === null) return { career, signed: [] };
  const ownUid = career.manager?.currentTeamUid;
  const existing = career.universe.internationalImportSignings ?? [];
  const aiExisting = existing.filter(s => s.teamUid !== ownUid && s.year === year);
  const aiSignedCount = aiExisting.length;
  const maxAiPerSeason = 10;
  if(aiSignedCount >= maxAiPerSeason) return { career, signed: [] };

  const gamesPlayed = (career.universe.games ?? []).filter(g => g.season === career.universe.seasonLabel).length;
  const targetAiSignings = Math.min(maxAiPerSeason, Math.floor(gamesPlayed / 10));
  if(!force && (gamesPlayed < 3 || aiSignedCount >= targetAiSignings)) return { career, signed: [] };

  const pool = availableInternationalImports(career);
  if(!pool.length) return { career, signed: [] };

  const aiCountByTeam = new Map();
  for(const s of aiExisting){
    aiCountByTeam.set(s.teamUid, (aiCountByTeam.get(s.teamUid) ?? 0) + 1);
  }
  const aiTeams = Object.values(career.teams)
    .filter(t => t && t.teamUid !== ownUid)
    .sort((a, b) => {
      const diff = (aiCountByTeam.get(a.teamUid) ?? 0) - (aiCountByTeam.get(b.teamUid) ?? 0);
      if(diff !== 0) return diff;
      return hashSeed(`${career.careerUid}:${currentDate}:${a.teamUid}:ai-imp`)
        - hashSeed(`${career.careerUid}:${currentDate}:${b.teamUid}:ai-imp`);
    });

  for(const chosenTeam of aiTeams){
    if(teamActiveImportCount(career, chosenTeam.teamUid) >= RULES.weeklyImportsMax) continue;
    const budgetLimit = chosenTeam.payrollBudgets?.[year];
    const committed = payrollForYear(chosenTeam, year);
    const affordable = pool.filter(item => budgetLimit === undefined || committed + BigInt(item.ask) <= BigInt(budgetLimit));
    if(!affordable.length) continue;

    const topChoices = affordable.slice(0, Math.min(5, affordable.length));
    const candidate = topChoices[hashSeed(`${career.careerUid}:${currentDate}:${chosenTeam.teamUid}:pick`) % topChoices.length];
    const res = signInternationalImport(career, candidate.uid, {
      perSeasonPesos: candidate.ask,
      promisedRole: candidate.prefRole,
      exitClause: candidate.prefClause,
      performanceBonusPesos: 250000
    }, { teamUid: chosenTeam.teamUid, date: currentDate });
    return { career: res.career, signed: [res.signing] };
  }
  return { career, signed: [] };
}

export function validatedInternationalImportSignings(state, catalog, year){
  const entries = state.universe?.internationalImportSignings;
  const issue = { code: 'INTERNATIONAL_IMPORT_SIGNINGS', message: 'Las firmas de importados internacionales son inválidas.' };
  const owners = new Map();
  const baseUids = new Set(catalog.players.map(p => p.playerUid));
  const teams = new Set(catalog.teams.map(t => t.teamUid));
  if(entries !== undefined && !Array.isArray(entries)) return { issue };

  for(const entry of entries ?? []){
    if(!entry || typeof entry !== 'object' || Array.isArray(entry)
      || !['playerUid', 'teamUid', 'year', 'practiceThrough'].every(k => Object.hasOwn(entry, k))){
      return { issue };
    }
    const { playerUid, teamUid } = entry;
    const seed = POOL_BY_UID.get(playerUid);
    if(!seed || baseUids.has(playerUid) || owners.has(playerUid) || !teams.has(teamUid) || entry.year > year){
      return { issue };
    }
    const saved = Object.hasOwn(state.players, playerUid) ? state.players[playerUid] : null;
    if(!saved || saved.playerUid !== playerUid || saved.name !== seed.name || saved.type !== 'IMPORTADO_INTERNACIONAL'){
      return { issue };
    }
    owners.set(playerUid, teamUid);
  }
  return { owners };
}

export function processDailyImportContracts(career, currentDate){
  if(!career?.universe || !currentDate) return { career, alerts: [] };
  const signings = Array.isArray(career.universe.internationalImportSignings)
    ? career.universe.internationalImportSignings
    : [];
  const ownUid = career.manager?.currentTeamUid;
  const alerts = [];
  let nextCareer = career;
  const existingMsgs = new Set((career.universe.inbox?.messages ?? []).map(m => m.id));

  for(const s of signings){
    if(s.teamUid !== ownUid) continue;
    const player = career.players?.[s.playerUid];
    if(!player || player.retired) continue;
    const contract = career.teams?.[s.teamUid]?.rosterContracts?.[s.playerUid]?.at(-1);
    const clause = contract?.exitClause ?? player.importProfile?.exitClause ?? player.importProfile?.prefClause ?? 'FULL_SEASON';
    const signedAt = contract?.signedDate || s.practiceThrough || career.universe.currentDate || career.universe?.rosterCalendar?.[0]?.date || '2026-10-16';
    const daysElapsed = Math.max(0, Math.round((Date.parse(currentDate) - Date.parse(signedAt)) / 86400000));

    if(clause === 'THIRTY_DAY' && daysElapsed >= 25 && daysElapsed <= 32){
      const msgId = `msg_imp_30d_${s.playerUid}`;
      if(!existingMsgs.has(msgId)){
        alerts.push({ playerUid: s.playerUid, kind: 'THIRTY_DAY_RENEWAL' });
        nextCareer = {
          ...nextCareer,
          universe: {
            ...nextCareer.universe,
            inbox: {
              ...(nextCareer.universe.inbox ?? { messages: [] }),
              messages: [
                {
                  id: msgId,
                  date: currentDate,
                  category: 'contracts',
                  priority: 'urgent',
                  sender: 'Agencia Internacional',
                  subject: `Contrato de 30 días por vencer: ${player.name}`,
                  body: `El contrato invernal de 30 días de ${player.name} está próximo a vencer (${daysElapsed}/30 días). Puedes renovarlo o buscar un nuevo refuerzo en el pool.`,
                  read: false,
                  resolved: false
                },
                ...(nextCareer.universe.inbox?.messages ?? [])
              ]
            }
          }
        };
      }
    }

    if((clause === 'MLB_OUT_DEC' || clause === 'ASIA_MEX_OUT') && currentDate >= '2026-12-10'){
      const msgId = `msg_imp_exit_${s.playerUid}`;
      if(!existingMsgs.has(msgId)){
        alerts.push({ playerUid: s.playerUid, kind: clause });
        const dest = clause === 'ASIA_MEX_OUT' ? 'Asia / México' : 'MLB';
        nextCareer = {
          ...nextCareer,
          universe: {
            ...nextCareer.universe,
            inbox: {
              ...(nextCareer.universe.inbox ?? { messages: [] }),
              messages: [
                {
                  id: msgId,
                  date: currentDate,
                  category: 'contracts',
                  priority: 'urgent',
                  sender: 'Representante Internacional',
                  subject: `Alerta de cláusula de salida (${dest}): ${player.name}`,
                  body: `${player.name} recibió sondeos desde ${dest} y podría activar su cláusula de salida en 5 días. Prepara un reemplazo en el mercado de importados.`,
                  read: false,
                  resolved: false
                },
                ...(nextCareer.universe.inbox?.messages ?? [])
              ]
            }
          }
        };
      }
    }
  }
  return { career: nextCareer, alerts };
}
