import {rolesForPlayer} from '../league/contract-roles.js';
import {resolveCurrentCareerDate} from '../league/fm-calendar.js';
import {getBullpenByRoles,getStartingRotation} from '../league/pitching-manager.js';
import {scheduleDateLabel} from '../league/regular-schedule.js';
import {rosterForRound,rosterPlanningCalendar,roundsForTeam} from '../league/roster-planning.js';
import {sectionNav,sectionPanel} from './club-ui.js';
import {renderPitchingWorkload} from './pitching-workload-screen.js';
import {renderPlayerAvatar} from './player-avatar.js';
import {teamLogo} from './team-logos.js';

function renderStaminaBar(stamina){
  const pct=stamina?.pct??100;
  const tone=stamina?.tone??'good';
  const restLabel=stamina?.restLabel??'Descansado';
  return `<div class="stamina-block">
    <div class="stamina-head">
      <span>Energía · <small class="stamina-rest-pill">${restLabel}</small></span>
      <strong>${pct}% · ${stamina?.status??'Listo'}</strong>
    </div>
    <div class="stamina-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
      <span class="stamina-fill tone-${tone}" style="width:${pct}%"></span>
    </div>
  </div>`;
}

export function renderPitchingScreen({career,rosterDate='',section='rotacion',saving=false,logos={},playerPhotos={},developmentMode=false},escape){
  if(!career){
    return `<section class="card">
      <p>Abre o crea una carrera para gestionar la Rotación Abridora y el Bullpen.</p>
      <div class="button-row"><button type="button" class="button primary" data-act="nav" data-id="saves">Mis carreras</button></div>
    </section>`;
  }

  const teamUid=career.manager?.currentTeamUid;
  const team=career.teams?.[teamUid];
  const rotation=getStartingRotation(career,teamUid,rosterDate);
  const bullpen=getBullpenByRoles(career,teamUid,rosterDate);
  const sections=[['rotacion','Rotación Abridora (SP1–SP5)'],['bullpen','Bullpen por Roles'],['carga','Carga y fatiga']];
  const active=sections.some(([id])=>id===section)?section:'rotacion';

  const calendar=rosterPlanningCalendar(career);
  const teamRounds=roundsForTeam(calendar,teamUid);
  const currentDate=resolveCurrentCareerDate(career);
  const workloadRound=teamRounds.find(r=>r.date===rosterDate)
    ??teamRounds.find(r=>r.date>=currentDate)
    ??teamRounds[0]
    ??null;
  const workloadClub=workloadRound?rosterForRound(team,workloadRound,career):team;
  const workloadPlayers=(workloadClub?.candidatePlayerUids??[]).map(u=>career.players?.[u]).filter(Boolean);
  const workloadHtml=workloadRound
    ?`<section class="card" aria-labelledby="pitching-workload-heading">${renderPitchingWorkload(workloadClub,workloadPlayers,workloadRound.date,saving,escape,career,{allowManualEdit:Boolean(developmentMode)})}</section>`
    :`<section class="card"><p class="small">No hay jornadas disponibles en el calendario para consultar la carga de lanzadores.</p></section>`;

  const rotationHtml=`<section class="card" aria-labelledby="rotation-panel-title">
    <div class="row-head">
      <div>
        <h3 class="section-title" id="rotation-panel-title">Rotación Abridora (SP1 – SP5)</h3>
        <p class="small">Proyección de rival según los próximos 5 partidos del calendario. Tras cada partido, el abridor baja a SP5 y el resto avanza automáticamente.</p>
      </div>
      <span class="tag">${rotation.eligibleCount} lanzadores en Roster Semanal</span>
    </div>
    <div class="pitching-rotation-grid">
      ${rotation.slots.map((slot,idx)=>{
        const p=slot.player;
        const game=slot.projectedGame;
        const choices=[
          ...(p?[{playerUid:p.playerUid,name:p.name,ovr:slot.ovr}]:[]),
          ...rotation.slots.filter(s=>s.player&&s.playerUid!==slot.playerUid).map(s=>({playerUid:s.playerUid,name:s.player.name,ovr:s.ovr})),
          ...rotation.availablePool
        ];
        return `<article class="pitching-slot-card" data-rotation-slot-card="${slot.label}">
          <div class="pitching-slot-head">
            <span class="sp-badge">${slot.label}</span>
            <div class="button-row">
              <button type="button" class="btn-mini" data-act="rotation-move-up" data-id="${idx}" ${saving||idx===0?'disabled':''} title="Subir turno">↑</button>
              <button type="button" class="btn-mini" data-act="rotation-move-down" data-id="${idx}" ${saving||idx===4?'disabled':''} title="Bajar turno">↓</button>
            </div>
          </div>
          ${p?`
            <div class="pitching-player-row">
              ${renderPlayerAvatar({player:p,teamUid,photos:playerPhotos,size:'md'},escape)}
              <div>
                <button type="button" class="lineup-name-btn" data-act="detail" data-id="${escape(p.playerUid)}"><strong>${escape(p.name)}</strong></button>
                <div class="lineup-player-tags">
                  <span class="tag">OVR ${slot.ovr}</span>
                  <span class="bt-pill">${escape(slot.bt.label)}</span>
                  ${slot.role?`<span class="role-badge role-${escape(slot.role.color)}">${escape(slot.role.label)}</span>`:''}
                </div>
              </div>
            </div>
            ${renderStaminaBar(slot.stamina)}
          `:'<p class="small">Sin abridor asignado en esta plaza.</p>'}
          <div class="projected-rival-box">
            <span class="small">Próximo rival proyectado</span>
            ${game
              ?`<strong>${game.isHome?'vs.':'en'} ${escape(game.opponentName)}</strong><span class="small">${escape(scheduleDateLabel(game.date))}</span>`
              :'<span class="small">Sin juego pendiente en calendario</span>'}
          </div>
          <label class="field" style="margin-top:8px">
            <span class="small">Asignar lanzador (Roster Semanal)</span>
            <select class="control" data-rotation-slot="${idx}" ${saving||!choices.length?'disabled':''}>
              ${choices.map(c=>`<option value="${escape(c.playerUid)}" ${c.playerUid===slot.playerUid?'selected':''}>${escape(c.name)} (OVR ${c.ovr})</option>`).join('')}
            </select>
          </label>
        </article>`;
      }).join('')}
    </div>
  </section>`;

  const bullpenHtml=`<section class="card" aria-labelledby="bullpen-panel-title">
    <div class="row-head">
      <div>
        <h3 class="section-title" id="bullpen-panel-title">Bullpen por Roles Jerárquicos</h3>
        <p class="small">Relevistas del Roster Semanal activo fuera de la rotación SP1–SP5. Asigna su rol para guiar la IA del dirigente en el terreno.</p>
      </div>
      <span class="tag">${bullpen.totalRelievers} relevistas disponibles</span>
    </div>
    <div class="stack">
      ${bullpen.groups.map(group=>`<section class="bullpen-role-block" data-bullpen-group="${escape(group.id)}">
        <div class="bullpen-group-head">
          <div>
            <h4>${escape(group.title)}</h4>
            <span class="small">${escape(group.subtitle)}</span>
          </div>
          <span class="tag">${group.pitchers.length}</span>
        </div>
        ${group.pitchers.length?`<div class="bullpen-cards-grid">
          ${group.pitchers.map(p=>{
            const pitcherRoles=rolesForPlayer({listedPosition:'P',rolContrato:p.roleId}).filter(r=>r.group==='bullpen');
            return `<article class="bullpen-pitcher-card">
              <div class="pitching-player-row">
                ${renderPlayerAvatar({player:{playerUid:p.playerUid,name:p.name},teamUid,photos:playerPhotos,size:'sm'},escape)}
                <div>
                  <button type="button" class="lineup-name-btn" data-act="detail" data-id="${escape(p.playerUid)}"><strong>${escape(p.name)}</strong></button>
                  <div class="lineup-player-tags">
                    <span class="tag">OVR ${p.ovr}</span>
                    <span class="bt-pill">${escape(p.bt.label)}</span>
                    <span class="tag ${p.availableToday?'good':'warn'}">${p.availableToday?'Disponible hoy':'Descanso recomendado'}</span>
                  </div>
                </div>
              </div>
              ${renderStaminaBar(p.stamina)}
              <label class="field" style="margin-top:6px">
                <span class="small">Rol en Bullpen</span>
                <select class="control" data-bullpen-role-uid="${escape(p.playerUid)}" ${saving?'disabled':''}>
                  ${pitcherRoles.map(r=>`<option value="${escape(r.id)}" ${r.id===p.roleId?'selected':''}>${escape(r.label)}</option>`).join('')}
                </select>
              </label>
            </article>`;
          }).join('')}
        </div>`:'<p class="small">No hay relevistas asignados en esta categoría.</p>'}
      </section>`).join('')}
    </div>
  </section>`;

  return `<div class="stack">
    <section class="card club-hero pitching-hero" aria-labelledby="pitching-title">
      <div class="row-head">
        <div>
          <p class="dugout-eyebrow">Cuerpo de Lanzadores · Roster Semanal Activo</p>
          <h2 class="section-title team-identity" id="pitching-title">${teamLogo(logos,teamUid)}${escape(team?.name??'Franquicia')} · Pitcheo y Rotación</h2>
        </div>
        <div class="button-row">
          <button type="button" class="button ghost" data-act="nav" data-id="lineups">Ir a Lineups</button>
          <button type="button" class="button ghost" data-act="nav" data-id="rosters">Ir a Rosters</button>
        </div>
      </div>
    </section>
    ${sectionNav('Secciones de pitcheo',sections,active)}
    ${sectionPanel('rotacion',active,rotationHtml)}
    ${sectionPanel('bullpen',active,bullpenHtml)}
    ${sectionPanel('carga',active,workloadHtml)}
  </div>`;
}
