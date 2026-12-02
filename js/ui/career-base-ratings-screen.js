import {careerBaseRatings} from '../league/career-base-ratings.js';

const {profiles,labels}=careerBaseRatings;
const decimals=new Intl.NumberFormat('es-DO',{maximumFractionDigits:4});
const chip={stats:'Estimación con registro',neutral:'Base de juego',protected:'Referencia protegida'};
const slots=Object.values(profiles);
const countEvidence=profile=>Object.values(profile.ratings).filter(entry=>entry.source==='stats').length;

export function renderBaseRatingsSummary(){
  const documented=slots.filter(profile=>countEvidence(profile)>0).length;
  return `<section class="card" aria-labelledby="base-ratings-summary">
    <h2 id="base-ratings-summary" class="section-title">Atributos de plantilla · B10.6</h2>
    <p>${slots.length} fichas con OVR por posición · ${documented} con al menos una valoración respaldada por estadísticas.</p>
    <p class="small">Consulta la ficha de un jugador para ver la base de cada valoración. El OVR es una referencia de plantilla pendiente de auditoría.</p>
  </section>`;
}

export function renderBaseRatings(playerUid,escape){
  if(!Object.hasOwn(profiles,playerUid))return '';
  const profile=profiles[playerUid];
  const attributes=Object.entries(profile.ratings);
  const evidenced=countEvidence(profile);
  return `<section class="card" aria-labelledby="base-ratings-title">
    <h2 id="base-ratings-title" class="section-title">Atributos de plantilla · B10.6</h2>
    <p><strong>OVR ${profile.ovr}</strong> · ${escape(profile.position)}${profile.role?` · ${escape(profile.role)}`:''}
      · ${evidenced} de ${attributes.length} atributos respaldados por estadísticas.</p>
    <p class="small">${escape(profile.identity.reason)}. El 50 de base representa una estimación neutral para el juego. Los detalles protegidos conservan su referencia original.</p>
    <details class="profile-source"><summary>Ver atributos y procedencia</summary>
      <div class="scroll-table"><table class="table" aria-label="Atributos de plantilla por posición">
        <thead><tr><th scope="col">Atributo</th><th scope="col">Valor</th><th scope="col">Procedencia</th><th scope="col">Evidencia de serie regular</th></tr></thead>
        <tbody>${attributes.map(([key,{value,source,sample}])=>`<tr>
          <th scope="row">${escape(labels[key])}</th><td>${value}</td><td>${chip[source]}</td>
          <td>${sample?`${escape(sample.metric)} · ${decimals.format(sample.rate)} · muestra ${sample.n}/${sample.d} ·
            ${sample.seasons.map(year=>`${year}–${String(year+1).slice(-2)}`).join(', ')} · ${sample.peers} comparables`:'—'}</td>
        </tr>`).join('')}</tbody>
      </table></div>
    </details>
  </section>`;
}
