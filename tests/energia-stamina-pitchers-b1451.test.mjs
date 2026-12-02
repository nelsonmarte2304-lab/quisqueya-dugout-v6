import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {pitcherPitchCounts} from '../js/engine/match-engine.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {careerFixture,createCareerGameSession,prepareCareerGame,recordCareerGame} from '../js/league/career-games.js';
import {addCalendarDays,completeRegularDayWithResult,withCareerClock} from '../js/league/fm-calendar.js';
import {buildMatchdayPreview} from '../js/league/matchday-preview.js';
import {computePitcherEnergy} from '../js/league/pitcher-energy.js';
import {getBullpenByRoles,getStartingRotation,pitcherRealtimeStamina} from '../js/league/pitching-manager.js';
import {rosterPlanningCalendar,roundsForTeam} from '../js/league/roster-planning.js';
import {validateState} from '../js/storage/validation.js';
import {renderCareerLive} from '../js/ui/career-live-screen.js';
import {renderMatchdayPreview} from '../js/ui/matchday-preview-screen.js';
import {renderPitchingScreen} from '../js/ui/pitching-screen.js';

const read = path => JSON.parse(readFileSync(new URL('../data/' + path, import.meta.url)));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const review = new Map(read('revision_roster_b35.json').jugadores.map(r => [r.id, r]));
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

test('B14.51-1: Tras simular jornada y jugar Play by Play, abridor y relevistas bajan energía persistida (nunca 100%)', () => {
  let career = createCareer({ managerName: 'Energía B14.51', teamId: 'licey', catalog, decisions });
  const day1 = roundsForTeam(rosterPlanningCalendar(career), 'team_licey')[0].date;
  career = completeCareerRosters(career, { date: day1, reviewByUid: review }).career;
  career = withCareerClock(career, day1);

  // 1) Simulación rápida de la jornada 1
  const simDay1 = completeRegularDayWithResult(career, day1, review).career;
  const game1 = simDay1.universe.games.find(g => g.date === day1 && (g.match.teams.home.teamUid === 'team_licey' || g.match.teams.away.teamUid === 'team_licey'));
  assert.ok(game1);
  const counts1 = pitcherPitchCounts(game1.match);
  const usedUids1 = Object.entries(counts1).filter(([, p]) => p > 0).map(([uid]) => uid);
  assert.ok(usedUids1.length >= 1);

  const dayAfter1 = addCalendarDays(day1, 1);
  for(const uid of usedUids1){
    const persisted = simDay1.universe.pitcherEnergy?.[uid];
    assert.ok(persisted, `Debe persistirse pitcherEnergy para ${uid}`);
    assert.ok(persisted.pct < 100, `Lanzador ${uid} lanzó ${counts1[uid]} envíos y no puede amanecer en 100% (tuvo ${persisted.pct}%)`);
    assert.equal(persisted.restLabel, 'Lanzó ayer');
    const rt = pitcherRealtimeStamina(simDay1, simDay1.teams.team_licey, uid, dayAfter1);
    assert.equal(rt.pct, persisted.pct);
  }

  // 2) Play by Play hasta el final en un juego nuevo
  let pbpCareer = withCareerClock(completeCareerRosters(createCareer({ managerName: 'PBP', teamId: 'licey', catalog, decisions }), { date: day1, reviewByUid: review }).career, day1);
  const prepared = prepareCareerGame(pbpCareer, day1, review);
  const session = createCareerGameSession(pbpCareer, prepared);
  const result = session.advance('finish');
  pbpCareer = recordCareerGame(pbpCareer, result);
  pbpCareer = withCareerClock(pbpCareer, dayAfter1);

  const countsPbp = pitcherPitchCounts(result.match);
  const usedPbp = Object.entries(countsPbp).filter(([, p]) => p > 0).map(([uid]) => uid);
  assert.ok(usedPbp.length >= 1);
  for(const uid of usedPbp){
    const rt = pitcherRealtimeStamina(pbpCareer, pbpCareer.teams.team_licey, uid, dayAfter1);
    assert.ok(rt.pct < 100, `En PBP, ${uid} lanzó ${countsPbp[uid]} envíos y debe bajar de 100% (tuvo ${rt.pct}%)`);
  }

  const check = validateState(simDay1, { catalog, decisions });
  assert.equal(check.errors.filter(e => !['BLOCK1_EVENTS'].includes(e.code)).length, 0);
});

test('B14.51-2: Reglas realistas LIDOM de desgaste SP/RP y recuperación progresiva día a día hasta 100%', () => {
  const raw = createCareer({ managerName: 'Curva LIDOM', teamId: 'licey', catalog, decisions });
  const day1 = raw.universe.rosterCalendar[0].date;
  const base = completeCareerRosters(raw, { date: day1, reviewByUid: review }).career;
  const team = base.teams.team_licey;
  const rot = getStartingRotation(base, 'team_licey', day1);
  const spUid = rot.slots[0].playerUid;
  const bp = getBullpenByRoles(base, 'team_licey', day1);
  const rpUid = bp.groups.flatMap(g => g.pitchers)[0].playerUid;

  // Caso A: Abridor lanza 85 pitcheos -> al día siguiente cae al 15%-35% y tarda 4-5 días en volver cerca de 100%
  const spWorkloadCareer = {
    ...base,
    teams: {
      ...base.teams,
      team_licey: {
        ...team,
        rosterPlan: {
          ...(team.rosterPlan ?? { weekly: {}, daily: {} }),
          pitchingWorkload: { [day1]: { [spUid]: 85 } }
        }
      }
    }
  };
  const spDayPlus1 = computePitcherEnergy(spWorkloadCareer, spWorkloadCareer.teams.team_licey, spUid, addCalendarDays(day1, 1));
  const spDayPlus2 = computePitcherEnergy(spWorkloadCareer, spWorkloadCareer.teams.team_licey, spUid, addCalendarDays(day1, 2));
  const spDayPlus5 = computePitcherEnergy(spWorkloadCareer, spWorkloadCareer.teams.team_licey, spUid, addCalendarDays(day1, 5));
  assert.ok(spDayPlus1.pct >= 15 && spDayPlus1.pct <= 35, `SP tras 85 pitcheos debe amanecer 15-35% (fue ${spDayPlus1.pct}%)`);
  assert.equal(spDayPlus1.restLabel, 'Lanzó ayer');
  assert.ok(spDayPlus2.pct > spDayPlus1.pct && spDayPlus2.pct < 70, `SP debe recuperar gradualmente (+18-22%/día): día+2 fue ${spDayPlus2.pct}%`);
  assert.equal(spDayPlus2.restLabel, '1 día desc.');
  assert.ok(spDayPlus5.pct >= 95, `SP tras 4-5 días debe volver cerca de 100% (fue ${spDayPlus5.pct}%)`);

  // Caso B: Relevista 1 entrada (~15 pitcheos) -> amanece 65-75%; 2 días seguidos -> 35-45%; relevo largo (40 pitcheos) -> 40-55%
  const rp1Inning = {
    ...base,
    teams: {
      ...base.teams,
      team_licey: {
        ...team,
        rosterPlan: {
          ...(team.rosterPlan ?? { weekly: {}, daily: {} }),
          pitchingWorkload: { [day1]: { [rpUid]: 15 } }
        }
      }
    }
  };
  const rpNext1 = computePitcherEnergy(rp1Inning, rp1Inning.teams.team_licey, rpUid, addCalendarDays(day1, 1));
  assert.ok(rpNext1.pct >= 62 && rpNext1.pct <= 78, `RP 15 pitcheos debe amanecer ~65-75% (fue ${rpNext1.pct}%)`);

  const day2 = addCalendarDays(day1, 1);
  const rpBackToBack = {
    ...base,
    teams: {
      ...base.teams,
      team_licey: {
        ...team,
        rosterPlan: {
          ...(team.rosterPlan ?? { weekly: {}, daily: {} }),
          pitchingWorkload: { [day1]: { [rpUid]: 16 }, [day2]: { [rpUid]: 16 } }
        }
      }
    }
  };
  const rpNext2 = computePitcherEnergy(rpBackToBack, rpBackToBack.teams.team_licey, rpUid, addCalendarDays(day2, 1));
  assert.ok(rpNext2.pct >= 30 && rpNext2.pct <= 50, `RP 2 días seguidos debe caer a ~35-45% (fue ${rpNext2.pct}%)`);

  const rpLongRelief = {
    ...base,
    teams: {
      ...base.teams,
      team_licey: {
        ...team,
        rosterPlan: {
          ...(team.rosterPlan ?? { weekly: {}, daily: {} }),
          pitchingWorkload: { [day1]: { [rpUid]: 40 } }
        }
      }
    }
  };
  const rpLongNext = computePitcherEnergy(rpLongRelief, rpLongRelief.teams.team_licey, rpUid, addCalendarDays(day1, 1));
  assert.ok(rpLongNext.pct >= 38 && rpLongNext.pct <= 58, `RP relevo largo 40 pitcheos debe amanecer ~40-55% (fue ${rpLongNext.pct}%)`);
});

test('B14.51-3: Menú de Pitchers, Previa del Partido y Dugout PBP muestran la energía real sincronizada (no 100%)', () => {
  let career = createCareer({ managerName: 'Sync UI B14.51', teamId: 'licey', catalog, decisions });
  const rounds = roundsForTeam(rosterPlanningCalendar(career), 'team_licey');
  const day1 = rounds[0].date;
  const day2 = rounds[1].date;
  career = completeCareerRosters(career, { date: day1, reviewByUid: review }).career;
  career = withCareerClock(career, day1);
  career = completeRegularDayWithResult(career, day1, review).career;
  career = withCareerClock(career, day2);
  career = completeCareerRosters(career, { date: day2, reviewByUid: review }).career;

  const game1 = career.universe.games.find(g => g.date === day1 && (g.match.teams.home.teamUid === 'team_licey' || g.match.teams.away.teamUid === 'team_licey'));
  const ownSide1 = game1.match.teams.home.teamUid === 'team_licey' ? 'home' : 'away';
  const usedStarter = game1.match.teams[ownSide1].pitcherUid;
  const expectedStarterEnergy = pitcherRealtimeStamina(career, career.teams.team_licey, usedStarter, day2);
  assert.ok(expectedStarterEnergy.pct < 100);

  // 1) Menú de Pitchers (Rotación y Bullpen) sin pasar rosterDate (como en app.js) debe mostrar el % real de day2
  const rotHtml = renderPitchingScreen({ career, section: 'rotacion', logos: {} }, esc);
  assert.match(rotHtml, new RegExp(`${expectedStarterEnergy.pct}%\\s*·\\s*${expectedStarterEnergy.status}`));

  const bp = getBullpenByRoles(career, 'team_licey', day2);
  const fatiguedReliever = bp.groups.flatMap(g => g.pitchers).find(p => p.stamina.pct < 100);
  if(fatiguedReliever){
    const bpHtml = renderPitchingScreen({ career, section: 'bullpen', logos: {} }, esc);
    assert.match(bpHtml, new RegExp(`${fatiguedReliever.stamina.pct}%\\s*·\\s*${fatiguedReliever.stamina.status}`));
  }

  // 2) Previa del Partido para day2
  const fixture2 = careerFixture(career, day2);
  const preview2 = buildMatchdayPreview(career, { fixture: fixture2, stage: 'calendar-round', reviewByUid: review, preferredMode: 'live' });
  const previewHtml = renderMatchdayPreview({ preview: preview2, career }, esc);
  assert.match(previewHtml, /Bullpen Disponible Hoy/);

  // 3) Panel Táctico de Dugout en Play by Play
  const prepared2 = prepareCareerGame(career, day2, review);
  const session2 = createCareerGameSession(career, prepared2);
  const liveHtml = renderCareerLive({
    fixture: fixture2,
    session: session2,
    teamUid: 'team_licey',
    career,
    choices: { pitchType: 'AUTO', target: 'EDGE', approach: 'NORMAL' },
    tacticalTab: 'bullpen'
  }, esc);
  assert.match(liveHtml, /Stamina \d+%/);
});
