import {LIDOM_X_PROFILES} from '../league/media-ecosystem.js';
import {filterSocialPosts} from '../league/social-feed.js';
import {renderMediaAvatar} from './media-avatar.js';
import {lidomLogo} from './team-logos.js';

function verifiedBadge(kind, esc){
  const color = kind === 'gold' ? '#fbbf24' : '#38bdf8';
  const title = kind === 'gold' ? 'Cuenta oficial verificada' : 'Periodista / analista verificado';
  return `<span class="x-verified" title="${esc(title)}" aria-label="${esc(title)}">
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="${color}"/>
      <path d="M8.5 12.3l2.3 2.3 4.8-5.1" fill="none" stroke="#0b1322" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  </span>`;
}

export function renderSocialFeedScreen({ career, filter = 'all', logos = {}, mediaAvatars = {}, saving = false }, esc){
  const activeFilter = ['all', 'own', 'trends'].includes(filter) ? filter : 'all';
  if(!career){
    return `<section class="card club-hero x-hero">
      <div class="row-head">
        <div class="team-identity">${lidomLogo(logos, { size: 'lg' })}<div>
          <span class="micro">Pulso en Tiempo Real · X / Twitter</span>
          <h2 class="section-title" style="margin:2px 0 0">LIDOM en X</h2>
        </div></div>
      </div>
      <p class="small" style="margin:12px 0 16px">Abre o crea una carrera para seguir las reacciones de Enrique Rojas, Tenchy Rodríguez, Antonio Puesán, WinterBall Data y las cuentas oficiales de los seis clubes tras cada jornada y movimiento de mercado.</p>
      <button type="button" class="button primary" data-act="nav" data-id="saves">Ir a Mis carreras</button>
    </section>`;
  }

  const ownTeam = career.teams[career.manager.currentTeamUid];
  const posts = filterSocialPosts(career, activeFilter);
  const filters = [
    ['all', 'Todos'],
    ['own', `Tu Equipo (${ownTeam?.short ?? 'Club'})`],
    ['trends', 'Tendencias de la Liga']
  ];

  const trendTopics = [
    ['#LIDOM', 'Serie Regular en vivo'],
    ['#PelotaInvernal', `${posts.length} publicaciones recientes`],
    [`#${ownTeam?.short ?? 'Club'}`, ownTeam?.name ?? 'Actualidad del club'],
    ['#MercadoLIDOM', 'Rumores, cambios e importados'],
    ['#WinterBallData', 'Analítica y métricas de la liga']
  ];

  return `<div class="stack">
    <section class="card club-hero x-hero" aria-label="Cabecera LIDOM en X">
      <div class="row-head">
        <div class="team-identity">${lidomLogo(logos, { size: 'lg' })}<div>
          <span class="micro">Red Social Deportiva · ${esc(career.universe.seasonLabel)}</span>
          <h2 class="section-title" style="margin:2px 0 0">LIDOM en X</h2>
        </div></div>
        <div class="x-filter-tabs" role="tablist" aria-label="Filtros de LIDOM en X">
          ${filters.map(([id, label]) => `<button type="button" role="tab" class="button ${activeFilter === id ? 'primary' : 'ghost'}"
            data-act="social-filter" data-id="${id}" aria-selected="${activeFilter === id}">${esc(label)}</button>`).join('')}
        </div>
      </div>
    </section>

    <div class="x-layout">
      <div class="x-feed-column" aria-label="Publicaciones recientes">
        ${posts.length ? posts.map(post => `<article class="card x-post-card">
          <div class="x-post-avatar">${renderMediaAvatar(post.profile, mediaAvatars, esc, { size: 44, variant: 'circle', teamLogos: logos })}</div>
          <div class="x-post-body">
            <header class="x-post-header">
              <strong>${esc(post.profile.name)}</strong>
              ${verifiedBadge(post.profile.badge, esc)}
              <span class="x-handle">${esc(post.profile.handle)}</span>
              <span class="x-dot" aria-hidden="true">·</span>
              <span class="x-time">${esc(post.roundLabel)}</span>
            </header>
            <p class="x-post-text">${esc(post.text)}</p>
            <footer class="x-post-actions">
              <span class="x-metric" title="Respuestas">💬 ${post.replies}</span>
              <span class="x-metric" title="Reposts">🔁 ${post.reposts}</span>
              <button type="button" class="x-like-btn ${post.liked ? 'is-liked' : ''}" data-act="social-like" data-id="${esc(post.id)}" ${saving ? 'disabled' : ''}>
                ${post.liked ? '♥' : '♡'} ${post.displayLikes}
              </button>
            </footer>
          </div>
        </article>`).join('')
          : `<div class="card"><p class="empty">Todavía no hay publicaciones en este filtro. Avanza una jornada o realiza un movimiento en el mercado.</p></div>`}
      </div>

      <aside class="stack x-sidebar" aria-label="Tendencias y cuentas de la liga">
        <section class="card soft">
          <h3 class="section-title">Tendencias en Dominicana</h3>
          <ul class="x-trends-list">
            ${trendTopics.map(([tag, sub]) => `<li><strong>${esc(tag)}</strong><span>${esc(sub)}</span></li>`).join('')}
          </ul>
        </section>
        <section class="card soft">
          <h3 class="section-title">Cuentas seguidas (${LIDOM_X_PROFILES.length})</h3>
          <div class="x-directory-list">
            ${LIDOM_X_PROFILES.map(p => `<div class="x-directory-item">
              ${renderMediaAvatar(p, mediaAvatars, esc, { size: 32, variant: 'circle', teamLogos: logos })}
              <div><strong>${esc(p.name)} ${verifiedBadge(p.badge, esc)}</strong><div class="small">${esc(p.handle)}</div></div>
            </div>`).join('')}
          </div>
        </section>
      </aside>
    </div>
  </div>`;
}
