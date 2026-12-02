import {readManagerProfile} from '../core/manager-profile.js';
import {
  CLUBHOUSE_TALK_TONES,
  evaluateIndividualTalkAvailability,
  evaluateTeamMeetingAvailability
} from '../league/clubhouse-talks.js';
import {clubhouseChemistry} from '../league/player-morale.js';
import {teamLogo} from './team-logos.js';

function formatDelta(val){
  if(!Number.isFinite(val) || val === 0) return '0';
  return val > 0 ? `+${val}` : `${val}`;
}

export function renderTeamMeetingTriggerCard(career, { currentDate = '', saving = false, canMutate = true, readOnly = false } = {}, escape){
  if(!career || readOnly) return '';
  const avail = evaluateTeamMeetingAvailability(career, currentDate);
  const chem = avail.momentInfo?.chemistry ?? clubhouseChemistry(career);
  const reasons = avail.reasons ?? [];

  return `<section class="card clubhouse-meeting-banner" aria-labelledby="clubhouse-meeting-banner-title">
    <div class="row-head">
      <div>
        <span class="micro">Pulso del Vestuario · Clubhouse LIDOM</span>
        <h2 id="clubhouse-meeting-banner-title" class="section-title" style="margin:2px 0 4px">Charlas de Clubhouse y Reunión de Equipo</h2>
        <p class="small" style="margin:0">Química actual: <strong class="morale-pill morale-${escape(chem.tier.code)}">${escape(chem.tier.label)} (${chem.average}/100)</strong>${chem.unhappyCount ? ` · <span class="tag warn">${chem.unhappyCount} descontento${chem.unhappyCount === 1 ? '' : 's'}</span>` : ''}</p>
      </div>
      <div class="button-row" style="margin-top:0">
        <button type="button" class="button ${avail.available ? 'primary' : ''}" data-act="clubhouse-meeting-open" ${!avail.available || !canMutate || saving ? 'disabled' : ''}>
          Convocar Reunión de Equipo
        </button>
      </div>
    </div>
    ${reasons.length
      ? `<div class="clubhouse-trigger-pills" aria-label="Motivos disponibles">${reasons.map(r => `<span class="tag ${avail.inCooldown ? '' : 'good'}">${escape(r)}</span>`).join('')}</div>`
      : ''}
    ${!avail.available && avail.blockedReason
      ? `<p class="small clubhouse-blocked-note" role="status">${escape(avail.blockedReason)}</p>`
      : ''}
  </section>`;
}

export function renderTeamMeetingModal(career, { currentDate = '', lastResult = null, saving = false, canMutate = true, logos = {} } = {}, escape){
  if(!career) return '';
  const ownUid = career.manager?.currentTeamUid;
  const ownTeam = career.teams?.[ownUid];
  const avail = evaluateTeamMeetingAvailability(career, currentDate);
  const mgr = readManagerProfile(career);
  const moment = avail.momentInfo;

  return `<div class="qd-modal-backdrop" role="presentation">
    <section class="card qd-modal-dialog clubhouse-modal" role="dialog" aria-modal="true" aria-labelledby="team-meeting-modal-title">
      <div class="row-head">
        <div class="team-identity">
          ${teamLogo(logos, ownUid)}
          <div>
            <span class="micro">Vestuario Cerrado · ${escape(ownTeam?.name ?? 'Clubhouse')}</span>
            <h2 id="team-meeting-modal-title" class="section-title" tabindex="-1" style="margin:2px 0 0">Reunión de Equipo</h2>
          </div>
        </div>
        <button type="button" class="button ghost small-btn" data-act="clubhouse-meeting-close" ${saving ? 'disabled' : ''}>Cerrar</button>
      </div>

      ${lastResult ? `<div class="clubhouse-result-panel" role="status">
        <div class="row-head">
          <strong>${escape(lastResult.tone.icon)} ${escape(lastResult.tone.label)}</strong>
          <span class="tag ${lastResult.averageDelta >= 0 ? 'good' : 'warn'}">Promedio ${formatDelta(lastResult.averageDelta)} moral</span>
        </div>
        <p class="small">${escape(lastResult.summaryText)}</p>
        <div class="clubhouse-archetype-grid">
          ${[
            ['veterano', 'Veteranos / Estrellas'],
            ['prospecto', 'Prospectos'],
            ['importado', 'Importados']
          ].map(([key, label]) => {
            const item = lastResult.breakdownByArchetype?.[key] ?? { count: 0, averageDelta: 0 };
            return `<div class="clubhouse-archetype-stat">
              <span class="micro">${escape(label)} (${item.count})</span>
              <strong>${formatDelta(item.averageDelta)} moral</strong>
            </div>`;
          }).join('')}
        </div>
        <div class="button-row" style="margin-top:10px">
          <button type="button" class="button primary" data-act="clubhouse-meeting-close">Volver al Clubhouse</button>
        </div>
      </div>` : `
        <div class="clubhouse-context-bar">
          <span class="small">Dirigente: <strong>${escape(mgr.name)}</strong> (${escape(mgr.icon)} ${escape(mgr.backgroundTitle)})</span>
          ${moment?.keySeriesLabel ? `<span class="tag">${escape(moment.keySeriesLabel)}</span>` : ''}
        </div>
        ${avail.reasons?.length ? `<div class="clubhouse-trigger-pills">${avail.reasons.map(r => `<span class="tag good">${escape(r)}</span>`).join('')}</div>` : ''}
        <p class="small">Veteranos, prospectos e importados reaccionan distinto según el momento del club y tu perfil de mánager. El efecto en estado de forma se mantiene durante los próximos 3–4 partidos.</p>

        <form id="clubhouse-team-meeting-form" class="stack">
          <div class="talk-tones-grid">
            ${CLUBHOUSE_TALK_TONES.map((tone, idx) => `<label class="talk-tone-card">
              <input type="radio" name="toneId" value="${escape(tone.id)}" ${idx === 0 ? 'checked' : ''} ${saving ? 'disabled' : ''}>
              <span class="talk-tone-body">
                <span class="talk-tone-head">
                  <strong>${escape(tone.icon)} ${escape(tone.label)}</strong>
                  <span class="pill">${escape(tone.badge)}</span>
                </span>
                <span class="small">${escape(tone.description)}</span>
              </span>
            </label>`).join('')}
          </div>
          <div class="button-row">
            <button type="submit" class="button primary" ${!avail.available || !canMutate || saving ? 'disabled' : ''}>
              Dirigirse al Clubhouse
            </button>
            <button type="button" class="button ghost" data-act="clubhouse-meeting-close" ${saving ? 'disabled' : ''}>Cancelar</button>
          </div>
        </form>
      `}
    </section>
  </div>`;
}

export function renderIndividualTalkSection(career, player, { currentDate = '', open = false, lastResult = null, saving = false, canMutate = true } = {}, escape){
  if(!career || !player) return '';
  const avail = evaluateIndividualTalkAvailability(career, player.playerUid, currentDate);
  if(!avail.archetype) return '';

  const formBoost = avail.formBoost;
  const showResult = lastResult && lastResult.playerUid === player.playerUid ? lastResult : null;

  return `<section class="card clubhouse-individual-card" aria-labelledby="individual-talk-title">
    <div class="row-head">
      <div>
        <span class="micro">Manejo de Vestuario · ${escape(avail.archetypeLabel)}</span>
        <h2 id="individual-talk-title" class="section-title" style="margin:2px 0 4px">Charla Individual con ${escape(player.name)}</h2>
        <div class="clubhouse-player-pills">
          <span class="tag">${escape(avail.archetypeLabel)}</span>
          ${formBoost ? `<span class="form-boost-pill ${formBoost.delta >= 0 ? 'is-up' : 'is-down'}">Forma: ${escape(formBoost.label)} (${formBoost.gamesLeft} j.)</span>` : ''}
        </div>
      </div>
      <button type="button" class="button ${open ? 'ghost' : 'primary'}" data-act="player-talk-toggle" data-id="${escape(player.playerUid)}" ${saving ? 'disabled' : ''}>
        ${open ? 'Ocultar charla' : 'Charla Individual'}
      </button>
    </div>

    ${showResult ? `<div class="clubhouse-result-panel" role="status" style="margin-top:10px">
      <div class="row-head">
        <strong>${escape(showResult.tone.icon)} ${escape(showResult.tone.label)}</strong>
        <span class="tag ${showResult.moraleDelta >= 0 ? 'good' : 'warn'}">Moral ${showResult.previousMorale} → ${showResult.nextMorale} (${formatDelta(showResult.moraleDelta)})</span>
      </div>
      <p class="small">${escape(showResult.reactionText)}</p>
      ${showResult.formBoost ? `<p class="small">Estado de forma para los próximos ${showResult.formBoost.gamesLeft} juegos: <strong>${escape(showResult.formBoost.label)}</strong></p>` : ''}
    </div>` : ''}

    ${open ? `<div class="clubhouse-individual-body">
      ${!avail.available
        ? `<p class="small clubhouse-blocked-note" role="status">${escape(avail.blockedReason)}</p>`
        : `<form id="clubhouse-individual-talk-form" class="stack" style="margin-top:12px">
            <input type="hidden" name="playerUid" value="${escape(player.playerUid)}">
            <div class="talk-tones-grid">
              ${CLUBHOUSE_TALK_TONES.map((tone, idx) => `<label class="talk-tone-card">
                <input type="radio" name="toneId" value="${escape(tone.id)}" ${idx === 0 ? 'checked' : ''} ${saving ? 'disabled' : ''}>
                <span class="talk-tone-body">
                  <span class="talk-tone-head">
                    <strong>${escape(tone.icon)} ${escape(tone.label)}</strong>
                    <span class="pill">${escape(tone.badge)}</span>
                  </span>
                  <span class="small">${escape(tone.description)}</span>
                </span>
              </label>`).join('')}
            </div>
            <div class="button-row">
              <button type="submit" class="button primary" ${!canMutate || saving ? 'disabled' : ''}>Iniciar charla individual</button>
            </div>
          </form>`}
    </div>` : ''}
  </section>`;
}
