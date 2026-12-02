import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

import {createCareer} from '../js/core/game-state.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {playCareerRound} from '../js/league/career-games.js';
import {advanceCalendarSeason} from '../js/league/calendar-seasons.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
import {pitcherPitchCounts} from '../js/engine/match-engine.js';
import {compactFinishedMatch, compactCareerGames} from '../js/storage/save-manager.js';
import {
  SUPPORTED_CATALOG_HASHES,
  sanitizeCareerState,
  validateState
} from '../js/storage/validation.js';

const read = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const review = new Map(read('revision_roster_b35.json').jugadores.map(row => [row.id, row]));

function makeCareer(teamId = 'licey'){
  return withDefaultLeagueContracts(
    createCareer({ managerName: 'Dirigente B26', teamId, catalog, decisions })
  );
}

test('B26 (1): compactFinishedMatch reduce drásticamente el JSON conservando boxScore, pitchCounts y validateState', () => {
  let career = makeCareer('licey');
  const d1 = career.universe.rosterCalendar[0].date;
  career = playCareerRound(career, d1, review);

  assert.equal(career.universe.games.length, 3);
  const sampleGame = career.universe.games[0];
  const rawMatch = sampleGame.match;
  assert.ok(Array.isArray(rawMatch.events) && rawMatch.events.length > 20, 'El partido sin compactar debe tener eventos pitcheo por pitcheo');

  const boxBefore = buildBoxScore(rawMatch);
  const countsBefore = pitcherPitchCounts(rawMatch);
  const rawBytes = JSON.stringify(rawMatch).length;

  const compacted = compactFinishedMatch(rawMatch);
  assert.equal(compacted.compacted, true);
  assert.equal(compacted.compactedEventCount, rawMatch.events.length);
  assert.ok(compacted.events.length <= 1, 'Solo se conserva el evento final MATCH_FINISHED');

  const compactedBytes = JSON.stringify(compacted).length;
  assert.ok(compactedBytes < rawBytes * 0.6, `El partido compactado (${compactedBytes}B) debe pesar mucho menos que el crudo (${rawBytes}B)`);

  // buildBoxScore y pitcherPitchCounts deben devolver exactamente lo mismo
  assert.deepEqual(buildBoxScore(compacted), boxBefore);
  assert.deepEqual(pitcherPitchCounts(compacted), countsBefore);

  // compactCareerGames debe compactar los juegos IA-vs-IA y pasar validateState
  const compactedCareer = compactCareerGames(career);
  const aiGames = compactedCareer.universe.games.filter(
    g => g.match.teams.home.teamUid !== 'team_licey' && g.match.teams.away.teamUid !== 'team_licey'
  );
  assert.ok(aiGames.length >= 1);
  assert.equal(aiGames.every(g => g.match.compacted === true), true);

  const v = validateState(compactedCareer, { catalog, decisions });
  assert.equal(v.ok, true, v.errors.map(e => e.message).join('; '));
});

test('B26 (2): sanitizeCareerState y validateState({sanitize:true}) limpian referencias huérfanas sin romper la carga', () => {
  const career = makeCareer('licey');
  const licey = career.teams.team_licey;
  const retiredUid = licey.candidatePlayerUids[0];
  const ghostUid = 'uid_inexistente_999';

  // Simular jugador retirado + referencias desfasadas en depthChartOrder, untouchablePlayerUids, parallelRosterUids y tradeDraft
  career.players[retiredUid] = { ...career.players[retiredUid], retired: true };
  licey.untouchablePlayerUids = [retiredUid, ghostUid];
  licey.parallelRosterUids = [retiredUid, ghostUid];
  licey.depthChartOrder = { C: [retiredUid, ghostUid, licey.candidatePlayerUids[1]] };
  licey.tradeDraft = { offeredUids: [ghostUid], requestedUids: [career.teams.team_aguilas.candidatePlayerUids[0]] };

  const san = sanitizeCareerState(career);
  assert.equal(san.sanitized, true);
  assert.ok(san.fixes.includes('team_licey:untouchablePlayerUids'));
  assert.ok(san.fixes.includes('team_licey:parallelRosterUids'));
  assert.ok(san.fixes.includes('team_licey:depthChartOrder'));
  assert.ok(san.fixes.includes('team_licey:tradeDraft'));

  const nextLicey = san.state.teams.team_licey;
  assert.deepEqual(nextLicey.untouchablePlayerUids, []);
  assert.deepEqual(nextLicey.parallelRosterUids, []);
  assert.deepEqual(nextLicey.depthChartOrder.C, [licey.candidatePlayerUids[1]]);
  assert.equal(nextLicey.tradeDraft, undefined);

  const v = validateState(career, { catalog, decisions, sanitize: true });
  assert.equal(v.ok, true, v.errors.map(e => e.message).join('; '));
  assert.equal(v.sanitized, true);
});

test('B26 (3): SUPPORTED_CATALOG_HASHES es un Set y validateState cachea validación de temporadas archivadas', () => {
  assert.equal(SUPPORTED_CATALOG_HASHES instanceof Set, true);
  assert.ok(SUPPORTED_CATALOG_HASHES.size >= 3);

  let career = makeCareer('licey');
  const firstHash = [...SUPPORTED_CATALOG_HASHES][0];
  career.source.catalogSha256 = firstHash;
  const vHash = validateState(career, { catalog, decisions });
  assert.equal(vHash.ok, true, vHash.errors.map(e => e.message).join('; '));

  // Avanzar a Temporada 2 para generar calendarArchive y validar dos veces (2da vez usa caché)
  career = advanceCalendarSeason(career, catalog.teams);
  const v1 = validateState(career, { catalog, decisions });
  assert.equal(v1.ok, true, v1.errors.map(e => e.message).join('; '));
  const v2 = validateState(career, { catalog, decisions });
  assert.equal(v2.ok, true, v2.errors.map(e => e.message).join('; '));
});
