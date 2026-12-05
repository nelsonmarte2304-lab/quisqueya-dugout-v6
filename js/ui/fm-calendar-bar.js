import {addCalendarDays,buildFmBarState,buildFmMonthGrid,resolveCurrentCareerDate} from '../league/fm-calendar.js';
import {teamLogo} from './team-logos.js';

export function renderFmCalendarBar({ career, saving = false, canMutate = false, liveOpen = false, logos, onlineBar = null }, esc){
  const bar = buildFmBarState(career);
  if(!bar) return '';
  const blockedByMonday = !!bar.mondayGate?.blocked;
  const disabled = !canMutate || saving || liveOpen || blockedByMonday ? 'disabled' : '';
  const todayMatch = bar.onTargetDate && bar.target?.involvesUser && bar.target?.ownGame;

  return `<section class="fm-bar" aria-label="Reloj diario y avance de temporada">
    <div class="fm-bar-top">
      <div class="fm-date-block">
        <span class="fm-phase-pill">${onlineBar ? `🌐 LIGA ONLINE (${esc(onlineBar.roomCode)}) · ` : ''}${esc(bar.phaseLabel)}</span>
        <strong class="fm-current-date">${esc(bar.formattedDate)}</strong>
        <span class="fm-status-sub">${esc(bar.statusTitle)}</span>
      </div>
      <div class="fm-actions">
        ${onlineBar ? `<button type="button" class="button ghost" data-act="nav" data-id="online">
          💬 Sala Online / Pujas / Prensa
        </button>` : ''}
        ${blockedByMonday ? `<button type="button" class="button primary fm-monday-btn" data-act="roster-date" data-id="${esc(bar.mondayGate.firstRoundDate)}" ${saving || liveOpen ? 'disabled' : ''}>
          Preparar roster semanal
        </button>` : ''}
        ${todayMatch ? `<button type="button" class="button ghost fm-prep-btn" data-act="roster-date" data-id="${esc(bar.currentDate)}" ${saving || liveOpen ? 'disabled' : ''}>
          Alineación de hoy
        </button>` : ''}
        ${!onlineBar && bar.secondaryAction ? `<button type="button" class="button fm-secondary-btn" data-act="${esc(bar.secondaryAction.act)}" ${disabled}>
          ${esc(bar.secondaryAction.label)}
        </button>` : ''}
        ${onlineBar ? `<button type="button" class="button ${onlineBar.amReady ? 'ghost' : 'primary'} fm-continue-btn" data-act="online-career-continue">
          ${onlineBar.amReady ? `✓ Listo (${onlineBar.readyCount}/${onlineBar.totalCount})` : `Continuar ▶ (${onlineBar.readyCount}/${onlineBar.totalCount} listos)`}${onlineBar.countdownSec !== null ? ` · ⏱️ ${onlineBar.countdownSec}s` : ''}
        </button>` : (bar.primaryAction ? `<button type="button" class="button primary fm-continue-btn" data-act="${esc(bar.primaryAction.act)}" ${disabled}>
          ${saving ? 'Avanzando…' : esc(bar.primaryAction.label)}
        </button>` : '')}
      </div>
    </div>

    <div class="fm-week-strip" role="list" aria-label="Agenda de los próximos días">
      ${bar.strip.map(day => {
        const cls = [
          'fm-day-pill',
          day.isToday ? 'is-today' : '',
          day.isPast ? 'is-past' : '',
          `kind-${day.type}`
        ].filter(Boolean).join(' ');
        return `<div class="${cls}" role="listitem">
          <div class="fm-day-head">
            <span>${esc(day.shortLabel)}</span>
            ${day.isToday ? '<em class="fm-today-tag">HOY</em>' : ''}
          </div>
          <div class="fm-day-event">
            ${day.rivalUid ? teamLogo(logos, day.rivalUid) : ''}
            <span>${esc(day.label)}</span>
          </div>
        </div>`;
      }).join('')}
    </div>
  </section>`;
}

export function renderFmMonthCalendar(career, activeMonth, logos, esc, targetSimDate = '', { saving = false } = {}){
  const grid = buildFmMonthGrid(career, activeMonth);
  if(!grid) return '';
  const weekdays = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const currentDate = resolveCurrentCareerDate(career);
  const minSimDate = addCalendarDays(currentDate, 1);
  const defaultTarget = targetSimDate && targetSimDate >= minSimDate ? targetSimDate : addCalendarDays(currentDate, 7);
  const disabledAttr = saving ? ' disabled' : '';

  return `<section class="card fm-month-card" aria-labelledby="fm-month-title">
    <div class="row-head">
      <div>
        <span class="micro">Agenda Cronológica Estilo Mánager</span>
        <h2 id="fm-month-title" class="section-title" style="margin:4px 0 0">${esc(grid.activeMonthLabel)}</h2>
      </div>
      <div class="button-row" style="align-items:center">
        <label class="field" style="margin:0">
          <span class="micro" style="margin-bottom:4px">Mes del torneo</span>
          <select id="fm-calendar-month" class="control"${disabledAttr}>
            ${grid.months.map(m => `<option value="${esc(m.id)}" ${m.id === grid.activeMonth ? 'selected' : ''}>${esc(m.label)}</option>`).join('')}
          </select>
        </label>
      </div>
    </div>
    <p class="small" style="margin:0 0 10px">El calendario avanza día por día en orden cronológico (incluyendo lunes de premios/roster y días de entrenamiento/descanso). Haz clic en cualquier fecha futura o elige un día para simular directo hasta esa fecha.</p>
    <form id="fm-sim-until-form" class="fm-sim-until-bar">
      <label class="field">
        <span class="micro" style="margin-bottom:4px">Simular directo hasta la fecha</span>
        <input id="fm-sim-until-date" name="targetDate" type="date" class="control" min="${esc(minSimDate)}" value="${esc(defaultTarget)}" required${disabledAttr}>
      </label>
      <label class="fm-sim-until-check">
        <input type="checkbox" name="autoDeliver" checked${disabledAttr}>
        <span>Autoentregar roster los lunes</span>
      </label>
      <label class="fm-sim-until-check">
        <input type="checkbox" id="fm-stop-injury" name="stopOnInjury"${disabledAttr}>
        <span>Pausar ante lesión</span>
      </label>
      <label class="fm-sim-until-check">
        <input type="checkbox" id="fm-stop-mlb" name="stopOnMlbShutdown" checked${disabledAttr}>
        <span>Pausar ante parada MLB</span>
      </label>
      <label class="fm-sim-until-check">
        <input type="checkbox" id="fm-stop-trade" name="stopOnTradeOffer"${disabledAttr}>
        <span>Pausar ante oferta de cambio</span>
      </label>
      <div class="button-row" style="margin:0">
        <button type="submit" class="button primary"${disabledAttr}>${saving ? 'Simulando…' : 'Simular hasta fecha'}</button>
        <button type="button" class="button ghost" data-act="fm-sim-until-quick" data-id="plus-7"${disabledAttr}>+7 días</button>
        <button type="button" class="button ghost" data-act="fm-sim-until-quick" data-id="plus-15"${disabledAttr}>+15 días</button>
        <button type="button" class="button ghost" data-act="fm-sim-until-quick" data-id="month-end"${disabledAttr}>Fin de mes</button>
        <button type="button" class="button ghost" data-act="fm-sim-until-quick" data-id="regular-end"${disabledAttr}>Fin Serie Regular</button>
      </div>
    </form>
    <p id="fm-sim-until-progress" class="small" aria-live="polite" style="margin:6px 0 0;min-height:1.2em">${saving ? 'Simulando calendario…' : ''}</p>

    <div class="fm-month-weekdays" aria-hidden="true">
      ${weekdays.map(w => `<span>${w}</span>`).join('')}
    </div>
    <div class="fm-month-grid" role="grid" aria-label="Días de ${esc(grid.activeMonthLabel)}">
      ${grid.cells.map(cell => {
        if(!cell) return '<div class="fm-month-cell is-empty" aria-hidden="true"></div>';
        const isTarget = Boolean(targetSimDate && cell.date === targetSimDate);
        const classes = [
          'fm-month-cell',
          cell.isToday ? 'is-today' : '',
          cell.isPast ? 'is-past' : '',
          isTarget ? 'is-target' : '',
          `kind-${cell.type}`
        ].filter(Boolean).join(' ');
        const clickable = (cell.stage === 'Serie regular' || cell.date > currentDate)
          ? `data-act="fm-select-date" data-id="${esc(cell.date)}"`
          : '';
        const tag = clickable ? 'button type="button"' : 'div';
        const closeTag = clickable ? 'button' : 'div';
        return `<${tag} class="${classes}" ${clickable}>
          <div class="fm-cell-top">
            <strong>${cell.dayNum}</strong>
            ${cell.isToday ? '<span class="fm-today-tag">HOY</span>' : cell.holiday ? '<span class="fm-holiday-dot" title="Feriado">★</span>' : ''}
          </div>
          <div class="fm-cell-body">
            ${cell.rivalUid ? `<span class="team-identity">${teamLogo(logos, cell.rivalUid)}<span>${esc(cell.label)}</span></span>` : `<span>${esc(cell.label)}</span>`}
            <small>${esc(cell.detail)}</small>
          </div>
        </${closeTag}>`;
      }).join('')}
    </div>
  </section>`;
}
