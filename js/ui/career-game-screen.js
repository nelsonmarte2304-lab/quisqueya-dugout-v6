import {CAREER_RANGE_MODEL,isCareerFieldingModel} from '../engine/career-fielding.js';
import {careerStealStrategies} from '../engine/career-steal-strategy.js';
import {CAREER_HIT_ADVANCE_MODEL} from '../engine/career-hit-advances.js';
import {CAREER_CATCHER_STEAL_MODEL,CAREER_STEAL_MODEL} from '../engine/career-steal-ratings.js';
import {repertoireCountContext} from '../engine/repertoire-count-b114.js';
import {repertoirePilotForOffense} from '../engine/career-repertoires.js';
import {OFFICIAL_ATTRIBUTE_MODEL} from '../engine/career-attributes-official.js';
import {EXPANDED_ATTRIBUTE_MODEL} from '../engine/career-attributes-b107.js';
import {CAREER_ATTRIBUTE_MODEL} from '../engine/career-attributes-b105.js';
import {playerProfileLink} from './player-profile-screen.js';
import {buildBoxScore} from '../scoring/box-score.js';
import {computeMatchWinProbability,renderWinProbabilityChart} from '../scoring/win-probability.js';
import {describeBattedPlay} from './career-live-play.js';
import {describeLiveContact} from './career-live-commentary.js';
import {careerStandings} from '../league/career-games.js';
import {scheduleDateLabel} from '../league/regular-schedule.js';
import {stadiumForGame} from '../league/stadiums.js';

const sides=['away','home'];

export function gameStatPhase(fixture){
  const gameId=fixture?.gameId??'';
  if(fixture?.forQualification)return 'regularTiebreak';
  if(gameId.startsWith('serie-final-'))return 'final';
  if(gameId.startsWith('round-robin-desempate-'))return 'roundRobinTiebreak';
  if(gameId.startsWith('round-robin-'))return 'roundRobin';
  return 'regular';
}

function table(headers,rows,escape,players){
  return `<div class="scroll-table"><table class="table"${players?` id="${escape(players.id)}" aria-label="${escape(players.label)}"`:''}>
    <thead><tr>${headers.map(value=>`<th scope="col">${escape(value)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(([label,...values])=>`<tr><th scope="row">${players?playerProfileLink(label,escape):escape(label)}</th>${values.map(value=>`<td>${escape(value)}</td>`).join('')}</tr>`).join('')}</tbody>
  </table></div>`;
}

function repertoireBox(match,pilot,names,escape,technical){
  if(!pilot)return '';
  const byPitcher=new Map();
  for(const {type,pitcherUid,pitch,countBefore} of match.events){
    if(type!=='PITCH_RESOLVED'||pitch?.source!==pilot.source)continue;
    if(!byPitcher.has(pitcherUid))byPitcher.set(pitcherUid,new Map());
    const pitches=byPitcher.get(pitcherUid);
    const line=pitches.get(pitch.pitchType)??{count:0,sumMph:0,threeBalls:0,twoStrikes:0};
    line.count++;
    line.sumMph+=pitch.velocityMph;
    if(pilot.countWeights){
      const context=repertoireCountContext(countBefore);
      if(context!=='neutral')line[context]++;
    }
    pitches.set(pitch.pitchType,line);
  }
  if(!byPitcher.size)return technical?'<p class="small">Ningún lanzador del piloto participó en este partido.</p>':'';
  const decimal=new Intl.NumberFormat('es-DO',{minimumFractionDigits:1,maximumFractionDigits:1});
  const percent=new Intl.NumberFormat('es-DO',{style:'percent',maximumFractionDigits:1});
  const rows=[...byPitcher].flatMap(([uid,pitches])=>{
    const sample=pilot.sample[uid].pitches;
    const totalGame=[...pitches.values()].reduce((sum,line)=>sum+line.count,0);
    const totalSample=sample.reduce((sum,row)=>sum+row.count,0);
    return sample.map(({code,name,meanMph,count})=>{
      const line=pitches.get(code);
      const thrown=line?.count??0;
      return [names.get(uid)??uid,name,thrown,percent.format(thrown/totalGame),percent.format(count/totalSample),
        ...(pilot.countWeights?[line?.threeBalls??0,line?.twoStrikes??0]:[]),
        line?decimal.format(line.sumMph/thrown):'—',decimal.format(meanMph)];
    });
  });
  return `<details class="profile-source"><summary>Repertorios del partido${technical?' · Piloto '+pilot.mode:''}</summary>
    <p class="small">El uso de referencia se calcula entre los tipos incluidos en la simulación.</p>
    ${pilot.countWeights?'<p class="small">Los envíos en cuenta llena se incluyen en Tres bolas.</p>':''}
    ${table(['Lanzador','Pitcheo','Envíos','Uso en el partido','Uso de referencia',
      ...(pilot.countWeights?['Tres bolas','Dos strikes y hasta dos bolas']:[]),
      'Prom. simulado (mph)','Prom. PlayBall RD (mph)'],rows,escape)}
  </details>`;
}

function lineupWithSubstitutes(match,side){
  const {lineup,initialLineup}=match.teams[side];
  const changes=match.events.filter(event=>event.type==='CAREER_PLAYER_SUBSTITUTED'&&event.side===side);
  const hasSwaps=match.events.some(event=>event.type==='CAREER_DEFENSIVE_SWAPPED'&&event.side===side);
  if(!changes.length&&!hasSwaps)return lineup;
  return initialLineup.flatMap((starter,index)=>{
    const currentPos=lineup[index]?.position??starter.position;
    const starterEntry=currentPos!==starter.position?{...starter,position:`${starter.position}→${currentPos}`}:starter;
    return [starterEntry,...changes.filter(event=>event.slot===index+1)
      .map(event=>({playerUid:event.toUid,name:event.toName,position:currentPos!==event.position?`${event.position}→${currentPos}`:event.position}))];
  });
}

function catcherStealBox(match,escape,technical){
  if(match.careerBaserunning!==CAREER_CATCHER_STEAL_MODEL)return '';
  const rows=new Map(sides.flatMap(side=>lineupWithSubstitutes(match,side).filter(player=>player.position==='C')
    .map(player=>[player.playerUid,{name:player.name,allowed:0,caught:0}])));
  for(const event of match.events){
    if(event.type!=='RUNNER_EVENT')continue;
    const row=rows.get(event.catcherUid);
    if(!row)continue;
    if(event.outcome.startsWith('CAUGHT_STEALING_'))row.caught++;
    else row.allowed++;
  }
  const percent=new Intl.NumberFormat('es-DO',{style:'percent',maximumFractionDigits:1});
  return `<details class="profile-source"><summary>Robos frente al receptor${technical?' · Piloto B12.3':''}</summary>
    ${table(['Receptor','Intentos','Robos permitidos','Outs robando','% de capturas'],
      [...rows.values()].map(({name,allowed,caught})=>[name,allowed+caught,allowed,caught,
        allowed+caught?percent.format(caught/(allowed+caught)):'—']),escape)}
  </details>`;
}

function fieldingBox(match,escape,technical,outfield=false){
  const range=match.careerFielding===CAREER_RANGE_MODEL;
  if(outfield?!range:!isCareerFieldingModel(match.careerFielding))return '';
  const positions=outfield?['LF','CF','RF']:['3B','SS','2B','1B'];
  const catches=new Set(['FLY_OUT','LINE_OUT','LINE_DOUBLE_PLAY','SAC_FLY']);
  const label=outfield?'Cobertura de los jardines':'Fildeo en rodados';
  const version=range?'B13.2':'B13.1';
  const rows=new Map(sides.flatMap(side=>{
    const team=match.teams[side];
    const lineup=lineupWithSubstitutes(match,side);
    return positions.flatMap(position=>lineup.filter(player=>player.position===position)
      .map(({playerUid,name})=>[playerUid,{name,position,team:team.name,balls:0,resolved:0}]));
  }));
  for(const event of match.events){
    if(event.type!=='BALL_IN_PLAY')continue;
    const assignment=outfield?event.contact?.careerOutfieldFielder:event.contact?.careerGroundFielder;
    const row=rows.get(assignment?.fielderUid);
    if(!row)continue;
    row.balls++;
    if(outfield?catches.has(event.outcome):event.outcome==='FIELDING_ERROR')row.resolved++;
  }
  return `<details class="profile-source"><summary>${label}${technical?' · Piloto '+version:''}</summary>
    ${table(['Jugador','Equipo','Pos.',...(outfield?['Batazos asignados','Atrapados']:['Rodados asignados','Errores en rodados'])],
      [...rows.values()].map(({name,team,position,balls,resolved})=>[name,team,position,balls,resolved]),escape)}
  </details>`;
}

function hitAdvanceBox(match,escape,technical){
  if(match.careerHitAdvances!==CAREER_HIT_ADVANCE_MODEL)return '';
  const labels=new Map([
    ['FIRST_TO_THIRD_SINGLE','De primera a tercera con sencillo'],
    ['SECOND_TO_HOME_SINGLE','De segunda a home con sencillo'],
    ['FIRST_TO_HOME_DOUBLE','De primera a home con doble'],
  ]);
  const counts=new Map([...labels.keys()].map(key=>[key,{away:0,home:0}]));
  for(const {extraBase,half} of match.events){
    const row=counts.get(extraBase);
    if(row)row[half==='TOP'?'away':'home']++;
  }
  return `<details class="profile-source"><summary>Avances tras hits${technical?' · Piloto B12.2':''}</summary>
    ${table(['Avance',match.teams.away.name,match.teams.home.name],
      [...labels].map(([key,label])=>[label,counts.get(key).away,counts.get(key).home]),escape)}
  </details>`;
}

export function renderCareerStandings(career,escape,technical=true){
  if(!career)return '';
  const rows=careerStandings(career);
  return `<section class="card" aria-labelledby="career-standings-title">
    <h2 id="career-standings-title" class="section-title">Clasificación${technical?' de prueba':''} · ${escape(career.universe.seasonLabel)}</h2>
    <p class="small">Incluye todos los resultados guardados de esta temporada.</p>
    ${table(['Equipo','J','G','P','PCT'],rows.map(row=>[row.name,row.wins+row.losses,row.wins,row.losses,row.pct?.toFixed(3)??'—']),escape)}
  </section>`;
}

export function renderCareerGame({fixture,preview,result,saving,canSave,technical=true,pendingPressEvent=null},escape){
  const heading=`<div class="button-row"><button class="button ghost" data-act="career-game-back" ${saving?'disabled':''}>Volver al calendario</button></div>`;
  if(!fixture)return heading;
  const teams=result?.match.teams??preview?.clubs;
  const stage=fixture.stageLabel??(fixture.forQualification?'Desempate de clasificación':'Jornada '+fixture.round);
  const details=`<p>${escape(scheduleDateLabel(fixture.date))} · ${escape(stage)} · ${escape(stadiumForGame(fixture)?.name??'Estadio por definir')}</p>`;
  if(!teams)return heading;
  if(!result){
    return `${heading}<section class="card" aria-labelledby="career-game-title">
      <h2 id="career-game-title" class="section-title" tabindex="-1">${escape(teams.away.name)} en ${escape(teams.home.name)}</h2>
      ${details}<p class="small">El dirigente administra los relevos según los lanzamientos, la resistencia y la carga con la que llega cada pitcher.</p>
      <div class="two-col">${sides.map(side=>{
        const team=teams[side];
        return `<div><h3>${escape(team.name)}</h3>
          <p>Abridor <strong>${escape(team.pitcherName)}</strong> · ${team.automatic?'Alineación automática':'Alineación preparada'}</p>
          <p class="small">Relevistas disponibles ${team.pitchingStaff.length-1}</p>
          ${table(['Turno','Jugador','Pos.'],team.lineup.map((p,i)=>[i+1,p.name,p.position]),escape)}</div>`;
      }).join('')}</div>
      <div class="button-row"><button class="button primary" type="button" data-act="live-preview"
        ${saving||!canSave?'disabled':''}>Jugar Play by Play</button>
        <button class="button" type="button" data-act="career-game-play"
        ${saving||!canSave?'disabled':''}>${saving?'Simulando y guardando…':'Simular y guardar'}</button></div>
    </section>`;
  }
  const box=buildBoxScore(result.match);
  const pilot=repertoirePilotForOffense(result.match.careerOffense);
  const strategy=result.match.careerStealStrategy;
  const strategyTeam=strategy?sides.map(side=>teams[side]).find(team=>team.teamUid===strategy.teamUid):null;
  const pitcherNames=new Map(sides.flatMap(side=>{
    const team=teams[side];
    return [[team.pitcherUid,team.pitcherName],...(team.pitchingStaff??[]).map(({playerUid,name})=>[playerUid,name])];
  }));
  const decisionName=uid=>escape(pitcherNames.get(uid)??uid??'Pendiente');
  const {winnerPitcherUid,loserPitcherUid,savePitcherUid}=box.decisions;
  const columns=Array.from({length:result.match.inning},(_,index)=>index+1);
  return `${heading}<section class="card scoreboard-hero" aria-labelledby="career-game-title">
    <h2 id="career-game-title" class="section-title" tabindex="-1">${escape(teams.away.name)} ${box.score.away} – ${box.score.home} ${escape(teams.home.name)}</h2>
    ${details}<p class="small">Final · Resultado guardado · ${escape(result.season)}${!technical?'':pilot?` · Piloto de repertorios ${pilot.mode}`:result.match.careerOffense===OFFICIAL_ATTRIBUTE_MODEL?' · Atributos oficiales':result.match.careerOffense===EXPANDED_ATTRIBUTE_MODEL?' · Plantilla B10.7':result.match.careerOffense===CAREER_ATTRIBUTE_MODEL?' · Atributos B10':result.match.careerOffense?' · Modelo ofensivo piloto B8.3.1':''}</p>
    ${table(['Equipo',...columns,'C','H','E'],sides.map(side=>[
      teams[side].name,...columns.map(n=>box.innings[side][n-1]??(side==='home'?'X':'—')),
      box.score[side],box.battingTotals[side].H,box.fielding[side].E
    ]),escape)}
    <p class="small" id="career-pitching-decisions"><strong>Ganador</strong> ${decisionName(winnerPitcherUid)} ·
      <strong>Perdedor</strong> ${decisionName(loserPitcherUid)}${savePitcherUid?` · <strong>Salvamento</strong> ${decisionName(savePitcherUid)}`:''}</p>
    ${renderWinProbabilityChart(computeMatchWinProbability(result.match),teams.home.short??teams.home.name,teams.away.short??teams.away.name,escape)}
    ${pendingPressEvent?`<div class="postgame-press-banner" role="region" aria-label="Rueda de prensa post-partido pendiente">
      <div><strong>🎙️ ${escape(pendingPressEvent.triggerLabel)}</strong><p class="small" style="margin:2px 0 0">${escape(pendingPressEvent.reporter.name)} (${escape(pendingPressEvent.reporter.handle)}) espera tus declaraciones.</p></div>
      <button type="button" class="button primary" data-act="postgame-press-open" ${saving?'disabled':''}>Abrir Rueda de Prensa Post-Partido</button>
    </div>`:''}
  </section>
  <section class="card career-box-score" aria-label="Box Score del partido">
    <h2 class="section-title">Box Score</h2>
    <p class="small">BI · Bases intencionales. BR · Bases robadas. OR · Outs robando. BS · Salvamentos desperdiciados. HLD · Holds. — indica un dato pendiente o sin registro.</p>
    ${strategyTeam?`<p class="small">Estrategia de robos · ${escape(strategyTeam.name)} · ${careerStealStrategies[strategy.style].label}</p>`:''}
    ${technical&&result.match.careerBaserunning===CAREER_STEAL_MODEL?'<p class="small">Robos con atributos · Piloto B12.1</p>':''}
${catcherStealBox(result.match,escape,technical)}
    ${fieldingBox(result.match,escape,technical)}
    ${fieldingBox(result.match,escape,technical,true)}
    ${hitAdvanceBox(result.match,escape,technical)}
    ${repertoireBox(result.match,pilot,pitcherNames,escape,technical)}
    ${managerDecisionsBox(result.match,pitcherNames,escape)}
    ${notableBattedPlays(result.match,escape)}
    ${gameStatTables(result.match,box,escape,true)}
  </section>`;
}

function notableBattedPlays(match,escape){
  const names=new Map(sides.flatMap(side=>lineupWithSubstitutes(match,side).map(player=>[player.playerUid,player.name])));
  const plays=match.events.flatMap((event,index)=>{
    if(event.type!=='BALL_IN_PLAY')return [];
    const play=describeBattedPlay(match.events,index);
    return event.outcome==='HOME_RUN'||play.runs.length>=2?[play]:[];
  }).slice(-8);
  return plays.length?`<details class="profile-source"><summary>Batazos destacados</summary><ol>
    ${plays.map(play=>`<li>${play.event.half==='TOP'?'Alta':'Baja'} de la ${play.event.inning}.ª · ${escape(describeLiveContact(play,uid=>names.get(uid)??'Jugador'))}</li>`).join('')}
  </ol></details>`:'';
}

function gameStatTables(match,box,escape,final){
  return sides.map(side=>{
    const team=match.teams[side];
    const names=new Map((team.pitchingStaff??[]).map(player=>[player.playerUid,player.name]));
    names.set(team.pitcherUid,team.pitcherName);
    const batting=lineupWithSubstitutes(match,side).map(({playerUid,position})=>{
      const {name,AB,R,H,RBI,BB,IBB,SO,SB,CS,SH,PB}=box.batting[side][playerUid];
      return [final?{playerUid,name}:name,position,AB,R,H,RBI,BB,IBB,SO,SB,CS,SH,PB];
    });
    const pitching=Object.values(box.pitching[side]).map(p=>{
      const name=names.get(p.playerUid)??p.playerUid;
      return [final?{playerUid:p.playerUid,name}:name,'P',
        p.playerUid===team.pitcherUid?'Abridor':'Relevo',p.IP,p.H,p.R,p.unresolvedER?'—':p.ER,p.BB,p.IBB,p.SO,p.NP,p.WP,
        ...(final?[p.BS??'—',p.HLD??'—']:[])];
    });
    const battingLabel=team.name+' · Bateo',pitchingLabel=team.name+' · Pitcheo';
    return `<h3>${escape(battingLabel)}</h3>
      ${table(['Jugador','Pos.','VB','C','H','CE','BB','BI','K','BR','OR','SH','PB'],batting,escape,final?{id:'box-batting-'+side,label:battingLabel}:null)}
      <h3>${escape(pitchingLabel)}</h3>
      ${table(['Jugador','Pos.','Rol','IL','H','C','CL','BB','BI','K','Lanz.','WP',...(final?['BS','HLD']:[])],
        pitching,escape,final?{id:'box-pitching-'+side,label:pitchingLabel}:null)}`;
  }).join('');
}

export function renderLiveBoxScore(match,escape){
  const box=buildBoxScore(match);
  return `<section class="card live-box-score" id="live-box" aria-labelledby="live-box-title">
    <div class="space-between"><h2 class="section-title" id="live-box-title" tabindex="-1">Box Score en vivo</h2>
      <button type="button" class="button ghost" data-act="live-box">Cerrar Box Score</button></div>
    ${table(['Equipo','Carreras','Hits','Errores'],sides.map(side=>[
      match.teams[side].name,box.score[side],box.battingTotals[side].H,box.fielding[side].E
    ]),escape)}
    ${gameStatTables(match,box,escape,false)}
    <p class="small">BI · Bases intencionales. SH · Toque de sacrificio. BR · Bases robadas. OR · Outs robando.</p>
  </section>`;
}

function managerDecisionsBox(match,pitcherNames,escape){
  const names=new Map(sides.flatMap(side=>lineupWithSubstitutes(match,side).map(player=>[player.playerUid,player.name])));
  const labels={
    CAREER_MOUND_VISIT:event=>`Visita del coach a ${pitcherNames.get(event.pitcherUid)??'la lomita'}`,
    CAREER_INTENTIONAL_WALK:event=>`Base intencional a ${names.get(event.batterUid)??'bateador'}${event.forcedRun?' · carrera forzada':''}`
  };
  const orders={TAKE:'Tomar lanzamiento',HIT_AND_RUN:'Bateo y corrido',SAC_BUNT:'Toque de sacrificio',
    BUNT_HIT:'Toque para embasarse',SAFETY_SQUEEZE:'Toque para anotar',PITCH_AROUND:'Pitcheo cuidadoso'};
  let lastOrder=null;
  const rows=match.events.flatMap(event=>{
    const action=labels[event.type]?.(event)??(event.type==='PITCH_RESOLVED'?orders[event.careerCall??event.careerDefense]:null);
    if(event.type==='PLATE_APPEARANCE_ENDED'||event.type==='HALF_FINISHED')lastOrder=null;
    if(event.careerDefense&&event.careerDefense===lastOrder)return [];
    if(event.careerDefense)lastOrder=event.careerDefense;
    return action?[[`${event.half==='TOP'?'Alta':'Baja'} de la ${event.inning}.ª`,action]]:[];
  });
  return rows.length?`<details class="profile-source"><summary>Órdenes del dirigente</summary>
    ${table(['Entrada','Decisión'],rows,escape)}</details>`:'';
}
