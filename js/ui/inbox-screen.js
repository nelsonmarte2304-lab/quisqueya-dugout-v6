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

const CATEGORY_META = Object.freeze({
  trade_offer: { icon: '⇄', accent: 'trade', label: 'Oferta de cambio' },
  trade_negotiation: { icon: '⇄', accent: 'trade', label: 'Negociación' },
  medical: { icon: '✚', accent: 'medical', label: 'Cuerpo médico' },
  staff: { icon: '⚑', accent: 'staff', label: 'Coaching staff' },
  scouting: { icon: '◎', accent: 'scouting', label: 'Coach / Scouting' },
  rumors: { icon: '◉', accent: 'rumor', label: 'Rumores' },
  player: { icon: '★', accent: 'club', label: 'Clubhouse' },
  board: { icon: '♛', accent: 'board', label: 'Directiva' },
  awards: { icon: '🏆', accent: 'board', label: 'Premios LIDOM' }
});

function hasPendingAction(msg){
  return msg?.tradeOffer?.status === 'pending'
    || msg?.onlineTrade?.status === 'pending_partner'
    || msg?.playerMeeting?.status === 'pending'
    || (msg?.firingEvent && msg.firingEvent.status !== 'accepted' && msg.firingEvent.status !== 'ended')
    || msg?.indisciplineEvent?.status === 'pending'
    || Boolean(msg?.mondayRosterDate);
}

export function renderInboxScreen({ career, selectedId = '', filter = 'all', saving = false, canMutate = false, logos = {} }, esc){
  if(!career){
    return `<section class="card"><p>Abre o crea una carrera para recibir mensajes del despacho, reportes médicos y ofertas de cambio.</p>
      <div class="button-row"><button type="button" class="button primary" data-act="nav" data-id="saves">Mis carreras</button></div></section>`;
  }

  const inbox = readInboxState(career);
  const unread = unreadInboxCount(career);
  const urgentCount = inbox.messages.filter(m => m.priority === 'urgent' && !m.read).length;
  const chemistry = clubhouseChemistry(career);
  const filtered = inbox.messages.filter(m => matchesFilter(m, filter));
  const selected = filtered.find(m => m.id === selectedId) ?? filtered[0] ?? null;
  const selectedMeta = selected ? (CATEGORY_META[selected.category] ?? { icon: '✉', accent: 'club', label: CATEGORY_LABELS[selected.category] ?? 'Despacho' }) : null;

  return `<div class="stack fm-inbox-wrap">
    <section class="card fm-inbox-topbar" aria-labelledby="inbox-hero-title">
      <div class="fm-inbox-topbar-row">
        <div class="fm-inbox-title-group">
          <span class="fm-inbox-eyebrow">Despacho · Estilo Football Manager</span>
          <div class="fm-inbox-title-line">
            <h2 class="section-title" id="inbox-hero-title">Bandeja de entrada</h2>
            <span class="pill ${unread > 0 ? 'warn' : ''}">${unread} sin leer</span>
            ${urgentCount > 0 ? `<span class="tag warn">${urgentCount} urgente${urgentCount > 1 ? 's' : ''}</span>` : ''}
          </div>
        </div>
        <div class="fm-inbox-actions">
          <div class="chemistry-badge fm-chem-compact morale-${chemistry.tier.code}">
            <span>Química Clubhouse</span>
            <strong>${esc(chemistry.tier.label)} · ${chemistry.average}/100</strong>
          </div>
          <button type="button" class="button small-btn" data-act="inbox-mark-all-read" ${unread === 0 || saving || !canMutate ? 'disabled' : ''}>Marcar todo leído</button>
          <button type="button" class="button ghost small-btn" data-act="nav" data-id="rosters">Rosters</button>
          <button type="button" class="button ghost small-btn" data-act="nav" data-id="market">Mercado</button>
        </div>
      </div>
      <div class="inbox-filters fm-inbox-tabs" role="tablist" aria-label="Filtrar mensajes">
        ${FILTER_TABS.map(([id, label]) => {
          const count = id === 'all'
            ? inbox.messages.length
            : inbox.messages.filter(m => matchesFilter(m, id) && (id === 'unread' || !m.read)).length;
          return `<button type="button" class="fm-filter-tab ${filter === id ? 'selected-setting active' : ''}"
            data-act="inbox-filter" data-id="${id}" aria-pressed="${filter === id}">
            <span>${label}</span>
            ${count > 0 ? `<span class="fm-tab-count">${count}</span>` : ''}
          </button>`;
        }).join('')}
      </div>
    </section>

    <div class="inbox-layout fm-inbox-shell">
      <section class="inbox-list-panel fm-mail-pane" aria-label="Lista de mensajes">
        <div class="fm-pane-subhead">
          <span>Mensajes (${filtered.length})</span>
          <span>Más recientes primero</span>
        </div>
        ${filtered.length ? `<ul class="inbox-list fm-mail-list">${filtered.map(msg => {
          const isSelected = selected?.id === msg.id;
          const meta = CATEGORY_META[msg.category] ?? { icon: '✉', accent: 'club', label: CATEGORY_LABELS[msg.category] ?? 'Despacho' };
          const actionNeeded = hasPendingAction(msg);
          const preview = String(msg.body ?? '').replace(/\s+/g, ' ').trim().slice(0, 74);
          return `<li>
            <button type="button" class="inbox-item fm-mail-row accent-${meta.accent} ${isSelected ? 'selected' : ''} ${msg.read ? 'read' : 'unread'}"
              data-act="inbox-select" data-id="${esc(msg.id)}" aria-current="${isSelected ? 'true' : 'false'}">
              <div class="fm-mail-avatar" aria-hidden="true">
                ${msg.tradeOffer?.rivalTeamUid ? teamLogo(logos, msg.tradeOffer.rivalTeamUid) : `<span>${meta.icon}</span>`}
              </div>
              <div class="fm-mail-content">
                <div class="inbox-item-top">
                  <span class="inbox-item-sender">${!msg.read ? '<span class="inbox-unread-dot" aria-label="Sin leer"></span>' : ''}${esc(msg.sender)}</span>
                  <time datetime="${esc(msg.date)}">${esc(scheduleDateLabel(msg.date) || msg.date)}</time>
                </div>
                <strong class="inbox-item-subject">${esc(msg.subject)}</strong>
                <div class="fm-mail-bottom">
                  <span class="fm-mail-snippet">${esc(preview)}${preview.length >= 74 ? '…' : ''}</span>
                  ${actionNeeded ? '<span class="fm-action-pill">Responder</span>' : `<span class="fm-cat-pill">${esc(meta.label)}</span>`}
                </div>
              </div>
            </button>
          </li>`;
        }).join('')}</ul>` : '<p class="empty" style="padding:18px">No hay mensajes en esta categoría.</p>'}
      </section>

      <section class="inbox-reader fm-reading-pane" aria-label="Contenido del mensaje">
        ${selected ? `
          <header class="inbox-reader-head fm-reader-banner">
            <div class="fm-reader-top">
              <div class="fm-reader-sender">
                <div class="fm-reader-avatar accent-${selectedMeta.accent}" aria-hidden="true">
                  ${selected.tradeOffer?.rivalTeamUid ? teamLogo(logos, selected.tradeOffer.rivalTeamUid) : `<span>${selectedMeta.icon}</span>`}
                </div>
                <div>
                  <div class="fm-reader-badges">
                    <span class="tag ${selected.priority === 'urgent' ? 'warn' : ''}">${selected.priority === 'urgent' ? 'Urgente · ' : ''}${esc(selectedMeta.label)}</span>
                    ${hasPendingAction(selected) ? '<span class="fm-action-pill">Acción requerida</span>' : ''}
                  </div>
                  <h2>${esc(selected.subject)}</h2>
                  <p class="small">De: <strong>${esc(selected.sender)}</strong></p>
                </div>
              </div>
              <time class="fm-reader-date" datetime="${esc(selected.date)}">${esc(scheduleDateLabel(selected.date) || selected.date)}</time>
            </div>
          </header>
          <div class="fm-reader-scroll">
          ${selected.coachReport
            ? renderCoachReport(selected, { career, saving, canMutate }, esc)
            : `<div class="inbox-reader-body fm-reader-prose">
            ${String(selected.body ?? '').split('\n').map(line => `<p>${esc(line)}</p>`).join('')}
          </div>`}
          ${selected.category === 'trade_offer' ? renderTradeOfferAction(career, selected, { saving, canMutate, logos }, esc) : ''}
          ${selected.onlineTrade ? `<div class="inbox-trade-card">
            <div class="inbox-trade-columns">
              <div class="inbox-trade-side">
                <h4>Recibes de ${esc(selected.onlineTrade.fromTeamName || selected.onlineTrade.fromTeamUid)}</h4>
                <p>${esc(selected.onlineTrade.offeredNames)}</p>
              </div>
              <div class="inbox-trade-side">
                <h4>Entregas</h4>
                <p>${esc(selected.onlineTrade.requestedNames)}</p>
              </div>
            </div>
            ${selected.onlineTrade.status === 'pending_partner'
              ? `<div class="button-row" style="margin-top:10px">
                  <button type="button" class="button primary" data-act="online-trade-accept" data-id="${esc(selected.onlineTrade.tradeId)}">✓ Aceptar cambio</button>
                  <button type="button" class="button ghost" data-act="online-trade-reject" data-id="${esc(selected.onlineTrade.tradeId)}">✕ Rechazar</button>
                </div>`
              : `<span class="tag">${esc(selected.onlineTrade.status === 'completed' || selected.onlineTrade.status === 'executed' ? 'Cambio aceptado y ejecutado' : selected.onlineTrade.status === 'pending_commissioner' ? 'Pendiente de aprobación del Comisionado' : selected.onlineTrade.status === 'vetoed' ? 'Cambio vetado por el Comisionado' : 'Cambio rechazado')}</span>`}
          </div>` : ''}
          ${selected.category === 'trade_negotiation' && selected.negotiationId ? `<div class="button-row" style="margin-top:12px"><button type="button" class="button primary" data-act="neg-open-inbox" data-id="${esc(selected.negotiationId)}">Ir a Negociaciones Activas →</button></div>` : ''}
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
          </div>
        ` : '<p class="empty" style="padding:24px">Selecciona un mensaje de la lista para leerlo.</p>'}
      </section>
    </div>
  </div>`;
}
