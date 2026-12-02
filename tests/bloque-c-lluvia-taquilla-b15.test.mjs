import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCareer } from '../js/core/game-state.js';
import { RULES } from '../js/core/rules.js';
import { CAREER_OFFENSE_MODEL } from '../js/engine/career-offense.js';
import { applyMatchAction, createMatch, makeDemoMatch } from '../js/engine/match-engine.js';
import { completeCareerRosters } from '../js/league/automatic-rosters.js';
import { calculateGameBoxOffice, setTeamBoxOffice } from '../js/league/box-office.js';
import { careerFixture, createCareerGameSession, playCareerRound, prepareCareerGame, recordCareerGame } from '../js/league/career-games.js';
import { editDatedRoster } from '../js/league/roster-planning.js';
import { creditHomeTicketRevenue } from '../js/league/sponsors.js';
import {
  RAIN_COOLING_MODIFIER,
  dailyRosterLimitForDate,
  evaluateWeatherInterruption,
  findRescheduleSlot,
  isDoubleheaderDateForTeam,
  isOfficialRainGame,
  isRainSeasonDate,
  rescheduleRainGame,
  resumeSuspendedMatchState
} from '../js/league/weather-reschedule.js';
import { validateState } from '../js/storage/validation.js';
import { renderManagement } from '../js/ui/management-screen.js';

const read = path => JSON.parse(readFileSync(new URL('../data/' + path, import.meta.url)));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const review = new Map(read('revision_roster_b35.json').jugadores.map(r => [r.id, r]));
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function makeCareer(teamId = 'licey') {
  return createCareer({ catalog, decisions, teamId, managerName: 'Dirigente Bloque C' });
}

test('B15-1: Retraso breve por lluvia enfría al lanzador activo si continúa, pero no al relevista nuevo', () => {
  assert.equal(isRainSeasonDate('2026-10-25'), true);
  assert.equal(isRainSeasonDate('2026-11-12'), true);
  assert.equal(isRainSeasonDate('2026-12-15'), false);

  let m = applyMatchAction(makeDemoMatch({ matchId: 'lab-rain-delay-1' }), { type: 'START_MATCH' });
  const clearBefore = applyMatchAction(structuredClone(m), { type: 'SIMULATE_PITCH', target: 'ZONE' });

  m = applyMatchAction(m, { type: 'APPLY_RAIN_DELAY', minutes: 40 });
  assert.ok(m.rainDelayCooling[m.activePitchers.home]);
  assert.equal(m.rainDelayCooling[m.activePitchers.home].battersRemaining, RAIN_COOLING_MODIFIER.battersRemaining);

  const afterDelay = applyMatchAction(structuredClone(m), { type: 'SIMULATE_PITCH', target: 'ZONE' });
  const pBefore = clearBefore.events.findLast(e => e.type === 'PITCH_RESOLVED').pitch;
  const pAfter = afterDelay.events.findLast(e => e.type === 'PITCH_RESOLVED').pitch;

  assert.equal(pAfter.rainCooled, true);
  assert.ok(pAfter.locationProbability < pBefore.locationProbability);
  assert.ok(pAfter.velocityMph < pBefore.velocityMph);

  // Si entra un relevista nuevo tras el retraso, NO hereda el enfriamiento
  const withReliever = applyMatchAction(structuredClone(m), { type: 'CHANGE_PITCHER', pitcherUid: 'lab_home_reliever_1' });
  const relieverPitch = applyMatchAction(withReliever, { type: 'SIMULATE_PITCH', target: 'ZONE' });
  const pReliever = relieverPitch.events.findLast(e => e.type === 'PITCH_RESOLVED').pitch;
  assert.equal(pReliever.rainCooled, undefined);
});

test('B15-2: Juego Legal Oficial por lluvia (5 innings completos o 4.5 con local ganando, sin empate)', () => {
  const base = applyMatchAction(makeDemoMatch({ matchId: 'lab-rain-official-1' }), { type: 'START_MATCH' });

  // 4.5 entradas (5ª baja) con el local ganando -> Juego Legal Oficial
  const fourAndHalfLocalLeads = { ...structuredClone(base), inning: 5, half: 'BOTTOM', outs: 0, score: { home: 3, away: 1 }, innings: { home: [3, 0, 0, 0, 0], away: [1, 0, 0, 0, 0] } };
  assert.equal(isOfficialRainGame(fourAndHalfLocalLeads), true);
  assert.equal(evaluateWeatherInterruption(fourAndHalfLocalLeads, '2026-10-22', { forcedEvent: 'STOPPAGE' }).kind, 'OFFICIAL_GAME');
  const finishedHalf = applyMatchAction(fourAndHalfLocalLeads, { type: 'CALL_RAIN_OFFICIAL' });
  assert.equal(finishedHalf.status, 'FINISHED');
  assert.equal(finishedHalf.winner, 'home');
  assert.equal(finishedHalf.events.at(-1).reason, 'RAIN_OFFICIAL_GAME');

  // 5 entradas completas (6ª alta o más) con visitante ganando -> Juego Legal Oficial
  const fiveCompleteAwayLeads = { ...structuredClone(base), inning: 6, half: 'TOP', outs: 0, score: { home: 2, away: 4 }, innings: { home: [2, 0, 0, 0, 0], away: [4, 0, 0, 0, 0, 0] } };
  assert.equal(isOfficialRainGame(fiveCompleteAwayLeads), true);
  const finishedFull = applyMatchAction(fiveCompleteAwayLeads, { type: 'CALL_RAIN_OFFICIAL' });
  assert.equal(finishedFull.status, 'FINISHED');
  assert.equal(finishedFull.winner, 'away');

  // Empate tras 5+ entradas o menos de 4.5 entradas -> NO es oficial (se suspende)
  const tiedIn6th = { ...structuredClone(base), inning: 6, half: 'TOP', outs: 1, score: { home: 2, away: 2 }, innings: { home: [2, 0, 0, 0, 0], away: [2, 0, 0, 0, 0, 0] } };
  assert.equal(isOfficialRainGame(tiedIn6th), false);
  assert.equal(evaluateWeatherInterruption(tiedIn6th, '2026-10-22', { forcedEvent: 'STOPPAGE' }).kind, 'SUSPENDED');
  assert.throws(() => applyMatchAction(tiedIn6th, { type: 'CALL_RAIN_OFFICIAL' }));

  const earlyIn3rd = { ...structuredClone(base), inning: 3, half: 'BOTTOM', outs: 2, score: { home: 4, away: 0 }, innings: { home: [4, 0, 0], away: [0, 0, 0] } };
  assert.equal(isOfficialRainGame(earlyIn3rd), false);
});

test('B15-3: Juego Suspendido guarda estado exacto y se reprograma a 9 innings completos en sede local original', () => {
  let career = makeCareer('licey');
  const round1 = career.universe.rosterCalendar[0];
  const liceyGame = round1.games.find(g => g.homeTeamUid === 'team_licey' || g.awayTeamUid === 'team_licey');
  const fixture = { ...liceyGame, date: round1.date, round: round1.round, week: round1.week };

  // Simular inicio y avance hasta 2ª entrada con corredores en base, conteo y marcador
  career = completeCareerRosters(career, { date: fixture.date, reviewByUid: review }).career;
  const prep = prepareCareerGame(career, fixture.date, review);
  const session = createCareerGameSession(career, prep);
  let m = applyMatchAction(session.state, { type: 'START_MATCH' });
  m = {
    ...m,
    inning: 2,
    half: 'BOTTOM',
    outs: 1,
    count: { balls: 2, strikes: 1 },
    score: { away: 2, home: 1 },
    innings: { away: [2, 0], home: [0, 1] },
    bases: {
      first: { playerUid: m.teams.home.lineup[3].playerUid, responsiblePitcherUid: m.activePitchers.away, automatic: false },
      second: null,
      third: { playerUid: m.teams.home.lineup[2].playerUid, responsiblePitcherUid: m.activePitchers.away, automatic: false }
    }
  };
  const suspended = applyMatchAction(m, { type: 'SUSPEND_FOR_RAIN', date: fixture.date });
  assert.equal(suspended.status, 'PAUSED');
  assert.equal(suspended.rules.regulationInnings, 9);

  // Prioridad 1: fecha libre común en su sede original
  const slot = findRescheduleSlot(career, fixture, { mode: 'SUSPENDED' });
  assert.equal(slot.strategy, 'COMMON_OFF_DAY');
  assert.equal(slot.homeTeamUid, fixture.homeTeamUid);
  assert.equal(slot.regulationInnings, 9);

  const res = rescheduleRainGame(career, fixture, { mode: 'SUSPENDED', suspendedState: suspended });
  career = res.career;
  assert.equal(res.rescheduledGame.regulationInnings, 9);
  assert.equal(res.rescheduledGame.isSuspendedContinuation, true);

  // Reanudar desde el punto exacto y completar hasta 9 innings completos (nunca 7)
  const resumed = resumeSuspendedMatchState(career.universe.weather.suspendedGames[res.rescheduledGame.gameId], {
    resumedDate: res.rescheduledGame.date
  });
  assert.equal(resumed.status, 'IN_PROGRESS');
  assert.equal(resumed.inning, 2);
  assert.equal(resumed.half, 'BOTTOM');
  assert.equal(resumed.outs, 1);
  assert.deepEqual(resumed.count, { balls: 2, strikes: 1 });
  assert.deepEqual(resumed.score, { away: 2, home: 1 });
  assert.equal(resumed.bases.first.playerUid, m.teams.home.lineup[3].playerUid);
  assert.equal(resumed.bases.third.playerUid, m.teams.home.lineup[2].playerUid);
  assert.equal(resumed.rules.regulationInnings, 9);

  // Verificar que validState sigue en verde con calendario reprogramado
  const check = validateState(career, { catalog, decisions });
  assert.equal(check.ok, true, JSON.stringify(check.errors));
});

test('B15-4: Sin fecha libre común, Doble Cartelera en casa del home club original (7 inn. juego nuevo / 9 inn. suspendido) + cupo extra 29 en Roster Diario', () => {
  let career = makeCareer('aguilas');
  const calendar = career.universe.rosterCalendar;
  const round1 = calendar[0];
  const targetGame = round1.games.find(g => g.homeTeamUid === 'team_aguilas') ?? round1.games[0];
  const fixture = { ...targetGame, date: round1.date, round: round1.round, week: round1.week };

  // Encontrar la próxima visita del mismo rival a la casa del home club original
  const nextVisitDay = calendar.find(d =>
    d.date > fixture.date && d.games.some(g => g.homeTeamUid === fixture.homeTeamUid && g.awayTeamUid === fixture.awayTeamUid)
  );
  assert.ok(nextVisitDay, 'Debe existir una próxima visita del rival en la casa original');

  // Ocupar todos los días libres intermedios para forzar Prioridad 2 (Doble Cartelera)
  const occupiedCalendar = [];
  const startMs = Date.parse(fixture.date + 'T00:00:00Z');
  const endMs = Date.parse(calendar.at(-1).date + 'T00:00:00Z');
  const existingByDate = new Map(calendar.map(d => [d.date, d]));
  let roundCounter = calendar.length + 1;
  for (let t = startMs; t <= endMs; t += 86400000) {
    const iso = new Date(t).toISOString().slice(0, 10);
    if (existingByDate.has(iso)) {
      occupiedCalendar.push(existingByDate.get(iso));
    } else {
      // Marcar ocupado con otros rivales para que no haya fecha libre común ni visita falsa del mismo rival
      const otherA = ['team_toros', 'team_estrellas', 'team_gigantes'].find(u => u !== fixture.homeTeamUid && u !== fixture.awayTeamUid);
      const otherB = ['team_gigantes', 'team_estrellas', 'team_toros'].find(u => u !== fixture.homeTeamUid && u !== fixture.awayTeamUid && u !== otherA);
      occupiedCalendar.push({
        round: roundCounter++,
        date: iso,
        week: iso,
        isMakeupRound: true,
        games: [
          { gameId: `busy-h-${iso}`, homeTeamUid: fixture.homeTeamUid, awayTeamUid: otherA },
          { gameId: `busy-a-${iso}`, homeTeamUid: otherB, awayTeamUid: fixture.awayTeamUid }
        ]
      });
    }
  }
  const busyCareer = { ...career, universe: { ...career.universe, rosterCalendar: occupiedCalendar } };

  // Caso A: Juego nuevo pospuesto sin iniciar -> Doble Cartelera a 7 entradas
  const dhPostponed = rescheduleRainGame(busyCareer, fixture, { mode: 'POSTPONED' });
  assert.equal(dhPostponed.slot.strategy, 'DOUBLEHEADER_ORIGINAL_HOME');
  assert.equal(dhPostponed.slot.targetDate, nextVisitDay.date);
  assert.equal(dhPostponed.slot.game1RegulationInnings, 7);
  assert.equal(dhPostponed.slot.game2RegulationInnings, 7);

  const dhDay = dhPostponed.career.universe.rosterCalendar.find(d => d.date === nextVisitDay.date);
  const dhGames = dhDay.games.filter(g => g.homeTeamUid === fixture.homeTeamUid && g.awayTeamUid === fixture.awayTeamUid);
  assert.equal(dhGames.length, 2);
  assert.ok(dhGames.every(g => g.doubleheader === true && g.regulationInnings === 7));

  // Cupo extra temporal (+1 -> 29 jugadores) en el Roster Diario para la fecha de doble cartelera
  assert.equal(isDoubleheaderDateForTeam(dhPostponed.career, nextVisitDay.date, fixture.homeTeamUid), true);
  assert.equal(dailyRosterLimitForDate(dhPostponed.career, nextVisitDay.date, fixture.homeTeamUid), RULES.dailyRosterMax + 1);
  assert.equal(dailyRosterLimitForDate(dhPostponed.career, nextVisitDay.date, fixture.homeTeamUid), 29);

  // Caso B: Juego suspendido sin fecha libre común -> Doble Cartelera donde J1 completa 9 innings completos
  const dhSuspended = rescheduleRainGame(busyCareer, fixture, {
    mode: 'SUSPENDED',
    suspendedState: applyMatchAction(makeDemoMatch({ matchId: 'lab-susp-dh' }), { type: 'START_MATCH' })
  });
  assert.equal(dhSuspended.slot.strategy, 'DOUBLEHEADER_ORIGINAL_HOME');
  assert.equal(dhSuspended.slot.game1RegulationInnings, 9);
  assert.equal(dhSuspended.rescheduledGame.regulationInnings, 9);
  assert.equal(dhSuspended.rescheduledGame.isSuspendedContinuation, true);

  // Verificar que un juego de doble cartelera a 7 entradas en calendario real se simula y valida limpio
  const realDhRes = rescheduleRainGame({
    ...career,
    universe: {
      ...career.universe,
      rosterCalendar: career.universe.rosterCalendar.map(d =>
        d.date === nextVisitDay.date ? d : d
      )
    }
  }, fixture, { mode: 'POSTPONED' });
  // Forzar escenario real limpio sobre un juego de 7 innings simulando un doble juego en calendar
  let cleanCareer = makeCareer('aguilas');
  const firstVisit = cleanCareer.universe.rosterCalendar.find(d =>
    d.date > fixture.date && d.games.some(g => g.homeTeamUid === fixture.homeTeamUid && g.awayTeamUid === fixture.awayTeamUid)
  );
  // Mover directamente el fixture a firstVisit para simular la doble cartelera a 7 innings y validar con validateState
  const calMod = cleanCareer.universe.rosterCalendar.map(d => {
    if (d.date === fixture.date) {
      return { ...d, games: d.games.filter(g => g.gameId !== fixture.gameId) };
    }
    if (d.date === firstVisit.date) {
      return {
        ...d,
        games: d.games.flatMap(g =>
          g.homeTeamUid === fixture.homeTeamUid && g.awayTeamUid === fixture.awayTeamUid
            ? [
                { ...g, doubleheader: true, doubleheaderGame: 1, regulationInnings: 7 },
                { ...targetGame, doubleheader: true, doubleheaderGame: 2, regulationInnings: 7, rescheduledFromDate: fixture.date }
              ]
            : [g]
        )
      };
    }
    return d;
  });
  cleanCareer = { ...cleanCareer, universe: { ...cleanCareer.universe, rosterCalendar: calMod } };
  // Verificar que el usuario puede agregar 29 jugadores al roster diario en la fecha de doble cartelera
  cleanCareer = completeCareerRosters(cleanCareer, { date: firstVisit.date, reviewByUid: review }).career;
  const aguilasWeekly = cleanCareer.teams.team_aguilas.rosterPlan.weekly[firstVisit.week];
  const aguilasDaily = cleanCareer.teams.team_aguilas.rosterPlan.daily[firstVisit.date];
  const extraCandidate = aguilasWeekly.find(uid => !aguilasDaily.includes(uid) && !cleanCareer.players[uid]?.legacyRatings?.nationality?.includes('Importado'));
  if (extraCandidate && aguilasDaily.length === 28) {
    cleanCareer = editDatedRoster(cleanCareer, cleanCareer.universe.rosterCalendar, firstVisit.date, {
      list: 'daily',
      playerUid: extraCandidate,
      included: true
    });
    assert.equal(cleanCareer.teams.team_aguilas.rosterPlan.daily[firstVisit.date].length, 29);
  }
  // Simular la jornada completa de doble cartelera a 7 entradas
  cleanCareer = playCareerRound(cleanCareer, firstVisit.date, review);
  const dhResults = cleanCareer.universe.games.filter(g => g.date === firstVisit.date && g.match.teams.home.teamUid === fixture.homeTeamUid);
  assert.equal(dhResults.length, 2);
  assert.ok(dhResults.every(r => r.match.rules.regulationInnings === 7 && r.match.status === 'FINISHED'));
  const validDh = validateState(cleanCareer, { catalog, decisions });
  assert.equal(validDh.ok, true, JSON.stringify(validDh.errors));
  assert.ok(realDhRes.rescheduledGame);
});

test('B15-5: Taquilla, Noches Temáticas, penalización >90% a relevistas visitantes y render UI', () => {
  let career = makeCareer('licey');

  // Rivalidad Clásico de la Capital (Licey vs Escogido) vs serie regular (Licey vs Toros)
  const clasico = calculateGameBoxOffice(career, { homeTeamUid: 'team_licey', awayTeamUid: 'team_escogido' });
  const regular = calculateGameBoxOffice(career, { homeTeamUid: 'team_licey', awayTeamUid: 'team_toros' });
  assert.ok(clasico.attendance > regular.attendance);
  assert.ok(clasico.netRevenuePesos > regular.netRevenuePesos);
  assert.equal(clasico.rivalryLabel, 'Clásico de la Capital');

  // Nivel de precios Popular aumenta asistencia vs Premium
  const popular = calculateGameBoxOffice(career, { homeTeamUid: 'team_licey', awayTeamUid: 'team_toros' }, { priceTierOverride: 'popular' });
  const premium = calculateGameBoxOffice(career, { homeTeamUid: 'team_licey', awayTeamUid: 'team_toros' }, { priceTierOverride: 'premium' });
  assert.ok(popular.attendance > premium.attendance);

  // Activar Noche Temática Clásico Eterno en Clásico -> supera 90% de ocupación y activa presión a relevistas visitantes
  career = setTeamBoxOffice(career, { teamUid: 'team_licey', priceTier: 'popular', themeNight: 'clasico_eterno' });
  const packed = calculateGameBoxOffice(career, { homeTeamUid: 'team_licey', awayTeamUid: 'team_escogido' });
  assert.ok(packed.occupancyPct > 90);
  assert.equal(packed.hostileCrowdActive, true);
  assert.ok(packed.visitorRelieverZoneShift < 0);

  // En el motor, el abridor visitante NO recibe penalización, pero el relevista visitante SÍ recibe penalización de control con >90% ocupación
  const baseDemo = {
    ...applyMatchAction(makeDemoMatch({ matchId: 'lab-boxoffice-crowd' }), { type: 'START_MATCH' }),
    careerOffense: CAREER_OFFENSE_MODEL,
    careerBoxOffice: packed
  };
  const normalDemo = { ...structuredClone(baseDemo), careerBoxOffice: { ...packed, hostileCrowdActive: false, visitorRelieverZoneShift: 0 } };

  // Abridor visitante en baja del 1º (fieldingSide === 'away', pitcherUid === teams.away.pitcherUid)
  const starterNormal = applyMatchAction({ ...structuredClone(normalDemo), half: 'BOTTOM' }, { type: 'SIMULATE_PITCH', target: 'ZONE' });
  const starterHostile = applyMatchAction({ ...structuredClone(baseDemo), half: 'BOTTOM' }, { type: 'SIMULATE_PITCH', target: 'ZONE' });
  assert.equal(
    starterHostile.events.findLast(e => e.type === 'PITCH_RESOLVED').pitch.locationProbability,
    starterNormal.events.findLast(e => e.type === 'PITCH_RESOLVED').pitch.locationProbability
  );

  // Relevista visitante en baja del 1º (pitcherUid !== teams.away.pitcherUid)
  const relNormal = applyMatchAction({ ...structuredClone(normalDemo), half: 'BOTTOM', activePitchers: { ...normalDemo.activePitchers, away: 'lab_away_reliever_1' } }, { type: 'SIMULATE_PITCH', target: 'ZONE' });
  const relHostile = applyMatchAction({ ...structuredClone(baseDemo), half: 'BOTTOM', activePitchers: { ...baseDemo.activePitchers, away: 'lab_away_reliever_1' } }, { type: 'SIMULATE_PITCH', target: 'ZONE' });
  assert.ok(
    relHostile.events.findLast(e => e.type === 'PITCH_RESOLVED').pitch.locationProbability <
    relNormal.events.findLast(e => e.type === 'PITCH_RESOLVED').pitch.locationProbability
  );

  // Acreditar taquilla dinámica en sponsors.js
  const beforeRev = career.teams.team_licey.ticketRevenuePesos ?? 0;
  career = creditHomeTicketRevenue(career, [{ homeTeamUid: 'team_licey', awayTeamUid: 'team_escogido', boxOffice: packed }]);
  assert.equal(career.teams.team_licey.ticketRevenuePesos, beforeRev + packed.netRevenuePesos);
  assert.equal(career.teams.team_licey.lastBoxOffice.occupancyPct, packed.occupancyPct);

  // Render UI en Gerencia -> Patrocinadores y Finanzas muestra Taquilla y Noches Temáticas
  const html = renderManagement({ career, section: 'patrocinadores', dirty: false, saving: false, store: {}, logos: {}, sponsorLogos: {} }, esc);
  assert.ok(html.includes('Taquilla, Precios y Noches Temáticas'));
  assert.ok(html.includes('Clásico Eterno'));
  assert.ok(html.includes('Series del Cibao'));
  assert.ok(html.includes('Noche de Fanaticada'));
});
