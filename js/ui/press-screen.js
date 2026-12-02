import {
  PRESS_TOPICS,
  buildPressConferenceQuestions,
  buildPressEdition,
  readPressState
} from '../league/press-center.js';
import {tradePlayerOvr} from '../league/trade-evaluation.js';
import {positionChip,ratingBadge,sectionNav,sectionPanel} from './club-ui.js';
import {playerProfileLink} from './player-profile-screen.js';
import {teamLogo} from './team-logos.js';
import {renderMediaAvatar,renderMediaByline} from './media-avatar.js';
import {primarySponsorForTeam,renderSponsorBadge} from '../league/sponsors.js';

function renderPlayerPill(player, hasCareer, esc){
  if(!player) return '';
  const ovr = tradePlayerOvr(player.playerUid);
  const nameHtml = hasCareer ? playerProfileLink(player, esc) : `<strong>${esc(player.name)}</strong>`;
  return `<div class="press-player-chip">
    ${positionChip(player.listedPosition, esc)}
    <span class="press-player-name">${nameHtml}</span>
    <span class="press-ovr">OVR ${esc(ovr ?? '—')}</span>
  </div>`;
}

function renderPulseSummary(pulse, esc){
  const items = [
    ['Entusiasmo de la fanaticada', pulse.fans],
    ['Química del dugout', pulse.clubhouse],
    ['Sintonía con la prensa', pulse.media]
  ];
  return `<div class="press-pulse-grid" role="region" aria-label="Pulso mediático del dirigente">
    ${items.map(([title, value]) => {
      const level = value >= 70 ? 'level-high' : value >= 40 ? 'level-mid' : 'level-low';
      return `<div class="press-pulse-card">
        <div class="press-pulse-head">
          <span>${esc(title)}</span>
          <strong class="press-pulse-value">${esc(value)}<small>/100</small></strong>
        </div>
        <div class="press-pulse-track" role="progressbar" aria-label="${esc(title)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${esc(value)}">
          <div class="press-pulse-fill ${level}" style="width:${esc(value)}%"></div>
        </div>
      </div>`;
    }).join('')}
  </div>`;
}

function renderAiRumorCard(rumor, hasCareer, logos, mediaAvatars, esc){
  const heatClass = rumor.heat.code === 'hot' ? 'warn' : rumor.heat.code === 'active' ? 'good' : '';
  return `<article class="card press-rumor-card">
    <div class="row-head">
      ${renderMediaByline(rumor.outletId ?? rumor.outlet, mediaAvatars, esc, { size: 26 })}
      <span class="tag ${heatClass}">${esc(rumor.heat.label)}</span>
    </div>
    <h3 class="press-card-title">${esc(rumor.headline)}</h3>
    <p class="small">${esc(rumor.body)}</p>
    <div class="press-swap-box">
      <div class="press-swap-side">
        <div class="team-identity press-team-line">${teamLogo(logos, rumor.teamUid)}<strong>${esc(rumor.teamName)}</strong> <span class="small">ofrecería</span></div>
        <div class="press-player-list">${rumor.offeredPlayers.map(p => renderPlayerPill(p, hasCareer, esc)).join('')}</div>
      </div>
      <div class="press-swap-arrow" aria-hidden="true">⇄</div>
      <div class="press-swap-side">
        <div class="team-identity press-team-line">${teamLogo(logos, rumor.rivalUid)}<strong>${esc(rumor.rivalName)}</strong> <span class="small">cedería</span></div>
        <div class="press-player-list">${rumor.requestedPlayers.map(p => renderPlayerPill(p, hasCareer, esc)).join('')}</div>
      </div>
    </div>
    <p class="small press-rationale">${esc(rumor.rationale)}</p>
  </article>`;
}

function renderClubRumorCard(item, saving, logos, mediaAvatars, esc){
  return `<article class="card soft press-rumor-card">
    <div class="row-head">
      ${renderMediaByline(item.outletId ?? item.outlet, mediaAvatars, esc, { size: 26 })}
      <span class="tag good">${esc(item.badge)}</span>
    </div>
    <div class="club-person-top">
      <div>
        <h3 class="press-card-title">${esc(item.headline)}</h3>
        <p class="team-identity">${teamLogo(logos, item.rivalUid)}${esc(item.rivalName)} · ${positionChip(item.targetPlayer.listedPosition, esc)} ${playerProfileLink(item.targetPlayer, esc)}</p>
      </div>
      ${ratingBadge(item.targetOvr, esc)}
    </div>
    <p class="small">${esc(item.body)}</p>
    <div class="button-row">
      <button type="button" class="button primary" data-act="press-open-trade" data-id="${esc(item.targetUid)}" ${saving ? 'disabled' : ''}>
        Proponer cambio en Mercado
      </button>
      <button type="button" class="button ghost" data-act="nav" data-id="press-room">Responder rumor en rueda de prensa</button>
    </div>
  </article>`;
}

function renderFrontPage(edition, logos, mediaAvatars, saving, canMutate, esc){
  const { leadStory, aiRumors, recentGames, conferences, hasCareer, windowOpen, awardNotes = [] } = edition;
  const topRumors = aiRumors.slice(0, 2);
  const latestQuote = conferences[0];

  return `<div class="press-front-grid">
    <div class="stack">
      <article class="card hero press-lead-story" aria-labelledby="press-lead-title">
        <div class="row-head">
          <span class="heading-label">${esc(leadStory.kicker)}</span>
          <span class="tag good">${esc(leadStory.badge)}</span>
        </div>
        <h2 id="press-lead-title" class="hero-title">${esc(leadStory.title)}</h2>
        <p>${esc(leadStory.summary)}</p>
        <div class="button-row" style="margin-top:16px">
          <button type="button" class="button primary" data-act="club-section" data-id="rumores">Ver rumores de cambio</button>
          <button type="button" class="button" data-act="nav" data-id="press-room">Ir a Sala de Rueda de Prensa</button>
          ${hasCareer && windowOpen ? `<button type="button" class="button ghost" data-act="press-ai-trade" ${!canMutate || saving ? 'disabled' : ''}>Avanzar negociaciones IA</button>` : ''}
        </div>
      </article>

      ${awardNotes.length ? `<section class="card press-awards-card" aria-labelledby="press-awards-title">
        <div class="row-head">
          <h2 id="press-awards-title" class="section-title">Premios y Distinciones LIDOM</h2>
          <button type="button" class="nav-link" data-act="nav" data-id="stats">Ver Premios e Historial →</button>
        </div>
        <div class="stack">${awardNotes.slice(0, 3).map(n => `<article class="integrity-item">
          <span class="micro">${esc(n.kicker)} · ${esc(n.date)}</span>
          <h3 class="press-card-title">${esc(n.headline)}</h3>
          <p class="small">${esc(n.summary)}</p>
        </article>`).join('')}</div>
      </section>` : ''}

      <section class="card" aria-labelledby="press-radar-title">
        <div class="row-head">
          <h2 id="press-radar-title" class="section-title">Radar caliente de cambios</h2>
          <button type="button" class="nav-link" data-act="club-section" data-id="rumores">Abrir mesa completa →</button>
        </div>
        ${topRumors.length
          ? `<div class="stack">${topRumors.map(r => renderAiRumorCard(r, hasCareer, logos, mediaAvatars, esc)).join('')}</div>`
          : `<p class="small">La ventana de cambios directos de la serie regular se encuentra cerrada en esta fase del campeonato.</p>`}
      </section>
    </div>

    <aside class="stack" aria-label="Boletín rápido de la liga">
      ${latestQuote ? `<section class="card soft">
        ${renderMediaByline(latestQuote.reporterOutletId ?? latestQuote.reporterOutlet, mediaAvatars, esc, { reporterName: latestQuote.reporterName, size: 28 })}
        <h3 class="press-side-title">${esc(latestQuote.headline)}</h3>
        <blockquote class="press-quote">«${esc(latestQuote.quote)}»</blockquote>
        <p class="small">— ${esc(latestQuote.managerName)}</p>
      </section>` : `<section class="card soft">
        <span class="micro">Micrófonos abiertos</span>
        <h3 class="press-side-title">La prensa espera tus declaraciones</h3>
        <p class="small">Las preguntas y respuestas con los cronistas se atienden en la Sala de Rueda de Prensa.</p>
        <button type="button" class="button" data-act="nav" data-id="press-room">Ir a Rueda de prensa</button>
      </section>`}

      <section class="card">
        <h3 class="section-title">Resultados recientes en LIDOM</h3>
        ${recentGames.length ? `<div class="stack">${recentGames.map(g => `<div class="integrity-item">
          <div class="row-head" style="margin-bottom:6px">
            <span class="micro">${esc(g.stage)} · ${esc(g.dateLabel)}</span>
            ${g.involvesUser ? '<span class="pill">Tu club</span>' : ''}
          </div>
          <div class="press-score-line">
            <span class="team-identity">${teamLogo(logos, g.awayUid)}${esc(g.awayName)}</span>
            <strong>${esc(g.awayRuns)}</strong>
          </div>
          <div class="press-score-line">
            <span class="team-identity">${teamLogo(logos, g.homeUid)}${esc(g.homeName)}</span>
            <strong>${esc(g.homeRuns)}</strong>
          </div>
        </div>`).join('')}</div>` : '<p class="small">Todavía no se han disputado partidos en la temporada actual.</p>'}
      </section>
    </aside>
  </div>`;
}

function renderRumorsTab(edition, logos, mediaAvatars, saving, canMutate, esc){
  const { hasCareer, windowOpen, aiRumors, clubRumors, aiTradesCount } = edition;
  return `<div class="stack">
    <section class="card soft">
      <div class="row-head">
        <div>
          <span class="micro">Termómetro de Despachos LIDOM</span>
          <h2 class="section-title" style="margin:4px 0 4px">Mesa de Rumores de Cambio</h2>
          <p class="small" style="margin:0">${windowOpen
            ? `Ventana de serie regular abierta · ${aiTradesCount} ${aiTradesCount === 1 ? 'cambio cerrado' : 'cambios cerrados'} entre equipos IA en esta campaña. Los clubes rivales también cierran traspasos automáticamente conforme avanza el calendario.`
            : hasCareer
              ? 'La fecha límite de cambios de serie regular ya cerró; los equipos compiten con sus plantillas y selecciones de Draft.'
              : 'Vista previa del catálogo. Abre o inicia una carrera para activar negociaciones autónomas de la IA.'}</p>
        </div>
        ${hasCareer && windowOpen ? `<button type="button" class="button primary" data-act="press-ai-trade" ${!canMutate || saving ? 'disabled' : ''}>
          Mover mercado IA ahora
        </button>` : ''}
      </div>
    </section>

    ${clubRumors.length ? `<section class="stack" aria-labelledby="press-own-rumors-title">
      <h2 id="press-own-rumors-title" class="section-title">Rumores vinculados a ${esc(edition.ownTeam.name)}</h2>
      <div class="press-rumors-grid">${clubRumors.map(item => renderClubRumorCard(item, saving, logos, mediaAvatars, esc)).join('')}</div>
    </section>` : ''}

    <section class="stack" aria-labelledby="press-ai-rumors-title">
      <h2 id="press-ai-rumors-title" class="section-title">Conversaciones entre franquicias rivales (IA ↔ IA)</h2>
      ${aiRumors.length
        ? `<div class="press-rumors-grid">${aiRumors.map(r => renderAiRumorCard(r, hasCareer, logos, mediaAvatars, esc)).join('')}</div>`
        : '<div class="card"><p class="empty">No hay rumores activos en esta etapa del torneo.</p></div>'}
    </section>
  </div>`;
}

function renderTransactionsTab(edition, logos, mediaAvatars, esc){
  const { transactions, hasCareer } = edition;
  if(!hasCareer){
    return `<section class="card"><p>Abre o crea una carrera para consultar el cable oficial de intercambios entre franquicias.</p>
      <button type="button" class="button" data-act="nav" data-id="dugout">Ir al Centro de mando</button></section>`;
  }
  return `<section class="card" aria-labelledby="press-wire-title">
    <div class="row-head">
      <h2 id="press-wire-title" class="section-title">Cable Oficial de Transacciones LIDOM</h2>
      <span class="tag">${transactions.length} ${transactions.length === 1 ? 'movimiento' : 'movimientos'}</span>
    </div>
    ${transactions.length ? `<div class="stack">${transactions.map(tx => `<article class="integrity-item press-tx-item">
      <div class="row-head" style="margin-bottom:8px">
        ${renderMediaByline(tx.outletId ?? 'listin_diario', mediaAvatars, esc, { reporterName: `Temporada ${tx.seasonLabel} · Operación #${tx.index}`, size: 26 })}
        <span class="tag ${tx.isUserTrade ? 'good' : 'warn'}">${esc(tx.kindLabel)}</span>
      </div>
      <p style="margin:0 0 10px"><strong>${esc(tx.headline)}</strong></p>
      <div class="press-swap-box">
        <div class="press-swap-side">
          <div class="team-identity press-team-line">${teamLogo(logos, tx.teamUid)}<strong>${esc(tx.teamName)}</strong> <span class="small">recibió a</span></div>
          <div class="press-player-list">${tx.requestedPlayers.map(p => renderPlayerPill(p, true, esc)).join('')}</div>
        </div>
        <div class="press-swap-arrow" aria-hidden="true">⇄</div>
        <div class="press-swap-side">
          <div class="team-identity press-team-line">${teamLogo(logos, tx.rivalUid)}<strong>${esc(tx.rivalName)}</strong> <span class="small">recibió a</span></div>
          <div class="press-player-list">${tx.offeredPlayers.map(p => renderPlayerPill(p, true, esc)).join('')}</div>
        </div>
      </div>
    </article>`).join('')}</div>` : `<div class="empty">Aún no se han registrado traspasos en esta carrera. Revisa la pestaña de Rumores de cambio o avanza en el calendario para ver movimientos de la IA.</div>`}
  </section>`;
}

export function renderPressScreen({ career, catalog, reviewByUid, section = 'portada', saving = false, canMutate = false, logos, mediaAvatars = {}, sponsorLogos = {} }, esc){
  const edition = buildPressEdition(career, catalog, reviewByUid);
  const active = ['portada', 'rumores', 'transacciones'].includes(section) ? section : 'portada';
  const clubSponsor = edition.ownTeam ? primarySponsorForTeam(edition.ownTeam) : null;
  return `<div class="stack">
    <section class="card club-hero press-masthead" aria-label="Cabecera del Sitio de Prensa">
      <div class="row-head">
        <div>
          <span class="micro">Cobertura Invernal · Diario &amp; Radio Pasillo LIDOM</span>
          <h2 class="section-title">Central de Prensa Quisqueya</h2>
        </div>
        <div class="button-row" style="margin-top:0">
          ${clubSponsor ? `<div class="press-sponsor-pill"><span class="micro">Patrocinador del club</span>${renderSponsorBadge(clubSponsor, sponsorLogos, esc, { compact: true })}</div>` : ''}
          <button type="button" class="button" data-act="nav" data-id="press-room">Sala de rueda de prensa</button>
          ${career ? `<button type="button" class="button ghost" data-act="nav" data-id="market">Ir al Mercado</button>` : ''}
        </div>
      </div>
      ${career ? `<div class="club-metrics">
        <div class="club-metric"><span>Ventana de cambios</span><strong>${edition.windowOpen ? 'Abierta' : 'Cerrada'}</strong><small>${esc(edition.phaseLabel)} · ${esc(edition.seasonLabel)}</small></div>
        <div class="club-metric"><span>Rumores activos</span><strong>${edition.aiRumors.length + edition.clubRumors.length}</strong><small>${edition.aiRumors.length} entre rivales IA · ${edition.clubRumors.length} de tu club</small></div>
        <div class="club-metric"><span>Cambios en la liga</span><strong>${edition.totalTradesCount}</strong><small>${edition.aiTradesCount} cerrados IA ↔ IA esta campaña</small></div>
      </div>` : `<p class="small" style="margin-top:10px">Edición informativa de pretemporada. Inicia o carga tu carrera para desbloquear rumores dinámicos y traspasos autónomos entre equipos IA.</p>`}
    </section>

    ${sectionNav('Secciones del sitio de prensa', [
      ['portada', 'Portada y noticias'],
      ['rumores', `Rumores de cambio (${edition.aiRumors.length + edition.clubRumors.length})`],
      ['transacciones', `Transacciones (${edition.totalTradesCount})`]
    ], active)}

    ${sectionPanel('portada', active, renderFrontPage(edition, logos, mediaAvatars, saving, canMutate, esc))}
    ${sectionPanel('rumores', active, renderRumorsTab(edition, logos, mediaAvatars, saving, canMutate, esc))}
    ${sectionPanel('transacciones', active, renderTransactionsTab(edition, logos, mediaAvatars, esc))}
  </div>`;
}

export function renderPressRoomScreen({ career, reviewByUid, topic = 'jornada', saving = false, canMutate = false, logos, mediaAvatars = {}, sponsorLogos = {} }, esc){
  if(!career){
    return `<section class="card club-hero">
      <span class="micro">Sala de Medios · LIDOM</span>
      <h2 class="section-title">Sala de Rueda de Prensa</h2>
      <p class="small" style="margin:10px 0 16px">Abre o crea una carrera para sentarte frente a los micrófonos como dirigente, responder sobre rumores de cambio y moldear el ambiente de tu clubhouse y fanaticada.</p>
      <div class="button-row">
        <button type="button" class="button primary" data-act="nav" data-id="dugout">Crear o abrir carrera</button>
        <button type="button" class="button ghost" data-act="nav" data-id="press">Volver al Sitio de prensa</button>
      </div>
    </section>`;
  }

  const activeTopic = Object.hasOwn(PRESS_TOPICS, topic) ? topic : 'jornada';
  const ownTeam = career.teams[career.manager.currentTeamUid];
  const { pulse, conferences } = readPressState(career);
  const questions = buildPressConferenceQuestions(career, activeTopic, reviewByUid);
  const archive = [...conferences].reverse();

  return `<div class="stack">
    <section class="card club-hero press-podium-hero" aria-labelledby="press-room-heading">
      <div class="row-head">
        <div>
          <span class="micro">Comparecencia Oficial ante los Medios · ${esc(career.universe.seasonLabel)}</span>
          <h2 id="press-room-heading" class="section-title team-identity">${teamLogo(logos, ownTeam.teamUid)}Sala de Rueda de Prensa · ${esc(ownTeam.name)}</h2>
          <p class="small" style="margin:6px 0 0">Dirigente al micrófono: <strong>${esc(career.manager.name)}</strong></p>
        </div>
        <div class="button-row" style="margin-top:0">
          ${primarySponsorForTeam(ownTeam) ? renderSponsorBadge(primarySponsorForTeam(ownTeam), sponsorLogos, esc, { compact: true }) : ''}
          <button type="button" class="button ghost" data-act="nav" data-id="press">Ver portada del Sitio de prensa</button>
        </div>
      </div>
      ${renderPulseSummary(pulse, esc)}
    </section>

    <section class="card" aria-labelledby="press-session-title">
      <div class="row-head">
        <div>
          <h2 id="press-session-title" class="section-title" style="margin-bottom:4px">Turno de preguntas de la prensa deportiva</h2>
          <p class="small" style="margin:0">Elige el enfoque de la convocatoria y selecciona tu respuesta ante cada periodista.</p>
        </div>
        <div class="button-row" role="group" aria-label="Tema de la rueda de prensa">
          ${Object.entries(PRESS_TOPICS).map(([id, label]) => `<button type="button" class="button ${id === activeTopic ? '' : 'ghost'}"
            data-act="press-topic" data-id="${esc(id)}" aria-pressed="${id === activeTopic}">${esc(label)}</button>`).join('')}
        </div>
      </div>

      <form id="press-conference-form" class="stack" style="margin-top:14px">
        <input type="hidden" name="topic" value="${esc(activeTopic)}">
        ${questions.map((q, qIdx) => `<fieldset class="card soft press-question-box" ${saving ? 'disabled' : ''}>
          <legend class="micro">Pregunta ${qIdx + 1} · ${esc(q.category)} · ${esc(q.reporter.name)} (${esc(q.reporter.outlet)})</legend>
          <div class="press-reporter-head">
            ${renderMediaAvatar(q.reporter.outletId ?? q.reporter.outlet, mediaAvatars, esc, { size: 36, variant: 'circle' })}
            <div><strong>${esc(q.reporter.name)}</strong><div class="small">${esc(q.reporter.outlet)}</div></div>
          </div>
          <p class="press-question-text">«${esc(q.question)}»</p>
          <div class="press-options-grid">
            ${q.options.map((opt, optIdx) => `<label class="press-option-card">
              <input type="radio" name="${esc(q.id)}" value="${esc(opt.id)}" ${optIdx === 0 ? 'checked' : ''}>
              <span class="press-option-body">
                <span class="press-option-head">
                  <strong>${esc(opt.label)}</strong>
                  <span class="pill">${esc(opt.tone)}</span>
                </span>
                <span class="small press-option-quote">«${esc(opt.quote)}»</span>
              </span>
            </label>`).join('')}
          </div>
        </fieldset>`).join('')}

        <div class="button-row">
          <button type="submit" class="button primary" ${!canMutate || saving ? 'disabled' : ''}>
            Finalizar rueda de prensa y publicar declaraciones
          </button>
          ${!canMutate ? '<span class="small">Almacenamiento en modo lectura; se requiere carrera guardable.</span>' : ''}
        </div>
      </form>
    </section>

    <section class="card" aria-labelledby="press-archive-title">
      <div class="row-head">
        <h2 id="press-archive-title" class="section-title" style="margin-bottom:0">Historial de Ruedas de Prensa</h2>
        <span class="tag">${archive.length} ${archive.length === 1 ? 'comparecencia' : 'comparecencias'}</span>
      </div>
      ${archive.length ? `<div class="stack" style="margin-top:14px">${archive.map(item => {
        const fmt = n => (n > 0 ? `+${n}` : `${n}`);
        return `<article class="integrity-item">
          <div class="row-head" style="margin-bottom:6px">
            ${renderMediaByline(item.reporterOutletId ?? item.reporterOutlet, mediaAvatars, esc, { reporterName: `${item.seasonLabel} · ${item.topicLabel}`, size: 24 })}
            <span class="small">Fanaticada ${fmt(item.delta.fans)} · Dugout ${fmt(item.delta.clubhouse)} · Prensa ${fmt(item.delta.media)}</span>
          </div>
          <h3 class="press-card-title">${esc(item.headline)}</h3>
          <blockquote class="press-quote">«${esc(item.quote)}»</blockquote>
        </article>`;
      }).join('')}</div>` : '<p class="empty">Todavía no has ofrecido declaraciones en esta carrera.</p>'}
    </section>
  </div>`;
}
