import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

import {createCareer} from '../js/core/game-state.js';
import {validateState} from '../js/storage/validation.js';
import {CONTRACT_ROLES,playerContractRole} from '../js/league/contract-roles.js';
import {careerPitcherRole} from '../js/league/career-pitcher-roles.js';
import {playerPrimaryPosition} from '../js/league/player-bt-positions.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {awardContractIncentiveBonus,payrollForYear,registerRosterContract} from '../js/league/roster-contracts.js';
import {applyPostGameMorale,playerMoraleValue} from '../js/league/player-morale.js';
import {selectBullpenRelieverByRole} from '../js/league/career-bullpen.js';
import {
  applyMedicalPenaltyToRatings,
  placePlayerOnInjuredList,
  playerMedicalStatus,
  resolveIndisciplineAction
} from '../js/league/medical-engine.js';
import {injuryForDay} from '../js/league/injuries.js';
import {
  buildDepthChartColumns,
  buildDepthChartMatrix,
  moveDepthChartPlayer,
  toggleDepthChartRosterLevel
} from '../js/league/depth-chart.js';
import {renderInjuries} from '../js/ui/injury-screen.js';
import {renderManagement} from '../js/ui/management-screen.js';
import {renderDepthChartScreen} from '../js/ui/depth-chart-screen.js';

const esc = v => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const read = file => JSON.parse(readFileSync(new URL('../data/' + file, import.meta.url), 'utf8'));

function sampleCareer({ withContracts = true } = {}){
  const catalog = read('catalogo_v6_base.json');
  const decisions = read('approved/decisiones_protegidas.json');
  let career = createCareer({
    catalog,
    decisions,
    teamId: 'licey',
    managerName: 'Dirigente B14.32'
  });
  if(withContracts) career = withDefaultLeagueContracts(career);
  return career;
}

test('Bloque 14.32 Part A: 15 hierarchical roles, role-aware morale, bullpen AI, and incentives', () => {
  assert.equal(Object.keys(CONTRACT_ROLES).length, 15);
  const career = sampleCareer({ withContracts: false });
  const teamUid = career.manager.currentTeamUid;
  const team = career.teams[teamUid];
  const batters = team.candidatePlayerUids.filter(uid => career.players[uid].listedPosition !== 'P');
  const starUid = batters[0];
  const depthUid = batters[1];

  let next = registerRosterContract(career, starUid, {
    seasonCount: 1,
    perSeasonPesos: 1500000,
    rolContrato: 'estrella',
    incentives: { weeklyAwardBonus: 50000, seasonAwardBonus: 200000 }
  });
  next = registerRosterContract(next, depthUid, {
    seasonCount: 1,
    perSeasonPesos: 300000,
    rolContrato: 'depth'
  });

  assert.equal(playerContractRole(next.players[starUid]), 'estrella');
  assert.equal(playerContractRole(next.players[depthUid]), 'depth');

  // Simulate 5 games where neither starUid nor depthUid plays
  const fakeMatch = {
    status: 'FINISHED',
    teams: { away: { teamUid: 'team_aguilas' }, home: { teamUid } },
    lineups: { away: [], home: [] },
    activePitchers: { away: null, home: null },
    events: []
  };
  let moralCareer = next;
  for(let d = 1; d <= 5; d++){
    const date = `2025-10-1${d}`;
    moralCareer = applyPostGameMorale(moralCareer, [{ date, match: fakeMatch }], date).career;
  }
  assert.ok(playerMoraleValue(moralCareer.players[starUid]) < playerMoraleValue(next.players[starUid]),
    'Estrella must lose morale when benched repeatedly');
  assert.equal(playerMoraleValue(moralCareer.players[depthUid]), playerMoraleValue(next.players[depthUid]),
    'Depth player must NOT lose morale when on the bench');

  // Bullpen AI by role
  const choices = [
    { playerUid: 'p_lr', rolContrato: 'relevo_largo' },
    { playerUid: 'p_su', rolContrato: 'preparador' },
    { playerUid: 'p_cl', rolContrato: 'cerrador_estelar' },
    { playerUid: 'p_dpt', rolContrato: 'depth_pitcher' }
  ];
  assert.equal(selectBullpenRelieverByRole(choices, { inning: 9, score: { home: 3, away: 2 }, side: 'home' }).playerUid, 'p_cl');
  assert.equal(selectBullpenRelieverByRole(choices, { inning: 8, score: { home: 3, away: 2 }, side: 'home' }).playerUid, 'p_su');
  assert.equal(selectBullpenRelieverByRole(choices, { inning: 6, score: { home: 10, away: 1 }, side: 'home' }).playerUid, 'p_dpt');

  // Incentive payout increases payrollForYear
  const basePayroll = payrollForYear(next.teams[teamUid], 2026);
  const afterBonus = awardContractIncentiveBonus(next, teamUid, starUid, 'weekly', 'w1');
  assert.equal(afterBonus.paid, 50000);
  assert.equal(payrollForYear(afterBonus.career.teams[teamUid], 2026), basePayroll + 50000n);

  // Management UI shows grouped roles and Guia de Roles
  const mgmtHtml = renderManagement({
    career: next,
    dirty: false,
    saving: false,
    store: true,
    logos: {}
  }, esc);
  assert.ok(mgmtHtml.includes('Guía de Roles'));
  assert.ok(mgmtHtml.includes('Bateadores'));
  assert.ok(mgmtHtml.includes('Pitchers Abridores'));
  assert.ok(mgmtHtml.includes('Bullpen (Relevistas y Cerradores)'));
});

test('Bloque 14.32 Part B: Automatic medical engine, questionable vs out, and manual form removed', () => {
  const career = sampleCareer();
  const teamUid = career.manager.currentTeamUid;
  const team = career.teams[teamUid];
  const uid = team.candidatePlayerUids[0];
  const date = '2025-10-15';

  // Manual #injury-form must NOT be rendered
  const injHtml = renderInjuries(team, career.players, { date }, false, false, esc, career);
  assert.ok(!injHtml.includes('id="injury-form"'));
  assert.ok(!injHtml.includes('Registrar baja'));

  // Questionable event: playable (not blocked by injuryForDay) but ratings penalized
  const qCareer = {
    ...career,
    teams: {
      ...career.teams,
      [teamUid]: {
        ...team,
        autoMedicalEvents: [{
          id: 'med_test_q',
          playerUid: uid,
          teamUid,
          kind: 'injury',
          tier: 'leve',
          severity: 'questionable',
          title: 'Sobrecarga leve',
          startDate: date,
          returnDate: '2025-10-18',
          penaltyPct: 0.20,
          autoMedical: true
        }]
      }
    }
  };
  const qStatus = playerMedicalStatus(qCareer.teams[teamUid], uid, date, qCareer);
  assert.equal(qStatus.status, 'questionable');
  assert.equal(injuryForDay(qCareer.teams[teamUid], uid, date, qCareer), undefined);

  const penalized = applyMedicalPenaltyToRatings({ contact: 80, power: 70 }, uid, qCareer.teams[teamUid], date, qCareer);
  assert.equal(penalized.contact, 64);
  assert.equal(penalized.power, 56);

  // Sending Questionable player to IL blocks them and preserves validateState
  const ilCareer = placePlayerOnInjuredList(qCareer, uid, date);
  assert.equal(playerMedicalStatus(ilCareer.teams[teamUid], uid, date, ilCareer).status, 'out');
  assert.ok(injuryForDay(ilCareer.teams[teamUid], uid, date, ilCareer));
  const catalog = read('catalogo_v6_base.json');
  const decisions = read('approved/decisiones_protegidas.json');
  assert.equal(validateState(ilCareer, { catalog, decisions }).ok, true);

  // Indiscipline resolution updates morale and resolves message
  const indCareer = {
    ...career,
    universe: {
      ...career.universe,
      inbox: {
        messages: [{
          id: 'msg_ind_1',
          date,
          category: 'staff',
          read: false,
          resolved: false,
          indisciplineEvent: { id: 'ev1', playerUid: uid, teamUid, status: 'pending', finePesos: 40000 }
        }]
      }
    }
  };
  const fined = resolveIndisciplineAction(indCareer, 'msg_ind_1', 'fine');
  assert.equal(fined.universe.inbox.messages[0].resolved, true);
  assert.equal(fined.teams[teamUid].disciplinaryFinesPesos, 40000);
});

test('Bloque 14.32 Part C: Interactive Depth Chart matrix, priority reorder, and roster toggle', () => {
  const career = sampleCareer();
  const teamUid = career.manager.currentTeamUid;
  const date = career.universe.rosterCalendar[0]?.date ?? '2025-10-15';

  const matrix = buildDepthChartMatrix(career, teamUid, date);
  assert.equal(matrix.rows.length, 11);
  assert.ok(matrix.levels.includes('ACTIVO'));
  assert.ok(matrix.levels.includes('IL'));

  const ssCol = matrix.columns.SS;
  if(ssCol.length >= 2){
    const secondUid = ssCol[1].playerUid;
    const moved = moveDepthChartPlayer(career, 'SS', secondUid, 'up');
    const afterCols = buildDepthChartColumns(moved, teamUid, date);
    assert.equal(afterCols.SS[0].playerUid, secondUid);
  }

  const targetUid = career.teams[teamUid].candidatePlayerUids[0];
  const toggled = toggleDepthChartRosterLevel(career, targetUid, date, 'ACTIVO');
  assert.ok(toggled.teams[teamUid].rosterPlan.daily[date].includes(targetUid));

  const html = renderDepthChartScreen({ career, rosterDate: date, logos: {} }, esc);
  assert.ok(html.includes('Matriz Posición × Nivel'));
  assert.ok(html.includes('Guía de Roles'));
  assert.ok(html.includes('Orden de Profundidad por Posición'));
});

test('Bloque 14.33: PlayBall RD pitcher roles, zero generic OF, Escogido OF coverage, and Vidal Bruján Depth Chart', () => {
  const career = sampleCareer({ withContracts: true });

  // 1. Sauryn Lao must be ace/starter, never cerrador_estelar
  const lao = Object.values(career.players).find(p => p.name === 'Sauryn Lao');
  assert.ok(lao);
  assert.equal(careerPitcherRole(lao.playerUid), 'SP');
  assert.equal(playerContractRole(lao), 'ace');

  // Stale saved rolContrato on Sauryn Lao auto-repairs on read and via withDefaultLeagueContracts
  const staleCareer = {
    ...career,
    players: { ...career.players, [lao.playerUid]: { ...lao, rolContrato: 'cerrador_estelar' } }
  };
  assert.equal(playerContractRole(staleCareer.players[lao.playerUid]), 'ace');
  const repaired = withDefaultLeagueContracts(staleCareer);
  assert.equal(repaired.players[lao.playerUid].rolContrato, 'ace');

  // 2. All PlayBall RD SP pitchers map to starter group; all RP pitchers map to bullpen (never starter or cerrador_estelar)
  for(const p of Object.values(career.players)){
    if(p.listedPosition !== 'P') continue;
    const pb = careerPitcherRole(p.playerUid);
    const role = playerContractRole(p);
    if(pb === 'SP') assert.equal(CONTRACT_ROLES[role].group, 'starter', `${p.name} SP must be starter`);
    if(pb === 'RP'){
      assert.equal(CONTRACT_ROLES[role].group, 'bullpen', `${p.name} RP must be bullpen`);
      assert.notEqual(role, 'cerrador_estelar', `${p.name} RP must not default to cerrador_estelar`);
    }
  }

  // 3. Zero players in catalog have playerPrimaryPosition === 'OF'
  for(const p of Object.values(career.players)){
    assert.notEqual(playerPrimaryPosition(p), 'OF', `${p.name} should have specific LF/CF/RF instead of OF`);
  }

  // 4. Escogido has LF, CF, and RF coverage in Depth Chart
  const escMatrix = buildDepthChartMatrix(career, 'team_escogido', '');
  for(const pos of ['LF', 'CF', 'RF']){
    const row = escMatrix.rows.find(r => r.position === pos);
    assert.ok(row && row.healthyTotal >= 2, `Escogido ${pos} should have >=2 players, got ${row?.healthyTotal}`);
  }

  // 5. Vidal Bruján is primary 2B and appears in 2B, 3B, SS, LF, CF, RF even on legacy save without posicionesSecundarias
  const brujan = Object.values(career.players).find(p => p.name === 'Vidal Bruján');
  assert.ok(brujan);
  assert.equal(playerPrimaryPosition(brujan), '2B');
  const legacyCareer = {
    ...career,
    players: {
      ...career.players,
      [brujan.playerUid]: { ...brujan, posicionesSecundarias: undefined }
    }
  };
  const escCols = buildDepthChartColumns(legacyCareer, 'team_escogido', '');
  assert.ok(escCols['2B'].find(x => x.playerUid === brujan.playerUid)?.isPrimary === true);
  for(const secPos of ['3B', 'SS', 'LF', 'CF', 'RF']){
    const found = escCols[secPos].find(x => x.playerUid === brujan.playerUid);
    assert.ok(found && found.isPrimary === false, `Bruján must appear as secondary in ${secPos}`);
  }
});
