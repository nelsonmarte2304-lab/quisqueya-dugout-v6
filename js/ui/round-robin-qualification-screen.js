import {stadiumLink} from './franchise-screen.js';
import {roundRobinQualification} from '../league/round-robin-qualification.js';
import {scheduleDateLabel} from '../league/regular-schedule.js';
import {stadiumForGame} from '../league/stadiums.js';

export function renderRoundRobinQualification(career,escape,{archived,canSave,liveStage}){
  const view=roundRobinQualification(career);
  if(!view)return '';
  const name=uid=>escape(career.teams[uid]?.name??uid);
  const canEdit=!archived&&canSave;
  const action=view.status==='ready'?['round-robin-close','Cerrar Round Robin']
    :view.status==='tiebreak'?['round-robin-tiebreak','Simular desempate del Round Robin']:null;
  const own=career.manager.currentTeamUid;
  return `<section class="card" aria-labelledby="round-robin-qualification-title">
    <h2 id="round-robin-qualification-title" class="section-title" tabindex="-1">Cierre del Round Robin</h2>
    <p><strong>${view.status==='qualified'?'Finalistas confirmados':view.status==='tiebreak'?'Desempate pendiente':'18 jornadas completas'}</strong></p>
    ${view.finalists.length?`<ol>${view.finalists.map(uid=>`<li>${name(uid)}</li>`).join('')}</ol>`:''}
    ${view.status==='qualified'?`<p>Primer juego de la final · Localía de <strong>${name(view.finalists[0])}</strong></p>`:''}
    ${view.fixtures.length?`<div class="scroll-table"><table class="table" aria-label="Desempates del Round Robin">
      <thead><tr><th scope="col">Fecha</th><th scope="col">Visitante</th><th scope="col">Local</th><th scope="col">Estadio</th>
        <th scope="col">Roster</th><th scope="col">Resultado</th></tr></thead>
      <tbody>${view.fixtures.map((fixture,index)=>{
        const score=view.games[index]?.match.score;
        const roster=view.status!=='ready'&&[fixture.homeTeamUid,fixture.awayTeamUid].includes(own);
        return `<tr><th scope="row">${escape(scheduleDateLabel(fixture.date))}</th><td>${name(fixture.awayTeamUid)}</td>
          <td>${name(fixture.homeTeamUid)}</td><td>${stadiumLink(stadiumForGame(fixture),escape)}</td>
          <td>${roster?`<button type="button" class="nav-link" data-act="roster-date" data-id="${fixture.date}"
            aria-label="${archived?'Consultar':'Preparar'} roster · Desempate del Round Robin ${index+1}">${archived?'Consultar':'Preparar'} roster</button>`:'—'}</td>
          <td>${score?`<strong>${score.away} – ${score.home}</strong> · <button type="button" class="nav-link" data-act="round-robin-tiebreak-box"
            data-id="${index}" aria-label="Ver Box Score del desempate del Round Robin ${index+1}">Ver Box Score</button>`:'Pendiente'}</td></tr>`;
      }).join('')}</tbody></table></div>`:''}
    ${action&&!archived?`<div class="button-row"><button type="button" class="button primary" data-act="${action[0]}" ${!canEdit?'disabled':''}>${action[1]}</button>
      ${liveStage==='round-robin-qualification-title'?'<button type="button" class="button" data-act="live-next">Jugar Play by Play</button>':''}</div>`:''}
  </section>`;
}
