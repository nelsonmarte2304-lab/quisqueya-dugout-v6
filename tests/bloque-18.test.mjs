import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCareer } from '../js/core/game-state.js';
import { withDefaultLeagueContracts } from '../js/league/default-contracts.js';
import {
  advanceCoachingStaffSeason,
  coachingPoolForCareer,
  coachingStaffBonuses,
  fireCoach,
  hireCoach,
  renewCoach,
  teamCoachingStaff
} from '../js/league/coaching-staff.js';
import { dailyInjuryTriggerChance } from '../js/league/medical-engine.js';
import { renderManagement } from '../js/ui/management-screen.js';
import { evaluateHallOfFameInductions, readHallOfFame, retireTeamNumber, teamRetiredNumbers } from '../js/league/hall-of-fame.js';
import { renderCareerStats } from '../js/ui/career-stats-screen.js';
import { evaluateClubhousePromises, makeRolePromise, teamClubhouseChemistry } from '../js/league/clubhouse-chemistry.js';
import { IMPORT_EXIT_CLAUSES, availableInternationalImports, processDailyImportContracts, signInternationalImport } from '../js/league/international-imports.js';
import { renderFreeAgency } from '../js/ui/free-agency-screen.js';
import { classifyTradePlayerTier, isCoherentAiTrade, tradeContextMultiplier } from '../js/league/trade-intelligence.js';
import { evaluatePreliminaryStance } from '../js/league/trade-negotiations.js';
import { generateIncomingTradeOffer } from '../js/league/inbox.js';
import { POSTGAME_QUESTION_BANK } from '../js/league/postgame-question-bank.js';
import { detectPostGamePressTrigger, resolvePostGamePressConference, queuePostGamePressIfTriggered } from '../js/league/postgame-press.js';
import { completeCareerRosters } from '../js/league/automatic-rosters.js';
import { editBattingLineup } from '../js/league/batting-lineups.js';
import { getStartingRotation } from '../js/league/pitching-manager.js';
import { suggestStartingPitcher } from '../js/league/starter-proposal.js';
import { realLidomBatterRank } from '../js/league/lidom-real-lineups.js';
import { tradePlayerOvr } from '../js/league/trade-evaluation.js';
import { placePlayerOnInjuredList } from '../js/league/medical-engine.js';
import { simulateFmUntilDate } from '../js/league/fm-calendar.js';

const catalog = JSON.parse(readFileSync(new URL('../data/catalogo_v6_base.json', import.meta.url), 'utf8'));
const decisions = JSON.parse(readFileSync(new URL('../data/approved/decisiones_protegidas.json', import.meta.url), 'utf8'));

function makeCareer(teamId = 'licey') {
  return withDefaultLeagueContracts(createCareer({ managerName: 'QA B18', teamId, catalog, decisions }));
}

test('B18 (1): Cuerpo Técnico contratable, renovación, despido e impacto en riesgo de lesiones y UI', () => {
  let career = makeCareer('licey');
  const ownUid = career.manager.currentTeamUid;
  const initialStaff = teamCoachingStaff(career.teams[ownUid], career);
  assert.ok(initialStaff.pitching && initialStaff.hitting && initialStaff.bench && initialStaff.trainer);

  const pool = coachingPoolForCareer(career);
  assert.ok(pool.length >= 16);
  const topTrainer = pool.filter(c => c.role === 'trainer').sort((a, b) => b.ovr - a.ovr)[0];
  assert.ok(topTrainer);

  const hiredRes = hireCoach(career, topTrainer.coachId);
  career = hiredRes.career;
  assert.equal(teamCoachingStaff(career.teams[ownUid], career).trainer.coachId, topTrainer.coachId);
  assert.ok(coachingStaffBonuses(career, ownUid).injuryRiskReduction > 0);
  assert.ok(dailyInjuryTriggerChance(career, ownUid, 1) < 0.12);

  const renewedRes = renewCoach(career, 'trainer');
  career = renewedRes.career;
  assert.equal(renewedRes.renewed.yearsRemaining, topTrainer.yearsRemaining + 1);

  const firedRes = fireCoach(career, 'bench');
  career = firedRes.career;
  assert.equal(teamCoachingStaff(career.teams[ownUid], career).bench, null);

  const adv = advanceCoachingStaffSeason(career);
  assert.ok(teamCoachingStaff(adv.teams.team_aguilas, adv).bench, 'La IA mantiene completo su cuerpo técnico');

  const html = renderManagement({ career, section: 'staff', store: {}, revisionConflict: false, logos: {} }, s => String(s ?? ''));
  assert.match(html, /Cuerpo Técnico Activo/);
  assert.match(html, /Mercado de Cuerpo Técnico/);
  assert.match(html, /data-act="hire-coach"/);
});

test('B18 (2): Salón de la Fama, Retiro de Números y Récords Históricos LIDOM', () => {
  let career = makeCareer('licey');
  const legend = Object.values(career.players).find(p => p.name === 'Emilio Bonifácio')
    ?? Object.values(career.players).find(p => career.teams.team_licey.candidatePlayerUids.includes(p.playerUid));
  assert.ok(legend);

  career = {
    ...career,
    players: { ...career.players, [legend.playerUid]: { ...legend, retired: true, retiredYear: 2027 } }
  };
  const hofRes = evaluateHallOfFameInductions(career, [legend.playerUid], 2027);
  career = hofRes.career;
  assert.ok(readHallOfFame(career).some(e => e.playerUid === legend.playerUid));

  const retRes = retireTeamNumber(career, legend.playerUid, 1);
  career = retRes.career;
  assert.equal(teamRetiredNumbers(career, 'team_licey')[0].number, 1);
  assert.throws(() => retireTeamNumber(career, legend.playerUid, 2), /ya tiene su número retirado/);

  const statsHtml = renderCareerStats(career, { batting: [], pitching: [] }, { scope: 'hof', kind: 'batting', phase: 'regular', season: '', team: '', query: '', sort: '' }, s => String(s ?? ''), { championships: [], seasons: [] }, {});
  assert.match(statsHtml, /Salón de la Fama LIDOM/);
  assert.match(statsHtml, /Mendy López/);
  assert.match(statsHtml, /#1/);
});

test('B18 (3): Química de Vestuario, Capitanes y Promesas de Rol', () => {
  let career = makeCareer('licey');
  const ownUid = career.manager.currentTeamUid;
  const pitcher = career.teams[ownUid].candidatePlayerUids
    .map(u => career.players[u])
    .find(p => p?.listedPosition === 'P');
  assert.ok(pitcher);

  const promRes = makeRolePromise(career, pitcher.playerUid, 'CLOSER', '2026-10-16');
  career = promRes.career;
  const chem = teamClubhouseChemistry(career, ownUid);
  assert.ok(chem.score >= 15 && chem.score <= 100);
  assert.ok(chem.promises.some(p => p.playerUid === pitcher.playerUid && p.role === 'CLOSER'));

  // Asignar otro cerrador rompe la promesa y genera mensaje en Inbox
  const otherP = career.teams[ownUid].candidatePlayerUids
    .map(u => career.players[u])
    .find(p => p?.listedPosition === 'P' && p.playerUid !== pitcher.playerUid);
  career = {
    ...career,
    teams: { ...career.teams, [ownUid]: { ...career.teams[ownUid], bullpenRoles: { [otherP.playerUid]: 'CL' } } }
  };
  const evalRes = evaluateClubhousePromises(career, ownUid, '2026-10-20');
  assert.equal(evalRes.broken.length, 1);
  assert.ok(evalRes.career.universe.inbox.messages.some(m => m.subject.includes('Promesa incumplida')));

  const stratHtml = renderManagement({ career: evalRes.career, section: 'estrategia', store: {}, revisionConflict: false, logos: {} }, s => String(s ?? ''));
  assert.match(stratHtml, /Química de Vestuario y Promesas de Rol/);
  assert.match(stratHtml, /Incumplida/);
});

test('B18 (4): Mercado Dinámico de Refuerzos Importados con cláusulas de 30 días, Asia/México y pujas', () => {
  let career = makeCareer('licey');
  assert.ok(IMPORT_EXIT_CLAUSES.THIRTY_DAY && IMPORT_EXIT_CLAUSES.ASIA_MEX_OUT);
  const pool = availableInternationalImports(career);
  const target = pool[0];
  assert.ok(target.winterClauseLabel);

  const signed = signInternationalImport(career, target.uid, {
    perSeasonPesos: target.ask,
    promisedRole: 'TITULAR',
    exitClause: 'THIRTY_DAY',
    performanceBonusPesos: 150000
  }, { teamUid: 'team_licey', date: '2026-10-16' });
  career = signed.career;

  const check30 = processDailyImportContracts(career, '2026-11-12');
  assert.equal(check30.alerts.length, 1);
  assert.equal(check30.alerts[0].kind, 'THIRTY_DAY_RENEWAL');

  const faHtml = renderFreeAgency({ career, agencyTab: 'imports', store: {}, logos: {} }, s => String(s ?? ''));
  assert.match(faHtml, /Cláusula · Pujas/);
});

test('B18 (5): Inteligencia Avanzada de Trades IA (contexto comprador/vendedor, permiso MLB y coherencia)', () => {
  const career = makeCareer('licey');
  const licey = career.teams.team_licey;
  const aguilas = career.teams.team_aguilas;
  const youngProspect = licey.candidatePlayerUids.find(u => {
    const p = career.players[u];
    return p && !p.retired && (p.legacyRatings?.age ?? 26) <= 23;
  });
  const anyRival = aguilas.candidatePlayerUids.find(u => !career.players[u]?.retired);
  assert.ok(youngProspect && anyRival);

  const mult = tradeContextMultiplier(career, youngProspect, 'team_aguilas');
  assert.ok(mult >= 0.55 && mult <= 1.4);
  assert.equal(typeof isCoherentAiTrade(career, licey, aguilas, [youngProspect], [anyRival]), 'boolean');

  const stance = evaluatePreliminaryStance(career, {
    rivalTeamUid: 'team_aguilas',
    offeredPlayerUids: [youngProspect],
    requestedPlayerUids: [anyRival],
    offeredPickIds: [],
    requestedPickIds: []
  });
  assert.ok(['blocked', 'rejected', 'skeptical', 'difficult', 'negotiable', 'favorable', 'ready'].includes(stance.stance));

  const day1Offer = generateIncomingTradeOffer(career, '2026-10-16');
  assert.ok(day1Offer?.tradeOffer, 'La bandeja puede recibir una oferta de rol en el día 1');
  for (const u of day1Offer.tradeOffer.rivalOfferedUids) {
    assert.equal(classifyTradePlayerTier(career, u, day1Offer.tradeOffer.rivalTeamUid).isStarOrAce, false, 'La IA no debe regalar estrellas en el día 1');
  }
  for (const u of day1Offer.tradeOffer.userRequestedUids) {
    assert.equal(classifyTradePlayerTier(career, u, 'team_licey').isStarOrAce, false, 'La IA no debe pedir estrellas 1-por-1 en el día 1');
  }
});

test('B18 (6): Rueda de prensa post-partido ampliada (100+ preguntas, 2-3 turnos y distintos entrevistadores)', () => {
  assert.ok(POSTGAME_QUESTION_BANK.length >= 100, `Banco debe tener >=100 preguntas (tiene ${POSTGAME_QUESTION_BANK.length})`);
  const categories = new Set(POSTGAME_QUESTION_BANK.map(q => q.category));
  for (const cat of ['inning_key', 'win_feeling', 'loss_reaction', 'good_streak', 'bad_streak', 'team_mood', 'jocosa', 'seria_tactica']) {
    assert.ok(categories.has(cat), `Falta categoría ${cat}`);
  }

  let career = makeCareer('licey');
  const game = {
    gameId: 'g_b18_press',
    date: '2026-10-20',
    match: {
      status: 'FINISHED',
      winner: 'home',
      inning: 9,
      score: { away: 2, home: 6 },
      teams: {
        away: { teamUid: 'team_toros', initialLineup: [], pitcherUid: null },
        home: { teamUid: 'team_licey', initialLineup: [], pitcherUid: null }
      },
      events: [
        { type: 'RUN_SCORED', inning: 5, half: 'BOTTOM' },
        { type: 'RUN_SCORED', inning: 5, half: 'BOTTOM' },
        { type: 'RUN_SCORED', inning: 5, half: 'BOTTOM' },
        { type: 'RUN_SCORED', inning: 5, half: 'BOTTOM' }
      ]
    }
  };

  const ev = detectPostGamePressTrigger(career, game, { stage: 'regular', currentDate: '2026-10-20' });
  assert.ok(ev && ev.totalQuestions >= 2 && ev.totalQuestions <= 3);
  const reporters = new Set([ev.reporter.profileId, ...ev.followUps.map(f => f.reporter.profileId)]);
  assert.equal(reporters.size, ev.totalQuestions, 'Cada pregunta debe venir de un entrevistador distinto');

  let q = queuePostGamePressIfTriggered(career, game, { stage: 'regular', currentDate: '2026-10-20' });
  career = q.career;
  const r1 = resolvePostGamePressConference(career, ev.options[0].id);
  assert.equal(r1.hasMoreQuestions, true);
  career = r1.career;
  const r2 = resolvePostGamePressConference(career, career.universe.postGamePress.pending.options[1].id);
  career = r2.career;
  if (r2.hasMoreQuestions) {
    const r3 = resolvePostGamePressConference(career, career.universe.postGamePress.pending.options[2].id);
    assert.equal(r3.hasMoreQuestions, false);
    assert.equal(r3.career.universe.postGamePress.pending, null);
  } else {
    assert.equal(career.universe.postGamePress.pending, null);
  }
});

test('B18 (7): Managers IA rotan abridores sin usar lanzadores fatigados y alinean titulares reales LIDOM', () => {
  let career = makeCareer('licey');
  const aguilasUid = 'team_aguilas';
  let aiCareer = { ...career, manager: { ...career.manager, currentTeamUid: aguilasUid } };
  const date1 = aiCareer.universe.rosterCalendar.find(r => r.games.some(g => g.homeTeamUid === aguilasUid || g.awayTeamUid === aguilasUid)).date;
  const date2 = aiCareer.universe.rosterCalendar.find(r => r.date > date1 && r.games.some(g => g.homeTeamUid === aguilasUid || g.awayTeamUid === aguilasUid)).date;

  aiCareer = completeCareerRosters(aiCareer, { date: date1 }).career;
  aiCareer = completeCareerRosters(aiCareer, { date: date2 }).career;
  const rot = getStartingRotation(aiCareer, aguilasUid, date1).rotationUids;
  const sp1 = rot[0];
  assert.ok(sp1);

  // Simular que sp1 abrió ayer en date1 -> en date2 suggestStartingPitcher NO debe volver a elegir a sp1
  aiCareer = {
    ...aiCareer,
    teams: {
      ...aiCareer.teams,
      [aguilasUid]: {
        ...aiCareer.teams[aguilasUid],
        rosterPlan: {
          ...aiCareer.teams[aguilasUid].rosterPlan,
          startingPitchers: { [date1]: sp1 }
        }
      }
    }
  };
  const sug2 = suggestStartingPitcher(aiCareer, date2);
  assert.ok(sug2 && sug2.playerUid !== sp1, 'La IA no debe repetir al abridor fatigado en descanso corto');

  // Lineup automático prioriza titulares reales LIDOM / OVR alto en vez de suplentes
  const withLineup = editBattingLineup(aiCareer, date1, { type: 'fill', useCareerRatings: true });
  const lineup = withLineup.teams[aguilasUid].rosterPlan.battingLineups[date1];
  assert.equal(lineup.length, 9);
  const avgOvr = lineup.reduce((s, slot) => s + (tradePlayerOvr(slot.playerUid, withLineup) ?? 65), 0) / 9;
  assert.ok(avgOvr >= 71, `OVR promedio del lineup titular debe reflejar titulares reales (${avgOvr.toFixed(1)})`);
  const realCount = lineup.filter(slot => realLidomBatterRank(aguilasUid, withLineup.players[slot.playerUid]) < Infinity).length;
  assert.ok(realCount >= 5, `Lineup debe incluir mayoría de titulares reales de PlayBall RD (tuvo ${realCount})`);
});

test('B18 (8): Simular fechas reemplaza lesionados del roster diario sin detener ni reiniciar días simulados', () => {
  let career = makeCareer('licey');
  const ownUid = career.manager.currentTeamUid;
  const firstRound = career.universe.rosterCalendar.find(r => r.games.some(g => g.homeTeamUid === ownUid || g.awayTeamUid === ownUid));
  const d1 = firstRound.date;
  career = completeCareerRosters(career, { date: d1 }).career;
  const dailyBatter = career.teams[ownUid].rosterPlan.daily[d1].find(uid => career.players[uid]?.listedPosition !== 'P');
  assert.ok(dailyBatter);

  // Inyectar lesión activa sin limpiar manualmente el roster diario de d1
  career = {
    ...career,
    teams: {
      ...career.teams,
      [ownUid]: {
        ...career.teams[ownUid],
        autoMedicalEvents: [
          { playerUid: dailyBatter, startDate: d1, returnDate: '2026-11-25', severity: 'moderate', title: 'Distensión' }
        ]
      }
    }
  };
  const nextDate = career.universe.rosterCalendar.find(r => r.date > d1)?.date ?? '2026-10-25';
  const sim = simulateFmUntilDate(career, nextDate, new Map(), { autoDeliverMondayRosters: true });
  assert.equal(sim.blocked ?? false, false);
  assert.ok(sim.simulatedDays >= 1);
  assert.ok(sim.career.universe.games.some(g => g.date === d1), 'La jornada con un jugador lesionado debe simularse sin detener ni reiniciar fechas');
});
