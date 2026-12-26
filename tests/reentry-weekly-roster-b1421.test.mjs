import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {validateState} from '../js/storage/validation.js';
import {careerMatchId} from '../js/league/career-games.js';
import {closeRegularSeason} from '../js/league/regular-qualification.js';
import {careerRoundRobin,startRoundRobin} from '../js/league/round-robin.js';
import {makeReentryPick,reentryDraftView,simulateReentryTurns,startReentryDraft} from '../js/league/reentry-draft.js';
import {reentryPicks} from '../js/league/reentry-membership.js';
import {editDatedRoster,rosterPlanningCalendar,rosterPlanningIssues,roundsForTeam} from '../js/league/roster-planning.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {inheritDailyRosterForDate} from '../js/league/daily-roster-sticky.js';
import {checkGamePreparation} from '../js/league/game-preparation.js';
import {confirmWeeklyRosterDelivery,mondayWeeklyRosterRequirement,rosterWeekKey} from '../js/league/weekly-roster-gate.js';
import {renderRosters} from '../js/ui/roster-screen.js';

const read = p => JSON.parse(readFileSync(new URL('../data/' + p, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const review = new Map(read('revision_roster_b35.json').jugadores.map(r => [r.id, r]));
const uidList = catalog.teams.map(t => t.teamUid);

function buildRoundRobinWithReentry(){
  const career = createCareer({ managerName: 'Dirigente B14.21', teamId: 'licey', catalog, decisions });
  for(const { date, games } of career.universe.rosterCalendar){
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
  let state = startRoundRobin(closeRegularSeason(career));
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
  return state;
}

test('Reglamento LIDOM: A partir del Round Robin solo se entrega Roster Diario (sin Roster Semanal)', () => {
  let career = buildRoundRobinWithReentry();
  const ownUid = career.manager.currentTeamUid;
  const ownPicks = reentryPicks(career).filter(p => p.teamUid === ownUid);
  assert.ok(ownPicks.length > 0);
  const refuerzoUid = ownPicks[0].playerUid;
  assert.ok(!career.teams[ownUid].candidatePlayerUids.includes(refuerzoUid),
    'El refuerzo pertenece a otro club en Serie Regular');

  const rrStage = careerRoundRobin(career);
  const rrRounds = roundsForTeam(rrStage.schedule, ownUid);
  const firstRrRound = rrRounds[0];
  const weekKey = rosterWeekKey(firstRrRound);
  assert.ok(weekKey.startsWith('round-robin:'));

  // En lunes de Round Robin no se exige ni bloquea por Roster Semanal
  const gateBefore = mondayWeeklyRosterRequirement(career, firstRrRound.week);
  assert.equal(gateBefore.required, false);
  assert.equal(gateBefore.blocked, false);
  assert.equal(gateBefore.dailyOnlyPhase, true);

  // Intentar editar o entregar Roster Semanal en Round Robin debe rechazarse
  const calendar = rosterPlanningCalendar(career);
  assert.throws(() => editDatedRoster(career, calendar, firstRrRound.date, {
    list: 'weekly',
    playerUid: refuerzoUid,
    included: true
  }), /solo se utiliza Roster Diario/);
  assert.throws(() => confirmWeeklyRosterDelivery(career, weekKey), /no se entrega Roster Semanal/);

  // Activar refuerzo del Draft de Reingreso directamente en el Roster Diario sin crear rosterPlan.weekly
  career = editDatedRoster(career, calendar, firstRrRound.date, {
    list: 'daily',
    playerUid: refuerzoUid,
    included: true
  });
  assert.equal(career.teams[ownUid].rosterPlan?.weekly?.[weekKey], undefined);
  assert.ok(career.teams[ownUid].rosterPlan.daily[firstRrRound.date].includes(refuerzoUid));

  const auto = completeCareerRosters(career, { date: firstRrRound.date, reviewByUid: review });
  career = auto.career;
  assert.equal(auto.dailyOnly, true);
  assert.equal(auto.weeklyCount, 0);
  assert.equal(career.teams[ownUid].rosterPlan?.weekly?.[weekKey], undefined);
  assert.ok(career.teams[ownUid].rosterPlan.daily[firstRrRound.date].includes(refuerzoUid));

  // Validación y preparación de partido pasan sin propuesta semanal en Round Robin
  assert.deepEqual(rosterPlanningIssues(career, catalog), []);
  const validation = validateState(career, { catalog, decisions });
  assert.deepEqual(validation.errors.filter(e => e.code !== 'BLOCK1_EVENTS'), []);

  const prep = checkGamePreparation(career.teams[ownUid], career.players, firstRrRound, review, career);
  assert.ok(!prep.pending.some(p => p.code === 'WEEKLY_EMPTY' || p.code === 'DAILY_ELIGIBILITY'));

  // Herencia diaria en jornada 2 tampoco crea rosterPlan.weekly
  if(rrRounds[1]){
    const inherited = inheritDailyRosterForDate(career, rrRounds[1].date, { teamUid: ownUid, reviewByUid: review });
    assert.equal(inherited.career.teams[ownUid].rosterPlan?.weekly?.[rosterWeekKey(rrRounds[1])], undefined);
    assert.ok(inherited.activeCount > 0);
  }

  // UI de Rosters oculta controles semanales y muestra regla LIDOM de solo Roster Diario
  const html = renderRosters({ career, rosterDirty: false, careerSaving: false, store: null, rosterDate: firstRrRound.date, rosterReviewByUid: review }, String);
  assert.match(html, /no se entrega Roster Semanal/);
  assert.doesNotMatch(html, /data-roster-list="weekly"/);
  assert.match(html, /data-roster-list="daily"/);
});
