import {isYoungOrDraftRookie,readManagerProfile} from '../core/manager-profile.js';
import {isCareerFieldingModel,validCareerFielding} from '../engine/career-fielding.js';
import {isCareerStealStrategy} from '../engine/career-steal-strategy.js';
import {CAREER_HIT_ADVANCE_MODEL} from '../engine/career-hit-advances.js';
import {isCareerStealModel} from '../engine/career-steal-ratings.js';
import {isPilotPitchSource,repertoirePilotForGame,repertoirePilotForMode,repertoirePilotForOffense} from '../engine/career-repertoires.js';
import {CAREER_OFFENSE_MODEL} from '../engine/career-offense.js';
import {CAREER_ATTRIBUTE_GAME,CAREER_ATTRIBUTE_MODEL} from '../engine/career-attributes-b105.js';
import {buildMatchDynamicRatingsMap,OFFICIAL_ATTRIBUTE_GAME,OFFICIAL_ATTRIBUTE_MODE,OFFICIAL_ATTRIBUTE_MODEL,officialRating} from '../engine/career-attributes-official.js';
import {EXPANDED_ATTRIBUTE_GAME,EXPANDED_ATTRIBUTE_MODE,EXPANDED_ATTRIBUTE_MODEL} from '../engine/career-attributes-b107.js';
import {applyMatchAction,battingSide,fieldingSide,CAREER_PITCHING_DECISIONS_B93,createMatch,validateMatch} from '../engine/match-engine.js';
import {DEMO_PITCH_TYPES} from '../engine/pitch-model.js';
import {CAREER_BUNT_CALLS,canCallCareerBunt,canCallHitAndRun,canIssueCareerIntentionalWalk,
  canVisitCareerPitcher,careerMoundVisitStatus,validCareerGameTactics} from '../engine/career-game-tactics.js';
import {autoStepB2510} from '../engine/auto-simulation-b2510.js';
import {detectReviewablePlay,REPLAY_INITIAL_CHALLENGES,resolveReplayChallenge} from '../engine/replay-challenge.js';
import {buildBoxScore} from '../scoring/box-score.js';
import {FIELD_ROLES} from '../engine/defensive-alignment.js';
import {battingLineupForDate,canBatAtPosition,editBattingLineup,lineupIsValid} from './batting-lineups.js';
import {completeCareerRosters} from './automatic-rosters.js';
import {inheritDailyRosterForDate} from './daily-roster-sticky.js';
import {checkGamePreparation} from './game-preparation.js';
import {suggestStartingPitcher} from './starter-proposal.js';
import {careerPitcherRole} from './career-pitcher-roles.js';
import {editStartingPitcher,hasShortStarterRest,starterRest} from './starting-rotation.js';
import {HIGH_FATIGUE,careerPitchingStamina,careerPitchingWorkload,pitchingFatigue} from './pitching-workload.js';
import {editDatedRoster,rosterForRound} from './roster-planning.js';
import {careerStealDecisions,careerStealOptions,chooseCareerSteal,validCareerBaserunning} from './career-baserunning.js';
import {careerPitcherCondition,careerPitchingStaff,careerReliefOptions,careerThreeBatterStatus,changeCareerPitcher,openCareerBullpens,selectBullpenRelieverByRole,validCareerPitching} from './career-bullpen.js';
import {createBullpenWarmupController} from './live-bullpen-warmup.js';
import {careerBench,careerBenchOptions,validCareerBench} from './career-bench.js';
import {teamForRosterDate,usesReentryRoster} from './reentry-membership.js';
import {buildMatchMoraleMap} from './player-morale.js';
import {playerMedicalStatus} from './medical-engine.js';
import {injuryForDay} from './injuries.js';
import {advanceRotationAfterGame,getStartingRotation,pitcherRealtimeStamina} from './pitching-manager.js';
import {syncPitcherEnergyState} from './pitcher-energy.js';
import {readTacticalInstructionsForDate} from './bench-coach.js';
import {umpireCrewForMatch} from './umpires.js';
import {DEFENSIVE_FORMATIONS,VALID_DEFENSIVE_FORMATIONS,normalizeFormationSetup} from '../engine/defensive-positioning.js';
import {ABS_INITIAL_CHALLENGES} from '../engine/abs-challenge.js';
import {calculateGameBoxOffice} from './box-office.js';
import {infrastructureBonuses} from './club-infrastructure.js';
import {parkFactorsForGame} from './stadiums.js';
import {resumeSuspendedMatchState} from './weather-reschedule.js';

const model='CAREER_GAME_B831';
const previousOffenseModel='CAREER_GAME_B6111';
const plannedBullpenModel='CAREER_GAME_B693';
const situationalBullpenModel='CAREER_GAME_B692';
const runsBullpenModel='CAREER_GAME_B691';
const fullRoundModel='CAREER_REGULAR_B63';
const previousModel='CAREER_REGULAR_B62';
const originalModel='CAREER_REGULAR_B61';
const sides=['away','home'];
const includesTeam=(game,uid)=>game.awayTeamUid===uid||game.homeTeamUid===uid;

export function careerFixture(career,date,gameId){
  const round=career?.universe.rosterCalendar?.find(day=>day.date===date);
  const fixture=round?.games.find(game=>gameId?game.gameId===gameId:includesTeam(game,career.manager.currentTeamUid));
  return fixture?datedFixture(round,fixture):null;
}

const datedFixture=({date,round,week},game)=>({...game,date,round,week});

export function careerResult(career,date,season=career?.universe.seasonLabel){
  return career?.universe.games.find(result=>result.date===date&&result.season===season
    &&sides.some(side=>result.match.teams[side].teamUid===career.manager.currentTeamUid));
}

export function careerMatchId(game){
  // El núcleo conserva su formato de identificadores. El registro de carrera vive en otro almacén.
  const base=`lab-career-${game.date}-${game.awayTeamUid}-${game.homeTeamUid}`;
  return game.doubleheaderGame>=2?`${base}-g${game.doubleheaderGame}`:base;
}

export function careerSeasonResults(career){
  return new Map((career?.universe.games??[]).filter(game=>game.season===career.universe.seasonLabel)
    .map(result=>[result.match.matchId,result]));
}

function participants(match){
  if(match?.compacted===true&&Array.isArray(match.compactedParticipants)){
    return new Set(match.compactedParticipants);
  }
  return new Set([
    ...sides.flatMap(side=>[match.teams[side].pitcherUid,...match.teams[side].initialLineup.map(p=>p.playerUid)]),
    ...match.events.filter(event=>event.type==='PITCHER_CHANGED').map(event=>event.newPitcherUid),
    ...match.events.filter(event=>event.type==='CAREER_PLAYER_SUBSTITUTED').map(event=>event.toUid)
  ]);
}

function matchSeed(id){
  let seed=2166136261;
  for(const char of id)seed=Math.imul(seed^char.charCodeAt(0),16777619);
  return (seed>>>0)||1;
}

function prepareTeam(career,teamUid,fixture,reviewByUid,alreadyPlayed){
  const {date}=fixture;
  // Los helpers trabajan con la franquicia activa. La copia nunca se guarda.
  let plan={...career,manager:{...career.manager,currentTeamUid:teamUid}};
  const club=plan.teams[teamUid];
  const unavailable=club.candidatePlayerUids.filter(uid=>alreadyPlayed.has(uid));
  if(unavailable.length){
    if(usesReentryRoster(fixture)){
      const daily=rosterForRound(club,fixture,plan).dailyRosterUids;
      for(const playerUid of unavailable.filter(uid=>daily.includes(uid))){
        plan=editDatedRoster(plan,plan.universe.rosterCalendar,date,{list:'daily',playerUid,included:false},{bypassWeeklyLock:true});
      }
    }else{
      const week=rosterForRound(club,fixture,plan).weeklyRosterUids;
      for(const playerUid of unavailable.filter(uid=>week.includes(uid))){
        plan=editDatedRoster(plan,plan.universe.rosterCalendar,date,{list:'weekly',playerUid,included:false},{bypassWeeklyLock:true});
      }
    }
    const before=plan.teams[teamUid];
    plan={...plan,teams:{...plan.teams,[teamUid]:{...before,
      candidatePlayerUids:before.candidatePlayerUids.filter(uid=>!alreadyPlayed.has(uid))}}};
  }
  const assigned=plan.teams[teamUid].rosterPlan?.startingPitchers?.[date];
  if(teamUid!==career.manager.currentTeamUid&&assigned){
    const aiTeam=plan.teams[teamUid];
    const aiStamina=pitcherRealtimeStamina(plan,aiTeam,assigned,date);
    const aiWorkload=careerPitchingWorkload(plan,aiTeam,date);
    const aiArrival=pitchingFatigue(aiWorkload,date,assigned,day=>careerPitchingStamina(plan,plan.players[assigned],day)).arrival;
    const shortRest=hasShortStarterRest(starterRest(aiTeam.rosterPlan?.startingPitchers??{},date,assigned));
    if(careerPitcherRole(assigned)==='CP'||aiArrival>=HIGH_FATIGUE||(aiStamina?.pct??100)<72||shortRest){
      plan=editStartingPitcher(plan,date,null);
    }
  }
  const before=plan.teams[teamUid];
  const automatic=!checkGamePreparation(before,plan.players,fixture,reviewByUid,plan).ready;
  if(automatic){
    // Si la franquicia definió su diario o tiene uno previo, heredamos quirúrgicamente y limpiamos lesionados.
    if(!Object.hasOwn(before.rosterPlan?.daily??{},date)){
      if(teamUid===career.manager.currentTeamUid){
        plan=inheritDailyRosterForDate(plan,date,{teamUid,reviewByUid}).career;
      }else{
        plan=completeCareerRosters(plan,{date,reviewByUid}).career;
      }
    }
    const curCheck=plan.teams[teamUid];
    const curDaily=curCheck.rosterPlan?.daily?.[date]??[];
    const cleanDaily=curDaily.filter(uid=>!injuryForDay(curCheck,uid,date,plan));
    if(cleanDaily.length!==curDaily.length){
      const curSp=curCheck.rosterPlan?.startingPitchers?.[date];
      const nextSps={...(curCheck.rosterPlan?.startingPitchers??{})};
      if(curSp&&injuryForDay(curCheck,curSp,date,plan))delete nextSps[date];
      const curLu=curCheck.rosterPlan?.battingLineups?.[date];
      const nextLus={...(curCheck.rosterPlan?.battingLineups??{})};
      if(Array.isArray(curLu)){
        nextLus[date]=curLu.map(s=>s?.playerUid&&injuryForDay(curCheck,s.playerUid,date,plan)?{...s,playerUid:null}:s);
      }
      plan={...plan,teams:{...plan.teams,[teamUid]:{...curCheck,rosterPlan:{
        ...curCheck.rosterPlan,
        daily:{...(curCheck.rosterPlan?.daily??{}),[date]:cleanDaily},
        startingPitchers:nextSps,
        battingLineups:nextLus
      }}}};
      plan=completeCareerRosters(plan,{date,reviewByUid}).career;
    }
    if(teamUid===career.manager.currentTeamUid&&Array.isArray(plan.teams[teamUid].generalLineup)&&plan.teams[teamUid].generalLineup.length===9
      &&battingLineupForDate(plan.teams[teamUid],date).every(s=>!s.playerUid)){
      const curTeam=plan.teams[teamUid];
      const dailyList=curTeam.rosterPlan?.daily?.[date]??[];
      const dailySet=new Set(dailyList);
      const seeded=curTeam.generalLineup.map(s=>({
        position:s.position,
        playerUid:s.playerUid&&dailySet.has(s.playerUid)&&!injuryForDay(curTeam,s.playerUid,date,plan)?s.playerUid:null
      }));
      if(lineupIsValid(seeded,dailyList,teamForRosterDate(plan,curTeam,fixture),plan.players)){
        plan={...plan,teams:{...plan.teams,[teamUid]:{...curTeam,rosterPlan:{...curTeam.rosterPlan,battingLineups:{...curTeam.rosterPlan?.battingLineups,[date]:seeded}}}}};
      }
    }
    plan=editBattingLineup(plan,date,{type:'fill',useCareerRatings:true});
    const curAiTeam=plan.teams[teamUid];
    const rotList=getStartingRotation(plan,teamUid,date).rotationUids;
    const dailySet=new Set(curAiTeam.rosterPlan?.daily?.[date]??[]);
    const aiWorkload=careerPitchingWorkload(plan,curAiTeam,date);
    const startersMap=curAiTeam.rosterPlan?.startingPitchers??{};
    const restedRotStarter=rotList.find(spUid=>{
      if(!spUid||!dailySet.has(spUid)||injuryForDay(curAiTeam,spUid,date,plan))return false;
      if(hasShortStarterRest(starterRest(startersMap,date,spUid)))return false;
      const arr=pitchingFatigue(aiWorkload,date,spUid,day=>careerPitchingStamina(plan,plan.players[spUid],day)).arrival;
      const pct=pitcherRealtimeStamina(plan,curAiTeam,spUid,date)?.pct??100;
      return arr<HIGH_FATIGUE&&pct>=72;
    });
    const suggestion=restedRotStarter?{playerUid:restedRotStarter}:suggestStartingPitcher(plan,date);
    if(suggestion)plan=editStartingPitcher(plan,date,suggestion.playerUid);
  }
  const team=teamForRosterDate(plan,plan.teams[teamUid],fixture);
  const {pending}=checkGamePreparation(team,plan.players,fixture,reviewByUid,plan);
  if(pending.length)throw Error(`${team.name}. ${pending.map(issue=>issue.message).join(' ')}`);
  const pitcherUid=team.rosterPlan.startingPitchers[date];
  const lineup=battingLineupForDate(team,date).map(({position,playerUid})=>({position,playerUid,name:plan.players[playerUid].name}));
  return {automatic,teamUid,name:team.name,pitcherUid,pitcherName:plan.players[pitcherUid].name,
    pitchingStaff:careerPitchingStaff(plan,team,date,pitcherUid,{includeFatigued:!automatic&&teamUid===career.manager.currentTeamUid}),
    lineup,bench:teamUid===career.manager.currentTeamUid?careerBench(plan,team,date,lineup):[]};
}

export function prepareCareerGame(career,date,reviewByUid){
  const fixture=careerFixture(career,date);
  if(!fixture)throw Error('Elige un partido de tu franquicia en el calendario actual.');
  return prepareFixture(career,fixture,reviewByUid);
}

export function prepareFixtureForOnline(career,fixture,reviewByUid){
  if(!fixture?.homeTeamUid||!fixture?.awayTeamUid||!fixture?.date){
    throw Error('Partido inválido para preparar duelo online.');
  }
  const alreadyPlayed=new Set();
  const clubs=Object.fromEntries(sides.map(side=>{
    const uid=fixture[`${side}TeamUid`];
    return [side,prepareTeam(career,uid,fixture,reviewByUid,alreadyPlayed)];
  }));
  return {fixture,clubs};
}

function prepareFixture(career,fixture,reviewByUid){
  const results=careerSeasonResults(career);
  if(results.has(careerMatchId(fixture)))throw Error('Este partido ya tiene un resultado guardado.');
  const alreadyPlayed=new Set();
  if(!fixture.doubleheader){
    const season=career.universe.seasonLabel;
    const extras=career.universe.regularClosures?.[season]?.games??[];
    const semifinal=career.universe.roundRobin?.[season]?.games??[];
    const semifinalExtras=career.universe.roundRobinClosures?.[season]?.games??[];
    const finals=career.universe.finalSeries?.[season]?.games??[];
    for(const result of [...results.values(),...extras,...semifinal,...semifinalExtras,...finals]){
      if(result.date!==fixture.date)continue;
      for(const uid of participants(result.match))alreadyPlayed.add(uid);
    }
  }
  const clubs=Object.fromEntries(sides.map(side=>{
    const uid=fixture[`${side}TeamUid`];
    return [side,prepareTeam(career,uid,fixture,reviewByUid,alreadyPlayed)];
  }));
  return {fixture,clubs};
}

export function playCareerGame(career,date,reviewByUid){
  return simulateFixture(career,prepareCareerGame(career,date,reviewByUid));
}

export function playCareerRound(career,date,reviewByUid){
  const round=career?.universe.rosterCalendar?.find(day=>day.date===date);
  if(!round)throw Error('Elige una jornada con partidos en el calendario actual.');
  const results=careerSeasonResults(career);
  const pending=round.games.map(game=>datedFixture(round,game)).filter(game=>!results.has(careerMatchId(game)));
  if(!pending.length)throw Error('Esta jornada ya está completa.');
  let updated=career;
  for(const fixture of pending){
    updated=simulateFixture(updated,prepareFixture(updated,fixture,reviewByUid));
  }
  return updated;
}

export async function playCareerRoundAsync(career,date,reviewByUid){
  const round=career?.universe.rosterCalendar?.find(day=>day.date===date);
  if(!round)throw Error('Elige una jornada con partidos en el calendario actual.');
  const results=careerSeasonResults(career);
  const pending=round.games.map(game=>datedFixture(round,game)).filter(game=>!results.has(careerMatchId(game)));
  if(!pending.length)throw Error('Esta jornada ya está completa.');
  let updated=career;
  for(const fixture of pending){
    updated=simulateFixture(updated,prepareFixture(updated,fixture,reviewByUid));
    await new Promise(resolve=>setTimeout(resolve,0));
  }
  return updated;
}

export function simulatePostRegularGame(career,fixture,reviewByUid,played){
  if(played){
    if(played.match?.status!=='FINISHED'||played.match.matchId!==careerMatchId(fixture)
      ||played.date!==fixture.date||played.season!==career.universe.seasonLabel)
      throw Error('El resultado no corresponde al partido pendiente.');
    return played;
  }
  return createPostRegularGameSession(career,fixture,reviewByUid).advance('finish');
}

export function createPostRegularGameSession(career,fixture,reviewByUid){
  let prepared=career;
  if(!usesReentryRoster(fixture)){
    // Los selectores de roster requieren una fecha. Solo la copia recibe el desempate.
    const {date,week,round,...game}=fixture;
    prepared={...career,universe:{...career.universe,
      rosterCalendar:[...career.universe.rosterCalendar,{date,week,round,games:[game]}]}};
  }
  return createCareerGameSession(prepared,prepareFixture(prepared,fixture,reviewByUid));
}

export function prepareFixtureForMatchday(career,fixture,reviewByUid=new Map()){
  if(!fixture?.date)throw Error('Elige un partido válido para preparar la previa.');
  let working=career;
  const hasDateInCalendar=Array.isArray(career?.universe?.rosterCalendar)
    &&career.universe.rosterCalendar.some(day=>day.date===fixture.date);
  if(!usesReentryRoster(fixture)&&!hasDateInCalendar){
    const {date,week,round,...game}=fixture;
    working={...career,universe:{...career.universe,
      rosterCalendar:[...career.universe.rosterCalendar,{date,week,round,games:[game]}]}};
  }
  const ownTeamUid=working.manager?.currentTeamUid;
  const ownClub=working.teams?.[ownTeamUid];
  let prepCareer=working;
  const ownClubForDate=ownClub?teamForRosterDate(working,ownClub,fixture):null;
  const hasExplicitDaily=Boolean(ownClub&&Array.isArray(ownClub.rosterPlan?.daily?.[fixture.date])&&ownClub.rosterPlan.daily[fixture.date].length);
  if(ownClub&&!hasExplicitDaily){
    prepCareer=inheritDailyRosterForDate(working,fixture.date,{teamUid:ownTeamUid,reviewByUid}).career;
  }else if(ownClub&&Array.isArray(ownClub.rosterPlan?.daily?.[fixture.date])){
    const cleanDaily=ownClub.rosterPlan.daily[fixture.date].filter(uid=>!injuryForDay(ownClub,uid,fixture.date,working));
    if(cleanDaily.length!==ownClub.rosterPlan.daily[fixture.date].length){
      const cleanLineup=Array.isArray(ownClub.rosterPlan?.battingLineups?.[fixture.date])
        ?ownClub.rosterPlan.battingLineups[fixture.date].map(s=>injuryForDay(ownClub,s.playerUid,fixture.date,working)?{...s,playerUid:null}:s)
        :ownClub.rosterPlan?.battingLineups?.[fixture.date];
      prepCareer={
        ...working,
        teams:{
          ...working.teams,
          [ownTeamUid]:{
            ...ownClub,
            rosterPlan:{
              ...ownClub.rosterPlan,
              daily:{...ownClub.rosterPlan.daily,[fixture.date]:cleanDaily},
              ...(cleanLineup?{battingLineups:{...ownClub.rosterPlan.battingLineups,[fixture.date]:cleanLineup}}:{})
            }
          }
        }
      };
    }
  }
  const prepared=prepareFixture(prepCareer,fixture,reviewByUid);
  let workingCareer=prepCareer;
  const activeClub=prepCareer.teams?.[ownTeamUid];
  if(activeClub&&(!Array.isArray(activeClub.rosterPlan?.daily?.[fixture.date])||!activeClub.rosterPlan.daily[fixture.date].length)){
    workingCareer=completeCareerRosters(prepCareer,{date:fixture.date,reviewByUid}).career;
  }
  return {fixture:prepared.fixture,clubs:prepared.clubs,workingCareer};
}

function simulateFixture(career,{fixture,clubs}){
  return recordCareerGame(career,createCareerGameSession(career,{fixture,clubs}).advance('finish'));
}

export function recordCareerGame(career,result){
  if(result?.match?.status!=='FINISHED'||result.season!==career.universe.seasonLabel
    ||!career.universe.rosterCalendar.some(day=>day.date===result.date
      &&day.games.some(game=>careerMatchId({...game,date:day.date})===result.match.matchId))
    ||careerSeasonResults(career).has(result.match.matchId))
    throw Error('El partido no se puede guardar en este calendario.');
  let next={...career,universe:{...career.universe,games:[...career.universe.games,result]}};
  for(const side of sides){
    const t=result.match.teams?.[side];
    if(t?.teamUid&&t?.pitcherUid)next=advanceRotationAfterGame(next,t.teamUid,t.pitcherUid);
  }
  return syncPitcherEnergyState(next,result.date);
}

export function createCareerGameSession(career,{fixture,clubs,resumeState=null}){
  const id=careerMatchId(fixture);
  const repertoire=repertoirePilotForMode(career.universe.attributeSimulation);
  const official=career.universe.attributeSimulation===OFFICIAL_ATTRIBUTE_MODE;
  const expanded=career.universe.attributeSimulation===EXPANDED_ATTRIBUTE_MODE;
  const calibrated=career.universe.attributeSimulation===true;
  const {currentTeamUid:teamUid,stealStrategy:style}=career.manager;
  const stealStrategy=includesTeam(fixture,teamUid)&&isCareerStealStrategy(style)&&style!=='balanced'?{teamUid,style}:null;
  const teams=Object.fromEntries(sides.map(side=>{
    const {bench,...team}=clubs[side];
    return [side,team];
  }));
  const careerMorale=buildMatchMoraleMap(career,[fixture.awayTeamUid,fixture.homeTeamUid]);
  if(careerMorale){
    for(const tUid of [fixture.awayTeamUid,fixture.homeTeamUid]){
      const club=career.teams?.[tUid];
      for(const uid of club?.candidatePlayerUids??[]){
        const med=playerMedicalStatus(club,uid,fixture.date,career);
        if(med.status==='questionable'&&med.penaltyPct>0&&Number.isFinite(careerMorale[uid])){
          careerMorale[uid]=Math.max(0,careerMorale[uid]-Math.round(med.penaltyPct*120));
        }
      }
    }
  }
  const tacticalEntry=readTacticalInstructionsForDate(career,fixture.date,career.manager?.currentTeamUid);
  const careerTactics=tacticalEntry&&Object.keys(tacticalEntry.instructions??{}).length?{teamUid:career.manager.currentTeamUid,instructions:tacticalEntry.instructions}:null;
  const mgrProfile=readManagerProfile(career);
  const mgrMods=mgrProfile.modifiers;
  const careerManagerBoosts=(mgrProfile.backgroundId!=='equilibrado'&&includesTeam(fixture,teamUid))?{
    teamUid,
    backgroundId:mgrProfile.backgroundId,
    platoonMultiplier:mgrMods.platoonMultiplier??1,
    moundVisitControlMultiplier:mgrMods.moundVisitControlMultiplier??1,
    rookieClutchShift:mgrMods.rookieClutchShift??0,
    rookieUids:(mgrMods.rookieClutchShift??0)>0
      ?(career.teams[teamUid]?.candidatePlayerUids??[]).filter(uid=>isYoungOrDraftRookie(career.players?.[uid],career.universe?.seasonLabel))
      :[],
    baserunningSpeedMultiplier:mgrMods.baserunningSpeedMultiplier??1,
    absZoneReadBonus:mgrMods.absZoneReadBonus??0
  }:null;
  const dayGames=career.universe?.rosterCalendar?.find(d=>d.date===fixture.date)?.games??null;
  const umpireCrew=umpireCrewForMatch(fixture,{seasonLabel:career.universe?.seasonLabel??'',dayGames});
  const careerBoxOffice=calculateGameBoxOffice(career,fixture);
  const careerDynamicRatings=buildMatchDynamicRatingsMap(career,[fixture.awayTeamUid,fixture.homeTeamUid]);
  const savedSuspended=resumeState??career.universe?.weather?.suspendedGames?.[fixture.gameId]??null;
  const parkFactors=parkFactorsForGame(fixture);
  const homeInfraOffense=infrastructureBonuses(career.teams[fixture.homeTeamUid]).homeOffenseBonus;
  let state=savedSuspended
    ?{
      ...resumeSuspendedMatchState(savedSuspended,{resumedDate:fixture.date,newMatchId:id}),
      careerBoxOffice:savedSuspended.careerBoxOffice??careerBoxOffice,
      parkFactors:savedSuspended.parkFactors??parkFactors,
      ...(homeInfraOffense>0?{homeInfrastructureOffenseBonus:homeInfraOffense}:{}),
      ...(careerDynamicRatings?{careerDynamicRatings}:{}),
      ...(fixture.doubleheader?{isDoubleheader:true}:{})
    }
    :{...createMatch({matchId:id,...teams,regulationInnings:fixture.regulationInnings??9,automaticRunnerExtras:!usesReentryRoster(fixture)}),rngState:matchSeed(id),
    careerOffense:repertoire?repertoire.offense:official?OFFICIAL_ATTRIBUTE_MODEL:expanded?EXPANDED_ATTRIBUTE_MODEL:calibrated?CAREER_ATTRIBUTE_MODEL:CAREER_OFFENSE_MODEL,
    careerPitchingDecisions:CAREER_PITCHING_DECISIONS_B93,
    careerUserTeamUid:teamUid,
    umpireCrew,
    careerBoxOffice,
    parkFactors,
    ...(homeInfraOffense>0?{homeInfrastructureOffenseBonus:homeInfraOffense}:{}),
    ...(careerDynamicRatings?{careerDynamicRatings}:{}),
    ...(fixture.doubleheader?{isDoubleheader:true}:{}),
    absChallenges:{home:ABS_INITIAL_CHALLENGES,away:ABS_INITIAL_CHALLENGES},
    replayChallenges:{home:REPLAY_INITIAL_CHALLENGES,away:REPLAY_INITIAL_CHALLENGES},
    defensiveFormation:{infield:'NORMAL',outfield:'NORMAL'},
    ...(careerMorale?{careerMorale}:{}),
    ...(careerTactics?{careerTactics}:{}),
    ...(careerManagerBoosts?{careerManagerBoosts}:{}),
    ...(stealStrategy?{careerStealStrategy:stealStrategy}:{}),
    ...(isCareerFieldingModel(career.universe.fieldingSimulation)?{careerFielding:career.universe.fieldingSimulation}:{}),
    ...(isCareerStealModel(career.universe.stealSimulation)?{careerBaserunning:career.universe.stealSimulation}:{}),
    ...(career.universe.hitAdvanceSimulation===CAREER_HIT_ADVANCE_MODEL?{careerHitAdvances:CAREER_HIT_ADVANCE_MODEL}:{})};
  const bullpens=openCareerBullpens(state);
  const stealDecision=careerStealDecisions(matchSeed(id+'/steals'));
  const ownSide=sides.find(side=>state.teams[side].teamUid===teamUid);
  const oppSide=ownSide?(ownSide==='home'?'away':'home'):null;
  const bench=ownSide?clubs[ownSide].bench:[];
  const ownWarmupOpts=(mgrMods.bullpenWarmupSpeedMultiplier??1)>1
    ?{warmupSpeedMultiplier:mgrMods.bullpenWarmupSpeedMultiplier}
    :{};
  const warmupControllers={
    home:createBullpenWarmupController(clubs.home.pitchingStaff,clubs.home.pitcherUid,ownSide==='home'?ownWarmupOpts:{}),
    away:createBullpenWarmupController(clubs.away.pitchingStaff,clubs.away.pitcherUid,ownSide==='away'?ownWarmupOpts:{})
  };
  const warmupController=ownSide?warmupControllers[ownSide]:null;
  let activeWarmupEffect=null;
  let manualRunnerSeed=matchSeed(id+'/manual-steals');
  const ownAtBat=()=>battingSide(state)===ownSide;
  const ownInField=()=>fieldingSide(state)===ownSide;
  const pitches=()=>repertoire?.sample[state.activePitchers[fieldingSide(state)]]?.pitches.map(pitch=>pitch.code)??DEMO_PITCH_TYPES;
  const remainingBullpen=(side=ownSide)=>side?bullpens[side].staff.slice(bullpens[side].index+1):[];
  const updateAiBullpenWarmup=()=>{
    if(!oppSide||state.status!=='IN_PROGRESS')return;
    const oppCtrl=warmupControllers[oppSide];
    const oppTeamUid=state.teams[oppSide].teamUid;
    const oppStaffLeft=remainingBullpen(oppSide);
    if(!oppStaffLeft.length)return;
    const oppSnap=oppCtrl.snapshot(oppStaffLeft);
    const activePitcherUid=state.activePitchers[oppSide];
    const oppOuting=bullpens[oppSide];
    const oppCond=careerPitcherCondition(state,bullpens);
    const isOppFielding=fieldingSide(state)===oppSide;
    const remPct=isOppFielding?oppCond.remainingPercent:Math.max(0,Math.round(100-((state.pitchCounts[oppSide]-oppOuting.pitchesBeforeEntry)/Math.max(1,oppOuting.index===0?90:30))*100));
    const inningEvents=state.events.filter(ev=>ev.inning===state.inning&&ev.half===(oppSide==='home'?'TOP':'BOTTOM'));
    const hitsThisInning=inningEvents.filter(ev=>ev.type==='BALL_IN_PLAY'&&ev.pitcherUid===activePitcherUid&&['SINGLE','DOUBLE','TRIPLE','HOME_RUN'].includes(ev.outcome)).length;
    const runsThisInning=inningEvents.filter(ev=>ev.type==='RUN_SCORED'&&ev.responsiblePitcherUid===activePitcherUid).length;
    const runnersOn=isOppFielding?Object.values(state.bases).filter(Boolean).length:0;
    const leadDiff=Math.abs(state.score.home-state.score.away);
    const inTrouble=remPct<=55||hitsThisInning>=2||runsThisInning>=1||(state.inning>=5&&runnersOn>=2)||(state.inning>=7&&leadDiff<=3);
    const criticalTrouble=remPct<=28||hitsThisInning>=3||runsThisInning>=2;
    const usedSet=new Set([state.teams[oppSide].pitcherUid,...state.events.filter(e=>e.type==='PITCHER_CHANGED'&&e.teamUid===oppTeamUid).flatMap(e=>[e.previousPitcherUid,e.newPitcherUid])]);
    if(inTrouble){
      const desired=criticalTrouble&&oppStaffLeft.length>=2?2:1;
      for(let slotIdx=oppSnap.activeEntries.length;slotIdx<desired;slotIdx++){
        const pool=oppStaffLeft.filter(r=>!oppSnap.byUid[r.playerUid]?.warming);
        const pick=selectBullpenRelieverByRole(pool,{inning:state.inning,score:state.score,side:oppSide,isStarterOut:oppOuting.index===0});
        if(pick){
          try{oppCtrl.startWarmup(pick.playerUid,usedSet,activePitcherUid);}catch{}
        }
      }
    }else{
      for(const entry of oppSnap.activeEntries){
        if(entry.temperature>=98){
          oppCtrl.sitDown(entry.playerUid);
        }
      }
    }
  };
  const buildCombinedWarmupSnapshot=()=>{
    const empty={maxSlots:2,slots:[null,null],byUid:{},activeEntries:[]};
    const homeSnap=warmupControllers.home.snapshot(remainingBullpen('home'));
    const awaySnap=warmupControllers.away.snapshot(remainingBullpen('away'));
    const ownSnap=ownSide==='home'?homeSnap:ownSide==='away'?awaySnap:empty;
    const oppSnap=oppSide==='home'?homeSnap:oppSide==='away'?awaySnap:empty;
    return {
      ...ownSnap,
      activeEffect:activeWarmupEffect?{...activeWarmupEffect}:null,
      own:ownSnap,
      opponent:oppSnap,
      home:homeSnap,
      away:awaySnap,
      ownSide:ownSide??null,
      oppSide,
      opponentTeamUid:oppSide?state.teams[oppSide].teamUid:null,
      opponentTeamName:oppSide?state.teams[oppSide].name:''
    };
  };
  const syncWarmupEvents=fromLen=>{
    const added=state.events.slice(fromLen);
    if(!added.length)return;
    warmupControllers.home.onEvents(added);
    warmupControllers.away.onEvents(added);
    for(const ev of added){
      if(oppSide&&ev.type==='PITCHER_CHANGED'&&ev.teamUid===state.teams[oppSide].teamUid){
        warmupControllers[oppSide].onPitcherEntered(ev.newPitcherUid);
      }
      if(activeWarmupEffect&&ownSide){
        if(ev.type==='PITCHER_CHANGED'&&ev.teamUid===teamUid&&ev.newPitcherUid!==activeWarmupEffect.pitcherUid){
          activeWarmupEffect=null;
        }else if(ev.type==='PLATE_APPEARANCE_ENDED'&&ownInField()&&state.activePitchers[ownSide]===activeWarmupEffect.pitcherUid){
          activeWarmupEffect.battersRemaining--;
          if(activeWarmupEffect.battersRemaining<=0)activeWarmupEffect=null;
        }
      }
    }
    updateAiBullpenWarmup();
  };
  const availableBenchList=()=>{
    const used=new Set(state.events.filter(event=>event.type==='CAREER_PLAYER_SUBSTITUTED').map(event=>event.toUid));
    return bench.filter(p=>!used.has(p.playerUid)).map(p=>({
      ...p,
      con:officialRating(p.playerUid,'CON')??50,
      pow:officialRating(p.playerUid,'POW')??50,
      velRun:officialRating(p.playerUid,'VEL_RUN')??50,
      fld:officialRating(p.playerUid,'FLD')??50,
      rng:officialRating(p.playerUid,'RNG')??50
    }));
  };
  let actions=0,result=null;
  let lastAbsAnimation=null;
  const buildGameResult=()=>({
    model:repertoire?repertoire.game:official?OFFICIAL_ATTRIBUTE_GAME:expanded?EXPANDED_ATTRIBUTE_GAME:calibrated?CAREER_ATTRIBUTE_GAME:model,
    date:fixture.date,season:career.universe.seasonLabel,match:state
  });
  return {
    get state(){return state;},
    get umpireCrew(){return state.umpireCrew;},
    get absChallenges(){return state.absChallenges;},
    get defensiveFormation(){return normalizeFormationSetup(state.defensiveFormation);},
    get lastAbsAnimation(){return lastAbsAnimation;},
    get pitcherCondition(){return careerPitcherCondition(state,bullpens);},
    get bullpenWarmup(){
      return buildCombinedWarmupSnapshot();
    },
    get decisions(){
      const allRelievers=remainingBullpen(ownSide);
      return {relievers:ownInField()?careerReliefOptions(state,bullpens):[],
        allRelievers,
        bullpenWarmup:buildCombinedWarmupSnapshot(),
        moundVisitStatus:careerMoundVisitStatus(state,teamUid),
        threeBatterStatus:ownSide?careerThreeBatterStatus(state,bullpens,ownSide):{allowed:true,battersFaced:0,remaining:0,finishedHalf:false,isReliever:false},
        availableBench:availableBenchList(),
        ownLineup:ownSide?state.teams[ownSide].lineup:[],
        defensiveFormation:normalizeFormationSetup(state.defensiveFormation),
        defensiveFormations:VALID_DEFENSIVE_FORMATIONS.map(id=>DEFENSIVE_FORMATIONS[id]),
        absChallenges:{...(state.absChallenges??{home:ABS_INITIAL_CHALLENGES,away:ABS_INITIAL_CHALLENGES})},
        replayChallenges:{...(state.replayChallenges??{home:REPLAY_INITIAL_CHALLENGES,away:REPLAY_INITIAL_CHALLENGES})},
        pendingReplayReview:ownSide?detectReviewablePlay(state):null,
        steals:ownAtBat()?careerStealOptions(state).map(play=>play.destination):[],
        pitches:ownInField()?pitches():[],substitutions:ownSide?careerBenchOptions(state,bench,teamUid):[],
        visit:ownInField()&&canVisitCareerPitcher(state),hitAndRun:ownAtBat()&&canCallHitAndRun(state),
        intentionalWalk:ownInField()&&canIssueCareerIntentionalWalk(state),
        bunts:ownAtBat()?CAREER_BUNT_CALLS.filter(call=>canCallCareerBunt(state,call)):[],
        pitchAround:ownInField()&&['PRE_GAME','IN_PROGRESS'].includes(state.status)&&!state.pendingContact,
        take:ownAtBat()&&['PRE_GAME','IN_PROGRESS'].includes(state.status)&&!state.pendingContact};
    },
    decide(type,value){
      if(result)throw Error('El partido ya terminó.');
      const beforeLen=state.events.length;
      if(type==='defensive-formation'&&ownSide){
        const parsed=value&&typeof value==='object'?value
          :typeof value==='string'&&value.includes(':')?{unit:value.split(':')[0],formation:value.split(':')[1]}
          :{unit:'both',formation:value};
        state=applyMatchAction(state,{type:'SET_DEFENSIVE_FORMATION',formation:parsed.formation,unit:parsed.unit});
        return result;
      }
      if(type==='bullpen-warmup'&&ownSide){
        const used=new Set([state.teams[ownSide].pitcherUid,...state.events.filter(e=>e.type==='PITCHER_CHANGED'&&e.teamUid===teamUid).flatMap(e=>[e.previousPitcherUid,e.newPitcherUid])]);
        return warmupController.startWarmup(value,used,state.activePitchers[ownSide]);
      }
      if(type==='bullpen-sit'&&ownSide){
        return warmupController.sitDown(value);
      }
      if(type==='replay-challenge'&&ownSide){
        state=resolveReplayChallenge(state,ownSide);
        return result;
      }
      if(type==='relief-injury'&&ownInField()){
        if(state.status==='PRE_GAME')state=applyMatchAction(state,{type:'START_MATCH'});
        state=changeCareerPitcher(state,bullpens,value,{injuryExemption:true});
        warmupController?.onPitcherEntered(value);
        syncWarmupEvents(beforeLen);
        return state.status==='FINISHED'?this.advance('finish'):null;
      }
      if(type==='relief'&&ownInField()){
        const warmupOutcome=warmupController?.onPitcherEntered(value)??null;
        if(warmupOutcome?.staminaPenalty>0){
          const targetEntry=bullpens[ownSide].staff.find(p=>p.playerUid===value);
          if(targetEntry){
            targetEntry.arrival=Math.min(99,(targetEntry.arrival??0)+warmupOutcome.staminaPenalty);
            if(Number.isFinite(targetEntry.stamina)){
              targetEntry.stamina=Math.max(1,targetEntry.stamina-Math.round(warmupOutcome.staminaPenalty*0.35));
            }
          }
        }
        state=changeCareerPitcher(state,bullpens,value);
        activeWarmupEffect=warmupOutcome?.modifier??null;
      }else if(type==='visit'&&ownInField())state=applyMatchAction(state,{type:'CAREER_MOUND_VISIT'});
      else if(type==='intentional-walk'&&ownInField()){
        const started=state.status==='PRE_GAME'?applyMatchAction(state,{type:'START_MATCH'}):state;
        state=applyMatchAction(started,{type:'CAREER_INTENTIONAL_WALK'});
      }
      else if(type==='call'&&ownAtBat()&&['TAKE','HIT_AND_RUN',...CAREER_BUNT_CALLS].includes(value))
        return this.advance('pitch',{careerCall:value,manageOwnSteals:false});
      else if(type==='pitch-around'&&ownInField())
        return this.advance('turn',{careerDefense:'PITCH_AROUND',manageOwnBullpen:false});
      else if(type==='steal'&&ownAtBat()){
        const {half:preHalf,inning:preInning}=state;
        const outcome=chooseCareerSteal(state,value,((Math.imul(manualRunnerSeed,1664525)+1013904223)>>>0)/4294967296);
        state=applyMatchAction(state,{type:'RUNNER_EVENT',outcome,careerDecision:'MANUAL'});
        manualRunnerSeed=(Math.imul(manualRunnerSeed,1664525)+1013904223)>>>0;
        if(state.status==='IN_PROGRESS'&&state.half===preHalf&&state.inning===preInning){
          state=autoStepB2510(state,{manageManager:false});
          const addedAbs=state.events.slice(beforeLen).findLast(ev=>ev.type==='ABS_CHALLENGE_RESOLVED');
          if(addedAbs)lastAbsAnimation=addedAbs;
        }
      }else if(type==='defensive-swap'&&ownSide){
        const next=state.status==='PRE_GAME'?applyMatchAction(state,{type:'START_MATCH'}):state;
        const {roleA,roleB}=value??{};
        state=applyMatchAction(next,{type:'CAREER_DEFENSIVE_SWAP',teamUid,roleA,roleB});
      }else if(type==='substitution'&&ownSide){
        const next=state.status==='PRE_GAME'?applyMatchAction(state,{type:'START_MATCH'}):state;
        const {kind,base,role,playerUid}=value;
        state=applyMatchAction(next,{type:'CAREER_SUBSTITUTE',kind,base,role,playerUid,bench:{teamUid,players:bench}});
      }else if(type==='rain-delay'){
        state=applyMatchAction(state,{type:'APPLY_RAIN_DELAY',minutes:value?.minutes??35});
      }else if(type==='rain-official'){
        state=applyMatchAction(state,{type:'CALL_RAIN_OFFICIAL'});
      }else if(type==='rain-suspend'){
        state=applyMatchAction(state,{type:'SUSPEND_FOR_RAIN',date:fixture.date});
      }else throw Error('Esa decisión no está disponible en este momento.');
      syncWarmupEvents(beforeLen);
      return state.status==='FINISHED'?this.advance('finish'):null;
    },
    advance(scope,{approach,target,pitchType='AUTO',manageOwnBullpen=true,manageOwnSteals=true,careerCall,careerDefense}={}){
      if(!['pitch','play','turn','half','inning','finish'].includes(scope))throw Error('Selecciona cómo avanzar el partido.');
      const {half,inning}=state;
      lastAbsAnimation=null;
      if(scope==='pitch'&&pitchType!=='AUTO'&&(!ownInField()||!pitches().includes(pitchType)))
        throw Error('Ese lanzamiento no está disponible.');
      while(!result){
        if(actions++>=3072)throw Error('El motor no pudo completar el partido dentro del límite previsto.');
        const stepStartLen=state.events.length;
        if(state.status!=='FINISHED'&&(scope==='finish'||!ownInField()||manageOwnBullpen))state=changeCareerPitcher(state,bullpens);
        const firstEvent=state.events.length;
        const outcome=scope==='finish'||!ownAtBat()||manageOwnSteals?stealDecision(state):null;
        const currentWarmupEffect=ownInField()&&activeWarmupEffect&&activeWarmupEffect.pitcherUid===state.activePitchers[ownSide]
          ?activeWarmupEffect:null;
        if(state.status!=='FINISHED'){
          const stepOpts={
            manageManager:false,
            approach:scope!=='finish'&&ownAtBat()?approach:undefined,
            target:scope!=='finish'&&ownInField()?target:undefined,
            pitchType:scope==='pitch'&&ownInField()?pitchType:'AUTO',
            careerCall,careerDefense,
            ...(currentWarmupEffect?{warmupEffect:currentWarmupEffect}:{})
          };
          if(outcome){
            const {half:preHalf,inning:preInning}=state;
            state=applyMatchAction(state,{type:'RUNNER_EVENT',outcome});
            if(state.status==='IN_PROGRESS'&&state.half===preHalf&&state.inning===preInning
              &&(outcome.startsWith('STEAL_')||outcome.startsWith('CAUGHT_STEALING_'))){
              state=autoStepB2510(state,{manageManager:false});
            }
          }else{
            state=autoStepB2510(state,stepOpts);
          }
          const addedAbs=scope!=='finish'?state.events.slice(stepStartLen).findLast(ev=>ev.type==='ABS_CHALLENGE_RESOLVED'):null;
          if(addedAbs)lastAbsAnimation=addedAbs;
        }
        syncWarmupEvents(stepStartLen);
        if(state.status==='FINISHED'){
          result=buildGameResult();
          break;
        }
        if(scope==='finish'||state.pendingContact)continue;
        if(state.inning!==inning||(scope!=='inning'&&state.half!==half))break;
        const events=state.events.slice(firstEvent);
        if(scope==='pitch'&&events.some(event=>['PITCH_RESOLVED','CONTACT_COMPLETED'].includes(event.type)))break;
        if(scope==='play'&&events.some(event=>['PLATE_APPEARANCE_ENDED','RUNNER_EVENT'].includes(event.type)))break;
        if(scope==='turn'&&events.some(event=>event.type==='PLATE_APPEARANCE_ENDED'))break;
      }
      return result;
    }
  };
}

const STANDINGS_CACHE=new WeakMap();

export function careerStandings(career,season=career.universe.seasonLabel){
  const gamesRef=career?.universe?.games;
  if(Array.isArray(gamesRef)){
    let bySeason=STANDINGS_CACHE.get(gamesRef);
    if(!bySeason){bySeason=new Map();STANDINGS_CACHE.set(gamesRef,bySeason);}
    const cached=bySeason.get(season);
    if(cached)return cached;
  }
  const rows=new Map(Object.values(career.teams).map(({teamUid,name})=>[teamUid,{teamUid,name,wins:0,losses:0,pct:null}]));
  for(const {match,season:label} of career.universe.games){
    if(label!==season)continue;
    for(const side of sides){
      const row=rows.get(match.teams[side].teamUid);
      if(side===match.winner)row.wins++;
      else row.losses++;
      row.pct=row.wins/(row.wins+row.losses);
    }
  }
  const sorted=[...rows.values()].sort((a,b)=>(b.pct??-1)-(a.pct??-1)||a.name.localeCompare(b.name,'es'));
  if(Array.isArray(gamesRef))STANDINGS_CACHE.get(gamesRef)?.set(season,sorted);
  return sorted;
}

export function careerGameIssues(career){
  const {universe,players,teams}=career;
  if(!Array.isArray(universe?.games)||!universe.games.length)return [];
  const calendars=new Map();
  if(Array.isArray(universe.calendarArchive)){
    for(const archive of universe.calendarArchive)if(archive)calendars.set(archive.seasonLabel,archive.rosterCalendar);
  }
  calendars.set(universe.seasonLabel,universe.rosterCalendar);
  const seen=new Set();
  const appearances=new Map();
  const issues=[];
  for(const entry of universe.games){
    try{
      const {date,season,match}=entry;
      const calendar=calendars.get(season);
      const round=Array.isArray(calendar)&&calendar.find(day=>day?.date===date);
      const scheduled=Array.isArray(round?.games)&&round.games.find(game=>
        careerMatchId({...game,date})===match.matchId);
      const day=`${season}:${date}`;
      const key=`${day}:${scheduled?.gameId}`;
      const final=match.events?.at?.(-1);
      const repertoire=repertoirePilotForGame(entry.model);
      const expectedOffense=repertoire?repertoire.offense
        :entry.model===OFFICIAL_ATTRIBUTE_GAME?OFFICIAL_ATTRIBUTE_MODEL
        :entry.model===EXPANDED_ATTRIBUTE_GAME?EXPANDED_ATTRIBUTE_MODEL
        :entry.model===CAREER_ATTRIBUTE_GAME?CAREER_ATTRIBUTE_MODEL
        :entry.model===model?CAREER_OFFENSE_MODEL:undefined;
      if(match.compacted===true){
        if((!repertoire&&![OFFICIAL_ATTRIBUTE_GAME,EXPANDED_ATTRIBUTE_GAME,CAREER_ATTRIBUTE_GAME,model,previousOffenseModel,plannedBullpenModel,situationalBullpenModel,runsBullpenModel,fullRoundModel,previousModel,originalModel].includes(entry.model))||!scheduled||seen.has(key)
          ||match.status!=='FINISHED'||match.scouting!==undefined||match.matchId!==careerMatchId({...scheduled,date})
          ||match.careerOffense!==expectedOffense
          ||!match.compactedBoxScore||typeof match.compactedBoxScore!=='object'
          ||match.rules?.regulationInnings!==(scheduled.regulationInnings??9)||(match.rules?.automaticRunnerExtras!==!usesReentryRoster(scheduled)&&match.rules?.automaticRunnerExtras!==true)
          ||match.score?.[match.winner]<=match.score?.[match.winner==='home'?'away':'home'])throw Error();
      }else{
        if((!repertoire&&![OFFICIAL_ATTRIBUTE_GAME,EXPANDED_ATTRIBUTE_GAME,CAREER_ATTRIBUTE_GAME,model,previousOffenseModel,plannedBullpenModel,situationalBullpenModel,runsBullpenModel,fullRoundModel,previousModel,originalModel].includes(entry.model))||!scheduled||seen.has(key)
          ||([previousModel,originalModel].includes(entry.model)&&!includesTeam(scheduled,career.manager.currentTeamUid))
          ||match.status!=='FINISHED'||match.scouting!==undefined||match.matchId!==careerMatchId({...scheduled,date})
          ||match.careerOffense!==expectedOffense
          ||!Array.isArray(match.events)||match.events.length>12000
          ||match.events.some(event=>['PITCH_RESOLVED','CONTACT_COMPLETED'].includes(event.type)
            &&(expectedOffense?event.model!==expectedOffense:([CAREER_OFFENSE_MODEL,CAREER_ATTRIBUTE_MODEL,EXPANDED_ATTRIBUTE_MODEL,OFFICIAL_ATTRIBUTE_MODEL].includes(event.model)||repertoirePilotForOffense(event.model))))
          ||(!repertoire&&match.events.some(event=>event.type==='PITCH_RESOLVED'&&isPilotPitchSource(event.pitch?.source)))
          ||match.rules.regulationInnings!==(scheduled.regulationInnings??9)||(match.rules.automaticRunnerExtras!==!usesReentryRoster(scheduled)&&match.rules.automaticRunnerExtras!==true)
          ||final?.type!=='MATCH_FINISHED'||final.winner!==match.winner
          ||sides.some(side=>final.score?.[side]!==match.score[side])
          ||match.score?.[match.winner]<=match.score?.[match.winner==='home'?'away':'home']
          ||!validateMatch(match).ok||!validCareerBench(match,players,career.manager.currentTeamUid)
          ||!validCareerGameTactics(match,career.manager.currentTeamUid)
          ||!validCareerFielding(match)||!validCareerBaserunning(match,career.manager.currentTeamUid)
          ||!validCareerPitching(match,players,entry.model!==originalModel,repertoire||[OFFICIAL_ATTRIBUTE_GAME,EXPANDED_ATTRIBUTE_GAME,CAREER_ATTRIBUTE_GAME,model,previousOffenseModel,plannedBullpenModel].includes(entry.model)?3:entry.model===situationalBullpenModel?2:entry.model===runsBullpenModel?1:0,career.manager.currentTeamUid))throw Error();
      }
      for(const side of sides){
        const team=match.teams[side],pitcher=players[team.pitcherUid];
        const roles=new Set(team.lineup.map(player=>player.position));
        if(team.name!==teams[team.teamUid]?.name||pitcher?.listedPosition!=='P'||pitcher.name!==team.pitcherName
          ||!FIELD_ROLES.every(role=>roles.has(role))
          ||team.lineup.some(p=>p.name!==players[p.playerUid]?.name||!canBatAtPosition(players[p.playerUid],p.position))
          ||team.initialLineup.some(p=>p.name!==players[p.playerUid]?.name||!canBatAtPosition(players[p.playerUid],p.position)))
          throw Error();
      }
      const box=buildBoxScore(match);
      if(sides.some(side=>Object.values(box.pitching[side]).reduce((sum,pitcher)=>sum+pitcher.NP,0)!==match.pitchCounts[side]
        ||box.battingTotals[side].R!==match.score[side]
        ||match.innings[side].reduce((sum,runs)=>sum+runs,0)!==match.score[side]))throw Error();
      const usedToday=appearances.get(day)??new Set();
      const played=participants(match);
      if(!scheduled.doubleheader&&[...played].some(uid=>usedToday.has(uid)))throw Error();
      for(const uid of played)usedToday.add(uid);
      appearances.set(day,usedToday);
      seen.add(key);
    }catch{
      issues.push({code:'BLOCK1_EVENTS',message:'Resultado de carrera inválido, duplicado o ajeno al calendario.'});
    }
  }
  return issues;
}
