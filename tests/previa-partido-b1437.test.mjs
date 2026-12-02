import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {careerFixture,createCareerGameSession} from '../js/league/career-games.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {addCalendarDays,completeRegularDayWithResult} from '../js/league/fm-calendar.js';
import {autoFillUnifiedLineup} from '../js/league/lineup-manager.js';
import {CAREER_PITCH_PROFILE} from '../js/engine/career-offense.js';
import {playCareerRound} from '../js/league/career-games.js';
import {
  applyMatchdayDrop,
  applyMatchdayPreviewToPrepared,
  buildMatchdayPreview,
  MATCHDAY_BULLPEN_ROLE_ORDER,
  moveMatchdayBattingOrder,
  setMatchdayStarter,
  substituteMatchdayBatter,
  swapMatchdayPositions
} from '../js/league/matchday-preview.js';
import {rosterForRound} from '../js/league/roster-planning.js';
import {validateState} from '../js/storage/validation.js';
import {renderMatchdayPreview} from '../js/ui/matchday-preview-screen.js';

const read=f=>JSON.parse(readFileSync(new URL('../data/'+f,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json');
const decisions=read('approved/decisiones_protegidas.json');
const review=new Map(read('revision_roster_b35.json').jugadores.map(r=>[r.id,r]));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function setupCareerWithDailyRoster(){
  let career=withDefaultLeagueContracts(createCareer({managerName:'Dirigente Previa',teamId:'licey',catalog,decisions}));
  const firstRound=career.universe.rosterCalendar.find(d=>d.games.some(g=>g.homeTeamUid==='team_licey'||g.awayTeamUid==='team_licey'));
  const date=firstRound.date;
  career=completeCareerRosters(career,{date,reviewByUid:review}).career;
  career=autoFillUnifiedLineup(career,date);
  const fixture=careerFixture(career,date);
  return {career,fixture,date};
}

test('B14.37-1: Editar el lineup en Previa del Partido aplica al juego sin modificar el Lineup base guardado',()=>{
  const {career,fixture,date}=setupCareerWithDailyRoster();
  const baseGeneralBefore=JSON.stringify(career.teams.team_licey.generalLineup);
  const baseDatedBefore=JSON.stringify(career.teams.team_licey.rosterPlan?.battingLineups??{});

  let preview=buildMatchdayPreview(career,{fixture,stage:'calendar-round',reviewByUid:review});
  assert.equal(preview.validation.ready,true);
  assert.equal(preview.matchLineup.length,9);

  // 1) Reordenar turnos 1 y 2
  const originalFirst=preview.matchLineup[0].playerUid;
  const originalSecond=preview.matchLineup[1].playerUid;
  preview=moveMatchdayBattingOrder(preview,0,1);
  assert.equal(preview.matchLineup[0].playerUid,originalSecond);
  assert.equal(preview.matchLineup[1].playerUid,originalFirst);

  // 2) Intercambiar posiciones defensivas entre dos titulares
  const posA=preview.matchLineup[0].position;
  const posB=preview.matchLineup[1].position;
  preview=swapMatchdayPositions(preview,posA,posB);
  assert.equal(preview.matchLineup[0].position,posB);
  assert.equal(preview.matchLineup[1].position,posA);

  // 3) Sustituir un bateador desde la banca del Roster Diario
  assert.ok(preview.matchBench.length>=1,'Debe haber al menos un bateador en la banca del Roster Diario');
  const benchUid=preview.matchBench[0].playerUid;
  const targetPos=preview.matchLineup[8].position;
  preview=substituteMatchdayBatter(preview,targetPos,benchUid,career);
  assert.equal(preview.matchLineup[8].playerUid,benchUid);

  // 4) Cambiar abridor por otro lanzador del Roster Diario
  assert.ok(preview.eligibleDailyStarters.length>=2);
  const altStarter=preview.eligibleDailyStarters.find(sp=>sp.playerUid!==preview.starterUid);
  assert.ok(altStarter);
  preview=setMatchdayStarter(preview,altStarter.playerUid,career);
  assert.equal(preview.starterUid,altStarter.playerUid);

  // Verificar que el Lineup base no sufrió ninguna mutación
  assert.equal(JSON.stringify(career.teams.team_licey.generalLineup),baseGeneralBefore);
  assert.equal(JSON.stringify(career.teams.team_licey.rosterPlan?.battingLineups??{}),baseDatedBefore);

  // Confirmar y ejecutar el partido en el motor
  const applied=applyMatchdayPreviewToPrepared(career,preview);
  const ownSide=fixture.homeTeamUid==='team_licey'?'home':'away';
  assert.equal(applied.clubs[ownSide].pitcherUid,altStarter.playerUid);
  assert.equal(applied.clubs[ownSide].lineup[8].playerUid,benchUid);
  assert.equal(applied.clubs[ownSide].lineup[0].playerUid,originalSecond);

  const session=createCareerGameSession(career,applied);
  const result=session.advance('finish');
  assert.equal(result.match.status,'FINISHED');
  assert.equal(result.match.teams[ownSide].pitcherUid,altStarter.playerUid);
  assert.equal(result.match.teams[ownSide].initialLineup[8].playerUid,benchUid);

  const saved=completeRegularDayWithResult(career,date,review,result).career;
  assert.equal(JSON.stringify(saved.teams.team_licey.generalLineup),baseGeneralBefore);
  assert.equal(JSON.stringify(saved.teams.team_licey.rosterPlan?.battingLineups??{}),baseDatedBefore);

  const validation=validateState(saved,{catalog,decisions});
  assert.deepEqual(validation.errors,[]);
});

test('B14.37-2: Previa del Partido filtra estrictamente al Roster Diario activo (excluye semanal inactivo, reserva y lesionados)',()=>{
  let {career,fixture,date}=setupCareerWithDailyRoster();
  const team=career.teams.team_licey;
  const roundInfo=rosterForRound(team,fixture,career);
  const weeklyUids=roundInfo.weeklyRosterUids;
  const dailyUids=team.rosterPlan.daily[date];

  const weeklyOnlyBatter=weeklyUids.find(uid=>!dailyUids.includes(uid)&&career.players[uid]?.listedPosition!=='P');
  const reserveBatter=team.candidatePlayerUids.find(uid=>!weeklyUids.includes(uid)&&!dailyUids.includes(uid)&&career.players[uid]?.listedPosition!=='P');
  const dailyInjuredBatter=dailyUids.find(uid=>career.players[uid]?.listedPosition!=='P');
  const weeklyOnlyPitcher=weeklyUids.find(uid=>!dailyUids.includes(uid)&&career.players[uid]?.listedPosition==='P');

  assert.ok(weeklyOnlyBatter,'Debe existir un bateador solo en Roster Semanal');
  assert.ok(reserveBatter,'Debe existir un bateador en reserva');
  assert.ok(dailyInjuredBatter,'Debe existir un bateador en el Roster Diario para simular lesión');

  // Marcar al bateador diario como lesionado y colocarlo en generalLineup para probar alerta y reemplazo automático
  const nextGeneral=team.generalLineup.map((s,idx)=>idx===0?{...s,playerUid:weeklyOnlyBatter}:s);
  career={
    ...career,
    teams:{
      ...career.teams,
      team_licey:{
        ...team,
        generalLineup:nextGeneral,
        injuryPeriods:[...(team.injuryPeriods??[]),{playerUid:dailyInjuredBatter,startDate:date,returnDate:addCalendarDays(date,3)}]
      }
    }
  };

  const preview=buildMatchdayPreview(career,{fixture,stage:'calendar-round',reviewByUid:review});
  const allPreviewUids=new Set([
    ...preview.matchLineup.map(s=>s.playerUid),
    ...preview.matchBench.map(b=>b.playerUid),
    ...preview.eligibleDailyStarters.map(s=>s.playerUid),
    ...preview.dailyBullpen.map(r=>r.playerUid)
  ]);

  assert.equal(allPreviewUids.has(weeklyOnlyBatter),false);
  assert.equal(allPreviewUids.has(reserveBatter),false);
  assert.equal(allPreviewUids.has(dailyInjuredBatter),false);
  if(weeklyOnlyPitcher)assert.equal(allPreviewUids.has(weeklyOnlyPitcher),false);
  assert.ok(preview.preloadAlerts.length>=1,'Debe alertar por jugador lesionado o fuera del Roster Diario');

  assert.throws(()=>substituteMatchdayBatter(preview,preview.matchLineup[0].position,weeklyOnlyBatter,career),/Roster Diario/);
  assert.throws(()=>substituteMatchdayBatter(preview,preview.matchLineup[0].position,reserveBatter,career),/Roster Diario/);
  assert.throws(()=>substituteMatchdayBatter(preview,preview.matchLineup[0].position,dailyInjuredBatter,career),/Roster Diario/);
  if(weeklyOnlyPitcher){
    assert.throws(()=>setMatchdayStarter(preview,weeklyOnlyPitcher,career),/Roster Diario/);
  }
});

test('B14.37-3: Bullpen Disponible Hoy (Roster Diario) ordena relevistas activos por rol con mano y stamina en tiempo real',()=>{
  let {career,fixture,date}=setupCareerWithDailyRoster();
  const team=career.teams.team_licey;
  const dailyPitchers=team.rosterPlan.daily[date].filter(uid=>career.players[uid]?.listedPosition==='P');
  assert.ok(dailyPitchers.length>=4,'Se requieren al menos 4 lanzadores en el Roster Diario');

  const yesterday=addCalendarDays(date,-1);
  const relieverYesterday=dailyPitchers[1];
  const relieverFatigued=dailyPitchers[2];

  // Simular carga de pitcheo de ayer y fatiga alta en dos relevistas del Roster Diario
  career={
    ...career,
    players:{
      ...career.players,
      [relieverYesterday]:{...career.players[relieverYesterday],rolContrato:'preparador',rolContratoManual:true},
      [relieverFatigued]:{...career.players[relieverFatigued],rolContrato:'cerrador_estelar',rolContratoManual:true}
    },
    teams:{
      ...career.teams,
      team_licey:{
        ...team,
        rosterPlan:{
          ...team.rosterPlan,
          pitchingWorkload:{
            ...(team.rosterPlan?.pitchingWorkload??{}),
            [yesterday]:{
              ...(team.rosterPlan?.pitchingWorkload?.[yesterday]??{}),
              [relieverYesterday]:22,
              [relieverFatigued]:95
            }
          }
        }
      }
    }
  };

  const preview=buildMatchdayPreview(career,{fixture,stage:'calendar-round',reviewByUid:review});
  const dailyPitcherSet=new Set(dailyPitchers);
  assert.ok(preview.dailyBullpen.length>=1);
  for(const rp of preview.dailyBullpen){
    assert.ok(dailyPitcherSet.has(rp.playerUid),'Solo relevistas del Roster Diario');
    assert.notEqual(rp.playerUid,preview.starterUid,'El abridor no debe aparecer en el bullpen disponible');
    assert.ok(['Z','D'].includes(rp.hand),'Debe indicar mano Z o D');
    assert.ok(Number.isInteger(rp.stamina.pct),'Debe tener stamina en porcentaje');
  }

  // Verificar orden jerárquico según MATCHDAY_BULLPEN_ROLE_ORDER
  for(let i=1;i<preview.dailyBullpen.length;i++){
    const prevRank=MATCHDAY_BULLPEN_ROLE_ORDER.indexOf(preview.dailyBullpen[i-1].roleId);
    const curRank=MATCHDAY_BULLPEN_ROLE_ORDER.indexOf(preview.dailyBullpen[i].roleId);
    assert.ok(prevRank<=curRank,'Los relevistas deben quedar ordenados por su rol jerárquico');
  }

  const yesterdayEntry=preview.dailyBullpen.find(r=>r.playerUid===relieverYesterday);
  const fatiguedEntry=preview.dailyBullpen.find(r=>r.playerUid===relieverFatigued);
  if(yesterdayEntry){
    assert.match(yesterdayEntry.availabilityLabel,/Lanzó ayer|Disponible|Fatigado/);
  }
  if(fatiguedEntry){
    assert.match(fatiguedEntry.availabilityLabel,/Fatigado/);
    assert.equal(fatiguedEntry.canPitchToday,false);
  }

  const html=renderMatchdayPreview({preview,career,logos:{},playerPhotos:{},sponsorLogos:{}},esc);
  assert.match(html,/Lineup Definitivo del Partido \(1 al 9\)/);
  assert.match(html,/Bullpen Disponible Hoy \(Roster Diario\)/);
  assert.match(html,/Confirmar e Iniciar Play by Play/);
  assert.match(html,/Confirmar y Simular Partido/);
  assert.match(html,/no modifican ni sobrescriben/i);
  assert.match(html,/draggable="true"/);
  assert.match(html,/data-drag-kind="order"/);
  assert.match(html,/data-drag-kind="bench"/);
});

test('B14.38-1: applyMatchdayDrop permite arrastrar y soltar en Previa del Partido sin alterar generalLineup y respeta Roster Diario',()=>{
  const {career,fixture,date}=setupCareerWithDailyRoster();
  const baseGeneralBefore=JSON.stringify(career.teams.team_licey.generalLineup);
  let preview=buildMatchdayPreview(career,{fixture,stage:'calendar-round',reviewByUid:review});

  // 1) Arrastrar turno 1 al turno 3 (order -> order)
  const firstUid=preview.matchLineup[0].playerUid;
  const thirdUid=preview.matchLineup[2].playerUid;
  const reordered=applyMatchdayDrop(preview,{kind:'order',index:0,playerUid:firstUid},{kind:'order',index:2,playerUid:thirdUid},career);
  assert.equal(reordered.changed,true);
  assert.equal(reordered.preview.matchLineup[2].playerUid,firstUid);

  // 2) Arrastrar bateador de banca del Roster Diario al primer turno (bench -> order)
  const benchUid=reordered.preview.matchBench[0].playerUid;
  const targetPos=reordered.preview.matchLineup[0].position;
  const subbed=applyMatchdayDrop(reordered.preview,{kind:'bench',playerUid:benchUid},{kind:'order',index:0,pos:targetPos},career);
  assert.equal(subbed.changed,true);
  assert.equal(subbed.preview.matchLineup[0].playerUid,benchUid);

  // 3) Arrastrar titular hacia la banca (order -> bench)
  const swappedBack=applyMatchdayDrop(subbed.preview,{kind:'order',index:0,pos:targetPos,playerUid:benchUid},{kind:'bench',playerUid:reordered.preview.matchLineup[0].playerUid},career);
  assert.equal(swappedBack.changed,true);
  assert.equal(swappedBack.preview.matchLineup[0].playerUid,reordered.preview.matchLineup[0].playerUid);

  // 4) Rechazar jugador fuera del Roster Diario al arrastrar desde banca
  const team=career.teams.team_licey;
  const dailySet=new Set(team.rosterPlan.daily[date]);
  const nonDailyUid=team.candidatePlayerUids.find(uid=>!dailySet.has(uid)&&career.players[uid]?.listedPosition!=='P');
  assert.ok(nonDailyUid);
  assert.throws(()=>applyMatchdayDrop(preview,{kind:'bench',playerUid:nonDailyUid},{kind:'order',index:0,pos:preview.matchLineup[0].position},career),/Roster Diario/);

  // El Lineup base guardado permanece intacto
  assert.equal(JSON.stringify(career.teams.team_licey.generalLineup),baseGeneralBefore);
});

test('B14.38-2: Calibración realista LIDOM mantiene promedio de carreras moderado y validación limpia',()=>{
  let career=createCareer({managerName:'Calibración LIDOM',teamId:'licey',catalog,decisions});
  for(let i=0;i<6;i++){
    career=playCareerRound(career,career.universe.rosterCalendar[i].date,review);
  }
  const games=career.universe.games;
  assert.equal(games.length,18);
  const totalRuns=games.reduce((sum,g)=>sum+g.match.score.away+g.match.score.home,0);
  const avgRuns=totalRuns/games.length;
  assert.ok(avgRuns>=5.5&&avgRuns<=9.5,`El promedio total de carreras (${avgRuns.toFixed(2)}) debe mantenerse en rango realista LIDOM`);
  assert.equal(validateState(career,{catalog,decisions}).ok,true);
});

test('B14.40: Marcador de Play by Play protege el tamaño de escudos .team-crest y mantiene tasa realista de chase rate',()=>{
  const playerCss=readFileSync(new URL('../css/player-ui.css',import.meta.url),'utf8');
  assert.match(playerCss,/\.live-scoreboard strong span:not\(\.team-crest\)/);
  assert.ok(CAREER_PITCH_PROFILE.outsideSwing>=0.32,`outsideSwing (${CAREER_PITCH_PROFILE.outsideSwing}) debe ser >= 0.32`);
});
