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
import {confirmWeeklyRosterDelivery,mondayWeeklyRosterRequirement,rosterWeekKey} from '../js/league/weekly-roster-gate.js';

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

test('Entrega y validación del roster semanal en Round Robin acepta refuerzos del Draft de Reingreso', () => {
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

  // Añadir manualmente el jugador drafteado al roster semanal de Round Robin y completar el resto
  const calendar = rosterPlanningCalendar(career);
  career = editDatedRoster(career, calendar, firstRrRound.date, {
    list: 'weekly',
    playerUid: refuerzoUid,
    included: true
  });
  career = completeCareerRosters(career, { date: firstRrRound.date, reviewByUid: review }).career;

  assert.ok(
    career.teams[ownUid].rosterPlan.weekly[weekKey].includes(refuerzoUid),
    'El refuerzo del Draft de Reingreso debe quedar incluido en el roster semanal del Round Robin'
  );

  // Confirmar entrega semanal sin lanzar "<Nombre> no pertenece al catálogo de esta franquicia"
  const delivered = confirmWeeklyRosterDelivery(career, weekKey);
  assert.deepEqual(rosterPlanningIssues(delivered, catalog), []);
  const validation = validateState(delivered, { catalog, decisions });
  assert.deepEqual(validation.errors.filter(e => e.code !== 'BLOCK1_EVENTS'), []);

  const gate = mondayWeeklyRosterRequirement(delivered, firstRrRound.week);
  assert.equal(gate.required, true);
  assert.equal(gate.delivered, true);
  assert.equal(gate.blocked, false);
  assert.equal(gate.weekKey, weekKey);
});
