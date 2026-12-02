import {
  isVeteranOrStar,
  isYoungOrDraftRookie,
  playerEffectiveAge,
  readManagerProfile
} from '../core/manager-profile.js';
import {careerStandings,careerSeasonResults,careerMatchId} from './career-games.js';
import {careerFinalSeries} from './final-series.js';
import {
  clampMorale,
  clubhouseChemistry,
  computeTeamTalkMoraleDelta,
  playerMoraleValue,
  teamRecentStreak
} from './player-morale.js';
import {readPressState} from './press-center.js';
import {isImportPlayer} from './rosters.js';
import {careerRoundRobin} from './round-robin.js';
import {tradePlayerOvr} from './trade-evaluation.js';

export const TEAM_MEETING_COOLDOWN_DAYS = 4;
export const INDIVIDUAL_TALK_COOLDOWN_DAYS = 3;

export const CLUBHOUSE_TALK_TONES = Object.freeze([
  Object.freeze({
    id: 'exigente',
    label: 'Exigente / Llamado de atención',
    badge: 'Firmeza',
    icon: '🔥',
    description: 'Sacudir el vestuario y exigir máxima responsabilidad en cada turno y lanzamiento.'
  }),
  Object.freeze({
    id: 'motivador',
    label: 'Motivador / Quitar presión',
    badge: 'Respaldo',
    icon: '💪',
    description: 'Liberar tensión, reforzar la confianza y recordar que el equipo cree en su talento.'
  }),
  Object.freeze({
    id: 'elogiar',
    label: 'Elogiar entrega',
    badge: 'Reconocimiento',
    icon: '👏',
    description: 'Destacar el esfuerzo diario, el profesionalismo y la actitud competitiva en el dugout.'
  }),
  Object.freeze({
    id: 'fundamentos',
    label: 'Pedir enfoque en fundamentos',
    badge: 'Disciplina',
    icon: '⚾',
    description: 'Volver a lo básico: atacar la zona, ejecutar jugadas de fundamento y jugar defensa limpia.'
  })
]);

const TONES_BY_ID = new Map(CLUBHOUSE_TALK_TONES.map(t => [t.id, t]));

export const LIDOM_RIVALRIES = Object.freeze({
  team_licey: Object.freeze({
    team_aguilas: 'Clásico LIDOM · Licey vs. Águilas',
    team_escogido: 'Clásico de la Capital · Licey vs. Escogido'
  }),
  team_aguilas: Object.freeze({
    team_licey: 'Clásico LIDOM · Águilas vs. Licey',
    team_gigantes: 'Clásico del Cibao · Águilas vs. Gigantes'
  }),
  team_escogido: Object.freeze({
    team_licey: 'Clásico de la Capital · Escogido vs. Licey'
  }),
  team_estrellas: Object.freeze({
    team_toros: 'Serie de la Caña · Estrellas vs. Toros'
  }),
  team_gigantes: Object.freeze({
    team_aguilas: 'Clásico del Cibao · Gigantes vs. Águilas'
  }),
  team_toros: Object.freeze({
    team_estrellas: 'Serie de la Caña · Toros vs. Estrellas'
  })
});

export function isEternalRivalMatchup(teamUidA, teamUidB){
  if(!teamUidA || !teamUidB || teamUidA === teamUidB) return false;
  return Boolean(LIDOM_RIVALRIES[teamUidA]?.[teamUidB]);
}

export function rivalryLabel(teamUidA, teamUidB){
  if(!teamUidA || !teamUidB) return null;
  return LIDOM_RIVALRIES[teamUidA]?.[teamUidB] ?? null;
}

function isIsoDate(str){
  return typeof str === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(str) && Number.isFinite(Date.parse(str + 'T00:00:00Z'));
}

function daysBetween(fromIso, toIso){
  if(!isIsoDate(fromIso) || !isIsoDate(toIso)) return 999;
  return Math.round((Date.parse(toIso + 'T00:00:00Z') - Date.parse(fromIso + 'T00:00:00Z')) / 86400000);
}

function clamp(val, min, max){
  return Math.max(min, Math.min(max, Math.round(val)));
}

export function readClubhouseTalksState(career){
  const raw = career?.universe?.clubhouseTalks;
  return {
    lastTeamMeetingDate: isIsoDate(raw?.lastTeamMeetingDate) ? raw.lastTeamMeetingDate : '',
    lastIndividualTalkByUid: raw?.lastIndividualTalkByUid && typeof raw.lastIndividualTalkByUid === 'object'
      ? { ...raw.lastIndividualTalkByUid }
      : {},
    formBoostsByUid: raw?.formBoostsByUid && typeof raw.formBoostsByUid === 'object'
      ? { ...raw.formBoostsByUid }
      : {},
    history: Array.isArray(raw?.history) ? raw.history : []
  };
}

export function classifyClubhousePlayer(player, career){
  if(!player) return { archetype: 'regular', label: 'Nativo' };
  const seasonLabel = career?.universe?.seasonLabel ?? '';
  if(isImportPlayer(player)){
    return { archetype: 'importado', label: 'Importado' };
  }
  const ovr = tradePlayerOvr(player.playerUid);
  const age = playerEffectiveAge(player, seasonLabel);
  if(isYoungOrDraftRookie(player, seasonLabel) || (age !== null && age <= 24)){
    return { archetype: 'prospecto', label: 'Prospecto' };
  }
  if(isVeteranOrStar(player, ovr, seasonLabel)){
    return { archetype: 'veterano', label: 'Veterano / Estrella' };
  }
  return { archetype: 'regular', label: 'Nativo Regular' };
}

function findNextUserGame(career, currentDate = ''){
  const ownUid = career?.manager?.currentTeamUid;
  if(!ownUid || !career?.universe) return null;

  try{
    const final = careerFinalSeries(career);
    if(final?.started && !final.champion && final.next){
      const g = final.next;
      if(g.homeTeamUid === ownUid || g.awayTeamUid === ownUid){
        return { ...g, stage: 'final', stageLabel: 'Serie Final' };
      }
    }
  }catch{}

  try{
    const rr = careerRoundRobin(career);
    if(rr?.started && !rr.complete){
      const nextDay = rr.schedule?.[rr.results.size / 2];
      const g = nextDay?.games?.find(item => item.homeTeamUid === ownUid || item.awayTeamUid === ownUid);
      if(g){
        return { ...g, date: nextDay.date, stage: 'roundRobin', stageLabel: 'Round Robin' };
      }
    }
  }catch{}

  const regResults = careerSeasonResults(career);
  for(const day of career.universe.rosterCalendar ?? []){
    if(currentDate && day.date < currentDate) continue;
    const g = day.games?.find(item => item.homeTeamUid === ownUid || item.awayTeamUid === ownUid);
    if(!g) continue;
    const fixture = { ...g, date: day.date, round: day.round };
    if(!regResults.has(careerMatchId(fixture))){
      return { ...fixture, stage: 'regular', stageLabel: 'Serie Regular' };
    }
  }
  return null;
}

export function resolveTeamMoment(career, currentDate = ''){
  const ownUid = career?.manager?.currentTeamUid;
  const streak = teamRecentStreak(career, ownUid);
  const chemistry = clubhouseChemistry(career, ownUid);
  const nextGame = findNextUserGame(career, currentDate);
  const opponentUid = nextGame
    ? (nextGame.homeTeamUid === ownUid ? nextGame.awayTeamUid : nextGame.homeTeamUid)
    : null;
  const rivalTitle = rivalryLabel(ownUid, opponentUid);
  const isRivalNext = Boolean(rivalTitle);
  const isPostseasonNext = nextGame?.stage === 'roundRobin' || nextGame?.stage === 'final';

  let isPlayoffRaceNext = false;
  if(!isPostseasonNext && opponentUid){
    const standings = careerStandings(career);
    const ownIdx = standings.findIndex(r => r.teamUid === ownUid);
    const oppIdx = standings.findIndex(r => r.teamUid === opponentUid);
    const ownGames = (standings[ownIdx]?.wins ?? 0) + (standings[ownIdx]?.losses ?? 0);
    if(ownGames >= 12 && ownIdx >= 2 && oppIdx >= 0 && Math.abs(ownIdx - oppIdx) <= 2){
      isPlayoffRaceNext = true;
    }
  }

  let moment = 'neutral';
  if((streak.type === 'L' && streak.count >= 3) || chemistry.average < 52 || chemistry.unhappyCount >= 2){
    moment = 'crisis';
  }else if((streak.type === 'L' && streak.count >= 2) || chemistry.average < 62 || chemistry.unhappyCount >= 1){
    moment = 'slump';
  }else if(isRivalNext || isPostseasonNext || isPlayoffRaceNext){
    moment = 'key_series';
  }else if(streak.type === 'W' && streak.count >= 2 && chemistry.average >= 68){
    moment = 'winning';
  }

  const keySeriesLabel = rivalTitle
    || (nextGame?.stage === 'final' ? 'Serie Final LIDOM' : nextGame?.stage === 'roundRobin' ? 'Round Robin LIDOM' : isPlayoffRaceNext ? 'Serie directa por clasificación' : null);

  return {
    moment,
    streak,
    chemistry,
    nextGame,
    opponentUid,
    isRivalNext,
    isPostseasonNext,
    isPlayoffRaceNext,
    keySeriesLabel
  };
}

export function evaluateTeamMeetingAvailability(career, currentDate = ''){
  if(!career?.universe || !career?.manager?.currentTeamUid){
    return {
      available: false,
      inCooldown: false,
      cooldownDaysLeft: 0,
      reasons: [],
      blockedReason: 'Abre una carrera activa para convocar una reunión de equipo.',
      momentInfo: null
    };
  }
  const state = readClubhouseTalksState(career);
  const effectiveDate = isIsoDate(currentDate) ? currentDate : (career.universe.fmClock?.date ?? '');
  let inCooldown = false;
  let cooldownDaysLeft = 0;
  if(state.lastTeamMeetingDate && isIsoDate(effectiveDate)){
    const elapsed = daysBetween(state.lastTeamMeetingDate, effectiveDate);
    if(elapsed >= 0 && elapsed < TEAM_MEETING_COOLDOWN_DAYS){
      inCooldown = true;
      cooldownDaysLeft = TEAM_MEETING_COOLDOWN_DAYS - elapsed;
    }
  }

  const momentInfo = resolveTeamMoment(career, effectiveDate);
  const reasons = [];
  if(momentInfo.streak.type === 'L' && momentInfo.streak.count >= 2){
    reasons.push(`Racha de ${momentInfo.streak.count} derrotas seguidas`);
  }
  if(momentInfo.chemistry.average < 62 || momentInfo.chemistry.unhappyCount >= 1){
    reasons.push(
      momentInfo.chemistry.unhappyCount >= 1
        ? `Bajón de moral (${momentInfo.chemistry.unhappyCount} jugador${momentInfo.chemistry.unhappyCount === 1 ? '' : 'es'} descontento${momentInfo.chemistry.unhappyCount === 1 ? '' : 's'})`
        : `Química del vestuario baja (${momentInfo.chemistry.average}/100)`
    );
  }
  if(momentInfo.isRivalNext || momentInfo.isPostseasonNext || momentInfo.isPlayoffRaceNext){
    reasons.push(momentInfo.keySeriesLabel || 'Serie clave en el calendario');
  }

  const available = !inCooldown && reasons.length > 0;
  let blockedReason = '';
  if(inCooldown){
    blockedReason = `El vestuario ya tuvo una reunión reciente. Disponible en ${cooldownDaysLeft} día${cooldownDaysLeft === 1 ? '' : 's'}.`;
  }else if(!reasons.length){
    blockedReason = 'Disponible cuando haya una racha de 2+ derrotas, bajón de moral (<62) o antes de una serie clave / clásico.';
  }

  return {
    available,
    inCooldown,
    cooldownDaysLeft,
    reasons,
    blockedReason,
    momentInfo
  };
}

export function evaluateIndividualTalkAvailability(career, playerUid, currentDate = ''){
  const ownUid = career?.manager?.currentTeamUid;
  const team = career?.teams?.[ownUid];
  const player = career?.players?.[playerUid];
  if(!career?.universe || !team || !player || !team.candidatePlayerUids?.includes(playerUid) || player.retired){
    return {
      available: false,
      inCooldown: false,
      cooldownDaysLeft: 0,
      archetype: null,
      currentMorale: null,
      formBoost: null,
      blockedReason: 'Solo puedes sostener charlas individuales con peloteros activos de tu franquicia.'
    };
  }
  const state = readClubhouseTalksState(career);
  const effectiveDate = isIsoDate(currentDate) ? currentDate : (career.universe.fmClock?.date ?? '');
  const lastDate = state.lastIndividualTalkByUid[playerUid];
  let inCooldown = false;
  let cooldownDaysLeft = 0;
  if(lastDate && isIsoDate(effectiveDate)){
    const elapsed = daysBetween(lastDate, effectiveDate);
    if(elapsed >= 0 && elapsed < INDIVIDUAL_TALK_COOLDOWN_DAYS){
      inCooldown = true;
      cooldownDaysLeft = INDIVIDUAL_TALK_COOLDOWN_DAYS - elapsed;
    }
  }
  const { archetype, label: archetypeLabel } = classifyClubhousePlayer(player, career);
  const currentMorale = playerMoraleValue(player);
  const rawBoost = state.formBoostsByUid[playerUid];
  const formBoost = rawBoost && Number.isFinite(rawBoost.gamesLeft) && rawBoost.gamesLeft > 0 ? rawBoost : null;

  return {
    available: !inCooldown,
    inCooldown,
    cooldownDaysLeft,
    archetype,
    archetypeLabel,
    currentMorale,
    formBoost,
    blockedReason: inCooldown
      ? `Ya conversaste con ${player.name} recientemente. Podrás hablar de nuevo en ${cooldownDaysLeft} día${cooldownDaysLeft === 1 ? '' : 's'}.`
      : ''
  };
}

// Matriz base [toneId][archetype][moment] -> { morale, form, note }
const REACTION_MATRIX = Object.freeze({
  exigente: {
    veterano: {
      crisis: { morale: 5, form: 2, note: 'Responde con orgullo ante el llamado de atención en plena crisis.' },
      slump: { morale: 4, form: 2, note: 'Asume la exigencia del dirigente y promete liderar el repunte.' },
      key_series: { morale: 3, form: 1, note: 'Se activa para competir al máximo nivel en la serie clave.' },
      winning: { morale: -2, form: 0, note: 'Considera excesiva la dureza cuando el equipo viene ganando.' },
      neutral: { morale: 1, form: 1, note: 'Acepta el estándar competitivo aunque la charla fue intensa.' }
    },
    prospecto: {
      crisis: { morale: -5, form: -2, note: 'Siente la presión del regaño y se muestra tenso en el vestuario.' },
      slump: { morale: -4, form: -1, note: 'La exigencia dura le genera dudas en su turno al bate.' },
      key_series: { morale: -2, form: -1, note: 'Se siente presionado antes de una serie importante.' },
      winning: { morale: -3, form: -1, note: 'Se desconcierta por el tono severo en buen momento del club.' },
      neutral: { morale: -3, form: -1, note: 'Preferiría un enfoque de respaldo para ganar confianza.' }
    },
    importado: {
      crisis: { morale: 2, form: 1, note: 'Entiende el mensaje directo por la urgencia de resultados.' },
      slump: { morale: 1, form: 1, note: 'Toma nota del llamado profesional sin perder la compostura.' },
      key_series: { morale: -1, form: 0, note: 'Prefiere preparación táctica clara antes que presión verbal.' },
      winning: { morale: -3, form: -1, note: 'Reacciona con frialdad ante el regaño innecesario.' },
      neutral: { morale: -2, form: 0, note: 'No conecta con el tono confrontativo.' }
    },
    regular: {
      crisis: { morale: 3, form: 1, note: 'Capta el mensaje de urgencia y aprieta el paso.' },
      slump: { morale: 2, form: 1, note: 'Acepta el reto de elevar la intensidad.' },
      key_series: { morale: 2, form: 1, note: 'Sale enchufado para el compromiso clave.' },
      winning: { morale: -2, form: 0, note: 'Ve innecesaria la dureza tras victorias recientes.' },
      neutral: { morale: 0, form: 0, note: 'Escucha el mensaje con seriedad.' }
    }
  },
  motivador: {
    veterano: {
      crisis: { morale: 2, form: 1, note: 'Aprecia el respaldo, aunque sabe que hacen falta resultados.' },
      slump: { morale: 3, form: 1, note: 'Valora la calma transmitida desde la cueva.' },
      key_series: { morale: 3, form: 1, note: 'Llega suelto y seguro a la serie importante.' },
      winning: { morale: 3, form: 1, note: 'Mantiene el ánimo alto y la armonía del clubhouse.' },
      neutral: { morale: 2, form: 1, note: 'Agradece la confianza del cuerpo técnico.' }
    },
    prospecto: {
      crisis: { morale: 6, form: 2, note: 'Respira aliviado al sentir respaldo y recupera soltura.' },
      slump: { morale: 6, form: 2, note: 'Gana confianza inmediata cuando el dirigente le quita presión.' },
      key_series: { morale: 5, form: 2, note: 'Sale sin miedo a brillar en el escenario grande.' },
      winning: { morale: 4, form: 2, note: 'Se siente integrado y motivado para seguir aportando.' },
      neutral: { morale: 5, form: 2, note: 'Responde con entusiasmo al voto de confianza.' }
    },
    importado: {
      crisis: { morale: 3, form: 1, note: 'Valora que no haya pánico en la oficina del mánager.' },
      slump: { morale: 3, form: 1, note: 'Agradece la estabilidad emocional en el dugout.' },
      key_series: { morale: 2, form: 1, note: 'Se siente cómodo para ejecutar su plan de juego.' },
      winning: { morale: 2, form: 1, note: 'Buena sintonía con el cuerpo técnico.' },
      neutral: { morale: 2, form: 1, note: 'Recepción positiva y profesional.' }
    },
    regular: {
      crisis: { morale: 4, form: 1, note: 'Encuentra alivio en la charla motivadora.' },
      slump: { morale: 4, form: 2, note: 'Recupera confianza para los próximos juegos.' },
      key_series: { morale: 4, form: 1, note: 'Sale motivado a respaldar al dirigente.' },
      winning: { morale: 3, form: 1, note: 'Buen ambiente en el vestuario.' },
      neutral: { morale: 3, form: 1, note: 'Toma impulso anímico con el mensaje.' }
    }
  },
  elogiar: {
    veterano: {
      crisis: { morale: -2, form: 0, note: 'Cree que no es momento de elogios sino de autocrítica.' },
      slump: { morale: 0, form: 0, note: 'Escucha el elogio con cautela ante la mala racha.' },
      key_series: { morale: 3, form: 1, note: 'Siente valorado su liderazgo antes de la serie.' },
      winning: { morale: 5, form: 2, note: 'Disfruta el reconocimiento y contagia seguridad al grupo.' },
      neutral: { morale: 3, form: 1, note: 'Aprecia que se destaque su profesionalismo.' }
    },
    prospecto: {
      crisis: { morale: 2, form: 1, note: 'El elogio evita que caiga en desesperación.' },
      slump: { morale: 3, form: 1, note: 'Valora que se reconozca su esfuerzo diario.' },
      key_series: { morale: 3, form: 1, note: 'Se siente orgulloso de aportar al club.' },
      winning: { morale: 5, form: 2, note: 'Eufórico tras recibir elogios del dirigente.' },
      neutral: { morale: 4, form: 1, note: 'Gana seguridad con el reconocimiento.' }
    },
    importado: {
      crisis: { morale: 1, form: 0, note: 'Agradece el trato respetuoso pese a las derrotas.' },
      slump: { morale: 3, form: 1, note: 'Siente respaldo por su entrega desde que llegó al país.' },
      key_series: { morale: 4, form: 2, note: 'Se compromete al máximo al sentirse valorado como refuerzo.' },
      winning: { morale: 5, form: 2, note: 'Excelente química con la cueva y disposición total.' },
      neutral: { morale: 4, form: 1, note: 'Valora mucho el reconocimiento a su trabajo.' }
    },
    regular: {
      crisis: { morale: -1, form: 0, note: 'Siente que el elogio suena suave en medio de las derrotas.' },
      slump: { morale: 2, form: 1, note: 'Agradece que valoren su entrega diaria.' },
      key_series: { morale: 3, form: 1, note: 'Recibe impulso antes de saltar al terreno.' },
      winning: { morale: 4, form: 2, note: 'Celebra el buen momento colectivo.' },
      neutral: { morale: 3, form: 1, note: 'Se siente tomado en cuenta.' }
    }
  },
  fundamentos: {
    veterano: {
      crisis: { morale: 4, form: 2, note: 'Coincide plenamente: volver a los fundamentos saca de las malas rachas.' },
      slump: { morale: 4, form: 2, note: 'Respalda el llamado a cuidar cada detalle del juego.' },
      key_series: { morale: 5, form: 2, note: 'Enfoque total de campeonato en defensa y ejecución.' },
      winning: { morale: 2, form: 1, note: 'Mantiene los pies en la tierra.' },
      neutral: { morale: 3, form: 1, note: 'Comparte la visión táctica del dirigente.' }
    },
    prospecto: {
      crisis: { morale: 3, form: 1, note: 'Agradece tener instrucciones claras de qué ajustar.' },
      slump: { morale: 4, form: 2, note: 'Se enfoca en la zona de strike y la defensa.' },
      key_series: { morale: 3, form: 1, note: 'Llega preparado con plan específico.' },
      winning: { morale: 2, form: 1, note: 'Sigue puliendo su juego.' },
      neutral: { morale: 3, form: 1, note: 'Aprende y ejecuta con claridad.' }
    },
    importado: {
      crisis: { morale: 4, form: 2, note: 'Valora el enfoque técnico y profesional sin dramatismos.' },
      slump: { morale: 4, form: 2, note: 'Se alinea con el plan de fundamentos y pitcheo.' },
      key_series: { morale: 5, form: 2, note: 'Máxima concentración profesional para el clásico.' },
      winning: { morale: 3, form: 1, note: 'Mantiene disciplina en el plan de juego.' },
      neutral: { morale: 4, form: 2, note: 'Conecta muy bien con el mensaje técnico.' }
    },
    regular: {
      crisis: { morale: 3, form: 1, note: 'Se enfoca en ejecutar jugada a jugada.' },
      slump: { morale: 3, form: 2, note: 'Ajusta el enfoque en el terreno.' },
      key_series: { morale: 4, form: 2, note: 'Listo para ejecutar pelota pequeña y defensa limpia.' },
      winning: { morale: 2, form: 1, note: 'No baja la guardia.' },
      neutral: { morale: 3, form: 1, note: 'Asimila el plan técnico.' }
    }
  }
});

function formLabelFromDelta(formDelta){
  if(formDelta >= 2) return 'Encendido';
  if(formDelta === 1) return 'Enfocado';
  if(formDelta <= -2) return 'Presionado';
  if(formDelta === -1) return 'Tenso';
  return 'Estable';
}

export function computeTalkReaction(player, toneId, { career, momentInfo = null, scope = 'individual' } = {}){
  const tone = TONES_BY_ID.get(toneId);
  if(!tone) throw Error('Tono de charla inválido.');
  const resolvedMoment = momentInfo ?? resolveTeamMoment(career);
  const moment = resolvedMoment.moment ?? 'neutral';
  const { archetype, label: archetypeLabel } = classifyClubhousePlayer(player, career);
  const base = REACTION_MATRIX[toneId]?.[archetype]?.[moment] ?? { morale: 1, form: 0, note: 'Escucha el mensaje del dirigente.' };

  const profile = readManagerProfile(career);
  const bgId = profile.backgroundId;
  let moraleDelta = base.morale;
  let formDelta = base.form;

  // Escala por trasfondo del mánager
  if(moraleDelta > 0){
    moraleDelta = computeTeamTalkMoraleDelta(moraleDelta, career);
    if(bgId === 'ex_pelotero_estrella'){
      moraleDelta += archetype === 'veterano' ? 2 : 1;
    }
  }else if(moraleDelta < 0 && bgId === 'ex_pelotero_estrella'){
    moraleDelta = Math.min(0, moraleDelta + 2);
  }

  if(bgId === 'manager_ligas_menores' && archetype === 'prospecto'){
    moraleDelta += moraleDelta >= 0 ? 2 : 2;
    if(formDelta < 0) formDelta += 1;
  }
  if(bgId === 'analista_sabermetria' && toneId === 'fundamentos'){
    moraleDelta += 2;
    formDelta = Math.min(2, formDelta + 1);
  }
  if(bgId === 'ex_receptor_coach_pitcheo' && player?.listedPosition === 'P'){
    moraleDelta += 2;
  }
  if(bgId === 'scout_internacional' && archetype === 'importado'){
    moraleDelta += 2;
    if(formDelta < 0) formDelta += 1;
  }
  if(bgId === 'preparador_fisico' && toneId === 'elogiar'){
    moraleDelta += 1;
  }

  // En charlas individuales el impacto personal es un poco más marcado
  if(scope === 'individual'){
    if(moraleDelta > 0) moraleDelta += 2;
    else if(moraleDelta < 0) moraleDelta -= 1;
  }

  moraleDelta = clamp(moraleDelta, -10, 12);
  formDelta = clamp(formDelta, -2, 2);

  const gamesLeft = formDelta === 0
    ? 0
    : (bgId === 'preparador_fisico' && formDelta > 0 ? 4 : 3);
  const moraleMatchBonus = formDelta * 5;

  return {
    archetype,
    archetypeLabel,
    toneId,
    toneLabel: tone.label,
    moment,
    moraleDelta,
    formDelta,
    moraleMatchBonus,
    gamesLeft,
    formLabel: formLabelFromDelta(formDelta),
    reactionText: base.note
  };
}

export function holdTeamMeeting(career, toneId, { currentDate = '' } = {}){
  if(!career?.universe || !career?.manager?.currentTeamUid){
    throw Error('Abre una carrera activa para convocar una reunión de equipo.');
  }
  const tone = TONES_BY_ID.get(toneId);
  if(!tone) throw Error('Selecciona un tono válido para la reunión de equipo.');
  const effectiveDate = isIsoDate(currentDate) ? currentDate : (career.universe.fmClock?.date ?? '');
  const avail = evaluateTeamMeetingAvailability(career, effectiveDate);
  if(!avail.available){
    throw Error(avail.blockedReason || 'La reunión de equipo no está disponible en este momento.');
  }

  const ownUid = career.manager.currentTeamUid;
  const ownTeam = career.teams[ownUid];
  const state = readClubhouseTalksState(career);
  const nextPlayers = { ...career.players };
  const nextBoosts = { ...state.formBoostsByUid };
  const playerReactions = [];
  const byArchetype = {
    veterano: { count: 0, totalDelta: 0 },
    prospecto: { count: 0, totalDelta: 0 },
    importado: { count: 0, totalDelta: 0 },
    regular: { count: 0, totalDelta: 0 }
  };

  let totalDelta = 0;
  let positiveCount = 0;
  let negativeCount = 0;
  let neutralCount = 0;

  for(const uid of ownTeam.candidatePlayerUids ?? []){
    const p = nextPlayers[uid];
    if(!p || p.retired) continue;
    const prevMorale = playerMoraleValue(p);
    const reaction = computeTalkReaction(p, toneId, {
      career,
      momentInfo: avail.momentInfo,
      scope: 'team'
    });
    const nextMorale = clampMorale(prevMorale + reaction.moraleDelta);
    nextPlayers[uid] = { ...p, moral: nextMorale };
    if(reaction.gamesLeft > 0){
      nextBoosts[uid] = {
        delta: reaction.formDelta,
        moraleMatchBonus: reaction.moraleMatchBonus,
        gamesLeft: reaction.gamesLeft,
        label: reaction.formLabel,
        toneId,
        date: effectiveDate
      };
    }
    totalDelta += reaction.moraleDelta;
    if(reaction.moraleDelta > 0) positiveCount++;
    else if(reaction.moraleDelta < 0) negativeCount++;
    else neutralCount++;

    byArchetype[reaction.archetype].count++;
    byArchetype[reaction.archetype].totalDelta += reaction.moraleDelta;
    playerReactions.push({
      playerUid: uid,
      name: p.name,
      ...reaction,
      previousMorale: prevMorale,
      nextMorale
    });
  }

  const totalPlayers = playerReactions.length;
  const averageDelta = totalPlayers ? Math.round((totalDelta / totalPlayers) * 10) / 10 : 0;
  const breakdownByArchetype = Object.fromEntries(
    Object.entries(byArchetype).map(([k, v]) => [
      k,
      {
        count: v.count,
        averageDelta: v.count ? Math.round((v.totalDelta / v.count) * 10) / 10 : 0
      }
    ])
  );

  const pressState = readPressState(career);
  const pulseClubhouse = clamp(pressState.pulse.clubhouse + Math.round(averageDelta * 1.5), 0, 100);
  const historyEntry = {
    id: `talk_team_${effectiveDate || 'nodate'}_${state.history.length + 1}`,
    scope: 'team',
    date: effectiveDate,
    toneId,
    toneLabel: tone.label,
    moment: avail.momentInfo.moment,
    reasons: avail.reasons,
    averageDelta,
    positiveCount,
    negativeCount,
    neutralCount
  };

  const nextCareer = {
    ...career,
    players: nextPlayers,
    universe: {
      ...career.universe,
      pressCenter: {
        ...career.universe.pressCenter,
        pulse: {
          ...pressState.pulse,
          clubhouse: pulseClubhouse
        }
      },
      clubhouseTalks: {
        ...state,
        lastTeamMeetingDate: effectiveDate || state.lastTeamMeetingDate,
        formBoostsByUid: nextBoosts,
        history: [historyEntry, ...state.history].slice(0, 20)
      }
    }
  };

  const summaryText = `Reunión «${tone.label}»: ${positiveCount} peloteros subieron su moral, ${negativeCount} reaccionaron con reserva (promedio ${averageDelta >= 0 ? '+' : ''}${averageDelta}).`;

  return {
    career: nextCareer,
    tone,
    reasons: avail.reasons,
    averageDelta,
    positiveCount,
    negativeCount,
    neutralCount,
    breakdownByArchetype,
    playerReactions,
    summaryText
  };
}

export function holdIndividualTalk(career, playerUid, toneId, { currentDate = '' } = {}){
  if(!career?.universe || !career?.manager?.currentTeamUid){
    throw Error('Abre una carrera activa para conversar con el jugador.');
  }
  const tone = TONES_BY_ID.get(toneId);
  if(!tone) throw Error('Selecciona un tono válido para la charla.');
  const effectiveDate = isIsoDate(currentDate) ? currentDate : (career.universe.fmClock?.date ?? '');
  const avail = evaluateIndividualTalkAvailability(career, playerUid, effectiveDate);
  if(!avail.available){
    throw Error(avail.blockedReason || 'No puedes conversar con este jugador ahora.');
  }

  const player = career.players[playerUid];
  const state = readClubhouseTalksState(career);
  const momentInfo = resolveTeamMoment(career, effectiveDate);
  const reaction = computeTalkReaction(player, toneId, {
    career,
    momentInfo,
    scope: 'individual'
  });

  const previousMorale = playerMoraleValue(player);
  const nextMorale = clampMorale(previousMorale + reaction.moraleDelta);
  const nextBoosts = { ...state.formBoostsByUid };
  if(reaction.gamesLeft > 0){
    nextBoosts[playerUid] = {
      delta: reaction.formDelta,
      moraleMatchBonus: reaction.moraleMatchBonus,
      gamesLeft: reaction.gamesLeft,
      label: reaction.formLabel,
      toneId,
      date: effectiveDate
    };
  }

  const historyEntry = {
    id: `talk_ind_${playerUid}_${effectiveDate || 'nodate'}_${state.history.length + 1}`,
    scope: 'individual',
    playerUid,
    playerName: player.name,
    date: effectiveDate,
    toneId,
    toneLabel: tone.label,
    archetype: reaction.archetype,
    moraleDelta: reaction.moraleDelta,
    formDelta: reaction.formDelta,
    formLabel: reaction.formLabel
  };

  const nextCareer = {
    ...career,
    players: {
      ...career.players,
      [playerUid]: {
        ...player,
        moral: nextMorale
      }
    },
    universe: {
      ...career.universe,
      clubhouseTalks: {
        ...state,
        lastIndividualTalkByUid: {
          ...state.lastIndividualTalkByUid,
          ...(effectiveDate ? { [playerUid]: effectiveDate } : {})
        },
        formBoostsByUid: nextBoosts,
        history: [historyEntry, ...state.history].slice(0, 20)
      }
    }
  };

  return {
    career: nextCareer,
    playerUid,
    playerName: player.name,
    archetype: reaction.archetype,
    archetypeLabel: reaction.archetypeLabel,
    tone,
    previousMorale,
    nextMorale,
    moraleDelta: reaction.moraleDelta,
    formBoost: reaction.gamesLeft > 0 ? nextBoosts[playerUid] : null,
    reactionText: reaction.reactionText
  };
}
