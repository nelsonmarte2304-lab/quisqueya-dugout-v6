import {careerMatchId,careerSeasonResults,playCareerRound,playCareerRoundAsync,recordCareerGame} from './career-games.js';
import {dominicanWinterHoliday} from './dominican-winter-holidays.js';
import {finalImportDraftView,simulateFinalImportTurns,startFinalImportDraft} from './final-import-draft.js';
import {careerFinalSeries,playFinalGame,startFinalSeries} from './final-series.js';
import {reentryDraftView,simulateReentryTurns,startReentryDraft} from './reentry-draft.js';
import {closeRegularSeason,playRegularTiebreak,regularQualification} from './regular-qualification.js';
import {careerRoundRobin,playRoundRobinDay,startRoundRobin} from './round-robin.js';
import {closeRoundRobin,playRoundRobinTiebreak,roundRobinQualification} from './round-robin-qualification.js';
import {runAiTradeStep} from './ai-trades.js';
import {appendInboxMessage,processDailyClubEvents} from './inbox.js';
import {evaluateFinalSeriesMvp,evaluateRoundRobinMvp,evaluateSeasonAwards} from './awards.js';
import {evaluateBoardStage,isManagerUnemployed} from './board-expectations.js';
import {playerMlbPermissionUsage} from './mlb-permissions.js';
import {completeCareerRosters} from './automatic-rosters.js';
import {inheritDailyRosterForDate} from './daily-roster-sticky.js';
import {syncPitcherEnergyState} from './pitcher-energy.js';
import {notifySeasonEndExpiringContracts,offseasonStageForCareer,processMarch15ContractCutoff,readOffseasonState} from './offseason.js';
import {activeRookieDraftYear,startCareerRookieDraft} from './rookie-draft.js';
import {generateSocialPostsForEvent} from './social-feed.js';
import {confirmWeeklyRosterDelivery,mondayWeeklyRosterRequirement} from './weekly-roster-gate.js';

const fullDateFormatter = new Intl.DateTimeFormat('es-DO', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC'
});

const shortDayFormatter = new Intl.DateTimeFormat('es-DO', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC'
});

const monthTitleFormatter = new Intl.DateTimeFormat('es-DO', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC'
});

function isIsoDate(str){
  return typeof str === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(str) && Number.isFinite(Date.parse(str + 'T00:00:00Z'));
}

export function addCalendarDays(isoDate, deltaDays){
  const ms = Date.parse(isoDate + 'T00:00:00Z') + deltaDays * 86400000;
  return new Date(ms).toISOString().slice(0, 10);
}

export function formatFmFullDate(isoDate){
  if(!isIsoDate(isoDate)) return '';
  const text = fullDateFormatter.format(new Date(isoDate + 'T00:00:00Z'));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatFmShortDay(isoDate){
  if(!isIsoDate(isoDate)) return '';
  const text = shortDayFormatter.format(new Date(isoDate + 'T00:00:00Z')).replace(/\./g, '');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatFmMonthTitle(yearMonth){
  const date = new Date(`${yearMonth}-01T00:00:00Z`);
  const text = monthTitleFormatter.format(date);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function nextPendingRegularRound(career){
  const schedule = career?.universe?.rosterCalendar ?? [];
  const results = careerSeasonResults(career);
  for(const day of schedule){
    if(day.games.some(game => !results.has(careerMatchId({ ...game, date: day.date })))){
      return day;
    }
  }
  return null;
}

function seasonCompletedDates(career){
  const season = career?.universe?.seasonLabel;
  const dates = [];
  for(const g of career?.universe?.games ?? []){
    if(g.season === season && isIsoDate(g.date)) dates.push(g.date);
  }
  for(const g of career?.universe?.regularClosures?.[season]?.games ?? []){
    if(isIsoDate(g.date)) dates.push(g.date);
  }
  for(const g of career?.universe?.roundRobin?.[season]?.games ?? []){
    if(isIsoDate(g.date)) dates.push(g.date);
  }
  for(const g of career?.universe?.roundRobinClosures?.[season]?.games ?? []){
    if(isIsoDate(g.date)) dates.push(g.date);
  }
  for(const g of career?.universe?.finalSeries?.[season]?.games ?? []){
    if(isIsoDate(g.date)) dates.push(g.date);
  }
  dates.sort();
  return dates;
}

function minimumClockDate(career){
  const schedule = career?.universe?.rosterCalendar ?? [];
  if(!schedule.length) return '';
  const openingEve = addCalendarDays(schedule[0].date, -1);
  const playedDates = seasonCompletedDates(career);
  const lastPlayed = playedDates.at(-1) ?? null;
  if(!lastPlayed) return openingEve;
  const nextReg = nextPendingRegularRound(career);
  if(nextReg && nextReg.date === lastPlayed) return lastPlayed;
  return addCalendarDays(lastPlayed, 1);
}

export function resolveFmTarget(career){
  const schedule = career?.universe?.rosterCalendar ?? [];
  if(!schedule.length) return null;
  const season = career.universe.seasonLabel;
  const ownUid = career.manager.currentTeamUid;
  const floorDate = minimumClockDate(career);
  const stage = careerRoundRobin(career);
  const final = stage?.complete ? careerFinalSeries(career) : null;

  if(!stage){
    const qual = regularQualification(career);
    if(qual.status === 'incomplete'){
      const nextRound = nextPendingRegularRound(career);
      const ownGame = nextRound?.games.find(g => g.homeTeamUid === ownUid || g.awayTeamUid === ownUid) ?? null;
      return {
        kind: 'regular-round',
        phaseLabel: 'Serie Regular',
        targetDate: nextRound.date,
        round: nextRound,
        ownGame: ownGame ? { ...ownGame, date: nextRound.date, round: nextRound.round, week: nextRound.week } : null,
        involvesUser: !!ownGame
      };
    }
    if(qual.status === 'ready'){
      return {
        kind: 'regular-close-gate',
        phaseLabel: 'Cierre de Serie Regular',
        targetDate: floorDate,
        involvesUser: true
      };
    }
    const playedCount = career.universe.regularClosures?.[season]?.games?.length ?? 0;
    if(qual.status === 'review' || !qual.fixtures?.[playedCount]){
      return {
        kind: 'regular-review-gate',
        phaseLabel: 'Revisión de desempate',
        targetDate: floorDate,
        involvesUser: true
      };
    }
    const fixture = qual.fixtures[playedCount];
    return {
      kind: 'regular-tiebreak',
      phaseLabel: 'Desempate · Serie Regular',
      targetDate: fixture.date,
      fixture,
      ownGame: (fixture.homeTeamUid === ownUid || fixture.awayTeamUid === ownUid) ? fixture : null,
      involvesUser: fixture.homeTeamUid === ownUid || fixture.awayTeamUid === ownUid
    };
  }

  if(!final){
    if(!stage.started){
      return {
        kind: 'round-robin-start-gate',
        phaseLabel: 'Round Robin',
        targetDate: floorDate,
        involvesUser: true
      };
    }
    const reentry = reentryDraftView(career);
    if(!reentry.complete && !reentry.legacy){
      return {
        kind: 'reentry-draft-gate',
        phaseLabel: 'Draft de Reingreso',
        targetDate: floorDate,
        userInDraft: stage.teams.includes(ownUid),
        reentryStarted: reentry.started,
        userTurn: reentry.turn === ownUid,
        involvesUser: stage.teams.includes(ownUid)
      };
    }
    if(!stage.complete){
      const nextDay = stage.schedule[stage.results.size / 2];
      const ownGame = nextDay?.games.find(g => g.homeTeamUid === ownUid || g.awayTeamUid === ownUid) ?? null;
      return {
        kind: 'round-robin-day',
        phaseLabel: 'Round Robin',
        targetDate: nextDay.date,
        round: nextDay,
        ownGame: ownGame ? { ...ownGame, date: nextDay.date, round: nextDay.round, week: nextDay.week } : null,
        involvesUser: !!ownGame
      };
    }
    const rrQual = roundRobinQualification(career);
    if(!rrQual || rrQual.status === 'ready'){
      return {
        kind: 'round-robin-close-gate',
        phaseLabel: 'Cierre del Round Robin',
        targetDate: floorDate,
        involvesUser: true
      };
    }
    if(rrQual.status === 'tiebreak'){
      const fixture = rrQual.next;
      return {
        kind: 'round-robin-tiebreak',
        phaseLabel: 'Desempate · Round Robin',
        targetDate: fixture.date,
        fixture,
        ownGame: (fixture.homeTeamUid === ownUid || fixture.awayTeamUid === ownUid) ? fixture : null,
        involvesUser: fixture.homeTeamUid === ownUid || fixture.awayTeamUid === ownUid
      };
    }
  }

  if(final.champion){
    const off = readOffseasonState(career);
    return {
      kind: 'season-complete',
      phaseLabel: 'Temporada Muerta (Offseason)',
      targetDate: floorDate,
      championUid: final.champion,
      offseasonStage: offseasonStageForCareer(career, floorDate),
      march15Date: off.march15Date,
      draftDate: off.draftDate,
      nextYear: off.nextYear,
      involvesUser: true
    };
  }
  if(final.draftPending){
    const impDraft = finalImportDraftView(career);
    return {
      kind: 'final-import-draft-gate',
      phaseLabel: 'Draft de Importados',
      targetDate: floorDate,
      draftStarted: impDraft.started,
      userInDraft: final.finalists.includes(ownUid),
      userTurn: impDraft.turn === ownUid,
      involvesUser: final.finalists.includes(ownUid)
    };
  }
  if(!final.started){
    return {
      kind: 'final-series-start-gate',
      phaseLabel: 'Serie Final',
      targetDate: floorDate,
      involvesUser: true
    };
  }
  const fixture = final.next;
  return {
    kind: 'final-game',
    phaseLabel: 'Serie Final',
    targetDate: fixture.date,
    fixture,
    ownGame: (fixture.homeTeamUid === ownUid || fixture.awayTeamUid === ownUid) ? fixture : null,
    involvesUser: fixture.homeTeamUid === ownUid || fixture.awayTeamUid === ownUid
  };
}

export function resolveCurrentCareerDate(career){
  const schedule = career?.universe?.rosterCalendar ?? [];
  if(!schedule.length) return '';
  const target = resolveFmTarget(career);
  const floorDate = minimumClockDate(career);
  const saved = career.universe.fmClock;
  let date = (saved?.season === career.universe.seasonLabel && isIsoDate(saved?.date)) ? saved.date : floorDate;
  if(date < floorDate) date = floorDate;
  if(target && target.kind !== 'season-complete' && date > target.targetDate){
    date = target.targetDate;
  }
  return date;
}

export function withCareerClock(career, date){
  if(!isIsoDate(date)) return career;
  return {
    ...career,
    universe: {
      ...career.universe,
      fmClock: {
        season: career.universe.seasonLabel,
        date
      }
    }
  };
}

function allScheduledDatesMap(career){
  const map = new Map();
  const season = career?.universe?.seasonLabel;
  const regResults = careerSeasonResults(career);
  for(const day of career?.universe?.rosterCalendar ?? []){
    map.set(day.date, {
      stage: 'Serie regular',
      round: day.round,
      games: day.games.map(g => ({
        ...g,
        date: day.date,
        result: regResults.get(careerMatchId({ ...g, date: day.date })) ?? null
      }))
    });
  }
  const regQual = (() => { try { return regularQualification(career); } catch { return null; } })();
  if(regQual?.fixtures?.length){
    const extras = career?.universe?.regularClosures?.[season]?.games ?? [];
    regQual.fixtures.forEach((fix, idx) => {
      map.set(fix.date, {
        stage: 'Desempate Regular',
        round: idx + 1,
        games: [{ ...fix, result: extras[idx] ?? null }]
      });
    });
  }
  const rr = careerRoundRobin(career);
  if(rr){
    for(const day of rr.schedule){
      map.set(day.date, {
        stage: 'Round Robin',
        round: day.round,
        games: day.games.map(g => ({
          ...g,
          date: day.date,
          result: rr.results.get(careerMatchId({ ...g, date: day.date })) ?? null
        }))
      });
    }
    const rrQual = (() => { try { return roundRobinQualification(career); } catch { return null; } })();
    if(rrQual?.fixtures?.length){
      rrQual.fixtures.forEach((fix, idx) => {
        map.set(fix.date, {
          stage: 'Desempate RR',
          round: idx + 1,
          games: [{ ...fix, result: rrQual.games?.[idx] ?? null }]
        });
      });
    }
  }
  const final = rr?.complete ? careerFinalSeries(career) : null;
  if(final){
    final.fixtures.forEach((fix, idx) => {
      const canceled = final.champion && !final.games[idx];
      if(!canceled){
        map.set(fix.date, {
          stage: 'Serie Final',
          round: idx + 1,
          games: [{ ...fix, result: final.games[idx] ?? null }]
        });
      }
    });
  }
  return map;
}

export function describeCalendarDay(career, isoDate, scheduledMap = null){
  const map = scheduledMap ?? allScheduledDatesMap(career);
  const ownUid = career.manager.currentTeamUid;
  const holiday = dominicanWinterHoliday(isoDate);
  const scheduled = map.get(isoDate);

  if(scheduled){
    const ownGame = scheduled.games.find(g => g.homeTeamUid === ownUid || g.awayTeamUid === ownUid);
    if(ownGame){
      const isHome = ownGame.homeTeamUid === ownUid;
      const rivalUid = isHome ? ownGame.awayTeamUid : ownGame.homeTeamUid;
      const rival = career.teams[rivalUid];
      const score = ownGame.result?.match?.score;
      const winnerSide = ownGame.result?.match?.winner;
      const won = score ? ((isHome && winnerSide === 'home') || (!isHome && winnerSide === 'away')) : null;
      const myRuns = score ? (isHome ? score.home : score.away) : null;
      const oppRuns = score ? (isHome ? score.away : score.home) : null;
      return {
        date: isoDate,
        type: score ? (won ? 'win' : 'loss') : 'matchday',
        stage: scheduled.stage,
        round: scheduled.round,
        rivalUid,
        rivalShort: rival?.short ?? rivalUid,
        rivalName: rival?.name ?? rivalUid,
        isHome,
        holiday,
        label: score
          ? `${won ? 'G' : 'P'} ${myRuns}–${oppRuns} ${isHome ? 'vs' : '@'} ${rival?.short ?? ''}`
          : `${isHome ? 'vs' : '@'} ${rival?.short ?? ''}`,
        detail: `${scheduled.stage} · J${scheduled.round}`
      };
    }
    const finishedCount = scheduled.games.filter(g => g.result).length;
    return {
      date: isoDate,
      type: finishedCount === scheduled.games.length ? 'league-done' : 'league-day',
      stage: scheduled.stage,
      round: scheduled.round,
      holiday,
      label: finishedCount === scheduled.games.length ? `Liga (${finishedCount}/${scheduled.games.length})` : 'Jornada LIDOM',
      detail: `${scheduled.stage} · J${scheduled.round}`
    };
  }

  return {
    date: isoDate,
    type: 'offday',
    holiday,
    label: holiday ? holiday : 'Día libre',
    detail: 'Entrenamiento / Despachos'
  };
}

export function buildFmBarState(career){
  if(!career?.universe?.rosterCalendar?.length) return null;
  const currentDate = resolveCurrentCareerDate(career);
  const target = resolveFmTarget(career);
  const map = allScheduledDatesMap(career);
  const todayInfo = describeCalendarDay(career, currentDate, map);
  const onTargetDate = !!target && currentDate === target.targetDate;

  const strip = [];
  for(let offset = -1; offset <= 5; offset++){
    const d = addCalendarDays(currentDate, offset);
    strip.push({
      ...describeCalendarDay(career, d, map),
      shortLabel: formatFmShortDay(d),
      isToday: offset === 0,
      isPast: offset < 0
    });
  }

  let statusTitle = todayInfo.detail;
  let primaryAction = null;
  let secondaryAction = null;

  if(!onTargetDate && target && target.kind !== 'season-complete' && currentDate < target.targetDate){
    statusTitle = todayInfo.holiday
      ? `${todayInfo.holiday} · Día de preparación y oficina`
      : 'Día sin partidos · Entrenamientos, prensa y mercado';
    primaryAction = { act: 'fm-continue', label: 'Continuar ▶' };
    if(addCalendarDays(currentDate, 1) < target.targetDate){
      secondaryAction = { act: 'fm-skip-to-event', label: `Ir al ${formatFmShortDay(target.targetDate)} ⏭` };
    }
  }else if(target){
    switch(target.kind){
      case 'regular-round':
      case 'round-robin-day':
      case 'regular-tiebreak':
      case 'round-robin-tiebreak':
      case 'final-game': {
        if(target.involvesUser){
          const rivalUid = target.ownGame.homeTeamUid === career.manager.currentTeamUid
            ? target.ownGame.awayTeamUid
            : target.ownGame.homeTeamUid;
          const venue = target.ownGame.homeTeamUid === career.manager.currentTeamUid ? 'en casa vs.' : 'de visita ante';
          statusTitle = `Día de partido · ${target.phaseLabel} (${venue} ${career.teams[rivalUid]?.name ?? rivalUid})`;
          primaryAction = { act: 'fm-play-live', label: 'Jugar partido ▶' };
          secondaryAction = { act: 'fm-sim-today', label: 'Simular día ▶▶' };
        }else{
          statusTitle = `${target.phaseLabel} · Jornada de la liga (tu club descansa / fuera de cruce)`;
          primaryAction = { act: 'fm-sim-today', label: 'Continuar · Simular jornada ▶' };
        }
        break;
      }
      case 'regular-close-gate':
        statusTitle = 'Serie Regular completada · Oficializar tabla y clasificados';
        primaryAction = { act: 'fm-step-gate', label: 'Cerrar Serie Regular ▶' };
        break;
      case 'round-robin-start-gate':
        statusTitle = 'Cuatro clasificados listos · Generar calendario del Round Robin';
        primaryAction = { act: 'fm-step-gate', label: 'Preparar Round Robin ▶' };
        break;
      case 'reentry-draft-gate':
        statusTitle = target.userInDraft
          ? 'Draft de Reingreso obligatorio antes del Juego 1 del Round Robin'
          : 'Draft de Reingreso entre los cuatro clasificados';
        primaryAction = {
          act: 'fm-step-gate',
          label: target.userInDraft ? 'Entrar al Draft de Reingreso ▶' : 'Resolver Draft de Reingreso (IA) ▶'
        };
        break;
      case 'round-robin-close-gate':
        statusTitle = 'Round Robin concluido · Oficializar finalistas';
        primaryAction = { act: 'fm-step-gate', label: 'Cerrar Round Robin ▶' };
        break;
      case 'final-import-draft-gate':
        statusTitle = target.userInDraft
          ? 'Draft de Importados previo a la Serie Final'
          : 'Draft de Importados entre los dos finalistas';
        primaryAction = {
          act: 'fm-step-gate',
          label: target.userInDraft ? 'Entrar al Draft de Importados ▶' : 'Resolver Draft de Importados (IA) ▶'
        };
        break;
      case 'final-series-start-gate':
        statusTitle = 'Finalistas reforzados · Generar calendario de la Serie Final';
        primaryAction = { act: 'fm-step-gate', label: 'Preparar Serie Final ▶' };
        break;
      case 'season-complete': {
        const off = readOffseasonState(career);
        const stage = offseasonStageForCareer(career, currentDate);
        const champName = career.teams[target.championUid]?.name ?? '';
        if(isManagerUnemployed(career)){
          statusTitle = `Desempleado · Campeón ${champName} · Revisa Ofertas de Trabajo`;
          primaryAction = { act: 'fm-open-job-offers', label: 'Ver Ofertas de Trabajo ▶' };
          if(stage === 'pre-cutoff') secondaryAction = { act: 'fm-offseason-jump-march15', label: 'Ir al 15 de Marzo ⏭' };
          else if(stage === 'march-15-cutoff') secondaryAction = { act: 'fm-march-15-cutoff', label: 'Corte 15 de Marzo ▶' };
          else if(stage === 'pre-draft') secondaryAction = { act: 'fm-offseason-jump-draft', label: 'Ir al Draft (15 Sep) ⏭' };
          else if(stage === 'rookie-draft') secondaryAction = { act: 'fm-open-rookie-draft', label: 'Ver Draft de Novatos ▶' };
        }else if(stage === 'pre-cutoff'){
          statusTitle = `Offseason · Campeón ${champName} · Próximo hito: 15 de Marzo`;
          primaryAction = { act: 'fm-continue', label: 'Continuar ▶' };
          secondaryAction = { act: 'fm-offseason-jump-march15', label: 'Ir al 15 de Marzo ⏭' };
        }else if(stage === 'march-15-cutoff'){
          statusTitle = `15 de Marzo (${off.nextYear}) · Corte contractual anual (-1 año)`;
          primaryAction = { act: 'fm-march-15-cutoff', label: 'Ejecutar Corte 15 de Marzo ▶' };
        }else if(stage === 'pre-draft'){
          statusTitle = `Offseason · Agencia Libre abierta · Próximo: Draft de Novatos (15 Sep)`;
          primaryAction = { act: 'fm-continue', label: 'Continuar ▶' };
          secondaryAction = { act: 'fm-offseason-jump-draft', label: 'Ir al Draft (15 Sep) ⏭' };
        }else if(stage === 'rookie-draft'){
          statusTitle = `Draft de Novatos ${off.draftYear} · Camada dominicana disponible`;
          primaryAction = { act: 'fm-open-rookie-draft', label: 'Abrir Draft de Novatos ▶' };
        }else{
          statusTitle = `Pretemporada lista · Campeón anterior: ${champName}`;
          primaryAction = { act: 'advance-calendar-season', label: 'Iniciar siguiente temporada ▶' };
        }
        break;
      }
    }
  }

  const rawMondayGate = mondayWeeklyRosterRequirement(career, currentDate);
  const gateBypassMonday = !!target && (INTERACTIVE_GATE_KINDS.has(target.kind) || target.kind === 'season-complete' || target.kind === 'regular-review-gate');
  const mondayGate = gateBypassMonday ? { ...rawMondayGate, blocked: false } : rawMondayGate;
  if(mondayGate.blocked){
    statusTitle = `Lunes de inscripción · Entrega el Roster Semanal (${mondayGate.phaseLabel}) para desbloquear el calendario`;
  }

  return {
    currentDate,
    formattedDate: formatFmFullDate(currentDate),
    phaseLabel: target?.phaseLabel ?? 'Temporada',
    statusTitle,
    todayInfo,
    target,
    onTargetDate,
    mondayGate,
    strip,
    primaryAction,
    secondaryAction
  };
}

export function buildFmMonthGrid(career, yearMonth = ''){
  if(!career?.universe?.rosterCalendar?.length) return null;
  const currentDate = resolveCurrentCareerDate(career);
  const map = allScheduledDatesMap(career);
  const allDates = [...new Set([
    ...career.universe.rosterCalendar.map(d => d.date),
    ...map.keys(),
    currentDate
  ])].sort();
  const months = [...new Set(allDates.map(d => d.slice(0, 7)))].sort();
  const activeMonth = months.includes(yearMonth) ? yearMonth : currentDate.slice(0, 7);
  const [yearStr, monthStr] = activeMonth.split('-');
  const year = Number(yearStr);
  const monthIdx = Number(monthStr) - 1;

  const firstDay = new Date(Date.UTC(year, monthIdx, 1));
  const daysInMonth = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
  const leadingBlanks = (firstDay.getUTCDay() + 6) % 7; // Lunes = 0 ... Domingo = 6

  const cells = [];
  for(let b = 0; b < leadingBlanks; b++) cells.push(null);
  for(let dayNum = 1; dayNum <= daysInMonth; dayNum++){
    const iso = `${activeMonth}-${String(dayNum).padStart(2, '0')}`;
    const info = describeCalendarDay(career, iso, map);
    cells.push({
      ...info,
      dayNum,
      isToday: iso === currentDate,
      isPast: iso < currentDate
    });
  }

  return {
    months: months.map(m => ({ id: m, label: formatFmMonthTitle(m) })),
    activeMonth,
    activeMonthLabel: formatFmMonthTitle(activeMonth),
    currentDate,
    cells
  };
}

export function completeRegularDayWithResult(career, date, reviewByUid, liveResult = null){
  const prevCount = career?.universe?.games?.length ?? 0;
  let next = career;
  if(liveResult){
    next = recordCareerGame(next, liveResult);
  }
  const results = careerSeasonResults(next);
  const round = next.universe.rosterCalendar.find(d => d.date === date);
  if(round && round.games.some(g => !results.has(careerMatchId({ ...g, date })))){
    next = playCareerRound(next, date, reviewByUid);
  }
  const completedGames = (next.universe?.games ?? []).slice(prevCount);
  const aiStep = runAiTradeStep(next, { date });
  next = aiStep.career;
  const nextDate = addCalendarDays(date, 1);
  next = withCareerClock(next, nextDate);
  next = inheritDailyRosterForDate(next, nextDate, { reviewByUid }).career;
  next = syncPitcherEnergyState(next, nextDate);
  const eventsStep = processDailyClubEvents(next, nextDate, { completedGames, reviewByUid });
  next = eventsStep.career;
  return { career: next, aiTrades: aiStep.executed, inboxAdded: eventsStep.addedCount };
}

export async function completeRegularDayWithResultAsync(career, date, reviewByUid, liveResult = null){
  const prevCount = career?.universe?.games?.length ?? 0;
  let next = career;
  if(liveResult){
    next = recordCareerGame(next, liveResult);
  }
  const results = careerSeasonResults(next);
  const round = next.universe.rosterCalendar.find(d => d.date === date);
  if(round && round.games.some(g => !results.has(careerMatchId({ ...g, date })))){
    next = await playCareerRoundAsync(next, date, reviewByUid);
  }
  const completedGames = (next.universe?.games ?? []).slice(prevCount);
  const aiStep = runAiTradeStep(next, { date });
  next = aiStep.career;
  const nextDate = addCalendarDays(date, 1);
  next = withCareerClock(next, nextDate);
  next = inheritDailyRosterForDate(next, nextDate, { reviewByUid }).career;
  next = syncPitcherEnergyState(next, nextDate);
  await new Promise(resolve => setTimeout(resolve, 0));
  const eventsStep = processDailyClubEvents(next, nextDate, { completedGames, reviewByUid });
  next = eventsStep.career;
  return { career: next, aiTrades: aiStep.executed, inboxAdded: eventsStep.addedCount };
}

export function advanceFmDay(career, { skipToEvent = false } = {}){
  const currentDate = resolveCurrentCareerDate(career);
  const target = resolveFmTarget(career);
  if(!target) return { career, message: 'Calendario al día.' };
  if(INTERACTIVE_GATE_KINDS.has(target.kind) && currentDate >= target.targetDate){
    return stepFmGate(career);
  }
  const mondayGate = mondayWeeklyRosterRequirement(career, currentDate);
  if(mondayGate.blocked){
    return {
      career,
      blocked: true,
      reason: 'MONDAY_WEEKLY_ROSTER_REQUIRED',
      firstRoundDate: mondayGate.firstRoundDate,
      message: `Hoy es lunes: debes confirmar y entregar tu Roster Semanal (${mondayGate.phaseLabel}) antes de avanzar al martes.`
    };
  }
  if(target.kind === 'season-complete'){
    const nextDate = addCalendarDays(currentDate, 1);
    let next = withCareerClock(career, nextDate);
    next = processDailyClubEvents(next, nextDate).career;
    const off = readOffseasonState(next);
    let extraMsg = '';
    if(!off.march15Processed && nextDate >= off.march15Date){
      const cutoff = processMarch15ContractCutoff(next, off.march15Date);
      next = cutoff.career;
      extraMsg = ` · Corte del 15 de marzo ejecutado (${cutoff.releasedUids.length} a Agencia Libre).`;
    }else if(off.march15Processed && !off.draftStarted && nextDate >= off.draftDate){
      next = startCareerRookieDraft(next, off.draftYear);
      extraMsg = ` · ¡Camada dominicana generada para el Draft de Novatos ${off.draftYear}!`;
    }
    return { career: next, message: `Avanzaste al ${formatFmFullDate(nextDate)}.${extraMsg}` };
  }
  if(currentDate >= target.targetDate){
    return { career: withCareerClock(career, target.targetDate), message: 'Tienes un evento o jornada activa hoy.' };
  }

  let next = career;
  let cursor = currentDate;
  const trades = [];
  const limitDate = skipToEvent ? target.targetDate : addCalendarDays(currentDate, 1);

  while(cursor < limitDate){
    cursor = addCalendarDays(cursor, 1);
    next = withCareerClock(next, cursor);
    next = inheritDailyRosterForDate(next, cursor).career;
    next = processDailyClubEvents(next, cursor).career;
  }

  // En días de oficina previos a partidos, la IA puede activar conversaciones si ya hay juegos disputados
  const aiStep = runAiTradeStep(next, { date: cursor });
  next = syncPitcherEnergyState(aiStep.career, cursor);
  trades.push(...aiStep.executed);

  const tradeSuffix = trades.length ? ` · Prensa LIDOM: ${trades[0].headline}` : '';
  return {
    career: next,
    aiTrades: trades,
    message: `Calendario avanzado a ${formatFmFullDate(cursor)}.${tradeSuffix}`
  };
}

export function simulateFmToday(career, reviewByUid){
  const currentDate = resolveCurrentCareerDate(career);
  const target = resolveFmTarget(career);
  if(!target) throw Error('No hay jornada pendiente en el calendario.');
  if(INTERACTIVE_GATE_KINDS.has(target.kind) && currentDate >= target.targetDate){
    return stepFmGate(career, reviewByUid);
  }
  const mondayGate = mondayWeeklyRosterRequirement(career, currentDate);
  if(mondayGate.blocked){
    return {
      career,
      blocked: true,
      reason: 'MONDAY_WEEKLY_ROSTER_REQUIRED',
      firstRoundDate: mondayGate.firstRoundDate,
      message: `Hoy es lunes: debes confirmar y entregar tu Roster Semanal (${mondayGate.phaseLabel}) antes de simular o avanzar.`
    };
  }
  if(currentDate < target.targetDate){
    return advanceFmDay(career);
  }

  if(target.kind === 'regular-round'){
    const { career: next, aiTrades } = completeRegularDayWithResult(career, target.targetDate, reviewByUid);
    const tradeMsg = aiTrades.length ? ` · Cambio IA: ${aiTrades[0].headline}` : '';
    return {
      career: next,
      message: `Jornada ${target.round.round} completada (${formatFmShortDay(target.targetDate)}). Reloj en ${formatFmShortDay(resolveCurrentCareerDate(next))}.${tradeMsg}`
    };
  }
  const season = career.universe.seasonLabel;
  if(target.kind === 'regular-tiebreak'){
    const prevLen = career.universe.regularClosures?.[season]?.games?.length ?? 0;
    const played = playRegularTiebreak(career, reviewByUid);
    const completedGames = (played.universe.regularClosures?.[season]?.games ?? []).slice(prevLen);
    const nextDate = addCalendarDays(target.targetDate, 1);
    let next = processDailyClubEvents(syncPitcherEnergyState(withCareerClock(played, nextDate), nextDate), nextDate, { completedGames, reviewByUid }).career;
    if(regularQualification(next).status === 'qualified'){
      const boardRes = evaluateBoardStage(next, 'regular', nextDate);
      next = appendInboxMessage(boardRes.career, boardRes.inboxMessage);
    }
    return { career: next, message: 'Juego de desempate de serie regular completado.' };
  }
  if(target.kind === 'round-robin-day'){
    const prevLen = career.universe.roundRobin?.[season]?.games?.length ?? 0;
    const played = playRoundRobinDay(career, target.targetDate, reviewByUid);
    const completedGames = (played.universe.roundRobin?.[season]?.games ?? []).slice(prevLen);
    const nextDate = addCalendarDays(target.targetDate, 1);
    const next = processDailyClubEvents(syncPitcherEnergyState(withCareerClock(played, nextDate), nextDate), nextDate, { completedGames, reviewByUid }).career;
    return { career: next, message: `Jornada ${target.round.round} del Round Robin completada.` };
  }
  if(target.kind === 'round-robin-tiebreak'){
    const prevLen = career.universe.roundRobinClosures?.[season]?.games?.length ?? 0;
    const played = playRoundRobinTiebreak(career, reviewByUid);
    const completedGames = (played.universe.roundRobinClosures?.[season]?.games ?? []).slice(prevLen);
    const nextDate = addCalendarDays(target.targetDate, 1);
    let next = processDailyClubEvents(syncPitcherEnergyState(withCareerClock(played, nextDate), nextDate), nextDate, { completedGames, reviewByUid }).career;
    if(roundRobinQualification(next).status === 'qualified'){
      const boardRes = evaluateBoardStage(next, 'roundRobin', nextDate);
      next = appendInboxMessage(boardRes.career, boardRes.inboxMessage);
    }
    return { career: next, message: 'Desempate del Round Robin completado.' };
  }
  if(target.kind === 'final-game'){
    const prevLen = career.universe.finalSeries?.[season]?.games?.length ?? 0;
    const played = playFinalGame(career, target.fixture.gameId, reviewByUid);
    const completedGames = (played.universe.finalSeries?.[season]?.games ?? []).slice(prevLen);
    const nextDate = addCalendarDays(target.targetDate, 1);
    let next = processDailyClubEvents(syncPitcherEnergyState(withCareerClock(played, nextDate), nextDate), nextDate, { completedGames, reviewByUid }).career;
    const series = careerFinalSeries(next);
    if(series?.champion){
      const finalMvpRes = evaluateFinalSeriesMvp(next, nextDate);
      next = appendInboxMessage(finalMvpRes.career, finalMvpRes.inboxMessage);
      const boardRes = evaluateBoardStage(next, 'final', nextDate);
      next = appendInboxMessage(boardRes.career, boardRes.inboxMessage);
      next = notifySeasonEndExpiringContracts(next, nextDate).career;
      const runnerUpUid = series.finalists.find(u => u !== series.champion) ?? '';
      next = generateSocialPostsForEvent(next, {
        type: 'champion',
        date: nextDate,
        champion: { teamUid: series.champion, runnerUpUid, mvp: finalMvpRes.mvp }
      });
    }
    return {
      career: next,
      message: series?.champion
        ? `¡${next.teams[series.champion]?.name} se corona Campeón Nacional LIDOM!`
        : `Juego ${target.fixture.round} de la Serie Final completado.`
    };
  }
  return stepFmGate(career, reviewByUid);
}

export function stepFmGate(career, reviewByUid){
  const target = resolveFmTarget(career);
  if(!target) return { career, message: 'Sin trámites pendientes.' };

  if(target.kind === 'regular-close-gate'){
    const closed = closeRegularSeason(career);
    const currentDate = resolveCurrentCareerDate(closed);
    const awardsRes = evaluateSeasonAwards(closed, currentDate);
    let next = appendInboxMessage(awardsRes.career, awardsRes.inboxMessage);
    const boardRes = evaluateBoardStage(next, 'regular', currentDate);
    next = appendInboxMessage(boardRes.career, boardRes.inboxMessage);
    next = withCareerClock(next, currentDate);
    return {
      career: next,
      navigateTo: 'calendar',
      focusId: 'regular-qualification-title',
      message: boardRes.fired
        ? 'Serie Regular cerrada. La directiva emitió una resolución en tu Bandeja de entrada.'
        : 'Serie Regular cerrada oficialmente. Premios de la temporada publicados.'
    };
  }
  if(target.kind === 'round-robin-start-gate'){
    const started = startRoundRobin(career);
    const next = withCareerClock(started, resolveCurrentCareerDate(started));
    return { career: next, navigateTo: 'calendar', focusId: 'round-robin-title', message: 'Calendario oficial del Round Robin generado.' };
  }
  if(target.kind === 'reentry-draft-gate'){
    let next = career;
    if(!target.reentryStarted) next = startReentryDraft(next, reviewByUid);
    const view = reentryDraftView(next);
    if(!view.complete && view.turn !== career.manager.currentTeamUid){
      next = simulateReentryTurns(next);
    }
    next = withCareerClock(next, resolveCurrentCareerDate(next));
    const afterView = reentryDraftView(next);
    return {
      career: next,
      navigateTo: 'calendar',
      focusId: 'reentry-title',
      message: afterView.complete
        ? 'Draft de Reingreso completado. Ya puedes iniciar la acción del Round Robin.'
        : 'Es el turno de tu franquicia en el Draft de Reingreso.'
    };
  }
  if(target.kind === 'round-robin-close-gate'){
    const closed = closeRoundRobin(career);
    const currentDate = resolveCurrentCareerDate(closed);
    const rrMvpRes = evaluateRoundRobinMvp(closed, currentDate);
    let next = appendInboxMessage(rrMvpRes.career, rrMvpRes.inboxMessage);
    const boardRes = evaluateBoardStage(next, 'roundRobin', currentDate);
    next = withCareerClock(appendInboxMessage(boardRes.career, boardRes.inboxMessage), currentDate);
    return { career: next, navigateTo: 'calendar', focusId: 'round-robin-qualification-title', message: 'Cierre del Round Robin confirmado.' };
  }
  if(target.kind === 'final-import-draft-gate'){
    let next = career;
    if(!target.draftStarted) next = startFinalImportDraft(next, reviewByUid);
    const view = finalImportDraftView(next);
    if(!view.complete && view.turn !== career.manager.currentTeamUid){
      next = simulateFinalImportTurns(next);
    }
    next = withCareerClock(next, resolveCurrentCareerDate(next));
    const afterView = finalImportDraftView(next);
    return {
      career: next,
      navigateTo: 'calendar',
      focusId: 'final-import-draft-title',
      message: afterView.complete
        ? 'Draft de Importados completado.'
        : 'Es el turno de tu franquicia en el Draft de Importados.'
    };
  }
  if(target.kind === 'final-series-start-gate'){
    const started = startFinalSeries(career);
    const next = withCareerClock(started, resolveCurrentCareerDate(started));
    return { career: next, navigateTo: 'calendar', focusId: 'final-series-title', message: 'Calendario de la Serie Final listo.' };
  }
  return { career, message: 'Avance completado.' };
}

const INTERACTIVE_GATE_KINDS = new Set([
  'regular-close-gate',
  'round-robin-start-gate',
  'reentry-draft-gate',
  'round-robin-close-gate',
  'final-import-draft-gate',
  'final-series-start-gate'
]);

function isUserInteractiveGate(career, target){
  const ownUid = career?.manager?.currentTeamUid;
  switch(target?.kind){
    case 'regular-close-gate':
    case 'regular-review-gate':
      return true;
    case 'round-robin-start-gate':
      return regularQualification(career)?.qualified?.includes(ownUid) ?? true;
    case 'reentry-draft-gate':
    case 'final-import-draft-gate':
      return Boolean(target.userInDraft);
    case 'round-robin-close-gate':
      return careerRoundRobin(career)?.teams?.includes(ownUid) ?? true;
    case 'final-series-start-gate':
      return careerFinalSeries(career)?.finalists?.includes(ownUid) ?? true;
    default:
      return true;
  }
}

function stepChronologicalDay(career, reviewByUid, { autoDeliverMondayRosters = false } = {}){
  let next = career;
  const cursor = resolveCurrentCareerDate(next);
  const target = resolveFmTarget(next);
  if(target && INTERACTIVE_GATE_KINDS.has(target.kind) && cursor >= target.targetDate){
    if(!isUserInteractiveGate(next, target)){
      const gateRes = stepFmGate(next, reviewByUid);
      return {
        career: gateRes.career,
        done: false,
        playedRound: false,
        gateResolved: target.kind,
        nextDate: resolveCurrentCareerDate(gateRes.career)
      };
    }
    return {
      career: next,
      done: true,
      stopReason: 'gate',
      gateKind: target.kind,
      message: `Detenido en ${target.phaseLabel}: completa el trámite pendiente en el calendario para continuar.`
    };
  }
  if(target?.kind === 'regular-review-gate'){
    return {
      career: next,
      done: true,
      stopReason: 'gate',
      gateKind: target.kind,
      message: 'Empate múltiple pendiente de revisión en el calendario.'
    };
  }

  const mondayGate = mondayWeeklyRosterRequirement(next, cursor);
  if(mondayGate.blocked){
    if(autoDeliverMondayRosters){
      try{
        const targetWeekDate = mondayGate.firstRoundDate ?? cursor;
        next = inheritDailyRosterForDate(next, targetWeekDate, { reviewByUid }).career;
        next = confirmWeeklyRosterDelivery(next, targetWeekDate);
      }catch(err){
        return {
          career: next,
          done: true,
          blocked: true,
          reason: 'MONDAY_WEEKLY_ROSTER_REQUIRED',
          firstRoundDate: mondayGate.firstRoundDate,
          message: err?.message ?? `Hoy es lunes: debes entregar tu Roster Semanal (${mondayGate.phaseLabel}).`
        };
      }
    }else{
      return {
        career: next,
        done: true,
        blocked: true,
        reason: 'MONDAY_WEEKLY_ROSTER_REQUIRED',
        firstRoundDate: mondayGate.firstRoundDate,
        message: `Hoy es lunes: debes confirmar y entregar tu Roster Semanal (${mondayGate.phaseLabel}) antes de avanzar.`
      };
    }
  }

  if(!target || target.kind === 'season-complete' || cursor < target.targetDate){
    const nextDate = addCalendarDays(cursor, 1);
    const inheritedStep = inheritDailyRosterForDate(withCareerClock(next, nextDate), nextDate, { reviewByUid }).career;
    const syncedStep = syncPitcherEnergyState(inheritedStep, nextDate);
    const ev = processDailyClubEvents(syncedStep, nextDate, { reviewByUid });
    let updated = ev.career;
    if(target?.kind === 'season-complete'){
      const off = readOffseasonState(updated);
      if(!off.march15Processed && nextDate >= off.march15Date){
        updated = processMarch15ContractCutoff(updated, off.march15Date).career;
      }else if(off.march15Processed && !off.draftStarted && nextDate >= off.draftDate){
        updated = startCareerRookieDraft(updated, off.draftYear);
        return {
          career: updated,
          done: true,
          stopReason: 'gate',
          gateKind: 'rookie-draft',
          message: `¡Llegó el ${formatFmFullDate(nextDate)}! Draft de Novatos ${off.draftYear} disponible.`
        };
      }
    }
    const aiStep = runAiTradeStep(updated, { date: nextDate });
    return {
      career: aiStep.career,
      done: false,
      playedRound: false,
      nextDate
    };
  }

  const sim = simulateFmToday(next, reviewByUid);
  if(sim.blocked){
    return {
      career: sim.career,
      done: true,
      blocked: true,
      reason: sim.reason,
      firstRoundDate: sim.firstRoundDate,
      message: sim.message
    };
  }
  const isFired = Boolean(sim.career?.universe?.board?.fired && !sim.career?.universe?.board?.careerEnded);
  return {
    career: sim.career,
    done: isFired,
    stopReason: isFired ? 'fired' : null,
    playedRound: true,
    nextDate: resolveCurrentCareerDate(sim.career)
  };
}

function delegationStopCheck(prevCareer, nextCareer, { stopOnInjury = false, stopOnMlbShutdown = false, stopOnTradeOffer = false } = {}){
  const teamUid = nextCareer?.manager?.currentTeamUid;
  const prevTeam = prevCareer?.teams?.[teamUid];
  const nextTeam = nextCareer?.teams?.[teamUid];
  if(!teamUid || !nextTeam) return null;
  const nextDate = resolveCurrentCareerDate(nextCareer);
  const prevDate = resolveCurrentCareerDate(prevCareer);

  if(stopOnInjury){
    const prevOut = new Set((prevTeam?.autoMedicalEvents ?? []).filter(e => e.severity !== 'questionable' && e.startDate <= prevDate && prevDate < e.returnDate).map(e => `${e.playerUid}:${e.startDate}`));
    const newInjury = (nextTeam.autoMedicalEvents ?? []).find(e => e.severity !== 'questionable' && e.startDate <= nextDate && nextDate < e.returnDate && !prevOut.has(`${e.playerUid}:${e.startDate}`));
    if(newInjury){
      const name = nextCareer.players?.[newInjury.playerUid]?.name ?? 'Un jugador';
      return { stopReason: 'delegation-injury', message: `Simulación pausada por lesión en el club: ${name} (${newInjury.title}).` };
    }
  }
  if(stopOnMlbShutdown){
    for(const uid of nextTeam.candidatePlayerUids ?? []){
      const nowPerm = playerMlbPermissionUsage(nextCareer, uid, nextDate);
      if(!nowPerm?.shutdown) continue;
      const prevPerm = playerMlbPermissionUsage(prevCareer, uid, prevDate);
      if(!prevPerm?.shutdown){
        const name = nextCareer.players?.[uid]?.name ?? 'Un jugador';
        return { stopReason: 'delegation-mlb-shutdown', message: `Simulación pausada por parada MLB: ${name} (${nowPerm.summaryLabel}).` };
      }
    }
  }
  if(stopOnTradeOffer){
    const prevNegIds = new Set((prevCareer?.universe?.tradeNegotiations ?? []).map(n => `${n.id}:${n.status}`));
    const newOffer = (nextCareer?.universe?.tradeNegotiations ?? []).find(n =>
      (n.status === 'pending' || n.status === 'countered') && !prevNegIds.has(`${n.id}:${n.status}`)
    );
    if(newOffer){
      return { stopReason: 'delegation-trade-offer', message: 'Simulación pausada: tienes una nueva propuesta o contraoferta de cambio.' };
    }
  }
  return null;
}

export function simulateFmUntilDate(career, targetDate, reviewByUid, { autoDeliverMondayRosters = false, stopOnInjury = false, stopOnMlbShutdown = false, stopOnTradeOffer = false, maxSteps = 160 } = {}){
  if(!isIsoDate(targetDate)){
    throw Error('Selecciona una fecha válida (AAAA-MM-DD) para simular.');
  }
  const startDate = resolveCurrentCareerDate(career);
  if(targetDate <= startDate){
    return {
      career,
      simulatedDays: 0,
      simulatedRounds: 0,
      stopReason: 'already-at-date',
      message: `El reloj ya está en ${formatFmFullDate(startDate)}. Elige una fecha posterior.`
    };
  }

  let next = career;
  let simulatedDays = 0;
  let simulatedRounds = 0;

  for(let step = 0; step < maxSteps; step += 1){
    const cursor = resolveCurrentCareerDate(next);
    if(cursor >= targetDate){
      return {
        career: next,
        simulatedDays,
        simulatedRounds,
        stopReason: 'target-reached',
        message: `Simulación completada hasta ${formatFmFullDate(cursor)} (${simulatedDays} días, ${simulatedRounds} jornadas).`
      };
    }
    const prev = next;
    let res;
    try{
      res = stepChronologicalDay(next, reviewByUid, { autoDeliverMondayRosters });
    }catch(error){
      return {
        career: next,
        simulatedDays,
        simulatedRounds,
        blocked: true,
        stopReason: 'error',
        message: error?.message ?? 'La simulación se detuvo por un aviso pendiente.'
      };
    }
    next = res.career;
    if(res.done){
      return {
        career: next,
        simulatedDays,
        simulatedRounds,
        blocked: Boolean(res.blocked),
        reason: res.reason ?? null,
        firstRoundDate: res.firstRoundDate ?? null,
        stopReason: res.stopReason ?? (res.blocked ? 'monday-roster' : 'stopped'),
        gateKind: res.gateKind ?? null,
        message: res.message
      };
    }
    if(!res.gateResolved) simulatedDays += 1;
    if(res.playedRound) simulatedRounds += 1;
    const delStop = delegationStopCheck(prev, next, { stopOnInjury, stopOnMlbShutdown, stopOnTradeOffer });
    if(delStop){
      return {
        career: next,
        simulatedDays,
        simulatedRounds,
        blocked: true,
        stopReason: delStop.stopReason,
        message: delStop.message
      };
    }
  }

  const finalDate = resolveCurrentCareerDate(next);
  return {
    career: next,
    simulatedDays,
    simulatedRounds,
    stopReason: 'max-steps',
    message: `Avance detenido en ${formatFmFullDate(finalDate)} tras ${simulatedDays} días simulados.`
  };
}

export async function simulateFmUntilDateAsync(career, targetDate, reviewByUid, { autoDeliverMondayRosters = false, stopOnInjury = false, stopOnMlbShutdown = false, stopOnTradeOffer = false, maxSteps = 160, onProgress = null } = {}){
  if(!isIsoDate(targetDate)){
    throw Error('Selecciona una fecha válida (AAAA-MM-DD) para simular.');
  }
  const startDate = resolveCurrentCareerDate(career);
  if(targetDate <= startDate){
    return {
      career,
      simulatedDays: 0,
      simulatedRounds: 0,
      stopReason: 'already-at-date',
      message: `El reloj ya está en ${formatFmFullDate(startDate)}. Elige una fecha posterior.`
    };
  }

  let next = career;
  let simulatedDays = 0;
  let simulatedRounds = 0;

  for(let step = 0; step < maxSteps; step += 1){
    const cursor = resolveCurrentCareerDate(next);
    if(cursor >= targetDate){
      return {
        career: next,
        simulatedDays,
        simulatedRounds,
        stopReason: 'target-reached',
        message: `Simulación completada hasta ${formatFmFullDate(cursor)} (${simulatedDays} días, ${simulatedRounds} jornadas).`
      };
    }
    if(onProgress){
      await onProgress({ cursor, targetDate, simulatedDays, simulatedRounds });
    }
    const prev = next;
    let res;
    try{
      res = stepChronologicalDay(next, reviewByUid, { autoDeliverMondayRosters });
    }catch(error){
      return {
        career: next,
        simulatedDays,
        simulatedRounds,
        blocked: true,
        stopReason: 'error',
        message: error?.message ?? 'La simulación se detuvo por un aviso pendiente.'
      };
    }
    next = res.career;
    if(res.done){
      return {
        career: next,
        simulatedDays,
        simulatedRounds,
        blocked: Boolean(res.blocked),
        reason: res.reason ?? null,
        firstRoundDate: res.firstRoundDate ?? null,
        stopReason: res.stopReason ?? (res.blocked ? 'monday-roster' : 'stopped'),
        gateKind: res.gateKind ?? null,
        message: res.message
      };
    }
    if(!res.gateResolved && !res.playedRound && resolveCurrentCareerDate(next) === cursor){
      return {
        career: next,
        simulatedDays,
        simulatedRounds,
        blocked: true,
        stopReason: 'stalled',
        message: `Avance detenido en ${formatFmFullDate(cursor)}: no fue posible avanzar al día siguiente.`
      };
    }
    if(!res.gateResolved) simulatedDays += 1;
    if(res.playedRound) simulatedRounds += 1;
    const delStop = delegationStopCheck(prev, next, { stopOnInjury, stopOnMlbShutdown, stopOnTradeOffer });
    if(delStop){
      return {
        career: next,
        simulatedDays,
        simulatedRounds,
        blocked: true,
        stopReason: delStop.stopReason,
        message: delStop.message
      };
    }
  }

  const finalDate = resolveCurrentCareerDate(next);
  return {
    career: next,
    simulatedDays,
    simulatedRounds,
    stopReason: 'max-steps',
    message: `Avance detenido en ${formatFmFullDate(finalDate)} tras ${simulatedDays} días simulados.`
  };
}

export async function simulateRegularSeasonChronological(career, reviewByUid, { onProgress = null } = {}){
  const calendar = career?.universe?.rosterCalendar ?? [];
  if(!calendar.length){
    return { career, simulatedDays: 0, simulatedRounds: 0, blocked: false, message: '' };
  }
  const lastRoundDate = calendar[calendar.length - 1].date;
  const endDate = addCalendarDays(lastRoundDate, 1);
  let next = career;
  let simulatedDays = 0;
  let simulatedRounds = 0;
  let lastRes = null;

  for(let step = 0; step < 160; step += 1){
    const cursor = resolveCurrentCareerDate(next);
    if(cursor >= endDate) break;
    const target = resolveFmTarget(next);
    if(target && INTERACTIVE_GATE_KINDS.has(target.kind)) break;

    if(onProgress){
      const resMap = careerSeasonResults(next);
      const doneRounds = calendar.filter(d => d.games.every(g => resMap.has(careerMatchId({ ...g, date: d.date })))).length;
      await onProgress({ cursor, doneRounds, totalRounds: calendar.length });
    }

    const res = stepChronologicalDay(next, reviewByUid, { autoDeliverMondayRosters: true });
    lastRes = res;
    next = res.career;
    if(res.done) break;
    if(!res.gateResolved) simulatedDays += 1;
    if(res.playedRound) simulatedRounds += 1;
  }

  return {
    career: next,
    simulatedDays,
    simulatedRounds,
    blocked: Boolean(lastRes?.blocked),
    message: lastRes?.message ?? ''
  };
}

export function jumpOffseasonToMarch15(career){
  const off = readOffseasonState(career);
  if(!off.active) throw Error('La temporada aún no ha terminado.');
  let next = withCareerClock(career, off.march15Date);
  if(!off.march15Processed){
    const cutoff = processMarch15ContractCutoff(next, off.march15Date);
    next = cutoff.career;
    return {
      career: next,
      message: `Corte del 15 de marzo (${off.nextYear}) ejecutado: ${cutoff.releasedUids.length} jugadores pasaron a Agencia Libre.`
    };
  }
  return { career: next, message: `Reloj situado en el ${formatFmFullDate(off.march15Date)}.` };
}

export function jumpOffseasonToRookieDraft(career){
  const off = readOffseasonState(career);
  if(!off.active) throw Error('La temporada aún no ha terminado.');
  let next = career;
  if(!off.march15Processed){
    next = processMarch15ContractCutoff(next, off.march15Date).career;
  }
  next = withCareerClock(next, off.draftDate);
  next = startCareerRookieDraft(next, activeRookieDraftYear(next) ?? off.draftYear);
  return {
    career: next,
    navigateTo: 'draft',
    message: `Draft de Novatos ${off.draftYear} abierto con camada de 100 prospectos dominicanos.`
  };
}
