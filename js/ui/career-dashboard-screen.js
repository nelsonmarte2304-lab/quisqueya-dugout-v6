import {scheduleDateLabel} from '../league/regular-schedule.js';
import {renderManagerProfileCard} from './manager-profile-ui.js';
import {lidomLogo,teamLogo} from './team-logos.js';

const shortcut=(id,label,primary=false)=>
  `<button type="button" class="button ${primary?'primary':''}" data-act="dashboard-link" data-id="${id}">${label}</button>`;

export function resolveDashboardShortcut(id,phase){
  const date=phase?.game?.date??'';
  if(id==='calendar'){
    return {screen:'calendar',focusId:phase?.target??'calendar-round'};
  }
  if(id==='lineup'){
    return {screen:'lineups',rosterDate:date,focusId:'lineups-title'};
  }
  if(id==='starter'){
    return {screen:'pitching',clubSection:'rotacion',rosterDate:date,focusId:'rotation-panel-title'};
  }
  return {screen:'rosters',clubSection:'plantilla',rosterDate:date,focusId:'roster-date'};
}

export function renderCareerDashboard(view,teams,escape,playLive=false,logos){
  const {phase,teamOutcome,stadium,venue,season,preparation,standings,rank,uid,standingsLabel,inbox,chemistry,board,boardState,managerProfile,mondayGate}=view;
  const teamName=uid=>escape(teams[uid]?.name??uid);
  const game=phase.game;
  const eliminated=({'regular-eliminated':'Tu equipo quedó eliminado en la serie regular.',
    'round-robin-eliminated':'Tu equipo quedó eliminado en el Round Robin.'})[teamOutcome];
  const matchup=game?`<div class="dugout-matchup">
    <strong class="team-identity">${teamLogo(logos,game.awayTeamUid)}${teamName(game.awayTeamUid)}</strong><span>vs.</span>
    <strong class="team-identity">${teamLogo(logos,game.homeTeamUid)}${teamName(game.homeTeamUid)}</strong>
    </div><p class="dugout-match-meta"><time datetime="${escape(game.date)}">${escape(scheduleDateLabel(game.date))}</time>
    ${venue?`<span>${venue}</span>`:''}</p><p class="dugout-stadium">${escape(stadium??'Estadio por confirmar')}</p>`:
    phase.champion?`<p class="dugout-stadium">Campeón · ${teamName(phase.champion)}</p>`:'';
  const prep=preparation?`<section class="card dugout-prep" aria-labelledby="dugout-prep-title">
    <div class="dugout-panel-heading"><h2 id="dugout-prep-title" class="section-title">Preparación del partido</h2>
      <span class="tag ${preparation.ready?'good':''}">${preparation.ready?'Lista para jugar':'Por completar'}</span></div>
    <dl class="dugout-prep-grid">
      <div><dt>Roster semanal</dt><dd>${preparation.weekly} jugadores</dd></div>
      <div><dt>Roster diario</dt><dd>${preparation.daily} jugadores</dd></div>
      <div><dt>Orden al bate</dt><dd>${preparation.filled}/${preparation.slots}</dd></div>
      <div><dt>Abridor</dt><dd>${escape(preparation.starter??'Sin asignar')}</dd></div>
    </dl>
    <div class="button-row">${shortcut('roster','Preparar roster',true)}${shortcut('lineup','Editar Lineup')}${shortcut('starter','Rotación Abridora')}</div>
    ${preparation.pending.length?'<ul class="dugout-pending">'+preparation.pending.map(({message})=>`<li>${escape(message)}</li>`).join('')+'</ul>':''}
    ${preparation.warnings.length?`<details class="dugout-warnings"><summary>Avisos de preparación (${preparation.warnings.length})</summary>
      <ul>${preparation.warnings.map(({message})=>`<li>${escape(message)}</li>`).join('')}</ul></details>`:''}
  </section>`:'';

  const boardSummary=board?`<span class="small"> · Directiva: <strong class="${board.confidence<=25?'tag warn':''}">${board.confidence}% (${escape(board.objectiveLabel)})</strong></span>`:'';
  const inboxAlert=boardState?.fired&&!boardState?.careerEnded
    ?`<section class="card inbox-urgent-alert unemployed-banner" aria-labelledby="dugout-inbox-alert-title">
      <div class="row-head">
        <h2 id="dugout-inbox-alert-title" class="section-title">Destitución Oficial de la Directiva</h2>
        <span class="tag warn">Estado: Desempleado / Libre</span>
      </div>
      <p><strong>${escape(boardState.firedReason||'Has sido destituido de tu club actual.')}</strong></p>
      <p class="small">No volverás automáticamente al club que te despidió. Revisa las ofertas de otras franquicias de la LIDOM para continuar tu carrera.</p>
      <div class="button-row">
        <button type="button" class="button primary" data-act="nav" data-id="management">Ver ofertas en Gerencia</button>
        <button type="button" class="button" data-act="nav" data-id="inbox">Abrir Bandeja de entrada</button>
      </div>
    </section>`
    :inbox?.urgentCount
    ?`<section class="card inbox-urgent-alert" aria-labelledby="dugout-inbox-alert-title">
      <div class="row-head">
        <h2 id="dugout-inbox-alert-title" class="section-title">Despacho urgente (${inbox.urgentCount})</h2>
        <span class="tag warn">${inbox.unreadCount} sin leer</span>
      </div>
      <p><strong>${escape(inbox.latestUrgent?.subject??'Tienes asuntos urgentes en la bandeja')}</strong></p>
      <p class="small">${escape(inbox.latestUrgent?.sender??'Oficina del club')} · Química del clubhouse: <strong>${escape(chemistry?.tier?.label??'Contento')} (${chemistry?.average??68}/100)</strong>${boardSummary}</p>
      <div class="button-row">
        <button type="button" class="button primary" data-act="nav" data-id="inbox">Abrir Bandeja de entrada</button>
        <button type="button" class="button ghost" data-act="nav" data-id="management">Directiva (${board?.confidence??68}%)</button>
      </div>
    </section>`
    :inbox?`<section class="card dugout-inbox-summary" aria-label="Resumen del despacho">
      <div class="row-head">
        <span class="small">Despacho: <strong>${inbox.unreadCount}</strong> sin leer · Química: <strong class="morale-pill morale-${chemistry?.tier?.code??'contento'}">${escape(chemistry?.tier?.label??'Contento')} (${chemistry?.average??68})</strong>${boardSummary}</span>
        <div class="button-row" style="margin-top:0">
          <button type="button" class="button ghost" data-act="nav" data-id="social">Red Social (X)</button>
          <button type="button" class="button ghost" data-act="nav" data-id="inbox">Bandeja de entrada</button>
        </div>
      </div>
    </section>`:'';

  const mondayBanner=mondayGate?.blocked
    ?`<section class="card monday-gate-alert" aria-labelledby="monday-gate-title">
      <div class="row-head">
        <h2 id="monday-gate-title" class="section-title">Entrega Obligatoria de Roster Semanal (Lunes)</h2>
        <span class="tag warn">Calendario bloqueado</span>
      </div>
      <p>Debes confirmar y entregar el Roster Semanal de <strong>${escape(mondayGate.phaseLabel)}</strong> antes de poder avanzar al martes.</p>
      <div class="button-row">
        <button type="button" class="button primary" data-act="roster-date" data-id="${escape(mondayGate.firstRoundDate)}">Preparar roster</button>
      </div>
    </section>`:'';

  const managerCard=managerProfile?renderManagerProfileCard({manager:{name:managerProfile.name},managerProfile},escape,{compact:true}):'';
  return `${mondayBanner}${inboxAlert}${managerCard}<div class="dugout-grid">
    <section class="card dugout-next" aria-labelledby="dugout-match-title">
      <p class="dugout-eyebrow">${phase.label} <span>·</span> ${escape(season)}</p>
      <h2 id="dugout-match-title">${phase.title}</h2>
      ${eliminated?`<p class="small">${eliminated} Puedes seguir los partidos de la liga en el calendario.</p>`:''}
      ${matchup}
      <div class="button-row">${playLive?'<button type="button" class="button primary" data-act="live-next">Jugar Play by Play</button>':''}
      ${shortcut('calendar','Ver en calendario',!playLive)}</div>
    </section>
    ${prep}
    <section class="card dugout-table" aria-labelledby="dugout-standings-title">
      <div class="team-identity">${lidomLogo(logos,{size:'sm'})}<h2 class="section-title" id="dugout-standings-title" style="margin:0">Clasificación</h2></div>
      <p class="dugout-caption">${standingsLabel}${rank===null?' · Pendiente de resultados':` · Tu equipo: puesto ${rank}`}</p>
      <table class="dugout-standings" aria-label="Clasificación de ${standingsLabel}">
        <thead><tr><th scope="col">Equipo</th><th scope="col" aria-label="Ganados">G</th><th scope="col" aria-label="Perdidos">P</th></tr></thead>
        <tbody>${standings.map(row=>`<tr class="${row.teamUid===uid?'dugout-my-team':''}">
          <th scope="row">${teamName(row.teamUid)}</th><td>${row.wins}</td><td>${row.losses}</td></tr>`).join('')}</tbody>
      </table>
    </section>
  </div>`;
}

