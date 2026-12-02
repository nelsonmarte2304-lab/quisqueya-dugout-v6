import {availableProspects,draftTurns} from '../draft/replay.js';
import {renderCareerRookieDraft} from './career-rookie-draft-screen.js';
import {lidomLogo} from './team-logos.js';

export function renderDraftProspects(config,session,filters,esc){
  const prospects=availableProspects(config,session.picks,filters);
  const complete=session.picks.length===draftTurns(config).length;
  return `<p class="record-count" role="status">${prospects.length} ${prospects.length===1?'prospecto disponible':'prospectos disponibles'}</p>
    ${prospects.length?`<div class="scroll-table"><table class="table">
      <thead><tr><th>Prospecto</th><th>Posición</th><th>Organización</th><th>Nivel publicado</th>${complete?'':'<th>Selección</th>'}</tr></thead>
      <tbody>${prospects.map(player=>`<tr>
        <th scope="row">${esc(player.name)}</th><td>${esc(player.position)}</td><td>${esc(player.organization)}</td>
        <td>${esc(player.level??'Pendiente')}</td>
        ${complete?'':`<td><button type="button" class="button ghost" data-act="draft-pick" data-id="${session.picks.length}:${player.id}"
          aria-label="Elegir a ${esc(player.name)}">Elegir</button></td>`}
      </tr>`).join('')}</tbody>
    </table></div>`:'<p class="empty">Ningún prospecto coincide con estos filtros.</p>'}`;
}

export function renderDraft({career=null,store=null,careerSaving=false,careerDraftFilters={},draftConfig:config,draftSession:session,draftFilters:filters,draftDirty,catalog,logos={}},esc){
  if(career){
    const careerDraftHtml=renderCareerRookieDraft(career,careerDraftFilters,logos,esc,careerSaving,!!store);
    if(careerDraftHtml)return careerDraftHtml;
  }
  if(!config)return '<section class="card"><p>El listado del Draft 2026 no está disponible.</p><button type="button" class="button" data-act="draft-retry">Reintentar carga</button></section>';
  const teams=new Map(catalog.teams.map(team=>[team.id,team.name]));
  const label=teamId=>esc(teams.get(teamId));
  const turns=draftTurns(config);
  const edition='<p class="small">Recreación histórica de 2026 · Guardado independiente de la carrera.</p>';
  if(!session)return `<section class="card draft-hero">
    <span class="draft-live-pill"><span class="draft-live-dot" aria-hidden="true"></span>Transmisión en vivo · Draft de Novatos LIDOM</span>
    <div class="team-identity" style="margin-top:8px">${lidomLogo(logos,{size:'lg'})}<h2 class="hero-title" style="margin:0">Sorteo Oficial de Novatos 2026</h2></div>
    ${edition}
    <p style="margin-bottom:16px">Recrea el sorteo de LIDOM de 2026 con ${config.prospects.length} elegibles y el orden histórico de las ${config.rounds} rondas.</p>
    <form id="draft-start-form" class="form-line card soft">
      <label class="field"><span>Selecciona tu franquicia para el sorteo</span><select class="control" name="team">
        ${config.order.map(teamId=>`<option value="${esc(teamId)}">${label(teamId)}</option>`).join('')}</select></label>
      <div class="button-row">
        <button type="submit" class="button primary">Comenzar prueba</button>
        <button type="button" class="button ghost" data-act="draft-load">Recuperar prueba</button>
      </div>
    </form>
    <p class="small" style="margin-top:14px">Los rivales eligen por nivel publicado y equilibrio de posiciones en sus selecciones.</p>
    <p class="small"><a href="${esc(config.sources.rules)}" target="_blank" rel="noopener noreferrer">Orden publicado por LIDOM</a> ·
      <a href="${esc(config.sources.pool)}" target="_blank" rel="noopener noreferrer">Lista de elegibles reproducida por Bengaleses</a></p>
  </section>`;
  const next=turns[session.picks.length];
  const byId=new Map(config.prospects.map(player=>[player.id,player]));
  const option=(value,selected)=>`<option value="${esc(value)}" ${value===selected?'selected':''}>${esc(value)}</option>`;
  const select=(key,heading,values)=>`<label class="field"><span>${heading}</span><select class="control" data-draft-filter="${key}">
    <option value="">Todos</option>${[...new Set(values)].sort((a,b)=>a.localeCompare(b,'es')).map(value=>option(value,filters[key])).join('')}
  </select></label>`;
  return `<div class="stack">
    <section class="card draft-hero">
      <span class="draft-live-pill"><span class="draft-live-dot" aria-hidden="true"></span>${next?`En el reloj · Ronda ${next.round} · Turno #${next.pick}`:'Sorteo finalizado'}</span>
      <h2 class="section-title" id="draft-turn" tabindex="-1">${next?`Tu turno · Ronda ${next.round} · Selección ${next.pick}`:'Draft completado'}</h2>
      ${edition}
      <p>${label(session.teamId)} · ${session.picks.length} de ${turns.length} selecciones hechas
        ${next&&next.originalTeamId!==next.teamId?` · Turno cedido por ${label(next.originalTeamId)}`:''}</p>
      <div class="button-row">
        <button type="button" class="button primary" data-act="draft-save" ${draftDirty?'':'disabled'}>Guardar prueba</button>
        <button type="button" class="button ghost" data-act="draft-new">Otra prueba</button>
        <button type="button" class="button ghost" data-act="draft-load">Recuperar prueba</button>
      </div>
      ${draftDirty?'<p class="small">Avance de la prueba sin guardar.</p>':''}
    </section>
    ${next?`<section class="card">
      <h2 class="section-title">Prospectos disponibles</h2>
      <div class="filters">
        <label class="field"><span>Buscar por nombre</span><input id="draft-search" class="control" type="search" data-draft-filter="query" value="${esc(filters.query)}"></label>
        ${select('position','Posición',config.prospects.map(player=>player.position))}
        ${select('organization','Organización',config.prospects.map(player=>player.organization))}
        ${select('level','Nivel',config.prospects.map(player=>player.level??'Pendiente'))}
      </div>
      <div id="draft-prospects">${renderDraftProspects(config,session,filters,esc)}</div>
    </section>`:''}
    <section class="card">
      <h2 class="section-title">Historial de la prueba</h2>
      ${session.picks.length?`<div class="scroll-table"><table class="table" aria-label="Selecciones hechas">
        <thead><tr><th>Turno</th><th>Ronda</th><th>Franquicia</th><th>Prospecto</th></tr></thead>
        <tbody>${session.picks.map((id,index)=>{
          const turn=turns[index];
          const player=byId.get(id);
          return `<tr><td>${turn.pick}</td><td>${turn.round}</td>
            <td>${label(turn.teamId)}${session.teamId===turn.teamId?' · Tu selección':''}</td><td>${esc(player.name)}</td></tr>`;
        }).join('')}</tbody>
      </table></div>`:'<p class="small">Todavía no se ha elegido a ningún prospecto.</p>'}
      <details><summary>Ver orden de los ${turns.length} turnos</summary>
        <div class="scroll-table"><table class="table"><thead><tr><th>Turno</th><th>Ronda</th><th>Franquicia</th><th>Turno cedido por</th></tr></thead>
          <tbody>${turns.map(turn=>`<tr><td>${turn.pick}</td><td>${turn.round}</td>
          <td>${label(turn.teamId)}</td><td>${turn.teamId===turn.originalTeamId?'—':label(turn.originalTeamId)}</td></tr>`).join('')}</tbody>
        </table></div>
      </details>
    </section>
  </div>`;
}
