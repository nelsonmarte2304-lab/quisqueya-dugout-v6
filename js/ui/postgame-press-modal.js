import {renderMediaAvatar} from './media-avatar.js';
import {teamLogo} from './team-logos.js';

function formatDelta(val){
  if(!Number.isFinite(val) || val === 0) return '0';
  return val > 0 ? `+${val}` : `${val}`;
}

export function renderPostGamePressModal(career, { event = null, result = null, logos = {}, mediaAvatars = {}, saving = false, canMutate = true } = {}, escape){
  const activeEvent = result?.event ?? event;
  if(!career || !activeEvent) return '';

  return `<div class="qd-modal-backdrop" role="presentation">
    <section class="card qd-modal-dialog postgame-press-modal" role="dialog" aria-modal="true" aria-labelledby="postgame-press-title">
      <div class="row-head">
        <div class="team-identity">
          ${teamLogo(logos, activeEvent.ownUid)}
          <div>
            <span class="micro">Rueda de Prensa Post-Partido · Pregunta ${activeEvent.questionIndex ?? 1} de ${activeEvent.totalQuestions ?? 1} · ${escape(activeEvent.triggerLabel)}</span>
            <h2 id="postgame-press-title" class="section-title" tabindex="-1" style="margin:2px 0 0">
              ${escape(activeEvent.ownShort)} ${activeEvent.score?.own ?? 0} – ${activeEvent.score?.opponent ?? 0} ${escape(activeEvent.opponentShort)}
            </h2>
          </div>
        </div>
        ${!result ? `<div class="button-row" style="margin-top:0">
          <button type="button" class="button ghost small-btn" data-act="postgame-press-minimize" ${saving ? 'disabled' : ''}>Más tarde</button>
          <button type="button" class="button ghost small-btn" data-act="postgame-press-skip" ${saving ? 'disabled' : ''}>Omitir</button>
        </div>` : `<button type="button" class="button ghost small-btn" data-act="postgame-press-close">Cerrar</button>`}
      </div>

      <div class="postgame-reporter-box">
        ${renderMediaAvatar(activeEvent.reporter.profileId, mediaAvatars, escFallback(escape), { size: 42, variant: 'circle' })}
        <div>
          <div class="postgame-reporter-name">
            <strong>${escape(activeEvent.reporter.name)}</strong>
            <span class="pill">${escape(activeEvent.reporter.handle)}</span>
          </div>
          <span class="small">${escape(activeEvent.reporter.role)}</span>
        </div>
      </div>

      <blockquote class="postgame-question">«${escape(activeEvent.question)}»</blockquote>

      ${result ? `<div class="postgame-press-outcome" role="status">
        <div class="row-head">
          <strong>${escape(result.option.personality)}</strong>
          <span class="tag good">Publicado en Twt LIDOM</span>
        </div>
        <blockquote class="press-quote">«${escape(result.option.quote)}»</blockquote>
        <div class="postgame-impact-grid">
          <div class="clubhouse-archetype-stat">
            <span class="micro">Directiva</span>
            <strong>${result.boardConfidence}% (${formatDelta(result.deltas.board)})</strong>
          </div>
          <div class="clubhouse-archetype-stat">
            <span class="micro">Fanaticada</span>
            <strong>${result.fansPulse}/100 (${formatDelta(result.deltas.fans)})</strong>
          </div>
          <div class="clubhouse-archetype-stat">
            <span class="micro">Moral Clubhouse</span>
            <strong>${formatDelta(result.deltas.clubhouseMorale)}</strong>
          </div>
          ${activeEvent.mentionedPlayerName ? `<div class="clubhouse-archetype-stat">
            <span class="micro">${escape(activeEvent.mentionedPlayerName)}</span>
            <strong>${result.playerMorale}/100 (${formatDelta(result.deltas.playerMorale)})</strong>
          </div>` : ''}
        </div>
        <div class="button-row" style="margin-top:12px">
          ${result.hasMoreQuestions
            ? `<button type="button" class="button primary" data-act="postgame-press-next">Siguiente pregunta (${result.nextQuestionIndex} de ${activeEvent.totalQuestions ?? result.nextQuestionIndex}) →</button>`
            : `<button type="button" class="button primary" data-act="postgame-press-close">Continuar</button>`}
          <button type="button" class="button ghost" data-act="nav" data-id="social">Ver reacción en LIDOM en X</button>
        </div>
      </div>` : `
        <div class="postgame-options-grid">
          ${activeEvent.options.map(opt => `<button type="button" class="postgame-option-btn" data-act="postgame-press-answer" data-id="${escape(opt.id)}" ${!canMutate || saving ? 'disabled' : ''}>
            <span class="postgame-option-top">
              <strong>${escape(opt.personality)}</strong>
              <span class="pill">${escape(opt.badge)}</span>
            </span>
            <span class="small">${escape(opt.label)}</span>
            <span class="small postgame-option-quote">«${escape(opt.quote)}»</span>
          </button>`).join('')}
        </div>
      `}
    </section>
  </div>`;
}

function escFallback(fn){
  return typeof fn === 'function' ? fn : (x => String(x ?? ''));
}
