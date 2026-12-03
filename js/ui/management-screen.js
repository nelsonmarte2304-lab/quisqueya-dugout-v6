import {careerStealStrategies} from '../engine/career-steal-strategy.js';
import {normalizeName} from '../core/identities.js';
import {seasonLabelForYear,seasonYear} from '../league/calendar-seasons.js';
import {AWARD_INCENTIVE_TYPES,CONTRACT_SEASON_COUNTS,STAT_INCENTIVE_TYPES,contractEndYear,contractForYear,contractStartYear,contractYearsRemaining,
  formatIncentiveClause,payrollBudgetYears,payrollForYear} from '../league/roster-contracts.js';
import {playerContractRole,playerRoleGroup,renderRolesGuideHtml,roleMetadata,rolesForPlayer} from '../league/contract-roles.js';
import {playerPrimaryPosition} from '../league/player-bt-positions.js';
import {moraleTier,playerMoraleValue} from '../league/player-morale.js';
import {positionChip,sectionNav,sectionPanel} from './club-ui.js';
import {renderManagerProfileCard} from './manager-profile-ui.js';
import {teamLogo} from './team-logos.js';
import {computeBoardBreakdown,readBoardState} from '../league/board-expectations.js';
import {FRANCHISE_ECONOMICS,franchiseEconomics,readTeamSponsors,renderSponsorBadge,sponsorRevenueForTeam} from '../league/sponsors.js';
import {THEME_NIGHTS,TICKET_PRICE_TIERS,calculateGameBoxOffice,readTeamBoxOffice} from '../league/box-office.js';
import {INFRASTRUCTURE_FACILITIES,teamInfrastructure} from '../league/club-infrastructure.js';
import {COACHING_ROLES,coachBonusLabel,coachingPoolForCareer,teamCoachingStaff} from '../league/coaching-staff.js';
import {ROLE_PROMISE_TYPES,teamClubhouseChemistry} from '../league/clubhouse-chemistry.js';
import {resolveCurrentCareerDate} from '../league/fm-calendar.js';
import {teamMlbPermissionSummary} from '../league/mlb-permissions.js';

const money=new Intl.NumberFormat('es-DO',{style:'currency',currency:'DOP',maximumFractionDigits:0});
const salary=value=>money.format(value);

function renderOfferResponse(offer,saving,escape=x=>String(x??'')){
  const {assessment}=offer;
  const {responseTerms,counter,walkedAway,blockedYear,usedNeutral,fmBreakdown}=assessment;
  const moodMap={
    satisfecho:{label:'Agente satisfecho',cls:'good'},
    negociable:{label:'En negociación',cls:'warn'},
    exigente:{label:'Agente exigente',cls:'warn'},
    molesto:{label:'Ruptura de mesa',cls:'bad'}
  };
  const mood=moodMap[fmBreakdown?.agentMood]??moodMap.negociable;
  return `<section id="roster-offer-response" tabindex="-1" class="alert ${walkedAway?'error':blockedYear===null&&!counter?'good':'warn'}" aria-label="Respuesta a la oferta">
    <div class="row-head">
      <strong>${walkedAway?'El agente se levantó de la mesa':counter?'Contraoferta del agente':'Oferta aceptada por el jugador'}</strong>
      <span class="tag ${mood.cls}">${mood.label}</span>
    </div>
    ${walkedAway
      ?`<p style="margin-top:6px">La propuesta está demasiado lejos de sus pretensiones (${salary(fmBreakdown?.finalAsk??responseTerms.perSeasonPesos)}) o el rol prometido (${escape(fmBreakdown?.roleLabel??'')}) resulta insuficiente. Ajusta salario, rol o incentivos antes de volver a intentar.</p>`
      :`<p style="margin-top:6px">${responseTerms.seasonCount} ${responseTerms.seasonCount===1?'temporada':'temporadas'}
        desde ${seasonLabelForYear(responseTerms.startYear)} por <strong>${salary(responseTerms.perSeasonPesos)}</strong> por temporada.</p>`}
    ${fmBreakdown?`<p class="small" style="margin-top:4px">
      Rol (${escape(fmBreakdown.roleLabel)}): <strong>${fmBreakdown.roleImpactPct>0?`+${fmBreakdown.roleImpactPct}%`:`${fmBreakdown.roleImpactPct}%`}</strong> ·
      Incentivos: <strong>${fmBreakdown.incentiveOffset>0?`-${salary(fmBreakdown.incentiveOffset)}`:'Sin impacto'}</strong> ·
      Moral (${fmBreakdown.moraleVal}/100): <strong>${fmBreakdown.moraleImpactPct>0?`+${fmBreakdown.moraleImpactPct}%`:`${fmBreakdown.moraleImpactPct}%`}</strong>
    </p>`:''}
    ${usedNeutral?'<p class="small">La referencia salarial usa una valoración neutral por falta de datos de origen.</p>':''}
    ${!walkedAway?(blockedYear===null?`<button type="button" class="button primary" data-act="confirm-roster-offer" ${saving?'disabled':''}>
      ${counter?'Aceptar contraoferta':'Confirmar acuerdo'}</button>`
      :`<p>Estas condiciones superan el presupuesto de ${seasonLabelForYear(blockedYear)}.</p>`):''}
  </section>`;
}

function playerContractPanel(player,history,year,saving,escape,offer,draftClauses=null,developmentMode=false){
  const start=contractStartYear(history,year);
  const renewal=start===year+1;
  const currentRole=playerContractRole(player,history.at(-1));
  const availableRoles=rolesForPlayer(player);
  const roleMeta=roleMetadata(currentRole);
  const lastInc=history.at(-1)?.incentives;
  const isPitcher=player.listedPosition==='P';
  const statOptions=Object.values(STAT_INCENTIVE_TYPES).filter(s=>s.group===(isPitcher?'pitcher':'batter'));
  const defaultStat=statOptions[0];
  const clauses=Array.isArray(draftClauses)?draftClauses:(Array.isArray(offer?.terms?.incentives?.clauses)?offer.terms.incentives.clauses:(Array.isArray(lastInc?.clauses)?lastInc.clauses:[]));
  return `<section class="card club-unit contract-editor" aria-labelledby="contract-player-title">
    <div class="row-head">
      <div>
        <h2 id="contract-player-title" tabindex="-1" class="section-title">${escape(player.name)} · ${escape(playerPrimaryPosition(player))}</h2>
        <span class="role-badge role-${escape(roleMeta.color)}">${escape(roleMeta.label)}</span>
      </div>
      <button type="button" class="button ghost" data-act="close-roster-contract" ${saving?'disabled':''}>Cerrar ficha</button>
    </div>
    ${history.length?`<div class="scroll-table"><table class="table" aria-label="Historial de contratos">
      <thead><tr><th scope="col">Desde</th><th scope="col">Hasta</th><th scope="col">Rol</th><th scope="col">Sueldo por temporada</th><th scope="col">Incentivos</th></tr></thead>
      <tbody>${history.map(contract=>{
        const cRole=roleMetadata(playerContractRole(player,contract));
        const inc=contract.incentives;
        const incParts=[
          ...(inc?.clauses??[]).map(c=>`${formatIncentiveClause(c)}: ${salary(c.bonusPesos)}`),
          inc?.weeklyAwardBonus?`Sem: ${salary(inc.weeklyAwardBonus)}`:null,
          inc?.seasonAwardBonus?`Temp: ${salary(inc.seasonAwardBonus)}`:null,
          inc?.statMilestoneBonus?`Hito${inc.statTarget?` (${inc.statTarget})`:''}: ${salary(inc.statMilestoneBonus)}`:null
        ].filter(Boolean);
        return `<tr><td>${seasonLabelForYear(contract.startYear)}</td>
        <td>${seasonLabelForYear(contractEndYear(contract))}</td>
        <td><span class="role-badge role-${escape(cRole.color)}">${escape(cRole.label)}</span></td>
        <td>${salary(contract.perSeasonPesos)}</td>
        <td class="small">${incParts.length?escape(incParts.join(' · ')):'—'}</td></tr>`;
      }).join('')}</tbody>
    </table></div>`:'<p class="small">Sin acuerdos registrados en esta carrera.</p>'}
    ${player.retired?'<p class="small">El jugador está retirado.</p>':start===null||start>=9999
      ?'<p class="small">La próxima temporada ya está cubierta por un acuerdo.</p>':`
    <form id="roster-contract-form" class="form-line">
      <p class="small">${renewal?'Inicio de la renovación':'Inicio del contrato'} · ${seasonLabelForYear(start)}</p>
      <label class="field"><span>Rol en plantilla</span><select class="control" name="rolContrato" ${saving?'disabled':''}>
        ${availableRoles.map(r=>`<option value="${escape(r.id)}" ${(offer?.terms.rolContrato??currentRole)===r.id?'selected':''}>${escape(r.label)}</option>`).join('')}
      </select></label>
      <label class="field"><span>Duración</span><select class="control" name="seasonCount" ${saving?'disabled':''}>
        ${CONTRACT_SEASON_COUNTS.filter(count=>start+count<=9999).map(count=>
          `<option value="${count}" ${offer?.terms.seasonCount===count?'selected':''}>${count} ${count===1?'temporada':'temporadas'}</option>`).join('')}
      </select></label>
      <label class="field"><span>Sueldo por temporada en RD$</span><input class="control" type="number"
        name="perSeasonPesos" min="1" max="${Number.MAX_SAFE_INTEGER}" step="1" required
        value="${offer?.terms.perSeasonPesos??''}" ${saving?'disabled':''}></label>
      <details class="contract-incentives-box" open>
        <summary>Incentivos negociables por rendimiento (${clauses.length} ${clauses.length===1?'cláusula':'cláusulas'})</summary>
        ${clauses.length?`<ul class="incentive-clause-list" aria-label="Cláusulas de incentivo agregadas">
          ${clauses.map((c,idx)=>`<li class="incentive-clause-chip">
            <span><strong>${escape(formatIncentiveClause(c))}</strong> · ${salary(c.bonusPesos)}</span>
            <button type="button" class="btn-mini" data-act="contract-incentive-remove" data-id="${idx}" ${saving?'disabled':''} aria-label="Quitar incentivo">✕</button>
          </li>`).join('')}
        </ul>`:'<p class="small" style="margin:6px 0">Sin cláusulas agregadas todavía. Elige una meta estadística o un premio individual abajo.</p>'}
        <div class="incentive-builder-row">
          <label class="field"><span>Tipo de incentivo</span>
            <select class="control" id="incentive-clause-type" name="incentiveClauseType" ${saving?'disabled':''}>
              <optgroup label="Metas Estadísticas (${isPitcher?'Pitchers':'Bateadores'})">
                ${statOptions.map(s=>`<option value="stat:${escape(s.id)}">${escape(s.label)}</option>`).join('')}
              </optgroup>
              <optgroup label="Premios Individuales">
                ${Object.values(AWARD_INCENTIVE_TYPES).map(a=>`<option value="award:${escape(a.id)}">${escape(a.label)}</option>`).join('')}
              </optgroup>
            </select>
          </label>
          <label class="field" id="incentive-target-wrap"><span>Meta (<span id="incentive-target-unit">${escape(defaultStat.unit)}</span>)</span>
            <input class="control" id="incentive-stat-target" name="incentiveStatTarget" type="number" min="1" max="500" step="1" list="incentive-stat-presets" value="${defaultStat.defaultTarget}" ${saving?'disabled':''}>
            <datalist id="incentive-stat-presets">
              ${defaultStat.presets.map(v=>`<option value="${v}">${v}+ ${escape(defaultStat.unit)}</option>`).join('')}
            </datalist>
          </label>
          <label class="field"><span>Bono (RD$)</span>
            <input class="control" id="incentive-bonus-amount" name="incentiveBonusAmount" type="number" min="5000" step="5000" value="100000" ${saving?'disabled':''}>
          </label>
          <div class="field" style="justify-content:flex-end">
            <button type="button" class="button" data-act="contract-incentive-add" ${saving?'disabled':''}>+ Agregar incentivo</button>
          </div>
        </div>
      </details>
      <div class="button-row">
        <button type="submit" class="button primary" value="negotiate" ${saving?'disabled':''}>Enviar oferta al agente</button>
        ${developmentMode?`<button type="submit" class="button ghost" ${saving?'disabled':''}>${renewal?'Registrar renovación':'Registrar contrato'}</button>`:''}
      </div>
    </form>
    ${offer?renderOfferResponse(offer,saving,escape):''}`}
  </section>`;
}

function renderPayroll(payroll,year,saving){
  return `<section class="card" aria-labelledby="payroll-title">
    <h2 id="payroll-title" class="section-title">Presupuesto de nómina</h2>
    <p class="small">Los límites son opcionales. Cada acuerdo se comprueba en todas las temporadas que abarca.</p>
    <div class="scroll-table"><table class="table" aria-label="Nómina por temporada">
      <thead><tr><th scope="col">Temporada</th><th scope="col">Comprometido</th><th scope="col">Límite</th><th scope="col">Disponible</th></tr></thead>
      <tbody>${payroll.map(({year:period,committed,limit,available})=>{
        return `<tr><th scope="row">${seasonLabelForYear(period)}${period===year?' · Actual':''}</th>
          <td>${salary(committed)}</td><td>${limit===undefined?'Sin límite':salary(limit)}</td>
          <td>${limit===undefined?'—':salary(available)}</td></tr>`;
      }).join('')}</tbody>
    </table></div>
    <form id="payroll-budget-form" class="form-line">
      <label class="field"><span>Temporada del presupuesto</span><select class="control" name="year" ${saving?'disabled':''}>
        ${payroll.map(({year:period})=>`<option value="${period}">${seasonLabelForYear(period)}</option>`).join('')}
      </select></label>
      <label class="field"><span>Límite de nómina en RD$</span><input class="control" type="number"
        name="limit" min="0" step="1" max="${Number.MAX_SAFE_INTEGER}" required ${saving?'disabled':''}></label>
      <div class="button-row">
        <button type="submit" class="button" ${saving?'disabled':''}>Fijar límite</button>
        <button type="submit" class="button ghost" value="remove" formnovalidate ${saving?'disabled':''}>Quitar límite</button>
      </div>
    </form>
  </section>`;
}

export const contractFilters=Object.freeze({
  '':'Todos los jugadores',
  expiring:'Vencen sin renovación',
  uncovered:'Sin contrato vigente'
});

export function matchesContractFilter(nameAndPosition,kind,query,filter){
  return nameAndPosition.includes(query)&&(!filter||kind===filter);
}

function payrollSnapshot(team,year){
  const committed=payrollForYear(team,year);
  const limit=team.payrollBudgets?.[year];
  return {year,committed,limit,available:limit===undefined?null:BigInt(limit)-committed};
}

function contractRow(player,history,year){
  const current=contractForYear(history,year);
  const renewal=history.some(contract=>contract.startYear>year);
  const expires=current&&contractEndYear(current)===year&&!renewal;
  const kind=!current?'uncovered':expires?'expiring':'covered';
  const status=current
    ?renewal?'Renovación registrada':expires?'Vence esta temporada':'Vigente'
    :renewal?'Próximo contrato registrado':history.length?'Vencido':'Sin contrato registrado';
  const roleId=playerContractRole(player,current??history.at(-1));
  const role=roleMetadata(roleId);
  const group=role.group||playerRoleGroup(player);
  const yearsLeft=contractYearsRemaining(history,year);
  const moral=playerMoraleValue(player);
  const mTier=moraleTier(moral);
  return {player,current,kind,status,roleId,role,group,yearsLeft,moral,mTier,nameAndPosition:normalizeName(player.name+' '+player.listedPosition)};
}

function renderSummary(team,season,rows,payroll,{dirty,saving,store,logos},escape){
  const covered=rows.filter(row=>row.current).length;
  const expiring=rows.filter(row=>row.kind==='expiring').length;
  return `<section class="card club-hero management-heading" aria-label="Resumen de gerencia">
    <h2 class="section-title team-identity">${teamLogo(logos,team.teamUid)}${escape(team.name)}</h2>
    <p class="management-season">Temporada ${escape(season)}</p>
    <dl class="management-summary">
      <div><dt>Jugadores de la franquicia</dt><dd data-summary="players">${rows.length}</dd></div>
      <div><dt>Con contrato vigente</dt><dd data-summary="covered">${covered} de ${rows.length}</dd>
        <dd class="management-detail"><strong data-summary="expiring">${expiring}</strong> ${expiring===1?'vence':'vencen'} sin renovación</dd></div>
      <div><dt>Nómina comprometida</dt><dd data-summary="committed">${salary(payroll.committed)}</dd>
        <dd class="management-detail">${payroll.limit===undefined?'Sin límite de nómina':'Límite · '+salary(payroll.limit)}</dd></div>
      <div><dt>Disponible de nómina</dt><dd data-summary="available">${payroll.available===null?'Sin límite':salary(payroll.available)}</dd></div>
    </dl>
    <nav class="management-navigation" aria-label="Operaciones de gerencia">
      <button type="button" class="button" data-act="nav" data-id="market">Mercado de jugadores</button>
      <button type="button" class="button" data-act="nav" data-id="agency">Agencia libre</button>
      <button type="button" class="button" data-act="nav" data-id="draft">Draft de Novatos 2026</button>
    </nav>
    <div class="button-row">
      <button type="button" class="button primary" data-act="save" ${!dirty||saving||!store?'disabled':''}>Guardar gerencia</button>
      ${covered<rows.length?`<button type="button" class="button" data-act="generate-default-contracts" ${saving||!store?'disabled':''}>Generar sueldos base faltantes</button>`:''}
      <span class="small" role="status">${saving?'Guardando…':dirty?'Cambios sin guardar.':'Sin cambios pendientes.'}</span>
    </div>
  </section>`;
}

function renderDirectorStrategySection(career,escape){
  const board=readBoardState(career);
  const b=computeBoardBreakdown(career);
  const ownUid=career.manager?.currentTeamUid;
  const team=career.teams?.[ownUid];
  const chem=teamClubhouseChemistry(career,ownUid);
  const rosterPlayers=(team?.candidatePlayerUids??[]).map(u=>career.players?.[u]).filter(p=>p&&!p.retired).sort((a,b)=>a.name.localeCompare(b.name,'es'));
  return `<div class="stack"><section class="card" aria-labelledby="director-strategy-title">
    <h2 id="director-strategy-title" class="section-title">Relación con la Directiva y Dirección Técnica</h2>
    <p class="small">Lineamientos institucionales de la gerencia. Las decisiones tácticas de terreno (como la estrategia de robos) se ajustan en <strong>Lineups</strong>.</p>
    <dl class="management-summary" style="margin-top:10px">
      <div><dt>Mandato principal</dt><dd>${escape(board.objectiveLabel)}</dd></div>
      <div><dt>Respaldo actual</dt><dd>${b.confidence}% (${escape(b.status.label)})</dd></div>
      <div><dt>Cumplimiento financiero</dt><dd>${b.payrollOk?'Dentro de presupuesto':'Nómina excedida'}</dd></div>
    </dl>
    <div class="button-row" style="margin-top:12px">
      <button type="button" class="button ghost" data-act="nav" data-id="lineups">Configurar táctica ofensiva en Lineups →</button>
    </div>
  </section>
  <section class="card" aria-labelledby="clubhouse-chemistry-title">
    <div class="row-head">
      <h2 id="clubhouse-chemistry-title" class="section-title">Química de Vestuario y Promesas de Rol</h2>
      <span class="tag ${chem.score>=62?'good':'warn'}">Química ${chem.score}/100 · ${escape(chem.label)}</span>
    </div>
    <p class="small">Los capitanes veteranos estabilizan a los jóvenes. Cumplir las promesas de rol sube la moral; incumplirlas genera quejas en el vestuario.</p>
    <p class="small" style="margin-top:6px"><strong>Capitanes:</strong> ${chem.captains.length?chem.captains.map(c=>escape(c.name)).join(' · '):'Sin capitanes veteranos (≥ 30 años)'}</p>
    ${chem.promises.length?`<div class="sponsor-grid" style="margin-top:10px">${chem.promises.map(pr=>`<article class="sponsor-card">
      <div class="sponsor-card-body">
        <strong>${escape(pr.name)}</strong>
        <span class="tag ${pr.status==='FULFILLED'?'good':pr.status==='BROKEN'?'warn':''}">${pr.status==='FULFILLED'?'Cumplida':pr.status==='BROKEN'?'Incumplida':'En seguimiento'}</span>
        <p class="small">Rol prometido: ${escape(pr.roleLabel)}</p>
      </div>
    </article>`).join('')}</div>`:'<p class="small" style="margin-top:8px">Sin promesas de rol activas.</p>'}
    <form class="form-line" data-act-form="make-role-promise" style="margin-top:12px">
      <label class="field"><span>Pelotero</span><select class="control" name="playerUid">${rosterPlayers.map(p=>`<option value="${escape(p.playerUid)}">${escape(p.name)} (${escape(p.listedPosition)})</option>`).join('')}</select></label>
      <label class="field"><span>Promesa de rol</span><select class="control" name="role">${Object.values(ROLE_PROMISE_TYPES).map(r=>`<option value="${escape(r.id)}">${escape(r.label)}</option>`).join('')}</select></label>
      <button type="submit" class="button primary">Hacer promesa de rol</button>
    </form>
  </section></div>`;
}

function renderBoardSection(career,saving,canMutate,logos,escape){
  const board=readBoardState(career);
  const b=computeBoardBreakdown(career);
  const meterClass=`board-level-${b.status.code}`;
  return `<section class="card board-confidence-card" aria-labelledby="board-confidence-title">
    <div class="row-head">
      <div>
        <span class="micro">Expectativas de la Directiva · ${escape(career.universe.seasonLabel)}</span>
        <h2 id="board-confidence-title" class="section-title">Confianza de la Directiva: ${b.confidence}%</h2>
      </div>
      <span class="tag ${b.confidence<=25?'warn':'good'}">${escape(b.status.label)}</span>
    </div>
    <div class="board-meter" role="progressbar" aria-label="Confianza de la Directiva" aria-valuenow="${b.confidence}" aria-valuemin="0" aria-valuemax="100">
      <div class="board-meter-fill ${meterClass}" style="width:${b.confidence}%"></div>
    </div>
    <dl class="management-summary" style="margin-top:12px">
      <div><dt>Objetivo de temporada</dt><dd>${escape(b.objectiveLabel)}</dd></div>
      <div><dt>Récord actual</dt><dd>${b.wins}-${b.losses}${b.rank?` (Puesto ${b.rank})`:''}</dd></div>
      <div><dt>Límite de nómina</dt><dd>${b.payrollOk?'Respetado':'Excedido'}</dd></div>
      <div><dt>Entusiasmo fanaticada</dt><dd>${b.fansPulse}/100</dd></div>
    </dl>
    ${board.fired&&!board.careerEnded?`<div class="inbox-urgent-alert unemployed-banner" style="margin-top:14px">
      <div class="row-head">
        <h3>Destitución oficial en ${escape(career.teams[board.firedFromTeamUid]?.name??'tu club')}</h3>
        <span class="tag warn">Desempleado / Libre</span>
      </div>
      <p class="small">${escape(board.firedReason)}</p>
      <p class="small"><strong>Ofertas disponibles para continuar tu carrera en LIDOM:</strong></p>
      <div class="board-offer-grid">
        ${board.jobOffers.map(o=>`<div class="card soft">
          <div class="team-identity">${teamLogo(logos,o.teamUid)}<strong>${escape(o.teamName)}</strong></div>
          <p class="small">Objetivo: ${escape(o.objectiveLabel)} · Confianza inicial ${o.startingConfidence}%</p>
          <button type="button" class="button primary" data-act="board-accept-offer" data-id="${escape(o.teamUid)}" ${saving||!canMutate?'disabled':''}>Aceptar dirección</button>
        </div>`).join('')}
      </div>
      <div class="button-row" style="margin-top:10px">
        <button type="button" class="button ghost" data-act="board-end-career" ${saving||!canMutate?'disabled':''}>Finalizar partida aquí</button>
      </div>
    </div>`:board.careerEnded?'<div class="banner" style="margin-top:12px"><strong>Carrera finalizada</strong> tras la destitución de la directiva. Puedes iniciar una nueva carrera desde Mis carreras.</div>':''}
  </section>`;
}

function renderSponsorsSection(career,team,sponsorLogos,saving,canMutate,logos,escape){
  const econ=franchiseEconomics(team.teamUid);
  const sponsors=readTeamSponsors(team);
  const sponsorTotal=sponsorRevenueForTeam(team);
  const ticketTotal=team.ticketRevenuePesos??0;
  const hierarchy=Object.entries(FRANCHISE_ECONOMICS)
    .sort((a,b)=>a[1].tierRank-b[1].tierRank)
    .map(([uid,info])=>({uid,info,club:career.teams[uid]}))
    .filter(row=>row.club);
  return `<div class="stack">
    <section class="card" aria-labelledby="finance-profile-title">
      <div class="row-head">
        <div>
          <span class="micro">Estructura Económica · Tier #${econ.tierRank}</span>
          <h2 id="finance-profile-title" class="section-title">${escape(econ.profileTitle)}</h2>
          <p class="small" style="margin:0">${escape(econ.backing)}</p>
        </div>
        <span class="tag good">${Math.round(econ.factor*100)}% del tope</span>
      </div>
      <dl class="management-summary" style="margin-top:12px">
        <div><dt>Tope institucional</dt><dd>${salary(econ.baseBudgetPesos)}</dd></div>
        <div><dt>Aporte patrocinadores</dt><dd>${salary(sponsorTotal)}</dd></div>
        <div><dt>Taquilla acumulada</dt><dd>${salary(ticketTotal)}</dd></div>
        <div><dt>Taquilla base / juego</dt><dd>${salary(econ.ticketPerHomeGamePesos)}</dd></div>
      </dl>
    </section>

    ${(()=>{
      const boxCfg=readTeamBoxOffice(team);
      const nextHome=career.universe?.rosterCalendar
        ?.flatMap(d=>d.games.map(g=>({...g,date:d.date})))
        ?.find(g=>g.homeTeamUid===team.teamUid&&!(career.universe?.games??[]).some(res=>res.date===g.date&&res.season===career.universe.seasonLabel&&res.match?.teams?.home?.teamUid===team.teamUid&&res.match?.teams?.away?.teamUid===g.awayTeamUid));
      const preview=nextHome?calculateGameBoxOffice(career,nextHome):calculateGameBoxOffice(career,{homeTeamUid:team.teamUid,awayTeamUid:Object.keys(career.teams).find(u=>u!==team.teamUid)??'team_licey'});
      const oppName=career.teams[preview.awayTeamUid]?.name??preview.awayTeamUid;
      const lastBox=team.lastBoxOffice;
      return `<section class="card" aria-labelledby="box-office-title">
        <div class="row-head">
          <div>
            <span class="micro">Estadio y Taquilla · ${escape(preview.stadiumName)}</span>
            <h2 id="box-office-title" class="section-title">Taquilla, Precios y Noches Temáticas</h2>
          </div>
          <span class="tag ${preview.hostileCrowdActive?'warn':'good'}">${preview.occupancyPct}% ocupación proyectada</span>
        </div>
        <p class="small">Ajusta el nivel de boletas y activa Noches Temáticas. Con más de 90% de ocupación, la presión del estadio reduce el control de los relevistas visitantes.</p>
        <div class="form-line" style="margin-top:10px">
          <div class="field"><span>Nivel de precios</span>
            <div class="button-row" role="group" aria-label="Nivel de precios de taquilla">
              ${Object.values(TICKET_PRICE_TIERS).map(tier=>`<button type="button" class="button ${boxCfg.priceTier===tier.id?'primary':''}"
                data-act="box-office-price" data-id="${escape(tier.id)}" aria-pressed="${boxCfg.priceTier===tier.id}" ${!canMutate||saving?'disabled':''}
                title="${escape(tier.description)}">${escape(tier.label)}</button>`).join('')}
            </div>
          </div>
          <div class="field"><span>Noche Temática</span>
            <div class="button-row" role="group" aria-label="Noche temática de taquilla">
              ${Object.values(THEME_NIGHTS).map(theme=>`<button type="button" class="button ${boxCfg.themeNight===theme.id?'primary':''}"
                data-act="box-office-theme" data-id="${escape(theme.id)}" aria-pressed="${boxCfg.themeNight===theme.id}" ${!canMutate||saving?'disabled':''}
                title="${escape(theme.description)}">${escape(theme.label)}</button>`).join('')}
            </div>
          </div>
        </div>
        <dl class="management-summary" style="margin-top:12px">
          <div><dt>Próximo rival local</dt><dd>${escape(oppName)} · ${escape(preview.rivalryLabel)}</dd></div>
          <div><dt>Asistencia proyectada</dt><dd>${preview.attendance.toLocaleString('es-DO')} / ${preview.capacity.toLocaleString('es-DO')}</dd></div>
          <div><dt>Ingreso neto proyectado</dt><dd>${salary(preview.netRevenuePesos)}${preview.promoCostPesos?` <small>(promo -${salary(preview.promoCostPesos)})</small>`:''}</dd></div>
          <div><dt>Efecto en bullpen visitante</dt><dd>${preview.hostileCrowdActive?'Activo (>90% · -control relevistas)':'Normal (≤90%)'}</dd></div>
        </dl>
        ${lastBox?`<p class="small" style="margin-top:8px"><strong>Último juego en casa:</strong> ${lastBox.attendance.toLocaleString('es-DO')} aficionados (${lastBox.occupancyPct}%) · ${escape(lastBox.rivalryLabel)} · Neto ${salary(lastBox.netRevenuePesos)}</p>`:''}
      </section>`;
    })()}

    <section class="card" aria-labelledby="sponsors-manage-title">
      <div class="row-head">
        <h2 id="sponsors-manage-title" class="section-title">Patrocinadores de ${escape(team.name)} (${sponsors.length})</h2>
        <span class="tag">${salary(sponsorTotal)} / temp.</span>
      </div>
      <p class="small">Los ingresos por patrocinio y taquilla se suman directamente al presupuesto disponible de tu franquicia.</p>
      <div class="sponsor-grid">
        ${sponsors.map(sp=>`<article class="card soft sponsor-card">
          <div class="row-head">
            ${renderSponsorBadge(sp,sponsorLogos,escape)}
            <strong>${salary(sp.annualContributionPesos)}</strong>
          </div>
          <div class="button-row" style="margin-top:10px">
            <label class="button ghost sponsor-upload-label">
              <span>${sponsorLogos[sp.id]?'Cambiar logo':'Subir logo'}</span>
              <input type="file" data-sponsor-logo="${escape(sp.id)}" accept="image/png,image/jpeg,image/webp" hidden ${saving?'disabled':''}>
            </label>
            <button type="button" class="button ghost" data-act="sponsor-remove" data-id="${escape(sp.id)}" ${!canMutate||saving?'disabled':''}>Retirar</button>
          </div>
        </article>`).join('')}
      </div>
      <form id="sponsor-add-form" class="form-line" style="margin-top:14px">
        <label class="field"><span>Nombre del patrocinador</span>
          <input class="control" name="name" maxlength="60" required placeholder="Ej. Cervecería / Banco..." ${saving?'disabled':''}>
        </label>
        <label class="field"><span>Categoría</span>
          <select class="control" name="tier" ${saving?'disabled':''}>
            <option value="Principal">Principal</option>
            <option value="Oficial">Oficial</option>
            <option value="Comercial">Comercial</option>
          </select>
        </label>
        <label class="field"><span>Aporte anual en RD$</span>
          <input class="control" name="amount" type="number" min="100000" max="50000000" step="50000" required value="2500000" ${saving?'disabled':''}>
        </label>
        <button type="submit" class="button primary" ${!canMutate||saving?'disabled':''}>Agregar patrocinador</button>
      </form>
    </section>

    <section class="card" aria-labelledby="infra-title">
      <h2 id="infra-title" class="section-title">Infraestructura del Club</h2>
      <p class="small">Invierte excedentes del presupuesto en instalaciones permanentes que mejoran el desarrollo, la recuperación y el rendimiento en casa.</p>
      <div class="sponsor-grid">
        ${INFRASTRUCTURE_FACILITIES.map(f=>{
          const levels=teamInfrastructure(team);
          const lvl=levels[f.id]??0;
          const nextCost=lvl<f.maxLevel?f.costs[lvl+1]:null;
          return `<article class="sponsor-card">
            <div class="sponsor-card-body">
              <strong>${escape(f.name)}</strong>
              <span class="tag ${lvl>0?'good':''}">Nivel ${lvl} / ${f.maxLevel}</span>
              <p class="small">${escape(f.description)}</p>
              ${nextCost!==null?`<span class="sponsor-amount">Mejora: ${salary(nextCost)}</span>`:'<span class="sponsor-amount">Nivel máximo</span>'}
            </div>
            <div class="sponsor-card-actions">
              ${nextCost!==null?`<button type="button" class="button primary" data-act="upgrade-infrastructure" data-id="${escape(f.id)}" ${!canMutate||saving?'disabled':''}>Mejorar a Nivel ${lvl+1}</button>`:''}
            </div>
          </article>`;
        }).join('')}
      </div>
    </section>

    <section class="card" aria-labelledby="mlb-perm-title">
      <h2 id="mlb-perm-title" class="section-title">Permisos y Paradas MLB (${teamMlbPermissionSummary(career,team.teamUid,resolveCurrentCareerDate(career)).length})</h2>
      <p class="small">Topes escalonados de innings, turnos o fechas límite impuestos por organizaciones MLB/MiLB.</p>
      ${(()=>{
        const permRows=teamMlbPermissionSummary(career,team.teamUid,resolveCurrentCareerDate(career));
        if(!permRows.length)return '<p class="small">Sin jugadores con restricción MLB activa.</p>';
        return `<div class="scroll-table"><table class="table" aria-label="Permisos MLB del club">
          <thead><tr><th>Jugador</th><th>Pos.</th><th>Nivel / Org.</th><th>Consumo</th><th>Estado</th><th>Prórroga</th></tr></thead>
          <tbody>${permRows.map(r=>`<tr>
            <th scope="row">${escape(r.name)}</th>
            <td>${escape(r.position)}</td>
            <td>${escape(r.level)} · ${escape(r.parentOrg)}</td>
            <td>${r.kind==='DATE'?escape(r.limitDate):`${r.used} / ${r.limit} ${escape(r.unit)} (${r.pct}%)`}</td>
            <td><span class="tag ${r.shutdown?'warn':r.warning?'warn':'good'}">${r.shutdown?'Parada MLB':r.warning?'Alerta 80%+':'Activo'}</span></td>
            <td>${r.extensionRequested?'<span class="small">Gestionada</span>':`<button type="button" class="button ghost" data-act="request-mlb-extension" data-id="${escape(r.playerUid)}" ${!canMutate||saving?'disabled':''}>Solicitar prórroga</button>`}</td>
          </tr>`).join('')}</tbody>
        </table></div>`;
      })()}
    </section>

    <section class="card" aria-labelledby="league-hierarchy-title">
      <h2 id="league-hierarchy-title" class="section-title">Jerarquía Económica LIDOM</h2>
      <div class="scroll-table"><table class="table" aria-label="Presupuestos de la liga">
        <thead><tr><th>#</th><th>Franquicia</th><th>Perfil</th><th>Respaldo</th><th>Tope Base</th><th>Taquilla / Juego</th></tr></thead>
        <tbody>${hierarchy.map(({uid,info,club})=>`<tr class="${uid===team.teamUid?'dugout-my-team':''}">
          <th scope="row">${info.tierRank}</th>
          <td><span class="team-identity">${teamLogo(logos,uid)}${escape(club.name)}</span></td>
          <td>${escape(info.profileTitle)} (${Math.round(info.factor*100)}%)</td>
          <td class="small">${escape(info.backing)}</td>
          <td>${salary(info.baseBudgetPesos)}</td>
          <td>${salary(info.ticketPerHomeGamePesos)}</td>
        </tr>`).join('')}</tbody>
      </table></div>
    </section>
  </div>`;
}

function renderCoachingStaffSection(career,team,saving,canMutate,escape){
  const staff=teamCoachingStaff(team,career);
  const pool=coachingPoolForCareer(career);
  return `<div class="stack">
    <section class="card" aria-labelledby="coaching-active-title">
      <h2 id="coaching-active-title" class="section-title">Cuerpo Técnico Activo</h2>
      <p class="small">Contrata, renueva o reemplaza a tus 4 especialistas. Sus bonos impactan la recuperación física, prevención de lesiones y desarrollo.</p>
      <div class="sponsor-grid">
        ${COACHING_ROLES.map(role=>{
          const coach=staff[role.id];
          return `<article class="sponsor-card">
            <div class="sponsor-card-body">
              <strong>${escape(role.title)}</strong>
              ${coach?`<span class="tag good">${'★'.repeat(coach.stars??3)} · OVR ${coach.ovr}</span>
                <div><strong>${escape(coach.name)}</strong> · <span class="small">${escape(coach.specialty)}</span></div>
                <p class="small">${escape(coachBonusLabel(coach))}</p>
                <span class="sponsor-amount">${salary(coach.salaryPesos)} / temp · ${coach.yearsRemaining} ${coach.yearsRemaining===1?'año':'años'}</span>`
                :`<span class="tag warn">Vacante</span><p class="small">${escape(role.impactSummary)}</p>`}
            </div>
            ${coach?`<div class="sponsor-card-actions">
              <button type="button" class="button ghost" data-act="renew-coach" data-id="${escape(role.id)}" ${!canMutate||saving||(coach.yearsRemaining>=3)?'disabled':''}>Renovar (+1 año)</button>
              <button type="button" class="button ghost" data-act="fire-coach" data-id="${escape(role.id)}" ${!canMutate||saving?'disabled':''}>Despedir</button>
            </div>`:''}
          </article>`;
        }).join('')}
      </div>
    </section>
    <section class="card" aria-labelledby="coaching-market-title">
      <h2 id="coaching-market-title" class="section-title">Mercado de Cuerpo Técnico (${pool.length})</h2>
      <div class="sponsor-grid">
        ${pool.slice(0,16).map(c=>{
          const roleMeta=COACHING_ROLES.find(r=>r.id===c.role);
          return `<article class="sponsor-card">
            <div class="sponsor-card-body">
              <strong>${escape(c.name)}</strong>
              <span class="tag">${escape(roleMeta?.title??c.role)} · ${'★'.repeat(c.stars??3)} (OVR ${c.ovr})</span>
              <p class="small">${escape(c.specialty)} · ${escape(coachBonusLabel(c))}</p>
              <span class="sponsor-amount">${salary(c.salaryPesos)} · ${c.yearsRemaining} ${c.yearsRemaining===1?'año':'años'}</span>
            </div>
            <div class="sponsor-card-actions">
              <button type="button" class="button primary" data-act="hire-coach" data-id="${escape(c.coachId)}" ${!canMutate||saving?'disabled':''}>Contratar</button>
            </div>
          </article>`;
        }).join('')}
      </div>
    </section>
  </div>`;
}

export function renderManagement({career,playerUid,query='',contractFilter='',dirty,saving,store,contractOffer,contractIncentiveDraft=null,revisionConflict,
  section='contratos',logos,sponsorLogos={},developmentMode=false},escape){
  if(!career)return `<section class="card">
    <p>Abre o crea una carrera para gestionar contratos.</p>
    <div class="button-row">
      <button type="button" class="button" data-act="nav" data-id="saves">Mis carreras</button>
      <button type="button" class="button primary" data-act="new" ${store?'':'disabled'}>Nueva carrera</button>
    </div>
  </section>`;
  const team=career.teams[career.manager.currentTeamUid];
  const year=seasonYear(career.universe.seasonLabel);
  const histories=team.rosterContracts??{};
  const players=team.candidatePlayerUids.map(uid=>career.players[uid])
    .sort((a,b)=>a.name.localeCompare(b.name,'es')||a.playerUid.localeCompare(b.playerUid));
  const selected=players.find(player=>player.playerUid===playerUid);
  const offer=contractOffer?.playerUid===playerUid&&contractOffer?.careerUid===career.careerUid?contractOffer:null;
  const search=normalizeName(query);
  const rows=players.map(player=>contractRow(player,histories[player.playerUid]??[],year));
  const payroll=payrollBudgetYears(year).map(period=>payrollSnapshot(team,period));
  const matches=row=>matchesContractFilter(row.nameAndPosition,row.kind,search,contractFilter);
  const sections=[['contratos','Contratos'],['nomina','Nómina'],['staff','Cuerpo Técnico'],['patrocinadores','Patrocinadores y Finanzas'],['estrategia','Estrategia']];
  return `<div class="stack">
  ${renderSummary(team,career.universe.seasonLabel,rows,payroll[0]??payrollSnapshot(team,year),{dirty,saving,store,logos},escape)}
  ${renderManagerProfileCard(career,escape,{showLegacyPicker:true,saving,canMutate:!!store&&!revisionConflict})}
  ${renderBoardSection(career,saving,!!store&&!revisionConflict,logos,escape)}
  ${sectionNav('Secciones de gerencia',sections,section)}
  ${sectionPanel('nomina',section,renderPayroll(payroll,year,saving))}
  ${sectionPanel('staff',section,renderCoachingStaffSection(career,team,saving,!!store&&!revisionConflict,escape))}
  ${sectionPanel('patrocinadores',section,renderSponsorsSection(career,team,sponsorLogos,saving,!!store&&!revisionConflict,logos,escape))}
  ${sectionPanel('estrategia',section,renderDirectorStrategySection(career,escape))}
  ${sectionPanel('contratos',section,`<div class="stack">
  ${selected?playerContractPanel(selected,histories[playerUid]??[],year,saving,escape,offer,contractIncentiveDraft,developmentMode):''}
  <section class="card club-unit" aria-labelledby="management-contracts-title">
    <div class="row-head">
      <div>
        <h2 id="management-contracts-title" class="section-title">Contratos, Roles e Incentivos de Plantilla</h2>
        <p class="small">Los montos corresponden a la simulación. Cada jugador tiene un rol jerárquico que regula su satisfacción.</p>
      </div>
      ${renderRolesGuideHtml()}
    </div>
    <div class="form-line">
      <label class="field"><span>Buscar jugador para contratos</span><input class="control" id="contract-player-search" type="search" value="${escape(query)}"></label>
      <label class="field"><span>Estado del contrato</span><select class="control" id="contract-status-filter">
        ${Object.entries(contractFilters).map(([key,label])=>`<option value="${key}" ${key===contractFilter?'selected':''}>${label}</option>`).join('')}
      </select></label>
    </div>
    ${[
      ['batter','Bateadores'],
      ['starter','Pitchers Abridores'],
      ['bullpen','Bullpen (Relevistas y Cerradores)']
    ].map(([grp,grpTitle])=>{
      const grpRows=rows.filter(r=>r.group===grp);
      if(!grpRows.length)return '';
      const hasVisible=grpRows.some(matches);
      return `<section class="contract-group-section" ${hasVisible?'':'hidden'}>
        <h3 class="contract-group-title">${grpTitle} <span class="tag">${grpRows.length}</span></h3>
        <div class="club-people-grid" aria-label="Contratos por jugador · ${grpTitle}">${grpRows.map(row=>{
          const {player,current,status,kind,role,yearsLeft,moral,mTier,nameAndPosition}=row;
          return `<article class="club-person contract-person" data-contract-status="${kind}" data-contract-player="${escape(nameAndPosition)}" ${matches(row)?'':'hidden'}>
            <div class="club-person-top">
              <div>${positionChip(playerPrimaryPosition(player),escape)}<h3>${escape(player.name)}</h3></div>
              <span class="role-badge role-${escape(role.color)}">${escape(role.label)}</span>
            </div>
            <p class="contract-status ${kind}">${status}${yearsLeft?` · ${yearsLeft} ${yearsLeft===1?'año':'años'} rest.`:''}</p>
            <div class="contract-satisfaction-row">
              <span class="small">Satisfacción</span>
              <span class="morale-pill morale-${mTier.code}">${escape(mTier.label)} (${moral})</span>
            </div>
            ${current?`<dl class="club-mini-stats">
              <div><dt>Sueldo</dt><dd>${salary(current.perSeasonPesos)}</dd></div>
              <div><dt>Hasta</dt><dd>${seasonLabelForYear(contractEndYear(current))}</dd></div></dl>`:''}
            <button type="button" class="button ghost" data-act="view-roster-contract" data-id="${escape(player.playerUid)}"
              aria-label="Ver contrato de ${escape(player.name)}" ${saving?'disabled':''}>Ver contrato</button>
          </article>`;
        }).join('')}</div>
      </section>`;
    }).join('')}
    <p id="no-contract-players" role="status" ${rows.some(matches)?'hidden':''}>Sin jugadores que coincidan con la búsqueda.</p>
  </section></div>`)}</div>`;
}
