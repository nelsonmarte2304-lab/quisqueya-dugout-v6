import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {playCareerRound} from '../js/league/career-games.js';
import {careerSeasonStats} from '../js/league/career-season-stats.js';
import {renderCareerStats} from '../js/ui/career-stats-screen.js';
import {renderFranchises} from '../js/ui/franchise-screen.js';
import {renderMarketResults} from '../js/ui/market-screen.js';
import {renderPressRoomScreen} from '../js/ui/press-screen.js';
import {renderDraft} from '../js/ui/draft-screen.js';
import {renderPlayerProfile} from '../js/ui/player-profile-screen.js';

const read = p => JSON.parse(readFileSync(new URL('../data/' + p, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const draftConfig = read('draft/draft_2026.json');
const review = new Map(read('revision_roster_b35.json').jugadores.map(r => [r.id, r]));

test('B14.15 cromos de mercado, tarjetas de franquicias, medidores de prensa y Draft TV renderizan correctamente', () => {
  const career = createCareer({ managerName: 'Estilo Noche', teamId: 'licey', catalog, decisions });
  const marketHtml = renderMarketResults(career, { limit: 120 }, String, false, {});
  assert.match(marketHtml, /ovr-elite|ovr-star/);
  assert.match(marketHtml, /team-crest/);

  const franchisesHtml = renderFranchises(catalog.teams, String, {});
  assert.match(franchisesHtml, /data-team="licey"/);
  assert.match(franchisesHtml, /franchise-cta/);

  const pressRoomHtml = renderPressRoomScreen({ career, reviewByUid: review, canMutate: true, logos: {} }, String);
  assert.match(pressRoomHtml, /press-pulse-grid/);
  assert.match(pressRoomHtml, /role="progressbar"/);

  const draftHtml = renderDraft({ draftConfig, draftSession: null, draftFilters: {}, draftDirty: false, catalog }, String);
  assert.match(draftHtml, /draft-hero/);
  assert.match(draftHtml, /draft-live-pill/);
});

test('B14.15 Estadísticas muestran toggle Jugadores/Equipos, Líderes de la liga y tabla moderna', () => {
  let career = createCareer({ managerName: 'Stats Noche', teamId: 'licey', catalog, decisions });
  career = playCareerRound(career, career.universe.rosterCalendar[0].date, review);
  const stats = careerSeasonStats(career, career.universe.seasonLabel, '', 'regular');

  const playersHtml = renderCareerStats(career, stats, {
    season: '', phase: 'regular', team: '', kind: 'batting', sort: 'AVG', query: '', scope: 'players'
  }, String, { championships: [], titles: [] }, {});
  assert.match(playersHtml, /data-act="stats-scope" data-id="players" aria-pressed="true"/);
  assert.match(playersHtml, /Líderes de la liga · Individuales/);
  assert.match(playersHtml, /stats-modern-table/);
  assert.match(playersHtml, /stat-micro-bar/);

  const teamsHtml = renderCareerStats(career, stats, {
    season: '', phase: 'regular', team: '', kind: 'pitching', sort: 'ERA', query: '', scope: 'teams'
  }, String, { championships: [], titles: [] }, {});
  assert.match(teamsHtml, /data-act="stats-scope" data-id="teams" aria-pressed="true"/);
  assert.match(teamsHtml, /Líderes de la liga · Colectivos/);
  assert.match(teamsHtml, /Mejor Pitcheo Colectivo/);
});


test('B14.16 Ficha detallada de jugadores muestra silueta, escudo, edad y bloques modernos', () => {
  const career = createCareer({ managerName: 'Perfil Noche', teamId: 'licey', catalog, decisions });
  const player = Object.values(career.players).find(p => Number.isFinite(p?.legacyRatings?.age)) ?? Object.values(career.players)[0];
  const owner = Object.values(career.teams).find(t => t.rosterIds?.includes(player.playerUid)) ?? Object.values(career.teams)[0];
  const stats = careerSeasonStats(career, career.universe.seasonLabel, '', 'regular');
  const html = renderPlayerProfile({
    player,
    career,
    review: null,
    owner,
    season: career.universe.seasonLabel,
    phase: 'regular',
    stats,
    backLabel: 'Volver a jugadores',
    logos: {}
  }, String);
  assert.match(html, /profile-hero/);
  assert.match(html, /profile-silhouette/);
  assert.match(html, /profile-team-badge/);
  assert.match(html, /Edad:/);
  assert.match(html, /profile-age-pill/);
  assert.match(html, /profile-details/);
});
