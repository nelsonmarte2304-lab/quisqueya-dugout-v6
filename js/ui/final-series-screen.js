import {stadiumLink} from './franchise-screen.js';
import {careerFinalSeries} from '../league/final-series.js';
import {scheduleDateLabel} from '../league/regular-schedule.js';
import {stadiumForGame} from '../league/stadiums.js';

export function renderFinalSeries(career,escape,{archived,canSave,liveStage}){
  const series=careerFinalSeries(career);
  if(!series)return '';
  const name=uid=>escape(career.teams[uid]?.name??uid);
  const [first,second]=series.finalists;
  const own=career.manager.currentTeamUid;
  const ownFinalist=series.finalists.includes(own);
  const disabled=canSave?'':'disabled';
  return `<section class="card" aria-labelledby="final-series-title">
    <h2 id="final-series-title" class="section-title" tabindex="-1">Serie Final</h2>
    ${series.champion?`<p class="row-head"><strong>Campeón · ${name(series.champion)}</strong></p>`:''}
    <p><strong>${name(first)} ${series.wins[first]} – ${series.wins[second]} ${name(second)}</strong></p>
    <p class="small">Al mejor de siete juegos · Primer juego en casa de ${name(first)}</p>
    ${series.started?`<div class="scroll-table"><table class="table" aria-label="Calendario de la Serie Final">
      <thead><tr><th scope="col">Juego</th><th scope="col">Fecha</th><th scope="col">Visitante</th><th scope="col">Local</th>
        <th scope="col">Estadio</th><th scope="col">Roster</th><th scope="col">Resultado</th></tr></thead>
      <tbody>${series.fixtures.map((fixture,index)=>{
        const score=series.games[index]?.match.score;
        const canceled=series.champion&&!score;
        const roster=ownFinalist&&!canceled&&(archived||!score);
        return `<tr><th scope="row">${index+1}</th><td>${escape(scheduleDateLabel(fixture.date))}</td>
          <td>${name(fixture.awayTeamUid)}</td><td>${name(fixture.homeTeamUid)}</td><td>${stadiumLink(stadiumForGame(fixture),escape)}</td>
          <td>${roster?`<button type="button" class="nav-link" data-act="roster-date" data-id="${fixture.date}"
            aria-label="${archived?'Consultar':'Preparar'} roster · Juego ${index+1} de la Serie Final">${archived?'Consultar':'Preparar'} roster</button>`:'—'}</td>
          <td>${score?`<strong>${score.away} – ${score.home}</strong> · <button type="button" class="nav-link" data-act="final-series-box"
            data-id="${index}" aria-label="Ver Box Score del juego ${index+1} de la Serie Final">Ver Box Score</button>`
            :canceled?'No fue necesario':index<4?'Pendiente':'Si es necesario'}</td></tr>`;
      }).join('')}</tbody></table></div>`:''}
    ${!archived&&series.draftPending?'<p class="small">Completa el Draft de Importados para iniciar la Serie Final.</p>':''}
    ${!archived&&!series.started&&!series.draftPending?`<button type="button" class="button primary" data-act="final-series-start" ${disabled}>Crear calendario de la Serie Final</button>`:''}
    ${!archived&&series.next?`<div class="button-row"><button type="button" class="button primary" data-act="final-series-play"
      data-id="${series.next.gameId}" ${disabled}>Simular juego ${series.next.round} de la Serie Final</button>
      <button type="button" class="button" data-act="final-series-fill" ${disabled}>Simular Serie Final restante</button>
      ${liveStage==='final-series-title'?'<button type="button" class="button" data-act="live-next">Jugar Play by Play</button>':''}</div>`:''}
  </section>`;
}
