import {playerHandedness} from '../league/player-bt-positions.js';
import {careerSeasonStats} from '../league/career-season-stats.js';
import {reentryDraftView} from '../league/reentry-draft.js';
import {REENTRY_ROUNDS,REENTRY_TURNS} from '../league/reentry-membership.js';
import {tradePlayerOvr} from '../league/trade-evaluation.js';
import {positionChip,ratingBadge} from './club-ui.js';
import {renderDraftRoundBoard,renderDraftSimControls,renderDraftTeamColumns} from './draft-room-ui.js';
import {lidomLogo,teamLogo} from './team-logos.js';

function statSummaryForPlayer(player,batMap,pitchMap,esc){
  if(player.listedPosition==='P'){
    const p=pitchMap.get(player.playerUid);
    if(!p||!p.IP)return '<span class="small">Sin innings reg.</span>';
    const era=p.ERA==null?'—':Number(p.ERA).toFixed(2);
    return `<span class="small">ERA ${esc(era)} · ${esc(p.IP)} IP · ${esc(p.K??0)} K</span>`;
  }
  const b=batMap.get(player.playerUid);
  if(!b||!b.AB)return '<span class="small">Sin turnos reg.</span>';
  const avg=b.AVG==null?'—':String(b.AVG).replace(/^0/,'');
  return `<span class="small">${esc(avg)} AVG · ${esc(b.HR??0)} HR · ${esc(b.RBI??0)} CI</span>`;
}

export function renderReentryDraft(career,escape,{archived=false,canSave=false,logos={},filters={}}){
  const state=reentryDraftView(career);
  if(!state)return '';
  const name=uid=>escape(career.teams[uid]?.name??uid);
  const short=uid=>escape(career.teams[uid]?.short??uid);
  const ownUid=career.manager.currentTeamUid;

  if(state.legacy)return `<section class="card draft-hero" aria-labelledby="reentry-title">
    <div class="team-identity">${lidomLogo(logos,{size:'lg'})}<h2 class="section-title" id="reentry-title" tabindex="-1">Draft de Reingreso</h2></div>
    <p>El Round Robin de esta carrera ya estaba en marcha al incorporar el sorteo.</p></section>`;

  if(!state.started)return archived?'':`<section class="card draft-hero reentry-hero" aria-labelledby="reentry-title">
    <span class="draft-live-pill"><span class="draft-live-dot" aria-hidden="true"></span>Gala Postemporada · ${REENTRY_ROUNDS} Rondas · ${REENTRY_TURNS} Selecciones</span>
    <div class="team-identity" style="margin-top:8px">${lidomLogo(logos,{size:'lg'})}<h2 class="hero-title" id="reentry-title" tabindex="-1">Draft de Reingreso LIDOM</h2></div>
    <p class="small" style="margin-bottom:16px">Los cuatro clubes clasificados al Round Robin seleccionan refuerzos temporales de los dos conjuntos eliminados (mínimo 3 nativos y máximo 3 importados por equipo).</p>
    <div class="reentry-turn-bar">
      ${state.teams.map((uid,i)=>`<div class="reentry-turn-chip">
        <span class="micro">Orden #${i+1}</span>
        <div class="team-identity">${teamLogo(logos,uid)}<strong>${name(uid)}</strong></div>
      </div>`).join('')}
    </div>
    <div class="button-row" style="margin-top:16px">
      <button type="button" class="button primary" data-act="reentry-start" ${canSave?'':'disabled'}>Iniciar Draft de Reingreso</button>
    </div>
  </section>`;

  const seasonStats=careerSeasonStats(career,{phase:'regular'});
  const batMap=new Map((seasonStats?.batting??[]).map(r=>[r.playerUid,r]));
  const pitchMap=new Map((seasonStats?.pitching??[]).map(r=>[r.playerUid,r]));

  const query=(filters.query??'').trim().toLowerCase();
  const posFilter=filters.position??'';
  const condFilter=filters.condition??'';
  const sortMode=filters.sort??'ovr';

  const poolSource=state.availablePool??state.choices.map(item=>({...item,legal:true,blockedReason:null}));
  const allChoices=poolSource.map(item=>({
    ...item,
    player:career.players[item.playerUid],
    ovr:tradePlayerOvr(item.playerUid)??50
  }));

  const players=allChoices.filter(item=>{
    if(query&&!item.player.name.toLowerCase().includes(query))return false;
    if(posFilter&&item.player.listedPosition!==posFilter)return false;
    if(condFilter&&item.condition!==condFilter)return false;
    return true;
  }).sort((a,b)=>{
    if(sortMode==='name')return a.player.name.localeCompare(b.player.name,'es');
    return b.ovr-a.ovr||a.player.name.localeCompare(b.player.name,'es');
  });

  const legalPlayers=players.filter(item=>item.legal);
  const positions=[...new Set(allChoices.map(i=>i.player.listedPosition))].sort();
  const myTurn=!state.complete&&state.turn===ownUid;
  const disabled=canSave?'':'disabled';
  const userProgress=state.progress.find(p=>p.teamUid===ownUid)??state.progress.find(p=>p.teamUid===state.turn)??state.progress[0];
  const importCapReached=Boolean(userProgress&&userProgress.imports>=(state.maxImports??3));

  const scheduleForBoard=(state.schedule??[]).map(slot=>({
    pickNo:slot.pickNo,
    round:slot.round,
    ownerTeamUid:slot.teamUid,
    completed:slot.completed,
    onClock:slot.onClock,
    playerName:slot.pickEntry?career.players[slot.pickEntry.playerUid]?.name:null,
    position:slot.pickEntry?career.players[slot.pickEntry.playerUid]?.listedPosition:null
  }));

  const columnsData=state.progress.map(row=>{
    const teamPicks=state.picks
      .map((pick,idx)=>({...pick,pickNo:idx+1,round:Math.floor(idx/state.teams.length)+1}))
      .filter(pick=>pick.teamUid===row.teamUid);
    return {
      teamUid:row.teamUid,
      subtitle:`${teamPicks.length}/${REENTRY_ROUNDS} · ${row.natives} N / ${row.imports} I`,
      picks:teamPicks.map(pick=>({
        round:pick.round,
        pickNo:pick.pickNo,
        playerName:career.players[pick.playerUid]?.name??pick.playerUid,
        position:career.players[pick.playerUid]?.listedPosition??'',
        originTeamUid:pick.sourceTeamUid,
        condition:pick.condition
      }))
    };
  });

  return `<div class="stack">
    <section class="card draft-hero reentry-hero" aria-labelledby="reentry-title">
      <div class="row-head">
        <div>
          <span class="draft-live-pill"><span class="draft-live-dot" aria-hidden="true"></span>${state.complete?'Sorteo Completado':`En el reloj · Ronda ${state.round} de ${REENTRY_ROUNDS} · Selección #${state.picks.length+1}`}</span>
          <div class="team-identity" style="margin-top:8px">${lidomLogo(logos,{size:'lg'})}<h2 class="section-title" id="reentry-title" tabindex="-1" style="margin:0">Draft de Reingreso · ${state.complete?'Resultados Oficiales':name(state.turn)}</h2></div>
        </div>
        <div class="reentry-progress-badge">
          <strong>${state.picks.length}/${REENTRY_TURNS}</strong>
          <span>Selecciones</span>
        </div>
      </div>

      <div class="reentry-turn-bar" role="region" aria-label="Orden de turnos de los 4 clasificados">
        ${state.progress.map(row=>{
          const onClock=!state.complete&&row.teamUid===state.turn;
          return `<div class="reentry-turn-chip ${onClock?'is-on-clock':''}">
            <div class="team-identity">${teamLogo(logos,row.teamUid)}<strong>${short(row.teamUid)}</strong></div>
            <span class="small">${row.natives} N · ${row.imports} I</span>
            ${onClock?'<span class="tag good">En el reloj</span>':''}
          </div>`;
        }).join('')}
      </div>

      ${renderDraftSimControls({
        complete:state.complete,
        archived,
        userTurn:myTurn,
        disabled,
        actions:{
          simOne:'reentry-sim-one',
          simToUser:'reentry-auto',
          simRound:'reentry-sim-round',
          simAll:'reentry-sim-all'
        }
      })}
    </section>

    <div class="draft-room-grid">
      ${renderDraftRoundBoard({
        schedule:scheduleForBoard,
        rounds:REENTRY_ROUNDS,
        career,
        logos,
        ownUid,
        esc:escape,
        activeRound:state.round
      })}

      <section class="card" aria-label="Jugadores disponibles de equipos eliminados">
        <div class="row-head">
          <h3 class="section-title">Tablero de Disponibles (${players.length})</h3>
          <span class="small">Mínimo 3 nativos · Máximo 3 importados por club</span>
        </div>
        ${userProgress?`<div class="draft-quota-banner ${importCapReached?'is-limit':''}" role="status">
          <span><strong>${name(userProgress.teamUid)}:</strong> Nativos elegidos: <strong>${userProgress.natives}/3</strong> (mínimo 3) | Importados elegidos: <strong>${userProgress.imports}/3</strong> (máximo 3)</span>
          ${importCapReached?'<span class="tag bad">Importados bloqueados · Debes elegir Nativos</span>':'<span class="tag good">Cuota en regla</span>'}
        </div>`:''}
        ${!archived&&!state.complete&&myTurn?`<form id="reentry-pick-form" class="form-line" style="margin-bottom:12px">
          <label class="field"><span>Selección rápida</span><select class="control" name="player" required ${disabled}>
            <option value="">Selecciona un refuerzo</option>
            ${legalPlayers.map(item=>`<option value="${escape(item.playerUid)}">${escape(item.player.name)} · ${escape(item.player.listedPosition)} · OVR ${item.ovr} · ${short(item.sourceTeamUid)} · ${item.condition}</option>`).join('')}
          </select></label>
          <button class="button primary" type="submit" ${disabled}>Elegir refuerzo</button>
        </form>`:''}
        <div class="filters" style="margin-bottom:12px">
          <label class="field"><span>Buscar jugador</span>
            <input class="control" type="search" data-reentry-filter="query" value="${escape(filters.query??'')}" placeholder="Nombre...">
          </label>
          <label class="field"><span>Posición</span><select class="control" data-reentry-filter="position">
            <option value="">Todas</option>
            ${positions.map(pos=>`<option value="${escape(pos)}" ${pos===posFilter?'selected':''}>${escape(pos)}</option>`).join('')}
          </select></label>
          <label class="field"><span>Condición</span><select class="control" data-reentry-filter="condition">
            <option value="">Todas</option>
            <option value="Nativo" ${condFilter==='Nativo'?'selected':''}>Nativo</option>
            <option value="Importado" ${condFilter==='Importado'?'selected':''}>Importado</option>
          </select></label>
          <label class="field"><span>Ordenar por</span><select class="control" data-reentry-filter="sort">
            <option value="ovr" ${sortMode==='ovr'?'selected':''}>Mayor OVR</option>
            <option value="name" ${sortMode==='name'?'selected':''}>Nombre</option>
          </select></label>
        </div>

        ${players.length?`<div class="scroll-table"><table class="table" aria-label="Jugadores elegibles del Draft de Reingreso">
          <thead><tr><th>Jugador</th><th>Pos</th><th>B/L</th><th>Origen</th><th>Cond.</th><th>OVR</th><th>Serie Regular</th>${!archived&&!state.complete&&myTurn?'<th>Acción</th>':''}</tr></thead>
          <tbody>${players.slice(0,80).map(item=>{
            const hand=playerHandedness(item.player);
            const blocked=!item.legal;
            return `<tr class="${blocked?'is-blocked':''}">
              <th scope="row">${escape(item.player.name)}</th>
              <td>${positionChip(item.player.listedPosition,escape)}</td>
              <td><span class="bt-chip">${escape(hand.label)}</span></td>
              <td><span class="team-identity">${teamLogo(logos,item.sourceTeamUid)}${short(item.sourceTeamUid)}</span></td>
              <td><span class="tag ${item.condition==='Importado'?'warn':'good'}">${escape(item.condition)}</span></td>
              <td>${ratingBadge(item.ovr,escape)}</td>
              <td>${statSummaryForPlayer(item.player,batMap,pitchMap,escape)}</td>
              ${!archived&&!state.complete&&myTurn?`<td>${blocked
                ?`<button type="button" class="button ghost" disabled title="${escape(item.blockedReason??'Bloqueado por cuota')}">Bloqueado</button> <span class="tag bad">${importCapReached&&item.condition==='Importado'?'Máx. 3 importados':'Cuota'}</span>`
                :`<button type="button" class="button primary" data-act="reentry-pick" data-id="${escape(item.playerUid)}" ${disabled}>Seleccionar Jugador</button>`}</td>`:''}
            </tr>`;
          }).join('')}</tbody>
        </table></div>`:'<p class="empty">Ningún refuerzo coincide con los filtros actuales.</p>'}
      </section>
    </div>

    ${renderDraftTeamColumns({
      columnsData,
      career,
      logos,
      esc:escape,
      ownUid,
      emptyLabel:'Sin refuerzos seleccionados aún'
    })}
  </div>`;
}
