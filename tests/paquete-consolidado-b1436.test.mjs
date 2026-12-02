import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

import {createCareer} from '../js/core/game-state.js';
import {validateState} from '../js/storage/validation.js';
import {encodeCareerExport} from '../js/storage/migrations.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {playCareerRound} from '../js/league/career-games.js';
import {editDatedRoster} from '../js/league/roster-planning.js';
import {editStartingPitcher} from '../js/league/starting-rotation.js';
import {editBattingLineup} from '../js/league/batting-lineups.js';
import {careerBench} from '../js/league/career-bench.js';
import {autoFillUnifiedLineup,getUnifiedLineup} from '../js/league/lineup-manager.js';
import {getStartingRotation} from '../js/league/pitching-manager.js';

import {IMPORT_TRADE_FORBIDDEN_MESSAGE,isImportPlayer} from '../js/league/rosters.js';
import {editTradeDraft} from '../js/league/trade-draft.js';
import {assessTradeDraft} from '../js/league/trade-evaluation.js';
import {executeTrade} from '../js/league/trade-execution.js';
import {executeClubTrade,findAiTradeCandidates,findPlayerTeamRumorTargets,runAiTradeStep} from '../js/league/ai-trades.js';
import {generateIncomingTradeOffer,respondToTradeOffer} from '../js/league/inbox.js';
import {availableInternationalImports,evaluateImportOffer,signInternationalImport} from '../js/league/international-imports.js';

import {
  AWARD_INCENTIVE_TYPES,
  STAT_INCENTIVE_TYPES,
  awardContractIncentiveBonus,
  evaluateStatIncentiveBonuses,
  payrollForYear,
  registerRosterContract
} from '../js/league/roster-contracts.js';
import {
  evaluateFinalSeriesMvp,
  evaluateMonthlyAwards,
  evaluateRoundRobinMvp,
  evaluateSeasonAwards,
  evaluateWeeklyAwards,
  isMondayOffDay,
  playerAwardsHistory
} from '../js/league/awards.js';

import {addTeamSponsor,readTeamSponsors,updateTeamSponsor} from '../js/league/sponsors.js';
import {notifySeasonEndExpiringContracts} from '../js/league/offseason.js';
import {simulateFmToday} from '../js/league/fm-calendar.js';

import {renderMarketResults} from '../js/ui/market-screen.js';
import {renderTradeDraft} from '../js/ui/trade-draft-screen.js';
import {renderManagement} from '../js/ui/management-screen.js';
import {renderPlayerProfile} from '../js/ui/player-profile-screen.js';
import {renderCareerStats} from '../js/ui/career-stats-screen.js';
import {renderFranchise,renderFranchises} from '../js/ui/franchise-screen.js';
import {renderPressScreen} from '../js/ui/press-screen.js';
import {renderCareerLive} from '../js/ui/career-live-screen.js';
import {renderInboxScreen} from '../js/ui/inbox-screen.js';
import {renderRosters} from '../js/ui/roster-screen.js';
import {renderCareerDashboard,resolveDashboardShortcut} from '../js/ui/career-dashboard-screen.js';

const read = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const review = new Map(read('revision_roster_b35.json').jugadores.map(r => [r.id, r]));
const esc = s => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const uid = name => catalog.players.find(p => p.name === name).playerUid;

function makeCareer(teamId = 'licey'){
  return withDefaultLeagueContracts(
    createCareer({ managerName: 'Dirigente B14.36', teamId, catalog, decisions })
  );
}

test('B14.36 (1): Prohibición estricta de trades con jugadores importados (usuario, IA, rumores, UI)', () => {
  let career = makeCareer('licey');
  const nicoImp = uid('Nico Tellache'); // Importado en Licey
  const eduImp = uid('Eduardo Rivera'); // Importado en Escogido
  const nativeLicey = uid('Sergio Alcántara');
  const nativeEscogido = uid('Junior Lake');

  assert.equal(isImportPlayer(career.players[nicoImp]), true);
  assert.equal(isImportPlayer(career.players[nativeLicey]), false);

  // Usuario intenta ofrecer o solicitar un importado -> rechazado con mensaje reglamentario
  assert.throws(
    () => editTradeDraft(career, { offeredUids: [nicoImp], requestedUids: [nativeEscogido] }),
    new RegExp(IMPORT_TRADE_FORBIDDEN_MESSAGE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  );
  assert.throws(
    () => editTradeDraft(career, { offeredUids: [nativeLicey], requestedUids: [eduImp] }),
    new RegExp(IMPORT_TRADE_FORBIDDEN_MESSAGE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  );

  // Importado firmado desde Agencia Libre de Importados o con flag esImportado: true también bloqueado
  const impPoolTarget = availableInternationalImports(career)[0];
  const offer = evaluateImportOffer(career, impPoolTarget.uid, {
    perSeasonPesos: impPoolTarget.ask + 500_000,
    promisedRole: impPoolTarget.prefRole,
    exitClause: impPoolTarget.prefClause
  });
  career = signInternationalImport(career, impPoolTarget.uid, offer.responseTerms, { date: '2026-10-16' }).career;
  assert.equal(isImportPlayer(career.players[impPoolTarget.uid]), true);
  assert.throws(
    () => editTradeDraft(career, { offeredUids: [impPoolTarget.uid], requestedUids: [nativeEscogido] }),
    new RegExp(IMPORT_TRADE_FORBIDDEN_MESSAGE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  );

  // Flag explícito esImportado === true bloqueado en executeClubTrade, assessTradeDraft y executeTrade
  const flaggedCareer = structuredClone(career);
  flaggedCareer.players[nativeLicey].esImportado = true;
  assert.throws(
    () => executeClubTrade(flaggedCareer, 'team_licey', 'team_escogido', { offeredUids: [nativeLicey], requestedUids: [nativeEscogido] }),
    /no son elegibles para cambios entre franquicias/
  );
  flaggedCareer.teams.team_licey.tradeDraft = { offeredUid: nativeLicey, requestedUid: nativeEscogido };
  assert.throws(() => assessTradeDraft(flaggedCareer, flaggedCareer.teams.team_licey), /no son elegibles para cambios/);
  assert.throws(() => executeTrade(flaggedCareer), /no son elegibles para cambios/);

  // Responder oferta entrante con importado queda bloqueado
  const tamperedInboxCareer = {
    ...career,
    universe: {
      ...career.universe,
      inbox: {
        messages: [{
          id: 'msg_bad_imp_trade',
          date: '2026-10-20',
          category: 'trade_offer',
          tradeOffer: {
            rivalTeamUid: 'team_escogido',
            rivalName: 'Leones del Escogido',
            rivalOfferedUids: [eduImp],
            userRequestedUids: [nativeLicey],
            status: 'pending'
          }
        }]
      }
    }
  };
  assert.throws(() => respondToTradeOffer(tamperedInboxCareer, 'msg_bad_imp_trade', 'accept'), /no son elegibles para cambios/);
  assert.throws(() => respondToTradeOffer(tamperedInboxCareer, 'msg_bad_imp_trade', 'counter'), /no son elegibles para cambios/);

  // IA de trades, rumores y ofertas entrantes nunca incluyen importados
  const aiCandidates = findAiTradeCandidates(career, { limit: 25 });
  for(const c of aiCandidates){
    for(const u of [...c.offeredUids, ...c.requestedUids]){
      assert.equal(isImportPlayer(career.players[u]), false, `AI trade candidate included import ${u}`);
    }
  }
  const rumors = findPlayerTeamRumorTargets(career, { limit: 6 });
  for(const r of rumors){
    assert.equal(isImportPlayer(r.targetPlayer), false);
    if(r.suggestedOwnPlayer) assert.equal(isImportPlayer(r.suggestedOwnPlayer), false);
  }
  const incoming = generateIncomingTradeOffer(career, '2026-10-22');
  if(incoming){
    for(const u of [...incoming.tradeOffer.rivalOfferedUids, ...incoming.tradeOffer.userRequestedUids]){
      assert.equal(isImportPlayer(career.players[u]), false);
    }
  }
  const aiStep = runAiTradeStep(career, { force: true, date: '2026-10-22' });
  for(const ex of aiStep.executed){
    for(const u of [...(ex.trade.offeredUids ?? [ex.trade.offeredUid]), ...(ex.trade.requestedUids ?? [ex.trade.requestedUid])].filter(Boolean)){
      assert.equal(isImportPlayer(aiStep.career.players[u]), false);
    }
  }

  // UI marca a importados como No elegible para cambio (Importado)
  const marketHtml = renderMarketResults(career, { query: 'Eduardo Rivera', teamUid: '', position: '' }, esc, false, {});
  assert.match(marketHtml, /No elegible para cambio \(Importado\)/);
  assert.doesNotMatch(marketHtml, /data-act="trade-open"[^>]*>Proponer cambio/);

  const draftHtml = renderTradeDraft({ career, tradeTargetUid: nativeEscogido, logos: {} }, esc);
  assert.match(draftHtml, /Nico Tellache .* No elegible para cambio \(Importado\)/);
  assert.match(draftHtml, /Eduardo Rivera .* No elegible para cambio \(Importado\)/);
});

test('B14.36 (2): Jugador/Lanzador del Mes + selector detallado de incentivos (metas y 6 premios) y disparo automático', () => {
  let career = makeCareer('licey');
  // Jugar primeras 4 jornadas (octubre 2026)
  for(let i = 0; i < 4; i++){
    career = playCareerRound(career, career.universe.rosterCalendar[i].date, review);
  }

  // Evaluar premio mensual al cruzar de mes (2026-11-02)
  const monthEval = evaluateMonthlyAwards(career, '2026-11-02');
  assert.ok(monthEval.award, 'Debe otorgar Jugador del Mes y Lanzador del Mes al cerrar octubre');
  assert.ok(monthEval.award.batter && monthEval.award.pitcher);
  assert.ok(monthEval.inboxMessage);
  career = monthEval.career;

  const monthlyWinnerBat = monthEval.award.batter.playerUid;
  const profileHtml = renderPlayerProfile({ player: career.players[monthlyWinnerBat], career, season: career.universe.seasonLabel, phase: 'regular', backLabel: 'Volver', logos: {} }, esc);
  assert.match(profileHtml, /Premios y reconocimientos LIDOM/);
  assert.match(profileHtml, /Jugador del Mes/);

  const statsHtml = renderCareerStats(career, null, { scope: 'awards', kind: 'batting', phase: 'regular', query: '' }, esc, { championships: [], titles: [] }, {});
  assert.match(statsHtml, /Jugadores del Mes/);

  // Contrato con cláusulas estructuradas: meta numérica (1 HR) + los 6 premios
  const starBatter = career.teams.team_licey.candidatePlayerUids.find(u => career.players[u].listedPosition !== 'P');
  const starPitcher = career.teams.team_licey.candidatePlayerUids.find(u => career.players[u].listedPosition === 'P');
  assert.ok(STAT_INCENTIVE_TYPES.HR && STAT_INCENTIVE_TYPES.SO);
  assert.equal(Object.keys(AWARD_INCENTIVE_TYPES).length, 6);

  const nextYear = 2027;
  delete career.teams.team_licey.rosterContracts[starBatter];
  delete career.teams.team_licey.rosterContracts[starPitcher];
  career = registerRosterContract(career, starBatter, {
    seasonCount: 1,
    perSeasonPesos: 1_000_000,
    rolContrato: 'estrella',
    incentives: {
      clauses: [
        { id: 'stat_HR_1', kind: 'stat', stat: 'HR', target: 1, bonusPesos: 50_000 },
        { id: 'award_mvp_regular', kind: 'award', award: 'mvp_regular', bonusPesos: 100_000 },
        { id: 'award_mvp_round_robin', kind: 'award', award: 'mvp_round_robin', bonusPesos: 110_000 },
        { id: 'award_mvp_final', kind: 'award', award: 'mvp_final', bonusPesos: 120_000 },
        { id: 'award_player_of_week', kind: 'award', award: 'player_of_week', bonusPesos: 30_000 },
        { id: 'award_player_of_month', kind: 'award', award: 'player_of_month', bonusPesos: 60_000 },
        { id: 'award_gold_glove', kind: 'award', award: 'gold_glove', bonusPesos: 80_000 }
      ]
    }
  });
  career = registerRosterContract(career, starPitcher, {
    seasonCount: 1,
    perSeasonPesos: 900_000,
    rolContrato: 'ace',
    incentives: {
      clauses: [
        { id: 'stat_SO_35', kind: 'stat', stat: 'SO', target: 35, bonusPesos: 75_000 }
      ]
    }
  });

  // Render UI de contratos muestra selector estructurado (bateador y pitcher)
  const mgmtBatHtml = renderManagement({ career, playerUid: starBatter, store: {}, logos: {} }, esc);
  assert.match(mgmtBatHtml, /id="incentive-clause-type"/);
  assert.match(mgmtBatHtml, /id="incentive-stat-target"/);
  assert.match(mgmtBatHtml, /MVP de la Serie Regular/);
  assert.match(mgmtBatHtml, /MVP del Round Robin/);
  assert.match(mgmtBatHtml, /MVP de la Serie Final/);
  assert.match(mgmtBatHtml, /Jugador de la Semana/);
  assert.match(mgmtBatHtml, /Jugador del Mes/);
  assert.match(mgmtBatHtml, /Guante de Oro/);

  const mgmtPitHtml = renderManagement({ career, playerUid: starPitcher, store: {}, logos: {} }, esc);
  assert.match(mgmtPitHtml, /Ponches \(SO \/ K\)/);
  assert.match(mgmtPitHtml, /Juegos Salvados \(SV\)/);

  // Activar todos los bonos de premios en un año simulado 2027 (o 2026 con contrato vigente)
  const base2026 = payrollForYear(career.teams.team_licey, 2026);
  let bonusCareer = career;
  // Asegurar que starBatter tiene contrato en 2026 con todas las cláusulas (como ya tenía default contract en 2026, registramos para 2027 y probamos sobre año 2027 o limpiamos 2026)
  delete bonusCareer.teams.team_licey.rosterContracts[starBatter];
  bonusCareer = registerRosterContract(bonusCareer, starBatter, {
    seasonCount: 1,
    perSeasonPesos: 1_000_000,
    rolContrato: 'estrella',
    incentives: {
      clauses: [
        { id: 'stat_HR_1', kind: 'stat', stat: 'HR', target: 1, bonusPesos: 50_000 },
        { id: 'award_mvp_regular', kind: 'award', award: 'mvp_regular', bonusPesos: 100_000 },
        { id: 'award_mvp_round_robin', kind: 'award', award: 'mvp_round_robin', bonusPesos: 110_000 },
        { id: 'award_mvp_final', kind: 'award', award: 'mvp_final', bonusPesos: 120_000 },
        { id: 'award_player_of_week', kind: 'award', award: 'player_of_week', bonusPesos: 30_000 },
        { id: 'award_player_of_month', kind: 'award', award: 'player_of_month', bonusPesos: 60_000 },
        { id: 'award_gold_glove', kind: 'award', award: 'gold_glove', bonusPesos: 80_000 }
      ]
    }
  });
  const startPayroll = payrollForYear(bonusCareer.teams.team_licey, 2026);
  let totalBonus = 0;
  for(const [kind, expected] of [
    ['mvp_regular', 100_000],
    ['mvp_round_robin', 110_000],
    ['mvp_final', 120_000],
    ['player_of_week', 30_000],
    ['player_of_month', 60_000],
    ['gold_glove', 80_000]
  ]){
    const res = awardContractIncentiveBonus(bonusCareer, 'team_licey', starBatter, kind, 'test2026', { date: '2026-11-15' });
    assert.equal(res.paid, expected, `Bonus mismatch for ${kind}`);
    assert.ok(res.inboxMessage);
    bonusCareer = res.career;
    totalBonus += expected;
  }
  assert.equal(payrollForYear(bonusCareer.teams.team_licey, 2026), startPayroll + BigInt(totalBonus));

  // Activar meta estadística automática (H >= 1) sobre partido real jugado
  const playedBat = bonusCareer.universe.games.flatMap(g => Object.keys(g.match.teams.home.lineup ?? {}).length ? g.match.teams.home.lineup : []).find(s => s?.playerUid && bonusCareer.teams.team_licey.candidatePlayerUids.includes(s.playerUid))?.playerUid ?? monthlyWinnerBat;
  if(bonusCareer.teams.team_licey.candidatePlayerUids.includes(playedBat)){
    delete bonusCareer.teams.team_licey.rosterContracts[playedBat];
    bonusCareer = registerRosterContract(bonusCareer, playedBat, {
      seasonCount: 1,
      perSeasonPesos: 800_000,
      incentives: { clauses: [{ id: 'stat_H_1', kind: 'stat', stat: 'H', target: 1, bonusPesos: 40_000 }] }
    });
    const statEval = evaluateStatIncentiveBonuses(bonusCareer, '2026-11-02');
    assert.ok(statEval.payouts.some(p => p.playerUid === playedBat && p.paid === 40_000));
    assert.ok(statEval.career.universe.inbox.messages.some(m => m.subject.includes('Bono por meta cumplido')));
  }
  assert.equal(validateState(JSON.parse(encodeCareerExport(bonusCareer)), { catalog, decisions }).ok, true);
});

test('B14.36 (3): Editor de patrocinadores en las 6 franquicias (nombre, emblema, logo en JSON)', () => {
  let career = makeCareer('licey');
  const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

  // Editar patrocinador de una franquicia rival (ej. Águilas Cibaeñas) y de la propia
  const aguilasSp = readTeamSponsors(career.teams.team_aguilas)[0];
  const upd = updateTeamSponsor(career, 'team_aguilas', aguilasSp.id, {
    name: 'Banco Cibao Dorado',
    tier: 'Principal',
    presetIcon: 'crown',
    logoDataUrl: tinyPng
  });
  career = upd.career;

  const added = addTeamSponsor(career, {
    teamUid: 'team_toros',
    name: 'La Romana Energía',
    tier: 'Secundario',
    annualContributionPesos: 2_500_000,
    presetIcon: 'bolt'
  });
  career = added.career;

  // Persistir y rehidratar desde JSON
  const rehydrated = JSON.parse(encodeCareerExport(career));
  assert.equal(validateState(rehydrated, { catalog, decisions }).ok, true);
  const savedAguilasSp = readTeamSponsors(rehydrated.teams.team_aguilas).find(s => s.id === aguilasSp.id);
  assert.equal(savedAguilasSp.name, 'Banco Cibao Dorado');
  assert.equal(savedAguilasSp.logoDataUrl, tinyPng);
  assert.equal(savedAguilasSp.presetIcon, 'crown');

  // Render en Franquicias (enlace a Gerencia), Ficha de franquicia, Prensa
  const franchisesHtml = renderFranchises(catalog.teams, esc, {}, {}, rehydrated, 'team_aguilas');
  assert.match(franchisesHtml, /data-act="open-management-sponsors"/);
  assert.match(franchisesHtml, /Banco Cibao Dorado/);
  assert.match(franchisesHtml, /src="data:image\/png;base64,/);

  const pressHtml = renderPressScreen({ career: rehydrated, catalog, reviewByUid: review, logos: {} }, esc);
  assert.match(pressHtml, /Patrocinador del club/);
});

test('B14.36 (4): Correo automático al finalizar la temporada listando contratos por vencer el 15 de marzo', () => {
  let career = makeCareer('licey');
  const liceyUid = 'team_licey';
  const targetBatter = uid('Sergio Alcántara');
  delete career.teams[liceyUid].rosterContracts[targetBatter];
  career = registerRosterContract(career, targetBatter, {
    seasonCount: 1,
    perSeasonPesos: 1_250_000,
    rolContrato: 'titular_indiscutible'
  });

  const res = notifySeasonEndExpiringContracts(career, '2027-01-28');
  assert.ok(res.inboxMessage);
  assert.match(res.inboxMessage.subject, /contratos? vencen? el 15 de marzo/);
  const report = res.inboxMessage.expiringContractsReport;
  assert.ok(report);
  assert.equal(report.march15Date, '2027-03-15');
  assert.ok(report.players.some(p => p.playerUid === targetBatter && p.salaryPesos === 1_250_000));

  const inboxHtml = renderInboxScreen({ career: res.career, selectedId: res.inboxMessage.id, filter: 'all', canMutate: true, logos: {} }, esc);
  assert.match(inboxHtml, /Contratos próximos a vencer/);
  assert.match(inboxHtml, /Sergio Alcántara/);
  assert.match(inboxHtml, /data-act="inbox-open-contracts"/);
  assert.match(inboxHtml, /Ir a Contratos/);
  assert.equal(validateState(res.career, { catalog, decisions }).ok, true);
});

test('B14.36 (5): Limpieza de Rosters, atajos directos en Centro de Mando y exclusión de SP1-SP5 en Auto-Lineup', () => {
  let career = makeCareer('licey');
  const firstDate = career.universe.rosterCalendar[0].date;
  const secondDate = career.universe.rosterCalendar[1].date;
  career = completeCareerRosters(career, { date: firstDate, reviewByUid: review }).career;
  career = completeCareerRosters(career, { date: secondDate, reviewByUid: review }).career;

  // 1. Rosters no contiene pestaña ni controles de Alineación / Abridor
  const rosterHtml = renderRosters({ career, rosterDate: firstDate, rosterCalendar: career.universe.rosterCalendar, rosterReviewByUid: review, logos: {} }, esc);
  assert.doesNotMatch(rosterHtml, /data-act="club-section" data-id="alineacion"/);
  assert.doesNotMatch(rosterHtml, /id="roster-starter"/);
  assert.doesNotMatch(rosterHtml, /id="batting-lineup-title"/);
  assert.match(rosterHtml, /data-act="nav" data-id="lineups"/);
  assert.match(rosterHtml, /data-act="nav" data-id="pitching"/);

  // 2. Centro de Mando redirige directamente a Lineups y Rotación Abridora
  const dashLineup = resolveDashboardShortcut('lineup', { game: { date: firstDate }, target: 'calendar-round' });
  const dashStarter = resolveDashboardShortcut('starter', { game: { date: firstDate }, target: 'calendar-round' });
  assert.equal(dashLineup.screen, 'lineups');
  assert.equal(dashStarter.screen, 'pitching');
  assert.equal(dashStarter.clubSection, 'rotacion');

  // 3. Auto-Lineup diario excluye estrictamente a SP1-SP5 y abridores futuros
  const rot = getStartingRotation(career, 'team_licey', firstDate).rotationUids;
  assert.equal(rot.length, 5);
  const futureStarter = rot.find(u => career.teams.team_licey.rosterPlan.daily[secondDate].includes(u))
    ?? career.teams.team_licey.rosterPlan.daily[secondDate].find(u => career.players[u].listedPosition === 'P' && u !== rot[0]);
  career = editStartingPitcher(career, secondDate, futureStarter);

  // Escenario borde: incluso si un jugador no-'P' estuviera marcado como futuro abridor o en rotación, debe excluirse del auto-lineup y banca
  const dualBatter = career.teams.team_licey.rosterPlan.daily[firstDate].find(
    u => career.players[u].listedPosition !== 'P'
  );
  assert.ok(dualBatter);
  const edgeCareer = structuredClone(career);
  edgeCareer.teams.team_licey.startingRotationUids = [rot[0], rot[1], rot[2], rot[3], dualBatter];

  const autoUnified = autoFillUnifiedLineup(edgeCareer, firstDate);
  const unifiedState = getUnifiedLineup(autoUnified, 'team_licey', firstDate);
  const allLineupAndBenchUids = new Set([
    ...unifiedState.slots.map(s => s.playerUid).filter(Boolean),
    ...unifiedState.bench.map(b => b.playerUid)
  ]);
  for(const spUid of [...rot, dualBatter]){
    assert.equal(allLineupAndBenchUids.has(spUid), false, `Starter ${spUid} must be excluded from lineup and bench`);
  }

  const dailyFilled = editBattingLineup(edgeCareer, firstDate, { type: 'fill' });
  const dailySlots = dailyFilled.teams.team_licey.rosterPlan.battingLineups[firstDate];
  for(const spUid of [...rot, dualBatter]){
    assert.equal(dailySlots.some(s => s.playerUid === spUid), false);
  }
  const benchList = careerBench(dailyFilled, dailyFilled.teams.team_licey, firstDate, dailySlots);
  for(const spUid of [...rot, dualBatter]){
    assert.equal(benchList.some(b => b.playerUid === spUid), false);
  }
});
