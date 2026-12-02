import {activeRepertoirePilot} from '../engine/career-repertoires.js';
import {officialRosterRatings as expandedRatings} from '../league/official-roster-ratings.js';
import {reportedRepertoireSummary,reportedRepertoires} from '../league/reported-repertoires.js';
import {buildRookieDetailedAttributes} from '../league/rookie-draft.js';

const {profiles,labels,summary}=expandedRatings;
const decimals=new Intl.NumberFormat('es-DO',{maximumFractionDigits:3});
const number=value=>Number.isFinite(value)?decimals.format(value):'—';
const chips={stats:'Estimación con registro',neutral:'Base de juego',protected:'Referencia protegida'};


export function renderExpandedRatingsSummary(teams,escape){
  const {playball,mlb,estimated}=reportedRepertoireSummary.counts;
  return `<section class="card" aria-labelledby="base-ratings-summary">
    <h2 id="base-ratings-summary" class="section-title">Atributos oficiales · B10.13</h2>
    <p>${summary.players} fichas con atributos y OVR oficiales.</p>
    <p>Repertorios de lanzadores · ${playball} con datos de PlayBall RD · ${mlb} con datos de MLB Pitch Arsenal · ${estimated} estimados por rol.</p>
    <p class="small">La ficha muestra el rol usado en el archivo externo junto a la posición del catálogo.</p>
    <details class="profile-source"><summary>Ver cobertura por franquicia</summary>
      <div class="scroll-table"><table class="table" aria-label="Cobertura de atributos B10.7 por franquicia">
        <thead><tr><th scope="col">Franquicia</th><th scope="col">Fichas</th><th scope="col">OVR medio</th></tr></thead>
        <tbody>${teams.map(({id,name})=>{
          const row=summary.byTeam[id];
          return row?`<tr><th scope="row">${escape(name)}</th><td>${row.total}</td><td>${number(row.ovr)}</td></tr>`:'';
        }).join('')}</tbody>
      </table></div>
    </details>
  </section>`;
}

function observedSample(sample,escape){
  if(!sample.seasons)return escape(sample.metric);
  const years=sample.seasons.join(', ');
  const count=sample.n===null?sample.d:`${sample.n}/${sample.d}`;
  return `${escape(sample.metric)} · ${number(sample.rate)} · muestra ${count} · ${escape(years)}${sample.peers?` · ${sample.peers} comparables`:''}${sample.confidence?' · '+escape(sample.confidence):''}`;
}

function repertoireSection(repertoire,escape){
  if(!repertoire)return '';
  if(repertoire.published){
    return `<details class="profile-source"><summary>Repertorio publicado por el equipo</summary>
      <p>${repertoire.rows.map(row=>escape(row.code)).join(' · ')}${repertoire.reportedMaxMph?` · Pico reportado ${repertoire.reportedMaxMph} mph`:''}</p>
      <p class="small">Identificación de tipos publicada por el equipo. Consulta los enlaces de la ficha para ver la fuente.</p>
    </details>`;
  }
  if(repertoire.approved){
    return `<details class="profile-source"><summary>Repertorio · referencias protegidas</summary>
      ${repertoire.velocity===undefined?'':`<p>${number(repertoire.velocity)} mph · referencia aprobada</p>`}
      <ul>${repertoire.rows.map(row=>`<li>${escape(row.name)}${row.speedMphRange?` · ${row.speedMphRange.join('–')} mph`:''}</li>`).join('')}</ul>
    </details>`;
  }
  return `<details class="profile-source"><summary>Repertorio medido · ${escape(repertoire.origin)} ${repertoire.season}</summary>
    <div class="scroll-table"><table class="table" aria-label="Mediciones del repertorio">
      <thead><tr><th scope="col">Pitcheo</th><th scope="col">Muestra</th><th scope="col">Velocidad (mph)</th>
        <th scope="col">Horizontal (pulg.)</th><th scope="col">Caída total (pulg.)</th><th scope="col">Inducido (pulg.)</th>
        <th scope="col">Uso (%)</th><th scope="col">Swings fallidos (%)</th></tr></thead>
      <tbody>${repertoire.rows.map(row=>`<tr><th scope="row">${escape(row.code)}</th><td>${row.samples}</td>
        ${[row.mph,row.horizontal,row.totalDrop,row.induced,row.usage,row.whiff].map(value=>`<td>${number(value)}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div>
    <p class="small">Movimiento y velocidades según la convención de Baseball Savant en MLB. Los porcentajes de uso pertenecen a la misma temporada.</p>
  </details>`;
}

function reportedRepertoireSection(playerUid,escape,technical){
  const profile=reportedRepertoires[playerUid];
  if(!profile)return '';
  const pilotProfile=activeRepertoirePilot.sample[playerUid];
  const pilotStatus=pilotProfile
    ?`Piloto ${activeRepertoirePilot.mode} · disponible con ${pilotProfile.pitches.length} tipos de pitcheo.`
    :`Piloto ${activeRepertoirePilot.mode} · usa el repertorio genérico en partidos de carrera.`;
  if(profile.source==='estimated'){
    return `<details class="profile-source"><summary>Repertorio y velocidades</summary>
      <p>El informe solo trae una estimación por rol. Sin mediciones disponibles para esta ficha.</p>
      ${technical?`<p class="small">${pilotStatus}</p>`:''}
    </details>`;
  }
  const playball=profile.source==='playball';
  const source=playball?'PlayBall RD (LIDOM)':'MLB Pitch Arsenal';
  const measurements=[
    profile.total===null?'':`${number(profile.total)} envíos en la muestra de carrera`,
    profile.averageMph===null?'':`Rectas, promedio ${number(profile.averageMph)} mph`,
    profile.peakMph===null?'':`Máximo publicado ${number(profile.peakMph)} mph`
  ].filter(Boolean);
  return `<details class="profile-source"><summary>Repertorio y velocidades · ${source}</summary>
    ${technical?`<p class="small">${pilotStatus}</p>`:''}
    ${profile.protectedReference?(technical?'<p>Referencia externa por conciliar. Los valores aprobados figuran en Repertorio · referencias protegidas.</p>':'<p>Los datos publicados se muestran junto a las referencias del jugador.</p>'):''}
    ${measurements.length?`<p>${measurements.join(' · ')}</p>`:''}
    ${profile.availableSeasons.length?`<p class="small">Temporadas listadas por la fuente · ${profile.availableSeasons.map(escape).join(', ')}.</p>`:''}
    <div class="scroll-table"><table class="table" aria-label="Repertorio y velocidades publicados">
      <thead><tr><th scope="col">Pitcheo</th><th scope="col">Envíos</th><th scope="col">Uso (%)</th>
        <th scope="col">Promedio (mph)</th><th scope="col">Máximo (mph)</th><th scope="col">Swings fallidos (%)</th></tr></thead>
      <tbody>${profile.rows.map(row=>`<tr><th scope="row">${escape(row.name)}</th>
        ${[row.count,row.usagePct,row.meanMph,row.peakMph,row.whiffPct].map(value=>`<td>${number(value)}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div>
    <p class="small">La raya indica un dato ausente o un máximo calculado o ajustado por el informe.</p>
  </details>`;
}

function renderDynamicPlayerRatings(player,escape,technical){
  if(!player)return '';
  const hasAttrs=Boolean(player.detailedAttributes)||Number.isFinite(player.legacyRatings?.ovr);
  if(!hasAttrs)return '';
  const rawAttrs=player.detailedAttributes??buildRookieDetailedAttributes(player);
  const entries=Object.entries(rawAttrs).filter(([key,val])=>labels[key]&&Number.isFinite(val));
  if(!entries.length)return '';
  const ovr=Number.isFinite(player.legacyRatings?.ovr)?player.legacyRatings.ovr:(rawAttrs.POT??62);
  const pot=Number.isFinite(player.legacyRatings?.potential)?player.legacyRatings.potential:(rawAttrs.POT??null);
  if(!technical){
    return `<section class="card attributes-card" aria-labelledby="base-ratings-title">
      <div class="attributes-header">
        <h2 id="base-ratings-title" class="section-title">Atributos</h2>
        <span class="overall-rating" aria-label="Valoración general ${ovr}">OVR <strong>${ovr}</strong>${pot?` · POT <strong>${pot}</strong>`:''}</span>
      </div>
      <dl class="attributes-grid">${entries.map(([key,value])=>`<div>
        <dt>${escape(labels[key])}</dt><dd>${value}</dd>
        <dd class="rating-track" aria-hidden="true"><span style="width:${Math.min(100,Math.max(0,value))}%"></span></dd>
      </div>`).join('')}</dl>
    </section>`;
  }
  return `<section class="card" aria-labelledby="base-ratings-title">
    <h2 id="base-ratings-title" class="section-title">Atributos · Draft / Desarrollo</h2>
    <p><strong>OVR ${ovr}</strong>${pot?` · POT ${pot}`:''} · Posición ${escape(player.listedPosition??'—')}</p>
    <details class="profile-source"><summary>Ver atributos y procedencia</summary>
      <div class="scroll-table"><table class="table" aria-label="Atributos del prospecto">
        <thead><tr><th scope="col">Atributo</th><th scope="col">Valor</th><th scope="col">Procedencia</th></tr></thead>
        <tbody>${entries.map(([key,value])=>`<tr>
          <th scope="row">${escape(labels[key])}</th><td>${value}</td><td>Desarrollo / Draft de Novatos</td>
        </tr>`).join('')}</tbody>
      </table></div>
    </details>
  </section>`;
}

export function renderExpandedRatings(playerUid,escape,technical=true,player=null){
  if(!Object.hasOwn(profiles,playerUid))return renderDynamicPlayerRatings(player,escape,technical);
  const profile=profiles[playerUid];
  const attributes=Object.entries(profile.ratings);
  if(!technical)return `<section class="card attributes-card" aria-labelledby="base-ratings-title">
    <div class="attributes-header">
      <h2 id="base-ratings-title" class="section-title">Atributos</h2>
      <span class="overall-rating" aria-label="Valoración general ${profile.ovr}">OVR <strong>${profile.ovr}</strong></span>
    </div>
    <dl class="attributes-grid">${attributes.map(([key,{value}])=>`<div>
      <dt>${escape(labels[key])}</dt><dd>${value}</dd>
      <dd class="rating-track" aria-hidden="true"><span style="width:${value}%"></span></dd>
    </div>`).join('')}</dl>
    ${repertoireSection(profile.repertoire,escape)}
    ${reportedRepertoireSection(playerUid,escape,false)}
  </section>`;
  return `<section class="card" aria-labelledby="base-ratings-title">
    <h2 id="base-ratings-title" class="section-title">Atributos oficiales · B10.13</h2>
    <p><strong>OVR ${profile.ovr}</strong> · Posición del catálogo ${escape(profile.position)} · Valoración externa como ${escape(profile.externalRole)}</p>
    <p class="small">OVR conciliado anterior ${profile.previousReconciledOvr??profile.ovr} · ${escape(profile.identity?.reason??'PlayBall RD 2026-27')}.</p>
    <details class="profile-source"><summary>Ver atributos y procedencia</summary>
      <div class="scroll-table"><table class="table" aria-label="Atributos de plantilla por posición">
        <thead><tr><th scope="col">Atributo</th><th scope="col">Valor</th><th scope="col">Procedencia</th><th scope="col">Detalle</th></tr></thead>
        <tbody>${attributes.map(([key,{value,source,sample,supplemental}])=>`<tr>
          <th scope="row">${escape(labels[key])}</th><td>${value}</td><td>${sample?escape(sample.origin):chips[source]}</td>
          <td>${sample?observedSample(sample,escape):'—'}
            ${supplemental?`<br><span class="small">Complemento · ${escape(supplemental.origin)} · ${observedSample(supplemental,escape)}</span>`:''}</td>
        </tr>`).join('')}</tbody>
      </table></div>
    </details>
    ${profile.identity?.links?.length?`<details class="profile-source"><summary>Fuentes del vínculo de identidad</summary>
      <ul>${profile.identity.links.map(url=>`<li><a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(new URL(url).hostname)}</a></li>`).join('')}</ul>
    </details>`:''}
    ${repertoireSection(profile.repertoire,escape)}
    ${reportedRepertoireSection(playerUid,escape,true)}
  </section>`;
}
