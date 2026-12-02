import {renderExpandedRatingsSummary} from './career-expanded-ratings-screen.js';
import {renderAttributeFramework} from './attribute-framework-screen.js';
import {renderAttributeInventory} from './attribute-inventory-screen.js';
import {renderAttributePilot} from './attribute-pilot-screen.js';
import {rosterConditionReference} from '../league/rosters.js';
import {scheduleDateLabel} from '../league/regular-schedule.js';

function coverage(players,reviewByUid){
  const counts={birth:0,nationality:0,documented:0,inherited:0,ratings:0};
  for(const player of players){
    const review=reviewByUid.get(player.playerUid);
    const {source}=rosterConditionReference(player,review);
    if(review?.paisNacimiento)counts.birth++;
    if(review?.nacionalidadPublicada)counts.nationality++;
    if(source==='Documentada')counts.documented++;
    if(source==='Heredada')counts.inherited++;
    if(player.legacyRatings)counts.ratings++;
  }
  return counts;
}

function renderDataScope(catalog,reviewByUid,reviewDate,escape){
  const {players}=catalog;
  const {birth,nationality,documented,inherited,ratings}=coverage(players,reviewByUid);
  const total=players.length;
  const rows=[
    ['País de nacimiento',birth+' documentados',total-birth],
    ['Nacionalidad publicada',nationality+' documentadas',total-nationality],
    ['Condición LIDOM',documented+' documentadas · '+inherited+' heredadas',total-documented-inherited],
    ['Valoraciones de origen',ratings+' heredadas de V3.3',total-ratings],
  ];
  return `<section class="card" aria-labelledby="catalog-scope-title">
    <h2 id="catalog-scope-title" class="section-title">Datos del catálogo</h2>
    <p>El catálogo de origen reúne ${total} jugadores de ${catalog.teams.length} franquicias.
      El país de nacimiento, la nacionalidad publicada y la condición LIDOM se consultan por separado.</p>
    ${reviewByUid.size?`
      ${reviewDate?`<p class="small">Fecha de corte de la revisión documental · ${escape(scheduleDateLabel(reviewDate))}</p>`:''}
      <div class="scroll-table"><table class="table" aria-label="Cobertura de datos del catálogo">
        <thead><tr><th scope="col">Dato</th><th scope="col">Registrados</th><th scope="col">Pendientes o sin dato</th></tr></thead>
        <tbody>${rows.map(([label,recorded,pending])=>`<tr><th scope="row">${label}</th><td>${recorded}</td><td>${pending}</td></tr>`).join('')}</tbody>
      </table></div>`:`<p>Revisión documental sin cargar. El catálogo conserva ${ratings} jugadores con valoraciones heredadas.</p>`}
    <p class="small">Las fichas muestran las fuentes documentales disponibles. Los atributos de entrenamiento, los marcadores y las estadísticas de carrera se generan en el juego.</p>
  </section>`;
}

function renderFeatureScope(){
  return `<section class="card" aria-labelledby="feature-scope-title">
    <h2 class="section-title" id="feature-scope-title">Funciones y datos en esta versión</h2>
    <dl>
      <dt><strong>Modo carrera</strong></dt><dd>Calendario, plantillas, entrenamientos, gerencia, postemporada, estadísticas y archivo de temporadas. Los partidos nuevos usan un modelo ofensivo piloto.</dd>
      <dt><strong>Draft de Novatos 2026</strong></dt><dd>Recreación del sorteo histórico con su propio guardado.</dd>
      <dt><strong>Agencia libre de 2026</strong></dt><dd>Fichajes disponibles en la carrera de 2026–27. La lista histórica se puede consultar en otras temporadas.</dd>
      <dt><strong>Estadios y cuerpos técnicos</strong></dt><dd>Las fichas de estadios muestran medidas publicadas y fuentes de capacidad. El Tetelo Vargas muestra una estimación basada en cifras publicadas y el Julián Javier recoge la referencia de 2019–20. Los cuerpos técnicos se presentan como referencia.</dd>
      <dt><strong>Laboratorio T-061</strong></dt><dd>Exhibiciones experimentales con guardado independiente de la carrera.</dd>
    </dl>
  </section>`;
}

export function renderCatalogScope({catalog,decisions,reviewByUid,reviewDate,check,simulation},escape){
  return `<div class="stack">
    ${renderExpandedRatingsSummary(catalog.teams,escape)}
    ${renderAttributeInventory(catalog,escape)}
    ${renderAttributePilot(catalog.teams,escape,simulation)}
    ${renderAttributeFramework(escape)}
    ${renderDataScope(catalog,reviewByUid,reviewDate,escape)}
    ${renderFeatureScope()}
    <div class="two-col">
      <section class="card" aria-labelledby="career-integrity-title">
        <h2 id="career-integrity-title" class="section-title">Comprobación de carrera</h2>
        ${!check?'<p class="small">Abre o crea una carrera para validar su estado.</p>':`
          <div class="tag ${check.ok?'good':'warn'}">${check.ok?'ESTRUCTURA VÁLIDA':'HAY ERRORES'}</div>
          <p class="small">${check.errors.length} error(es) · ${check.warnings.length} advertencia(s)</p>
          ${[...check.errors,...check.warnings].map(issue=>`<div class="integrity-item">
            <strong>${escape(issue.code)}</strong><p class="small">${escape(issue.message)}</p></div>`).join('')}`}
      </section>
      <section class="card" aria-labelledby="protected-data-title">
        <h2 id="protected-data-title" class="section-title">Origen y datos protegidos</h2>
        <p class="small">Catálogo de origen V3.3 · SHA-256 <code title="${escape(catalog.sourceOriginalSha256)}">${escape(catalog.sourceOriginalSha256.slice(0,13))}…</code></p>
        <ul>${Object.entries(decisions.players).map(([name,decision])=>`<li>
          <strong>${escape(name)}</strong> · ${decision.approvedPitches
            ?`${decision.approvedPitches.length} lanzamientos aprobados`
            :`${escape(decision.approvedStatcastVelocityMph)} mph de referencia aprobados`}</li>`).join('')}</ul>
      </section>
    </div>
  </div>`;
}
