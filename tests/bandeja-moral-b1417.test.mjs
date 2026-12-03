import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {validateState} from '../js/storage/validation.js';
import {applyMatchAction} from '../js/engine/match-engine.js';
import {createCareerGameSession, playCareerRound} from '../js/league/career-games.js';
import {
  applyPostGameMorale,
  clubhouseChemistry,
  DEFAULT_PLAYER_MORALE,
  moralePerformanceShift,
  moraleTier,
  playerMoraleValue
} from '../js/league/player-morale.js';
import {
  generateIncomingTradeOffer,
  processDailyClubEvents,
  respondToPlayerMeeting,
  respondToTradeOffer,
  unreadInboxCount
} from '../js/league/inbox.js';
import {advanceFmDay, simulateFmToday} from '../js/league/fm-calendar.js';
import {submitPressConference} from '../js/league/press-center.js';
import {careerDashboard} from '../js/league/career-dashboard.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {tradePlayerOvr} from '../js/league/trade-evaluation.js';
import {renderInboxScreen} from '../js/ui/inbox-screen.js';
import {renderCareerDashboard} from '../js/ui/career-dashboard-screen.js';
import {renderPlayerProfile} from '../js/ui/player-profile-screen.js';
import {renderRosters} from '../js/ui/roster-screen.js';
import {careerSeasonStats} from '../js/league/career-season-stats.js';

const read = p => JSON.parse(readFileSync(new URL('../data/' + p, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const review = new Map(read('revision_roster_b35.json').jugadores.map(r => [r.id, r]));

function makeCareer(){
  return withDefaultLeagueContracts(
    createCareer({ managerName: 'Dirigente FM', teamId: 'licey', catalog, decisions })
  );
}

test('Moral inicial, etiquetas visuales y compatibilidad con guardados JSON antiguos', () => {
  const career = makeCareer();
  const sample = Object.values(career.players)[0];
  assert.equal(sample.moral, DEFAULT_PLAYER_MORALE);
  assert.equal(validateState(career, { catalog, decisions }).ok, true);

  assert.equal(moraleTier(95).label, 'Eufórico');
  assert.equal(moraleTier(70).label, 'Contento');
  assert.equal(moraleTier(50).label, 'Normal');
  assert.equal(moraleTier(30).label, 'Inquieto');
  assert.equal(moraleTier(15).label, 'Descontento');

  // Guardado antiguo sin moral ni inbox sigue siendo válido
  const legacySave = structuredClone(career);
  for(const p of Object.values(legacySave.players)) delete p.moral;
  delete legacySave.universe.inbox;
  assert.equal(validateState(legacySave, { catalog, decisions }).ok, true);
  assert.equal(playerMoraleValue(Object.values(legacySave.players)[0]), DEFAULT_PLAYER_MORALE);
  assert.equal(unreadInboxCount(legacySave), 0);
});

test('Reglas de variación de moral: tiempo de juego (titulares vs suplentes <68) y rachas', () => {
  let career = makeCareer();
  const ownUid = career.manager.currentTeamUid;
  const ownTeam = career.teams[ownUid];

  // Identificar una estrella (OVR >= 75) y un suplente (OVR < 68) del club
  const starUid = ownTeam.candidatePlayerUids.find(uid => (tradePlayerOvr(uid) ?? 0) >= 75);
  const benchUid = ownTeam.candidatePlayerUids.find(uid => {
    const ovr = tradePlayerOvr(uid);
    return ovr !== null && ovr < 68;
  });
  assert.ok(starUid && benchUid);

  // Simular 4 partidos donde ninguno de los dos participa (banca)
  const fakeMatch = {
    status: 'FINISHED',
    winner: 'home',
    teams: {
      away: { teamUid: 'team_aguilas', pitcherUid: 'x1', initialLineup: [] },
      home: { teamUid: ownUid, pitcherUid: 'x2', initialLineup: [] }
    },
    events: []
  };

  const starStart = playerMoraleValue(career.players[starUid]);
  const benchStart = playerMoraleValue(career.players[benchUid]);
  for(let i = 0; i < 4; i++){
    const res = applyPostGameMorale(career, [{ date: `2026-10-1${i + 5}`, match: fakeMatch }], `2026-10-1${i + 5}`);
    career = res.career;
  }
  assert.ok(playerMoraleValue(career.players[starUid]) < starStart, 'Estrella OVR >= 75 pierde moral tras 4 juegos sin acción');
  assert.equal(playerMoraleValue(career.players[benchUid]), benchStart, 'Suplente OVR < 68 no se queja por estar en banca');

  // Racha de derrotas baja moral del plantel; racha de victorias la sube
  const lossCareer = makeCareer();
  const roundDates = lossCareer.universe.rosterCalendar.slice(0, 3).map(d => d.date);
  let losing = lossCareer;
  for(const d of roundDates){
    const g = {
      season: losing.universe.seasonLabel,
      date: d,
      match: {
        status: 'FINISHED',
        winner: 'away',
        teams: {
          away: { teamUid: 'team_aguilas', pitcherUid: 'x1', initialLineup: [] },
          home: { teamUid: ownUid, pitcherUid: 'x2', initialLineup: [] }
        },
        events: []
      }
    };
    losing = { ...losing, universe: { ...losing.universe, games: [...losing.universe.games, g] } };
  }
  const chemBefore = clubhouseChemistry(losing).average;
  const afterLoss = applyPostGameMorale(losing, [losing.universe.games.at(-1)], roundDates.at(-1)).career;
  assert.ok(clubhouseChemistry(afterLoss).average < chemBefore);
});

test('Rueda de prensa impacta la moral del plantel según respaldo vs exigencia', () => {
  const base = makeCareer();
  const initialAvg = clubhouseChemistry(base).average;

  const supportive = submitPressConference(base, {
    topic: 'clubhouse',
    answers: { q1: 'clubhouse', q2: 'back-roster', q3: 'bullpen-trust' },
    reviewByUid: review
  });
  assert.ok(supportive.moraleDelta > 0);
  assert.ok(clubhouseChemistry(supportive.career).average > initialAvg);

  const demanding = submitPressConference(base, {
    topic: 'mercado',
    answers: { q1: 'demanding', q2: 'open-market', q3: 'lineup-merit' },
    reviewByUid: review
  });
  assert.ok(demanding.moraleDelta < 0);
  assert.ok(clubhouseChemistry(demanding.career).average < initialAvg);
});

test('Motor de simulación aplica bono clutch (+2%..+3%) en eufóricos y -3% en descontentos', () => {
  assert.equal(moralePerformanceShift(92, true), 0.03);
  assert.equal(moralePerformanceShift(84, true), 0.02);
  assert.equal(moralePerformanceShift(84, false), 0);
  assert.equal(moralePerformanceShift(20, false), -0.03);
  assert.equal(moralePerformanceShift(20, true), -0.03);

  const baseCareer = makeCareer();
  const round = baseCareer.universe.rosterCalendar[0];
  const ownUid = baseCareer.manager.currentTeamUid;
  const game = round.games.find(g => g.homeTeamUid === ownUid || g.awayTeamUid === ownUid);
  const fixture = { ...game, date: round.date, round: round.round, week: round.week };

  // Partido con moral normal (68): sin careerMorale
  const baseSession = createCareerGameSession(baseCareer, {
    fixture,
    clubs: {
      away: { teamUid: fixture.awayTeamUid, name: baseCareer.teams[fixture.awayTeamUid].name, pitcherUid: baseCareer.teams[fixture.awayTeamUid].candidatePlayerUids.find(u => baseCareer.players[u].listedPosition === 'P'), pitcherName: 'P1', pitchingStaff: [], lineup: baseCareer.teams[fixture.awayTeamUid].candidatePlayerUids.filter(u => baseCareer.players[u].listedPosition !== 'P').slice(0, 9).map((u, idx) => ({ playerUid: u, name: baseCareer.players[u].name, position: ['C','1B','2B','3B','SS','LF','CF','RF','DH'][idx] })), bench: [] },
      home: { teamUid: fixture.homeTeamUid, name: baseCareer.teams[fixture.homeTeamUid].name, pitcherUid: baseCareer.teams[fixture.homeTeamUid].candidatePlayerUids.find(u => baseCareer.players[u].listedPosition === 'P'), pitcherName: 'P2', pitchingStaff: [], lineup: baseCareer.teams[fixture.homeTeamUid].candidatePlayerUids.filter(u => baseCareer.players[u].listedPosition !== 'P').slice(0, 9).map((u, idx) => ({ playerUid: u, name: baseCareer.players[u].name, position: ['C','1B','2B','3B','SS','LF','CF','RF','DH'][idx] })), bench: [] }
    }
  });
  assert.equal(baseSession.state.careerMorale, undefined);

  // Con bateador descontento (moral 15) vs normal: whiffGivenSwing debe subir en +3%
  const awayBatter = baseSession.state.teams.away.lineup[0].playerUid;
  const unhappyCareer = {
    ...baseCareer,
    players: {
      ...baseCareer.players,
      [awayBatter]: { ...baseCareer.players[awayBatter], moral: 15 }
    }
  };
  const unhappySession = createCareerGameSession(unhappyCareer, {
    fixture,
    clubs: {
      away: baseSession.state.teams.away,
      home: baseSession.state.teams.home
    }
  });
  assert.equal(unhappySession.state.careerMorale[awayBatter], 15);

  const s1 = applyMatchAction(applyMatchAction(baseSession.state, { type: 'START_MATCH' }), { type: 'SIMULATE_PITCH', target: 'EDGE', approach: 'NORMAL' });
  const s2 = applyMatchAction(applyMatchAction(unhappySession.state, { type: 'START_MATCH' }), { type: 'SIMULATE_PITCH', target: 'EDGE', approach: 'NORMAL' });
  const p1 = s1.events.find(e => e.type === 'PITCH_RESOLVED').pitch;
  const p2 = s2.events.find(e => e.type === 'PITCH_RESOLVED').pitch;
  assert.deepEqual(p1.rolls, p2.rolls, 'RNG se mantiene intacto');
  assert.ok(p2.whiffGivenSwing > p1.whiffGivenSwing, 'Bateador descontento tiene mayor probabilidad de abanicar');
});

test('Bandeja de entrada: ofertas de cambio IA (límite 3-4 días), aceptar, rechazar, contraofertar, reportes y reuniones', () => {
  let career = makeCareer();
  const date1 = career.universe.rosterCalendar[0].date;

  // Oferta entrante con ventana abierta
  const offerMsg = generateIncomingTradeOffer(career, date1);
  assert.ok(offerMsg, 'Genera oferta entrante válida');
  assert.equal(offerMsg.category, 'trade_offer');
  assert.ok(offerMsg.tradeOffer.rivalOfferedUids.length >= 1 && offerMsg.tradeOffer.rivalOfferedUids.length <= 3);
  assert.ok(offerMsg.tradeOffer.userRequestedUids.length >= 1 && offerMsg.tradeOffer.userRequestedUids.length <= 3);

  const rivalOvr = offerMsg.tradeOffer.rivalOvr;
  const userOvr = offerMsg.tradeOffer.userOvr;
  const asymmetricPkg = offerMsg.tradeOffer.rivalOfferedUids.length !== offerMsg.tradeOffer.userRequestedUids.length;
  assert.ok(Math.abs(rivalOvr - userOvr) <= 6 || offerMsg.tradeOffer.isProspect || asymmetricPkg);

  // Inyectar oferta y verificar límite de frecuencia (al día siguiente NO debe generar otra)
  career = {
    ...career,
    universe: {
      ...career.universe,
      inbox: {
        messages: [offerMsg, ...career.universe.inbox.messages],
        lastTradeOfferDate: date1,
        lastMorningDigestDate: ''
      }
    }
  };
  const nextDay = new Date(Date.parse(date1 + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);
  assert.equal(generateIncomingTradeOffer(career, nextDay), null, 'Respeta cooldown de 3-4 días');

  // Contraofertar abre borrador en el Mercado
  const counterRes = respondToTradeOffer(career, offerMsg.id, 'counter');
  assert.ok(counterRes.career.teams[career.manager.currentTeamUid].tradeDraft);
  assert.equal(counterRes.targetUid, offerMsg.tradeOffer.rivalOfferedUids[0]);

  // Aceptar mueve jugadores y pasa validación
  const acceptRes = respondToTradeOffer(career, offerMsg.id, 'accept');
  assert.ok(acceptRes.career.teams[career.manager.currentTeamUid].candidatePlayerUids.includes(offerMsg.tradeOffer.rivalOfferedUids[0]));
  assert.equal(validateState(acceptRes.career, { catalog, decisions }).ok, true);

  // Rechazar marca como rechazada
  const rejectRes = respondToTradeOffer(career, offerMsg.id, 'reject');
  assert.equal(rejectRes.career.universe.inbox.messages.find(m => m.id === offerMsg.id).tradeOffer.status, 'rejected');

  // Jugador descontento dispara mensaje de reunión y respuesta ajusta moral
  const ownUid = career.manager.currentTeamUid;
  const starUid = career.teams[ownUid].candidatePlayerUids[0];
  career = {
    ...career,
    players: { ...career.players, [starUid]: { ...career.players[starUid], moral: 18 } }
  };
  const roundGame = {
    date: date1,
    match: {
      status: 'FINISHED',
      winner: 'home',
      teams: {
        away: { teamUid: 'team_aguilas', pitcherUid: 'x1', initialLineup: [] },
        home: { teamUid: ownUid, pitcherUid: 'x2', initialLineup: [] }
      },
      events: []
    }
  };
  const daily = processDailyClubEvents(career, nextDay, { completedGames: [roundGame] });
  const meetingMsg = daily.career.universe.inbox.messages.find(m => m.category === 'player' && m.playerUid === starUid);
  assert.ok(meetingMsg, 'Jugador con moral <= 25 genera mensaje urgente en bandeja');

  const promised = respondToPlayerMeeting(daily.career, meetingMsg.id, 'promise');
  assert.ok(promised.morale > 18);

  // Simular día completo mediante fm-calendar genera eventos en bandeja
  const simDay = simulateFmToday(makeCareer(), review);
  assert.ok(simDay.career.universe.inbox.messages.length >= 1);
  const adv = advanceFmDay(simDay.career);
  assert.ok(adv.career.universe.inbox.messages.length >= 1);

  // UI renderiza Bandeja, Centro de mando con alerta urgente, Ficha y Rosters con moral
  const inboxHtml = renderInboxScreen({ career: daily.career, selectedId: meetingMsg.id, filter: 'all', canMutate: true, logos: {} }, String);
  assert.match(inboxHtml, /Bandeja de entrada/);
  assert.match(inboxHtml, /Prometer más turnos/);

  const dash = careerDashboard(daily.career, review);
  const dashHtml = renderCareerDashboard(dash, daily.career.teams, String, false, {});
  assert.match(dashHtml, /Despacho urgente/);

  const profileHtml = renderPlayerProfile({
    player: daily.career.players[starUid],
    career: daily.career,
    review: null,
    owner: daily.career.teams[ownUid],
    season: daily.career.universe.seasonLabel,
    phase: 'regular',
    stats: careerSeasonStats(daily.career, daily.career.universe.seasonLabel, '', 'regular'),
    backLabel: 'Volver',
    logos: {}
  }, String);
  assert.match(profileHtml, /Moral individual/);
  assert.match(profileHtml, /Descontento/);

  const rostersHtml = renderRosters({ career: daily.career, store: {}, rosterReviewByUid: review, logos: {} }, String);
  assert.match(rostersHtml, /Química del clubhouse/);
  assert.match(rostersHtml, /morale-pill/);
});
