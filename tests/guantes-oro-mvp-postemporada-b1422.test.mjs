import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {validateState} from '../js/storage/validation.js';
import {careerMatchId,playCareerRound} from '../js/league/career-games.js';
import {closeRegularSeason} from '../js/league/regular-qualification.js';
import {careerRoundRobin,playRoundRobinDay,startRoundRobin} from '../js/league/round-robin.js';
import {closeRoundRobin,playRoundRobinTiebreak,roundRobinQualification} from '../js/league/round-robin-qualification.js';
import {makeReentryPick,reentryDraftView,simulateReentryTurns,startReentryDraft} from '../js/league/reentry-draft.js';
import {careerFinalSeries,playFinalGame,startFinalSeries} from '../js/league/final-series.js';
import {finalImportDraftView,makeFinalImportPick,simulateFinalImportTurns,startFinalImportDraft} from '../js/league/final-import-draft.js';
import {
  evaluateFinalSeriesMvp,
  evaluateGoldGloves,
  evaluateRoundRobinMvp,
  evaluateSeasonAwards,
  GOLD_GLOVE_POSITIONS
} from '../js/league/awards.js';
import {careerChampionshipHistory} from '../js/league/career-championships.js';
import {renderCareerStats} from '../js/ui/career-stats-screen.js';

const read = p => JSON.parse(readFileSync(new URL('../data/' + p, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const review = new Map(read('revision_roster_b35.json').jugadores.map(r => [r.id, r]));
const uidList = catalog.teams.map(t => t.teamUid);

function buildPartialRegularCareer(){
  let career = createCareer({ managerName: 'Dirigente B14.22', teamId: 'licey', catalog, decisions });
  // Simular las primeras 2 jornadas reales para poblar box.fielding y box.batting/pitching reales
  const firstTwo = career.universe.rosterCalendar.slice(0, 2);
  for(const day of firstTwo){
    career = playCareerRound(career, day.date, review);
  }
  return career;
}

function buildClosedRegularCareer(){
  let career = buildPartialRegularCareer();
  // Completar el resto de la Serie Regular para poder cerrar rápidamente
  for(const { date, games } of career.universe.rosterCalendar.slice(2)){
    for(const game of games){
      const { homeTeamUid, awayTeamUid } = game;
      const winner = uidList.indexOf(homeTeamUid) < uidList.indexOf(awayTeamUid) ? 'home' : 'away';
      const score = winner === 'home' ? { home: 2, away: 1 } : { home: 1, away: 2 };
      career.universe.games.push({
        date,
        season: career.universe.seasonLabel,
        match: {
          matchId: careerMatchId({ ...game, date }),
          score,
          winner,
          events: [],
          teams: { home: career.teams[homeTeamUid], away: career.teams[awayTeamUid] }
        }
      });
    }
  }
  return closeRegularSeason(career);
}

test('Guantes de Oro LIDOM otorgan las 9 posiciones, publican prensa y se muestran en Premios e Historial', () => {
  const career = buildPartialRegularCareer();
  const seasonLabel = career.universe.seasonLabel;
  const gg = evaluateGoldGloves(career, seasonLabel);
  assert.equal(gg.length, 9);
  assert.deepEqual(gg.map(g => g.position), [...GOLD_GLOVE_POSITIONS]);
  assert.ok(gg.every(g => g.playerUid && g.name && g.teamUid && g.summary));

  const res = evaluateSeasonAwards(career, '2026-12-20');
  assert.ok(res.awards);
  assert.equal(res.awards.goldGloves.length, 9);
  assert.ok(res.career.universe.pressCenter.awardNotes.some(n => n.id === `press_gold_gloves_${seasonLabel}`));
  assert.match(res.inboxMessage.body, /Guantes de Oro/);

  const html = renderCareerStats(
    res.career,
    null,
    { scope: 'awards', kind: 'batting', season: '', phase: 'regular', team: '', query: '' },
    String,
    careerChampionshipHistory(res.career),
    {}
  );
  assert.match(html, /Guantes de Oro LIDOM/);
  assert.match(html, /MVP de Postemporada/);
  assert.match(html, /gold-gloves-grid/);
});

test('MVP del Round Robin y MVP de la Serie Final se calculan, guardan, notifican y renderizan', () => {
  let state = startRoundRobin(buildClosedRegularCareer());
  state = startReentryDraft(state, review);
  while(!reentryDraftView(state).complete){
    const view = reentryDraftView(state);
    if(view.turn !== state.manager.currentTeamUid){
      state = simulateReentryTurns(state);
      continue;
    }
    const nativePick = view.choices.find(item => item.condition === 'Nativo');
    state = makeReentryPick(state, (nativePick ?? view.choices[0]).playerUid);
  }

  // Jugar las 18 jornadas del Round Robin para poder cerrarlo
  const rr = careerRoundRobin(state);
  for(const day of rr.schedule){
    state = playRoundRobinDay(state, day.date, review);
  }
  state = closeRoundRobin(state);
  while(roundRobinQualification(state)?.status === 'tiebreak'){
    state = playRoundRobinTiebreak(state, review);
  }

  const rrMvpRes = evaluateRoundRobinMvp(state, rr.schedule.at(-1).date);
  assert.ok(rrMvpRes.award);
  assert.ok(rrMvpRes.award.playerUid);
  assert.ok(rrMvpRes.inboxMessage);
  assert.equal(rrMvpRes.inboxMessage.category, 'awards');
  assert.equal(evaluateRoundRobinMvp(rrMvpRes.career, rr.schedule.at(-1).date).award, null, 'Idempotencia del MVP RR');
  state = rrMvpRes.career;

  // Draft de Importados de la Final + Serie Final
  state = startFinalImportDraft(state, review);
  while(!finalImportDraftView(state).complete){
    const view = finalImportDraftView(state);
    if(view.turn !== state.manager.currentTeamUid){
      state = simulateFinalImportTurns(state);
      continue;
    }
    state = makeFinalImportPick(state, view.choices[0].playerUid);
  }
  state = startFinalSeries(state);
  while(!careerFinalSeries(state).champion){
    const series = careerFinalSeries(state);
    state = playFinalGame(state, series.next.gameId, review);
  }

  const series = careerFinalSeries(state);
  const finalMvpRes = evaluateFinalSeriesMvp(state, series.fixtures.at(-1)?.date ?? '2027-01-25');
  assert.ok(finalMvpRes.award);
  assert.equal(finalMvpRes.award.championTeamUid, series.champion);
  assert.ok(finalMvpRes.inboxMessage);
  assert.equal(evaluateFinalSeriesMvp(finalMvpRes.career).award, null, 'Idempotencia del MVP Final');
  state = finalMvpRes.career;

  const seasonLabel = state.universe.seasonLabel;
  assert.ok(state.universe.awards.seasons[seasonLabel].roundRobinMvp);
  assert.ok(state.universe.awards.seasons[seasonLabel].finalSeriesMvp);
  assert.ok(state.universe.pressCenter.awardNotes.some(n => n.id === `press_rr_mvp_${seasonLabel}`));
  assert.ok(state.universe.pressCenter.awardNotes.some(n => n.id === `press_final_mvp_${seasonLabel}`));

  const validation = validateState(state, { catalog, decisions });
  assert.deepEqual(validation.errors.filter(e => e.code !== 'BLOCK1_EVENTS'), []);

  const html = renderCareerStats(
    state,
    null,
    { scope: 'awards', kind: 'batting', season: '', phase: 'regular', team: '', query: '' },
    String,
    careerChampionshipHistory(state),
    {}
  );
  assert.match(html, /MVP del Round Robin/);
  assert.match(html, /MVP de la Serie Final/);
  assert.ok(html.includes(finalMvpRes.award.name));
});
