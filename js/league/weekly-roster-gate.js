import {RULES} from '../core/rules.js';
import {careerMatchId,careerSeasonResults} from './career-games.js';
import {careerFinalSeries} from './final-series.js';
import {finalImportDraftView} from './final-import-draft.js';
import {isFinalDate,isRoundRobinDate,teamForRosterDate,usesReentryRoster} from './reentry-membership.js';
import {reentryDraftView} from './reentry-draft.js';
import {rosterPlanningCalendar,roundsForTeam} from './roster-planning.js';
import {rosterIssues} from './rosters.js';
import {careerRoundRobin} from './round-robin.js';
import {generateSocialPostsForEvent} from './social-feed.js';
import {injuryForDay} from './injuries.js';
import {playerMedicalStatus} from './medical-engine.js';

function roundForWeek(rounds, isoWeek){
  const sameWeek = rounds.filter(r => r.week === isoWeek);
  return sameWeek.find(r => isFinalDate(r))
    ?? sameWeek.find(r => isRoundRobinDate(r))
    ?? sameWeek[0]
    ?? null;
}

export function rosterWeekKey(round){
  return isRoundRobinDate(round)
    ? `round-robin:${round.week}`
    : isFinalDate(round)
      ? `serie-final:${round.week}`
      : round.week;
}

function isMondayIso(isoDate){
  if(typeof isoDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false;
  return new Date(isoDate + 'T00:00:00Z').getUTCDay() === 1;
}

function isOnlineCareer(career){
  return Boolean(career?.universe?.onlineLeague?.enabled);
}

function phaseLabelForWeek(round){
  if(isFinalDate(round)) return 'Serie Final';
  if(isRoundRobinDate(round)) return 'Round Robin';
  return 'Serie Regular';
}

export function mondayWeeklyRosterRequirement(career, currentDate){
  if(!career?.universe || !isMondayIso(currentDate)){
    return { required: false, delivered: false, blocked: false };
  }
  const ownUid = career.manager?.currentTeamUid;
  const team = career.teams?.[ownUid];
  if(!team) return { required: false, delivered: false, blocked: false };

  const calendar = rosterPlanningCalendar(career);
  const rounds = roundsForTeam(calendar, ownUid);
  const weekRound = roundForWeek(rounds, currentDate);
  if(!weekRound){
    return { required: false, delivered: false, blocked: false };
  }
  if(usesReentryRoster(weekRound)){
    return {
      required: false,
      delivered: false,
      blocked: false,
      dailyOnlyPhase: true,
      phaseLabel: phaseLabelForWeek(weekRound)
    };
  }

  if(isRoundRobinDate(weekRound)){
    const reentry = reentryDraftView(career);
    if(reentry && !reentry.complete && !reentry.legacy){
      return { required: false, delivered: false, blocked: false };
    }
  }
  if(isFinalDate(weekRound)){
    const imp = finalImportDraftView(career);
    if(imp && !imp.complete && !imp.legacy){
      return { required: false, delivered: false, blocked: false };
    }
  }

  const weekKey = rosterWeekKey(weekRound);
  const weekRounds = rounds.filter(r => r.week === currentDate && rosterWeekKey(r) === weekKey);
  let hasUnplayedOwnGame = true;
  if(isRoundRobinDate(weekRound)){
    const rrResults = careerRoundRobin(career)?.results;
    if(rrResults){
      hasUnplayedOwnGame = weekRounds.some(r => r.games.some(g =>
        (g.homeTeamUid === ownUid || g.awayTeamUid === ownUid) && !rrResults.has(careerMatchId({ ...g, date: r.date }))
      ));
    }
  }else if(isFinalDate(weekRound)){
    const finalGames = careerFinalSeries(career)?.games ?? [];
    const playedIds = new Set(finalGames.map(g => g.match?.matchId));
    hasUnplayedOwnGame = weekRounds.some(r => r.games.some(g =>
      (g.homeTeamUid === ownUid || g.awayTeamUid === ownUid) && !playedIds.has(careerMatchId({ ...g, date: r.date }))
    ));
  }else{
    const regResults = careerSeasonResults(career);
    hasUnplayedOwnGame = weekRounds.some(r => r.games.some(g =>
      (g.homeTeamUid === ownUid || g.awayTeamUid === ownUid) && !regResults.has(careerMatchId({ ...g, date: r.date }))
    ));
  }
  if(!hasUnplayedOwnGame){
    return { required: false, delivered: false, blocked: false };
  }
  const season = career.universe.seasonLabel;
  const submission = isOnlineCareer(career)
    ? career.universe.weeklyRosterSubmissionsByTeam?.[ownUid]?.[season]?.[weekKey]
    : career.universe.weeklyRosterSubmissions?.[season]?.[weekKey];
  const weeklyUids = team.rosterPlan?.weekly?.[weekKey] ?? [];
  const clubForWeek = teamForRosterDate(career, team, weekRound);
  const validComposition = Array.isArray(weeklyUids)
    && weeklyUids.length >= 10
    && weeklyUids.length <= RULES.weeklyRosterMax
    && rosterIssues({ ...clubForWeek, weeklyRosterUids: weeklyUids, dailyRosterUids: [] }, career.players).length === 0;

  const delivered = !!submission && validComposition;
  return {
    required: true,
    delivered,
    blocked: !delivered,
    weekKey,
    firstRoundDate: weekRound.date,
    currentDate,
    phaseLabel: phaseLabelForWeek(weekRound),
    count: weeklyUids.length
  };
}

export function checkMondayRosterGateForPlay(career, targetDate = ''){
  const currentDate = career?.universe?.currentDate || career?.universe?.fmClockDate || career?.universe?.rosterCalendar?.[0]?.date || '';
  const checkDates = [currentDate];
  if(targetDate && targetDate !== currentDate){
    checkDates.push(targetDate);
    const ownUid = career?.manager?.currentTeamUid;
    if(career?.universe && ownUid){
      const rounds = roundsForTeam(rosterPlanningCalendar(career), ownUid);
      const targetRound = rounds.find(r => r.date === targetDate) ?? roundForWeek(rounds, targetDate);
      if(targetRound?.week && (!currentDate || (targetRound.week >= currentDate && targetRound.week <= targetDate))){
        checkDates.push(targetRound.week);
      }
    }
  }
  for(const date of new Set(checkDates.filter(Boolean))){
    const req = mondayWeeklyRosterRequirement(career, date);
    if(req.blocked){
      return {
        ...req,
        blocked: true,
        message: `Debes confirmar y entregar el Roster Semanal de ${req.phaseLabel || 'la semana'} antes de jugar o simular el próximo partido.`
      };
    }
  }
  const req = mondayWeeklyRosterRequirement(career, targetDate || currentDate);
  return { blocked: false, ...req, message: '' };
}

export function confirmWeeklyRosterDelivery(career, dateOrWeekKey){
  if(!career?.universe) throw Error('Abre una carrera activa para entregar el roster semanal.');
  const ownUid = career.manager.currentTeamUid;
  const team = career.teams?.[ownUid];
  if(!team) throw Error('Franquicia no encontrada.');

  const calendar = rosterPlanningCalendar(career);
  const rounds = roundsForTeam(calendar, ownUid);
  const targetRound = rounds.find(r => rosterWeekKey(r) === dateOrWeekKey)
    ?? rounds.find(r => r.date === dateOrWeekKey)
    ?? roundForWeek(rounds, dateOrWeekKey);
  if(!targetRound){
    throw Error('No hay una semana activa del calendario para entregar este roster semanal.');
  }
  if(usesReentryRoster(targetRound)){
    throw Error('Reglamento LIDOM: A partir del Round Robin no se entrega Roster Semanal; solo se entrega Roster Diario.');
  }

  const weekKey = rosterWeekKey(targetRound);
  const weeklyUids = team.rosterPlan?.weekly?.[weekKey] ?? [];
  if(!Array.isArray(weeklyUids) || weeklyUids.length < 10){
    throw Error(`El roster semanal debe incluir al menos 10 jugadores antes de entregarse (actual: ${weeklyUids.length}).`);
  }
  const clubForWeek = teamForRosterDate(career, team, targetRound);
  const issues = rosterIssues({ ...clubForWeek, weeklyRosterUids: weeklyUids, dailyRosterUids: [] }, career.players);
  if(issues.length){
    throw Error(issues[0].message);
  }

  const season = career.universe.seasonLabel;
  const online = isOnlineCareer(career);
  const entry = {
    deliveredAt: targetRound.week,
    count: weeklyUids.length
  };

  let universePatch;
  if(online && ownUid){
    const prevByTeam = career.universe.weeklyRosterSubmissionsByTeam ?? {};
    const prevTeamSubs = prevByTeam[ownUid] ?? {};
    const nextTeamSeasonSubs = {
      ...(prevTeamSubs[season] ?? {}),
      [weekKey]: entry
    };
    const prevTeamInbox = career.universe.inboxByTeam?.[ownUid];
    let nextInboxByTeam = career.universe.inboxByTeam;
    if(prevTeamInbox && Array.isArray(prevTeamInbox.messages)){
      nextInboxByTeam = {
        ...prevTeamInbox ? (career.universe.inboxByTeam ?? {}) : {},
        [ownUid]: {
          ...prevTeamInbox,
          messages: prevTeamInbox.messages.map(m => (
            m.mondayRosterWeekKey === weekKey
              ? { ...m, read: true, resolved: true }
              : m
          ))
        }
      };
    }
    universePatch = {
      ...career.universe,
      weeklyRosterSubmissionsByTeam: {
        ...prevByTeam,
        [ownUid]: {
          ...prevTeamSubs,
          [season]: nextTeamSeasonSubs
        }
      },
      ...(nextInboxByTeam ? { inboxByTeam: nextInboxByTeam } : {})
    };
  }else{
    const prevSubs = career.universe.weeklyRosterSubmissions ?? {};
    const nextSeasonSubs = {
      ...(prevSubs[season] ?? {}),
      [weekKey]: entry
    };
    const prevInbox = career.universe.inbox;
    let nextInbox = prevInbox;
    if(prevInbox && Array.isArray(prevInbox.messages)){
      nextInbox = {
        ...prevInbox,
        messages: prevInbox.messages.map(m => (
          m.mondayRosterWeekKey === weekKey
            ? { ...m, read: true, resolved: true }
            : m
        ))
      };
    }
    universePatch = {
      ...career.universe,
      weeklyRosterSubmissions: {
        ...prevSubs,
        [season]: nextSeasonSubs
      },
      ...(nextInbox ? { inbox: nextInbox } : {})
    };
  }

  const updated = {
    ...career,
    universe: universePatch
  };
  return generateSocialPostsForEvent(updated, {
    type: 'roster',
    date: targetRound.week,
    rosterDelivery: { weekKey, count: weeklyUids.length }
  });
}

export function buildMondayRosterInboxNotice(career, currentDate){
  const req = mondayWeeklyRosterRequirement(career, currentDate);
  if(!req.blocked) return null;
  const ownName = career.teams?.[career.manager?.currentTeamUid]?.name ?? 'tu franquicia';
  return {
    id: `msg_monday_roster_${currentDate}`,
    date: currentDate,
    category: 'board',
    priority: 'urgent',
    sender: 'Liga Dominicana de Béisbol · Inscripciones',
    subject: `Entrega obligatoria de Roster Semanal (${req.phaseLabel})`,
    body: `Hoy es lunes y corresponde inscribir el Roster Semanal de ${ownName} para la semana del ${currentDate}. El avance del calendario permanecerá bloqueado hasta confirmar y entregar tu lista semanal en Rosters.`,
    read: false,
    resolved: false,
    mondayRosterDate: req.firstRoundDate,
    mondayRosterWeekKey: req.weekKey
  };
}

function addDaysIso(isoDate, days){
  return new Date(Date.parse(isoDate + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10);
}

function weekMatchPlayed(career, ownUid, weekRound, weekRounds){
  if(isRoundRobinDate(weekRound)){
    const rrResults = careerRoundRobin(career)?.results;
    return rrResults ? weekRounds.some(r => r.games.some(g =>
      (g.homeTeamUid === ownUid || g.awayTeamUid === ownUid) && rrResults.has(careerMatchId({ ...g, date: r.date }))
    )) : false;
  }
  if(isFinalDate(weekRound)){
    const playedIds = new Set((careerFinalSeries(career)?.games ?? []).map(g => g.match?.matchId));
    return weekRounds.some(r => r.games.some(g =>
      (g.homeTeamUid === ownUid || g.awayTeamUid === ownUid) && playedIds.has(careerMatchId({ ...g, date: r.date }))
    ));
  }
  const regResults = careerSeasonResults(career);
  return weekRounds.some(r => r.games.some(g =>
    (g.homeTeamUid === ownUid || g.awayTeamUid === ownUid) && regResults.has(careerMatchId({ ...g, date: r.date }))
  ));
}

export function activeWeeklyRosterUids(career, teamUid = career?.manager?.currentTeamUid, date = ''){
  const team = career?.teams?.[teamUid];
  if(!team) return [];
  const calendar = rosterPlanningCalendar(career);
  const rounds = roundsForTeam(calendar, teamUid);
  const targetRound = (date ? rounds.find(r => r.date === date || rosterWeekKey(r) === date) : null)
    ?? (date ? roundForWeek(rounds, date) : null)
    ?? rounds.find(r => {
      const reg = careerSeasonResults(career);
      return r.games.some(g => (g.homeTeamUid === teamUid || g.awayTeamUid === teamUid) && !reg.has(careerMatchId({ ...g, date: r.date })));
    })
    ?? rounds[0];
  if(targetRound){
    if(usesReentryRoster(targetRound)){
      const parallelSet = new Set(Array.isArray(team.parallelRosterUids) ? team.parallelRosterUids : []);
      const club = teamForRosterDate(career, team, targetRound);
      return (club.candidatePlayerUids ?? []).filter(uid => !parallelSet.has(uid));
    }
    const weekKey = rosterWeekKey(targetRound);
    const datedWeekly = team.rosterPlan?.weekly?.[weekKey];
    if(Array.isArray(datedWeekly)) return datedWeekly;
  }
  return Array.isArray(team.weeklyRosterUids) ? team.weeklyRosterUids : [];
}

export function weeklyRosterLockStatus(career, dateOrWeekKey, currentDate = null){
  const ownUid = career?.manager?.currentTeamUid;
  const team = career?.teams?.[ownUid];
  if(!career?.universe || !team || !dateOrWeekKey){
    return {
      locked: false, reason: '', weekKey: '', weeklyUids: [],
      submitted: false, weekStarted: false, midweekPassed: false,
      injuredWeeklyUids: [], replaceableInjuredUids: [], usedSwaps: []
    };
  }
  const calendar = rosterPlanningCalendar(career);
  const rounds = roundsForTeam(calendar, ownUid);
  const targetRound = rounds.find(r => rosterWeekKey(r) === dateOrWeekKey)
    ?? rounds.find(r => r.date === dateOrWeekKey)
    ?? roundForWeek(rounds, dateOrWeekKey);
  if(!targetRound){
    return {
      locked: false, reason: '', weekKey: '', weeklyUids: [],
      submitted: false, weekStarted: false, midweekPassed: false,
      injuredWeeklyUids: [], replaceableInjuredUids: [], usedSwaps: []
    };
  }
  if(usesReentryRoster(targetRound)){
    return {
      locked: false, reason: '', weekKey: '', weeklyUids: [],
      submitted: false, weekStarted: false, midweekPassed: false,
      dailyOnlyPhase: true,
      injuredWeeklyUids: [], replaceableInjuredUids: [], usedSwaps: []
    };
  }
  const weekKey = rosterWeekKey(targetRound);
  const weekRounds = rounds.filter(r => rosterWeekKey(r) === weekKey);
  const season = career.universe.seasonLabel;
  const submitted = Boolean(career.universe.weeklyRosterSubmissions?.[season]?.[weekKey]);
  const weekStarted = weekMatchPlayed(career, ownUid, targetRound, weekRounds);
  const weeklyUids = team.rosterPlan?.weekly?.[weekKey] ?? [];
  const clockDate = currentDate ?? career.universe?.fmClockDate ?? null;
  const weekMonday = targetRound.week;
  const weekSunday = addDaysIso(weekMonday, 6);
  const midweekPassed = Boolean(
    clockDate && clockDate > weekMonday && clockDate <= weekSunday && weeklyUids.length >= 10
  );
  const clubForWeek = teamForRosterDate(career, team, targetRound);
  const hasCompositionIssue = rosterIssues({ ...clubForWeek, weeklyRosterUids: weeklyUids, dailyRosterUids: [] }, career.players).length > 0;
  const locked = !hasCompositionIssue && (submitted || weekStarted || midweekPassed);

  const refDate = clockDate || targetRound.date;
  const injuredWeeklyUids = weeklyUids.filter(uid => {
    if(injuryForDay(team, uid, refDate, career)) return true;
    return playerMedicalStatus(team, uid, refDate, career).status === 'out';
  });
  const usedSwaps = team.rosterPlan?.weeklyMedicalSwaps?.[weekKey] ?? [];
  const replaceableInjuredUids = injuredWeeklyUids.filter(uid => !usedSwaps.some(s => s.outUid === uid));

  return {
    locked,
    reason: locked ? 'Roster Semanal bloqueado hasta el próximo lunes' : '',
    weekKey,
    weekMonday,
    firstRoundDate: targetRound.date,
    submitted,
    weekStarted,
    midweekPassed,
    weeklyUids,
    injuredWeeklyUids,
    replaceableInjuredUids,
    usedSwaps
  };
}

export function replaceInjuredOnWeeklyRoster(career, dateOrWeekKey, injuredUid, replacementUid, refDate = ''){
  const ownUid = career?.manager?.currentTeamUid;
  const team = career?.teams?.[ownUid];
  if(!career?.universe || !team) throw Error('Abre una carrera activa para realizar la sustitución médica.');
  const status = weeklyRosterLockStatus(career, dateOrWeekKey, refDate || null);
  if(!status.weekKey) throw Error('No hay una semana activa para sustituir.');
  if(!status.replaceableInjuredUids.includes(injuredUid)){
    throw Error('Solo puedes reemplazar a un jugador del Roster Semanal con baja médica obligatoria (No Apto) que aún no haya sido sustituido esta semana.');
  }
  const clubForWeek = teamForRosterDate(career, team, { date: status.firstRoundDate, week: status.weekMonday });
  if(!clubForWeek.candidatePlayerUids.includes(replacementUid) || career.players?.[replacementUid]?.retired){
    throw Error('El reemplazo debe ser un jugador activo de la reserva de tu franquicia.');
  }
  if(status.weeklyUids.includes(replacementUid)){
    throw Error('Ese jugador ya está inscrito en el Roster Semanal.');
  }
  const checkDate = refDate || status.firstRoundDate;
  if(injuryForDay(team, replacementUid, checkDate, career) || playerMedicalStatus(team, replacementUid, checkDate, career).status === 'out'){
    throw Error('El jugador de reemplazo también se encuentra de baja médica.');
  }

  const nextWeekly = status.weeklyUids.map(uid => uid === injuredUid ? replacementUid : uid);
  const calendar = rosterPlanningCalendar(career);
  const nextDaily = { ...(team.rosterPlan?.daily ?? {}) };
  for(const item of calendar){
    if(rosterWeekKey(item) === status.weekKey && Object.hasOwn(nextDaily, item.date) && item.date >= checkDate){
      nextDaily[item.date] = nextDaily[item.date].filter(uid => uid !== injuredUid);
    }
  }
  const nextStarters = team.rosterPlan?.startingPitchers
    ? Object.fromEntries(Object.entries(team.rosterPlan.startingPitchers).filter(([d, uid]) => !(d >= checkDate && uid === injuredUid)))
    : undefined;
  const nextSwaps = {
    ...(team.rosterPlan?.weeklyMedicalSwaps ?? {}),
    [status.weekKey]: [...status.usedSwaps, { outUid: injuredUid, inUid: replacementUid, date: checkDate }]
  };

  return {
    ...career,
    teams: {
      ...career.teams,
      [ownUid]: {
        ...team,
        rosterPlan: {
          ...(team.rosterPlan ?? {}),
          weekly: { ...(team.rosterPlan?.weekly ?? {}), [status.weekKey]: nextWeekly },
          daily: nextDaily,
          ...(nextStarters ? { startingPitchers: nextStarters } : {}),
          weeklyMedicalSwaps: nextSwaps
        }
      }
    }
  };
}
