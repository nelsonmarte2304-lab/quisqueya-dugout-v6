export const VALID_DEFENSIVE_FORMATIONS = Object.freeze([
  'NORMAL',
  'INFIELD_IN',
  'DOUBLE_PLAY',
  'GUARD_LINES'
]);

export const INFIELD_ROLES = Object.freeze(['1B', '2B', 'SS', '3B']);
export const OUTFIELD_ROLES = Object.freeze(['LF', 'CF', 'RF']);

const pt = (dx, dy) => Object.freeze({ dx, dy });

export const DEFENSIVE_FORMATIONS = Object.freeze({
  NORMAL: Object.freeze({
    id: 'NORMAL',
    label: 'Normal',
    shortLabel: 'Normal',
    infieldLabel: 'Normal',
    outfieldLabel: 'Normal',
    description: 'Colocación estándar equilibrada.',
    infieldOffsets: Object.freeze({}),
    outfieldOffsets: Object.freeze({})
  }),
  INFIELD_IN: Object.freeze({
    id: 'INFIELD_IN',
    label: 'Infield Adentro',
    shortLabel: 'Cuadro Cerrado',
    infieldLabel: 'Infield Adentro',
    outfieldLabel: 'Jardín Adelantado',
    description: 'Infield: ideal con corredor en 3ra y <2 outs; corta la carrera en el plato en rodados suaves, pero abre huecos ante batazos fuertes. Jardín adelantado: más líneas atrapadas, más elevados que caen.',
    infieldOffsets: Object.freeze({ '1B': pt(-34, 20), '2B': pt(-6, 34), SS: pt(6, 34), '3B': pt(34, 20) }),
    outfieldOffsets: Object.freeze({ LF: pt(6, 14), CF: pt(0, 14), RF: pt(-6, 14) })
  }),
  DOUBLE_PLAY: Object.freeze({
    id: 'DOUBLE_PLAY',
    label: 'Profundo / Doble Play',
    shortLabel: 'Doble Play',
    infieldLabel: 'Doble Play',
    outfieldLabel: 'Jardín Profundo',
    description: 'Infield: SS y 2B cerca de segunda para maximizar la doble matanza con corredor en primera. Jardín profundo: menos dobles/triples por encima de la cabeza.',
    infieldOffsets: Object.freeze({ SS: pt(24, -8), '2B': pt(-24, -8), '3B': pt(8, -10), '1B': pt(-8, 6) }),
    outfieldOffsets: Object.freeze({ LF: pt(-4, -14), CF: pt(0, -14), RF: pt(4, -14) })
  }),
  GUARD_LINES: Object.freeze({
    id: 'GUARD_LINES',
    label: 'Cuidar las Líneas',
    shortLabel: 'Cuidar Líneas',
    infieldLabel: 'Cuidar las Líneas',
    outfieldLabel: 'Cuidar las Líneas',
    description: 'Cierra a 1B/3B y a LF/RF hacia las rayas de foul para evitar dobles extrabases por las esquinas.',
    infieldOffsets: Object.freeze({ '1B': pt(-16, 12), '3B': pt(16, 12) }),
    outfieldOffsets: Object.freeze({ LF: pt(-36, 0), RF: pt(36, 0) })
  })
});

export function isValidDefensiveFormation(id) {
  return typeof id === 'string' && VALID_DEFENSIVE_FORMATIONS.includes(id);
}

export function normalizeDefensiveFormation(id) {
  return isValidDefensiveFormation(id) ? id : 'NORMAL';
}

/** Acepta 'ID' (aplica a infield y outfield) o {infield,outfield}. Siempre devuelve {infield,outfield}. */
export function normalizeFormationSetup(setup) {
  if (typeof setup === 'string') {
    const id = normalizeDefensiveFormation(setup);
    return { infield: id, outfield: id };
  }
  return {
    infield: normalizeDefensiveFormation(setup?.infield),
    outfield: normalizeDefensiveFormation(setup?.outfield)
  };
}

export function isValidFormationSetup(setup) {
  if (typeof setup === 'string') return isValidDefensiveFormation(setup);
  return Boolean(setup) && typeof setup === 'object'
    && isValidDefensiveFormation(setup.infield) && isValidDefensiveFormation(setup.outfield);
}

export function isNeutralFormationSetup(setup) {
  const s = normalizeFormationSetup(setup);
  return s.infield === 'NORMAL' && s.outfield === 'NORMAL';
}

/** Mantiene a los defensores dentro del territorio fair (líneas a 45° desde el home en 400,526). */
function keepInFair(role, point) {
  const margin = 10;
  const run = 526 - point.y;
  if (['1B', 'RF'].includes(role)) return { x: Math.min(point.x, 400 + run - margin), y: point.y };
  if (['3B', 'LF'].includes(role)) return { x: Math.max(point.x, 400 - run + margin), y: point.y };
  return point;
}

export function applyFormationToDefenderHome(baseHome, setup = 'NORMAL') {
  const { infield, outfield } = normalizeFormationSetup(setup);
  const inOffsets = DEFENSIVE_FORMATIONS[infield].infieldOffsets;
  const outOffsets = DEFENSIVE_FORMATIONS[outfield].outfieldOffsets;
  const result = {};
  for (const [role, base] of Object.entries(baseHome)) {
    const off = INFIELD_ROLES.includes(role) ? inOffsets[role] : OUTFIELD_ROLES.includes(role) ? outOffsets[role] : null;
    const moved = off ? { x: base.x + off.dx, y: base.y + off.dy } : { ...base };
    result[role] = INFIELD_ROLES.includes(role) || OUTFIELD_ROLES.includes(role) ? keepInFair(role, moved) : moved;
  }
  return result;
}

function groundModifiers(id, { bases = {}, outs = 0, trajectory = 'GROUND', exitVelocityMph = 85, sector = 'CENTER' }) {
  if (id === 'INFIELD_IN') {
    const softGround = trajectory === 'GROUND' && exitVelocityMph < 92;
    const hardGround = trajectory === 'GROUND' && exitVelocityMph >= 92;
    return {
      groundFieldingShift: softGround ? 0.05 : hardGround ? -0.10 : 0,
      dpShift: 0,
      dpMultiplier: 0.65,
      dpMaxCap: 0.33,
      cutAtHomeEligible: Boolean(softGround && bases?.third && outs < 2)
    };
  }
  if (id === 'DOUBLE_PLAY') {
    const dpReady = Boolean(bases?.first && outs <= 1);
    return {
      groundFieldingShift: dpReady ? 0.01 : -0.02,
      dpShift: dpReady ? 0.13 : 0,
      dpMultiplier: 1,
      dpMaxCap: 0.48,
      cutAtHomeEligible: false
    };
  }
  if (id === 'GUARD_LINES') {
    const downTheLine = sector === 'LEFT' || sector === 'RIGHT';
    return {
      groundFieldingShift: downTheLine ? 0.07 : -0.05,
      dpShift: 0,
      dpMultiplier: 1,
      dpMaxCap: 0.33,
      cutAtHomeEligible: false
    };
  }
  return { groundFieldingShift: 0, dpShift: 0, dpMultiplier: 1, dpMaxCap: 0.33, cutAtHomeEligible: false };
}

function airModifiers(id, { sector = 'CENTER' }) {
  if (id === 'INFIELD_IN') {
    return { lineFieldingShift: 0.04, flyFieldingShift: -0.06, cornerDoubleReduction: 0 };
  }
  if (id === 'DOUBLE_PLAY') {
    return { lineFieldingShift: -0.03, flyFieldingShift: 0.05, cornerDoubleReduction: 0 };
  }
  if (id === 'GUARD_LINES') {
    const downTheLine = sector === 'LEFT' || sector === 'RIGHT';
    return {
      lineFieldingShift: downTheLine ? 0.08 : -0.04,
      flyFieldingShift: downTheLine ? 0.01 : -0.03,
      cornerDoubleReduction: downTheLine ? 0.48 : 0
    };
  }
  return { lineFieldingShift: 0, flyFieldingShift: 0, cornerDoubleReduction: 0 };
}

/** Infield controla rodados/doble play/corte en home; Outfield controla líneas, elevados y extrabases por las esquinas. */
export function defensiveFormationModifiers(setup = 'NORMAL', ctx = {}) {
  const { infield, outfield } = normalizeFormationSetup(setup);
  return {
    formationId: infield,
    infield,
    outfield,
    ...groundModifiers(infield, ctx),
    ...airModifiers(outfield, ctx)
  };
}
