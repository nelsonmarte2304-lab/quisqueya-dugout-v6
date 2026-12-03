import {seasonLabelForYear} from '../league/calendar-seasons.js';
import {playerAgeInSeason} from '../league/player-ages.js';
import {rivalTeamForPlayer,tradePayrollProjection} from '../league/trade-draft.js';
import {isImportPlayer} from '../league/rosters.js';
import {assessTradeDraft,tradePlayerOvr,TRADE_BASE_RATING} from '../league/trade-evaluation.js';
import {MAX_TRADE_PLAYERS,tradePlayerGroups} from '../league/trade-player-groups.js';
import {formatDraftPickLabel,teamOwnedDraftPicks} from '../league/draft-picks.js';
import {
  classifyTradePlayerTier,
  evaluatePreliminaryStance,
  teamTradeNeeds,
  teamUntouchableUids
} from '../league/trade-negotiations.js';
import {positionChip,ratingBadge} from './club-ui.js';
import {teamLogo} from './team-logos.js';

const pesos=new Intl.NumberFormat('es-DO',{style:'currency',currency:'DOP',maximumFractionDigits:0});
const scoreFormat=new Intl.NumberFormat('es-DO',{maximumFractionDigits:1});
const outcomes={
  interested:'Interés preliminar',
  declined:'Oferta rechazada',
  'pending-ratings':'Evaluación pendiente por falta de OVR oficial',
  'over-budget':'Oferta bloqueada por presupuesto'
};

function renderTradeResponse(assessment,offered,requested,rival,canConfirm,esc){
  const {outcome,overBudget,offeredScore,requestedScore,multiPlayer}=assessment;
  const score=value=>value===null?'Pendiente':esc(scoreFormat.format(value));
  return `<div id="trade-response" class="banner" tabindex="-1" aria-labelledby="trade-response-title">
    <h3 id="trade-response-title">${esc(rival.name)} · ${outcomes[outcome]}</h3>
    ${overBudget.length?`<ul>${overBudget.map(({teamName,season})=>
      `<li>${esc(teamName)} supera su límite en ${esc(seasonLabelForYear(season))}.</li>`).join('')}</ul>`:''}
    <div class="statline"><span>Recibe a ${esc(offered)}</span><strong>${score(offeredScore)}</strong></div>
    <div class="statline"><span>Cede a ${esc(requested)}</span><strong>${score(requestedScore)}</strong></div>
    <p class="small">${multiPlayer?`Para valorar cada paquete, se resta ${TRADE_BASE_RATING} al OVR oficial de cada jugador y se suman los valores.`
      :'El rival compara el OVR oficial de ambos jugadores.'} El rival busca recibir al menos el valor de lo que cede.</p>
    ${outcome==='interested'?`<p>Al confirmar, los jugadores podrán inscribirse con sus nuevos equipos.</p>
      <button type="button" class="button primary" data-act="trade-confirm" ${canConfirm?'':'disabled'}>Confirmar y guardar intercambio</button>`:''}
  </div>`;
}

function playerSelectors(career,team,group,title,selected,disabled,esc){
  const players=team.candidatePlayerUids.map(uid=>career.players[uid]).filter(player=>player&&!player.retired)
    .sort((a,b)=>a.name.localeCompare(b.name,'es'));
  return `<fieldset class="card soft" ${disabled}><legend>${esc(title)}</legend>
    ${Array.from({length:MAX_TRADE_PLAYERS},(_,index)=>{
      const current=selected[index];
      const options=players.map(player=>{
        const {playerUid,name,listedPosition}=player;
        if(isImportPlayer(player)){
          return `<option value="" disabled data-import-blocked="true">${esc(name)} · ${esc(listedPosition)} · No elegible para cambio (Importado)</option>`;
        }
        return `<option value="${esc(playerUid)}" ${playerUid===current?'selected':selected.includes(playerUid)?'disabled':''}>${esc(name)} · ${esc(listedPosition)} · OVR ${esc(tradePlayerOvr(playerUid)??'—')}</option>`;
      }).join('');
      return `<label class="field"><span>Jugador ${index+1}${index?' (opcional)':''}</span>
        <select name="${group}" class="control" ${index?'':'required'}>
        <option value="">${index?'Sin jugador':'Selecciona un jugador'}</option>${options}</select></label>`;
    }).join('')}</fieldset>`;
}

export function renderTradeDraft({career,tradeTargetUid,tradeEvaluated,careerSaving,store,rosterDirty},esc){
  const club=career.teams[career.manager.currentTeamUid];
  const draft=club.tradeDraft;
  const groups=tradePlayerGroups(draft);
  const requestedUid=tradeTargetUid??groups?.requestedUids[0];
  if(!requestedUid)return '';
  const rival=rivalTeamForPlayer(career,club,requestedUid);
  if(!rival)return '';
  const current=groups?.requestedUids.includes(requestedUid)?draft:null;
  const requestedGroup=current?groups.requestedUids:[requestedUid];
  const offeredGroup=current?groups.offeredUids:[];
  const names=uids=>uids.map(uid=>career.players[uid].name).join(', ');
  const offered=names(offeredGroup),requested=names(requestedGroup);
  const assessment=current&&tradeEvaluated?assessTradeDraft(career,club):null;
  const disabled=careerSaving?'disabled':'';
  const total=({payroll,projected,overBudget})=>`${esc(pesos.format(payroll))} → ${esc(pesos.format(projected))}
    ${overBudget?'<strong class="tag warn">Excede el límite</strong>':''}`;
  const preview=current?`<p><strong>${esc(offered)} ↔ ${esc(requested)}</strong></p>
    <p class="small">Nómina registrada → nómina proyectada con el intercambio. Solo se suman los sueldos registrados.</p>
    <div class="scroll-table"><table class="table"><thead><tr><th>Temporada</th>
      <th>${esc(club.name)}</th><th>${esc(rival.name)}</th></tr></thead><tbody>
      ${(assessment?.payroll??tradePayrollProjection(career,club,current)).map(row=>`<tr><th scope="row">${esc(seasonLabelForYear(row.season))}</th>
        <td>${total(row.own)}</td><td>${total(row.rival)}</td></tr>`).join('')}
    </tbody></table></div>`:'';
  return `<section class="card" aria-labelledby="trade-draft-title">
    <h2 class="section-title" id="trade-draft-title" tabindex="-1">Borrador de intercambio</h2>
    <p class="small">Elige de uno a cuatro jugadores por equipo. Los selectores muestran el OVR oficial por posición.</p>
    <form id="trade-draft-form" class="stack">
      <div class="two-col">
        ${playerSelectors(career,club,'offered',`Ofreces · ${club.name}`,offeredGroup,disabled,esc)}
        ${playerSelectors(career,rival,'requested',`Recibes · ${rival.name}`,requestedGroup,disabled,esc)}
      </div>
      <div class="button-row">
      <button type="submit" class="button" ${disabled}>${current?'Actualizar borrador':draft?'Reemplazar borrador':'Preparar borrador'}</button>
      ${!current?`<button type="button" class="button ghost" data-act="trade-return">
        ${draft?'Volver al borrador actual':'Cancelar propuesta'}</button>`:''}
      </div>
    </form>
    ${preview}
    ${current?`<div class="button-row">
      <button type="button" class="button" data-act="trade-evaluate" ${disabled}>Evaluar propuesta</button>
      <button type="button" class="button primary" id="trade-save" data-act="save" ${rosterDirty&&store&&!careerSaving?'':'disabled'}>Guardar borrador</button>
      <button type="button" class="button ghost" data-act="trade-remove" ${disabled}>Quitar borrador</button>
    </div>`:''}
    ${assessment?renderTradeResponse(assessment,offered,requested,rival,!!store&&!careerSaving,esc):''}
  </section>`;
}

const NEG_STATUS_LABELS = Object.freeze({
  pending: 'Esperando respuesta (1–3 días)',
  countered: 'Contraoferta recibida',
  accepted: 'Aceptada — Pendiente de confirmación final',
  incoming: 'Oferta entrante recibida',
  rejected: 'Rechazada',
  withdrawn: 'Retirada',
  expired: 'Expirada',
  completed: 'Completada'
});

function filterClubPlayers(career, team, filters = {}, showImports = true){
  const pos = String(filters.position ?? '');
  const minOvr = Number(filters.minOvr ?? 0) || 0;
  const maxAge = Number(filters.maxAge ?? 0) || 0;
  const query = String(filters.query ?? '').trim().toLowerCase();
  return (team?.candidatePlayerUids ?? [])
    .map(uid => career.players?.[uid])
    .filter(p => p && !p.retired)
    .filter(p => {
      if(!showImports && isImportPlayer(p)) return false;
      if(query && !p.name.toLowerCase().includes(query)) return false;
      if(pos && p.listedPosition !== pos) return false;
      const ovr = tradePlayerOvr(p.playerUid) ?? 0;
      if(minOvr && ovr < minOvr) return false;
      const age = playerAgeInSeason(p, career) ?? 25;
      if(maxAge && age > maxAge) return false;
      return true;
    })
    .sort((a, b) => {
      const impDiff = Number(isImportPlayer(a)) - Number(isImportPlayer(b));
      if(impDiff !== 0) return impDiff;
      return (tradePlayerOvr(b.playerUid) ?? 0) - (tradePlayerOvr(a.playerUid) ?? 0) || a.name.localeCompare(b.name, 'es');
    });
}

function renderColumnFilters(side, filters = {}, esc){
  const positions = ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'OF', 'DH'];
  return `<div class="fm-col-filters">
    <input class="control" type="search" data-neg-filter="${side}:query" value="${esc(filters.query ?? '')}" placeholder="Buscar jugador...">
    <select class="control" data-neg-filter="${side}:position">
      <option value="">Posición</option>
      ${positions.map(p => `<option value="${p}" ${filters.position === p ? 'selected' : ''}>${p}</option>`).join('')}
    </select>
    <select class="control" data-neg-filter="${side}:minOvr">
      <option value="0">OVR todos</option>
      <option value="65" ${Number(filters.minOvr) === 65 ? 'selected' : ''}>65+</option>
      <option value="72" ${Number(filters.minOvr) === 72 ? 'selected' : ''}>72+</option>
      <option value="78" ${Number(filters.minOvr) === 78 ? 'selected' : ''}>78+</option>
    </select>
    <select class="control" data-neg-filter="${side}:maxAge">
      <option value="0">Edad todas</option>
      <option value="23" ${Number(filters.maxAge) === 23 ? 'selected' : ''}>Sub-23</option>
      <option value="27" ${Number(filters.maxAge) === 27 ? 'selected' : ''}>Sub-27</option>
      <option value="32" ${Number(filters.maxAge) === 32 ? 'selected' : ''}>≤32</option>
    </select>
  </div>`;
}

function renderTradeColumn(career, team, { side, selectedUids, selectedPickIds, untouchables, filters, logos, disabled }, esc){
  const list = filterClubPlayers(career, team, filters, true);
  const picks = teamOwnedDraftPicks(career, team.teamUid);
  const toggleAct = side === 'own' ? 'neg-toggle-own-player' : 'neg-toggle-rival-player';
  const pickAct = side === 'own' ? 'neg-toggle-own-pick' : 'neg-toggle-rival-pick';
  const needsInfo = teamTradeNeeds(career, team.teamUid);

  return `<section class="card soft fm-trade-column" aria-label="${esc(team.name)}">
    <div class="fm-col-head">
      <div class="team-identity">${teamLogo(logos, team.teamUid)}<div><h3 style="margin:0">${esc(team.name)}</h3><span class="small">Récord ${needsInfo.record.wins}-${needsInfo.record.losses}</span></div></div>
      <div class="fm-needs-row">
        ${(needsInfo.needs ?? []).map(n => `<span class="tag warn" title="${esc(n.reason ?? n.label)}">Busca: ${esc(n.shortLabel ?? n.label)}</span>`).join('')}
        ${(needsInfo.surplus ?? []).map(s => `<span class="tag good" title="Excedente disponible (${s.count})">Excedente: ${esc(s.shortLabel ?? s.label)}</span>`).join('')}
      </div>
    </div>
    ${renderColumnFilters(side, filters, esc)}
    <div class="fm-asset-list">
      ${list.slice(0, 80).map(p => {
        const imp = isImportPlayer(p);
        const sel = selectedUids.includes(p.playerUid);
        const untouch = untouchables.has(p.playerUid);
        const ovr = tradePlayerOvr(p.playerUid);
        const age = playerAgeInSeason(p, career) ?? '—';
        const tierInfo = imp ? null : classifyTradePlayerTier(career, p.playerUid, team.teamUid);
        return `<div class="fm-asset-row ${sel ? 'is-selected' : ''} ${imp ? 'is-import-locked' : ''}">
          <div class="fm-asset-main">
            ${positionChip(p.listedPosition, esc)}
            <div>
              <strong>${esc(p.name)}</strong>
              <span class="micro">${imp ? 'Importado · No elegible' : `Edad ${age} · ${esc(p.tipoContrato ?? 'Nativo')}${tierInfo?.isStarOrAce ? ` · ${esc(tierInfo.tier)} (Blindado)` : ''}`}</span>
            </div>
          </div>
          <div class="fm-asset-actions">
            ${ratingBadge(ovr, esc)}
            ${side === 'own' && !imp ? `<button type="button" class="button ghost fm-untouchable-btn ${untouch ? 'is-active' : ''}" data-act="neg-toggle-untouchable" data-id="${esc(p.playerUid)}" ${disabled} title="Marcar/desmarcar intocable">${untouch ? 'Intocable' : 'Proteger'}</button>` : ''}
            ${imp ? '<span class="tag warn">Importado</span>' : `<button type="button" class="button ${sel ? 'primary' : 'ghost'}" data-act="${toggleAct}" data-id="${esc(p.playerUid)}" ${disabled}>${sel ? 'Quitar' : 'Añadir'}</button>`}
          </div>
        </div>`;
      }).join('')}
      ${list.length > 80 ? `<p class="micro" style="margin:6px 0 0">Mostrando 80 de ${list.length} jugadores. Usa los filtros para acotar.</p>` : ''}
    </div>
    <div class="fm-picks-box">
      <div class="row-head" style="margin-bottom:8px">
        <span class="micro">Picks del Draft (Rondas 1–9)</span>
        ${selectedPickIds.length ? `<span class="tag good">${selectedPickIds.length} selec.</span>` : '<span class="micro">Toca una ronda para añadir</span>'}
      </div>
      <div class="fm-picks-years">
        ${[...new Set(picks.map(pk => pk.year))].sort((a, b) => a - b).slice(0, 3).map(yr => {
          const yearPicks = picks.filter(pk => pk.year === yr).sort((a, b) => (a.round ?? 99) - (b.round ?? 99));
          return `<div class="fm-picks-year-row">
            <span class="fm-picks-year-label">${esc(yr)}</span>
            <div class="fm-picks-round-row">
              ${yearPicks.map(pk => {
                const sel = selectedPickIds.includes(pk.pickId);
                const acquiredFrom = pk.originalTeamUid && pk.originalTeamUid !== teamUid
                  ? career.teams?.[pk.originalTeamUid]?.short ?? ''
                  : '';
                const shortText = acquiredFrom ? `R${pk.round} (${acquiredFrom})` : `R${pk.round}`;
                return `<button type="button" class="fm-pick-chip fm-pick-badge ${sel ? 'is-selected' : ''} ${acquiredFrom ? 'is-acquired' : ''}" data-act="${pickAct}" data-id="${esc(pk.pickId)}" title="${esc(pk.label)}" ${disabled}>
                  <span>${esc(shortText)}</span>
                </button>`;
              }).join('')}
            </div>
          </div>`;
        }).join('')}
      </div>
    </div>
  </section>`;
}

function renderActiveNegotiations(career, logos, disabled, esc){
  const list = Array.isArray(career?.universe?.tradeNegotiations) ? career.universe.tradeNegotiations : [];
  const ownUid = career.manager.currentTeamUid;
  if(!list.length){
    return '<p class="empty">No hay negociaciones registradas. Envía una oferta formal desde la Mesa de Negociación.</p>';
  }
  const formatSide = (pUids, kIds) => [
    ...(pUids ?? []).map(u => `${esc(career.players?.[u]?.name ?? u)} (${esc(career.players?.[u]?.listedPosition ?? '')})`),
    ...(kIds ?? []).map(k => esc(formatDraftPickLabel(career, k, ownUid)))
  ];

  return `<div class="stack">${list.map(neg => {
    const rival = career.teams?.[neg.rivalTeamUid];
    const activeTerms = neg.status === 'countered' && neg.counterProposal ? neg.counterProposal : neg;
    const tagCls = neg.status === 'accepted' || neg.status === 'completed' ? 'good' : neg.status === 'countered' || neg.status === 'incoming' || neg.status === 'pending' ? 'warn' : '';
    return `<article class="card soft fm-neg-card">
      <div class="row-head">
        <div class="team-identity">${teamLogo(logos, neg.rivalTeamUid)}<strong>${esc(rival?.name ?? neg.rivalTeamUid)}</strong> · <span class="small">Ronda ${neg.round ?? 1}</span></div>
        <span class="tag ${tagCls}">${esc(NEG_STATUS_LABELS[neg.status] ?? neg.status)}</span>
      </div>
      ${neg.status === 'pending' ? `<p class="small">Respuesta estimada para el <strong>${esc(neg.responseDueDate)}</strong> (${neg.delayDays ?? 2} días).</p>` : ''}
      ${neg.rivalReason ? `<p class="small">${esc(neg.rivalReason)}</p>` : ''}
      <div class="two-col" style="margin-top:8px">
        <div class="card"><span class="micro">Ofreces (${esc(career.teams[ownUid]?.short ?? 'Tú')})</span><ul class="small" style="margin:6px 0 0;padding-left:16px">${formatSide(activeTerms.offeredPlayerUids, activeTerms.offeredPickIds).map(x => `<li>${x}</li>`).join('')}</ul></div>
        <div class="card"><span class="micro">Recibes (${esc(rival?.short ?? 'Rival')})</span><ul class="small" style="margin:6px 0 0;padding-left:16px">${formatSide(activeTerms.requestedPlayerUids, activeTerms.requestedPickIds).map(x => `<li>${x}</li>`).join('')}</ul></div>
      </div>
      <div class="button-row" style="margin-top:10px">
        ${neg.status === 'accepted' ? `<button type="button" class="button primary" data-act="neg-confirm" data-id="${esc(neg.id)}" ${disabled}>Confirmar y Cerrar Trato</button>` : ''}
        ${neg.status === 'countered' ? `<button type="button" class="button primary" data-act="neg-accept-counter" data-id="${esc(neg.id)}" ${disabled}>Aceptar Contraoferta</button>
          <button type="button" class="button" data-act="neg-load-counter" data-id="${esc(neg.id)}" ${disabled}>Volver a Contraofertar</button>` : ''}
        ${neg.status === 'incoming' ? `<button type="button" class="button primary" data-act="neg-confirm" data-id="${esc(neg.id)}" ${disabled}>Aceptar Oferta</button>
          <button type="button" class="button" data-act="neg-load-counter" data-id="${esc(neg.id)}" ${disabled}>Contraofertar</button>` : ''}
        ${['pending', 'accepted', 'countered', 'incoming'].includes(neg.status) ? `<button type="button" class="button ghost" data-act="neg-withdraw" data-id="${esc(neg.id)}" ${disabled}>Retirarse</button>` : ''}
      </div>
    </article>`;
  }).join('')}</div>`;
}

function renderLeagueTradeBulletin(career, logos, esc){
  const history = career?.universe?.tradeHistory ?? [];
  if(!history.length){
    return '<p class="empty">Aún no se han completado intercambios en esta temporada.</p>';
  }
  const ownUid = career.manager.currentTeamUid;
  const formatAssets = (playerUids = [], pickIds = []) => [
    ...playerUids.map(u => esc(career.players?.[u]?.name ?? u)),
    ...pickIds.map(k => `<span class="tag">${esc(formatDraftPickLabel(career, k, ownUid))}</span>`)
  ].join('<br>');

  return `<div class="scroll-table"><table class="table">
    <thead><tr><th>Temporada</th><th>Franquicia A</th><th>Recibe A</th><th>Franquicia B</th><th>Recibe B</th></tr></thead>
    <tbody>${[...history].reverse().map(tr => {
      const groups = tradePlayerGroups(tr) ?? { offeredUids: tr.offeredUids ?? [], requestedUids: tr.requestedUids ?? [] };
      const teamA = career.teams?.[tr.teamUid], teamB = career.teams?.[tr.rivalUid];
      return `<tr>
        <td>${esc(seasonLabelForYear(tr.year))}</td>
        <td><span class="team-identity">${teamLogo(logos, tr.teamUid)}${esc(teamA?.name ?? tr.teamUid)}</span></td>
        <td>${formatAssets(groups.requestedUids, tr.requestedPickIds ?? [])}</td>
        <td><span class="team-identity">${teamLogo(logos, tr.rivalUid)}${esc(teamB?.name ?? tr.rivalUid)}</span></td>
        <td>${formatAssets(groups.offeredUids, tr.offeredPickIds ?? [])}</td>
      </tr>`;
    }).join('')}</tbody>
  </table></div>`;
}

export function renderTradeNegotiationCenter(model, esc){
  const { career, careerSaving, store, logos = {}, tradeCenterTab = 'proposal', tradeDesk = {} } = model;
  if(!career) return '';
  const ownUid = career.manager.currentTeamUid;
  const ownTeam = career.teams[ownUid];
  const rivals = Object.values(career.teams).filter(t => t && t.teamUid !== ownUid);
  const rivalTeam = career.teams?.[tradeDesk.rivalTeamUid] && tradeDesk.rivalTeamUid !== ownUid
    ? career.teams[tradeDesk.rivalTeamUid]
    : rivals[0];
  const disabled = careerSaving || !store ? 'disabled' : '';
  const untouchables = new Set(teamUntouchableUids(career, ownUid));

  const offeredPlayerUids = tradeDesk.offeredPlayerUids ?? [];
  const offeredPickIds = tradeDesk.offeredPickIds ?? [];
  const requestedPlayerUids = tradeDesk.requestedPlayerUids ?? [];
  const requestedPickIds = tradeDesk.requestedPickIds ?? [];

  const activeNegs = (career.universe?.tradeNegotiations ?? []).filter(n => ['pending', 'countered', 'accepted', 'incoming'].includes(n.status));
  const stance = rivalTeam ? evaluatePreliminaryStance(career, {
    rivalTeamUid: rivalTeam.teamUid,
    offeredPlayerUids,
    offeredPickIds,
    requestedPlayerUids,
    requestedPickIds
  }) : null;

  const tabBtn = (id, labelText, badge = '') => `<button type="button" class="button ${tradeCenterTab === id ? 'primary' : 'ghost'}" data-act="neg-tab" data-id="${id}">${labelText}${badge ? ` <span class="tag">${badge}</span>` : ''}</button>`;

  let body = '';
  if(tradeCenterTab === 'active'){
    body = renderActiveNegotiations(career, logos, disabled, esc);
  }else if(tradeCenterTab === 'history'){
    body = renderLeagueTradeBulletin(career, logos, esc);
  }else if(rivalTeam){
    const sumItems = (pUids, kIds) => [
      ...pUids.map(u => esc(career.players?.[u]?.name ?? u)),
      ...kIds.map(k => esc(formatDraftPickLabel(career, k, ownUid)))
    ];
    body = `<div class="stack">
      <div class="fm-rival-bar">
        <label class="field" style="min-width:260px">
          <span>Franquicia Rival</span>
          <select class="control" id="neg-rival-select">
            ${rivals.map(r => {
              const info = teamTradeNeeds(career, r.teamUid);
              return `<option value="${esc(r.teamUid)}" ${r.teamUid === rivalTeam.teamUid ? 'selected' : ''}>${esc(r.name)} (${info.record.wins}-${info.record.losses})</option>`;
            }).join('')}
          </select>
        </label>
        <div class="small">Reglamento LIDOM: solo jugadores <strong>Nativos</strong> y <strong>Picks del Draft (R1–R9)</strong> son transferibles.</div>
      </div>
      <div class="fm-trade-grid">
        ${renderTradeColumn(career, ownTeam, { side: 'own', selectedUids: offeredPlayerUids, selectedPickIds: offeredPickIds, untouchables, filters: tradeDesk.ownFilters, logos, disabled }, esc)}
        ${renderTradeColumn(career, rivalTeam, { side: 'rival', selectedUids: requestedPlayerUids, selectedPickIds: requestedPickIds, untouchables: new Set(), filters: tradeDesk.rivalFilters, logos, disabled }, esc)}
      </div>
      <section class="card fm-stance-banner is-${stance?.stance ?? 'blocked'}" aria-live="polite">
        <div class="row-head">
          <div>
            <h3 style="margin:0">${esc(stance?.label ?? 'Mesa de Negociación')}</h3>
            <p class="small" style="margin:4px 0 0">${esc(stance?.detail ?? '')}</p>
          </div>
          ${tradeDesk.counterForId ? '<span class="tag warn">Respondiendo contraoferta</span>' : ''}
        </div>
        <div class="two-col" style="margin-top:10px">
          <div><span class="micro">Tu paquete:</span><p class="small" style="margin:4px 0 0">${sumItems(offeredPlayerUids, offeredPickIds).join(' · ') || 'Ningún activo seleccionado'}</p></div>
          <div><span class="micro">Solicitas de ${esc(rivalTeam.short)}:</span><p class="small" style="margin:4px 0 0">${sumItems(requestedPlayerUids, requestedPickIds).join(' · ') || 'Ningún activo seleccionado'}</p></div>
        </div>
        <div class="button-row" style="margin-top:12px">
          <button type="button" class="button primary" data-act="neg-submit" ${disabled || stance?.stance === 'blocked' ? 'disabled' : ''}>${tradeDesk.counterForId ? 'Enviar Contraoferta Formal' : 'Enviar Oferta Formal (1–3 días)'}</button>
          <button type="button" class="button" data-act="neg-probe" ${disabled ? 'disabled' : ''}>Pedir Sugerencia / Sondear Interés</button>
          <button type="button" class="button ghost" data-act="neg-clear" ${disabled}>Limpiar Mesa</button>
        </div>
      </section>
    </div>`;
  }

  return `<section class="card fm-trade-center" aria-labelledby="fm-trade-center-title">
    <div class="row-head">
      <div>
        <h2 class="section-title" id="fm-trade-center-title" tabindex="-1" style="margin:0">Centro de Negociaciones · Estilo Football Manager</h2>
        <p class="small" style="margin:4px 0 0">Negocia jugadores nativos y picks del Draft de Novatos con respuesta diferida por calendario (1–3 días).</p>
      </div>
      <div class="fm-trade-tabs">
        ${tabBtn('proposal', 'Nueva Propuesta')}
        ${tabBtn('active', 'Negociaciones Activas', activeNegs.length ? String(activeNegs.length) : '')}
        ${tabBtn('history', 'Historial de Cambios')}
      </div>
    </div>
    <div style="margin-top:14px">${body}</div>
  </section>`;
}
