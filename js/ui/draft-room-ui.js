import {positionChip} from './club-ui.js';
import {teamLogo} from './team-logos.js';

export function renderDraftSimControls({
  complete = false,
  archived = false,
  userTurn = false,
  disabled = '',
  actions,
  extraButtons = ''
}){
  if(archived || complete){
    return extraButtons ? `<div class="draft-sim-bar">${extraButtons}</div>` : '';
  }
  const turnBlocked = Boolean(disabled) || userTurn;
  const turnDisableAttr = turnBlocked ? 'disabled' : '';
  const turnTitle = userTurn ? ' title="Es tu turno: elige un jugador o simula la ronda/draft completo"' : '';
  return `<div class="draft-sim-bar" role="group" aria-label="Controles de simulación del Draft">
    <button type="button" class="button ghost" data-act="${actions.simOne}" ${turnDisableAttr}${turnTitle}>Simular 1 Pick</button>
    <button type="button" class="button primary" data-act="${actions.simToUser}" ${turnDisableAttr}${turnTitle}>Simular Hasta Mi Turno</button>
    <button type="button" class="button ghost" data-act="${actions.simRound}" ${disabled}>Simular Ronda Completa</button>
    <button type="button" class="button ghost" data-act="${actions.simAll}" ${disabled}>Simular Draft Completo</button>
    ${extraButtons}
  </div>`;
}

export function renderDraftRoundBoard({
  schedule = [],
  rounds = 1,
  career,
  logos = {},
  ownUid = null,
  esc,
  activeRound = 1
}){
  const short = uid => esc(career.teams?.[uid]?.short ?? career.teams?.[uid]?.name ?? uid);
  const byRound = new Map();
  for(const slot of schedule){
    if(!byRound.has(slot.round)) byRound.set(slot.round, []);
    byRound.get(slot.round).push(slot);
  }
  const expandAll = rounds <= 6;
  const blocks = [];
  for(const [round, slots] of byRound.entries()){
    const isOpen = expandAll || round === activeRound || round === activeRound - 1 || (activeRound <= 1 && round === 1);
    const doneCount = slots.filter(s => s.completed).length;
    blocks.push(`<details class="draft-round-group" ${isOpen ? 'open' : ''}>
      <summary class="draft-round-summary">
        <strong>Ronda ${round}</strong>
        <span class="micro">${doneCount}/${slots.length} picks</span>
      </summary>
      <div class="draft-round-slots">
        ${slots.map(slot => {
          const teamUid = slot.ownerTeamUid ?? slot.teamUid;
          const isUser = Boolean(ownUid) && teamUid === ownUid;
          const viaTag = slot.originTeamUid && slot.originTeamUid !== teamUid
            ? ` <span class="micro">(vía ${short(slot.originTeamUid)})</span>`
            : '';
          const classes = [
            'draft-round-slot',
            slot.onClock ? 'is-on-clock' : '',
            isUser ? 'is-user' : '',
            slot.completed ? 'is-done' : ''
          ].filter(Boolean).join(' ');
          let statusHtml = '<span class="micro">Pendiente</span>';
          if(slot.onClock){
            statusHtml = `<span class="tag good">En el reloj</span>${isUser ? ' <span class="tag">Tu turno</span>' : ''}`;
          }else if(slot.completed){
            if(slot.playerName){
              statusHtml = `<span class="draft-slot-pick"><strong>${esc(slot.playerName)}</strong> <span class="micro">${esc(slot.position ?? '')}</span></span>`;
            }else{
              statusHtml = '<span class="micro">Pasó el turno</span>';
            }
          }else if(isUser){
            statusHtml = '<span class="tag">Tu pick</span>';
          }
          return `<div class="${classes}">
            <span class="reentry-pick-num">#${slot.pickNo ?? slot.pick}</span>
            <div class="team-identity">${teamLogo(logos, teamUid)}<strong>${short(teamUid)}</strong>${viaTag}</div>
            <div class="draft-slot-status">${statusHtml}</div>
          </div>`;
        }).join('')}
      </div>
    </details>`);
  }
  return `<aside class="card soft draft-round-board" aria-label="Tablero de Rondas y Orden de Turnos">
    <div class="row-head" style="margin-bottom:8px">
      <h3 class="section-title" style="margin:0">Rondas y Turnos</h3>
      <span class="micro">${rounds} ${rounds === 1 ? 'ronda' : 'rondas'}</span>
    </div>
    <div class="stack">${blocks.length ? blocks.join('') : '<p class="small">Sin turnos programados.</p>'}</div>
  </aside>`;
}

export function renderDraftTeamColumns({
  columnsData = [],
  career,
  logos = {},
  esc,
  ownUid = null,
  emptyLabel = 'Sin selecciones aún'
}){
  const name = uid => esc(career.teams?.[uid]?.name ?? uid);
  const short = uid => esc(career.teams?.[uid]?.short ?? uid);
  return `<section class="card draft-teams-section" aria-label="Selecciones por Equipo Participante">
    <div class="row-head" style="margin-bottom:12px">
      <h3 class="section-title" style="margin:0">Selecciones por Franquicia</h3>
      <span class="small">${columnsData.length} equipos participantes</span>
    </div>
    <div class="draft-team-columns" data-cols="${columnsData.length}">
      ${columnsData.map(col => {
        const isUser = Boolean(ownUid) && col.teamUid === ownUid;
        return `<article class="draft-team-col ${isUser ? 'is-user' : ''}">
          <header class="draft-team-col-head">
            <div class="team-identity">${teamLogo(logos, col.teamUid)}<strong>${name(col.teamUid)}</strong></div>
            ${col.subtitle ? `<span class="micro">${esc(col.subtitle)}</span>` : ''}
          </header>
          <div class="draft-team-col-body">
            ${col.picks.length ? col.picks.map(card => `<div class="draft-pick-card ${card.passed ? 'is-passed' : ''}">
              <div class="draft-pick-card-top">
                <span class="micro">R${card.round} · Pick #${card.pickNo}</span>
                ${card.condition ? `<span class="tag ${card.condition === 'Importado' ? 'warn' : 'good'}">${esc(card.condition)}</span>` : ''}
              </div>
              <div class="draft-pick-card-main">
                <strong>${esc(card.playerName)}</strong>
                ${card.position ? positionChip(card.position, esc) : ''}
              </div>
              <div class="draft-pick-card-meta">
                ${card.originTeamUid
                  ? `<span class="team-identity micro">${teamLogo(logos, card.originTeamUid)}vía ${short(card.originTeamUid)}</span>`
                  : (card.originLabel ? `<span class="micro">${esc(card.originLabel)}</span>` : '')}
                ${card.extraLabel ? `<span class="micro">${esc(card.extraLabel)}</span>` : ''}
              </div>
            </div>`).join('') : `<p class="small draft-col-empty">${esc(emptyLabel)}</p>`}
          </div>
        </article>`;
      }).join('')}
    </div>
  </section>`;
}
