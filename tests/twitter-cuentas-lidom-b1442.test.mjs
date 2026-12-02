import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

import {createCareer} from '../js/core/game-state.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {LIDOM_X_PROFILES,xProfileById} from '../js/league/media-ecosystem.js';
import {buildNextDayStartersPost,generateSocialPostsForEvent,readSocialFeed} from '../js/league/social-feed.js';
import {makeDraftPickId} from '../js/league/draft-picks.js';

const read = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');

function makeCareer(teamId = 'licey'){
  return withDefaultLeagueContracts(
    createCareer({ managerName: 'Dirigente B14.42', teamId, catalog, decisions })
  );
}

test('B14.42 (1): Catálogo Twt LIDOM contiene las 10 cuentas reales sin duplicar handles', () => {
  const handles = LIDOM_X_PROFILES.map(p => p.handle.toLowerCase());
  assert.equal(new Set(handles).size, handles.length, 'No debe haber handles duplicados');
  const ids = LIDOM_X_PROFILES.map(p => p.id);
  assert.equal(new Set(ids).size, ids.length, 'No debe haber IDs duplicados');

  for(const expectedHandle of [
    '@LuichySanchez',
    '@ELFANATICORD',
    '@kory_kosky',
    '@CesarAFrias',
    '@imjuanca',
    '@williamaish',
    '@VicBaezS',
    '@SussyJimenez',
    '@OrlandoMendezM',
    '@mikedeportes'
  ]){
    assert.ok(
      LIDOM_X_PROFILES.some(p => p.handle === expectedHandle),
      `Falta el handle ${expectedHandle} en LIDOM_X_PROFILES`
    );
  }
  assert.equal(xProfileById('luichy_sanchez').handle, '@LuichySanchez');
  assert.equal(xProfileById('orlando_mendez').handle, '@OrlandoMendezM');
});

test('B14.42 (2): @LuichySanchez publica abridores del día siguiente y cuentas reaccionan a eventos', () => {
  let career = makeCareer('licey');
  const cal = career.universe.rosterCalendar;
  const round0 = cal[0];
  const round1 = cal[1];
  assert.ok(round0 && round1);

  const sampleGames = round0.games.map((g, i) => ({
    gameId: `g_${round0.date}_${i}`,
    date: round0.date,
    match: {
      winner: i % 2 === 0 ? 'home' : 'away',
      score: { home: 5, away: 3 },
      teams: {
        home: { teamUid: g.homeTeamUid, name: career.teams[g.homeTeamUid].name, short: career.teams[g.homeTeamUid].short, initialLineup: [] },
        away: { teamUid: g.awayTeamUid, name: career.teams[g.awayTeamUid].name, short: career.teams[g.awayTeamUid].short, initialLineup: [] }
      }
    }
  }));

  // 1. Jornada -> @LuichySanchez, @ELFANATICORD, @CesarAFrias, @kory_kosky
  career = generateSocialPostsForEvent(career, { type: 'jornada', date: round0.date, games: sampleGames });
  let posts = readSocialFeed(career).posts;
  const luichy = posts.find(p => p.profileId === 'luichy_sanchez');
  assert.ok(luichy, 'Luichy debe publicar abridores de mañana');
  assert.match(luichy.text, /Abridores anunciados para mañana/);
  assert.ok(posts.some(p => p.profileId === 'el_fanatico_rd'), '@ELFANATICORD debe publicar dato');
  assert.ok(posts.some(p => p.profileId === 'cesar_frias'), '@CesarAFrias debe reaccionar al Licey');
  assert.ok(posts.some(p => p.profileId === 'kory_kosky'), '@kory_kosky debe reaccionar al Escogido');
  assert.ok(buildNextDayStartersPost(career, round0.date));

  // 2. Lesión -> @williamaish y @SussyJimenez
  career = generateSocialPostsForEvent(career, {
    type: 'injury',
    date: round0.date,
    injury: { teamUid: 'team_licey', playerName: 'Sergio Alcántara', title: 'Tirón muscular', days: 5, returnDate: round1.date }
  });
  posts = readSocialFeed(career).posts;
  assert.ok(posts.some(p => p.profileId === 'william_aish' && p.text.includes('Sergio Alcántara')));
  assert.ok(posts.some(p => p.profileId === 'sussy_jimenez' && p.text.includes('Sergio Alcántara')));

  // 3. Trade con pick -> @VicBaezS
  const liceyUid = career.teams.team_licey.candidatePlayerUids[0];
  const escUid = career.teams.team_escogido.candidatePlayerUids[0];
  career = generateSocialPostsForEvent(career, {
    type: 'trade',
    date: round0.date,
    trade: {
      teamUid: 'team_licey',
      rivalUid: 'team_escogido',
      offeredUid: liceyUid,
      requestedUid: escUid,
      offeredPickIds: [makeDraftPickId(2027, 2, 'team_licey')]
    }
  });
  posts = readSocialFeed(career).posts;
  assert.ok(posts.some(p => p.profileId === 'vic_baez' && p.text.includes('Pick Ronda 2')));

  // 4. Firma importado -> @mikedeportes
  career = generateSocialPostsForEvent(career, {
    type: 'signing',
    date: round0.date,
    signing: { teamUid: 'team_licey', playerUid: 'imp_usa_1', playerName: 'Trevor Callaghan', country: 'USA' }
  });
  posts = readSocialFeed(career).posts;
  assert.ok(posts.some(p => p.profileId === 'mike_deportes' && p.text.includes('Trevor Callaghan')));

  // 5. Draft de Novatos + Premios -> @imjuanca y @OrlandoMendezM
  career = generateSocialPostsForEvent(career, {
    type: 'rookieDraft',
    date: round0.date,
    rookieDraft: { draftYear: 2027, round: 1, pick: 1, teamUid: 'team_licey', playerName: 'Prospecto Estrella', position: 'SS', province: 'Baní', seasonCount: 7 }
  });
  career = generateSocialPostsForEvent(career, {
    type: 'award',
    date: round0.date,
    award: { kind: 'weekly', headline: 'Juan Soto Jugador de la Semana', summary: '3 HR y 9 CI', teamUids: ['team_licey'] }
  });
  posts = readSocialFeed(career).posts;
  assert.ok(posts.some(p => p.profileId === 'imjuanca' && p.text.includes('Prospecto Estrella')));
  assert.ok(posts.some(p => p.profileId === 'orlando_mendez' && p.text.includes('Jugador de la Semana')));
});
