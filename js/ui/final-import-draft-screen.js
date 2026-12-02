import {careerSeasonStats} from '../league/career-season-stats.js';
import {finalImportDraftView} from '../league/final-import-draft.js';
import {playerHandedness} from '../league/player-bt-positions.js';
import {tradePlayerOvr} from '../league/trade-evaluation.js';
import {positionChip,ratingBadge} from './club-ui.js';
import {renderDraftRoundBoard,renderDraftSimControls,renderDraftTeamColumns} from './draft-room-ui.js';
import {lidomLogo,teamLogo} from './team-logos.js';

function statSummaryForImport(player,batMap,pitchMap,esc){
  if(player.listedPosition==='P'){
    const p=pitchMap.get(player.playerUid);
    if(!p||!p.IP)return '<span class="small">Sin innings previos</span>';
    const era=p.ERA==null?'—':Number(p.ERA).toFixed(2);
    return `<span class="small">ERA ${esc(era)} · ${esc(p.IP)} IP · ${esc(p.K??0)} K</span>`;
  }
  const b=batMap.get(player.playerUid);
  if(!b||!b.AB)return '<span class="small">Sin turnos previos</span>';
  const avg=b.AVG==null?'—':String(b.AVG).replace(/^0/,'');
  return `<span class="small">${esc(avg)} AVG · ${esc(b.HR??0)} HR · ${esc(b.RBI??0)} CI</span>`;
}

export function renderFinalImportDraft(career,escape,{archived=false,canSave=false,logos={},filters={}}={}){
  const view=finalImportDraftView(career);
  if(!view||view.legacy||(archived&&!view.started))return '';
  const name=uid=>escape(career.teams[uid]?.name??uid);
  const short=uid=>escape(career.teams[uid]?.short??uid);
  const ownUid=career.manager.currentTeamUid;
  const own=!view.complete&&view.turn===ownUid;
  const controls=!archived&&!view.complete;
  const disabled=canSave?'':'disabled';

  if(!view.started){
    return `<section class="card draft-hero reentry-hero" aria-labelledby="final-import-draft-title">
      <span class="draft-live-pill"><span class="draft-live-dot" aria-hidden="true"></span>Serie Final · 2 Rondas · 4 Selecciones</span>
      <div class="team-identity" style="margin-top:8px">${lidomLogo(logos,{size:'lg'})}<h2 id="final-import-draft-title" class="hero-title" tabindex="-1" style="margin:0">Draft de Importados · Serie Final</h2></div>
      <p class="small" style="margin-bottom:16px">Los 2 clubes clasificados a la Serie Final seleccionan en 2 rondas refuerzos importados de los 2 equipos eliminados en el Round Robin, iniciando por el 1er lugar del Round Robin.</p>
      <div class="reentry-turn-bar">
        ${view.finalists.map((uid,idx)=>`<div class="reentry-turn-chip">
          <span class="micro">${idx===0?'1° Round Robin · Pick #1':'2° Round Robin · Pick #2'}</span>
          <div class="team-identity">${teamLogo(logos,uid)}<strong>${name(uid)}</strong></div>
        </div>`).join('')}
      </div>
      ${controls?`<div class="button-row" style="margin-top:16px">
        <button type="button" class="button primary" data-act="final-draft-start" ${disabled}>Iniciar Draft de Importados</button>
      </div>`:''}
    </section>`;
  }

  const rrStats=careerSeasonStats(career,{phase:'round-robin'});
  const batMap=new Map((rrStats?.batting??[]).map(r=>[r.playerUid,r]));
  const pitchMap=new Map((rrStats?.pitching??[]).map(r=>[r.playerUid,r]));

  const query=String(filters.query??'').trim().toLowerCase();
  const posFilter=String(filters.position??'');
  const sortMode=String(filters.sort??'ovr');

  const allChoices=(view.choices??[]).map(item=>({
    ...item,
    player:career.players[item.playerUid],
    ovr:tradePlayerOvr(item.playerUid)??50
  }));

  const players=allChoices.filter(item=>{
    if(query&&!item.player.name.toLowerCase().includes(query))return false;
    if(posFilter&&item.player.listedPosition!==posFilter)return false;
    return true;
  }).sort((a,b)=>{
    if(sortMode==='name')return a.player.name.localeCompare(b.player.name,'es');
    return b.ovr-a.ovr||a.player.name.localeCompare(b.player.name,'es');
  });

  const positions=[...new Set(allChoices.map(i=>i.player.listedPosition))].sort();
  const rounds=view.rounds??2;
  const totalPicks=view.totalPicks??4;
  const currentRound=view.round??Math.min(2,Math.floor(view.turns.length/2)+1);

  const scheduleForBoard=(view.schedule??[]).map(slot=>({
    pickNo:slot.pickNo,
    round:slot.round,
    ownerTeamUid:slot.teamUid,
    completed:slot.completed,
    onClock:slot.onClock,
    playerName:slot.turnEntry? (slot.turnEntry.playerUid===null?'Pasó el turno':career.players[slot.turnEntry.playerUid]?.name) : null,
    position:slot.turnEntry?.playerUid?career.players[slot.turnEntry.playerUid]?.listedPosition:null
  }));

  const sourceByUid=new Map((view.pool??[]).map(p=>[p.playerUid,p.sourceTeamUid]));
  const columnsData=view.finalists.map(teamUid=>{
    const teamTurns=view.turns
      .map((turn,idx)=>({...turn,pickNo:idx+1,round:Math.floor(idx/view.finalists.length)+1}))
      .filter(turn=>turn.teamUid===teamUid);
    const chosenCount=teamTurns.filter(t=>t.playerUid!==null).length;
    return {
      teamUid,
      subtitle:`${chosenCount}/${rounds} importados`,
      picks:teamTurns.map(turn=>{
        if(turn.playerUid===null){
          return {
            round:turn.round,
            pickNo:turn.pickNo,
            playerName:'Pasó el turno',
            position:'',
            passed:true,
            originLabel:'Sin selección en esta ronda'
          };
        }
        return {
          round:turn.round,
          pickNo:turn.pickNo,
          playerName:career.players[turn.playerUid]?.name??turn.playerUid,
          position:career.players[turn.playerUid]?.listedPosition??'',
          originTeamUid:sourceByUid.get(turn.playerUid)??null,
          condition:'Importado'
        };
      })
    };
  });

  return `<div class="stack">
    <section class="card draft-hero reentry-hero" aria-labelledby="final-import-draft-title">
      <div class="row-head">
        <div>
          <span class="draft-live-pill"><span class="draft-live-dot" aria-hidden="true"></span>${view.complete?'Sorteo Completado':`En el reloj · Ronda ${currentRound} de ${rounds} · Pick #${view.turns.length+1}/${totalPicks}`}</span>
          <div class="team-identity" style="margin-top:8px">${lidomLogo(logos,{size:'lg'})}<h2 id="final-import-draft-title" class="section-title" tabindex="-1" style="margin:0">Draft de Importados · Serie Final · ${view.complete?'Finalistas Listos':name(view.turn)}</h2></div>
        </div>
        <div class="reentry-progress-badge">
          <strong>${view.turns.length}/${totalPicks}</strong>
          <span>Turnos</span>
        </div>
      </div>

      <div class="reentry-turn-bar" role="region" aria-label="Finalistas del Draft de Importados">
        ${view.finalists.map((uid,idx)=>{
          const onClock=!view.complete&&view.turn===uid;
          const prog=view.progress?.find(p=>p.teamUid===uid);
          return `<div class="reentry-turn-chip ${onClock?'is-on-clock':''}">
            <div class="team-identity">${teamLogo(logos,uid)}<strong>${idx+1}° RR · ${short(uid)}</strong></div>
            <span class="small">${prog?.picks??0}/2 importados elegidos</span>
            ${onClock?'<span class="tag good">En el reloj</span>':''}
          </div>`;
        }).join('')}
      </div>

      ${renderDraftSimControls({
        complete:view.complete,
        archived,
        userTurn:own,
        disabled,
        actions:{
          simOne:'final-draft-sim-one',
          simToUser:'final-draft-auto',
          simRound:'final-draft-sim-round',
          simAll:'final-draft-sim-all'
        },
        extraButtons:controls&&own?`<button type="button" class="button ghost" data-act="final-draft-pass" ${disabled}>Pasar turno</button>`:''
      })}
    </section>

    <div class="draft-room-grid">
      ${renderDraftRoundBoard({
        schedule:scheduleForBoard,
        rounds,
        career,
        logos,
        ownUid,
        esc:escape,
        activeRound:currentRound
      })}

      <section class="card" aria-label="Importados disponibles de equipos eliminados del Round Robin">
        <div class="row-head">
          <h3 class="section-title">Importados Disponibles (${players.length})</h3>
          <span class="small">Pool de los 2 clubes eliminados en el Round Robin</span>
        </div>
        <div class="filters" style="margin-bottom:12px">
          <label class="field"><span>Buscar importado</span>
            <input class="control" type="search" data-final-draft-filter="query" value="${escape(filters.query??'')}" placeholder="Nombre...">
          </label>
          <label class="field"><span>Posición</span><select class="control" data-final-draft-filter="position">
            <option value="">Todas</option>
            ${positions.map(pos=>`<option value="${escape(pos)}" ${pos===posFilter?'selected':''}>${escape(pos)}</option>`).join('')}
          </select></label>
          <label class="field"><span>Ordenar por</span><select class="control" data-final-draft-filter="sort">
            <option value="ovr" ${sortMode==='ovr'?'selected':''}>Mayor OVR</option>
            <option value="name" ${sortMode==='name'?'selected':''}>Nombre</option>
          </select></label>
        </div>

        ${players.length?`<div class="scroll-table"><table class="table" aria-label="Importados disponibles">
          <thead><tr><th>Jugador</th><th>Pos</th><th>B/L</th><th>Equipo Origen</th><th>Cond.</th><th>OVR</th><th>Round Robin</th>${controls&&own?'<th>Acción</th>':''}</tr></thead>
          <tbody>${players.map(item=>{
            const hand=playerHandedness(item.player);
            return `<tr>
              <th scope="row">${escape(item.player.name)}</th>
              <td>${positionChip(item.player.listedPosition,escape)}</td>
              <td><span class="bt-chip">${escape(hand.label)}</span></td>
              <td><span class="team-identity">${teamLogo(logos,item.sourceTeamUid)}${name(item.sourceTeamUid)}</span></td>
              <td><span class="tag warn">Importado</span></td>
              <td>${ratingBadge(item.ovr,escape)}</td>
              <td>${statSummaryForImport(item.player,batMap,pitchMap,escape)}</td>
              ${controls&&own?`<td><button type="button" class="button primary" data-act="final-draft-pick" data-id="${escape(item.playerUid)}" aria-label="Seleccionar a ${escape(item.player.name)}" ${disabled}>Seleccionar Jugador</button></td>`:''}
            </tr>`;
          }).join('')}</tbody>
        </table></div>`:'<p class="empty">No hay importados disponibles con los filtros actuales.</p>'}
      </section>
    </div>

    ${renderDraftTeamColumns({
      columnsData,
      career,
      logos,
      esc:escape,
      ownUid,
      emptyLabel:'Sin importados seleccionados aún'
    })}
  </div>`;
}
