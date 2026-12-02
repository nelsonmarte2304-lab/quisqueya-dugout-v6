const NEUTRAL_MODIFIERS = Object.freeze({
  baseMoraleMultiplier: 1,
  veteranLeadershipBonus: 0,
  teamTalkMultiplier: 1,
  mlbNegotiationDiscount: 0,
  youthProgressionMultiplier: 1,
  rookieClutchShift: 0,
  scoutingErrorMargin: 4,
  platoonMultiplier: 1,
  absZoneReadBonus: 0,
  pitcherStaminaDrainMultiplier: 1,
  bullpenWarmupSpeedMultiplier: 1,
  moundVisitControlMultiplier: 1,
  freeAgentImportCostMultiplier: 1,
  tradeDispositionBonus: 0,
  draftPotVisibility: false,
  injuryRiskMultiplier: 1,
  fatigueAccumulationMultiplier: 1,
  dailyRecoveryMultiplier: 1,
  baserunningSpeedMultiplier: 1
});

export const MANAGER_BACKGROUNDS = Object.freeze([
  Object.freeze({
    id: 'ex_pelotero_estrella',
    title: 'Ex-Pelotero Estrella',
    icon: '⭐',
    boostsSummary: Object.freeze([
      '+12% moral base y liderazgo con veteranos/estrellas',
      'Mayor efectividad en charlas de equipo',
      '+10% facilidad para convencer jugadores con estatus MLB'
    ]),
    modifiers: Object.freeze({
      ...NEUTRAL_MODIFIERS,
      baseMoraleMultiplier: 1.12,
      veteranLeadershipBonus: 3,
      teamTalkMultiplier: 1.25,
      mlbNegotiationDiscount: 0.10
    })
  }),
  Object.freeze({
    id: 'manager_ligas_menores',
    title: 'Mánager de Ligas Menores',
    icon: '🌱',
    boostsSummary: Object.freeze([
      '+25% velocidad de desarrollo en jugadores jóvenes (<= 23 años y novatos del Draft)',
      'Mayor rendimiento de rookies en momentos clave'
    ]),
    modifiers: Object.freeze({
      ...NEUTRAL_MODIFIERS,
      youthProgressionMultiplier: 1.25,
      rookieClutchShift: 0.025
    })
  }),
  Object.freeze({
    id: 'analista_sabermetria',
    title: 'Analista de Sabermetría',
    icon: '📊',
    boostsSummary: Object.freeze([
      'Scouting y evaluación real de atributos al instante (sin margen de error oculto)',
      '+10% efectividad en ventajas de platoon (Z vs. D)',
      'Mejor lectura de zona en Retos ABS'
    ]),
    modifiers: Object.freeze({
      ...NEUTRAL_MODIFIERS,
      scoutingErrorMargin: 0,
      platoonMultiplier: 1.10,
      absZoneReadBonus: 0.15
    })
  }),
  Object.freeze({
    id: 'ex_receptor_coach_pitcheo',
    title: 'Ex-Receptor / Coach de Pitcheo',
    icon: '🧤',
    boostsSummary: Object.freeze([
      '-10% desgaste de stamina en lanzadores',
      '+15% velocidad de calentamiento en el bullpen',
      'Mayor bono de control al realizar visitas al montículo'
    ]),
    modifiers: Object.freeze({
      ...NEUTRAL_MODIFIERS,
      pitcherStaminaDrainMultiplier: 0.90,
      bullpenWarmupSpeedMultiplier: 1.15,
      moundVisitControlMultiplier: 1.35
    })
  }),
  Object.freeze({
    id: 'scout_internacional',
    title: 'Scout Internacional',
    icon: '🌎',
    boostsSummary: Object.freeze([
      '-12% costo salarial al firmar agentes libres e importados',
      'Mejor disposición inicial de los GM rivales en negociaciones de trades',
      'Visibilidad extra de potencial (POT) en todos los Drafts'
    ]),
    modifiers: Object.freeze({
      ...NEUTRAL_MODIFIERS,
      freeAgentImportCostMultiplier: 0.88,
      tradeDispositionBonus: 0.10,
      draftPotVisibility: true
    })
  }),
  Object.freeze({
    id: 'preparador_fisico',
    title: 'Preparador Físico',
    icon: '⚡',
    boostsSummary: Object.freeze([
      '-20% probabilidad de lesiones musculares y fatiga acumulada en el roster',
      '+15% velocidad de recuperación diaria de energía/stamina en lanzadores y jugadores de posición',
      '+5% bono en velocidad y corrido de bases'
    ]),
    modifiers: Object.freeze({
      ...NEUTRAL_MODIFIERS,
      injuryRiskMultiplier: 0.80,
      fatigueAccumulationMultiplier: 0.80,
      dailyRecoveryMultiplier: 1.15,
      baserunningSpeedMultiplier: 1.05
    })
  })
]);

export const BALANCED_MANAGER_BACKGROUND = Object.freeze({
  id: 'equilibrado',
  title: 'Perfil Equilibrado',
  icon: '⚾',
  isDefault: true,
  boostsSummary: Object.freeze([
    'Perfil equilibrado de partida heredada (sin bonificaciones especializadas; puedes elegir tu trasfondo una sola vez)'
  ]),
  modifiers: NEUTRAL_MODIFIERS
});

export const MANAGER_BACKGROUNDS_BY_ID = Object.freeze(
  Object.fromEntries(
    [...MANAGER_BACKGROUNDS, BALANCED_MANAGER_BACKGROUND].map(bg => [bg.id, bg])
  )
);

export const VALID_MANAGER_BACKGROUND_IDS = new Set(Object.keys(MANAGER_BACKGROUNDS_BY_ID));

export function isValidManagerBackground(id) {
  return typeof id === 'string' && VALID_MANAGER_BACKGROUND_IDS.has(id);
}

export function resolveManagerBackground(backgroundIdOrTitle, { strict = false } = {}) {
  if (backgroundIdOrTitle === null || backgroundIdOrTitle === undefined || backgroundIdOrTitle === '') {
    return BALANCED_MANAGER_BACKGROUND;
  }
  const key = String(backgroundIdOrTitle).trim();
  if (!key) return BALANCED_MANAGER_BACKGROUND;
  if (Object.hasOwn(MANAGER_BACKGROUNDS_BY_ID, key)) {
    return MANAGER_BACKGROUNDS_BY_ID[key];
  }
  const byTitle = [...MANAGER_BACKGROUNDS, BALANCED_MANAGER_BACKGROUND].find(
    bg => bg.title.toLowerCase() === key.toLowerCase()
  );
  if (byTitle) return byTitle;
  if (strict) throw Error('Trasfondo de mánager inválido.');
  return BALANCED_MANAGER_BACKGROUND;
}

export function createManagerProfile(managerName, backgroundId = null) {
  const name = String(managerName ?? '').trim() || 'Dirigente LIDOM';
  const bg = resolveManagerBackground(backgroundId, {
    strict: backgroundId !== null && backgroundId !== undefined && backgroundId !== ''
  });
  const isBalanced = bg.id === 'equilibrado';
  return {
    name,
    backgroundId: bg.id,
    backgroundTitle: bg.title,
    icon: bg.icon,
    boostsSummary: [...bg.boostsSummary],
    modifiers: { ...bg.modifiers },
    canSelectOnce: isBalanced
  };
}

export function readManagerProfile(career) {
  const fallbackName = career?.manager?.name ?? 'Dirigente LIDOM';
  const raw = career?.managerProfile;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createManagerProfile(fallbackName, 'equilibrado');
  }
  const bg = resolveManagerBackground(raw.backgroundId ?? raw.backgroundTitle);
  const name = String(raw.name ?? fallbackName).trim() || fallbackName;
  const isBalanced = bg.id === 'equilibrado';
  return {
    name,
    backgroundId: bg.id,
    backgroundTitle: bg.title,
    icon: bg.icon,
    boostsSummary: [...bg.boostsSummary],
    modifiers: { ...bg.modifiers },
    canSelectOnce: raw.canSelectOnce !== undefined ? Boolean(raw.canSelectOnce) : isBalanced
  };
}

export function ensureManagerProfile(career) {
  if (!career || typeof career !== 'object') return career;
  const current = career.managerProfile;
  if (current && typeof current === 'object' && isValidManagerBackground(current.backgroundId)) {
    return career;
  }
  return {
    ...career,
    managerProfile: readManagerProfile(career)
  };
}

export function playerEffectiveAge(player, seasonLabel = '') {
  if (!player) return null;
  if (Number.isFinite(player.age)) return player.age;
  const baseAge = player?.legacyRatings?.age;
  if (!Number.isFinite(baseAge)) return null;
  const yearMatch = String(seasonLabel ?? '').match(/\d{4}/);
  const currentYear = yearMatch ? Number(yearMatch[0]) : 2024;
  return baseAge + Math.max(0, currentYear - 2024);
}

export function isYoungOrDraftRookie(player, seasonLabel = '') {
  if (!player) return false;
  if (player.type === 'NOVATO_DRAFT' || String(player.playerUid ?? '').startsWith('rookie_')) {
    return true;
  }
  const age = playerEffectiveAge(player, seasonLabel);
  return age !== null && age <= 23;
}

export function isVeteranOrStar(player, ovr = null, seasonLabel = '') {
  if (!player) return false;
  const effectiveOvr = Number.isFinite(ovr) ? ovr : player?.legacyRatings?.ovr;
  if (Number.isFinite(effectiveOvr) && effectiveOvr >= 76) return true;
  const age = playerEffectiveAge(player, seasonLabel);
  return age !== null && age >= 30;
}

export function hasMlbStatus(player, ovr = null) {
  if (!player) return false;
  const effectiveOvr = Number.isFinite(ovr) ? ovr : (player?.ovr ?? player?.legacyRatings?.ovr);
  if (Number.isFinite(effectiveOvr) && effectiveOvr >= 75) return true;
  if (player.prefClause === 'MLB_OUT_DEC') return true;
  const bgText = String(player.bg ?? player.level ?? player.importProfile?.background ?? '');
  return /MLB|AAA|Triple-A/i.test(bgText);
}

export function assignLegacyManagerBackground(career, backgroundId) {
  if (!career || typeof career !== 'object') throw Error('No hay una carrera activa.');
  const current = readManagerProfile(career);
  if (!current.canSelectOnce && current.backgroundId !== 'equilibrado') {
    throw Error('El trasfondo de mánager ya fue seleccionado para esta carrera.');
  }
  const bg = resolveManagerBackground(backgroundId, { strict: true });
  if (bg.id === 'equilibrado') {
    throw Error('Selecciona uno de los 6 perfiles de experiencia pasada.');
  }
  const nextProfile = {
    ...createManagerProfile(career.manager?.name ?? current.name, bg.id),
    canSelectOnce: false
  };

  let nextPlayers = career.players;
  if (nextProfile.modifiers.baseMoraleMultiplier > 1 && career.teams && career.players) {
    const ownTeam = career.teams[career.manager?.currentTeamUid];
    if (ownTeam) {
      const seasonLabel = career.universe?.seasonLabel ?? '';
      const updatedPlayers = { ...career.players };
      let changed = false;
      for (const uid of ownTeam.candidatePlayerUids ?? []) {
        const p = updatedPlayers[uid];
        if (!p || p.retired) continue;
        const baseMorale = Number.isFinite(p.moral) ? p.moral : 68;
        const boosted = Math.min(
          100,
          Math.max(0, Math.round(baseMorale * nextProfile.modifiers.baseMoraleMultiplier) + (isVeteranOrStar(p, null, seasonLabel) ? nextProfile.modifiers.veteranLeadershipBonus : 0))
        );
        if (boosted !== p.moral) {
          updatedPlayers[uid] = { ...p, moral: boosted };
          changed = true;
        }
      }
      if (changed) nextPlayers = updatedPlayers;
    }
  }

  return {
    ...career,
    players: nextPlayers,
    managerProfile: nextProfile
  };
}

export function evaluatePlayerScouting(playerUid, ratingValue, career) {
  const { modifiers } = readManagerProfile(career);
  const margin = modifiers.scoutingErrorMargin ?? 4;
  if (!Number.isFinite(ratingValue)) {
    return {
      playerUid,
      exact: margin === 0,
      errorMargin: margin,
      reportedValue: null,
      minValue: null,
      maxValue: null,
      label: margin === 0 ? 'Evaluación exacta (Sabermetría · ±0)' : `Estimación de scouting (±${margin})`
    };
  }
  const val = Math.round(ratingValue);
  if (margin === 0) {
    return {
      playerUid,
      exact: true,
      errorMargin: 0,
      reportedValue: val,
      minValue: val,
      maxValue: val,
      label: 'Evaluación exacta (Sabermetría · ±0)'
    };
  }
  return {
    playerUid,
    exact: false,
    errorMargin: margin,
    reportedValue: val,
    minValue: Math.max(1, val - margin),
    maxValue: Math.min(99, val + margin),
    label: `Estimación de scouting (±${margin})`
  };
}

export function evaluateAbsChallenge(pitch, career) {
  const { modifiers } = readManagerProfile(career);
  const bonus = modifiers.absZoneReadBonus ?? 0;
  const accuracy = Math.min(0.95, 0.62 + bonus);
  const locRoll = Number.isFinite(pitch?.rolls?.[1]) ? pitch.rolls[1] : 0.5;
  const zoneProb = Number.isFinite(pitch?.locationProbability) ? pitch.locationProbability : 0.5;
  const borderline = Math.abs(locRoll - zoneProb) <= 0.08;
  const inZone = pitch?.actualZone === 'IN_ZONE';
  return {
    accuracy: Math.round(accuracy * 100) / 100,
    bonusApplied: bonus,
    borderline,
    inZone,
    recommendation: borderline ? (bonus > 0 ? 'Lectura ABS favorable: zona límite detectada' : 'Zona límite (margen incierto)') : (inZone ? 'En zona' : 'Fuera de zona')
  };
}

export function draftPotentialScoutReport(prospect, career) {
  const { modifiers } = readManagerProfile(career);
  const exact = Boolean(modifiers.draftPotVisibility);
  const pot = prospect?.potential ?? prospect?.legacyRatings?.potential ?? null;
  const ceilingTier = pot === null ? 'Desconocido'
    : pot >= 88 ? 'Techo Estrella LIDOM/MLB'
    : pot >= 78 ? 'Titular Regular'
    : 'Profundidad / Proyecto';
  return {
    exact,
    potential: pot,
    ceilingTier,
    displayLabel: exact && pot !== null
      ? `POT ${pot} (${ceilingTier})`
      : pot !== null
        ? `POT ~${Math.max(40, pot - 3)}–${Math.min(99, pot + 3)}`
        : 'POT por evaluar'
  };
}
