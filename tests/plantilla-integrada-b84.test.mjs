import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {FREE_AGENTS} from '../data/draft/free-agents-2026.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {editBattingLineup} from '../js/league/batting-lineups.js';
import {careerResult,playCareerGame,prepareCareerGame} from '../js/league/career-games.js';
import {careerPitchingStaff} from '../js/league/career-bullpen.js';
import {checkGamePreparation} from '../js/league/game-preparation.js';
import {editInjuryPeriod} from '../js/league/injuries.js';
import {editPitchingWorkload} from '../js/league/pitching-workload.js';
import {editPayrollBudget,payrollForYear,registerRosterContract} from '../js/league/roster-contracts.js';
import {editDatedRoster,rosterForRound} from '../js/league/roster-planning.js';
import {editStartingPitcher} from '../js/league/starting-rotation.js';
import {editTradeDraft} from '../js/league/trade-draft.js';
import {assessTradeDraft} from '../js/league/trade-evaluation.js';
import {executeTrade} from '../js/league/trade-execution.js';
import {assessFreeAgentOffer,signFreeAgent} from '../js/league/free-agency.js';
import {validateState} from '../js/storage/validation.js';
import {renderRosters} from '../js/ui/roster-screen.js';
import {renderPitchingScreen} from '../js/ui/pitching-screen.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url)));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const review=new Map(read('revision_roster_b35.json').jugadores.map(row=>[row.id,row]));
const fresh=()=>createCareer({managerName:'Plantilla B8.4',teamId:'licey',catalog,decisions});
const uid=name=>catalog.players.find(player=>player.name===name).playerUid;
const club=state=>state.teams.team_licey;
const asTeam=(career,teamUid)=>({...career,manager:{...career.manager,currentTeamUid:teamUid}});
function addToDay(career,date,playerUid){
  for(const list of ['weekly','daily']){
    career=editDatedRoster(career,[],date,{list,playerUid,included:true});
  }
  return career;
}

test('B8.4 la previa y el roster distinguen abridores reservados, bajas, carga alta y relevistas disponibles',()=>{
  let state=fresh();
  const [first,second,third]=state.universe.rosterCalendar;
  const [starter,reserved,loaded,injured,available]=club(state).candidatePlayerUids
    .filter(id=>state.players[id].listedPosition==='P'&&review.get(id)?.condicionLidom==='Nativo').slice(0,5);
  assert.ok(available);
  state=addToDay(state,first.date,loaded);
  state=editPitchingWorkload(state,first.date,loaded,125);
  for(const id of [starter,reserved,loaded,injured])state=addToDay(state,second.date,id);
  state=addToDay(state,third.date,reserved);
  state=editStartingPitcher(state,second.date,starter);
  state=editStartingPitcher(state,third.date,reserved);
  state=editInjuryPeriod(state,injured,second.date,third.date);

  const warnings=career=>checkGamePreparation(club(career),career.players,second,review,career).warnings;
  assert.ok(warnings(state).some(issue=>issue.code==='BULLPEN_UNAVAILABLE'));
  const proposal=rosterForRound(club(state),second,state);
  assert.deepEqual(careerPitchingStaff(state,proposal,second.date,starter).map(p=>p.playerUid),[starter]);
  const before=renderRosters({career:state,rosterDate:second.date,rosterReviewByUid:review},String);
  const beforePitch=renderPitchingScreen({career:state,rosterDate:second.date,section:'carga'},String);
  assert.match(beforePitch,/0 disponibles · 1 con carga alta · 1 reservado para abrir/);
  assert.match(beforePitch,/Reservado para abrir/);
  assert.match(before,/De baja/);

  state=addToDay(state,second.date,available);
  assert.ok(!warnings(state).some(issue=>issue.code==='BULLPEN_UNAVAILABLE'));
  assert.deepEqual(careerPitchingStaff(state,rosterForRound(club(state),second,state),second.date,starter)
    .map(p=>p.playerUid),[starter,available]);
  assert.match(renderPitchingScreen({career:state,rosterDate:second.date,section:'carga'},String),
    /1 disponible · 1 con carga alta · 1 reservado para abrir/);
  assert.ok(validateState(JSON.parse(JSON.stringify(state)),{catalog,decisions}).ok);
});

test('B8.4 un intercambio cuatro por cuatro y un fichaje respetan nómina y llegan al partido mediante Rosters',()=>{
  let state=fresh();
  const [{date}]=state.universe.rosterCalendar;
  const offeredUids=['Emilio Bonifácio','Francisco Mejía','Ronny Mauricio','Albert Abreu'].map(uid);
  const requestedUids=['Erik González','Sócrates Brito','Franchy Cordero','Alex Colomé'].map(uid);
  for(const id of offeredUids)state=addToDay(state,date,id);
  state=editStartingPitcher(state,date,uid('Albert Abreu'));
  state=registerRosterContract(state,uid('Emilio Bonifácio'),{seasonCount:2,perSeasonPesos:600000});
  state=registerRosterContract(asTeam(state,'team_escogido'),uid('Alex Colomé'),{seasonCount:2,perSeasonPesos:400000});
  state=editTradeDraft(asTeam(state,'team_licey'),{offeredUids,requestedUids});
  assert.equal(assessTradeDraft(state,club(state)).outcome,'interested');
  state=executeTrade(state);
  for(const id of offeredUids){
    assert.ok(!club(state).candidatePlayerUids.includes(id));
    assert.ok(!club(state).rosterPlan.daily[date].includes(id));
  }
  for(const id of requestedUids)assert.ok(club(state).candidatePlayerUids.includes(id));
  assert.equal(club(state).rosterPlan.startingPitchers[date],undefined);
  assert.equal(payrollForYear(club(state),2026),400000n);
  assert.equal(payrollForYear(state.teams.team_escogido,2027),600000n);

  const agent=FREE_AGENTS.find(row=>row.name==='Dailoui Abad').uid;
  const terms={seasonCount:2,perSeasonPesos:250000};
  state=editPayrollBudget(state,2027,700000);
  const blocked=assessFreeAgentOffer(state,agent,terms);
  assert.equal(blocked.blockedYear,2027);
  const before=JSON.stringify(state);
  assert.throws(()=>signFreeAgent(state,agent,terms,blocked.responseTerms),/presupuesto/);
  assert.equal(JSON.stringify(state),before);
  state=editPayrollBudget(state,2027,750000);
  const allowed=assessFreeAgentOffer(state,agent,terms);
  state=signFreeAgent(state,agent,terms,allowed.responseTerms);
  assert.equal(payrollForYear(club(state),2026),713500n);
  assert.equal(payrollForYear(club(state),2027),713500n);

  state=addToDay(state,date,agent);
  state=completeCareerRosters(state,{date,reviewByUid:review}).career;
  state=editBattingLineup(state,date,{type:'fill',useCareerRatings:true});
  state=editStartingPitcher(state,date,agent);
  state=JSON.parse(JSON.stringify(state));
  assert.ok(validateState(state,{catalog,decisions}).ok);
  const preview=prepareCareerGame(state,date,review);
  const lineup=Object.values(preview.clubs).find(team=>team.teamUid==='team_licey');
  assert.equal(lineup.pitcherUid,agent);
  assert.ok(lineup.lineup.every(slot=>!offeredUids.includes(slot.playerUid)));
  const played=playCareerGame(state,date,review);
  const stored=careerResult(played,date);
  assert.equal(Object.values(stored.match.teams).find(team=>team.teamUid==='team_licey').pitcherUid,agent);
  assert.ok(validateState(played,{catalog,decisions}).ok);
});
