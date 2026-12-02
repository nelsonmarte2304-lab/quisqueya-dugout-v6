import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

import {createCareer} from '../js/core/game-state.js';
import {RULES} from '../js/core/rules.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {prepareCareerGame} from '../js/league/career-games.js';
import {applyLineupDrop,getUnifiedLineup} from '../js/league/lineup-manager.js';
import {confirmWeeklyRosterDelivery} from '../js/league/weekly-roster-gate.js';
import {validateState} from '../js/storage/validation.js';
import {renderLineupsScreen} from '../js/ui/lineups-screen.js';

const esc = v => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const read = file => JSON.parse(readFileSync(new URL('../data/' + file, import.meta.url), 'utf8'));

function sampleCareerWithWeekly(){
  const catalog = read('catalogo_v6_base.json');
  const decisions = read('approved/decisiones_protegidas.json');
  let career = createCareer({
    catalog,
    decisions,
    teamId: 'licey',
    managerName: 'Dirigente B14.35'
  });
  career = withDefaultLeagueContracts(career);
  const firstDate = career.universe.rosterCalendar[0].date;
  career = completeCareerRosters(career, { date: firstDate }).career;
  return { career, firstDate, catalog, decisions };
}

test('Bloque 14.35 (1): Drag-and-drop reorders batting order (1ro a 4to) and passes save validation', () => {
  const { career, firstDate, catalog, decisions } = sampleCareerWithWeekly();
  const before = getUnifiedLineup(career, 'team_licey', firstDate);
  const firstSlot = before.slots[0];
  const fourthSlot = before.slots[3];

  const dropRes = applyLineupDrop(
    career,
    { kind: 'order', index: 0, pos: firstSlot.position, playerUid: firstSlot.playerUid },
    { kind: 'order', index: 3, pos: fourthSlot.position, playerUid: fourthSlot.playerUid },
    firstDate
  );

  assert.equal(dropRes.changed, true);
  assert.equal(dropRes.action, 'reorder-batting-order');

  const after = getUnifiedLineup(dropRes.career, 'team_licey', firstDate);
  assert.equal(after.slots[3].playerUid, firstSlot.playerUid);
  assert.equal(after.slots[3].order, 4);

  const team = dropRes.career.teams.team_licey;
  assert.equal(team.generalLineup[3].playerUid, firstSlot.playerUid);
  assert.equal(team.rosterPlan.battingLineups[firstDate][3].playerUid, firstSlot.playerUid);

  const check = validateState(dropRes.career, { catalog, decisions });
  assert.equal(check.ok, true, check.errors.map(e => e.message).join('; '));
});

test('Bloque 14.35 (2): Drag-and-drop on 2D diamond swaps defensive positions (CF <-> LF) in model and UI', () => {
  const { career, firstDate, catalog, decisions } = sampleCareerWithWeekly();
  const before = getUnifiedLineup(career, 'team_licey', firstDate);
  const cfSlot = before.slots.find(s => s.position === 'CF');
  const lfSlot = before.slots.find(s => s.position === 'LF');
  assert.ok(cfSlot && lfSlot);

  const dropRes = applyLineupDrop(
    career,
    { kind: 'field', pos: 'CF', index: cfSlot.index, playerUid: cfSlot.playerUid },
    { kind: 'field', pos: 'LF', index: lfSlot.index, playerUid: lfSlot.playerUid },
    firstDate
  );

  assert.equal(dropRes.changed, true);
  assert.equal(dropRes.action, 'swap-field-positions');

  const after = getUnifiedLineup(dropRes.career, 'team_licey', firstDate);
  assert.equal(after.slots.find(s => s.position === 'LF').playerUid, cfSlot.playerUid);
  assert.equal(after.slots.find(s => s.position === 'CF').playerUid, lfSlot.playerUid);

  const team = dropRes.career.teams.team_licey;
  assert.equal(team.generalLineup.find(s => s.position === 'LF').playerUid, cfSlot.playerUid);
  assert.equal(team.rosterPlan.battingLineups[firstDate].find(s => s.position === 'LF').playerUid, cfSlot.playerUid);

  const html = renderLineupsScreen({ career: dropRes.career, rosterDate: firstDate, logos: {} }, esc);
  assert.ok(html.includes(`data-drag-kind="field" data-drop-kind="field" data-drag-pos="LF" data-drop-pos="LF" data-drag-index="${after.slots.find(s => s.position === 'LF').index}" data-player-uid="${cfSlot.playerUid}"`));
  assert.ok(html.includes(`data-drag-kind="order" data-drop-kind="order"`));

  const check = validateState(dropRes.career, { catalog, decisions });
  assert.equal(check.ok, true, check.errors.map(e => e.message).join('; '));
});

test('Bloque 14.35 (3): Drag-and-drop bench substitution persists even with full daily roster and supports lineup-to-bench', () => {
  const { career, firstDate, catalog, decisions } = sampleCareerWithWeekly();
  const team = career.teams.team_licey;
  const round = career.universe.rosterCalendar[0];
  const weeklyUids = team.rosterPlan.weekly[round.week];
  const before = getUnifiedLineup(career, 'team_licey', firstDate);
  assert.ok(before.bench.length >= 2);

  // Fill daily roster up to RULES.dailyRosterMax with weekly players
  const starterAndLineup = new Set([
    ...before.slots.map(s => s.playerUid).filter(Boolean),
    team.rosterPlan.startingPitchers?.[firstDate]
  ].filter(Boolean));
  const fullDaily = [...starterAndLineup];
  for (const uid of weeklyUids) {
    if (fullDaily.length >= RULES.dailyRosterMax) break;
    if (!fullDaily.includes(uid) && uid !== before.bench[0].playerUid && uid !== before.bench[1].playerUid) {
      fullDaily.push(uid);
    }
  }
  const fullDailyCareer = {
    ...career,
    teams: {
      ...career.teams,
      team_licey: {
        ...team,
        rosterPlan: {
          ...team.rosterPlan,
          daily: { ...team.rosterPlan.daily, [firstDate]: fullDaily }
        }
      }
    }
  };

  const targetSlot = before.slots[5];
  const benchIn = before.bench[0];
  const dropIn = applyLineupDrop(
    fullDailyCareer,
    { kind: 'bench', playerUid: benchIn.playerUid },
    { kind: 'order', index: 5, pos: targetSlot.position, playerUid: targetSlot.playerUid },
    firstDate
  );

  assert.equal(dropIn.changed, true);
  assert.equal(dropIn.action, 'substitute-from-bench');

  const afterIn = getUnifiedLineup(dropIn.career, 'team_licey', firstDate);
  assert.equal(afterIn.slots[5].playerUid, benchIn.playerUid);
  assert.ok(afterIn.bench.some(b => b.playerUid === targetSlot.playerUid));
  assert.ok(dropIn.career.teams.team_licey.rosterPlan.daily[firstDate].length <= RULES.dailyRosterMax);

  const checkIn = validateState(dropIn.career, { catalog, decisions });
  assert.equal(checkIn.ok, true, checkIn.errors.map(e => e.message).join('; '));

  // Now drag from lineup slot to bench item
  const benchIn2 = afterIn.bench.find(b => b.playerUid !== targetSlot.playerUid) ?? afterIn.bench[0];
  const dropOut = applyLineupDrop(
    dropIn.career,
    { kind: 'field', pos: targetSlot.position, index: 5, playerUid: benchIn.playerUid },
    { kind: 'bench', playerUid: benchIn2.playerUid },
    firstDate
  );
  assert.equal(dropOut.changed, true);
  assert.equal(dropOut.action, 'substitute-to-bench');
  const afterOut = getUnifiedLineup(dropOut.career, 'team_licey', firstDate);
  assert.equal(afterOut.slots[5].playerUid, benchIn2.playerUid);
  assert.ok(afterOut.bench.some(b => b.playerUid === benchIn.playerUid));
});

test('Bloque 14.35 (4): Out-of-position critical warning, weekly lock enforcement, and game prep persistence', () => {
  const { career, firstDate } = sampleCareerWithWeekly();
  const before = getUnifiedLineup(career, 'team_licey', firstDate);

  // Move CF (outfielder) into C (catcher) -> CRITICAL out-of-position warning
  const cfSlot = before.slots.find(s => s.position === 'CF');
  const cSlot = before.slots.find(s => s.position === 'C');
  assert.ok(cfSlot && cSlot);

  const oopRes = applyLineupDrop(
    career,
    { kind: 'field', pos: 'CF', index: cfSlot.index, playerUid: cfSlot.playerUid },
    { kind: 'field', pos: 'C', index: cSlot.index, playerUid: cSlot.playerUid },
    firstDate
  );
  assert.equal(oopRes.changed, true);
  assert.ok(oopRes.warning);
  assert.equal(oopRes.warning.severity, 'CRITICAL');

  const html = renderLineupsScreen({ career: oopRes.career, rosterDate: firstDate, logos: {} }, esc);
  assert.ok(html.includes('lineup-validation-alert is-critical'));
  assert.ok(html.includes('out-of-pos-critical'));

  // Weekly lock blocks edits when enforceWeeklyLock is true, and non-weekly batters are always blocked
  const round = career.universe.rosterCalendar[0];
  const weeklySet = new Set(career.teams.team_licey.rosterPlan.weekly[round.week]);
  const reserveBatter = career.teams.team_licey.candidatePlayerUids.find(
    uid => !weeklySet.has(uid) && career.players[uid].listedPosition !== 'P'
  );
  const delivered = confirmWeeklyRosterDelivery(oopRes.career, firstDate);
  assert.throws(
    () => applyLineupDrop(delivered, { kind: 'order', index: 0, pos: before.slots[0].position }, { kind: 'order', index: 1, pos: before.slots[1].position }, firstDate, { enforceWeeklyLock: true }),
    /Roster Semanal bloqueado hasta el próximo lunes/
  );
  if (reserveBatter) {
    assert.throws(
      () => applyLineupDrop(delivered, { kind: 'bench', playerUid: reserveBatter }, { kind: 'order', index: 0, pos: before.slots[0].position }, firstDate),
      /Roster Semanal bloqueado hasta el próximo lunes/
    );
  }

  // Simulate entering a game when battingLineups[firstDate] is cleared: generalLineup must be honored
  const teamAfter = oopRes.career.teams.team_licey;
  const clearedDailyLineupCareer = {
    ...oopRes.career,
    teams: {
      ...oopRes.career.teams,
      team_licey: {
        ...teamAfter,
        rosterPlan: {
          ...teamAfter.rosterPlan,
          battingLineups: {}
        }
      }
    }
  };
  const preview = prepareCareerGame(clearedDailyLineupCareer, firstDate, new Map());
  const ownClub = preview.clubs.home.teamUid === 'team_licey' ? preview.clubs.home : preview.clubs.away;
  assert.equal(ownClub.lineup.find(s => s.position === 'C').playerUid, cfSlot.playerUid);
});
