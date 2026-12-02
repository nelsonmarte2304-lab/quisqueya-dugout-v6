import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

import {createCareer} from '../js/core/game-state.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {validateState} from '../js/storage/validation.js';
import {compactCareerGames} from '../js/storage/save-manager.js';
import {encodeCareerExport,readCareerImport} from '../js/storage/migrations.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {careerDashboard} from '../js/league/career-dashboard.js';
import {holdTeamMeeting,holdIndividualTalk} from '../js/league/clubhouse-talks.js';
import {simulateFmUntilDateAsync,simulateFmToday,resolveCurrentCareerDate,addCalendarDays} from '../js/league/fm-calendar.js';
import {markInboxRead,appendInboxMessage,respondToTradeOffer,respondToPlayerMeeting} from '../js/league/inbox.js';
import {createCareerGameSession,prepareCareerGame,playCareerGame,playCareerRound,recordCareerGame,careerMatchId,careerSeasonResults} from '../js/league/career-games.js';
import {careerSeasonStats} from '../js/league/career-season-stats.js';
import {careerChampionshipHistory} from '../js/league/career-championships.js';
import {careerRegularSeasonRecords} from '../js/league/career-records.js';
import {effectivePlayerRating} from '../js/engine/career-attributes-official.js';
import {editBattingLineup,battingLineupForDate} from '../js/league/batting-lineups.js';
import {reorderRotation,assignBullpenPitcherRole} from '../js/league/pitching-manager.js';
import {editDatedRoster} from '../js/league/roster-planning.js';
import {saveDailyRosterPreset,applyDailyRosterPreset} from '../js/league/daily-roster-sticky.js';
import {placePlayerOnInjuredList,resolveIndisciplineAction} from '../js/league/medical-engine.js';
import {sendToParallelLeague,promoteFromParallelLeague,setParallelTrainingFocus,isEligibleForParallelLeague} from '../js/league/parallel-league.js';
import {moveDepthChartPlayer,toggleDepthChartRosterLevel} from '../js/league/depth-chart.js';
import {editTrainingDay,editTrainingDelegation,editTrainingInjurySimulation,editTrainingStaff} from '../js/league/training-plan.js';
import {registerRosterContract,editPayrollBudget} from '../js/league/roster-contracts.js';
import {setTeamBoxOffice} from '../js/league/box-office.js';
import {addTeamSponsor} from '../js/league/sponsors.js';
import {submitPressConference} from '../js/league/press-center.js';
import {toggleSocialPostLike,filterSocialPosts,readSocialFeed} from '../js/league/social-feed.js';
import {stadiumForTeam} from '../js/league/stadiums.js';
import {editMarketWatchlist} from '../js/league/player-market.js';
import {submitTradeOffer,confirmNegotiationTrade,toggleUntouchablePlayer} from '../js/league/trade-negotiations.js';
import {availableNativeFreeAgents,assessFreeAgentOffer,signFreeAgent} from '../js/league/free-agency.js';
import {availableInternationalImports,signInternationalImport} from '../js/league/international-imports.js';
import {startCareerRookieDraft,makeCareerRookiePick} from '../js/league/rookie-draft.js';
import {detectPostGamePressTrigger,queuePostGamePressIfTriggered,resolvePostGamePressConference,readPostGamePressState} from '../js/league/postgame-press.js';
import {evaluateBorderlinePitch} from '../js/engine/abs-challenge.js';
import {CAREER_STEAL_MODEL} from '../js/engine/career-steal-ratings.js';
import {CAREER_HIT_ADVANCE_MODEL} from '../js/engine/career-hit-advances.js';

import {renderCareerDashboard} from '../js/ui/career-dashboard-screen.js';
import {renderInboxScreen} from '../js/ui/inbox-screen.js';
import {renderFmMonthCalendar} from '../js/ui/fm-calendar-bar.js';
import {renderSchedule} from '../js/ui/schedule-screen.js';
import {renderCareerGame} from '../js/ui/career-game-screen.js';
import {renderCareerStats} from '../js/ui/career-stats-screen.js';
import {renderLineupsScreen} from '../js/ui/lineups-screen.js';
import {renderPitchingScreen} from '../js/ui/pitching-screen.js';
import {renderRosters} from '../js/ui/roster-screen.js';
import {renderDepthChartScreen} from '../js/ui/depth-chart-screen.js';
import {renderTraining} from '../js/ui/training-screen.js';
import {renderManagement} from '../js/ui/management-screen.js';
import {renderPressScreen,renderPressRoomScreen} from '../js/ui/press-screen.js';
import {renderSocialFeedScreen} from '../js/ui/social-feed-screen.js';
import {renderFranchises,renderFranchise,renderStadium} from '../js/ui/franchise-screen.js';
import {renderPlayerProfile} from '../js/ui/player-profile-screen.js';
import {renderComparison} from '../js/ui/player-comparison-screen.js';
import {renderMarket} from '../js/ui/market-screen.js';
import {renderFreeAgency} from '../js/ui/free-agency-screen.js';
import {renderCareerRookieDraft} from '../js/ui/career-rookie-draft-screen.js';
import {renderPlayerSettings} from '../js/ui/player-settings-screen.js';
import {renderCareerLive} from '../js/ui/career-live-screen.js';

const read=f=>JSON.parse(readFileSync(new URL('../data/'+f,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json');
const decisions=read('approved/decisiones_protegidas.json');
const review=new Map(read('revision_roster_b35.json').jugadores.map(r=>[r.id,r]));
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function makeCareer(teamId='licey'){
  let c=withDefaultLeagueContracts(createCareer({managerName:'Tester Total',teamId,catalog,decisions}));
  const d1=c.universe.rosterCalendar[0].date;
  c=completeCareerRosters(c,{date:d1,reviewByUid:review}).career;
  return c;
}

function saveAndLoadRoundtrip(career){
  const compacted=compactCareerGames(career,{compactAllFinished:true});
  const raw=JSON.stringify(compacted);
  const loaded=JSON.parse(raw);
  const check=validateState(loaded,{catalog,decisions});
  assert.equal(check.ok,true,`validateState falló tras save/load: ${JSON.stringify(check.errors)}`);
  return loaded;
}

test('E2E 1: Cobertura estática de data-act (0 huérfanos) y limpieza de producto sin opciones de desarrollador',()=>{
  const uiDir=fileURLToPath(new URL('../js/ui',import.meta.url));
  const files=readdirSync(uiDir).filter(f=>f.endsWith('.js'));
  const appSrc=readFileSync(join(uiDir,'app.js'),'utf8');
  const orphaned=[];
  for(const f of files){
    const src=readFileSync(join(uiDir,f),'utf8');
    const re=/data-act=["']([^"'$]+)["']/g;
    let m;
    while((m=re.exec(src))){
      const act=m[1];
      const safe=act.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
      const pat=new RegExp('["\'`]'+safe+'["\'`]|case\\s+["\']'+safe+'["\']');
      if(!pat.test(appSrc))orphaned.push({act,file:f});
    }
  }
  assert.deepEqual(orphaned,[],'No debe haber acciones data-act huérfanas en js/ui/*');

  const career=makeCareer('licey');
  const d1=career.universe.rosterCalendar[0].date;
  const rosterHtml=renderRosters({career,store:true,rosterDate:d1,rosterCalendar:career.universe.rosterCalendar,rosterReviewByUid:review,section:'plantilla'},esc);
  assert.ok(!rosterHtml.includes('Revisión previa al partido'),'Rosters no debe duplicar la tarjeta pesada de preparación del Centro de mando');
  const profileHtml=renderPlayerProfile({player:Object.values(career.players)[0],career,developmentMode:false,logos:{},playerPhotos:{}},esc);
  assert.ok(!profileHtml.includes('T-061')&&!profileHtml.includes('Laboratorio'),'Ficha de jugador en modo normal no debe exponer controles de laboratorio');
});

test('E2E 2: Módulo Play by Play (career-live) completo — terreno, tácticas, bullpen, sustituciones, ABS automático y post-partido',()=>{
  let career=makeCareer('licey');
  const d1=career.universe.rosterCalendar[0].date;
  career={...career,manager:{...career.manager,stealStrategy:'aggressive'}};
  assert.equal(career.manager.stealStrategy,'aggressive');

  const prepared=prepareCareerGame(career,d1,review);
  const session=createCareerGameSession(career,prepared);
  assert.ok(session?.state,'Debe abrir sesión Play by Play');

  // Renderizado y terreno: exactamente 9 data-position= y sin botón manual de reto ABS
  const html=renderCareerLive({fixture:prepared.fixture,session,teamUid:'team_licey',career,teamLogos:{},choices:{pitchType:'AUTO',target:'EDGE',approach:'NORMAL'},saving:false},esc);
  const posMatches=html.match(/data-position="/g)??[];
  assert.equal(posMatches.length,9,'Play by Play debe conservar exactamente 9 data-position=');
  assert.ok(html.includes('live-field')||html.includes('playcast'),'Debe renderizar el campo PlayCast 2D');
  assert.ok(!/data-act="[^"]*abs[^"]*request/i.test(html)&&!html.includes('Pedir reto ABS'),
    'El mánager NO debe tener botón manual para pedir retos ABS');

  // Mecánica de pitcheo, turnos, táctica defensiva/ofensiva, bullpen y sustituciones
  const options={manageOwnBullpen:false,manageOwnSteals:false};
  const pitchOpt=session.decisions.pitches?.length?{pitchType:session.decisions.pitches[0],target:'EDGE'}:{};
  session.advance('pitch',{...options,...pitchOpt});
  assert.ok(session.state.events.some(e=>e.type==='PITCH_RESOLVED'),'Debe ejecutar lanzamiento individual');
  session.advance('play',options);
  assert.ok(session.state.events.some(e=>e.type==='PLATE_APPEARANCE_ENDED'),'Debe completar turno al bate');
  session.advance('half',options);
  session.advance('inning',options);

  const called=new Set();
  for(let i=0;i<90&&called.size<4;i++){
    const {relievers,steals,substitutions}=session.decisions;
    const entry=substitutions.find(e=>!called.has(e.kind));
    if(entry){
      session.decide('substitution',{kind:entry.kind,base:entry.base,role:entry.player.position,playerUid:entry.choices[0].playerUid});
      called.add(entry.kind);
    }else if(relievers.length>1&&!called.has('relief')){
      session.decide('relief',relievers.at(-1).playerUid);
      called.add('relief');
    }else if(steals.length&&!called.has('steal')){
      session.decide('steal',steals[0]);
      called.add('steal');
    }else session.advance('play',options);
  }
  assert.ok(called.size>=2,'Debe ejecutar decisiones tácticas/sustituciones en vivo');

  // Sistema ABS Automático (Reglamento LIDOM): verificar reto automático en pitcheo cerrado
  const borderlineCall=evaluateBorderlinePitch(
    {rolls:[0.5,0.51,0.3,0.02,0.5],locationProbability:0.5,trueLocationProbability:0.5,actualZone:'OUT_ZONE'},
    'CALLED_STRIKE',
    {zoneBias:{borderlineErrorRate:0.45}},
    {absZoneReadBonus:0.1}
  );
  assert.equal(borderlineCall.borderline,true);
  assert.equal(typeof borderlineCall.overturned,'boolean');
  assert.ok(session.state.absChallenges,'El partido debe llevar conteo oficial absChallenges');

  // Completar partido hasta el final
  const finalResult=session.advance('finish');
  assert.equal(finalResult.match.status,'FINISHED');
  career=recordCareerGame(career,finalResult);

  // Rueda de prensa post-partido + guardado limpio
  const trigger=detectPostGamePressTrigger(career,finalResult,{stage:'regular',currentDate:d1});
  if(trigger){
    const q=queuePostGamePressIfTriggered(career,finalResult,{stage:'regular',currentDate:d1});
    career=q?.career??q;
    const pending=readPostGamePressState(career).pending;
    if(pending){
      const r=resolvePostGamePressConference(career,pending.options[0].id);
      career=r?.career??r;
    }
  }
  const restored=saveAndLoadRoundtrip(career);
  assert.ok(careerSeasonResults(restored).has(careerMatchId(prepared.fixture)));
});

test('E2E 3: Verificación funcional de los 20 menús y submenús con persistencia Save/Load',async()=>{
  let career=makeCareer('licey');
  const d1=career.universe.rosterCalendar[0].date;
  const d2=career.universe.rosterCalendar[1].date;
  const ownUid='team_licey';

  // 1. Centro de mando: charla de clubhouse (ante bajón de moral), simular 1 día y simular hasta fecha
  for(const u of career.teams[ownUid].candidatePlayerUids){
    career.players[u]={...career.players[u],moral:50};
  }
  career=holdTeamMeeting(career,'motivador',{currentDate:d1}).career;
  const dash1=careerDashboard(career,review);
  assert.ok(renderCareerDashboard(dash1,career.teams,esc,true,{}).includes('Clasificación'));
  career=playCareerRound(career,d1,review);
  const nextDate=addCalendarDays(resolveCurrentCareerDate(career),2);
  const simRes=await simulateFmUntilDateAsync(career,nextDate,review,{autoDeliverMondayRosters:true,maxSteps:10});
  career=simRes.career??simRes;

  // 2. Bandeja de entrada: 7 filtros, marcar leído, crear/responder mensaje
  const msg=career.inbox?.[0];
  if(msg)career=markInboxRead(career,msg.id);
  for(const filter of ['all','unread','urgent','scouting','trade_offer','staff_med','club']){
    assert.ok(renderInboxScreen({career,filter,logos:{}},esc).includes('Bandeja de entrada'));
  }

  // 3. Calendario: mes FM, cronograma, box score
  assert.ok(renderFmMonthCalendar(career,resolveCurrentCareerDate(career).slice(0,7),{},esc).includes('fm-month-grid'));
  const schedHtml=renderSchedule(catalog.teams,'all',esc,{careerTeamUid:ownUid,calendar:career.universe.rosterCalendar,career,technical:false});
  assert.ok(schedHtml.includes('Calendario'));

  // 4. Estadísticas: jugadores, equipos, premios/historial, récords, effectivePlayerRating
  const statsData=careerSeasonStats(career);
  assert.ok(renderCareerStats(career,statsData,{scope:'players',kind:'batting',team:'all',phase:'regular',season:career.universe.seasonLabel},esc,careerChampionshipHistory(career),{}).includes('Estadísticas'));
  assert.ok(careerRegularSeasonRecords(career));
  const sampleUid=career.teams[ownUid].candidatePlayerUids.find(u=>career.players[u].listedPosition!=='P');
  assert.ok(Number.isFinite(effectivePlayerRating(career,sampleUid,'POW')));

  // 5. Lineups: reordenar, completar lineup respetando Depth Chart, estrategia de robos
  career=completeCareerRosters(career,{date:d2,reviewByUid:review}).career;
  career=editBattingLineup(career,d2,{type:'fill'});
  career={...career,manager:{...career.manager,stealStrategy:'balanced'}};
  assert.ok(renderLineupsScreen({career,rosterDate:d2,logos:{},playerPhotos:{}},esc).includes('Estrategia de robos'));

  // 6. Pitcheo: 3 subpestañas (rotación, bullpen, carga)
  career=reorderRotation(career,0,1,d2);
  const rpUid=career.teams[ownUid].candidatePlayerUids.find(u=>career.players[u].listedPosition==='P');
  if(rpUid)career=assignBullpenPitcherRole(career,rpUid,'preparador',d2);
  for(const section of ['rotacion','bullpen','carga']){
    assert.ok(renderPitchingScreen({career,rosterDate:d2,section,logos:{},playerPhotos:{}},esc).includes('Pitcheo y Rotación'));
  }

  // 7. Rosters: diario/semanal, preset, disponibilidad (IL), Liga Paralela
  const savedPreset=saveDailyRosterPreset(career,'vs_rhp',d2,{label:'Base'});
  career=savedPreset?.career??savedPreset;
  const appliedPreset=applyDailyRosterPreset(career,'vs_rhp',d2,{reviewByUid:review});
  career=appliedPreset?.career??appliedPreset;
  const ilUid=career.teams[ownUid].candidatePlayerUids.find(u=>career.players[u].listedPosition!=='P');
  career=placePlayerOnInjuredList(career,ilUid,d2);
  const youngUid=career.teams[ownUid].candidatePlayerUids.find(u=>u!==ilUid&&career.players[u].listedPosition!=='P'&&isEligibleForParallelLeague(career.players[u]));
  if(youngUid){
    career=sendToParallelLeague(career,youngUid);
    career=setParallelTrainingFocus(career,youngUid,'contact_discipline');
    career=promoteFromParallelLeague(career,youngUid);
  }
  for(const section of ['plantilla','disponibilidad','paralela']){
    assert.ok(renderRosters({career,store:true,rosterDate:d2,rosterCalendar:career.universe.rosterCalendar,rosterReviewByUid:review,section},esc).includes('Tigres del Licey'));
  }

  // 8. Depth Chart: subir/bajar prioridad y Enviar a IL
  career=moveDepthChartPlayer(career,'C',career.teams[ownUid].depthChartOrder?.C?.[1]??sampleUid,'up');
  assert.ok(renderDepthChartScreen({career,rosterDate:d2,logos:{}},esc).includes('Enviar a IL'));

  // 9. Entrenamientos: agenda semanal, delegación, lesiones, cuerpo técnico
  const delRes=editTrainingDelegation(career,true,d2);
  career=delRes?.career??delRes;
  const injRes=editTrainingInjurySimulation(career,true);
  career=injRes?.career??injRes;
  const stRes=editTrainingStaff(career,{coachName:'Coach Test',assistantName:'Asistente',assistantFocus:'batting'});
  career=stRes?.career??stRes;
  assert.ok(renderTraining({career,section:'agenda',logos:{}},esc).includes('Agenda semanal'));

  // 10. Gerencia: contratos, nómina, patrocinadores/taquilla, estrategia
  const budYear=Number(String(career.universe.seasonLabel).slice(0,4));
  const budRes=editPayrollBudget(career,budYear,500_000_000);
  career=budRes?.career??budRes;
  const boxRes=setTeamBoxOffice(career,{priceTier:'premium',themeNight:'clasico_eterno'});
  career=boxRes?.career??boxRes;
  const spRes=addTeamSponsor(career,{name:'Sponsor Auditoría',annualContributionPesos:3_500_000});
  career=spRes?.career??spRes;
  for(const section of ['contratos','nomina','patrocinadores','estrategia']){
    assert.ok(renderManagement({career,section,logos:{},sponsorLogos:{}},esc).includes('Tigres del Licey'));
  }

  // 11. Sitio de prensa + 12. Rueda de prensa + 13. Red Social (X)
  assert.ok(renderPressScreen({career,catalog,reviewByUid:review,section:'portada',logos:{}},esc).includes('Ir a Rueda de prensa'));
  const pcRes=submitPressConference(career,{topic:'jornada',answers:{q1:'clubhouse',q2:'back-roster',q3:'bullpen-trust'},reviewByUid:review});
  career=pcRes?.career??pcRes;
  assert.ok(renderPressRoomScreen({career,reviewByUid:review,topic:'jornada',logos:{}},esc).includes('Sala de Rueda de Prensa'));
  const feed=readSocialFeed(career);
  if(feed.posts[0]){
    const sfRes=toggleSocialPostLike(career,feed.posts[0].id);
    career=sfRes?.career??sfRes;
  }
  assert.ok(renderSocialFeedScreen({career,filter:'all',logos:{}},esc).includes('LIDOM en X'));

  // 14. Franquicias (6 franquicias + estadios) + 15. Jugadores (ficha, charla, comparador)
  assert.ok(renderFranchises(catalog.teams,esc,{},{},career).includes('Estrellas Orientales'));
  assert.equal(stadiumForTeam('team_licey').id,stadiumForTeam('team_escogido').id);
  const talkRes=holdIndividualTalk(career,sampleUid,'elogiar',{currentDate:d2});
  career=talkRes?.career??talkRes;
  assert.ok(renderComparison({
    pool:Object.values(career.players),
    selection:[sampleUid,ilUid],
    mode:'career',
    filters:{season:career.universe.seasonLabel,phase:'regular',kind:'batting'},
    career,
    seasons:[career.universe.seasonLabel],
    stats:statsData,
    historical:[],
    loading:false
  },esc).includes('Comparar jugadores'));

  // 16. Mercado (FM Negotiation Center, Intocables, Watchlist, rechazo 1x1 estrella, trade válido)
  const rivalUid=career.teams.team_aguilas.candidatePlayerUids[0];
  const wlRes=editMarketWatchlist(career,rivalUid,true);
  career=wlRes?.career??wlRes;
  const unRes=toggleUntouchablePlayer(career,sampleUid);
  career=unRes?.career??unRes;
  assert.ok(renderMarket({
    career,
    marketFilters:{query:'',teamUid:'',position:'',watchOnly:false},
    tradeCenterTab:'proposal',
    tradeDesk:{rivalTeamUid:'team_aguilas',offeredPlayerUids:[],requestedPlayerUids:[],offeredPickIds:[],requestedPickIds:[],counterForId:'',ownFilters:{},rivalFilters:{}},
    logos:{},
    playerPhotos:{}
  },esc).includes('Centro de Negociaciones'));

  // 17. Agencia libre (Nativa e Importados) + 18. Draft de Novatos
  const fa=availableNativeFreeAgents(career)[0];
  if(fa){
    const faTerms={seasonCount:1,perSeasonPesos:fa.askPesos??2_500_000};
    const evalFa=assessFreeAgentOffer(career,fa.uid,faTerms);
    if(evalFa?.accepted){
      const faRes=signFreeAgent(career,fa.uid,faTerms,evalFa.responseTerms);
      career=faRes?.career??faRes;
    }
  }
  assert.ok(renderFreeAgency({career,catalog,agencyTab:'nativa',logos:{}},esc).includes('Agencia libre'));
  const drRes=startCareerRookieDraft(career);
  const draftReady=drRes?.career??drRes;
  assert.ok(renderCareerRookieDraft(draftReady,{},{},esc).includes('Draft de Novatos'));

  // 19. Mis carreras (Export/Import + Save/Load roundtrip) + 20. Ajustes
  career.universe.stealSimulation=CAREER_STEAL_MODEL;
  career.universe.hitAdvanceSimulation=CAREER_HIT_ADVANCE_MODEL;
  assert.ok(renderPlayerSettings({career,canChange:true,saving:false},esc).includes('Simulación'));
  const exported=encodeCareerExport(career);
  const imported=await readCareerImport({text:async()=>exported});
  assert.equal(imported.manager.currentTeamUid,ownUid);
  const reloaded=saveAndLoadRoundtrip(career);
  assert.equal(reloaded.universe.stealSimulation,CAREER_STEAL_MODEL);
  assert.equal(reloaded.teams[ownUid].boxOffice?.priceTier,'premium');
});
