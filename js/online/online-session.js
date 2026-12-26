import { recordOnlineDuelOutcome } from './auth.js';
import {
  autoPickExpressDraftTurn,
  buildOnlineDuelMatchSetup,
  createExpressDraftState,
  makeExpressDraftPick
} from './express-draft.js';
import {
  createEmptyMarketQueue,
  proposeHumanTrade,
  queueDailyMarketBid,
  resolveCommissionerTradeVeto,
  respondHumanTrade
} from './human-market.js';
import {
  buildPreGameLineupSetup,
  createOnline1v1MatchHost,
  createPreGamePaceNegotiation,
  prepareDualHumanClubs,
  updatePreGamePaceVote
} from './live-match-sync.js';
import { appendInboxMessage, readInboxState } from '../league/inbox.js';
import { compactCareerGames } from '../storage/save-manager.js';
import { careerMatchId, careerSeasonResults, recordCareerGame } from '../league/career-games.js';
import { updateOnlineRoomSlot } from './lobby-service.js';
import {
  advanceOnlineCareerDayOnHost,
  classifyRoundFixturesForHumans,
  createContinueGateState,
  createOnlineCareerState,
  markManagerContinueReady,
  runTeamScopedAction
} from './online-career-host.js';
import { appendOnlineChatMessage, publishHumanPressDeclaration } from './online-chat-press.js';
import { editBattingLineup } from '../league/batting-lineups.js';
import { editDatedRoster } from '../league/roster-planning.js';
import { syncCatalogImportStatus } from '../storage/migrations.js';
import { editStartingPitcher } from '../league/starting-rotation.js';
import { resolveCurrentCareerDate } from '../league/fm-calendar.js';

export async function connectToOnlineRoomSession({
  client,
  profile,
  room: initialRoom,
  catalog,
  decisions,
  reviewByUid = null,
  onUpdate = () => {},
  onError = () => {}
}) {
  let room = structuredClone(initialRoom);
  const isHost = () => room.host_user_id === profile.user_id;

  let chatLog = [];
  let expressDraft = null;
  let paceNeg = null;
  let activeDuelCareer = null;
  let activeDuelFixture = null;
  let liveHosts = new Map(); // fixtureId -> { host, homeUserId, awayUserId, homeTeamUid, awayTeamUid }
  let latestMatchSnapshots = new Map(); // fixtureId -> viewer-safe state on clients
  let watchingFixtureId = '';

  let onlineCareer = null;
  let careerSyncToken = '';
  let loadedCareerSyncToken = '';
  let lastCloudUpdatedAt = '';
  let cachedDraftPool = null;
  let marketQueue = createEmptyMarketQueue();
  let continueGate = createContinueGateState({
    connectedUserIds: (room.players ?? []).filter(p => p.role !== 'spectator').map(p => p.userId),
    continueTimerSec: room.settings?.continueTimerSec ?? 60
  });
  let completedRoundResults = [];
  let presenceMap = {};
  let lastPatchSeqByTeam = {};
  let persistInFlight = null;
  let persistQueued = false;
  let pendingCatalogSyncPersist = false;
  let loadInFlight = null;
  let expectedHostDateIso = '';
  let patchPersistTimer = null;
  let draftTurnDeadlineAt = 0;
  let tickInterval = null;

  const ensureDraftPool = () => {
    if (!cachedDraftPool && catalog) {
      cachedDraftPool = createExpressDraftState({
        catalog,
        homeUserId: 'h',
        awayUserId: 'a'
      }).pool;
    }
    return cachedDraftPool ?? [];
  };

  const loadCareerFromDb = async (minDateIso = '') => {
    if (loadInFlight) return loadInFlight;
    loadInFlight = (async () => {
      const saved = await client.db.select('online_careers', { room_code: `eq.${room.room_code}`, limit: 1 });
      const row = saved?.data?.[0];
      if (!row?.career_snapshot?.careerUid) return false;
      const rowDate = row.current_date_iso || resolveCurrentCareerDate(row.career_snapshot);
      const curLocalDate = onlineCareer ? resolveCurrentCareerDate(onlineCareer) : '';
      // Nunca retroceder en el calendario si llega una fila vieja de la nube
      if (curLocalDate && rowDate && rowDate < curLocalDate) {
        return false;
      }
      const rawSnapshot = row.career_snapshot;
      const syncedSnapshot = catalog ? syncCatalogImportStatus(rawSnapshot, catalog) : rawSnapshot;
      onlineCareer = syncedSnapshot;
      if (syncedSnapshot !== rawSnapshot && isHost()) {
        pendingCatalogSyncPersist = true;
      }
      marketQueue = row.market_queue ?? marketQueue;
      chatLog = row.chat_log ?? chatLog;
      lastCloudUpdatedAt = row.updated_at || lastCloudUpdatedAt;
      if (minDateIso && rowDate && rowDate < minDateIso) {
        return false;
      }
      loadedCareerSyncToken = careerSyncToken || row.updated_at || 'loaded';
      if (!careerSyncToken) careerSyncToken = loadedCareerSyncToken;
      return true;
    })();
    try {
      return await loadInFlight;
    } finally {
      loadInFlight = null;
    }
  };

  if (room.mode === 'career') {
    await loadCareerFromDb();
  }

  const channel = client.channel(`room:${room.room_code}`);

  const myPlayerEntry = () => (room.players ?? []).find(p => p.userId === profile.user_id) ?? null;
  const myTeamUid = () => myPlayerEntry()?.teamUid ?? null;

  const viewerRoleForMatch = matchMeta => {
    if (!matchMeta) return 'spectator';
    if (matchMeta.homeUserId === profile.user_id) return 'home';
    if (matchMeta.awayUserId === profile.user_id) return 'away';
    return 'spectator';
  };

  const refreshRoomFromDb = async () => {
    const res = await client.db.select('online_rooms', { room_code: `eq.${room.room_code}`, limit: 1 });
    if (res.data?.[0]) {
      room = res.data[0];
    }
  };

  const doPersistCareerToCloud = async () => {
    if (!isHost() || !onlineCareer) return;
    const dateIso = resolveCurrentCareerDate(onlineCareer);
    const updatedAt = `${new Date().toISOString()}#${Math.random().toString(36).slice(2, 6)}`;
    const memberIds = [...new Set([
      room.host_user_id,
      ...(room.member_user_ids ?? []),
      ...(room.players ?? []).filter(p => p.role !== 'spectator').map(p => p.userId)
    ].filter(Boolean))];
    room.member_user_ids = memberIds;
    const payload = {
      room_code: room.room_code,
      host_user_id: room.host_user_id,
      member_user_ids: memberIds,
      season_label: onlineCareer.universe?.seasonLabel ?? '2026-2027',
      current_date_iso: dateIso,
      career_snapshot: compactCareerGames(onlineCareer),
      market_queue: marketQueue,
      chat_log: chatLog,
      updated_at: new Date().toISOString()
    };
    let res = await client.db.insert('online_careers', payload, { upsert: true, onConflict: 'room_code', minimal: true });
    if (res?.error) {
      await new Promise(r => setTimeout(r, 300));
      res = await client.db.insert('online_careers', payload, { upsert: true, onConflict: 'room_code', minimal: true });
    }
    if (res?.error) {
      onError(res.error.message || 'Error guardando la Liga Online en la nube.');
      return;
    }
    careerSyncToken = updatedAt;
  };

  const persistCareerToCloud = async () => {
    if (!isHost() || !onlineCareer) return;
    if (persistInFlight) {
      persistQueued = true;
      await persistInFlight;
      return;
    }
    persistInFlight = (async () => {
      do {
        persistQueued = false;
        await doPersistCareerToCloud();
      } while (persistQueued);
    })();
    try {
      await persistInFlight;
    } finally {
      persistInFlight = null;
    }
  };

  const schedulePersistCareerToCloud = (delayMs = 1500) => {
    if (!isHost() || !onlineCareer) return;
    clearTimeout(patchPersistTimer);
    patchPersistTimer = setTimeout(() => {
      patchPersistTimer = null;
      void persistCareerToCloud();
    }, delayMs);
    patchPersistTimer?.unref?.();
  };

  if (pendingCatalogSyncPersist) {
    pendingCatalogSyncPersist = false;
    schedulePersistCareerToCloud(500);
  }

  const broadcastMatchSnapshotsFromHost = fixtureId => {
    const meta = liveHosts.get(fixtureId);
    if (!meta) return;
    const homeSnap = meta.host.getSnapshotForViewer('home');
    const awaySnap = meta.host.getSnapshotForViewer('away');
    const specSnap = meta.host.getSnapshotForViewer('spectator');
    const { decisions: _sd, ownLockedIntent: _so, ...shared } = specSnap;
    // Payload compacto (<45 KB) sin triplicar state ni exponer señas secretas en la red
    channel.send('match_sync', {
      fixtureId,
      fixture: meta.fixture,
      homeUserId: meta.homeUserId,
      awayUserId: meta.awayUserId,
      homeTeamUid: meta.homeTeamUid,
      awayTeamUid: meta.awayTeamUid,
      shared,
      decisionsByRole: {
        home: homeSnap.decisions,
        away: awaySnap.decisions
      },
      lockedByRole: {
        home: Boolean(homeSnap.ownLockedIntent),
        away: Boolean(awaySnap.ownLockedIntent)
      }
    });
  };

  const broadcastFullStateFromHost = () => {
    if (!isHost()) return;
    const compactDraft = expressDraft ? { ...expressDraft, pool: undefined } : null;
    // Jamás enviar onlineCareer (~1.8 MB) por WebSocket (límite Supabase Realtime = 256 KB);
    // los clientes reciben careerSyncToken (<4 KB) y descargan el snapshot desde online_careers.
    channel.send('room_sync', {
      room,
      chatLog,
      expressDraft: compactDraft,
      paceNeg,
      careerSyncToken,
      currentDateIso: onlineCareer ? resolveCurrentCareerDate(onlineCareer) : '',
      hasOnlineCareer: Boolean(onlineCareer),
      marketQueue,
      continueGate,
      lastPatchSeqByTeam,
      activeFixtures: [...liveHosts.keys()]
    });
    for (const fId of liveHosts.keys()) {
      broadcastMatchSnapshotsFromHost(fId);
    }
  };

  const overridesFromPaceNeg = neg => {
    if (!neg?.lineupSetup) return null;
    const mapSide = s => s ? {
      spUid: s.spUid,
      lineupUids: (s.lineup ?? []).map(x => x.playerUid)
    } : null;
    return {
      home: mapSide(neg.lineupSetup.home),
      away: mapSide(neg.lineupSetup.away)
    };
  };

  const buildPaceNegForFixture = (careerSource, fixture, { initialPace = 'turn', homeUserId = null, awayUserId = null } = {}) => {
    const managers = (room.players ?? []).filter(p => p.role !== 'spectator');
    const hUser = homeUserId ?? managers.find(m => m.teamUid === fixture.homeTeamUid)?.userId ?? managers[0]?.userId ?? null;
    const aUser = awayUserId ?? managers.find(m => m.teamUid === fixture.awayTeamUid)?.userId ?? managers[1]?.userId ?? null;
    const lineupSetup = buildPreGameLineupSetup(careerSource, fixture, reviewByUid);
    return createPreGamePaceNegotiation({
      initialPace,
      homeUserId: hUser,
      awayUserId: aUser,
      homeTeamUid: fixture.homeTeamUid,
      awayTeamUid: fixture.awayTeamUid,
      lineupSetup
    });
  };

  const startDuelMatchFromAgreedPace = (paceMode, careerSource, fixture, overrides = null) => {
    const managers = (room.players ?? []).filter(p => p.role !== 'spectator');
    const homeUserId = paceNeg?.homeUserId ?? managers[0]?.userId;
    const awayUserId = paceNeg?.awayUserId ?? managers[1]?.userId ?? 'ai_guest';
    const prepared = prepareDualHumanClubs(careerSource, fixture, reviewByUid, overrides);
    const matchHost = createOnline1v1MatchHost({
      career: careerSource,
      prepared,
      paceMode,
      pitchClockSec: room.settings?.pitchClockSec ?? null,
      tacticalPausesPerGame: room.settings?.tacticalPausesPerGame ?? 2
    });
    const fId = fixture.gameId;
    liveHosts.set(fId, {
      fixtureId: fId,
      fixture,
      host: matchHost,
      homeUserId,
      awayUserId,
      homeTeamUid: fixture.homeTeamUid,
      awayTeamUid: fixture.awayTeamUid
    });
    watchingFixtureId = fId;
    paceNeg = null;
    broadcastFullStateFromHost();
  };

  const handleFinishedMatchOnHost = async fixtureId => {
    const meta = liveHosts.get(fixtureId);
    if (!meta || !meta.host.isFinished) return;
    const matchRes = meta.host.buildMatchResult();
    const score = matchRes.match.score;

    if (room.mode === 'duel') {
      const winnerSide = score.home >= score.away ? 'home' : 'away';
      const sState = structuredClone(room.series_state ?? { winsHome: 0, winsAway: 0, gamesPlayed: 0, targetWins: Math.ceil((room.series_length || 1) / 2), history: [] });
      if (winnerSide === 'home') sState.winsHome++;
      else sState.winsAway++;
      sState.gamesPlayed++;
      sState.history.push({ gameNumber: sState.gamesPlayed, scoreHome: score.home, scoreAway: score.away, winnerSide });

      const winnerUid = winnerSide === 'home' ? meta.homeUserId : meta.awayUserId;
      const loserUid = winnerSide === 'home' ? meta.awayUserId : meta.homeUserId;
      await recordOnlineDuelOutcome(client, {
        winnerUserId: winnerUid,
        loserUserId: loserUid,
        roomCode: room.room_code,
        homeUserId: meta.homeUserId,
        awayUserId: meta.awayUserId,
        scoreHome: score.home,
        scoreAway: score.away,
        paceMode: meta.host.paceMode
      }).catch(() => {});

      const seriesDone = sState.winsHome >= sState.targetWins || sState.winsAway >= sState.targetWins;
      const nextStatus = seriesDone ? 'finished' : 'in_progress';
      room = { ...room, status: nextStatus, series_state: sState, updated_at: new Date().toISOString() };
      await client.db.update('online_rooms', { room_code: room.room_code }, {
        status: nextStatus,
        series_state: sState,
        updated_at: room.updated_at
      });

      if (!seriesDone) {
        // Preparar siguiente partido de la serie
        liveHosts.delete(fixtureId);
        activeDuelFixture = {
          ...activeDuelFixture,
          gameId: `online-duel-${room.room_code}-g${sState.gamesPlayed + 1}`
        };
        paceNeg = buildPaceNegForFixture(activeDuelCareer, activeDuelFixture, {
          initialPace: meta.host.paceMode,
          homeUserId: meta.homeUserId,
          awayUserId: meta.awayUserId
        });
      }
      broadcastFullStateFromHost();
      return;
    }

    // Modo Carrera Online: guardar resultado en vivo de esta jornada
    completedRoundResults.push(matchRes);
    liveHosts.delete(fixtureId);
    if (liveHosts.size === 0 && onlineCareer) {
      const allManagers = (room.players ?? []).filter(p => p.role !== 'spectator');
      const connectedIds = new Set(Object.keys(presenceMap));
      const disconnectedTeams = allManagers
        .filter(m => connectedIds.size > 0 && !connectedIds.has(m.userId))
        .map(m => m.teamUid);

      const advanced = advanceOnlineCareerDayOnHost(onlineCareer, marketQueue, {
        disconnectedHumanTeamUids: disconnectedTeams,
        completedLiveResults: completedRoundResults,
        reviewByUid
      });
      onlineCareer = advanced.career;
      marketQueue = advanced.marketQueue;
      completedRoundResults = [];
      continueGate = createContinueGateState({
        connectedUserIds: allManagers.filter(m => connectedIds.size === 0 || connectedIds.has(m.userId)).map(m => m.userId),
        continueTimerSec: room.settings?.continueTimerSec ?? 60
      });
      await persistCareerToCloud();
    }
    broadcastFullStateFromHost();
  };

  const handleHostCommand = async ({ userId, action, payload = {} }) => {
    if (!isHost()) return;
    const sender = (room.players ?? []).find(p => p.userId === userId);
    const senderName = sender?.displayName || payload.senderName || 'Mánager';
    const senderTeam = sender?.teamUid || null;

    if (action === 'request_sync') {
      await refreshRoomFromDb();
      broadcastFullStateFromHost();
      return;
    }

    if (action === 'chat') {
      const res = appendOnlineChatMessage(chatLog, {
        senderUserId: userId,
        senderName,
        teamUid: senderTeam,
        channel: payload.channel || 'lobby',
        text: payload.text
      });
      chatLog = res.chatLog;
      if (room.mode === 'career' && onlineCareer) await persistCareerToCloud();
      channel.send('chat_sync', { chatLog });
      return;
    }

    if (action === 'slot_update') {
      room = await updateOnlineRoomSlot(client, room.room_code, userId, payload);
      broadcastFullStateFromHost();
      return;
    }

    if (action === 'start_room' && userId === room.host_user_id) {
      await refreshRoomFromDb();
      const managers = (room.players ?? []).filter(p => p.role !== 'spectator');
      if (room.mode === 'duel') {
        if (managers.length < 2) throw new Error('Se necesitan 2 managers conectados para iniciar el Duelo 1v1.');
        if (room.roster_mode === 'express_draft') {
          expressDraft = createExpressDraftState({
            catalog,
            homeUserId: managers[0].userId,
            awayUserId: managers[1].userId,
            homeTeamUid: managers[0].teamUid,
            awayTeamUid: managers[1].teamUid,
            pickTimerSec: 20
          });
          draftTurnDeadlineAt = Date.now() + ((expressDraft.pickTimerSec || 20) * 1000);
          room = { ...room, status: 'drafting', updated_at: new Date().toISOString() };
        } else {
          const setup = buildOnlineDuelMatchSetup({
            catalog,
            decisions,
            reviewByUid,
            homeTeamUid: managers[0].teamUid,
            awayTeamUid: managers[1].teamUid
          });
          activeDuelCareer = setup.career;
          activeDuelFixture = setup.fixture;
          paceNeg = buildPaceNegForFixture(activeDuelCareer, activeDuelFixture, {
            initialPace: 'turn',
            homeUserId: managers[0].userId,
            awayUserId: managers[1].userId
          });
          room = { ...room, status: 'in_progress', updated_at: new Date().toISOString() };
        }
        await client.db.update('online_rooms', { room_code: room.room_code }, { status: room.status, updated_at: room.updated_at });
        broadcastFullStateFromHost();
        return;
      }

      // Iniciar Carrera Online estilo FM
      if (!onlineCareer) {
        const created = createOnlineCareerState({
          catalog,
          decisions,
          reviewByUid,
          roomPlayers: room.players
        });
        onlineCareer = created.career;
        marketQueue = created.marketQueue;
      }
      room = { ...room, status: 'in_progress', updated_at: new Date().toISOString() };
      continueGate = createContinueGateState({
        connectedUserIds: managers.map(m => m.userId),
        continueTimerSec: room.settings?.continueTimerSec ?? 60
      });
      await client.db.update('online_rooms', { room_code: room.room_code }, {
        status: 'in_progress',
        member_user_ids: room.member_user_ids,
        updated_at: room.updated_at
      });
      await persistCareerToCloud();
      broadcastFullStateFromHost();
      return;
    }

    if (action === 'draft_pick' && expressDraft) {
      expressDraft = payload.auto
        ? autoPickExpressDraftTurn(expressDraft)
        : makeExpressDraftPick(expressDraft, { userId, playerUid: payload.playerUid });
      if (expressDraft.status === 'completed') {
        draftTurnDeadlineAt = 0;
        const managers = (room.players ?? []).filter(p => p.role !== 'spectator');
        const setup = buildOnlineDuelMatchSetup({
          catalog,
          decisions,
          reviewByUid,
          homeTeamUid: managers[0].teamUid,
          awayTeamUid: managers[1].teamUid,
          expressDraft
        });
        activeDuelCareer = setup.career;
        activeDuelFixture = setup.fixture;
        paceNeg = buildPaceNegForFixture(activeDuelCareer, activeDuelFixture, {
          initialPace: 'turn',
          homeUserId: managers[0].userId,
          awayUserId: managers[1].userId
        });
        room = { ...room, status: 'in_progress', updated_at: new Date().toISOString() };
        await client.db.update('online_rooms', { room_code: room.room_code }, { status: 'in_progress', updated_at: room.updated_at });
      } else {
        draftTurnDeadlineAt = Date.now() + ((expressDraft.pickTimerSec || 20) * 1000);
      }
      broadcastFullStateFromHost();
      return;
    }

    if (action === 'pace_lineup' && paceNeg) {
      const managers = (room.players ?? []).filter(p => p.role !== 'spectator');
      const side = paceNeg.homeUserId
        ? (paceNeg.homeUserId === userId ? 'home' : paceNeg.awayUserId === userId ? 'away' : null)
        : (managers[0]?.userId === userId ? 'home' : managers[1]?.userId === userId ? 'away' : null);
      if (!side) throw new Error('Solo los dos rivales del partido pueden ajustar el lineup.');
      const nextNeg = structuredClone(paceNeg);
      const sideSetup = nextNeg.lineupSetup?.[side];
      if (!sideSetup) throw new Error('Configuración de lineup pre-partido no disponible.');
      if (payload.spUid && (sideSetup.pitchers ?? []).some(p => p.playerUid === payload.spUid)) {
        sideSetup.spUid = payload.spUid;
      }
      if (Number.isInteger(payload.moveIndex) && Number.isInteger(payload.delta)) {
        const idx = payload.moveIndex;
        const target = idx + payload.delta;
        if (idx >= 0 && target >= 0 && idx < sideSetup.lineup.length && target < sideSetup.lineup.length) {
          const tmp = sideSetup.lineup[idx];
          sideSetup.lineup[idx] = sideSetup.lineup[target];
          sideSetup.lineup[target] = tmp;
        }
      }
      nextNeg.ready[side] = false;
      nextNeg.canStart = false;
      paceNeg = nextNeg;
      broadcastFullStateFromHost();
      return;
    }

    if (action === 'pace_vote' && paceNeg) {
      const managers = (room.players ?? []).filter(p => p.role !== 'spectator');
      const side = paceNeg.homeUserId
        ? (paceNeg.homeUserId === userId ? 'home' : paceNeg.awayUserId === userId ? 'away' : null)
        : (managers[0]?.userId === userId ? 'home' : managers[1]?.userId === userId ? 'away' : null);
      if (!side) throw new Error('Solo los dos rivales del partido pueden acordar el ritmo.');
      const nextNeg = {
        ...paceNeg,
        ...updatePreGamePaceVote(paceNeg, { side, paceMode: payload.paceMode, ready: payload.ready })
      };
      paceNeg = nextNeg;
      if (paceNeg.canStart) {
        const overrides = overridesFromPaceNeg(paceNeg);
        if (room.mode === 'duel') {
          startDuelMatchFromAgreedPace(paceNeg.agreedPace, activeDuelCareer, activeDuelFixture, overrides);
        } else if (paceNeg.fixture && onlineCareer) {
          const fId = paceNeg.fixture.gameId;
          if (liveHosts.has(fId) || careerSeasonResults(onlineCareer).has(careerMatchId(paceNeg.fixture))) {
            paceNeg = null;
            broadcastFullStateFromHost();
            return;
          }
          const prepared = prepareDualHumanClubs(onlineCareer, paceNeg.fixture, reviewByUid, overrides);
          const mHost = createOnline1v1MatchHost({
            career: onlineCareer,
            prepared,
            paceMode: paceNeg.agreedPace,
            pitchClockSec: room.settings?.pitchClockSec ?? null
          });
          liveHosts.set(fId, {
            fixtureId: fId,
            fixture: paceNeg.fixture,
            host: mHost,
            homeUserId: paceNeg.homeUserId,
            awayUserId: paceNeg.awayUserId,
            homeTeamUid: paceNeg.fixture.homeTeamUid,
            awayTeamUid: paceNeg.fixture.awayTeamUid
          });
          paceNeg = null;
          broadcastFullStateFromHost();
        }
        return;
      }
      broadcastFullStateFromHost();
      return;
    }

    if (action.startsWith('match_')) {
      const fId = payload.fixtureId || [...liveHosts.keys()][0];
      const meta = liveHosts.get(fId);
      if (!meta) return;
      const side = meta.homeUserId === userId ? 'home' : meta.awayUserId === userId ? 'away' : null;
      if (!side) throw new Error('Estás en Modo Espectador.');
      if (action === 'match_immediate') {
        meta.host.applyImmediateDecision(side, payload.type, payload.value);
      } else if (action === 'match_intent') {
        meta.host.submitStepIntent(side, payload.intent);
      } else if (action === 'match_pause') {
        meta.host.requestTacticalPause(side);
      } else if (action === 'match_resume') {
        meta.host.resumeTacticalPause(side);
      } else if (action === 'match_close') {
        if (meta.host.isFinished) {
          liveHosts.delete(fId);
          broadcastFullStateFromHost();
        }
        return;
      }
      broadcastMatchSnapshotsFromHost(fId);
      if (meta.host.isFinished) {
        await handleFinishedMatchOnHost(fId);
      }
      return;
    }

    // Acciones exclusivas de Carrera Online FM
    if (room.mode === 'career' && onlineCareer) {
      const curDate = resolveCurrentCareerDate(onlineCareer);

      if (action === 'career_team_patch' && senderTeam && payload.teamData) {
        const prevClub = onlineCareer.teams[senderTeam];
        if (prevClub) {
          const humanSet = new Set(onlineCareer.universe?.onlineLeague?.humanTeamUids ?? []);
          const nextInboxByTeam = payload.teamInbox
            ? { ...(onlineCareer.universe?.inboxByTeam ?? {}), [senderTeam]: payload.teamInbox }
            : onlineCareer.universe?.inboxByTeam;
          const nextPostGamePressByTeam = payload.teamPostGamePress
            ? { ...(onlineCareer.universe?.postGamePressByTeam ?? {}), [senderTeam]: payload.teamPostGamePress }
            : onlineCareer.universe?.postGamePressByTeam;
          const nextPressCenterByTeam = payload.teamPressCenter
            ? { ...(onlineCareer.universe?.pressCenterByTeam ?? {}), [senderTeam]: payload.teamPressCenter }
            : onlineCareer.universe?.pressCenterByTeam;
          const nextWeeklySubmissionsByTeam = payload.teamWeeklySubmissions
            ? { ...(onlineCareer.universe?.weeklyRosterSubmissionsByTeam ?? {}), [senderTeam]: payload.teamWeeklySubmissions }
            : onlineCareer.universe?.weeklyRosterSubmissionsByTeam;
          if (Number.isFinite(payload.patchSeq)) {
            lastPatchSeqByTeam[senderTeam] = Math.max(lastPatchSeqByTeam[senderTeam] ?? 0, payload.patchSeq);
          }

          let nextPressCenter = onlineCareer.universe?.pressCenter;
          if (Array.isArray(payload.pressConferences) && payload.pressConferences.length) {
            const existingConfs = Array.isArray(nextPressCenter?.conferences) ? nextPressCenter.conferences : [];
            const seenConf = new Set(existingConfs.map(c => c.id));
            const addedConfs = payload.pressConferences.filter(c => c?.id && !seenConf.has(c.id));
            if (addedConfs.length) {
              nextPressCenter = {
                ...nextPressCenter,
                conferences: [...existingConfs, ...addedConfs].slice(-30)
              };
            }
          }

          let nextSocialFeed = onlineCareer.universe?.socialFeed;
          if (Array.isArray(payload.socialPosts) && payload.socialPosts.length) {
            const existingPosts = Array.isArray(nextSocialFeed?.posts) ? nextSocialFeed.posts : [];
            const seenPosts = new Set(existingPosts.map(p => p.id));
            const addedPosts = payload.socialPosts.filter(p => p?.id && !seenPosts.has(p.id));
            if (addedPosts.length) {
              nextSocialFeed = {
                ...nextSocialFeed,
                posts: [...existingPosts, ...addedPosts].slice(-80)
              };
            }
          }

          let nextTeams = {
            ...onlineCareer.teams,
            [senderTeam]: {
              ...prevClub,
              rosterPlan: payload.teamData.rosterPlan ?? prevClub.rosterPlan,
              generalLineup: payload.teamData.generalLineup ?? prevClub.generalLineup,
              startingRotationUids: payload.teamData.startingRotationUids ?? prevClub.startingRotationUids,
              depthChartOrder: payload.teamData.depthChartOrder ?? prevClub.depthChartOrder,
              dailyRosterPresets: payload.teamData.dailyRosterPresets ?? prevClub.dailyRosterPresets,
              trainingPlan: payload.teamData.trainingPlan ?? prevClub.trainingPlan,
              trainingFocus: payload.teamData.trainingFocus ?? prevClub.trainingFocus,
              trainingAutoDelegation: payload.teamData.trainingAutoDelegation ?? prevClub.trainingAutoDelegation,
              untouchablePlayerUids: payload.teamData.untouchablePlayerUids ?? prevClub.untouchablePlayerUids,
              tacticalInstructions: payload.teamData.tacticalInstructions ?? prevClub.tacticalInstructions,
              ...(Array.isArray(payload.teamData.candidatePlayerUids) ? { candidatePlayerUids: payload.teamData.candidatePlayerUids } : {}),
              ...(Array.isArray(payload.teamData.weeklyRosterUids) ? { weeklyRosterUids: payload.teamData.weeklyRosterUids } : {}),
              ...(Array.isArray(payload.teamData.dailyRosterUids) ? { dailyRosterUids: payload.teamData.dailyRosterUids } : {})
            }
          };

          let nextPlayers = onlineCareer.players;
          let nextTradeNegotiations = onlineCareer.universe?.tradeNegotiations;
          let nextTradeHistory = onlineCareer.universe?.tradeHistory;
          let nextDraftPicks = onlineCareer.universe?.draftPicks;

          if (payload.tradePatch) {
            const tp = payload.tradePatch;
            if (Array.isArray(tp.tradeNegotiations)) {
              const existingNegs = Array.isArray(nextTradeNegotiations) ? nextTradeNegotiations : [];
              const otherNegs = existingNegs.filter(n => n?.teamUid !== senderTeam && n?.initiatorTeamUid !== senderTeam);
              nextTradeNegotiations = [...otherNegs, ...tp.tradeNegotiations];
            }
            if (Array.isArray(tp.tradeHistory) && tp.tradeHistory.length) {
              const existingHist = Array.isArray(nextTradeHistory) ? nextTradeHistory : [];
              const seenHist = new Set(existingHist.map(h => h.id));
              const addedHist = tp.tradeHistory.filter(h => h?.id && !seenHist.has(h.id));
              if (addedHist.length) nextTradeHistory = [...existingHist, ...addedHist];
            }
            if (tp.draftPicks && typeof tp.draftPicks === 'object') {
              nextDraftPicks = tp.draftPicks;
            }
            if (tp.aiRivalTeams && typeof tp.aiRivalTeams === 'object') {
              for (const [aiUid, aiData] of Object.entries(tp.aiRivalTeams)) {
                if (!humanSet.has(aiUid) && nextTeams[aiUid] && aiData) {
                  nextTeams[aiUid] = {
                    ...nextTeams[aiUid],
                    candidatePlayerUids: aiData.candidatePlayerUids ?? nextTeams[aiUid].candidatePlayerUids,
                    weeklyRosterUids: aiData.weeklyRosterUids ?? nextTeams[aiUid].weeklyRosterUids,
                    dailyRosterUids: aiData.dailyRosterUids ?? nextTeams[aiUid].dailyRosterUids,
                    rosterPlan: aiData.rosterPlan ?? nextTeams[aiUid].rosterPlan
                  };
                }
              }
            }
            if (tp.changedPlayers && typeof tp.changedPlayers === 'object') {
              nextPlayers = { ...nextPlayers };
              for (const [pUid, pPatch] of Object.entries(tp.changedPlayers)) {
                if (nextPlayers[pUid] && pPatch) {
                  nextPlayers[pUid] = { ...nextPlayers[pUid], ...pPatch };
                }
              }
            }
          }

          if (payload.inboxOnly) {
            onlineCareer = {
              ...onlineCareer,
              universe: {
                ...onlineCareer.universe,
                ...(nextInboxByTeam ? { inboxByTeam: nextInboxByTeam } : {})
              }
            };
            schedulePersistCareerToCloud(1500);
            return;
          }

          onlineCareer = {
            ...onlineCareer,
            players: nextPlayers,
            universe: {
              ...onlineCareer.universe,
              ...(nextInboxByTeam ? { inboxByTeam: nextInboxByTeam } : {}),
              ...(nextPostGamePressByTeam ? { postGamePressByTeam: nextPostGamePressByTeam } : {}),
              ...(nextPressCenterByTeam ? { pressCenterByTeam: nextPressCenterByTeam } : {}),
              ...(nextWeeklySubmissionsByTeam ? { weeklyRosterSubmissionsByTeam: nextWeeklySubmissionsByTeam } : {}),
              ...(nextPressCenter ? { pressCenter: nextPressCenter } : {}),
              ...(nextSocialFeed ? { socialFeed: nextSocialFeed } : {}),
              ...(nextTradeNegotiations ? { tradeNegotiations: nextTradeNegotiations } : {}),
              ...(nextTradeHistory ? { tradeHistory: nextTradeHistory } : {}),
              ...(nextDraftPicks ? { draftPicks: nextDraftPicks } : {})
            },
            teams: nextTeams
          };
          await persistCareerToCloud();
          broadcastFullStateFromHost();
        }
        return;
      }

      if (action === 'career_team_edit' && senderTeam) {
        onlineCareer = runTeamScopedAction(onlineCareer, senderTeam, scoped => {
          if (payload.editKind === 'lineup') {
            return editBattingLineup(scoped, payload.date || curDate, payload.change);
          }
          if (payload.editKind === 'starter') {
            return editStartingPitcher(scoped, payload.date || curDate, payload.pitcherUid);
          }
          if (payload.editKind === 'daily_roster') {
            return editDatedRoster(scoped, [], payload.date || curDate, payload.change);
          }
          return scoped;
        });
        await persistCareerToCloud();
        broadcastFullStateFromHost();
        return;
      }

      if (action === 'market_bid' && senderTeam) {
        marketQueue = queueDailyMarketBid(marketQueue, {
          bidderUserId: userId,
          teamUid: senderTeam,
          managerName: senderName,
          targetKind: payload.targetKind,
          playerUid: payload.playerUid,
          playerName: payload.playerName,
          salaryPesos: payload.salaryPesos,
          years: payload.years,
          role: payload.role
        });
        await persistCareerToCloud();
        broadcastFullStateFromHost();
        return;
      }

      if (action === 'trade_propose' && senderTeam) {
        const res = proposeHumanTrade(onlineCareer, marketQueue, {
          fromUserId: userId,
          fromTeamUid: senderTeam,
          toTeamUid: payload.toTeamUid,
          offeredPlayerUids: payload.offeredPlayerUids,
          requestedPlayerUids: payload.requestedPlayerUids,
          offeredPickIds: payload.offeredPickIds,
          requestedPickIds: payload.requestedPickIds,
          note: payload.note,
          currentDate: curDate
        });
        marketQueue = res.marketQueue;
        const fromName = onlineCareer.teams[senderTeam]?.short ?? senderTeam;
        const offNames = (payload.offeredPlayerUids ?? []).map(u => onlineCareer.players[u]?.name ?? u).join(', ');
        const reqNames = (payload.requestedPlayerUids ?? []).map(u => onlineCareer.players[u]?.name ?? u).join(', ');
        onlineCareer = runTeamScopedAction(onlineCareer, payload.toTeamUid, scoped => appendInboxMessage(scoped, {
          id: `msg_htrade_${res.trade.tradeId}`,
          date: curDate,
          category: 'trade_offer',
          priority: 'urgent',
          sender: `Gerencia · ${fromName}`,
          subject: `Propuesta de cambio de ${fromName}`,
          body: `${fromName} te ofrece ${offNames || 'picks'} a cambio de ${reqNames || 'picks'}. Puedes aceptar o rechazar directamente aquí abajo o en Sala Online → Trades Humanos.${payload.note ? ` Nota: "${payload.note}"` : ''}`,
          onlineTrade: {
            tradeId: res.trade.tradeId,
            fromTeamUid: senderTeam,
            fromTeamName: fromName,
            toTeamUid: payload.toTeamUid,
            offeredNames: offNames || 'Picks',
            requestedNames: reqNames || 'Picks',
            note: payload.note || '',
            status: 'pending_partner'
          }
        }));
        await persistCareerToCloud();
        broadcastFullStateFromHost();
        return;
      }

      if (action === 'trade_respond' && senderTeam) {
        const res = respondHumanTrade(onlineCareer, marketQueue, {
          tradeId: payload.tradeId,
          responderTeamUid: senderTeam,
          decision: payload.decision,
          commissionerVetoEnabled: Boolean(room.settings?.commissionerVeto),
          currentDate: curDate
        });
        onlineCareer = res.career;
        marketQueue = res.marketQueue;
        const respName = onlineCareer.teams[senderTeam]?.short ?? senderTeam;
        const isDone = res.trade.status === 'completed' || res.trade.status === 'executed';
        const statusText = isDone
          ? 'fue aceptado y ejecutado'
          : res.trade.status === 'pending_commissioner'
            ? 'fue aceptado y espera revisión del Comisionado'
            : 'fue rechazado';
        onlineCareer = runTeamScopedAction(onlineCareer, senderTeam, scoped => {
          const inbox = readInboxState(scoped);
          const updatedMsgs = inbox.messages.map(m => m.onlineTrade?.tradeId === payload.tradeId
            ? { ...m, read: true, resolved: true, onlineTrade: { ...m.onlineTrade, status: res.trade.status } }
            : m);
          return {
            ...scoped,
            universe: {
              ...scoped.universe,
              inboxByTeam: {
                ...(scoped.universe?.inboxByTeam ?? {}),
                [senderTeam]: { ...inbox, messages: updatedMsgs }
              }
            }
          };
        });
        onlineCareer = runTeamScopedAction(onlineCareer, res.trade.fromTeamUid, scoped => appendInboxMessage(scoped, {
          id: `msg_htrade_res_${res.trade.tradeId}_${res.trade.status}`,
          date: curDate,
          category: 'trade_offer',
          priority: isDone ? 'urgent' : 'normal',
          sender: `Gerencia · ${respName}`,
          subject: `Tu propuesta a ${respName} ${statusText}`,
          body: `La negociación entre ${res.trade.fromTeamUid} y ${res.trade.toTeamUid} cambió a estado: ${res.trade.status}.`
        }));
        await persistCareerToCloud();
        broadcastFullStateFromHost();
        return;
      }

      if (action === 'trade_veto' && userId === room.host_user_id) {
        const res = resolveCommissionerTradeVeto(onlineCareer, marketQueue, {
          tradeId: payload.tradeId,
          approved: Boolean(payload.approved),
          currentDate: curDate
        });
        onlineCareer = res.career;
        marketQueue = res.marketQueue;
        onlineCareer = runTeamScopedAction(onlineCareer, res.trade.toTeamUid, scoped => {
          const inbox = readInboxState(scoped);
          const updatedMsgs = inbox.messages.map(m => m.onlineTrade?.tradeId === payload.tradeId
            ? { ...m, read: true, resolved: true, onlineTrade: { ...m.onlineTrade, status: res.trade.status } }
            : m);
          return {
            ...scoped,
            universe: {
              ...scoped.universe,
              inboxByTeam: {
                ...(scoped.universe?.inboxByTeam ?? {}),
                [res.trade.toTeamUid]: { ...inbox, messages: updatedMsgs }
              }
            }
          };
        });
        const vetoLabel = res.trade.status === 'completed' ? 'aprobó y ejecutó' : 'vetó';
        for (const tUid of [res.trade.fromTeamUid, res.trade.toTeamUid]) {
          onlineCareer = runTeamScopedAction(onlineCareer, tUid, scoped => appendInboxMessage(scoped, {
            id: `msg_htrade_veto_${res.trade.tradeId}_${res.trade.status}_${tUid}`,
            date: curDate,
            category: 'trade_offer',
            priority: 'urgent',
            sender: 'Comisionado · LIDOM Online',
            subject: `El Comisionado ${vetoLabel} el cambio ${res.trade.fromTeamUid} ↔ ${res.trade.toTeamUid}`,
            body: `Resolución oficial del Comisionado: estado ${res.trade.status}.`
          }));
        }
        await persistCareerToCloud();
        broadcastFullStateFromHost();
        return;
      }

      if (action === 'press_declare' && senderTeam) {
        const res = publishHumanPressDeclaration(onlineCareer, {
          authorName: senderName,
          authorTeamUid: senderTeam,
          targetTeamUid: payload.targetTeamUid,
          toneId: payload.toneId,
          quote: payload.quote,
          currentDate: curDate
        });
        onlineCareer = res.career;
        await persistCareerToCloud();
        broadcastFullStateFromHost();
        return;
      }

      if (action === 'career_submit_ai_match_result' && senderTeam) {
        const fixture = payload.fixture;
        const result = payload.result;
        if (!fixture || !result?.match || fixture.date !== curDate) {
          throw new Error('Solo puedes registrar resultados Jugador vs. IA de la fecha actual.');
        }
        const humanSet = new Set(onlineCareer.universe?.onlineLeague?.humanTeamUids ?? []);
        const isSenderInGame = fixture.homeTeamUid === senderTeam || fixture.awayTeamUid === senderTeam;
        const oppUid = fixture.homeTeamUid === senderTeam ? fixture.awayTeamUid : fixture.homeTeamUid;
        if (!isSenderInGame || humanSet.has(oppUid)) {
          throw new Error('Este partido debe disputarse mediante el duelo sincronizado 1v1.');
        }
        const mId = result.match.matchId || careerMatchId(fixture);
        if (!careerSeasonResults(onlineCareer).has(mId)) {
          onlineCareer = recordCareerGame(onlineCareer, result);
          await persistCareerToCloud();
          broadcastFullStateFromHost();
        }
        return;
      }

      if (action === 'career_continue_ready' || (action === 'career_force_continue' && userId === room.host_user_id)) {
        const allManagers = (room.players ?? []).filter(p => p.role !== 'spectator');
        const connectedIds = new Set(Object.keys(presenceMap));
        if (userId) connectedIds.add(userId);
        const activeUserIds = allManagers
          .filter(m => connectedIds.size === 0 || connectedIds.has(m.userId))
          .map(m => m.userId);
        continueGate.connectedUserIds = activeUserIds.length ? activeUserIds : allManagers.map(m => m.userId);

        const step = markManagerContinueReady(continueGate, userId, payload.ready !== false);
        continueGate = step.gate;

        if (action === 'career_force_continue' || step.shouldAdvanceNow) {
          const activeTeams = allManagers
            .filter(m => continueGate.connectedUserIds.includes(m.userId))
            .map(m => m.teamUid);
          const classified = classifyRoundFixturesForHumans(onlineCareer, curDate, activeTeams);

          if (classified.humanVsHuman.length > 0 && liveHosts.size === 0 && !paceNeg) {
            // Abrir acuerdo de ritmo para el duelo Humano vs. Humano de la jornada
            const hvh = classified.humanVsHuman[0];
            const homeMgr = allManagers.find(m => m.teamUid === hvh.homeTeamUid);
            const awayMgr = allManagers.find(m => m.teamUid === hvh.awayTeamUid);
            paceNeg = {
              ...buildPaceNegForFixture(onlineCareer, hvh, {
                initialPace: 'turn',
                homeUserId: homeMgr?.userId,
                awayUserId: awayMgr?.userId
              }),
              fixture: hvh
            };
            broadcastFullStateFromHost();
            return;
          }

          const disconnectedTeams = allManagers
            .filter(m => !continueGate.connectedUserIds.includes(m.userId))
            .map(m => m.teamUid);

          const advanced = advanceOnlineCareerDayOnHost(onlineCareer, marketQueue, {
            disconnectedHumanTeamUids: disconnectedTeams,
            completedLiveResults: completedRoundResults,
            reviewByUid
          });
          onlineCareer = advanced.career;
          marketQueue = advanced.marketQueue;
          completedRoundResults = [];
          continueGate = createContinueGateState({
            connectedUserIds: continueGate.connectedUserIds,
            continueTimerSec: room.settings?.continueTimerSec ?? 60
          });
          await persistCareerToCloud();
        }
        broadcastFullStateFromHost();
      }
    }
  };

  channel
    .onPresence(state => {
      const nextKeys = Object.keys(state ?? {}).sort().join(',');
      const prevKeys = Object.keys(presenceMap ?? {}).sort().join(',');
      presenceMap = state ?? {};
      if (liveHosts.size > 0 || latestMatchSnapshots.size > 0 || nextKeys === prevKeys) return;
      onUpdate();
    })
    .onBroadcast('client_cmd', async msg => {
      if (!isHost()) return;
      try {
        await handleHostCommand(msg);
        onUpdate();
      } catch (err) {
        channel.send('cmd_error', { targetUserId: msg?.userId, message: err.message || String(err) });
      }
    })
    .onBroadcast('cmd_error', data => {
      if (!data?.message) return;
      if (!data.targetUserId || data.targetUserId === profile.user_id) {
        onError(data.message);
      }
    })
    .onBroadcast('room_sync', async data => {
      if (isHost()) return;
      room = data.room;
      chatLog = data.chatLog ?? chatLog;
      expressDraft = data.expressDraft
        ? { ...data.expressDraft, pool: data.expressDraft.pool ?? ensureDraftPool() }
        : null;
      paceNeg = data.paceNeg ?? null;
      marketQueue = data.marketQueue ?? marketQueue;
      continueGate = data.continueGate ?? continueGate;
      if (data.lastPatchSeqByTeam) lastPatchSeqByTeam = data.lastPatchSeqByTeam;
      if (Array.isArray(data.activeFixtures)) {
        const activeSet = new Set(data.activeFixtures);
        for (const fId of [...latestMatchSnapshots.keys()]) {
          if (!activeSet.has(fId)) latestMatchSnapshots.delete(fId);
        }
        if (watchingFixtureId && !activeSet.has(watchingFixtureId)) {
          watchingFixtureId = data.activeFixtures[0] ?? '';
        }
      } else if (!watchingFixtureId && data.activeFixtures?.length) {
        watchingFixtureId = data.activeFixtures[0];
      }
      if (room.mode === 'career' && (data.hasOnlineCareer || room.status === 'in_progress')) {
        if (data.currentDateIso) expectedHostDateIso = data.currentDateIso;
        const localDate = onlineCareer ? resolveCurrentCareerDate(onlineCareer) : '';
        const behindHost = Boolean(expectedHostDateIso && (!localDate || localDate < expectedHostDateIso));
        if (!onlineCareer || (data.careerSyncToken && data.careerSyncToken !== loadedCareerSyncToken) || behindHost) {
          const ok = await loadCareerFromDb(expectedHostDateIso).catch(() => false);
          if (ok && data.careerSyncToken) {
            loadedCareerSyncToken = data.careerSyncToken;
          } else if (!ok) {
            setTimeout(() => {
              loadCareerFromDb(expectedHostDateIso).then(updated => {
                if (updated) onUpdate();
              }).catch(() => {});
            }, 700);
          }
        }
      }
      onUpdate();
    })
    .onBroadcast('chat_sync', data => {
      if (isHost()) return;
      if (data?.chatLog) chatLog = data.chatLog;
      onUpdate();
    })
    .onBroadcast('match_sync', data => {
      if (isHost() || !data?.fixtureId) return;
      const role = viewerRoleForMatch(data);
      const snap = data.shared ? {
        ...data.shared,
        decisions: role === 'home' ? data.decisionsByRole?.home : role === 'away' ? data.decisionsByRole?.away : null,
        ownLockedIntent: role === 'home'
          ? (data.lockedByRole?.home ? { locked: true } : null)
          : role === 'away'
            ? (data.lockedByRole?.away ? { locked: true } : null)
            : null
      } : (data.byRole?.[role] ?? data.byRole?.spectator);

      latestMatchSnapshots.set(data.fixtureId, {
        fixtureId: data.fixtureId,
        fixture: data.fixture,
        homeUserId: data.homeUserId,
        awayUserId: data.awayUserId,
        homeTeamUid: data.homeTeamUid,
        awayTeamUid: data.awayTeamUid,
        viewerRole: role,
        snapshot: snap
      });
      if (!watchingFixtureId) watchingFixtureId = data.fixtureId;
      onUpdate();
    });

  await channel.subscribe({
    userId: profile.user_id,
    displayName: profile.display_name,
    teamUid: myTeamUid()
  });

  let visibilityHandler = null;
  const runGuestSyncCheck = async () => {
    if (globalThis.document?.hidden) return;
    if (room.status === 'waiting' || (room.mode === 'career' && !onlineCareer)) {
      await refreshRoomFromDb().catch(() => {});
      if (room.mode === 'career' && room.status === 'in_progress' && !onlineCareer) {
        const loaded = await loadCareerFromDb().catch(() => false);
        if (loaded) onUpdate();
      }
      return;
    }
    if (room.mode === 'career' && room.status === 'in_progress' && onlineCareer && latestMatchSnapshots.size === 0) {
      const res = await client.db.select('online_careers', {
        room_code: `eq.${room.room_code}`,
        select: 'updated_at,current_date_iso',
        limit: 1
      }).catch(() => null);
      const row = res?.data?.[0];
      if (row) {
        const localDate = resolveCurrentCareerDate(onlineCareer);
        const rowDate = row.current_date_iso || '';
        if (rowDate > localDate || (rowDate === localDate && row.updated_at && row.updated_at !== lastCloudUpdatedAt)) {
          const loaded = await loadCareerFromDb(rowDate).catch(() => false);
          if (loaded) onUpdate();
        }
      }
    }
  };

  if (!isHost()) {
    channel.send('client_cmd', { userId: profile.user_id, action: 'request_sync', payload: {} });
    // Respaldo de sincronización para invitados por si pierden un paquete al cambiar de pestaña
    tickInterval = setInterval(runGuestSyncCheck, 8000);
    tickInterval?.unref?.();
    if (typeof globalThis.document?.addEventListener === 'function') {
      visibilityHandler = () => {
        if (!globalThis.document.hidden) void runGuestSyncCheck();
      };
      globalThis.document.addEventListener('visibilitychange', visibilityHandler);
    }
  } else {
    // Reloj periódico del Host para Pitch Clock y Temporizador de Continuar
    tickInterval = setInterval(async () => {
      const now = Date.now();
      for (const [fId, meta] of liveHosts.entries()) {
        const snap = meta.host.getSnapshotForViewer('spectator');
        if (now >= snap.stepDeadlineAt) {
          if (snap.activePause) {
            meta.host.resumeTacticalPause(null);
          } else {
            meta.host.forceResolveOnTimeout();
          }
          broadcastMatchSnapshotsFromHost(fId);
          if (meta.host.isFinished) await handleFinishedMatchOnHost(fId);
          onUpdate();
        }
      }
      if (room.status === 'drafting' && expressDraft?.status === 'drafting' && draftTurnDeadlineAt > 0 && now >= draftTurnDeadlineAt) {
        await handleHostCommand({ userId: room.host_user_id, action: 'draft_pick', payload: { auto: true } });
        onUpdate();
      }
      if (room.mode === 'career' && onlineCareer && continueGate.countdownEndsAt && now >= continueGate.countdownEndsAt && liveHosts.size === 0 && !paceNeg) {
        await handleHostCommand({ userId: room.host_user_id, action: 'career_force_continue', payload: {} });
        onUpdate();
      }
    }, 1000);
    tickInterval?.unref?.();
  }

  const dispatch = async (action, payload = {}) => {
    if (isHost()) {
      await handleHostCommand({ userId: profile.user_id, action, payload });
      onUpdate();
    } else {
      channel.send('client_cmd', { userId: profile.user_id, action, payload });
    }
  };

  return {
    get room() { return room; },
    get isHost() { return isHost(); },
    get myTeamUid() { return myTeamUid(); },
    get chatLog() { return chatLog; },
    get expressDraft() { return expressDraft; },
    get paceNeg() { return paceNeg; },
    get onlineCareer() { return onlineCareer; },
    get matchCareer() {
      if (onlineCareer) return onlineCareer;
      if (!activeDuelCareer && catalog && decisions) {
        const managers = (room.players ?? []).filter(p => p.role !== 'spectator');
        if (managers.length >= 2) {
          try {
            activeDuelCareer = buildOnlineDuelMatchSetup({
              catalog,
              decisions,
              reviewByUid,
              homeTeamUid: managers[0].teamUid,
              awayTeamUid: managers[1].teamUid,
              expressDraft: expressDraft?.status === 'completed' ? expressDraft : null
            }).career;
          } catch {}
        }
      }
      return activeDuelCareer;
    },
    get marketQueue() { return marketQueue; },
    get continueGate() { return continueGate; },
    get lastPatchSeqByTeam() { return lastPatchSeqByTeam; },
    get presenceMap() { return presenceMap; },
    get activeMatches() {
      if (isHost()) {
        const out = [];
        for (const [fId, meta] of liveHosts.entries()) {
          const role = viewerRoleForMatch(meta);
          out.push({
            fixtureId: fId,
            fixture: meta.fixture,
            homeUserId: meta.homeUserId,
            awayUserId: meta.awayUserId,
            homeTeamUid: meta.homeTeamUid,
            awayTeamUid: meta.awayTeamUid,
            viewerRole: role,
            snapshot: meta.host.getSnapshotForViewer(role)
          });
        }
        return out;
      }
      return [...latestMatchSnapshots.values()];
    },
    get currentWatchedMatch() {
      const all = this.activeMatches;
      if (!all.length) return null;
      const mine = all.find(m => m.viewerRole === 'home' || m.viewerRole === 'away');
      if (mine) return mine;
      return all.find(m => m.fixtureId === watchingFixtureId) ?? all[0];
    },
    watchMatch(fixtureId) {
      watchingFixtureId = fixtureId;
      onUpdate();
    },
    dispatch,
    disconnect() {
      if (patchPersistTimer) clearTimeout(patchPersistTimer);
      patchPersistTimer = null;
      if (tickInterval) clearInterval(tickInterval);
      tickInterval = null;
      if (visibilityHandler && typeof globalThis.document?.removeEventListener === 'function') {
        globalThis.document.removeEventListener('visibilitychange', visibilityHandler);
      }
      visibilityHandler = null;
      channel.unsubscribe();
    }
  };
}
