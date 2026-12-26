import { availableNativeFreeAgents } from '../league/free-agency.js';
import { availableInternationalImports } from '../league/international-imports.js';
import { careerStandings } from '../league/career-games.js';
import { resolveCurrentCareerDate } from '../league/fm-calendar.js';
import { primarySponsorForTeam } from '../league/sponsors.js';
import { teamOwnedDraftPicks } from '../league/draft-picks.js';
import { isImportPlayer } from '../league/rosters.js';
import { currentExpressDraftTurn, eligibleExpressPoolForCurrentTurn } from '../online/express-draft.js';
import { ONLINE_PACE_MODES } from '../online/live-match-sync.js';
import { LIDOM_TEAM_UIDS } from '../online/lobby-service.js';
import { HUMAN_PRESS_TONES } from '../online/online-chat-press.js';
import { renderCareerLive } from './career-live-screen.js';
import { teamLogo } from './team-logos.js';

const TEAM_LABELS = Object.freeze({
  team_licey: 'Tigres del Licey',
  team_aguilas: 'Águilas Cibaeñas',
  team_escogido: 'Leones del Escogido',
  team_estrellas: 'Estrellas Orientales',
  team_gigantes: 'Gigantes del Cibao',
  team_toros: 'Toros del Este'
});

function renderChatPanel(chatLog = [], channel = 'lobby', esc) {
  const filtered = (chatLog ?? []).filter(m => m.channel === channel).slice(-30);
  return `<aside class="card online-chat-card" aria-label="Chat en vivo">
    <div class="online-card-head">
      <h3>💬 Chat en vivo (${channel === 'match' ? 'Partido' : 'Sala'})</h3>
      <span class="tag">${filtered.length} msj</span>
    </div>
    <div class="online-chat-messages">
      ${filtered.length
        ? filtered.map(m => `<div class="online-chat-msg">
            <strong>${esc(m.senderName)}:</strong> <span>${esc(m.text)}</span>
          </div>`).join('')
        : '<p class="small subtext">Aún no hay mensajes. ¡Saluda a los demás dirigentes!</p>'}
    </div>
    <form id="online-chat-form" class="online-chat-form">
      <input type="hidden" name="channel" value="${esc(channel)}">
      <input class="control" name="text" maxlength="240" placeholder="Escribe un mensaje a la sala..." required>
      <button type="submit" class="button primary small-btn">Enviar</button>
    </form>
  </aside>`;
}

function renderAuthScreen(uiState, supabaseCfg, esc) {
  const authTab = uiState.authTab === 'signup' ? 'signup' : 'login';
  return `<section class="online-shell">
    <div class="card online-hero-card">
      <div>
        <span class="tag ${supabaseCfg.configured ? 'good' : 'warn'}">
          ${supabaseCfg.configured ? '☁️ Nube Supabase Activa' : '🖥️ Modo Local Multi-Pestaña (Listo para vincular Supabase)'}
        </span>
        <h2>Modo Online · LIDOM Multijugador</h2>
        <p class="subtext">Inicia sesión con tu cuenta para disputar <strong>Duelos 1v1</strong> (Plantillas Oficiales o Draft Express) y <strong>Carreras Online estilo Football Manager</strong> de 2 a 6 equipos.</p>
      </div>
      <button type="button" class="button ghost small-btn" data-act="online-config-toggle">
        ${uiState.showConfig ? 'Ocultar ajustes de nube' : '⚙️ Configurar Supabase'}
      </button>
    </div>

    ${uiState.showConfig ? `<div class="card online-config-card">
      <h3>Conexión a Proyecto Supabase</h3>
      <p class="small subtext">Pega la URL y la Anon Key pública de tu proyecto gratuito de Supabase (y ejecuta <code>tools/supabase-schema-b19.sql</code> en el SQL Editor).</p>
      <form id="online-config-form" class="form-line">
        <label class="field"><span>Project URL</span><input class="control" name="url" placeholder="https://tu-proyecto.supabase.co" value="${esc(supabaseCfg.url)}"></label>
        <label class="field"><span>Anon Public Key</span><input class="control" name="anonKey" placeholder="eyJhbGciOiJIUzI1NiIs..." value="${esc(supabaseCfg.anonKey)}"></label>
        <div class="button-row" style="align-items:flex-end">
          <button type="submit" class="button primary">Guardar conexión</button>
        </div>
      </form>
    </div>` : ''}

    <div class="card online-auth-card">
      <div class="button-row" style="margin-bottom:14px">
        <button type="button" class="button ${authTab === 'login' ? 'primary' : 'ghost'}" data-act="online-auth-tab" data-id="login">Iniciar sesión</button>
        <button type="button" class="button ${authTab === 'signup' ? 'primary' : 'ghost'}" data-act="online-auth-tab" data-id="signup">Crear cuenta</button>
      </div>

      ${authTab === 'login' ? `<form id="online-login-form" class="online-form-stack">
        <label class="field"><span>Correo electrónico</span><input class="control" type="email" name="email" required placeholder="manager@lidom.do"></label>
        <label class="field"><span>Contraseña</span><input class="control" type="password" name="password" minlength="6" required placeholder="••••••••"></label>
        <div class="button-row">
          <button type="submit" class="button primary">Entrar al Lobby Online</button>
          <button type="button" class="button ghost" data-act="online-google-login">Continuar con Google</button>
        </div>
      </form>` : `<form id="online-signup-form" class="online-form-stack">
        <label class="field"><span>Nombre de Mánager (visible en la liga)</span><input class="control" name="displayName" maxlength="40" required placeholder="Ej. Dirigente Cibaeño"></label>
        <label class="field"><span>Correo electrónico</span><input class="control" type="email" name="email" required placeholder="manager@lidom.do"></label>
        <label class="field"><span>Contraseña (mínimo 6 caracteres)</span><input class="control" type="password" name="password" minlength="6" required placeholder="••••••••"></label>
        <div class="button-row">
          <button type="submit" class="button primary">Registrar cuenta y entrar</button>
          <button type="button" class="button ghost" data-act="online-google-login">Registrarse con Google</button>
        </div>
      </form>`}
    </div>
  </section>`;
}

function renderLobbyBrowser(identity, uiState, supabaseCfg, logos, esc) {
  const profile = identity.profile;
  const publicRooms = uiState.publicRooms ?? [];
  const myCareers = uiState.myCareerRooms ?? [];

  return `<section class="online-shell">
    <div class="card online-profile-bar">
      <div class="online-profile-info">
        <strong>👤 ${esc(profile.display_name)}</strong>
        <span class="subtext small">${esc(profile.email)}</span>
        <span class="tag good">Duelos: ${profile.duels_won ?? 0}G - ${profile.duels_lost ?? 0}P</span>
        <span class="tag">🏆 Títulos Online: ${profile.championships ?? 0}</span>
      </div>
      <div class="button-row">
        <button type="button" class="button primary small-btn" data-act="online-quick-match">⚡ Buscar Rival Rápido 1v1</button>
        <button type="button" class="button ghost small-btn" data-act="online-refresh-rooms">↻ Actualizar salas</button>
        <button type="button" class="button ghost small-btn" data-act="online-config-toggle">⚙️ Nube</button>
        <button type="button" class="button ghost small-btn" data-act="online-logout">Cerrar sesión</button>
      </div>
    </div>

    ${uiState.showConfig ? `<div class="card online-config-card">
      <form id="online-config-form" class="form-line">
        <label class="field"><span>Supabase URL</span><input class="control" name="url" value="${esc(supabaseCfg.url)}" placeholder="https://xyz.supabase.co"></label>
        <label class="field"><span>Supabase Anon Key</span><input class="control" name="anonKey" value="${esc(supabaseCfg.anonKey)}" placeholder="eyJhbGci..."></label>
        <button type="submit" class="button primary">Guardar</button>
      </form>
    </div>` : ''}

    <div class="online-grid-2">
      <div class="card">
        <h3>➕ Crear Sala o Liga Online</h3>
        <form id="online-create-room-form" class="online-form-stack">
          <label class="field"><span>Nombre de la sala / liga</span><input class="control" name="name" maxlength="50" placeholder="Ej. Serie del Cibao / Liga Nocturna"></label>
          <div class="form-line">
            <label class="field"><span>Modo de juego</span>
              <select class="control" name="mode">
                <option value="career">Carrera Online estilo FM (2 a 6 equipos)</option>
                <option value="duel">Duelo Rápido 1v1 / Serie Corta</option>
              </select>
            </label>
            <label class="field"><span>Tu Franquicia LIDOM</span>
              <select class="control" name="teamUid">
                ${LIDOM_TEAM_UIDS.map(id => `<option value="${id}">${esc(TEAM_LABELS[id])}</option>`).join('')}
              </select>
            </label>
          </div>
          <div class="form-line">
            <label class="field"><span>Plantillas (en Duelo 1v1)</span>
              <select class="control" name="rosterMode">
                <option value="official">Plantillas Oficiales LIDOM</option>
                <option value="express_draft">Draft Express (Snake 16 rondas)</option>
              </select>
            </label>
            <label class="field"><span>Formato de Serie (en 1v1)</span>
              <select class="control" name="seriesLength">
                <option value="1">Partido único (1 juego)</option>
                <option value="3">Serie al mejor de 3</option>
                <option value="5">Serie al mejor de 5</option>
                <option value="7">Serie Final al mejor de 7</option>
              </select>
            </label>
          </div>
          <div class="form-line">
            <label class="field"><span>Reloj Forzar Continuar (Carrera)</span>
              <select class="control" name="continueTimerSec">
                <option value="60" selected>60 s al llegar al 50% listos</option>
                <option value="30">30 s (rápido)</option>
                <option value="120">120 s (pausado)</option>
                <option value="0">Sin límite automático</option>
              </select>
            </label>
            <label class="field"><span>Visibilidad</span>
              <select class="control" name="isPublic">
                <option value="false">Privada (solo con código)</option>
                <option value="true">Pública (visible en buscador)</option>
              </select>
            </label>
          </div>
          <label class="online-check-row">
            <input type="checkbox" name="commissionerVeto" value="1">
            <span>Activar revisión / veto del Comisionado en Trades entre humanos</span>
          </label>
          <button type="submit" class="button primary">Crear Sala Online</button>
        </form>
      </div>

      <div class="online-stack">
        <div class="card">
          <h3>🔑 Entrar con Código de Invitación</h3>
          <form id="online-join-code-form" class="online-form-stack">
            <div class="form-line">
              <label class="field"><span>Código de 6 caracteres</span>
                <input class="control online-code-input" name="roomCode" maxlength="6" placeholder="QD849K" required>
              </label>
              <label class="field"><span>Franquicia preferida</span>
                <select class="control" name="teamUid">
                  ${LIDOM_TEAM_UIDS.map(id => `<option value="${id}">${esc(TEAM_LABELS[id])}</option>`).join('')}
                </select>
              </label>
            </div>
            <label class="online-check-row">
              <input type="checkbox" name="asSpectator" value="1">
              <span>Entrar únicamente en Modo Espectador</span>
            </label>
            <button type="submit" class="button primary">Unirse a la Sala</button>
          </form>
        </div>

        <div class="card">
          <h3>📂 Mis Carreras Online Guardadas (${myCareers.length})</h3>
          ${myCareers.length
            ? `<div class="online-room-list">
                ${myCareers.map(r => `<div class="online-room-item">
                  <div>
                    <strong>${esc(r.name)}</strong>
                    <span class="small subtext">Código <code>${esc(r.room_code)}</code> · ${(r.players ?? []).filter(p => p.role !== 'spectator').length}/6 managers</span>
                  </div>
                  <div class="button-row">
                    <button type="button" class="button primary small-btn" data-act="online-join-public" data-id="${esc(r.room_code)}">Reanudar</button>
                    <button type="button" class="button ghost small-btn" data-act="online-delete-room" data-id="${esc(r.room_code)}">${r.host_user_id === profile.user_id ? '🗑️ Eliminar' : 'Abandonar'}</button>
                  </div>
                </div>`).join('')}
              </div>`
            : '<p class="small subtext">Tus ligas online creadas o unidas aparecerán aquí para continuar cualquier día.</p>'}
        </div>
      </div>
    </div>

    <div class="card">
      <h3>🌐 Salas Públicas Abiertas (${publicRooms.length})</h3>
      ${publicRooms.length
        ? `<div class="online-room-list">
            ${publicRooms.map(r => {
              const mgrCount = (r.players ?? []).filter(p => p.role !== 'spectator').length;
              const maxMgr = r.mode === 'career' ? 6 : 2;
              return `<div class="online-room-item">
                <div>
                  <strong>${esc(r.name)}</strong>
                  <span class="tag">${r.mode === 'career' ? 'Carrera FM' : (r.roster_mode === 'express_draft' ? '1v1 Draft Express' : '1v1 Oficial')}</span>
                  <span class="small subtext">Código <code>${esc(r.room_code)}</code> · ${mgrCount}/${maxMgr} managers · Estado: ${esc(r.status)}</span>
                </div>
                <div class="button-row">
                  ${mgrCount < maxMgr && r.status === 'waiting'
                    ? `<button type="button" class="button primary small-btn" data-act="online-join-public" data-id="${esc(r.room_code)}">Unirse</button>`
                    : ''}
                  <button type="button" class="button ghost small-btn" data-act="online-spectate-public" data-id="${esc(r.room_code)}">👁️ Espectar</button>
                  ${r.host_user_id === profile.user_id
                    ? `<button type="button" class="button ghost small-btn" data-act="online-delete-room" data-id="${esc(r.room_code)}">🗑️ Eliminar</button>`
                    : ''}
                </div>
              </div>`;
            }).join('')}
          </div>`
        : '<p class="small subtext">No hay salas públicas en espera ahora mismo. ¡Crea una o usa Buscar Rival Rápido!</p>'}
    </div>
  </section>`;
}

function renderWaitingRoom(session, identity, logos, esc) {
  const room = session.room;
  const players = room.players ?? [];
  const managers = players.filter(p => p.role !== 'spectator');
  const spectators = players.filter(p => p.role === 'spectator');
  const me = players.find(p => p.userId === identity.user.id);
  const takenTeams = new Set(managers.filter(p => p.userId !== identity.user.id).map(p => p.teamUid));

  return `<section class="online-shell">
    <div class="card online-room-banner">
      <div>
        <span class="tag good">${room.mode === 'career' ? '🏆 Carrera Online FM (2–6 equipos)' : `⚾ Duelo 1v1 (${room.roster_mode === 'express_draft' ? 'Draft Express' : 'Oficial LIDOM'} · Serie de ${room.series_length})`}</span>
        <h2>${esc(room.name)}</h2>
        <p class="subtext">Comparte este código con tus amigos: <strong class="online-room-code-badge">${esc(room.room_code)}</strong></p>
      </div>
      <div class="button-row">
        ${me && me.role !== 'spectator'
          ? `<button type="button" class="button ${me.ready ? 'ghost' : 'primary'}" data-act="online-slot-ready">${me.ready ? '✓ Estoy Listo (Cancelar)' : 'Marcar Listo'}</button>`
          : ''}
        ${session.isHost
          ? `<button type="button" class="button primary" data-act="online-start-room" ${room.mode === 'duel' && managers.length < 2 ? 'disabled title="Esperando al 2do mánager"' : ''}>▶ Iniciar ${room.mode === 'career' ? 'Carrera Online' : 'Duelo 1v1'}</button>`
          : ''}
        <button type="button" class="button ghost" data-act="online-leave-room">Salir de la sala</button>
      </div>
    </div>

    <div class="online-grid-2">
      <div class="card">
        <h3>Managers en la Sala (${managers.length}/${room.mode === 'career' ? 6 : 2})</h3>
        <div class="online-room-list">
          ${managers.map(m => `<div class="online-room-item">
            <div style="display:flex;align-items:center;gap:10px">
              ${teamLogo(logos, m.teamUid)}
              <div>
                <strong>${esc(m.displayName)} ${m.role === 'host' ? '<span class="tag">Comisionado</span>' : ''}</strong>
                <div class="small subtext">${esc(TEAM_LABELS[m.teamUid] ?? m.teamUid)}</div>
              </div>
            </div>
            <span class="tag ${m.ready ? 'good' : 'warn'}">${m.ready ? 'Listo' : 'Preparando'}</span>
          </div>`).join('')}
        </div>

        ${me && me.role !== 'spectator' ? `<div style="margin-top:14px">
          <p class="small subtext">Cambiar mi franquicia disponible:</p>
          <div class="button-row" style="flex-wrap:wrap;gap:6px">
            ${LIDOM_TEAM_UIDS.map(tUid => `<button type="button" class="button small-btn ${me.teamUid === tUid ? 'primary' : 'ghost'}"
              data-act="online-slot-team" data-id="${tUid}" ${takenTeams.has(tUid) ? 'disabled' : ''}>
              ${esc(TEAM_LABELS[tUid].split(' ').at(-1))}
            </button>`).join('')}
          </div>
        </div>` : ''}

        ${spectators.length ? `<p class="small subtext" style="margin-top:12px">👁️ Espectadores conectados: ${spectators.map(s => esc(s.displayName)).join(', ')}</p>` : ''}
      </div>

      ${renderChatPanel(session.chatLog, 'lobby', esc)}
    </div>
  </section>`;
}

function renderExpressDraftView(session, identity, esc) {
  const draft = session.expressDraft;
  const turn = currentExpressDraftTurn(draft);
  const isMyTurn = turn?.userId === identity.user.id;
  const eligible = eligibleExpressPoolForCurrentTurn(draft).slice(0, 45);
  const mySideKey = draft.sides.home.userId === identity.user.id ? 'home' : draft.sides.away.userId === identity.user.id ? 'away' : 'home';
  const mySide = draft.sides[mySideKey];

  return `<section class="online-shell">
    <div class="card online-room-banner">
      <div>
        <span class="tag good">⚡ Draft Express Snake · Ronda ${turn?.round ?? 16}/${16} · Pick #${turn?.pickNumber ?? 32}/32</span>
        <h2>${isMyTurn ? '🟢 ¡Es tu turno de elegir estrella!' : '⏳ Esperando selección del rival...'}</h2>
        <p class="subtext">Cada mánager arma 9 bateadores titulares + 1 Abridor (SP) + 4 Relevistas (RP) + 2 Banca.</p>
      </div>
      <div class="button-row">
        ${isMyTurn ? `<button type="button" class="button primary" data-act="online-draft-auto">⚡ Autoseleccionar mejor disponible</button>` : ''}
        <button type="button" class="button ghost" data-act="online-leave-room">Salir</button>
      </div>
    </div>

    <div class="online-grid-2">
      <div class="card">
        <h3>Estrellas LIDOM Elegibles (Top OVR)</h3>
        <div class="online-draft-pool">
          ${eligible.map(p => `<div class="online-room-item">
            <div>
              <strong>${esc(p.name)}</strong>
              <span class="tag">${esc(p.listedPosition === 'P' ? (p.pitcherRole || 'P') : p.listedPosition)}</span>
              <span class="tag good">OVR ${p.ovr}</span>
            </div>
            <button type="button" class="button primary small-btn" data-act="online-draft-pick" data-id="${esc(p.playerUid)}" ${!isMyTurn ? 'disabled' : ''}>Elegir</button>
          </div>`).join('')}
        </div>
      </div>

      <div class="online-stack">
        <div class="card">
          <h3>Mi Escuadra Express (${mySide.picks.length}/16)</h3>
          <div class="online-draft-roster">
            ${mySide.picks.length
              ? mySide.picks.map(pk => `<span class="tag">${esc(pk.role)}: ${esc(pk.name)} (${pk.ovr})</span>`).join(' ')
              : '<p class="small subtext">Aún no has hecho selecciones.</p>'}
          </div>
        </div>
        ${renderChatPanel(session.chatLog, 'lobby', esc)}
      </div>
    </div>
  </section>`;
}

function renderPaceAgreementView(session, identity, logos, esc) {
  const neg = session.paceNeg;
  const managers = (session.room.players ?? []).filter(p => p.role !== 'spectator');
  const homeUid = neg.homeUserId ?? managers[0]?.userId;
  const awayUid = neg.awayUserId ?? managers[1]?.userId;
  const mySide = homeUid === identity.user.id ? 'home' : awayUid === identity.user.id ? 'away' : null;
  const myVote = mySide ? neg.votes[mySide] : null;
  const myReady = mySide ? neg.ready[mySide] : false;
  const mySetup = mySide ? neg.lineupSetup?.[mySide] : null;
  const myTeamName = mySetup?.teamUid ? (TEAM_LABELS[mySetup.teamUid] ?? mySetup.teamUid) : '';

  return `<section class="online-shell">
    <div class="card online-room-banner">
      <div>
        <span class="tag warn">🤝 Acuerdo Equitativo y Lineup Pre-Partido</span>
        <h2>Elijan el ritmo, abridor y orden al bate</h2>
        <p class="subtext">Cada dirigente organiza su abridor y lineup (1–9). Ambos rivales deben coincidir en el ritmo y confirmar.</p>
      </div>
      <button type="button" class="button ghost" data-act="online-leave-room">Salir</button>
    </div>

    ${mySide && mySetup ? `<div class="card">
      <div class="online-room-banner" style="margin-bottom:10px">
        <div style="display:flex;align-items:center;gap:10px">
          ${teamLogo(logos, mySetup.teamUid, { size: 'sm' })}
          <div>
            <strong>Tu Club (${mySide === 'home' ? 'Local' : 'Visitante'}): ${esc(myTeamName)}</strong>
            <div class="small subtext">Selecciona tu lanzador abridor y ordena tu alineación antes de saltar al terreno.</div>
          </div>
        </div>
      </div>
      <div class="online-grid-2">
        <div>
          <label class="field"><span>⚾ Lanzador Abridor</span>
            <select class="control" id="online-pregame-sp" data-online-pregame-sp="1">
              ${(mySetup.pitchers ?? []).map(p => `<option value="${esc(p.playerUid)}" ${p.playerUid === mySetup.spUid ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
            </select>
          </label>
        </div>
        <div>
          <span class="small" style="display:block;margin-bottom:6px"><strong>Orden al Bate (1–9)</strong></span>
          <div class="online-room-list" style="max-height:290px;overflow:auto">
            ${(mySetup.lineup ?? []).map((slot, idx, arr) => `<div class="online-room-item" style="padding:6px 10px">
              <div>
                <strong>${idx + 1}. ${esc(slot.name)}</strong>
                <span class="tag" style="margin-left:6px">${esc(slot.position)}</span>
              </div>
              <div class="button-row">
                <button type="button" class="btn-mini" data-act="online-lineup-up" data-id="${idx}" ${idx === 0 ? 'disabled' : ''} aria-label="Subir a ${esc(slot.name)}">▲</button>
                <button type="button" class="btn-mini" data-act="online-lineup-down" data-id="${idx}" ${idx === arr.length - 1 ? 'disabled' : ''} aria-label="Bajar a ${esc(slot.name)}">▼</button>
              </div>
            </div>`).join('')}
          </div>
        </div>
      </div>
    </div>` : ''}

    <div class="online-pace-grid">
      ${ONLINE_PACE_MODES.map(m => {
        const homePicked = neg.votes.home === m.id;
        const awayPicked = neg.votes.away === m.id;
        return `<div class="card online-pace-card ${myVote === m.id ? 'is-selected' : ''}">
          <h3>${esc(m.label)}</h3>
          <p class="small subtext">${esc(m.description)}</p>
          <p class="small">⏱️ Reloj base: <strong>${m.defaultClockSec} s</strong></p>
          <div style="margin:8px 0;display:flex;gap:6px;flex-wrap:wrap">
            ${homePicked ? '<span class="tag good">Voto Local</span>' : ''}
            ${awayPicked ? '<span class="tag good">Voto Visitante</span>' : ''}
          </div>
          ${mySide ? `<button type="button" class="button ${myVote === m.id ? 'primary' : 'ghost'} small-btn" data-act="online-pace-select" data-id="${m.id}">
            ${myVote === m.id ? '✓ Elegido' : 'Proponer este ritmo'}
          </button>` : ''}
        </div>`;
      }).join('')}
    </div>

    <div class="card" style="text-align:center">
      ${neg.agreedPace
        ? `<p>✅ ¡Acuerdo alcanzado en <strong>${esc(ONLINE_PACE_MODES.find(x => x.id === neg.agreedPace)?.label)}</strong>! (${Number(neg.ready.home) + Number(neg.ready.away)}/2 confirmados)</p>
           ${mySide ? `<button type="button" class="button primary" data-act="online-pace-ready">${myReady ? '✓ Esperando rival...' : '▶ Confirmar y Saltar al Terreno'}</button>` : '<p class="subtext">Esperando a que los dos rivales confirmen...</p>'}`
        : '<p class="subtext">Esperando a que Local y Visitante seleccionen la misma tarjeta de ritmo...</p>'}
    </div>
  </section>`;
}

function renderLiveOnlineMatch(session, uiState, logos, playerPhotos, sponsorLogos, esc) {
  const watched = session.currentWatchedMatch;
  const allMatches = session.activeMatches;
  const snap = watched.snapshot;
  const state = snap.state;
  const viewerRole = watched.viewerRole; // 'home' | 'away' | 'spectator'
  const isSpectator = viewerRole === 'spectator';
  const myLocked = Boolean(snap.ownLockedIntent);
  const secondsLeft = Math.max(0, Math.ceil((snap.stepDeadlineAt - Date.now()) / 1000));
  const draftIntent = uiState.matchDraftIntent ?? {};
  const matchCareer = session.matchCareer ?? null;
  const sState = session.room.series_state;

  // Hidratar nombres desde matchCareer.players si algún jugador entró o está en pitchingStaff sin nombre explícito
  const hydratedState = matchCareer?.players ? {
    ...state,
    teams: Object.fromEntries(['home', 'away'].map(side => {
      const t = state.teams[side];
      const fixList = list => (list ?? []).map(p => p?.name ? p : { ...p, name: matchCareer.players[p?.playerUid]?.name ?? p?.playerUid ?? 'Jugador' });
      return [side, {
        ...t,
        initialLineup: fixList(t.initialLineup),
        lineup: fixList(t.lineup),
        pitchingStaff: fixList(t.pitchingStaff)
      }];
    }))
  } : state;

  const spectatorDecisions = {
    relievers: [],
    allRelievers: [],
    bullpenWarmup: snap.spectatorBullpen?.home ?? null,
    moundVisitStatus: { limit: 1, used: 0, remaining: 1, canVisit: false, mustChangePitcher: false },
    threeBatterStatus: { allowed: true, battersFaced: 0, remaining: 0, finishedHalf: false, isReliever: false },
    availableBench: [],
    ownLineup: hydratedState.teams.home.lineup,
    defensiveFormation: hydratedState.defensiveFormation,
    defensiveFormations: [],
    absChallenges: hydratedState.absChallenges ?? { home: 2, away: 2 },
    steals: [],
    pitches: [],
    substitutions: [],
    visit: false,
    hitAndRun: false,
    intentionalWalk: false,
    bunts: [],
    pitchAround: false,
    take: false
  };

  const sessionAdapter = {
    state: hydratedState,
    decisions: isSpectator ? spectatorDecisions : (snap.decisions ?? spectatorDecisions),
    pitcherCondition: snap.pitcherCondition ?? { pitches: 0, remainingPercent: 100, stamina: 80, arrival: 0 },
    umpireCrew: hydratedState.umpireCrew ?? null,
    lastAbsAnimation: snap.lastAbsAnimation ?? null,
    defensiveFormation: hydratedState.defensiveFormation
  };

  const teamUid = isSpectator
    ? watched.homeTeamUid
    : (viewerRole === 'home' ? watched.homeTeamUid : watched.awayTeamUid);

  const fixtureForUi = {
    ...watched.fixture,
    round: 1,
    stageLabel: session.room.mode === 'career'
      ? `Jornada Online · ${session.room.name}`
      : `${session.room.name} (${session.room.roster_mode === 'express_draft' ? 'Draft Express' : 'Oficial LIDOM'})`
  };

  const paceLabel = ONLINE_PACE_MODES.find(m => m.id === snap.paceMode)?.label ?? snap.paceMode;
  const matchChatCount = (session.chatLog ?? []).filter(m => m.channel === 'match').length;
  const homeSponsor = matchCareer?.teams?.[watched.homeTeamUid]
    ? primarySponsorForTeam(matchCareer.teams[watched.homeTeamUid])
    : null;

  return `<div class="online-native-live-wrap">
    ${allMatches.length > 1 ? `<div class="button-row" style="margin-bottom:10px">
      ${allMatches.map(m => `<button type="button" class="button small-btn ${m.fixtureId === watched.fixtureId ? 'primary' : 'ghost'}"
        data-act="online-watch-fixture" data-id="${esc(m.fixtureId)}">
        📺 ${esc(TEAM_LABELS[m.awayTeamUid] ?? m.awayTeamUid)} @ ${esc(TEAM_LABELS[m.homeTeamUid] ?? m.homeTeamUid)}
      </button>`).join('')}
    </div>` : ''}
    ${uiState.chatDrawerOpen ? `<div style="margin-bottom:12px">${renderChatPanel(session.chatLog, 'match', esc)}</div>` : ''}
    ${renderCareerLive({
      fixture: fixtureForUi,
      session: sessionAdapter,
      teamUid,
      choices: {
        approach: draftIntent.approach || 'NORMAL',
        target: draftIntent.target || 'EDGE',
        pitchType: draftIntent.pitchType || 'AUTO',
        careerCall: draftIntent.careerCall,
        careerDefense: draftIntent.careerDefense,
        stealBase: draftIntent.stealBase
      },
      saving: false,
      result: hydratedState.status === 'FINISHED' ? { match: hydratedState } : null,
      teamLogos: logos,
      homeSponsor,
      sponsorLogos,
      boxOpen: Boolean(uiState.boxOpen),
      speed: uiState.speed || 'normal',
      career: matchCareer,
      playerPhotos,
      tacticalTab: uiState.tacticalTab || 'bullpen',
      selectedDefRole: uiState.selectedDefRole || '',
      absDismissedSeq: uiState.absDismissedSeq ?? null,
      dueUpDismissedKey: uiState.dueUpDismissedKey ?? null,
      onlineMeta: {
        isOnline: true,
        roomName: `${session.room.name} · Código ${session.room.room_code}`,
        isSpectator,
        viewerRole,
        myLocked,
        locked: snap.locked,
        paceMode: snap.paceMode,
        paceLabel,
        secondsLeft,
        activePause: snap.activePause,
        pausesLeft: snap.pausesLeft,
        chatCount: matchChatCount,
        seriesLabel: session.room.series_length > 1 ? `Serie (${session.room.series_length}): ${sState?.winsAway ?? 0}-${sState?.winsHome ?? 0}` : ''
      }
    }, esc)}
  </div>`;
}

function renderOnlineCareerHub(session, identity, uiState, logos, esc) {
  const career = session.onlineCareer;
  const curDate = resolveCurrentCareerDate(career);
  const gate = session.continueGate;
  const amReady = (gate.readyUserIds ?? []).includes(identity.user.id);
  const readyCount = gate.readyUserIds?.length ?? 0;
  const totalCount = Math.max(1, gate.connectedUserIds?.length ?? 1);
  const countdownSec = gate.countdownEndsAt ? Math.max(0, Math.ceil((gate.countdownEndsAt - Date.now()) / 1000)) : null;
  const subTab = uiState.careerTab || 'hub';
  const myTeamUid = session.myTeamUid;
  const standings = careerStandings(career);
  const managersMap = career.universe?.onlineLeague?.managersByTeamUid ?? {};
  const connectedIds = new Set(Object.keys(session.presenceMap ?? {}));

  const nativeFas = availableNativeFreeAgents(career).slice(0, 20);
  const imports = availableInternationalImports(career).slice(0, 15);
  const humanTrades = session.marketQueue?.humanTrades ?? [];
  const humanRivalTeams = Object.keys(managersMap).filter(t => t !== myTeamUid);

  return `<section class="online-shell">
    <div class="card online-fm-topbar">
      <div>
        <span class="tag good">📅 ${esc(curDate)} · Temporada ${esc(career.universe.seasonLabel)}</span>
        <h2>${esc(session.room.name)} <small class="subtext">· Código <code>${esc(session.room.room_code)}</code></small></h2>
      </div>
      <div class="button-row">
        ${myTeamUid ? `<button type="button" class="button ghost small-btn" data-act="online-career-load-local">📋 Gestionar mi Club (Lineup / Roster)</button>` : ''}
        ${myTeamUid ? `<button type="button" class="button ${amReady ? 'ghost' : 'primary'}" data-act="online-career-continue">
          ${amReady ? `✓ Listo (${readyCount}/${totalCount})` : `Continuar ▶ (${readyCount}/${totalCount} listos)`}
          ${countdownSec !== null ? ` · ⏱️ ${countdownSec}s` : ''}
        </button>` : ''}
        ${session.isHost ? `<button type="button" class="button ghost small-btn" data-act="online-career-force" title="Avanzar día ahora (Comisionado)">⏩ Forzar avance</button>` : ''}
        <button type="button" class="button ghost small-btn" data-act="online-leave-room">Salir</button>
      </div>
    </div>

    <div class="button-row" style="margin-bottom:12px">
      ${[['hub', '🏟️ Tabla y Jornada'], ['market', '💰 Pujas FA / Importados'], ['trades', `🔄 Trades Humanos (${humanTrades.filter(t => t.status.startsWith('pending')).length})`], ['press', '🎙️ Prensa LIDOM y Chat']].map(([id, lbl]) =>
        `<button type="button" class="button ${subTab === id ? 'primary' : 'ghost'} small-btn" data-act="online-career-tab" data-id="${id}">${lbl}</button>`
      ).join('')}
    </div>

    ${subTab === 'hub' ? `<div class="online-grid-2">
      <div class="card">
        <h3>Tabla de Posiciones LIDOM</h3>
        <table class="data-table">
          <thead><tr><th>Equipo</th><th>Mánager</th><th>G</th><th>P</th><th>Estado</th></tr></thead>
          <tbody>
            ${standings.map(row => {
              const mgr = managersMap[row.teamUid];
              const isOnline = mgr && (connectedIds.size === 0 || connectedIds.has(mgr.userId));
              return `<tr>
                <td>${teamLogo(logos, row.teamUid)} ${esc(row.name)}</td>
                <td>${mgr ? `<strong>${esc(mgr.displayName)}</strong>` : '<span class="subtext">IA LIDOM</span>'}</td>
                <td>${row.wins}</td>
                <td>${row.losses}</td>
                <td>${mgr
                  ? (isOnline ? '<span class="tag good">Conectado</span>' : '<span class="tag warn">Piloto Automático Seguro</span>')
                  : '<span class="tag">IA</span>'}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
      ${renderChatPanel(session.chatLog, 'lobby', esc)}
    </div>` : ''}

    ${subTab === 'market' ? `<div class="online-grid-2">
      <div class="card">
        <h3>Ofertas Secretas por Jornada (Agentes Libres e Importados)</h3>
        <p class="small subtext">Todas las ofertas enviadas hoy se evalúan de forma justa al avanzar el calendario según salario + rol prometido.</p>
        ${myTeamUid ? `<form id="online-bid-form" class="online-form-stack" style="margin-top:10px">
          <label class="field"><span>Jugador objetivo</span>
            <select class="control" name="targetComposite" required>
              <optgroup label="Agentes Libres Nativos">
                ${nativeFas.map(a => `<option value="native_fa|${esc(a.uid)}|${esc(a.name)}">${esc(a.name)} (${esc(a.position)}) · Pide RD$${(a.askPesos || 325000).toLocaleString('en-US')}</option>`).join('')}
              </optgroup>
              <optgroup label="Refuerzos Importados">
                ${imports.map(imp => `<option value="import|${esc(imp.uid)}|${esc(imp.name)}">${esc(imp.name)} (${esc(imp.position)} · OVR ${imp.ovr})</option>`).join('')}
              </optgroup>
            </select>
          </label>
          <div class="form-line">
            <label class="field"><span>Oferta Salarial (RD$)</span><input class="control" type="number" name="salaryPesos" min="150000" step="25000" value="450000" required></label>
            <label class="field"><span>Rol prometido</span>
              <select class="control" name="role">
                <option value="estrella">Estrella / Cerrador</option>
                <option value="titular" selected>Titular / Rotación</option>
                <option value="banca">Banca / Relevista</option>
              </select>
            </label>
          </div>
          <button type="submit" class="button primary">📩 Registrar Oferta para cierre del día</button>
        </form>` : '<p class="subtext">Modo Espectador.</p>'}
      </div>
      <div class="card">
        <h3>Mis Pujas Activas Hoy</h3>
        ${(session.marketQueue?.bids ?? []).filter(b => b.teamUid === myTeamUid).map(b =>
          `<div class="online-room-item"><strong>${esc(b.playerName || b.playerUid)}</strong> <span class="tag good">RD$${b.salaryPesos.toLocaleString('en-US')} · ${esc(b.role)}</span></div>`
        ).join('') || '<p class="small subtext">No has registrado pujas en esta jornada.</p>'}
      </div>
    </div>` : ''}

    ${subTab === 'trades' ? `<div class="online-grid-2">
      <div class="card">
        <h3>Proponer Cambio a otro Mánager Humano</h3>
        ${myTeamUid && humanRivalTeams.length ? (() => {
          const targetTeamUid = humanRivalTeams.includes(uiState.tradeTargetTeamUid) ? uiState.tradeTargetTeamUid : humanRivalTeams[0];
          const myTradable = (career.teams[myTeamUid]?.candidatePlayerUids ?? [])
            .map(u => career.players[u]).filter(p => p && !isImportPlayer(p)).slice(0, 35);
          const rivalTradable = (career.teams[targetTeamUid]?.candidatePlayerUids ?? [])
            .map(u => career.players[u]).filter(p => p && !isImportPlayer(p)).slice(0, 35);
          const myPicks = teamOwnedDraftPicks(career, myTeamUid).slice(0, 6);
          return `<form id="online-trade-form" class="online-form-stack">
            <label class="field"><span>Franquicia humana destinataria</span>
              <select class="control" name="toTeamUid" id="online-trade-target-team">
                ${humanRivalTeams.map(t => `<option value="${t}" ${t === targetTeamUid ? 'selected' : ''}>${esc(TEAM_LABELS[t])} (${esc(managersMap[t]?.displayName)})</option>`).join('')}
              </select>
            </label>
            <label class="field"><span>Jugador nativo que ofreces</span>
              <select class="control" name="offeredPlayerUid" required>
                ${myTradable.map(p => `<option value="${esc(p.playerUid)}">${esc(p.name)} (${esc(p.listedPosition)})</option>`).join('')}
              </select>
            </label>
            <label class="field"><span>Pick adicional opcional</span>
              <select class="control" name="offeredPickId">
                <option value="">— Sin pick adicional —</option>
                ${myPicks.map(pk => `<option value="${esc(pk.pickId)}">${esc(pk.pickId)}</option>`).join('')}
              </select>
            </label>
            <label class="field"><span>Jugador nativo que solicitas</span>
              <select class="control" name="requestedPlayerUid" required>
                ${rivalTradable.map(p => `<option value="${esc(p.playerUid)}">${esc(p.name)} (${esc(p.listedPosition)})</option>`).join('')}
              </select>
            </label>
            <label class="field"><span>Mensaje de negociación</span><input class="control" name="note" maxlength="140" placeholder="¿Cerramos este trato hoy?"></label>
            <button type="submit" class="button primary">Enviar Propuesta de Cambio</button>
          </form>`;
        })() : '<p class="small subtext">Se requieren al menos 2 managers humanos en la liga para negociar cambios entre humanos.</p>'}
      </div>

      <div class="card">
        <h3>Bandeja de Trades entre Humanos</h3>
        <div class="online-room-list">
          ${humanTrades.length ? humanTrades.map(tr => `<div class="online-room-item">
            <div>
              <strong>${esc(TEAM_LABELS[tr.fromTeamUid] ?? tr.fromTeamUid)} → ${esc(TEAM_LABELS[tr.toTeamUid] ?? tr.toTeamUid)}</strong>
              <div class="small subtext">Ofrece: ${(tr.offeredPlayerUids ?? []).map(u => esc(career.players[u]?.name ?? u)).join(', ')} · Pide: ${(tr.requestedPlayerUids ?? []).map(u => esc(career.players[u]?.name ?? u)).join(', ')}</div>
              ${tr.note ? `<div class="small">"${esc(tr.note)}"</div>` : ''}
              <span class="tag">${esc(tr.status)}</span>
            </div>
            <div class="button-row">
              ${tr.status === 'pending_partner' && tr.toTeamUid === myTeamUid ? `
                <button type="button" class="button primary small-btn" data-act="online-trade-accept" data-id="${esc(tr.tradeId)}">Aceptar</button>
                <button type="button" class="button ghost small-btn" data-act="online-trade-reject" data-id="${esc(tr.tradeId)}">Rechazar</button>
              ` : ''}
              ${tr.status === 'pending_commissioner' && session.isHost ? `
                <button type="button" class="button primary small-btn" data-act="online-trade-approve" data-id="${esc(tr.tradeId)}">Aprobar</button>
                <button type="button" class="button ghost small-btn" data-act="online-trade-veto" data-id="${esc(tr.tradeId)}">Vetar</button>
              ` : ''}
            </div>
          </div>`).join('') : '<p class="small subtext">Aún no hay propuestas de cambio registradas.</p>'}
        </div>
      </div>
    </div>` : ''}

    ${subTab === 'press' ? `<div class="online-grid-2">
      <div class="card">
        <h3>🎙️ Declarar a la Prensa Dominicana (LIDOM)</h3>
        <p class="small subtext">Tus declaraciones saldrán publicadas en El Caribe, Diario Libre, Z101 o Pío Deportes para toda la liga.</p>
        ${myTeamUid ? `<form id="online-press-form" class="online-form-stack" style="margin-top:10px">
          <div class="form-line">
            <label class="field"><span>Tono</span>
              <select class="control" name="toneId">
                ${HUMAN_PRESS_TONES.map(t => `<option value="${t.id}">${esc(t.label)}</option>`).join('')}
              </select>
            </label>
            <label class="field"><span>Dirigido a</span>
              <select class="control" name="targetTeamUid">
                <option value="">Toda la liga LIDOM</option>
                ${LIDOM_TEAM_UIDS.filter(t => t !== myTeamUid).map(t => `<option value="${t}">${esc(TEAM_LABELS[t])}</option>`).join('')}
              </select>
            </label>
          </div>
          <label class="field"><span>Tu cita textual para los periodistas</span>
            <input class="control" name="quote" maxlength="200" required placeholder="Ej. Que vayan preparando el bullpen porque hoy salimos a barrer en el Quisqueya.">
          </label>
          <button type="submit" class="button primary">📰 Publicar Titular en Prensa LIDOM</button>
        </form>` : ''}
      </div>
      ${renderChatPanel(session.chatLog, 'lobby', esc)}
    </div>` : ''}
  </section>`;
}

export function renderOnlineScreen({
  identity,
  session,
  uiState = {},
  supabaseCfg = { configured: false, url: '', anonKey: '' },
  logos = {},
  playerPhotos = {},
  sponsorLogos = {}
}, esc) {
  if (!identity) {
    return renderAuthScreen(uiState, supabaseCfg, esc);
  }
  if (!session) {
    return renderLobbyBrowser(identity, uiState, supabaseCfg, logos, esc);
  }
  if (session.room.status === 'waiting') {
    return renderWaitingRoom(session, identity, logos, esc);
  }
  if (session.room.status === 'drafting' && session.expressDraft) {
    return renderExpressDraftView(session, identity, esc);
  }
  if (session.paceNeg) {
    return renderPaceAgreementView(session, identity, logos, esc);
  }
  if (session.currentWatchedMatch) {
    return renderLiveOnlineMatch(session, uiState, logos, playerPhotos, sponsorLogos, esc);
  }
  if (session.room.mode === 'career' && session.onlineCareer) {
    return renderOnlineCareerHub(session, identity, uiState, logos, esc);
  }
  const s = session.room.series_state ?? {};
  return `<section class="online-shell">
    <div class="card" style="text-align:center">
      <h2>🏁 Serie Concluida · ${esc(session.room.name)}</h2>
      <p>Marcador de la serie: Visitante <strong>${s.winsAway ?? 0}</strong> - Local <strong>${s.winsHome ?? 0}</strong></p>
      <button type="button" class="button primary" data-act="online-leave-room">Volver al Lobby Online</button>
    </div>
  </section>`;
}
