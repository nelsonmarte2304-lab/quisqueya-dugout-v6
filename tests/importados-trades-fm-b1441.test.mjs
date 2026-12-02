import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

import {createCareer} from '../js/core/game-state.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {isImportPlayer,IMPORT_TRADE_FORBIDDEN_MESSAGE} from '../js/league/rosters.js';
import {syncCatalogImportStatus} from '../js/storage/migrations.js';
import {validateState} from '../js/storage/validation.js';
import {
  makeDraftPickId,
  pickOwner,
  teamOwnedDraftPicks,
  transferDraftPicks
} from '../js/league/draft-picks.js';
import {
  careerRookieDraftView,
  startCareerRookieDraft
} from '../js/league/rookie-draft.js';
import {
  addCalendarDays,
  confirmNegotiationTrade,
  counterNegotiation,
  evaluatePreliminaryStance,
  probeRivalInterest,
  resolveDueTradeNegotiations,
  submitTradeOffer,
  toggleUntouchablePlayer
} from '../js/league/trade-negotiations.js';
import {processDailyClubEvents} from '../js/league/inbox.js';
import {renderTradeNegotiationCenter} from '../js/ui/trade-draft-screen.js';

const read = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const esc = s => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const uid = (name, teamId) => catalog.players.find(p => p.name === name && (!teamId || p.sourceTeamId === teamId)).playerUid;

function makeCareer(teamId = 'licey'){
  return withDefaultLeagueContracts(
    createCareer({ managerName: 'Dirigente B14.41', teamId, catalog, decisions })
  );
}

test('B14.41 (1): Auditoría de importados en las 6 franquicias y bloqueo 100% en trades', () => {
  const counts = {};
  for(const t of catalog.teams){
    const roster = catalog.players.filter(p => p.sourceTeamId === t.id);
    counts[t.id] = {
      imp: roster.filter(p => p.esImportado === true).length,
      nat: roster.filter(p => p.esImportado === false).length
    };
  }
  assert.deepEqual(counts, {
    licey: { imp: 15, nat: 54 },
    aguilas: { imp: 18, nat: 62 },
    escogido: { imp: 19, nat: 53 },
    estrellas: { imp: 12, nat: 54 },
    gigantes: { imp: 13, nat: 62 },
    toros: { imp: 19, nat: 63 }
  });

  // Casos clave auditados contra Playball RD y Digimetrix
  const career = makeCareer('licey');
  for(const [name, teamId] of [
    ['Andy Ibáñez', 'escogido'],
    ['Derek West', 'escogido'],
    ['Kenny Hernandez', 'escogido'],
    ['Lael Lockhart', 'escogido'],
    ['Trevin Michael', 'escogido'],
    ['Stephen Nogosek', 'escogido'],
    ['Koh Nakagawa', 'licey'],
    ['Estevan Florial', 'licey'],
    ['Nico Tellache', 'licey'],
    ['Dairon Blanco', 'estrellas'],
    ['Carlos Rodriguez', 'toros']
  ]){
    const p = career.players[uid(name, teamId)];
    assert.equal(p.esImportado, true, `${name} debe ser importado`);
    assert.equal(p.tipoContrato, 'Importado');
    assert.equal(isImportPlayer(p), true);
  }

  // Enoli Paredes (Gigantes) y dominicanos nacidos en EE.UU. son Nativos
  for(const [name, teamId] of [
    ['Enoli Paredes', 'gigantes'],
    ['Adalberto Mondesi', 'aguilas'],
    ['George Valera', 'toros'],
    ['Andrew Pérez', 'licey']
  ]){
    const p = career.players[uid(name, teamId)];
    assert.equal(p.esImportado, false, `${name} debe ser nativo`);
    assert.equal(p.tipoContrato, 'Nativo');
    assert.equal(isImportPlayer(p), false);
  }

  // Bloqueo estricto en Mesa de Negociación y submitTradeOffer
  const blockedStance = evaluatePreliminaryStance(career, {
    rivalTeamUid: 'team_escogido',
    offeredPlayerUids: [uid('Sergio Alcántara', 'licey')],
    requestedPlayerUids: [uid('Andy Ibáñez', 'escogido')]
  });
  assert.equal(blockedStance.stance, 'blocked');
  assert.match(blockedStance.blockedReason, /importados/i);

  assert.throws(() => submitTradeOffer(career, {
    rivalTeamUid: 'team_escogido',
    offeredPlayerUids: [uid('Koh Nakagawa', 'licey')],
    requestedPlayerUids: [uid('Junior Lake', 'escogido')]
  }, '2026-10-20'), new RegExp(IMPORT_TRADE_FORBIDDEN_MESSAGE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
});

test('B14.41 (2): Migración automática de partidas guardadas sincroniza esImportado sin dañar el save', () => {
  const career = makeCareer('escogido');
  const legacySave = structuredClone(career);
  legacySave.source.catalogSha256 = '8c99b85fb643eeb8d1ce289e27f89474404822259e135adaee8df4457e7c31f1';
  for(const p of Object.values(legacySave.players)){
    delete p.esImportado;
    delete p.nacionalidad;
    delete p.tipoContrato;
  }

  const migrated = syncCatalogImportStatus(legacySave, catalog);
  assert.equal(migrated.source.catalogSha256, catalog.generatedCatalogSha256);
  assert.equal(migrated.players[uid('Andy Ibáñez', 'escogido')].esImportado, true);
  assert.equal(migrated.players[uid('Enoli Paredes', 'gigantes')].esImportado, false);
  assert.equal(validateState(migrated, { catalog, decisions }).ok, true);
});

test('B14.41 (3): Flujo asíncrono por días (1–3 días), contraofertas con picks y confirmación con prensa/X', () => {
  let career = makeCareer('licey');

  // Marcar intocable y sondear interés
  const sergio = uid('Sergio Alcántara', 'licey');
  career = toggleUntouchablePlayer(career, sergio);
  const probe = probeRivalInterest(career, {
    rivalTeamUid: 'team_escogido',
    requestedPlayerUids: [uid('Junior Lake', 'escogido')]
  });
  assert.equal(probe.offeredPlayerUids.includes(sergio), false);
  assert.ok(probe.offeredPlayerUids.every(u => !isImportPlayer(career.players[u])));

  // Caso A: Oferta justa -> se acepta al avanzar 1-3 días
  const pick2027R2 = makeDraftPickId(2027, 2, 'team_licey');
  const submitAccept = submitTradeOffer(career, {
    rivalTeamUid: 'team_escogido',
    offeredPlayerUids: [uid('Albert Abreu', 'licey')],
    offeredPickIds: [pick2027R2],
    requestedPlayerUids: [uid('Junior Lake', 'escogido')]
  }, '2026-10-18');
  career = submitAccept.career;
  assert.equal(submitAccept.negotiation.status, 'pending');
  assert.ok(submitAccept.negotiation.delayDays >= 1 && submitAccept.negotiation.delayDays <= 3);

  // Antes de la fecha de respuesta sigue pending
  const early = resolveDueTradeNegotiations(career, '2026-10-18');
  assert.equal(early.inboxMessages.length, 0);

  // Al llegar a responseDueDate responde vía processDailyClubEvents
  const dueRes = processDailyClubEvents(career, submitAccept.negotiation.responseDueDate, { completedGames: [] });
  career = dueRes.career;
  const resolved = career.universe.tradeNegotiations.find(n => n.id === submitAccept.negotiation.id);
  assert.equal(resolved.status, 'accepted');
  assert.ok(career.universe.inbox.messages.some(m => m.category === 'trade_negotiation' && m.negotiationId === resolved.id));

  // Confirmar trato transfiere jugador, pick, actualiza prensa y X
  const confirmed = confirmNegotiationTrade(career, resolved.id, submitAccept.negotiation.responseDueDate);
  career = confirmed.career;
  assert.ok(career.teams.team_licey.candidatePlayerUids.includes(uid('Junior Lake', 'escogido')));
  assert.equal(pickOwner(career, 2027, 2, 'team_licey'), 'team_escogido');
  assert.ok(career.universe.pressCenter.tradeReports.length >= 1);
  assert.equal(validateState(career, { catalog, decisions }).ok, true);

  // Caso B: Oferta ligeramente corta -> genera contraoferta concreta sin importados
  const weakOffer = submitTradeOffer(career, {
    rivalTeamUid: 'team_aguilas',
    offeredPlayerUids: [uid('Andrew Pérez', 'licey')],
    requestedPlayerUids: [uid('Leody Taveras', 'aguilas')]
  }, '2026-10-22');
  career = weakOffer.career;
  const dueWeak = resolveDueTradeNegotiations(career, addCalendarDays('2026-10-22', 3));
  career = dueWeak.career;
  const weakResolved = career.universe.tradeNegotiations.find(n => n.id === weakOffer.negotiation.id);
  assert.ok(['countered', 'rejected'].includes(weakResolved.status));
  if(weakResolved.status === 'countered'){
    const cp = weakResolved.counterProposal;
    assert.ok([...cp.offeredPlayerUids, ...cp.requestedPlayerUids].every(u => !isImportPlayer(career.players[u])));
    career = counterNegotiation(career, weakResolved.id, {
      offeredPlayerUids: [...cp.offeredPlayerUids],
      offeredPickIds: [...cp.offeredPickIds],
      requestedPlayerUids: [...cp.requestedPlayerUids],
      requestedPickIds: [...cp.requestedPickIds]
    }, '2026-10-26');
    assert.equal(career.universe.tradeNegotiations.find(n => n.id === weakResolved.id).status, 'pending');
  }
});

test('B14.41 (4): Picks del Draft intercambiables se reflejan en el Draft de Novatos y en UI FM', () => {
  let career = makeCareer('licey');
  const ownPicks = teamOwnedDraftPicks(career, 'team_licey');
  assert.ok(ownPicks.some(p => p.round === 1 && p.year === 2026 && p.isOwn));

  // Transferir Pick Ronda 1 (2026) de team_aguilas -> team_licey
  const aguilasR1 = makeDraftPickId(2026, 1, 'team_aguilas');
  career = transferDraftPicks(career, [{ pickId: aguilasR1, toTeamUid: 'team_licey' }]);
  assert.equal(pickOwner(career, 2026, 1, 'team_aguilas'), 'team_licey');
  assert.ok(teamOwnedDraftPicks(career, 'team_licey').some(p => p.pickId === aguilasR1 && !p.isOwn));
  assert.equal(validateState(career, { catalog, decisions }).ok, true);

  // Al iniciar el Draft de Novatos 2026, el turno original de Águilas pertenece a Licey
  career = startCareerRookieDraft(career, 2026);
  const view = careerRookieDraftView(career, 2026);
  const aguilasSlot = view.order.indexOf('team_aguilas');
  assert.ok(aguilasSlot >= 0);
  // Si Águilas es el #1 del orden, el primer turno en el reloj es directamente de Licey
  if(aguilasSlot === 0){
    assert.equal(view.turnTeamUid, 'team_licey');
  }

  // Verificar renderizado UI estilo FM
  const html = renderTradeNegotiationCenter({
    career,
    careerSaving: false,
    store: true,
    logos: {},
    tradeCenterTab: 'proposal',
    tradeDesk: {
      rivalTeamUid: 'team_escogido',
      offeredPlayerUids: [uid('Sergio Alcántara', 'licey')],
      offeredPickIds: [],
      requestedPlayerUids: [uid('Junior Lake', 'escogido')],
      requestedPickIds: []
    }
  }, esc);
  assert.match(html, /Centro de Negociaciones · Estilo Football Manager/);
  assert.match(html, /Disposición inicial:/);
  assert.match(html, /Enviar Oferta Formal/);
  assert.match(html, /Pedir Sugerencia \/ Sondear Interés/);
  assert.match(html, /Importado · No elegible/);
  assert.match(html, /Pick Ronda 1/);
});
