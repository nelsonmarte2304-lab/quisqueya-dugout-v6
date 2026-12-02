// Muestra determinista de la serie regular. Cada año empieza con la misma base de jugadores.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {advanceCalendarSeason,seasonYear} from '../js/league/calendar-seasons.js';
import {playCareerRound} from '../js/league/career-games.js';
import {careerSeasonStats} from '../js/league/career-season-stats.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
import {validateState} from '../js/storage/validation.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url)));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const review=new Map(read('revision_roster_b35.json').jugadores.map(row=>[row.id,row]));
const [requested='2026',destination]=process.argv.slice(2);
const year=Number(requested);
assert.ok(Number.isInteger(year)&&year>=2026&&year<=9998,'Indica el año de inicio de la temporada.');
const sides=['away','home'];
const battingFields=['AB','R','H','HR','BB','SO','SB','CS'];
const pitchingFields=['outs','H','R','BB','SO','HR','NP'];
const counter=keys=>Object.fromEntries(keys.map(key=>[key,0]));
const sum=(rows,key)=>rows.reduce((total,row)=>total+row[key],0);
const rounded=(numerator,denominator)=>denominator?Number((numerator/denominator).toFixed(3)):null;
const dayNumber=date=>Date.parse(date)/86400000;

let career=createCareer({catalog,decisions,teamId:'licey',managerName:'Medición B8.3'});
while(seasonYear(career.universe.seasonLabel)<year)career=advanceCalendarSeason(career,catalog.teams);
for(const {date,round} of career.universe.rosterCalendar){
  career=playCareerRound(career,date,review);
  if(round%10===0)console.error(career.universe.seasonLabel+' · '+round+'/50 jornadas');
}
const season=career.universe.seasonLabel,games=career.universe.games;
const check=validateState(career,{catalog,decisions});
assert.ok(check.ok,JSON.stringify(check.errors));
assert.equal(games.length,150);

const batting=counter(battingFields),pitching=counter(pitchingFields);
const usage=new Map(),uniquePitchers=new Set(),relieverDates=new Map();
const teams=Object.fromEntries(catalog.teams.map(team=>[team.teamUid,{equipo:team.name,
  juegos:0,carreras:0,HR:0,SB:0,cambios:0,outsAbridor:0}]));
let close=0,wide=0,extras=0,shutouts=0,changes=0,starterOuts=0,starterPitches=0,
  completeGames=0,shortStarts=0,noAvailableRelievers=0,chargedFour=0,chargedFourWithRelief=0,
  pitchesAfterFour=0,continuedAfterFour=0,longAfterFour=0,maximumAfterFour=0;
let steals=0,caught=0,pendingWins=0;
const examples=[];

for(const {match,date} of games){
  const box=buildBoxScore(match);
  assert.deepEqual(box.score,match.score);
  const margin=Math.abs(match.score.home-match.score.away);
  close+=Number(margin===1);
  wide+=Number(margin>=6);
  extras+=Number(match.inning>9);
  shutouts+=Number(Math.min(match.score.home,match.score.away)===0);
  pendingWins+=Number(box.decisions.winStatus!=='DERIVED');
  for(const event of match.events){
    if(event.type!=='RUNNER_EVENT')continue;
    steals+=Number(event.outcome.startsWith('STEAL_'));
    caught+=Number(event.outcome.startsWith('CAUGHT_STEALING_'));
  }
  for(const side of sides){
    const team=match.teams[side], line=teams[team.teamUid];
    const hitters=Object.values(box.batting[side]), pitchers=Object.values(box.pitching[side]);
    const starter=box.pitching[side][team.pitcherUid],relief=pitchers.filter(p=>p.playerUid!==team.pitcherUid);
    const starterChanges=match.events.filter(event=>event.type==='PITCHER_CHANGED'&&event.teamUid===team.teamUid);
    assert.equal(starterChanges.length,relief.length);
    assert.equal(sum(hitters,'R'),match.score[side]);
    const rival=side==='home'?'away':'home';
    assert.equal(sum(pitchers,'R'),match.score[rival]);
    for(const key of battingFields)batting[key]+=sum(hitters,key);
    for(const key of pitchingFields)pitching[key]+=sum(pitchers,key);

    line.juegos++;
    line.carreras+=match.score[side];
    line.HR+=sum(hitters,'HR');
    line.SB+=sum(hitters,'SB');
    line.cambios+=relief.length;
    line.outsAbridor+=starter.outs;
    changes+=relief.length;
    starterOuts+=starter.outs;
    starterPitches+=starter.NP;
    completeGames+=Number(!relief.length);
    shortStarts+=Number(starter.outs<15);
    noAvailableRelievers+=Number(team.pitchingStaff.length===1);
    pitchers.forEach(p=>uniquePitchers.add(p.playerUid));
    for(const {playerUid} of relief){
      usage.set(playerUid,(usage.get(playerUid)??0)+1);
      if(!relieverDates.has(playerUid))relieverDates.set(playerUid,new Set());
      relieverDates.get(playerUid).add(date);
    }

    const startChanged=starterChanges[0]?.sequence??Infinity;
    const startsRuns=match.events.filter(event=>event.type==='RUN_SCORED'&&!event.automaticRunner
      &&event.responsiblePitcherUid===team.pitcherUid&&event.sequence<startChanged);
    const fourth=startsRuns[3];
    if(fourth){
      chargedFour++;
      if(team.pitchingStaff.length>1){
        chargedFourWithRelief++;
        const after=match.events.filter(event=>event.type==='PITCH_RESOLVED'&&event.pitcherUid===team.pitcherUid
          &&event.sequence>fourth.sequence&&event.sequence<startChanged).length;
        pitchesAfterFour+=after;
        continuedAfterFour+=Number(after>0);
        longAfterFour+=Number(after>=10);
        maximumAfterFour=Math.max(maximumAfterFour,after);
        if(after>=10)examples.push({fecha:date,equipo:team.name,abridor:team.pitcherName,
          entrada:fourth.inning,lanzamientosAdicionales:after,huboRelevo:relief.length>0});
      }
    }
  }
}

const stats=careerSeasonStats(career,season);
assert.equal(stats.games,games.length);
for(const key of battingFields)assert.equal(sum(stats.batting,key),batting[key],key);
for(const key of pitchingFields)assert.equal(sum(stats.pitching,key),pitching[key],key);
assert.equal(stats.pendingWins,pendingWins);
assert.equal(steals,batting.SB);
assert.equal(caught,batting.CS);

let consecutive=0,threeInRow=0,maxStreak=0;
for(const dates of relieverDates.values()){
  let previous=-Infinity,streak=0;
  for(const date of [...dates].sort()){
    const day=dayNumber(date);
    streak=day===previous+1?streak+1:1;
    consecutive+=Number(streak>=2);
    threeInRow+=Number(streak>=3);
    maxStreak=Math.max(maxStreak,streak);
    previous=day;
  }
}
const outings=games.length*2;
const result={
  temporada:season,juegos:games.length,
  marcadores:{carrerasPorJuego:rounded(batting.R,games.length),carrerasTotales:batting.R,
    porUnaCarrera:close,diferenciaDeSeisOMas:wide,entradasExtras:extras,blanqueadas:shutouts},
  bateo:{promedio:rounded(batting.H,batting.AB),HR:batting.HR,BB:batting.BB,SO:batting.SO,
    robos:steals,atrapadosRobando:caught,porcentajeRobos:rounded(100*steals,steals+caught)},
  abridores:{salidas:outings,outsPromedio:rounded(starterOuts,outings),lanzamientosPromedio:rounded(starterPitches,outings),
    menosDeCincoEntradas:shortStarts,juegosSinRelevo:completeGames,sinRelevoDisponible:noAvailableRelievers,
    cuatroCarrerasAntesDelCambio:chargedFour,conRelevoDisponible:chargedFourWithRelief,
    conAlMenosUnLanzamientoMas:continuedAfterFour,conDiezOMasLanzamientosAdicionales:longAfterFour,
    lanzamientosAdicionalesTotales:pitchesAfterFour,maximoLanzamientosAdicionales:maximumAfterFour,ejemplos:examples},
  bullpen:{cambios:changes,cambiosPorClubPorJuego:rounded(changes,outings),
    relevistasUtilizados:usage.size,lanzadoresTotalesUtilizados:uniquePitchers.size,
    mayorCantidadDeRelevosDeUnLanzador:Math.max(0,...usage.values()),diasConsecutivos:consecutive,
    tresOMasDiasSeguidos:threeInRow,rachaMaximaDeDias:maxStreak},
  victoriasPendientes:pendingWins,equipos:Object.values(teams),diferenciasEstadisticas:0
};
const json=JSON.stringify(result,null,2);
if(destination)writeFileSync(destination,json+'\n');
console.log(json);
