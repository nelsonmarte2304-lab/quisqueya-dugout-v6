import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

import {createCareer} from '../js/core/game-state.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {syncCatalogImportStatus} from '../js/storage/migrations.js';
import {validateState} from '../js/storage/validation.js';
import {
  buildRookieDetailedAttributes,
  simulateCareerRookieComplete,
  startCareerRookieDraft
} from '../js/league/rookie-draft.js';
import {
  promoteFromParallelLeague,
  setParallelTrainingFocus,
  simulateParallelLeagueDay,
  teamBigRosterUids,
  teamParallelRosterUids
} from '../js/league/parallel-league.js';
import {renderPlayerProfile} from '../js/ui/player-profile-screen.js';

const read = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const esc = s => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

function makeCareer(teamId = 'licey'){
  return withDefaultLeagueContracts(
    createCareer({ managerName: 'Dirigente B18', teamId, catalog, decisions })
  );
}

test('B18 (1): Novatos del Draft tienen atributos completos y su ficha muestra barras de atributos', () => {
  let career = makeCareer('licey');
  career = startCareerRookieDraft(career, 2026);
  career = simulateCareerRookieComplete(career, 2026);

  const rookies = Object.values(career.players).filter(p => p.playerUid.startsWith('rookie_'));
  assert.ok(rookies.length >= 90);

  const pitcher = rookies.find(p => p.listedPosition === 'P');
  const catcher = rookies.find(p => p.listedPosition === 'C');
  const batter = rookies.find(p => p.listedPosition !== 'P' && p.listedPosition !== 'C');
  assert.ok(pitcher && catcher && batter);

  for(const key of ['VEL_PIT', 'MOV', 'CTL', 'K9', 'BB9', 'H9', 'HR9', 'STA', 'CLT_PIT', 'POT']){
    assert.ok(Number.isFinite(pitcher.detailedAttributes?.[key]), `Pitcher debe tener ${key}`);
  }
  for(const key of ['CON', 'POW', 'DIS', 'VIS', 'CLT_BAT', 'VEL_RUN', 'ROB', 'FLD', 'RNG', 'ARM', 'ACC', 'REA', 'BLK', 'POP', 'POT']){
    assert.ok(Number.isFinite(catcher.detailedAttributes?.[key]), `Catcher debe tener ${key}`);
  }
  for(const key of ['CON', 'POW', 'DIS', 'VIS', 'CLT_BAT', 'VEL_RUN', 'ROB', 'FLD', 'RNG', 'ARM', 'ACC', 'REA', 'POT']){
    assert.ok(Number.isFinite(batter.detailedAttributes?.[key]), `Bateador debe tener ${key}`);
  }

  const profileHtmlPlayer = renderPlayerProfile({
    player: batter,
    career,
    owner: career.teams.team_licey,
    season: career.universe.seasonLabel,
    phase: 'regular',
    backLabel: 'Volver a rosters',
    developmentMode: false,
    logos: {},
    playerPhotos: {}
  }, esc);
  assert.match(profileHtmlPlayer, /Atributos/);
  assert.match(profileHtmlPlayer, /Contacto/);
  assert.match(profileHtmlPlayer, /Poder/);
  assert.match(profileHtmlPlayer, /rating-track/);

  const pitcherHtml = renderPlayerProfile({
    player: pitcher,
    career,
    owner: career.teams.team_licey,
    season: career.universe.seasonLabel,
    phase: 'regular',
    backLabel: 'Volver a rosters',
    developmentMode: false,
    logos: {},
    playerPhotos: {}
  }, esc);
  assert.match(pitcherHtml, /Velocidad de pitcheo/);
  assert.match(pitcherHtml, /Control/);
});

test('B18 (2): Partida guardada pre-Bloque 17 migra todos los novatos (usuario + 5 IA) a Liga Paralela y respeta ascensos posteriores', () => {
  let career = makeCareer('licey');
  career = startCareerRookieDraft(career, 2026);
  career = simulateCareerRookieComplete(career, 2026);

  // Simular guardado antiguo pre-Bloque 17: sin parallelRosterUids, sin detailedAttributes y novatos en roster grande
  const legacySave = structuredClone(career);
  delete legacySave.universe.parallelLeague;
  for(const club of Object.values(legacySave.teams)){
    const rookieUids = club.parallelRosterUids ?? [];
    delete club.parallelRosterUids;
    club.weeklyRosterUids = [...club.weeklyRosterUids, ...rookieUids.slice(0, 3)];
    club.dailyRosterUids = [...club.dailyRosterUids, ...rookieUids.slice(0, 1)];
  }
  for(const p of Object.values(legacySave.players)){
    if(p.playerUid.startsWith('rookie_')) delete p.detailedAttributes;
  }

  const migrated = syncCatalogImportStatus(legacySave, catalog);
  assert.equal(validateState(migrated, { catalog, decisions }).ok, true);
  assert.equal(migrated.universe.parallelLeague.rookieMigrationDone, true);

  for(const club of Object.values(migrated.teams)){
    const parallel = teamParallelRosterUids(club);
    const rookiesOwned = club.candidatePlayerUids.filter(u => u.startsWith('rookie_'));
    assert.equal(parallel.length, rookiesOwned.length, `${club.name} debe tener todos sus novatos en Liga Paralela`);
    for(const uid of rookiesOwned){
      assert.equal(club.weeklyRosterUids.includes(uid), false, 'No debe quedar en semanal tras migrar');
      assert.equal(club.dailyRosterUids.includes(uid), false, 'No debe quedar en diario tras migrar');
      assert.ok(migrated.players[uid].detailedAttributes, 'Debe recibir detailedAttributes al migrar');
    }
  }

  // Promover un novato manualmente y volver a pasar por syncCatalogImportStatus: debe seguir en Equipo Grande
  const promotedUid = teamParallelRosterUids(migrated.teams.team_licey)[0];
  const afterPromote = promoteFromParallelLeague(migrated, promotedUid, 'team_licey');
  const reloaded = syncCatalogImportStatus(afterPromote, catalog);
  assert.equal(teamParallelRosterUids(reloaded.teams.team_licey).includes(promotedUid), false);
  assert.equal(teamBigRosterUids(reloaded.teams.team_licey, reloaded.players).includes(promotedUid), true);
});

test('B18 (3): Progresión en Liga Paralela también incrementa detailedAttributes del prospecto', () => {
  let career = makeCareer('licey');
  career = startCareerRookieDraft(career, 2026);
  career = simulateCareerRookieComplete(career, 2026);

  const batterUid = teamParallelRosterUids(career.teams.team_licey).find(u => career.players[u]?.listedPosition !== 'P');
  assert.ok(batterUid);
  career = setParallelTrainingFocus(career, batterUid, 'power');
  const beforePow = career.players[batterUid].detailedAttributes?.POW ?? buildRookieDetailedAttributes(career.players[batterUid]).POW;

  let next = career;
  for(let d = 20; d <= 24; d++){
    next = simulateParallelLeagueDay(next, `2026-10-${d}`).career;
  }
  const afterPow = next.players[batterUid].detailedAttributes.POW;
  assert.ok(afterPow >= beforePow, 'POW debe mantenerse o subir tras entrenar Poder al Bate en Liga Paralela');
});
