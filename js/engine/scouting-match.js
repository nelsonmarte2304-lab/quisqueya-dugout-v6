/** B2.5 — Partidos de exhibición experimental con identidades reales y atributos parciales. */
import {createMatch,assertValidMatch} from './match-engine.js';
import {validatePhysicalBundle,physicalSnapshot} from './physical-profiles.js';
import {makeDefensiveAlignment} from './defensive-alignment.js';
import {buildPositionAwareLineup,validatePositionReferences,POSITION_MODEL_B257,POSITION_MODEL_B258} from './position-aware-alignment.js';
import {DEFENSIVE_DECISIONS_B259,TIME_PLAY_MODEL_B2526,RETOUCH_APPEAL_MODEL_B2527} from './defensive-decisions-b259.js';
import {BULLPEN_MODEL_B2511,DAILY_ROSTER_MODEL_B2511,DAILY_ROSTER_LIMIT_B2511} from './bullpen-b2511.js';
import {PITCHER_RULES_B2512,ROLE_MODEL_B2512} from './pitcher-rules-b2512.js';
import {SUBSTITUTION_MODEL_B2513} from './substitutions-b2513.js';
import {MANAGER_AI_MODEL_B2514} from './manager-ai-b2514.js';
import {ADVANCED_SUB_MODEL_B2517} from './advanced-substitutions-b2517.js';
import {DOUBLE_SWITCH_MODEL_B2518} from './double-switch-b2518.js';
export const SCOUTING_MODE='T061_EXPERIMENTAL_ONLY';
const intAttr=(p,keys)=>keys.every(k=>Number.isInteger(p?.partialAttributes?.[k])&&p.partialAttributes[k]>=0&&p.partialAttributes[k]<=100);
const batKeys=['contacto','disciplina','evitar_ponches'];
const pitcherKeys=['control','ponches'];
export function scoutingReadiness(catalog,scouting){
  validateScoutingBundle(catalog,scouting);
  const byId=new Map(scouting.players.map(p=>[p.playerUid,p]));
  return catalog.teams.map(t=>{
    const players=catalog.players.filter(p=>p.sourceTeamId===t.id).map(p=>byId.get(p.playerUid));
    return {teamId:t.id,teamUid:t.teamUid,name:t.name,playerCount:players.length,
      withOvr:players.filter(p=>p.ovrReview.value!==null).length,
      battersReady:players.filter(p=>!p.protectedDecision&&p.type!=='P'&&intAttr(p,batKeys)).length,
      pitchersReady:players.filter(p=>!p.protectedDecision&&p.type==='P'&&intAttr(p,pitcherKeys)).length,
      fullPitchRepertoireValidated:0,
      enabledForCareer:false};
  });
}
export function validateScoutingBundle(catalog,scouting){
  if(!catalog||!Array.isArray(catalog.players)||!Array.isArray(catalog.teams))throw Error('Catálogo canónico inválido.');
  if(scouting?.kind!=='T061_REVIEW_ONLY'||scouting.schemaVersion!==1||scouting.gameplayEnabled!==false||!Array.isArray(scouting.players)||!scouting.sources?.catalogSha256)throw Error('Capa T-061 incompatible o no declarada como revisión.');
  const ids=new Set(catalog.players.map(p=>p.playerUid)),found=new Set();
  if(scouting.players.length!==ids.size)throw Error('Cantidad de jugadores T-061 no coincide con el catálogo.');
  for(const p of scouting.players){
    if(!ids.has(p.playerUid)||found.has(p.playerUid))throw Error('Jugador ajeno o duplicado en T-061.');
    const original=catalog.players.find(c=>c.playerUid===p.playerUid);
    if(p.name!==original.name||p.teamId!==original.sourceTeamId)throw Error('Identidad T-061 no coincide con el roster canónico.');
    if(p.ovrReview?.value!==null&&(!Number.isInteger(p.ovrReview?.value)||p.ovrReview.value<50||p.ovrReview.value>99))throw Error('OVR fuera de escala.');
    found.add(p.playerUid);
  }
  return true;
}
export function makeScoutingMatch({matchId,catalog,scouting,observedPitches=null,physicalData=null,positionsData=null,homeTeamId,awayTeamId,regulationInnings=1,positioningRules='B258',experimentalBullpen=false,pitcherRolesData=null,automaticTimePlay=false,automaticRetouchAppeal=false}={}){
  if(pitcherRolesData&&(pitcherRolesData.kind!=='B2512_PITCHER_ROLES_PROVISIONAL'||pitcherRolesData.schemaVersion!==1||pitcherRolesData.gameplayEnabled!==false))throw Error('Referencia de roles de lanzadores B2.5.12 inválida.');
  if(!['B257','B258','B259'].includes(positioningRules))throw Error('Norma posicional de exhibición desconocida.');
  validateScoutingBundle(catalog,scouting);
  if(physicalData)validatePhysicalBundle(catalog,scouting,physicalData);
  if(positionsData){if(!physicalData)throw Error('B2.5.7: posiciones requieren atributos físicos.');validatePositionReferences(catalog,positionsData);}
  if(homeTeamId===awayTeamId)throw Error('Debes escoger dos equipos distintos.');
  const byId=new Map(scouting.players.map(p=>[p.playerUid,p]));
  const makeTeam=(id)=>{
    const t=catalog.teams.find(x=>x.id===id);
    if(!t)throw Error('Equipo inexistente en catálogo canónico.');
    const candidates=catalog.players.filter(p=>p.sourceTeamId===id).map(p=>byId.get(p.playerUid));
    const byConfidence=(a,b)=>(b.partialAttributesConfidence??0)-(a.partialAttributesConfidence??0)||a.name.localeCompare(b.name,'es');
    const eligibleBatters=candidates.filter(p=>!p.protectedDecision&&p.type!=='P'&&intAttr(p,batKeys)).sort(byConfidence);
    const eligiblePitchers=candidates.filter(p=>!p.protectedDecision&&p.type==='P'&&intAttr(p,pitcherKeys)).sort(byConfidence);
    const roles=pitcherRolesData?.players||null;
    const roleOf=p=>roles?.[p.playerUid]?.classification||'ROLE_UNKNOWN';
    const starters=eligiblePitchers.filter(p=>roleOf(p)==='STARTER_PROTECTED');
    const unknown=eligiblePitchers.filter(p=>roleOf(p)==='ROLE_UNKNOWN');
    const pitcher=roles?(starters[0]||unknown[0]||eligiblePitchers[0]):eligiblePitchers[0];
    const draft=positionsData&&pitcher?buildPositionAwareLineup({candidates:eligibleBatters,pitcherUid:pitcher.playerUid,physicalData,positionReferences:positionsData,positioningRules:positioningRules==='B259'?'B258':positioningRules}):null;
    const batters=draft?[...draft.lineup].sort(byConfidence):eligibleBatters.slice(0,9);
    if(batters.length!==9||!pitcher)throw Error('No hay nueve bateadores y un lanzador con datos suficientes para este equipo.');
    // Solo una selección jugable de LAB. No es la nómina oficial ni certifica elegibilidad.
    // El tamaño del bullpen se deriva de los puestos disponibles, nunca de un cupo fijo.
    const bench=experimentalBullpen?eligibleBatters.filter(p=>!batters.some(x=>x.playerUid===p.playerUid)).slice(0,8):[];
    const reliefCapacity=DAILY_ROSTER_LIMIT_B2511-1-batters.length-bench.length;
    // No utilizar como relevistas los abridores identificados por evidencia existente.
    // Los de rol incierto siguen siendo una opción marcada, sin inventar una rotación.
    const bullpenCandidates=roles?eligiblePitchers.filter(p=>p.playerUid!==pitcher.playerUid&&roleOf(p)==='RELIEVER_REFERENCE')
      :eligiblePitchers.filter(p=>p.playerUid!==pitcher.playerUid);
    const reliefPitchers=experimentalBullpen?bullpenCandidates.slice(0,reliefCapacity):[];
    const protectedRotation=roles?starters.filter(p=>p.playerUid!==pitcher.playerUid).map(p=>p.playerUid):[];
    const uncertainExcluded=roles?eligiblePitchers.filter(p=>p.playerUid!==pitcher.playerUid&&roleOf(p)==='ROLE_UNKNOWN').map(p=>p.playerUid):[];
    const dailyRoster=experimentalBullpen?[...batters.map(p=>p.playerUid),pitcher.playerUid,...bench.map(p=>p.playerUid),...reliefPitchers.map(p=>p.playerUid)]:[];
    return {team:{teamUid:t.teamUid,name:t.name,lineup:batters.map(p=>({playerUid:p.playerUid,name:p.name})),pitcherUid:pitcher.playerUid},batters,pitcher,reliefPitchers,protectedRotation,uncertainExcluded,bench,dailyRoster,alignment:draft?.alignment};
  };
  const home=makeTeam(homeTeamId),away=makeTeam(awayTeamId);
  const result=createMatch({matchId,home:home.team,away:away.team,regulationInnings,automaticRunnerExtras:true});
  // B259: cada exhibición nueva obtiene una semilla reproducible a partir del ID,
  // para evitar que todos los equipos repitan secuencias idénticas de batazos.
  // No altera la semilla de partidas B258/B257 ni de guardados antiguos.
  if(positioningRules==='B259'){
    let seed=2166136261;
    for(const ch of matchId)seed=Math.imul(seed^ch.charCodeAt(0),16777619)>>>0;
    result.rngState=seed||1;
  }
  const batters={},pitchers={},playerOVR={},pitcherNames={};
  for(const p of [...home.batters,...away.batters,...home.bench,...away.bench]){
    batters[p.playerUid]=Object.fromEntries(batKeys.map(k=>[k,p.partialAttributes[k]]));
    playerOVR[p.playerUid]=p.ovrReview.value;
  }
  for(const p of [home.pitcher,away.pitcher,...home.reliefPitchers,...away.reliefPitchers]){
    pitchers[p.playerUid]={...Object.fromEntries(pitcherKeys.map(k=>[k,p.partialAttributes[k]])),
      ...(Number.isInteger(p.partialAttributes.resistencia)&&p.partialAttributes.resistencia>=0&&p.partialAttributes.resistencia<=100?{resistencia:p.partialAttributes.resistencia}:{})};
    pitcherNames[p.playerUid]=p.name;
    playerOVR[p.playerUid]=p.ovrReview.value;
  }
  // Referencias descriptivas heredadas V3.3: NO autorizan velocidad instantánea ni
  // modifican probabilidades, resultados o repertorios de decisiones protegidas.
  const pitchReferences={};
  if(observedPitches?.kind==='B251_OBSERVED_UNVERIFIED_REFERENCE'&&observedPitches.schemaVersion===1&&observedPitches.gameplayApproved===false){
    for(const pitcher of [home.pitcher,away.pitcher,...home.reliefPitchers,...away.reliefPitchers]){
      const ref=observedPitches.pitchers?.[pitcher.playerUid];
      if(pitcher.protectedDecision||!ref||ref.playerName!==pitcher.name||ref.teamId!==pitcher.teamId||ref.totalObserved<30||!Array.isArray(ref.pitches))continue;
      const pitches=ref.pitches.filter(x=>['FF','FT','SI','SL','CH','CU','FC','FS','KC','ST','SV','EP','KN','FO'].includes(x.code)&&typeof x.name==='string'&&x.name.length<80&&Number.isFinite(x.meanMph)&&x.meanMph>=55&&x.meanMph<=110&&Number.isInteger(x.observedN)&&x.observedN>=5&&Number.isFinite(x.observedUsagePct)&&x.observedUsagePct>=0&&x.observedUsagePct<=100);
      if(pitches.length)pitchReferences[pitcher.playerUid]={source:'V33_OBSERVED_UNVERIFIED',totalObserved:ref.totalObserved,pitches:pitches.map(x=>({...x}))};
    }
  }
  const physicalProfiles=physicalData?Object.fromEntries([...home.batters,...away.batters,...home.bench,...away.bench,home.pitcher,away.pitcher,...home.reliefPitchers,...away.reliefPitchers].map(p=>[p.playerUid,physicalSnapshot(physicalData,p.playerUid)])):null;
  const defensiveAlignments=physicalProfiles?{
    home:home.alignment||makeDefensiveAlignment({lineup:home.team.lineup,pitcherUid:home.pitcher.playerUid,physicalProfiles}),
    away:away.alignment||makeDefensiveAlignment({lineup:away.team.lineup,pitcherUid:away.pitcher.playerUid,physicalProfiles})
  }:null;
  result.scouting={...(experimentalBullpen&&positionsData&&physicalProfiles?{
    doubleSwitchB2518:{model:DOUBLE_SWITCH_MODEL_B2518,simulationOnly:true,officialRoster:false,dhRequiredLost:true},
    advancedSubB2517:{model:ADVANCED_SUB_MODEL_B2517,simulationOnly:true,officialRoster:false,
      pending:{home:[],away:[]},dh:{home:{active:true,pitcherSlot:null,starterUid:defensiveAlignments.home.roleToUid.DH},away:{active:true,pitcherSlot:null,starterUid:defensiveAlignments.away.roleToUid.DH}}},
    managerAIB2514:{model:MANAGER_AI_MODEL_B2514,simulationOnly:true,officialRoster:false,
      policy:'MANAGER_USER_CONTROLLED_T061_B2514',enabled:{home:false,away:false}},
    substitutionB2513:{model:SUBSTITUTION_MODEL_B2513,simulationOnly:true,officialRoster:false,
      positionReferenceHash:positionsData.source.sha256,dhPolicy:'DH_REMAINS_DH_NO_ROLE_SWAP',
      names:Object.fromEntries([home,away].flatMap(team=>[...team.batters,...team.bench].map(p=>[p.playerUid,p.name]))),
      secondaryPositions:Object.fromEntries([home,away].flatMap(team=>[...team.batters,...team.bench].map(p=>
        [p.playerUid,[...(positionsData.players[p.playerUid]?.secondaryPositions||[])]])))}
  }:{}),...(experimentalBullpen&&pitcherRolesData?{
    pitcherUseB2512:{model:ROLE_MODEL_B2512,rules:PITCHER_RULES_B2512,simulationOnly:true,officialRoster:false,
      protectedRotation:{home:home.protectedRotation,away:away.protectedRotation},
      uncertainExcluded:{home:home.uncertainExcluded,away:away.uncertainExcluded},
      roles:Object.fromEntries([home.pitcher,...home.reliefPitchers,away.pitcher,...away.reliefPitchers,...home.protectedRotation.map(uid=>({playerUid:uid})),...away.protectedRotation.map(uid=>({playerUid:uid})),...home.uncertainExcluded.map(uid=>({playerUid:uid})),...away.uncertainExcluded.map(uid=>({playerUid:uid}))].map(p=>[p.playerUid,pitcherRolesData.players[p.playerUid]]).filter(([,v])=>!!v)),
      sourceHashes:pitcherRolesData.sourceHashes,
      crossGameFatigueEnabled:false}
  }:{}),...(experimentalBullpen?{
    bullpenB2511:{model:BULLPEN_MODEL_B2511,home:home.reliefPitchers.map(x=>x.playerUid),away:away.reliefPitchers.map(x=>x.playerUid),simulationOnly:true,officialRoster:false},
    dailyRosterB2511:{model:DAILY_ROSTER_MODEL_B2511,limit:DAILY_ROSTER_LIMIT_B2511,
      home:home.dailyRoster,away:away.dailyRoster,
      bench:{home:home.bench.map(x=>x.playerUid),away:away.bench.map(x=>x.playerUid)},
      blocked:{home:{},away:{}},simulationOnly:true,officialRoster:false,
      importEligibility:'NOT_VERIFIED_T061_LAB_ONLY'}
  }:{}),...(positioningRules==='B259'&&positionsData?{defensiveDecisionModel:DEFENSIVE_DECISIONS_B259,...(automaticTimePlay?{timePlayModel:TIME_PLAY_MODEL_B2526}:{}),...(automaticRetouchAppeal?{retouchAppealModel:RETOUCH_APPEAL_MODEL_B2527}:{})}:{}),pitchReferences,...(defensiveAlignments?{defensiveAlignments,defensivePositioningModel:positionsData?(positioningRules!=='B257'?POSITION_MODEL_B258:POSITION_MODEL_B257):'B256_POSITIONING_EXPERIMENTAL_v1',...(positionsData?{positionReferenceHash:positionsData.source.sha256}:{})}:{}),...(physicalProfiles?{physicalProfiles,physicalModel:'B255_PROXIES_v1',physicalSourceHashes:physicalData.sourceHashes}:{}) ,mode:SCOUTING_MODE,revision:'T061_B25_EXPERIMENTAL_v1',sourceCsvSha256:scouting.sources.t061CsvSha256,
    batters,pitchers,playerOVR,pitcherNames,limitations:['OVR SOLO CONSULTA','VELOCIDAD DESCONOCIDA','REPERTORIO DESCONOCIDO','CONTACTO Y FILDEO FICTICIOS PROVISIONALES','NO CALIBRADO LIDOM','NO CAREER GAMEPLAY']};
  assertValidMatch(result);
  return result;
}
