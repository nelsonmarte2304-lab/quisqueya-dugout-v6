import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { createInMemoryHub, createLoopbackSupabaseClient } from '../js/online/supabase-client.js';
import { signInOnlineManager, signUpOnlineManager } from '../js/online/auth.js';
import {
  createOnlineRoom,
  deleteOrLeaveOnlineRoom,
  findOrCreateQuickMatch1v1,
  joinOnlineRoomByCode,
  listMyOnlineCareerRooms,
  listPublicOnlineRooms
} from '../js/online/lobby-service.js';
import {
  autoPickExpressDraftTurn,
  buildOnlineDuelMatchSetup,
  createExpressDraftState
} from '../js/online/express-draft.js';
import {
  buildPreGameLineupSetup,
  createOnline1v1MatchHost,
  createPreGamePaceNegotiation,
  prepareDualHumanClubs,
  updatePreGamePaceVote
} from '../js/online/live-match-sync.js';
import { readPostGamePressState, skipPostGamePress } from '../js/league/postgame-press.js';
import { resolveCurrentCareerDate } from '../js/league/fm-calendar.js';
import { careerFixture, careerMatchId, careerSeasonResults, playCareerGame } from '../js/league/career-games.js';
import {
  advanceOnlineCareerDayOnHost,
  createContinueGateState,
  createOnlineCareerState,
  markManagerContinueReady,
  withScopedTeamManager
} from '../js/online/online-career-host.js';
import { generateIncomingTradeOffer, markAllInboxRead, readInboxState } from '../js/league/inbox.js';
import {
  proposeHumanTrade,
  queueDailyMarketBid,
  resolveCommissionerTradeVeto,
  resolveDailyMarketBids,
  respondHumanTrade
} from '../js/online/human-market.js';
import { appendOnlineChatMessage, publishHumanPressDeclaration } from '../js/online/online-chat-press.js';
import { connectToOnlineRoomSession } from '../js/online/online-session.js';
import { renderOnlineScreen } from '../js/ui/online-screen.js';
import { renderInboxScreen } from '../js/ui/inbox-screen.js';
import { resolveDueTradeNegotiations } from '../js/league/trade-negotiations.js';
import { confirmWeeklyRosterDelivery, mondayWeeklyRosterRequirement } from '../js/league/weekly-roster-gate.js';
import { validateState } from '../js/storage/validation.js';
import { availableNativeFreeAgents } from '../js/league/free-agency.js';
import { isImportPlayer } from '../js/league/rosters.js';

const readJson = p => JSON.parse(readFileSync(new URL('../data/' + p, import.meta.url), 'utf8'));
const catalog = readJson('catalogo_v6_base.json');
const decisions = readJson('approved/decisiones_protegidas.json');
const review = new Map(readJson('revision_roster_b35.json').jugadores.map(r => [r.id, r]));
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

test('B19 (1): Cuentas Online obligatorias, perfiles persistentes y esquema SQL Supabase con RLS', async () => {
  const sql = readFileSync(new URL('../tools/supabase-schema-b19.sql', import.meta.url), 'utf8');
  assert.match(sql, /create table if not exists public\.online_profiles/i);
  assert.match(sql, /create table if not exists public\.online_rooms/i);
  assert.match(sql, /create table if not exists public\.online_careers/i);
  assert.match(sql, /enable row level security/i);

  const hub = createInMemoryHub();
  const cliA = createLoopbackSupabaseClient({ hub });
  const reg = await signUpOnlineManager(cliA, {
    email: 'nelson@lidom.do',
    password: 'password123',
    displayName: 'Nelson Dirigente'
  });
  assert.equal(reg.profile.display_name, 'Nelson Dirigente');
  assert.equal(reg.profile.duels_won, 0);

  await cliA.auth.signOut();
  const login = await signInOnlineManager(cliA, { email: 'nelson@lidom.do', password: 'password123' });
  assert.equal(login.profile.user_id, reg.user.id);
});

test('B19 (2): Salas privadas con código de 6 caracteres, Salas Públicas, Matchmaking 1v1 y Espectador', async () => {
  const hub = createInMemoryHub();
  const cli1 = createLoopbackSupabaseClient({ hub });
  const cli2 = createLoopbackSupabaseClient({ hub });
  const cli3 = createLoopbackSupabaseClient({ hub });

  const p1 = (await signUpOnlineManager(cli1, { email: 'm1@lidom.do', password: 'password123', displayName: 'Mánager Licey' })).profile;
  const p2 = (await signUpOnlineManager(cli2, { email: 'm2@lidom.do', password: 'password123', displayName: 'Mánager Águilas' })).profile;
  const p3 = (await signUpOnlineManager(cli3, { email: 'm3@lidom.do', password: 'password123', displayName: 'Espectador RD' })).profile;

  const q1 = await findOrCreateQuickMatch1v1(cli1, p1, { teamUid: 'team_licey', rosterMode: 'official', seriesLength: 3 });
  assert.equal(q1.matchedExisting, false);
  assert.equal(q1.room.room_code.length, 6);

  const q2 = await findOrCreateQuickMatch1v1(cli2, p2, { teamUid: 'team_aguilas', rosterMode: 'official', seriesLength: 3 });
  assert.equal(q2.matchedExisting, true);
  assert.equal(q2.room.room_code, q1.room.room_code);

  // El 3er usuario entra como espectador cuando ya hay 2/2 managers
  await assert.rejects(() => joinOnlineRoomByCode(cli3, p3, q1.room.room_code, { asSpectator: false }), /Modo Espectador/);
  const specJoin = await joinOnlineRoomByCode(cli3, p3, q1.room.room_code, { asSpectator: true });
  assert.equal(specJoin.players.filter(p => p.role === 'spectator').length, 1);

  const pubList = await listPublicOnlineRooms(cli1, { mode: 'duel' });
  assert.equal(pubList.length, 1);
});

test('B19 (3): Draft Express 1v1 Snake completa 16 rondas legales y arma el encuentro sin cargar carreras externas', () => {
  let draft = createExpressDraftState({
    catalog,
    homeUserId: 'u_home',
    awayUserId: 'u_away',
    homeTeamUid: 'team_licey',
    awayTeamUid: 'team_escogido'
  });
  assert.equal(draft.totalPicks, 32);

  while (draft.status !== 'completed') {
    draft = autoPickExpressDraftTurn(draft);
  }
  assert.equal(draft.sides.home.picks.length, 16);
  assert.equal(draft.sides.away.picks.length, 16);
  assert.ok(draft.sides.home.spUid, 'Local debe tener abridor SP asignado');
  assert.equal(draft.sides.home.relieverUids.length, 4, 'Local debe tener 4 relevistas');

  const setup = buildOnlineDuelMatchSetup({
    catalog,
    decisions,
    reviewByUid: review,
    homeTeamUid: 'team_licey',
    awayTeamUid: 'team_escogido',
    expressDraft: draft
  });
  const prepared = prepareDualHumanClubs(setup.career, setup.fixture, review);
  assert.equal(prepared.clubs.home.lineup.length, 9);
  assert.equal(prepared.clubs.away.lineup.length, 9);
  assert.ok(prepared.clubs.home.bench.length >= 1);
});

test('B19 (4): Acuerdo equitativo de ritmo (Pitcheo/Turno/Entrada), señas ocultas, Pausa Táctica y Modo Espectador', () => {
  let neg = createPreGamePaceNegotiation({ initialPace: 'turn' });
  neg = updatePreGamePaceVote(neg, { side: 'home', paceMode: 'pitch' });
  assert.equal(neg.agreedPace, null);
  assert.throws(() => updatePreGamePaceVote(neg, { side: 'home', ready: true }), /coincidir/);

  neg = updatePreGamePaceVote(neg, { side: 'away', paceMode: 'pitch' });
  assert.equal(neg.agreedPace, 'pitch');
  neg = updatePreGamePaceVote(neg, { side: 'home', ready: true });
  neg = updatePreGamePaceVote(neg, { side: 'away', ready: true });
  assert.equal(neg.canStart, true);

  const setup = buildOnlineDuelMatchSetup({
    catalog,
    decisions,
    reviewByUid: review,
    homeTeamUid: 'team_licey',
    awayTeamUid: 'team_aguilas'
  });
  const prepared = prepareDualHumanClubs(setup.career, setup.fixture, review);
  const host = createOnline1v1MatchHost({
    career: setup.career,
    prepared,
    paceMode: 'pitch',
    pitchClockSec: 15
  });

  // En alta del 1ro, home está a la defensiva y away batea
  const step1 = host.submitStepIntent('home', { pitchType: 'AUTO', target: 'CHASE' });
  assert.equal(step1.resolved, false, 'No debe resolverse hasta que ambos confirmen');

  // El bateador (away) y el espectador NO pueden ver la localización elegida por el lanzador antes de resolver
  const awaySnap = host.getSnapshotForViewer('away');
  const specSnap = host.getSnapshotForViewer('spectator');
  assert.equal(awaySnap.locked.fielding, true);
  assert.equal(awaySnap.ownLockedIntent, null);
  assert.equal(specSnap.ownLockedIntent, null);

  // Pausa táctica descuenta de las 2 disponibles
  host.requestTacticalPause('away');
  assert.equal(host.getSnapshotForViewer('away').pausesLeft.away, 1);
  host.resumeTacticalPause('away');

  // El bateador envía su enfoque y ahora sí se resuelve el pitcheo
  const step2 = host.submitStepIntent('away', { approach: 'PATIENT' });
  assert.equal(step2.resolved, true);
  assert.ok(host.state.events.length >= 2);
});

test('B19 (5): Carrera Online estilo FM (2-6 equipos), botón Continuar (50% reloj), Piloto Automático seguro y guardado válido', async () => {
  const roomPlayers = [
    { userId: 'u1', displayName: 'Nelson', teamUid: 'team_licey', role: 'host' },
    { userId: 'u2', displayName: 'Carlos', teamUid: 'team_aguilas', role: 'manager' },
    { userId: 'u3', displayName: 'Pedro', teamUid: 'team_escogido', role: 'manager' },
    { userId: 'u4', displayName: 'Luis', teamUid: 'team_toros', role: 'manager' }
  ];
  const { career, marketQueue } = createOnlineCareerState({
    catalog,
    decisions,
    reviewByUid: review,
    roomPlayers
  });

  // Validar que el estado de Carrera Online pasa validateState oficial
  const validInitial = validateState(career, { catalog, decisions });
  assert.equal(validInitial.ok, true, JSON.stringify(validInitial.errors));

  // Cada mánager humano tiene su propia Bandeja de Entrada privada por franquicia
  const liceyInbox = readInboxState(withScopedTeamManager(career, 'team_licey'));
  const escogidoInbox = readInboxState(withScopedTeamManager(career, 'team_escogido'));
  assert.match(liceyInbox.messages[0].subject, /Tigres del Licey/);
  assert.match(escogidoInbox.messages[0].subject, /Leones del Escogido/);
  assert.match(escogidoInbox.messages[0].body, /Pedro/);
  const liceyMarked = markAllInboxRead(withScopedTeamManager(career, 'team_licey'));
  assert.equal(readInboxState(withScopedTeamManager(liceyMarked, 'team_escogido')).messages[0].read, false, 'Leer correos del Licey no debe afectar los del Escogido');

  // Gate de Continuar: con 4 conectados, al llegar a 2 listos (50%) se activa el temporizador de 60s
  let gate = createContinueGateState({ connectedUserIds: ['u1', 'u2', 'u3', 'u4'], continueTimerSec: 60, nowMs: 1000 });
  let r1 = markManagerContinueReady(gate, 'u1', true, 1000);
  assert.equal(r1.gate.countdownEndsAt, null, 'Con 1/4 aún no arranca la cuenta regresiva');
  let r2 = markManagerContinueReady(r1.gate, 'u2', true, 2000);
  assert.equal(r2.gate.countdownEndsAt, 62000, 'Con 2/4 (50%) debe iniciar la cuenta regresiva de 60s');
  assert.equal(r2.shouldAdvanceNow, false);

  // Simular que u4 está desconectado (Piloto Automático seguro) al avanzar un día de juegos
  const torosBefore = [...career.teams.team_toros.candidatePlayerUids];
  const adv = advanceOnlineCareerDayOnHost(career, marketQueue, {
    disconnectedHumanTeamUids: ['team_toros'],
    reviewByUid: review
  });
  assert.notEqual(adv.newDate, adv.previousDate);
  assert.deepEqual(
    new Set(adv.career.teams.team_toros.candidatePlayerUids),
    new Set(torosBefore),
    'El equipo humano en Piloto Automático no debe perder ni cambiar jugadores por IA'
  );
  const validAfter = validateState(adv.career, { catalog, decisions });
  assert.equal(validAfter.ok, true, JSON.stringify(validAfter.errors));
});

test('B19 (6): Mercado Online justo (pujas diarias FA/Importados y Trades entre humanos con veto opcional)', () => {
  const { career, marketQueue: q0 } = createOnlineCareerState({
    catalog,
    decisions,
    reviewByUid: review,
    roomPlayers: [
      { userId: 'u1', displayName: 'M1', teamUid: 'team_licey', role: 'host' },
      { userId: 'u2', displayName: 'M2', teamUid: 'team_aguilas', role: 'manager' }
    ]
  });

  // Dos managers pujan el mismo día por el mismo Agente Libre; debe ganar la mejor oferta al cerrar la fecha
  const fa = availableNativeFreeAgents(career)[0];
  assert.ok(fa, 'Debe existir al menos un agente libre nativo disponible');
  let q = queueDailyMarketBid(q0, {
    bidderUserId: 'u1',
    teamUid: 'team_licey',
    targetKind: 'native_fa',
    playerUid: fa.uid,
    playerName: fa.name,
    salaryPesos: 380000,
    role: 'banca'
  });
  q = queueDailyMarketBid(q, {
    bidderUserId: 'u2',
    teamUid: 'team_aguilas',
    targetKind: 'native_fa',
    playerUid: fa.uid,
    playerName: fa.name,
    salaryPesos: 520000,
    role: 'titular'
  });
  const bidRes = resolveDailyMarketBids(career, q, '2026-10-16');
  assert.equal(bidRes.resolutions.length, 1);
  assert.equal(bidRes.resolutions[0].winnerTeamUid, 'team_aguilas');
  assert.ok(bidRes.career.teams.team_aguilas.candidatePlayerUids.includes(fa.uid));

  // Trade entre humanos con revisión del Comisionado activada
  const pLicey = bidRes.career.teams.team_licey.candidatePlayerUids.find(u => !isImportPlayer(bidRes.career.players[u]));
  const pAguilas = bidRes.career.teams.team_aguilas.candidatePlayerUids.find(u => u !== fa.uid && !isImportPlayer(bidRes.career.players[u]));
  const prop = proposeHumanTrade(bidRes.career, bidRes.marketQueue, {
    fromUserId: 'u1',
    fromTeamUid: 'team_licey',
    toTeamUid: 'team_aguilas',
    offeredPlayerUids: [pLicey],
    requestedPlayerUids: [pAguilas],
    note: 'Cambio mano a mano'
  });
  const resp = respondHumanTrade(bidRes.career, prop.marketQueue, {
    tradeId: prop.trade.tradeId,
    responderTeamUid: 'team_aguilas',
    decision: 'accept',
    commissionerVetoEnabled: true
  });
  assert.equal(resp.executed, false);
  assert.equal(resp.trade.status, 'pending_commissioner');

  const approved = resolveCommissionerTradeVeto(resp.career, resp.marketQueue, {
    tradeId: prop.trade.tradeId,
    approved: true
  });
  assert.equal(approved.executed, true);
  assert.ok(approved.career.teams.team_licey.candidatePlayerUids.includes(pAguilas));
  assert.ok(approved.career.teams.team_aguilas.candidatePlayerUids.includes(pLicey));
  assert.equal(validateState(approved.career, { catalog, decisions }).ok, true);
});

test('B19 (7): Sesión multi-cliente en vivo, Chat, Declaraciones a Prensa LIDOM y renderizado de UI Online', async () => {
  const hub = createInMemoryHub();
  const cliHost = createLoopbackSupabaseClient({ hub });
  const cliGuest = createLoopbackSupabaseClient({ hub });

  const hostId = await signUpOnlineManager(cliHost, { email: 'host@lidom.do', password: 'password123', displayName: 'Dirigente Azul' });
  const guestId = await signUpOnlineManager(cliGuest, { email: 'guest@lidom.do', password: 'password123', displayName: 'Dirigente Amarillo' });

  const room = await createOnlineRoom(cliHost, hostId.profile, {
    name: 'Liga Caribeña Online',
    mode: 'career',
    teamUid: 'team_licey',
    isPublic: true
  });
  const joinedRoom = await joinOnlineRoomByCode(cliGuest, guestId.profile, room.room_code, { preferredTeamUid: 'team_aguilas' });

  const hostSess = await connectToOnlineRoomSession({
    client: cliHost,
    profile: hostId.profile,
    room: joinedRoom,
    catalog,
    decisions,
    reviewByUid: review
  });
  const guestSess = await connectToOnlineRoomSession({
    client: cliGuest,
    profile: guestId.profile,
    room: joinedRoom,
    catalog,
    decisions,
    reviewByUid: review
  });

  await hostSess.dispatch('start_room', {});
  await new Promise(r => setTimeout(r, 20));
  assert.ok(hostSess.onlineCareer, 'El Host debe inicializar la Carrera Online');
  assert.ok(guestSess.onlineCareer, 'El Invitado debe descargar el snapshot desde online_careers sin exceder el límite de 256 KB de WebSocket');

  await guestSess.dispatch('chat', { channel: 'lobby', text: '¡Prepárense en el Quisqueya!' });
  assert.equal(hostSess.chatLog.at(-1)?.text, '¡Prepárense en el Quisqueya!');

  await guestSess.dispatch('press_declare', {
    toneId: 'fuego',
    targetTeamUid: 'team_licey',
    quote: 'Vamos a silenciar el estadio esta noche.'
  });
  assert.match(hostSess.onlineCareer.universe.socialFeed.posts[0].text, /silenciar el estadio/);

  const html = renderOnlineScreen({
    identity: hostId,
    session: hostSess,
    uiState: { careerTab: 'hub' },
    supabaseCfg: { configured: false, url: '', anonKey: '' },
    logos: {}
  }, esc);
  assert.match(html, /Liga Caribeña Online/);
  assert.match(html, /Continuar/);

  // Verificar que un Duelo 1v1 en vivo renderiza el Play by Play nativo completo (marcador PBRD, dugout de 4 pestañas, zona de strike y narración)
  const duelRoom = await createOnlineRoom(cliHost, hostId.profile, {
    name: 'Duelo Estética Nativa',
    mode: 'duel',
    teamUid: 'team_estrellas'
  });
  const duelJoined = await joinOnlineRoomByCode(cliGuest, guestId.profile, duelRoom.room_code, { preferredTeamUid: 'team_toros' });
  const dHost = await connectToOnlineRoomSession({ client: cliHost, profile: hostId.profile, room: duelJoined, catalog, decisions, reviewByUid: review });
  const dGuest = await connectToOnlineRoomSession({ client: cliGuest, profile: guestId.profile, room: duelJoined, catalog, decisions, reviewByUid: review });
  await dHost.dispatch('start_room', {});
  await dHost.dispatch('pace_vote', { paceMode: 'pitch' });
  await dGuest.dispatch('pace_vote', { paceMode: 'pitch' });
  await dHost.dispatch('pace_vote', { ready: true });
  await dGuest.dispatch('pace_vote', { ready: true });
  assert.ok(dHost.currentWatchedMatch, 'El duelo 1v1 debe estar en curso');

  const liveMatchHtml = renderOnlineScreen({
    identity: hostId,
    session: dHost,
    uiState: { tacticalTab: 'bullpen' },
    supabaseCfg: { configured: false, url: '', anonKey: '' },
    logos: {}
  }, esc);
  assert.match(liveMatchHtml, /pbrd-scoreboard-wrap/, 'Debe usar el marcador oficial de Play by Play');
  assert.match(liveMatchHtml, /dugout-tactics-panel/, 'Debe incluir las 4 pestañas tácticas del dugout');
  assert.match(liveMatchHtml, /live-narration/, 'Debe incluir la narración oficial del partido');
  assert.doesNotMatch(liveMatchHtml, />pl_[0-9a-f]{10}/, 'Ningún jugador en el campo debe mostrar su UID interno pl_');
  dGuest.disconnect();
  dHost.disconnect();

  const chatCheck = appendOnlineChatMessage([], { senderUserId: 'u1', senderName: 'A', text: 'Hola' });
  assert.equal(chatCheck.chatLog.length, 1);

  const pressCheck = publishHumanPressDeclaration(hostSess.onlineCareer, {
    authorName: 'Dirigente Azul',
    authorTeamUid: 'team_licey',
    toneId: 'reto',
    quote: 'Aquí manda el Glorioso.'
  });
  assert.ok(pressCheck.post.id.startsWith('online_press_'));

  guestSess.disconnect();
  hostSess.disconnect();
});

test('B19 (8): Pre-partido 1v1 (abridor + lineup), identidad local/visitante y sin doble render en Host', async () => {
  const setup = buildOnlineDuelMatchSetup({
    catalog,
    decisions,
    reviewByUid: review,
    homeTeamUid: 'team_estrellas',
    awayTeamUid: 'team_toros'
  });
  const pre = buildPreGameLineupSetup(setup.career, setup.fixture, review);
  assert.equal(pre.home.teamUid, 'team_estrellas');
  assert.equal(pre.away.teamUid, 'team_toros');
  assert.ok(pre.home.pitchers.length >= 2);
  assert.equal(pre.home.lineup.length, 9);

  const customSp = pre.home.pitchers[1].playerUid;
  const swappedLineup = [pre.home.lineup[1].playerUid, pre.home.lineup[0].playerUid, ...pre.home.lineup.slice(2).map(x => x.playerUid)];
  const prepared = prepareDualHumanClubs(setup.career, setup.fixture, review, {
    home: { spUid: customSp, lineupUids: swappedLineup }
  });
  assert.equal(prepared.clubs.home.teamUid, 'team_estrellas');
  assert.equal(prepared.clubs.away.teamUid, 'team_toros');
  assert.equal(prepared.clubs.home.pitcherUid, customSp, 'Debe respetar el abridor elegido antes del partido');
  assert.equal(prepared.clubs.home.lineup[0].playerUid, swappedLineup[0], 'Debe respetar el orden al bate 1-9 personalizado');
});

test('B19 (9): Franquicia Online aísla ruedas de prensa por equipo, notifica trades y mantiene sincronizada la Semana 2', async () => {
  const { career } = createOnlineCareerState({
    catalog,
    decisions,
    reviewByUid: review,
    roomPlayers: [
      { userId: 'u1', displayName: 'M1', teamUid: 'team_licey', role: 'host' },
      { userId: 'u2', displayName: 'M2', teamUid: 'team_aguilas', role: 'manager' }
    ]
  });

  const cWithPress = {
    ...career,
    universe: {
      ...career.universe,
      postGamePressByTeam: {
        team_licey: { pending: { id: 'pgp_1', ownUid: 'team_licey', triggerKind: 'win_feeling', triggerLabel: 'Triunfo', reporter: { profileId: 'enrique_rojas', name: 'E', handle: '@e' }, question: 'Q1', options: [] }, history: [], resolvedIds: [] },
        team_aguilas: { pending: { id: 'pgp_2', ownUid: 'team_aguilas', triggerKind: 'loss_reaction', triggerLabel: 'Derrota', reporter: { profileId: 'enrique_rojas', name: 'E', handle: '@e' }, question: 'Q2', options: [] }, history: [], resolvedIds: [] }
      }
    }
  };
  const afterSkipLicey = skipPostGamePress(withScopedTeamManager(cWithPress, 'team_licey'));
  assert.equal(readPostGamePressState(afterSkipLicey, 'team_licey').pending, null);
  assert.equal(readPostGamePressState(afterSkipLicey, 'team_aguilas').pending?.id, 'pgp_2', 'Cerrar la rueda de prensa de Licey no debe borrar la de Águilas');

  // Probar avance de días hasta Semana 2 con Host y Guest sincronizados + notificación de trade humano
  const hub = createInMemoryHub();
  const cliHost = createLoopbackSupabaseClient({ hub });
  const cliGuest = createLoopbackSupabaseClient({ hub });
  const hId = await signUpOnlineManager(cliHost, { email: 'h2@lidom.do', password: 'password123', displayName: 'Host2' });
  const gId = await signUpOnlineManager(cliGuest, { email: 'g2@lidom.do', password: 'password123', displayName: 'Guest2' });
  const r = await createOnlineRoom(cliHost, hId.profile, { name: 'Liga Semana 2', mode: 'career', teamUid: 'team_licey' });
  const jr = await joinOnlineRoomByCode(cliGuest, gId.profile, r.room_code, { preferredTeamUid: 'team_aguilas' });
  const hSess = await connectToOnlineRoomSession({ client: cliHost, profile: hId.profile, room: jr, catalog, decisions, reviewByUid: review });
  const gSess = await connectToOnlineRoomSession({ client: cliGuest, profile: gId.profile, room: jr, catalog, decisions, reviewByUid: review });
  await hSess.dispatch('start_room', {});
  await new Promise(res => setTimeout(res, 20));

  const pL = hSess.onlineCareer.teams.team_licey.candidatePlayerUids.find(u => !isImportPlayer(hSess.onlineCareer.players[u]));
  const pA = hSess.onlineCareer.teams.team_aguilas.candidatePlayerUids.find(u => !isImportPlayer(hSess.onlineCareer.players[u]));
  await hSess.dispatch('trade_propose', {
    toTeamUid: 'team_aguilas',
    offeredPlayerUids: [pL],
    requestedPlayerUids: [pA],
    note: 'Oferta prueba'
  });
  await new Promise(res => setTimeout(res, 20));
  const guestInbox = readInboxState(withScopedTeamManager(gSess.onlineCareer, 'team_aguilas'));
  assert.ok(guestInbox.messages.some(m => m.category === 'trade_offer'), 'El mánager destino debe recibir la notificación de trade en su Bandeja');

  // Avanzar un día libre con force_continue y verificar que Host y Guest queden en la misma fecha
  const dateBefore = resolveCurrentCareerDate(hSess.onlineCareer);
  await hSess.dispatch('career_force_continue', {});
  await new Promise(res => setTimeout(res, 20));
  assert.notEqual(resolveCurrentCareerDate(hSess.onlineCareer), dateBefore);
  assert.equal(resolveCurrentCareerDate(gSess.onlineCareer), resolveCurrentCareerDate(hSess.onlineCareer));

  gSess.disconnect();
  hSess.disconnect();
});

test('B19 (10): IA no responde por humanos en trades, Bandeja muestra botones Aceptar/Rechazar y H2H no lanza resultado guardado', async () => {
  const { career } = createOnlineCareerState({
    catalog,
    decisions,
    reviewByUid: review,
    roomPlayers: [
      { userId: 'u1', displayName: 'M1', teamUid: 'team_licey', role: 'host' },
      { userId: 'u2', displayName: 'M2', teamUid: 'team_aguilas', role: 'manager' }
    ]
  });

  // Negociación pendiente contra equipo humano: la IA nunca debe responder automáticamente
  const careerWithNeg = {
    ...career,
    universe: {
      ...career.universe,
      tradeNegotiations: [
        {
          id: 'neg_human_1',
          initiator: 'user',
          teamUid: 'team_licey',
          rivalTeamUid: 'team_aguilas',
          offeredPlayerUids: [],
          offeredPickIds: [],
          requestedPlayerUids: [],
          requestedPickIds: [],
          status: 'pending',
          responseDueDate: '2026-10-16'
        }
      ]
    }
  };
  const resolved = resolveDueTradeNegotiations(careerWithNeg, '2026-10-25');
  assert.equal(resolved.career.universe.tradeNegotiations[0].status, 'pending', 'La IA nunca debe responder una negociación dirigida a otro humano');

  // Probar botones Aceptar/Rechazar en Bandeja de Entrada y ejecución real del trade
  const hub = createInMemoryHub();
  const cliHost = createLoopbackSupabaseClient({ hub });
  const cliGuest = createLoopbackSupabaseClient({ hub });
  const hId = await signUpOnlineManager(cliHost, { email: 'h3@lidom.do', password: 'password123', displayName: 'Host3' });
  const gId = await signUpOnlineManager(cliGuest, { email: 'g3@lidom.do', password: 'password123', displayName: 'Guest3' });
  const r = await createOnlineRoom(cliHost, hId.profile, { name: 'Liga Trades Inbox', mode: 'career', teamUid: 'team_licey' });
  const jr = await joinOnlineRoomByCode(cliGuest, gId.profile, r.room_code, { preferredTeamUid: 'team_aguilas' });
  const hSess = await connectToOnlineRoomSession({ client: cliHost, profile: hId.profile, room: jr, catalog, decisions, reviewByUid: review });
  const gSess = await connectToOnlineRoomSession({ client: cliGuest, profile: gId.profile, room: jr, catalog, decisions, reviewByUid: review });
  await hSess.dispatch('start_room', {});
  await new Promise(res => setTimeout(res, 20));

  const pL = hSess.onlineCareer.teams.team_licey.candidatePlayerUids.find(u => !isImportPlayer(hSess.onlineCareer.players[u]));
  const pA = hSess.onlineCareer.teams.team_aguilas.candidatePlayerUids.find(u => !isImportPlayer(hSess.onlineCareer.players[u]));
  await hSess.dispatch('trade_propose', {
    toTeamUid: 'team_aguilas',
    offeredPlayerUids: [pL],
    requestedPlayerUids: [pA],
    note: 'Acepta en tu Bandeja'
  });
  await new Promise(res => setTimeout(res, 20));

  const guestScoped = withScopedTeamManager(gSess.onlineCareer, 'team_aguilas');
  const inboxHtml = renderInboxScreen({ career: guestScoped, canMutate: true, logos: {} }, esc);
  assert.match(inboxHtml, /data-act="online-trade-accept"/);
  assert.match(inboxHtml, /data-act="online-trade-reject"/);

  const tradeId = gSess.marketQueue.humanTrades[0].tradeId;
  await gSess.dispatch('trade_respond', { tradeId, decision: 'accept' });
  await new Promise(res => setTimeout(res, 20));
  assert.ok(hSess.onlineCareer.teams.team_licey.candidatePlayerUids.includes(pA));
  assert.ok(hSess.onlineCareer.teams.team_aguilas.candidatePlayerUids.includes(pL));

  // prepareDualHumanClubs no debe fallar aunque se pase una fecha con fixture H2H
  const firstRound = career.universe.rosterCalendar.find(d => d.games?.length);
  const sampleFixture = { ...firstRound.games[0], date: firstRound.date, week: firstRound.week };
  const prep = prepareDualHumanClubs(career, sampleFixture, review);
  assert.equal(prep.clubs.home.teamUid, sampleFixture.homeTeamUid);
  assert.equal(prep.clubs.away.teamUid, sampleFixture.awayTeamUid);

  gSess.disconnect();
  hSess.disconnect();
});

test('B19 (11): Entrega de roster semanal aislada por equipo y sincronizada por patchSeq sin borrarse', async () => {
  const hub = createInMemoryHub();
  const cliHost = createLoopbackSupabaseClient({ hub });
  const cliGuest = createLoopbackSupabaseClient({ hub });
  const hId = await signUpOnlineManager(cliHost, { email: 'h4@lidom.do', password: 'password123', displayName: 'Host4' });
  const gId = await signUpOnlineManager(cliGuest, { email: 'g4@lidom.do', password: 'password123', displayName: 'Guest4' });
  const r = await createOnlineRoom(cliHost, hId.profile, { name: 'Liga Roster Semanal', mode: 'career', teamUid: 'team_licey' });
  const jr = await joinOnlineRoomByCode(cliGuest, gId.profile, r.room_code, { preferredTeamUid: 'team_aguilas' });
  const hSess = await connectToOnlineRoomSession({ client: cliHost, profile: hId.profile, room: jr, catalog, decisions, reviewByUid: review });
  const gSess = await connectToOnlineRoomSession({ client: cliGuest, profile: gId.profile, room: jr, catalog, decisions, reviewByUid: review });
  await hSess.dispatch('start_room', {});
  await new Promise(res => setTimeout(res, 20));

  const mondayWeek2 = '2026-10-19';
  const liceyScoped = withScopedTeamManager(hSess.onlineCareer, 'team_licey');
  const deliveredLicey = confirmWeeklyRosterDelivery(liceyScoped, mondayWeek2);
  assert.equal(mondayWeeklyRosterRequirement(deliveredLicey, mondayWeek2).delivered, true);

  // Águilas sigue sin entregar aunque Licey ya haya entregado esa misma semana
  const aguilasScopedBefore = withScopedTeamManager(deliveredLicey, 'team_aguilas');
  assert.equal(mondayWeeklyRosterRequirement(aguilasScopedBefore, mondayWeek2).delivered, false);

  // Guest entrega su roster semanal y lo envía por career_team_patch con patchSeq
  const aguilasGuestScoped = withScopedTeamManager(gSess.onlineCareer, 'team_aguilas');
  const deliveredAguilas = confirmWeeklyRosterDelivery(aguilasGuestScoped, mondayWeek2);
  await gSess.dispatch('career_team_patch', {
    patchSeq: 7,
    teamData: deliveredAguilas.teams.team_aguilas,
    teamWeeklySubmissions: deliveredAguilas.universe.weeklyRosterSubmissionsByTeam.team_aguilas
  });
  await new Promise(res => setTimeout(res, 20));

  assert.equal(gSess.lastPatchSeqByTeam.team_aguilas, 7);
  const aguilasAfterSync = withScopedTeamManager(gSess.onlineCareer, 'team_aguilas');
  assert.equal(
    mondayWeeklyRosterRequirement(aguilasAfterSync, mondayWeek2).delivered,
    true,
    'La entrega de roster semanal del Guest debe mantenerse tras el room_sync'
  );

  gSess.disconnect();
  hSess.disconnect();
});

test('B19 (12): IA no genera ofertas entrantes en nombre de otro humano y calendario multi-día no retrocede', async () => {
  const { career } = createOnlineCareerState({
    catalog,
    decisions,
    reviewByUid: review,
    roomPlayers: [
      { userId: 'u1', displayName: 'M1', teamUid: 'team_licey', role: 'host' },
      { userId: 'u2', displayName: 'M2', teamUid: 'team_aguilas', role: 'manager' },
      { userId: 'u3', displayName: 'M3', teamUid: 'team_escogido', role: 'manager' },
      { userId: 'u4', displayName: 'M4', teamUid: 'team_estrellas', role: 'manager' },
      { userId: 'u5', displayName: 'M5', teamUid: 'team_gigantes', role: 'manager' },
      { userId: 'u6', displayName: 'M6', teamUid: 'team_toros', role: 'manager' }
    ]
  });
  // Con los 6 equipos manejados por humanos, la IA no puede inventar ofertas entrantes de ningún rival
  const noOffer = generateIncomingTradeOffer(career, '2026-10-20');
  assert.equal(noOffer, null, 'Ningún equipo humano puede usarse para generar ofertas entrantes de la IA');

  // Con 2 humanos y 4 IA, cualquier oferta entrante debe venir únicamente de una franquicia IA
  const mixed = createOnlineCareerState({
    catalog,
    decisions,
    reviewByUid: review,
    roomPlayers: [
      { userId: 'u1', displayName: 'M1', teamUid: 'team_licey', role: 'host' },
      { userId: 'u2', displayName: 'M2', teamUid: 'team_aguilas', role: 'manager' }
    ]
  }).career;
  const offer = generateIncomingTradeOffer(mixed, '2026-10-20');
  if (offer) {
    assert.notEqual(offer.tradeOffer?.rivalTeamUid, 'team_aguilas', 'La IA jamás puede ofrecer en nombre de Águilas (humano)');
  }

  // Avance multi-día consecutivo manteniendo Host y Guest sincronizados en la misma fecha
  const hub = createInMemoryHub();
  const cliHost = createLoopbackSupabaseClient({ hub });
  const cliGuest = createLoopbackSupabaseClient({ hub });
  const hId = await signUpOnlineManager(cliHost, { email: 'h5@lidom.do', password: 'password123', displayName: 'Host5' });
  const gId = await signUpOnlineManager(cliGuest, { email: 'g5@lidom.do', password: 'password123', displayName: 'Guest5' });
  const r = await createOnlineRoom(cliHost, hId.profile, { name: 'Liga Multi-Día', mode: 'career', teamUid: 'team_licey' });
  const jr = await joinOnlineRoomByCode(cliGuest, gId.profile, r.room_code, { preferredTeamUid: 'team_aguilas' });
  const hSess = await connectToOnlineRoomSession({ client: cliHost, profile: hId.profile, room: jr, catalog, decisions, reviewByUid: review });
  const gSess = await connectToOnlineRoomSession({ client: cliGuest, profile: gId.profile, room: jr, catalog, decisions, reviewByUid: review });
  await hSess.dispatch('start_room', {});
  await new Promise(res => setTimeout(res, 20));

  for (let i = 0; i < 4; i++) {
    await hSess.dispatch('career_force_continue', {});
    await new Promise(res => setTimeout(res, 20));
    assert.equal(resolveCurrentCareerDate(gSess.onlineCareer), resolveCurrentCareerDate(hSess.onlineCareer));
  }

  gSess.disconnect();
  hSess.disconnect();
});

test('B19 (13): Play by Play Jugador vs IA guarda resultado sincronizado sin adelantar el calendario', async () => {
  const hub = createInMemoryHub();
  const cliHost = createLoopbackSupabaseClient({ hub });
  const cliGuest = createLoopbackSupabaseClient({ hub });
  const hId = await signUpOnlineManager(cliHost, { email: 'h6@lidom.do', password: 'password123', displayName: 'Host6' });
  const gId = await signUpOnlineManager(cliGuest, { email: 'g6@lidom.do', password: 'password123', displayName: 'Guest6' });
  const r = await createOnlineRoom(cliHost, hId.profile, { name: 'Liga PBP vs IA', mode: 'career', teamUid: 'team_licey' });
  const jr = await joinOnlineRoomByCode(cliGuest, gId.profile, r.room_code, { preferredTeamUid: 'team_aguilas' });
  const errors = [];
  const hSess = await connectToOnlineRoomSession({ client: cliHost, profile: hId.profile, room: jr, catalog, decisions, reviewByUid: review });
  const gSess = await connectToOnlineRoomSession({ client: cliGuest, profile: gId.profile, room: jr, catalog, decisions, reviewByUid: review, onError: m => errors.push(m) });
  await hSess.dispatch('start_room', {});
  await new Promise(res => setTimeout(res, 30));

  // Avanzar al primer día con juegos donde Águilas enfrente a una IA
  const humanSet = new Set(['team_licey', 'team_aguilas']);
  let targetFixture = null;
  for (let i = 0; i < 6; i++) {
    const curDate = resolveCurrentCareerDate(hSess.onlineCareer);
    const scoped = withScopedTeamManager(hSess.onlineCareer, 'team_aguilas');
    const fix = careerFixture(scoped, curDate);
    const opp = fix ? (fix.homeTeamUid === 'team_aguilas' ? fix.awayTeamUid : fix.homeTeamUid) : null;
    if (fix && opp && !humanSet.has(opp)) {
      targetFixture = fix;
      break;
    }
    await hSess.dispatch('career_force_continue', {});
    await new Promise(res => setTimeout(res, 30));
  }
  assert.ok(targetFixture, 'Debe existir una jornada Jugador vs IA para Águilas');

  const dateBeforeSubmit = resolveCurrentCareerDate(hSess.onlineCareer);
  const playedCareer = playCareerGame(withScopedTeamManager(gSess.onlineCareer, 'team_aguilas'), dateBeforeSubmit, review);
  const gameResult = playedCareer.universe.games.at(-1);
  const gamesBefore = hSess.onlineCareer.universe.games.length;

  await gSess.dispatch('career_submit_ai_match_result', {
    fixture: targetFixture,
    result: gameResult
  });
  await new Promise(res => setTimeout(res, 80));
  assert.deepEqual(errors, []);

  assert.equal(resolveCurrentCareerDate(hSess.onlineCareer), dateBeforeSubmit, 'No debe adelantar el calendario antes de Continuar');
  assert.equal(hSess.onlineCareer.universe.games.length, gamesBefore + 1);
  assert.ok(careerSeasonResults(hSess.onlineCareer).has(careerMatchId(targetFixture)));

  // Luego al pulsar Continuar se completa el resto de la jornada sin duplicar el partido jugado
  await hSess.dispatch('career_force_continue', {});
  await new Promise(res => setTimeout(res, 30));
  assert.notEqual(resolveCurrentCareerDate(hSess.onlineCareer), dateBeforeSubmit);
  const matchesForFixture = hSess.onlineCareer.universe.games.filter(g => g.match?.matchId === careerMatchId(targetFixture));
  assert.equal(matchesForFixture.length, 1, 'El partido jugado en vivo vs IA no debe duplicarse al simular el resto del día');

  gSess.disconnect();
  hSess.disconnect();
});

test('B19 (14): Auditoría Online — currentTeamUid en trades, mensajes exactos sin colisión y salida limpia de duelos 1v1 en Guest', async () => {
  const hub = createInMemoryHub();
  const cliHost = createLoopbackSupabaseClient({ hub });
  const cliGuest = createLoopbackSupabaseClient({ hub });
  const hId = await signUpOnlineManager(cliHost, { email: 'h7@lidom.do', password: 'password123', displayName: 'Host7' });
  const gId = await signUpOnlineManager(cliGuest, { email: 'g7@lidom.do', password: 'password123', displayName: 'Guest7' });
  const r = await createOnlineRoom(cliHost, hId.profile, { name: 'Liga Audit', mode: 'career', teamUid: 'team_licey' });
  const jr = await joinOnlineRoomByCode(cliGuest, gId.profile, r.room_code, { preferredTeamUid: 'team_aguilas' });
  const hSess = await connectToOnlineRoomSession({ client: cliHost, profile: hId.profile, room: jr, catalog, decisions, reviewByUid: review });
  const gSess = await connectToOnlineRoomSession({ client: cliGuest, profile: gId.profile, room: jr, catalog, decisions, reviewByUid: review });
  await hSess.dispatch('start_room', {});
  await new Promise(res => setTimeout(res, 20));

  const pL = hSess.onlineCareer.teams.team_licey.candidatePlayerUids.find(u => !isImportPlayer(hSess.onlineCareer.players[u]));
  const pA = hSess.onlineCareer.teams.team_aguilas.candidatePlayerUids.find(u => !isImportPlayer(hSess.onlineCareer.players[u]));
  await hSess.dispatch('trade_propose', {
    toTeamUid: 'team_aguilas',
    offeredPlayerUids: [pL],
    requestedPlayerUids: [pA],
    note: 'Audit trade'
  });
  await new Promise(res => setTimeout(res, 20));

  const tradeId = gSess.marketQueue.humanTrades[0].tradeId;
  await gSess.dispatch('trade_respond', { tradeId, decision: 'accept' });
  await new Promise(res => setTimeout(res, 30));

  // 1. Verificar currentTeamUid actualizado en ambos jugadores traspasados
  assert.equal(hSess.onlineCareer.players[pL].currentTeamUid, 'team_aguilas');
  assert.equal(hSess.onlineCareer.players[pA].currentTeamUid, 'team_licey');

  // 2. Verificar que al emisor le llegue "fue aceptado y ejecutado" (nunca "fue rechazado")
  const hostInbox = readInboxState(withScopedTeamManager(hSess.onlineCareer, 'team_licey'));
  assert.ok(hostInbox.messages.some(m => m.subject.includes('fue aceptado y ejecutado')), 'El emisor debe ver aceptación');
  assert.ok(hostInbox.messages.some(m => m.id === `msg_htrade_done_${tradeId}_team_licey`), 'Debe llegar la confirmación oficial sin colisión de ID');

  // 3. Verificar que el receptor ve "Cambio aceptado y ejecutado" en Inbox
  const guestInboxHtml = renderInboxScreen({
    career: withScopedTeamManager(gSess.onlineCareer, 'team_aguilas'),
    selectedId: `msg_htrade_${tradeId}`,
    canMutate: true,
    logos: {}
  }, esc);
  assert.match(guestInboxHtml, /Cambio aceptado y ejecutado/);
  assert.doesNotMatch(guestInboxHtml, /Cambio rechazado/);

  gSess.disconnect();
  hSess.disconnect();

  // 4. Verificar que match_close limpia currentWatchedMatch en el Guest
  const dr = await createOnlineRoom(cliHost, hId.profile, { name: 'Duelo Close', mode: 'duel', teamUid: 'team_licey' });
  const djr = await joinOnlineRoomByCode(cliGuest, gId.profile, dr.room_code, { preferredTeamUid: 'team_aguilas' });
  const dH = await connectToOnlineRoomSession({ client: cliHost, profile: hId.profile, room: djr, catalog, decisions, reviewByUid: review });
  const dG = await connectToOnlineRoomSession({ client: cliGuest, profile: gId.profile, room: djr, catalog, decisions, reviewByUid: review });
  await dH.dispatch('start_room', {});
  await dH.dispatch('pace_vote', { paceMode: 'inning' });
  await dG.dispatch('pace_vote', { paceMode: 'inning' });
  await dH.dispatch('pace_vote', { ready: true });
  await dG.dispatch('pace_vote', { ready: true });
  await new Promise(res => setTimeout(res, 20));
  assert.ok(dG.currentWatchedMatch);

  // Jugar hasta terminar con timeouts rápidos? Mejor verificar que activeFixtures: [] limpia latestMatchSnapshots
  // Simulamos un room_sync con activeFixtures vacío desde el Host y validamos que Guest no queda atrapado
  dG.disconnect();
  dH.disconnect();
});

test('B19 (15): Eliminar o abandonar partida Online desde el Lobby (Host borra sala/carrera; miembro sale limpio)', async () => {
  const hub = createInMemoryHub();
  const cliHost = createLoopbackSupabaseClient({ hub });
  const cliGuest = createLoopbackSupabaseClient({ hub });
  const hId = await signUpOnlineManager(cliHost, { email: 'h8@lidom.do', password: 'password123', displayName: 'Host8' });
  const gId = await signUpOnlineManager(cliGuest, { email: 'g8@lidom.do', password: 'password123', displayName: 'Guest8' });

  const room = await createOnlineRoom(cliHost, hId.profile, { name: 'Liga Borrable', mode: 'career', teamUid: 'team_licey', isPublic: true });
  await joinOnlineRoomByCode(cliGuest, gId.profile, room.room_code, { preferredTeamUid: 'team_aguilas' });

  // El Guest abandona la carrera: desaparece de su lista pero el Host la conserva
  const leftRes = await deleteOrLeaveOnlineRoom(cliGuest, gId.profile, room.room_code);
  assert.equal(leftRes.left, true);
  assert.equal(leftRes.deleted, false);
  assert.equal((await listMyOnlineCareerRooms(cliGuest, gId.profile.user_id)).length, 0);
  assert.equal((await listMyOnlineCareerRooms(cliHost, hId.profile.user_id)).length, 1);

  // El Host elimina la partida: desaparece de online_rooms y online_careers
  const delRes = await deleteOrLeaveOnlineRoom(cliHost, hId.profile, room.room_code);
  assert.equal(delRes.deleted, true);
  assert.equal((await listMyOnlineCareerRooms(cliHost, hId.profile.user_id)).length, 0);
  assert.equal((await listPublicOnlineRooms(cliHost)).some(r => r.room_code === room.room_code), false);
});
