import {FREE_AGENTS,FREE_AGENT_SOURCE,FREE_AGENT_YEAR} from '../../data/draft/free-agents-2026.js';
import {normalizeName} from '../core/identities.js';
import {availableNativeFreeAgents,defaultNativeAskPesos} from '../league/free-agency.js';
import {IMPORT_EXIT_CLAUSES,IMPORT_ROLES,availableInternationalImports,teamActiveImportCount} from '../league/international-imports.js';
import {CONTRACT_SEASON_COUNTS} from '../league/roster-contracts.js';
import {seasonLabelForYear,seasonYear} from '../league/calendar-seasons.js';
import {positionChip,ratingBadge,sectionNav,sectionPanel} from './club-ui.js';
import {teamLogo} from './team-logos.js';

const money=new Intl.NumberFormat('es-DO',{style:'currency',currency:'DOP',maximumFractionDigits:0});
const canNegotiate=career=>Boolean(career)&&(seasonYear(career?.universe.seasonLabel)===FREE_AGENT_YEAR||(career?.universe?.freeAgentPool?.length??0)>0);

export function renderFreeAgentRows(career,query,esc,saving){
  const normalized=normalizeName(query);
  const liveList=career?availableNativeFreeAgents(career):[];
  const active=liveList.length>0;
  const list=active?liveList:FREE_AGENTS;
  const agents=list.filter(agent=>normalizeName(agent.name).includes(normalized));
  if(!agents.length)return `<p class="empty">${list.length?'Ningún jugador coincide con la búsqueda.':'Ya se firmaron todos los jugadores disponibles.'}</p>`;
  return `<p class="record-count" role="status">${agents.length} ${agents.length===1?'agente libre':'agentes libres'}${active?'':' en la lista histórica'}</p>
    <div class="scroll-table"><table class="table" aria-label="${active?'Agentes libres disponibles':'Lista histórica de agencia libre 2026'}">
      <thead><tr><th>Jugador</th><th>Posición</th><th>Organización / Origen</th><th>Nivel</th>${active?'<th>Contrato</th>':''}</tr></thead>
      <tbody>${agents.map(agent=>`<tr><th scope="row">${esc(agent.name)}${agent.ovr?` <span class="small">(OVR ${agent.ovr})</span>`:''}</th><td>${esc(agent.position)}</td>
        <td>${esc(agent.organization)}</td><td>${esc(agent.level??'Pendiente')}</td>
        ${active?`<td><button class="button primary" type="button" data-act="agency-open" data-id="${esc(agent.uid)}"
          aria-label="Ofertar a ${esc(agent.name)}" ${saving?'disabled':''}>Ofertar / Negociar</button></td>`:''}</tr>`).join('')}</tbody>
    </table></div>`;
}

function renderOffer(career,agent,offer,esc,saving,canSave){
  const {terms,assessment}=offer??{};
  const {responseTerms,counter,blockedYear}=assessment??{};
  const suggestedSalary=terms?.perSeasonPesos??defaultNativeAskPesos(career,agent.uid);
  const selectedSeasons=terms?.seasonCount??1;
  return `<section class="card native-offer-modal" role="dialog" aria-modal="false" aria-labelledby="agency-offer-title">
    <div class="row-head">
      <div>
        <span class="micro">Agencia Libre Nativa · ${esc(agent.organization)}</span>
        <h2 class="section-title" id="agency-offer-title" tabindex="-1">${esc(agent.name)} · ${esc(agent.position)}</h2>
      </div>
      <button type="button" class="button ghost" data-act="agency-close" ${saving?'disabled':''}>Cerrar</button>
    </div>
    <p class="small">Propón duración y salario anual en pesos dominicanos (RD$). El jugador responderá al instante según su valoración.</p>
    <form id="free-agent-form" class="form-line">
      <label class="field"><span>Duración</span><select class="control" name="seasonCount" ${saving?'disabled':''}>
        ${CONTRACT_SEASON_COUNTS.map(count=>`<option value="${count}" ${selectedSeasons===count?'selected':''}>
          ${count} ${count===1?'temporada':'temporadas'}</option>`).join('')}
      </select></label>
      <label class="field"><span>Sueldo por temporada en RD$</span><input class="control" name="salary"
        type="number" min="1" max="${Number.MAX_SAFE_INTEGER}" step="1000" required value="${esc(suggestedSalary)}" ${saving?'disabled':''}></label>
      <button class="button primary" type="submit" ${saving?'disabled':''}>Evaluar oferta</button>
    </form>
    ${assessment?`<div class="banner ${blockedYear===null?'good':'warn'}" id="agency-response" tabindex="-1">
      <strong>${counter?'Contraoferta del jugador':'Oferta aceptada por el jugador'}</strong>
      <p>${esc(money.format(responseTerms.perSeasonPesos))} por temporada · ${responseTerms.seasonCount}
        ${responseTerms.seasonCount===1?'temporada':'temporadas'} · Inicio ${esc(seasonLabelForYear(responseTerms.startYear))}</p>
      ${blockedYear===null?`<button type="button" class="button primary" data-act="agency-confirm" ${saving||!canSave?'disabled':''}>
        ${counter?'Aceptar contraoferta y fichar':'Confirmar y guardar fichaje'}</button>`
      :`<p>El acuerdo supera el presupuesto de nómina de ${esc(seasonLabelForYear(blockedYear))}.</p>`}
    </div>`:''}
  </section>`;
}

function renderImportNegotiationModal(career,importTarget,importOffer,esc,saving,canSave,logos){
  if(!importTarget)return '';
  const terms=importOffer?.terms??{
    perSeasonPesos:importTarget.ask,
    promisedRole:importTarget.prefRole,
    exitClause:importTarget.prefClause,
    performanceBonusPesos:250000
  };
  const ev=importOffer?.evaluation??null;
  const monthly=Math.round((terms.perSeasonPesos??importTarget.ask)/2.5);
  const activeImports=teamActiveImportCount(career,career.manager.currentTeamUid);
  return `<section class="card import-negotiation-modal" role="dialog" aria-modal="false" aria-labelledby="import-neg-title">
    <div class="row-head">
      <div>
        <span class="micro">${esc(importTarget.flag)} ${esc(importTarget.country)} · ${esc(importTarget.bg)}</span>
        <h2 class="section-title" id="import-neg-title" tabindex="-1">Negociar contrato · ${esc(importTarget.name)}</h2>
        <p class="small" style="margin:0">${esc(importTarget.bio)} · B/L ${esc(importTarget.b)}/${esc(importTarget.t)} · Importados activos: <strong>${activeImports}/10</strong></p>
      </div>
      <div class="button-row" style="margin-top:0">
        ${ratingBadge(importTarget.ovr,esc)}
        <button type="button" class="button ghost" data-act="import-close" ${saving?'disabled':''}>Cerrar</button>
      </div>
    </div>

    ${importTarget.competingTeamUids.length?`<p class="small" style="margin-top:8px">Clubes interesados: ${importTarget.competingTeamUids.map(uid=>`<span class="team-identity">${teamLogo(logos,uid)}${esc(career.teams[uid]?.short??uid)}</span>`).join(' · ')}</p>`:''}

    <form id="import-negotiation-form" class="form-line" style="margin-top:12px">
      <label class="field"><span>Salario temporada (RD$) · ~${esc(money.format(monthly))}/mes</span>
        <input class="control" name="perSeasonPesos" type="number" min="500000" max="20000000" step="50000" required value="${esc(terms.perSeasonPesos)}" ${saving?'disabled':''}>
      </label>
      <label class="field"><span>Rol prometido</span>
        <select class="control" name="promisedRole" ${saving?'disabled':''}>
          ${Object.values(IMPORT_ROLES).map(r=>`<option value="${r.id}" ${terms.promisedRole===r.id?'selected':''}>${esc(r.label)}</option>`).join('')}
        </select>
      </label>
      <label class="field"><span>Duración / Cláusula MLB</span>
        <select class="control" name="exitClause" ${saving?'disabled':''}>
          ${Object.values(IMPORT_EXIT_CLAUSES).map(c=>`<option value="${c.id}" ${terms.exitClause===c.id?'selected':''}>${esc(c.label)}</option>`).join('')}
        </select>
      </label>
      <label class="field"><span>Bono por rendimiento (RD$)</span>
        <input class="control" name="performanceBonusPesos" type="number" min="0" max="5000000" step="50000" value="${esc(terms.performanceBonusPesos??0)}" ${saving?'disabled':''}>
      </label>
      <button type="submit" class="button primary" ${saving?'disabled':''}>Enviar oferta</button>
    </form>

    ${ev?`<div class="banner ${ev.status==='ACCEPTED'?'good':ev.status==='REJECTED'?'warn':''}" id="import-offer-response" tabindex="-1" style="margin-top:12px">
      <strong>${ev.status==='ACCEPTED'?'Oferta aceptada por el refuerzo':ev.status==='COUNTER'?'Contraoferta del agente':'Propuesta rechazada'}</strong>
      <p>${esc(ev.reason)}</p>
      <p class="small">Paquete evaluado: ${esc(money.format(ev.responseTerms.perSeasonPesos))} (${esc(money.format(ev.responseTerms.monthlyPesos))}/mes) · ${esc(IMPORT_ROLES[ev.responseTerms.promisedRole]?.label)} · Bono ${esc(money.format(ev.responseTerms.performanceBonusPesos))}</p>
      ${ev.blockedReason?`<p class="small"><strong>Bloqueado:</strong> ${esc(ev.blockedReason)}</p>`:''}
      ${ev.canSign?`<button type="button" class="button primary" data-act="import-confirm" ${saving||!canSave?'disabled':''}>Confirmar y firmar refuerzo</button>`:''}
      ${ev.status==='COUNTER'&&ev.canAcceptCounter?`<button type="button" class="button primary" data-act="import-confirm" ${saving||!canSave?'disabled':''}>Aceptar contraoferta y firmar</button>`:''}
    </div>`:''}
  </section>`;
}

export function renderFreeAgency({career,agencyQuery,agencyPlayerUid,agencyOffer,careerSaving,store,agencyTab='imports',importCountry='',importPlayerUid=null,importOffer=null,logos={}},esc){
  const active=canNegotiate(career);
  const nativeList=career?availableNativeFreeAgents(career):[];
  const agent=active?nativeList.find(item=>item.uid===agencyPlayerUid):null;
  const signings=career?.universe.freeAgentSignings?.filter(signing=>signing.teamUid===career.manager.currentTeamUid)??[];
  const nativeSignings=career?.universe.nativePoolSignings?.filter(signing=>signing.teamUid===career.manager.currentTeamUid)??[];
  const currentYear=seasonYear(career?.universe?.seasonLabel);
  const intlSignings=(career?.universe.internationalImportSignings??[]).filter(s=>currentYear===null||s.year===currentYear);
  const ownIntlSignings=intlSignings.filter(s=>s.teamUid===career?.manager?.currentTeamUid);
  const aiIntlSignings=intlSignings.filter(s=>s.teamUid!==career?.manager?.currentTeamUid);
  const intlPool=availableInternationalImports(career);
  const countries=[...new Set(intlPool.map(p=>p.country))];
  const filteredIntl=intlPool.filter(p=>!importCountry||p.country===importCountry)
    .filter(p=>!agencyQuery||normalizeName(p.name).includes(normalizeName(agencyQuery)));
  const importTarget=career?intlPool.find(p=>p.uid===importPlayerUid):null;
  const tab=agencyTab==='national'?'national':'imports';

  const importsPanel=`<div class="stack">
    ${career&&importTarget?renderImportNegotiationModal(career,importTarget,importOffer,esc,careerSaving,!!store,logos):''}
    ${ownIntlSignings.length?`<section class="card"><h2 class="section-title">Importados firmados por tu franquicia</h2>
      <ul>${ownIntlSignings.map(s=>`<li>${esc(career.players[s.playerUid]?.name??s.playerUid)} · ${esc(career.players[s.playerUid]?.listedPosition??'')}</li>`).join('')}</ul>
    </section>`:''}
    ${aiIntlSignings.length?`<section class="card"><h2 class="section-title">Refuerzos importados firmados por rivales (IA)</h2>
      <ul class="ai-import-signings-list">${aiIntlSignings.map(s=>{
        const p=career.players[s.playerUid];
        const team=career.teams[s.teamUid];
        const flag=p?.importProfile?.flag??'';
        const country=p?.importProfile?.country??'Importado';
        const ovr=p?.importProfile?.ovr;
        return `<li class="ai-import-signing-item">
          <div>
            <div class="team-identity">${teamLogo(logos,s.teamUid)}<strong>${esc(team?.short??team?.name??s.teamUid)}</strong></div>
            <div>${esc(p?.name??s.playerUid)} <span class="small">· ${esc(flag)} ${esc(country)}</span></div>
          </div>
          <div class="import-ovr-cell ${ovr>=80?'ovr-elite':ovr>=75?'ovr-star':'ovr-base'}">
            ${positionChip(p?.listedPosition,esc)}
            ${Number.isInteger(ovr)?ratingBadge(ovr,esc):''}
          </div>
        </li>`;
      }).join('')}</ul>
    </section>`:''}
    <section class="card">
      <div class="row-head">
        <div>
          <h2 class="section-title">Pool de Refuerzos Importados Internacionales (${filteredIntl.length})</h2>
          <p class="small" style="margin:0">Peloteros de EE. UU., Venezuela, Puerto Rico, Cuba, México y Japón con experiencia en AAA, NPB, LMB y ligas independientes.</p>
        </div>
        ${career?`<span class="tag">${teamActiveImportCount(career,career.manager.currentTeamUid)}/10 importados</span>`:''}
      </div>
      <div class="filters" style="margin-top:12px">
        <label class="field"><span>Buscar importado</span>
          <input id="import-search" class="control" type="search" value="${esc(agencyQuery)}">
        </label>
        <label class="field"><span>País de origen</span>
          <select class="control" id="import-country-filter">
            <option value="">Todos los países</option>
            ${countries.map(c=>`<option value="${esc(c)}" ${c===importCountry?'selected':''}>${esc(c)}</option>`).join('')}
          </select>
        </label>
      </div>
      <div class="scroll-table"><table class="table import-pool-table" aria-label="Importados internacionales disponibles">
        <thead><tr><th>Jugador</th><th>País</th><th>Pos</th><th>B/L</th><th>Trayectoria</th><th>Cláusula · Pujas</th><th>OVR</th><th>Salario ref.</th>${career?'<th>Negociar</th>':''}</tr></thead>
        <tbody>${filteredIntl.map(item=>{
          const ovrTier=item.ovr>=80?'ovr-elite':item.ovr>=75?'ovr-star':'ovr-base';
          const compCount=(item.competingTeamUids??[]).length;
          return `<tr>
          <th scope="row">${esc(item.name)}</th>
          <td>${esc(item.flag)} ${esc(item.country)}</td>
          <td>${positionChip(item.pos,esc)}</td>
          <td><span class="bt-chip">${esc(item.b)}/${esc(item.t)}</span></td>
          <td class="small">${esc(item.bg)}</td>
          <td class="small">${esc(item.winterClauseLabel??'Temporada completa')}${compCount?` · <span class="tag">${compCount} club(es) interesado(s)</span>`:''}</td>
          <td><span class="import-ovr-cell ${ovrTier}">${ratingBadge(item.ovr,esc)}</span></td>
          <td>${esc(money.format(item.ask))}</td>
          ${career?`<td><button type="button" class="button primary" data-act="import-open" data-id="${esc(item.uid)}" ${careerSaving?'disabled':''}>Negociar contrato</button></td>`:''}
        </tr>`;
        }).join('')}</tbody>
      </table></div>
    </section>
  </div>`;

  const nationalPanel=`<div class="stack">
    ${agent?renderOffer(career,agent,agencyOffer,esc,careerSaving,!!store):''}
    ${(signings.length||nativeSignings.length)?`<section class="card"><h2 class="section-title">Fichajes nativos de tu franquicia</h2>
      <ul>${[...signings,...nativeSignings].map(signing=>`<li>${esc(career.players[signing.playerUid]?.name??signing.playerUid)} · ${esc(seasonLabelForYear(signing.year))}</li>`).join('')}</ul>
      <button class="button ghost" type="button" data-act="nav" data-id="rosters">Ir a Rosters</button></section>`:''}
    <section class="card">
      <div class="row-head">
        <h2 class="section-title">Agencia libre nativa LIDOM</h2>
        <span class="tag ${active?'good':''}">${active?`Agentes disponibles (${nativeList.length})`:'Consulta histórica'}</span>
      </div>
      <p class="small">Incluye agentes libres de 2026 y jugadores nativos liberados en el corte contractual del 15 de marzo.
        <a href="${esc(FREE_AGENT_SOURCE)}" target="_blank" rel="noopener noreferrer">Publicación de LIDOM</a></p>
      ${active?'':`<p>${career?`Tu carrera está en ${esc(career.universe.seasonLabel)}. Puedes consultar la lista histórica. Los fichajes de esta edición se negocian en una carrera de 2026–27.`:'Puedes consultar la lista histórica. Para negociar, abre una carrera de 2026–27.'}</p>
        <button class="button ghost" type="button" data-act="nav" data-id="saves">Mis carreras</button>`}
      <div class="filters"><label class="field"><span>Buscar por nombre</span>
        <input id="agency-search" class="control" type="search" value="${esc(agencyQuery)}"></label></div>
      <div id="agency-results">${renderFreeAgentRows(career,agencyQuery,esc,careerSaving)}</div>
    </section>
  </div>`;

  return `<div class="stack">
    ${sectionNav('Mercado de Agencia Libre',[['imports','Refuerzos Importados Internacionales'],['national','Agencia Libre Nativa']],tab)}
    ${sectionPanel('imports',tab,importsPanel)}
    ${sectionPanel('national',tab,nationalPanel)}
  </div>`;
}
