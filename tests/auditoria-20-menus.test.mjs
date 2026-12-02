import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

import {createCareer} from '../js/core/game-state.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {validateState} from '../js/storage/validation.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {sendToParallelLeague} from '../js/league/parallel-league.js';
import {submitTradeOffer, confirmNegotiationTrade} from '../js/league/trade-negotiations.js';
import {isImportPlayer} from '../js/league/rosters.js';
import {stadiumForTeam} from '../js/league/stadiums.js';

import {careerDashboard} from '../js/league/career-dashboard.js';
import {renderCareerDashboard} from '../js/ui/career-dashboard-screen.js';
import {renderInboxScreen} from '../js/ui/inbox-screen.js';
import {renderFmMonthCalendar} from '../js/ui/fm-calendar-bar.js';
import {renderSchedule} from '../js/ui/schedule-screen.js';
import {careerChampionshipHistory} from '../js/league/career-championships.js';
import {renderCareerStats} from '../js/ui/career-stats-screen.js';
import {renderLineupsScreen} from '../js/ui/lineups-screen.js';
import {renderPitchingScreen} from '../js/ui/pitching-screen.js';
import {renderRosters} from '../js/ui/roster-screen.js';
import {renderDepthChartScreen} from '../js/ui/depth-chart-screen.js';
import {renderTraining} from '../js/ui/training-screen.js';
import {renderManagement} from '../js/ui/management-screen.js';
import {renderPressScreen, renderPressRoomScreen} from '../js/ui/press-screen.js';
import {renderSocialFeedScreen} from '../js/ui/social-feed-screen.js';
import {renderFranchises, renderFranchise, renderStadium} from '../js/ui/franchise-screen.js';
import {renderPlayerProfile} from '../js/ui/player-profile-screen.js';
import {renderMarket} from '../js/ui/market-screen.js';
import {renderFreeAgency} from '../js/ui/free-agency-screen.js';
import {renderCareerRookieDraft} from '../js/ui/career-rookie-draft-screen.js';
import {renderPlayerSettings} from '../js/ui/player-settings-screen.js';
import {renderCareerLive} from '../js/ui/career-live-screen.js';
import {createCareerGameSession, playCareerRound, prepareCareerGame} from '../js/league/career-games.js';

const read = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');
const review = new Map(read('revision_roster_b35.json').jugadores.map(row => [row.id, row]));
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));

function makeCareer(teamId = 'licey'){
  let c = withDefaultLeagueContracts(
    createCareer({ managerName: 'Auditor 20M', teamId, catalog, decisions })
  );
  const d1 = c.universe.rosterCalendar[0].date;
  c = completeCareerRosters(c, { date: d1, reviewByUid: review }).career;
  c = playCareerRound(c, d1, review);
  return c;
}

test('Auditoría de los 20 menús, submenús reorganizados, Play by Play, Liga Paralela y Trades', () => {
  let career = makeCareer('licey');
  const d1 = career.universe.rosterCalendar[0].date;
  const d2 = career.universe.rosterCalendar[1].date;
  const team = career.teams.team_licey;
  const catTeam = catalog.teams.find(t => t.teamUid === 'team_licey');

  // 1. Centro de mando
  const dash = renderCareerDashboard(careerDashboard(career, review), career.teams, esc, true, {});
  assert.ok(dash.includes('Clasificación'));

  // 2. Bandeja de entrada (7 filtros)
  for(const filter of ['all','unread','urgent','scouting','trade_offer','staff_med','club']){
    const inbox = renderInboxScreen({ career, filter, logos: {} }, esc);
    assert.ok(inbox.includes('Bandeja de entrada'));
  }

  // 3. Calendario
  const fmCal = renderFmMonthCalendar(career, d2.slice(0, 7), {}, esc);
  const sched = renderSchedule(catalog.teams, 'team_licey', esc, { careerTeamUid: 'team_licey', calendar: career.universe.rosterCalendar, career });
  assert.ok(fmCal.includes('fm-sim-until-form') && sched.length > 100);

  // 4. Estadísticas
  const champHist = careerChampionshipHistory(career);
  for(const scope of ['players','teams','awards']){
    const st = renderCareerStats(career, null, { scope, kind: 'batting', season: '', phase: 'regular', team: '', query: '' }, esc, champHist, {});
    assert.ok(st.length > 50);
  }

  // 5. Lineups (#4 steal-strategy aquí + #6 accesos limpios)
  const lineups = renderLineupsScreen({ career, rosterDate: d2, logos: {}, playerPhotos: {} }, esc);
  assert.ok(lineups.includes('Estrategia de robos'));
  assert.ok(lineups.includes('data-act="steal-strategy"'));
  assert.ok(lineups.includes('data-act="nav" data-id="rosters"'));
  assert.ok(lineups.includes('data-act="nav" data-id="inbox"'));
  assert.equal(lineups.includes('Notas de Prensa y Scouting'), false);

  // 6. Pitcheo (#1 incluye 3ra pestaña Carga y fatiga)
  const pitching = renderPitchingScreen({ career, rosterDate: d2, section: 'carga', logos: {}, playerPhotos: {} }, esc);
  assert.ok(pitching.includes('Rotación Abridora (SP1–SP5)'));
  assert.ok(pitching.includes('Bullpen por Roles'));
  assert.ok(pitching.includes('Carga y fatiga'));
  assert.ok(pitching.includes('Carga de lanzadores'));

  // 7. Rosters (#1 disponibilidad sin Carga de lanzadores + Liga Paralela)
  const youngUid = team.candidatePlayerUids.find(u => !isImportPlayer(career.players[u]) && (career.players[u]?.legacyRatings?.age ?? 30) <= 23);
  if(youngUid) career = sendToParallelLeague(career, youngUid, 'team_licey');
  const rostersDisp = renderRosters({ career, section: 'disponibilidad', rosterDate: d2, rosterCalendar: career.universe.rosterCalendar, rosterReviewByUid: review, catalog, logos: {} }, esc);
  assert.equal(rostersDisp.includes('Carga de lanzadores'), false, 'Carga de lanzadores ya no debe estar en Rosters > Disponibilidad');
  const rostersPar = renderRosters({ career, section: 'paralela', rosterDate: d2, rosterCalendar: career.universe.rosterCalendar, rosterReviewByUid: review, catalog, logos: {} }, esc);
  assert.ok(rostersPar.includes('Liga Paralela'));

  // 8. Depth Chart (#7 atajo Enviar a IL)
  const dc = renderDepthChartScreen({ career, rosterDate: d2, logos: {} }, esc);
  assert.ok(dc.includes('Depth Chart'));
  assert.ok(dc.includes('Enviar a IL'));

  // 9. Entrenamientos (3 pestañas)
  for(const sec of ['agenda','progreso','tecnicos']){
    const tr = renderTraining({ career, section: sec, logos: {}, store: true }, esc);
    assert.ok(tr.includes('Agenda semanal'));
  }

  // 10. Gerencia (#2/#3/#4 contratos, nómina, patrocinadores y estrategia institucional)
  for(const sec of ['contratos','nomina','patrocinadores','estrategia']){
    const mg = renderManagement({ career, section: sec, logos: {}, sponsorLogos: {}, store: true }, esc);
    assert.ok(mg.includes('Relación con la Directiva y Dirección Técnica'));
    assert.ok(mg.includes('data-act="box-office-price"'));
  }

  // 11. Sitio de prensa (#8 aviso compacto hacia Rueda de prensa)
  const press = renderPressScreen({ career, catalog, reviewByUid: review, section: 'portada', logos: {}, mediaAvatars: {}, sponsorLogos: {} }, esc);
  assert.ok(press.includes('Ir a Rueda de prensa'));

  // 12. Rueda de prensa
  const pressRoom = renderPressRoomScreen({ career, reviewByUid: review, topic: 'jornada', logos: {}, mediaAvatars: {}, sponsorLogos: {} }, esc);
  assert.ok(pressRoom.includes('Sala de Rueda de Prensa'));

  // 13. Red Social (X)
  const social = renderSocialFeedScreen({ career, filter: 'all', logos: {}, mediaAvatars: {} }, esc);
  assert.ok(social.includes('LIDOM en X'));

  // 14. Franquicias (#2/#3 solo lectura + enlace a Gerencia, sin controles editables duplicados)
  const franchises = renderFranchises(catalog.teams, esc, {}, {}, career);
  const franchiseOne = renderFranchise(catTeam, career.teams.team_licey, career, 60, esc, {}, {});
  const stadiumOne = renderStadium(stadiumForTeam('team_licey'), catalog.teams, 'Volver', esc, { career, canMutate: true });
  assert.ok(franchises.includes('data-act="open-management-sponsors"'));
  assert.equal(franchises.includes('data-act="franchise-edit-sponsors"'), false);
  assert.equal(franchiseOne.includes('data-act="franchise-edit-sponsors"'), false);
  assert.equal(stadiumOne.includes('data-act="box-office-price"'), false);
  assert.ok(stadiumOne.includes('data-act="open-management-sponsors"'));

  // 15. Jugadores
  const samplePlayer = career.players[team.candidatePlayerUids[0]];
  const pProfile = renderPlayerProfile({ player: samplePlayer, career, catalog, team: catTeam, logos: {} }, esc);
  assert.ok(pProfile.includes(samplePlayer.name));

  // 16. Mercado (#5 sin Borrador de intercambio legacy, solo Centro de Negociaciones FM)
  const mkt = renderMarket({
    career,
    marketFilters: { query: '', teamUid: '', position: '', watchOnly: false },
    tradeCenterTab: 'proposal',
    tradeDesk: { rivalTeamUid: 'team_aguilas', offeredPlayerUids: [], offeredPickIds: [], requestedPlayerUids: [], requestedPickIds: [], counterForId: '', ownFilters: {}, rivalFilters: {} },
    logos: {}
  }, esc);
  assert.ok(mkt.includes('Centro de Negociaciones'));
  assert.equal(mkt.includes('Borrador de intercambio'), false);

  // Flujo real de trade aceptado
  const offUid = career.teams.team_licey.candidatePlayerUids.find(u => !isImportPlayer(career.players[u]) && !(career.teams.team_licey.parallelRosterUids ?? []).includes(u));
  const reqUid = career.teams.team_aguilas.candidatePlayerUids.find(u => !isImportPlayer(career.players[u]));
  const sub = submitTradeOffer(career, { rivalTeamUid: 'team_aguilas', offeredPlayerUids: [offUid], requestedPlayerUids: [reqUid] }, d2);
  sub.career.universe.tradeNegotiations[0].status = 'accepted';
  career = confirmNegotiationTrade(sub.career, sub.negotiation.id, d2).career;

  // 17. Agencia libre
  const fa = renderFreeAgency({ career, agencyTab: 'imports', logos: {} }, esc);
  assert.ok(fa.includes('Pool de Refuerzos Importados'));

  // 18. Draft de novatos
  const draftHtml = renderCareerRookieDraft(career, {}, {}, esc);
  assert.ok(draftHtml.includes('Draft de Novatos'));

  // 19 & 20. Ajustes + Mis carreras (estructura de guardado validada)
  const settingsHtml = renderPlayerSettings({ career, canChange: true }, esc);
  assert.ok(settingsHtml.includes('Simulación'));

  // Play by Play conserva los 9 data-position=
  const prepared = prepareCareerGame(career, d2, review);
  const session = createCareerGameSession(career, prepared);
  const liveHtml = renderCareerLive({ fixture: prepared.fixture, session, teamUid: 'team_licey', career, teamLogos: {}, choices: { pitchType: 'AUTO', target: 'EDGE', approach: 'NORMAL' } }, esc);
  const posMatches = [...liveHtml.matchAll(/data-position="/g)];
  assert.equal(posMatches.length, 9, 'Play by Play debe conservar exactamente 9 data-position=');

  const v = validateState(career, { catalog, decisions });
  assert.equal(v.ok, true, v.errors.map(e => e.message).join('; '));
});
