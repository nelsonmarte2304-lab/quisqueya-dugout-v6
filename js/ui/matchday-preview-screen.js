import {RULES} from '../core/rules.js';
import {injuryForDay} from '../league/injuries.js';
import {validateMatchdayPreview} from '../league/matchday-preview.js';
import {playerHandedness,playerPrimaryPosition} from '../league/player-bt-positions.js';
import {rosterForRound,rosterPlanningCalendar,roundsForTeam} from '../league/roster-planning.js';
import {usesReentryRoster} from '../league/reentry-membership.js';
import {rosterConditionReference,rosterReferenceCounts} from '../league/rosters.js';
import {renderSponsorBadge} from '../league/sponsors.js';
import {parkFactorsForTeam} from '../league/stadiums.js';
import {tradePlayerOvr} from '../league/trade-evaluation.js';
import {renderPlayerAvatar} from './player-avatar.js';
import {teamLogo} from './team-logos.js';

function renderStaminaMeter(stamina,esc){
  const pct=stamina?.pct??100;
  const tone=stamina?.tone??'good';
  const restLabel=stamina?.restLabel??'Descansado';
  return `<div class="matchday-stamina">
    <div class="matchday-stamina-head">
      <span>Energía / Stamina · <small class="stamina-rest-pill">${esc(restLabel)}</small></span>
      <strong>${pct}% · ${esc(stamina?.status??'Listo')}</strong>
    </div>
    <div class="matchday-stamina-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
      <span class="matchday-stamina-fill tone-${esc(tone)}" style="width:${pct}%"></span>
    </div>
  </div>`;
}

function renderStarterDuelCard(sideLabel,team,starter,career,logos,playerPhotos,esc){
  const player=starter?.playerUid?career?.players?.[starter.playerUid]:null;
  return `<article class="matchday-starter-card">
    <div class="matchday-starter-top">
      <span class="micro">${esc(sideLabel)} · ${esc(team.short)}</span>
      <span class="bt-pill">Lanza: ${esc(starter?.hand??'D')}</span>
    </div>
    <div class="matchday-starter-body">
      ${player
        ?renderPlayerAvatar({player,teamUid:team.teamUid,photos:playerPhotos,size:'md'},esc)
        :teamLogo(logos,team.teamUid)}
      <div>
        <strong>${esc(starter?.name??'Por confirmar')}</strong>
        <div class="matchday-starter-meta">
          <span class="tag">ERA ${esc(starter?.era??'—')}</span>
          <span class="tag">${starter?.wins??0}-${starter?.losses??0}</span>
          ${starter?.ovr?`<span class="tag">OVR ${starter.ovr}</span>`:''}
        </div>
      </div>
    </div>
    ${renderStaminaMeter(starter?.stamina,esc)}
  </article>`;
}

export function renderMatchdayPreview({preview,career,logos={},playerPhotos={},sponsorLogos={},selectedPos='',saving=false,canStart=true,dailyEditorOpen=false,dailyEditorFilter='all'},esc){
  if(!preview||!career){
    return `<section class="card"><p>No hay partido seleccionado para mostrar la previa.</p></section>`;
  }

  const {header,matchLineup,matchBench,eligibleDailyStarters,dailyBullpen,preloadAlerts,outOfPositionWarnings,questionableAlerts}=preview;
  const validation=validateMatchdayPreview(preview,career);
  const dailyBatterSet=new Set((preview.dailyBatterUids??[]).map(uid=>String(uid).trim()).filter(Boolean));
  const ready=validation?.ready&&canStart&&!saving;
  const ownSideLabel=preview.ownSide==='home'?'Local':'Visitante';
  const parkInfo=parkFactorsForTeam(header?.homeTeam?.teamUid??preview.homeTeam?.teamUid??career?.manager?.currentTeamUid);

  return `<div class="stack matchday-screen">
    <section class="card matchday-hero" aria-labelledby="matchday-preview-title">
      <div class="matchday-hero-top">
        <div class="matchday-badges">
          <span class="fm-phase-pill">${esc(header.stageLabel)}</span>
          <span class="tag">${esc(header.dateLabel)}</span>
          <span class="tag">${esc(header.stadium)}</span>
          ${parkInfo?`<span class="tag" title="Factor HR ${parkInfo.hrFactor} · Hits ${parkInfo.hitsFactor}">${esc(parkInfo.label)}</span>`:''}
        </div>
        ${header.homeSponsor?`<div class="matchday-sponsor">${renderSponsorBadge(header.homeSponsor,sponsorLogos,esc,{compact:true})}</div>`:''}
      </div>

      <p class="matchday-weather">${esc(header.weatherLabel)}</p>

      <div class="matchday-matchup-row">
        <div class="matchday-team-box">
          ${teamLogo(logos,header.awayTeam.teamUid,{size:'lg'})}
          <div>
            <span class="micro">Visitante</span>
            <h2 id="matchday-preview-title" tabindex="-1">${esc(header.awayTeam.name)}</h2>
            <span class="matchday-record">${header.awayTeam.wins}-${header.awayTeam.losses}</span>
          </div>
        </div>
        <div class="matchday-vs-pill" aria-hidden="true">VS</div>
        <div class="matchday-team-box is-home">
          <div>
            <span class="micro">Local</span>
            <h2>${esc(header.homeTeam.name)}</h2>
            <span class="matchday-record">${header.homeTeam.wins}-${header.homeTeam.losses}</span>
          </div>
          ${teamLogo(logos,header.homeTeam.teamUid,{size:'lg'})}
        </div>
      </div>

      <div class="matchday-duel" aria-label="Duelo anunciado de abridores">
        ${renderStarterDuelCard('Abridor Visitante',header.awayTeam,header.duel.away,career,logos,playerPhotos,esc)}
        ${renderStarterDuelCard('Abridor Local',header.homeTeam,header.duel.home,career,logos,playerPhotos,esc)}
      </div>
      ${header.umpireCrew?`<details class="matchday-umpires-card matchday-umpires-details" aria-label="Cuerpo Arbitral Oficial LIDOM">
        <summary class="matchday-umpires-head" style="cursor:pointer">
          <span class="micro">Cuerpo Arbitral · Home: <strong>${esc(header.umpireCrew.Home?.name??'')}</strong> (${esc(header.umpireCrew.Home?.tendencySummary??'')})</span>
          <span class="tag">${esc(header.umpireCrew.Home?.tendencyLabel??'Equilibrado')} ▾</span>
        </summary>
        <div class="matchday-umpires-grid" style="margin-top:8px">
          <div class="matchday-umpire-slot is-home-plate">
            <span class="umpire-pos-badge">Home</span>
            <div>
              <strong>${esc(header.umpireCrew.Home?.name??'')}</strong>
              <small class="small">${esc(header.umpireCrew.Home?.tendencySummary??'')}</small>
            </div>
          </div>
          ${['1B','2B','3B'].map(basePos=>`<div class="matchday-umpire-slot">
            <span class="umpire-pos-badge">${basePos}</span>
            <strong>${esc(header.umpireCrew[basePos]?.name??'')}</strong>
          </div>`).join('')}
        </div>
      </details>`:''}
    </section>

    <section class="card matchday-actions-bar matchday-actions-top" aria-label="Acciones rápidas del partido">
      <div class="matchday-actions-status">
        <span class="tag ${validation.ready?'good':'warn'}">${validation.ready?'Listo (9/9 + Abridor)':'Alineación incompleta'}</span>
        <span class="small">Roster Diario: <strong>${preview.dailyUids.length}</strong> inscritos · Cambios solo para hoy · no modifican ni sobrescriben tu lineup base</span>
      </div>
      <div class="button-row">
        <button type="button" class="button ghost" data-act="matchday-cancel" ${saving?'disabled':''}>Volver</button>
        <button type="button" class="button ghost" data-act="matchday-toggle-daily-editor" ${saving?'disabled':''}>${dailyEditorOpen?'Cerrar Roster Diario':'Ajustar Roster Diario'}</button>
        <button type="button" class="button ${preview.preferredMode==='sim'?'primary':''}" data-act="matchday-confirm-sim" ${ready?'':'disabled'}>Simular</button>
        <button type="button" class="button ${preview.preferredMode!=='sim'?'primary':''}" data-act="matchday-confirm-live" ${ready?'':'disabled'}>Iniciar Play by Play ▶</button>
      </div>
    </section>

    ${dailyEditorOpen?(()=>{
      const ownClub=career.teams[preview.ownTeamUid];
      const calendar=rosterPlanningCalendar(career);
      const round=roundsForTeam(calendar,preview.ownTeamUid).find(r=>r.date===preview.date);
      const proposal=round?rosterForRound(ownClub,round,career):ownClub;
      const dailyOnly=Boolean(round&&usesReentryRoster(round));
      const parallelSet=new Set(Array.isArray(ownClub.parallelRosterUids)?ownClub.parallelRosterUids:[]);
      const weeklyUids=dailyOnly
        ?(proposal.candidatePlayerUids??[]).filter(uid=>!parallelSet.has(uid))
        :(proposal.weeklyRosterUids?.length?proposal.weeklyRosterUids:(ownClub.weeklyRosterUids??[]));
      const dailySet=new Set(preview.dailyUids);
      const dailyCounts=rosterReferenceCounts(dailySet,career.players,new Map());
      const weeklyPlayers=weeklyUids
        .map(uid=>career.players[uid])
        .filter(Boolean)
        .filter(p=>{
          if(dailyEditorFilter==='batters')return p.listedPosition!=='P';
          if(dailyEditorFilter==='pitchers')return p.listedPosition==='P';
          return true;
        })
        .sort((a,b)=>Number(dailySet.has(b.playerUid))-Number(dailySet.has(a.playerUid))||a.name.localeCompare(b.name,'es'));
      return `<section class="card matchday-daily-modal" aria-labelledby="matchday-daily-modal-title">
        <div class="row-head">
          <div>
            <h3 class="section-title" id="matchday-daily-modal-title" style="margin:0">${dailyOnly?'Ajustar Roster Diario de Hoy (Plantilla Activa · Postemporada)':'Ajustar Roster Diario de Hoy (desde Roster Semanal)'}</h3>
            <p class="small">Activa o desactiva jugadores sin salir de la previa. Activos: <strong>${dailySet.size}/${RULES.dailyRosterMax}</strong> · Importados: <strong>${dailyCounts.imports}/${RULES.dailyImportsMax}</strong></p>
          </div>
          <div class="button-row">
            <button type="button" class="btn-mini ${dailyEditorFilter==='all'?'active':''}" data-act="matchday-daily-filter" data-id="all">Todos</button>
            <button type="button" class="btn-mini ${dailyEditorFilter==='batters'?'active':''}" data-act="matchday-daily-filter" data-id="batters">Bateadores</button>
            <button type="button" class="btn-mini ${dailyEditorFilter==='pitchers'?'active':''}" data-act="matchday-daily-filter" data-id="pitchers">Lanzadores</button>
            <button type="button" class="button ghost" data-act="matchday-toggle-daily-editor">Cerrar</button>
          </div>
        </div>
        <div class="matchday-daily-grid">
          ${weeklyPlayers.map(p=>{
            const active=dailySet.has(p.playerUid);
            const injured=injuryForDay(ownClub,p.playerUid,preview.date,career);
            const bt=playerHandedness(p);
            const ovr=tradePlayerOvr(p.playerUid)??65;
            const {condition}=rosterConditionReference(p);
            return `<div class="matchday-daily-item ${active?'is-active':''} ${injured?'is-injured':''}">
              <div>
                <strong>${esc(p.name)}</strong>
                <div class="lineup-player-tags">
                  <span class="tag">${esc(playerPrimaryPosition(p))}</span>
                  <span class="bt-pill">${esc(bt.label)}</span>
                  <span class="tag">OVR ${ovr}</span>
                  ${condition==='Importado'?'<span class="tag warn">Importado</span>':''}
                  ${injured?'<span class="tag bad">De baja</span>':''}
                </div>
              </div>
              <button type="button" class="button ${active?'primary':'ghost'}" data-act="matchday-toggle-daily-player" data-id="${esc(p.playerUid)}" ${saving||(injured&&!active)?'disabled':''}>${active?'Activo ✓':'Activar'}</button>
            </div>`;
          }).join('')}
        </div>
      </section>`;
    })():''}

    ${preloadAlerts.length?`<div class="alert warn"><strong>Ajustes automáticos al cargar desde tu Lineup base:</strong><ul>${preloadAlerts.map(m=>`<li>${esc(m)}</li>`).join('')}</ul></div>`:''}
    ${questionableAlerts.length?`<div class="alert warn"><strong>Alertas médicas (Cuestionables):</strong><ul>${questionableAlerts.map(a=>`<li>${esc(a.message)}</li>`).join('')}</ul></div>`:''}
    ${outOfPositionWarnings.length?`<div class="alert warn"><strong>Advertencias defensivas:</strong><ul>${outOfPositionWarnings.map(w=>`<li>${esc(w.message)}</li>`).join('')}</ul></div>`:''}
    ${!validation.ready?`<div class="alert error"><strong>Faltan requisitos para cantar Play Ball:</strong><ul>${validation.errors.map(err=>`<li>${esc(err)}</li>`).join('')}</ul></div>`:''}

    <div class="matchday-grid">
      <section class="card matchday-lineup-card" aria-labelledby="matchday-lineup-title">
        <div class="row-head">
          <div>
            <h3 class="section-title" id="matchday-lineup-title">Lineup Definitivo del Partido (1 al 9)</h3>
            <p class="small">Arrastra filas para reordenar turnos o arrastra jugadores desde la banca del Roster Diario; también puedes intercambiar posiciones (⇄).</p>
          </div>
          <span class="tag ${validation.ready?'good':'warn'}">${matchLineup.filter(s=>s.playerUid).length}/9 titulares</span>
        </div>

        <ol class="matchday-lineup-list">
          ${matchLineup.map((slot,idx)=>{
            const isSelected=selectedPos===slot.position;
            const outPos=slot.familiarity?.tier==='OUT_OF_POSITION';
            const slotUid=slot.playerUid?String(slot.playerUid).trim():'';
            const isVacant=!slotUid;
            const isInvalid=Boolean(slotUid&&!dailyBatterSet.has(slotUid));
            const benchOptions=[
              ...(slot.playerUid?[{playerUid:slot.playerUid,name:slot.name,primaryPosition:slot.primaryPosition,ovr:slot.ovr,bt:slot.bt}]:[]),
              ...matchBench
            ];
            return `<li class="matchday-lineup-row ${isSelected?'is-selected':''} ${outPos?'is-out-pos':''} ${isVacant?'is-vacant':''} ${isInvalid?'is-invalid':''}" draggable="${Boolean(slot.playerUid)&&!saving}" data-drag-kind="order" data-drop-kind="order" data-drag-index="${idx}" data-drop-index="${idx}" data-drag-pos="${esc(slot.position)}" data-drop-pos="${esc(slot.position)}" data-player-uid="${esc(slot.playerUid??'')}">
              <span class="matchday-drag-grip" aria-hidden="true" title="Arrastrar">⋮⋮</span>
              <span class="lineup-bat-num">${slot.order}</span>
              <span class="lineup-pos-pill">${esc(slot.position)}${outPos?' ⚠':''}</span>
              <div class="matchday-slot-player">
                ${slot.playerUid?`
                  <strong>${esc(slot.name)}</strong>
                  <div class="lineup-player-tags">
                    <span class="tag">OVR ${slot.ovr}</span>
                    <span class="bt-pill">${esc(slot.bt?.label??'D/D')}</span>
                    <span class="small">${esc(slot.familiarity?.label??'')}</span>
                    ${isInvalid?'<span class="tag bad">Fuera del Roster Diario</span>':''}
                    ${slot.medical?.status==='questionable'?'<span class="tag warn">Cuestionable</span>':''}
                  </div>
                `:'<span class="small">Vacante (elige del Roster Diario)</span>'}
              </div>
              <select class="control matchday-slot-select" data-matchday-slot-pos="${esc(slot.position)}" aria-label="Elegir bateador del Roster Diario para ${esc(slot.position)}" ${saving||!benchOptions.length?'disabled':''}>
                ${!slot.playerUid?'<option value="">Elegir jugador (Roster Diario)…</option>':''}
                ${benchOptions.map(opt=>`<option value="${esc(opt.playerUid)}" ${opt.playerUid===slot.playerUid?'selected':''}>${esc(opt.name)} (${esc(opt.primaryPosition)} · ${esc(opt.bt?.bateo??'D')} · OVR ${opt.ovr})</option>`).join('')}
              </select>
              <div class="lineup-order-actions">
                <button type="button" class="btn-mini" data-act="matchday-move-up" data-id="${idx}" ${saving||idx===0?'disabled':''} title="Subir en el orden">↑</button>
                <button type="button" class="btn-mini" data-act="matchday-move-down" data-id="${idx}" ${saving||idx===matchLineup.length-1?'disabled':''} title="Bajar en el orden">↓</button>
                <button type="button" class="btn-mini ${isSelected?'active':''}" data-act="matchday-select-slot" data-id="${esc(slot.position)}" ${saving?'disabled':''} title="Intercambiar posición defensiva">⇄</button>
              </div>
            </li>`;
          }).join('')}
        </ol>

        <div class="matchday-starter-picker">
          <label class="field">
            <span class="small"><strong>Abridor de Hoy (exclusivo Roster Diario)</strong></span>
            <select id="matchday-starter-select" class="control" ${saving||!eligibleDailyStarters.length?'disabled':''}>
              ${!preview.starterUid?'<option value="">Selecciona abridor del Roster Diario…</option>':''}
              ${eligibleDailyStarters.map(sp=>`<option value="${esc(sp.playerUid)}" ${sp.playerUid===preview.starterUid?'selected':''}>${esc(sp.name)} (${esc(sp.hand)} · OVR ${sp.ovr} · Stamina ${sp.stamina.pct}%)</option>`).join('')}
            </select>
          </label>
        </div>
      </section>

      <div class="stack">
        <section class="card matchday-bench-card" aria-labelledby="matchday-bench-title" data-drop-kind="bench" data-drop-bench="true">
          <div class="row-head">
            <h3 class="section-title" id="matchday-bench-title">Banca Disponible Hoy (Roster Diario)</h3>
            <span class="tag">${matchBench.length}</span>
          </div>
          ${matchBench.length?`<ul class="matchday-bench-list">
            ${matchBench.map(b=>`<li class="matchday-bench-row" draggable="${!saving}" data-drag-kind="bench" data-drop-kind="bench" data-player-uid="${esc(b.playerUid)}">
              <div class="matchday-bench-head">
                <span class="matchday-drag-grip" aria-hidden="true" title="Arrastrar a la alineación">⋮⋮</span>
                <div>
                  <strong>${esc(b.name)}</strong>
                  <div class="lineup-player-tags">
                    <span class="tag">${esc(b.primaryPosition)}${b.secondaryPositions.length?` / ${esc(b.secondaryPositions.join(','))}`:''}</span>
                    <span class="bt-pill">${esc(b.bt.label)}</span>
                    <span class="tag">OVR ${b.ovr}</span>
                    ${b.medical?.status==='questionable'?'<span class="tag warn">Cuestionable</span>':''}
                  </div>
                </div>
              </div>
              ${selectedPos?`<button type="button" class="btn-mini" data-act="matchday-assign-bench" data-id="${esc(selectedPos)}:${esc(b.playerUid)}" ${saving?'disabled':''}>→ ${esc(selectedPos)}</button>`:''}
            </li>`).join('')}
          </ul>`:'<p class="small">No quedan bateadores adicionales en la banca del Roster Diario de hoy.</p>'}
        </section>

        <section class="card matchday-bullpen-card" aria-labelledby="matchday-bullpen-title">
          <div class="row-head">
            <div>
              <h3 class="section-title" id="matchday-bullpen-title">Bullpen Disponible Hoy (Roster Diario)</h3>
              <p class="small">Relevistas activos en el Roster Diario ordenados por jerarquía con su stamina en tiempo real.</p>
            </div>
            <span class="tag">${dailyBullpen.length} brazos</span>
          </div>
          ${dailyBullpen.length?`<ul class="matchday-bullpen-list">
            ${dailyBullpen.map(rp=>`<li class="matchday-bullpen-row ${rp.canPitchToday?'':'is-unavailable'}">
              <div class="matchday-bullpen-top">
                <div class="matchday-bullpen-identity">
                  <span class="role-badge role-${esc(rp.roleColor)}">${esc(rp.roleLabel)}</span>
                  <strong>${esc(rp.name)}</strong>
                  <span class="bt-pill">${esc(rp.hand)}</span>
                  <span class="tag">OVR ${rp.ovr}</span>
                </div>
                <span class="tag ${esc(rp.availabilityTone)}">${esc(rp.availabilityLabel)}</span>
              </div>
              ${renderStaminaMeter(rp.stamina,esc)}
            </li>`).join('')}
          </ul>`:'<p class="small">No hay relevistas disponibles en el Roster Diario de hoy.</p>'}
        </section>
      </div>
    </div>

    <section class="card matchday-actions-bar" aria-label="Confirmar alineación del partido">
      <div class="matchday-actions-status">
        <span class="tag ${validation.ready?'good':'warn'}">${validation.ready?'Alineación confirmada (9/9 + Abridor)':'Alineación incompleta'}</span>
        <span class="small">Al confirmar, el juego arrancará con esta alineación sin alterar tu Lineup General.</span>
      </div>
      <div class="button-row">
        <button type="button" class="button ghost" data-act="matchday-cancel" ${saving?'disabled':''}>Volver</button>
        <button type="button" class="button ${preview.preferredMode==='sim'?'primary':''}" data-act="matchday-confirm-sim" ${ready?'':'disabled'}>Confirmar y Simular Partido</button>
        <button type="button" class="button ${preview.preferredMode!=='sim'?'primary':''}" data-act="matchday-confirm-live" ${ready?'':'disabled'}>Confirmar e Iniciar Play by Play</button>
      </div>
    </section>
  </div>`;
}
