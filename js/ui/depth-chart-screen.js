import {renderRolesGuideHtml} from '../league/contract-roles.js';
import {buildDepthChartMatrix,DEPTH_CHART_LEVELS,DEPTH_CHART_POSITIONS} from '../league/depth-chart.js';
import {resolveCurrentCareerDate} from '../league/fm-calendar.js';
import {teamLogo} from './team-logos.js';

export function renderDepthChartScreen({career,rosterDate='',saving=false,logos={}},escape){
  if(!career){
    return `<section class="card">
      <p>Abre o crea una carrera para consultar el Depth Chart de tu organización.</p>
      <div class="button-row">
        <button type="button" class="button primary" data-act="nav" data-id="saves">Mis carreras</button>
      </div>
    </section>`;
  }

  const teamUid=career.manager?.currentTeamUid;
  const team=career.teams?.[teamUid];
  const date=rosterDate||resolveCurrentCareerDate(career)||'';
  const matrix=buildDepthChartMatrix(career,teamUid,date);

  return `<div class="stack">
    <section class="card club-hero depth-hero" aria-labelledby="depth-chart-title">
      <div class="row-head">
        <div>
          <p class="dugout-eyebrow">Mapa de Profundidad Organizacional</p>
          <h2 class="section-title team-identity" id="depth-chart-title">${teamLogo(logos,teamUid)}${escape(team?.name??'Franquicia')} · Depth Chart</h2>
        </div>
        <div class="button-row">
          ${renderRolesGuideHtml()}
          <button type="button" class="button ghost" data-act="nav" data-id="rosters">Ir a Rosters</button>
          <button type="button" class="button ghost" data-act="nav" data-id="management">Contratos</button>
        </div>
      </div>
      ${matrix.alerts.length?`<div class="depth-alerts" role="status">
        <strong>Alertas de profundidad:</strong>
        ${matrix.alerts.map(a=>`<span class="depth-alert-pill ${a.level==='Crítico'?'critical':'low'}">${escape(a.position)}: ${a.healthyTotal} disp. (${a.level})</span>`).join('')}
      </div>`:'<p class="small">Cobertura organizacional saludable en todas las posiciones clave.</p>'}
    </section>

    <section class="card" aria-labelledby="depth-matrix-title">
      <div class="row-head">
        <h3 class="section-title" id="depth-matrix-title">Matriz Posición × Nivel</h3>
        <span class="small">Fecha de referencia: ${escape(date||'Pretemporada')}</span>
      </div>
      <div class="table-wrap">
        <table class="depth-matrix-table">
          <thead>
            <tr>
              <th>Pos</th>
              ${DEPTH_CHART_LEVELS.map(lvl=>`<th>${escape(lvl)}</th>`).join('')}
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            ${matrix.rows.map(row=>`<tr class="${row.alert?'depth-row-alert':''}">
              <td><strong>${escape(row.position)}</strong>${row.alert?` <span class="depth-alert-mini ${row.alert==='Crítico'?'critical':'low'}">${escape(row.alert)}</span>`:''}</td>
              ${DEPTH_CHART_LEVELS.map(lvl=>`<td class="${row.counts[lvl]?'has-count':'zero-count'}">${row.counts[lvl]||0}</td>`).join('')}
              <td><strong>${row.total}</strong></td>
            </tr>`).join('')}
          </tbody>
          <tfoot>
            <tr>
              <th>Total</th>
              ${DEPTH_CHART_LEVELS.map(lvl=>`<th>${matrix.totalByLevel[lvl]||0}</th>`).join('')}
              <th>${Object.values(matrix.totalByLevel).reduce((s,v)=>s+v,0)}</th>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>

    <section class="card" aria-labelledby="depth-columns-title">
      <div class="row-head">
        <h3 class="section-title" id="depth-columns-title">Orden de Profundidad por Posición</h3>
        <span class="small">Haz clic en un jugador para abrir su ficha o reordena la prioridad con ↑ / ↓.</span>
      </div>
      <div class="depth-columns-grid">
        ${DEPTH_CHART_POSITIONS.map(pos=>{
          const list=matrix.columns[pos]??[];
          return `<article class="depth-col-card" data-depth-pos="${escape(pos)}">
            <header class="depth-col-head">
              <strong>${escape(pos)}</strong>
              <span class="tag">${list.length}</span>
            </header>
            ${list.length?`<ol class="depth-col-list">
              ${list.map((p,idx)=>`<li class="depth-player-item ${p.level==='IL'?'is-il':''} ${p.medical?.status==='questionable'?'is-questionable':''}">
                <div class="depth-player-main">
                  <button type="button" class="depth-player-link" data-act="detail" data-id="${escape(p.playerUid)}">
                    <span class="depth-rank">#${idx+1}</span>
                    <strong>${escape(p.name)}</strong>
                  </button>
                  <div class="depth-player-meta">
                    <span class="tag">OVR ${p.ovr}</span>
                    <span class="role-badge role-${escape(p.role.color)}">${escape(p.role.shortLabel)}</span>
                    ${!p.isPrimary?`<span class="depth-sec-pill" title="Posición principal: ${escape(p.primaryPosition)}">Sec (${escape(p.primaryPosition)})</span>`:''}
                    <span class="depth-level-pill level-${escape(p.level.toLowerCase().replace(/[^a-z0-9]/g,''))}" ${p.parentOrg?`title="${escape(p.parentOrg)}"`:''}>${escape(p.level)}</span>
                    ${p.parentOrg?`<span class="small" style="opacity:.82">${escape(p.parentOrg)}</span>`:''}
                    ${p.medical?.status==='questionable'?`<span class="med-pill questionable" title="${escape(p.medical.label)}">Cuest.</span>`:''}
                    ${p.medical?.status==='out'?`<span class="med-pill out" title="${escape(p.medical.label)}">IL</span>`:''}
                  </div>
                </div>
                <div class="depth-player-actions">
                  <button type="button" class="btn-mini" data-act="depth-move-up" data-id="${escape(pos)}:${escape(p.playerUid)}" ${saving||idx===0?'disabled':''} title="Subir prioridad">↑</button>
                  <button type="button" class="btn-mini" data-act="depth-move-down" data-id="${escape(pos)}:${escape(p.playerUid)}" ${saving||idx===list.length-1?'disabled':''} title="Bajar prioridad">↓</button>
                  ${date?`<button type="button" class="btn-mini" data-act="depth-toggle-active" data-id="${escape(p.playerUid)}:${p.level==='ACTIVO'?'RESERVA':'ACTIVO'}" ${saving?'disabled':''} title="${p.level==='ACTIVO'?'Bajar a reserva':'Subir a Roster Activo'}">${p.level==='ACTIVO'?'↓ Res':'↑ Act'}</button>${p.level!=='IL'?`<button type="button" class="btn-mini" data-act="depth-toggle-active" data-id="${escape(p.playerUid)}:IL" ${saving?'disabled':''} title="Atajo sincronizado con Rosters > Disponibilidad">Enviar a IL</button>`:''}`:''}
                </div>
              </li>`).join('')}
            </ol>`:'<p class="small">Sin jugadores asignados.</p>'}
          </article>`;
        }).join('')}
      </div>
    </section>
  </div>`;
}
