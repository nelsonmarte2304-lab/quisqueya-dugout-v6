import {buildBoxScore} from '../scoring/box-score.js';
import {adjustBoardConfidence} from './board-expectations.js';
import {isEternalRivalMatchup,rivalryLabel} from './clubhouse-talks.js';
import {injuryForDay} from './injuries.js';
import {xProfileById} from './media-ecosystem.js';
import {
  adjustPlayerMorale,
  adjustTeamMorale,
  computeTeamTalkMoraleDelta,
  playerMoraleValue,
  teamRecentStreak
} from './player-morale.js';
import {readPressState} from './press-center.js';
import {POSTGAME_QUESTION_BANK, formatBankQuestion} from './postgame-question-bank.js';
import {generateSocialPostsForEvent} from './social-feed.js';
import {tradePlayerOvr} from './trade-evaluation.js';

export const POSTGAME_REPORTER_IDS = Object.freeze([
  'luichy_sanchez',
  'william_aish',
  'sussy_jimenez',
  'enrique_rojas',
  'tenchy_rod',
  'antonio_puesan',
  'vian_araujo',
  'junior_matrille',
  'orlando_mendez'
]);

function pressHash(str){
  let h = 2166136261;
  const s = String(str ?? '');
  for(let i = 0; i < s.length; i++){
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function detectKeyInning(match, userSide){
  let ownInn = [];
  let oppInn = [];
  const oppSide = userSide === 'home' ? 'away' : 'home';
  try{
    const box = buildBoxScore(match);
    ownInn = box.innings?.[userSide] ?? [];
    oppInn = box.innings?.[oppSide] ?? [];
  }catch{
    const total = Math.max(9, match.inning ?? 9);
    ownInn = Array(total).fill(0);
    oppInn = Array(total).fill(0);
  }
  let bestInning = 7;
  let bestRuns = 0;
  const len = Math.max(ownInn.length, oppInn.length, 9);
  for(let i = 0; i < len; i++){
    const r = Math.max(ownInn[i] ?? 0, oppInn[i] ?? 0);
    if(r > bestRuns){
      bestRuns = r;
      bestInning = i + 1;
    }
  }
  return { inning: bestInning, runs: bestRuns };
}

function clampPulse(val){
  return Math.max(0, Math.min(100, Math.round(val)));
}

function isOnlineCareer(career){
  return Boolean(career?.universe?.onlineLeague?.enabled);
}

export function readPostGamePressState(career, teamUid = career?.manager?.currentTeamUid){
  const online = isOnlineCareer(career);
  const raw = online && teamUid
    ? career?.universe?.postGamePressByTeam?.[teamUid]
    : career?.universe?.postGamePress;
  return {
    pending: raw?.pending && typeof raw.pending === 'object' ? raw.pending : null,
    history: Array.isArray(raw?.history) ? raw.history : [],
    resolvedIds: Array.isArray(raw?.resolvedIds) ? raw.resolvedIds : []
  };
}

function writePostGamePressState(career, teamUid, nextState){
  if(isOnlineCareer(career) && teamUid){
    return {
      ...career.universe,
      postGamePressByTeam: {
        ...(career.universe?.postGamePressByTeam ?? {}),
        [teamUid]: nextState
      }
    };
  }
  return {
    ...career.universe,
    postGamePress: nextState
  };
}

function gameParticipantsSet(match, side){
  const set = new Set();
  const team = match?.teams?.[side];
  if(!team) return set;
  if(team.pitcherUid) set.add(team.pitcherUid);
  for(const p of team.initialLineup ?? []){
    if(p?.playerUid) set.add(p.playerUid);
  }
  for(const e of match.events ?? []){
    if(e.type === 'PITCHER_CHANGED' && e.side === side && e.newPitcherUid) set.add(e.newPitcherUid);
    if(e.type === 'CAREER_PLAYER_SUBSTITUTED' && e.side === side && e.toUid) set.add(e.toUid);
  }
  return set;
}

function detectNinthInningComeback(match){
  let winInn = [];
  let loseInn = [];
  const winSide = match.winner === 'home' ? 'home' : 'away';
  const loseSide = winSide === 'home' ? 'away' : 'home';
  try{
    const box = buildBoxScore(match);
    winInn = box.innings?.[winSide] ?? [];
    loseInn = box.innings?.[loseSide] ?? [];
  }catch{
    const totalInnings = Math.max(9, match.inning ?? 9);
    const awayArr = Array(totalInnings).fill(0);
    const homeArr = Array(totalInnings).fill(0);
    for(const e of match.events ?? []){
      if(e.type === 'RUN_SCORED' && Number.isInteger(e.inning) && e.inning >= 1){
        const idx = e.inning - 1;
        if(e.half === 'TOP') awayArr[idx] = (awayArr[idx] ?? 0) + 1;
        else if(e.half === 'BOTTOM') homeArr[idx] = (homeArr[idx] ?? 0) + 1;
      }
    }
    winInn = winSide === 'home' ? homeArr : awayArr;
    loseInn = loseSide === 'home' ? homeArr : awayArr;
  }
  if(winInn.length < 9 && loseInn.length < 9) return null;
  let winThru8 = 0;
  let loseThru8 = 0;
  for(let i = 0; i < 8; i++){
    winThru8 += winInn[i] ?? 0;
    loseThru8 += loseInn[i] ?? 0;
  }
  const winLate = winInn.slice(8).reduce((s, v) => s + (v ?? 0), 0);
  if(winThru8 < loseThru8 && winLate > 0){
    return {
      winSide,
      deficitEntering9th: loseThru8 - winThru8,
      lateRuns: winLate
    };
  }
  return null;
}

function detectTiredPitcherLeftIn(career, match, userSide){
  const starterUid = match.teams?.[userSide]?.pitcherUid;
  let rows = [];
  try{
    const box = buildBoxScore(match);
    rows = Object.values(box.pitching?.[userSide] ?? {});
  }catch{
    const targetHalf = userSide === 'home' ? 'TOP' : 'BOTTOM';
    const byUid = new Map();
    for(const e of match.events ?? []){
      if(e.type === 'PITCH_RESOLVED' && e.half === targetHalf && e.pitcherUid){
        const cur = byUid.get(e.pitcherUid) ?? { playerUid: e.pitcherUid, NP: 0, ER: 0 };
        cur.NP++;
        byUid.set(e.pitcherUid, cur);
      }else if(e.type === 'RUN_SCORED' && e.half === targetHalf && e.pitcherUid && e.earned !== false){
        const cur = byUid.get(e.pitcherUid) ?? { playerUid: e.pitcherUid, NP: 0, ER: 0 };
        cur.ER++;
        byUid.set(e.pitcherUid, cur);
      }
    }
    rows = [...byUid.values()];
  }
  for(const row of rows){
    const isStarter = row.playerUid === starterUid;
    const np = row.NP ?? 0;
    const er = Number.isFinite(row.ER) ? row.ER : 0;
    const threshold = isStarter ? 95 : 45;
    if((np >= threshold && er >= 3) || (isStarter && np >= 105)){
      return {
        playerUid: row.playerUid,
        name: career?.players?.[row.playerUid]?.name ?? row.name ?? 'su lanzador',
        pitches: np,
        er,
        isStarter
      };
    }
  }
  return null;
}

function detectBenchedHealthyStar(career, match, userSide, gameDate){
  const ownUid = match?.teams?.[userSide]?.teamUid;
  const ownTeam = career?.teams?.[ownUid];
  if(!ownTeam) return null;
  const played = gameParticipantsSet(match, userSide);
  const dailyList = gameDate ? ownTeam.rosterPlan?.daily?.[gameDate] : null;
  const pool = Array.isArray(dailyList) && dailyList.length ? dailyList : (ownTeam.candidatePlayerUids ?? []);
  const candidates = [];
  for(const uid of pool){
    const player = career.players?.[uid];
    if(!player || player.retired || player.listedPosition === 'P') continue;
    if(played.has(uid)) continue;
    if(gameDate && injuryForDay(ownTeam, uid, gameDate, career)) continue;
    const ovr = tradePlayerOvr(uid) ?? player?.legacyRatings?.ovr ?? 0;
    if(ovr >= 80){
      candidates.push({ playerUid: uid, name: player.name, ovr });
    }
  }
  candidates.sort((a, b) => b.ovr - a.ovr);
  return candidates[0] ?? null;
}

function buildOptionsForTrigger({
  triggerKind,
  ownTeam,
  oppTeam,
  managerName,
  won,
  mentionedPlayerName,
  mentionedPlayerUid
}){
  const ownName = ownTeam?.name ?? 'el equipo';
  const ownShort = ownTeam?.short ?? ownName;
  const oppShort = oppTeam?.short ?? oppTeam?.name ?? 'el rival';
  const playerRef = mentionedPlayerName || 'el grupo';

  const autocriticaQuote = triggerKind === 'tired_pitcher'
    ? `Asumo toda la responsabilidad por dejar a ${playerRef} en la lomita más allá de su límite; esa decisión es mía y no del jugador.`
    : triggerKind === 'benched_star'
      ? `Fue una decisión táctica mía darle descanso a ${playerRef}. Asumo el costo del resultado y revisaremos el plan para mañana.`
      : won
        ? `Ganamos, pero no podemos tapar los errores que casi nos cuestan el partido. Me toca ajustar primero desde el dugout.`
        : `No ejecutamos como debíamos y el primer responsable soy yo. Toca hacer autocrítica inmediata en ${ownShort}.`;

  const respaldarQuote = mentionedPlayerName
    ? `Respaldo al 100% a ${mentionedPlayerName}. Sé lo que trabaja y lo que representa para ${ownShort}; en esta cueva confiamos en él.`
    : `Voy a defender a mis peloteros siempre. Este vestuario se entrega en cada inning y vamos a salir adelante juntos.`;

  const arbitroQuote = triggerKind === 'tired_pitcher'
    ? `Si ${playerRef} llegó tan alto en conteo fue porque la zona de strike estuvo demasiado cerrada en pitcheos de esquina que debieron ser strikes; el árbitro lo obligó a trabajar de más.`
    : `No acostumbro hablar de los árbitros, pero la zona de strike estuvo inconsistente en turnos determinantes y nos sacó de ritmo.`;

  const intensidadLabel = triggerKind === 'benched_star'
    ? `Exigir mérito diario y máxima intensidad para ganarse el puesto, incluso a ${playerRef}`
    : triggerKind === 'tired_pitcher'
      ? `Exigir al cuerpo de pitcheo atacar la zona y cerrar entradas sin desgaste extra`
      : 'Exigir mayor entrega, intensidad y ejecución desde el primer inning';

  const intensidadQuote = triggerKind === 'comeback_9th'
    ? `Esa remontada en el noveno muestra el carácter de ${ownShort}, pero exijo esa misma intensidad desde el primer inning, no solo al final.`
    : triggerKind === 'benched_star'
      ? `En ${ownShort} nadie tiene el puesto asegurado por nombre, ni siquiera ${playerRef}; aquí juega quien muestre máxima intensidad cada noche.`
      : triggerKind === 'tired_pitcher'
        ? `${playerRef} tuvo que pelear demasiado cada turno. Exijo a todo nuestro pitcheo atacar la zona desde el primer lanzamiento para no desgastar al bullpen.`
        : `Aquí nadie tiene el puesto asegurado ni puede relajarse. En ${ownShort} vamos a exigir máxima intensidad y enfoque desde mañana.`;

  const thirdOption = triggerKind === 'benched_star'
    ? {
        id: 'cortar_polemica',
        personality: 'Cerrar filas ante la prensa',
        tone: 'Firmeza mediática',
        badge: 'Firmeza mediática',
        label: `Cortar la especulación y defender el manejo interno del lineup con ${playerRef}`,
        quote: `Con todo respeto, el lineup de ${ownShort} no se arma desde los micrófonos ni las redes; el manejo de ${playerRef} es una decisión interna del cuerpo técnico.`,
        headline: `${managerName} frena la polémica por ${playerRef}: «El lineup de ${ownShort} no se arma desde los micrófonos»`,
        socialSummary: `cortó en seco los cuestionamientos sobre dejar en la banca a ${playerRef}.`,
        effects: {
          playerMorale: mentionedPlayerUid ? 2 : 0,
          clubhouseMorale: 2,
          boardDelta: -3,
          fansDelta: 4,
          mediaDelta: 6
        }
      }
    : {
        id: 'criticar_arbitro',
        personality: 'Criticar zona del árbitro',
        tone: 'Polémica',
        badge: 'Zona / Árbitro',
        label: triggerKind === 'tired_pitcher'
          ? `Señalar que la zona estrecha del árbitro obligó a ${playerRef} a lanzar de más`
          : 'Señalar inconsistencias en la zona de strike del árbitro',
        quote: arbitroQuote,
        headline: triggerKind === 'tired_pitcher'
          ? `¡Chispas en sala de prensa! ${managerName} culpa a la zona del árbitro por el desgaste de ${playerRef}`
          : `¡Chispas en sala de prensa! ${managerName} cuestiona la zona del árbitro ante ${oppShort}`,
        socialSummary: triggerKind === 'tired_pitcher'
          ? `señaló al árbitro por la zona cerrada que elevó los pitcheos de ${playerRef}.`
          : `encendió las redes criticando el arbitraje tras enfrentar a ${oppShort}.`,
        effects: {
          playerMorale: mentionedPlayerUid ? 2 : 0,
          clubhouseMorale: 2,
          boardDelta: -3,
          fansDelta: 5,
          mediaDelta: 6
        }
      };

  return [
    {
      id: 'autocritica',
      personality: 'Autocrítica',
      tone: 'Responsabilidad',
      badge: 'Autocrítica',
      label: triggerKind === 'benched_star'
        ? `Asumir la responsabilidad táctica por dejar en banca a ${playerRef}`
        : triggerKind === 'tired_pitcher'
          ? `Asumir la responsabilidad por extender la labor de ${playerRef}`
          : 'Asumir la responsabilidad táctica ante la prensa',
      quote: autocriticaQuote,
      headline: `${managerName} hace autocrítica tras el choque ante ${oppShort}: «La responsabilidad es mía»`,
      socialSummary: `asumió la culpa táctica tras el juego vs ${oppShort}.`,
      effects: {
        playerMorale: mentionedPlayerUid ? 3 : 0,
        clubhouseMorale: 2,
        boardDelta: 2,
        fansDelta: 2,
        mediaDelta: 4
      }
    },
    {
      id: 'respaldar_jugador',
      personality: 'Respaldar al jugador',
      tone: 'Blindar el vestuario',
      badge: 'Respaldo',
      label: mentionedPlayerName
        ? `Cerrar filas y respaldar públicamente a ${mentionedPlayerName}`
        : 'Cerrar filas y respaldar públicamente al vestuario',
      quote: respaldarQuote,
      headline: `${managerName} blinda a ${mentionedPlayerName ? mentionedPlayerName : `su clubhouse`} tras la batalla ante ${oppShort}`,
      socialSummary: `respaldó abiertamente a ${mentionedPlayerName || 'todo el vestuario'} en rueda de prensa.`,
      effects: {
        playerMorale: mentionedPlayerUid ? 7 : 0,
        clubhouseMorale: 4,
        boardDelta: -1,
        fansDelta: won ? 3 : -1,
        mediaDelta: 1
      }
    },
    thirdOption,
    {
      id: 'exigir_intensidad',
      personality: 'Exigir más intensidad',
      tone: 'Mano dura',
      badge: 'Exigencia',
      label: intensidadLabel,
      quote: intensidadQuote,
      headline: `${managerName} aprieta las tuercas en ${ownName}: «Exijo máxima intensidad desde el primer inning»`,
      socialSummary: `exigió mayor intensidad y entrega al plantel de ${ownShort}.`,
      effects: {
        playerMorale: mentionedPlayerUid ? -4 : 0,
        clubhouseMorale: -2,
        boardDelta: 4,
        fansDelta: 4,
        mediaDelta: 3
      }
    }
  ];
}

export function detectPostGamePressTrigger(career, completedGame, { stage = 'regular', currentDate = '' } = {}){
  const match = completedGame?.match;
  const ownUid = career?.manager?.currentTeamUid;
  if(!career?.universe || !ownUid || !match || match.status !== 'FINISHED') return null;

  const homeUid = match.teams?.home?.teamUid;
  const awayUid = match.teams?.away?.teamUid;
  if(homeUid !== ownUid && awayUid !== ownUid) return null;

  const userSide = homeUid === ownUid ? 'home' : 'away';
  const oppSide = userSide === 'home' ? 'away' : 'home';
  const oppUid = match.teams?.[oppSide]?.teamUid;
  const won = match.winner === userSide;
  const ownRuns = match.score?.[userSide] ?? 0;
  const oppRuns = match.score?.[oppSide] ?? 0;
  const gameDate = completedGame.date || currentDate || '';
  const ownTeam = career.teams?.[ownUid];
  const oppTeam = career.teams?.[oppUid];
  const managerName = career.manager?.name ?? 'Dirigente';

  const comeback = detectNinthInningComeback(match);
  const tiredPitcher = detectTiredPitcherLeftIn(career, match, userSide);
  const benchedStar = detectBenchedHealthyStar(career, match, userSide, gameDate);
  const streak = teamRecentStreak(career, ownUid);
  const rivalry = rivalryLabel(ownUid, oppUid);
  const keyInn = detectKeyInning(match, userSide);
  const isFinal = stage === 'final-series-title' || stage === 'final' || String(completedGame.gameId ?? '').startsWith('serie-final-');
  const seed = pressHash(`${career.careerUid ?? ''}:${completedGame.gameId ?? ''}:${gameDate}:${ownRuns}:${oppRuns}`);

  const ctx = {
    managerName,
    ownName: ownTeam?.name ?? ownUid,
    ownShort: ownTeam?.short ?? ownUid,
    oppName: oppTeam?.name ?? oppUid,
    oppShort: oppTeam?.short ?? oppUid,
    ownRuns,
    oppRuns,
    won,
    keyInningLabel: keyInn.inning,
    keyInningRuns: Math.max(1, keyInn.runs),
    streakCount: Math.max(2, streak.count || 2),
    mentionedPlayerName: null,
    mentionedPlayerUid: null,
    triggerKind: 'routine'
  };

  let triggerKind = null;
  let triggerLabel = '';
  let reporterId = POSTGAME_REPORTER_IDS[seed % POSTGAME_REPORTER_IDS.length];
  let question = '';
  let primaryOptions = null;
  let mentionedPlayerUid = null;
  let mentionedPlayerName = null;

  const pickFromBank = (category, offset = 0) => {
    const pool = POSTGAME_QUESTION_BANK.filter(q => q.category === category);
    if(!pool.length) return null;
    const entry = pool[(seed + offset) % pool.length];
    return formatBankQuestion(entry, ctx);
  };

  if(comeback){
    triggerKind = 'comeback_9th';
    triggerLabel = comeback.winSide === userSide ? 'Remontada épica en el 9no' : 'Dura derrota en el 9no inning';
    reporterId = comeback.winSide === userSide ? 'sussy_jimenez' : 'luichy_sanchez';
    question = comeback.winSide === userSide
      ? `Dirigente ${managerName}, ¡vaya remontada en la novena entrada para vencer ${ownRuns}–${oppRuns} a ${oppTeam?.name}! ¿Qué se dijo en el dugout antes de ese rally?`
      : `Dirigente, ${oppTeam?.name} les arrebató el partido en el noveno inning (${ownRuns}–${oppRuns}) luego de ir abajo. ¿Qué falló en el cierre?`;
  }else if(tiredPitcher){
    triggerKind = 'tired_pitcher';
    triggerLabel = 'Decisión polémica de pitcheo';
    reporterId = 'william_aish';
    mentionedPlayerUid = tiredPitcher.playerUid;
    mentionedPlayerName = tiredPitcher.name;
    question = `Dirigente ${managerName}, vimos a ${tiredPitcher.name} llegar a ${tiredPitcher.pitches} lanzamientos con ${tiredPitcher.er} carreras limpias permitidas antes del relevo. ¿Por qué decidió dejarlo en el montículo?`;
  }else if(rivalry || isFinal){
    triggerKind = 'rivalry_classic';
    triggerLabel = rivalry || 'Duelo de Serie Final LIDOM';
    reporterId = 'luichy_sanchez';
    question = won
      ? `Dirigente ${managerName}, victoria de alto voltaje ${ownRuns}–${oppRuns} frente a ${oppTeam?.name} en ${triggerLabel}. ¿Qué mensaje manda este triunfo al resto de la liga?`
      : `Dirigente ${managerName}, caer ${ownRuns}–${oppRuns} ante ${oppTeam?.name} en ${triggerLabel} siempre pesa doble en la fanaticada. ¿Cómo responde el equipo mañana?`;
  }else if(streak.type === 'L' && streak.count >= 3){
    triggerKind = 'losing_streak_3';
    triggerLabel = `Racha de ${streak.count} derrotas seguidas`;
    reporterId = 'sussy_jimenez';
    const picked = pickFromBank('bad_streak', 1);
    question = picked?.question ?? `Dirigente ${managerName}, ya son ${streak.count} derrotas al hilo para ${ownTeam?.name}. ¿Cómo evita que cunda el desespero en el vestuario?`;
    primaryOptions = picked?.options ?? null;
  }else if(benchedStar && (seed % 3 === 0 || keyInn.runs < 3)){
    triggerKind = 'benched_star';
    triggerLabel = 'Estrella sentada en la banca';
    reporterId = 'william_aish';
    mentionedPlayerUid = benchedStar.playerUid;
    mentionedPlayerName = benchedStar.name;
    ctx.mentionedPlayerName = benchedStar.name;
    ctx.mentionedPlayerUid = benchedStar.playerUid;
    ctx.triggerKind = triggerKind;
    const picked = pickFromBank('benched_star', 2);
    question = picked?.question ?? `Dirigente, llamó mucho la atención que ${benchedStar.name} no viera acción hoy ante ${oppTeam?.short}. ¿Se debe a descanso o decisión táctica?`;
    primaryOptions = null;
  }else{
    const primaryCat = keyInn.runs >= 3
      ? 'inning_key'
      : streak.type === 'W' && streak.count >= 2
        ? 'good_streak'
        : streak.type === 'L' && streak.count >= 2
          ? 'bad_streak'
          : won
            ? (seed % 2 === 0 ? 'win_feeling' : 'inning_key')
            : (seed % 2 === 0 ? 'loss_reaction' : 'inning_key');
    const picked = pickFromBank(primaryCat, 0);
    triggerKind = primaryCat;
    triggerLabel = picked?.triggerLabel ?? (won ? 'Balance tras la victoria' : 'Balance tras el partido');
    question = picked?.question ?? `Dirigente ${managerName}, ¿qué lectura deja este ${ownRuns}–${oppRuns} frente a ${oppTeam?.short}?`;
    primaryOptions = picked?.options ?? null;
  }

  ctx.triggerKind = triggerKind;
  ctx.mentionedPlayerName = mentionedPlayerName;
  ctx.mentionedPlayerUid = mentionedPlayerUid;

  const reporterProfile = xProfileById(reporterId);
  const eventId = `pgp_${completedGame.gameId || gameDate || 'game'}_${triggerKind}`;

  // Construir 1 o 2 preguntas adicionales (total 2-3) con distintos cronistas y categorías variadas
  const totalQuestions = 2 + (seed % 2); // 2 o 3 preguntas por rueda de prensa
  const otherReporters = POSTGAME_REPORTER_IDS.filter(id => id !== reporterId);
  const followUpCategories = [
    keyInn.runs >= 2 && triggerKind !== 'inning_key' ? 'inning_key' : (won ? 'win_feeling' : 'loss_reaction'),
    streak.type === 'W' && streak.count >= 2 ? 'good_streak' : (streak.type === 'L' && streak.count >= 2 ? 'bad_streak' : 'team_mood'),
    'jocosa',
    'seria_tactica',
    'team_mood'
  ].filter((cat, idx, arr) => cat !== triggerKind && arr.indexOf(cat) === idx);

  const followUps = [];
  for(let i = 0; i < totalQuestions - 1; i++){
    const cat = followUpCategories[(seed + i) % followUpCategories.length];
    const qData = pickFromBank(cat, i + 3);
    if(!qData) continue;
    const fReporterId = otherReporters[(seed + i * 3) % otherReporters.length] || 'enrique_rojas';
    const fProfile = xProfileById(fReporterId);
    followUps.push({
      triggerKind: cat,
      triggerLabel: qData.triggerLabel,
      question: qData.question,
      options: qData.options,
      reporter: {
        profileId: fProfile.id,
        name: fProfile.name,
        handle: fProfile.handle,
        role: fProfile.role
      }
    });
  }

  return {
    id: eventId,
    gameId: completedGame.gameId ?? eventId,
    date: gameDate,
    stage,
    triggerKind,
    triggerLabel,
    ownUid,
    ownName: ownTeam?.name ?? ownUid,
    ownShort: ownTeam?.short ?? ownUid,
    opponentUid: oppUid,
    opponentName: oppTeam?.name ?? oppUid,
    opponentShort: oppTeam?.short ?? oppUid,
    won,
    score: { own: ownRuns, opponent: oppRuns },
    mentionedPlayerUid,
    mentionedPlayerName,
    questionIndex: 1,
    totalQuestions: 1 + followUps.length,
    followUps,
    reporter: {
      profileId: reporterProfile.id,
      name: reporterProfile.name,
      handle: reporterProfile.handle,
      role: reporterProfile.role
    },
    question,
    options: primaryOptions ?? buildOptionsForTrigger({
      triggerKind,
      ownTeam,
      oppTeam,
      managerName,
      won,
      mentionedPlayerName,
      mentionedPlayerUid
    })
  };
}

export function queuePostGamePressIfTriggered(career, completedGame, opts = {}){
  if(!career?.universe || !completedGame) return { career, event: null };
  const ownUid = career.manager?.currentTeamUid;
  const state = readPostGamePressState(career, ownUid);
  const event = detectPostGamePressTrigger(career, completedGame, opts);
  if(!event || state.resolvedIds.includes(event.id)){
    return { career, event: null };
  }
  const targetTeamUid = event.ownUid || ownUid;
  return {
    career: {
      ...career,
      universe: writePostGamePressState(career, targetTeamUid, {
        ...state,
        pending: event
      })
    },
    event
  };
}

export function resolvePostGamePressConference(career, optionId, { event = null } = {}){
  if(!career?.universe) throw Error('Abre una carrera activa para responder a la prensa.');
  const targetTeamUid = event?.ownUid || career.manager?.currentTeamUid;
  const state = readPostGamePressState(career, targetTeamUid);
  const activeEvent = event ?? state.pending;
  if(!activeEvent) throw Error('No hay una rueda de prensa post-partido pendiente.');
  const option = activeEvent.options?.find(o => o.id === optionId);
  if(!option) throw Error('Selecciona una respuesta válida para la rueda de prensa.');

  let next = career;
  const eff = option.effects;
  const scaledClubhouseMorale = eff.clubhouseMorale > 0
    ? computeTeamTalkMoraleDelta(eff.clubhouseMorale, career)
    : eff.clubhouseMorale;

  if(scaledClubhouseMorale !== 0){
    next = adjustTeamMorale(next, activeEvent.ownUid, scaledClubhouseMorale);
  }
  if(activeEvent.mentionedPlayerUid && eff.playerMorale !== 0){
    const scaledPlayerDelta = eff.playerMorale > 0
      ? computeTeamTalkMoraleDelta(eff.playerMorale, career)
      : eff.playerMorale;
    next = adjustPlayerMorale(next, activeEvent.mentionedPlayerUid, scaledPlayerDelta);
  }

  const pressState = readPressState(next);
  const nextPulse = {
    fans: clampPulse(pressState.pulse.fans + eff.fansDelta),
    clubhouse: clampPulse(pressState.pulse.clubhouse + eff.clubhouseMorale * 2),
    media: clampPulse(pressState.pulse.media + eff.mediaDelta)
  };

  const conferenceEntry = {
    id: `pc_pg_${activeEvent.id}`,
    seasonLabel: next.universe.seasonLabel,
    gamesPlayed: (next.universe.games ?? []).filter(g => g.season === next.universe.seasonLabel).length,
    topic: 'jornada',
    topicLabel: `Post-Partido · ${activeEvent.triggerLabel}`,
    managerName: next.manager?.name ?? 'Dirigente',
    teamUid: activeEvent.ownUid,
    headline: option.headline,
    quote: option.quote,
    reporterName: activeEvent.reporter.name,
    reporterOutletId: activeEvent.reporter.profileId,
    reporterOutlet: activeEvent.reporter.handle,
    delta: {
      fans: eff.fansDelta,
      clubhouse: eff.clubhouseMorale,
      media: eff.mediaDelta
    },
    moraleDelta: scaledClubhouseMorale,
    exchanges: [
      {
        category: activeEvent.triggerLabel,
        reporter: `${activeEvent.reporter.name} (${activeEvent.reporter.handle})`,
        outletId: activeEvent.reporter.profileId,
        tone: option.personality,
        quote: option.quote
      }
    ]
  };

  const historyItem = {
    id: activeEvent.id,
    date: activeEvent.date,
    triggerKind: activeEvent.triggerKind,
    triggerLabel: activeEvent.triggerLabel,
    reporterHandle: activeEvent.reporter.handle,
    reporterName: activeEvent.reporter.name,
    optionId: option.id,
    personality: option.personality,
    headline: option.headline,
    quote: option.quote,
    boardDelta: eff.boardDelta,
    fansDelta: eff.fansDelta,
    clubhouseMoraleDelta: scaledClubhouseMorale,
    mentionedPlayerUid: activeEvent.mentionedPlayerUid ?? null
  };

  const remainingFollowUps = Array.isArray(activeEvent.followUps) ? activeEvent.followUps : [];
  const nextFollowUp = remainingFollowUps[0] ?? null;
  const nextPending = nextFollowUp
    ? {
        ...activeEvent,
        triggerKind: nextFollowUp.triggerKind,
        triggerLabel: nextFollowUp.triggerLabel,
        reporter: nextFollowUp.reporter,
        question: nextFollowUp.question,
        options: nextFollowUp.options,
        questionIndex: (activeEvent.questionIndex ?? 1) + 1,
        totalQuestions: activeEvent.totalQuestions ?? (1 + remainingFollowUps.length),
        followUps: remainingFollowUps.slice(1)
      }
    : null;

  const nextPressState = {
    pending: nextPending,
    history: [historyItem, ...state.history].slice(0, 24),
    resolvedIds: nextPending
      ? state.resolvedIds
      : [...new Set([...state.resolvedIds, activeEvent.id])].slice(-80)
  };
  const resolvedTeamUid = activeEvent.ownUid || targetTeamUid;
  const universeWithPostGame = writePostGamePressState(next, resolvedTeamUid, nextPressState);

  next = {
    ...next,
    universe: {
      ...universeWithPostGame,
      pressCenter: {
        ...next.universe.pressCenter,
        pulse: nextPulse,
        conferences: [...pressState.conferences, conferenceEntry].slice(-24)
      },
      ...(isOnlineCareer(next) && resolvedTeamUid ? {
        pressCenterByTeam: {
          ...(next.universe?.pressCenterByTeam ?? {}),
          [resolvedTeamUid]: { pulse: nextPulse }
        }
      } : {})
    }
  };

  const boardRes = adjustBoardConfidence(next, eff.boardDelta, { currentDate: activeEvent.date });
  next = boardRes.career;

  const beforeFeedCount = next.universe?.socialFeed?.posts?.length ?? 0;
  next = generateSocialPostsForEvent(next, {
    type: 'postGamePress',
    date: activeEvent.date,
    postGamePress: {
      id: activeEvent.id,
      ownUid: activeEvent.ownUid,
      opponentUid: activeEvent.opponentUid,
      reporterProfileId: activeEvent.reporter.profileId,
      reporterHandle: activeEvent.reporter.handle,
      triggerLabel: activeEvent.triggerLabel,
      personality: option.personality,
      headline: option.headline,
      quote: option.quote,
      socialSummary: option.socialSummary,
      boardDelta: eff.boardDelta,
      fansDelta: eff.fansDelta,
      mentionedPlayerName: activeEvent.mentionedPlayerName
    }
  });
  const afterFeedCount = next.universe?.socialFeed?.posts?.length ?? 0;

  return {
    career: next,
    event: activeEvent,
    option,
    hasMoreQuestions: Boolean(nextPending),
    nextQuestionIndex: nextPending?.questionIndex ?? null,
    deltas: {
      board: boardRes.delta,
      requestedBoard: eff.boardDelta,
      fans: eff.fansDelta,
      media: eff.mediaDelta,
      clubhouseMorale: scaledClubhouseMorale,
      playerMorale: activeEvent.mentionedPlayerUid ? eff.playerMorale : 0
    },
    boardConfidence: boardRes.confidence,
    fansPulse: nextPulse.fans,
    playerMorale: activeEvent.mentionedPlayerUid ? playerMoraleValue(next.players[activeEvent.mentionedPlayerUid]) : null,
    socialPostsAdded: Math.max(0, afterFeedCount - beforeFeedCount)
  };
}

export function skipPostGamePress(career){
  if(!career?.universe) return career;
  const ownUid = career.manager?.currentTeamUid;
  const state = readPostGamePressState(career, ownUid);
  if(!state.pending) return career;
  const targetTeamUid = state.pending.ownUid || ownUid;
  return {
    ...career,
    universe: writePostGamePressState(career, targetTeamUid, {
      ...state,
      pending: null,
      resolvedIds: [...new Set([...state.resolvedIds, state.pending.id])].slice(-80)
    })
  };
}
