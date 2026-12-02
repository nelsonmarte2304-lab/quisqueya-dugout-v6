import {stadiumLink} from './franchise-screen.js';
import {careerMatchId} from '../league/career-games.js';
import {careerRoundRobin} from '../league/round-robin.js';
import {scheduleDateLabel} from '../league/regular-schedule.js';
import {stadiumForGame} from '../league/stadiums.js';
import {reentryPicks} from '../league/reentry-membership.js';

export function renderRoundRobin(career,escape,{archived,canSave,busy,liveStage}){
  const stage=careerRoundRobin(career);
  if(!stage)return '';
  const name=uid=>escape(career.teams[uid]?.name??uid);
  const next=stage.schedule[stage.results.size/2];
  const teamUid=career.manager.currentTeamUid;
  const rosterAction=archived?'Consultar roster':'Preparar roster';
  const canPlay=!archived&&canSave;
  const draftPending=!stage.results.size&&!reentryPicks(career).length;
  const controls=archived?'':!stage.started?
    `<button type="button" class="button primary" data-act="round-robin-start" ${!canPlay?'disabled':''}>Preparar Round Robin</button>`:
    next?`<button type="button" class="button primary" data-act="round-robin-play" data-id="${next.date}" ${!canPlay||draftPending?'disabled':''}>
      ${busy?'Simulando…':`Simular jornada ${next.round} del Round Robin`}</button>
    ${liveStage==='round-robin-title'?'<button type="button" class="button" data-act="live-next">Jugar Play by Play</button>':''}
    <button type="button" class="button" data-act="round-robin-fill" ${!canPlay||draftPending?'disabled':''}>Simular Round Robin restante</button>`:'';
  return `<section class="card" aria-labelledby="round-robin-title">
    <h2 class="section-title" id="round-robin-title" tabindex="-1">Round Robin · ${escape(stage.season)}</h2>
    ${!archived&&!stage.teams.includes(teamUid)?'<p class="small">Tu franquicia quedó eliminada en la Serie Regular. Puedes resolver el Draft de Reingreso y simular el Round Robin de la liga para continuar hacia la Serie Final y la siguiente temporada.</p>':''}
    <p>${stage.complete?'Round Robin completo':stage.results.size/2+' de '+stage.schedule.length+' jornadas simuladas'}</p>
    <p id="round-robin-fill-progress" class="small" role="status">${busy?'Procesando…':''}</p>
    ${stage.started&&draftPending&&!archived?'<p class="small">Completa el Draft de Reingreso para jugar la primera jornada.</p>':''}
    ${controls?`<div class="button-row">${controls}</div>`:''}
    ${stage.started?`<div class="scroll-table"><table class="table" aria-label="Clasificación del Round Robin">
      <thead><tr><th scope="col">Equipo</th><th scope="col">J</th><th scope="col">G</th><th scope="col">P</th><th scope="col">PCT</th></tr></thead>
      <tbody>${stage.standings.map(row=>`<tr><th scope="row">${name(row.teamUid)}</th><td>${row.wins+row.losses}</td>
        <td>${row.wins}</td><td>${row.losses}</td><td>${row.pct?.toFixed(3)??'—'}</td></tr>`).join('')}</tbody>
    </table></div>
    <div class="scroll-table"><table class="table" aria-label="Calendario del Round Robin">
      <thead><tr><th scope="col">Jornada</th><th scope="col">Fecha</th><th scope="col">Visitante</th><th scope="col">Local</th><th scope="col">Estadio</th><th scope="col">Roster</th><th scope="col">Partido</th></tr></thead>
      <tbody>${stage.schedule.flatMap(({round,date,games})=>games.map(game=>{
        const result=stage.results.get(careerMatchId({...game,date}));
        const score=result?.match.score;
        return `<tr><th scope="row">${round}</th><td>${escape(scheduleDateLabel(date))}</td>
          <td>${name(game.awayTeamUid)}</td><td>${name(game.homeTeamUid)}</td><td>${stadiumLink(stadiumForGame(game),escape)}</td>
          <td>${[game.homeTeamUid,game.awayTeamUid].includes(teamUid)?`<button class="nav-link" type="button"
            data-act="roster-date" data-id="${date}" aria-label="${rosterAction} · Round Robin · Jornada ${round}">${rosterAction}</button>`:'—'}</td>
          <td>${score?`<strong>${score.away} – ${score.home}</strong> · <button class="nav-link" type="button" data-act="round-robin-box"
            data-id="${date}/${game.gameId}" aria-label="Ver Box Score de Round Robin · Jornada ${round} · ${name(game.awayTeamUid)} en ${name(game.homeTeamUid)}">Ver Box Score</button>`:'Pendiente'}</td></tr>`;
      })).join('')}</tbody>
    </table></div>`:''}
  </section>`;
}
