import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

import {createCareer} from '../js/core/game-state.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {editDatedRoster} from '../js/league/roster-planning.js';
import {playCareerGame} from '../js/league/career-games.js';
import {
  getUnifiedLineup,
  reorderBattingOrder,
  substituteLineupFromBench,
  swapLineupFieldPositions
} from '../js/league/lineup-manager.js';
import {
  assignBullpenPitcherRole,
  getBullpenByRoles,
  getStartingRotation,
  setRotationSlot
} from '../js/league/pitching-manager.js';
import {
  confirmWeeklyRosterDelivery,
  replaceInjuredOnWeeklyRoster,
  weeklyRosterLockStatus
} from '../js/league/weekly-roster-gate.js';
import {renderLineupsScreen} from '../js/ui/lineups-screen.js';
import {renderPitchingScreen} from '../js/ui/pitching-screen.js';
import {renderRosters} from '../js/ui/roster-screen.js';

const esc = v => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const read = file => JSON.parse(readFileSync(new URL('../data/' + file, import.meta.url), 'utf8'));

function sampleCareerWithWeekly(){
  const catalog = read('catalogo_v6_base.json');
  const decisions = read('approved/decisiones_protegidas.json');
  let career = createCareer({
    catalog,
    decisions,
    teamId: 'licey',
    managerName: 'Dirigente B14.34'
  });
  career = withDefaultLeagueContracts(career);
  const firstDate = career.universe.rosterCalendar[0].date;
  career = completeCareerRosters(career, { date: firstDate }).career;
  return { career, firstDate };
}

test('Bloque 14.34 (1): 2D diamond field swap, bench substitution, batting order reorder & UI render', () => {
  const { career, firstDate } = sampleCareerWithWeekly();
  const before = getUnifiedLineup(career, 'team_licey', firstDate);
  assert.equal(before.slots.length, 9);
  assert.ok(before.bench.length > 0);

  const ssSlot = before.slots.find(s => s.position === 'SS');
  const secondBaseSlot = before.slots.find(s => s.position === '2B');
  const swapped = swapLineupFieldPositions(career, 'SS', '2B', firstDate);
  const afterSwap = getUnifiedLineup(swapped, 'team_licey', firstDate);
  assert.equal(afterSwap.slots.find(s => s.position === 'SS').playerUid, secondBaseSlot.playerUid);
  assert.equal(afterSwap.slots.find(s => s.position === '2B').playerUid, ssSlot.playerUid);

  const benchPlayer = afterSwap.bench[0];
  const subbed = substituteLineupFromBench(swapped, 'DH', benchPlayer.playerUid, firstDate);
  const afterSub = getUnifiedLineup(subbed, 'team_licey', firstDate);
  assert.equal(afterSub.slots.find(s => s.position === 'DH').playerUid, benchPlayer.playerUid);

  const firstUid = afterSub.slots[0].playerUid;
  const reordered = reorderBattingOrder(subbed, 0, 2, firstDate);
  const afterOrder = getUnifiedLineup(reordered, 'team_licey', firstDate);
  assert.equal(afterOrder.slots[2].playerUid, firstUid);

  const html = renderLineupsScreen({ career: reordered, rosterDate: firstDate, logos: {} }, esc);
  assert.ok(html.includes('Terreno de Béisbol 2D (Drag &amp; Drop)'));
  assert.ok(html.includes('Orden al Bate (1–9)'));
  assert.ok(html.includes('Estrategia de robos'));
  assert.ok(html.includes('data-act="nav" data-id="inbox"'));
});

test('Bloque 14.34 (2): Starting rotation SP1-SP5 projects calendar rivals and auto-rotates after game', () => {
  const { career, firstDate } = sampleCareerWithWeekly();
  const rotBefore = getStartingRotation(career, 'team_licey', firstDate);
  assert.equal(rotBefore.slots.length, 5);
  assert.ok(rotBefore.slots.every(s => s.playerUid && s.projectedGame?.opponentName));

  // Simulate the first game; the pitcher who started must move to SP5 (end of rotation)
  const afterGame = playCareerGame(career, firstDate);
  const lastGame = afterGame.universe.games.at(-1).match;
  const ownSide = lastGame.teams.home.teamUid === 'team_licey' ? 'home' : 'away';
  const usedStarter = lastGame.teams[ownSide].pitcherUid;

  const rotAfter = afterGame.teams.team_licey.startingRotationUids;
  assert.ok(Array.isArray(rotAfter) && rotAfter.length === 5);
  assert.equal(rotAfter[4], usedStarter);

  const html = renderPitchingScreen({ career: afterGame, rosterDate: firstDate, section: 'rotacion', logos: {} }, esc);
  assert.ok(html.includes('Rotación Abridora (SP1 – SP5)'));
  assert.ok(html.includes('Próximo rival proyectado'));
});

test('Bloque 14.34 (3): Bullpen groups by hierarchical roles and displays real-time Stamina', () => {
  const { career, firstDate } = sampleCareerWithWeekly();
  const team = career.teams.team_licey;
  const bpBefore = getBullpenByRoles(career, 'team_licey', firstDate);
  assert.equal(bpBefore.groups.length, 5);
  assert.deepEqual(bpBefore.groups.map(g => g.id), [
    'relevo_largo',
    'situacional_intermedio',
    'preparador',
    'cerrador_estelar',
    'depth'
  ]);
  assert.ok(bpBefore.totalRelievers > 0);

  // Pick a reliever and simulate 45 pitches yesterday -> real-time stamina < 100%
  const sampleReliever = bpBefore.groups.flatMap(g => g.pitchers)[0];
  assert.ok(sampleReliever);
  const prevDate = new Date(Date.parse(firstDate + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10);
  const fatiguedCareer = {
    ...career,
    teams: {
      ...career.teams,
      team_licey: {
        ...team,
        rosterPlan: {
          ...team.rosterPlan,
          pitchingWorkload: { [prevDate]: { [sampleReliever.playerUid]: 45 } }
        }
      }
    }
  };
  const bpFatigued = getBullpenByRoles(fatiguedCareer, 'team_licey', firstDate);
  const found = bpFatigued.groups.flatMap(g => g.pitchers).find(p => p.playerUid === sampleReliever.playerUid);
  assert.ok(found.stamina.pct < 100, `Expected stamina < 100%, got ${found.stamina.pct}`);

  const html = renderPitchingScreen({ career: fatiguedCareer, rosterDate: firstDate, section: 'bullpen', logos: {} }, esc);
  assert.ok(html.includes('Bullpen por Roles Jerárquicos'));
  assert.ok(html.includes('Relevistas Largos'));
  assert.ok(html.includes('Cerrador Estelar'));
});

test('Bloque 14.34 (4): Strict Weekly Roster eligibility blocks reserve/non-weekly players from Lineup, Rotation & Bullpen', () => {
  const { career, firstDate } = sampleCareerWithWeekly();
  const team = career.teams.team_licey;
  const round = career.universe.rosterCalendar[0];
  const weeklySet = new Set(team.rosterPlan.weekly[round.week]);

  const nonWeeklyBatter = team.candidatePlayerUids.find(uid => !weeklySet.has(uid) && career.players[uid].listedPosition !== 'P');
  const nonWeeklyPitcher = team.candidatePlayerUids.find(uid => !weeklySet.has(uid) && career.players[uid].listedPosition === 'P');

  if(nonWeeklyBatter){
    assert.throws(() => substituteLineupFromBench(career, 'DH', nonWeeklyBatter, firstDate), /Roster Semanal/);
  }
  if(nonWeeklyPitcher){
    assert.throws(() => setRotationSlot(career, 0, nonWeeklyPitcher, firstDate), /Roster Semanal/);
    assert.throws(() => assignBullpenPitcherRole(career, nonWeeklyPitcher, 'preparador', firstDate), /Roster Semanal/);
  }
});

test('Bloque 14.34 (5): Strict Weekly Roster Lock after Monday / mid-week, with single medical replacement exception', () => {
  const { career, firstDate } = sampleCareerWithWeekly();
  const round = career.universe.rosterCalendar[0];
  const weekKey = round.week;
  const weeklyList = career.teams.team_licey.rosterPlan.weekly[weekKey];
  const reservePlayer = career.teams.team_licey.candidatePlayerUids.find(uid => !weeklyList.includes(uid));

  // Confirm Monday weekly roster delivery -> locks mid-week edits (e.g. Wednesday)
  const delivered = confirmWeeklyRosterDelivery(career, firstDate);
  const wednesday = new Date(Date.parse(weekKey + 'T00:00:00Z') + 2 * 86400000).toISOString().slice(0, 10);
  const lockStatus = weeklyRosterLockStatus(delivered, firstDate, wednesday);
  assert.equal(lockStatus.locked, true);

  assert.throws(
    () => editDatedRoster(delivered, [], firstDate, { list: 'weekly', playerUid: reservePlayer, included: true }, { currentDate: wednesday }),
    /Roster Semanal bloqueado hasta el próximo lunes/
  );

  // Add a severe ('out') injury to one weekly player -> medical replacement is allowed once
  const injuredUid = weeklyList[0];
  const withInjury = {
    ...delivered,
    teams: {
      ...delivered.teams,
      team_licey: {
        ...delivered.teams.team_licey,
        autoMedicalEvents: [{
          id: 'med_lock_test',
          playerUid: injuredUid,
          teamUid: 'team_licey',
          kind: 'injury',
          tier: 'grave',
          severity: 'out',
          title: 'Desgarro muscular',
          startDate: firstDate,
          returnDate: '2026-11-25',
          autoMedical: true
        }]
      }
    }
  };
  const swapped = replaceInjuredOnWeeklyRoster(withInjury, firstDate, injuredUid, reservePlayer, wednesday);
  const nextWeekly = swapped.teams.team_licey.rosterPlan.weekly[weekKey];
  assert.ok(!nextWeekly.includes(injuredUid));
  assert.ok(nextWeekly.includes(reservePlayer));

  const rosterHtml = renderRosters({ career: withInjury, rosterDate: firstDate, store: true, logos: {} }, esc);
  assert.ok(rosterHtml.includes('Roster Semanal bloqueado hasta el próximo lunes'));
  assert.ok(rosterHtml.includes('Aplicar sustitución médica'));
});
