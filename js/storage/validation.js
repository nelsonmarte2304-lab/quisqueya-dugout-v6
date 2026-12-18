import { rosterIssues } from '../league/rosters.js';
import { rosterPlanningIssues } from '../league/roster-planning.js';
import { trainingPlanningIssues } from '../league/training-plan.js';
import { injuryPlanningIssues } from '../league/injuries.js';
import { seasonYear } from '../league/calendar-seasons.js';
import { payrollBudgetIssues, rosterContractIssues } from '../league/roster-contracts.js';
import { validMarketWatchlist } from '../league/player-market.js';
import { validTradeDraft } from '../league/trade-draft.js';
import { tradeOwnership } from '../league/trade-history.js';
import { validateDraftPickOwners } from '../league/draft-picks.js';
import { validatedFreeAgentSignings, validatedNativePoolSignings } from '../league/free-agency.js';
import { validatedInternationalImportSignings } from '../league/international-imports.js';
import { validatedRookieDraftSignings } from '../league/rookie-draft.js';
import { FIRST_SEASON_YEAR } from '../league/regular-schedule.js';
import { distinct } from '../core/identities.js';
import { VALID_MANAGER_BACKGROUND_IDS } from '../core/manager-profile.js';
import { SCHEMA_VERSION } from '../core/rules.js';
import {isCareerFieldingModel} from '../engine/career-fielding.js';
import {isCareerStealStrategy} from '../engine/career-steal-strategy.js';
import {CAREER_HIT_ADVANCE_MODEL} from '../engine/career-hit-advances.js';
import {isCareerStealModel} from '../engine/career-steal-ratings.js';
import {repertoirePilotForMode} from '../engine/career-repertoires.js';
import {OFFICIAL_ATTRIBUTE_MODE} from '../engine/career-attributes-official.js';
import {EXPANDED_ATTRIBUTE_MODE} from '../engine/career-attributes-b107.js';
import { careerGameIssues } from '../league/career-games.js';
import { regularClosureIssues } from '../league/regular-qualification.js';
import { roundRobinIssues } from '../league/round-robin.js';
import { reentryDraftIssues } from '../league/reentry-draft.js';
import { finalImportDraftIssues } from '../league/final-import-draft.js';
import { finalSeriesIssues } from '../league/final-series.js';
import { roundRobinClosureIssues } from '../league/round-robin-qualification.js';
import { THEME_NIGHTS, TICKET_PRICE_TIERS } from '../league/box-office.js';
const err=(code,message)=>({code,message});
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

export const SUPPORTED_CATALOG_HASHES=new Set([
  '8c99b85fb643eeb8d1ce289e27f89474404822259e135adaee8df4457e7c31f1',
  '334d3bdca2e4fee5ec3e2fda51d1a19aaea7360809aca8357ec6923692d41a4f',
  'a59ef42b9360c97dd6dbdd8b194ef086afc14bce3b9fdf7f6b9768358071dab',
  '1b4ae9d945733aa75c206543c4b240a2e5b7b3ca6ae59cb09f26eb9d1b838110',
  'b525d4107238ac49f27c3337f60273fe021043bf696d47a03e086d88f45280ee',
  '1071a2e7e10ee0a7a1fb05a65682f21f9766dd2676b9824d1f320f26f1daac4c',
  '1d829d78964a7588aa16e35c776a275c21a316a9804062b65de6dda22a757ecd'
]);

const MAX_ARCHIVE_CACHE_SIZE=32;
const _archiveValidationCache=new Map();

function fnv1a(str){
  let h=2166136261;
  for(let i=0;i<str.length;i++){
    h=Math.imul(h^str.charCodeAt(i),16777619);
  }
  return (h>>>0).toString(36);
}

function archiveCacheKey(state,catalogSha=''){
  const archive=state?.universe?.calendarArchive;
  if(!Array.isArray(archive)||!archive.length)return '';
  const archiveSig=fnv1a(JSON.stringify(archive));
  const tradeLen=state.universe?.tradeHistory?.length??0;
  const expLen=state.universe?.contractExpirations?.length??0;
  const signLen=state.universe?.nativePoolSignings?.length??0;
  return `${state.careerUid ?? ''}|${catalogSha}|${archiveSig}|t${tradeLen}|e${expLen}|s${signLen}`;
}

export function sanitizeCareerState(state){
  if(!object(state)||!object(state.teams)||!object(state.players)){
    return {state,sanitized:false,fixes:[]};
  }
  const fixes=[];
  let changed=false;
  const nextTeams={};

  for(const [teamUid,team] of Object.entries(state.teams)){
    if(!object(team)){nextTeams[teamUid]=team;continue;}
    const candSet=new Set(Array.isArray(team.candidatePlayerUids)?team.candidatePlayerUids:[]);
    const isActiveMember=uid=>typeof uid==='string'&&candSet.has(uid)&&object(state.players[uid])&&!state.players[uid].retired;
    let nextTeam=team;
    const ensureMutable=()=>{if(nextTeam===team){nextTeam={...team};changed=true;}};

    if(Array.isArray(team.untouchablePlayerUids)){
      const filtered=team.untouchablePlayerUids.filter(isActiveMember);
      if(filtered.length!==team.untouchablePlayerUids.length){
        ensureMutable();
        nextTeam.untouchablePlayerUids=filtered;
        fixes.push(`${teamUid}:untouchablePlayerUids`);
      }
    }
    if(Array.isArray(team.parallelRosterUids)){
      const filtered=team.parallelRosterUids.filter(isActiveMember);
      if(filtered.length!==team.parallelRosterUids.length){
        ensureMutable();
        nextTeam.parallelRosterUids=filtered;
        fixes.push(`${teamUid}:parallelRosterUids`);
      }
    }
    if(object(team.depthChartOrder)){
      let dcChanged=false;
      const nextDc={};
      for(const [pos,list] of Object.entries(team.depthChartOrder)){
        if(!Array.isArray(list)){nextDc[pos]=list;continue;}
        const filtered=list.filter(isActiveMember);
        if(filtered.length!==list.length)dcChanged=true;
        nextDc[pos]=filtered;
      }
      if(dcChanged){
        ensureMutable();
        nextTeam.depthChartOrder=nextDc;
        fixes.push(`${teamUid}:depthChartOrder`);
      }
    }
    if(Array.isArray(team.marketWatchlist)){
      const seen=new Set();
      const filtered=team.marketWatchlist.filter(uid=>{
        if(typeof uid!=='string'||seen.has(uid)||candSet.has(uid)||!object(state.players[uid])||state.players[uid].retired)return false;
        seen.add(uid);
        return true;
      });
      if(filtered.length!==team.marketWatchlist.length){
        ensureMutable();
        nextTeam.marketWatchlist=filtered;
        fixes.push(`${teamUid}:marketWatchlist`);
      }
    }
    if(team.tradeDraft!==undefined){
      if(!validTradeDraft(state,team)){
        ensureMutable();
        delete nextTeam.tradeDraft;
        fixes.push(`${teamUid}:tradeDraft`);
      }
    }
    nextTeams[teamUid]=nextTeam;
  }

  if(!changed)return {state,sanitized:false,fixes};
  return {state:{...state,teams:nextTeams},sanitized:true,fixes};
}

export function validateState(rawState,{catalog,decisions,sanitize=false}={}) {
  const sanResult=sanitize?sanitizeCareerState(rawState):{state:rawState,sanitized:false,fixes:[]};
  const state=sanResult.state;
  const errors=[],warnings=[];
  const hasCatalog=Array.isArray(catalog?.teams)&&Array.isArray(catalog?.players);
  if(!hasCatalog)errors.push(err('CATALOG_REQUIRED','Se requiere catálogo de origen para validar los datos protegidos.'));
  const catalogTeamIds=new Set(hasCatalog?catalog.teams.map(t=>t.id):[]);
  const isLegacyCatalogSave=hasCatalog&&typeof state?.source?.catalogSha256==='string'
    &&state.source.catalogSha256!==catalog.generatedCatalogSha256
    &&SUPPORTED_CATALOG_HASHES.has(state.source.catalogSha256);
  const effectiveCatalog=isLegacyCatalogSave&&object(state?.players)
    ?{
        ...catalog,
        players:catalog.players
          .filter(p=>Object.hasOwn(state.players,p.playerUid))
          .map(p=>({
            ...p,
            sourceTeamId:catalogTeamIds.has(state.players[p.playerUid]?.sourceTeamId)
              ?state.players[p.playerUid].sourceTeamId
              :p.sourceTeamId
          }))
      }
    :catalog;
  if(!decisions || !object(decisions.players)) errors.push(err('DECISIONS_REQUIRED','Se requieren decisiones aprobadas para validar el guardado.'));
  if(!object(state))return {ok:false,errors:[err('INVALID_STATE','El estado no es un objeto.')],warnings};
  if(state.schemaVersion!==SCHEMA_VERSION)errors.push(err('SCHEMA_VERSION','Versión de guardado no compatible.'));
  if(typeof state.careerUid!=='string'||!state.careerUid.startsWith('car_'))errors.push(err('CAREER_ID','Identidad de carrera inválida.'));
  if(!object(state.manager)||!state.manager.managerUid||!state.manager.currentTeamUid||!state.manager.name)errors.push(err('MANAGER','Dirigente incompleto.'));
  if(state.managerProfile!==undefined){
    const mp=state.managerProfile;
    if(!object(mp)||typeof mp.name!=='string'||!mp.name.trim()
      ||!VALID_MANAGER_BACKGROUND_IDS.has(mp.backgroundId)
      ||typeof mp.backgroundTitle!=='string'||!mp.backgroundTitle.trim()
      ||!Array.isArray(mp.boostsSummary)){
      errors.push(err('MANAGER_PROFILE','Perfil y trasfondo del mánager inválidos.'));
    }
  }
  if(state.manager?.stealStrategy!==undefined&&!isCareerStealStrategy(state.manager.stealStrategy))
    errors.push(err('STEAL_STRATEGY','Estrategia de robos del dirigente inválida.'));
  if(!object(state.teams)||!object(state.players))return {ok:false,errors:[...errors,err('STRUCTURE','Equipos o jugadores ausentes.')],warnings};
  const teamIds=Object.keys(state.teams),playerIds=Object.keys(state.players);
  if(teamIds.length!==6)errors.push(err('TEAM_COUNT','Se requieren seis franquicias.'));
  if(!distinct(teamIds)||!distinct(playerIds))errors.push(err('IDS','Claves duplicadas.'));
  const contractYear=seasonYear(state.universe?.seasonLabel);
  const owned=[];
  for(const [id,t] of Object.entries(state.teams)){
    if(!object(t)||t.teamUid!==id){errors.push(err('TEAM_ID','Franquicia con identificador inválido.'));continue;}
    if(!Array.isArray(t.candidatePlayerUids))errors.push(err('ROSTER_FORMAT',`${id}: el catálogo de candidatos debe ser una lista.`));
    else{
      for(const uid of t.candidatePlayerUids)
        if(typeof uid!=='string'||!Object.hasOwn(state.players,uid))
          errors.push(err('ROSTER_MISSING',`${id}: el catálogo contiene una identidad inexistente.`));
      owned.push(...t.candidatePlayerUids);
    }
    for(const issue of rosterIssues(t,state.players))errors.push(err(issue.code,`${id}: ${issue.message}`));
    const contracts=rosterContractIssues(t,state.players,contractYear);
    for(const issue of contracts.length?contracts:payrollBudgetIssues(t,contractYear))
      errors.push(err(issue.code,`${id}: ${issue.message}`));
    if(!validMarketWatchlist(state,t))
      errors.push(err('MARKET_WATCHLIST',`${id}: seguimiento con jugadores inválidos o duplicados.`));
    if(!validTradeDraft(state,t))
      errors.push(err('TRADE_DRAFT',`${id}: el borrador de intercambio tiene jugadores inválidos.`));
    if(t.untouchablePlayerUids!==undefined&&(!Array.isArray(t.untouchablePlayerUids)
      ||t.untouchablePlayerUids.some(uid=>typeof uid!=='string'||!t.candidatePlayerUids?.includes(uid)))){
      errors.push(err('UNTOUCHABLE_PLAYERS',`${id}: lista de jugadores intocables inválida.`));
    }
    if(t.boxOffice!==undefined){
      if(!object(t.boxOffice)
        ||(t.boxOffice.priceTier!==undefined&&!Object.hasOwn(TICKET_PRICE_TIERS,t.boxOffice.priceTier))
        ||(t.boxOffice.themeNight!==undefined&&!Object.hasOwn(THEME_NIGHTS,t.boxOffice.themeNight))){
        errors.push(err('BOX_OFFICE_FORMAT',`${id}: configuración de taquilla o noche temática inválida.`));
      }
    }
  }
  if(!distinct(owned))errors.push(err('PLAYER_OWNERSHIP','Un mismo UID está duplicado en catálogos de franquicias.'));
  const intlImports=hasCatalog?validatedInternationalImportSignings(state,effectiveCatalog,contractYear):null;
  if(intlImports?.issue)errors.push(intlImports.issue);
  const rookieDrafts=hasCatalog?validatedRookieDraftSignings(state,effectiveCatalog):null;
  if(rookieDrafts?.issue)errors.push(rookieDrafts.issue);
  const nativePool=hasCatalog?validatedNativePoolSignings(state,effectiveCatalog,contractYear):null;
  if(nativePool?.issue)errors.push(nativePool.issue);
  const extraUids=new Set([...(intlImports?.owners?.keys()??[]),...(rookieDrafts?.owners?.keys()??[])]);
  const freeAgents=hasCatalog?validatedFreeAgentSignings(state,effectiveCatalog,contractYear,extraUids):null;
  if(freeAgents?.issue)errors.push(freeAgents.issue);
  const combinedExtraOwners=freeAgents?.owners?new Map([...freeAgents.owners,...(intlImports?.owners??[]),...(rookieDrafts?.owners??[])]):null;
  const owners=combinedExtraOwners?tradeOwnership(effectiveCatalog,state.universe?.tradeHistory,contractYear,FIRST_SEASON_YEAR,combinedExtraOwners):null;
  if(owners&&nativePool){
    for(const uid of nativePool.expired)owners.delete(uid);
    for(const [uid,teamUid] of nativePool.signedOwners)owners.set(uid,teamUid);
  }
  if(combinedExtraOwners&&!owners)errors.push(err('TRADE_HISTORY','El historial de intercambios es inválido.'));
  if(owners){
    for(const [uid] of freeAgents.owners){
      const first=state.teams[owners.get(uid)]?.rosterContracts?.[uid]?.[0];
      if(first?.registeredYear!==FIRST_SEASON_YEAR||first?.startYear!==FIRST_SEASON_YEAR)
        errors.push(err('FREE_AGENT_CONTRACT','Falta el contrato original de un fichaje de agencia libre.'));
    }
    for(const [uid] of intlImports?.owners??[]){
      const first=state.teams[owners.get(uid)]?.rosterContracts?.[uid]?.[0];
      if(!first||!Number.isInteger(first.registeredYear))
        errors.push(err('IMPORT_CONTRACT','Falta el contrato original de un importado internacional.'));
    }
    for(const t of catalog.teams){
      const expected=[...owners].filter(([,uid])=>uid===t.teamUid).map(([uid])=>uid).sort();
      const actual=state.teams[t.teamUid]?.candidatePlayerUids;
      if(!Array.isArray(actual)||!equal([...actual].sort(),expected))errors.push(err('CATALOG_MEMBERSHIP',`La plantilla de ${t.name} difiere del catálogo y los intercambios registrados.`));
    }
  }
  for(const [uid,p] of Object.entries(state.players)){
    if(!object(p)||p.playerUid!==uid)errors.push(err('PLAYER_ID',`Identidad incoherente para ${uid}.`));
    if(p?.moral!==undefined&&(!Number.isFinite(p.moral)||p.moral<0||p.moral>100)){
      errors.push(err('PLAYER_MORALE',`Moral inválida para ${uid}.`));
    }
  }
  if(!state.manager||!state.teams[state.manager.currentTeamUid])errors.push(err('MANAGER_TEAM','Franquicia del dirigente inexistente.'));
  if(!object(state.universe)||!Array.isArray(state.universe.schedule)||!Array.isArray(state.universe.games)||!Array.isArray(state.universe.seasonHistory)||!Array.isArray(state.events))errors.push(err('UNIVERSE','Estructura de universo o eventos inválida.'));
  if(state.universe?.inbox!==undefined&&(!object(state.universe.inbox)||!Array.isArray(state.universe.inbox.messages))){
    errors.push(err('INBOX_FORMAT','Estructura de bandeja de entrada inválida.'));
  }
  if(state.universe?.awards!==undefined&&(!object(state.universe.awards)||!Array.isArray(state.universe.awards.weekly)||!object(state.universe.awards.seasons)||(state.universe.awards.monthly!==undefined&&!Array.isArray(state.universe.awards.monthly)))){
    errors.push(err('AWARDS_FORMAT','Estructura de premios inválida.'));
  }
  if(state.universe?.board!==undefined&&(!object(state.universe.board)||typeof state.universe.board.objectiveCode!=='string')){
    errors.push(err('BOARD_FORMAT','Estructura de expectativas de directiva inválida.'));
  }
  if(state.universe?.clubhouseTalks!==undefined&&!object(state.universe.clubhouseTalks)){
    errors.push(err('CLUBHOUSE_TALKS_FORMAT','Estructura de charlas de clubhouse inválida.'));
  }
  if(state.universe?.postGamePress!==undefined&&!object(state.universe.postGamePress)){
    errors.push(err('POSTGAME_PRESS_FORMAT','Estructura de rueda de prensa post-partido inválida.'));
  }
  if(state.universe?.weeklyRosterSubmissions!==undefined&&!object(state.universe.weeklyRosterSubmissions)){
    errors.push(err('WEEKLY_SUBMISSIONS_FORMAT','Registro de entregas semanales inválido.'));
  }
  if(state.universe?.tacticalInstructions!==undefined&&!object(state.universe.tacticalInstructions)){
    errors.push(err('TACTICAL_INSTRUCTIONS_FORMAT','Registro de instrucciones tácticas inválido.'));
  }
  if(state.universe?.pitcherEnergy!==undefined&&!object(state.universe.pitcherEnergy)){
    errors.push(err('PITCHER_ENERGY_FORMAT','Registro de energía de lanzadores inválido.'));
  }
  if(state.universe?.weather!==undefined&&!object(state.universe.weather)){
    errors.push(err('WEATHER_FORMAT','Registro meteorológico y de reprogramaciones inválido.'));
  }
  errors.push(...validateDraftPickOwners(state,catalog));
  if(state.universe?.tradeNegotiations!==undefined&&!Array.isArray(state.universe.tradeNegotiations)){
    errors.push(err('TRADE_NEGOTIATIONS_FORMAT','Registro de negociaciones de cambio inválido.'));
  }
  if(owners&&catalog.teams.length===6){
    const key=archiveCacheKey(state,catalog.generatedCatalogSha256);
    const archivedIssuesCached=key&&_archiveValidationCache.has(key);
    if(archivedIssuesCached){
      const currentOnly={...state,universe:{...state.universe,calendarArchive:[]}};
      const currentCalendarIssues=rosterPlanningIssues(currentOnly,effectiveCatalog).filter(i=>i.code!=='CALENDAR_ARCHIVE');
      errors.push(...currentCalendarIssues);
      if(!currentCalendarIssues.length){
        errors.push(...trainingPlanningIssues(currentOnly),...injuryPlanningIssues(currentOnly));
      }
      errors.push(..._archiveValidationCache.get(key));
    }else{
      const calendarIssues=rosterPlanningIssues(state,effectiveCatalog);
      errors.push(...calendarIssues);
      const tIssues=calendarIssues.length?[]:trainingPlanningIssues(state);
      const iIssues=calendarIssues.length?[]:injuryPlanningIssues(state);
      errors.push(...tIssues,...iIssues);
      if(key&&!calendarIssues.length&&!tIssues.length&&!iIssues.length){
        if(_archiveValidationCache.size>=MAX_ARCHIVE_CACHE_SIZE){
          const oldest=_archiveValidationCache.keys().next().value;
          _archiveValidationCache.delete(oldest);
        }
        _archiveValidationCache.set(key,[]);
      }
    }
  }
  if(hasCatalog){
    const catHash=state.source?.catalogSha256;
    if(catHash!==catalog.generatedCatalogSha256&&!SUPPORTED_CATALOG_HASHES.has(catHash))errors.push(err('CATALOG_HASH','La versión del catálogo no coincide; requiere migración controlada.'));
    for(const original of catalog.players){
      if(isLegacyCatalogSave&&!Object.hasOwn(state.players,original.playerUid))continue;
      const p=state.players[original.playerUid];
      if(!object(p)){errors.push(err('MISSING_PLAYER','Falta un registro válido de '+original.name+' en el catálogo.'));continue;}
      if(!equal(p.legacyRatings,original.legacyRatings))errors.push(err('PROTECTED_RATING',`Atributos de origen modificados: ${original.name}`));
      if(p.name!==original.name||p.listedPosition!==original.listedPosition||(!isLegacyCatalogSave&&p.sourceTeamId!==original.sourceTeamId)||(isLegacyCatalogSave&&!catalogTeamIds.has(p.sourceTeamId)))
        errors.push(err('PROTECTED_IDENTITY',`Identidad o posición de origen modificada: ${original.name}`));
    }
    if(state.source?.originalHtmlSha256!==catalog.sourceOriginalSha256)errors.push(err('ORIGINAL_HASH','Referencia de HTML original alterada.'));
  }
  if(decisions && !equal(state.approvedDecisionSnapshot,decisions.players))errors.push(err('APPROVED_DATA','Se alteraron decisiones protegidas del usuario.'));
  const unresolved=Object.values(state.players).filter(p=>object(p)&&!p.legacyRatings).length;
  if(unresolved)warnings.push(err('RATINGS_NOT_VERIFIED',`${unresolved} registros no disponen de valoraciones heredadas en su franquicia.`));
  if(catalog?.registryWarnings?.length)warnings.push(err('IDENTITY_REVIEW',`${catalog.registryWarnings.length} coincidencias de identidad requieren revisión.`));
  if(state.universe?.gameplayEnabled!==false)errors.push(err('SIMULATION_MODE','Modo de simulación de universo inválido.'));
  if(state.events?.length)errors.push(err('UNIVERSE_EVENTS','Los eventos de partido deben permanecer dentro del resultado correspondiente.'));
  if(state.universe?.attributeSimulation!==undefined&&
    ![false,true,EXPANDED_ATTRIBUTE_MODE,OFFICIAL_ATTRIBUTE_MODE].includes(state.universe.attributeSimulation)&&
    !repertoirePilotForMode(state.universe.attributeSimulation))
    errors.push(err('ATTRIBUTE_SIMULATION','Preferencia de simulación de atributos inválida.'));
  if(state.universe?.stealSimulation!==undefined&&state.universe.stealSimulation!==false&&!isCareerStealModel(state.universe.stealSimulation))
    errors.push(err('STEAL_SIMULATION','Preferencia de simulación de robos inválida.'));
  if(state.universe?.hitAdvanceSimulation!==undefined&&state.universe.hitAdvanceSimulation!==false&&state.universe.hitAdvanceSimulation!==CAREER_HIT_ADVANCE_MODEL)
    errors.push(err('HIT_ADVANCE_SIMULATION','Preferencia de simulación de avances inválida.'));
  if(state.universe?.fieldingSimulation!==undefined&&state.universe.fieldingSimulation!==false&&!isCareerFieldingModel(state.universe.fieldingSimulation))
    errors.push(err('FIELDING_SIMULATION','Preferencia de simulación de fildeo inválida.'));
  errors.push(...careerGameIssues(state));
  errors.push(...regularClosureIssues(state));
  errors.push(...roundRobinIssues(state));
  errors.push(...reentryDraftIssues(state));
  errors.push(...roundRobinClosureIssues(state));
  errors.push(...finalImportDraftIssues(state));
  errors.push(...finalSeriesIssues(state));
  if(!Array.isArray(state.universe?.seasonHistory))errors.push(err('SEASON_HISTORY_FORMAT','Historial de temporadas inválido.'));
  return {
    ok:errors.length===0,
    errors,
    warnings,
    ...(sanitize?{sanitized:sanResult.sanitized,fixes:sanResult.fixes,sanitizedState:state}:{})
  };
}
export function isV6Save(data){return object(data)&&data.schemaVersion===SCHEMA_VERSION&&typeof data.careerUid==='string'&&object(data.players);}
export function looksLikeLegacySave(data){return object(data)&&object(data.teams)&&typeof data.userTeamId==='string'&&Array.isArray(data.schedule)&&!('schemaVersion' in data);}
