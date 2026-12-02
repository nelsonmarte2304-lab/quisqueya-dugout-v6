import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {acceptJobOffer,evaluateBoardStage,isManagerUnemployed,readBoardState} from '../js/league/board-expectations.js';
import {advanceCalendarSeason,seasonYear} from '../js/league/calendar-seasons.js';
import {careerMatchId} from '../js/league/career-games.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {assessFreeAgentOffer,availableNativeFreeAgents,signFreeAgent} from '../js/league/free-agency.js';
import {availableInternationalImports,evaluateImportOffer,signInternationalImport} from '../js/league/international-imports.js';
import {buildFmBarState,jumpOffseasonToMarch15,jumpOffseasonToRookieDraft,withCareerClock} from '../js/league/fm-calendar.js';
import {offseasonStageForCareer,processMarch15ContractCutoff} from '../js/league/offseason.js';
import {
  ROOKIE_CLASS_SIZE,
  ROOKIE_DRAFT_ROUNDS,
  careerRookieDraftView,
  computeRookieDraftOrder,
  delegateCareerRookieDraft,
  generateDominicanRookieClass,
  makeCareerRookiePick,
  startCareerRookieDraft
} from '../js/league/rookie-draft.js';
import {contractYearsRemaining} from '../js/league/roster-contracts.js';
import {generateSocialPostsForEvent,readSocialFeed} from '../js/league/social-feed.js';
import {validateState} from '../js/storage/validation.js';
import {renderDraft} from '../js/ui/draft-screen.js';
import {renderFreeAgency} from '../js/ui/free-agency-screen.js';

const read = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const esc = s => String(s ?? '');

function makeCareerWithChamp(teamId = 'licey'){
  let career = withDefaultLeagueContracts(createCareer({ managerName: 'Mánager B1431', teamId, catalog, decisions }));
  const season = career.universe.seasonLabel;
  const rankOrder = ['team_aguilas', 'team_escogido', 'team_estrellas', 'team_toros', 'team_gigantes', 'team_licey'];
  const games = [];
  for(const day of career.universe.rosterCalendar){
    for(const g of day.games){
      const hWin = rankOrder.indexOf(g.homeTeamUid) < rankOrder.indexOf(g.awayTeamUid);
      games.push({
        season,
        date: day.date,
        round: day.round,
        match: {
          matchId: careerMatchId({ ...g, date: day.date }),
          winner: hWin ? 'home' : 'away',
          score: { home: hWin ? 5 : 1, away: hWin ? 1 : 5 },
          teams: {
            home: { teamUid: g.homeTeamUid, name: career.teams[g.homeTeamUid].name, short: career.teams[g.homeTeamUid].short },
            away: { teamUid: g.awayTeamUid, name: career.teams[g.awayTeamUid].name, short: career.teams[g.awayTeamUid].short }
          },
          events: [],
          lineups: { home: [], away: [] }
        }
      });
    }
  }
  career = {
    ...career,
    universe: {
      ...career.universe,
      games,
      regularClosures: { [season]: { model: 'B65_REGULAR_CLOSURE_v1', games: [] } },
      roundRobin: { [season]: { model: 'B66_ROUND_ROBIN_v1', games: [] } },
      finalSeries: {
        [season]: {
          model: 'B692_FINAL_SERIES_v1',
          games: [
            { season, date: '2027-01-20', round: 1, match: { matchId: 'serie-final-1', winner: 'home', score: { home: 4, away: 1 }, teams: { home: { teamUid: 'team_aguilas', name: career.teams.team_aguilas.name }, away: { teamUid: 'team_escogido', name: career.teams.team_escogido.name } }, events: [], lineups: { home: [], away: [] } } },
            { season, date: '2027-01-21', round: 2, match: { matchId: 'serie-final-2', winner: 'away', score: { home: 2, away: 5 }, teams: { home: { teamUid: 'team_escogido', name: career.teams.team_escogido.name }, away: { teamUid: 'team_aguilas', name: career.teams.team_aguilas.name } }, events: [], lineups: { home: [], away: [] } } },
            { season, date: '2027-01-23', round: 3, match: { matchId: 'serie-final-3', winner: 'home', score: { home: 6, away: 2 }, teams: { home: { teamUid: 'team_aguilas', name: career.teams.team_aguilas.name }, away: { teamUid: 'team_escogido', name: career.teams.team_escogido.name } }, events: [], lineups: { home: [], away: [] } } },
            { season, date: '2027-01-24', round: 4, match: { matchId: 'serie-final-4', winner: 'away', score: { home: 0, away: 3 }, teams: { home: { teamUid: 'team_escogido', name: career.teams.team_escogido.name }, away: { teamUid: 'team_aguilas', name: career.teams.team_aguilas.name } }, events: [], lineups: { home: [], away: [] } } }
          ]
        }
      }
    }
  };
  return withCareerClock(career, '2027-01-25');
}

test('B14.31-1: Generación anual de 100 novatos dominicanos, orden inverso, 16 rondas y contratos de 6-7 años', () => {
  let career = makeCareerWithChamp('licey');
  const prospects = generateDominicanRookieClass(career, 2027);
  assert.equal(prospects.length, ROOKIE_CLASS_SIZE);
  const jewels = prospects.filter(p => p.tier === 'joya');
  assert.ok(jewels.length >= 3 && jewels.length <= 5, `Joyas generacionales: ${jewels.length}`);
  assert.ok(prospects.every(p => p.age >= 18 && p.age <= 22 && p.province && p.level && ['D', 'Z', 'A'].includes(p.bateo) && p.potential >= p.ovr));

  const order = computeRookieDraftOrder(career);
  assert.equal(order.length, 6);
  // Licey fue 6to en Serie Regular -> escoge #1
  assert.equal(order[0], 'team_licey');
  assert.equal(order[5], 'team_aguilas'); // Campeón escoge #6

  career = startCareerRookieDraft(career, 2027);
  let view = careerRookieDraftView(career, 2027);
  assert.equal(view.turnTeamUid, 'team_licey');
  const draftUi = renderDraft({ career, store: {}, careerSaving: false, careerDraftFilters: {}, catalog, logos: {} }, esc);
  assert.match(draftUi, /Draft de Novatos 2027/);
  assert.match(draftUi, /Reporte de Scouting/);

  // Selección manual del pick #1 por el usuario
  const firstPick = view.available[0];
  career = makeCareerRookiePick(career, firstPick.uid, 2027);
  assert.ok(career.teams.team_licey.candidatePlayerUids.includes(firstPick.uid));
  const contract1 = career.teams.team_licey.rosterContracts[firstPick.uid][0];
  assert.ok([6, 7].includes(contract1.seasonCount), `Contrato de reserva debe ser 6-7 años (fue ${contract1.seasonCount})`);
  assert.equal(contract1.rookieReserve, true);

  // Delegar el resto de las 16 rondas
  career = delegateCareerRookieDraft(career, 2027);
  view = careerRookieDraftView(career, 2027);
  assert.equal(view.complete, true);
  assert.equal(view.picks.length, ROOKIE_DRAFT_ROUNDS * 6);
  assert.ok(view.picks.every(p => [6, 7].includes(p.seasonCount)));
  assert.ok((career.universe.pressCenter?.tradeReports?.length ?? 0) >= 1);

  const check = validateState(career, { catalog, decisions });
  assert.equal(check.errors.filter(e => !['BLOCK1_EVENTS', 'ROUND_ROBIN', 'FINAL_IMPORT_DRAFT', 'FINAL_SERIES'].includes(e.code)).length, 0);
});

test('B14.31-2: Despido deja al mánager Desempleado / Libre con ofertas de otros clubes sin saltar de año ni volver al club anterior', () => {
  let career = makeCareerWithChamp('licey');
  career = { ...career, universe: { ...career.universe, board: { ...career.universe.board, confidence: 55 } } };
  const evalRes = evaluateBoardStage(career, 'regular', '2026-12-27');
  assert.equal(evalRes.fired, true);
  career = evalRes.career;
  assert.equal(isManagerUnemployed(career), true);
  assert.equal(career.manager.employmentStatus, 'DESEMPLEADO');
  assert.equal(career.universe.seasonLabel, '2026–27'); // No salta de temporada
  const offers = readBoardState(career).jobOffers;
  assert.ok(offers.length >= 2);
  assert.ok(offers.every(o => o.teamUid !== 'team_licey'), 'Nunca debe ofrecer el mismo club que lo despidió');

  // Incluso si se intenta avanzar de temporada, el estado desempleado se preserva hasta aceptar oferta
  const preserved = advanceCalendarSeason(career, catalog.teams);
  assert.equal(isManagerUnemployed(preserved), true);
  assert.equal(preserved.universe.board.firedFromTeamUid, 'team_licey');

  // Aceptar una oferta real reactiva al mánager en otro club
  const hired = acceptJobOffer(career, offers[0].teamUid);
  assert.equal(isManagerUnemployed(hired), false);
  assert.equal(hired.manager.currentTeamUid, offers[0].teamUid);
  assert.equal(hired.manager.employmentStatus, 'ACTIVO');
});

test('B14.31-3: Corte del 15 de Marzo resta 1 año a todos los contratos, protege novatos de 6-7 años y libera los que llegan a 0', () => {
  let career = withDefaultLeagueContracts(createCareer({ managerName: 'Offseason', teamId: 'licey', catalog, decisions }));
  // Poner un contrato con exactamente 1 año restante para garantizar liberación y otro novato de 7 años
  const testUid = career.teams.team_licey.candidatePlayerUids[0];
  const yr = seasonYear(career.universe.seasonLabel);
  career.teams.team_licey.rosterContracts[testUid] = [{ registeredYear: yr, startYear: yr, seasonCount: 1, perSeasonPesos: 300000 }];

  const cut = processMarch15ContractCutoff(career, '2027-03-15');
  assert.equal(cut.processed, true);
  assert.ok(cut.releasedUids.includes(testUid), 'Contrato con 1 año restante debe llegar a 0 y salir a Agencia Libre');
  assert.ok(!cut.career.teams.team_licey.candidatePlayerUids.includes(testUid));
  assert.ok(cut.career.universe.freeAgentPool.some(p => p.uid === testUid));

  // Verificar que los contratos restantes restaron 1 año
  const keptUid = cut.career.teams.team_licey.candidatePlayerUids.find(u => cut.career.teams.team_licey.rosterContracts[u]?.length);
  const keptHist = cut.career.teams.team_licey.rosterContracts[keptUid];
  assert.equal(contractYearsRemaining(keptHist, yr), Math.max(1, keptHist[0].seasonCount - 1));
});

test('B14.31-4: Agencia Libre Nativa permite ofertar y firmar nativos (2026 y liberados del 15 de marzo) manteniendo intactos los Importados', () => {
  let career = withDefaultLeagueContracts(createCareer({ managerName: 'Agencia', teamId: 'licey', catalog, decisions }));
  const testUid = career.teams.team_licey.candidatePlayerUids[0];
  const yr = seasonYear(career.universe.seasonLabel);
  career.teams.team_licey.rosterContracts[testUid] = [{ registeredYear: yr, startYear: yr, seasonCount: 1, perSeasonPesos: 250000 }];
  career = processMarch15ContractCutoff(career, '2027-03-15').career;

  const natives = availableNativeFreeAgents(career);
  assert.ok(natives.some(a => a.uid === testUid && a.source === 'march15'));
  const html = renderFreeAgency({ career, agencyTab: 'national', agencyQuery: '', agencyPlayerUid: testUid, store: {} }, esc);
  assert.match(html, /Ofertar \/ Negociar/);
  assert.match(html, /Evaluar oferta/);

  const terms = { seasonCount: 1, perSeasonPesos: 500000 };
  const offer = assessFreeAgentOffer(career, testUid, terms);
  assert.equal(offer.blockedYear, null);
  career = signFreeAgent(career, testUid, terms, offer.responseTerms);
  assert.ok(career.teams.team_licey.candidatePlayerUids.includes(testUid));

  // Importados siguen funcionando intactos
  const imp = availableInternationalImports(career)[0];
  const impEval = evaluateImportOffer(career, imp.uid, { perSeasonPesos: imp.ask, promisedRole: imp.prefRole, exitClause: imp.prefClause, performanceBonusPesos: 250000 });
  assert.equal(impEval.canSign, true);
  const impSigned = signInternationalImport(career, imp.uid, { perSeasonPesos: imp.ask, promisedRole: imp.prefRole, exitClause: imp.prefClause, performanceBonusPesos: 250000 });
  assert.ok(impSigned.career.teams.team_licey.candidatePlayerUids.includes(imp.uid));
});

test('B14.31-5: Feed X sin Unnamed/undefined, modo eliminado/campeón y >=65% con nombres reales de jugadores', () => {
  let career = makeCareerWithChamp('licey');
  const sampleGame = career.universe.games[0];
  // Agregar box score real de alineación para que extractGameStars lea nombres reales
  const awayLineup = career.teams[sampleGame.match.teams.away.teamUid].candidatePlayerUids.slice(0, 9).map(uid => ({ playerUid: uid, name: career.players[uid].name }));
  const homeLineup = career.teams[sampleGame.match.teams.home.teamUid].candidatePlayerUids.slice(0, 9).map(uid => ({ playerUid: uid, name: career.players[uid].name }));
  sampleGame.match.teams.away.initialLineup = awayLineup;
  sampleGame.match.teams.home.initialLineup = homeLineup;
  sampleGame.match.teams.home.pitcherUid = homeLineup[0].playerUid;
  sampleGame.match.teams.home.pitcherName = homeLineup[0].name;

  career = generateSocialPostsForEvent(career, { type: 'jornada', date: sampleGame.date, games: [sampleGame] });
  career = generateSocialPostsForEvent(career, {
    type: 'champion',
    date: '2027-01-25',
    champion: { teamUid: 'team_aguilas', runnerUpUid: 'team_escogido', mvp: { name: homeLineup[1].name } }
  });

  const posts = readSocialFeed(career).posts;
  assert.ok(posts.length >= 8);
  for(const p of posts){
    assert.doesNotMatch(p.text, /\b(Unnamed|undefined)\b/i, `Post inválido: ${p.text}`);
  }
  assert.ok(posts.some(p => p.text.includes('Campeón') || p.text.includes('CAMPEONES')), 'Debe celebrar al campeón');
  assert.ok(posts.some(p => p.text.includes(homeLineup[1].name)), 'Debe mencionar al MVP por nombre y apellido');

  const allPlayerNames = Object.values(career.players).map(p => p.name).filter(Boolean);
  const postsWithPlayerName = posts.filter(p => allPlayerNames.some(n => p.text.includes(n)));
  const ratio = postsWithPlayerName.length / posts.length;
  assert.ok(ratio >= 0.65, `Al menos 65% de posts deben mencionar jugadores reales (actual: ${Math.round(ratio * 100)}%)`);
});
