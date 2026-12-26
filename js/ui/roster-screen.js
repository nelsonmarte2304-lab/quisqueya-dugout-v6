import {playerOwners,playerProfileLink} from './player-profile-screen.js';
import {RULES} from '../core/rules.js';
import {rosterConditionReference,rosterReferenceCounts} from '../league/rosters.js';
import {finalImportPicks,isFinalDate,phaseRosterPicks,usesReentryRoster} from '../league/reentry-membership.js';
import {canCopyRosterProposal,isRoundRobinDate,rosterForRound,rosterPlanningCalendar,roundsForTeam} from '../league/roster-planning.js';
import {scheduleDateLabel} from '../league/regular-schedule.js';
import {injuryForDay} from '../league/injuries.js';
import {renderInjuries} from './injury-screen.js';
import {checkGamePreparation} from '../league/game-preparation.js';
import {renderGamePreparation} from './game-preparation-screen.js';
import {stadiumForGame} from '../league/stadiums.js';
import {teamForRosterDate} from '../league/reentry-membership.js';
import {careerPitcherRole,careerPitcherRoleLabel} from '../league/career-pitcher-roles.js';
import {normalizeName} from '../core/identities.js';
import {sectionNav,sectionPanel} from './club-ui.js';
import {teamLogo} from './team-logos.js';
import {clubhouseChemistry,moraleTier,playerMoraleValue,readPlayerFormBoost} from '../league/player-morale.js';
import {renderTeamMeetingTriggerCard} from './clubhouse-talks-ui.js';
import {resolveCurrentCareerDate} from '../league/fm-calendar.js';
import {playerAgeInSeason} from '../league/player-ages.js';
import {dailyRosterLimitForDate,isDoubleheaderDateForTeam} from '../league/weather-reschedule.js';
import {mondayWeeklyRosterRequirement,weeklyRosterLockStatus} from '../league/weekly-roster-gate.js';
import {playerHandedness,playerPrimaryPosition,playerSecondaryPositions} from '../league/player-bt-positions.js';
import {playerContractRole,renderRolesGuideHtml,roleMetadata} from '../league/contract-roles.js';
import {playerMedicalStatus} from '../league/medical-engine.js';
import {listDailyRosterPresets} from '../league/daily-roster-sticky.js';
import {
  BIG_ROSTER_RESERVE_MAX,
  defaultFocusForPlayer,
  formatParallelPlayerStats,
  isEligibleForParallelLeague,
  isParallelProspectReady,
  PARALLEL_FOCUSES,
  PARALLEL_ROSTER_MAX,
  parallelLeagueStandingsRows,
  parallelPlayerOvr,
  parallelPlayerPotential,
  readParallelLeagueState,
  teamBigRosterUids,
  teamParallelRosterUids
} from '../league/parallel-league.js';

const positionOrder=new Map(['P','C','1B','2B','3B','SS','LF','CF','RF','OF','DH']
  .map((position,index)=>[position,index]));
const positionRank=player=>positionOrder.get(playerPrimaryPosition(player))??positionOrder.size;

const SUMMARY_POSITION_SLOTS=[
  {key:'SP',label:'Abridores'},
  {key:'RP',label:'Relevistas'},
  {key:'C',label:'C'},
  {key:'1B',label:'1B'},
  {key:'2B',label:'2B'},
  {key:'3B',label:'3B'},
  {key:'SS',label:'SS'},
  {key:'LF',label:'LF'},
  {key:'CF',label:'CF'},
  {key:'RF',label:'RF'},
  {key:'DH',label:'DH'}
];

function rosterSummarySlotForPlayer(player,club){
  const pos=playerPrimaryPosition(player);
  if(pos==='P'){
    const contractRole=playerContractRole(player,club?.rosterContracts?.[player.playerUid]?.at(-1));
    const pitcherCode=careerPitcherRole(player.playerUid);
    if(pitcherCode==='SP'||['ace','rotacion_habitual','emergencia'].includes(contractRole)){
      return 'SP';
    }
    return 'RP';
  }
  if(['C','1B','2B','3B','SS','LF','CF','RF','DH'].includes(pos))return pos;
  if(pos==='OF')return 'LF';
  if(pos==='IF')return '2B';
  return 'DH';
}

function renderRosterPositionSummary(players,weeklySet,dailySet,club,escape,{dailyOnly=false}={}){
  const counts=Object.fromEntries(SUMMARY_POSITION_SLOTS.map(s=>[s.key,{weekly:0,daily:0,total:0}]));
  for(const player of players){
    const slot=rosterSummarySlotForPlayer(player,club);
    const bucket=counts[slot];
    if(!bucket)continue;
    bucket.total++;
    if(weeklySet.has(player.playerUid))bucket.weekly++;
    if(dailySet.has(player.playerUid))bucket.daily++;
  }
  const visibleSlots=SUMMARY_POSITION_SLOTS.filter(s=>s.key!=='DH'||counts.DH.total>0||counts.DH.weekly>0);
  return `<section class="card roster-pos-summary" aria-labelledby="roster-pos-summary-title">
    <div class="roster-pos-head">
      <div>
        <h3 id="roster-pos-summary-title" class="section-title" style="margin:0;font-size:.98rem">Distribución por posición</h3>
        <p class="small" style="margin:2px 0 0">${dailyOnly?'Conteo rápido de jugadores activos por puesto: <strong>Diario</strong>.':'Conteo rápido de jugadores activos por puesto: <strong>Semanal / Diario</strong>.'}</p>
      </div>
      <div class="roster-pos-legend" aria-label="Leyenda de colores">
        ${dailyOnly?'':'<span class="roster-pos-legend-item"><span class="roster-pos-dot is-weekly" aria-hidden="true"></span><strong>Semanal</strong></span>'}
        <span class="roster-pos-legend-item"><span class="roster-pos-dot is-daily" aria-hidden="true"></span><strong>Diario</strong></span>
      </div>
    </div>
    <div class="roster-pos-grid" role="list" aria-label="Cupos por posición${dailyOnly?' Diario':' Semanal y Diario'}">
      ${visibleSlots.map(({key,label})=>{
        const {weekly:w,daily:d}=counts[key];
        return `<div class="roster-pos-chip" role="listitem" title="${escape(label)}: ${dailyOnly?`${d} en Roster Diario`:`${w} en Roster Semanal / ${d} en Roster Diario`}">
          <span class="roster-pos-name">${escape(label)}</span>
          <div class="roster-pos-ratio">
            ${dailyOnly?'':`<strong class="rp-weekly" aria-label="${w} en semanal">${w}</strong><span class="rp-sep" aria-hidden="true">/</span>`}
            <strong class="rp-daily ${d===0?'is-zero':''}" aria-label="${d} en diario">${d}</strong>
          </div>
          <span class="roster-pos-sub" aria-hidden="true">${dailyOnly?'Diario':'Sem / Dia'}</span>
        </div>`;
      }).join('')}
    </div>
  </section>`;
}

function renderReview(review,escape){
  if(!review)return '—';
  const sources=[
    ...review.nacimientoFuentes.map(url=>[url,'Nacimiento o identidad']),
    ...review.nacionalidadFuentes.map(({fuente,evidencia})=>[fuente,evidencia]),
    ...review.condicionFuentes.map(({fuente,evidencia})=>[fuente,evidencia])
  ];
  return `<details><summary>${escape(review.paisNacimiento)}</summary>
    <p class="small">Nacionalidad publicada · ${escape(review.nacionalidadPublicada??'Por verificar')}</p>
    <ul class="small">${sources.filter(([url])=>url.startsWith('https://')).map(([url,label])=>
      `<li><a class="nav-link" href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(label)}</a></li>`
    ).join('')}</ul>
  </details>`;
}

function renderParallelLeaguePanel(career,team,logos,locked,escape){
  const pl=readParallelLeagueState(career);
  const pUids=teamParallelRosterUids(team);
  const bigCount=teamBigRosterUids(team,career.players).length;
  const rows=parallelLeagueStandingsRows(career);
  const prospects=pUids.map(uid=>career.players[uid]).filter(Boolean)
    .sort((a,b)=>parallelPlayerOvr(b)-parallelPlayerOvr(a)||a.name.localeCompare(b.name,'es'));
  const readyCount=prospects.filter(p=>isParallelProspectReady(career,p.playerUid)).length;

  return `<div class="stack">
    <section class="card club-unit" aria-labelledby="parallel-league-title">
      <div class="row-head">
        <div>
          <h2 class="section-title" id="parallel-league-title" style="margin:0">Liga Paralela · Filial de Desarrollo</h2>
          <p class="small" style="margin:4px 0 0">Los prospectos elegidos en el Draft de Novatos y jóvenes enviados aquí juegan a diario, acumulan estadísticas y aceleran su OVR hacia su POT.</p>
        </div>
        <div class="button-row">
          <span class="tag">${pUids.length} / ${PARALLEL_ROSTER_MAX} cupos</span>
          ${readyCount?`<span class="tag good">${readyCount} Listo(s) para Debutar</span>`:''}
        </div>
      </div>
      <p class="small">Roster Grande actual: <strong>${bigCount} / ${BIG_ROSTER_RESERVE_MAX}</strong> cupos disponibles para ascensos.</p>
      ${prospects.length?`<div class="club-people-grid" style="margin-top:12px">
        ${prospects.map(player=>{
          const uid=player.playerUid;
          const ovr=parallelPlayerOvr(player);
          const pot=parallelPlayerPotential(player);
          const age=playerAgeInSeason(player,career)??'—';
          const ready=isParallelProspectReady(career,uid);
          const stats=formatParallelPlayerStats(player,pl.playerStats[uid]);
          const focusId=pl.focusByUid[uid]??defaultFocusForPlayer(player);
          const availableFocuses=Object.values(PARALLEL_FOCUSES)
            .filter(f=>player.listedPosition==='P'?f.kind==='pitcher':f.kind==='batter');
          const sec=Array.isArray(player.posicionesSecundarias)&&player.posicionesSecundarias.length
            ?` · Sec: ${player.posicionesSecundarias.join('/')}`:'';
          return `<article class="club-person roster-person">
            <h4>${playerProfileLink(player,escape)} ${ready?'<span class="tag good">Listo para Debutar</span>':''}</h4>
            <p><strong>${escape(player.listedPosition)}</strong> · Edad ${escape(age)}${escape(sec)} · OVR <strong>${ovr}</strong> / POT <strong>${pot}</strong></p>
            <p class="small">${stats.isPitcher
              ?`JJ ${stats.jj} · IP ${stats.ip} · ERA ${stats.era} · K ${stats.k} · WHIP ${stats.whip}`
              :`JJ ${stats.jj} · AVG ${stats.avg} · HR ${stats.hr} · RBI ${stats.rbi} · OPS ${stats.ops}`}</p>
            <label class="field" style="margin-top:6px">
              <span class="micro">Enfoque de desarrollo</span>
              <select class="control" data-act="parallel-focus" data-id="${escape(uid)}" ${locked?'disabled':''}>
                ${availableFocuses.map(f=>`<option value="${escape(f.id)}" ${f.id===focusId?'selected':''}>${escape(f.label)}</option>`).join('')}
              </select>
            </label>
            <div class="button-row" style="margin-top:8px">
              <button type="button" class="button primary" data-act="parallel-promote" data-id="${escape(uid)}" ${locked||bigCount>=BIG_ROSTER_RESERVE_MAX?'disabled':''}>Subir al Equipo Grande</button>
            </div>
          </article>`;
        }).join('')}
      </div>`:'<p class="empty" style="margin-top:10px">No hay prospectos en la Liga Paralela todavía. Selecciona novatos en el Draft o envía jóvenes (≤ 23 años) desde la pestaña Plantilla.</p>'}
    </section>
    <section class="card" aria-labelledby="parallel-standings-title">
      <h3 class="section-title" id="parallel-standings-title">Tabla de Posiciones · Liga Paralela</h3>
      <div class="scroll-table"><table class="table">
        <thead><tr><th>Franquicia</th><th>JJ</th><th>G</th><th>P</th><th>PCT</th><th>CA</th><th>CP</th></tr></thead>
        <tbody>
          ${rows.map(r=>`<tr>
            <td><span class="team-identity">${teamLogo(logos,r.teamUid)}${escape(r.name)}</span></td>
            <td>${r.wins+r.losses}</td><td>${r.wins}</td><td>${r.losses}</td>
            <td>${r.pct.toFixed(3).replace(/^0/,'')}</td><td>${r.rs}</td><td>${r.ra}</td>
          </tr>`).join('')}
        </tbody>
      </table></div>
    </section>
  </div>`;
}

export function renderRosters({career,rosterDirty,careerSaving,store,rosterDate='',rosterCalendar=[],rosterReviewByUid=new Map(),
  readOnly=false,section='plantilla',query='',logos,selectedPreset='vs_rhp'},escape){
  if(!career)return `<section class="card">
    <p>Abre o crea una carrera para preparar los rosters de tu franquicia.</p>
    <div class="button-row">
      <button type="button" class="button primary" data-act="nav" data-id="saves">Mis carreras</button>
      <button type="button" class="button" data-act="new" ${store?'':'disabled'}>Nueva carrera</button>
    </div>
  </section>`;

  const teamUid=career.manager.currentTeamUid,original=career.teams[teamUid];
  const locked=careerSaving||readOnly;
  const rounds=roundsForTeam(rosterPlanningCalendar(career,rosterCalendar),teamUid);
  const round=rounds.find(item=>item.date===rosterDate);
  const club=teamForRosterDate(career,original,round);
  const imports=new Set(isFinalDate(round)?finalImportPicks(career).filter(pick=>pick.teamUid===teamUid).map(pick=>pick.playerUid):[]);
  const reinforcements=new Set(phaseRosterPicks(career,round).filter(pick=>pick.teamUid===teamUid&&!imports.has(pick.playerUid)).map(pick=>pick.playerUid));
  const game=round?.games.find(item=>item.homeTeamUid===teamUid||item.awayTeamUid===teamUid);
  const stadium=stadiumForGame(game);
  const team=round?rosterForRound(club,round,career):club;
  const dailyOnly=Boolean(round&&usesReentryRoster(round));
  const weekly=new Set(team.weeklyRosterUids),daily=new Set(team.dailyRosterUids);
  const weeklyLock=round&&!dailyOnly?weeklyRosterLockStatus(career,round.date):{locked:false,replaceableInjuredUids:[],weeklyUids:[]};
  const weeklyLocked=Boolean(!dailyOnly&&weeklyLock.locked);
  const weeklyCounts=rosterReferenceCounts(weekly,career.players,rosterReviewByUid);
  const dailyCounts=rosterReferenceCounts(daily,career.players,rosterReviewByUid);
  const parallelSet=new Set(teamParallelRosterUids(team));
  const players=team.candidatePlayerUids.filter(uid=>!parallelSet.has(uid)).map(uid=>career.players[uid])
    .filter(Boolean)
    .sort((a,b)=>a.name.localeCompare(b.name,'es'));
  const selection=(player,list,checked,disabled=false)=>{
    const label=list==='weekly'?'Semanal':'Diario';
    return `<input type="checkbox" id="roster-${list}-${escape(player.playerUid)}"
      data-roster-list="${list}" data-player-uid="${escape(player.playerUid)}"
      aria-label="${label} · ${escape(player.name)}" ${checked?'checked':''} ${disabled||locked?'disabled':''}>`;
  };
  const summary=(label,size,max,counts,importMax)=>`<div class="club-metric ${counts.imports>importMax?'club-warning':''}">
    <span>Roster ${label.toLowerCase()}</span><strong>${size} <small>de ${max}</small></strong>
    <meter min="0" max="${max}" value="${Math.min(size,max)}" aria-label="Cupo del roster ${label.toLowerCase()}"></meter>
    <small>Importados de referencia ${counts.imports}/${importMax} · Por verificar ${counts.unverified} · Clasificación heredada ${counts.inherited}</small>
    ${counts.imports>importMax?`<p class="small" role="status">La propuesta del roster ${label.toLowerCase()} supera el cupo de importados según las referencias disponibles.</p>`:''}
  </div>`;
  const sections=[['plantilla','Plantilla'],...(round?[['disponibilidad','Disponibilidad']]:[]),['paralela','Liga Paralela']];
  const active=sections.some(([id])=>id===section)?section:'plantilla';
  const byPosition=Map.groupBy([...players].sort((a,b)=>positionRank(a)-positionRank(b)),player=>playerPrimaryPosition(player));
  const matchSearch=player=>normalizeName(player.name+' '+player.listedPosition);
  const search=normalizeName(query);
  const rosterCards=`<section class="card club-unit" aria-labelledby="roster-players-title">
    <div class="row-head"><h2 class="section-title" id="roster-players-title">Jugadores del roster</h2>
      <label class="field"><span>Buscar en la plantilla</span><input type="search" id="roster-player-search" class="control" value="${escape(query)}"></label></div>
    <p id="roster-no-results" ${players.some(player=>matchSearch(player).includes(search))?'hidden':''}>No hay jugadores con ese nombre o posición.</p>
    ${[...byPosition.entries()].map(([position,group])=>`<section class="roster-position-group" data-roster-position-group="${escape(position)}"
      ${group.some(player=>matchSearch(player).includes(search))?'':'hidden'}>
      <h3>${escape(position??'Posición pendiente')} <span>${group.filter(player=>daily.has(player.playerUid)).length} de ${group.length} en el diario</span></h3>
      <div class="club-people-grid">${group.map(player=>{
        const review=rosterReviewByUid.get(player.playerUid);
        const {condition,source}=rosterConditionReference(player,review);
        const injured=round&&injuryForDay(club,player.playerUid,round.date,career);
        const inDaily=daily.has(player.playerUid);
        const mVal=playerMoraleValue(player);
        const mTier=moraleTier(mVal);
        const bt=playerHandedness(player);
        const sec=playerSecondaryPositions(player);
        const role=roleMetadata(playerContractRole(player,club.rosterContracts?.[player.playerUid]?.at(-1)));
        const med=round?playerMedicalStatus(club,player.playerUid,round.date,career):{status:'healthy'};
        return `<article class="club-person roster-person ${inDaily?'in-daily':''}" data-roster-player="${escape(matchSearch(player))}"
          ${matchSearch(player).includes(search)?'':'hidden'}>
          <h4>${playerProfileLink(player,escape)}${injured?' <span class="tag warn">De baja</span>':med.status==='questionable'?` <span class="med-pill questionable" title="${escape(med.label)}">Cuestionable</span>`:''}</h4>
          <p><span class="role-badge role-${escape(role.color)}">${escape(role.label)}</span> · <span class="bt-pill">B/L: ${escape(bt.label)}</span>${sec.length?` · <span class="small">Sec: ${escape(sec.join('/'))}</span>`:''}</p>
          <p>${condition}${player.listedPosition==='P'?' · '+escape(careerPitcherRoleLabel(player.playerUid)):''}${source?` · ${escape(source)}`:''}</p>
          ${(()=>{const fBoost=readPlayerFormBoost(career,player.playerUid);return `<p><span class="morale-pill morale-${mTier.code}" title="Moral individual: ${mVal}/100">Moral: ${escape(mTier.label)} (${mVal})</span>${fBoost?` <span class="form-boost-pill ${fBoost.delta>=0?'is-up':'is-down'}">${escape(fBoost.label)} (${fBoost.gamesLeft}j)</span>`:''}</p>`;})()}
          <div class="roster-membership">
            ${dailyOnly?'':`<label>${selection(player,'weekly',weekly.has(player.playerUid),weeklyLocked)} Semanal${weeklyLocked?' 🔒':''}</label>`}
            <label>${selection(player,'daily',inDaily,(!dailyOnly&&!weekly.has(player.playerUid))||(injured&&!inDaily))} Diario</label>
          </div>
          ${!readOnly&&!locked&&isEligibleForParallelLeague(player)?`<div class="button-row" style="margin-top:6px">
            <button type="button" class="button ghost" data-act="parallel-demote" data-id="${escape(player.playerUid)}" ${parallelSet.size>=PARALLEL_ROSTER_MAX?'disabled':''}>Enviar a Liga Paralela</button>
          </div>`:''}
          ${review?renderReview(review,escape):''}
        </article>`;
      }).join('')}</div>
    </section>`).join('')}
  </section>`;

  return `<div class="stack"><section class="card club-hero" aria-label="Propuesta de roster">
    <div class="row-head"><h2 class="section-title team-identity">${teamLogo(logos,teamUid)}${escape(team.name)}</h2><div class="button-row">${renderRolesGuideHtml()}${readOnly?'<span class="tag">Temporada archivada</span>':''}</div></div>
    ${readOnly?`<p class="small">Temporada ${escape(career.universe.seasonLabel)} · Solo consulta</p>`:''}
    ${rounds.length?`<label class="field"><span>Jornada para el roster</span>
      <select id="roster-date" class="control" ${careerSaving?'disabled':''}>
        ${readOnly?'':'<option value="">Propuesta sin fecha</option>'}
        ${rounds.map(item=>{
          const game=item.games.find(game=>game.homeTeamUid===teamUid||game.awayTeamUid===teamUid);
          const home=game.homeTeamUid===teamUid;
          const opponent=career.teams[home?game.awayTeamUid:game.homeTeamUid].name;
          const phase=isFinalDate(item)?'Serie Final · Juego '+item.round
            :game.gameId.startsWith('round-robin-desempate-')?'Desempate del Round Robin'
            :`${isRoundRobinDate(item)?'Round Robin · ':''}Jornada ${item.round}`;
          return `<option value="${item.date}" ${item.date===round?.date?'selected':''}>${phase} · ${scheduleDateLabel(item.date)} · ${home?'vs.':'en'} ${escape(opponent)}</option>`;
        }).join('')}
      </select>
    </label>`:''}
    ${stadium?`<p class="small"><strong>Estadio</strong> · ${escape(stadium.name)}</p>`:''}
    ${imports.size?`<p class="small"><strong>Refuerzos del Draft de Importados</strong> ·
      ${[...imports].map(uid=>escape(career.players[uid].name)).join(' · ')}</p>`:''}
    ${usesReentryRoster(round)&&reinforcements.size?`<p class="small"><strong>Refuerzos del Draft de Reingreso</strong> ·
      ${[...reinforcements].map(uid=>escape(career.players[uid].name)).join(' · ')}</p>`:''}
    ${round?(dailyOnly
      ?`<p class="small">Reglamento LIDOM (${isFinalDate(round)?'Serie Final':'Round Robin'}): En esta fase no se entrega Roster Semanal; solo entregas tu Roster Diario (hasta 28 jugadores / máx. 10 importados) directamente desde tu plantilla activa y refuerzos.</p>`
      :`<p class="small">Semana del ${scheduleDateLabel(round.week)}. El roster semanal se comparte entre sus jornadas. Si quitas un jugador del semanal, también sale de los diarios de esa semana.</p>`)
      :'<p class="small">Guarda una propuesta sin fecha o elige una jornada para planificar tu roster.</p>'}
    ${weeklyLocked?`<div class="weekly-lock-banner" role="status">
      <strong>🔒 Roster Semanal bloqueado hasta el próximo lunes</strong>
      <span>La ventana semanal cerró tras la entrega o inicio de la semana. Solo se permite sustitución médica por lesión grave (No Apto).</span>
    </div>`:''}
    ${weeklyLocked&&weeklyLock.replaceableInjuredUids.length&&!locked?`<div class="medical-swap-card">
      <strong>Sustitución Médica por Lesión Grave (1 cupo)</strong>
      <div class="form-line" style="margin-top:8px">
        <label class="field"><span>Jugador lesionado (No Apto)</span>
          <select id="medical-swap-injured" class="control">
            ${weeklyLock.replaceableInjuredUids.map(uid=>`<option value="${escape(uid)}">${escape(career.players[uid]?.name??uid)}</option>`).join('')}
          </select>
        </label>
        <label class="field"><span>Reemplazo desde la Reserva</span>
          <select id="medical-swap-replacement" class="control">
            ${players.filter(p=>!p.retired&&!weekly.has(p.playerUid)&&!injuryForDay(club,p.playerUid,round.date,career))
              .map(p=>`<option value="${escape(p.playerUid)}">${escape(p.name)} (${escape(playerPrimaryPosition(p))})</option>`).join('')}
          </select>
        </label>
        <button type="button" class="button primary" data-act="medical-weekly-swap" data-id="${escape(round.date)}">Aplicar sustitución médica</button>
      </div>
    </div>`:''}
    <div class="club-metrics">
    ${dailyOnly?'':summary('Semanal',weekly.size,RULES.weeklyRosterMax,weeklyCounts,RULES.weeklyImportsMax)}
    ${(()=>{
      const dailyMax=round?dailyRosterLimitForDate(career,round.date,teamUid):RULES.dailyRosterMax;
      const dh=round&&isDoubleheaderDateForTeam(career,round.date,teamUid);
      return summary(dh?'Diario (+1 Doble Cartelera)':'Diario',daily.size,dailyMax,dailyCounts,RULES.dailyImportsMax);
    })()}
    ${(()=>{const chem=clubhouseChemistry(career,teamUid);return `<div class="club-metric">
      <span>Química del clubhouse</span><strong>${chem.average} <small>/ 100 · ${escape(chem.tier.label)}</small></strong>
      <meter min="0" max="100" value="${chem.average}" aria-label="Química del clubhouse"></meter>
      <small>Eufóricos: ${chem.euphoricCount} · Descontentos: ${chem.unhappyCount}</small>
    </div>`;})()}
    </div>
    ${readOnly?'':`<div class="button-row" style="margin-top:12px">
      <button type="button" class="button primary" data-act="save" ${!rosterDirty||careerSaving||!store?'disabled':''}>Guardar propuesta</button>
      <button type="button" class="button" data-act="complete-rosters" ${careerSaving?'disabled':''}>Auto-completar Roster Diario</button>
      ${round&&canCopyRosterProposal(club,round)?`<button type="button" class="button" data-act="copy-roster-proposal" ${careerSaving?'disabled':''}>Copiar propuesta sin fecha</button>`:''}
      ${(()=>{const mondayGate=mondayWeeklyRosterRequirement(career,resolveCurrentCareerDate(career));
        if(!mondayGate.required)return '';
        return mondayGate.delivered
          ?'<span class="tag good">Roster semanal entregado</span>'
          :`<button type="button" class="button primary" data-act="deliver-weekly-roster" data-id="${escape(mondayGate.weekKey)}" ${careerSaving||!store?'disabled':''}>Confirmar y entregar Roster Semanal</button>`;
      })()}
      <span class="small" role="status">${careerSaving?'Guardando…':rosterDirty?'Cambios sin guardar.':'Sin cambios pendientes.'}</span>
    </div>
    ${(()=>{const presets=listDailyRosterPresets(original);const activePreset=presets.find(p=>p.id===selectedPreset)??presets[0];
      return `<div class="daily-presets-bar" role="region" aria-label="Plantillas de Roster Diario">
        <label class="field">
          <span class="micro">Plantillas de Roster Diario (vs. Derechos / vs. Zurdos)</span>
          <select id="daily-preset-select" class="control" ${careerSaving?'disabled':''}>
            ${presets.map(p=>`<option value="${escape(p.id)}" ${p.id===activePreset.id?'selected':''}>${escape(p.label)} (${p.count?`${p.count} jug.`:'Vacío'})</option>`).join('')}
          </select>
        </label>
        <div class="button-row">
          <button type="button" class="button ghost" data-act="save-daily-preset" ${careerSaving||!daily.size?'disabled':''}>Guardar configuración actual en Preset</button>
          <button type="button" class="button primary" data-act="apply-daily-preset" ${careerSaving||!activePreset.count?'disabled':''}>Aplicar Preset</button>
        </div>
      </div>`;
    })()}`}
    ${rosterReviewByUid.size?'':'<p class="small" role="status">La revisión documental no está disponible. Se muestran los datos heredados.</p>'}
  </section>
  ${renderRosterPositionSummary(players,weekly,daily,club,escape,{dailyOnly})}
  ${renderTeamMeetingTriggerCard(career,{currentDate:round?.date||resolveCurrentCareerDate(career),saving:careerSaving,canMutate:!!store&&!locked,readOnly},escape)}
  ${sectionNav('Secciones de rosters',sections,active)}
  ${sectionPanel('plantilla',active,`${round?`<section class="card">
    <div class="row-head">
      <p class="small" style="margin:0"><span class="tag ${checkGamePreparation(club,career.players,round,rosterReviewByUid,career).ready?'good':''}">${checkGamePreparation(club,career.players,round,rosterReviewByUid,career).ready?'Preparación completa':'Preparación pendiente'}</span> · Completa tu orden al bate o ajusta la rotación para esta jornada.</p>
      <div class="button-row" style="margin:0">
        <button type="button" class="button primary" data-act="nav" data-id="lineups">Ir a Lineups</button>
        <button type="button" class="button" data-act="nav" data-id="pitching">Ir a Rotación y Pitcheo</button>
      </div>
    </div>
  </section>`:''}${rosterCards}`)}
  ${round?sectionPanel('disponibilidad',active,`<section class="card">
    ${renderInjuries(club,players,round.date,{careerSaving,readOnly,career},escape)}
    <div class="button-row" style="margin-top:10px">
      <button type="button" class="button ghost" data-act="nav" data-id="pitching">Ver Carga y fatiga en Pitcheo →</button>
    </div>
  </section>`):''}
  ${sectionPanel('paralela',active,renderParallelLeaguePanel(career,original,logos,locked,escape))}
  </div>`;
}
