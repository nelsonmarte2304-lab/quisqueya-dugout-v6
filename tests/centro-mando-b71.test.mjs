import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {editBattingLineup} from '../js/league/batting-lineups.js';
import {careerDashboard} from '../js/league/career-dashboard.js';
import {careerStandings,playCareerRound} from '../js/league/career-games.js';
import {editStartingPitcher} from '../js/league/starting-rotation.js';
import {stadiumForGame} from '../js/league/stadiums.js';
import {encodeCareerExport} from '../js/storage/migrations.js';
import {validateState} from '../js/storage/validation.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url)));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const review=new Map(read('revision_roster_b35.json').jugadores.map(row=>[row.id,row]));

test('B7.1 consulta el roster real sin modificar el guardado y avanza tras jugar la jornada',()=>{
  let career=createCareer({managerName:'Prueba Centro de mando',teamId:'licey',catalog,decisions});
  const teamsUid=career.manager.currentTeamUid;
  const initial=careerDashboard(career,review);
  const {game}=initial.phase;
  const date=game.date;
  assert.equal(date,career.universe.rosterCalendar[0].date);
  assert.equal(initial.stadium,stadiumForGame(game).name);
  assert.ok([game.homeTeamUid,game.awayTeamUid].includes(teamsUid));
  assert.equal(initial.rank,null);
  assert.equal(initial.preparation.ready,false);
  assert.equal(initial.preparation.starter,null);

  career=completeCareerRosters(career,{date,reviewByUid:review}).career;
  career=editBattingLineup(career,date,{type:'fill'});
  const team=career.teams[teamsUid];
  const starter=team.rosterPlan.daily[date].find(uid=>career.players[uid].listedPosition==='P');
  career=editStartingPitcher(career,date,starter);
  const saved=encodeCareerExport(career);
  const prepared=careerDashboard(career,review);
  assert.equal(prepared.phase.game.date,date);
  assert.equal(prepared.preparation.ready,true);
  assert.equal(prepared.preparation.filled,9);
  assert.equal(prepared.preparation.daily,team.rosterPlan.daily[date].length);
  assert.equal(prepared.preparation.starter,career.players[starter].name);
  assert.equal(encodeCareerExport(career),saved);

  const played=playCareerRound(career,date,review);
  const restored=JSON.parse(encodeCareerExport(played));
  assert.equal(validateState(restored,{catalog,decisions}).ok,true);
  const next=careerDashboard(restored,review);
  assert.equal(next.phase.game.date,career.universe.rosterCalendar[1].date);
  assert.deepEqual(next.standings,careerStandings(played));
  assert.ok(next.rank>0);
});
