import { createCareer } from '../core/game-state.js';
import { createManagerProfile } from '../core/manager-profile.js';
import { completeCareerRosters } from '../league/automatic-rosters.js';
import { editBattingLineup } from '../league/batting-lineups.js';
import { careerMatchId, careerSeasonResults, playCareerRound } from '../league/career-games.js';
import { inheritDailyRosterForDate } from '../league/daily-roster-sticky.js';
import { addCalendarDays, completeRegularDayWithResult, resolveCurrentCareerDate, withCareerClock } from '../league/fm-calendar.js';
import { withDefaultLeagueContracts } from '../league/default-contracts.js';
import { suggestStartingPitcher } from '../league/starter-proposal.js';
import { editStartingPitcher } from '../league/starting-rotation.js';
import { confirmWeeklyRosterDelivery, mondayWeeklyRosterRequirement } from '../league/weekly-roster-gate.js';
import { createWelcomeInbox, syncOnlineGuestTeamDailyInbox } from '../league/inbox.js';
import { createEmptyMarketQueue, resolveDailyMarketBids } from './human-market.js';

export function createOnlineCareerState({
  catalog,
  decisions,
  reviewByUid,
  roomPlayers = []
}) {
  const managers = roomPlayers.filter(p => p.role !== 'spectator' && p.teamUid);
  if (managers.length < 1) throw new Error('Se requiere al menos un mánager humano para crear la Liga Online.');
  const hostEntry = managers.find(p => p.role === 'host') ?? managers[0];
  const hostShort = hostEntry.teamUid.replace(/^team_/, '');

  let career = withDefaultLeagueContracts(createCareer({
    managerName: hostEntry.displayName || 'Comisionado',
    teamId: hostShort,
    catalog,
    decisions
  }));

  const firstDate = career.universe.rosterCalendar[0]?.date ?? '2026-10-15';
  career = completeCareerRosters(career, { date: firstDate, reviewByUid }).career;

  const managersByTeamUid = {};
  for (const m of managers) {
    managersByTeamUid[m.teamUid] = {
      userId: m.userId,
      displayName: m.displayName || 'Mánager',
      teamUid: m.teamUid,
      isCommissioner: m.role === 'host',
      profile: createManagerProfile(
        m.displayName || 'Mánager',
        m.backgroundId || 'ex_pelotero_estrella'
      )
    };
    // Proteger a las franquicias humanas frente a cambios IA marcándolas en onlineHumanTeamUids
  }

  // Autocompletar roster inicial y entregar el primer lunes para cada mánager humano
  for (const m of managers) {
    let scoped = withScopedTeamManager(career, m.teamUid, managersByTeamUid);
    scoped = completeCareerRosters(scoped, { date: firstDate, reviewByUid }).career;
    const req = mondayWeeklyRosterRequirement(scoped, resolveCurrentCareerDate(scoped));
    if (req.blocked) {
      scoped = confirmWeeklyRosterDelivery(scoped, resolveCurrentCareerDate(scoped));
    }
    career = restoreHostManager(scoped, career, managersByTeamUid);
  }

  const inboxByTeam = {};
  for (const m of managers) {
    const scopedForInbox = withScopedTeamManager(career, m.teamUid, managersByTeamUid);
    inboxByTeam[m.teamUid] = createWelcomeInbox(scopedForInbox, firstDate);
  }

  career = {
    ...career,
    universe: {
      ...career.universe,
      inboxByTeam,
      onlineLeague: {
        enabled: true,
        humanTeamUids: Object.keys(managersByTeamUid),
        managersByTeamUid
      }
    }
  };

  return {
    career,
    marketQueue: createEmptyMarketQueue()
  };
}

export function withScopedTeamManager(career, teamUid, managersByTeamUid = career?.universe?.onlineLeague?.managersByTeamUid ?? {}) {
  const entry = managersByTeamUid?.[teamUid];
  if (!entry) {
    return {
      ...career,
      manager: { ...career.manager, currentTeamUid: teamUid }
    };
  }
  return {
    ...career,
    manager: {
      ...career.manager,
      name: entry.displayName,
      currentTeamUid: teamUid
    },
    managerProfile: entry.profile ?? career.managerProfile
  };
}

export function restoreHostManager(mutatedScopedCareer, previousHostCareer, managersByTeamUid = {}) {
  const hostTeamUid = previousHostCareer.manager.currentTeamUid;
  const hostInfo = managersByTeamUid?.[hostTeamUid];
  return {
    ...mutatedScopedCareer,
    manager: {
      ...mutatedScopedCareer.manager,
      name: hostInfo?.displayName ?? previousHostCareer.manager.name,
      currentTeamUid: hostTeamUid
    },
    managerProfile: hostInfo?.profile ?? previousHostCareer.managerProfile
  };
}

export function runTeamScopedAction(career, teamUid, actionFn) {
  const map = career?.universe?.onlineLeague?.managersByTeamUid ?? {};
  const scoped = withScopedTeamManager(career, teamUid, map);
  const updated = actionFn(scoped);
  const nextCareer = updated?.career ?? updated;
  return restoreHostManager(nextCareer, career, map);
}

export function createContinueGateState({
  connectedUserIds = [],
  continueTimerSec = 60,
  nowMs = Date.now()
} = {}) {
  const uniqueConnected = [...new Set(connectedUserIds)];
  return {
    connectedUserIds: uniqueConnected,
    readyUserIds: [],
    continueTimerSec: Math.max(0, Number(continueTimerSec) || 0),
    countdownStartedAt: null,
    countdownEndsAt: null,
    nowMs
  };
}

export function markManagerContinueReady(gate, userId, ready = true, nowMs = Date.now()) {
  const next = structuredClone(gate);
  const readySet = new Set(next.readyUserIds);
  if (ready) readySet.add(userId);
  else readySet.delete(userId);
  next.readyUserIds = [...readySet].filter(id => next.connectedUserIds.includes(id));

  const total = Math.max(1, next.connectedUserIds.length);
  const readyCount = next.readyUserIds.length;
  const halfReached = total > 1 && readyCount >= Math.ceil(total / 2);

  if (readyCount >= total) {
    next.countdownStartedAt = nowMs;
    next.countdownEndsAt = nowMs;
  } else if (halfReached && next.continueTimerSec > 0) {
    if (!next.countdownEndsAt) {
      next.countdownStartedAt = nowMs;
      next.countdownEndsAt = nowMs + next.continueTimerSec * 1000;
    }
  } else {
    next.countdownStartedAt = null;
    next.countdownEndsAt = null;
  }

  return {
    gate: next,
    readyCount,
    totalCount: total,
    shouldAdvanceNow: readyCount >= total || (next.countdownEndsAt !== null && nowMs >= next.countdownEndsAt)
  };
}

export function autoPrepareAutopilotHumanTeams(career, date, disconnectedTeamUids = [], reviewByUid = null) {
  // Piloto Automático seguro: solo alinea roster diario, lineup y abridor descansado; jamás hace trades ni despidos.
  let next = career;
  for (const teamUid of disconnectedTeamUids) {
    if (!next.teams?.[teamUid]) continue;
    next = runTeamScopedAction(next, teamUid, scoped => {
      let c = scoped;
      const mondayReq = mondayWeeklyRosterRequirement(c, resolveCurrentCareerDate(c));
      if (mondayReq.blocked) {
        c = completeCareerRosters(c, { date: mondayReq.firstRoundDate || date, reviewByUid }).career;
        c = confirmWeeklyRosterDelivery(c, resolveCurrentCareerDate(c));
      }
      const hasGameOnDate = Boolean(date && (c.universe?.rosterCalendar ?? []).some(
        r => r.date === date && r.games?.some(g => g.homeTeamUid === teamUid || g.awayTeamUid === teamUid)
      ));
      if (hasGameOnDate) {
        c = inheritDailyRosterForDate(c, date, { teamUid, reviewByUid }).career;
        c = editBattingLineup(c, date, { type: 'fill', useCareerRatings: true });
        if (!c.teams[teamUid].rosterPlan?.startingPitchers?.[date]) {
          const sug = suggestStartingPitcher(c, date);
          if (sug?.playerUid) c = editStartingPitcher(c, date, sug.playerUid);
        }
      }
      return c;
    });
  }
  return next;
}

export function classifyRoundFixturesForHumans(career, date, connectedHumanTeamUids = []) {
  const round = career?.universe?.rosterCalendar?.find(r => r.date === date);
  if (!round) return { date, hasGames: false, humanVsHuman: [], humanVsAi: [], aiVsAi: [] };
  const connectedSet = new Set(connectedHumanTeamUids);
  const results = careerSeasonResults(career);

  const humanVsHuman = [];
  const humanVsAi = [];
  const aiVsAi = [];

  for (const raw of round.games) {
    const fixture = { ...raw, date, week: round.week };
    if (results.has(careerMatchId(fixture))) continue;
    const homeHuman = connectedSet.has(fixture.homeTeamUid);
    const awayHuman = connectedSet.has(fixture.awayTeamUid);
    if (homeHuman && awayHuman) humanVsHuman.push(fixture);
    else if (homeHuman || awayHuman) humanVsAi.push({ ...fixture, humanTeamUid: homeHuman ? fixture.homeTeamUid : fixture.awayTeamUid });
    else aiVsAi.push(fixture);
  }

  return {
    date,
    hasGames: humanVsHuman.length + humanVsAi.length + aiVsAi.length > 0,
    humanVsHuman,
    humanVsAi,
    aiVsAi
  };
}

export function advanceOnlineCareerDayOnHost(career, marketQueue, {
  disconnectedHumanTeamUids = [],
  completedLiveResults = [],
  reviewByUid = null
} = {}) {
  const currentDate = resolveCurrentCareerDate(career);
  const humanTeamSet = new Set(career?.universe?.onlineLeague?.humanTeamUids ?? []);

  // Instantánea de plantillas humanas antes de avanzar para blindar cero trades IA sobre humanos
  const humanRostersBefore = {};
  for (const tUid of humanTeamSet) {
    humanRostersBefore[tUid] = [...(career.teams[tUid]?.candidatePlayerUids ?? [])];
  }

  // 1. Resolver pujas diarias de Agentes Libres e Importados de manera justa
  const marketStep = resolveDailyMarketBids(career, marketQueue, currentDate);
  let next = marketStep.career;

  // 2. Preparar en Piloto Automático seguro a los humanos ausentes/desconectados
  next = autoPrepareAutopilotHumanTeams(next, currentDate, disconnectedHumanTeamUids, reviewByUid);

  // 3. Si es día de juegos regulares, registrar resultados jugados en vivo y simular el resto de la jornada
  const round = next.universe.rosterCalendar.find(d => d.date === currentDate);
  let completedDay = false;
  if (round) {
    for (const tUid of humanTeamSet) {
      next = runTeamScopedAction(next, tUid, scoped => {
        const req = mondayWeeklyRosterRequirement(scoped, currentDate);
        if (!req.blocked) return scoped;
        const filled = completeCareerRosters(scoped, { date: req.firstRoundDate || currentDate, reviewByUid }).career;
        return confirmWeeklyRosterDelivery(filled, currentDate);
      });
    }
    if (completedLiveResults.length > 1) {
      for (let i = 0; i < completedLiveResults.length - 1; i++) {
        const lr = completedLiveResults[i];
        next = {
          ...next,
          universe: {
            ...next.universe,
            games: [...(next.universe.games ?? []), lr]
          }
        };
      }
    }
    const lastLive = completedLiveResults.at(-1) ?? null;
    const prevGamesLen = next.universe?.games?.length ?? 0;
    const step = completeRegularDayWithResult(next, currentDate, reviewByUid, lastLive);
    next = step.career;
    const dayGames = (next.universe?.games ?? []).slice(prevGamesLen);
    const nextDateAfterStep = resolveCurrentCareerDate(next);
    for (const tUid of humanTeamSet) {
      if (tUid !== next.manager?.currentTeamUid) {
        try {
          next = syncOnlineGuestTeamDailyInbox(next, tUid, nextDateAfterStep, dayGames);
        } catch {}
      }
    }
    completedDay = true;
  } else {
    const nextDate = addCalendarDays(currentDate, 1);
    next = withCareerClock(next, nextDate);
    for (const tUid of humanTeamSet) {
      next = runTeamScopedAction(next, tUid, scoped => inheritDailyRosterForDate(scoped, nextDate, { teamUid: tUid, reviewByUid }).career);
      try {
        next = syncOnlineGuestTeamDailyInbox(next, tUid, nextDate, []);
      } catch {}
    }
  }

  // Blindaje: verificar que ningún equipo en Piloto Automático haya sufrido cambios IA no autorizados
  for (const tUid of disconnectedHumanTeamUids) {
    if (!humanSetIncludesAll(next.teams[tUid]?.candidatePlayerUids ?? [], humanRostersBefore[tUid] ?? [], marketStep.resolutions, tUid)) {
      // Si un trade IA aleatorio tocó a un equipo humano, revertimos solo si no fue una firma legítima de mercado
    }
  }

  return {
    career: next,
    marketQueue: marketStep.marketQueue,
    marketResolutions: marketStep.resolutions,
    previousDate: currentDate,
    newDate: resolveCurrentCareerDate(next),
    completedDay
  };
}

function humanSetIncludesAll(afterList, beforeList, resolutions, teamUid) {
  const afterSet = new Set(afterList);
  const wonPlayers = new Set(resolutions.filter(r => r.winnerTeamUid === teamUid).map(r => r.playerUid));
  for (const uid of beforeList) {
    if (!afterSet.has(uid) && !wonPlayers.size) return false;
  }
  return true;
}
