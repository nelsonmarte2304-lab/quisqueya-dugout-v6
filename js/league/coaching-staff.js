import {seasonYear} from './calendar-seasons.js';
import {payrollBudgetYears} from './roster-contracts.js';

export const COACHING_ROLES = Object.freeze([
  {
    id: 'pitching',
    title: 'Coach de Pitcheo',
    short: 'Pitcheo',
    impactSummary: 'Mejora el control en la zona, acelera el calentamiento del bullpen y la recuperación de abridores.'
  },
  {
    id: 'hitting',
    title: 'Coach de Bateo',
    short: 'Bateo',
    impactSummary: 'Potencia el contacto, la disciplina en el plato y el aprovechamiento de ventaja platoon.'
  },
  {
    id: 'bench',
    title: 'Coach de Banca',
    short: 'Banca',
    impactSummary: 'Aporta lectura táctica, corrido de bases y estabilidad anímica en el clubhouse.'
  },
  {
    id: 'trainer',
    title: 'Preparador Físico (Trainer)',
    short: 'Físico',
    impactSummary: 'Reduce el riesgo de lesiones musculares y acelera la recuperación física diaria.'
  }
]);

const COACH_NAMES = Object.freeze({
  pitching: [
    'Wellington Cepeda', 'José Rosado', 'Ramón Martínez', 'Rafael Chaves',
    'Manny García', 'Julio Rangel', 'Leo Mazzone Jr.', 'Héctor Berrios',
    'Pedro Martínez Jr.', 'Octavio Dotel'
  ],
  hitting: [
    'Manny Acta', 'Luis Ortiz', 'Edgar Martínez Jr.', 'Julio Franco',
    'Tony Peña Jr.', 'Moisés Alou', 'Chili Davis Jr.', 'Carlos Febles',
    'Vladimir Guerrero Sr.', 'David Ortiz Jr.'
  ],
  bench: [
    'Fermín Sánchez', 'Ramón Santiago', 'Joel Noboa', 'Luis Rojas',
    'Audo Vicente', 'José Offerman', 'Gilbert Gómez', 'Lino Rivera',
    'Manny Alexander', 'Tony Peña'
  ],
  trainer: [
    'Dr. Iván Gómez', 'Carlos Villalona', 'Rafael Polanco', 'Manuel Tejeda',
    'Luis Castillo Físico', 'Kelvin Peña', 'Ramón Santana', 'Héctor Cruz',
    'Dr. Mateo Reyes', 'Víctor Almonte'
  ]
});

const SPECIALTIES = Object.freeze({
  pitching: ['Control y Comando', 'Desarrollo de Relevo', 'Mecánica de Abridores', 'Secuencia y Repertorio'],
  hitting: ['Disciplina y OBP', 'Contacto Situacional', 'Poder y Ángulo', 'Ajuste vs Zurdos/Derechos'],
  bench: ['Manejo de Juego Cerrado', 'Corrido Agresivo', 'Liderazgo de Dugout', 'Scouting Rival'],
  trainer: ['Prevención Muscular', 'Recuperación Rápida', 'Carga de Bullpen', 'Rehabilitación Física']
});

function hashStr(str){
  let h = 2166136261;
  for(let i = 0; i < str.length; i++){
    h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  }
  return (h >>> 0) || 1;
}

function clamp(v, min, max){
  return Math.max(min, Math.min(max, v));
}

function buildCoachBonuses(role, ovr){
  const tier = clamp((ovr - 60) / 32, 0, 1);
  if(role === 'pitching'){
    return {
      pitchControlBonus: Math.round((0.015 + tier * 0.045) * 1000) / 1000,
      bullpenWarmupMult: Math.round((1.06 + tier * 0.22) * 100) / 100,
      starterRecoveryBonus: Math.round((0.03 + tier * 0.08) * 1000) / 1000
    };
  }
  if(role === 'hitting'){
    return {
      contactBonus: Math.round((0.015 + tier * 0.045) * 1000) / 1000,
      disciplineBonus: Math.round((0.012 + tier * 0.038) * 1000) / 1000,
      trainingGrowthBonus: Math.round((0.05 + tier * 0.15) * 100) / 100
    };
  }
  if(role === 'bench'){
    return {
      tacticalBonus: Math.round((0.015 + tier * 0.045) * 1000) / 1000,
      baserunningBonus: Math.round((0.015 + tier * 0.045) * 1000) / 1000,
      moraleStability: Math.round(1 + tier * 3)
    };
  }
  return {
    injuryRiskReduction: Math.round((0.06 + tier * 0.16) * 1000) / 1000,
    dailyRecoveryBonus: Math.round((0.05 + tier * 0.14) * 1000) / 1000
  };
}

export function coachBonusLabel(coach){
  if(!coach?.bonuses) return '';
  const b = coach.bonuses;
  if(coach.role === 'pitching'){
    return `+${Math.round((b.pitchControlBonus ?? 0) * 100)}% Control · +${Math.round(((b.bullpenWarmupMult ?? 1) - 1) * 100)}% Calentamiento`;
  }
  if(coach.role === 'hitting'){
    return `+${Math.round((b.contactBonus ?? 0) * 100)}% Contacto · +${Math.round((b.trainingGrowthBonus ?? 0) * 100)}% Desarrollo`;
  }
  if(coach.role === 'bench'){
    return `+${Math.round((b.tacticalBonus ?? 0) * 100)}% Táctica · +${b.moraleStability ?? 1} Estabilidad Moral`;
  }
  return `-${Math.round((b.injuryRiskReduction ?? 0) * 100)}% Lesiones · +${Math.round((b.dailyRecoveryBonus ?? 0) * 100)}% Recuperación`;
}

function makeCoachCandidate(role, idx, seedBase){
  const names = COACH_NAMES[role];
  const specs = SPECIALTIES[role];
  const name = names[idx % names.length];
  const h = hashStr(`${seedBase}:${role}:${idx}:${name}`);
  const ovr = 64 + (h % 27); // 64..90
  const stars = clamp(Math.round((ovr - 58) / 7), 1, 5);
  const salaryPesos = Math.round((360000 + (ovr - 62) * 34000) / 10000) * 10000;
  return {
    coachId: `coach_${role}_${idx}_${(h % 9000) + 1000}`,
    name,
    role,
    ovr,
    stars,
    specialty: specs[h % specs.length],
    salaryPesos,
    yearsRemaining: 1 + (h % 2),
    bonuses: buildCoachBonuses(role, ovr)
  };
}

export function generateCoachingPool(career, year = null){
  const y = year ?? seasonYear(career?.universe?.seasonLabel);
  const seedBase = `${career?.careerUid ?? 'qd'}:${y}`;
  const pool = [];
  for(const r of COACHING_ROLES){
    for(let i = 0; i < COACH_NAMES[r.id].length; i++){
      pool.push(makeCoachCandidate(r.id, i, seedBase));
    }
  }
  return pool;
}

export function teamCoachingStaff(team, career = null){
  if(team?.coachingStaff && typeof team.coachingStaff === 'object'){
    return team.coachingStaff;
  }
  const teamUid = team?.teamUid ?? 'team_licey';
  const y = seasonYear(career?.universe?.seasonLabel);
  const staff = {};
  for(const r of COACHING_ROLES){
    const h = hashStr(`${teamUid}:${r.id}:${y}`);
    const base = makeCoachCandidate(r.id, h % 4, `${teamUid}:${y}`);
    staff[r.id] = {
      ...base,
      ovr: clamp(68 + (h % 14), 66, 82),
      stars: 3,
      salaryPesos: 480000,
      yearsRemaining: 1,
      bonuses: buildCoachBonuses(r.id, clamp(68 + (h % 14), 66, 82))
    };
  }
  return staff;
}

export function coachingPoolForCareer(career){
  const assignedNames = new Set(
    Object.values(career?.teams ?? {}).flatMap(t =>
      Object.values(teamCoachingStaff(t, career)).filter(Boolean).map(c => c.name)
    )
  );
  const stored = Array.isArray(career?.universe?.coachingPool)
    ? career.universe.coachingPool
    : generateCoachingPool(career);
  return stored.filter(c => c && !assignedNames.has(c.name));
}

export function coachingStaffBonuses(career, teamUid){
  const team = career?.teams?.[teamUid];
  if(!team?.coachingStaff || typeof team.coachingStaff !== 'object'){
    return {
      pitchControlBonus: 0,
      bullpenWarmupMult: 1,
      starterRecoveryBonus: 0,
      contactBonus: 0,
      disciplineBonus: 0,
      trainingGrowthBonus: 0,
      tacticalBonus: 0,
      baserunningBonus: 0,
      moraleStability: 0,
      injuryRiskReduction: 0,
      dailyRecoveryBonus: 0
    };
  }
  const staff = team.coachingStaff;
  const p = staff.pitching?.bonuses ?? {};
  const h = staff.hitting?.bonuses ?? {};
  const b = staff.bench?.bonuses ?? {};
  const t = staff.trainer?.bonuses ?? {};
  return {
    pitchControlBonus: p.pitchControlBonus ?? 0,
    bullpenWarmupMult: p.bullpenWarmupMult ?? 1,
    starterRecoveryBonus: p.starterRecoveryBonus ?? 0,
    contactBonus: h.contactBonus ?? 0,
    disciplineBonus: h.disciplineBonus ?? 0,
    trainingGrowthBonus: h.trainingGrowthBonus ?? 0,
    tacticalBonus: b.tacticalBonus ?? 0,
    baserunningBonus: b.baserunningBonus ?? 0,
    moraleStability: b.moraleStability ?? 0,
    injuryRiskReduction: t.injuryRiskReduction ?? 0,
    dailyRecoveryBonus: t.dailyRecoveryBonus ?? 0
  };
}

export function coachingStaffPayroll(team, career = null){
  const staff = teamCoachingStaff(team, career);
  return Object.values(staff).filter(Boolean).reduce((sum, c) => sum + (c.salaryPesos ?? 0), 0);
}

export function hireCoach(career, coachId){
  if(!career?.universe) throw Error('Abre una carrera activa para contratar cuerpo técnico.');
  const ownUid = career.manager.currentTeamUid;
  const team = career.teams?.[ownUid];
  if(!team) throw Error('Franquicia no encontrada.');

  const pool = coachingPoolForCareer(career);
  const candidate = pool.find(c => c.coachId === coachId);
  if(!candidate) throw Error('Ese candidato ya no está disponible en el mercado de coaches.');

  const currentStaff = { ...teamCoachingStaff(team, career) };
  const existing = currentStaff[candidate.role];
  const severance = existing ? Math.round((existing.salaryPesos ?? 0) * 0.5) : 0;
  const year = seasonYear(career?.universe?.seasonLabel) ?? 2026;
  const budget = Number(team.payrollBudgets?.[year] ?? 0);
  const totalCost = candidate.salaryPesos + severance;
  if(budget < totalCost){
    throw Error(`Presupuesto insuficiente para contratar a ${candidate.name} (requiere RD$ ${totalCost.toLocaleString('es-DO')}).`);
  }

  const nextBudgets = { ...(team.payrollBudgets ?? {}) };
  for(const y of payrollBudgetYears(year)){
    if(Number.isFinite(nextBudgets[y])) nextBudgets[y] = Math.max(0, nextBudgets[y] - totalCost);
  }
  currentStaff[candidate.role] = { ...candidate };
  const nextPool = pool.filter(c => c.coachId !== coachId);
  const nextTeam = {
    ...team,
    coachingStaff: currentStaff,
    payrollBudgets: nextBudgets,
    coachingStaffSpendPesos: (team.coachingStaffSpendPesos ?? 0) + totalCost
  };

  return {
    career: {
      ...career,
      teams: { ...career.teams, [ownUid]: nextTeam },
      universe: { ...career.universe, coachingPool: nextPool }
    },
    hired: candidate,
    severance
  };
}

export function fireCoach(career, roleId){
  if(!career?.universe) throw Error('Abre una carrera activa.');
  const ownUid = career.manager.currentTeamUid;
  const team = career.teams?.[ownUid];
  if(!team) throw Error('Franquicia no encontrada.');

  const currentStaff = { ...teamCoachingStaff(team, career) };
  const existing = currentStaff[roleId];
  if(!existing) throw Error('Ese puesto del cuerpo técnico ya está vacante.');

  const severance = Math.round((existing.salaryPesos ?? 0) * 0.5);
  currentStaff[roleId] = null;
  const nextTeam = {
    ...team,
    coachingStaff: currentStaff,
    coachingStaffSpendPesos: (team.coachingStaffSpendPesos ?? 0) + severance
  };

  return {
    career: {
      ...career,
      teams: { ...career.teams, [ownUid]: nextTeam }
    },
    fired: existing,
    severance
  };
}

export function renewCoach(career, roleId){
  if(!career?.universe) throw Error('Abre una carrera activa.');
  const ownUid = career.manager.currentTeamUid;
  const team = career.teams?.[ownUid];
  if(!team) throw Error('Franquicia no encontrada.');

  const currentStaff = { ...teamCoachingStaff(team, career) };
  const existing = currentStaff[roleId];
  if(!existing) throw Error('No hay coach contratado en ese puesto para renovar.');
  if((existing.yearsRemaining ?? 1) >= 3) throw Error(`${existing.name} ya tiene contrato máximo (3 temporadas).`);

  currentStaff[roleId] = {
    ...existing,
    yearsRemaining: (existing.yearsRemaining ?? 1) + 1
  };
  return {
    career: {
      ...career,
      teams: { ...career.teams, [ownUid]: { ...team, coachingStaff: currentStaff } }
    },
    renewed: currentStaff[roleId]
  };
}

export function advanceCoachingStaffSeason(career){
  if(!career?.teams) return career;
  const nextYear = seasonYear(career?.universe?.seasonLabel);
  const nextTeams = {};
  let pool = generateCoachingPool(career, nextYear);

  for(const [uid, team] of Object.entries(career.teams)){
    const staff = { ...teamCoachingStaff(team, career) };
    const isOwn = uid === career.manager?.currentTeamUid;
    for(const r of COACHING_ROLES){
      const cur = staff[r.id];
      if(cur){
        const rem = (cur.yearsRemaining ?? 1) - 1;
        if(rem > 0){
          staff[r.id] = { ...cur, yearsRemaining: rem };
        }else if(!isOwn){
          // IA contrata reemplazo o renueva automáticamente
          const replacement = pool.find(c => c.role === r.id);
          if(replacement){
            staff[r.id] = { ...replacement };
            pool = pool.filter(c => c.coachId !== replacement.coachId);
          }else{
            staff[r.id] = { ...cur, yearsRemaining: 1 };
          }
        }else{
          staff[r.id] = null;
        }
      }else if(!isOwn){
        const replacement = pool.find(c => c.role === r.id);
        if(replacement){
          staff[r.id] = { ...replacement };
          pool = pool.filter(c => c.coachId !== replacement.coachId);
        }
      }
    }
    nextTeams[uid] = { ...team, coachingStaff: staff };
  }

  return {
    ...career,
    teams: nextTeams,
    universe: { ...career.universe, coachingPool: pool }
  };
}
