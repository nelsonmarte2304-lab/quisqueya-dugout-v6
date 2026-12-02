import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

import {createCareer} from '../js/core/game-state.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {validateState} from '../js/storage/validation.js';
import {
  effectivePlayerRating,
  buildMatchDynamicRatingsMap,
  officialPitchProfile,
  officialContactProfile
} from '../js/engine/career-attributes-official.js';
import {tradePlayerOvr, assessTradeDraft} from '../js/league/trade-evaluation.js';
import {editBattingLineup} from '../js/league/batting-lineups.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {inheritDailyRosterForDate} from '../js/league/daily-roster-sticky.js';
import {placePlayerOnInjuredList} from '../js/league/medical-engine.js';
import {isImportPlayer} from '../js/league/rosters.js';

const read = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const review = new Map(read('revision_roster_b35.json').jugadores.map(row => [row.id, row]));

function makeCareer(teamId = 'licey'){
  return withDefaultLeagueContracts(
    createCareer({ managerName: 'Dirigente B25', teamId, catalog, decisions })
  );
}

test('B25 (1): effectivePlayerRating resuelve detailedAttributes de novatos, parallelOvrBoost y perfil del motor', () => {
  const career = makeCareer('licey');
  const licey = career.teams.team_licey;

  // 1) Prospecto del catálogo con parallelOvrBoost positivo
  const batterUid = licey.candidatePlayerUids.find(u => career.players[u]?.listedPosition !== 'P');
  const pitcherUid = licey.candidatePlayerUids.find(u => career.players[u]?.listedPosition === 'P');
  assert.ok(batterUid && pitcherUid);

  const basePow = effectivePlayerRating(career, batterUid, 'POW');
  const baseK9 = effectivePlayerRating(career, pitcherUid, 'K9');
  assert.ok(Number.isFinite(basePow) && Number.isFinite(baseK9));

  career.players[batterUid] = { ...career.players[batterUid], parallelOvrBoost: 6 };
  career.players[pitcherUid] = { ...career.players[pitcherUid], parallelOvrBoost: 5 };

  assert.equal(effectivePlayerRating(career, batterUid, 'POW'), Math.min(99, basePow + 6));
  assert.equal(effectivePlayerRating(career, pitcherUid, 'K9'), Math.min(99, baseK9 + 5));

  // 2) Novato / FA con detailedAttributes (sin entrada en officialAttributes)
  const rookieUid = 'rookie_b25_test';
  career.players[rookieUid] = {
    playerUid: rookieUid,
    name: 'Novato Prueba',
    listedPosition: 'SS',
    detailedAttributes: { CON: 78, POW: 82, DIS: 74, VEL_RUN: 80, FLD: 76 }
  };
  licey.candidatePlayerUids.push(rookieUid);

  assert.equal(effectivePlayerRating(career, rookieUid, 'POW'), 82);
  assert.equal(effectivePlayerRating(career, rookieUid, 'CON'), 78);

  // Clamping [20, 99]
  career.players[rookieUid].parallelOvrBoost = 30;
  assert.equal(effectivePlayerRating(career, rookieUid, 'POW'), 99);

  // 3) Mapa compacto de partido refleja tanto boost como detailedAttributes en perfiles del motor
  const dynMap = buildMatchDynamicRatingsMap(career, ['team_licey']);
  assert.ok(dynMap && dynMap[batterUid] && dynMap[pitcherUid] && dynMap[rookieUid]);

  const baseContact = officialContactProfile(batterUid, null);
  const boostedContact = officialContactProfile(batterUid, dynMap);
  assert.ok(boostedContact.exitVelocityAdjustment >= baseContact.exitVelocityAdjustment);

  const rookieContact = officialContactProfile(rookieUid, dynMap);
  assert.ok(rookieContact.exitVelocityAdjustment > 0, 'El novato con POW=99 debe ganar ajuste positivo de velocidad de salida');

  const basePitch = officialPitchProfile(batterUid, pitcherUid, null);
  const dynPitch = officialPitchProfile(rookieUid, pitcherUid, dynMap);
  assert.notEqual(dynPitch.outsideSwing, basePitch.outsideSwing);
});

test('B25 (2): tradePlayerOvr y assessTradeDraft reflejan parallelOvrBoost sin romper compatibilidad 1-arg', () => {
  const career = makeCareer('licey');
  const licey = career.teams.team_licey;
  const aguilas = career.teams.team_aguilas;

  const offeredUid = licey.candidatePlayerUids.find(u => !isImportPlayer(career.players[u]) && tradePlayerOvr(u) !== null);
  const requestedUid = aguilas.candidatePlayerUids.find(u => !isImportPlayer(career.players[u]) && tradePlayerOvr(u) !== null);
  assert.ok(offeredUid && requestedUid);

  const baseOvr = tradePlayerOvr(offeredUid);
  assert.equal(tradePlayerOvr(offeredUid, career), baseOvr);

  career.players[offeredUid] = { ...career.players[offeredUid], parallelOvrBoost: 7 };
  assert.equal(tradePlayerOvr(offeredUid, career), Math.min(99, baseOvr + 7));

  licey.tradeDraft = { offeredUids: [offeredUid], requestedUids: [requestedUid] };
  const evalRes = assessTradeDraft(career, licey);
  assert.equal(evalRes.offeredScore, Math.min(99, baseOvr + 7));
});

test('B25 (3): fillLineup y completeCareerRosters respetan el orden configurado en team.depthChartOrder', () => {
  let career = makeCareer('licey');
  const d1 = career.universe.rosterCalendar[0].date;

  // Buscar 2 receptores nativos en Licey
  const catchers = career.teams.team_licey.candidatePlayerUids
    .filter(u => career.players[u]?.listedPosition === 'C' && !career.players[u]?.retired);
  assert.ok(catchers.length >= 2, 'Licey debe tener al menos 2 receptores');

  // Invertir su orden alfabético en depthChartOrder['C']
  const sortedAlpha = [...catchers].sort((a, b) => career.players[a].name.localeCompare(career.players[b].name, 'es'));
  const preferredFirst = sortedAlpha[1];
  const preferredSecond = sortedAlpha[0];
  career.teams.team_licey.depthChartOrder = { C: [preferredFirst, preferredSecond] };

  career = completeCareerRosters(career, { date: d1, reviewByUid: review }).career;
  assert.ok(career.teams.team_licey.rosterPlan.daily[d1].includes(preferredFirst), 'El #1 del Depth Chart debe quedar en el Roster Diario');

  career = editBattingLineup(career, d1, { type: 'fill' });
  const cSlot = career.teams.team_licey.rosterPlan.battingLineups[d1].find(s => s.position === 'C');
  assert.equal(cSlot?.playerUid, preferredFirst, 'fillLineup debe asignar como titular al #1 del Depth Chart');
});

test('B25 (4): inheritDailyRosterForDate y placePlayerOnInjuredList activan al #2 del Depth Chart al lesionarse el #1', () => {
  let career = makeCareer('licey');
  const d1 = career.universe.rosterCalendar[0].date;
  const d2 = career.universe.rosterCalendar[1].date;

  const catchers = career.teams.team_licey.candidatePlayerUids
    .filter(u => career.players[u]?.listedPosition === 'C' && !career.players[u]?.retired && !isImportPlayer(career.players[u]));
  assert.ok(catchers.length >= 2, 'Licey debe tener al menos 2 receptores nativos');

  const starterC = catchers[0];
  const backupC = catchers[1];
  career.teams.team_licey.depthChartOrder = { C: [starterC, backupC] };

  career = completeCareerRosters(career, { date: d1, reviewByUid: review }).career;
  const wk = career.universe.rosterCalendar[0].week;

  // Asegurar que backupC esté en el semanal de d1 pero NO en el diario de d1
  if(!career.teams.team_licey.rosterPlan.weekly[wk].includes(backupC)){
    career.teams.team_licey.rosterPlan.weekly[wk].push(backupC);
  }
  career.teams.team_licey.rosterPlan.daily[d1] = career.teams.team_licey.rosterPlan.daily[d1].filter(u => u !== backupC);
  if(!career.teams.team_licey.rosterPlan.daily[d1].includes(starterC)){
    career.teams.team_licey.rosterPlan.daily[d1].push(starterC);
  }

  // Enviar a starterC a Lista de Lesionados en d1 -> debe activar automáticamente a backupC en daily[d1]
  const afterIl = placePlayerOnInjuredList(career, starterC, d1);
  assert.equal(afterIl.teams.team_licey.rosterPlan.daily[d1].includes(starterC), false);
  assert.equal(afterIl.teams.team_licey.rosterPlan.daily[d1].includes(backupC), true, 'Debe activar al #2 del Depth Chart al pasar #1 a IL');

  // También probar inheritDailyRosterForDate cuando #1 está lesionado para d2
  career.teams.team_licey.autoMedicalEvents = [{
    id: 'med_d2_test',
    playerUid: starterC,
    teamUid: 'team_licey',
    kind: 'injury',
    tier: 'leve',
    severity: 'out',
    title: 'Lesión prueba d2',
    startDate: d2,
    returnDate: '2026-12-01',
    penaltyPct: 0,
    autoMedical: true
  }];
  const inherited = inheritDailyRosterForDate(career, d2, { reviewByUid: review });
  assert.equal(inherited.career.teams.team_licey.rosterPlan.daily[d2].includes(starterC), false);
  assert.equal(inherited.career.teams.team_licey.rosterPlan.daily[d2].includes(backupC), true, 'inheritDailyRosterForDate debe activar al #2 del Depth Chart');
  assert.ok(inherited.alerts.some(a => a.includes('Reemplazo automático (Depth Chart')));

  const v = validateState(inherited.career, { catalog, decisions });
  assert.equal(v.ok, true, v.errors.map(e => e.message).join('; '));
});
