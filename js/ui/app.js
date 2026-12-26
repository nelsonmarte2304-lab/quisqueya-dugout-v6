import {CAREER_RANGE_MODEL} from '../engine/career-fielding.js';
import {careerStealStrategies,isCareerStealStrategy} from '../engine/career-steal-strategy.js';
import {CAREER_HIT_ADVANCE_MODEL} from '../engine/career-hit-advances.js';
import {CAREER_CATCHER_STEAL_MODEL,CAREER_STEAL_MODEL} from '../engine/career-steal-ratings.js';
import {activeRepertoirePilot} from '../engine/career-repertoires.js';
import {OFFICIAL_ATTRIBUTE_MODE} from '../engine/career-attributes-official.js';
import {EXPANDED_ATTRIBUTE_MODE} from '../engine/career-attributes-b107.js';
import {officialRosterRatings as hybridRatings} from '../league/official-roster-ratings.js';
import {renderComparison} from './player-comparison-screen.js';
import {renderCatalogScope} from './catalog-scope-screen.js';
import {careerDashboard} from '../league/career-dashboard.js';
import {renderCareerDashboard,resolveDashboardShortcut} from './career-dashboard-screen.js';
import {renderSchedule} from './schedule-screen.js';
import {gameStatPhase,renderCareerGame} from './career-game-screen.js';
import {careerRegularSeasonRecords} from '../league/career-records.js';
import {renderCareerRecords} from './career-records-screen.js';
import {careerChampionshipHistory} from '../league/career-championships.js';
import {renderCareerStatRows,renderCareerStats} from './career-stats-screen.js';
import {careerSeasonStats,careerStatPhases} from '../league/career-season-stats.js';
import {regularQualification,closeRegularSeason,playRegularTiebreak} from '../league/regular-qualification.js';
import {renderRegularQualification} from './regular-qualification-screen.js';
import {careerRoundRobin,roundRobinFixture,startRoundRobin,playRoundRobinDay} from '../league/round-robin.js';
import {renderRoundRobin} from './round-robin-screen.js';
import {makeReentryPick,simulateReentryComplete,simulateReentryOnePick,simulateReentryRound,simulateReentryTurns,startReentryDraft} from '../league/reentry-draft.js';
import {renderReentryDraft} from './reentry-screen.js';
import {closeRoundRobin,playRoundRobinTiebreak,roundRobinQualification} from '../league/round-robin-qualification.js';
import {careerFinalSeries,playFinalGame,startFinalSeries} from '../league/final-series.js';
import {makeFinalImportPick,simulateFinalImportComplete,simulateFinalImportOnePick,simulateFinalImportRound,simulateFinalImportTurns,startFinalImportDraft} from '../league/final-import-draft.js';
import {renderFinalImportDraft} from './final-import-draft-screen.js';
import {renderFinalSeries} from './final-series-screen.js';
import {renderRoundRobinQualification} from './round-robin-qualification-screen.js';
import {careerFixture,careerMatchId,careerSeasonResults,prepareCareerGame,playCareerGame,playCareerRound,
  createCareerGameSession,createPostRegularGameSession,recordCareerGame} from '../league/career-games.js';
import {renderCareerLive} from './career-live-screen.js';
import {mountLiveField3D,cancelLiveField3D,detachLiveField3DCanvas,setLive3DCameraPreset,setLive3DLightingMode,replayLastLiveField3D} from './career-live-3d.js';
import {getAudioSettings,setAudioMuted,playSoundForMatchEvent} from './stadium-audio.js';
import {renderRosters} from './roster-screen.js';
import {renderTraining} from './training-screen.js';
import {playerOwners,playerProfileLink,renderPlayerProfile} from './player-profile-screen.js';
import {rosterPlanningCalendar} from '../league/roster-planning.js';
import {editTrainingDay,editTrainingDelegation,editTrainingFocus,editTrainingInjurySimulation,editTrainingStaff,useReferenceTrainingStaff} from '../league/training-plan.js';
import {renderFranchise,renderFranchises,renderStadium} from './franchise-screen.js';
import {stadiumById,stadiumForGame} from '../league/stadiums.js';
import {upgradeTeamInfrastructure} from '../league/club-infrastructure.js';
import {fireCoach,hireCoach,renewCoach} from '../league/coaching-staff.js';
import {retireTeamNumber} from '../league/hall-of-fame.js';
import {makeRolePromise} from '../league/clubhouse-chemistry.js';
import {MLB_PERMISSIONS_MODES,MLB_PERMISSION_MODE_LABELS,requestMlbPermissionExtension} from '../league/mlb-permissions.js';
import {contractFilters,matchesContractFilter,renderManagement} from './management-screen.js';
import {renderMarket,renderMarketResults} from './market-screen.js';
import {editMarketWatchlist} from '../league/player-market.js';
import {editTradeDraft,IMPORT_TRADE_FORBIDDEN_MESSAGE,rivalTeamForPlayer} from '../league/trade-draft.js';
import {executeTrade} from '../league/trade-execution.js';
import {
  confirmNegotiationTrade,
  counterNegotiation,
  probeRivalInterest,
  submitTradeOffer,
  toggleUntouchablePlayer,
  withdrawNegotiation
} from '../league/trade-negotiations.js';
import {makeDraftPick,readDraft,saveDraft,startDraft} from '../draft/replay.js';
import {renderDraft,renderDraftProspects} from './draft-screen.js';
import {assessFreeAgentOffer,availableFreeAgents,availableNativeFreeAgents,signFreeAgent} from '../league/free-agency.js';
import {notifySeasonEndExpiringContracts,processMarch15ContractCutoff} from '../league/offseason.js';
import {delegateCareerRookieDraft,makeCareerRookiePick,simulateCareerRookieOnePick,simulateCareerRookieRound,simulateCareerRookieUntilUserTurn,startCareerRookieDraft} from '../league/rookie-draft.js';
import {generateSocialPostsForEvent} from '../league/social-feed.js';
import {renderFreeAgency,renderFreeAgentRows} from './free-agency-screen.js';
import {sameTradePlayers} from '../league/trade-player-groups.js';
import {assessRosterOffer,editPayrollBudget,registerRosterContract,STAT_INCENTIVE_TYPES} from '../league/roster-contracts.js';
import {editInjuryPeriod} from '../league/injuries.js';
import {editCareerRoster,isImportPlayer} from '../league/rosters.js';
import {completeCareerRosters} from '../league/automatic-rosters.js';
import {battingLineupForDate,editBattingLineup} from '../league/batting-lineups.js';
import {buildDatedSchedule} from '../league/regular-schedule.js';
import {advanceCalendarSeason,careerForCalendarSeason,withSeasonCalendar} from '../league/calendar-seasons.js';
import {editDatedRoster,roundsForTeam} from '../league/roster-planning.js';
import {editStartingPitcher} from '../league/starting-rotation.js';
import {suggestStartingPitcher} from '../league/starter-proposal.js';
import {editPitchingWorkload} from '../league/pitching-workload.js';
import {makeDemoMatch} from '../engine/match-engine.js';
import {openLabStorage} from '../lab/lab-store.js';
import {renderLabScreen,handleLabAction} from './lab-screen.js';
import {createCareer} from '../core/game-state.js';
import {createUid,normalizeName} from '../core/identities.js';
import {assignLegacyManagerBackground,ensureManagerProfile,readManagerProfile} from '../core/manager-profile.js';
import {renderManagerBackgroundSelector} from './manager-profile-ui.js';
import {validateState} from '../storage/validation.js';
import {encodeCareerExport,readCareerImport,inspectImport,forkImportedCareer,syncCatalogImportStatus} from '../storage/migrations.js';
import {applyGlobalSimSettings,saveGlobalSimSettings} from '../storage/global-settings.js';
import {CAREER_REVISION_CONFLICT,openStorage} from '../storage/save-manager.js';

import {renderPlayerSettings} from './player-settings-screen.js';
import {loadTeamLogo,readTeamLogos,renderTeamLogoSettings,setTeamLogo,teamLogo} from './team-logos.js';
import {loadMediaAvatar,readMediaAvatars,renderMediaAvatarSettings,setMediaAvatar} from './media-avatar.js';
import {renderSocialFeedScreen} from './social-feed-screen.js';
import {toggleSocialPostLike} from '../league/social-feed.js';
import {addTeamSponsor,loadSponsorLogo,primarySponsorForTeam,readSponsorLogos,removeTeamSponsor,renderSponsorBadge,setSponsorLogo,updateTeamSponsor} from '../league/sponsors.js';
import {setTeamBoxOffice} from '../league/box-office.js';
import {availableInternationalImports,evaluateImportOffer,signInternationalImport} from '../league/international-imports.js';
import {positionChip,ratingBadge} from './club-ui.js';
import {applyLiveRadarSpeed,buildRadarAnimationScript,cancelLiveFieldRadar,captureRadarSnapshot,mountLiveFieldRadar,RADAR_SPEEDS,readLiveRadarSpeed,replayLastLiveFieldRadar,saveLiveRadarSpeed} from './career-live-radar.js';
import {runAiTradeStep} from '../league/ai-trades.js';
import {submitPressConference} from '../league/press-center.js';
import {renderPressRoomScreen,renderPressScreen} from './press-screen.js';
import {appendInboxMessage,markAllInboxRead,markInboxRead,processDailyClubEvents,respondToPlayerMeeting,respondToTradeOffer,unreadInboxCount} from '../league/inbox.js';
import {applyCoachInstruction} from '../league/bench-coach.js';
import {renderInboxScreen} from './inbox-screen.js';
import {renderDepthChartScreen} from './depth-chart-screen.js';
import {renderLineupsScreen} from './lineups-screen.js';
import {renderPitchingScreen} from './pitching-screen.js';
import {applyLineupDrop,autoFillUnifiedLineup,reorderBattingOrder,substituteLineupFromBench,swapLineupFieldPositions} from '../league/lineup-manager.js';
import {assignBullpenPitcherRole,reorderRotation,setRotationSlot} from '../league/pitching-manager.js';
import {replaceInjuredOnWeeklyRoster} from '../league/weekly-roster-gate.js';
import {moveDepthChartPlayer,toggleDepthChartRosterLevel} from '../league/depth-chart.js';
import {placePlayerOnInjuredList,resolveIndisciplineAction} from '../league/medical-engine.js';
import {evaluateFinalSeriesMvp,evaluateRoundRobinMvp,evaluateSeasonAwards} from '../league/awards.js';
import {acceptJobOffer,endFiredCareer,evaluateBoardStage,isManagerUnemployed} from '../league/board-expectations.js';
import {loadPlayerPhoto,readPlayerPhotos,renderPlayerAvatar,setPlayerPhoto} from './player-avatar.js';
import {playerHandedness,playerSecondaryPositions} from '../league/player-bt-positions.js';
import {checkMondayRosterGateForPlay,confirmWeeklyRosterDelivery,mondayWeeklyRosterRequirement} from '../league/weekly-roster-gate.js';
import {clearActiveCareerUid,clearLiveGameCheckpoint,loadLiveGameCheckpoint,readActiveCareerUid,rememberActiveCareerUid,restoreLiveGameFromCheckpoint,saveLiveGameCheckpoint} from '../storage/live-checkpoint.js';
import {clearLiveCareer,lastLiveCareer,recoverLiveCheckpoint,startLiveCheckpoint} from '../storage/mobile-live-checkpoint.js';
import {mobileDevice,renderMobileInstall,setupMobileInstall} from './mobile-install.js';
import {
  addCalendarDays,
  advanceFmDay,
  buildFmBarState,
  completeRegularDayWithResult,
  completeRegularDayWithResultAsync,
  jumpOffseasonToMarch15,
  jumpOffseasonToRookieDraft,
  nextPendingRegularRound,
  resolveCurrentCareerDate,
  resolveFmTarget,
  simulateFmToday,
  simulateFmUntilDateAsync,
  simulateRegularSeasonChronological,
  stepFmGate,
  withCareerClock
} from '../league/fm-calendar.js';
import {
  applyMatchdayDrop,
  applyMatchdayPreviewToPrepared,
  buildMatchdayPreview,
  moveMatchdayBattingOrder,
  refreshMatchdayPreviewFromCareer,
  setMatchdayStarter,
  substituteMatchdayBatter,
  swapMatchdayPositions
} from '../league/matchday-preview.js';
import {applyDailyRosterPreset,saveDailyRosterPreset} from '../league/daily-roster-sticky.js';
import {promoteFromParallelLeague,sendToParallelLeague,setParallelTrainingFocus} from '../league/parallel-league.js';
import {holdIndividualTalk,holdTeamMeeting} from '../league/clubhouse-talks.js';
import {queuePostGamePressIfTriggered,readPostGamePressState,resolvePostGamePressConference,skipPostGamePress} from '../league/postgame-press.js';
import {renderTeamMeetingModal,renderTeamMeetingTriggerCard} from './clubhouse-talks-ui.js';
import {renderPostGamePressModal} from './postgame-press-modal.js';
import {hasSeenTour,markTourSeen,renderTourOverlay,TOUR_STEPS} from './tour-guide.js';
import {renderMatchdayPreview} from './matchday-preview-screen.js';
import {renderFmCalendarBar,renderFmMonthCalendar} from './fm-calendar-bar.js';
import {withDefaultLeagueContracts} from '../league/default-contracts.js';
import {readSupabaseConfig,saveSupabaseConfigOverride} from '../online/supabase-config.js';
import {getOnlineClient} from '../online/supabase-client.js';
import {loadActiveOnlineIdentity,signInOnlineManager,signUpOnlineManager} from '../online/auth.js';
import {createOnlineRoom,deleteOrLeaveOnlineRoom,findOrCreateQuickMatch1v1,joinOnlineRoomByCode,listMyOnlineCareerRooms,listPublicOnlineRooms,updateOnlineRoomSlot} from '../online/lobby-service.js';
import {connectToOnlineRoomSession} from '../online/online-session.js';
import {withScopedTeamManager} from '../online/online-career-host.js';
import {renderOnlineScreen} from './online-screen.js';

const app=document.getElementById('app');
const developmentMode=new URLSearchParams(globalThis.location?.search).get('modo')==='desarrollo';
const developmentScreens=new Set(['integrity','lab']);
let mobileNavigationOpen=false;
const navGroups=[
  ['Temporada',[['dugout','▦','Centro de mando'],['inbox','✉','Bandeja de entrada'],['calendar','▤','Calendario'],['stats','▥','Estadísticas']]],
  ['Club',[['lineups','⚾','Lineups'],['pitching','◎','Pitcheo'],['rosters','☷','Rosters'],['depth-chart','⊞','Depth Chart'],['training','◈','Entrenamientos'],['management','◇','Gerencia']]],
  ['Prensa',[['press','§','Sitio de prensa'],['press-room','❝','Rueda de prensa'],['social','𝕏','Red Social (X)']]],
  ['Liga',[['teams','⬡','Franquicias'],['players','♙','Jugadores'],['market','↔','Mercado'],['agency','＋','Agencia libre'],['draft','★','Draft de novatos']]],
  ['Partida',[['online','🌐','Modo Online'],['saves','▣','Mis carreras'],['settings','⚙','Ajustes']]],
];
const screenTitles={dugout:'Centro de mando',inbox:'Bandeja de entrada',teams:'Franquicias',stadium:'Estadio',calendar:'Calendario',stats:'Estadísticas',
  'career-game':'Partido de carrera','matchday-preview':'Previa del Partido','career-live':'Play by Play',lineups:'Lineups',pitching:'Pitcheo y Rotación',rosters:'Rosters','depth-chart':'Depth Chart',training:'Entrenamientos',management:'Gerencia deportiva',
  press:'Sitio de prensa','press-room':'Sala de rueda de prensa',social:'LIDOM en X',market:'Mercado de jugadores',
  agency:'Agencia libre',draft:'Draft de novatos',players:'Jugadores',online:'Modo Online (1v1 y Liga FM)',saves:'Mis carreras',settings:'Ajustes',integrity:'Integridad del proyecto',lab:'Laboratorio B2.5.28'};
const model={catalog:null,decisions:null,store:null,career:null,rosterDirty:false,revisionConflict:false,rosterDate:'',rosterCalendar:[],rosterReviewByUid:new Map(),rosterReviewDate:'',careerSaving:false,screen:'dugout',calendarTeam:'',calendarSeason:'',trainingWeek:'',trainingPlayerUid:'',playerUid:null,contractOffer:null,contractIncentiveDraft:null,contractFilter:'',marketFilters:{},tradeTargetUid:null,tradeEvaluated:false,tradeCenterTab:'proposal',tradeDesk:{rivalTeamUid:'',offeredPlayerUids:[],offeredPickIds:[],requestedPlayerUids:[],requestedPickIds:[],counterForId:'',ownFilters:{},rivalFilters:{}},draftConfig:null,draftSession:null,draftDirty:false,draftFilters:{},careerDraftFilters:{},agencyQuery:'',agencyPlayerUid:null,agencyOffer:null,query:'',message:null,storageError:null,backupRows:null,labMatch:null,labStore:null,labStorageError:null,scoutingData:null,observedPitchData:null,physicalData:null,positionsData:null,pitcherRolesData:null,scoutingHome:'licey',scoutingAway:'aguilas',labBullpenAuto:false};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const label=x=>x===null||x===undefined?'No disponible':String(x);
let liveGame=null;
let liveCheckpointWarning=false;
const warnCheckpoint=()=>{liveCheckpointWarning=true;};
function focusLiveTitle(){
  const hud=document.getElementById('live-landscape-hud');
  (hud?.getClientRects().length?hud:document.getElementById('live-title'))?.focus({preventScroll:true});
}
let clubhouseMeetingOpen=false,lastTeamMeetingResult=null,individualTalkOpen=false,lastIndividualTalkResult=null,postGamePressModalOpen=false,lastPostGamePressResult=null;
let matchdayPreview=null,matchdaySelectedPos='',matchdayReturnScreen='dugout',matchdayDailyEditorOpen=false,matchdayDailyEditorFilter='all';
let selectedDailyPreset='vs_rhp';
let teamLogos=readTeamLogos();
let playerPhotos=readPlayerPhotos();
let mediaAvatars=readMediaAvatars();
let sponsorLogos=readSponsorLogos();
let socialFilter='all';
let reentryFilters={};
let finalDraftFilters={};
const countByTeam=id=>model.catalog.players.filter(p=>p.sourceTeamId===id).length;
let tourOpen=false,tourStep=0;
let onlineClient=null,onlineIdentity=null,onlineRoomSession=null;
const onlineUiState={authTab:'login',showConfig:false,publicRooms:[],myCareerRooms:[],careerTab:'hub',matchDraftIntent:{},boxOpen:false,speed:readLiveRadarSpeed(),tacticalTab:'bullpen',selectedDefRole:'',absDismissedSeq:null,chatDrawerOpen:false,lastRadarSnap:null,lastEventCount:0,pendingAnimation:null};
function ensureOnlineClientInstance(){
  if(!onlineClient)onlineClient=getOnlineClient();
  return onlineClient;
}
async function refreshOnlineLobbyLists(){
  const cli=ensureOnlineClientInstance();
  if(!onlineIdentity)onlineIdentity=await loadActiveOnlineIdentity(cli).catch(()=>null);
  if(!onlineIdentity)return;
  const [pub,mine]=await Promise.all([
    listPublicOnlineRooms(cli).catch(()=>[]),
    listMyOnlineCareerRooms(cli,onlineIdentity.user.id).catch(()=>[])
  ]);
  onlineUiState.publicRooms=pub;
  onlineUiState.myCareerRooms=mine;
}
async function mountOnlineRoomSession(room){
  if(onlineRoomSession){onlineRoomSession.disconnect();onlineRoomSession=null;}
  Object.assign(onlineUiState,{matchDraftIntent:{},boxOpen:false,tacticalTab:'bullpen',selectedDefRole:'',absDismissedSeq:null,chatDrawerOpen:false,lastRadarSnap:null,lastEventCount:0,pendingAnimation:null,lastMatchRenderKey:'',tradeTargetTeamUid:'',localPatchSeq:0});
  onlineRoomSession=await connectToOnlineRoomSession({
    client:ensureOnlineClientInstance(),
    profile:onlineIdentity.profile,
    room,
    catalog:model.catalog,
    decisions:model.decisions,
    reviewByUid:model.rosterReviewByUid,
    onError:msg=>setNotice(msg,'error'),
    onUpdate:()=>{
      const watched=onlineRoomSession?.currentWatchedMatch;
      let matchRenderKey='';
      if(watched?.snapshot?.state){
        const st=watched.snapshot.state;
        const evLen=st.events?.length??0;
        const mCareer=onlineRoomSession.matchCareer;
        const nameFn=uid=>mCareer?.players?.[uid]?.name??livePlayerNameResolver(st)(uid);
        const radarOpts={
          bullpenWarmup:watched.snapshot.decisions?.bullpenWarmup??watched.snapshot.spectatorBullpen?.home??null,
          stadiumId:stadiumForGame(watched.fixture)?.id??'quisqueya',
          ownSide:watched.viewerRole==='spectator'?'home':watched.viewerRole,
          defensiveFormation:st.defensiveFormation??'NORMAL'
        };
        if(onlineUiState.lastRadarSnap&&evLen>onlineUiState.lastEventCount){
          onlineUiState.pendingAnimation=buildRadarAnimationScript(onlineUiState.lastRadarSnap,st,nameFn,radarOpts);
          if(onlineUiState.pendingAnimation)onlineUiState.lastAnimation=onlineUiState.pendingAnimation;
          onlineUiState.matchDraftIntent={};
        }
        onlineUiState.lastRadarSnap=captureRadarSnapshot(st,nameFn,radarOpts);
        onlineUiState.lastEventCount=evLen;
        matchRenderKey=`${watched.fixtureId}:${evLen}:${watched.snapshot.ownLockedIntent?1:0}:${watched.snapshot.locked?.fielding?1:0}:${watched.snapshot.locked?.batting?1:0}:${watched.snapshot.activePause?.side??''}:${st.status}:${onlineRoomSession.chatLog?.length??0}:${onlineUiState.chatDrawerOpen?1:0}`;
        if(model.screen==='online'&&matchRenderKey===onlineUiState.lastMatchRenderKey&&!onlineUiState.pendingAnimation){
          return;
        }
      }else{
        onlineUiState.lastRadarSnap=null;
        onlineUiState.lastEventCount=0;
      }
      onlineUiState.lastMatchRenderKey=matchRenderKey;
      if(onlineRoomSession?.room?.mode==='career'&&onlineRoomSession.onlineCareer&&onlineRoomSession.myTeamUid){
        const wasUninitialized=!model.career||model.career.careerUid!==onlineRoomSession.onlineCareer.careerUid;
        const synced=withScopedTeamManager(onlineRoomSession.onlineCareer,onlineRoomSession.myTeamUid);
        const remoteDate=resolveCurrentCareerDate(synced);
        const localDate=model.career?resolveCurrentCareerDate(model.career):'';
        if(wasUninitialized){
          openCareer(synced,'dugout');
        }else if(remoteDate!==localDate){
          model.career=synced;
          model.rosterDirty=false;
          calendarRoundDate='';
          fmSelectedMonth=remoteDate.slice(0,7);
        }else if(!model.rosterDirty&&!model.careerSaving){
          const ackedSeq=onlineRoomSession.lastPatchSeqByTeam?.[onlineRoomSession.myTeamUid]??0;
          if(onlineRoomSession.isHost||ackedSeq>=(onlineUiState.localPatchSeq??0)){
            // No pisar cambios recién guardados hasta que el Host confirme el patchSeq
            model.career=synced;
          }
        }
        model.revisionConflict=false;
        if((onlineRoomSession.paceNeg||onlineRoomSession.currentWatchedMatch)&&model.screen!=='online'){
          model.screen='online';
        }
      }
      scheduleRender();
    }
  });
}
let renderRafId=0;
let renderQueued=false;
function scheduleRender(){
  if(renderQueued)return;
  renderQueued=true;
  const run=()=>{renderQueued=false;renderRafId=0;void render();};
  if(typeof globalThis.requestAnimationFrame==='function'){
    renderRafId=globalThis.requestAnimationFrame(run);
  }else{
    Promise.resolve().then(run);
  }
}
const isOnlineCareerActive=()=>Boolean(model.career?.universe?.onlineLeague?.enabled&&onlineRoomSession);
const scoutingByUid=()=>new Map((model.scoutingData?.players||[]).map(p=>[p.playerUid,p]));
function confirmDiscardRoster(){
  return !model.rosterDirty||confirm('Hay cambios de planificación sin guardar. ¿Quieres descartarlos?');
}
globalThis.addEventListener?.('beforeunload',event=>{
  if(model.rosterDirty||model.draftDirty||liveGame){event.preventDefault();event.returnValue='';}
});
function setNotice(message,type='good'){model.message={message,type};return render();}
function downloadCareer(state,filename){
  const blob=new Blob([encodeCareerExport(state)],{type:'application/json'});
  const url=URL.createObjectURL(blob),link=document.createElement('a');
  link.href=url;link.download=filename;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function navButton(id,glyph,name){
  const screen=model.screen==='career-game'?'calendar':model.screen==='stadium'?stadiumProfile?.origin:model.screen;
  const current=screen===id;
  const unread=id==='inbox'&&model.career?unreadInboxCount(model.career):0;
  return `<button type="button" class="nav-item ${current?'active':''}" data-act="nav" data-id="${id}"
    aria-label="${esc(name)}${unread?` (${unread} sin leer)`:''}" aria-current="${current?'page':'false'}"><span class="nav-glyph" aria-hidden="true">${glyph}</span><span class="nav-text">${esc(name)}</span>${unread?`<span class="nav-badge">${unread}</span>`:''}</button>`;
}
function livePlayerNameResolver(match){
  const names=new Map(Object.values(match.teams).flatMap(team=>[...team.initialLineup,...team.lineup,...team.pitchingStaff])
    .map(player=>[player.playerUid,player.name]));
  for(const event of match.events)if(event.type==='CAREER_PLAYER_SUBSTITUTED')names.set(event.toUid,event.toName);
  return uid=>names.get(uid)??'Jugador';
}
let liveViewMode=(()=>{try{return globalThis.localStorage?.getItem('qd_live_view_mode')||'3d';}catch{return '3d';}})();
let liveCamPreset=(()=>{try{return globalThis.localStorage?.getItem('qd_live_cam_preset')||'home';}catch{return 'home';}})();
let liveLightMode=(()=>{try{return globalThis.localStorage?.getItem('qd_live_light_mode')||'night';}catch{return 'night';}})();
function layout(body){
  cancelLiveFieldRadar();
  cancelLiveField3D();
  detachLiveField3DCanvas();
  const tacticalScroll=app.querySelector?.('#live-tactical-controls')?.scrollTop??0;
  const navScroll=app.querySelector?.('#navigation')?.scrollTop??0;
  const career=model.career;
  const team=career&&model.catalog.teams.find(t=>t.teamUid===career.manager.currentTeamUid);
  const groups=navGroups.map(([label,links])=>`<div class="app-nav-group"><div class="nav-heading">${label}</div>
    ${links.map(link=>navButton(...link)).join('')}
    ${label==='Temporada'&&career?`<button type="button" class="nav-item ${model.screen==='career-live'?'active':''}" data-act="live-next">
      <span class="nav-glyph" aria-hidden="true">▶</span><span class="nav-text">Play by Play</span></button>`:''}</div>`).join('');
  const devNav=developmentMode?`<div class="app-nav-group"><div class="nav-heading">Desarrollo</div>
    ${navButton('lab','◉','Laboratorio B2.5.28')}${navButton('integrity','✓','Integridad')}</div>`:'';
  const clubSponsor=career&&team?primarySponsorForTeam(career.teams[team.teamUid]):null;
  const mgrProfile=career?readManagerProfile(career):null;
  app.innerHTML=`<a class="skip-link" href="#contenido">Ir al contenido</a>
  <div class="app-layout player-shell ${developmentMode?'development-shell':''}">
    <aside class="sidebar">
      <div class="sidebar-header">
        <div class="brand"><div class="brand-mark" aria-hidden="true">QD</div><div class="brand-name">QUISQUEYA<span>DUGOUT</span></div></div>
        ${mobileDevice()?'<span class="mobile-version">Bloque 19</span>':''}
        <button type="button" class="button ghost mobile-nav-toggle" id="mobile-nav-toggle" data-act="mobile-navigation"
          aria-expanded="${mobileNavigationOpen}" aria-controls="navigation">${mobileNavigationOpen?'Cerrar menú':'Menú'}</button>
      </div>
      <nav id="navigation" class="${mobileNavigationOpen?'menu-open':''}" aria-label="Navegación principal">${groups}${devNav}</nav>
      <div class="sidebar-footer" style="display:flex;align-items:center;justify-content:space-between;gap:8px">
        <span>${developmentMode?'V6 · Bloque 19':'LIDOM · B19'}</span>
        ${career&&!liveGame?'<button type="button" class="button ghost small-btn" data-act="tour-start" title="Abrir tutorial guiado de menús">? Tutorial</button>':''}
      </div>
    </aside>
    <main id="contenido" tabindex="-1" class="content" data-screen="${esc(model.screen)}">
      <header class="topline"><div><h1 class="page-title">${screenTitles[model.screen]}</h1>
        ${career?`<p class="subtext team-identity">${teamLogo(teamLogos,team?.teamUid)} ${esc(team?.name)} <span aria-hidden="true">·</span> ${esc(career.manager.name)} ${mgrProfile?`<span class="manager-bg-pill">${mgrProfile.icon} ${esc(mgrProfile.backgroundTitle)}</span>`:''}</p>`:''}</div>
        <div class="topline-meta">
          ${clubSponsor?`<div class="topline-sponsor">${renderSponsorBadge(clubSponsor,sponsorLogos,esc,{compact:true})}</div>`:''}
          ${career?`<span class="season-label">Temporada ${esc(career.universe.seasonLabel)}</span>`:''}
        </div>
      </header>
  ${career&&!['career-live','matchday-preview','online','integrity','lab'].includes(model.screen)?renderFmCalendarBar({
    career,saving:model.careerSaving,canMutate:!!model.store&&!model.revisionConflict,liveOpen:!!liveGame,logos:teamLogos,
    onlineBar:(onlineRoomSession?.room?.mode==='career'&&onlineRoomSession?.onlineCareer)?(()=>{
      const g=onlineRoomSession.continueGate??{};
      const readyIds=g.readyUserIds??[];
      return {
        roomCode:onlineRoomSession.room.room_code,
        amReady:readyIds.includes(onlineIdentity?.user?.id),
        readyCount:readyIds.length,
        totalCount:Math.max(1,(g.connectedUserIds??[]).length),
        countdownSec:g.countdownEndsAt?Math.max(0,Math.ceil((g.countdownEndsAt-Date.now())/1000)):null
      };
    })():null
  },esc):''}
  ${model.message?`<div id="app-notice" role="status" tabindex="-1" class="alert ${model.message.type}">${esc(model.message.message)}</div>`:''}
  ${model.revisionConflict&&model.rosterDirty?`<div class="alert warn">
    <p>Conserva tus cambios en un archivo. Puedes importarlo desde Mis carreras como una carrera independiente.</p>
    <button type="button" class="button" data-act="export-draft">Exportar cambios de esta pestaña</button>
  </div>`:''}
  ${model.storageError?`<div class="alert error">Almacenamiento: ${esc(model.storageError)}. Puedes explorar el catálogo, pero no se pueden guardar carreras hasta resolverlo.</div>`:''}
  ${liveGame&&liveCheckpointWarning?'<div class="alert warn" role="status">El navegador no pudo guardar el partido en curso. Completa el juego antes de cerrar la app.</div>':''}
  ${model.screen==='dugout'?renderMobileInstall():''}
  ${body}${!liveGame&&career?(()=>{
    if(postGamePressModalOpen){
      const pendingEvent=readPostGamePressState(career).pending;
      if(pendingEvent||lastPostGamePressResult){
        return renderPostGamePressModal(career,{
          event:pendingEvent,result:lastPostGamePressResult,logos:teamLogos,mediaAvatars,
          saving:model.careerSaving,canMutate:!!model.store&&!model.revisionConflict
        },esc);
      }
    }
    if(clubhouseMeetingOpen){
      return renderTeamMeetingModal(career,{
        currentDate:model.rosterDate||resolveCurrentCareerDate(career),
        lastResult:lastTeamMeetingResult,saving:model.careerSaving,
        canMutate:!!model.store&&!model.revisionConflict,logos:teamLogos
      },esc);
    }
    return '';
  })():''}${renderTourOverlay({open:tourOpen&&!!career&&!liveGame,stepIndex:tourStep},esc)}${developmentMode?'<p class="footer-note">Quisqueya Dugout V6 · Bloque 19</p>':''}</main></div>`;
  if(tourOpen&&career&&!liveGame){
    const step=TOUR_STEPS[Math.max(0,Math.min(TOUR_STEPS.length-1,tourStep))];
    const target=step?.targetSelector?app.querySelector?.(step.targetSelector):null;
    if(target){
      target.classList.add('qd-tour-spotlight');
      target.scrollIntoView?.({block:'nearest',behavior:'smooth'});
    }
  }
  const mountLiveView=(stateObj)=>{
    if(liveViewMode==='3d'){
      const ok=mountLiveField3D(app,stateObj,{cameraPreset:liveCamPreset,lightMode:liveLightMode,speed:stateObj?.speed??'normal'});
      if(!ok){
        app.querySelector?.('#live-3d-mount')?.classList.add('is-hidden');
        app.querySelector?.('#live-radar-canvas')?.classList.remove('is-hidden-for-3d');
        mountLiveFieldRadar(app,stateObj);
      }
    }else{
      mountLiveFieldRadar(app,stateObj);
    }
  };
  if(model.screen==='career-live'&&liveGame)mountLiveView(liveGame);
  if(model.screen==='online'&&onlineRoomSession?.currentWatchedMatch)mountLiveView(onlineUiState);
  const tactics=app.querySelector?.('#live-tactical-controls');
  if(tactics) tactics.scrollTop=tacticalScroll;
  const navEl=app.querySelector?.('#navigation');
  if(navEl&&navScroll>0) navEl.scrollTop=navScroll;
}
function createForm(){return `<form id="new-career-form" class="new-career-form">
  <div class="form-line">
    <label class="field"><span>Nombre del mánager</span><input class="control" maxlength="70" name="manager" value="Dirigente LIDOM" required></label>
    <label class="field"><span>Franquicia LIDOM</span><select class="control" name="team">${model.catalog.teams.map(t=>`<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select></label>
  </div>
  <div class="manager-bg-section">
    <p class="manager-bg-heading">Experiencia pasada del mánager <span class="small">· Elige tu perfil antes de llegar al dugout</span></p>
    ${renderManagerBackgroundSelector({selectedId:'ex_pelotero_estrella',inputName:'background',disabled:!!model.storageError},esc)}
  </div>
  <div class="button-row" style="margin-top:14px">
    <button class="button primary" type="submit" ${model.storageError?'disabled':''}>Iniciar carrera en LIDOM</button>
    <button type="button" class="button ghost" data-act="nav" data-id="saves">Abrir una carrera guardada</button>
    <button type="button" class="button ghost" data-act="nav" data-id="online">🌐 Modo Online (1v1 / Liga FM)</button>
  </div>
</form>`;}
function dugout(){
  const career=model.career;
  if(!career)return `<section class="career-welcome career-welcome-creator" aria-labelledby="dugout-start-title">
    <div class="welcome-copy"><p class="welcome-league">Liga Dominicana de Béisbol</p>
      <h2 id="dugout-start-title">Dirige en la<br>LIDOM</h2>
      <p>Crea tu perfil de mánager, elige tu experiencia pasada y toma el mando desde la serie regular hasta la final.</p>
    </div>
    <div class="career-start card"><h3>Nueva carrera · Perfil del Mánager</h3>
      ${createForm()}
    </div>
  </section>`;

  const view=careerDashboard(career,model.rosterReviewByUid);
  const nextLive=livePhase(career,view.phase);
  const gateBlocked=checkMondayRosterGateForPlay(career,nextLive?.fixture?.date).blocked;
  return renderCareerDashboard(view,career.teams,esc,!!model.store&&!model.revisionConflict&&!gateBlocked&&!!nextLive,teamLogos)
    +`<div class="button-row" aria-label="Opciones de carrera">
    <button type="button" class="button primary" data-act="save">Guardar carrera</button>
    <button type="button" class="button ghost" data-act="nav" data-id="saves">Ver guardados</button>
    <button type="button" class="button ghost" data-act="close">Cerrar carrera</button>
    <button type="button" class="button" data-act="new">Nueva carrera</button>
  </div>`;
}
let franchiseUid='', stadiumProfile=null, editingSponsorTeamUid='';
const stadiumLinks=id=>[...document.querySelectorAll('[data-act="stadium-profile"]')].filter(link=>link.dataset.id===id);

function teams(){
  const team=model.catalog.teams.find(entry=>entry.teamUid===franchiseUid);
  return team?renderFranchise(team,model.career?.teams[franchiseUid],model.career,countByTeam(team.id),esc,teamLogos,sponsorLogos,editingSponsorTeamUid,model.careerSaving)
    :renderFranchises(model.catalog.teams,esc,teamLogos,sponsorLogos,model.career,editingSponsorTeamUid,model.careerSaving);
}

function stadium(){
  const {id,back}=stadiumProfile;
  return renderStadium(stadiumById(id),model.catalog.teams,back,esc,{
    career:model.career,
    saving:model.careerSaving,
    canMutate:!!model.store&&!model.revisionConflict
  });
}
function playersList(){
  const query=normalizeName(model.query);
  const {career,catalog}=model;
  const owners=playerOwners(career);
  const all=career?Object.values(career.players):catalog.players;
  const list=all.map(player=>({player,team:career?owners.get(player.playerUid):catalog.teams.find(t=>t.id===player.sourceTeamId)}))
    .filter(({player,team})=>(!playerFilters.team||playerFilters.team===team?.teamUid)
      &&(!playerFilters.position||playerFilters.position===player.listedPosition)
      &&normalizeName([player.name,player.listedPosition,team?.name,team?.short].join(' ')).includes(query));
  const shown=list.slice(0,playerFilters.limit);
  return `<p class="record-count">${list.length} coincidencias${shown.length!==list.length?` · Mostrando ${shown.length}`:''}</p>
    ${shown.length?`<div class="club-people-grid">${shown.map(({player,team})=>{
      const ovr=hybridRatings.profiles[player.playerUid]?.ovr;
      const tierClass=ovr>=80?'ovr-elite':ovr>=70?'ovr-star':'ovr-base';
      const bt=playerHandedness(player);
      const sec=playerSecondaryPositions(player);
      return `<article class="club-person directory-person ${tierClass}"><div class="club-person-top">
        <div class="club-person-head">${renderPlayerAvatar({player,teamUid:team?.teamUid,photos:playerPhotos,size:'sm'},esc)}
        <div>${positionChip(player.listedPosition,esc)} <span class="bt-pill">B/L: ${esc(bt.label)}</span>${sec.length?` <span class="sec-pos-chip">${esc(sec.join('/'))}</span>`:''}<h3>${playerProfileLink(player,esc)}</h3>
          <p class="team-identity">${teamLogo(teamLogos,team?.teamUid)}${esc(team?.name??'Sin franquicia')}</p></div></div>
        ${ratingBadge(ovr,esc)}
      </div></article>`;
    }).join('')}</div>`:'<p class="empty">Ningún jugador coincide con estos filtros.</p>'}
    ${shown.length<list.length?'<button type="button" class="button club-more" data-act="players-more">Mostrar más jugadores</button>':''}`;
}
function playerDetail(){
  const uid=model.playerUid,{career,catalog}=model;
  const original=catalog.players.find(player=>player.playerUid===uid);
  const player=career?.players[uid]??original;
  const {origin='players',season=career?.universe.seasonLabel,phase='regular'}=playerProfile??{};
  const options={player,career,season,phase,developmentMode,logos:teamLogos,playerPhotos,review:model.rosterReviewByUid.get(uid),owner:playerOwners(career).get(uid),
    sourceTeam:catalog.teams.find(team=>team.id===original?.sourceTeamId)?.name,
    backLabel:({players:'Volver a jugadores',market:'Volver al mercado',press:'Volver al sitio de prensa',inbox:'Volver a la bandeja',rosters:'Volver a rosters',stats:'Volver a estadísticas','career-game':'Volver al Box Score',integrity:'Volver al inventario'})[origin],
    matchContext:playerProfile?.matchContext,
    stats:career?readStats(career,season,'',phase):null,
    individualTalkOpen,
    lastIndividualTalk:lastIndividualTalkResult,
    saving:model.careerSaving,
    canMutate:!!model.store&&!model.revisionConflict};
  return renderPlayerProfile(options,esc)+(developmentMode&&original?playerSourceDetail(original):'');
}
function playerSourceDetail(p){
  const scout=scoutingByUid().get(p.playerUid);
  const source=p.legacyRatings?Object.entries(p.legacyRatings).map(([k,v])=>`<div class="statline"><span class="name">${esc(k)}</span><strong>${esc(label(v))}</strong></div>`).join(''):'<div class="banner">Este registro no tiene valoración heredada confirmable dentro de la misma franquicia. No se fabricaron atributos.</div>';
  const physical=model.physicalData?.players?.[p.playerUid];
  const secondaryReference=model.positionsData?.players?.[p.playerUid];
  const physicalNames={speed:'Velocidad',glove:'Seguridad defensiva',reach:'Alcance',arm:'Fuerza de brazo',power:'Poder (referencia del contacto)'};
  const sourceNames={LEGACY_NON_VERIFIED:'Legado V3.3 sin verificar',T061_PROVISIONAL:'Estimación T-061',LIDOM_INDIRECT_PROXY:'Estimación indirecta LIDOM',POSITION_FALLBACK:'Valor de respaldo por posición',COMPOSITE_PROXY:'Proxy mixto de simulación'};
  const physicalCard=physical?`<section class="card" style="margin-top:18px"><div class="row-head"><h2 class="section-title">Atributos de simulación · Bloque 2.5.9</h2><span class="tag warn">NO VERIFICADOS</span></div><p class="small">Estos valores permiten probar partidos. NO sustituyen atributos históricos, ratings aprobados ni constituyen mediciones de sprint, OAA o velocidad de tiro.</p>
    ${Object.entries(physical.values).map(([k,v])=>`<div class="statline"><span class="name">${esc(physicalNames[k]||k)}</span><strong>${v.value}/99 · ${esc(sourceNames[v.sourceClass]||v.sourceClass)} · confianza ${Math.round(v.confidence*100)}%</strong></div><p class="small">${esc(v.evidence.join('; '))}</p>`).join('')}
    <p class="small">Histórico identificado: ${esc(physical.historicalEvidence.recentSeasons.join(', ')||'sin participación vinculada')}. Intentos de robo y triples son indicadores indirectos, no velocidad medida.</p></section>`:'';
  const decision=model.decisions.players[p.name];
  return `<details class="profile-source"><summary>Datos de origen y referencias</summary>
    <section class="card" style="margin-top:12px">
      <div class="statline"><span class="name">Fuente</span><strong>Roster semanal V3.3</strong></div>
      <div class="statline"><span class="name">Identificador interno</span><code>${esc(p.playerUid)}</code></div>
      <div class="statline"><span class="name">Condición heredada</span><strong>${esc(p.legacyRatings?.nationality??'Por verificar')}</strong></div>
    </section><div class="two-col" style="margin-top:18px"><section class="card"><h2 class="section-title">Atributos heredados — no validados</h2>${source}</section><section class="card"><h2 class="section-title">Decisiones aprobadas</h2>${decision?`<div class="banner">Este jugador contiene decisiones protegidas del usuario que no deben alterarse automáticamente.</div><div class="statline"><span class="name">Configuración aprobada</span><strong>${decision.approvedPitches?decision.approvedPitches.length+' lanzamientos':'Referencia 87 mph'}</strong></div><p class="small">Los valores detallados ausentes siguen pendientes de recuperar; no se rellenan.</p>`:'<p class="small">No se adjuntaron aprobaciones individuales adicionales en este paquete.</p>'}</section></div>${scout?`<section class="card" style="margin-top:18px"><div class="row-head"><h2 class="section-title">Perfil T-061 · provisional</h2><span class="tag warn">NO APROBADO</span></div><div class="statline"><span class="name">OVR de consulta</span><strong>${esc(scout.ovrReview.value??'Pendiente')}</strong></div><div class="statline"><span class="name">Estado de OVR</span><strong>${esc(scout.ovrReview.status)}</strong></div><div class="statline"><span class="name">Fuente / procedencia</span><strong>${esc(scout.ovrReview.source)}</strong></div><div class="statline"><span class="name">Confianza parcial del visor</span><strong>${esc(Math.round(scout.partialAttributesConfidence*100))}%</strong></div>${Object.entries(scout.partialAttributes).map(([k,v])=>`<div class="statline"><span class="name">${esc(k)}</span><strong>${v===null?'Sin dato':esc(v)}</strong></div>`).join('')}${scout.protectedDecision?'<div class="banner">Decisión individual protegida: este perfil no se usará en exhibiciones probabilísticas hasta conciliar los valores aprobados.</div>':''}<p class="small">Las habilidades parciales no certifican velocidad, defensa, repertorio ni potencial. El OVR no interviene en la fórmula del motor.</p></section>`:''}${physicalCard}${secondaryReference?`<section class="card" style="margin-top:18px"><h2 class="section-title">Posiciones secundarias · referencia V3.3</h2><div class="banner">SIN VERIFICAR · uso exclusivo de exhibiciones. No modifica la posición principal del catálogo.</div><p>Secundaria registrada en la fuente heredada: <strong>${esc(secondaryReference.secondaryPositions.join(', '))}</strong>.</p></section>`:''}</details>`;}
let comparingPlayers=false;
let comparisonMode='attributes';
const comparisonSelection=['','','',''];
const comparisonFilters={source:'historical',kind:'batting',season:'',phase:'regular',historicalSeason:'2025'};
let comparisonHistory=null;
let loadingComparisonHistory=false;
function comparisonView(){
  const {career,catalog}=model;
  const pool=[...(career?Object.values(career.players):catalog.players)].sort((a,b)=>a.name.localeCompare(b.name,'es'));
  const selection=comparisonSelection.map(id=>pool.some(player=>player.playerUid===id)?id:'');
  const seasons=career?[career.universe.seasonLabel,...(career.universe.calendarArchive??[]).map(row=>row.seasonLabel).reverse()]:[];
  const season=seasons.includes(comparisonFilters.season)?comparisonFilters.season:seasons[0];
  const stats=career&&comparisonMode==='stats'&&comparisonFilters.source==='career'&&selection.filter(Boolean).length>=2
    ?readStats(career,season,'',comparisonFilters.phase):null;
  return renderComparison({pool,selection,mode:comparisonMode,filters:{...comparisonFilters,season},
    career,seasons,stats,historical:comparisonHistory,loading:loadingComparisonHistory},esc);
}
async function loadComparisonHistory(){
  if(comparisonHistory||loadingComparisonHistory||comparisonSelection.filter(Boolean).length<2)return;
  loadingComparisonHistory=true;
  await render();
  try{
    const response=await fetch('./data/references/registro_historico_v5.json');
    if(!response.ok)throw Error('Histórico no disponible');
    const records=await response.json();
    if(Array.isArray(records))comparisonHistory=records;
  }catch{
    comparisonHistory=null;
  }finally{
    loadingComparisonHistory=false;
    if(model.screen==='players'&&comparingPlayers&&!model.playerUid)await render();
  }
}

let playerProfile=null;
const playerFilters={team:'',position:'',limit:36};
const clubSections={rosters:'plantilla',pitching:'rotacion',training:'agenda',management:'contratos',press:'portada',agency:'imports'};
let pressRoomTopic='jornada';
let fmSelectedMonth='';
let fmTargetSimDate='';
let rosterQuery='';
let inboxSelectedId='';
let inboxFilter='all';
function players(){
  if(model.playerUid)return playerDetail();
  if(comparingPlayers)return comparisonView();
  const {catalog}=model;
  const positions=['P','C','1B','2B','3B','SS','LF','CF','RF','OF','IF','DH'];
  for(const player of catalog.players)if(player.listedPosition&&!positions.includes(player.listedPosition))positions.push(player.listedPosition);
  return `<div class="stack">
    <section class="card club-hero">
      <div class="row-head"><h2 class="section-title">Explorador de jugadores</h2>
        <button type="button" class="button" data-act="compare-open">Comparar jugadores</button></div>
      <div class="filters club-filters">
        <label class="field"><span>Buscar jugador</span><input id="search-player" class="control" type="search"
          placeholder="Nombre, equipo o posición" value="${esc(model.query)}"></label>
        <label class="field"><span>Franquicia</span><select class="control" id="players-team">
          <option value="">Todas</option>${catalog.teams.map(team=>`<option value="${esc(team.teamUid)}"
            ${team.teamUid===playerFilters.team?'selected':''}>${esc(team.name)}</option>`).join('')}</select></label>
        <label class="field"><span>Posición</span><select class="control" id="players-position">
          <option value="">Todas</option>${positions.map(pos=>`<option value="${esc(pos)}" ${pos===playerFilters.position?'selected':''}>${esc(pos)}</option>`).join('')}</select></label>
      </div>
    </section>
    <section class="club-list" id="players-results" aria-label="Jugadores encontrados">${playersList()}</section>
  </div>`;
}
const savedDate=new Intl.DateTimeFormat('es-DO',{dateStyle:'medium',timeStyle:'short'});
function savedTime(value){
  const date=new Date(value);
  return Number.isNaN(date.getTime())?'':savedDate.format(date);
}
async function saves(){const rows=model.store?await model.store.list():[];
  return `<div class="dashboard-grid"><section class="card"><h2 class="section-title">Carreras almacenadas</h2><div class="button-row" style="margin-bottom:14px"><button class="button primary" data-act="new" ${!model.store?'disabled':''}>Nueva carrera</button><button class="button ghost" data-act="close" ${!model.career?'disabled':''}>Cerrar carrera</button></div>${rows.length?`<div class="stack">${rows.map(r=>`<div class="save-archive-card"><div class="space-between"><div><div class="team-identity">${teamLogo(teamLogos,r.teamUid)}<strong>${esc(r.managerName)}</strong></div>${developmentMode?`<span class="micro">${esc(r.careerUid.slice(0,17))}…</span>`:''}<p class="small" style="margin:5px 0">${esc(model.catalog.teams.find(t=>t.teamUid===r.teamUid)?.name)} · ${esc(r.season)}</p>${developmentMode?`<span class="micro">REV. ${r.revision} · ${esc(r.savedAt)}</span>`:`<p class="small">Último guardado · ${esc(savedTime(r.savedAt))}</p>`}</div><div class="button-row"><button class="button" data-act="load" data-id="${esc(r.careerUid)}">Abrir</button><button class="button ghost" data-act="export" data-id="${esc(r.careerUid)}">Exportar</button><button type="button" class="button danger" data-act="delete-career" data-id="${esc(r.careerUid)}" data-revision="${r.revision}" aria-label="Borrar carrera de ${esc(r.managerName)}">Borrar</button></div></div></div>`).join('')}</div>`:'<div class="empty">Todavía no existen carreras guardadas.</div>'}</section><section class="card saves-hero"><h2 class="section-title">Seguridad y recuperación</h2><div class="button-row"><button class="button primary" data-act="save" ${!model.career?'disabled':''}>Guardar carrera actual</button><button class="button" data-act="backups" ${!model.career?'disabled':''}>Consultar respaldos</button></div><hr class="separator"><label class="field"><span>Importar una carrera (JSON)</span><input id="import-save" class="control" type="file" accept=".json,application/json" ${!model.store||model.careerSaving?'disabled':''}></label><p id="career-import-progress" role="status" hidden></p>${model.backupRows!==null?`<div class="integrity-item"><strong>Respaldos de la carrera anterior</strong>${model.backupRows.length?model.backupRows.map(b=>`<div class="statline"><span>Copia · ${esc(savedTime(b.savedAt))}${developmentMode?' · Rev. '+b.revision:''}</span><button class="button ghost" data-act="restore-backup" data-id="${esc(b.backupUid)}">Recuperar copia</button></div>`).join(''):'<p class="small">No hay revisiones anteriores.</p>'}</div>`:''}<p class="small">Al importar se crea una copia de la carrera en este navegador.</p></section></div>`;}
function settings(){
  return renderPlayerSettings({career:model.career,saving:model.careerSaving,canChange:!!model.store&&!model.revisionConflict},esc)
    +renderTeamLogoSettings(model.catalog.teams,teamLogos,esc)
    +renderMediaAvatarSettings(mediaAvatars,esc,teamLogos);
}
function integrity(){
  const {catalog,decisions,career,rosterReviewByUid,rosterReviewDate}=model;
  const check=career?validateState(career,{catalog,decisions}):null;
  return renderCatalogScope({catalog,decisions,reviewByUid:rosterReviewByUid,reviewDate:rosterReviewDate,check,
    simulation:{career,canChange:!!model.store&&!model.revisionConflict,saving:model.careerSaving}},esc);
}
const viewedCareer=()=>careerForCalendarSeason(model.career,model.calendarSeason);
const viewingArchivedRoster=()=>model.screen==='rosters'&&model.calendarSeason!=='';
let gameFixture=null,gamePreview=null,gamePostRegular=null,gameFromRound=false,calendarRoundDate='';
const paint=()=>new Promise(resolve=>{
  let settled=false;
  const done=()=>{if(!settled){settled=true;resolve();}};
  setTimeout(done,32);
  if(typeof requestAnimationFrame==='function'){
    requestAnimationFrame(()=>setTimeout(done,0));
  }
});
let statsFilters={season:'',phase:'regular',team:'',kind:'batting',sort:'',query:'',scope:'players'};
let statsCache,championshipCache,recordsCache;
let showingRecords=false;
function resetScreenContext(){
  Object.assign(model,{playerUid:null,contractOffer:null,contractIncentiveDraft:null,contractFilter:'',agencyOffer:null,
    agencyQuery:'',agencyPlayerUid:null,query:'',message:null});
  franchiseUid='';
  editingSponsorTeamUid='';
  stadiumProfile=null;
  playerProfile=null;
  matchdayPreview=null;
  matchdaySelectedPos='';
  clubhouseMeetingOpen=false;
  lastTeamMeetingResult=null;
  individualTalkOpen=false;
  lastIndividualTalkResult=null;
  postGamePressModalOpen=false;
  lastPostGamePressResult=null;
}

function openCareer(career,screen){
  resetScreenContext();
  Object.assign(playerFilters,{team:'',position:'',limit:36});
  Object.assign(clubSections,{rosters:'plantilla',training:'agenda',management:'contratos',press:'portada'});
  pressRoomTopic='jornada';
  fmSelectedMonth='';
  rosterQuery='';
  inboxSelectedId='';
  inboxFilter='all';
  Object.assign(model,{career,screen,calendarSeason:'',calendarTeam:'',trainingWeek:'',rosterDate:'',
    trainingPlayerUid:'',rosterDirty:false,revisionConflict:false,backupRows:null,marketFilters:{},
    tradeTargetUid:null,tradeEvaluated:false});
  calendarRoundDate='';
  gameFixture=null;
  gamePreview=null;
  gamePostRegular=null;
  gameFromRound=false;
  statsFilters={season:'',phase:'regular',team:'',kind:'batting',sort:'',query:'',scope:'players'};
  showingRecords=false;
  statsCache=championshipCache=recordsCache=undefined;
  if(career?.careerUid){
    rememberActiveCareerUid(career.careerUid);
    if(!liveGame){
      liveCheckpointWarning=false;
      if(mobileDevice()){
        try{liveGame=recoverLiveCheckpoint(career,model.rosterReviewByUid,readLiveRadarSpeed(),warnCheckpoint);}
        catch(error){model.message={message:error.message,type:'warn'};}
      }else{
        const cp=loadLiveGameCheckpoint(career.careerUid);
        if(cp)liveGame=restoreLiveGameFromCheckpoint(career,cp,model.rosterReviewByUid);
      }
    }
  }
}

function viewedStats(career){
  if(!career)return null;
  if(statsFilters.season&&!career.universe.calendarArchive?.some(item=>item.seasonLabel===statsFilters.season))
    statsFilters.season='';
  return readStats(career,statsFilters.season||career.universe.seasonLabel,statsFilters.team,statsFilters.phase);
}
function readStats(career,season,team,phase){
  if(statsCache?.career!==career||statsCache.season!==season||statsCache.team!==team||statsCache.phase!==phase){
    statsCache={career,season,team,phase,rows:careerSeasonStats(career,season,team,phase)};
  }
  return statsCache.rows;
}
function statsView(){
  const {career}=model;
  if(career&&showingRecords){
    if(recordsCache?.career!==career)recordsCache={career,board:careerRegularSeasonRecords(career)};
    return renderCareerRecords(recordsCache.board,career.teams,esc);
  }
  if(career&&championshipCache?.career!==career)championshipCache={career,history:careerChampionshipHistory(career)};
  return renderCareerStats(career,viewedStats(career),statsFilters,esc,championshipCache?.history,teamLogos,playerPhotos);
}
function viewedGameResult(career){
  return gamePostRegular??(gameFixture?careerSeasonResults(career).get(careerMatchId(gameFixture)):null);
}
function careerGameView(){
  const career=viewedCareer();
  return renderCareerGame({
    fixture:gameFixture,preview:gamePreview,result:viewedGameResult(career),technical:developmentMode,
    saving:model.careerSaving,canSave:!!model.store&&!model.calendarSeason&&!model.revisionConflict,
    pendingPressEvent:!model.calendarSeason&&career?readPostGamePressState(career).pending:null
  },esc);
}
const liveStageLabels={
  'regular-qualification-title':'Desempate de la serie regular',
  'round-robin-title':'Round Robin',
  'round-robin-qualification-title':'Desempate del Round Robin',
  'final-series-title':'Serie Final'
};
function livePhase(career,phase){
  const {game,target}=phase;
  if(!game||![game.awayTeamUid,game.homeTeamUid].includes(career.manager.currentTeamUid))return null;
  return {fixture:{...game,stageLabel:liveStageLabels[target]},stage:target};
}
function liveBanner(){
  return `<section class="card"><p>Hay un partido Play by Play abierto en esta pestaña.</p>
    <div class="button-row"><button type="button" class="button primary" data-act="live-next">Continuar Play by Play</button>
    <button type="button" class="button ghost" data-act="live-abandon">Abandonar partido</button></div></section>`;
}
function calendarView(){
  const career=viewedCareer(),teamUid=career?.manager.currentTeamUid;
  const postRegularOptions={
    archived:!!model.calendarSeason,canSave:!!model.store&&!model.careerSaving&&!model.revisionConflict,busy:model.careerSaving
  };
  const phase=career&&postRegularOptions.canSave&&!model.calendarSeason&&!liveGame
    ?livePhase(career,careerDashboard(career,model.rosterReviewByUid).phase):null;
  postRegularOptions.liveStage=phase?.stage;
  const postseason=career?renderFinalImportDraft(career,esc,{...postRegularOptions,logos:teamLogos,filters:finalDraftFilters})
    +renderFinalSeries(career,esc,postRegularOptions)
    +renderRegularQualification(career,esc,postRegularOptions)
    +renderReentryDraft(career,esc,{...postRegularOptions,logos:teamLogos,filters:reentryFilters})+renderRoundRobin(career,esc,postRegularOptions)
    +renderRoundRobinQualification(career,esc,postRegularOptions):'';
  const fmMonth=career&&!model.calendarSeason?renderFmMonthCalendar(career,fmSelectedMonth,teamLogos,esc,fmTargetSimDate,{saving:model.careerSaving}):'';
  return (liveGame?liveBanner():'')+fmMonth+postseason+renderSchedule(model.catalog.teams,model.calendarTeam,esc,{
    careerTeamUid:teamUid,calendar:career?.universe.rosterCalendar??model.rosterCalendar,technical:developmentMode,
    starters:career?.teams[teamUid]?.rosterPlan?.startingPitchers,players:career?.players,
    battingLineups:career?.teams[teamUid]?.rosterPlan?.battingLineups,
    career,careerTeam:career?.teams[teamUid],reviewByUid:model.rosterReviewByUid,
    activeSeason:model.career?.universe.seasonLabel,
    archiveLabels:model.career?.universe.calendarArchive?.map(item=>item.seasonLabel).reverse(),
    calendarDatePolicy:career?.universe.calendarDatePolicy,
    viewedSeason:model.calendarSeason,canAdvance:!!model.store&&!model.careerSaving,
    selectedRoundDate:calendarRoundDate,canPlayRound:!!model.store&&!model.revisionConflict,savingRound:model.careerSaving,
    canPlayLive:!!model.store&&!model.revisionConflict&&!model.careerSaving&&!liveGame,
    strictChronology:!!career&&!model.calendarSeason,currentDate:career?resolveCurrentCareerDate(career):''
  });
}
async function render(){try{const body=({dugout,teams,stadium,players,saves,settings,integrity,
  inbox:()=>renderInboxScreen({career:model.career,selectedId:inboxSelectedId,filter:inboxFilter,saving:model.careerSaving,canMutate:!!model.store&&!model.revisionConflict,logos:teamLogos},esc),
  press:()=>renderPressScreen({career:model.career,catalog:model.catalog,reviewByUid:model.rosterReviewByUid,section:clubSections.press,saving:model.careerSaving,canMutate:!!model.store&&!model.revisionConflict,logos:teamLogos,mediaAvatars,sponsorLogos},esc),
  'press-room':()=>renderPressRoomScreen({career:model.career,reviewByUid:model.rosterReviewByUid,topic:pressRoomTopic,saving:model.careerSaving,canMutate:!!model.store&&!model.revisionConflict,logos:teamLogos,mediaAvatars,sponsorLogos},esc),
  social:()=>renderSocialFeedScreen({career:model.career,filter:socialFilter,logos:teamLogos,mediaAvatars,saving:model.careerSaving},esc),
  market:()=>renderMarket({...model,logos:teamLogos,playerPhotos},esc),draft:()=>renderDraft({...model,logos:teamLogos},esc),
  agency:()=>renderFreeAgency({...model,agencyTab:clubSections.agency,logos:teamLogos},esc),
  management:()=>renderManagement({...model,dirty:model.rosterDirty,saving:model.careerSaving,section:clubSections.management,logos:teamLogos,sponsorLogos,developmentMode},esc),
  lineups:()=>renderLineupsScreen({...model,career:viewedCareer(),saving:model.careerSaving,readOnly:viewingArchivedRoster(),selectedPos:model.lineupSelectedPos??'',logos:teamLogos,playerPhotos},esc),
  pitching:()=>renderPitchingScreen({...model,career:viewedCareer(),rosterDate:model.calendarSeason?model.rosterDate:'',section:clubSections.pitching,saving:model.careerSaving,logos:teamLogos,playerPhotos,developmentMode},esc),
  rosters:()=>renderRosters({...model,career:viewedCareer(),readOnly:viewingArchivedRoster(),section:clubSections.rosters,query:rosterQuery,logos:teamLogos,selectedPreset:selectedDailyPreset},esc),
  'depth-chart':()=>renderDepthChartScreen({...model,career:viewedCareer(),saving:model.careerSaving,logos:teamLogos},esc),
  calendar:calendarView,stats:statsView,'career-game':careerGameView,
  'matchday-preview':()=>renderMatchdayPreview({preview:matchdayPreview,career:model.career,logos:teamLogos,playerPhotos,sponsorLogos,selectedPos:matchdaySelectedPos,saving:model.careerSaving,canStart:!!model.store&&!model.revisionConflict,dailyEditorOpen:matchdayDailyEditorOpen,dailyEditorFilter:matchdayDailyEditorFilter},esc),
  'career-live':()=>renderCareerLive({...liveGame,liveViewMode,liveCamPreset,liveLightMode,dueUpDismissedKey:liveGame?.dueUpDismissedKey??null,teamUid:model.career.manager.currentTeamUid,saving:model.careerSaving,teamLogos,homeSponsor:primarySponsorForTeam(model.career?.teams?.[liveGame?.fixture?.homeTeamUid]),sponsorLogos,playerPhotos},esc),
  training:()=>renderTraining({
  section:clubSections.training,logos:teamLogos,
  career:viewedCareer(),week:model.trainingWeek,playerUid:model.trainingPlayerUid,viewedSeason:model.calendarSeason,
  archiveLabels:model.career?.universe.calendarArchive?.map(item=>item.seasonLabel).reverse(),
  dirty:model.rosterDirty,saving:model.careerSaving,store:model.store
},esc),
  online:()=>renderOnlineScreen({identity:onlineIdentity,session:onlineRoomSession,uiState:onlineUiState,supabaseCfg:readSupabaseConfig(),logos:teamLogos,playerPhotos,sponsorLogos},esc),
  lab:()=>renderLabScreen(model)})[model.screen];if(!body)throw Error('Pantalla no encontrada');layout(await body());}catch(e){console.error(e);layout(`<div class="alert error">${esc(e.message)}</div>`);}}
async function persistCompletedMatch({career,fixture,review,result,stage}){
  let aiTradeNotice='';
  model.careerSaving=true;
  try{
    await render();
    await paint();
    if(isOnlineCareerActive()){
      await onlineRoomSession.dispatch('career_submit_ai_match_result',{fixture,result});
      const pressQueued=queuePostGamePressIfTriggered(career,{gameId:fixture.gameId,date:fixture.date,match:result.match},{stage,currentDate:fixture.date});
      if(pressQueued.event){
        model.career=await model.store.save(pressQueued.career,{catalog:model.catalog,decisions:model.decisions});
        postGamePressModalOpen=true;
        lastPostGamePressResult=null;
      }
      liveGame=null;clearLiveGameCheckpoint();liveCheckpointWarning=false;gamePreview=null;
      model.screen='career-game';
      model.rosterDirty=false;
      await setNotice('Partido Jugador vs. IA guardado en la Liga Online. Pulsa Continuar cuando estés listo para avanzar la jornada.');
      return;
    }
    let next;
    if(stage==='calendar-round'){
      const completed=await completeRegularDayWithResultAsync(career,fixture.date,review,result);
      next=completed.career;
      if(completed.aiTrades.length)aiTradeNotice=` · Cambio IA: ${completed.aiTrades[0].headline}`;
    }else{
      next=stage==='round-robin-title'?playRoundRobinDay(career,fixture.date,review,result)
        :stage==='final-series-title'?playFinalGame(career,fixture.gameId,review,result)
        :stage==='regular-qualification-title'?playRegularTiebreak(career,review,result)
        :playRoundRobinTiebreak(career,review,result);
      const nextDate=addCalendarDays(fixture.date,1);
      next=processDailyClubEvents(withCareerClock(next,nextDate),nextDate,{completedGames:[{date:fixture.date,match:result.match}],reviewByUid:review}).career;
      if(stage==='regular-qualification-title'&&regularQualification(next).status==='qualified'){
        const boardRes=evaluateBoardStage(next,'regular',nextDate);
        next=appendInboxMessage(boardRes.career,boardRes.inboxMessage);
      }
      if(stage==='round-robin-qualification-title'&&roundRobinQualification(next).status==='qualified'){
        const boardRes=evaluateBoardStage(next,'roundRobin',nextDate);
        next=appendInboxMessage(boardRes.career,boardRes.inboxMessage);
      }
      if(stage==='final-series-title'&&careerFinalSeries(next)?.champion){
        const finalSeries=careerFinalSeries(next);
        const finalMvpRes=evaluateFinalSeriesMvp(next,nextDate);
        next=appendInboxMessage(finalMvpRes.career,finalMvpRes.inboxMessage);
        const boardRes=evaluateBoardStage(next,'final',nextDate);
        next=appendInboxMessage(boardRes.career,boardRes.inboxMessage);
        next=notifySeasonEndExpiringContracts(next,nextDate).career;
        const runnerUpUid=finalSeries.finalists.find(u=>u!==finalSeries.champion)??'';
        next=generateSocialPostsForEvent(next,{type:'champion',date:nextDate,champion:{teamUid:finalSeries.champion,runnerUpUid,mvp:finalMvpRes.mvp}});
      }
    }
    const pressQueued=queuePostGamePressIfTriggered(next,{gameId:fixture.gameId,date:fixture.date,match:result.match},{stage,currentDate:fixture.date});
    next=pressQueued.career;
    model.career=await model.store.save(next,{catalog:model.catalog,decisions:model.decisions,expectedRevision:career.revision});
    model.rosterDirty=false;
    if(pressQueued.event){
      postGamePressModalOpen=true;
      lastPostGamePressResult=null;
    }
    calendarRoundDate='';
    fmSelectedMonth=resolveCurrentCareerDate(model.career).slice(0,7);
    gameFixture=fixture;gamePreview=null;gameFromRound=true;
    gamePostRegular=stage==='calendar-round'?null:result;
    if(liveGame?.clearCheckpoint)liveGame.clearCheckpoint();
    else clearLiveGameCheckpoint(career.careerUid);
    liveGame=null;matchdayPreview=null;matchdaySelectedPos='';model.screen='career-game';
  }finally{model.careerSaving=false;}
  model.message={message:`Jornada del día completada y guardada. Ya puedes consultar el Box Score.${aiTradeNotice}`,type:'good'};
  await render();
  document.getElementById('career-game-title')?.focus();
}
function updateBattingLineup(action){
  const updated=editBattingLineup(model.career,model.rosterDate,action);
  model.rosterDirty ||= updated!==model.career;
  model.career=updated;
  model.message=null;
}
function selectedTradePlayers(form){
  const data=new FormData(form);
  return {offeredUids:data.getAll('offered').filter(Boolean),requestedUids:data.getAll('requested').filter(Boolean)};
}
function tradeMatchesDraft(draft){
  const form=document.getElementById('trade-draft-form');
  return !!form&&sameTradePlayers(draft,selectedTradePlayers(form));
}
async function loadDraftConfig(){
  const response=await fetch('./data/draft/draft_2026.json');
  if(!response.ok)throw Error('No se pudo cargar el Draft 2026.');
  model.draftConfig=await response.json();
}
function focusDraftTurn(){
  document.getElementById('draft-turn')?.focus();
}
async function doAction(action,id,trigger){try{
  if(model.careerSaving)return;
  if(action==='club-section'&&Object.hasOwn(clubSections,model.screen)){
    const panels=[...document.querySelectorAll('[data-club-panel]')];
    if(!panels.some(panel=>panel.dataset.clubPanel===id))return;
    clubSections[model.screen]=id;
    for(const panel of panels)panel.hidden=panel.dataset.clubPanel!==id;
    for(const button of document.querySelectorAll('[data-act="club-section"]'))
      button.setAttribute('aria-pressed',String(button.dataset.id===id));
    return;
  }
  if(action==='players-more'&&model.screen==='players'&&!model.playerUid){
    const previous=playerFilters.limit;
    playerFilters.limit+=36;
    const list=document.getElementById('players-results');
    list.innerHTML=playersList();
    list.querySelectorAll('[data-act="detail"]')[previous]?.focus();
    return;
  }
  if(action==='market-more'&&model.screen==='market'&&model.career){
    const previous=model.marketFilters.limit??36;
    model.marketFilters.limit=previous+36;
    const list=document.getElementById('market-results');
    list.innerHTML=renderMarketResults(model.career,model.marketFilters,esc,model.careerSaving,teamLogos);
    list.querySelectorAll('[data-act="detail"]')[previous]?.focus();
    return;
  }
  if(action==='team-logo-remove'&&model.screen==='settings'&&(id==='lidom_logo'||model.catalog.teams.some(team=>team.teamUid===id))){
    teamLogos=setTeamLogo(id,null);
    await setNotice(id==='lidom_logo'?'Logo de LIDOM restablecido.':'Logo retirado.');
    return;
  }
  if(action==='media-avatar-remove'&&model.screen==='settings'&&id){
    mediaAvatars=setMediaAvatar(id,null);
    await setNotice('Avatar de medio restablecido.');
    return;
  }
  if(action==='social-filter'&&model.screen==='social'){
    socialFilter=['all','own','trends'].includes(id)?id:'all';
    await render();
    return;
  }
  if(action==='social-like'&&model.screen==='social'&&model.career&&model.store&&!model.revisionConflict){
    model.career=toggleSocialPostLike(model.career,id);
    model.career=await model.store.save(model.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision});
    await render();
    return;
  }
  if((action==='depth-move-up'||action==='depth-move-down')&&model.screen==='depth-chart'&&model.career&&model.store&&!model.revisionConflict){
    const [pos,playerUid]=String(id).split(':');
    const updated=moveDepthChartPlayer(model.career,pos,playerUid,action==='depth-move-up'?'up':'down');
    if(updated!==model.career){
      model.career=await model.store.save(updated,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision});
      await setNotice('Prioridad del Depth Chart actualizada.');
    }
    return;
  }
  if(action==='depth-toggle-active'&&model.screen==='depth-chart'&&model.career&&model.store&&!model.revisionConflict){
    const [playerUid,targetLevel]=String(id).split(':');
    const refDate=model.rosterDate||resolveCurrentCareerDate(model.career)||'';
    const updated=toggleDepthChartRosterLevel(model.career,playerUid,refDate,targetLevel);
    if(updated!==model.career){
      model.career=await model.store.save(updated,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision});
      await setNotice(targetLevel==='ACTIVO'?'Jugador subido al Roster Activo LIDOM.':'Jugador movido a reserva organizacional.');
    }
    return;
  }
  if(action==='send-to-il'&&model.screen==='rosters'&&model.career&&model.store&&!model.revisionConflict){
    const refDate=model.rosterDate||resolveCurrentCareerDate(model.career)||'';
    const updated=placePlayerOnInjuredList(model.career,id,refDate);
    model.career=await model.store.save(updated,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision});
    await setNotice('Jugador enviado a la Lista de Lesionados (IL).');
    return;
  }
  if(action==='clear-injury'&&model.screen==='rosters'&&model.career&&model.store&&!model.revisionConflict){
    const [playerUid,startDate]=String(id??'').split(':');
    if(!playerUid||!startDate)return;
    const updated=editInjuryPeriod(model.career,playerUid,startDate,null);
    model.career=await model.store.save(updated,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision});
    await setNotice('Baja médica retirada del historial activo.');
    return;
  }
  if((action==='indiscipline-fine'||action==='indiscipline-warn')&&model.screen==='inbox'&&model.career&&model.store&&!model.revisionConflict){
    const updated=resolveIndisciplineAction(model.career,id,action==='indiscipline-fine'?'fine':'warn');
    model.career=await model.store.save(updated,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision});
    await setNotice(action==='indiscipline-fine'?'Multa económica aplicada.':'Amonestación registrada.');
    return;
  }
  if(action==='lineup-autofill'&&model.screen==='lineups'&&model.career&&model.store&&!model.revisionConflict){
    const updated=autoFillUnifiedLineup(model.career,model.rosterDate);
    model.career=await model.store.save(updated,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision});
    model.lineupSelectedPos='';
    await setNotice('Lineup general auto-completado con jugadores del Roster Semanal.');
    return;
  }
  if((action==='lineup-move-up'||action==='lineup-move-down')&&model.screen==='lineups'&&model.career&&model.store&&!model.revisionConflict){
    const idx=Number(id);
    const target=action==='lineup-move-up'?idx-1:idx+1;
    const updated=reorderBattingOrder(model.career,idx,target,model.rosterDate);
    if(updated!==model.career){
      model.career=await model.store.save(updated,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision});
      await render();
    }
    return;
  }
  if(action==='lineup-select-slot'&&model.screen==='lineups'&&model.career&&model.store&&!model.revisionConflict){
    const prev=model.lineupSelectedPos??'';
    if(!prev){
      model.lineupSelectedPos=id;
      await render();
    }else if(prev===id){
      model.lineupSelectedPos='';
      await render();
    }else{
      const updated=swapLineupFieldPositions(model.career,prev,id,model.rosterDate);
      model.lineupSelectedPos='';
      model.career=await model.store.save(updated,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision});
      await setNotice(`Posiciones intercambiadas: ${prev} ⇄ ${id}.`);
    }
    return;
  }
  if(action==='lineup-assign-bench'&&model.screen==='lineups'&&model.career&&model.store&&!model.revisionConflict){
    const [targetPos,playerUid]=String(id).split(':');
    const updated=substituteLineupFromBench(model.career,targetPos,playerUid,model.rosterDate);
    model.lineupSelectedPos='';
    model.career=await model.store.save(updated,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision});
    await setNotice(`Bateador asignado a ${targetPos}.`);
    return;
  }
  if((action==='rotation-move-up'||action==='rotation-move-down')&&model.screen==='pitching'&&model.career&&model.store&&!model.revisionConflict){
    const idx=Number(id);
    const target=action==='rotation-move-up'?idx-1:idx+1;
    const updated=reorderRotation(model.career,idx,target,model.calendarSeason?model.rosterDate:'');
    if(updated!==model.career){
      model.career=await model.store.save(updated,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision});
      await setNotice('Orden de rotación abridora actualizado.');
    }
    return;
  }
  if(action==='medical-weekly-swap'&&model.screen==='rosters'&&model.career&&model.store&&!model.revisionConflict){
    const injuredUid=document.getElementById('medical-swap-injured')?.value;
    const replacementUid=document.getElementById('medical-swap-replacement')?.value;
    if(!injuredUid||!replacementUid)throw Error('Selecciona tanto el jugador lesionado como su reemplazo.');
    const updated=replaceInjuredOnWeeklyRoster(model.career,id||model.rosterDate,injuredUid,replacementUid,model.rosterDate);
    model.career=await model.store.save(updated,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision});
    await setNotice('Sustitución médica aplicada en el Roster Semanal.');
    return;
  }
  if(action==='parallel-promote'&&model.screen==='rosters'&&model.career&&model.store&&!model.revisionConflict){
    const updated=promoteFromParallelLeague(model.career,id);
    model.career=await model.store.save(updated,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision});
    await setNotice(`${model.career.players[id]?.name??'Prospecto'} subido al Roster Grande.`);
    return;
  }
  if(action==='parallel-demote'&&model.screen==='rosters'&&model.career&&model.store&&!model.revisionConflict){
    const updated=sendToParallelLeague(model.career,id);
    model.career=await model.store.save(updated,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision});
    await setNotice(`${model.career.players[id]?.name??'Jugador'} enviado a la Liga Paralela para su desarrollo.`);
    return;
  }
  if(action==='sponsor-remove'&&model.screen==='management'&&model.career&&model.store&&!model.revisionConflict){
    model.career=removeTeamSponsor(model.career,id);
    model.career=await model.store.save(model.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision});
    await setNotice('Patrocinador retirado del club.');
    return;
  }
  if((action==='box-office-price'||action==='box-office-theme')&&['management','stadium'].includes(model.screen)&&model.career&&model.store&&!model.revisionConflict){
    const updated=action==='box-office-price'
      ?setTeamBoxOffice(model.career,{priceTier:id})
      :setTeamBoxOffice(model.career,{themeNight:id});
    model.career=await model.store.save(updated,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision});
    await setNotice(action==='box-office-price'?'Nivel de precios de taquilla actualizado.':'Noche temática de taquilla actualizada.');
    return;
  }
  if(action==='upgrade-infrastructure'&&model.screen==='management'&&model.career&&model.store&&!model.revisionConflict){
    const res=upgradeTeamInfrastructure(model.career,id);
    model.career=await model.store.save(res.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision});
    await setNotice(`${res.facility.name} mejorada a Nivel ${res.level}.`);
    return;
  }
  if(action==='hire-coach'&&model.screen==='management'&&model.career&&model.store&&!model.revisionConflict){
    const res=hireCoach(model.career,id);
    model.career=await model.store.save(res.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision});
    await setNotice(`${res.hired.name} contratado para el Cuerpo Técnico.`);
    return;
  }
  if(action==='fire-coach'&&model.screen==='management'&&model.career&&model.store&&!model.revisionConflict){
    const res=fireCoach(model.career,id);
    model.career=await model.store.save(res.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision});
    await setNotice(`${res.fired.name} despedido (indemnización aplicada).`,'warn');
    return;
  }
  if(action==='renew-coach'&&model.screen==='management'&&model.career&&model.store&&!model.revisionConflict){
    const res=renewCoach(model.career,id);
    model.career=await model.store.save(res.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision});
    await setNotice(`Contrato de ${res.renewed.name} renovado (+1 temporada).`);
    return;
  }
  if(action==='request-mlb-extension'&&model.screen==='management'&&model.career&&model.store&&!model.revisionConflict){
    const res=requestMlbPermissionExtension(model.career,id);
    model.career=await model.store.save(res.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision});
    await setNotice(res.message,res.approved?'good':'warn');
    return;
  }
  if(action==='player-photo-remove'&&model.screen==='players'&&id){
    playerPhotos=setPlayerPhoto(id,null);
    await setNotice('Foto personalizada retirada.');
    return;
  }
  if(action==='deliver-weekly-roster'&&model.screen==='rosters'&&model.career&&model.store&&!model.revisionConflict){
    const current=model.career;
    const delivered=confirmWeeklyRosterDelivery(current,id||model.rosterDate);
    model.careerSaving=true;
    try{
      await render();
      model.career=await model.store.save(delivered,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
      model.rosterDirty=false;
    }finally{model.careerSaving=false;}
    setNotice('Roster semanal confirmado y entregado. El calendario queda desbloqueado.');
    return;
  }
  const liveTactic=['live-steal','live-relief','live-bench','live-visit','live-call','live-intentional-walk','live-pitch-around',
    'live-tab','live-bullpen-warmup','live-bullpen-sit','live-relief-bring','live-relief-injury','live-replay-challenge',
    'live-view-mode','live-cam-preset','live-light-mode','live-3d-replay','live-audio-toggle','live-ph','live-pr','live-def-select','live-def-swap','live-def-sub',
    'live-defense-formation','live-abs-dismiss','live-dueup-dismiss'].includes(action);
  if(liveGame&&!liveTactic&&!['live-next','live-calendar','live-advance','live-abandon','live-save','live-box','live-speed','mobile-navigation'].includes(action)){
    if(action==='nav'&&id==='calendar')action='live-calendar';
    else return setNotice('Continúa o abandona el partido abierto antes de realizar otra acción.','error');
  }
  if(['live-next','live-regular','live-preview','fm-play-live'].includes(action)){
    if(!model.career||!model.store||model.revisionConflict)return;
    if(isOnlineCareerActive()){
      if(onlineRoomSession.currentWatchedMatch||onlineRoomSession.paceNeg){
        model.screen='online';
        await render();
        return;
      }
      const curDate=resolveCurrentCareerDate(model.career);
      const ownUid=model.career.manager?.currentTeamUid;
      const todayFixture=careerFixture(model.career,curDate);
      const results=careerSeasonResults(model.career);
      const humanSet=new Set(model.career.universe?.onlineLeague?.humanTeamUids??[]);
      const oppUid=todayFixture?(todayFixture.homeTeamUid===ownUid?todayFixture.awayTeamUid:todayFixture.homeTeamUid):null;
      if(!todayFixture||results.has(careerMatchId(todayFixture))){
        await setNotice('No tienes un partido Jugador vs. IA pendiente hoy. Usa el botón Continuar para avanzar la jornada.','warn');
        return;
      }
      if(humanSet.has(oppUid)){
        await setNotice('Tu partido de hoy es contra otro mánager humano. Pulsa Continuar para entrar juntos al duelo 1v1 en vivo.','warn');
        return;
      }
      if(!liveGame){
        const gate=checkMondayRosterGateForPlay(model.career,curDate);
        if(gate.blocked){
          model.rosterDate=gate.firstRoundDate;
          clubSections.rosters='plantilla';
          model.screen='rosters';
          await setNotice(gate.message,'warn');
          document.getElementById('roster-date')?.focus();
          return;
        }
        matchdayReturnScreen=model.screen==='matchday-preview'?matchdayReturnScreen:model.screen;
        matchdaySelectedPos='';
        matchdayDailyEditorOpen=false;
        matchdayDailyEditorFilter='all';
        matchdayPreview=buildMatchdayPreview(model.career,{fixture:todayFixture,stage:'calendar-round',reviewByUid:model.rosterReviewByUid,preferredMode:'live'});
        calendarRoundDate=todayFixture.date;
        fmSelectedMonth=todayFixture.date.slice(0,7);
        model.calendarSeason='';
        model.screen='matchday-preview';
        model.message=null;
        mobileNavigationOpen=false;
        await render();
        document.getElementById('matchday-preview-title')?.focus();
        return;
      }
    }
    if(!liveGame){
      const career=model.career,review=model.rosterReviewByUid;
      if(!['live-next','fm-play-live'].includes(action)&&model.calendarSeason)return;
      const gate=checkMondayRosterGateForPlay(career);
      if(gate.blocked){
        model.rosterDate=gate.firstRoundDate;
        clubSections.rosters='plantilla';
        model.screen='rosters';
        await setNotice(gate.message,'warn');
        document.getElementById('roster-date')?.focus();
        return;
      }
      let selection;
      if(action==='fm-play-live'){
        const target=resolveFmTarget(career);
        selection=target?.kind==='regular-round'
          ?{fixture:careerFixture(career,target.targetDate),stage:'calendar-round'}
          :livePhase(career,careerDashboard(career,review).phase);
      }else{
        selection=action==='live-next'
          ?livePhase(career,careerDashboard(career,review).phase)
          :{fixture:action==='live-preview'?gameFixture:careerFixture(career,id),stage:'calendar-round'};
      }
      if(!selection?.fixture)return setNotice('Tu franquicia no tiene un partido disponible hoy.','error');
      const {fixture,stage}=selection;
      const fixtureGate=checkMondayRosterGateForPlay(career,fixture.date);
      if(fixtureGate.blocked){
        model.rosterDate=fixtureGate.firstRoundDate;
        clubSections.rosters='plantilla';
        model.screen='rosters';
        await setNotice(fixtureGate.message,'warn');
        document.getElementById('roster-date')?.focus();
        return;
      }
      if(stage==='calendar-round'&&fixture.date!==nextPendingRegularRound(career)?.date){
        return setNotice('Avanza en orden cronológico hasta esa jornada antes de jugarla.','warn');
      }
      matchdayReturnScreen=model.screen==='matchday-preview'?matchdayReturnScreen:model.screen;
      matchdaySelectedPos='';
      matchdayDailyEditorOpen=false;
      matchdayDailyEditorFilter='all';
      matchdayPreview=buildMatchdayPreview(career,{fixture,stage,reviewByUid:review,preferredMode:'live'});
      calendarRoundDate=fixture.date;
      fmSelectedMonth=fixture.date.slice(0,7);
      model.calendarSeason='';
      model.screen='matchday-preview';
      model.message=null;
      mobileNavigationOpen=false;
      await render();
      document.getElementById('matchday-preview-title')?.focus();
      return;
    }
    model.screen='career-live';model.message=null;mobileNavigationOpen=false;
    await render();
    focusLiveTitle();
    return;
  }
  if(action==='matchday-move-up'||action==='matchday-move-down'){
    if(!matchdayPreview||model.screen!=='matchday-preview')return;
    const idx=Number(id);
    const targetIdx=action==='matchday-move-up'?idx-1:idx+1;
    matchdayPreview=moveMatchdayBattingOrder(matchdayPreview,idx,targetIdx);
    model.message=null;
    await render();
    return;
  }
  if(action==='matchday-select-slot'){
    if(!matchdayPreview||model.screen!=='matchday-preview')return;
    if(!matchdaySelectedPos){
      matchdaySelectedPos=id;
      await render();
    }else if(matchdaySelectedPos===id){
      matchdaySelectedPos='';
      await render();
    }else{
      matchdayPreview=swapMatchdayPositions(matchdayPreview,matchdaySelectedPos,id);
      const prev=matchdaySelectedPos;
      matchdaySelectedPos='';
      await setNotice(`Posiciones del partido intercambiadas: ${prev} ⇄ ${id}.`);
    }
    return;
  }
  if(action==='matchday-assign-bench'){
    if(!matchdayPreview||model.screen!=='matchday-preview'||!model.career)return;
    const [targetPos,playerUid]=String(id).split(':');
    matchdayPreview=substituteMatchdayBatter(matchdayPreview,targetPos,playerUid,model.career);
    matchdaySelectedPos='';
    await setNotice(`Bateador asignado a ${targetPos} solo para este partido.`);
    return;
  }
  if(action==='matchday-toggle-daily-editor'){
    if(!matchdayPreview||model.screen!=='matchday-preview')return;
    matchdayDailyEditorOpen=!matchdayDailyEditorOpen;
    await render();
    return;
  }
  if(action==='matchday-daily-filter'){
    if(!matchdayPreview||model.screen!=='matchday-preview')return;
    matchdayDailyEditorFilter=['all','batters','pitchers'].includes(id)?id:'all';
    await render();
    return;
  }
  if(action==='matchday-toggle-daily-player'){
    if(!matchdayPreview||model.screen!=='matchday-preview'||!model.career||model.careerSaving)return;
    const current=model.career;
    const dailySet=new Set(matchdayPreview.dailyUids);
    const included=!dailySet.has(id);
    try{
      const edited=editDatedRoster(current,model.rosterCalendar,matchdayPreview.date,{list:'daily',playerUid:id,included},{currentDate:resolveCurrentCareerDate(current),enforceWeeklyLock:true});
      if(model.store&&!model.revisionConflict){
        model.careerSaving=true;
        try{
          model.career=await model.store.save(edited,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
          model.rosterDirty=false;
        }finally{model.careerSaving=false;}
      }else{
        model.career=edited;
      }
      matchdayPreview=refreshMatchdayPreviewFromCareer(matchdayPreview,model.career,model.rosterReviewByUid);
      const pName=model.career.players?.[id]?.name??'Jugador';
      await setNotice(`${pName} ${included?'activado en':'retirado del'} Roster Diario de hoy.`);
    }catch(error){await setNotice(error.message,'error');}
    return;
  }
  if(action==='matchday-cancel'){
    matchdayPreview=null;
    matchdaySelectedPos='';
    matchdayDailyEditorOpen=false;
    model.screen=matchdayReturnScreen||'dugout';
    model.message=null;
    await render();
    return;
  }
  if(action==='matchday-confirm-live'||action==='matchday-confirm-sim'){
    if(!matchdayPreview||model.screen!=='matchday-preview'||!model.career||!model.store||model.revisionConflict||liveGame)return;
    if(isOnlineCareerActive()){
      if(action==='matchday-confirm-sim'){
        matchdayPreview=null;
        await setNotice('En Liga Online no se simulan partidos localmente; usa el botón Continuar para avanzar la jornada sincronizada.','warn');
        return;
      }
      const curDate=resolveCurrentCareerDate(model.career);
      const ownUid=model.career.manager?.currentTeamUid;
      const fix=matchdayPreview.fixture;
      const oppUid=fix?(fix.homeTeamUid===ownUid?fix.awayTeamUid:fix.homeTeamUid):null;
      const humanSet=new Set(model.career.universe?.onlineLeague?.humanTeamUids??[]);
      if(!fix||fix.date!==curDate||humanSet.has(oppUid)){
        matchdayPreview=null;
        await setNotice('Solo puedes jugar en vivo partidos Jugador vs. IA de la fecha actual.','warn');
        return;
      }
    }
    const career=model.career,review=model.rosterReviewByUid;
    const gate=checkMondayRosterGateForPlay(career,matchdayPreview.fixture?.date);
    if(gate.blocked){
      matchdayPreview=null;
      model.rosterDate=gate.firstRoundDate;
      clubSections.rosters='plantilla';
      model.screen='rosters';
      await setNotice(gate.message,'warn');
      return;
    }
    const applied=applyMatchdayPreviewToPrepared(career,matchdayPreview);
    const {fixture,stage}=matchdayPreview;
    if(action==='matchday-confirm-live'){
      liveCheckpointWarning=false;
      if(mobileDevice()){
        liveGame=startLiveCheckpoint(career,stage,applied,review,readLiveRadarSpeed(),warnCheckpoint);
      }else{
        const session=createCareerGameSession(career,applied);
        liveGame={fixture,stage,clubs:applied.clubs,session,career,review,choices:{
          approach:'NORMAL',target:'EDGE',pitchType:'AUTO',manageOwnBullpen:false,manageOwnSteals:false
        },speed:readLiveRadarSpeed(),tacticalTab:'bullpen',selectedDefRole:'',pendingAnimation:null,result:null};
        liveCheckpointWarning=!saveLiveGameCheckpoint(liveGame);
      }
      matchdayPreview=null;
      matchdaySelectedPos='';
      model.screen='career-live';
      model.message=null;
      mobileNavigationOpen=false;
      await render();
      focusLiveTitle();
      return;
    }
    const session=createCareerGameSession(career,applied);
    while(session.state.status!=='FINISHED'){
      session.advance('half');
      await new Promise(resolve=>setTimeout(resolve,0));
    }
    const result=session.advance('finish');
    await persistCompletedMatch({career,fixture,review,result,stage});
    return;
  }
  if(model.screen==='online'&&onlineRoomSession?.currentWatchedMatch&&action.startsWith('live-')){
    try{
      if(action==='live-speed'&&Object.hasOwn(RADAR_SPEEDS,id)){
        onlineUiState.speed=id;
        saveLiveRadarSpeed(id);
        applyLiveRadarSpeed(id);
        await render();
        return;
      }
      if(action==='live-box'){
        onlineUiState.boxOpen=!onlineUiState.boxOpen;
        await render();
        return;
      }
      if(action==='live-abs-dismiss'){
        onlineUiState.absDismissedSeq=onlineRoomSession.currentWatchedMatch.snapshot?.lastAbsAnimation?.sequence??null;
        await render();
        return;
      }
      if(action==='live-tab'){
        onlineUiState.tacticalTab=['bullpen','ph','pr','defense'].includes(id)?id:'bullpen';
        if(onlineUiState.tacticalTab!=='defense')onlineUiState.selectedDefRole='';
        await render();
        return;
      }
      if(action==='live-def-select'){
        onlineUiState.tacticalTab='defense';
        onlineUiState.selectedDefRole=onlineUiState.selectedDefRole===id?'':id;
        await render();
        return;
      }
      if(action==='live-dueup-dismiss'){
        onlineUiState.dueUpDismissedKey=id||null;
        app.querySelector('.pbrd-dueup-overlay')?.remove();
        return;
      }
      if(action==='live-view-mode'){
      liveViewMode=id==='2d'?'2d':'3d';
      try{globalThis.localStorage?.setItem('qd_live_view_mode',liveViewMode);}catch{}
      await render();
      return;
    }
    if(action==='live-cam-preset'){
      const prevY=globalThis.scrollY??0;
      liveCamPreset=['home','tv','zone','dugout','tactical'].includes(id)?id:'home';
      try{globalThis.localStorage?.setItem('qd_live_cam_preset',liveCamPreset);}catch{}
      setLive3DCameraPreset(liveCamPreset);
      for(const btn of app.querySelectorAll('[data-act="live-cam-preset"]')){
        btn.classList.toggle('active',btn.dataset.id===liveCamPreset);
      }
      const m3d=app.querySelector('#live-3d-mount');
      if(m3d)m3d.dataset.cam=liveCamPreset;
      if((globalThis.scrollY??0)!==prevY)globalThis.scrollTo?.(0,prevY);
      return;
    }
    if(action==='live-light-mode'){
      const prevY=globalThis.scrollY??0;
      liveLightMode=liveLightMode==='night'?'day':'night';
      try{globalThis.localStorage?.setItem('qd_live_light_mode',liveLightMode);}catch{}
      setLive3DLightingMode(liveLightMode);
      for(const btn of app.querySelectorAll('[data-act="live-light-mode"]')){
        btn.textContent=liveLightMode==='day'?'☀️ Día':'🌙 Noche';
      }
      if((globalThis.scrollY??0)!==prevY)globalThis.scrollTo?.(0,prevY);
      return;
    }
    if(action==='live-3d-replay'){
      const prevY=globalThis.scrollY??0;
      if(liveViewMode==='2d')replayLastLiveFieldRadar(app,onlineUiState);
      else replayLastLiveField3D(app,onlineUiState);
      if((globalThis.scrollY??0)!==prevY)globalThis.scrollTo?.(0,prevY);
      return;
    }
    if(action==='live-audio-toggle'){
      setAudioMuted(!getAudioSettings().muted);
      await render();
      return;
    }
    if(action==='live-replay-challenge'){
      try{
        game.result=game.session.decide('replay-challenge');
        const lastEv=game.session.state.events.at(-1);
        playSoundForMatchEvent(lastEv);
        model.message={message:lastEv?.summary??'Revisión de Replay completada.',type:lastEv?.overturned?'good':'warn'};
      }catch(error){model.message={message:error.message,type:'warn'};}
      if(!game.saveChoices)liveCheckpointWarning=!saveLiveGameCheckpoint(game);
      await render();
      return;
    }
    if(action==='live-relief-injury'){
      try{
        game.result=game.session.decide('relief-injury',id);
        model.message={message:'Cambio de lanzador por lesión aplicado (exención de 3 bateadores).',type:'good'};
      }catch(error){model.message={message:error.message,type:'warn'};}
      if(!game.saveChoices)liveCheckpointWarning=!saveLiveGameCheckpoint(game);
      await render();
      return;
    }
    if(action==='live-defense-formation'){await onlineRoomSession.dispatch('match_immediate',{type:'defensive-formation',value:id});return;}
      if(action==='live-bullpen-warmup'){await onlineRoomSession.dispatch('match_immediate',{type:'bullpen-warmup',value:id});return;}
      if(action==='live-bullpen-sit'){await onlineRoomSession.dispatch('match_immediate',{type:'bullpen-sit',value:id});return;}
      if(action==='live-relief-bring'){await onlineRoomSession.dispatch('match_immediate',{type:'relief',value:id});return;}
      if(action==='live-visit'){await onlineRoomSession.dispatch('match_immediate',{type:'visit'});return;}
      if(action==='live-intentional-walk'){await onlineRoomSession.dispatch('match_immediate',{type:'intentional-walk'});return;}
      if(action==='live-ph'){await onlineRoomSession.dispatch('match_immediate',{type:'substitution',value:{kind:'PH',playerUid:id}});return;}
      if(action==='live-pr'){
        const [base,playerUid]=String(id).split(':');
        await onlineRoomSession.dispatch('match_immediate',{type:'substitution',value:{kind:'PR',base,playerUid}});
        return;
      }
      if(action==='live-def-swap'){
        const [roleA,roleB]=String(id).split(':');
        onlineUiState.selectedDefRole='';
        await onlineRoomSession.dispatch('match_immediate',{type:'defensive-swap',value:{roleA,roleB}});
        return;
      }
      if(action==='live-def-sub'){
        const [role,playerUid]=String(id).split(':');
        onlineUiState.selectedDefRole='';
        await onlineRoomSession.dispatch('match_immediate',{type:'substitution',value:{kind:'DEFENSE',role,playerUid}});
        return;
      }
      if(action==='live-call'){
        onlineUiState.matchDraftIntent.careerCall=onlineUiState.matchDraftIntent.careerCall===id?undefined:id;
        await render();
        return;
      }
      if(action==='live-pitch-around'){
        onlineUiState.matchDraftIntent.careerDefense=onlineUiState.matchDraftIntent.careerDefense==='PITCH_AROUND'?undefined:'PITCH_AROUND';
        await render();
        return;
      }
      if(action==='live-steal'){
        onlineUiState.matchDraftIntent.stealBase=onlineUiState.matchDraftIntent.stealBase===id?undefined:id;
        await render();
        return;
      }
      if(action==='live-save'){
        if(onlineRoomSession.room?.mode==='duel'){
          if(!onlineRoomSession.currentWatchedMatch?.viewerRole||onlineRoomSession.currentWatchedMatch.viewerRole==='spectator'){
            model.screen='online';await render();return;
          }
          await onlineRoomSession.dispatch('match_close',{fixtureId:onlineRoomSession.currentWatchedMatch.fixtureId});
          await setNotice('Resultado del duelo 1v1 registrado.');
        }else{
          model.screen='dugout';
          await setNotice('Partido en vivo finalizado. El calendario ha sido actualizado.');
        }
        return;
      }
    }catch(err){
      await setNotice(err.message||String(err),'warn');
    }
    return;
  }
  if(action==='live-speed'&&liveGame&&model.screen==='career-live'){
    if(!Object.hasOwn(RADAR_SPEEDS,id))return;
    liveGame.speed=id;
    saveLiveRadarSpeed(id);
    applyLiveRadarSpeed(id);
    for(const btn of app.querySelectorAll('[data-act="live-speed"]')){
      const active=btn.dataset.id===id;
      btn.classList.toggle('active',active);
      btn.setAttribute('aria-pressed',String(active));
    }
    return;
  }
  if(action==='live-box'&&liveGame&&model.screen==='career-live'){
    const mobileToggle=document.getElementById('live-landscape-box-toggle');
    if(!liveGame.boxOpen&&mobileToggle?.getClientRects().length) liveGame.boxReturnScroll=window.scrollY;
    liveGame.boxOpen=!liveGame.boxOpen;
    await render();
    if(liveGame.boxOpen) document.getElementById('live-box-title')?.focus();
    else {
      const toggle=document.getElementById('live-landscape-box-toggle');
      if(toggle?.getClientRects().length) {
        toggle.focus({preventScroll:true});
        if(liveGame.boxReturnScroll!=null) window.scrollTo(0,liveGame.boxReturnScroll);
        delete liveGame.boxReturnScroll;
      } else document.getElementById('live-box-toggle')?.focus();
    }
    return;
  }
  if(action==='live-calendar'||action==='live-abandon'){
    if(!liveGame)return;
    cancelLiveFieldRadar();
    liveGame.pendingAnimation=null;
    if(action==='live-abandon'){
      if(!confirm('¿Abandonar el partido? Se perderán las jugadas de esta sesión.'))return;
      if(liveGame.clearCheckpoint)liveGame.clearCheckpoint();
      else clearLiveGameCheckpoint(model.career?.careerUid);
      liveGame=null;
    }
    model.screen='calendar';model.message=null;mobileNavigationOpen=false;
    await render();
    (app.querySelector('main [data-act="live-next"]')??document.getElementById('calendar-round'))?.focus();
    return;
  }
  if(action==='live-advance'||action==='live-save'||liveTactic){
    if(!liveGame||model.screen!=='career-live')return;
    const game=liveGame;
    if(action==='live-cam-preset'){
      const prevY=globalThis.scrollY??0;
      liveCamPreset=['home','tv','zone','dugout','tactical'].includes(id)?id:'home';
      try{globalThis.localStorage?.setItem('qd_live_cam_preset',liveCamPreset);}catch{}
      setLive3DCameraPreset(liveCamPreset);
      for(const btn of app.querySelectorAll('[data-act="live-cam-preset"]')){
        btn.classList.toggle('active',btn.dataset.id===liveCamPreset);
      }
      const m3d=app.querySelector('#live-3d-mount');
      if(m3d)m3d.dataset.cam=liveCamPreset;
      if((globalThis.scrollY??0)!==prevY)globalThis.scrollTo?.(0,prevY);
      return;
    }
    if(action==='live-light-mode'){
      const prevY=globalThis.scrollY??0;
      liveLightMode=liveLightMode==='night'?'day':'night';
      try{globalThis.localStorage?.setItem('qd_live_light_mode',liveLightMode);}catch{}
      setLive3DLightingMode(liveLightMode);
      for(const btn of app.querySelectorAll('[data-act="live-light-mode"]')){
        btn.textContent=liveLightMode==='day'?'☀️ Día':'🌙 Noche';
      }
      if((globalThis.scrollY??0)!==prevY)globalThis.scrollTo?.(0,prevY);
      return;
    }
    if(action==='live-3d-replay'){
      const prevY=globalThis.scrollY??0;
      if(liveViewMode==='2d')replayLastLiveFieldRadar(app,game);
      else replayLastLiveField3D(app,game);
      if((globalThis.scrollY??0)!==prevY)globalThis.scrollTo?.(0,prevY);
      return;
    }
    if(action==='live-dueup-dismiss'){
      game.dueUpDismissedKey=id||null;
      app.querySelector('.pbrd-dueup-overlay')?.remove();
      return;
    }
    cancelLiveFieldRadar();
    model.message=null;
    const shouldAnimate=(action==='live-advance'&&['pitch','play','turn'].includes(id))
      ||['live-steal','live-call','live-intentional-walk','live-pitch-around','live-relief-bring','live-relief'].includes(action);
    const radarOpts={
      bullpenWarmup:game.session.bullpenWarmup,
      stadiumId:stadiumForGame(game.fixture)?.id??'quisqueya',
      ownSide:game.session.bullpenWarmup?.ownSide??null,
      defensiveFormation:game.session.defensiveFormation??'NORMAL'
    };
    const beforeSnap=shouldAnimate?captureRadarSnapshot(game.session.state,livePlayerNameResolver(game.session.state),radarOpts):null;
    if(action==='live-view-mode'){
      liveViewMode=id==='2d'?'2d':'3d';
      try{globalThis.localStorage?.setItem('qd_live_view_mode',liveViewMode);}catch{}
      await render();
      return;
    }
    if(action==='live-audio-toggle'){
      setAudioMuted(!getAudioSettings().muted);
      await render();
      return;
    }
    if(action==='live-replay-challenge'){
      try{
        game.result=game.session.decide('replay-challenge');
        const lastEv=game.session.state.events.at(-1);
        playSoundForMatchEvent(lastEv);
        model.message={message:lastEv?.summary??'Revisión de Replay completada.',type:lastEv?.overturned?'good':'warn'};
      }catch(error){model.message={message:error.message,type:'warn'};}
      if(!game.saveChoices)liveCheckpointWarning=!saveLiveGameCheckpoint(game);
      await render();
      return;
    }
    if(action==='live-relief-injury'){
      try{
        game.result=game.session.decide('relief-injury',id);
        model.message={message:'Cambio de lanzador por lesión aplicado (exención de 3 bateadores).',type:'good'};
      }catch(error){model.message={message:error.message,type:'warn'};}
      if(!game.saveChoices)liveCheckpointWarning=!saveLiveGameCheckpoint(game);
      await render();
      return;
    }
    if(action==='live-defense-formation'){
      try{
        game.absDismissedSeq=game.session.lastAbsAnimation?.sequence??null;
        game.result=game.session.decide('defensive-formation',id);
        model.message=null;
      }catch(error){model.message={message:error.message,type:'warn'};}
      await render();
      return;
    }
    if(action==='live-abs-dismiss'){
      game.absDismissedSeq=game.session.lastAbsAnimation?.sequence??null;
      await render();
      return;
    }
    if(action==='live-tab'){
      game.tacticalTab=['bullpen','ph','pr','defense'].includes(id)?id:'bullpen';
      if(game.tacticalTab!=='defense')game.selectedDefRole='';
      await render();
      return;
    }
    if(action==='live-def-select'){
      game.tacticalTab='defense';
      game.selectedDefRole=game.selectedDefRole===id?'':id;
      await render();
      return;
    }
    if(action==='live-bullpen-warmup'){
      try{
        game.session.decide('bullpen-warmup',id);
        model.message=null;
      }catch(error){model.message={message:error.message,type:'warn'};}
      await render();
      return;
    }
    if(action==='live-bullpen-sit'){
      game.session.decide('bullpen-sit',id);
      model.message=null;
      await render();
      return;
    }
    if(action==='live-relief-bring'){
      try{
        game.result=game.session.decide('relief',id);
        model.message=null;
      }catch(error){model.message={message:error.message,type:'warn'};}
      game.pendingAnimation=shouldAnimate&&beforeSnap
        ?buildRadarAnimationScript(beforeSnap,game.session.state,livePlayerNameResolver(game.session.state),{
          bullpenWarmup:game.session.bullpenWarmup,
          stadiumId:stadiumForGame(game.fixture)?.id??'quisqueya',
          ownSide:game.session.bullpenWarmup?.ownSide??null
        })
        :null;
      if(game.pendingAnimation)game.lastAnimation=game.pendingAnimation;
      await render();
      return;
    }
    if(action==='live-ph'){
      try{
        game.result=game.session.decide('substitution',{kind:'PH',playerUid:id});
        model.message=null;
      }catch(error){model.message={message:error.message,type:'warn'};}
      if(!game.result){await render();return;}
      const {career,fixture,review,result,stage}=game;
      await persistCompletedMatch({career,fixture,review,result,stage});
      return;
    }
    if(action==='live-pr'){
      const [base,playerUid]=String(id).split(':');
      try{
        game.result=game.session.decide('substitution',{kind:'PR',base,playerUid});
        model.message=null;
      }catch(error){model.message={message:error.message,type:'warn'};}
      if(!game.result){await render();return;}
      const {career,fixture,review,result,stage}=game;
      await persistCompletedMatch({career,fixture,review,result,stage});
      return;
    }
    if(action==='live-def-swap'){
      const [roleA,roleB]=String(id).split(':');
      try{
        game.result=game.session.decide('defensive-swap',{roleA,roleB});
        game.selectedDefRole='';
        model.message=null;
      }catch(error){model.message={message:error.message,type:'warn'};}
      if(!game.result){await render();return;}
      const {career,fixture,review,result,stage}=game;
      await persistCompletedMatch({career,fixture,review,result,stage});
      return;
    }
    if(action==='live-def-sub'){
      const [role,playerUid]=String(id).split(':');
      try{
        game.result=game.session.decide('substitution',{kind:'DEFENSE',role,playerUid});
        game.selectedDefRole='';
        model.message=null;
      }catch(error){model.message={message:error.message,type:'warn'};}
      if(!game.result){await render();return;}
      const {career,fixture,review,result,stage}=game;
      await persistCompletedMatch({career,fixture,review,result,stage});
      return;
    }
    const prevEventCount=game.session.state.events.length;
    if(action==='live-advance')game.result=game.session.advance(id,game.choices);
    if(action==='live-steal')game.result=game.session.decide('steal',id);
    if(action==='live-visit')game.result=game.session.decide('visit');
    if(action==='live-pitch-around')game.result=game.session.decide('pitch-around');
    if(action==='live-intentional-walk')game.result=game.session.decide('intentional-walk');
    if(action==='live-call')game.result=game.session.decide('call',id);
    if(action==='live-relief')game.result=game.session.decide('relief',document.getElementById('live-relief-choice').value);
    if(action==='live-bench')game.result=game.session.decide('substitution',JSON.parse(document.getElementById('live-bench-choice').value));
    if(game.session.state.events.length>prevEventCount&&id!=='finish'&&action!=='live-save'){
      const newest=game.session.state.events.slice(prevEventCount).findLast(ev=>['PLATE_APPEARANCE_ENDED','BALL_IN_PLAY','PITCH_RESOLVED','REPLAY_CHALLENGE_RESOLVED'].includes(ev.type));
      if(newest)playSoundForMatchEvent(newest);
    }
    if(game.choices.pitchType!=='AUTO'){
      game.choices.pitchType='AUTO';
      game.saveChoices?.();
    }
    game.pendingAnimation=shouldAnimate&&beforeSnap
      ?buildRadarAnimationScript(beforeSnap,game.session.state,livePlayerNameResolver(game.session.state),{
        bullpenWarmup:game.session.bullpenWarmup,
        stadiumId:stadiumForGame(game.fixture)?.id??'quisqueya',
        ownSide:game.session.bullpenWarmup?.ownSide??null,
        defensiveFormation:game.session.defensiveFormation??'NORMAL'
      })
      :null;
    if(game.pendingAnimation)game.lastAnimation=game.pendingAnimation;
    const immediateFinish=action==='live-save'||(action==='live-advance'&&id==='finish');
    if(!game.result||!immediateFinish){
      if(!game.saveChoices)liveCheckpointWarning=!saveLiveGameCheckpoint(game);
      await render();
      (app.querySelector('[data-act="live-save"]')
        ??app.querySelector(`[data-act="${action}"][data-id="${id}"]`)
        ??app.querySelector('[data-act="live-advance"][data-id="pitch"]'))?.focus({preventScroll:true});
      return;
    }
    const {career,fixture,review,result,stage}=game;
    await persistCompletedMatch({career,fixture,review,result,stage});
    return;
  }
  if(model.screen==='players'&&['compare-open','compare-close','compare-mode','compare-retry'].includes(action)){
    if(action==='compare-open'||action==='compare-close')comparingPlayers=action==='compare-open';
    if(action==='compare-mode')comparisonMode=id==='stats'?'stats':'attributes';
    await render();
    if(action==='compare-open')document.getElementById('comparison-title')?.focus();
    if(action==='compare-close')app.querySelector('[data-act="compare-open"]')?.focus();
    if(comparingPlayers&&comparisonMode==='stats'&&comparisonFilters.source==='historical')await loadComparisonHistory();
    return;
  }
  if(['attribute-simulation','steal-simulation','catcher-steal-simulation','hit-advance-simulation','fielding-simulation'].includes(action)){
    const current=model.career;
    if(!['integrity','settings'].includes(model.screen)||!current||!model.store||model.careerSaving||model.revisionConflict)return;
    if(!developmentMode&&action==='attribute-simulation'&&id!=='repertoires')return;
    const independentPilot={
      'steal-simulation':{key:'stealSimulation',mode:CAREER_STEAL_MODEL,label:'robos B12.1'},
      'catcher-steal-simulation':{key:'stealSimulation',mode:CAREER_CATCHER_STEAL_MODEL,label:'robos con receptor B12.3'},
      'hit-advance-simulation':{key:'hitAdvanceSimulation',mode:CAREER_HIT_ADVANCE_MODEL,label:'avances tras hits B12.2'},
      'fielding-simulation':{key:'fieldingSimulation',mode:CAREER_RANGE_MODEL,label:'defensa B13.2'},
    }[action];
    const key=independentPilot?.key??'attributeSimulation';
    const modes={repertoires:activeRepertoirePilot.mode,official:OFFICIAL_ATTRIBUTE_MODE,expanded:EXPANDED_ATTRIBUTE_MODE,pilot:true};
    if(!independentPilot&&!Object.hasOwn(modes,id))return;
    const requested=independentPilot?.mode??modes[id];
    const selected=current.universe[key]===requested
      ?id==='repertoires'?OFFICIAL_ATTRIBUTE_MODE:false
      :requested;
    model.careerSaving=true;
    try{
      await render();
      const next={...current,universe:{...current.universe,[key]:selected}};
      model.career=await model.store.save(next,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
      saveGlobalSimSettings({[key]:selected});
      model.rosterDirty=false;
    }finally{model.careerSaving=false;}
    if(independentPilot){
      model.message={message:`Piloto de ${independentPilot.label} ${selected?'activado':'desactivado'} para los próximos partidos.`,type:'good'};
    }else model.message={message:selected===activeRepertoirePilot.mode?'Piloto de repertorios B11.4 activado para los próximos partidos.'
      :selected===OFFICIAL_ATTRIBUTE_MODE?'Atributos oficiales activados para los próximos partidos.'
      :selected===EXPANDED_ATTRIBUTE_MODE?'Plantilla B10.7 activada para los próximos partidos.'
      :selected?'Modo B10 activado para los próximos partidos.':'Modelo de base activado para los próximos partidos.',type:'good'};
    if(!developmentMode)model.message={message:'Ajuste guardado para los próximos partidos.',type:'good'};
    await render();
    const selector=independentPilot?`[data-act="${action}"]`:'[data-act="attribute-simulation"][data-id="'+id+'"]';
    document.querySelector(selector)?.focus();
    return;
  }
  if(action==='mlb-permissions-mode'&&MLB_PERMISSIONS_MODES.includes(id)){
    const current=model.career;
    if(!['integrity','settings'].includes(model.screen)||!current||!model.store||model.careerSaving||model.revisionConflict)return;
    model.careerSaving=true;
    try{
      await render();
      const next={...current,universe:{...current.universe,mlbPermissionsMode:id}};
      model.career=await model.store.save(next,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
      model.rosterDirty=false;
    }finally{model.careerSaving=false;}
    await setNotice(`Permisos MLB configurados en: ${MLB_PERMISSION_MODE_LABELS[id]}.`);
    return;
  }
  if(action==='steal-strategy'){
    const current=model.career;
    if(!['lineups','management'].includes(model.screen)||!current||!model.store||model.revisionConflict||!isCareerStealStrategy(id))return;
    if((current.manager.stealStrategy??'balanced')===id)return;
    model.careerSaving=true;
    try{
      await render();
      const next={...current,manager:{...current.manager,stealStrategy:id}};
      model.career=await model.store.save(next,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
      model.rosterDirty=false;
    }finally{model.careerSaving=false;}
    model.message={message:`Estrategia ${careerStealStrategies[id].label.toLowerCase()} guardada para los próximos partidos.`,type:'good'};
    await render();
    document.querySelector(`[data-act="steal-strategy"][data-id="${id}"]`)?.focus();
    return;
  }
  if(action==='delete-career'){
    if(model.screen!=='saves'||!model.store)return;
    model.careerSaving=true;
    try{
      const expectedRevision=Number(trigger?.dataset.revision);
      const saved=(await model.store.list()).find(row=>row.careerUid===id);
      if(!saved||saved.revision!==expectedRevision){
        throw Error('La carrera cambió en otra pestaña o ya se borró. Revisa la lista antes de volver a intentarlo.');
      }
      const team=model.catalog.teams.find(item=>item.teamUid===saved.teamUid)?.name??'';
      const active=model.career?.careerUid===id;
      const dirty=active&&model.rosterDirty?' También se perderán los cambios sin guardar.':'';
      if(!confirm(`¿Borrar la carrera de ${saved.managerName} · ${team} · ${saved.season} · revisión ${saved.revision}? Se eliminarán también sus respaldos del navegador.${dirty}`))return;
      await model.store.delete(id,{expectedRevision});
      clearLiveCareer(id);
      clearActiveCareerUid(id);
      if(active)openCareer(null,'saves');
    }finally{model.careerSaving=false;}
    setNotice('Carrera y respaldos borrados.');
    return;
  }
  if(action==='agency-open'){
    if(model.screen!=='agency'||!model.career||!availableNativeFreeAgents(model.career).some(agent=>agent.uid===id))return;
    clubSections.agency='national';
    model.agencyPlayerUid=id;model.agencyOffer=null;model.message=null;
    await render();document.getElementById('agency-offer-title')?.focus();
    return;
  }
  if(action==='agency-close'){
    model.agencyPlayerUid=null;model.agencyOffer=null;
    await render();return;
  }
  if(action==='import-open'){
    if(model.screen!=='agency'||!model.career||!availableInternationalImports(model.career).some(p=>p.uid===id))return;
    model.importPlayerUid=id;model.importOffer=null;model.message=null;
    await render();document.getElementById('import-neg-title')?.focus();
    return;
  }
  if(action==='import-close'){
    model.importPlayerUid=null;model.importOffer=null;
    await render();
    return;
  }
  if(action==='import-confirm'){
    if(model.screen!=='agency'||!model.career||!model.store||model.careerSaving||model.revisionConflict||!model.importOffer)return;
    const current=model.career;
    model.careerSaving=true;model.message=null;
    try{
      await render();
      const {uid,evaluation}=model.importOffer;
      if(isOnlineCareerActive()){
        const playerName=current.players?.[uid]?.name??uid;
        const salaryPesos=Math.max(250000,Math.round((evaluation?.responseTerms?.salaryMonthlyUsd??10000)*58));
        await onlineRoomSession.dispatch('market_bid',{
          targetKind:'import',
          playerUid:uid,
          playerName,
          salaryPesos,
          years:1,
          role:evaluation?.responseTerms?.role??'titular'
        });
        model.importPlayerUid=null;model.importOffer=null;
        model.careerSaving=false;
        await setNotice(`Puja justa por el refuerzo ${playerName} registrada. Se resolverá al avanzar la jornada.`);
        return;
      }
      const res=signInternationalImport(current,uid,evaluation.responseTerms,{date:resolveCurrentCareerDate(current)});
      model.career=await model.store.save(res.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
      model.importPlayerUid=null;model.importOffer=null;
      model.message={message:`Refuerzo firmado: ${res.player.name}.`,type:'good'};
    }catch(error){model.message={message:error.message,type:'error'};}
    finally{model.careerSaving=false;}
    await render();
    return;
  }
  if(action==='draft-retry'&&model.screen==='draft'){
    model.message=null;
    if(!model.draftConfig)await loadDraftConfig();
    await render();
    return;
  }
  if(action==='draft-pick'||action==='draft-save'||action==='draft-new'||action==='draft-load'){
    if(model.screen!=='draft'||!model.draftConfig)return;
    if(action==='draft-pick'){
      const [turn,playerId]=id.split(':').map(Number);
      if(model.draftSession?.picks.length!==turn)return;
      model.draftSession=makeDraftPick(model.draftConfig,model.draftSession,playerId);
      model.draftDirty=true;model.draftFilters={};model.message=null;
      await render();focusDraftTurn();
    }else if(action==='draft-save'){
      if(!model.draftSession)return;
      saveDraft(model.draftConfig,model.draftSession,localStorage);
      model.draftDirty=false;
      setNotice('Avance del Draft 2026 guardado.');
    }else{
      const session=action==='draft-load'?readDraft(model.draftConfig,localStorage):null;
      if(action==='draft-load'&&!session){setNotice('Todavía no hay una prueba guardada.','warn');return;}
      if(model.draftDirty&&!confirm('La prueba actual tiene cambios sin guardar. ¿Quieres descartarlos?'))return;
      model.draftSession=session;model.draftDirty=false;model.draftFilters={};model.message=null;
      await render();focusDraftTurn();
    }
    return;
  }
  if(action==='trade-evaluate'){
    if(!model.career||model.screen!=='market')return;
    const draft=model.career.teams[model.career.manager.currentTeamUid].tradeDraft;
    if(!tradeMatchesDraft(draft))return;
    const onlineHumans=model.career.universe?.onlineLeague?.humanTeamUids??[];
    if(isOnlineCareerActive()&&onlineHumans.includes(draft.rivalTeamUid)&&draft.rivalTeamUid!==model.career.manager.currentTeamUid){
      model.tradeEvaluated=true;
      await setNotice('Esta franquicia pertenece a un mánager humano; envía la propuesta directamente para que él responda (la IA no responde por humanos).','good');
      return;
    }
    model.tradeEvaluated=true;
    model.message=null;
    await render();
    document.getElementById('trade-response')?.focus();
    return;
  }
  if(action==='fm-select-date'&&model.career){
    calendarRoundDate=id;
    fmSelectedMonth=id.slice(0,7);
    const currentDate=resolveCurrentCareerDate(model.career);
    if(id>currentDate)fmTargetSimDate=id;
    model.calendarSeason='';
    model.screen='calendar';
    model.message=null;
    await render();
    document.getElementById('fm-sim-until-date')?.focus();
    return;
  }
  if(action==='fm-sim-until-quick'&&model.career){
    const current=model.career;
    if(!model.store||model.careerSaving||model.revisionConflict||liveGame)return;
    if(isOnlineCareerActive()){
      await setNotice('En Liga Online no se puede adelantar el calendario individualmente; usa el botón Continuar para avanzar junto a los demás mánagers.','warn');
      return;
    }
    const currentDate=resolveCurrentCareerDate(current);
    let targetDate=id;
    if(id==='plus-7')targetDate=addCalendarDays(currentDate,7);
    else if(id==='plus-15')targetDate=addCalendarDays(currentDate,15);
    else if(id==='regular-end'){
      const cal=current.universe?.rosterCalendar??[];
      targetDate=cal.length?addCalendarDays(cal[cal.length-1].date,1):addCalendarDays(currentDate,14);
    }
    else if(id==='month-end'){
      const ym=fmSelectedMonth||currentDate.slice(0,7);
      const [y,m]=ym.split('-').map(Number);
      let lastDay=new Date(Date.UTC(y,m,0)).getUTCDate();
      targetDate=`${ym}-${String(lastDay).padStart(2,'0')}`;
      if(targetDate<=currentDate){
        const nextMonth=new Date(Date.UTC(y,m+1,0));
        targetDate=nextMonth.toISOString().slice(0,10);
      }
    }
    const stopOnInjury=Boolean(document.getElementById('fm-stop-injury')?.checked);
    const stopOnMlbShutdown=Boolean(document.getElementById('fm-stop-mlb')?.checked);
    const stopOnTradeOffer=Boolean(document.getElementById('fm-stop-trade')?.checked);
    fmTargetSimDate=targetDate;
    model.careerSaving=true;
    model.message=null;
    let res;
    try{
      await render();
      await paint();
      res=await simulateFmUntilDateAsync(current,targetDate,model.rosterReviewByUid,{
        autoDeliverMondayRosters:true,
        stopOnInjury,
        stopOnMlbShutdown,
        stopOnTradeOffer,
        onProgress:async({cursor,simulatedRounds})=>{
          const el=document.getElementById('fm-sim-until-progress');
          if(el)el.textContent=`Simulando hasta ${targetDate}… (${cursor} · ${simulatedRounds} jornadas)`;
          await paint();
        }
      });
      if(res.career!==current){
        model.career=await model.store.save(res.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
        model.rosterDirty=false;
      }
      calendarRoundDate='';
      fmSelectedMonth=resolveCurrentCareerDate(model.career).slice(0,7);
      if(!res.blocked)fmTargetSimDate='';
    }catch(error){
      model.careerSaving=false;
      await setNotice(error.message,'error');
      return;
    }finally{model.careerSaving=false;}
    model.message={message:res.message,type:res.blocked?'warn':'good'};
    await render();
    return;
  }
  if(['fm-continue','fm-skip-to-event','fm-sim-today','fm-step-gate'].includes(action)){
    const current=model.career;
    if(!current||!model.store||model.revisionConflict||liveGame)return;
    if(current?.universe?.onlineLeague?.enabled&&onlineRoomSession){
      const amReady=(onlineRoomSession.continueGate?.readyUserIds??[]).includes(onlineIdentity?.user?.id);
      await onlineRoomSession.dispatch('career_continue_ready',{ready:!amReady});
      return;
    }
    if(action==='fm-sim-today'){
      const bar=buildFmBarState(current);
      if(bar?.onTargetDate&&bar.target?.involvesUser&&bar.target?.ownGame&&!bar.mondayGate?.blocked){
        const selection=bar.target.kind==='regular-round'
          ?{fixture:careerFixture(current,bar.target.targetDate),stage:'calendar-round'}
          :livePhase(current,careerDashboard(current,model.rosterReviewByUid).phase);
        if(selection?.fixture){
          matchdayReturnScreen=model.screen==='matchday-preview'?matchdayReturnScreen:model.screen;
          matchdaySelectedPos='';
          matchdayPreview=buildMatchdayPreview(current,{...selection,reviewByUid:model.rosterReviewByUid,preferredMode:'sim'});
          calendarRoundDate=selection.fixture.date;
          fmSelectedMonth=selection.fixture.date.slice(0,7);
          model.calendarSeason='';
          model.screen='matchday-preview';
          model.message=null;
          mobileNavigationOpen=false;
          await render();
          document.getElementById('matchday-preview-title')?.focus();
          return;
        }
      }
    }
    model.careerSaving=true;
    model.message=null;
    let step;
    try{
      await render();
      if(action==='fm-sim-today')await paint();
      step=action==='fm-continue'?advanceFmDay(current,{skipToEvent:false})
        :action==='fm-skip-to-event'?advanceFmDay(current,{skipToEvent:true})
        :action==='fm-sim-today'?simulateFmToday(current,model.rosterReviewByUid)
        :stepFmGate(current,model.rosterReviewByUid);
      if(step.blocked){
        model.careerSaving=false;
        await setNotice(step.message,'warn');
        return;
      }
      if(step.career!==current){
        model.career=await model.store.save(step.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
        model.rosterDirty=false;
      }
      calendarRoundDate='';
      fmSelectedMonth=resolveCurrentCareerDate(model.career).slice(0,7);
      if(step.navigateTo){
        model.calendarSeason='';
        model.screen=step.navigateTo;
      }
    }finally{model.careerSaving=false;}
    model.message={message:step.message,type:'good'};
    await render();
    (step.focusId?document.getElementById(step.focusId):document.querySelector('.fm-continue-btn'))?.focus();
    return;
  }
  if(['fm-offseason-jump-march15','fm-march-15-cutoff','fm-offseason-jump-draft','fm-open-rookie-draft','fm-open-job-offers'].includes(action)){
    const current=model.career;
    if(!current||!model.store||model.revisionConflict||liveGame)return;
    if(action==='fm-open-job-offers'){
      model.screen='management';clubSections.management='contratos';
      await render();return;
    }
    if(action==='fm-open-rookie-draft'){
      let next=startCareerRookieDraft(current);
      if(next!==current){
        model.career=await model.store.save(next,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
      }
      model.screen='draft';await render();return;
    }
    model.careerSaving=true;model.message=null;
    let res;
    try{
      await render();
      if(action==='fm-offseason-jump-march15')res=jumpOffseasonToMarch15(current);
      else if(action==='fm-march-15-cutoff'){
        const cut=processMarch15ContractCutoff(current);
        res={career:cut.career,message:`Corte del 15 de marzo ejecutado: ${cut.releasedUids.length} jugadores pasaron a Agencia Libre.`};
      }else res=jumpOffseasonToRookieDraft(current);
      if(res.career!==current){
        model.career=await model.store.save(res.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
        model.rosterDirty=false;
      }
      fmSelectedMonth=resolveCurrentCareerDate(model.career).slice(0,7);
      if(res.navigateTo)model.screen=res.navigateTo;
    }finally{model.careerSaving=false;}
    model.message={message:res.message,type:'good'};
    await render();return;
  }
  if(['career-draft-start','career-draft-pick','career-draft-sim-one','career-draft-sim-to-user','career-draft-sim-round','career-draft-delegate'].includes(action)){
    const current=model.career;
    if(model.screen!=='draft'||!current||!model.store||model.revisionConflict)return;
    model.careerSaving=true;model.message=null;
    try{
      await render();await paint();
      const next=action==='career-draft-start'?startCareerRookieDraft(current)
        :action==='career-draft-pick'?makeCareerRookiePick(current,id)
        :action==='career-draft-sim-one'?simulateCareerRookieOnePick(current)
        :action==='career-draft-sim-to-user'?simulateCareerRookieUntilUserTurn(current)
        :action==='career-draft-sim-round'?simulateCareerRookieRound(current)
        :delegateCareerRookieDraft(current);
      model.career=await model.store.save(next,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
      model.rosterDirty=false;
    }finally{model.careerSaving=false;}
    model.message={message:action==='career-draft-start'?'Camada dominicana generada para el Draft de Novatos.'
      :action==='career-draft-delegate'?'Draft de Novatos completado y contratos de 6–7 años registrados.'
      :action==='career-draft-sim-round'?'Ronda del Draft de Novatos simulada y guardada.'
      :'Selección del Draft de Novatos guardada.',type:'good'};
    await render();return;
  }
  if(action==='clubhouse-meeting-open'&&model.career){
    clubhouseMeetingOpen=true;
    lastTeamMeetingResult=null;
    await render();
    document.getElementById('team-meeting-modal-title')?.focus();
    return;
  }
  if(action==='clubhouse-meeting-close'){
    clubhouseMeetingOpen=false;
    lastTeamMeetingResult=null;
    await render();
    return;
  }
  if(action==='player-talk-toggle'&&model.screen==='players'&&model.playerUid){
    individualTalkOpen=!individualTalkOpen;
    await render();
    return;
  }
  if(action==='postgame-press-open'&&model.career){
    if(readPostGamePressState(model.career).pending){
      postGamePressModalOpen=true;
      lastPostGamePressResult=null;
      await render();
      document.getElementById('postgame-press-title')?.focus();
    }
    return;
  }
  if(action==='tour-start'&&model.career){
    tourOpen=true;
    tourStep=0;
    model.screen=TOUR_STEPS[0].screen;
    mobileNavigationOpen=false;
    await render();
    return;
  }
  if(action==='tour-next'){
    tourStep=Math.min(TOUR_STEPS.length-1,tourStep+1);
    model.screen=TOUR_STEPS[tourStep].screen;
    mobileNavigationOpen=false;
    await render();
    return;
  }
  if(action==='tour-prev'){
    tourStep=Math.max(0,tourStep-1);
    model.screen=TOUR_STEPS[tourStep].screen;
    mobileNavigationOpen=false;
    await render();
    return;
  }
  if(action==='tour-close'){
    tourOpen=false;
    markTourSeen();
    await render();
    return;
  }
  if(action==='postgame-press-next'){
    lastPostGamePressResult=null;
    postGamePressModalOpen=Boolean(readPostGamePressState(model.career).pending);
    await render();
    document.getElementById('postgame-press-title')?.focus();
    return;
  }
  if(action==='postgame-press-minimize'||action==='postgame-press-close'){
    postGamePressModalOpen=false;
    lastPostGamePressResult=null;
    await render();
    return;
  }
  if(action==='postgame-press-skip'&&model.career&&model.store&&!model.revisionConflict){
    const current=model.career;
    const skipped=skipPostGamePress(current);
    postGamePressModalOpen=false;
    lastPostGamePressResult=null;
    if(skipped!==current){
      model.careerSaving=true;
      try{
        model.career=await model.store.save(skipped,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
      }finally{model.careerSaving=false;}
    }
    await render();
    return;
  }
  if(action==='postgame-press-answer'&&model.career&&model.store&&!model.revisionConflict){
    const current=model.career;
    try{
      const res=resolvePostGamePressConference(current,id);
      model.careerSaving=true;
      try{
        model.career=await model.store.save(res.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
        model.rosterDirty=false;
      }finally{model.careerSaving=false;}
      lastPostGamePressResult=res;
      postGamePressModalOpen=true;
      model.message={message:`Declaraciones publicadas en prensa y Twt LIDOM: «${res.option.headline}»`,type:'good'};
      await render();
    }catch(error){await setNotice(error.message,'error');}
    return;
  }
  if(action==='press-topic'&&model.screen==='press-room'){
    pressRoomTopic=id;
    model.message=null;
    await render();
    document.querySelector(`[data-act="press-topic"][data-id="${id}"]`)?.focus();
    return;
  }
  if(action==='inbox-filter'&&model.screen==='inbox'){
    inboxFilter=id||'all';
    await render();
    document.querySelector(`[data-act="inbox-filter"][data-id="${inboxFilter}"]`)?.focus();
    return;
  }
  if(action==='inbox-select'&&model.screen==='inbox'&&model.career){
    inboxSelectedId=id;
    const updated=markInboxRead(model.career,id);
    if(updated!==model.career&&model.store&&!model.revisionConflict){
      model.careerSaving=true;
      try{
        model.career=await model.store.save(updated,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision,inboxOnly:true});
      }finally{model.careerSaving=false;}
    }else if(updated!==model.career){
      model.career=updated;
    }
    await render();
    document.querySelector(`[data-act="inbox-select"][data-id="${id}"]`)?.focus();
    return;
  }
  if(action==='inbox-mark-all-read'&&model.screen==='inbox'&&model.career&&model.store&&!model.revisionConflict){
    const current=model.career;
    const updated=markAllInboxRead(current);
    if(updated===current)return;
    model.careerSaving=true;
    try{
      await render();
      model.career=await model.store.save(updated,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision,inboxOnly:true});
    }finally{model.careerSaving=false;}
    setNotice('Todos los mensajes marcados como leídos.');
    return;
  }
  if(['inbox-trade-accept','inbox-trade-reject','inbox-trade-counter'].includes(action)&&model.screen==='inbox'&&model.career&&model.store&&!model.revisionConflict){
    const current=model.career;
    const decision=action==='inbox-trade-accept'?'accept':action==='inbox-trade-reject'?'reject':'counter';
    const outcome=respondToTradeOffer(current,id,decision);
    if(decision==='counter'){
      model.career=outcome.career;
      model.marketFilters={};
      model.tradeTargetUid=outcome.targetUid;
      model.tradeEvaluated=false;
      model.rosterDirty=true;
      model.screen='market';
      await setNotice('Contraoferta preparada en el Mercado con los jugadores preseleccionados.');
      document.getElementById('trade-draft-title')?.focus();
      return;
    }
    model.careerSaving=true;
    try{
      await render();
      model.career=await model.store.save(outcome.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
      model.rosterDirty=false;
    }finally{model.careerSaving=false;}
    setNotice(decision==='accept'?'Intercambio aceptado y ejecutado oficialmente.':'Oferta de cambio rechazada.');
    return;
  }
  if(action==='inbox-meeting-reply'&&model.screen==='inbox'&&model.career&&model.store&&!model.revisionConflict){
    const current=model.career;
    const [msgId,optionId]=String(id??'').split(':');
    const outcome=respondToPlayerMeeting(current,msgId,optionId);
    model.careerSaving=true;
    try{
      await render();
      model.career=await model.store.save(outcome.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
      model.rosterDirty=false;
    }finally{model.careerSaving=false;}
    setNotice(`${outcome.reply} (Moral actual: ${outcome.morale}/100)`);
    return;
  }
  if(action==='coach-apply-instruction'&&model.screen==='inbox'&&model.career&&model.store&&!model.revisionConflict){
    const current=model.career;
    const [msgId,date,batterUid,instructionType]=String(id??'').split(':');
    const outcome=applyCoachInstruction(current,{msgId,date,batterUid,instructionType});
    if(!outcome.applied)return;
    model.careerSaving=true;
    try{
      await render();
      model.career=await model.store.save(outcome.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
      model.rosterDirty=false;
    }finally{model.careerSaving=false;}
    setNotice(`Instrucción aplicada ante ${outcome.instruction.batterName}: ${outcome.instruction.label}.`);
    return;
  }
  if(action==='inbox-open-contracts'&&model.career){
    model.screen='management';
    clubSections.management='contratos';
    model.contractFilter='expiring';
    model.playerUid=null;model.contractOffer=null;model.contractIncentiveDraft=null;model.message=null;
    await render();
    document.getElementById('management-contracts-title')?.focus();
    return;
  }
  if(action==='inbox-open-contract'&&model.career){
    model.screen='management';
    clubSections.management='contratos';
    const team=model.career.teams[model.career.manager.currentTeamUid];
    const lastClauses=team?.rosterContracts?.[id]?.at(-1)?.incentives?.clauses;
    model.playerUid=id;model.contractOffer=null;model.contractIncentiveDraft=Array.isArray(lastClauses)?lastClauses.map(c=>({...c})):[];model.message=null;
    await render();
    document.getElementById('contract-player-title')?.focus();
    return;
  }
  if(action==='coach-open-lineup'&&model.career){
    if(id&&rosterPlanningCalendar(model.career).some(d=>d.date===id)){
      model.rosterDate=id;
    }
    model.screen='lineups';
    model.message=null;
    await render();
    document.getElementById('lineups-title')?.focus();
    return;
  }
  if((action==='board-accept-offer'||action==='board-end-career')&&model.career&&model.store&&!model.revisionConflict){
    const current=model.career;
    const updated=action==='board-accept-offer'?acceptJobOffer(current,id):endFiredCareer(current);
    model.careerSaving=true;
    try{
      await render();
      model.career=await model.store.save(updated,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision,inboxOnly:true});
      model.rosterDirty=false;
    }finally{model.careerSaving=false;}
    setNotice(action==='board-accept-offer'
      ?`Nuevo nombramiento confirmado en ${model.career.teams[id]?.name}.`
      :'Carrera finalizada tras la decisión de la directiva.');
    return;
  }
  if(action==='press-open-trade'&&model.screen==='press'&&model.career){
    const club=model.career.teams[model.career.manager.currentTeamUid];
    if(!rivalTeamForPlayer(model.career,club,id))return;
    if(isImportPlayer(model.career.players[id])){await setNotice(IMPORT_TRADE_FORBIDDEN_MESSAGE,'error');return;}
    model.marketFilters={};
    model.tradeTargetUid=id;
    model.tradeEvaluated=false;
    model.message=null;
    model.screen='market';
    await render();
    document.getElementById('trade-draft-title')?.focus();
    return;
  }
  if(action==='press-ai-trade'&&model.screen==='press'&&model.career&&model.store&&!model.revisionConflict){
    const current=model.career;
    const step=runAiTradeStep(current,{force:true});
    if(!step.executed.length){
      setNotice('Las gerencias rivales conversaron sin cerrar un traspaso en este corte.','warn');
      return;
    }
    model.careerSaving=true;
    try{
      await render();
      model.career=await model.store.save(step.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
      model.rosterDirty=false;
    }finally{model.careerSaving=false;}
    clubSections.press='transacciones';
    await setNotice('¡Cambio oficial en LIDOM (IA)! '+step.executed[0].headline);
    document.getElementById('app-notice')?.focus();
    return;
  }
  if(action==='open-management-sponsors'){
    clubSections.management='patrocinadores';
    franchiseUid=null;
    stadiumId=null;
    model.screen='management';
    model.message=null;
    await render();
    return;
  }
  if(action==='trade-open'||action==='trade-return'||action==='trade-remove'){
    if(!model.career||model.screen!=='market')return;
    const club=model.career.teams[model.career.manager.currentTeamUid];
    const rival=action==='trade-open'?rivalTeamForPlayer(model.career,club,id):null;
    if(action==='trade-open'&&!rival)return;
    if(action==='trade-open'&&isImportPlayer(model.career.players[id])){await setNotice(IMPORT_TRADE_FORBIDDEN_MESSAGE,'error');return;}
    if(action==='trade-open'&&rival){
      model.tradeCenterTab='proposal';
      model.tradeDesk={
        ...model.tradeDesk,
        rivalTeamUid:rival.teamUid,
        offeredPlayerUids:[],
        offeredPickIds:[],
        requestedPlayerUids:[id],
        requestedPickIds:[],
        counterForId:''
      };
    }
    model.tradeTargetUid=action==='trade-open'?id:null;
    model.tradeEvaluated=false;
    model.message=null;
    if(action==='trade-remove'){
      const updated=editTradeDraft(model.career,null);
      model.rosterDirty ||= updated!==model.career;
      model.career=updated;
      setNotice('Borrador quitado. Pulsa Guardar mercado para conservar el cambio.');
      return;
    }
    await render();
    (document.getElementById('trade-draft-title')??document.getElementById('market-query'))?.focus();
    return;
  }
  if(action==='neg-tab'){
    model.tradeCenterTab=id||'proposal';
    await render();
    return;
  }
  if(action==='neg-open-inbox'){
    model.screen='market';
    model.tradeCenterTab='active';
    await render();
    document.getElementById('fm-trade-center-title')?.focus();
    return;
  }
  if(action==='neg-toggle-own-player'||action==='neg-toggle-rival-player'||action==='neg-toggle-own-pick'||action==='neg-toggle-rival-pick'){
    if(!model.career)return;
    const desk=model.tradeDesk;
    const key=action==='neg-toggle-own-player'?'offeredPlayerUids':action==='neg-toggle-rival-player'?'requestedPlayerUids':action==='neg-toggle-own-pick'?'offeredPickIds':'requestedPickIds';
    const cur=desk[key]??[];
    desk[key]=cur.includes(id)?cur.filter(x=>x!==id):[...cur,id];
    await render();
    return;
  }
  if(action==='neg-clear'){
    model.tradeDesk={...model.tradeDesk,offeredPlayerUids:[],offeredPickIds:[],requestedPlayerUids:[],requestedPickIds:[],counterForId:''};
    await render();
    return;
  }
  if(action==='neg-toggle-untouchable'){
    if(!model.career||!model.store||model.careerSaving)return;
    const nextCareer=toggleUntouchablePlayer(model.career,id);
    model.careerSaving=true;
    try{
      model.career=await model.store.save(nextCareer,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision});
      await setNotice('Lista de jugadores intocables actualizada.');
    }finally{model.careerSaving=false;}
    return;
  }
  if(action==='neg-probe'){
    if(!model.career)return;
    const ownUid=model.career.manager.currentTeamUid;
    const rivalUid=model.tradeDesk.rivalTeamUid||Object.keys(model.career.teams).find(u=>u!==ownUid);
    const suggestion=probeRivalInterest(model.career,{
      rivalTeamUid:rivalUid,
      requestedPlayerUids:model.tradeDesk.requestedPlayerUids,
      requestedPickIds:model.tradeDesk.requestedPickIds
    });
    model.tradeDesk={...model.tradeDesk,rivalTeamUid:rivalUid,offeredPlayerUids:suggestion.offeredPlayerUids,offeredPickIds:suggestion.offeredPickIds};
    await setNotice(suggestion.explanation);
    return;
  }
  if(action==='neg-submit'){
    if(!model.career||!model.store||model.careerSaving)return;
    const ownUid=model.career.manager.currentTeamUid;
    const rivalTeamUid=model.tradeDesk.rivalTeamUid||Object.keys(model.career.teams).find(u=>u!==ownUid);
    const currentDate=resolveCurrentCareerDate(model.career);
    const payload={
      rivalTeamUid,
      offeredPlayerUids:model.tradeDesk.offeredPlayerUids,
      offeredPickIds:model.tradeDesk.offeredPickIds,
      requestedPlayerUids:model.tradeDesk.requestedPlayerUids,
      requestedPickIds:model.tradeDesk.requestedPickIds
    };
    const onlineHumans=model.career.universe?.onlineLeague?.humanTeamUids??[];
    if(model.career.universe?.onlineLeague?.enabled&&onlineRoomSession&&onlineHumans.includes(rivalTeamUid)&&rivalTeamUid!==ownUid){
      await onlineRoomSession.dispatch('trade_propose',{
        toTeamUid:rivalTeamUid,
        offeredPlayerUids:payload.offeredPlayerUids,
        requestedPlayerUids:payload.requestedPlayerUids,
        offeredPickIds:payload.offeredPickIds,
        requestedPickIds:payload.requestedPickIds,
        note:'Propuesta enviada desde el Centro de Cambios.'
      });
      model.tradeDesk={...model.tradeDesk,offeredPlayerUids:[],offeredPickIds:[],requestedPlayerUids:[],requestedPickIds:[],counterForId:''};
      await setNotice('Propuesta enviada al mánager humano rival (visible en Sala Online → Trades Humanos y en su Bandeja de Entrada).');
      return;
    }
    const nextCareer=model.tradeDesk.counterForId
      ?counterNegotiation(model.career,model.tradeDesk.counterForId,payload,currentDate)
      :submitTradeOffer(model.career,payload,currentDate).career;
    model.careerSaving=true;
    try{
      model.career=await model.store.save(nextCareer,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision});
      model.tradeDesk={...model.tradeDesk,offeredPlayerUids:[],offeredPickIds:[],requestedPlayerUids:[],requestedPickIds:[],counterForId:''};
      model.tradeCenterTab='active';
      await setNotice('Oferta formal enviada. El GM rival responderá entre 1 y 3 días de calendario.');
    }finally{model.careerSaving=false;}
    return;
  }
  if(action==='neg-confirm'||action==='neg-accept-counter'){
    if(!model.career||!model.store||model.careerSaving)return;
    const currentDate=resolveCurrentCareerDate(model.career);
    const res=confirmNegotiationTrade(model.career,id,currentDate);
    model.careerSaving=true;
    try{
      model.career=await model.store.save(res.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision});
      model.rosterDirty=false;
      await setNotice('¡Cambio completado! '+res.headline);
    }finally{model.careerSaving=false;}
    return;
  }
  if(action==='neg-load-counter'){
    if(!model.career)return;
    const neg=(model.career.universe?.tradeNegotiations??[]).find(n=>n.id===id);
    if(!neg)return;
    const terms=neg.status==='countered'&&neg.counterProposal?neg.counterProposal:neg;
    model.tradeDesk={
      ...model.tradeDesk,
      rivalTeamUid:neg.rivalTeamUid,
      offeredPlayerUids:[...(terms.offeredPlayerUids??[])],
      offeredPickIds:[...(terms.offeredPickIds??[])],
      requestedPlayerUids:[...(terms.requestedPlayerUids??[])],
      requestedPickIds:[...(terms.requestedPickIds??[])],
      counterForId:neg.id
    };
    model.tradeCenterTab='proposal';
    await render();
    return;
  }
  if(action==='neg-withdraw'){
    if(!model.career||!model.store||model.careerSaving)return;
    const nextCareer=withdrawNegotiation(model.career,id);
    model.careerSaving=true;
    try{
      model.career=await model.store.save(nextCareer,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision});
      await setNotice('Negociación retirada.');
    }finally{model.careerSaving=false;}
    return;
  }
  if(action==='market-follow'||action==='market-unfollow'){
    if(!model.career||model.screen!=='market')return;
    const updated=editMarketWatchlist(model.career,id,action==='market-follow');
    model.rosterDirty ||= updated!==model.career;
    model.career=updated;
    model.message=null;
    await render();
    const button=[...document.querySelectorAll('#market-results button')].find(item=>item.dataset.id===id);
    (button??document.getElementById('market-count'))?.focus();
    return;
  }
  if(action==='generate-default-contracts'&&model.screen==='management'&&model.career&&model.store&&!model.revisionConflict){
    const current=model.career;
    const next=withDefaultLeagueContracts(current,{overwriteMissingOnly:true});
    if(next===current){setNotice('Todos los jugadores ya cuentan con contrato base.');return;}
    model.careerSaving=true;
    try{
      await render();
      model.career=await model.store.save(next,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
      model.rosterDirty=false;
    }finally{model.careerSaving=false;}
    await setNotice('Sueldos, años de contrato y presupuestos base aplicados a toda la liga.');
    return;
  }
  if(action==='view-roster-contract'){
    if(!model.career||model.screen!=='management')return;
    clubSections.management='contratos';
    const team=model.career.teams[model.career.manager.currentTeamUid];
    const lastClauses=team?.rosterContracts?.[id]?.at(-1)?.incentives?.clauses;
    model.playerUid=id;model.contractOffer=null;model.contractIncentiveDraft=Array.isArray(lastClauses)?lastClauses.map(c=>({...c})):[];model.message=null;
    await render();
    document.getElementById('contract-player-title')?.focus();
    return;
  }
  if(action==='close-roster-contract'&&model.screen==='management'){
    const uid=model.playerUid;
    model.playerUid=null;model.contractOffer=null;model.contractIncentiveDraft=null;
    await render();
    [...document.querySelectorAll('[data-act="view-roster-contract"]')].find(button=>button.dataset.id===uid)?.focus();
    return;
  }
  if(action==='contract-incentive-add'&&model.screen==='management'&&model.career&&model.playerUid){
    const typeVal=document.getElementById('incentive-clause-type')?.value||'';
    const bonusPesos=Math.round(Number(document.getElementById('incentive-bonus-amount')?.value||0));
    if(!Number.isSafeInteger(bonusPesos)||bonusPesos<=0){
      await setNotice('Indica un monto de bono válido mayor a RD$0.','error');return;
    }
    const [kind,code]=typeVal.split(':');
    let clause=null;
    if(kind==='stat'){
      const target=Math.round(Number(document.getElementById('incentive-stat-target')?.value||0));
      if(!Number.isInteger(target)||target<=0){await setNotice('Indica una meta numérica válida para el incentivo estadístico.','error');return;}
      clause={id:`stat_${code}_${target}`,kind:'stat',stat:code,target,bonusPesos};
    }else if(kind==='award'){
      clause={id:`award_${code}`,kind:'award',award:code,bonusPesos};
    }
    if(!clause)return;
    const prev=Array.isArray(model.contractIncentiveDraft)?model.contractIncentiveDraft:[];
    model.contractIncentiveDraft=[...prev.filter(c=>c.id!==clause.id),clause];
    model.contractOffer=null;model.message=null;
    await render();
    document.getElementById('incentive-clause-type')?.focus();
    return;
  }
  if(action==='contract-incentive-remove'&&model.screen==='management'&&model.career&&model.playerUid){
    const idx=Number(id);
    const prev=Array.isArray(model.contractIncentiveDraft)?model.contractIncentiveDraft:[];
    model.contractIncentiveDraft=prev.filter((_,i)=>i!==idx);
    model.contractOffer=null;model.message=null;
    await render();
    return;
  }
  if(action==='confirm-roster-offer'){
    const offer=model.contractOffer;
    if(model.screen!=='management'||!offer||model.career?.careerUid!==offer.careerUid||model.playerUid!==offer.playerUid)return;
    const assessment=assessRosterOffer(model.career,offer.playerUid,offer.terms);
    const current=assessment.responseTerms,previous=offer.assessment.responseTerms;
    if(current.startYear!==previous.startYear||current.perSeasonPesos!==previous.perSeasonPesos)
      throw Error('Las condiciones cambiaron. Vuelve a evaluar la oferta.');
    model.career=registerRosterContract(model.career,offer.playerUid,current);
    model.contractOffer=null;
    model.contractIncentiveDraft=null;
    model.rosterDirty=true;
    await setNotice('Acuerdo registrado. Pulsa Guardar gerencia para conservarlo.');
    document.getElementById('app-notice')?.focus();
    return;
  }
  if(action==='use-reference-staff'){
    if(!model.career||model.calendarSeason||model.screen!=='training')return;
    const updated=useReferenceTrainingStaff(model.career);
    model.rosterDirty ||= updated!==model.career;
    model.career=updated;
    setNotice('Coaches cargados en el plan.');return;
  }
  if(['new','close','load','restore-backup'].includes(action)&&!confirmDiscardRoster())return;
  if(action.startsWith('lab-')){if(!developmentMode)return;const message=await handleLabAction(model,action,id);setNotice(message);return;}
  if(action==='new'){openCareer(null,'dugout');setNotice('Puedes crear otra carrera sin modificar los guardados existentes.');return;}
  if(action==='close'){clearActiveCareerUid(model.career?.careerUid);openCareer(null,'saves');setNotice('Carrera cerrada. Los guardados permanecen disponibles.');return;}
  if(action==='training-register'||action==='training-reopen'){
    if(!model.career||model.calendarSeason||model.screen!=='training')return;
    const updated=editTrainingDay(model.career,id,{field:'completed',value:action==='training-register'});
    model.rosterDirty ||= updated!==model.career;
    model.career=updated;
    model.message=null;
    await render();
    document.querySelector(`[data-act^="training-"][data-id="${id}"]`)?.focus();return;
  }
  if(action==='mobile-navigation'){
    mobileNavigationOpen=!mobileNavigationOpen;
    await render();
    document.getElementById('mobile-nav-toggle')?.focus();
    return;
  }
  if(action==='nav'){
    if(!Object.hasOwn(screenTitles,id)||(!developmentMode&&developmentScreens.has(id)))return;
    mobileNavigationOpen=false;
    resetScreenContext();
    if(id==='market'&&model.screen!=='market'){
      model.marketFilters={};model.tradeTargetUid=null;model.tradeEvaluated=false;
    model.tradeCenterTab='proposal';
    model.tradeDesk={rivalTeamUid:'',offeredPlayerUids:[],offeredPickIds:[],requestedPlayerUids:[],requestedPickIds:[],counterForId:'',ownFilters:{},rivalFilters:{}};
    }
    if(id==='rosters'||id==='lineups'){
      if(model.calendarSeason){
        model.calendarSeason='';model.trainingWeek='';model.rosterDate='';
      }
      if(model.career){
        const curDate=resolveCurrentCareerDate(model.career);
        if(!model.rosterDate||(curDate&&model.rosterDate<curDate)){
          const teamUid=model.career.manager?.currentTeamUid;
          model.rosterDate=nextPendingRegularRound(model.career)?.date
            ||roundsForTeam(rosterPlanningCalendar(model.career),teamUid).find(r=>!curDate||r.date>=curDate)?.date
            ||roundsForTeam(rosterPlanningCalendar(model.career),teamUid)[0]?.date
            ||'';
        }
      }
    }
    model.screen=id;
    globalThis.scrollTo?.({top:0,behavior:'instant'});
    if(id==='draft'&&!model.draftConfig)await loadDraftConfig();
    if(id==='online'){
      if(onlineRoomSession?.room?.mode==='career'&&onlineRoomSession.myTeamUid&&model.career?.teams?.[onlineRoomSession.myTeamUid]){
        const tUid=onlineRoomSession.myTeamUid;
        await onlineRoomSession.dispatch('career_team_patch',{
          teamData:model.career.teams[tUid],
          teamInbox:model.career.universe?.inboxByTeam?.[tUid]
        }).catch(()=>{});
      }
      await refreshOnlineLobbyLists();
    }
    await render();
    document.getElementById('contenido')?.focus();
    return;
  }
  if(action.startsWith('online-')){
    try{
      const cli=ensureOnlineClientInstance();
      if(action==='online-config-toggle'){onlineUiState.showConfig=!onlineUiState.showConfig;await render();return;}
      if(action==='online-auth-tab'){onlineUiState.authTab=id==='signup'?'signup':'login';await render();return;}
      if(action==='online-google-login'){
        const res=await cli.auth.signInWithGoogle();
        if(res.error)throw res.error;
        if(res.data?.session){
          onlineIdentity=await loadActiveOnlineIdentity(cli);
          await refreshOnlineLobbyLists();
          await setNotice(`Bienvenido al Lobby Online, ${onlineIdentity.profile.display_name}.`);
        }
        return;
      }
      if(action==='online-logout'){
        if(onlineRoomSession){onlineRoomSession.disconnect();onlineRoomSession=null;}
        await cli.auth.signOut();
        onlineIdentity=null;
        await setNotice('Sesión online cerrada.');
        return;
      }
      if(action==='online-refresh-rooms'){
        await refreshOnlineLobbyLists();
        await setNotice('Salas online actualizadas.');
        return;
      }
      if(action==='online-quick-match'&&onlineIdentity){
        const {room,matchedExisting}=await findOrCreateQuickMatch1v1(cli,onlineIdentity.profile,{teamUid:'team_licey'});
        await mountOnlineRoomSession(room);
        await setNotice(matchedExisting?`Emparejado en la sala ${room.room_code}.`:`Sala rápida ${room.room_code} creada. Esperando rival...`);
        return;
      }
      if((action==='online-join-public'||action==='online-spectate-public')&&onlineIdentity){
        const room=await joinOnlineRoomByCode(cli,onlineIdentity.profile,id,{asSpectator:action==='online-spectate-public'});
        await mountOnlineRoomSession(room);
        await setNotice(`Conectado a la sala ${room.room_code}.`);
        return;
      }
      if(action==='online-delete-room'&&onlineIdentity){
        const all=[...(onlineUiState.myCareerRooms??[]),...(onlineUiState.publicRooms??[])];
        const target=all.find(r=>r.room_code===id);
        const isOwner=target?target.host_user_id===onlineIdentity.user.id:true;
        const promptMsg=isOwner
          ?`¿Eliminar permanentemente la partida Online "${target?.name??id}" (${id}) para todos los participantes?`
          :`¿Abandonar permanentemente la Carrera Online "${target?.name??id}" (${id})?`;
        if(!confirm(promptMsg))return;
        const res=await deleteOrLeaveOnlineRoom(cli,onlineIdentity.profile,id);
        if(onlineRoomSession?.room?.room_code===id){
          onlineRoomSession.disconnect();onlineRoomSession=null;
          if(model.career?.universe?.onlineLeague?.enabled){model.career=null;model.rosterDirty=false;}
        }
        await refreshOnlineLobbyLists();
        await setNotice(res.deleted?'Partida Online eliminada permanentemente.':'Has abandonado la Carrera Online.');
        return;
      }
      if(action==='online-leave-room'){
        if(onlineRoomSession){onlineRoomSession.disconnect();onlineRoomSession=null;}
        if(model.career?.universe?.onlineLeague?.enabled){model.career=null;model.rosterDirty=false;}
        await refreshOnlineLobbyLists();
        await render();
        return;
      }
      if(!onlineRoomSession)return;
      if(action==='online-slot-team'){
        await onlineRoomSession.dispatch('slot_update',{teamUid:id});
        if(!onlineRoomSession.isHost){
          await updateOnlineRoomSlot(cli,onlineRoomSession.room.room_code,onlineIdentity.user.id,{teamUid:id}).catch(()=>{});
        }
        return;
      }
      if(action==='online-slot-ready'){
        const me=(onlineRoomSession.room.players??[]).find(p=>p.userId===onlineIdentity?.user?.id);
        await onlineRoomSession.dispatch('slot_update',{ready:!me?.ready});
        return;
      }
      if(action==='online-start-room'){
        await onlineRoomSession.dispatch('start_room',{});
        if(onlineRoomSession.room?.mode==='career'&&onlineRoomSession.onlineCareer&&onlineRoomSession.myTeamUid){
          openCareer(withScopedTeamManager(onlineRoomSession.onlineCareer,onlineRoomSession.myTeamUid),'dugout');
          await setNotice(`¡Carrera Online iniciada! Usa el botón Continuar arriba o vuelve a Sala Online para pujas, trades y prensa.`);
        }
        return;
      }
      if(action==='online-draft-pick'){await onlineRoomSession.dispatch('draft_pick',{playerUid:id});return;}
      if(action==='online-draft-auto'){await onlineRoomSession.dispatch('draft_pick',{auto:true});return;}
      if(action==='online-pace-select'){await onlineRoomSession.dispatch('pace_vote',{paceMode:id});return;}
      if(action==='online-pace-ready'){await onlineRoomSession.dispatch('pace_vote',{ready:true});return;}
      if(action==='online-lineup-up'){await onlineRoomSession.dispatch('pace_lineup',{moveIndex:Number(id),delta:-1});return;}
      if(action==='online-lineup-down'){await onlineRoomSession.dispatch('pace_lineup',{moveIndex:Number(id),delta:1});return;}
      if(action==='online-chat-drawer-toggle'){onlineUiState.chatDrawerOpen=!onlineUiState.chatDrawerOpen;await render();return;}
      if(action==='online-watch-fixture'){onlineRoomSession.watchMatch(id);return;}
      if(action==='online-match-pause'){await onlineRoomSession.dispatch('match_pause',{});return;}
      if(action==='online-match-resume'){await onlineRoomSession.dispatch('match_resume',{});return;}
      if(action==='online-match-pitch'){onlineUiState.matchDraftIntent.pitchType=id;await render();return;}
      if(action==='online-match-target'){onlineUiState.matchDraftIntent.target=id;await render();return;}
      if(action==='online-match-approach'){onlineUiState.matchDraftIntent.approach=id;await render();return;}
      if(action==='online-match-call'){
        onlineUiState.matchDraftIntent.careerCall=onlineUiState.matchDraftIntent.careerCall===id?undefined:id;
        await render();return;
      }
      if(action==='online-match-steal'){
        onlineUiState.matchDraftIntent.stealBase=onlineUiState.matchDraftIntent.stealBase===id?undefined:id;
        await render();return;
      }
      if(action==='online-match-formation'){await onlineRoomSession.dispatch('match_immediate',{type:'defensive-formation',value:id});return;}
      if(action==='online-match-ibb'){await onlineRoomSession.dispatch('match_immediate',{type:'intentional-walk'});return;}
      if(action==='online-match-warmup'){await onlineRoomSession.dispatch('match_immediate',{type:'bullpen-warmup',value:id});return;}
      if(action==='online-match-relief'){await onlineRoomSession.dispatch('match_immediate',{type:'relief',value:id});return;}
      if(action==='online-match-lock'){
        const intent={...onlineUiState.matchDraftIntent};
        onlineUiState.matchDraftIntent={};
        await onlineRoomSession.dispatch('match_intent',{intent});
        return;
      }
      if(action==='online-career-tab'){onlineUiState.careerTab=id||'hub';await render();return;}
      if(action==='online-career-continue'){
        const amReady=(onlineRoomSession.continueGate?.readyUserIds??[]).includes(onlineIdentity?.user?.id);
        await onlineRoomSession.dispatch('career_continue_ready',{ready:!amReady});
        return;
      }
      if(action==='online-career-force'){await onlineRoomSession.dispatch('career_force_continue',{});return;}
      if(action==='online-career-load-local'&&onlineRoomSession.onlineCareer&&onlineRoomSession.myTeamUid){
        const scoped=withScopedTeamManager(onlineRoomSession.onlineCareer,onlineRoomSession.myTeamUid);
        openCareer(scoped,'dugout');
        await setNotice('Estás en las pantallas completas de tu club en la Liga Online. Cualquier cambio de Lineup/Roster se sincroniza automáticamente.');
        return;
      }
      if(action==='online-trade-accept'){await onlineRoomSession.dispatch('trade_respond',{tradeId:id,decision:'accept'});await setNotice('Cambio aceptado.');return;}
      if(action==='online-trade-reject'){await onlineRoomSession.dispatch('trade_respond',{tradeId:id,decision:'reject'});await setNotice('Propuesta de cambio rechazada.','warn');return;}
      if(action==='online-trade-approve'){await onlineRoomSession.dispatch('trade_veto',{tradeId:id,approved:true});await setNotice('Cambio aprobado por el Comisionado.');return;}
      if(action==='online-trade-veto'){await onlineRoomSession.dispatch('trade_veto',{tradeId:id,approved:false});await setNotice('Cambio vetado por el Comisionado.','warn');return;}
    }catch(err){
      await setNotice(err.message||String(err),'warn');
    }
    return;
  }
  if(action==='franchise-edit-sponsors'&&model.screen==='teams'){
    if(!model.career){await setNotice('Abre o crea una carrera para editar y guardar patrocinadores de las franquicias.','warn');return;}
    editingSponsorTeamUid=id;
    await render();
    document.getElementById('franchise-sponsor-editor-title')?.focus();
    return;
  }
  if(action==='franchise-close-sponsors'&&model.screen==='teams'){
    editingSponsorTeamUid='';
    await render();
    return;
  }
  if(action==='franchise-sponsor-remove'&&model.screen==='teams'&&model.career&&model.store&&!model.revisionConflict){
    const [tUid,spId]=String(id||'').split(':');
    if(!tUid||!spId)return;
    const current=model.career;
    const updated=removeTeamSponsor(current,spId,tUid);
    model.career=await model.store.save(updated,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
    await setNotice('Patrocinador eliminado de la franquicia.');
    return;
  }
  if(action==='franchise-sponsor-clear-logo'&&model.screen==='teams'&&model.career&&model.store&&!model.revisionConflict){
    const [tUid,spId]=String(id||'').split(':');
    if(!tUid||!spId)return;
    const current=model.career;
    const res=updateTeamSponsor(current,tUid,spId,{logoDataUrl:null});
    sponsorLogos=setSponsorLogo(spId,null);
    model.career=await model.store.save(res.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
    await setNotice('Logo personalizado del patrocinador retirado.');
    return;
  }
  if(action==='franchise-profile'){
    if(model.screen!=='teams'||!model.catalog.teams.some(team=>team.teamUid===id))return;
    franchiseUid=id;
    await render();
    document.getElementById('franchise-title')?.focus();
    return;
  }
  if(action==='back-franchises'){
    if(model.screen!=='teams')return;
    const previous=franchiseUid;
    franchiseUid='';
    await render();
    const links=[...document.querySelectorAll('[data-act="franchise-profile"]')];
    links.find(link=>link.dataset.id===previous)?.focus();
    return;
  }
  if(action==='franchise-calendar'){
    if(model.screen!=='teams'||!franchiseUid||id!==franchiseUid)return;
    model.screen='calendar';
    model.calendarSeason='';
    model.calendarTeam=id;
    calendarRoundDate='';
    model.message=null;
    await render();
    document.getElementById('calendar-team')?.focus();
    return;
  }
  if(action==='stadium-profile'){
    const origin=model.screen;
    if(!['teams','calendar'].includes(origin)||!stadiumById(id))return;
    const back=origin==='calendar'?'Volver al calendario':franchiseUid?'Volver a la franquicia':'Volver a franquicias';
    stadiumProfile={id,origin,back,linkIndex:stadiumLinks(id).indexOf(trigger)};
    model.screen='stadium';
    await render();
    document.getElementById('stadium-title')?.focus();
    return;
  }
  if(action==='back-stadium'){
    if(model.screen!=='stadium'||!stadiumProfile)return;
    const {id,origin,linkIndex}=stadiumProfile;
    stadiumProfile=null;
    model.screen=origin;
    await render();
    const links=stadiumLinks(id);
    (links[linkIndex]??links[0])?.focus();
    return;
  }
  if(action==='dashboard-link'){
    if(model.screen!=='dugout'||!model.career)return;
    const {phase,preparation}=careerDashboard(model.career,model.rosterReviewByUid);
    if(id!=='calendar'&&(!preparation||!['roster','lineup','starter'].includes(id)))return;
    model.calendarSeason='';
    model.trainingWeek='';
    model.message=null;
    const dest=resolveDashboardShortcut(id,phase);
    if(dest.screen==='calendar'){
      model.screen='calendar';
      if(phase.target==='calendar-round'&&phase.game){
        calendarRoundDate=phase.game.date;
        model.calendarTeam='';
      }
      await render();
      document.getElementById(dest.focusId)?.focus();
    }else{
      model.rosterDate=dest.rosterDate||phase.game.date;
      if(dest.clubSection&&Object.hasOwn(clubSections,dest.screen)){
        clubSections[dest.screen]=dest.clubSection;
      }
      model.screen=dest.screen;
      await render();
      document.getElementById(dest.focusId)?.focus();
    }
    return;
  }
  if(action==='roster-date'){model.rosterDate=id;clubSections.rosters='plantilla';model.screen='rosters';model.message=null;await render();document.getElementById('roster-date')?.focus();return;}
  if(action==='stats-scope'&&model.screen==='stats'&&model.career){
    statsFilters.scope=['teams','awards','hof'].includes(id)?id:'players';
    if(statsFilters.scope!=='players'){statsFilters.team='';statsFilters.query='';}
    await render();
    document.querySelector(`[data-act="stats-scope"][data-id="${statsFilters.scope}"]`)?.focus();
    return;
  }
  if(action==='career-records'||action==='career-season-stats'){
    if(model.screen!=='stats'||!model.career)return;
    showingRecords=action==='career-records';
    await render();
    document.getElementById(showingRecords?'career-records-title':'career-records-open')?.focus();
    return;
  }
  if(action==='championship-stats'){
    const {career}=model;
    if(model.screen!=='stats'||!career||!championshipCache?.history.championships.some(row=>row.season===id))return;
    statsFilters.season=id===career.universe.seasonLabel?'':id;
    statsFilters.phase='final';statsFilters.team='';statsFilters.query='';
    await render();
    document.getElementById('career-stats-phase')?.focus();
    return;
  }
  if(action==='career-game-open'){
    const career=viewedCareer();
    if(model.screen!=='calendar')return;
    const [date,gameId]=id.split('/');
    const fixture=gameId&&careerFixture(career,date,gameId);
    if(!fixture)return;
    const result=careerSeasonResults(career).get(careerMatchId(fixture));
    if(!result&&(model.calendarSeason||careerFixture(career,date)?.gameId!==gameId))return;
    if(!result&&date!==nextPendingRegularRound(career)?.date){
      setNotice('El calendario avanza en orden: juega primero la próxima jornada pendiente.','warn');
      return;
    }
    gamePreview=result?null:prepareCareerGame(career,date,model.rosterReviewByUid);
    gameFromRound=!!trigger?.closest?.('#round-games');
    gameFixture=fixture;gamePostRegular=null;model.screen='career-game';model.message=null;
    await render();
    document.getElementById('career-game-title')?.focus();
    return;
  }
  if(action==='career-game-back'){
    model.screen='calendar';model.message=null;
    await render();
    if(gamePostRegular){
      const title=gameFixture.gameId.startsWith('serie-final-')?'final-series-title':gameFixture.forQualification?'regular-qualification-title'
        :gameFixture.gameId.startsWith('round-robin-desempate-')?'round-robin-qualification-title':'round-robin-title';
      document.getElementById(title)?.focus();
    }
    else{
      const selector=`[data-act="career-game-open"][data-id="${gameFixture.date}/${gameFixture.gameId}"]`;
      const links=document.querySelectorAll(selector);
      const origin=[...links].find(link=>!!link.closest('#round-games')===gameFromRound);
      (origin??links[0]??document.getElementById('calendar-round'))?.focus();
    }
    return;
  }
  if(action==='regular-tiebreak-box'){
    const career=viewedCareer();
    if(model.screen!=='calendar'||!career)return;
    const index=Number(id);
    const result=career.universe.regularClosures?.[career.universe.seasonLabel]?.games[index];
    if(!result)return;
    gameFixture=regularQualification(career).fixtures[index];
    gamePreview=null;gamePostRegular=result;model.screen='career-game';model.message=null;
    await render();
    document.getElementById('career-game-title')?.focus();
    return;
  }
  if(action==='round-robin-box'){
    const career=viewedCareer();
    if(model.screen!=='calendar'||!career)return;
    const [date,gameId]=id.split('/');
    const stage=careerRoundRobin(career),fixture=roundRobinFixture(stage,date,gameId);
    const result=fixture&&stage.results.get(careerMatchId(fixture));
    if(!result)return;
    gameFixture={...fixture,stageLabel:`Round Robin · Jornada ${fixture.round}`};
    gamePreview=null;gamePostRegular=result;model.screen='career-game';model.message=null;
    await render();
    document.getElementById('career-game-title')?.focus();
    return;
  }
  if(action==='round-robin-tiebreak-box'){
    const career=viewedCareer();
    if(model.screen!=='calendar'||!career)return;
    const view=roundRobinQualification(career),index=Number(id);
    if(!view?.games[index])return;
    gameFixture=view.fixtures[index];gamePreview=null;gamePostRegular=view.games[index];
    model.screen='career-game';model.message=null;await render();
    document.getElementById('career-game-title')?.focus();
    return;
  }
  if(action==='final-series-box'){
    const career=viewedCareer();
    if(model.screen!=='calendar'||!career)return;
    const series=careerFinalSeries(career),index=Number(id);
    if(!series?.games[index])return;
    gameFixture=series.fixtures[index];gamePreview=null;gamePostRegular=series.games[index];
    model.screen='career-game';model.message=null;await render();
    document.getElementById('career-game-title')?.focus();
    return;
  }
  if(['final-draft-start','final-draft-sim-one','final-draft-auto','final-draft-sim-round','final-draft-sim-all','final-draft-pick','final-draft-pass'].includes(action)){
    const current=model.career;
    if(model.screen!=='calendar'||!current||!model.store||model.calendarSeason||model.revisionConflict)return;
    model.careerSaving=true;model.message=null;
    try{
      const next=action==='final-draft-start'?startFinalImportDraft(current,model.rosterReviewByUid)
        :action==='final-draft-sim-one'?simulateFinalImportOnePick(current)
        :action==='final-draft-auto'?simulateFinalImportTurns(current)
        :action==='final-draft-sim-round'?simulateFinalImportRound(current)
        :action==='final-draft-sim-all'?simulateFinalImportComplete(current)
        :makeFinalImportPick(current,action==='final-draft-pass'?null:id);
      await render();
      model.career=await model.store.save(next,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
      model.rosterDirty=false;
    }finally{model.careerSaving=false;}
    model.message={message:'Draft de Importados guardado.',type:'good'};
    await render();
    document.getElementById('final-import-draft-title')?.focus();
    return;
  }
  if(['final-series-start','final-series-play','final-series-fill'].includes(action)){
    const current=model.career;
    if(model.screen!=='calendar'||!current||!model.store||model.calendarSeason||model.revisionConflict)return;
    model.careerSaving=true;model.message=null;
    try{
      await render();
      await paint();
      let next=current;
      if(action==='final-series-start'){
        next=startFinalSeries(current);
      }else if(action==='final-series-fill'){
        for(let guard=0;guard<7;guard++){
          const s=careerFinalSeries(next);
          if(!s?.next)break;
          next=playFinalGame(next,s.next.gameId,model.rosterReviewByUid);
          await paint();
        }
      }else{
        next=playFinalGame(current,id,model.rosterReviewByUid);
      }
      next=withCareerClock(next,resolveCurrentCareerDate(next));
      if(action!=='final-series-start'&&careerFinalSeries(next)?.champion){
        const finalSeries=careerFinalSeries(next);
        const finalDate=resolveCurrentCareerDate(next);
        const finalMvpRes=evaluateFinalSeriesMvp(next,finalDate);
        next=appendInboxMessage(finalMvpRes.career,finalMvpRes.inboxMessage);
        const boardRes=evaluateBoardStage(next,'final',finalDate);
        next=appendInboxMessage(boardRes.career,boardRes.inboxMessage);
        next=notifySeasonEndExpiringContracts(next,finalDate).career;
        const runnerUpUid=finalSeries.finalists.find(u=>u!==finalSeries.champion)??'';
        next=generateSocialPostsForEvent(next,{type:'champion',date:finalDate,champion:{teamUid:finalSeries.champion,runnerUpUid,mvp:finalMvpRes.mvp}});
      }
      model.career=await model.store.save(next,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
      model.rosterDirty=false;
      fmSelectedMonth=resolveCurrentCareerDate(model.career).slice(0,7);
    }finally{model.careerSaving=false;}
    const series=careerFinalSeries(model.career);
    const message=series.champion?'Campeón y resultado guardados.':action==='final-series-start'
      ?'Calendario de la Serie Final guardado.':action==='final-series-fill'
        ?'Serie Final simulada y guardada.':'Juego de la Serie Final guardado.';
    model.message={message,type:'good'};
    await render();
    document.getElementById('final-series-title')?.focus();
    return;
  }
  if(['round-robin-start','round-robin-play','round-robin-fill','round-robin-close','round-robin-tiebreak'].includes(action)){
    const current=model.career;
    if(model.screen!=='calendar'||!current||!model.store||model.calendarSeason||model.revisionConflict)return;
    model.careerSaving=true;model.message=null;
    try{
      await render();
      await paint();
      let next;
      if(action==='round-robin-start')next=startRoundRobin(current);
      else if(action==='round-robin-close'){
        next=closeRoundRobin(current);
        const rrDate=resolveCurrentCareerDate(next);
        const rrMvpRes=evaluateRoundRobinMvp(next,rrDate);
        next=appendInboxMessage(rrMvpRes.career,rrMvpRes.inboxMessage);
        const boardRes=evaluateBoardStage(next,'roundRobin',rrDate);
        next=appendInboxMessage(boardRes.career,boardRes.inboxMessage);
      }
      else if(action==='round-robin-tiebreak'){
        next=playRoundRobinTiebreak(current,model.rosterReviewByUid);
        if(roundRobinQualification(next).status==='qualified'){
          const rrDate=resolveCurrentCareerDate(next);
          const boardRes=evaluateBoardStage(next,'roundRobin',rrDate);
          next=appendInboxMessage(boardRes.career,boardRes.inboxMessage);
        }
      }
      else if(action==='round-robin-fill'){
        const stage=careerRoundRobin(current);
        next=current;
        for(const day of stage.schedule.slice(stage.results.size/2)){
          const progress=document.getElementById('round-robin-fill-progress');
          if(progress)progress.textContent=`Simulando jornada ${day.round} de ${stage.schedule.length}…`;
          await paint();next=playRoundRobinDay(next,day.date,model.rosterReviewByUid);
        }
      }else next=playRoundRobinDay(current,id,model.rosterReviewByUid);
      next=withCareerClock(next,resolveCurrentCareerDate(next));
      model.career=await model.store.save(next,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
      model.rosterDirty=false;
    }finally{model.careerSaving=false;}
    const isClosure=action==='round-robin-close'||action==='round-robin-tiebreak';
    const message=action==='round-robin-start'?'Calendario del Round Robin guardado.'
      :action==='round-robin-fill'?'Jornadas restantes del Round Robin guardadas.'
      :isClosure?'Cierre del Round Robin guardado.':'Jornada del Round Robin guardada.';
    model.message={message,type:'good'};
    await render();
    document.getElementById(isClosure||action==='round-robin-fill'?'round-robin-qualification-title':'round-robin-title')?.focus();
    return;
  }
  if(['reentry-start','reentry-sim-one','reentry-auto','reentry-sim-round','reentry-sim-all','reentry-pick'].includes(action)){
    const current=model.career;
    if(model.screen!=='calendar'||!current||!model.store||model.calendarSeason||model.revisionConflict)return;
    model.careerSaving=true;model.message=null;
    try{
      const next=action==='reentry-start'?startReentryDraft(current,model.rosterReviewByUid)
        :action==='reentry-sim-one'?simulateReentryOnePick(current)
        :action==='reentry-auto'?simulateReentryTurns(current)
        :action==='reentry-sim-round'?simulateReentryRound(current)
        :action==='reentry-sim-all'?simulateReentryComplete(current)
        :makeReentryPick(current,id);
      await render();
      model.career=await model.store.save(next,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
      model.rosterDirty=false;
      fmSelectedMonth=resolveCurrentCareerDate(model.career).slice(0,7);
    }finally{model.careerSaving=false;}
    model.message={message:'Avance del Draft de Reingreso guardado.',type:'good'};
    await render();
    document.getElementById('reentry-title')?.focus();
    return;
  }
  if(['regular-fill','regular-close','regular-tiebreak'].includes(action)){
    const current=model.career;
    if(model.screen!=='calendar'||!current||!model.store||model.calendarSeason||model.revisionConflict)return;
    model.careerSaving=true;model.message=null;
    let regularFillBlocked='';
    try{
      await render();
      await paint();
      let next=current;
      if(action==='regular-close'){
        next=closeRegularSeason(current);
        const date=resolveCurrentCareerDate(next);
        const awardsRes=evaluateSeasonAwards(next,date);
        next=appendInboxMessage(awardsRes.career,awardsRes.inboxMessage);
        const boardRes=evaluateBoardStage(next,'regular',date);
        next=appendInboxMessage(boardRes.career,boardRes.inboxMessage);
      }
      else if(action==='regular-tiebreak'){
        next=playRegularTiebreak(current,model.rosterReviewByUid);
        if(regularQualification(next).status==='qualified'){
          const date=resolveCurrentCareerDate(next);
          const boardRes=evaluateBoardStage(next,'regular',date);
          next=appendInboxMessage(boardRes.career,boardRes.inboxMessage);
        }
      }
      else{
        const res=await simulateRegularSeasonChronological(next,model.rosterReviewByUid,{
          onProgress:async({doneRounds,totalRounds,cursor})=>{
            const progress=document.getElementById('regular-fill-progress');
            if(progress)progress.textContent=`Simulando jornada ${doneRounds} de ${totalRounds} (${cursor})…`;
            await paint();
          }
        });
        next=res.career;
        if(res.blocked)regularFillBlocked=res.message;
      }
      if(next===current){
        if(regularFillBlocked)model.message={message:regularFillBlocked,type:'warn'};
        await render();
        return;
      }
      next=withCareerClock(next,resolveCurrentCareerDate(next));
      model.career=await model.store.save(next,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
      model.rosterDirty=false;
      calendarRoundDate='';
      fmSelectedMonth=resolveCurrentCareerDate(model.career).slice(0,7);
    }finally{model.careerSaving=false;}
    const state=regularQualification(model.career);
    model.message=regularFillBlocked
      ?{message:regularFillBlocked,type:'warn'}
      :{message:state.status==='qualified'?'Cierre guardado. Los cuatro clasificados están definidos.'
        :state.status==='tiebreak'?'Desempate pendiente para completar los cupos.'
        :'Resultados guardados. Revisa el cierre de la serie regular.',type:'good'};
    await render();
    document.getElementById('regular-qualification-title')?.focus();
    return;
  }
  if(action==='career-game-play'||action==='career-round-play'){
    const current=model.career;
    const fullRound=action==='career-round-play';
    if(model.screen!==(fullRound?'calendar':'career-game')||!current||!model.store||model.calendarSeason||model.revisionConflict)return;
    if(isOnlineCareerActive()){
      await setNotice('En Liga Online las jornadas se simulan de forma sincronizada al pulsar Continuar.','warn');
      return;
    }
    if(!fullRound&&!gamePreview)return;
    const targetDate=fullRound?id:gameFixture.date;
    const gate=checkMondayRosterGateForPlay(current,targetDate);
    if(gate.blocked){
      model.rosterDate=gate.firstRoundDate;
      clubSections.rosters='plantilla';
      model.screen='rosters';
      await setNotice(gate.message,'warn');
      return;
    }
    const nextPending=nextPendingRegularRound(current);
    if(!nextPending||targetDate!==nextPending.date){
      setNotice(`El calendario avanza en orden: primero corresponde disputar la Jornada ${nextPending?.round??''}.`,'warn');
      return;
    }
    let aiTradeNotice='';
    model.careerSaving=true;
    try{
      await render();
      await paint();
      const completed=completeRegularDayWithResult(current,targetDate,model.rosterReviewByUid);
      if(completed.aiTrades.length)aiTradeNotice=` · Cambio IA: ${completed.aiTrades[0].headline}`;
      model.career=await model.store.save(completed.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
      model.rosterDirty=false;gamePreview=null;
      calendarRoundDate='';
      fmSelectedMonth=resolveCurrentCareerDate(model.career).slice(0,7);
    }finally{model.careerSaving=false;}
    model.message={message:'Jornada completa del día guardada y calendario avanzado al día siguiente.'+aiTradeNotice,type:'good'};
    await render();
    document.getElementById(fullRound?'calendar-round':'career-game-title')?.focus();
    return;
  }
  if(action==='advance-calendar-season'){
    if(!model.career||!model.store||model.calendarSeason)throw Error('Abre el calendario actual de una carrera.');
    if(isManagerUnemployed(model.career)){
      model.screen='management';
      await setNotice('Estás desempleado tras ser destituido. Acepta una oferta de otro club en Gerencia antes de iniciar la nueva temporada.','warn');
      return;
    }
    if(!confirm('Se guardará la planificación actual para consulta. La siguiente temporada empieza sin propuestas por fecha. ¿Continuar?'))return;
    const current=model.career;
    model.careerSaving=true;
    try{
      await render();
      const advanced=advanceCalendarSeason(current,model.catalog.teams);
      const next=withCareerClock(advanced,resolveCurrentCareerDate(advanced));
      model.career=await model.store.save(next,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
      model.rosterDate='';model.trainingPlayerUid='';model.rosterDirty=false;model.revisionConflict=false;
      calendarRoundDate='';fmSelectedMonth='';
    }finally{model.careerSaving=false;}
    setNotice('Temporada '+model.career.universe.seasonLabel+' preparada y guardada.');return;
  }
  if(viewingArchivedRoster()&&['suggest-starter','complete-lineup','complete-lineup-ratings','lineup-up','lineup-down','complete-rosters','copy-roster-proposal','save'].includes(action))return;
  if(action==='suggest-starter'){
    if(!model.career||model.screen!=='rosters')return;
    const suggestion=suggestStartingPitcher(model.career,model.rosterDate);
    if(!suggestion){
      setNotice('Hace falta un abridor o relevista disponible, con suficiente descanso y sin carga alta.','warn');
      return;
    }
    model.career=editStartingPitcher(model.career,model.rosterDate,suggestion.playerUid);
    model.rosterDirty=true;
    setNotice(`${suggestion.name} queda como abridor. Control ${suggestion.control??'pendiente'} · Carga al llegar ${suggestion.arrival} pts.`);
    return;
  }
  if(action==='complete-lineup'||action==='complete-lineup-ratings'){
    updateBattingLineup({type:'fill',useCareerRatings:action==='complete-lineup-ratings'});
    const club=model.career.teams[model.career.manager.currentTeamUid];
    const filled=battingLineupForDate(club,model.rosterDate).filter(slot=>slot.playerUid).length;
    if(filled<9)setNotice('Revisa los puestos sin bateador elegible en el diario.','warn');
    else await render();
    return;
  }
  if(action==='lineup-up'||action==='lineup-down'){
    updateBattingLineup({type:'move',position:id,step:action==='lineup-up'?-1:1});
    await render();document.getElementById('lineup-'+id)?.focus();return;
  }
  if(action==='complete-rosters'){
    const {career,weeklyCount,dailyCount}=completeCareerRosters(model.career,{
      schedule:model.rosterCalendar,date:model.rosterDate,reviewByUid:model.rosterReviewByUid
    });
    const changed=career!==model.career;
    model.rosterDirty ||= changed;
    model.career=career;
    const status=changed?'Propuestas completadas con los jugadores elegibles.':'No hay jugadores elegibles adicionales o ya alcanzaste el límite.';
    setNotice(status+` Semanal ${weeklyCount} · Diario ${dailyCount}.`,changed?'good':'warn');
    return;
  }
  if(action==='save-daily-preset'||action==='apply-daily-preset'){
    if(!model.career||model.screen!=='rosters'||viewingArchivedRoster()||model.careerSaving)return;
    const current=model.career;
    try{
      if(action==='save-daily-preset'){
        const savedCareer=saveDailyRosterPreset(current,selectedDailyPreset,model.rosterDate);
        if(model.store&&!model.revisionConflict&&!model.rosterDirty){
          model.careerSaving=true;
          try{
            model.career=await model.store.save(savedCareer,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
          }finally{model.careerSaving=false;}
        }else{
          model.career=savedCareer;
          model.rosterDirty=true;
        }
        await setNotice('Configuración actual del Roster Diario guardada en el preset.');
      }else{
        const res=applyDailyRosterPreset(current,selectedDailyPreset,model.rosterDate,{reviewByUid:model.rosterReviewByUid});
        if(model.store&&!model.revisionConflict&&!model.rosterDirty){
          model.careerSaving=true;
          try{
            model.career=await model.store.save(res.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
          }finally{model.careerSaving=false;}
        }else{
          model.career=res.career;
          model.rosterDirty=true;
        }
        const spNote=res.starterAdjusted?' · Abridor del día activado automáticamente.':'';
        await setNotice(`Preset aplicado (${res.activeCount} activos${res.skippedCount?`, ${res.skippedCount} omitidos`:''})${spNote}`);
      }
    }catch(error){await setNotice(error.message,'error');}
    return;
  }
  if(action==='copy-roster-proposal'){
    model.career=editDatedRoster(model.career,model.rosterCalendar,model.rosterDate,null);
    model.rosterDirty=true;
    setNotice('Propuesta copiada a la semana y jornada seleccionadas.');return;
  }
  if(action==='remove-injury'){
    if(!model.career||model.screen!=='rosters'||viewingArchivedRoster())return;
    const updated=editInjuryPeriod(model.career,id,model.rosterDate,null);
    model.rosterDirty ||= updated!==model.career;
    model.career=updated;
    setNotice('Baja retirada de la propuesta.');return;
  }
  if(action==='detail'){
    const origin=model.screen;
    if(!['players','rosters','stats','career-game','integrity','market','press','inbox'].includes(origin))return;
    individualTalkOpen=false;
    lastIndividualTalkResult=null;
    const {career}=model;
    if(!career?.players[id]&&!model.catalog.players.some(player=>player.playerUid===id))return;
    let season=career?.universe.seasonLabel,phase='regular';
    if(origin==='stats'){
      season=statsFilters.season||season;
      phase=statsFilters.phase;
    }
    if(origin==='rosters'){
      season=model.calendarSeason||season;
      const round=rosterPlanningCalendar(viewedCareer()).find(item=>item.date===model.rosterDate);
      phase=gameStatPhase(round?.games[0]);
    }
    let boxTableId, matchContext;
    if(origin==='career-game'){
      const result=viewedGameResult(viewedCareer());
      if(!result)return;
      season=result.season;
      phase=gameStatPhase(gameFixture);
      boxTableId=trigger?.closest?.('table')?.id;
      matchContext={date:result.date,away:result.match.teams.away.name,home:result.match.teams.home.name};
    }
    playerProfile={origin,season,phase,boxTableId,matchContext};
    model.playerUid=id;
    model.screen='players';
    model.message=null;
    await render();
    document.getElementById('player-profile-title')?.focus();
    return;
  }
  if(action==='back-players'){
    const uid=model.playerUid;
    const {origin='players',boxTableId}=playerProfile??{};
    model.screen=origin;
    playerProfile=null;
    model.playerUid=null;
    await render();
    const boxTable=boxTableId&&document.getElementById(boxTableId);
    const links=(boxTable||document).querySelectorAll('[data-act="detail"]');
    const link=[...links].find(item=>item.dataset.id===uid);
    if(origin==='integrity')link?.closest('details')?.setAttribute('open','');
    if(link&&boxTable){
      link.classList.add('box-player-return-focus');
      link.addEventListener('blur',()=>link.classList.remove('box-player-return-focus'),{once:true});
    }
    (link??(origin==='career-game'?document.getElementById('career-game-title'):null))?.focus();
    return;
  }

  if(action==='save'||action==='trade-confirm'||action==='agency-confirm'){
    if(!model.career||!model.store)throw Error('No existe carrera abierta o almacenamiento disponible');
    const confirmingTrade=action==='trade-confirm';
    if(confirmingTrade){
      const draft=model.career.teams[model.career.manager.currentTeamUid].tradeDraft;
      if(model.screen!=='market'||!model.tradeEvaluated||!tradeMatchesDraft(draft))return;
      const onlineHumans=model.career.universe?.onlineLeague?.humanTeamUids??[];
      if(isOnlineCareerActive()&&onlineHumans.includes(draft.rivalTeamUid)&&draft.rivalTeamUid!==model.career.manager.currentTeamUid){
        await onlineRoomSession.dispatch('trade_propose',{
          toTeamUid:draft.rivalTeamUid,
          offeredPlayerUids:draft.offeredPlayerUids,
          requestedPlayerUids:draft.requestedPlayerUids,
          offeredPickIds:[],
          requestedPickIds:[],
          note:'Propuesta enviada desde el Mercado.'
        });
        model.tradeEvaluated=false;model.tradeTargetUid=null;
        await setNotice('Propuesta enviada al mánager humano rival (podrá aceptarla o rechazarla desde su Bandeja de Entrada o Sala Online).');
        return;
      }
    }
    const confirmingAgency=action==='agency-confirm';
    let career=model.career;
    if(confirmingTrade)career=executeTrade(career);
    if(confirmingAgency){
      const offer=model.agencyOffer;
      if(model.screen!=='agency'||!offer||offer.careerUid!==career.careerUid||offer.uid!==model.agencyPlayerUid)return;
      if(isOnlineCareerActive()){
        const playerName=career.players?.[offer.uid]?.name??offer.uid;
        await onlineRoomSession.dispatch('market_bid',{
          targetKind:'native_fa',
          playerUid:offer.uid,
          playerName,
          salaryPesos:offer.terms?.perSeasonPesos??350000,
          years:offer.terms?.seasonCount??1,
          role:offer.terms?.role??'titular'
        });
        model.agencyOffer=null;model.agencyPlayerUid=null;
        await setNotice(`Oferta justa por ${playerName} registrada en la puja del día. Se resolverá al avanzar la jornada.`);
        return;
      }
      career=signFreeAgent(career,offer.uid,offer.terms,offer.assessment.responseTerms);
    }
    if(!confirmingTrade&&!confirmingAgency&&model.screen==='rosters'){
      const mondayReq=mondayWeeklyRosterRequirement(career,resolveCurrentCareerDate(career));
      if(mondayReq.blocked&&(career.teams[career.manager.currentTeamUid]?.rosterPlan?.weekly?.[mondayReq.weekKey]?.length??0)>=10){
        try{career=confirmWeeklyRosterDelivery(career,mondayReq.weekKey);}catch{}
      }
    }
    model.careerSaving=true;
    try{
      await render();
      model.career=await model.store.save(career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:career.revision});
      model.rosterDirty=false;model.revisionConflict=false;
    }finally{model.careerSaving=false;}
    if(confirmingTrade){
      model.tradeEvaluated=false;model.tradeTargetUid=null;model.marketFilters={};
      setNotice('Intercambio confirmado y guardado. Los jugadores ya pertenecen a sus nuevas franquicias.');
    }else if(confirmingAgency){
      model.agencyOffer=null;model.agencyPlayerUid=null;model.agencyQuery='';
      setNotice('Fichaje confirmado y guardado. El jugador está en la reserva de tu franquicia.');
    }else{
      await setNotice('Guardado confirmado correctamente. Revisión '+model.career.revision+'.');
      if(model.screen==='management')document.getElementById('app-notice')?.focus();
    }
    return;
  }
  if(action==='load'){
    const loaded=await model.store.load(id);
    if(!loaded)throw Error('Carrera inexistente');
    const state=ensureManagerProfile(applyGlobalSimSettings(syncCatalogImportStatus(loaded,model.catalog)));
    const v=validateState(state,{catalog:model.catalog,decisions:model.decisions});
    if(!v.ok)throw Error('La partida no pasó validación: '+v.errors[0].message);
    model.message=null;
    openCareer(withSeasonCalendar(state,model.catalog.teams),'dugout');
    if(mobileDevice()&&liveGame){
      model.screen='career-live';
      mobileNavigationOpen=false;
      await setNotice('Partido reanudado.');
      focusLiveTitle();
    }else if(model.message)await render();
    else await setNotice('Carrera recuperada y validada.');
    return;
  }
  if(action==='export'){
    const state=await model.store.load(id);if(!state)throw Error('Carrera no encontrada');
    downloadCareer(state,'Quisqueya_V6_Carrera_'+id.slice(0,14)+'.json');
    setNotice('Exportación preparada: conserva el archivo JSON fuera del navegador.');return;
  }
  if(action==='export-draft'){
    if(!model.career||!model.revisionConflict||!model.rosterDirty)return;
    downloadCareer(model.career,'Quisqueya_V6_Borrador_'+model.career.careerUid.slice(0,14)+'.json');
    setNotice('Borrador exportado. Puedes importarlo como una carrera independiente.');return;
  }
  if(action==='backups'){
    if(!model.career)throw Error('Abre una carrera para consultar sus respaldos.');
    model.backupRows=await model.store.backups(model.career.careerUid);
    model.screen='saves';setNotice(model.backupRows.length?'Selecciona una revisión para recuperarla como una carrera independiente.':'No hay respaldos anteriores; se generan al volver a guardar una carrera.','warn');return;
  }
  if(action==='restore-backup'){
    const row=(model.backupRows||[]).find(r=>r.backupUid===id);if(!row)throw Error('Respaldo no encontrado.');
    if(!confirm(`¿Recuperar la revisión ${row.revision} como carrera NUEVA, sin reemplazar las existentes?`))return;
    const state=await model.store.loadBackup(id);if(!state)throw Error('El respaldo ya no está disponible.');
    const cloned=ensureManagerProfile(applyGlobalSimSettings(syncCatalogImportStatus(forkImportedCareer(state,createUid),model.catalog)));
    openCareer(await model.store.save(cloned,{catalog:model.catalog,decisions:model.decisions}),'saves');
    setNotice('Respaldo recuperado como una nueva carrera. Revisa la nueva entrada en la lista.');return;
  }
}catch(e){if(e.code===CAREER_REVISION_CONFLICT&&action!=='delete-career')model.revisionConflict=true;console.error(e);await setNotice(e.message,'error');
  if(model.screen==='management'&&['save','confirm-roster-offer'].includes(action))document.getElementById('app-notice')?.focus();
}}
app.addEventListener('mousedown',e=>{
  if(e.target.closest?.('[data-act="live-cam-preset"],[data-act="live-light-mode"],[data-act="live-3d-replay"]')){
    e.preventDefault();
  }
});
app.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b){void doAction(b.dataset.act,b.dataset.id,b);}});
app.addEventListener('submit',async e=>{
  if(e.target.id?.startsWith('online-')){
    e.preventDefault();
    const fields=new FormData(e.target);
    try{
      if(e.target.id==='online-config-form'){
        const cfg=saveSupabaseConfigOverride({url:fields.get('url'),anonKey:fields.get('anonKey')});
        if(onlineRoomSession){onlineRoomSession.disconnect();onlineRoomSession=null;}
        onlineClient=getOnlineClient();
        onlineIdentity=await loadActiveOnlineIdentity(onlineClient).catch(()=>null);
        onlineUiState.showConfig=false;
        await refreshOnlineLobbyLists();
        await setNotice(cfg.configured?'Conectado a tu proyecto de Supabase Cloud.':'Usando modo local multi-pestaña.');
        return;
      }
      const cli=ensureOnlineClientInstance();
      if(e.target.id==='online-login-form'){
        onlineIdentity=await signInOnlineManager(cli,{email:fields.get('email'),password:fields.get('password')});
        await refreshOnlineLobbyLists();
        await setNotice(`Sesión iniciada como ${onlineIdentity.profile.display_name}.`);
        return;
      }
      if(e.target.id==='online-signup-form'){
        const res=await signUpOnlineManager(cli,{displayName:fields.get('displayName'),email:fields.get('email'),password:fields.get('password')});
        if(res.pendingEmailConfirmation){
          onlineUiState.authTab='login';
          await setNotice('Cuenta creada. Revisa tu correo si activaste confirmación en Supabase, o inicia sesión ahora.');
          return;
        }
        onlineIdentity={user:res.user,session:res.session,profile:res.profile};
        await refreshOnlineLobbyLists();
        await setNotice(`¡Cuenta creada! Bienvenido, ${res.profile.display_name}.`);
        return;
      }
      if(e.target.id==='online-create-room-form'&&onlineIdentity){
        const room=await createOnlineRoom(cli,onlineIdentity.profile,{
          name:fields.get('name'),
          mode:String(fields.get('mode')||'career'),
          teamUid:String(fields.get('teamUid')||'team_licey'),
          rosterMode:String(fields.get('rosterMode')||'official'),
          seriesLength:Number(fields.get('seriesLength')||1),
          continueTimerSec:Number(fields.get('continueTimerSec')??60),
          isPublic:fields.get('isPublic')==='true',
          commissionerVeto:Boolean(fields.get('commissionerVeto'))
        });
        await mountOnlineRoomSession(room);
        await setNotice(`Sala ${room.room_code} creada correctamente.`);
        return;
      }
      if(e.target.id==='online-join-code-form'&&onlineIdentity){
        const room=await joinOnlineRoomByCode(cli,onlineIdentity.profile,fields.get('roomCode'),{
          preferredTeamUid:String(fields.get('teamUid')||''),
          asSpectator:Boolean(fields.get('asSpectator'))
        });
        await mountOnlineRoomSession(room);
        await setNotice(`Te uniste a la sala ${room.room_code}.`);
        return;
      }
      if(!onlineRoomSession)return;
      if(e.target.id==='online-chat-form'){
        await onlineRoomSession.dispatch('chat',{channel:String(fields.get('channel')||'lobby'),text:fields.get('text')});
        e.target.reset();
        return;
      }
      if(e.target.id==='online-bid-form'){
        const [targetKind,playerUid,playerName]=String(fields.get('targetComposite')||'').split('|');
        await onlineRoomSession.dispatch('market_bid',{
          targetKind,playerUid,playerName,
          salaryPesos:Number(fields.get('salaryPesos')||400000),
          years:1,
          role:String(fields.get('role')||'titular')
        });
        await setNotice(`Oferta secreta registrada por ${playerName}. Se resolverá al avanzar la jornada.`);
        return;
      }
      if(e.target.id==='online-trade-form'){
        const offeredPick=String(fields.get('offeredPickId')||'').trim();
        await onlineRoomSession.dispatch('trade_propose',{
          toTeamUid:String(fields.get('toTeamUid')||''),
          offeredPlayerUids:[String(fields.get('offeredPlayerUid')||'')].filter(Boolean),
          requestedPlayerUids:[String(fields.get('requestedPlayerUid')||'')].filter(Boolean),
          offeredPickIds:offeredPick?[offeredPick]:[],
          requestedPickIds:[],
          note:String(fields.get('note')||'')
        });
        await setNotice('Propuesta de cambio enviada al mánager rival.');
        return;
      }
      if(e.target.id==='online-press-form'){
        await onlineRoomSession.dispatch('press_declare',{
          toneId:String(fields.get('toneId')||'fuego'),
          targetTeamUid:String(fields.get('targetTeamUid')||''),
          quote:String(fields.get('quote')||'')
        });
        e.target.reset();
        await setNotice('¡Declaración publicada en los medios de LIDOM!');
        return;
      }
    }catch(err){
      await setNotice(err.message||String(err),'warn');
    }
    return;
  }
  if(e.target.dataset?.actForm==='make-role-promise'){
    e.preventDefault();
    const current=model.career;
    if(!current||!model.store||model.careerSaving||model.revisionConflict)return;
    const fields=new FormData(e.target);
    try{
      const res=makeRolePromise(current,String(fields.get('playerUid')??''),String(fields.get('role')??''),resolveCurrentCareerDate(current));
      model.career=await model.store.save(res.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
      await setNotice(`Promesa de ${res.roleLabel} registrada con ${res.player.name}.`);
    }catch(err){
      await setNotice(err.message,'warn');
    }
    return;
  }
  if(e.target.dataset?.actForm==='retire-jersey-number'){
    e.preventDefault();
    const current=model.career;
    if(!current||!model.store||model.careerSaving||model.revisionConflict)return;
    const fields=new FormData(e.target);
    try{
      const res=retireTeamNumber(current,String(fields.get('playerUid')??''),fields.get('number'));
      model.career=await model.store.save(res.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
      await setNotice(`Dorsal #${res.entry.number} de ${res.entry.name} retirado oficialmente.`);
    }catch(err){
      await setNotice(err.message,'warn');
    }
    return;
  }
  if(e.target.id==='fm-sim-until-form'){
    e.preventDefault();
    const current=model.career;
    if(!current||!model.store||model.careerSaving||model.revisionConflict||liveGame)return;
    if(isOnlineCareerActive()){
      await setNotice('En Liga Online no se puede adelantar el calendario individualmente; usa el botón Continuar para avanzar junto a los demás mánagers.','warn');
      return;
    }
    const fields=new FormData(e.target);
    const targetDate=String(fields.get('targetDate')??'').trim();
    const autoDeliver=fields.get('autoDeliver')==='on';
    const stopOnInjury=fields.get('stopOnInjury')==='on';
    const stopOnMlbShutdown=fields.get('stopOnMlbShutdown')==='on';
    const stopOnTradeOffer=fields.get('stopOnTradeOffer')==='on';
    fmTargetSimDate=targetDate;
    model.careerSaving=true;
    model.message=null;
    let res;
    try{
      await render();
      await paint();
      res=await simulateFmUntilDateAsync(current,targetDate,model.rosterReviewByUid,{
        autoDeliverMondayRosters:autoDeliver,
        stopOnInjury,
        stopOnMlbShutdown,
        stopOnTradeOffer,
        onProgress:async({cursor,simulatedRounds})=>{
          const el=document.getElementById('fm-sim-until-progress');
          if(el)el.textContent=`Simulando hasta ${targetDate}… (${cursor} · ${simulatedRounds} jornadas)`;
          await paint();
        }
      });
      if(res.career!==current){
        model.career=await model.store.save(res.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
        model.rosterDirty=false;
      }
      calendarRoundDate='';
      fmSelectedMonth=resolveCurrentCareerDate(model.career).slice(0,7);
      if(!res.blocked)fmTargetSimDate='';
    }catch(error){
      model.careerSaving=false;
      await setNotice(error.message,'error');
      return;
    }finally{model.careerSaving=false;}
    model.message={message:res.message,type:res.blocked?'warn':'good'};
    await render();
    return;
  }
  if(e.target.id==='clubhouse-team-meeting-form'){
    e.preventDefault();
    if(!model.career||!model.store||model.careerSaving||model.revisionConflict)return;
    try{
      const current=model.career;
      const fields=new FormData(e.target);
      const toneId=String(fields.get('toneId')||'motivador');
      const currentDate=model.rosterDate||resolveCurrentCareerDate(current);
      const res=holdTeamMeeting(current,toneId,{currentDate});
      model.careerSaving=true;
      try{
        await render();
        model.career=await model.store.save(res.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
        model.rosterDirty=false;
      }finally{model.careerSaving=false;}
      lastTeamMeetingResult=res;
      clubhouseMeetingOpen=true;
      await setNotice(res.summaryText);
    }catch(error){await setNotice(error.message,'error');}
    return;
  }
  if(e.target.id==='clubhouse-individual-talk-form'){
    e.preventDefault();
    if(model.screen!=='players'||!model.career||!model.store||model.careerSaving||model.revisionConflict)return;
    try{
      const current=model.career;
      const fields=new FormData(e.target);
      const playerUid=String(fields.get('playerUid')||model.playerUid||'');
      const toneId=String(fields.get('toneId')||'motivador');
      const currentDate=resolveCurrentCareerDate(current);
      const res=holdIndividualTalk(current,playerUid,toneId,{currentDate});
      model.careerSaving=true;
      try{
        await render();
        model.career=await model.store.save(res.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
        model.rosterDirty=false;
      }finally{model.careerSaving=false;}
      lastIndividualTalkResult=res;
      individualTalkOpen=false;
      await setNotice(`Charla con ${res.playerName}: moral ${res.previousMorale} → ${res.nextMorale}.`);
    }catch(error){await setNotice(error.message,'error');}
    return;
  }
  if(e.target.id==='press-conference-form'){
    e.preventDefault();
    if(model.screen!=='press-room'||!model.career||!model.store||model.careerSaving||model.revisionConflict)return;
    try{
      const current=model.career;
      const fields=new FormData(e.target);
      const answers={q1:fields.get('q1'),q2:fields.get('q2'),q3:fields.get('q3')};
      const {career:next,entry}=submitPressConference(current,{
        topic:fields.get('topic')||pressRoomTopic,answers,reviewByUid:model.rosterReviewByUid
      });
      model.careerSaving=true;
      try{
        await render();
        model.career=await model.store.save(next,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
        model.rosterDirty=false;
      }finally{model.careerSaving=false;}
      await setNotice(`Rueda de prensa publicada: «${entry.headline}»`);
      document.getElementById('app-notice')?.focus();
    }catch(error){setNotice(error.message,'error');}
    return;
  }
  if(e.target.id==='reentry-pick-form'){
    e.preventDefault();
    await doAction('reentry-pick',new FormData(e.target).get('player'));
    return;
  }
  if(e.target.id==='free-agent-form'){
    e.preventDefault();
    if(model.screen!=='agency'||!model.career||model.careerSaving||!model.agencyPlayerUid)return;
    try{
      const data=new FormData(e.target);
      const terms={seasonCount:Number(data.get('seasonCount')),perSeasonPesos:Number(data.get('salary'))};
      const assessment=assessFreeAgentOffer(model.career,model.agencyPlayerUid,terms);
      model.agencyOffer={careerUid:model.career.careerUid,uid:model.agencyPlayerUid,terms,assessment};
      model.message=null;await render();document.getElementById('agency-response')?.focus();
    }catch(error){setNotice(error.message,'error');}
    return;
  }
  if(e.target.id==='import-negotiation-form'){
    e.preventDefault();
    if(model.screen!=='agency'||!model.career||model.careerSaving||!model.importPlayerUid)return;
    try{
      const data=new FormData(e.target);
      const terms={
        perSeasonPesos:Number(data.get('perSeasonPesos')),
        promisedRole:String(data.get('promisedRole')||'TITULAR'),
        exitClause:String(data.get('exitClause')||'FULL_SEASON'),
        performanceBonusPesos:Number(data.get('performanceBonusPesos')||0)
      };
      const evaluation=evaluateImportOffer(model.career,model.importPlayerUid,terms);
      model.importOffer={uid:model.importPlayerUid,terms,evaluation};
      model.message=null;await render();document.getElementById('import-offer-response')?.focus();
    }catch(error){setNotice(error.message,'error');}
    return;
  }
  const franchiseEditKey=e.target.dataset?.franchiseSponsorEdit;
  if(franchiseEditKey&&model.screen==='teams'&&model.career&&model.store&&!model.careerSaving&&!model.revisionConflict){
    e.preventDefault();
    const [tUid,spId]=franchiseEditKey.split(':');
    const current=model.career;
    model.careerSaving=true;
    try{
      const data=new FormData(e.target);
      const res=updateTeamSponsor(current,tUid,spId,{
        name:data.get('name'),
        tier:data.get('tier'),
        presetIcon:data.get('presetIcon')
      });
      model.career=await model.store.save(res.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
      model.message={message:`Patrocinador "${res.sponsor.name}" actualizado.`,type:'good'};
    }catch(error){model.message={message:error.message,type:'error'};}
    finally{model.careerSaving=false;}
    await render();
    return;
  }
  if(e.target.id==='franchise-sponsor-add-form'&&model.screen==='teams'&&model.career&&model.store&&!model.careerSaving&&!model.revisionConflict){
    e.preventDefault();
    const tUid=e.target.dataset.teamUid;
    const current=model.career;
    model.careerSaving=true;
    try{
      const data=new FormData(e.target);
      const res=addTeamSponsor(current,{
        teamUid:tUid,
        name:data.get('name'),
        tier:data.get('tier'),
        presetIcon:data.get('presetIcon'),
        annualContributionPesos:2500000
      });
      model.career=await model.store.save(res.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
      model.message={message:`Patrocinador "${res.sponsor.name}" agregado a ${current.teams[tUid]?.name??tUid}.`,type:'good'};
    }catch(error){model.message={message:error.message,type:'error'};}
    finally{model.careerSaving=false;}
    await render();
    return;
  }
  if(e.target.id==='sponsor-add-form'){
    e.preventDefault();
    if(model.screen!=='management'||!model.career||!model.store||model.careerSaving||model.revisionConflict)return;
    const current=model.career;
    model.careerSaving=true;
    try{
      const data=new FormData(e.target);
      const res=addTeamSponsor(current,{
        name:data.get('name'),
        tier:data.get('tier'),
        annualContributionPesos:Number(data.get('amount'))
      });
      model.career=await model.store.save(res.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
      model.message={message:`Patrocinador "${res.sponsor.name}" agregado al club.`,type:'good'};
    }catch(error){model.message={message:error.message,type:'error'};}
    finally{model.careerSaving=false;}
    await render();
    return;
  }
  if(e.target.id==='draft-start-form'){
    e.preventDefault();
    if(model.screen!=='draft'||!model.draftConfig)return;
    try{
      const teamId=new FormData(e.target).get('team');
      const [seed]=crypto.getRandomValues(new Uint32Array(1));
      model.draftSession=startDraft(model.draftConfig,teamId,seed);
      model.draftDirty=true;model.draftFilters={};model.message=null;
      await render();focusDraftTurn();
    }catch(error){setNotice(error.message,'error');}
    return;
  }
  if(e.target.id==='trade-draft-form'){
    e.preventDefault();
    if(!model.career||model.screen!=='market'||model.careerSaving)return;
    try{
      const draft=selectedTradePlayers(e.target);
      const updated=editTradeDraft(model.career,draft);
      model.rosterDirty ||= updated!==model.career;
      model.career=updated;
      model.tradeTargetUid=null;
      model.tradeEvaluated=false;
      model.message=null;
      await render();
      document.getElementById('trade-draft-title')?.focus();
    }catch(error){setNotice(error.message,'error');}
    return;
  }
  if(e.target.id==='payroll-budget-form'){
    e.preventDefault();
    if(!model.career||model.careerSaving||model.screen!=='management')return;
    const fields=new FormData(e.target);
    const selectedYear=fields.get('year'),amount=fields.get('limit');
    const remove=e.submitter?.value==='remove';
    try{
      const limit=amount?Number(amount):NaN;
      const updated=editPayrollBudget(model.career,Number(selectedYear),remove?null:limit);
      model.rosterDirty ||= updated!==model.career;
      model.career=updated;
      model.contractOffer=null;
      model.message={message:remove?'Temporada sin límite de nómina.':'Límite aplicado. Pulsa Guardar gerencia para conservarlo.',type:'good'};
    }catch(error){model.message={message:error.message,type:'error'};}
    await render();
    const form=document.getElementById('payroll-budget-form');
    if(form){
      form.elements.year.value=selectedYear;
      if(model.message?.type==='error'){
        form.elements.limit.value=amount;
        form.elements.limit.setAttribute('aria-describedby','app-notice');
        form.elements.limit.focus();
        return;
      }
    }
    document.getElementById('app-notice')?.focus();
    return;
  }
  if(e.target.id==='roster-contract-form'){
    e.preventDefault();
    if(!model.career||model.careerSaving||model.screen!=='management')return;
    const fields=new FormData(e.target);
    const clauses=Array.isArray(model.contractIncentiveDraft)?[...model.contractIncentiveDraft]:[];
    const incentives=clauses.length?{clauses}:undefined;
    const terms={
      seasonCount:Number(fields.get('seasonCount')),
      perSeasonPesos:Number(fields.get('perSeasonPesos')),
      rolContrato:String(fields.get('rolContrato')||'').trim()||undefined,
      incentives
    };
    try{
      if(e.submitter?.value==='negotiate'){
        const assessment=assessRosterOffer(model.career,model.playerUid,terms);
        model.contractOffer={careerUid:model.career.careerUid,playerUid:model.playerUid,terms,assessment};
        model.message=null;
        await render();
        document.getElementById('roster-offer-response')?.focus();
        return;
      }
      model.career=registerRosterContract(model.career,model.playerUid,terms);
      model.contractOffer=null;
      model.contractIncentiveDraft=null;
      model.rosterDirty=true;
      await setNotice('Acuerdo registrado. Pulsa Guardar gerencia para conservarlo.');
      document.getElementById('app-notice')?.focus();
    }catch(error){
      model.message={message:error.message,type:'error'};
      await render();
      const form=document.getElementById('roster-contract-form');
      if(form){
        form.elements.seasonCount.value=fields.get('seasonCount');
        form.elements.perSeasonPesos.value=fields.get('perSeasonPesos');
        form.elements.perSeasonPesos.setAttribute('aria-describedby','app-notice');
        form.elements.perSeasonPesos.focus();
      }else{
        document.getElementById('app-notice')?.focus();
      }
    }
    return;
  }
  if(e.target.id==='training-staff-form'){
    e.preventDefault();
    if(!model.career||model.careerSaving||model.calendarSeason||model.screen!=='training')return;
    try{
      const fields=new FormData(e.target);
      const nameFor=field=>{
        const choice=fields.get(field+'Choice');
        return choice===null||choice==='custom'?fields.get(field):choice;
      };
      const staff={coachName:nameFor('coachName'),assistantName:nameFor('assistantName'),
        assistantFocus:fields.get('assistantNameChoice')===''?'':fields.get('assistantFocus')};
      const updated=editTrainingStaff(model.career,staff);
      model.rosterDirty ||= updated!==model.career;
      model.career=updated;
      setNotice('Cuerpo técnico aplicado al plan.');
    }catch(error){setNotice(error.message,'error');}
    return;
  }
  const workloadUid=e.target.dataset?.workloadUid;
  if(workloadUid){
    e.preventDefault();
    if(!developmentMode||!model.career||model.careerSaving||viewingArchivedRoster())return;
    try{
      const remove=e.submitter?.value==='remove';
      const pitches=remove?null:Number(new FormData(e.target).get('pitches'));
      const targetDate=model.rosterDate||resolveCurrentCareerDate(model.career);
      const updated=editPitchingWorkload(model.career,targetDate,workloadUid,pitches);
      model.rosterDirty ||= updated!==model.career;
      model.career=updated;
      model.message={message:remove?'Registro retirado.':'Lanzamientos aplicados a la propuesta.',type:'good'};
    }catch(error){model.message={message:error.message,type:'error'};}
    await render();
    document.querySelector(`[data-workload-uid="${workloadUid}"] input`)?.focus();
    return;
  }
  if(e.target.id==='legacy-manager-background-form'){
    e.preventDefault();
    if(!model.career||!model.store||model.careerSaving||model.revisionConflict)return;
    try{
      const f=new FormData(e.target);
      const updated=assignLegacyManagerBackground(model.career,f.get('background'));
      model.careerSaving=true;await render();
      try{
        model.career=await model.store.save(updated,{catalog:model.catalog,decisions:model.decisions});
      }finally{
        model.careerSaving=false;
      }
      setNotice(`Trasfondo "${readManagerProfile(model.career).backgroundTitle}" asignado y activado.`);
    }catch(error){console.error(error);setNotice(error.message,'error');}
    return;
  }
  if(e.target.id!=='new-career-form')return;e.preventDefault();try{
  if(model.careerSaving||!confirmDiscardRoster())return;
  if(!model.store)throw Error('Guardado no disponible');const f=new FormData(e.target);
  const baseCareer=createCareer({managerName:f.get('manager'),teamId:f.get('team'),backgroundId:f.get('background'),catalog:model.catalog,decisions:model.decisions});
  baseCareer.universe.attributeSimulation=OFFICIAL_ATTRIBUTE_MODE;
  const withGlobal=applyGlobalSimSettings(baseCareer);
  const contracted=withDefaultLeagueContracts(withGlobal);
  const career=withCareerClock(contracted,resolveCurrentCareerDate(contracted));
  openCareer(await model.store.save(career,{catalog:model.catalog,decisions:model.decisions}),'dugout');
  if(!hasSeenTour()){tourOpen=true;tourStep=0;}
  setNotice('Carrera creada con sueldos, contratos y calendario listos.');
}catch(error){console.error(error);setNotice(error.message,'error');}});
function updateContractRows(){
  const query=normalizeName(model.query);
  let hasMatches=false;
  for(const row of document.querySelectorAll('[data-contract-player]')){
    const {contractPlayer,contractStatus}=row.dataset;
    row.hidden=!matchesContractFilter(contractPlayer,contractStatus,query,model.contractFilter);
    if(!row.hidden)hasMatches=true;
  }
  document.getElementById('no-contract-players').hidden=hasMatches;
}

app.addEventListener('input',async e=>{
  if(e.target.id==='career-stats-query'&&model.career){
    statsFilters.query=e.target.value;
    document.getElementById('career-stats-results').innerHTML=
      renderCareerStatRows(viewedStats(model.career),model.career.teams,statsFilters,esc,teamLogos,playerPhotos);
    return;
  }
  if(e.target.form?.id==='free-agent-form'&&model.agencyOffer){
    model.agencyOffer=null;
    document.getElementById('agency-response')?.remove();
  }
  if((e.target.id==='agency-search'||e.target.id==='import-search')&&model.screen==='agency'){
    model.agencyQuery=e.target.value;
    if(e.target.id==='agency-search'){
      const el=document.getElementById('agency-results');
      if(el)el.innerHTML=renderFreeAgentRows(model.career,model.agencyQuery,esc,model.careerSaving);
    }else{
      await render();document.getElementById('import-search')?.focus();
    }
    return;
  }
  const careerDraftFilter=e.target.dataset.careerDraftFilter;
  if(careerDraftFilter&&model.screen==='draft'&&model.career){
    model.careerDraftFilters={...model.careerDraftFilters,[careerDraftFilter]:e.target.value};
    await render();
    return;
  }
  const draftFilter=e.target.dataset.draftFilter;
  if(draftFilter&&model.screen==='draft'&&model.draftSession){
    model.draftFilters[draftFilter]=e.target.value;
    document.getElementById('draft-prospects').innerHTML=renderDraftProspects(
      model.draftConfig,model.draftSession,model.draftFilters,esc);
    return;
  }
  const marketFilter=e.target.dataset.marketFilter;
  if(marketFilter&&model.screen==='market'&&model.career){
    model.marketFilters[marketFilter]=marketFilter==='watchOnly'?e.target.checked:e.target.value;
    model.marketFilters.limit=36;
    document.getElementById('market-results').innerHTML=renderMarketResults(model.career,model.marketFilters,esc,model.careerSaving,teamLogos);
    return;
  }
  if(e.target.id==='neg-rival-select'&&model.screen==='market'&&model.career){
    model.tradeDesk={...model.tradeDesk,rivalTeamUid:e.target.value,requestedPlayerUids:[],requestedPickIds:[],counterForId:''};
    await render();
    return;
  }
  const negFilter=e.target.dataset.negFilter;
  if(negFilter&&model.screen==='market'&&model.career){
    const [side,field]=negFilter.split(':');
    const key=side==='own'?'ownFilters':'rivalFilters';
    model.tradeDesk[key]={...(model.tradeDesk[key]??{}),[field]:e.target.value};
    await render();
    document.querySelector(`[data-neg-filter="${negFilter}"]`)?.focus();
    return;
  }
  if(model.contractOffer&&e.target.form?.id==='roster-contract-form'){
    model.contractOffer=null;
    document.getElementById('roster-offer-response')?.remove();
  }
  if(e.target.id==='search-player'){
    model.query=e.target.value;
    playerFilters.limit=36;
    const div=document.getElementById('players-results');
    if(div)div.innerHTML=playersList();
  }
  if(e.target.id==='roster-player-search'){
    rosterQuery=e.target.value;
    const term=normalizeName(rosterQuery);
    let any=false;
    for(const group of document.querySelectorAll('[data-roster-position-group]')){
      let visible=false;
      for(const card of group.querySelectorAll('[data-roster-player]')){
        card.hidden=!card.dataset.rosterPlayer.includes(term);
        visible||=!card.hidden;
      }
      group.hidden=!visible;
      any||=visible;
    }
    document.getElementById('roster-no-results').hidden=any;
  }
  if(e.target.id==='contract-player-search'){
    model.query=e.target.value;
    updateContractRows();
  }
});
app.addEventListener('change',async e=>{
  if(e.target.classList?.contains('manager-bg-radio')){
    const grid=e.target.closest('.manager-bg-grid');
    if(grid){
      for(const card of grid.querySelectorAll('.manager-bg-card')){
        const input=card.querySelector('.manager-bg-radio');
        card.classList.toggle('is-selected',Boolean(input?.checked));
      }
    }
    return;
  }
  if(['players-team','players-position'].includes(e.target.id)&&model.screen==='players'){
    playerFilters[e.target.id==='players-team'?'team':'position']=e.target.value;
    playerFilters.limit=36;
    document.getElementById('players-results').innerHTML=playersList();
    return;
  }
  const logoTeam=e.target.dataset?.teamLogo;
  if(logoTeam&&model.screen==='settings'&&(logoTeam==='lidom_logo'||model.catalog.teams.some(team=>team.teamUid===logoTeam))){
    const file=e.target.files[0];
    if(!file)return;
    try{
      const image=await loadTeamLogo(file);
      teamLogos=setTeamLogo(logoTeam,image);
      await setNotice(logoTeam==='lidom_logo'?'Logo oficial de LIDOM guardado.':'Logo guardado.');
    }catch(error){await setNotice(error.message,'error');}
    return;
  }
  const mediaAvatarId=e.target.dataset?.mediaAvatar;
  if(mediaAvatarId&&model.screen==='settings'){
    const file=e.target.files[0];
    if(!file)return;
    try{
      const image=await loadMediaAvatar(file);
      mediaAvatars=setMediaAvatar(mediaAvatarId,image);
      await setNotice('Avatar de medio guardado.');
    }catch(error){await setNotice(error.message,'error');}
    return;
  }
  const franchiseSponsorUpload=e.target.dataset?.franchiseSponsorUpload;
  if(franchiseSponsorUpload&&model.screen==='teams'&&model.career&&model.store&&!model.revisionConflict){
    const [tUid,spId]=franchiseSponsorUpload.split(':');
    const file=e.target.files[0];
    if(!file||!tUid||!spId)return;
    const current=model.career;
    try{
      const image=await loadSponsorLogo(file);
      const res=updateTeamSponsor(current,tUid,spId,{logoDataUrl:image});
      sponsorLogos=setSponsorLogo(spId,image);
      model.career=await model.store.save(res.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
      await setNotice('Logo de patrocinador guardado en la partida.');
    }catch(error){await setNotice(error.message,'error');}
    return;
  }
  const sponsorId=e.target.dataset?.sponsorLogo;
  if(sponsorId&&model.screen==='management'){
    const file=e.target.files[0];
    if(!file)return;
    try{
      const image=await loadSponsorLogo(file);
      sponsorLogos=setSponsorLogo(sponsorId,image);
      if(model.career&&model.store&&!model.revisionConflict){
        const current=model.career;
        const res=updateTeamSponsor(current,current.manager.currentTeamUid,sponsorId,{logoDataUrl:image});
        model.career=await model.store.save(res.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:current.revision});
      }
      await setNotice('Logo de patrocinador guardado.');
    }catch(error){await setNotice(error.message,'error');}
    return;
  }
  if(e.target.dataset?.reentryFilter&&model.screen==='calendar'){
    reentryFilters={...reentryFilters,[e.target.dataset.reentryFilter]:e.target.value};
    await render();
    return;
  }
  if(e.target.dataset?.finalDraftFilter&&model.screen==='calendar'){
    finalDraftFilters={...finalDraftFilters,[e.target.dataset.finalDraftFilter]:e.target.value};
    await render();
    return;
  }
  if(e.target.id==='import-country-filter'&&model.screen==='agency'){
    model.importCountry=e.target.value;
    await render();document.getElementById('import-country-filter')?.focus();
    return;
  }
  const photoUid=e.target.dataset?.playerPhoto;
  if(photoUid&&model.screen==='players'){
    const file=e.target.files[0];
    if(!file)return;
    try{
      const image=await loadPlayerPhoto(file);
      playerPhotos=setPlayerPhoto(photoUid,image);
      await setNotice('Foto del jugador guardada.');
    }catch(error){await setNotice(error.message,'error');}
    return;
  }
  if(['live-strategy','live-pitch-type'].includes(e.target.id)&&model.screen==='online'&&onlineRoomSession?.currentWatchedMatch){
    onlineUiState.matchDraftIntent[e.target.dataset.strategy]=e.target.value;
    await render();
    return;
  }
  if(['live-strategy','live-pitch-type'].includes(e.target.id)&&liveGame&&model.screen==='career-live'){
    liveGame.choices[e.target.dataset.strategy]=e.target.value;
    try{liveGame.saveChoices?.();}
    catch(error){await setNotice(error.message,'warn');}
    return;
  }
  if(model.screen==='players'&&comparingPlayers&&e.target.id.startsWith('compare-')){
    const {id,value}=e.target;
    const field=id.slice(8);
    if(/^player-[0-3]$/.test(field))comparisonSelection[Number(field.at(-1))]=value;
    else if(Object.hasOwn(comparisonFilters,field))comparisonFilters[field]=value;
    await render();document.getElementById(id)?.focus();
    if(comparisonMode==='stats'&&comparisonFilters.source==='historical')await loadComparisonHistory();
    return;
  }
  if(e.target.id==='incentive-clause-type'&&model.screen==='management'){
    const [kind,code]=String(e.target.value||'').split(':');
    const wrap=document.getElementById('incentive-target-wrap');
    const unitEl=document.getElementById('incentive-target-unit');
    const inputEl=document.getElementById('incentive-stat-target');
    const datalistEl=document.getElementById('incentive-stat-presets');
    if(wrap){
      const isStat=kind==='stat'&&Object.hasOwn(STAT_INCENTIVE_TYPES,code);
      wrap.hidden=!isStat;
      if(isStat&&inputEl){
        const meta=STAT_INCENTIVE_TYPES[code];
        if(unitEl)unitEl.textContent=meta.unit;
        inputEl.value=String(meta.defaultTarget);
        if(datalistEl){
          datalistEl.innerHTML=meta.presets.map(v=>`<option value="${v}">${v}+ ${esc(meta.unit)}</option>`).join('');
        }
      }
    }
    return;
  }
  if(e.target.id==='contract-status-filter'&&model.screen==='management'){
    if(!Object.hasOwn(contractFilters,e.target.value))return;
    model.contractFilter=e.target.value;
    updateContractRows();
    return;
  }
  const statsField=e.target.id?.match(/^career-stats-(season|phase|team|kind|sort)$/)?.[1];
  if(statsField&&model.screen==='stats'){
    const id=e.target.id;
    statsFilters[statsField]=e.target.value;
    if(statsField==='kind')statsFilters.sort='';
    await render();
    document.getElementById(id)?.focus();
    return;
  }
  if(e.target.form?.id==='trade-draft-form'){
    model.tradeEvaluated=false;
    document.getElementById('trade-response')?.remove();
    const selects=[...e.target.form.elements].filter(field=>field.name===e.target.name);
    for(const select of selects){
      const chosen=selects.filter(field=>field!==select).map(field=>field.value);
      for(const option of select.options)option.disabled=option.dataset.importBlocked==='true'||(!!option.value&&chosen.includes(option.value));
    }
    const draft=model.career?.teams[model.career.manager.currentTeamUid]?.tradeDraft;
    const current=tradeMatchesDraft(draft)&&!model.careerSaving;
    const evaluate=document.querySelector('[data-act="trade-evaluate"]');
    const save=document.getElementById('trade-save');
    if(evaluate)evaluate.disabled=!current;
    if(save)save.disabled=!current||!model.rosterDirty||!model.store;
    return;
  }
  if(e.target.dataset?.trainingCoachChoice){
    const {value,dataset,form}=e.target;
    const nameField=form.querySelector(`[data-training-coach-name="${dataset.trainingCoachChoice}"]`);
    nameField.hidden=value!=='custom';
    if(!nameField.hidden)nameField.querySelector('input').focus();
    if(dataset.trainingCoachChoice==='assistantName'&&value==='')form.elements.assistantFocus.value='';
    return;
  }
  if(e.target.id==='profile-season'||e.target.id==='profile-phase'){
    if(model.screen!=='players'||!model.career||!playerProfile)return;
    const {id,value}=e.target;
    if(id==='profile-season'){
      const {seasonLabel,calendarArchive=[]}=model.career.universe;
      if(value!==seasonLabel&&!calendarArchive.some(item=>item.seasonLabel===value))return;
      playerProfile.season=value;
    }else{
      if(!Object.hasOwn(careerStatPhases,value))return;
      playerProfile.phase=value;
    }
    await render();
    document.getElementById(id)?.focus();
    return;
  }
  if(e.target.dataset?.matchdaySlotPos&&model.screen==='matchday-preview'&&matchdayPreview&&model.career){
    const pos=e.target.dataset.matchdaySlotPos;
    const uid=e.target.value;
    if(uid){
      try{
        matchdayPreview=substituteMatchdayBatter(matchdayPreview,pos,uid,model.career);
        matchdaySelectedPos='';
        model.message=null;
      }catch(error){model.message={message:error.message,type:'error'};}
      await render();
    }
    return;
  }
  if(e.target.id==='matchday-starter-select'&&model.screen==='matchday-preview'&&matchdayPreview&&model.career){
    const uid=e.target.value;
    if(uid){
      try{
        matchdayPreview=setMatchdayStarter(matchdayPreview,uid,model.career);
        model.message=null;
      }catch(error){model.message={message:error.message,type:'error'};}
      await render();
      document.getElementById('matchday-starter-select')?.focus();
    }
    return;
  }
  if(e.target.id==='roster-date'){
    model.rosterDate=e.target.value;if(!model.rosterDate)clubSections.rosters='plantilla';
    model.message=null;await render();document.getElementById('roster-date')?.focus();return;
  }
  if(e.target.dataset?.lineupPosition){
    if(!model.career||model.careerSaving||viewingArchivedRoster())return;
    const {id,value,dataset}=e.target;
    try{
      updateBattingLineup({type:'assign',position:dataset.lineupPosition,playerUid:value||null});
    }catch(error){model.message={message:error.message,type:'error'};}
    await render();document.getElementById(id)?.focus();return;
  }
  if(e.target.id==='roster-starter'){
    if(!model.career||model.careerSaving||viewingArchivedRoster())return;
    try{
      const updated=editStartingPitcher(model.career,model.rosterDate,e.target.value||null);
      model.rosterDirty ||= updated!==model.career;
      model.career=updated;
      model.message=null;
    }catch(error){model.message={message:error.message,type:'error'};}
    await render();document.getElementById('roster-starter')?.focus();return;
  }
  if(e.target.dataset?.rotationSlot!==undefined&&model.screen==='pitching'&&model.career&&model.store&&!model.revisionConflict){
    try{
      const slotIdx=Number(e.target.dataset.rotationSlot);
      const updated=setRotationSlot(model.career,slotIdx,e.target.value,model.calendarSeason?model.rosterDate:'');
      model.career=await model.store.save(updated,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision});
      await setNotice(`Abridor SP${slotIdx+1} actualizado.`);
    }catch(error){await setNotice(error.message,'error');}
    return;
  }
  if(e.target.dataset?.bullpenRoleUid&&model.screen==='pitching'&&model.career&&model.store&&!model.revisionConflict){
    try{
      const uid=e.target.dataset.bullpenRoleUid;
      const updated=assignBullpenPitcherRole(model.career,uid,e.target.value,model.calendarSeason?model.rosterDate:'');
      model.career=await model.store.save(updated,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision});
      await setNotice('Rol de relevista actualizado.');
    }catch(error){await setNotice(error.message,'error');}
    return;
  }
  if(e.target.id==='daily-preset-select'&&model.screen==='rosters'){
    selectedDailyPreset=e.target.value||'vs_rhp';
    await render();
    document.getElementById('daily-preset-select')?.focus();
    return;
  }
  if(e.target.dataset?.act==='parallel-focus'&&model.screen==='rosters'&&model.career&&model.store&&!model.revisionConflict&&!viewingArchivedRoster()){
    try{
      const updated=setParallelTrainingFocus(model.career,e.target.dataset.id,e.target.value);
      model.career=await model.store.save(updated,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision});
      await setNotice('Enfoque de desarrollo actualizado en Liga Paralela.');
    }catch(error){await setNotice(error.message,'error');}
    return;
  }
  if(e.target.dataset?.rosterList){
    if(!model.career||model.careerSaving||viewingArchivedRoster())return;
    const {id,checked,dataset}=e.target;
    try{
      const selection={list:dataset.rosterList,playerUid:dataset.playerUid,included:checked};
      const edited=model.rosterDate?editDatedRoster(model.career,model.rosterCalendar,model.rosterDate,selection,{currentDate:resolveCurrentCareerDate(model.career),enforceWeeklyLock:true})
        :editCareerRoster(model.career,selection);
      const teamUid=model.career.manager.currentTeamUid;
      const previousStarters=model.career.teams[teamUid].rosterPlan?.startingPitchers??{};
      const remainingStarters=edited.teams[teamUid].rosterPlan?.startingPitchers??{};
      const removed=Object.keys(previousStarters).length-Object.keys(remainingStarters).length;
      model.rosterDirty ||= edited!==model.career;
      model.career=edited;
      const removedMessage=removed===1?'Se retiró una asignación de abridor'
        :`Se retiraron ${removed} asignaciones de abridor`;
      model.message=removed?{message:`${removedMessage} por el cambio de roster.`,type:'warn'}:null;
    }catch(error){model.message={message:error.message,type:'error'};}
    await render();
    document.getElementById(id)?.focus?.();
    return;
  }
  if(['training-season','training-week','training-player'].includes(e.target.id)){
    if(model.careerSaving)return;
    const {id,value}=e.target;
    if(id==='training-season'){model.calendarSeason=value;model.trainingWeek='';model.rosterDate='';}
    else if(id==='training-week')model.trainingWeek=value;
    else model.trainingPlayerUid=value;
    if((model.calendarSeason&&clubSections.training==='tecnicos')||(!model.trainingPlayerUid&&clubSections.training==='progreso'))
      clubSections.training='agenda';
    model.message=null;
    await render();document.getElementById(id)?.focus();return;
  }
  if(e.target.id==='training-auto-delegation'){
    if(!model.career||model.careerSaving||model.calendarSeason||model.screen!=='training')return;
    try{
      const res=editTrainingDelegation(model.career,e.target.checked,resolveCurrentCareerDate(model.career));
      let next=res.career;
      if(res.inboxMessage)next=appendInboxMessage(next,res.inboxMessage);
      model.rosterDirty ||= next!==model.career;
      model.career=next;
      model.message={message:e.target.checked?'Entrenamientos delegados al Cuerpo Técnico semanalmente.':'Delegación automática desactivada.',type:'good'};
    }catch(error){model.message={message:error.message,type:'error'};}
    await render();document.getElementById('training-auto-delegation')?.focus();return;
  }
  if(e.target.id==='training-focus'||e.target.id==='training-injury-simulation'){
    if(!model.career||model.careerSaving||model.calendarSeason||model.screen!=='training')return;
    const {id,value,checked}=e.target;
    try{
      const updated=id==='training-focus'?editTrainingFocus(model.career,value):editTrainingInjurySimulation(model.career,checked);
      model.rosterDirty ||= updated!==model.career;
      model.career=updated;
      model.message=null;
    }catch(error){model.message={message:error.message,type:'error'};}
    await render();document.getElementById(id)?.focus();return;
  }
  if(e.target.dataset?.trainingDate){
    if(!model.career||model.careerSaving||model.calendarSeason||model.screen!=='training')return;
    const {id,value,dataset}=e.target;
    try{
      const updated=editTrainingDay(model.career,dataset.trainingDate,{field:dataset.trainingField,value});
      model.rosterDirty ||= updated!==model.career;
      model.career=updated;
      model.message=null;
    }catch(error){model.message={message:error.message,type:'error'};}
    await render();document.getElementById(id)?.focus();return;
  }
  if(e.target.id==='fm-calendar-month'&&model.screen==='calendar'){
    fmSelectedMonth=e.target.value;
    await render();
    document.getElementById('fm-calendar-month')?.focus();
    return;
  }
  if(e.target.id==='calendar-season'){
    if(model.careerSaving)return;
    model.calendarSeason=e.target.value;model.rosterDate='';model.message=null;
    await render();document.getElementById('calendar-season')?.focus();return;
  }
  if(e.target.id==='online-pregame-sp'&&onlineRoomSession){
    await onlineRoomSession.dispatch('pace_lineup',{spUid:e.target.value});
    return;
  }
  if(e.target.id==='online-trade-target-team'){
    onlineUiState.tradeTargetTeamUid=e.target.value;
    await render();
    document.getElementById('online-trade-target-team')?.focus();
    return;
  }
  if(e.target.id==='calendar-team'){model.calendarTeam=e.target.value;await render();document.getElementById('calendar-team')?.focus();return;}
  if(e.target.id==='calendar-round'){calendarRoundDate=e.target.value;await render();document.getElementById('calendar-round')?.focus();return;}
  if(e.target.id==='lab-scout-home'){model.scoutingHome=e.target.value;return;}
  if(e.target.id==='lab-scout-away'){model.scoutingAway=e.target.value;return;}
  if(e.target.id==='lab-target'){model.labSimulationTarget=e.target.value;return;}
  if(e.target.id==='lab-approach'){model.labApproach=e.target.value;return;}
  if(e.target.id==='lab-bullpen-auto'){model.labBullpenAuto=e.target.checked===true;return;}
  if(e.target.id==='lab-double-role'){
    const role=e.target.value,sel=document.getElementById('lab-double-fielder');
    if(sel){
      for(const option of sel.options)option.disabled=!String(option.dataset.roles||'').split(',').includes(role);
      const next=[...sel.options].find(o=>!o.disabled);
      if(next)sel.value=next.value;
      const button=document.querySelector('[data-act="lab-double-switch"]');
      if(button)button.disabled=!!button.closest('[data-double-switch-blocked]')||!next||!document.getElementById('lab-double-pitcher')?.value;
    }
    return;
  }
  if(e.target.id==='lab-sub-pr-base'){
    const options=document.getElementById('lab-sub-pr-player'),base=e.target.value;
    if(options){for(const opt of options.options)opt.disabled=!String(opt.dataset.bases||'').split(',').includes(base);
      const available=[...options.options].find(o=>!o.disabled);if(available)options.value=available.value;
      const control=document.querySelector('[data-act="lab-sub-pr"]');if(control)control.disabled=!available;}
    return;
  }
  if(e.target.id!=='import-save'||model.careerSaving)return;const input=e.target,file=input.files[0];input.value='';if(!file)return;
  if(!model.store)return;
  model.careerSaving=true;
  let imported,failure;
  try{
    const sizeMiB=file.size/(1024*1024);
    const size=new Intl.NumberFormat('es-DO',{maximumFractionDigits:1}).format(sizeMiB);
    const progress=document.getElementById('career-import-progress');
    if(progress){
      progress.textContent=sizeMiB>=64?`Importando carrera (${size} MiB). La lectura y la validación pueden tardar.`:'Importando y validando carrera.';
      progress.hidden=false;
      input.disabled=true;
    }
    await paint();
    const data=await readCareerImport(file);
    const inspection=inspectImport(data);
    if(!inspection.canImport)throw Error(inspection.message);
    if(confirmDiscardRoster()){
      const clone=ensureManagerProfile(applyGlobalSimSettings(syncCatalogImportStatus(forkImportedCareer(data,createUid),model.catalog)));
      imported=await model.store.save(clone,{catalog:model.catalog,decisions:model.decisions});
    }
  }catch(error){failure=error;}
  finally{model.careerSaving=false;}
  if(failure){
    console.error(failure);setNotice(failure.message,'error');
    return;
  }
  if(!imported){setNotice('Importación cancelada.','warn');return;}
  openCareer(imported,'dugout');
  setNotice('Importado como carrera nueva.');
});
let activeDragPayload=null;
const resolveElement=node=>node instanceof Element?node:node?.parentElement??null;
function clearLineupDragState(){
  activeDragPayload=null;
  app.querySelector('.lineups-layout')?.classList.remove('lineups-dragging');
  app.querySelector('.matchday-screen')?.classList.remove('matchday-dragging');
  for(const node of app.querySelectorAll('.is-dragging,.drag-valid,.drag-over')){
    node.classList.remove('is-dragging','drag-valid','drag-over');
  }
}
function highlightValidDropTargets(payload){
  if(model.screen==='matchday-preview'){
    app.querySelector('.matchday-screen')?.classList.add('matchday-dragging');
    if(!payload)return;
    if(payload.kind==='bench'){
      for(const node of app.querySelectorAll('.matchday-lineup-row[data-drop-kind="order"]')){
        node.classList.add('drag-valid');
      }
      return;
    }
    for(const node of app.querySelectorAll('.matchday-lineup-row[data-drop-kind="order"],.matchday-bench-row[data-drop-kind="bench"],.matchday-bench-card[data-drop-kind="bench"]')){
      const sameOrder=payload.kind==='order'&&node.dataset.dropKind==='order'&&Number(node.dataset.dropIndex)===payload.index;
      if(!sameOrder)node.classList.add('drag-valid');
    }
    return;
  }
  app.querySelector('.lineups-layout')?.classList.add('lineups-dragging');
  if(!payload)return;
  if(payload.kind==='bench'){
    for(const node of app.querySelectorAll('.lineup-order-row[data-drop-kind="order"],.diamond-slot[data-drop-kind="field"]')){
      node.classList.add('drag-valid');
    }
    return;
  }
  for(const node of app.querySelectorAll('.lineup-order-row[data-drop-kind="order"],.diamond-slot[data-drop-kind="field"],.lineup-bench-item[data-drop-kind="bench"],.lineup-bench-section[data-drop-kind="bench"]')){
    const sameOrder=payload.kind==='order'&&node.dataset.dropKind==='order'&&Number(node.dataset.dropIndex)===payload.index;
    const sameField=payload.kind==='field'&&node.dataset.dropKind==='field'&&node.dataset.dropPos===payload.pos;
    if(!sameOrder&&!sameField)node.classList.add('drag-valid');
  }
}
app.addEventListener('dragstart',e=>{
  const el=resolveElement(e.target)?.closest('[data-drag-kind][draggable="true"]');
  if(!el||!['lineups','matchday-preview'].includes(model.screen)||model.careerSaving||(model.screen==='lineups'&&viewingArchivedRoster()))return;
  const kind=el.dataset.dragKind;
  if(!kind)return;
  activeDragPayload={
    kind,
    pos:el.dataset.dragPos||'',
    index:el.dataset.dragIndex!==undefined&&el.dataset.dragIndex!==''?Number(el.dataset.dragIndex):null,
    playerUid:el.dataset.playerUid||''
  };
  if(e.dataTransfer){
    e.dataTransfer.effectAllowed='move';
    try{e.dataTransfer.setData('text/plain',JSON.stringify(activeDragPayload));}catch{}
  }
  el.classList.add('is-dragging');
  highlightValidDropTargets(activeDragPayload);
});
app.addEventListener('dragover',e=>{
  const target=resolveElement(e.target)?.closest('[data-drop-kind]');
  if(!target||!['lineups','matchday-preview'].includes(model.screen)||!activeDragPayload)return;
  e.preventDefault();
  if(e.dataTransfer)e.dataTransfer.dropEffect='move';
  for(const prev of app.querySelectorAll('[data-drop-kind].drag-over')){
    if(prev!==target)prev.classList.remove('drag-over');
  }
  target.classList.add('drag-over');
});
app.addEventListener('dragleave',e=>{
  const target=resolveElement(e.target)?.closest('[data-drop-kind]');
  if(!target)return;
  const related=resolveElement(e.relatedTarget);
  if(related&&target.contains(related))return;
  target.classList.remove('drag-over');
});
app.addEventListener('dragend',()=>{
  clearLineupDragState();
});
app.addEventListener('drop',async e=>{
  const target=resolveElement(e.target)?.closest('[data-drop-kind]');
  if(!target||!['lineups','matchday-preview'].includes(model.screen))return;
  e.preventDefault();
  let payload=activeDragPayload;
  if(!payload){
    try{payload=JSON.parse(e.dataTransfer?.getData('text/plain')||'null');}catch{payload=null;}
  }
  const dropTarget={
    kind:target.dataset.dropKind||'',
    pos:target.dataset.dropPos||'',
    index:target.dataset.dropIndex!==undefined&&target.dataset.dropIndex!==''?Number(target.dataset.dropIndex)
      :(target.dataset.dragIndex!==undefined&&target.dataset.dragIndex!==''?Number(target.dataset.dragIndex):null),
    playerUid:target.dataset.playerUid||''
  };
  clearLineupDragState();
  if(!payload||!model.career||model.revisionConflict||model.careerSaving)return;
  if(model.screen==='matchday-preview'){
    if(!matchdayPreview)return;
    try{
      const result=applyMatchdayDrop(matchdayPreview,payload,dropTarget,model.career);
      if(result.changed){
        matchdayPreview=result.preview;
        matchdaySelectedPos='';
        const noticeType=result.warning?(result.warning.severity==='CRITICAL'?'error':'warn'):'good';
        const noticeText=result.warning?`${result.summary} ${result.warning.message}`:(result.summary||'Alineación del partido actualizada.');
        await setNotice(noticeText,noticeType);
      }
    }catch(error){
      await setNotice(error.message,'error');
    }
    return;
  }
  try{
    const result=applyLineupDrop(model.career,payload,dropTarget,model.rosterDate,{
      readOnly:viewingArchivedRoster(),
      currentDate:resolveCurrentCareerDate(model.career)
    });
    if(result.changed){
      if(model.store){
        model.careerSaving=true;
        try{
          model.career=await model.store.save(result.career,{catalog:model.catalog,decisions:model.decisions,expectedRevision:model.career.revision});
        }finally{
          model.careerSaving=false;
        }
      }else{
        model.career=result.career;
      }
      model.lineupSelectedPos='';
      const noticeType=result.warning?(result.warning.severity==='CRITICAL'?'error':'warn'):'good';
      const noticeText=result.warning?`${result.summary} ${result.warning.message}`:(result.summary||'Lineup actualizado mediante arrastrar y soltar.');
      await setNotice(noticeText,noticeType);
    }
  }catch(error){
    await setNotice(error.message,'error');
  }
});
if(typeof document?.addEventListener==='function'){
  document.addEventListener('keydown',event=>{
    if(event.code!=='Space'||event.ctrlKey||event.altKey||event.metaKey)return;
    const tag=event.target?.tagName;
    if(['INPUT','TEXTAREA','SELECT','BUTTON','A'].includes(tag)||event.target?.isContentEditable)return;
    if(document.querySelector?.('.qd-modal-backdrop'))return;
    const continueBtn=document.querySelector?.('.fm-continue-btn:not(:disabled)');
    if(continueBtn){
      event.preventDefault();
      continueBtn.click();
    }
  });
}
async function start(){try{
  const responses=await Promise.all([fetch('./data/catalogo_v6_base.json'),fetch('./data/approved/decisiones_protegidas.json')]);
  if(responses.some(r=>!r.ok))throw Error('No se pudo leer el catálogo. Ejecuta el servidor local incluido en el proyecto.');
  [model.catalog,model.decisions]=await Promise.all(responses.map(r=>r.json()));
  model.rosterCalendar=buildDatedSchedule(model.catalog.teams);
  try{
    const response=await fetch('./data/revision_roster_b35.json');
    if(!response.ok)throw Error('Revisión de roster no disponible');
    const {jugadores,corte}=await response.json();
    model.rosterReviewDate=corte??'';
    model.rosterReviewByUid=new Map(jugadores.map(review=>[review.id,review]));
  }catch(error){console.warn('Revisión de roster no disponible:',error);}
  if(developmentMode){
  try{const r=await fetch('./data/simulation/perfiles_t061_b25.json');if(!r.ok)throw Error('Archivo T-061 no disponible');model.scoutingData=await r.json();}catch(e){console.warn('Scouting B2.5 no disponible:',e);model.scoutingData=null;}
  try{const r=await fetch('./data/simulation/referencia_pitcheos_observados_b251.json');if(!r.ok)throw Error('Archivo de observaciones V3.3 no disponible');model.observedPitchData=await r.json();}catch(e){console.warn('Referencia de repertorios observados no disponible:',e);model.observedPitchData=null;}
  try{const r=await fetch('./data/simulation/atributos_fisicos_b255.json');if(!r.ok)throw Error('Atributos físicos provisionales no disponibles');model.physicalData=await r.json();}catch(e){console.warn('Atributos físicos B2.5.9 no disponibles:',e);model.physicalData=null;}
  try{const r=await fetch('./data/simulation/posiciones_secundarias_b257.json');if(!r.ok)throw Error('Archivo de posiciones secundarias no disponible');model.positionsData=await r.json();}catch(e){console.warn('Posiciones B2.5.9 no disponibles (motor anterior preservado):',e);model.positionsData=null;}
  try{const r=await fetch('./data/simulation/roles_lanzadores_b2512.json');if(!r.ok)throw Error('Referencia de roles no disponible');model.pitcherRolesData=await r.json();}catch(e){console.warn('Roles B2.5.23 no disponibles (modo anterior preservado):',e);model.pitcherRolesData=null;}
  model.labMatch=makeDemoMatch({matchId:'lab-demo-current'});
  try{model.labStore=await openLabStorage();const stored=await model.labStore.load('lab-demo-current');if(stored)model.labMatch=stored;model.labSeasonSummary=await model.labStore.getSeasonSummary();}catch(e){model.labStorageError=e.message;}
  }
  try{model.store=await openStorage();}catch(e){model.storageError=e.message;}
  if(model.store&&!model.store.__onlineWrapped){
    const localSave=model.store.save.bind(model.store);
    model.store.save=async(state,opts={})=>{
      if(state?.universe?.onlineLeague?.enabled){
        // Carrera Online: nunca se guarda en IndexedDB local; se sincroniza el club propio con el Host/Supabase
        const tUid=onlineRoomSession?.myTeamUid??state.manager?.currentTeamUid;
        if(onlineRoomSession&&tUid&&state.teams?.[tUid]){
          if(opts?.inboxOnly){
            await onlineRoomSession.dispatch('career_team_patch',{
              inboxOnly:true,
              teamData:state.teams[tUid],
              teamInbox:state.universe?.inboxByTeam?.[tUid]
            });
            model.revisionConflict=false;
            model.rosterDirty=false;
            return state;
          }
          const remoteCareer=onlineRoomSession.onlineCareer;
          const humanSet=new Set(state.universe?.onlineLeague?.humanTeamUids??[]);
          const tradeCountChanged=(state.universe?.tradeHistory?.length??0)!==(remoteCareer?.universe?.tradeHistory?.length??0);
          const aiRivalTeams={};
          if(tradeCountChanged){
            for(const [u,teamObj] of Object.entries(state.teams)){
              if(!humanSet.has(u)&&remoteCareer?.teams?.[u]){
                const prevUids=JSON.stringify(remoteCareer.teams[u].candidatePlayerUids??[]);
                const nextUids=JSON.stringify(teamObj.candidatePlayerUids??[]);
                if(prevUids!==nextUids){
                  aiRivalTeams[u]={
                    candidatePlayerUids:teamObj.candidatePlayerUids,
                    weeklyRosterUids:teamObj.weeklyRosterUids,
                    dailyRosterUids:teamObj.dailyRosterUids,
                    rosterPlan:teamObj.rosterPlan
                  };
                }
              }
            }
          }
          const changedPlayers={};
          if(tradeCountChanged&&remoteCareer?.players){
            for(const [pUid,pObj] of Object.entries(state.players??{})){
              if(remoteCareer.players[pUid]&&remoteCareer.players[pUid].currentTeamUid!==pObj.currentTeamUid){
                changedPlayers[pUid]={currentTeamUid:pObj.currentTeamUid,tradeHistory:pObj.tradeHistory};
              }
            }
          }
          const ownNegs=(state.universe?.tradeNegotiations??[]).filter(n=>n?.teamUid===tUid||n?.initiatorTeamUid===tUid);
          const patchSeq=(onlineUiState.localPatchSeq=(onlineUiState.localPatchSeq??0)+1);
          await onlineRoomSession.dispatch('career_team_patch',{
            patchSeq,
            teamData:state.teams[tUid],
            teamInbox:state.universe?.inboxByTeam?.[tUid],
            teamPostGamePress:state.universe?.postGamePressByTeam?.[tUid],
            teamPressCenter:state.universe?.pressCenterByTeam?.[tUid],
            teamWeeklySubmissions:state.universe?.weeklyRosterSubmissionsByTeam?.[tUid],
            pressConferences:state.universe?.pressCenter?.conferences,
            socialPosts:(state.universe?.socialFeed?.posts??[]).slice(-12),
            tradePatch:{
              tradeNegotiations:ownNegs,
              tradeHistory:state.universe?.tradeHistory??[],
              draftPicks:state.universe?.draftPicks??null,
              aiRivalTeams,
              changedPlayers
            }
          });
        }
        model.revisionConflict=false;
        model.rosterDirty=false;
        return state;
      }
      return localSave(state,opts);
    };
    model.store.__onlineWrapped=true;
  }
  if(model.store&&!model.career){
    const lastUid=readActiveCareerUid()||(mobileDevice()?lastLiveCareer():null);
    if(lastUid){
      try{
        const loaded=await model.store.load(lastUid);
        if(loaded){
          const state=ensureManagerProfile(applyGlobalSimSettings(syncCatalogImportStatus(loaded,model.catalog)));
          const v=validateState(state,{catalog:model.catalog,decisions:model.decisions});
          if(v.ok){
            openCareer(withSeasonCalendar(state,model.catalog.teams),liveGame?'career-live':'dugout');
            if(liveGame){
              model.screen='career-live';
              model.message={message:'Partido Play by Play en curso recuperado automáticamente tras recargar.',type:'good'};
            }
          }
        }
      }catch(e){console.warn('No se pudo restaurar la carrera activa:',e);}
    }
  }
  await render();
}catch(e){app.innerHTML=`<div class="loading"><h2>No se puede iniciar Quisqueya Dugout</h2><p>${esc(e.message)}</p><p>Abre el proyecto con <code>iniciar_quisqueya.bat</code> (Windows) o ejecuta <code>python servidor_local.py</code> desde esta carpeta.</p></div>`;console.error(e);}}
void start();
setupMobileInstall();
