import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {evaluateSeasonAwards,readAwardsState} from '../js/league/awards.js';
import {
  addCalendarDays,
  resolveCurrentCareerDate,
  simulateFmUntilDate,
  simulateRegularSeasonChronological
} from '../js/league/fm-calendar.js';
import {clubManagerName,referenceStaff} from '../js/league/reference-staff.js';
import {readSocialFeed} from '../js/league/social-feed.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {closeRegularSeason,playRegularTiebreak,regularQualification} from '../js/league/regular-qualification.js';
import {validateState} from '../js/storage/validation.js';
import {careerChampionshipHistory} from '../js/league/career-championships.js';
import {careerSeasonStats} from '../js/league/career-season-stats.js';
import {renderCareerStats} from '../js/ui/career-stats-screen.js';
import {renderFmMonthCalendar} from '../js/ui/fm-calendar-bar.js';
import {renderReferenceStaff} from '../js/ui/reference-staff-screen.js';

const read = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const review = new Map(read('revision_roster_b35.json').jugadores.map(r => [r.id, r]));
const esc = s => String(s ?? '');

function makeReadyCareer(teamId = 'licey', managerName = 'Nelson Usuario'){
  const career = createCareer({ managerName, teamId, catalog, decisions });
  return withDefaultLeagueContracts(career);
}

test('B14.29: clubManagerName y renderReferenceStaff solo reemplazan al dirigente del equipo controlado por el jugador', () => {
  const career = makeReadyCareer('licey', 'Nelson Usuario');
  assert.equal(clubManagerName(career, 'team_licey'), 'Nelson Usuario');
  assert.equal(clubManagerName(career, 'team_aguilas'), referenceStaff('team_aguilas').manager);
  assert.equal(clubManagerName(career, 'team_escogido'), referenceStaff('team_escogido').manager);

  const ownHtml = renderReferenceStaff('team_licey', esc, career);
  assert.match(ownHtml, /Nelson Usuario/);
  assert.match(ownHtml, /Dirigente \(Tú\)/);
  assert.doesNotMatch(ownHtml, new RegExp(referenceStaff('team_licey').manager));

  const cpuHtml = renderReferenceStaff('team_aguilas', esc, career);
  assert.match(cpuHtml, new RegExp(referenceStaff('team_aguilas').manager));
  assert.doesNotMatch(cpuHtml, /Dirigente \(Tú\)/);
});

test('B14.29: simulateFmUntilDate avanza directo hasta la fecha objetivo con eventos, lunes y tweets', () => {
  const career = makeReadyCareer('licey', 'Nelson Usuario');
  const startDate = resolveCurrentCareerDate(career);
  const targetDate = addCalendarDays(startDate, 9);

  // Sin autoentrega en lunes debe detenerse cleanly en el bloqueo semanal
  const blockedRes = simulateFmUntilDate(career, targetDate, review, { autoDeliverMondayRosters: false });
  assert.equal(blockedRes.blocked, true);
  assert.equal(blockedRes.reason, 'MONDAY_WEEKLY_ROSTER_REQUIRED');

  // Con autoentrega avanza directo cruzando el lunes siguiente (premios semanales + tweets)
  const res = simulateFmUntilDate(career, targetDate, review, { autoDeliverMondayRosters: true });
  assert.ok(res.simulatedDays >= 8, `debe avanzar múltiples días (actual: ${res.simulatedDays})`);
  assert.ok(resolveCurrentCareerDate(res.career) >= targetDate, 'debe alcanzar la fecha objetivo');
  assert.ok(readAwardsState(res.career).weekly.length >= 1, 'debe generar premios semanales al cruzar lunes');
  const feed = readSocialFeed(res.career);
  assert.ok(feed.posts.length > readSocialFeed(career).posts.length, 'debe generar publicaciones en LIDOM en X');
  const validation = validateState(res.career, { catalog, decisions });
  assert.equal(validation.ok, true, `Errores de validación: ${JSON.stringify(validation.errors)}`);
});

test('B14.29: simulateRegularSeasonChronological genera premios semanales, prensa, tweets, dirigente real y valida estado', async () => {
  let career = makeReadyCareer('licey', 'Nelson Usuario');
  // Recortar el calendario a 7 jornadas (cruzando el lunes 2026-10-26) para verificar flujo completo rápidamente
  career = {
    ...career,
    universe: {
      ...career.universe,
      rosterCalendar: career.universe.rosterCalendar.slice(0, 7)
    }
  };

  const sim = await simulateRegularSeasonChronological(career, review);
  assert.equal(sim.simulatedRounds, 7, 'debe simular las 7 jornadas cronológicamente');
  career = sim.career;

  const awardsBeforeClose = readAwardsState(career);
  assert.ok(awardsBeforeClose.weekly.length >= 1, 'debe generar premios semanales durante la temporada');
  assert.ok((career.universe.pressCenter?.awardNotes?.length ?? 0) >= 1, 'debe publicar notas de prensa de premios');
  assert.ok(readSocialFeed(career).posts.length >= 15, 'debe generar tweets de jornadas y premios');

  while(regularQualification(career).status === 'tiebreak'){
    career = playRegularTiebreak(career, review);
  }
  const closed = closeRegularSeason(career);
  const seasonAwards = evaluateSeasonAwards(closed, resolveCurrentCareerDate(closed));
  const mgr = seasonAwards.awards.managerOfYear;
  assert.ok(mgr && mgr.name && !mgr.name.startsWith('Dirigente · '), `Dirigente del Año debe tener nombre real: ${mgr?.name}`);

  // Compatibilidad con partidas guardadas previas que tenían "Dirigente · AGU"
  const legacyCareer = structuredClone(seasonAwards.career);
  const season = legacyCareer.universe.seasonLabel;
  legacyCareer.universe.awards.seasons[season].managerOfYear = {
    teamUid: 'team_aguilas',
    teamName: 'Águilas Cibaeñas',
    name: 'Dirigente · AGU',
    record: '30-20'
  };
  const statsHtml = renderCareerStats(
    legacyCareer,
    careerSeasonStats(legacyCareer),
    { scope: 'awards', kind: 'batting', phase: 'regular', season, team: '' },
    esc,
    careerChampionshipHistory(legacyCareer)
  );
  assert.match(statsHtml, new RegExp(referenceStaff('team_aguilas').manager));
  assert.doesNotMatch(statsHtml, /Dirigente · AGU/);
});

test('B14.29: renderFmMonthCalendar incluye selector directo hasta fecha y celdas futuras clicables', () => {
  const career = makeReadyCareer('licey', 'Nelson Usuario');
  const html = renderFmMonthCalendar(career, '', {}, esc, '');
  assert.match(html, /id="fm-sim-until-form"/);
  assert.match(html, /id="fm-sim-until-date"/);
  assert.match(html, /data-act="fm-sim-until-quick" data-id="plus-7"/);
  assert.match(html, /data-act="fm-sim-until-quick" data-id="month-end"/);
  assert.match(html, /data-act="fm-select-date"/);
});
