import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {advanceCalendarSeason} from '../js/league/calendar-seasons.js';
import {careerRegularSeasonRecords} from '../js/league/career-records.js';
import {renderCareerRecords} from '../js/ui/career-records-screen.js';
import {careerSeasonStats} from '../js/league/career-season-stats.js';
import {renderCareerGame} from '../js/ui/career-game-screen.js';
import {validateState} from '../js/storage/validation.js';
import {careerFixture,playCareerRound} from '../js/league/career-games.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
import {CAREER_PITCHING_DECISIONS} from '../js/engine/match-engine.js';

const read=path=>JSON.parse(readFileSync(new URL('../data/'+path,import.meta.url)));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const initial=createCareer({managerName:'Prueba de estadísticas',teamId:'licey',catalog,decisions});
const [first,second]=initial.universe.rosterCalendar;
const career=playCareerRound(playCareerRound(initial,first.date),second.date);
const uid=career.manager.currentTeamUid;

test('B6.4 suma cada Box Score de la temporada y recalcula promedios a partir de los totales',()=>{
  const stats=careerSeasonStats(career);
  const boxes=career.universe.games.map(result=>buildBoxScore(result.match));
  const sum=(rows,field)=>rows.reduce((total,row)=>total+row[field],0);
  assert.equal(stats.games,6);
  assert.equal(sum(stats.batting,'H'),boxes.reduce((total,box)=>total+box.battingTotals.home.H+box.battingTotals.away.H,0));
  assert.equal(sum(stats.pitching,'H'),sum(stats.batting,'H'));
  assert.equal(sum(stats.batting,'R'),sum(stats.pitching,'R'));
  const twoGames=stats.batting.find(row=>row.GP===2&&row.AB&&row.H);
  assert.equal(twoGames.AVG,twoGames.H/twoGames.AB);
  assert.equal(twoGames.OPS,twoGames.OBP+twoGames.SLG);
  const pitcher=stats.pitching.find(row=>row.outs>0&&!row.unresolvedER);
  assert.equal(pitcher.ERA,pitcher.ER*27/pitcher.outs);
  assert.equal(pitcher.WHIP,(pitcher.H+pitcher.BB)*3/pitcher.outs);
  assert.equal(sum(stats.pitching,'W')+stats.pendingWins,stats.games);
  const boxLines=boxes.flatMap(box=>[...Object.values(box.pitching.home),...Object.values(box.pitching.away)]);
  assert.equal(sum(stats.pitching,'BS'),sum(boxLines,'BS'));
  assert.equal(sum(stats.pitching,'HLD'),sum(boxLines,'HLD'));
  const legacy=JSON.parse(JSON.stringify(career));
  for(const result of legacy.universe.games)delete result.match.careerPitchingDecisions;
  assert.ok(careerSeasonStats(legacy).pitching.every(row=>row.BS===null&&row.HLD===null));
});

test('B6.4 filtra por la franquicia del partido y conserva el acumulado después de archivar',()=>{
  const stats=careerSeasonStats(career,career.universe.seasonLabel,uid);
  assert.equal(stats.games,2);
  assert.ok(stats.batting.every(row=>row.teams.length===1&&row.teams[0]===uid));
  assert.equal(stats.pitching.reduce((count,row)=>count+row.GS,0),2);
  const archived=advanceCalendarSeason(JSON.parse(JSON.stringify(career)),catalog.teams);
  archived.teams[uid].candidatePlayerUids=[];
  assert.deepEqual(careerSeasonStats(archived,career.universe.seasonLabel,uid),stats);
  assert.deepEqual(careerSeasonStats(archived),{games:0,pendingWins:0,batting:[],pitching:[]});
});

test('B6.10 el filtro suma solamente los Box Score de la fase elegida, incluso luego de archivar',()=>{
  const season=career.universe.seasonLabel;
  const [regular,regularExtra,rr1,rr2,rrExtra,final]=career.universe.games;
  const view={...career,universe:{...career.universe,games:[regular],
    regularClosures:{[season]:{games:[regularExtra]}},roundRobin:{[season]:{games:[rr1,rr2]}},
    roundRobinClosures:{[season]:{games:[rrExtra]}},finalSeries:{[season]:{games:[final]}}}};
  const archive=advanceCalendarSeason(JSON.parse(JSON.stringify(view)),catalog.teams);
  const cases=[
    ['regular',[regular]],['regularTiebreak',[regularExtra]],['roundRobin',[rr1,rr2]],
    ['roundRobinTiebreak',[rrExtra]],['final',[final]]
  ];
  for(const [phase,results] of cases){
    const totals=careerSeasonStats(view,season,'',phase);
    const expectedRuns=results.reduce((sum,{match})=>sum+match.score.home+match.score.away,0);
    assert.equal(totals.games,results.length);
    assert.equal(totals.batting.reduce((sum,row)=>sum+row.R,0),expectedRuns);
    assert.deepEqual(totals,careerSeasonStats(archive,season,'',phase));
    assert.equal(careerSeasonStats(archive,archive.universe.seasonLabel,'',phase).games,0);
    const home=results[0].match.teams.home.teamUid;
    assert.ok(careerSeasonStats(view,season,home,phase).pitching.every(row=>row.teams.join()===home));
  }
});

test('B6.11 exige la serie regular completa y excluye resultados de postemporada',()=>{
  const season=career.universe.seasonLabel;
  assert.deepEqual(careerRegularSeasonRecords(career).seasons,[]);
  const complete={...career,universe:{...career.universe,rosterCalendar:[first,second]}};
  const records=careerRegularSeasonRecords(complete);
  assert.deepEqual(records.seasons,[season]);
  const stats=careerSeasonStats(complete);
  const hits=records.records.find(record=>record.field==='H');
  assert.equal(hits.best,Math.max(...stats.batting.map(player=>player.H)));
  assert.deepEqual(hits.holders.map(player=>player.playerUid).sort(),
    stats.batting.filter(player=>player.H===hits.best).map(player=>player.playerUid).sort());

  const withPlayoffs={...complete,universe:{...complete.universe,
    finalSeries:{[season]:{games:complete.universe.games}},
    roundRobin:{[season]:{games:complete.universe.games}}
  }};
  assert.deepEqual(careerRegularSeasonRecords(withPlayoffs),records);
  const duplicate=structuredClone(complete);
  duplicate.universe.games[5]=duplicate.universe.games[0];
  assert.deepEqual(careerRegularSeasonRecords(duplicate).seasons,[]);
});

test('B6.11 conserva las marcas empatadas entre temporadas al archivar y recargar',()=>{
  const season=career.universe.seasonLabel;
  const archived=advanceCalendarSeason(JSON.parse(JSON.stringify(career)),catalog.teams);
  const {universe}=archived;
  universe.calendarArchive[0].rosterCalendar=[first,second];
  const nextSeason=universe.seasonLabel;
  // Repite los resultados de la muestra para comprobar el empate entre dos temporadas.
  universe.rosterCalendar=[first,second];
  universe.games.push(...career.universe.games.map(game=>({...game,season:nextSeason})));
  const restored=JSON.parse(JSON.stringify(archived));
  const records=careerRegularSeasonRecords(restored);
  assert.deepEqual(records.seasons,[season,nextSeason]);
  const hits=records.records.find(record=>record.field==='H');
  assert.deepEqual(new Set(hits.holders.map(holder=>holder.season)),new Set([season,nextSeason]));
  const html=renderCareerRecords(records,restored.teams,String);
  assert.ok(html.includes(season)&&html.includes(nextSeason));
  assert.match(html,/Volver a estadísticas/);
  assert.match(html,/<th scope="row">Hits<\/th>/);
  assert.match(renderCareerRecords(careerRegularSeasonRecords(initial),initial.teams,String),/Completa los juegos/);
});

test('B6.11.1 contabiliza los robos y los outs robando de partidos de carrera',()=>{
  const stats=careerSeasonStats(career);
  const events=career.universe.games.flatMap(({match})=>match.events.filter(event=>event.type==='RUNNER_EVENT'));
  const stolen=events.filter(event=>event.outcome.startsWith('STEAL_'));
  const caught=events.filter(event=>event.outcome.startsWith('CAUGHT_STEALING_'));
  assert.ok(stolen.length&&caught.length);
  assert.ok(events.every(event=>['second','third'].includes(event.to)&&event.pitchCounted===false));
  assert.equal(stats.batting.reduce((count,row)=>count+row.SB,0),stolen.length);
  assert.equal(stats.batting.reduce((count,row)=>count+row.CS,0),caught.length);
  for(const event of stolen){
    const player=stats.batting.find(row=>row.playerUid===event.runnerUid);
    assert.ok(player.SB>0);
  }
  const saved=JSON.parse(JSON.stringify(career));
  assert.equal(validateState(saved,{catalog,decisions}).ok,true);
  assert.deepEqual(careerSeasonStats(saved),stats);
  const result=career.universe.games[0];
  const box=renderCareerGame({fixture:careerFixture(initial,result.date,first.games[0].gameId),result},String);
  assert.match(box,/<th scope="col">BR<\/th>/);
  assert.match(box,/<th scope="col">OR<\/th>/);
});

test('B6.12 rechaza una base de destino incoherente al cargar un robo',()=>{
  const saved=structuredClone(career);
  const event=saved.universe.games.flatMap(({match})=>match.events).find(event=>event.outcome==='STEAL_SECOND');
  assert.ok(event);
  event.outcome='STEAL_THIRD';
  assert.equal(validateState(saved,{catalog,decisions}).ok,false);
});

test('B9.6 calcula SVO y SV% con las apariciones cubiertas y conserva el SV histórico',()=>{
  const reviewByUid=new Map(read('revision_roster_b35.json').jugadores.map(row=>[row.id,row]));
  const sample=initial.universe.rosterCalendar.slice(0,15).reduce((career,day)=>
    playCareerRound(career,day.date,reviewByUid),initial);
  const season=sample.universe.seasonLabel;
  const withGames=games=>({...sample,universe:{...sample.universe,games}});
  const rowsFor=games=>careerSeasonStats(withGames(games),season).pitching;
  const scored=sample.universe.games.map(result=>({result,box:buildBoxScore(result.match)}));
  const rowFor=(uid,rows)=>rows.find(row=>row.playerUid===uid);

  const savedGame=scored.find(({box})=>box.decisions.savePitcherUid);
  const saveResult=savedGame.result;
  const saved=rowFor(savedGame.box.decisions.savePitcherUid,rowsFor([saveResult]));
  assert.equal(saved.SVO,1);
  assert.equal(saved.SVPct,1);
  const findPitcher=predicate=>{
    for(const {result,box} of scored){
      const player=Object.values(box.pitching).flatMap(Object.values).find(predicate);
      if(player)return rowFor(player.playerUid,rowsFor([result]));
    }
    assert.fail('La muestra no cubre el caso de pitcheo requerido.');
  };
  const blown=findPitcher(pitcher=>pitcher.BS===1&&pitcher.SV===0);
  assert.equal(blown.SVO,1);
  assert.equal(blown.SVPct,0);
  const hold=findPitcher(pitcher=>pitcher.HLD===1&&pitcher.BS===0&&pitcher.SV===0);
  assert.equal(hold.HLD,1);
  assert.equal(hold.SVO,0);
  assert.equal(hold.SVPct,null);

  const legacy=structuredClone(saveResult);
  legacy.match.careerPitchingDecisions=CAREER_PITCHING_DECISIONS;
  const oldRow=rowFor(saved.playerUid,rowsFor([legacy]));
  assert.equal(oldRow.SV,1);
  assert.equal(oldRow.SVO,null);
  assert.equal(oldRow.SVPct,null);
  const mixed=rowFor(saved.playerUid,rowsFor([legacy,saveResult]));
  assert.equal(mixed.SV,2);
  assert.equal(mixed.SVO,1);
  assert.equal(mixed.SVPct,1);

  const pending=scored.find(({result,box})=>{
    const {match}=result;
    const line=box.pitching[match.winner][match.activePitchers[match.winner]];
    return box.decisions.winStatus==='PENDING_OFFICIAL_SCORER'
      &&box.decisions.saveStatus==='NONE_SAVE_CONDITIONS'&&line.BS===0;
  });
  assert.ok(pending);
  const {match}=pending.result;
  const finisher=rowFor(match.activePitchers[match.winner],rowsFor([pending.result]));
  assert.equal(finisher.SVO,0);
  assert.equal(finisher.SVPct,null);
});
