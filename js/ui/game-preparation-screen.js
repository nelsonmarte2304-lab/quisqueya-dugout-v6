import {TRAINING_FATIGUE_WARNING_POINTS} from '../league/game-preparation.js';

export function renderGamePreparation({ready,pending,warnings,trainingFatigue=[]},escape){
  const issues=list=>`<ul class="small">${list.map(issue=>`<li>${escape(issue.message)}</li>`).join('')}</ul>`;
  return `<section aria-labelledby="game-preparation-title" class="integrity-item">
    <div class="row-head">
      <h3 id="game-preparation-title" class="section-title">Revisión previa al partido</h3>
      <strong role="status" class="tag ${ready?'good':'warn'}">${ready?'Preparación completa':'Preparación pendiente'}</strong>
    </div>
    ${pending.length?issues(pending):'<p class="small">Roster, abridor y orden al bate completos para la jornada.</p>'}
    ${warnings.length?`<h4>Avisos</h4>${issues(warnings)}`:''}
    ${trainingFatigue.length?`<details>
      <summary>Fatiga de entrenamiento de los titulares</summary>
      <p class="small">Saldo al comenzar la fecha, con las actividades registradas hasta el día anterior. Se considera carga alta a partir de ${TRAINING_FATIGUE_WARNING_POINTS} puntos.</p>
      <div class="scroll-table"><table class="table" aria-label="Fatiga de entrenamiento de los titulares">
        <thead><tr><th scope="col">Puesto</th><th scope="col">Jugador</th><th scope="col">Fatiga al llegar</th></tr></thead>
        <tbody>${trainingFatigue.map(({position,name,points,high})=>
          `<tr><td>${escape(position)}</td><th scope="row">${escape(name)}</th><td>${points} pts${high?' · Alta':''}</td></tr>`).join('')}</tbody>
      </table></div>
    </details>`:''}
  </section>`;
}
