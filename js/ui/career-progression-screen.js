import {careerProgressionForPlayer,PRACTICE_POINTS_PER_GAIN} from '../league/career-progression.js';
import {TRAINING_ACTIVITIES} from '../league/training-plan.js';

export function renderCareerProgression(career,player,escape,week){
  const ratings=careerProgressionForPlayer(career,player,week);
  if(!ratings.length)return '';
  return `<section class="integrity-item" aria-labelledby="career-progression-title">
    <h3 id="career-progression-title" class="section-title">Atributos de carrera · ${escape(player.name)}</h3>
    <p class="small">Cada ${PRACTICE_POINTS_PER_GAIN} puntos de práctica por área suman +1 al atributo asociado, hasta 99. La práctica se acumula entre temporadas.</p>
    <div class="scroll-table"><table class="table" aria-label="Atributos de carrera">
      <thead><tr><th scope="col">Atributo</th><th scope="col">Práctica acumulada</th><th scope="col">Base heredada</th><th scope="col">Mejora</th><th scope="col">Valor de carrera</th></tr></thead>
      <tbody>${ratings.map(({activity,label,practice,base,gain,value,isProtected})=>
        `<tr><th scope="row">${label}</th><td>${TRAINING_ACTIVITIES[activity]} · ${practice} pts</td>
          <td>${base??'Sin dato'}</td>
          <td>${isProtected?'Protegido':base===null?'Pendiente':(gain>0?'+':'')+gain}</td>
          <td>${value??'Sin dato'}</td></tr>`).join('')}</tbody>
    </table></div>
  </section>`;
}
