import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {advanceCalendarSeason,careerForCalendarSeason,seasonYear} from '../js/league/calendar-seasons.js';
import {editDatedRoster,roundsForTeam} from '../js/league/roster-planning.js';
import {editBattingLineup} from '../js/league/batting-lineups.js';
import {careerProgressionForPlayer} from '../js/league/career-progression.js';
import {editPayrollBudget,registerRosterContract,payrollForYear} from '../js/league/roster-contracts.js';
import {editStartingPitcher} from '../js/league/starting-rotation.js';
import {editPitchingWorkload,careerPitchingWorkload,pitchingFatigue} from '../js/league/pitching-workload.js';
import {editInjuryPeriod,injuryForDay} from '../js/league/injuries.js';
import {editTrainingDay} from '../js/league/training-plan.js';
import {editMarketWatchlist,marketEntries} from '../js/league/player-market.js';
import {editTradeDraft} from '../js/league/trade-draft.js';
import {executeTrade} from '../js/league/trade-execution.js';
import {validateState} from '../js/storage/validation.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const fresh=()=>createCareer({managerName:'Prueba de traspaso',teamId:'licey',catalog,decisions});
const uid=name=>catalog.players.find(player=>player.name===name).playerUid;
const alcantara=uid('Sergio Alcántara'),lake=uid('Junior Lake'),nico=uid('Albert Abreu'),santos=uid('Victor Santos');
const licey='team_licey',escogido='team_escogido';
const asTeam=(career,teamUid)=>({...career,manager:{...career.manager,currentTeamUid:teamUid}});
const dateFor=(career,teamUid,index=0)=>roundsForTeam(career.universe.rosterCalendar,teamUid)[index].date;
const check=career=>assert.deepEqual(validateState(career,{catalog,decisions}).errors,[]);
const swap=(career,offeredUid,requestedUid)=>executeTrade(editTradeDraft(career,{offeredUid,requestedUid}));

function addToDatedRosters(career,date,playerUid){
  for(const list of ['weekly','daily'])career=editDatedRoster(career,career.universe.rosterCalendar,date,{list,playerUid,included:true});
  return career;
}

test('B5.7 confirma los dos lados, mueve salarios y conserva la identidad del catálogo',()=>{
  let career=fresh();
  const date=dateFor(career,licey),year=seasonYear(career.universe.seasonLabel);
  career=addToDatedRosters(career,date,alcantara);
  career=editBattingLineup(career,date,{type:'assign',position:'SS',playerUid:alcantara});
  career=registerRosterContract(career,alcantara,{seasonCount:2,perSeasonPesos:350000});
  career=asTeam(registerRosterContract(asTeam(career,escogido),lake,{seasonCount:1,perSeasonPesos:250000}),licey);
  career=editMarketWatchlist(career,lake,true);
  const next=swap(career,alcantara,lake);
  const own=next.teams[licey],rival=next.teams[escogido];
  assert.equal(next.players,career.players);
  assert.equal(next.players[alcantara].sourceTeamId,'licey');
  assert.ok(own.candidatePlayerUids.includes(lake));
  assert.ok(rival.candidatePlayerUids.includes(alcantara));
  assert.ok(!own.candidatePlayerUids.includes(alcantara));
  assert.ok(!rival.candidatePlayerUids.includes(lake));
  assert.deepEqual(own.rosterPlan.daily[date],[]);
  assert.equal(own.rosterPlan.battingLineups[date].find(slot=>slot.position==='SS').playerUid,null);
  assert.deepEqual(own.marketWatchlist,[]);
  assert.equal(marketEntries(next,{query:'sergio alcantara'})[0].team.teamUid,escogido);
  assert.equal(payrollForYear(own,year),250000n);
  assert.equal(payrollForYear(rival,year),350000n);
  assert.equal(payrollForYear(rival,year+1),350000n);
  assert.equal(own.tradeDraft,undefined);
  check(JSON.parse(JSON.stringify(next)));
  assert.throws(()=>executeTrade(next),/borrador válido/);
  const tampered=structuredClone(next);
  tampered.universe.tradeHistory[0].rivalUid='team_toros';
  assert.ok(validateState(tampered,{catalog,decisions}).errors.some(issue=>issue.code==='TRADE_HISTORY'));
  delete tampered.universe.tradeHistory;
  assert.ok(validateState(tampered,{catalog,decisions}).errors.some(issue=>issue.code==='CATALOG_MEMBERSHIP'));
});

test('B5.7 conserva el roster archivado y lleva a la nueva franquicia la disponibilidad y el uso previo',()=>{
  let career=fresh();
  const archiveLabel=career.universe.seasonLabel;
  const oldDate=dateFor(career,licey);
  career=addToDatedRosters(career,oldDate,nico);
  career=editStartingPitcher(career,oldDate,nico);
  career=editTrainingDay(career,oldDate,{field:'activity',value:'pitching'});
  career=editTrainingDay(career,oldDate,{field:'completed',value:true});
  career=advanceCalendarSeason(career,catalog.teams);
  const date=dateFor(career,licey),later=dateFor(career,licey,1);
  career=addToDatedRosters(career,date,nico);
  career=editStartingPitcher(career,date,nico);
  career=editPitchingWorkload(career,date,nico,100);
  career=editInjuryPeriod(career,nico,later,'2027-12-19');
  const next=swap(career,nico,santos);
  check(next);
  assert.equal(next.teams[licey].rosterPlan.startingPitchers[date],undefined);
  assert.equal(next.teams[licey].rosterPlan.pitchingWorkload[date][nico],100);
  assert.equal(injuryForDay(next.teams[escogido],nico,later,next).returnDate,'2027-12-19');
  assert.equal(pitchingFatigue(careerPitchingWorkload(next,next.teams[escogido],later),later,nico).lastDate,date);
  const newTeam=asTeam(next,escogido);
  assert.equal(careerProgressionForPlayer(newTeam,newTeam.players[nico]).find(row=>row.activity==='pitching').practice,2);
  const archived=careerForCalendarSeason(next,archiveLabel);
  assert.equal(archived.teams[licey].rosterPlan.startingPitchers[oldDate],nico);
  assert.ok(archived.teams[licey].candidatePlayerUids.includes(nico));
  assert.ok(!archived.teams[licey].candidatePlayerUids.includes(santos));
});

test('B5.7 vuelve a comprobar respuesta y presupuesto antes de tocar los equipos',()=>{
  const career=fresh();
  assert.throws(()=>swap(career,uid('Andrew Pérez'),lake),/visto bueno/);
  const rivalSigned=asTeam(registerRosterContract(asTeam(career,escogido),lake,{seasonCount:1,perSeasonPesos:250000}),licey);
  const limited=editPayrollBudget(rivalSigned,seasonYear(career.universe.seasonLabel),200000);
  const snapshot=structuredClone(limited);
  assert.throws(()=>swap(limited,alcantara,lake),/nóminas/);
  assert.deepEqual(limited,snapshot);
});
