import {draftPotentialScoutReport,readManagerProfile} from '../core/manager-profile.js';
import {isManagerUnemployed} from '../league/board-expectations.js';
import {pickOwner} from '../league/draft-picks.js';
import {ROOKIE_DRAFT_ROUNDS,activeRookieDraftYear,careerRookieDraftView} from '../league/rookie-draft.js';
import {positionChip,ratingBadge} from './club-ui.js';
import {renderDraftRoundBoard,renderDraftSimControls,renderDraftTeamColumns} from './draft-room-ui.js';
import {lidomLogo,teamLogo} from './team-logos.js';

export function renderCareerRookieDraft(career, filters = {}, logos = {}, esc, saving = false, canSave = false){
  const draftYear = activeRookieDraftYear(career);
  const view = careerRookieDraftView(career, draftYear);
  if(!view) return '';
  const name = uid => esc(career.teams?.[uid]?.name ?? uid);
  const short = uid => esc(career.teams?.[uid]?.short ?? uid);
  const ownUid = career.manager?.currentTeamUid;
  const unemployed = isManagerUnemployed(career);
  const disabled = saving || !canSave ? 'disabled' : '';

  if(!view.started){
    return `<section class="card draft-hero reentry-hero" aria-labelledby="career-rookie-draft-title">
      <span class="draft-live-pill"><span class="draft-live-dot" aria-hidden="true"></span>Evento Anual · ${ROOKIE_DRAFT_ROUNDS} Rondas · Camada Dominicana</span>
      <div class="team-identity" style="margin-top:8px">${lidomLogo(logos,{size:'lg'})}<h2 class="hero-title" id="career-rookie-draft-title" tabindex="-1" style="margin:0">Draft de Novatos LIDOM ${draftYear}</h2></div>
      <p class="small" style="margin:8px 0 14px">Se generarán 100 prospectos dominicanos (18–22 años, provincias reales y niveles Rookie a Triple-A). Orden inverso según la tabla de la temporada anterior. Todo novato firma con control contractual de <strong>6 o 7 años</strong>.</p>
      <div class="reentry-turn-bar">
        ${view.order.map((uid, idx) => `<div class="reentry-turn-chip">
          <span class="micro">Turno #${idx + 1}</span>
          <div class="team-identity">${teamLogo(logos, uid)}<strong>${name(uid)}</strong></div>
        </div>`).join('')}
      </div>
      <div class="button-row" style="margin-top:16px">
        <button type="button" class="button primary" data-act="career-draft-start" ${disabled}>Iniciar Draft de Novatos ${draftYear}</button>
      </div>
    </section>`;
  }

  const query = String(filters.query ?? '').trim().toLowerCase();
  const posFilter = String(filters.position ?? '');
  const levelFilter = String(filters.level ?? '');
  const minPot = Number(filters.minPot ?? 0) || 0;

  const filtered = view.available.filter(p => {
    if(query && !p.name.toLowerCase().includes(query) && !p.province.toLowerCase().includes(query)) return false;
    if(posFilter && p.position !== posFilter) return false;
    if(levelFilter && p.level !== levelFilter) return false;
    if(minPot && p.potential < minPot) return false;
    return true;
  });

  const userTurn = !view.complete && !unemployed && view.turnTeamUid === ownUid;
  const scouting = view.scouting ?? { top10: [], teamNeeds: [] };
  const positions = [...new Set(view.prospects.map(p => p.position))].sort();
  const levels = ['Rookie', 'Clase A', 'Clase A+', 'Doble-A', 'Triple-A'];

  const scheduleForBoard = (view.schedule ?? []).map(slot => ({
    pickNo: slot.pick,
    round: slot.round,
    ownerTeamUid: slot.ownerTeamUid,
    originTeamUid: slot.originTeamUid,
    completed: slot.completed,
    onClock: slot.onClock,
    playerName: slot.pickEntry?.playerName ?? null,
    position: slot.pickEntry?.position ?? null
  }));

  const columnsData = (view.teamColumns ?? view.order.map(teamUid => ({
    teamUid,
    picks: view.picks.filter(p => p.teamUid === teamUid)
  }))).map(col => ({
    teamUid: col.teamUid,
    subtitle: `${col.picks.length} ${col.picks.length === 1 ? 'selección' : 'selecciones'}`,
    picks: col.picks.map(pick => ({
      round: pick.round,
      pickNo: pick.pick,
      playerName: pick.playerName,
      position: pick.position,
      condition: 'Nativo',
      originLabel: `${pick.province}${pick.originTeamUid && pick.originTeamUid !== pick.teamUid ? ` · Pick vía ${career.teams?.[pick.originTeamUid]?.short ?? pick.originTeamUid}` : ''}`,
      extraLabel: `${pick.seasonCount} años reserva`
    }))
  }));

  return `<div class="stack">
    <section class="card draft-hero reentry-hero" aria-labelledby="career-rookie-draft-title">
      <div class="row-head">
        <div>
          <span class="draft-live-pill"><span class="draft-live-dot" aria-hidden="true"></span>${view.complete ? 'Draft Completado' : `En el reloj · Ronda ${view.round} de ${view.rounds} · Pick #${view.pickNumber}/${view.totalPicks}`}</span>
          <div class="team-identity" style="margin-top:8px">${lidomLogo(logos,{size:'lg'})}<h2 class="section-title" id="career-rookie-draft-title" tabindex="-1" style="margin:0">Draft de Novatos ${draftYear} · ${view.complete ? 'Clase Oficial' : name(view.turnTeamUid)}</h2></div>
        </div>
        <div class="reentry-progress-badge">
          <strong>${view.picks.length}/${view.totalPicks}</strong>
          <span>Selecciones</span>
        </div>
      </div>

      <div class="reentry-turn-bar" role="region" aria-label="Orden del Draft de Novatos">
        ${view.order.map((originUid, idx) => {
          const ownerUid = pickOwner(career, draftYear, view.round, originUid);
          const onClock = !view.complete && (view.originTeamUid ? view.originTeamUid === originUid : view.turnTeamUid === ownerUid);
          const viaTag = ownerUid !== originUid ? ` <span class="micro">(vía ${short(originUid)})</span>` : '';
          return `<div class="reentry-turn-chip ${onClock ? 'is-on-clock' : ''}">
            <div class="team-identity">${teamLogo(logos, ownerUid)}<strong>#${idx + 1} ${short(ownerUid)}</strong>${viaTag}</div>
            ${onClock ? '<span class="tag good">En el reloj</span>' : ''}
          </div>`;
        }).join('')}
      </div>

      ${renderDraftSimControls({
        complete: view.complete,
        userTurn,
        disabled,
        actions: {
          simOne: 'career-draft-sim-one',
          simToUser: 'career-draft-sim-to-user',
          simRound: 'career-draft-sim-round',
          simAll: 'career-draft-delegate'
        },
        extraButtons: view.complete ? `<button type="button" class="button primary" data-act="nav" data-id="calendar">Volver al Calendario</button>` : ''
      })}
    </section>

    <section class="card rookies-scouting-panel" aria-label="Reporte de Scouting del Cuerpo Técnico">
      <div class="row-head">
        <h3 class="section-title">Reporte de Scouting · ${unemployed ? 'Vista General' : name(ownUid)}</h3>
        ${readManagerProfile(career).modifiers.draftPotVisibility
          ? '<span class="tag good">Visibilidad Extra POT · Scout Internacional</span>'
          : '<span class="small">Control de reserva: 6 a 7 años por novato</span>'}
      </div>
      <div class="rookie-draft-scouting">
        <div>
          <span class="micro">Top 10 Prospectos Disponibles</span>
          <ol class="small" style="margin:6px 0 0;padding-left:18px">
            ${scouting.top10.map(p => {
              const potInfo = draftPotentialScoutReport(p, career);
              return `<li><strong>${esc(p.name)}</strong> (${esc(p.position)}) · ${esc(p.province)} · OVR ${p.ovr} / ${esc(potInfo.displayLabel)}${p.tier === 'joya' ? ' ★' : ''}</li>`;
            }).join('')}
          </ol>
        </div>
        <div>
          <span class="micro">Necesidades del Club</span>
          <ul class="small" style="margin:6px 0 0;padding-left:18px">
            ${scouting.teamNeeds.map(n => `<li><strong>${esc(n.group)}</strong>: ${n.count} actuales (meta ${n.target})${n.gap > 0 ? ` · Prioridad +${n.gap}` : ' · Cubierto'}</li>`).join('')}
          </ul>
        </div>
      </div>
    </section>

    <div class="draft-room-grid">
      ${renderDraftRoundBoard({
        schedule: scheduleForBoard,
        rounds: view.rounds,
        career,
        logos,
        ownUid: unemployed ? null : ownUid,
        esc,
        activeRound: view.round
      })}

      <section class="card" aria-label="Camada Dominicana Disponible">
        <div class="row-head">
          <h3 class="section-title">Camada Dominicana (${filtered.length} disponibles)</h3>
          <span class="small">Edades 18–22 · B/L, OVR y Potencial</span>
        </div>
        <div class="filters" style="margin-bottom:12px">
          <label class="field"><span>Buscar nombre o provincia</span>
            <input class="control" type="search" data-career-draft-filter="query" value="${esc(filters.query ?? '')}" placeholder="Ej. Baní, Martínez...">
          </label>
          <label class="field"><span>Posición</span>
            <select class="control" data-career-draft-filter="position">
              <option value="">Todas</option>
              ${positions.map(pos => `<option value="${esc(pos)}" ${pos === posFilter ? 'selected' : ''}>${esc(pos)}</option>`).join('')}
            </select>
          </label>
          <label class="field"><span>Nivel MLB</span>
            <select class="control" data-career-draft-filter="level">
              <option value="">Todos</option>
              ${levels.map(lvl => `<option value="${esc(lvl)}" ${lvl === levelFilter ? 'selected' : ''}>${esc(lvl)}</option>`).join('')}
            </select>
          </label>
          <label class="field"><span>Potencial mín.</span>
            <select class="control" data-career-draft-filter="minPot">
              <option value="0" ${minPot === 0 ? 'selected' : ''}>Todos</option>
              <option value="75" ${minPot === 75 ? 'selected' : ''}>75+</option>
              <option value="85" ${minPot === 85 ? 'selected' : ''}>85+</option>
            </select>
          </label>
        </div>

        ${filtered.length ? `<div class="scroll-table"><table class="table" aria-label="Prospectos dominicanos del Draft">
          <thead><tr><th>Prospecto</th><th>Pos</th><th>B/L</th><th>Edad</th><th>Provincia</th><th>Nivel</th><th>OVR</th><th>Pot.</th>${userTurn ? '<th>Acción</th>' : ''}</tr></thead>
          <tbody>${filtered.slice(0, 100).map(p => `<tr>
            <th scope="row">${esc(p.name)}${p.tier === 'joya' ? ' <span class="tag good">Joya</span>' : ''}</th>
            <td>${positionChip(p.position, esc)}</td>
            <td><span class="bt-chip">${esc(p.bateo)}/${esc(p.lanzamiento)}</span></td>
            <td>${p.age}</td>
            <td class="small">${esc(p.province)}</td>
            <td class="small">${esc(p.level)}</td>
            <td>${ratingBadge(p.ovr, esc)}</td>
            <td><strong>${p.potential}</strong></td>
            ${userTurn ? `<td><button type="button" class="button primary" data-act="career-draft-pick" data-id="${esc(p.uid)}" ${disabled}>Seleccionar Jugador</button></td>` : ''}
          </tr>`).join('')}</tbody>
        </table></div>` : '<p class="empty">Ningún prospecto coincide con los filtros actuales.</p>'}
      </section>
    </div>

    ${renderDraftTeamColumns({
      columnsData,
      career,
      logos,
      esc,
      ownUid: unemployed ? null : ownUid,
      emptyLabel: 'Sin prospectos seleccionados aún'
    })}
  </div>`;
}
