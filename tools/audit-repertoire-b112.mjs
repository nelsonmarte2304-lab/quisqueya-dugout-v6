import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {playCareerRound} from '../js/league/career-games.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
import {pitchFamily,repertoireCountContext} from '../js/engine/repertoire-count-b114.js';
import {validateState} from '../js/storage/validation.js';
import {repertoirePilotForMode,activeRepertoirePilot} from '../js/engine/career-repertoires.js';

const mode=process.argv[2]??activeRepertoirePilot.mode;
const pilot=repertoirePilotForMode(mode);
assert.ok(pilot,'Indica un piloto de repertorios válido.');
const rounds=Number(process.argv[3]??50);
assert.ok(Number.isInteger(rounds)&&rounds>=1&&rounds<=50,'Indica entre 1 y 50 jornadas.');
const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const reviewByUid=new Map(read('revision_roster_b35.json').jugadores.map(player=>[player.id,player]));
const initial=createCareer({catalog,decisions,teamId:'licey',managerName:'Auditoría B11.2'});
let career={...initial,universe:{...initial.universe,attributeSimulation:mode}};
for(const {date,round} of initial.universe.rosterCalendar.slice(0,rounds)){
  career=playCareerRound(career,date,reviewByUid);
  if(round%10===0)console.error(mode+' · '+round+' jornadas');
}
const input=JSON.parse(JSON.stringify(career));
const checked=validateState(input,{catalog,decisions});
assert.ok(checked.ok,JSON.stringify(checked.errors));
const totals={runs:0,hits:0,homeRuns:0,strikeouts:0,walks:0,pitches:0,pilotPitches:0};
const seen=new Set();
const types={};
const mixByCount={neutral:{},threeBalls:{},twoStrikes:{}};
const scores={};
for(const {match,model} of input.universe.games){
  assert.equal(model,pilot.game);
  const box=buildBoxScore(match);
  assert.deepEqual(box.score,match.score);
  scores[match.matchId]=[match.score.away,match.score.home].join('-');
  for(const side of ['away','home']){
    assert.equal(Object.values(box.pitching[side]).reduce((sum,row)=>sum+row.NP,0),match.pitchCounts[side]);
    assert.equal(box.battingTotals[side].R,match.score[side]);
    totals.runs+=match.score[side];
    totals.hits+=box.battingTotals[side].H;
    totals.walks+=box.battingTotals[side].BB;
    totals.strikeouts+=box.battingTotals[side].SO;
    totals.homeRuns+=Object.values(box.batting[side]).reduce((sum,batter)=>sum+batter.HR,0);
  }
  for(const event of match.events){
    if(event.type!=='PITCH_RESOLVED')continue;
    totals.pitches++;
    const eligible=Object.hasOwn(pilot.sample,event.pitcherUid);
    assert.equal(event.pitch.source===pilot.source,eligible);
    if(!eligible)continue;
    totals.pilotPitches++;
    seen.add(event.pitcherUid);
    types[event.pitch.pitchType]=(types[event.pitch.pitchType]??0)+1;
    const group=mixByCount[repertoireCountContext(event.countBefore)];
    const family=pitchFamily(event.pitch.pitchType);
    group[family]=(group[family]??0)+1;
  }
}
assert.equal(Object.keys(scores).length,rounds*3);
console.log(JSON.stringify({mode,rounds,games:input.universe.games.length,appearances:[...seen].map(uid=>pilot.sample[uid].name),types,mixByCount,totals,scores}));

