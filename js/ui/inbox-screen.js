import {readInboxState, unreadInboxCount} from '../league/inbox.js';
import {readTacticalInstructionsForDate} from '../league/bench-coach.js';
import {clubhouseChemistry, moraleTier, playerMoraleValue} from '../league/player-morale.js';
import {scheduleDateLabel} from '../league/regular-schedule.js';
import {tradePlayerOvr} from '../league/trade-evaluation.js';
import {positionChip, ratingBadge} from './club-ui.js';
import {playerProfileLink} from './player-profile-screen.js';
import {teamLogo} from './team-logos.js';

const CATEGORY_LABELS = Object.freeze({
  trade_offer: 'Oferta de cambio',
  trade_negotiation: 'Negociación de cambio',
  medical: 'Cuerpo médico',
  staff: 'Coaching staff',
  scouting: 'Cuerpo Técnico / Scouting',
  rumors: 'Rumores',
  player: 'Clubhouse',
  board: 'Directiva',
  awards: 'Premios LIDOM'
});

const FILTER_TABS = [
  ['all', 'Todos'],
  ['unread', 'Sin leer'],
  ['urgent', 'Urgentes'],
  ['scouting', 'Coach / Scouting'],
  ['trade_offer', 'Ofertas de cambio'],
  ['staff_med', 'Médico y Staff'],
  ['club', 'Clubhouse y Directiva']
];

function matchesFilter(msg, filter){
  if(filter === 'unread') return !msg.read;
  if(filter === 'urgent') return msg.priority === 'urgent';
  if(filter === 'scouting') return msg.category === 'scouting';
  if(filter === 'trade_offer') return msg.category === 'trade_offer' || msg.category === 'trade_negotiation';
  if(filter === 'staff_med') return msg.category === 'medical' || msg.category === 'staff' || msg.category === 'rumors';
  if(filter === 'club') return msg.category === 'player' || msg.category === 'board' || msg.category === 'awards';
  return true;
}

function renderTradeOfferAction(career, msg, { saving, canMutate, logos }, esc){
  const offer = msg.tradeOffer;
  if(!offer) return '';
  const ownUid = career.manager.currentTeamUid;
  const ownTeam = career.teams[ownUid];
  const rivalTeam = career.teams[offer.rivalTeamUid];
  const renderList = uids => uids.map(uid => {
    const p = career.players[uid];
    if(!p) return '';
    const ovr = tradePlayerOvr(uid);
    return `<div class="inbox-trade-player">
      ${positionChip(p.listedPosition, esc)}
      <span>${playerProfileLink(p, esc)}</span>
      ${ratingBadge(ovr, esc)}
    </div>`;
  }).join('');

  const statusTag = offer.status === 'accepted'
    ? '<span class="tag good">Cambio aceptado y ejecutado</span>'
    : offer.status === 'rejected'
      ? '<span class="tag">Oferta rechazada</span>'
      : offer.status === 'countered'
        ? '<span class="tag warn">Borrador enviado al Mercado</span>'
        : '<span class="tag warn">Pendiente de respuesta</span>';

  return `<section class="inbox-trade-card" aria-label="Propuesta de intercambio">
    <div class="row-head"><h3>Propuesta formal de cambio</h3>${statusTag}</div>
    <div class="two-col">
      <div class="card soft">
        <p class="small"><strong>Recibes de <span class="team-identity">${teamLogo(logos, offer.rivalTeamUid)}${esc(rivalTeam?.name ?? offer.rivalName)}</span></strong></p>
        ${renderList(offer.rivalOfferedUids)}
      </div>
      <div class="card soft">
        <p class="small"><strong>Cedes de <span class="team-identity">${teamLogo(logos, ownUid)}${esc(ownTeam?.name ?? 'Tu club')}</span></strong></p>
        ${renderList(offer.userRequestedUids)}
      </div>
    </div>
    ${offer.status === 'pending' ? `<div class="button-row" style="margin-top:12px">
      <button type="button" class="button primary" data-act="inbox-trade-accept" data-id="${esc(msg.id)}" ${saving || !canMutate ? 'disabled' : ''}>Aceptar cambio</button>
      <button type="button" class="button" data-act="inbox-trade-counter" data-id="${esc(msg.id)}" ${saving || !canMutate ? 'disabled' : ''}>Contraofertar en Mercado</button>
      <button type="button" class="button ghost" data-act="inbox-trade-reject" data-id="${esc(msg.id)}" ${saving || !canMutate ? 'disabled' : ''}>Rechazar</button>
    </div>` : ''}
  </section>`;
}

function renderPlayerMeetingAction(career, msg, { saving, canMutate }, esc){
  const meeting = msg.playerMeeting;
  if(!meeting) return '';
  const player = career.players[meeting.playerUid];
  const mVal = playerMoraleValue(player);
  const tier = moraleTier(mVal);
  return `<section class="inbox-meeting-card" aria-label="Reunión con el jugador">
    <div class="row-head">
      <h3>Estado anímico de ${esc(player?.name ?? 'Jugador')}</h3>
      <span class="morale-pill morale-${tier.code}">${esc(tier.label)} · ${mVal}/100</span>
    </div>
    <div class="morale-meter" role="progressbar" aria-valuenow="${mVal}" aria-valuemin="0" aria-valuemax="100">
      <span class="morale-meter-fill morale-${tier.code}" style="width:${mVal}%"></span>
    </div>
    ${meeting.status === 'pending' ? `<p class="small" style="margin-top:10px">Elige cómo manejar la conversación en tu despacho:</p>
    <div class="button-row">
      <button type="button" class="button primary" data-act="inbox-meeting-reply" data-id="${esc(msg.id)}:promise" ${saving || !canMutate ? 'disabled' : ''}>Prometer más turnos (+Moral)</button>
      <button type="button" class="button" data-act="inbox-meeting-reply" data-id="${esc(msg.id)}:explain" ${saving || !canMutate ? 'disabled' : ''}>Explicar rol táctico</button>
      <button type="button" class="button ghost" data-act="inbox-meeting-reply" data-id="${esc(msg.id)}:strict" ${saving || !canMutate ? 'disabled' : ''}>Exigir disciplina</button>
    </div>` : `<div class="banner" style="margin-top:10px"><strong>Respuesta registrada:</strong> ${esc(meeting.outcomeText ?? 'Reunión atendida.')}</div>`}
  </section>`;
}

function renderCoachReport(message, { career, saving, canMutate }, esc){
  const report = message?.coachReport;
  if(!report) return '';
  if(report.kind === 'pre'){
    const ms = report.matchupSummary ?? {};
    const activeTactics = readTacticalInstructionsForDate(career, report.date)?.instructions ?? {};
    const relievers = report.bullpenTrafficLight ?? [];
    return `<div class="coach-dossier" aria-label="Dossier Pre-Partido">
      <section class="coach-dossier-card">
        <div class="coach-card-head">
          <h3>Resumen y Comparativa de Fuerzas</h3>
          <span class="tag">${esc(ms.stageLabel || report.stageLabel || 'Jornada')} · ${esc(ms.venueLabel || (report.isHome ? 'Local' : 'Visitante'))}</span>
        </div>
        <div class="coach-matchup-duel">
          <div class="coach-duel-side">
            <span class="small">Tu abridor</span>
            <strong>${esc(ms.ownStarter?.name || 'Por definir')}</strong>
            <span class="tag">OVR ${ms.ownStarter?.ovr ?? '—'}</span>
          </div>
          <div class="coach-duel-vs">VS</div>
          <div class="coach-duel-side">
            <span class="small">Abridor rival (${esc(report.rivalName)})</span>
            <strong>${esc(ms.rivalStarter?.name || 'Por definir')}</strong>
            <span class="tag">OVR ${ms.rivalStarter?.ovr ?? '—'}</span>
          </div>
        </div>
        <div class="coach-compare-bars">
          <div class="coach-compare-row">
            <span>Ofensiva (OVR ${ms.ownOffenseOvr ?? '—'} vs. ${ms.rivalOffenseOvr ?? '—'})</span>
            <strong>${esc(ms.offenseEdge || 'Ofensivas equilibradas')}</strong>
          </div>
          <div class="coach-compare-row">
            <span>Pitcheo / Defensa (OVR ${ms.ownDefenseOvr ?? '—'} vs. ${ms.rivalDefenseOvr ?? '—'})</span>
            <strong>${esc(ms.defenseEdge || 'Duelo parejo')}</strong>
          </div>
        </div>
      </section>

      <section class="coach-dossier-card">
        <div class="coach-card-head">
          <h3>Instrucciones sobre el Rival · Scouting Accionable</h3>
          <span class="small">${esc(report.rivalName)}</span>
        </div>
        ${report.scouting?.length ? `<div class="coach-scout-list">
          ${report.scouting.map(s => {
            const isApplied = Boolean(s.applied || activeTactics[s.playerUid]);
            const payload = `${message.id}:${report.date}:${s.playerUid}:${s.instructionType || 'attack_early_edges'}`;
            return `<article class="coach-scout-card">
              <div class="coach-scout-info">
                <div class="coach-scout-title">
                  <strong>${esc(s.name)}</strong>
                  <span class="tag">${esc(s.position)} · OVR ${s.ovr}</span>
                  <span class="coach-threat-pill">${esc(s.threatTag || 'Amenaza')}</span>
                </div>
                <p class="small">${esc(s.tip)}</p>
              </div>
              <div class="coach-scout-action">
                ${isApplied
                  ? `<span class="coach-applied-badge" data-applied-batter="${esc(s.playerUid)}">✓ Aplicado</span>`
                  : `<button class="btn coach-apply-btn" type="button" data-act="coach-apply-instruction" data-id="${esc(payload)}" ${!canMutate || saving ? 'disabled' : ''}>Aplicar instrucción</button>`}
              </div>
            </article>`;
          }).join('')}
        </div>` : '<p class="small">Sin amenazas destacadas en el lineup rival.</p>'}
      </section>

      <section class="coach-dossier-card">
        <div class="coach-card-head">
          <h3>Semáforo de Bullpen y Fatiga</h3>
          <span class="small">Listos: <strong>${report.bullpen?.readyCount ?? 0}</strong> · De baja: <strong>${report.bullpen?.injured?.length ?? 0}</strong></span>
        </div>
        ${relievers.length ? `<div class="coach-bullpen-list">
          ${relievers.map(r => `<div class="coach-bullpen-row">
            <div class="coach-bullpen-name">
              <span class="coach-traffic-dot ${esc(r.status)}" title="${esc(r.statusLabel)}"></span>
              <strong>${esc(r.name)}</strong>
              <span class="tag">${esc(r.role)}</span>
            </div>
            <div class="coach-bullpen-meta">
              <span class="coach-status-label ${esc(r.status)}">${esc(r.statusLabel)}</span>
              <span class="small">${r.recentPitches ?? 0} lanz. (3d)</span>
            </div>
          </div>`).join('')}
        </div>` : '<p class="small">Todos los relevistas disponibles con recuperación óptima.</p>'}
      </section>

      <section class="coach-dossier-card">
        <div class="coach-card-head">
          <h3>Rachas y Recomendaciones de Lineup</h3>
          <button class="btn primary" type="button" data-act="coach-open-lineup" data-id="${esc(report.date)}">Ajustar alineación</button>
        </div>
        <div class="coach-form-split">
          <div>
            <h4>Tu club</h4>
            <p class="small"><span class="form-badge-hot">Calientes</span> ${esc(report.ownForm?.hot?.map(h => `${h.name} (${h.summary})`).join(' · ') || 'Sin rachas')}</p>
            <p class="small"><span class="form-badge-cold">Fríos</span> ${esc(report.ownForm?.cold?.map(c => `${c.name} (${c.summary})`).join(' · ') || 'Ninguno')}</p>
          </div>
          <div>
            <h4>${esc(report.rivalName)}</h4>
            <p class="small"><span class="form-badge-hot">Calientes</span> ${esc(report.rivalForm?.hot?.map(h => `${h.name} (${h.summary})`).join(' · ') || 'Sin rachas')}</p>
            <p class="small"><span class="form-badge-cold">Fríos</span> ${esc(report.rivalForm?.cold?.map(c => `${c.name} (${c.summary})`).join(' · ') || 'Ninguno')}</p>
          </div>
        </div>
        ${report.lineupRecommendations?.length ? `<ul class="coach-rec-list">${report.lineupRecommendations.map(rec => `<li>${esc(rec)}</li>`).join('')}</ul>` : ''}
      </section>
    </div>`;
  }

  const verdict = report.verdict ?? {};
  const turningPoints = report.turningPoints ?? [];
  const notes = report.nextGameNotes ?? {};
  return `<div class="coach-dossier" aria-label="Dossier Post-Partido">
    <section class="coach-dossier-card ${report.won ? 'coach-verdict-win' : 'coach-verdict-loss'}">
      <div class="coach-card-head">
        <h3>Crónica Táctica y Veredicto</h3>
        <span class="tag">${esc(verdict.scoreText || report.score || '')}</span>
      </div>
      <p class="coach-verdict-headline"><strong>${esc(verdict.headline || 'Análisis del partido')}</strong></p>
      <p class="small">${esc(verdict.tacticalEvaluation || '')}</p>
      ${verdict.rispSummary?.label ? `<p class="small coach-risp-note"><strong>Con corredores en posición anotadora:</strong> ${esc(verdict.rispSummary.label)}</p>` : ''}
    </section>

    <section class="coach-dossier-card">
      <div class="coach-card-head">
        <h3>Momentos clave y puntos de inflexión</h3>
        <span class="small">${turningPoints.length} momentos destacados</span>
      </div>
      ${turningPoints.length ? `<ol class="coach-timeline">
        ${turningPoints.map(tp => `<li class="coach-timeline-item ${esc(tp.impact || 'neutral')}">
          <div class="coach-timeline-dot"></div>
          <div class="coach-timeline-content">
            <div class="coach-timeline-meta">
              <span class="tag">${esc(tp.inningLabel)}</span>
              <span class="tag">Pizarra ${esc(tp.scoreLabel)}</span>
              <strong>${esc(tp.title)}</strong>
            </div>
            <p class="small">${esc(tp.detail)}</p>
          </div>
        </li>`).join('')}
      </ol>` : `<ul>${(report.keyMoments ?? []).map(m => `<li>${esc(m)}</li>`).join('')}</ul>`}
    </section>

    <section class="coach-dossier-card">
      <div class="coach-card-head">
        <h3>Notas para el Próximo Partido · Ajustes recomendados</h3>
        ${notes.nextOpponent ? `<span class="tag">Serie vs ${esc(notes.nextOpponent.rivalName)}: ${esc(notes.nextOpponent.seriesRecord?.label || '0–0')}</span>` : ''}
      </div>
      ${notes.mandatoryRest?.length ? `<p class="small"><strong>Descanso obligatorio:</strong> ${esc(notes.mandatoryRest.join(', '))}</p>` : ''}
      ${notes.slumpOrMoraleAlerts?.length ? `<p class="small"><strong>Alertas de rendimiento / moral:</strong> ${esc(notes.slumpOrMoraleAlerts.join(' · '))}</p>` : ''}
      <ul>${(report.adjustments ?? []).map(a => `<li>${esc(a)}</li>`).join('')}</ul>
    </section>
  </div>`;
}

function renderIndisciplineAction(msg, { saving, canMutate }, esc){
  const ev = msg.indisciplineEvent;
  if(!ev) return '';
  if(ev.status !== 'pending'){
    return `<div class="banner" style="margin-top:12px">${esc(ev.resolutionText || 'Resolución disciplinaria aplicada.')}</div>`;
  }
  return `<section class="inbox-meeting-card" aria-label="Sanción disciplinaria">
    <h3>Decisión Disciplinaria del Dirigente</h3>
    <p class="small">Multa sugerida: <strong>RD$${Number(ev.finePesos || 40000).toLocaleString('en-US')}</strong>. Puedes aplicar multa económica (reduce levemente la moral) o amonestar verbalmente.</p>
    <div class="button-row" style="margin-top:10px">
      <button type="button" class="button primary" data-act="indiscipline-fine" data-id="${esc(msg.id)}" ${saving || !canMutate ? 'disabled' : ''}>Multar económicamente</button>
      <button type="button" class="button" data-act="indiscipline-warn" data-id="${esc(msg.id)}" ${saving || !canMutate ? 'disabled' : ''}>Amonestar</button>
    </div>
  </section>`;
}

const moneyFmt = new Intl.NumberFormat('es-DO', { style: 'currency', currency: 'DOP', maximumFractionDigits: 0 });

function renderExpiringContractsReport(career, msg, esc){
  const rep = msg.expiringContractsReport;
  if(!rep) return '';
  const rows = rep.players ?? [];
  return `<section class="expiring-contracts-box card soft" aria-label="Contratos por vencer el 15 de marzo">
    <div class="row-head">
      <div>
        <span class="micro">Corte contractual del ${esc(rep.march15Date)}</span>
        <h3 style="margin:2px 0 0">Contratos próximos a vencer (${rows.length})</h3>
      </div>
      <button type="button" class="button primary" data-act="inbox-open-contracts">Ir a Contratos</button>
    </div>
    ${rows.length ? `<div class="scroll-table" style="margin-top:10px"><table class="table">
      <thead><tr><th>Jugador</th><th>Edad</th><th>Pos.</th><th>OVR</th><th>Salario actual</th><th>Rol</th><th>Acción</th></tr></thead>
      <tbody>${rows.map(p => `<tr>
        <td>${career?.players?.[p.playerUid] ? playerProfileLink(career.players[p.playerUid], esc) : esc(p.name)}</td>
        <td>${p.age !== null && p.age !== undefined ? esc(p.age) : '—'}</td>
        <td>${esc(p.position)}</td>
        <td><strong>${esc(p.ovr)}</strong></td>
        <td>${esc(moneyFmt.format(p.salaryPesos ?? 0))}</td>
        <td class="small">${esc(p.roleLabel)}</td>
        <td><button type="button" class="button ghost" data-act="inbox-open-contract" data-id="${esc(p.playerUid)}">Renovar</button></td>
      </tr>`).join('')}</tbody>
    </table></div>` : '<p class="small" style="margin-top:8px">No tienes jugadores con vencimiento inmediato en este corte.</p>'}
  </section>`;
}

function renderFiringEventAction(msg, { saving, canMutate, logos }, esc){
  const ev = msg.firingEvent;
  if(!ev) return '';
  if(ev.status === 'accepted'){
    return '<div class="banner" style="margin-top:12px">Has aceptado una nueva oferta para continuar tu carrera en LIDOM.</div>';
  }
  if(ev.status === 'ended'){
    return '<div class="banner" style="margin-top:12px">Carrera finalizada tras la resolución de la directiva.</div>';
  }
  return `<section class="inbox-meeting-card" aria-label="Ofertas tras destitución">
    <h3>Ofertas disponibles en la LIDOM</h3>
    <div class="board-offer-grid">
      ${(ev.offers ?? []).map(o => `<div class="card soft">
        <div class="team-identity">${teamLogo(logos, o.teamUid)}<strong>${esc(o.teamName)}</strong></div>
        <p class="small">Objetivo: ${esc(o.objectiveLabel)} · Confianza inicial ${o.startingConfidence}%</p>
        <button type="button" class="button primary" data-act="board-accept-offer" data-id="${esc(o.teamUid)}" ${saving || !canMutate ? 'disabled' : ''}>Aceptar oferta</button>
      </div>`).join('')}
    </div>
    <div class="button-row" style="margin-top:10px">
      <button type="button" class="button ghost" data-act="board-end-career" ${saving || !canMutate ? 'disabled' : ''}>Finalizar carrera</button>
    </div>
  </section>`;
}

export function renderInboxScreen({ career, selectedId = '', filter = 'all', saving = false, canMutate = false, logos = {} }, esc){
  if(!career){
    return `<section class="card"><p>Abre o crea una carrera para recibir mensajes del despacho, reportes médicos y ofertas de cambio.</p>
      <div class="button-row"><button type="button" class="button primary" data-act="nav" data-id="saves">Mis carreras</button></div></section>`;
  }

  const inbox = readInboxState(career);
  const unread = unreadInboxCount(career);
  const chemistry = clubhouseChemistry(career);
  const filtered = inbox.messages.filter(m => matchesFilter(m, filter));
  const selected = filtered.find(m => m.id === selectedId) ?? filtered[0] ?? null;

  return `<div class="stack">
    <section class="card club-hero inbox-hero" aria-labelledby="inbox-hero-title">
      <div class="row-head">
        <div>
          <p class="dugout-eyebrow">Despacho del Dirigente · Estilo Football Manager</p>
          <h2 class="section-title" id="inbox-hero-title">Bandeja de entrada (${unread} sin leer)</h2>
        </div>
        <div class="chemistry-badge morale-${chemistry.tier.code}">
          <span>Química Clubhouse</span>
          <strong>${esc(chemistry.tier.label)} · ${chemistry.average}/100</strong>
        </div>
      </div>
      <div class="button-row" style="margin-top:10px">
        <button type="button" class="button" data-act="inbox-mark-all-read" ${unread === 0 || saving || !canMutate ? 'disabled' : ''}>Marcar todos como leídos</button>
        <button type="button" class="button ghost" data-act="nav" data-id="rosters">Ir a Rosters</button>
        <button type="button" class="button ghost" data-act="nav" data-id="market">Ir al Mercado</button>
      </div>
      <div class="inbox-filters" role="tablist" aria-label="Filtrar mensajes">
        ${FILTER_TABS.map(([id, label]) => `<button type="button" class="button ${filter === id ? 'selected-setting' : 'ghost'}"
          data-act="inbox-filter" data-id="${id}" aria-pressed="${filter === id}">${label}</button>`).join('')}
      </div>
    </section>

    <div class="inbox-layout">
      <section class="card inbox-list-panel" aria-label="Lista de mensajes">
        ${filtered.length ? `<ul class="inbox-list">${filtered.map(msg => {
          const isSelected = selected?.id === msg.id;
          const catLabel = CATEGORY_LABELS[msg.category] ?? 'Despacho';
          return `<li>
            <button type="button" class="inbox-item ${isSelected ? 'selected' : ''} ${msg.read ? 'read' : 'unread'}"
              data-act="inbox-select" data-id="${esc(msg.id)}" aria-current="${isSelected ? 'true' : 'false'}">
              <div class="inbox-item-top">
                <span class="tag ${msg.priority === 'urgent' ? 'warn' : ''}">${msg.priority === 'urgent' ? 'Urgente · ' : ''}${esc(catLabel)}</span>
                <time datetime="${esc(msg.date)}">${esc(scheduleDateLabel(msg.date) || msg.date)}</time>
              </div>
              <strong class="inbox-item-subject">${!msg.read ? '<span class="inbox-unread-dot" aria-label="Sin leer"></span>' : ''}${esc(msg.subject)}</strong>
              <span class="inbox-item-sender">${esc(msg.sender)}</span>
            </button>
          </li>`;
        }).join('')}</ul>` : '<p class="empty">No hay mensajes en esta categoría.</p>'}
      </section>

      <section class="card inbox-reader" aria-label="Contenido del mensaje">
        ${selected ? `
          <header class="inbox-reader-head">
            <div class="row-head">
              <span class="tag ${selected.priority === 'urgent' ? 'warn' : ''}">${esc(CATEGORY_LABELS[selected.category] ?? 'Despacho')}</span>
              <time class="small" datetime="${esc(selected.date)}">${esc(scheduleDateLabel(selected.date) || selected.date)}</time>
            </div>
            <h2>${esc(selected.subject)}</h2>
            <p class="small">De: <strong>${esc(selected.sender)}</strong></p>
          </header>
          ${selected.coachReport
            ? renderCoachReport(selected, { career, saving, canMutate }, esc)
            : `<div class="inbox-reader-body">
            ${String(selected.body ?? '').split('\n').map(line => `<p>${esc(line)}</p>`).join('')}
          </div>`}
          ${selected.category === 'trade_offer' ? renderTradeOfferAction(career, selected, { saving, canMutate, logos }, esc) : ''}
          ${selected.category === 'trade_negotiation' && selected.negotiationId ? `<div class="button-row" style="margin-top:10px"><button type="button" class="button primary" data-act="neg-open-inbox" data-id="${esc(selected.negotiationId)}">Ir a Negociaciones Activas →</button></div>` : ''}
          ${selected.category === 'player' ? renderPlayerMeetingAction(career, selected, { saving, canMutate }, esc) : ''}
          ${selected.firingEvent ? renderFiringEventAction(selected, { saving, canMutate, logos }, esc) : ''}
          ${selected.indisciplineEvent ? renderIndisciplineAction(selected, { saving, canMutate }, esc) : ''}
          ${selected.expiringContractsReport ? renderExpiringContractsReport(career, selected, esc) : ''}
          ${selected.mondayRosterDate ? `<div class="button-row" style="margin-top:12px">
            <button type="button" class="button primary" data-act="roster-date" data-id="${esc(selected.mondayRosterDate)}">Preparar roster semanal</button>
          </div>` : ''}
          ${selected.category === 'awards' ? `<div class="button-row" style="margin-top:12px">
            <button type="button" class="button" data-act="nav" data-id="stats">Ver Premios e Historial</button>
          </div>` : ''}
          ${selected.category === 'medical' && selected.playerUid && career.players[selected.playerUid]
            ? `<div class="button-row" style="margin-top:12px">
                <span class="small">Jugador: ${playerProfileLink(career.players[selected.playerUid], esc)}</span>
                <button type="button" class="button ghost" data-act="nav" data-id="rosters">Ajustar Roster</button>
              </div>` : ''}
          ${selected.category === 'staff' ? `<div class="button-row" style="margin-top:12px">
            <button type="button" class="button ghost" data-act="nav" data-id="pitching">Revisar rotación y bullpen</button>
          </div>` : ''}
        ` : '<p class="empty">Selecciona un mensaje de la lista para leerlo.</p>'}
      </section>
    </div>
  </div>`;
}
