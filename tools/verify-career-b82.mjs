// Recorrido integral separado de node --test porque simula una temporada completa.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createCareer} from '../js/core/game-state.js';
import {advanceCalendarSeason,careerForCalendarSeason,seasonYear} from '../js/league/calendar-seasons.js';
import {careerChampionshipHistory} from '../js/league/career-championships.js';
import {careerDashboard} from '../js/league/career-dashboard.js';
import {careerSeasonResults,playCareerRound} from '../js/league/career-games.js';
import {careerSeasonStats} from '../js/league/career-season-stats.js';
import {finalImportDraftView,makeFinalImportPick,simulateFinalImportTurns,startFinalImportDraft} from '../js/league/final-import-draft.js';
import {careerFinalSeries,playFinalGame,startFinalSeries} from '../js/league/final-series.js';
import {makeReentryPick,reentryDraftView,simulateReentryTurns,startReentryDraft} from '../js/league/reentry-draft.js';
import {closeRegularSeason,playRegularTiebreak,regularQualification} from '../js/league/regular-qualification.js';
import {scheduleIsValid} from '../js/league/regular-schedule.js';
import {closeRoundRobin,playRoundRobinTiebreak,roundRobinQualification} from '../js/league/round-robin-qualification.js';
import {careerRoundRobin,playRoundRobinDay,startRoundRobin} from '../js/league/round-robin.js';
import {stadiumForGame} from '../js/league/stadiums.js';
import {encodeCareerExport,inspectImport,readCareerImport} from '../js/storage/migrations.js';
import {validateState} from '../js/storage/validation.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url)));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const review=new Map(read('revision_roster_b35.json').jugadores.map(row=>[row.id,row]));
const [fixtureFolder,mode]=process.argv.slice(2);
const extended=mode==='--dos-temporadas';
if((mode&&!extended)||fixtureFolder?.startsWith('--'))
  throw Error('Uso: node tools/verify-career-b82.mjs [carpeta existente] [--dos-temporadas]');
const fresh=(teamId,managerName)=>createCareer({catalog,decisions,teamId,managerName});
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const matchups=calendar=>calendar.map(({games})=>games.map(({homeTeamUid,awayTeamUid})=>[homeTeamUid,awayTeamUid]));
const regularGames=career=>[...careerSeasonResults(career).values()];

function validate(career){
  const check=validateState(career,{catalog,decisions});
  assert.ok(check.ok,JSON.stringify(check.errors));
}

async function restore(career){
  const json=encodeCareerExport(career);
  const copy=await readCareerImport({text:async()=>json});
  assert.ok(inspectImport(copy).canImport);
  validate(copy);
  assert.equal(digest(copy.universe),digest(career.universe));
  return copy;
}

function checkCalendar(career){
  const {seasonLabel,rosterCalendar,calendarDatePolicy}=career.universe;
  assert.ok(scheduleIsValid(rosterCalendar,catalog.teams,seasonYear(seasonLabel),calendarDatePolicy));
  const hosts=new Map(catalog.teams.map(team=>[team.teamUid,0]));
  const visitors=new Map(hosts);
  for(const {games} of rosterCalendar){
    assert.equal(new Set(games.map(game=>stadiumForGame(game)?.id)).size,games.length);
    for(const {homeTeamUid,awayTeamUid} of games){
      hosts.set(homeTeamUid,hosts.get(homeTeamUid)+1);
      visitors.set(awayTeamUid,visitors.get(awayTeamUid)+1);
    }
  }
  assert.deepEqual([...hosts.values()],Array(6).fill(25));
  assert.deepEqual([...visitors.values()],Array(6).fill(25));
}

function archive(career){
  const {seasonLabel,rosterCalendar}=career.universe;
  const previous=digest(career.universe);
  const next=advanceCalendarSeason(career,catalog.teams);
  assert.equal(digest(career.universe),previous);
  assert.equal(regularGames(next).length,0);
  assert.notEqual(next.universe.calendarSeed,career.universe.calendarSeed);
  assert.notDeepEqual(matchups(next.universe.rosterCalendar),matchups(rosterCalendar));
  checkCalendar(next);
  const old=careerForCalendarSeason(next,seasonLabel);
  assert.deepEqual(old.universe.rosterCalendar,rosterCalendar);
  assert.equal(digest(regularGames(old)),digest(regularGames(career)));
  return {next,old};
}

const initial=fresh('licey','Prueba B8.2 · Temporada regular');
checkCalendar(initial);
let regular=initial;
for(const {date,round} of initial.universe.rosterCalendar){
  regular=playCareerRound(regular,date,review);
  if(round===10){
    regular=await restore(regular);
    assert.equal(regularGames(regular).length,30);
  }
  if(round%10===0)console.log('Regular · '+round+'/50 jornadas.');
}
assert.equal(new Set(regularGames(regular).map(row=>row.match.matchId)).size,150);
regular=closeRegularSeason(regular);
let regularTiebreaks=0;
while(regularQualification(regular).status==='tiebreak'){
  regular=playRegularTiebreak(regular,review);
  regularTiebreaks++;
}
const qualification=regularQualification(regular);
assert.equal(qualification.status,'qualified');
assert.equal(new Set(qualification.qualified).size,4);
const season=regular.universe.seasonLabel;
const regularDigest=digest(regularGames(regular));

// Una misma liga jugada sirve para dos carreras independientes con clubes distintos.
const withManager=(team,name)=>({...fresh(team.id,name),universe:regular.universe});
const out=catalog.teams.find(team=>!qualification.qualified.includes(team.teamUid));
const picked=catalog.teams.find(team=>qualification.qualified[0]===team.teamUid);
let eliminated=withManager(out,'Prueba B8.2 · Eliminado');
assert.equal(careerDashboard(eliminated,review).teamOutcome,'regular-eliminated');
assert.equal(careerDashboard(eliminated,review).preparation,null);
validate(eliminated);
const outArchive=archive(eliminated);
assert.equal(digest(regularGames(outArchive.old)),regularDigest);
assert.equal(careerSeasonStats(outArchive.old,season,out.teamUid,'regular').games,50);
const nextDate=outArchive.next.universe.rosterCalendar[0].date;
const outContinued=playCareerRound(outArchive.next,nextDate,review);
assert.equal(regularGames(outContinued).length,3);
assert.equal(digest(regularGames(careerForCalendarSeason(outContinued,season))),regularDigest);
validate(outContinued);
console.log(out.name+' · eliminado en la regular, historial recuperado y nueva jornada simulada.');
if(fixtureFolder)writeFileSync(join(fixtureFolder,'b82-eliminado.json'),encodeCareerExport(eliminated));

let playoffs=withManager(picked,'Prueba B8.2 · Postemporada');
playoffs=startReentryDraft(startRoundRobin(playoffs),review);
while(!reentryDraftView(playoffs).complete){
  const {turn,choices}=reentryDraftView(playoffs);
  playoffs=turn===picked.teamUid?makeReentryPick(playoffs,choices[0].playerUid):simulateReentryTurns(playoffs);
}
assert.equal(reentryDraftView(playoffs).picks.length,24);
const rounds=careerRoundRobin(playoffs).schedule;
for(const {date,round} of rounds){
  playoffs=playRoundRobinDay(playoffs,date,review);
  if(round===9){
    playoffs=await restore(playoffs);
    assert.equal(careerRoundRobin(playoffs).results.size,18);
  }
  if(round%9===0)console.log('Round Robin · '+round+'/18 jornadas.');
}
assert.equal(careerRoundRobin(playoffs).results.size,36);
playoffs=closeRoundRobin(playoffs);
let roundRobinTiebreaks=0;
while(roundRobinQualification(playoffs).status==='tiebreak'){
  playoffs=playRoundRobinTiebreak(playoffs,review);
  roundRobinTiebreaks++;
}
assert.equal(roundRobinQualification(playoffs).status,'qualified');
playoffs=startFinalImportDraft(playoffs,review);
while(!finalImportDraftView(playoffs).complete){
  playoffs=finalImportDraftView(playoffs).turn===picked.teamUid
    ?makeFinalImportPick(playoffs,null):simulateFinalImportTurns(playoffs);
}
assert.equal(finalImportDraftView(playoffs).turns.length,4);
playoffs=startFinalSeries(playoffs);
while(careerFinalSeries(playoffs).next){
  playoffs=playFinalGame(playoffs,careerFinalSeries(playoffs).next.gameId,review);
}
const final=careerFinalSeries(playoffs);
assert.ok(final.champion);
assert.equal(final.wins[final.champion],4);
assert.equal(digest(regularGames(playoffs)),regularDigest);

const {next,old}=archive(playoffs);
const restarted=await restore(next);
const saved=careerForCalendarSeason(restarted,season);
assert.deepEqual(careerFinalSeries(saved).wins,final.wins);
assert.equal(digest(careerFinalSeries(saved).games),digest(final.games));
assert.equal(digest([...careerRoundRobin(saved).results.values()]),digest([...careerRoundRobin(old).results.values()]));
assert.equal(careerChampionshipHistory(restarted).championships[0].champion,final.champion);
for(const [phase,count] of [['regular',150],['regularTiebreak',regularTiebreaks],['roundRobin',36],
  ['roundRobinTiebreak',roundRobinTiebreaks],['final',final.games.length]]){
  assert.equal(careerSeasonStats(saved,season,'',phase).games,count);
}
if(fixtureFolder)writeFileSync(join(fixtureFolder,'b82-postemporada.json'),encodeCareerExport(restarted));
console.log(JSON.stringify({temporada:season,regular:150,desempatesRegular:regularTiebreaks,
  roundRobin:36,desempatesRoundRobin:roundRobinTiebreaks,final:final.games.length,
  campeon:playoffs.teams[final.champion].name,clubClasificado:picked.name,
  clubEliminado:out.name,nuevaTemporada:restarted.universe.seasonLabel}));

if(extended){
  let large=restarted;
  for(const {date,round} of restarted.universe.rosterCalendar){
    large=playCareerRound(large,date,review);
    if(round%10===0)console.log('Segunda regular · '+round+'/50 jornadas.');
  }
  assert.equal(regularGames(large).length,150);
  const {next:twoSeasons}=archive(large);
  const restored=await restore(twoSeasons);
  assert.equal(restored.universe.calendarArchive.length,2);
  assert.equal(restored.universe.games.length,300);
  assert.deepEqual(careerChampionshipHistory(restored),careerChampionshipHistory(restarted));
  const json=encodeCareerExport(restored);
  const output=join(fixtureFolder,'b88-dos-temporadas.json');
  writeFileSync(output,json);
  console.log(JSON.stringify({archivo:output,bytes:Buffer.byteLength(json),
    partidosDeRegular:300,temporadasArchivadas:2,temporadaActiva:restored.universe.seasonLabel}));
}
