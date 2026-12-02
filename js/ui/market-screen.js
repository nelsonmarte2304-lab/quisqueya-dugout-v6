import {MARKET_POSITIONS,marketEntries,marketTeams} from '../league/player-market.js';
import {isImportPlayer} from '../league/rosters.js';
import {renderTradeNegotiationCenter} from './trade-draft-screen.js';
import {seasonLabelForYear} from '../league/calendar-seasons.js';
import {tradePlayerGroups} from '../league/trade-player-groups.js';
import {officialRosterRatings} from '../league/official-roster-ratings.js';
import {tradePlayerOvr} from '../league/trade-evaluation.js';
import {playerProfileLink} from './player-profile-screen.js';
import {positionChip,ratingBadge} from './club-ui.js';
import {teamLogo} from './team-logos.js';
import {renderPlayerAvatar} from './player-avatar.js';
import {playerHandedness,playerSecondaryPositions} from '../league/player-bt-positions.js';

function renderTradeHistory(career,esc){
  const teamUid=career.manager.currentTeamUid;
  const trades=(career.universe.tradeHistory??[]).filter(trade=>[trade.teamUid,trade.rivalUid].includes(teamUid));
  if(!trades.length)return '';
  return `<section class="card"><h2 class="section-title">Intercambios confirmados</h2>
    <div class="scroll-table"><table class="table"><thead><tr><th>Temporada</th><th>Franquicia</th><th>Entró</th><th>Salió</th></tr></thead>
    <tbody>${trades.reverse().map(trade=>{
      const {offeredUids,requestedUids}=tradePlayerGroups(trade);
      const initiated=trade.teamUid===teamUid;
      const names=uids=>uids.map(uid=>esc(career.players[uid].name)).join('<br>');
      return `<tr><td>${esc(seasonLabelForYear(trade.year))}</td><td>${esc(career.teams[initiated?trade.rivalUid:trade.teamUid].name)}</td>
        <td>${names(initiated?requestedUids:offeredUids)}</td>
        <td>${names(initiated?offeredUids:requestedUids)}</td></tr>`;
    }).join('')}</tbody></table></div></section>`;
}

function renderAiTradeHistory(career,logos,esc){
  const teamUid=career.manager.currentTeamUid;
  const trades=(career.universe.tradeHistory??[]).filter(trade=>![trade.teamUid,trade.rivalUid].includes(teamUid));
  if(!trades.length)return '';
  const names=uids=>uids.map(uid=>esc(career.players[uid]?.name??uid)).join('<br>');
  return `<section class="card"><div class="row-head"><h2 class="section-title" style="margin:0">Movimientos entre otras franquicias (IA)</h2>
    <button type="button" class="nav-link" data-act="nav" data-id="press">Ver Sitio de prensa →</button></div>
    <div class="scroll-table"><table class="table"><thead><tr><th>Temporada</th><th>Franquicia A</th><th>Recibe A</th><th>Franquicia B</th><th>Recibe B</th></tr></thead>
    <tbody>${[...trades].reverse().map(trade=>{
      const {offeredUids,requestedUids}=tradePlayerGroups(trade);
      const teamA=career.teams[trade.teamUid],teamB=career.teams[trade.rivalUid];
      return `<tr><td>${esc(seasonLabelForYear(trade.year))}</td>
        <td><span class="team-identity">${teamLogo(logos,trade.teamUid)}${esc(teamA?.name??trade.teamUid)}</span></td>
        <td>${names(requestedUids)}</td>
        <td><span class="team-identity">${teamLogo(logos,trade.rivalUid)}${esc(teamB?.name??trade.rivalUid)}</span></td>
        <td>${names(offeredUids)}</td></tr>`;
    }).join('')}</tbody></table></div></section>`;
}

function rating(value,esc){
  return Number.isInteger(value)&&value>=1&&value<=99?esc(value):'Pendiente';
}

export function renderMarketResults(career,filters,esc,saving,logos,playerPhotos={}){
  const entries=marketEntries(career,filters);
  const shown=entries.slice(0,filters.limit??36);
  const rows=shown.map(({team,player,following})=>{
    const pitching=player.listedPosition==='P';
    const profile=officialRosterRatings.profiles[player.playerUid];
    const ratings=profile?.ratings;
    const ovr=tradePlayerOvr(player.playerUid);
    const tierClass=ovr>=80?'ovr-elite':ovr>=70?'ovr-star':'ovr-base';
    const action=following?'Quitar':'Seguir';
    const bt=playerHandedness(player);
    const sec=playerSecondaryPositions(player);
    return `<article class="club-person market-person ${tierClass}">
      <div class="club-person-top"><div class="club-person-head">${renderPlayerAvatar({player,teamUid:team.teamUid,photos:playerPhotos,size:'sm'},esc)}<div>${positionChip(player.listedPosition,esc)} <span class="bt-pill">B/L: ${escape(bt.label)}</span>${sec.length?` <span class="sec-pos-chip">${escape(sec.join('/'))}</span>`:''}
        <h3>${playerProfileLink(player,esc)}</h3>
        <p class="team-identity">${teamLogo(logos,team.teamUid)}${esc(team.name)}</p></div></div>
        ${ratingBadge(ovr,esc)}</div>
      <dl class="club-mini-stats">
        <div><dt>${pitching?'Control':'Contacto'}</dt><dd>${rating(pitching?ratings?.CTL?.value:ratings?.CON?.value,esc)}</dd></div>
        <div><dt>${pitching?'Stamina':'Fildeo'}</dt><dd>${rating(pitching?ratings?.STA?.value:ratings?.FLD?.value,esc)}</dd></div>
      </dl>
      <div class="button-row"><button type="button" class="button ghost"
        data-act="market-${following?'unfollow':'follow'}" data-id="${esc(player.playerUid)}"
        aria-label="${action} a ${esc(player.name)}" aria-pressed="${following}" ${saving?'disabled':''}>${following?'En seguimiento':'Seguir'}</button>
        ${isImportPlayer(player)
          ?'<span class="tag warn">No elegible para cambio (Importado)</span>'
          :`<button type="button" class="button ghost" data-act="trade-open" data-id="${esc(player.playerUid)}"
          aria-label="Proponer cambio por ${esc(player.name)}" ${saving?'disabled':''}>Proponer cambio</button>`}</div>
    </article>`;
  }).join('');
  return `<div class="record-count" role="status" id="market-count" tabindex="-1">${entries.length} ${entries.length===1?'jugador':'jugadores'}
    ${shown.length<entries.length?` · Mostrando ${shown.length}`:''}</div>
    ${rows?`<div class="club-people-grid">${rows}</div>`:'<p class="empty">Ningún jugador coincide con estos filtros.</p>'}
    ${shown.length<entries.length?'<button type="button" class="button club-more" data-act="market-more">Mostrar más candidatos</button>':''}`;
}

export function renderMarket(model,esc){
  const {career,marketFilters:filters,rosterDirty,careerSaving,store,logos,playerPhotos={}}=model;
  if(!career)return `<section class="card"><p>Abre o crea una carrera para explorar jugadores de las otras franquicias.</p>
    <button type="button" class="button" data-act="nav" data-id="saves">Mis carreras</button></section>`;
  const teams=marketTeams(career);
  const positions=new Set(teams.flatMap(team=>team.candidatePlayerUids.map(uid=>career.players[uid]?.listedPosition)).filter(Boolean));
  const ordered=[...MARKET_POSITIONS.filter(pos=>positions.has(pos)),...[...positions].filter(pos=>!MARKET_POSITIONS.includes(pos)).sort()];
  const option=(value,label,selected)=>`<option value="${esc(value)}" ${value===selected?'selected':''}>${esc(label)}</option>`;
  return `<div class="stack">${renderTradeNegotiationCenter(model,esc)}<section class="card club-hero" aria-label="Explorar el mercado">
    <h2 class="section-title">Busca refuerzos</h2>
    <div class="filters">
      <label class="field"><span>Buscar por nombre</span><input class="control" id="market-query" data-market-filter="query" type="search" value="${esc(filters.query)}"></label>
      <label class="field"><span>Franquicia</span><select class="control" data-market-filter="teamUid">
        <option value="">Todas las rivales</option>${teams.map(team=>option(team.teamUid,team.name,filters.teamUid)).join('')}</select></label>
      <label class="field"><span>Posición</span><select class="control" data-market-filter="position">
        <option value="">Todas</option>${ordered.map(pos=>option(pos,pos,filters.position)).join('')}</select></label>
      <label class="small"><input type="checkbox" data-market-filter="watchOnly" ${filters.watchOnly?'checked':''}> Solo seguimiento</label>
    </div>
    <div class="button-row">
      <button class="button primary" type="button" data-act="save" ${rosterDirty&&store&&!careerSaving?'':'disabled'}>Guardar mercado</button>
      <button class="button ghost" type="button" data-act="nav" data-id="press">Rumores en Sitio de prensa</button>
      ${rosterDirty?'<span class="small">Cambios sin guardar</span>':''}
    </div>
  </section><section class="club-list" id="market-results" aria-label="Candidatos">
    ${renderMarketResults(career,filters,esc,careerSaving,logos,playerPhotos)}</section>${renderTradeHistory(career,esc)}${renderAiTradeHistory(career,logos,esc)}</div>`;
}
