import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {careerFixture,createCareerGameSession} from '../js/league/career-games.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {autoFillUnifiedLineup} from '../js/league/lineup-manager.js';
import {
  applyMatchdayDrop,
  applyMatchdayPreviewToPrepared,
  buildMatchdayPreview,
  resolveActiveDailyRosterUids,
  setMatchdayStarter,
  substituteMatchdayBatter,
  validateMatchdayPreview
} from '../js/league/matchday-preview.js';
import {editDatedRoster,rosterForRound} from '../js/league/roster-planning.js';
import {renderMatchdayPreview} from '../js/ui/matchday-preview-screen.js';

const read=f=>JSON.parse(readFileSync(new URL('../data/'+f,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json');
const decisions=read('approved/decisiones_protegidas.json');
const review=new Map(read('revision_roster_b35.json').jugadores.map(r=>[r.id,r]));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function setupCareerWithDailyRoster(){
  let career=withDefaultLeagueContracts(createCareer({managerName:'Dirigente Sync',teamId:'licey',catalog,decisions}));
  const firstRound=career.universe.rosterCalendar.find(d=>d.games.some(g=>g.homeTeamUid==='team_licey'||g.awayTeamUid==='team_licey'));
  const date=firstRound.date;
  career=completeCareerRosters(career,{date,reviewByUid:review}).career;
  career=autoFillUnifiedLineup(career,date);
  const fixture=careerFixture(career,date);
  return {career,fixture,date};
}

test('B14.44-1: Jugador en Lineup base sacado del Roster Diario es expulsado de la Previa y del Play by Play',()=>{
  let {career,fixture,date}=setupCareerWithDailyRoster();
  const team=career.teams.team_licey;
  const removedBatterUid=team.generalLineup[0].playerUid;
  assert.ok(removedBatterUid,'El lineup base debe tener un primer bate');

  // Sacar al primer bate del Roster Diario manteniendo intacto generalLineup
  career=editDatedRoster(career,career.universe.rosterCalendar,date,{list:'daily',playerUid:removedBatterUid,included:false});
  assert.equal(career.teams.team_licey.generalLineup[0].playerUid,removedBatterUid,'generalLineup base debe permanecer intacto');

  const preview=buildMatchdayPreview(career,{fixture,stage:'calendar-round',reviewByUid:review});
  const lineupUids=preview.matchLineup.map(s=>String(s.playerUid));
  const benchUids=preview.matchBench.map(b=>String(b.playerUid));

  assert.equal(lineupUids.includes(String(removedBatterUid)),false,'No debe entrar al lineup de la Previa');
  assert.equal(benchUids.includes(String(removedBatterUid)),false,'No debe aparecer en la banca de la Previa');
  assert.ok(
    preview.preloadAlerts.some(a=>a.includes('Se ajustaron vacantes porque algunos titulares no están en el Roster Diario de hoy')),
    'Debe mostrar el aviso claro de ajuste de vacantes por Roster Diario'
  );
  assert.throws(()=>substituteMatchdayBatter(preview,preview.matchLineup[0].position,removedBatterUid,career),/Roster Diario/);
  assert.throws(()=>applyMatchdayDrop(preview,{kind:'bench',playerUid:removedBatterUid},{kind:'order',index:0,pos:preview.matchLineup[0].position},career),/Roster Diario/);

  const applied=applyMatchdayPreviewToPrepared(career,preview);
  const ownSide=fixture.homeTeamUid==='team_licey'?'home':'away';
  const session=createCareerGameSession(career,applied);
  const sessionUids=new Set([
    ...session.state.teams[ownSide].initialLineup.map(p=>String(p.playerUid)),
    ...applied.clubs[ownSide].bench.map(p=>String(p.playerUid))
  ]);
  assert.equal(sessionUids.has(String(removedBatterUid)),false,'El jugador fuera del Roster Diario no puede entrar al Play by Play');
});

test('B14.44-2: Jugadores agregados al Roster Diario aparecen 100% disponibles en Previa (banca/lineup y bullpen/abridores)',()=>{
  let {career,fixture,date}=setupCareerWithDailyRoster();
  const team=career.teams.team_licey;
  const roundInfo=rosterForRound(team,fixture,career);
  const dailySet=new Set(team.rosterPlan.daily[date]);

  const isImport=uid=>review.get(uid)?.condicionLidom==='Importado'||career.players[uid]?.esImportado||career.players[uid]?.legacyRatings?.nationality==='Importado';
  const weeklyReserveBatter=roundInfo.weeklyRosterUids.find(uid=>!dailySet.has(uid)&&career.players[uid]?.listedPosition!=='P'&&!isImport(uid))
    ??roundInfo.weeklyRosterUids.find(uid=>!dailySet.has(uid)&&career.players[uid]?.listedPosition!=='P');
  const weeklyReservePitcher=roundInfo.weeklyRosterUids.find(uid=>!dailySet.has(uid)&&career.players[uid]?.listedPosition==='P'&&!isImport(uid))
    ??roundInfo.weeklyRosterUids.find(uid=>!dailySet.has(uid)&&career.players[uid]?.listedPosition==='P');
  assert.ok(weeklyReserveBatter,'Debe existir un bateador semanal fuera del diario');
  assert.ok(weeklyReservePitcher,'Debe existir un lanzador semanal fuera del diario');

  // Liberar 2 cupos del Roster Diario para respetar el máximo de 28 y el tope de 8 importados
  const needImports=(isImport(weeklyReserveBatter)?1:0)+(isImport(weeklyReservePitcher)?1:0);
  const removable=team.rosterPlan.daily[date].filter(uid=>
    !team.generalLineup.some(s=>s.playerUid===uid)
    &&uid!==team.rosterPlan.startingPitchers?.[date]
  );
  const toRemove=[
    ...removable.filter(uid=>isImport(uid)).slice(0,needImports),
    ...removable.filter(uid=>!isImport(uid))
  ].slice(0,2);
  assert.equal(toRemove.length,2);
  for(const uid of toRemove){
    career=editDatedRoster(career,career.universe.rosterCalendar,date,{list:'daily',playerUid:uid,included:false});
  }
  career=editDatedRoster(career,career.universe.rosterCalendar,date,{list:'daily',playerUid:weeklyReserveBatter,included:true});
  career=editDatedRoster(career,career.universe.rosterCalendar,date,{list:'daily',playerUid:weeklyReservePitcher,included:true});

  const preview=buildMatchdayPreview(career,{fixture,stage:'calendar-round',reviewByUid:review});
  const batterPool=new Set([
    ...preview.matchLineup.map(s=>String(s.playerUid)),
    ...preview.matchBench.map(b=>String(b.playerUid))
  ]);
  const pitcherPool=new Set([
    String(preview.starterUid),
    ...preview.eligibleDailyStarters.map(s=>String(s.playerUid)),
    ...preview.dailyBullpen.map(r=>String(r.playerUid))
  ]);

  assert.equal(batterPool.has(String(weeklyReserveBatter)),true,'Bateador agregado al Roster Diario debe estar disponible en lineup/banca');
  assert.equal(pitcherPool.has(String(weeklyReservePitcher)),true,'Lanzador agregado al Roster Diario debe estar disponible en abridores/bullpen');

  // También verificar resolución cuando solo existe dailyRosterUids sin rosterPlan.daily[date]
  const teamNoPlan={
    ...career.teams.team_licey,
    dailyRosterUids:[...career.teams.team_licey.rosterPlan.daily[date]],
    rosterPlan:{...career.teams.team_licey.rosterPlan,daily:{}}
  };
  const fallbackCareer={...career,teams:{...career.teams,team_licey:teamNoPlan}};
  const resolved=resolveActiveDailyRosterUids(fallbackCareer,'team_licey',fixture);
  assert.ok(resolved.dailyUids.includes(String(weeklyReserveBatter)));
  assert.ok(resolved.dailyUids.includes(String(weeklyReservePitcher)));
});

test('B14.44-3: Validación estricta bloquea Confirmar si hay titular o abridor fuera del Roster Diario y nombra al jugador',()=>{
  const {career,fixture}=setupCareerWithDailyRoster();
  const team=career.teams.team_licey;
  const dailySet=new Set(team.rosterPlan.daily[fixture.date]);
  const nonDailyBatter=team.candidatePlayerUids.find(uid=>!dailySet.has(uid)&&career.players[uid]?.listedPosition!=='P');
  const nonDailyPitcher=team.candidatePlayerUids.find(uid=>!dailySet.has(uid)&&career.players[uid]?.listedPosition==='P');
  assert.ok(nonDailyBatter&&nonDailyPitcher);

  const preview=buildMatchdayPreview(career,{fixture,stage:'calendar-round',reviewByUid:review});

  // 1) Titular inválido inyectado en matchLineup
  const tamperedBatterPreview={
    ...preview,
    matchLineup:preview.matchLineup.map((s,idx)=>idx===0?{...s,playerUid:nonDailyBatter,name:career.players[nonDailyBatter].name}:s)
  };
  const vBatter=validateMatchdayPreview(tamperedBatterPreview,career);
  assert.equal(vBatter.ready,false);
  assert.ok(vBatter.errors.some(err=>err.includes(career.players[nonDailyBatter].name)));
  assert.throws(()=>applyMatchdayPreviewToPrepared(career,tamperedBatterPreview),new RegExp(career.players[nonDailyBatter].name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));

  const htmlBatter=renderMatchdayPreview({preview:tamperedBatterPreview,career,logos:{},playerPhotos:{},sponsorLogos:{}},esc);
  assert.match(htmlBatter,/data-act="matchday-confirm-live"[^>]*disabled/);
  assert.match(htmlBatter,/Fuera del Roster Diario/);

  // 2) Abridor inválido inyectado en starterUid
  const tamperedStarterPreview={...preview,starterUid:nonDailyPitcher};
  const vStarter=validateMatchdayPreview(tamperedStarterPreview,career);
  assert.equal(vStarter.ready,false);
  assert.ok(vStarter.errors.some(err=>err.includes(career.players[nonDailyPitcher].name)));
  assert.throws(()=>applyMatchdayPreviewToPrepared(career,tamperedStarterPreview),new RegExp(career.players[nonDailyPitcher].name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
});

test('B14.44-4: Confirmar alineación inicia Play by Play exclusivamente con jugadores del Roster Diario sin alterar Lineup base',()=>{
  const {career,fixture,date}=setupCareerWithDailyRoster();
  const baseGeneralBefore=JSON.stringify(career.teams.team_licey.generalLineup);
  const baseDatedBefore=JSON.stringify(career.teams.team_licey.rosterPlan?.battingLineups??{});
  const dailySet=new Set(career.teams.team_licey.rosterPlan.daily[date].map(String));

  let preview=buildMatchdayPreview(career,{fixture,stage:'calendar-round',reviewByUid:review});
  const benchUid=preview.matchBench[0].playerUid;
  preview=substituteMatchdayBatter(preview,preview.matchLineup[0].position,benchUid,career);
  const altStarter=preview.eligibleDailyStarters.find(sp=>sp.playerUid!==preview.starterUid);
  if(altStarter)preview=setMatchdayStarter(preview,altStarter.playerUid,career);

  const applied=applyMatchdayPreviewToPrepared(career,preview);
  const ownSide=fixture.homeTeamUid==='team_licey'?'home':'away';
  const session=createCareerGameSession(career,applied);
  const club=session.state.teams[ownSide];

  for(const slot of club.initialLineup){
    assert.ok(dailySet.has(String(slot.playerUid)),`Titular ${slot.name} debe pertenecer al Roster Diario`);
  }
  for(const p of club.pitchingStaff){
    assert.ok(dailySet.has(String(p.playerUid)),`Lanzador ${p.name} debe pertenecer al Roster Diario`);
  }
  for(const b of applied.clubs[ownSide].bench){
    assert.ok(dailySet.has(String(b.playerUid)),`Banca ${b.name} debe pertenecer al Roster Diario`);
  }

  assert.equal(JSON.stringify(career.teams.team_licey.generalLineup),baseGeneralBefore);
  assert.equal(JSON.stringify(career.teams.team_licey.rosterPlan?.battingLineups??{}),baseDatedBefore);
});
