import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {runAiTradeStep} from '../js/league/ai-trades.js';
import {playCareerRound} from '../js/league/career-games.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {simulateFmToday} from '../js/league/fm-calendar.js';
import {
  availableInternationalImports,
  evaluateImportOffer,
  generateInternationalImportPool,
  runAiImportSignings,
  signInternationalImport
} from '../js/league/international-imports.js';
import {DOMINICAN_MEDIA_OUTLETS,LIDOM_X_PROFILES} from '../js/league/media-ecosystem.js';
import {buildPressConferenceQuestions,buildPressEdition} from '../js/league/press-center.js';
import {closeRegularSeason} from '../js/league/regular-qualification.js';
import {startReentryDraft} from '../js/league/reentry-draft.js';
import {filterSocialPosts,generateSocialPostsForEvent,MAX_SOCIAL_POSTS,readSocialFeed,toggleSocialPostLike} from '../js/league/social-feed.js';
import {addTeamSponsor,creditHomeTicketRevenue,FRANCHISE_ECONOMICS,removeTeamSponsor,sponsorRevenueForTeam} from '../js/league/sponsors.js';
import {editTrainingDelegation,runWeeklyAutoTrainingDelegation} from '../js/league/training-plan.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {confirmWeeklyRosterDelivery} from '../js/league/weekly-roster-gate.js';
import {encodeCareerExport} from '../js/storage/migrations.js';
import {validateState} from '../js/storage/validation.js';
import {renderFreeAgency} from '../js/ui/free-agency-screen.js';
import {renderMediaAvatar,renderMediaAvatarSettings} from '../js/ui/media-avatar.js';
import {renderPressRoomScreen,renderPressScreen} from '../js/ui/press-screen.js';
import {renderReentryDraft} from '../js/ui/reentry-screen.js';
import {renderSocialFeedScreen} from '../js/ui/social-feed-screen.js';
import {lidomLogo,renderTeamLogoSettings} from '../js/ui/team-logos.js';
import {renderTraining} from '../js/ui/training-screen.js';
import {renderManagement} from '../js/ui/management-screen.js';
import {renderFranchises} from '../js/ui/franchise-screen.js';

const read = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const review = new Map(read('revision_roster_b35.json').jugadores.map(r => [r.id, r]));
const esc = s => String(s ?? '');

test('B14.28: LIDOM en X genera 6-10 posts dinámicos, filtra, respeta límite de 75 y renderiza MediaAvatar sin URLs externas', () => {
  let career = createCareer({ managerName: 'Mánager X', teamId: 'licey', catalog, decisions });
  const initFeed = readSocialFeed(career);
  assert.ok(initFeed.posts.length >= 6);

  // Simular un trade IA -> debe generar 6-10 posts en X y primicia en prensa
  const traded = runAiTradeStep(career, { force: true, date: '2026-10-20' });
  assert.equal(traded.executed.length, 1);
  career = traded.career;
  assert.ok(readSocialFeed(career).posts.length >= initFeed.posts.length + 6);
  assert.ok(career.universe.pressCenter?.tradeReports?.length >= 1);

  // Tope máximo de 75 posts
  for(let i = 0; i < 14; i++){
    career = generateSocialPostsForEvent(career, {
      type: 'roster',
      date: `2026-11-${String(i + 1).padStart(2, '0')}`,
      rosterDelivery: { weekKey: `w${i}`, count: 40 }
    });
  }
  assert.ok(readSocialFeed(career).posts.length <= MAX_SOCIAL_POSTS);

  // Filtros y likes
  const ownPosts = filterSocialPosts(career, 'own');
  assert.ok(ownPosts.length >= 1);
  const firstId = ownPosts[0].id;
  const liked = toggleSocialPostLike(career, firstId);
  assert.equal(filterSocialPosts(liked, 'own')[0].liked, true);

  // Directorio completo y render de MediaAvatar SVG + custom image
  assert.ok(LIDOM_X_PROFILES.some(p => p.handle === '@Enrique_Rojas1'));
  assert.ok(LIDOM_X_PROFILES.some(p => p.handle === '@WinterBallData'));
  const svgAvatar = renderMediaAvatar(DOMINICAN_MEDIA_OUTLETS[0], {}, esc);
  assert.match(svgAvatar, /<svg/);
  assert.doesNotMatch(svgAvatar, /https?:\/\//);

  const customData = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
  const customAvatar = renderMediaAvatar('listin_diario', { listin_diario: customData }, esc);
  assert.match(customAvatar, /<img src="data:image\/webp;base64,/);

  const html = renderSocialFeedScreen({ career: liked, filter: 'all', logos: {}, mediaAvatars: {} }, esc);
  assert.match(html, /LIDOM en X/);
  assert.match(html, /@LidomRD|@Enrique_Rojas1/);
});

test('B14.28: Medios reales dominicanos y MediaAvatar aparecen en Prensa, Rueda de Prensa y Ajustes', () => {
  const career = createCareer({ managerName: 'Dirigente Prensa', teamId: 'aguilas', catalog, decisions });
  const edition = buildPressEdition(career, catalog, review);
  const realNames = new Set(DOMINICAN_MEDIA_OUTLETS.map(o => o.name));
  assert.ok(edition.aiRumors.every(r => realNames.has(r.outlet)));

  const questions = buildPressConferenceQuestions(career, 'jornada', review);
  assert.ok(questions.every(q => realNames.has(q.reporter.outlet)));

  const pressHtml = renderPressScreen({ career, catalog, reviewByUid: review, logos: {}, mediaAvatars: {} }, esc);
  assert.match(pressHtml, /media-avatar/);
  const roomHtml = renderPressRoomScreen({ career, reviewByUid: review, logos: {}, mediaAvatars: {} }, esc);
  assert.match(roomHtml, /ESPN Deportes|CDN Deportes|Listín Diario/);
  const settingsHtml = renderMediaAvatarSettings({}, esc);
  assert.match(settingsHtml, /Listín Diario/);
  assert.match(settingsHtml, /Z101 Digital/);
});

test('B14.28: Delegación semanal automática de entrenamientos asigna planes por edad/debilidad y envía resumen a Bandeja', () => {
  let career = createCareer({ managerName: 'Coach Auto', teamId: 'licey', catalog, decisions });
  const firstDate = career.universe.rosterCalendar[0].date;

  const uiOff = renderTraining({ career, logos: {}, store: {} }, esc);
  assert.match(uiOff, /training-auto-delegation/);
  assert.match(uiOff, /Delegar entrenamientos al Cuerpo Técnico/);

  const delegated = editTrainingDelegation(career, true, firstDate);
  career = delegated.career;
  assert.equal(career.teams[career.manager.currentTeamUid].autoTrainingDelegated, true);
  assert.ok(delegated.inboxMessage?.subject?.includes('Plan semanal automático'));
  const weekKey = career.teams[career.manager.currentTeamUid].autoTrainingLastWeek;
  const assigned = career.teams[career.manager.currentTeamUid].autoTrainingPlans[weekKey];
  assert.ok(assigned.length >= 20);
  assert.ok(assigned.every(a => ['batting', 'fielding', 'pitching', 'conditioning'].includes(a.activity)));

  // Avanzar a la siguiente semana ejecuta nuevamente la delegación
  const nextWeekRes = runWeeklyAutoTrainingDelegation(career, '2026-10-26');
  assert.equal(nextWeekRes.applied, true);
  assert.deepEqual(validateState(JSON.parse(encodeCareerExport(nextWeekRes.career)), { catalog, decisions }).errors, []);
});

test('B14.28: Jerarquía económica exacta (Toros > Escogido > Gigantes > Estrellas > Águilas > Licey), patrocinadores, taquilla y logo LIDOM', () => {
  const base = createCareer({ managerName: 'Finanzas', teamId: 'licey', catalog, decisions });
  let career = withDefaultLeagueContracts(base);

  const bToros = career.teams.team_toros.payrollBudgets[2026];
  const bEscogido = career.teams.team_escogido.payrollBudgets[2026];
  const bGigantes = career.teams.team_gigantes.payrollBudgets[2026];
  const bEstrellas = career.teams.team_estrellas.payrollBudgets[2026];
  const bAguilas = career.teams.team_aguilas.payrollBudgets[2026];
  const bLicey = career.teams.team_licey.payrollBudgets[2026];

  assert.ok(bToros >= FRANCHISE_ECONOMICS.team_toros.baseBudgetPesos);
  assert.ok(bEscogido >= FRANCHISE_ECONOMICS.team_escogido.baseBudgetPesos);
  assert.ok(bGigantes >= FRANCHISE_ECONOMICS.team_gigantes.baseBudgetPesos);
  assert.ok(bEstrellas >= FRANCHISE_ECONOMICS.team_estrellas.baseBudgetPesos);
  assert.ok(bAguilas >= FRANCHISE_ECONOMICS.team_aguilas.baseBudgetPesos);
  assert.ok(bLicey >= FRANCHISE_ECONOMICS.team_licey.baseBudgetPesos);
  assert.ok(bToros > bEscogido && bEscogido > bGigantes && bGigantes > bEstrellas && bEstrellas > bAguilas && bAguilas > bLicey);
  assert.ok(FRANCHISE_ECONOMICS.team_aguilas.ticketPerHomeGamePesos > FRANCHISE_ECONOMICS.team_toros.ticketPerHomeGamePesos);

  // Patrocinadores suman al presupuesto
  const beforeSp = sponsorRevenueForTeam(career.teams.team_licey);
  const added = addTeamSponsor(career, { name: 'Banco Caribe', tier: 'Principal', annualContributionPesos: 4_000_000 });
  career = added.career;
  assert.equal(career.teams.team_licey.payrollBudgets[2026], bLicey + 4_000_000);
  assert.equal(sponsorRevenueForTeam(career.teams.team_licey), beforeSp + 4_000_000);

  career = removeTeamSponsor(career, added.sponsor.id);
  assert.equal(career.teams.team_licey.payrollBudgets[2026], bLicey);

  // Taquilla local suma al presupuesto del club local
  career = creditHomeTicketRevenue(career, [{ homeTeamUid: 'team_licey' }]);
  assert.equal(career.teams.team_licey.payrollBudgets[2026], bLicey + FRANCHISE_ECONOMICS.team_licey.ticketPerHomeGamePesos);

  // Logo LIDOM personalizado + UI de Patrocinadores y Franquicias
  const customLogo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  assert.match(lidomLogo({ lidom_logo: customLogo }), /img class="lidom-logo/);
  assert.match(renderTeamLogoSettings(catalog.teams, {}, esc), /data-team-logo="lidom_logo"/);
  assert.match(renderManagement({ career, section: 'patrocinadores', store: {}, logos: {}, sponsorLogos: {} }, esc), /Jerarquía Económica LIDOM/);
  assert.match(renderFranchises(catalog.teams, esc, {}, {}), /Central Romana Corp|Banco Popular/);
});

test('B14.28: Pool de importados internacionales, negociación de contrato, firma IA y validación de guardado', () => {
  let career = withDefaultLeagueContracts(createCareer({ managerName: 'GM Imports', teamId: 'toros', catalog, decisions }));
  const pool = generateInternationalImportPool(career);
  const countries = new Set(pool.map(p => p.country));
  for(const c of ['USA', 'Venezuela', 'Puerto Rico', 'Cuba', 'México', 'Japón']){
    assert.ok(countries.has(c), `Debe incluir país ${c}`);
  }

  const target = availableInternationalImports(career)[0];
  // Oferta muy baja es rechazada
  const rejected = evaluateImportOffer(career, target.uid, {
    perSeasonPesos: 550_000,
    promisedRole: 'UTILITY',
    exitClause: 'FULL_SEASON',
    performanceBonusPesos: 0
  });
  assert.equal(rejected.status, 'REJECTED');

  // Oferta intermedia genera contraoferta
  const counter = evaluateImportOffer(career, target.uid, {
    perSeasonPesos: Math.round(target.ask * 0.82),
    promisedRole: target.prefRole,
    exitClause: target.prefClause,
    performanceBonusPesos: 0
  });
  assert.equal(counter.status, 'COUNTER');

  // Oferta generosa es aceptada y se firma
  const accepted = evaluateImportOffer(career, target.uid, {
    perSeasonPesos: target.ask + 500_000,
    promisedRole: target.prefRole,
    exitClause: target.prefClause,
    performanceBonusPesos: 400_000
  });
  assert.equal(accepted.status, 'ACCEPTED');

  const signed = signInternationalImport(career, target.uid, accepted.responseTerms, { date: '2026-10-20' });
  career = signed.career;
  assert.ok(career.players[target.uid]);
  assert.ok(career.teams.team_toros.candidatePlayerUids.includes(target.uid));
  assert.ok(readSocialFeed(career).posts.some(p => p.text.includes(target.name)));

  // Firma autónoma de IA al cumplir intervalo de juegos reales (4 jornadas = 12 juegos)
  for(let r = 0; r < 4; r++){
    career = playCareerRound(career, career.universe.rosterCalendar[r].date, review);
  }
  const aiSigned = runAiImportSignings(career, '2026-10-25');
  assert.equal(aiSigned.signed.length, 1);
  career = aiSigned.career;

  assert.deepEqual(validateState(JSON.parse(encodeCareerExport(career)), { catalog, decisions }).errors, []);

  const agencyHtml = renderFreeAgency({ career, agencyTab: 'imports', importPlayerUid: availableInternationalImports(career)[0].uid, logos: {} }, esc);
  assert.match(agencyHtml, /Pool de Refuerzos Importados Internacionales/);
  assert.match(agencyHtml, /import-negotiation-form/);
});

test('B14.28: Rediseño gala del Draft de Reingreso con logo LIDOM, logos de 4 clasificados, filtros y stats', () => {
  const career = createCareer({ managerName: 'Reingreso Gala', teamId: 'licey', catalog, decisions });
  const clubOrder = Object.keys(career.teams);
  for(const day of career.universe.rosterCalendar){
    for(const game of day.games){
      const winner = clubOrder.indexOf(game.homeTeamUid) < clubOrder.indexOf(game.awayTeamUid) ? 'home' : 'away';
      career.universe.games.push({
        season: career.universe.seasonLabel,
        date: day.date,
        round: day.round,
        gameId: game.gameId,
        match: {
          status: 'FINAL',
          matchId: `lab-career-${day.date}-${game.awayTeamUid}-${game.homeTeamUid}`,
          winner,
          score: { home: winner === 'home' ? 4 : 1, away: winner === 'away' ? 4 : 1 },
          teams: {
            home: { teamUid: game.homeTeamUid, name: career.teams[game.homeTeamUid].name, short: career.teams[game.homeTeamUid].short, lineup: [], pitchingStaff: [] },
            away: { teamUid: game.awayTeamUid, name: career.teams[game.awayTeamUid].name, short: career.teams[game.awayTeamUid].short, lineup: [], pitchingStaff: [] }
          },
          events: []
        }
      });
    }
  }
  let postReg = closeRegularSeason(career);
  postReg = startReentryDraft(postReg, review);
  const html = renderReentryDraft(postReg, esc, { archived: false, canSave: true, logos: {}, filters: { condition: 'Nativo', sort: 'ovr' } });
  assert.match(html, /Draft de Reingreso/);
  assert.match(html, /lidom-logo/);
  assert.match(html, /reentry-turn-bar/);
  assert.match(html, /Tablero de Disponibles/);
});
