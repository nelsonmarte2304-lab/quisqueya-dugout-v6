import {stadiumLink} from './franchise-screen.js';
import {regularQualification} from '../league/regular-qualification.js';
import {scheduleDateLabel} from '../league/regular-schedule.js';
import {stadiumForGame} from '../league/stadiums.js';

export function renderRegularQualification(career,escape,{archived,canSave,busy,liveStage}){
  const state=regularQualification(career);
  const closure=career.universe.regularClosures?.[career.universe.seasonLabel];
  const games=closure?.games??[];
  const name=uid=>escape(career.teams[uid]?.name??uid);
  let status='Serie regular en curso';
  let action='';
  if(state.status==='incomplete'&&!archived&&state.total){
    action=`<button class="button" type="button" data-act="regular-fill" ${!canSave?'disabled':''}>Simular serie restante</button>`;
  }else if(state.status==='ready'){
    status=state.groupAtCut.length?'Serie completa · Hay cupos por desempatar':'Serie completa · Cuatro clasificados';
    if(!archived)action=`<button class="button primary" type="button" data-act="regular-close" ${!canSave?'disabled':''}>Cerrar serie regular</button>`;
  }else if(state.status==='tiebreak'){
    status='Cierre registrado · Desempate pendiente';
    if(!archived)action=`<button class="button primary" type="button" data-act="regular-tiebreak" ${!canSave?'disabled':''}>Simular desempate</button>
      ${liveStage==='regular-qualification-title'?'<button type="button" class="button" data-act="live-next">Jugar Play by Play</button>':''}`;
  }else if(state.status==='qualified'){
    status='Serie regular cerrada · Round Robin definido';
  }else if(state.status==='review'){
    status='Serie completa · Empate múltiple pendiente de revisión';
  }
  return `<section class="card" aria-labelledby="regular-qualification-title">
    <h2 class="section-title" id="regular-qualification-title" tabindex="-1">Cierre de la serie regular</h2>
    <p><strong>${status}</strong> · ${state.played}/${state.total} partidos</p>
    ${state.qualified?.length?`<h3>${closure?'Clasificados al Round Robin':'Con cupo asegurado'}</h3>
      <ol>${state.qualified.map(uid=>`<li>${name(uid)}</li>`).join('')}</ol>`:''}
    ${state.groupAtCut?.length?`<p class="small">Empate en la línea de clasificación · ${state.groupAtCut.map(name).join(' · ')}</p>`:''}
    ${state.fixtures?.length?`<div class="scroll-table"><table class="table" aria-label="Juegos de desempate">
      <thead><tr><th scope="col">Fecha</th><th scope="col">Visitante</th><th scope="col">Local</th><th scope="col">Estadio</th><th scope="col">Resultado</th></tr></thead>
      <tbody>${state.fixtures.map((fixture,index)=>{
        const score=games[index]?.match.score;
        return `<tr><th scope="row">${escape(scheduleDateLabel(fixture.date))}</th><td>${name(fixture.awayTeamUid)}</td>
          <td>${name(fixture.homeTeamUid)}</td><td>${stadiumLink(stadiumForGame(fixture),escape)}</td>
          <td>${score?`<strong>${score.away} – ${score.home}</strong> · <button class="nav-link" type="button"
            data-act="regular-tiebreak-box" data-id="${index}" aria-label="Ver Box Score del desempate ${index+1}">Ver Box Score</button>`:'Pendiente'}</td></tr>`;
      }).join('')}</tbody></table></div>`:''}
    ${action?`<div class="button-row">${action}</div>`:''}
    <p id="regular-fill-progress" role="status" class="small">${busy?'Procesando…':''}</p>
  </section>`;
}
