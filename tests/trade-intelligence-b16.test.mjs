import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

import {createCareer} from '../js/core/game-state.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {isImportPlayer} from '../js/league/rosters.js';
import {makeDraftPickId} from '../js/league/draft-picks.js';
import {
  classifyTradePlayerTier,
  computeTeamNeeds
} from '../js/league/trade-intelligence.js';
import {
  addCalendarDays,
  counterNegotiation,
  evaluatePreliminaryStance,
  probeRivalInterest,
  resolveDueTradeNegotiations,
  submitTradeOffer,
  teamTradeNeeds
} from '../js/league/trade-negotiations.js';
import {
  findAiTradeCandidates,
  runAiTradeStep
} from '../js/league/ai-trades.js';
import {renderTradeNegotiationCenter} from '../js/ui/trade-draft-screen.js';

const read = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const esc = s => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const uid = (name, teamId) => catalog.players.find(p => p.name === name && (!teamId || p.sourceTeamId === teamId)).playerUid;

function makeCareer(teamId = 'licey'){
  return withDefaultLeagueContracts(
    createCareer({ managerName: 'Dirigente B16', teamId, catalog, decisions })
  );
}

test('B16 (1): Cálculo dinámico de Team Needs ante bajas o falta de profundidad en una posición', () => {
  const career = makeCareer('licey');
  const baseNeeds = computeTeamNeeds(career, 'team_licey');
  assert.ok(baseNeeds.needs.length >= 1 && baseNeeds.needs.length <= 3);
  assert.ok(baseNeeds.allGroupScores.SP !== undefined);
  assert.ok(baseNeeds.allGroupScores.C !== undefined);

  // Simular bajas por lesión en todos los receptores (C) de Licey
  const liceyCatchers = career.teams.team_licey.candidatePlayerUids
    .filter(u => career.players[u]?.listedPosition === 'C');
  assert.ok(liceyCatchers.length >= 2);

  const injuredCareer = structuredClone(career);
  injuredCareer.teams.team_licey.injuryPeriods = liceyCatchers.map(u => ({
    playerUid: u,
    startDate: '2026-10-18',
    endDate: '2026-11-20'
  }));

  const injuredNeeds = teamTradeNeeds(injuredCareer, 'team_licey');
  assert.ok(
    injuredNeeds.allGroupScores.C > baseNeeds.allGroupScores.C,
    'Las bajas en receptoría deben elevar el puntaje de necesidad de C'
  );
  assert.ok(
    injuredNeeds.needs.some(n => n.group === 'C'),
    'Receptoría (C) debe aparecer en las prioridades de Team Needs tras las bajas'
  );

  // Verificar que los excedentes también se detectan cuando existen
  const allTeamNeeds = Object.keys(career.teams).map(t => computeTeamNeeds(career, t));
  assert.ok(allTeamNeeds.some(info => info.needs.length >= 1));
});

test('B16 (2): La IA rechaza ofertas 1-por-1 por Estrellas/Aces y exige paquetes multi-jugador + picks', () => {
  const career = makeCareer('licey');

  // Justin Martinez (P, OVR 91) es Ace; Leody Taveras (OF, OVR 83) es Estrella
  const aceUid = uid('Justin Martinez', 'aguilas');
  const aceTier = classifyTradePlayerTier(career, aceUid, 'team_aguilas');
  assert.equal(aceTier.isStarOrAce, true);
  assert.equal(aceTier.tier, 'Ace');

  const starUid = uid('Leody Taveras', 'aguilas');
  const starTier = classifyTradePlayerTier(career, starUid, 'team_aguilas');
  assert.equal(starTier.isStarOrAce, true);
  assert.equal(starTier.tier, 'Estrella');

  // Oferta 1-por-1 por un Ace (incluso con un buen lanzador como Albert Abreu)
  const oneForOneStance = evaluatePreliminaryStance(career, {
    rivalTeamUid: 'team_aguilas',
    offeredPlayerUids: [uid('Albert Abreu', 'licey')],
    requestedPlayerUids: [aceUid]
  });
  assert.equal(oneForOneStance.stance, 'difficult');
  assert.equal(oneForOneStance.starProtection.triggered, true);
  assert.match(oneForOneStance.detail, /1-por-1|paquete/i);

  // Enviar formalmente el 1-por-1 y resolver: debe rechazarse (nunca aceptarse ni contraofertar 1-por-1 barato)
  const submitted = submitTradeOffer(career, {
    rivalTeamUid: 'team_aguilas',
    offeredPlayerUids: [uid('Albert Abreu', 'licey')],
    requestedPlayerUids: [aceUid]
  }, '2026-10-18');
  const resolved = resolveDueTradeNegotiations(
    submitted.career,
    addCalendarDays('2026-10-18', 3)
  );
  const neg = resolved.career.universe.tradeNegotiations.find(n => n.id === submitted.negotiation.id);
  assert.equal(neg.status, 'rejected');
  assert.match(neg.rivalReason, /1-por-1|paquete/i);

  // Sondear interés por el Ace debe sugerir un paquete multi-jugador + pick alto
  const probe = probeRivalInterest(career, {
    rivalTeamUid: 'team_aguilas',
    requestedPlayerUids: [aceUid]
  });
  assert.ok(probe.offeredPlayerUids.length >= 2, 'Debe sugerir al menos 2 jugadores por un Ace');
  assert.ok(probe.offeredPickIds.length >= 1, 'Debe incluir al menos 1 pick del Draft por un Ace');
  assert.ok(probe.offeredPlayerUids.every(u => !isImportPlayer(career.players[u])));

  // Un paquete masivo (2 jugadores + pick de 1ra ronda) sí abre la negociación
  const pick2026R1 = makeDraftPickId(2026, 1, 'team_licey');
  const massiveStance = evaluatePreliminaryStance(career, {
    rivalTeamUid: 'team_aguilas',
    offeredPlayerUids: [uid('Luis Gil', 'licey'), uid('Sergio Alcántara', 'licey')],
    offeredPickIds: [pick2026R1],
    requestedPlayerUids: [aceUid]
  });
  assert.equal(massiveStance.starProtection.triggered, false);
  assert.ok(['open', 'skeptical'].includes(massiveStance.stance));
});

test('B16 (3): Trades IA vs IA y contraofertas responden a necesidades, prohíben importados y conservan UI', () => {
  let career = makeCareer('licey');

  // Revisar candidatos IA vs IA: 0 importados y 0 cambios 1-por-1 con Estrellas/Aces
  const candidates = findAiTradeCandidates(career, { limit: 12 });
  assert.ok(candidates.length >= 2);
  for(const c of candidates){
    const allPlayers = [...c.offeredUids, ...c.requestedUids];
    assert.ok(allPlayers.every(u => !isImportPlayer(career.players[u])), 'IA no debe incluir importados');
    const isOneForOne = c.offeredUids.length === 1 && c.requestedUids.length === 1
      && (c.offeredPickIds?.length ?? 0) === 0 && (c.requestedPickIds?.length ?? 0) === 0;
    if(isOneForOne){
      for(const u of c.offeredUids){
        assert.equal(classifyTradePlayerTier(career, u, c.teamUid).isStarOrAce, false);
      }
      for(const u of c.requestedUids){
        assert.equal(classifyTradePlayerTier(career, u, c.rivalUid).isStarOrAce, false);
      }
    }
  }

  // Ejecutar un trade IA vs IA y verificar prensa
  const step = runAiTradeStep(career, { force: true, date: '2026-10-20' });
  assert.equal(step.executed.length, 1);
  career = step.career;
  assert.ok(career.universe.pressCenter.tradeReports.length >= 1);

  // Verificar flujo de contraoferta existente con jugador Regular (no estrella)
  const regularTarget = (career.teams.team_escogido?.candidatePlayerUids ?? [])
    .find(u => !isImportPlayer(career.players[u]) && !classifyTradePlayerTier(career, u, 'team_escogido').isStarOrAce);
  assert.ok(regularTarget, 'Escogido debe conservar al menos un jugador regular intercambiable');
  const offer = submitTradeOffer(career, {
    rivalTeamUid: 'team_escogido',
    offeredPlayerUids: [uid('Andrew Pérez', 'licey')],
    requestedPlayerUids: [regularTarget]
  }, '2026-10-21');
  const due = resolveDueTradeNegotiations(offer.career, addCalendarDays('2026-10-21', 3));
  const neg = due.career.universe.tradeNegotiations.find(n => n.id === offer.negotiation.id);
  assert.ok(['countered', 'rejected'].includes(neg.status));
  if(neg.status === 'countered'){
    const cp = neg.counterProposal;
    assert.ok([...cp.offeredPlayerUids, ...cp.requestedPlayerUids].every(u => !isImportPlayer(due.career.players[u])));
    const countered = counterNegotiation(due.career, neg.id, cp, '2026-10-25');
    assert.equal(countered.universe.tradeNegotiations.find(n => n.id === neg.id).status, 'pending');
  }

  // Verificar que la UI conserva mesa de negociación, contraofertas y muestra Busca / Excedente / Blindado
  const html = renderTradeNegotiationCenter({
    career,
    careerSaving: false,
    store: true,
    logos: {},
    tradeCenterTab: 'proposal',
    tradeDesk: {
      rivalTeamUid: 'team_aguilas',
      offeredPlayerUids: [uid('Luis Gil', 'licey')],
      offeredPickIds: [],
      requestedPlayerUids: [uid('Justin Martinez', 'aguilas')],
      requestedPickIds: []
    }
  }, esc);
  assert.match(html, /Busca:/);
  assert.match(html, /Blindado/);
  assert.match(html, /Blindaje de Franquicia/);
});
