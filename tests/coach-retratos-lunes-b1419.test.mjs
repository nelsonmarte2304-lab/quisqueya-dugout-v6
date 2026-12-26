import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {validateState} from '../js/storage/validation.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {
  advanceFmDay,
  buildFmBarState,
  resolveCurrentCareerDate,
  simulateFmToday,
  withCareerClock
} from '../js/league/fm-calendar.js';
import {
  buildPostGameCoachReport,
  buildPreGameCoachReport,
  computePlayerForm,
  scoutOpponentBatters
} from '../js/league/bench-coach.js';
import {
  confirmWeeklyRosterDelivery,
  mondayWeeklyRosterRequirement
} from '../js/league/weekly-roster-gate.js';
import {
  generatePlayerSvgAvatar,
  mlbHeadshotUrl,
  renderPlayerAvatar
} from '../js/ui/player-avatar.js';
import {renderInboxScreen} from '../js/ui/inbox-screen.js';
import {renderFmCalendarBar} from '../js/ui/fm-calendar-bar.js';
import {renderCareerDashboard} from '../js/ui/career-dashboard-screen.js';
import {careerDashboard} from '../js/league/career-dashboard.js';

const read = p => JSON.parse(readFileSync(new URL('../data/' + p, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const review = new Map(read('revision_roster_b35.json').jugadores.map(r => [r.id, r]));

function makeCareer(teamId = 'licey'){
  return withDefaultLeagueContracts(
    createCareer({ managerName: 'Dirigente B14.19', teamId, catalog, decisions })
  );
}

test('Coach de Banca genera informes Pre-Partido y Post-Partido con scouting, bullpen, rachas y momentos clave', () => {
  let career = makeCareer('licey');
  const round1Date = career.universe.rosterCalendar[0].date; // 2026-10-20
  const ownUid = career.manager.currentTeamUid;

  // Desbloquear lunes previo
  career = completeCareerRosters(career, { date: round1Date, reviewByUid: review }).career;
  career = confirmWeeklyRosterDelivery(career, '2026-10-19');

  // Pre-partido
  const preMsg = buildPreGameCoachReport(career, round1Date);
  assert.ok(preMsg);
  assert.equal(preMsg.category, 'scouting');
  assert.equal(preMsg.coachReport.kind, 'pre');
  assert.ok(preMsg.coachReport.scouting.length > 0);
  assert.ok(Array.isArray(preMsg.coachReport.ownForm.hot));

  // Verificar scouting del rival devuelve recomendaciones tácticas
  const scouted = scoutOpponentBatters(career, preMsg.coachReport.rivalTeamUid);
  assert.ok(scouted.length > 0 && scouted[0].tip.length > 10);

  // Simular partido y verificar informe Post-Partido en la Bandeja
  const sim = simulateFmToday(withCareerClock(career, round1Date), review);
  const postMsg = sim.career.universe.inbox.messages.find(m => m.category === 'scouting' && m.coachReport?.kind === 'post');
  assert.ok(postMsg, 'Al simular día de partido debe generarse informe post-partido del Coach de Banca');
  assert.ok(postMsg.coachReport.keyMoments.length > 0);
  assert.ok(postMsg.coachReport.adjustments.length > 0);

  // Renderizado en Bandeja de entrada
  const html = renderInboxScreen({ career: sim.career, selectedId: postMsg.id, filter: 'scouting', canMutate: true, logos: {} }, String);
  assert.match(html, /Coach \/ Scouting|Cuerpo Técnico \/ Scouting/);
  assert.match(html, /Momentos clave y puntos de inflexión/);
  assert.match(html, /Ajustes recomendados/);

  // Comprobar buildPostGameCoachReport directo con rally/HR
  const playedGame = sim.career.universe.games.find(g =>
    g.match.teams.home.teamUid === ownUid || g.match.teams.away.teamUid === ownUid
  );
  const directPost = buildPostGameCoachReport(sim.career, playedGame, round1Date);
  assert.ok(directPost);
  assert.ok(computePlayerForm(sim.career, ownUid).hot.length >= 0);
});

test('Sistema Híbrido PlayerAvatar respeta cascada: 1) Foto personalizada, 2) MLB ID, 3) SVG determinista con colores LIDOM', () => {
  const career = makeCareer('licey');
  const basePlayer = Object.values(career.players).find(p => p.sourceTeamId === 'licey');

  // Nivel 3: SVG determinista con color de Licey (#1d4ed8)
  const svgHtml = renderPlayerAvatar({ player: basePlayer, teamUid: 'team_licey' }, String);
  assert.match(svgHtml, /data-avatar-tier="svg"/);
  assert.match(svgHtml, /#1d4ed8/);

  // Mismo jugador con otra franquicia (Águilas) cambia colores del uniforme SVG
  const aguilasSvg = generatePlayerSvgAvatar(basePlayer, 'team_aguilas');
  assert.match(aguilasSvg, /#d97706/);

  // Nivel 2: MLB ID usa URL oficial con onerror hacia SVG fallback
  const mlbPlayer = { ...basePlayer, mlbId: 665742 };
  const mlbHtml = renderPlayerAvatar({ player: mlbPlayer, teamUid: 'team_licey' }, String);
  assert.match(mlbHtml, /data-avatar-tier="mlb"/);
  assert.ok(mlbHtml.includes(mlbHeadshotUrl(665742)));
  assert.match(mlbHtml, /onerror=/);

  // Nivel 1: Foto personalizada tiene prioridad sobre mlbId
  const customHtml = renderPlayerAvatar({
    player: mlbPlayer,
    teamUid: 'team_licey',
    photos: { [mlbPlayer.playerUid]: 'data:image/webp;base64,AAAA' }
  }, String);
  assert.match(customHtml, /data-avatar-tier="custom"/);
  assert.match(customHtml, /data:image\/webp;base64,AAAA/);
});

test('Entrega obligatoria de Roster Semanal los lunes bloquea avance y desbloquea al confirmar', () => {
  let career = makeCareer('licey');
  const monday = resolveCurrentCareerDate(career); // 2026-10-19 (Lunes)
  assert.equal(monday, '2026-10-19');

  const reqBefore = mondayWeeklyRosterRequirement(career, monday);
  assert.equal(reqBefore.required, true);
  assert.equal(reqBefore.blocked, true);

  // Bloqueo en advanceFmDay, simulateFmToday, barra FM y Centro de mando
  const blockedAdvance = advanceFmDay(career);
  assert.equal(blockedAdvance.blocked, true);
  assert.equal(resolveCurrentCareerDate(blockedAdvance.career), monday);

  const blockedSim = simulateFmToday(career, review);
  assert.equal(blockedSim.blocked, true);

  const barHtml = renderFmCalendarBar({ career, canMutate: true, logos: {} }, String);
  assert.match(barHtml, /Preparar roster semanal/);

  const dashHtml = renderCareerDashboard(careerDashboard(career, review), career.teams, String, false, {});
  assert.match(dashHtml, /Entrega Obligatoria de Roster Semanal/);

  // Intentar confirmar sin roster semanal válido falla
  assert.throws(() => confirmWeeklyRosterDelivery(career, monday), /al menos 10 jugadores/);

  // Completar y entregar roster semanal desbloquea inmediatamente
  career = completeCareerRosters(career, { date: '2026-10-20', reviewByUid: review }).career;
  career = confirmWeeklyRosterDelivery(career, monday);
  assert.equal(validateState(career, { catalog, decisions }).ok, true);

  const reqAfter = mondayWeeklyRosterRequirement(career, monday);
  assert.equal(reqAfter.blocked, false);
  assert.equal(reqAfter.delivered, true);

  // Ahora sí avanza al martes 2026-10-20
  const adv = advanceFmDay(career);
  assert.equal(adv.blocked, undefined);
  assert.equal(resolveCurrentCareerDate(adv.career), '2026-10-20');

  // Una partida ya en martes NO queda bloqueada aunque no tenga registro previo
  const legacyTuesday = withCareerClock(makeCareer('licey'), '2026-10-20');
  assert.equal(mondayWeeklyRosterRequirement(legacyTuesday, '2026-10-20').blocked, false);
  assert.equal(buildFmBarState(legacyTuesday).mondayGate.blocked, false);
});
