import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {careerStandings,playCareerRound} from '../js/league/career-games.js';
import {careerSeasonStats} from '../js/league/career-season-stats.js';
import {OFFICIAL_ATTRIBUTE_MODE,OFFICIAL_ATTRIBUTE_GAME} from '../js/engine/career-attributes-official.js';
import {EXPANDED_ATTRIBUTE_MODE,EXPANDED_ATTRIBUTE_GAME} from '../js/engine/career-attributes-b107.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
import {validateState} from '../js/storage/validation.js';

import {closeRegularSeason,playRegularTiebreak,regularQualification} from '../js/league/regular-qualification.js';
import {careerRoundRobin,playRoundRobinDay,startRoundRobin} from '../js/league/round-robin.js';
import {simulateReentryTurns,startReentryDraft} from '../js/league/reentry-draft.js';
import {closeRoundRobin,playRoundRobinTiebreak,roundRobinQualification} from '../js/league/round-robin-qualification.js';
import {simulateFinalImportTurns,startFinalImportDraft} from '../js/league/final-import-draft.js';
import {careerFinalSeries,playFinalGame,startFinalSeries} from '../js/league/final-series.js';

const rounds=Number(process.argv[2]??10);
if(!Number.isInteger(rounds)||rounds<1||rounds>50)throw Error('Indica de 1 a 50 jornadas.');

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json');
const decisions=read('approved/decisiones_protegidas.json');
const reviewByUid=new Map(read('revision_roster_b35.json').jugadores.map(player=>[player.id,player]));
let career=createCareer({catalog,decisions,teamId:'licey',managerName:'Auditoría B9.7'});
const expanded=process.argv.includes('--plantilla');
const calibrated=process.argv.includes('--atributos');
const official=process.argv.includes('--oficial');
const expectedModel=official?OFFICIAL_ATTRIBUTE_GAME:expanded?EXPANDED_ATTRIBUTE_GAME:calibrated?'CAREER_GAME_B105':'CAREER_GAME_B831';
if(official||expanded||calibrated)career.universe.attributeSimulation=official?OFFICIAL_ATTRIBUTE_MODE:expanded?EXPANDED_ATTRIBUTE_MODE:true;
const calendar=career.universe.rosterCalendar.slice(0,rounds);
for(const round of calendar){
  career=playCareerRound(career,round.date,reviewByUid);
  if(round.round%10===0)console.log(round.round+' jornadas simuladas.');
}

const recovered=JSON.parse(JSON.stringify(career));
assert.ok(validateState(recovered,{catalog,decisions}).ok);
const reference=new Map();
let pendingWins=0,pendingSaves=0,pendingHolds=0;
let runs=0,plateAppearances=0,hits=0,homeRuns=0,walks=0,strikeouts=0;
for(const {match,model} of recovered.universe.games){
  assert.equal(model,expectedModel);
  const box=buildBoxScore(match);
  assert.deepEqual(box.score,match.score);
  for(const side of ['away','home']){
    const batting=box.battingTotals[side];
    runs+=match.score[side];
    plateAppearances+=match.plateAppearances[side];
    hits+=batting.H;walks+=batting.BB;strikeouts+=batting.SO;
    homeRuns+=Object.values(box.batting[side]).reduce((sum,batter)=>sum+batter.HR,0);
  }
  const pendingSave=box.decisions.saveStatus==='PENDING_WIN_DECISION';
  const finalPitcher=match.activePitchers[match.winner];
  if(box.decisions.winStatus!=='DERIVED')pendingWins++;
  if(pendingSave)pendingSaves++;
  for(const line of Object.values(box.pitching).flatMap(Object.values)){
    const {playerUid,BS,HLD,SV,W}=line;
    assert.ok(BS===0||BS===1);
    assert.ok(HLD===null||HLD===0||HLD===1);
    assert.ok(!HLD||(!BS&&!SV&&!W));
    assert.ok(!SV||(!BS&&!W));
    if(HLD===null)pendingHolds++;
    if(!reference.has(playerUid))reference.set(playerUid,{SV:0,BS:0,HLD:0,SVO:null});
    const row=reference.get(playerUid);
    row.SV+=SV;
    row.BS+=BS;
    row.HLD+=HLD??0;
    const appeared=Boolean(line.NP||line.outs||line.R||line.H||line.BB||BS);
    if(appeared&&(!pendingSave||playerUid!==finalPitcher||BS))row.SVO=(row.SVO??0)+SV+BS;
  }
}

const stats=careerSeasonStats(recovered);
const total=(field)=>stats.pitching.reduce((sum,row)=>sum+(row[field]??0),0);
assert.equal(stats.games,rounds*3);
assert.equal(stats.pendingWins,pendingWins);
assert.equal(total('W')+pendingWins,stats.games);
assert.equal(total('SVO'),total('SV')+total('BS'));
for(const row of stats.pitching){
  const expected=reference.get(row.playerUid);
  assert.equal(row.SV,expected.SV);
  assert.equal(row.BS,expected.BS);
  assert.equal(row.HLD??0,expected.HLD);
  assert.equal(row.SVO,expected.SVO);
  assert.equal(row.SVPct,expected.SVO?expected.SV/expected.SVO:null);
}
console.log(JSON.stringify({
  temporada:recovered.universe.seasonLabel,jornadas:rounds,partidos:stats.games,
  victoriasPendientes:pendingWins,salvamentosPendientes:pendingSaves,holdsPendientes:pendingHolds,
  SV:total('SV'),BS:total('BS'),HLD:total('HLD'),SVO:total('SVO'),
  guardadoValido:true,diferenciasEstadisticas:0,
  modelo:expectedModel,
  bateo:{runs,plateAppearances,hits,homeRuns,walks,strikeouts},
  clasificacion:careerStandings(recovered).map(({teamUid,wins,losses})=>({teamUid,wins,losses})),
},null,2));


if(process.argv.includes('--postemporada')){
  assert.equal(rounds,50,'La postemporada requiere 50 jornadas.');
  let post=closeRegularSeason(recovered);
  while(regularQualification(post).status==='tiebreak')post=playRegularTiebreak(post,reviewByUid);
  post=startRoundRobin(post);
  post=simulateReentryTurns(startReentryDraft(post,reviewByUid));
  for(const day of careerRoundRobin(post).schedule)post=playRoundRobinDay(post,day.date,reviewByUid);
  post=closeRoundRobin(post);
  while(roundRobinQualification(post).status==='tiebreak')post=playRoundRobinTiebreak(post,reviewByUid);
  post=startFinalSeries(simulateFinalImportTurns(startFinalImportDraft(post,reviewByUid)));
  while(!careerFinalSeries(post).champion)post=playFinalGame(post,careerFinalSeries(post).next.gameId,reviewByUid);
  const final=careerFinalSeries(post);
  const valid=validateState(JSON.parse(JSON.stringify(post)),{catalog,decisions});
  assert.ok(valid.ok,JSON.stringify(valid.errors));
  for(const result of [...careerRoundRobin(post).results.values(),...final.games]){
    assert.equal(result.model,expectedModel);
    assert.deepEqual(buildBoxScore(result.match).score,result.match.score);
  }
  console.log(JSON.stringify({roundRobin:careerRoundRobin(post).results.size,final:final.games.length,
    champion:final.champion,guardadoValido:true},null,2));
}
