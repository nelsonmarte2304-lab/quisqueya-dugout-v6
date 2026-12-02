import {attributeEvidenceStates,pitchAttributeFields,positionAttributeGroups} from '../league/attribute-framework.js';
import {historicalAttributes} from '../league/historical-attributes.js';

function attributeList(fields,escape){
  return `<dl>${fields.map(([label,meaning])=>`<dt><strong>${escape(label)}</strong></dt><dd>${escape(meaning)}</dd>`).join('')}</dl>`;
}

export function renderAttributeFramework(escape){
  return `<section class="card" aria-labelledby="attribute-framework-title">
    <h2 id="attribute-framework-title" class="section-title">Criterios de atributos de carrera</h2>
    <p class="small">El diseño del piloto recupera los 29 atributos de V1.9. La cobertura histórica corresponde a su base de 384 fichas.</p>
    <details class="profile-source"><summary>29 atributos del catálogo histórico</summary>
      <div class="scroll-table"><table class="table" aria-label="29 atributos del catálogo histórico">
        <thead><tr><th scope="col">Código</th><th scope="col">Atributo</th><th scope="col">Área</th><th scope="col">Con valor en V1.9</th></tr></thead>
        <tbody>${historicalAttributes.map(({code,name,category,ratingsInSource})=>`<tr>
          <th scope="row">${escape(code)}</th><td>${escape(name)}</td><td>${escape(category)}</td><td>${ratingsInSource}/384</td></tr>`).join('')}</tbody>
      </table></div>
    </details>
    <details class="profile-source"><summary>Posiciones y repertorios</summary>
      <div class="scroll-table"><table class="table" aria-label="Atributos por posición">
        <thead><tr><th scope="col">Posición</th><th scope="col">Atributos previstos</th></tr></thead>
        <tbody>${positionAttributeGroups.map(({label,positions,attributes})=>`<tr>
          <th scope="row">${escape(label+' · '+positions.join(', '))}</th>
          <td>${escape(attributes.map(([name])=>name).join(', '))}</td></tr>`).join('')}</tbody>
      </table></div>
      <h3>Datos de cada lanzamiento</h3>${attributeList(pitchAttributeFields,escape)}
    </details>
    <details class="profile-source"><summary>Escala de 1 a 99 y fuentes</summary>
      <p class="small">Se compara la misma métrica en grupos con liga, período, nivel y rol comparables. El punto medio de la muestra equivale a 50. Una posición relativa más favorable produce un valor mayor. El piloto contrastará este criterio con la normalización robusta de V1.9 y revisará las estimaciones por separado.</p>
      ${attributeList(attributeEvidenceStates,escape)}
    </details>
  </section>`;
}

export function renderPositionAttributeGuide(position,escape){
  const group=positionAttributeGroups.find(({positions})=>positions.includes(position));
  if(!group)return '';
  return `<section class="card">
    <details class="profile-source">
      <summary>Atributos previstos para ${escape(position)}</summary>
      ${attributeList(group.attributes,escape)}
      ${position==='P'?`<h3>Datos de cada lanzamiento</h3>${attributeList(pitchAttributeFields,escape)}`:''}
    </details>
  </section>`;
}
