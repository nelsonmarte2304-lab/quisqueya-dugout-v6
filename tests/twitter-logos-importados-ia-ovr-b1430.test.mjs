import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {simulateRegularSeasonChronological} from '../js/league/fm-calendar.js';
import {runAiImportSignings} from '../js/league/international-imports.js';
import {LIDOM_X_PROFILES,xProfileForTeam} from '../js/league/media-ecosystem.js';
import {generateSocialPostsForEvent,readSocialFeed} from '../js/league/social-feed.js';
import {validateState} from '../js/storage/validation.js';
import {renderFreeAgency} from '../js/ui/free-agency-screen.js';
import {renderMediaAvatar} from '../js/ui/media-avatar.js';
import {renderSocialFeedScreen} from '../js/ui/social-feed-screen.js';

const read = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const review = new Map(read('revision_roster_b35.json').jugadores.map(r => [r.id, r]));
const esc = s => String(s ?? '');

const SAMPLE_LOGO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test('B14.30: LIDOM en X usa logos subidos de equipos y LIDOM en avatares y directorio completo', () => {
  let career = withDefaultLeagueContracts(createCareer({ managerName: 'Director X', teamId: 'licey', catalog, decisions }));
  const teamAcc = xProfileForTeam('team_licey');
  assert.ok(teamAcc);

  // Post de la cuenta del club Licey
  career = generateSocialPostsForEvent(career, {
    type: 'trade',
    date: '2026-10-22',
    trade: { teamUid: 'team_licey', rivalUid: 'team_aguilas', offeredUids: [], requestedUids: [] }
  });

  const logos = { team_licey: SAMPLE_LOGO, lidom_logo: SAMPLE_LOGO };
  const avatarTeam = renderMediaAvatar(teamAcc, {}, esc, { size: 44, variant: 'circle', teamLogos: logos });
  assert.match(avatarTeam, /media-avatar-logo/);
  assert.match(avatarTeam, new RegExp(`<img src="${SAMPLE_LOGO.replace(/[+]/g, '\\+')}"`));

  const avatarLidom = renderMediaAvatar('lidom_rd', {}, esc, { size: 44, variant: 'circle', teamLogos: logos });
  assert.match(avatarLidom, /media-avatar-logo/);

  const html = renderSocialFeedScreen({ career, filter: 'all', logos, mediaAvatars: {} }, esc);
  assert.match(html, /media-avatar-logo/);
  for(const profile of LIDOM_X_PROFILES){
    assert.ok(html.includes(profile.handle), `El directorio debe mostrar ${profile.handle}`);
  }
});

test('B14.30: La IA firma múltiples importados del Pool en temporada regular y se muestran en el Pool', async () => {
  let career = withDefaultLeagueContracts(createCareer({ managerName: 'GM Liga', teamId: 'licey', catalog, decisions }));
  const fullCalendar = career.universe.rosterCalendar;
  career = {
    ...career,
    universe: {
      ...career.universe,
      rosterCalendar: fullCalendar.slice(0, 12)
    }
  };
  const sim = await simulateRegularSeasonChronological(career, review);
  career = {
    ...sim.career,
    universe: {
      ...sim.career.universe,
      rosterCalendar: fullCalendar
    }
  };

  const aiSignings = (career.universe.internationalImportSignings ?? []).filter(s => s.teamUid !== 'team_licey');
  assert.ok(aiSignings.length >= 3, `Se esperaban >= 3 firmas IA, hubo ${aiSignings.length}`);
  const distinctAiTeams = new Set(aiSignings.map(s => s.teamUid));
  assert.ok(distinctAiTeams.size >= 2, 'Múltiples equipos de la IA deben firmar importados');

  // Force también permite disparar firma IA cuando hay espacio disponible y genera post en X
  const forced = runAiImportSignings(career, '2026-12-10', { force: true });
  assert.ok(forced.signed.length <= 1);
  if(forced.signed.length === 1){
    const forcedPlayer = forced.career.players[forced.signed[0].playerUid];
    const forcedFeed = readSocialFeed(forced.career);
    assert.ok(forcedFeed.posts.some(p => p.text.includes(forcedPlayer.name)), 'La firma IA debe generar post en X');
  }

  const validation = validateState(career, { catalog, decisions });
  assert.equal(validation.ok, true, `Errores de validación: ${validation.errors?.join(', ')}`);

  const firstAiPlayer = career.players[aiSignings[0].playerUid];
  const agencyHtml = renderFreeAgency({ career, agencyTab: 'imports', logos: {} }, esc);
  assert.match(agencyHtml, /Refuerzos importados firmados por rivales \(IA\)/);
  assert.ok(agencyHtml.includes(firstAiPlayer.name));
});

test('B14.30: Tabla del Pool de Importados y badge OVR mantienen alineación limpia en CSS y markup', () => {
  const career = withDefaultLeagueContracts(createCareer({ managerName: 'UI Check', teamId: 'toros', catalog, decisions }));
  const html = renderFreeAgency({ career, agencyTab: 'imports', logos: {} }, esc);
  assert.match(html, /class="table import-pool-table"/);
  assert.match(html, /class="import-ovr-cell (ovr-elite|ovr-star|ovr-base)"/);

  const clubCss = readFileSync(new URL('../css/club-ui.css', import.meta.url), 'utf8');
  const nightCss = readFileSync(new URL('../css/estadio-noche.css', import.meta.url), 'utf8');
  assert.match(clubCss, /\.rating-badge\s*\{[^}]*display:\s*inline-flex/);
  assert.match(nightCss, /\.rating-badge\s*\{[^}]*display:\s*inline-flex/);
  assert.match(nightCss, /\.import-ovr-cell/);
});
