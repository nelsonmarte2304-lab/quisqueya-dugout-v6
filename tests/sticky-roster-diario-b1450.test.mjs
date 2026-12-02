import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {RULES} from '../js/core/rules.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {
  applyDailyRosterPreset,
  inheritDailyRosterForDate,
  listDailyRosterPresets,
  saveDailyRosterPreset
} from '../js/league/daily-roster-sticky.js';
import {completeRegularDayWithResult,simulateFmUntilDate} from '../js/league/fm-calendar.js';
import {buildMatchdayPreview,refreshMatchdayPreviewFromCareer} from '../js/league/matchday-preview.js';
import {editDatedRoster,rosterPlanningCalendar,roundsForTeam} from '../js/league/roster-planning.js';
import {editStartingPitcher} from '../js/league/starting-rotation.js';
import {renderMatchdayPreview} from '../js/ui/matchday-preview-screen.js';
import {renderRosters} from '../js/ui/roster-screen.js';

const read = path => JSON.parse(readFileSync(new URL('../data/' + path, import.meta.url)));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const review = new Map(read('revision_roster_b35.json').jugadores.map(r => [r.id, r]));
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function setupCareerWithDay1(){
  const base = createCareer({ managerName: 'Sticky Roster', teamId: 'licey', catalog, decisions });
  const rounds = roundsForTeam(rosterPlanningCalendar(base), 'team_licey');
  const day1 = rounds[0].date;
  const day2 = rounds[1].date;
  const day3 = rounds[2].date;
  const completed = completeCareerRosters(base, { date: day1, reviewByUid: review }).career;
  return { career: completed, day1, day2, day3 };
}

test('B14.50-1: El Roster Diario es Sticky entre jornadas: conserva bateadores/banca y solo rota el abridor del día', () => {
  let { career, day1, day2 } = setupCareerWithDay1();
  const teamUid = 'team_licey';
  const club = career.teams[teamUid];
  const weekly = club.rosterPlan.weekly[roundsForTeam(rosterPlanningCalendar(career), teamUid)[0].week];
  const daily1 = club.rosterPlan.daily[day1];

  // Identificar un bateador en el semanal que NO esté en el diario del día 1 y cambiarlo manualmente por un bateador del diario
  const outBatter = daily1.find(uid => career.players[uid].listedPosition !== 'P');
  const inBatter = weekly.find(uid => !daily1.includes(uid) && career.players[uid].listedPosition !== 'P');
  assert.ok(outBatter && inBatter, 'Debe haber un bateador de reemplazo en el Semanal');

  career = editDatedRoster(career, [], day1, { list: 'daily', playerUid: outBatter, included: false });
  career = editDatedRoster(career, [], day1, { list: 'daily', playerUid: inBatter, included: true });

  // Elegir dos abridores del semanal: sp1 activo en día 1, sp2 inactivo en día 1 pero programado en rotación para día 2
  const sp1 = career.teams[teamUid].rosterPlan.daily[day1].find(uid => career.players[uid].listedPosition === 'P');
  const sp2 = weekly.find(uid => !career.teams[teamUid].rosterPlan.daily[day1].includes(uid) && career.players[uid].listedPosition === 'P');
  assert.ok(sp1 && sp2);
  career = editStartingPitcher(career, day1, sp1);
  career = {
    ...career,
    teams: {
      ...career.teams,
      [teamUid]: {
        ...career.teams[teamUid],
        startingRotationUids: [sp1, sp2]
      }
    }
  };

  // Avanzar al día 2 jugando la jornada 1 y simulando hasta day2
  career = completeRegularDayWithResult(career, day1, review).career;
  const simRes = simulateFmUntilDate(career, day2, review, { autoDeliverMondayRosters: true });
  career = simRes.career;

  // Asegurar herencia para day2 si day2 aún no se había jugado
  career = inheritDailyRosterForDate(career, day2, { reviewByUid: review }).career;

  const daily2 = career.teams[teamUid].rosterPlan.daily[day2];
  assert.ok(Array.isArray(daily2) && daily2.length > 0);
  assert.ok(daily2.includes(inBatter), 'El bateador activado manualmente en día 1 debe permanecer activo en día 2');
  assert.ok(!daily2.includes(outBatter), 'El bateador desactivado manualmente en día 1 no debe reaparecer en día 2');
  assert.ok(daily2.includes(sp2), 'El abridor programado de hoy (sp2) debe activarse automáticamente');
  assert.ok(!daily2.includes(sp1), 'El abridor que lanzó ayer (sp1) debe desactivarse automáticamente sin tocar bateadores');
});

test('B14.50-2: Guardar y aplicar Presets de Roster Diario respeta el semanal, límites y ajusta al abridor del día', () => {
  let { career, day1, day2 } = setupCareerWithDay1();
  const teamUid = 'team_licey';

  // Guardar configuración actual en Preset 2: vs. Zurdos
  career = saveDailyRosterPreset(career, 'vs_lhp', day1);
  const presets = listDailyRosterPresets(career.teams[teamUid]);
  const lhpPreset = presets.find(p => p.id === 'vs_lhp');
  assert.ok(lhpPreset.count > 0 && lhpPreset.count <= RULES.dailyRosterMax);

  // Preparar semana de day2 con semanal y cambiar abridor programado en rotación
  career = inheritDailyRosterForDate(career, day2, { reviewByUid: review }).career;
  const week2Key = roundsForTeam(rosterPlanningCalendar(career), teamUid)[1].week;
  const weekly2 = career.teams[teamUid].rosterPlan.weekly[week2Key];
  const spAlt = weekly2.find(uid => !lhpPreset.playerUids.includes(uid) && career.players[uid].listedPosition === 'P');
  assert.ok(spAlt);
  const nextStarters = { ...(career.teams[teamUid].rosterPlan?.startingPitchers ?? {}) };
  delete nextStarters[day2];
  career = {
    ...career,
    teams: {
      ...career.teams,
      [teamUid]: {
        ...career.teams[teamUid],
        rosterPlan: {
          ...career.teams[teamUid].rosterPlan,
          startingPitchers: nextStarters
        },
        startingRotationUids: [spAlt]
      }
    }
  };

  // Aplicar el Preset en day2
  const applied = applyDailyRosterPreset(career, 'vs_lhp', day2, { reviewByUid: review });
  career = applied.career;
  const daily2 = career.teams[teamUid].rosterPlan.daily[day2];
  assert.ok(daily2.length <= RULES.dailyRosterMax);
  assert.ok(daily2.includes(spAlt), 'Al aplicar el preset, el abridor programado del día debe quedar activo');

  const html = renderRosters({
    career,
    rosterDirty: false,
    careerSaving: false,
    store: {},
    rosterDate: day2,
    rosterReviewByUid: review,
    selectedPreset: 'vs_lhp'
  }, esc);
  assert.match(html, /Plantillas de Roster Diario/);
  assert.match(html, /Guardar configuración actual en Preset/);
  assert.match(html, /Aplicar Preset/);
  assert.match(html, /Auto-completar Roster Diario/);
});

test('B14.50-3: El acceso rápido en la Previa del Partido actualiza al instante los jugadores elegibles del encuentro', () => {
  let { career, day1 } = setupCareerWithDay1();
  const teamUid = 'team_licey';
  const round1 = roundsForTeam(rosterPlanningCalendar(career), teamUid)[0];
  const game1 = round1.games.find(g => g.homeTeamUid === teamUid || g.awayTeamUid === teamUid);
  const fixture = { ...game1, date: round1.date, round: round1.round, week: round1.week };

  let preview = buildMatchdayPreview(career, { fixture, stage: 'calendar-round', reviewByUid: review, preferredMode: 'live' });

  // Quitar un jugador de banca del Roster Diario desde la Previa y activar otro bateador del Semanal
  const benchTarget = preview.matchBench[0]?.playerUid;
  const weekly = career.teams[teamUid].rosterPlan.weekly[round1.week];
  const inactiveBatter = weekly.find(uid => !preview.dailyUids.includes(uid) && career.players[uid].listedPosition !== 'P');
  assert.ok(benchTarget && inactiveBatter);

  career = editDatedRoster(career, [], day1, { list: 'daily', playerUid: benchTarget, included: false });
  career = editDatedRoster(career, [], day1, { list: 'daily', playerUid: inactiveBatter, included: true });

  preview = refreshMatchdayPreviewFromCareer(preview, career, review);
  assert.ok(preview.dailyUids.includes(inactiveBatter), 'El nuevo jugador activado debe entrar al Roster Diario de la previa');
  assert.ok(!preview.dailyUids.includes(benchTarget), 'El jugador desactivado debe salir del Roster Diario de la previa');
  assert.ok(preview.matchBench.some(b => b.playerUid === inactiveBatter), 'El nuevo jugador debe aparecer inmediatamente en la banca disponible');

  const previewHtml = renderMatchdayPreview({
    preview,
    career,
    dailyEditorOpen: true,
    dailyEditorFilter: 'all'
  }, esc);
  assert.match(previewHtml, /Ajustar Roster Diario de Hoy/);
  assert.match(previewHtml, /matchday-daily-modal/);
});
