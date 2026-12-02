import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {playCareerRound} from '../js/league/career-games.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
import {validateState} from '../js/storage/validation.js';
import {OFFICIAL_ATTRIBUTE_MODE} from '../js/engine/career-attributes-official.js';
import {REPERTOIRE_PILOT_MODE,REPERTOIRE_PILOT_PITCH,repertoirePilotSample} from '../js/engine/repertoire-pilot-b111.js';

const rounds=Number(process.argv[2]??10);
assert.ok(Number.isInteger(rounds)&&rounds>=1&&rounds<=50,'Indica entre 1 y 50 jornadas.');
const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const reviewByUid=new Map(read('revision_roster_b35.json').jugadores.map(player=>[player.id,player]));
const initial=createCareer({catalog,decisions,teamId:'licey',managerName:'Auditoría B11.1'});
const dates=initial.universe.rosterCalendar.slice(0,rounds).map(round=>round.date);

function run(mode){
  let career={...initial,universe:{...initial.universe,attributeSimulation:mode}};
  for(const date of dates)career=playCareerRound(career,date,reviewByUid);
  const input=JSON.parse(JSON.stringify(career));
  const checked=validateState(input,{catalog,decisions});
  assert.ok(checked.ok,JSON.stringify(checked.errors));
  const stats={runs:0,hits:0,homeRuns:0,strikeouts:0,walks:0,pitches:0,pilotPitches:0,samplePitches:0,averageMph:0,types:{}};
  const scores=[];
  const seen=new Set();
  for(const {match} of input.universe.games){
    const box=buildBoxScore(match);
    assert.deepEqual(box.score,match.score);
    scores.push([match.score.away,match.score.home].join('-'));
    for(const side of ['away','home']){
      assert.equal(Object.values(box.pitching[side]).reduce((sum,row)=>sum+row.NP,0),match.pitchCounts[side]);
      assert.equal(box.battingTotals[side].R,match.score[side]);
      stats.runs+=match.score[side];
      stats.hits+=box.battingTotals[side].H;
      stats.walks+=box.battingTotals[side].BB;
      stats.strikeouts+=box.battingTotals[side].SO;
      stats.homeRuns+=Object.values(box.batting[side]).reduce((sum,row)=>sum+row.HR,0);
    }
    for(const event of match.events){
      if(event.type!=='PITCH_RESOLVED')continue;
      stats.pitches++;
      if(!Object.hasOwn(repertoirePilotSample,event.pitcherUid))continue;
      seen.add(event.pitcherUid);
      stats.samplePitches++;
      stats.averageMph+=event.pitch.velocityMph;
      stats.types[event.pitch.pitchType]=(stats.types[event.pitch.pitchType]??0)+1;
      if(event.pitch.source===REPERTOIRE_PILOT_PITCH)stats.pilotPitches++;
    }
  }
  stats.averageMph=stats.samplePitches?+(stats.averageMph/stats.samplePitches).toFixed(2):null;
  stats.samplePlayers=seen.size;
  return {stats,scores};
}

const base=run(OFFICIAL_ATTRIBUTE_MODE),pilot=run(REPERTOIRE_PILOT_MODE);
assert.equal(base.stats.pilotPitches,0);
assert.equal(pilot.stats.pilotPitches,pilot.stats.samplePitches);
console.log(JSON.stringify({rounds,games:base.scores.length,
  scoresChanged:base.scores.filter((score,index)=>score!==pilot.scores[index]).length,
  base:base.stats,pilot:pilot.stats},null,2));
