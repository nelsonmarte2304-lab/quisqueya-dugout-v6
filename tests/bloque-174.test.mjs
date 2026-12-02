import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCareer } from '../js/core/game-state.js';
import { withDefaultLeagueContracts } from '../js/league/default-contracts.js';
import {
  playerMlbPermissionSpec,
  playerMlbPermissionUsage,
  requestMlbPermissionExtension,
  teamMlbPermissionSummary
} from '../js/league/mlb-permissions.js';
import { playerMedicalStatus } from '../js/league/medical-engine.js';
import {
  INFRASTRUCTURE_FACILITIES,
  infrastructureBonuses,
  teamInfrastructure,
  upgradeTeamInfrastructure
} from '../js/league/club-infrastructure.js';
import { parkFactorsForGame, parkFactorsForTeam } from '../js/league/stadiums.js';
import { resolveCurrentCareerDate, simulateFmUntilDate } from '../js/league/fm-calendar.js';
import { renderManagement } from '../js/ui/management-screen.js';
import { renderFmMonthCalendar } from '../js/ui/fm-calendar-bar.js';
import { renderPlayerSettings } from '../js/ui/player-settings-screen.js';
import { playerAgeInSeason } from '../js/league/player-ages.js';
import { positionFamiliarity } from '../js/league/player-bt-positions.js';
import { readTeamLogos, teamLogo, lidomLogo } from '../js/ui/team-logos.js';
import { readMediaAvatars, renderMediaAvatar } from '../js/ui/media-avatar.js';
import { readPlayerPhotos, renderPlayerAvatar } from '../js/ui/player-avatar.js';
import { editRosterLists } from '../js/league/rosters.js';
import { checkMondayRosterGateForPlay, weeklyRosterLockStatus } from '../js/league/weekly-roster-gate.js';
import { withCareerClock } from '../js/league/fm-calendar.js';

const read = p => JSON.parse(readFileSync(new URL('../data/' + p, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const esc = s => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

function makeCareer(teamId = 'licey'){
  return withDefaultLeagueContracts(createCareer({ managerName: 'QA B17.4', teamId, catalog, decisions }));
}

test('B17.4 (1): Permisos y paradas MLB escalonados, sin parar toda la plantilla a la vez y con prórroga', () => {
  const career = makeCareer('licey');
  const summary = teamMlbPermissionSummary(career, 'team_licey', '2026-10-16');
  const totalRoster = career.teams.team_licey.candidatePlayerUids.length;
  assert.ok(summary.length > 0 && summary.length <= Math.ceil(totalRoster * 0.45), 'Solo una fracción escalonada tiene permiso restrictivo');
  assert.equal(summary.filter(r => r.shutdown).length, 0, 'Ningún jugador arranca parado el día 1');

  // Verificar que los modos 'strict' y 'off' cambian el comportamiento
  const offCareer = { ...career, universe: { ...career.universe, mlbPermissionsMode: 'off' } };
  assert.equal(teamMlbPermissionSummary(offCareer, 'team_licey', '2026-10-16').length, 0);

  // Verificar que playerMedicalStatus bloquea en parada MLB por fecha y que solicitar prórroga funciona
  const datePerm = summary.find(r => r.kind === 'DATE');
  if(datePerm){
    const spec = playerMlbPermissionSpec(career, career.players[datePerm.playerUid]);
    const shutStatus = playerMedicalStatus(career.teams.team_licey, datePerm.playerUid, spec.limitDate, career);
    assert.equal(shutStatus.status, 'out');
    assert.equal(shutStatus.event.kind, 'mlb_shutdown');
  }

  const targetUid = summary[0].playerUid;
  const ext = requestMlbPermissionExtension(career, targetUid);
  assert.equal(ext.career.teams.team_licey.mlbPermissionExtensions[targetUid].requested, true);
  assert.throws(() => requestMlbPermissionExtension(ext.career, targetUid), /Ya se gestionó/);

  // Settings UI incluye Permisos MLB
  const settingsHtml = renderPlayerSettings({ career, canChange: true, saving: false }, esc);
  assert.match(settingsHtml, /Permisos y Paradas MLB/);
  assert.match(settingsHtml, /data-act="mlb-permissions-mode"/);
});

test('B17.4 (2): Factores de parque LIDOM e Infraestructura del Club en Gerencia', () => {
  const cibao = parkFactorsForTeam('team_aguilas');
  const tetelo = parkFactorsForTeam('team_estrellas');
  assert.ok(cibao.hrFactor > tetelo.hrFactor, 'Estadio Cibao favorece más HR que Tetelo Vargas');
  assert.ok(cibao.fenceAdjustmentDelta < tetelo.fenceAdjustmentDelta);

  const gameFactors = parkFactorsForGame({ homeTeamUid: 'team_toros' });
  assert.equal(gameFactors.stadiumId, 'francisco-micheli');

  let career = makeCareer('licey');
  assert.deepEqual(teamInfrastructure(career.teams.team_licey), { academy: 0, medical: 0, videoLab: 0 });
  const up1 = upgradeTeamInfrastructure(career, 'academy');
  career = up1.career;
  assert.equal(teamInfrastructure(career.teams.team_licey).academy, 1);
  assert.ok(infrastructureBonuses(career.teams.team_licey).trainingMultiplier > 1);

  const up2 = upgradeTeamInfrastructure(career, 'videoLab');
  career = up2.career;
  assert.ok(infrastructureBonuses(career.teams.team_licey).homeOffenseBonus > 0);

  const mgmtHtml = renderManagement({ career, section: 'patrocinadores', store: true, logos: {}, sponsorLogos: {} }, esc);
  assert.match(mgmtHtml, /Infraestructura del Club/);
  assert.match(mgmtHtml, /Permisos y Paradas MLB/);
  assert.match(mgmtHtml, /data-act="upgrade-infrastructure"/);
  assert.equal(INFRASTRUCTURE_FACILITIES.length, 3);
});

test('B17.4 (3): Simulación rápida con opciones de delegación y presets en calendario', () => {
  const career = makeCareer('licey');
  const calHtml = renderFmMonthCalendar(career, '2026-10', {}, esc);
  assert.match(calHtml, /data-id="plus-15"/);
  assert.match(calHtml, /data-id="regular-end"/);
  assert.match(calHtml, /name="stopOnInjury"/);
  assert.match(calHtml, /name="stopOnMlbShutdown"/);
  assert.match(calHtml, /name="stopOnTradeOffer"/);

  const sim = simulateFmUntilDate(career, '2026-10-20', new Map(), {
    autoDeliverMondayRosters: true,
    stopOnInjury: true,
    stopOnMlbShutdown: true,
    stopOnTradeOffer: true
  });
  assert.ok(sim.simulatedDays >= 1);
  assert.equal(resolveCurrentCareerDate(sim.career), '2026-10-20');
});

test('B17.4 (4): Todos los 444 jugadores del catálogo tienen edad real en temporada 2026-27', () => {
  const career = makeCareer('licey');
  for(const p of catalog.players){
    const age = playerAgeInSeason(p, career);
    assert.ok(Number.isInteger(age) && age >= 18 && age <= 48, `Edad inválida para ${p.name}: ${age}`);
  }
  for(const name of ['Alexander Cornielle', 'Dane Dunning', 'Ricardo Smith', 'Robinson Canó']){
    const p = catalog.players.find(pl => pl.name === name);
    assert.ok(p, name);
    assert.ok(Number.isInteger(playerAgeInSeason(p, career)), name);
  }
});

test('B17.4 (5): Todos los jugadores de posición están cubiertos en PLAYER_BT_POSITIONS sin falsas alertas OOP', () => {
  for(const p of catalog.players){
    if(p.listedPosition === 'P' || p.listedPosition === 'DH') continue;
    const posToCheck = p.listedPosition === 'OF' ? 'CF' : p.listedPosition === 'IF' ? '2B' : p.listedPosition;
    const fam = positionFamiliarity(p.playerUid, posToCheck);
    assert.notEqual(fam.tier, 'OUT_OF_POSITION', `${p.name} (${p.playerUid}) en ${posToCheck} no debe dar OUT_OF_POSITION`);
    for(const sec of (p.posicionesSecundarias ?? [])){
      if(sec === 'DH' || sec === 'P') continue;
      const secPositions = sec === 'OF' ? ['LF', 'CF', 'RF'] : sec === 'IF' ? ['1B', '2B', '3B', 'SS'] : [sec];
      for(const sp of secPositions){
        const famSec = positionFamiliarity(p.playerUid, sp);
        assert.notEqual(famSec.tier, 'OUT_OF_POSITION', `${p.name} en secundaria ${sp} no debe dar OUT_OF_POSITION`);
      }
    }
  }
  assert.equal(positionFamiliarity('pl_5416880c721a62bbcdaa', 'C').tier, 'PRIMARY');
  assert.equal(positionFamiliarity('pl_9de89e145a6e55498269', '3B').tier, 'SECONDARY');
  assert.equal(positionFamiliarity('pl_32aec73284d658ae3e50', 'RF').tier, 'PRIMARY');
});

test('B17.4 (6): Logos de equipos, LIDOM, medios y perfiles de X vienen precargados en assets', () => {
  const logos = readTeamLogos();
  for(const key of ['team_licey','team_aguilas','team_escogido','team_estrellas','team_gigantes','team_toros','lidom_logo']){
    assert.ok(logos[key], `Falta logo predeterminado: ${key}`);
    const rel = logos[key].replace('./', '');
    assert.ok(readFileSync(new URL('../' + rel, import.meta.url)).length > 0, `Archivo faltante: ${rel}`);
  }
  assert.match(teamLogo(logos, 'team_licey'), /<img class="team-logo" src="\.\/assets\/logos\/team_licey\.jpg"/);
  assert.match(lidomLogo(logos), /<img class="lidom-logo/);

  const avatars = readMediaAvatars();
  for(const key of ['cdn_deportes','listin_diario','luichy_sanchez','enrique_rojas','winter_ball_data']){
    assert.ok(avatars[key], `Falta avatar predeterminado: ${key}`);
    const rel = avatars[key].replace('./', '');
    assert.ok(readFileSync(new URL('../' + rel, import.meta.url)).length > 0, `Archivo faltante: ${rel}`);
  }
  assert.match(renderMediaAvatar('x_licey', avatars, s => s, { teamLogos: logos }), /<img src="\.\/assets\/logos\/team_licey\.jpg"/);
});

test('B17.4 (7): Fotos reales de jugadores precargadas desde ESPN con respaldo SVG', () => {
  const photos = readPlayerPhotos();
  const keys = Object.keys(photos);
  assert.ok(keys.length >= 200, `Se esperaban >=200 fotos de jugadores, hay ${keys.length}`);
  const sample = catalog.players.find(p => photos[p.playerUid]);
  assert.ok(sample);
  const rel = photos[sample.playerUid].replace('./', '');
  assert.ok(readFileSync(new URL('../' + rel, import.meta.url)).length > 3000);
  const html = renderPlayerAvatar({ player: sample, photos });
  assert.match(html, /class="player-avatar-img"/);
});

test('B17.4 (8): Roster semanal con >10 importados permite quitar excedentes y no queda bloqueado', () => {
  let career = makeCareer('escogido');
  const team = career.teams.team_escogido;
  const players = { ...career.players };
  const extraImpUids = [];
  for(let i = 0; i < 12; i++){
    const uid = `pl_test_imp_${i}`;
    players[uid] = { playerUid: uid, name: `Import Test ${i}`, listedPosition: 'OF', legacyRatings: { nationality: 'Importado' } };
    extraImpUids.push(uid);
  }
  const natives = team.candidatePlayerUids.filter(u => players[u]?.legacyRatings?.nationality === 'Nativo');
  const testTeam = { ...team, candidatePlayerUids: [...team.candidatePlayerUids, ...extraImpUids] };
  const brokenWeekly = [...extraImpUids, ...natives.slice(0, 10)];
  const brokenTeam = { ...testTeam, weeklyRosterUids: brokenWeekly, dailyRosterUids: [] };

  // Debe permitir quitar importados aunque siga teniendo >10 (12 -> 11 -> 10)
  const after1 = editRosterLists(brokenTeam, players, { list: 'weekly', playerUid: extraImpUids[0], included: false });
  assert.equal(after1.weeklyRosterUids.length, brokenWeekly.length - 1);
  const after2 = editRosterLists(after1, players, { list: 'weekly', playerUid: extraImpUids[1], included: false });
  assert.equal(after2.weeklyRosterUids.length, brokenWeekly.length - 2);

  // weeklyRosterLockStatus no debe bloquear edición si el roster semanal tiene composición inválida (>10 importados)
  const d1 = career.universe.rosterCalendar[0].date;
  const weekKey = career.universe.rosterCalendar[0].week;
  career = {
    ...career,
    players,
    teams: { ...career.teams, team_escogido: { ...testTeam, rosterPlan: { ...team.rosterPlan, weekly: { [weekKey]: brokenWeekly } } } },
    universe: { ...career.universe, weeklyRosterSubmissions: { [career.universe.seasonLabel]: { [weekKey]: { deliveredAt: weekKey, count: brokenWeekly.length } } } }
  };
  assert.equal(weeklyRosterLockStatus(career, d1).locked, false);
});

test('B17.4 (9): Play by Play no puede saltarse la entrega del roster semanal al cruzar un lunes', () => {
  let career = makeCareer('licey');
  // Domingo 2026-10-18 previo al lunes 2026-10-19
  career = withCareerClock(career, '2026-10-18');
  const gate = checkMondayRosterGateForPlay(career, '2026-10-19');
  assert.equal(gate.blocked, true);
  assert.match(gate.message, /Roster Semanal/);
});
