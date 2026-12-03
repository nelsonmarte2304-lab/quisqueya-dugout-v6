import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { createCareer } from '../js/core/game-state.js';
import { completeCareerRosters } from '../js/league/automatic-rosters.js';
import { createCareerGameSession, prepareCareerGame } from '../js/league/career-games.js';
import { computeBoardBreakdown, readBoardState } from '../js/league/board-expectations.js';
import {
  CLUBHOUSE_TALK_TONES,
  classifyClubhousePlayer,
  computeTalkReaction,
  evaluateIndividualTalkAvailability,
  evaluateTeamMeetingAvailability,
  holdIndividualTalk,
  holdTeamMeeting,
  readClubhouseTalksState
} from '../js/league/clubhouse-talks.js';
import { withDefaultLeagueContracts } from '../js/league/default-contracts.js';
import {
  applyPostGameMorale,
  buildMatchMoraleMap,
  playerMoraleValue,
  readPlayerFormBoost
} from '../js/league/player-morale.js';
import {
  POSTGAME_REPORTER_IDS,
  detectPostGamePressTrigger,
  queuePostGamePressIfTriggered,
  readPostGamePressState,
  resolvePostGamePressConference,
  skipPostGamePress
} from '../js/league/postgame-press.js';
import { readPressState } from '../js/league/press-center.js';
import { isImportPlayer } from '../js/league/rosters.js';
import { readSocialFeed } from '../js/league/social-feed.js';
import { tradePlayerOvr } from '../js/league/trade-evaluation.js';
import { validateState } from '../js/storage/validation.js';
import { renderCareerGame } from '../js/ui/career-game-screen.js';
import { renderTeamMeetingModal } from '../js/ui/clubhouse-talks-ui.js';
import { renderPlayerProfile } from '../js/ui/player-profile-screen.js';
import { renderPostGamePressModal } from '../js/ui/postgame-press-modal.js';
import { renderRosters } from '../js/ui/roster-screen.js';

const read = path => JSON.parse(readFileSync(new URL('../data/' + path, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const review = new Map(read('revision_roster_b35.json').jugadores.map(r => [r.id, r]));
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function makeCareer({ teamId = 'licey', backgroundId = 'equilibrado' } = {}){
  return withDefaultLeagueContracts(
    createCareer({ managerName: 'Dirigente B14.55', teamId, backgroundId, catalog, decisions })
  );
}

let cachedBaseMatch = null;
function getBaseRealMatch(){
  if(cachedBaseMatch) return JSON.parse(JSON.stringify(cachedBaseMatch));
  let c = makeCareer({ teamId: 'licey' });
  const day1 = c.universe.rosterCalendar[0].date;
  c = completeCareerRosters(c, { date: day1, reviewByUid: review }).career;
  const prep = prepareCareerGame(c, day1, review);
  const res = createCareerGameSession(c, prep).advance('finish');
  cachedBaseMatch = res.match;
  return JSON.parse(JSON.stringify(cachedBaseMatch));
}

function makeFinishedGame(career, {
  gameId = 'g_test_1',
  date = '2026-10-20',
  awayTeamUid = 'team_aguilas',
  homeTeamUid = 'team_licey',
  awayScore = 2,
  homeScore = 5,
  innings = null,
  pitchingStats = null,
  excludePlayerUids = []
} = {}){
  const baseMatch = getBaseRealMatch();
  const awayTeam = career.teams[awayTeamUid];
  const homeTeam = career.teams[homeTeamUid];
  const excluded = new Set(excludePlayerUids);
  const pickLineup = team => (team.candidatePlayerUids ?? [])
    .filter(uid => career.players[uid]?.listedPosition !== 'P' && !excluded.has(uid))
    .sort((a, b) => (tradePlayerOvr(b) ?? 65) - (tradePlayerOvr(a) ?? 65))
    .slice(0, 9)
    .map((uid, i) => ({ playerUid: uid, name: career.players[uid].name, position: career.players[uid].listedPosition || 'DH', slot: i + 1 }));
  const pickPitcher = team => (team.candidatePlayerUids ?? []).find(uid => career.players[uid]?.listedPosition === 'P');

  const awayLineup = pickLineup(awayTeam);
  const homeLineup = pickLineup(homeTeam);
  const awayPitcher = pickPitcher(awayTeam);
  const homePitcher = pickPitcher(homeTeam);

  const match = {
    ...baseMatch,
    winner: homeScore >= awayScore ? 'home' : 'away',
    score: { away: awayScore, home: homeScore },
    teams: {
      away: { ...baseMatch.teams.away, teamUid: awayTeamUid, name: awayTeam.name, short: awayTeam.short, pitcherUid: awayPitcher, pitcherName: career.players[awayPitcher]?.name, initialLineup: awayLineup, lineup: awayLineup, pitchingStaff: [{ playerUid: awayPitcher, name: career.players[awayPitcher]?.name }] },
      home: { ...baseMatch.teams.home, teamUid: homeTeamUid, name: homeTeam.name, short: homeTeam.short, pitcherUid: homePitcher, pitcherName: career.players[homePitcher]?.name, initialLineup: homeLineup, lineup: homeLineup, pitchingStaff: [{ playerUid: homePitcher, name: career.players[homePitcher]?.name }] }
    }
  };

  if(innings || pitchingStats){
    const events = [];
    if(innings){
      const innAway = innings.away ?? [];
      const innHome = innings.home ?? [];
      for(let i = 0; i < Math.max(innAway.length, innHome.length); i++){
        for(let r = 0; r < (innAway[i] ?? 0); r++){
          events.push({ type: 'RUN_SCORED', inning: i + 1, half: 'TOP', runnerUid: awayLineup[r % awayLineup.length]?.playerUid, pitcherUid: homePitcher, earned: true });
        }
        for(let r = 0; r < (innHome[i] ?? 0); r++){
          events.push({ type: 'RUN_SCORED', inning: i + 1, half: 'BOTTOM', runnerUid: homeLineup[r % homeLineup.length]?.playerUid, pitcherUid: awayPitcher, earned: true });
        }
      }
    }
    if(pitchingStats){
      for(let p = 0; p < (pitchingStats.pitches ?? 0); p++){
        events.push({ type: 'PITCH_RESOLVED', inning: 1, half: pitchingStats.half ?? 'TOP', pitcherUid: pitchingStats.pitcherUid ?? homePitcher });
      }
    }
    match.events = events;
    // Para pruebas con eventos sintéticos, conservamos box-score compatible usando innings/pitchingStats directamente en match
    match.inning = Math.max(9, innings?.away?.length ?? 9, innings?.home?.length ?? 9);
  }

  return {
    gameId,
    date,
    season: career.universe.seasonLabel,
    match
  };
}

test('B14.55-1: Reunión de equipo se habilita ante racha de derrotas, bajón de moral o serie clave y respeta cooldown', () => {
  const career = makeCareer({ teamId: 'licey' });
  const day1 = career.universe.rosterCalendar[0].date;

  // Asegurar que el primer partido en calendario no sea clásico rival para probar estado neutro
  const neutralCareer = {
    ...career,
    universe: {
      ...career.universe,
      rosterCalendar: career.universe.rosterCalendar.map((r, idx) => idx === 0
        ? { ...r, games: r.games.map(g => (g.homeTeamUid === 'team_licey' || g.awayTeamUid === 'team_licey') ? { ...g, homeTeamUid: 'team_licey', awayTeamUid: 'team_toros' } : g) }
        : r)
    }
  };

  const neutralAvail = evaluateTeamMeetingAvailability(neutralCareer, day1);
  assert.equal(neutralAvail.available, false);
  assert.match(neutralAvail.blockedReason, /racha|moral|serie clave/i);

  // 1. Racha de 2 derrotas seguidas habilita reunión
  const loss1 = makeFinishedGame(career, { gameId: 'g1', date: '2026-10-15', awayTeamUid: 'team_toros', homeTeamUid: 'team_licey', awayScore: 5, homeScore: 1 });
  const loss2 = makeFinishedGame(career, { gameId: 'g2', date: '2026-10-16', awayTeamUid: 'team_toros', homeTeamUid: 'team_licey', awayScore: 4, homeScore: 2 });
  const slumpCareer = { ...career, universe: { ...career.universe, games: [loss1, loss2] } };
  const slumpAvail = evaluateTeamMeetingAvailability(slumpCareer, day1);
  assert.equal(slumpAvail.available, true);
  assert.ok(slumpAvail.reasons.some(r => /derrotas/i.test(r)));

  // 2. Bajón de moral habilita reunión aunque no haya derrotas
  const lowMoralePlayers = { ...career.players };
  for(const uid of career.teams.team_licey.candidatePlayerUids.slice(0, 6)){
    lowMoralePlayers[uid] = { ...lowMoralePlayers[uid], moral: 22 };
  }
  const lowMoraleCareer = { ...career, players: lowMoralePlayers };
  assert.equal(evaluateTeamMeetingAvailability(lowMoraleCareer, day1).available, true);

  // 3. Serie clave vs eterno rival (Águilas) habilita reunión
  const rivalCareer = {
    ...career,
    universe: {
      ...career.universe,
      rosterCalendar: career.universe.rosterCalendar.map((r, idx) => idx === 0
        ? { ...r, games: [{ gameId: 'g_rival', homeTeamUid: 'team_licey', awayTeamUid: 'team_aguilas' }] }
        : r)
    }
  };
  const rivalAvail = evaluateTeamMeetingAvailability(rivalCareer, day1);
  assert.equal(rivalAvail.available, true);
  assert.ok(rivalAvail.reasons.some(r => /Clásico LIDOM/i.test(r)));

  // Ejecutar reunión y verificar cooldown de 4 días + validación de estado
  assert.equal(CLUBHOUSE_TALK_TONES.length, 4);
  const res = holdTeamMeeting(lowMoraleCareer, 'fundamentos', { currentDate: '2026-10-17' });
  assert.ok(res.positiveCount > 0);
  assert.equal(validateState(res.career, { catalog, decisions }).ok, true);

  const cooldownCheck = evaluateTeamMeetingAvailability(res.career, '2026-10-18');
  assert.equal(cooldownCheck.available, false);
  assert.equal(cooldownCheck.inCooldown, true);
  assert.equal(cooldownCheck.cooldownDaysLeft, 3);
  assert.throws(() => holdTeamMeeting(res.career, 'motivador', { currentDate: '2026-10-18' }), /reunión reciente/i);
});

test('B14.55-2: Veteranos, prospectos e importados reaccionan distinto y Ex-Pelotero Estrella potencia las charlas', () => {
  const baseCareer = makeCareer({ teamId: 'licey', backgroundId: 'analista_sabermetria' });
  const starCareer = makeCareer({ teamId: 'licey', backgroundId: 'ex_pelotero_estrella' });

  const uids = baseCareer.teams.team_licey.candidatePlayerUids;
  const vetUid = uids.find(u => classifyClubhousePlayer(baseCareer.players[u], baseCareer).archetype === 'veterano');
  const impUid = uids.find(u => isImportPlayer(baseCareer.players[u]));
  let prospUid = uids.find(u => classifyClubhousePlayer(baseCareer.players[u], baseCareer).archetype === 'prospecto');

  // Si el roster base no trae un prospecto menor de 24, marcamos uno como novato draft para probar la matriz
  if(!prospUid){
    prospUid = uids.find(u => u !== vetUid && u !== impUid);
    baseCareer.players[prospUid] = { ...baseCareer.players[prospUid], type: 'NOVATO_DRAFT' };
    starCareer.players[prospUid] = { ...starCareer.players[prospUid], type: 'NOVATO_DRAFT' };
  }
  assert.ok(vetUid && impUid && prospUid);

  const loss1 = makeFinishedGame(baseCareer, { gameId: 'g1', date: '2026-10-15', awayTeamUid: 'team_toros', homeTeamUid: 'team_licey', awayScore: 6, homeScore: 1 });
  const loss2 = makeFinishedGame(baseCareer, { gameId: 'g2', date: '2026-10-16', awayTeamUid: 'team_toros', homeTeamUid: 'team_licey', awayScore: 5, homeScore: 0 });
  const loss3 = makeFinishedGame(baseCareer, { gameId: 'g3', date: '2026-10-17', awayTeamUid: 'team_toros', homeTeamUid: 'team_licey', awayScore: 4, homeScore: 2 });
  const crisisBase = { ...baseCareer, universe: { ...baseCareer.universe, games: [loss1, loss2, loss3] } };
  const crisisStar = { ...starCareer, universe: { ...starCareer.universe, games: [loss1, loss2, loss3] } };

  // En crisis + tono Exigente: veterano sube moral, prospecto baja moral
  const vetExigente = computeTalkReaction(crisisBase.players[vetUid], 'exigente', { career: crisisBase, scope: 'individual' });
  const prospExigente = computeTalkReaction(crisisBase.players[prospUid], 'exigente', { career: crisisBase, scope: 'individual' });
  assert.ok(vetExigente.moraleDelta > 0, 'Veterano debe responder positivamente a Exigente en crisis');
  assert.ok(prospExigente.moraleDelta < 0, 'Prospecto debe perder moral con Exigente en crisis');

  // En crisis + tono Motivador: prospecto responde mucho mejor que con Exigente
  const prospMotivador = computeTalkReaction(crisisBase.players[prospUid], 'motivador', { career: crisisBase, scope: 'individual' });
  assert.ok(prospMotivador.moraleDelta > prospExigente.moraleDelta);

  // Importado responde muy bien a Fundamentos
  const impFundamentos = computeTalkReaction(crisisBase.players[impUid], 'fundamentos', { career: crisisBase, scope: 'individual' });
  assert.ok(impFundamentos.moraleDelta >= 5);

  // Trasfondo Ex-Pelotero Estrella genera mayor impacto positivo que el perfil base
  const starVetMotivador = computeTalkReaction(crisisStar.players[vetUid], 'motivador', { career: crisisStar, scope: 'team' });
  const baseVetMotivador = computeTalkReaction(crisisBase.players[vetUid], 'motivador', { career: crisisBase, scope: 'team' });
  assert.ok(starVetMotivador.moraleDelta > baseVetMotivador.moraleDelta);
});

test('B14.55-3: Charla individual actualiza moral y estado de forma, entra al motor de partido y decae tras jugar', () => {
  const career = makeCareer({ teamId: 'escogido', backgroundId: 'ex_pelotero_estrella' });
  const playerUid = career.teams.team_escogido.candidatePlayerUids.find(u => career.players[u].listedPosition !== 'P');
  const beforeMorale = playerMoraleValue(career.players[playerUid]);

  const talkRes = holdIndividualTalk(career, playerUid, 'motivador', { currentDate: '2026-10-18' });
  assert.ok(talkRes.nextMorale > beforeMorale);
  assert.ok(talkRes.formBoost && talkRes.formBoost.gamesLeft >= 3);
  assert.ok(readPlayerFormBoost(talkRes.career, playerUid));
  assert.equal(validateState(talkRes.career, { catalog, decisions }).ok, true);

  // Cooldown individual de 3 días
  const availNextDay = evaluateIndividualTalkAvailability(talkRes.career, playerUid, '2026-10-19');
  assert.equal(availNextDay.available, false);
  assert.equal(availNextDay.inCooldown, true);

  // buildMatchMoraleMap recoge la moral efectiva con el bono de forma
  const moraleMap = buildMatchMoraleMap(talkRes.career, ['team_escogido', 'team_licey']);
  assert.ok(moraleMap && moraleMap[playerUid] >= 80);

  // Al completar un partido, gamesLeft decae en 1
  const game = makeFinishedGame(talkRes.career, {
    gameId: 'g_decay',
    date: '2026-10-19',
    awayTeamUid: 'team_licey',
    homeTeamUid: 'team_escogido',
    awayScore: 2,
    homeScore: 4
  });
  const after1 = applyPostGameMorale(talkRes.career, [game], '2026-10-19').career;
  assert.equal(readPlayerFormBoost(after1, playerUid).gamesLeft, talkRes.formBoost.gamesLeft - 1);
  assert.ok(readClubhouseTalksState(after1).history.length >= 1);
});

test('B14.55-4: Rueda de Prensa Post-Partido se dispara en partidos clave y pregunta con periodistas reales LIDOM', () => {
  const career = makeCareer({ teamId: 'licey' });

  // 1. Partido normal ahora genera rueda de prensa variada (2-3 preguntas con banco amplio)
  const normalGame = makeFinishedGame(career, {
    gameId: 'g_normal',
    date: '2026-10-18',
    awayTeamUid: 'team_toros',
    homeTeamUid: 'team_licey',
    awayScore: 2,
    homeScore: 4
  });
  const normalEvent = detectPostGamePressTrigger(career, normalGame, { stage: 'calendar-round' });
  assert.ok(normalEvent);
  assert.ok(normalEvent.totalQuestions >= 2 && normalEvent.totalQuestions <= 3);

  // 2. Clásico vs Águilas -> @LuichySanchez
  const classicGame = makeFinishedGame(career, {
    gameId: 'g_classic',
    date: '2026-10-19',
    awayTeamUid: 'team_aguilas',
    homeTeamUid: 'team_licey',
    awayScore: 3,
    homeScore: 5
  });
  const classicEvent = detectPostGamePressTrigger(career, classicGame, { stage: 'calendar-round' });
  assert.ok(classicEvent);
  assert.equal(classicEvent.triggerKind, 'rivalry_classic');
  assert.equal(classicEvent.reporter.handle, '@LuichySanchez');
  assert.equal(classicEvent.options.length, 4);

  // 3. Remontada en el 9no -> @SussyJimenez
  const comebackGame = makeFinishedGame(career, {
    gameId: 'g_comeback',
    date: '2026-10-20',
    awayTeamUid: 'team_toros',
    homeTeamUid: 'team_licey',
    awayScore: 4,
    homeScore: 5,
    innings: { away: [0, 2, 0, 2, 0, 0, 0, 0, 0], home: [0, 1, 0, 0, 1, 0, 0, 0, 3] }
  });
  const comebackEvent = detectPostGamePressTrigger(career, comebackGame);
  assert.equal(comebackEvent.triggerKind, 'comeback_9th');
  assert.equal(comebackEvent.reporter.handle, '@SussyJimenez');

  // 4. Pitcher cansado dejado en la loma (>= 105 pitcheos) -> @williamaish
  const homePitcher = career.teams.team_licey.candidatePlayerUids.find(u => career.players[u].listedPosition === 'P');
  const tiredGame = makeFinishedGame(career, {
    gameId: 'g_tired',
    date: '2026-10-21',
    awayTeamUid: 'team_toros',
    homeTeamUid: 'team_licey',
    awayScore: 5,
    homeScore: 2,
    pitchingStats: { pitcherUid: homePitcher, pitches: 108, half: 'TOP' }
  });
  const tiredEvent = detectPostGamePressTrigger(career, tiredGame);
  assert.equal(tiredEvent.triggerKind, 'tired_pitcher');
  assert.equal(tiredEvent.reporter.handle, '@williamaish');
  assert.equal(tiredEvent.mentionedPlayerUid, homePitcher);
  const pitcherRefName = career.players[homePitcher].name;
  const umpireOpt = tiredEvent.options.find(o => o.id === 'criticar_arbitro');
  assert.ok(umpireOpt && umpireOpt.quote.includes(pitcherRefName), 'La opción de árbitro en tired_pitcher debe explicar la relación con el pitcher cansado');

  // 5. Estrella saludable sentada en banca -> @williamaish
  const starBatter = career.teams.team_licey.candidatePlayerUids.find(u => career.players[u].listedPosition !== 'P' && (tradePlayerOvr(u) ?? 0) >= 80);
  if(starBatter){
    const benchedGame = makeFinishedGame(career, {
      gameId: 'g_bench',
      date: '2026-10-22',
      awayTeamUid: 'team_toros',
      homeTeamUid: 'team_licey',
      awayScore: 3,
      homeScore: 1,
      excludePlayerUids: [starBatter]
    });
    const benchedEvent = detectPostGamePressTrigger(career, benchedGame);
    assert.equal(benchedEvent.triggerKind, 'benched_star');
    assert.equal(benchedEvent.reporter.handle, '@williamaish');
    assert.equal(benchedEvent.mentionedPlayerUid, starBatter);
    const starName = career.players[starBatter].name;
    assert.ok(
      benchedEvent.options.every(o => !/árbitro|zona de strike/i.test(`${o.label} ${o.quote}`)),
      'Cuando preguntan por sentar a una estrella no debe haber una respuesta fuera de contexto sobre el árbitro'
    );
    assert.ok(
      benchedEvent.options.every(o => `${o.label} ${o.quote}`.includes(starName)),
      'Todas las respuestas para benched_star deben abordar directamente al jugador mencionado'
    );
  }

  // Todos los reporteros pertenecen a los 3 indicados
  assert.ok(POSTGAME_REPORTER_IDS.includes('luichy_sanchez'));
  assert.ok(POSTGAME_REPORTER_IDS.includes('william_aish'));
  assert.ok(POSTGAME_REPORTER_IDS.includes('sussy_jimenez'));
});

test('B14.55-5: Respuestas en Rueda de Prensa impactan moral, barra de Directiva, Fanaticada y feed Twt LIDOM', () => {
  let career = makeCareer({ teamId: 'licey' });
  const homePitcher = career.teams.team_licey.candidatePlayerUids.find(u => career.players[u].listedPosition === 'P');
  const tiredGame = makeFinishedGame(career, {
    gameId: 'g_press_impact',
    date: '2026-10-21',
    awayTeamUid: 'team_aguilas',
    homeTeamUid: 'team_licey',
    awayScore: 6,
    homeScore: 2,
    pitchingStats: { pitcherUid: homePitcher, pitches: 108, half: 'TOP' }
  });

  const queued = queuePostGamePressIfTriggered(career, tiredGame, { stage: 'calendar-round', currentDate: '2026-10-21' });
  assert.ok(queued.event);
  assert.ok(readPostGamePressState(queued.career).pending);

  const initialBoard = computeBoardBreakdown(queued.career).confidence;
  const initialFans = readPressState(queued.career).pulse.fans;
  const initialPitcherMorale = playerMoraleValue(queued.career.players[homePitcher]);
  const initialPostsCount = readSocialFeed(queued.career).posts.length;

  // Respuesta 1: Respaldar al jugador -> sube moral del pitcher, baja ligeramente directiva (-1), genera 2 posts en Twt LIDOM
  const resBack = resolvePostGamePressConference(queued.career, 'respaldar_jugador');
  assert.ok(resBack.playerMorale > initialPitcherMorale, 'Respaldar al jugador debe subir su moral');
  assert.ok(resBack.socialPostsAdded >= 2, 'Debe generar posts automáticos en Twt LIDOM');
  assert.equal(readPostGamePressState(resBack.career).pending?.questionIndex, 2);
  let finishCareer = resBack.career;
  while(readPostGamePressState(finishCareer).pending){
    finishCareer = resolvePostGamePressConference(finishCareer, 'autocritica').career;
  }
  assert.equal(readPostGamePressState(finishCareer).pending, null);
  assert.equal(validateState(resBack.career, { catalog, decisions }).ok, true);

  const feedPosts = readSocialFeed(resBack.career).posts;
  assert.ok(feedPosts.length > initialPostsCount);
  assert.ok(feedPosts.some(p => p.profileId === 'william_aish' && p.text.includes('EN SALA DE PRENSA')));

  // Respuesta 2 (sobre otro clon): Exigir más intensidad -> sube Directiva y Fanaticada, baja moral del jugador
  const resIntense = resolvePostGamePressConference(queued.career, 'exigir_intensidad');
  assert.ok(resIntense.boardConfidence > initialBoard, 'Exigir intensidad debe subir confianza de Directiva');
  assert.equal(computeBoardBreakdown(resIntense.career).confidence, resIntense.boardConfidence);
  assert.equal(readBoardState(resIntense.career).pressConfidenceDelta, 4);
  assert.ok(resIntense.fansPulse > initialFans);
  assert.ok(resIntense.playerMorale < initialPitcherMorale);

  // Omitir rueda de prensa limpia pending y evita reabrir el mismo evento
  const skipped = skipPostGamePress(queued.career);
  assert.equal(readPostGamePressState(skipped).pending, null);
  assert.equal(queuePostGamePressIfTriggered(skipped, tiredGame).event, null);
});

test('B14.55-6: UI de Charlas de Clubhouse y Modal de Rueda de Prensa Post-Partido renderizan en Estadio de Noche', () => {
  const career = makeCareer({ teamId: 'licey' });
  const playerUid = career.teams.team_licey.candidatePlayerUids.find(u => career.players[u].listedPosition !== 'P');
  const talked = holdIndividualTalk(career, playerUid, 'fundamentos', { currentDate: '2026-10-18' }).career;

  const rostersHtml = renderRosters({
    career: talked,
    store: {},
    rosterReviewByUid: review,
    logos: {}
  }, esc);
  assert.ok(rostersHtml.includes('Convocar Reunión de Equipo'));
  assert.ok(rostersHtml.includes('data-act="clubhouse-meeting-open"'));
  assert.ok(rostersHtml.includes('Enfocado') || rostersHtml.includes('Encendido'));

  const playerUid2 = talked.teams.team_licey.candidatePlayerUids.find(u => u !== playerUid && talked.players[u].listedPosition !== 'P');
  const profileHtml = renderPlayerProfile({
    player: talked.players[playerUid2],
    career: talked,
    owner: talked.teams.team_licey,
    backLabel: 'Volver a jugadores',
    individualTalkOpen: true,
    logos: {},
    playerPhotos: {}
  }, esc);
  assert.ok(profileHtml.includes('Charla Individual'));
  assert.ok(profileHtml.includes('id="clubhouse-individual-talk-form"'));
  assert.ok(profileHtml.includes('Exigente / Llamado de atención'));

  const classicGame = makeFinishedGame(talked, {
    gameId: 'g_ui_classic',
    date: '2026-10-19',
    awayTeamUid: 'team_aguilas',
    homeTeamUid: 'team_licey',
    awayScore: 2,
    homeScore: 6
  });
  const queued = queuePostGamePressIfTriggered(talked, classicGame);

  const modalTeamHtml = renderTeamMeetingModal(queued.career, { currentDate: '2026-10-19', logos: {} }, esc);
  assert.ok(modalTeamHtml.includes('id="clubhouse-team-meeting-form"'));

  const modalPressHtml = renderPostGamePressModal(queued.career, { event: queued.event, logos: {}, mediaAvatars: {} }, esc);
  assert.ok(modalPressHtml.includes('@LuichySanchez'));
  assert.ok(modalPressHtml.includes('Autocrítica'));
  assert.ok(modalPressHtml.includes('Respaldar al jugador'));
  assert.ok(modalPressHtml.includes('Criticar zona del árbitro'));
  assert.ok(modalPressHtml.includes('Exigir más intensidad'));

  const gameHtml = renderCareerGame({
    fixture: { gameId: 'g_ui_classic', date: '2026-10-19', round: 1 },
    result: { season: talked.universe.seasonLabel, match: getBaseRealMatch() },
    saving: false,
    canSave: true,
    pendingPressEvent: queued.event
  }, esc);
  assert.ok(gameHtml.includes('data-act="postgame-press-open"'));
});
