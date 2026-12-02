import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {playCareerRound} from '../js/league/career-games.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
import {
  countNarrationTemplates,
  HOME_CLUB_ANNOUNCERS,
  narrateBattedPlay
} from '../js/ui/play-by-play-narrations.js';
import {liveCommentaryFeed} from '../js/ui/career-live-commentary.js';

const read = p => JSON.parse(readFileSync(new URL('../data/' + p, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const review = new Map(read('revision_roster_b35.json').jugadores.map(r => [r.id, r]));

test('Banco de narraciones supera 110 variantes e inserta defensores y estilos Home Club LIDOM', () => {
  const total = countNarrationTemplates();
  assert.ok(total >= 110, `Se esperaban >= 110 narraciones y hay ${total}`);

  for(const uid of ['team_licey', 'team_escogido', 'team_aguilas', 'team_gigantes', 'team_toros']){
    assert.ok(HOME_CLUB_ANNOUNCERS[uid]?.booth);
  }

  const fakeMatch = {
    half: 'TOP',
    teams: {
      home: {
        teamUid: 'team_licey',
        lineup: [
          { position: 'C', playerUid: 'c1' },
          { position: '1B', playerUid: 'b1' },
          { position: '2B', playerUid: 'b2' },
          { position: '3B', playerUid: 'b3' },
          { position: 'SS', playerUid: 'ss1' },
          { position: 'LF', playerUid: 'lf1' },
          { position: 'CF', playerUid: 'cf1' },
          { position: 'RF', playerUid: 'rf1' }
        ]
      }
    },
    activePitchers: { home: 'p1' }
  };
  const names = {
    bat1: 'Emilio Bonifacio',
    p1: 'César Valdez',
    c1: 'Michael de la Cruz',
    b1: 'Ramón Hernández',
    b2: 'Gustavo Núñez',
    b3: 'Dawel Lugo',
    ss1: 'Sergio Alcántara',
    lf1: 'Mel Rojas Jr.',
    cf1: 'Johan Rojas',
    rf1: 'Aristides Aquino',
    run1: 'Cristhian Adames'
  };
  const name = uid => names[uid] ?? uid;

  const groundOutLine = narrateBattedPlay({
    event: {
      sequence: 1,
      half: 'TOP',
      batterUid: 'bat1',
      pitcherUid: 'p1',
      outcome: 'GROUND_OUT',
      contact: { trajectory: 'GROUND', sector: 'CENTER', careerGroundFielder: { position: 'SS', fielderUid: 'ss1' } }
    },
    runs: [],
    following: []
  }, name, { away: 0, home: 0 }, { match: fakeMatch });

  assert.ok(groundOutLine.includes('Emilio Bonifacio'));
  assert.ok(groundOutLine.includes('Sergio Alcántara'));
  assert.ok(groundOutLine.includes('Ramón Hernández'));

  const tripleLine = narrateBattedPlay({
    event: {
      sequence: 2,
      half: 'TOP',
      batterUid: 'bat1',
      pitcherUid: 'p1',
      outcome: 'TRIPLE',
      contact: { trajectory: 'FLY', sector: 'CENTER' }
    },
    runs: [{ sequence: 3, runnerUid: 'run1' }],
    following: []
  }, name, { away: 0, home: 0 }, { match: fakeMatch });

  assert.ok(tripleLine.includes('Johan Rojas'));
  assert.ok(tripleLine.includes('Cristhian Adames'));
  assert.match(tripleLine, /Rugido azul/);

  const feed = liveCommentaryFeed([
    { sequence: 10, type: 'CAREER_RUNNER_ADVANCE', outcome: 'ADVANCE_ON_WILD_PITCH', pitcherUid: 'p1', catcherUid: 'c1' }
  ], name, { match: fakeMatch });
  assert.ok(feed[0].includes('César Valdez'));
  assert.ok(feed[0].includes('Michael de la Cruz'));
});

test('Simulación de muestra LIDOM produce triples y errores realistas, triple plays casi nulos y Box Score íntegro', () => {
  let career = createCareer({ managerName: 'Scout B14.23', teamId: 'licey', catalog, decisions });
  const rounds = career.universe.rosterCalendar.slice(0, 8); // 24 partidos reales
  for(const day of rounds){
    career = playCareerRound(career, day.date, review);
  }

  let totalPA = 0;
  let totalTriples = 0;
  let totalErrors = 0;
  let totalTriplePlays = 0;

  for(const g of career.universe.games){
    const box = buildBoxScore(g.match);
    for(const side of ['away', 'home']){
      for(const b of Object.values(box.batting[side])){
        totalPA += b.PA;
        totalTriples += b.triples;
        assert.ok(b.H >= b.doubles + b.triples + b.HR);
        assert.ok(b.TB >= b.H);
      }
      totalErrors += box.fielding[side].E;
    }
    for(const e of g.match.events){
      if(e.type === 'BALL_IN_PLAY' && e.outcome === 'TRIPLE_PLAY') totalTriplePlays++;
    }
  }

  assert.ok(totalPA > 1000, `Muestra suficiente de PA: ${totalPA}`);
  assert.ok(totalTriples >= 1, `Deben aparecer triples reales en 24 partidos (obtenidos: ${totalTriples})`);
  assert.ok(totalErrors >= 5, `Deben aparecer errores defensivos reales en 24 partidos (obtenidos: ${totalErrors})`);
  assert.ok(totalTriplePlays <= 1 && (totalTriplePlays / totalPA) < 0.001,
    `Los Triple Plays deben ser casi nulos (obtenidos: ${totalTriplePlays} en ${totalPA} PA)`);
});
