import {stadiumForTeam} from '../league/stadiums.js';
import {SPONSOR_PRESET_ICONS,franchiseEconomics,readTeamSponsors,renderSponsorBadge} from '../league/sponsors.js';
import {THEME_NIGHTS,TICKET_PRICE_TIERS,calculateGameBoxOffice,readTeamBoxOffice} from '../league/box-office.js';
import {renderReferenceStaff} from './reference-staff-screen.js';

export function stadiumLink(stadium,escape){
  if(!stadium)return 'Por definir';
  return `<button type="button" class="nav-link stadium-link" data-act="stadium-profile" data-id="${escape(stadium.id)}">${escape(stadium.name)}</button>`;
}

export function renderFranchiseSponsorEditor(team,careerTeam,escape,logos={},sponsorLogos={},saving=false){
  const source=careerTeam??team;
  const teamUid=source.teamUid;
  const sponsors=readTeamSponsors(source);
  const presets=Object.values(SPONSOR_PRESET_ICONS);
  return `<section class="card franchise-sponsor-editor" id="franchise-sponsor-editor" aria-labelledby="franchise-sponsor-editor-title">
    <div class="row-head">
      <h2 id="franchise-sponsor-editor-title" tabindex="-1" class="section-title team-identity">${teamLogo(logos,teamUid)}Editar Patrocinadores · ${escape(source.name)}</h2>
      <button type="button" class="button ghost" data-act="franchise-close-sponsors" ${saving?'disabled':''}>Cerrar editor</button>
    </div>
    <p class="small">Personaliza el nombre, categoría, emblema predefinido o sube un logo local (guardado en el JSON de tu carrera) para mostrarlo en la tarjeta, prensa, transmisiones y cabecera.</p>
    <div class="stack">
      ${sponsors.map(sp=>`<form class="card soft sponsor-edit-row" data-franchise-sponsor-edit="${escape(teamUid)}:${escape(sp.id)}">
        <div class="row-head">
          ${renderSponsorBadge(sp,sponsorLogos,escape)}
          <div class="button-row">
            <label class="button ghost sponsor-upload-label">
              <span>${sp.logoDataUrl||sponsorLogos[sp.id]?'Cambiar logo':'Subir logo'}</span>
              <input type="file" data-franchise-sponsor-upload="${escape(teamUid)}:${escape(sp.id)}" accept="image/png,image/jpeg,image/webp" hidden ${saving?'disabled':''}>
            </label>
            ${sp.logoDataUrl?`<button type="button" class="button ghost" data-act="franchise-sponsor-clear-logo" data-id="${escape(teamUid)}:${escape(sp.id)}" ${saving?'disabled':''}>Quitar logo</button>`:''}
            <button type="button" class="button ghost" data-act="franchise-sponsor-remove" data-id="${escape(teamUid)}:${escape(sp.id)}" ${saving?'disabled':''}>Eliminar</button>
          </div>
        </div>
        <div class="form-line" style="margin-top:10px">
          <label class="field"><span>Nombre del patrocinador</span>
            <input class="control" name="name" maxlength="60" required value="${escape(sp.name)}" ${saving?'disabled':''}>
          </label>
          <label class="field"><span>Categoría</span>
            <select class="control" name="tier" ${saving?'disabled':''}>
              ${['Principal','Secundario','Oficial','Comercial'].map(t=>`<option value="${t}" ${sp.tier===t?'selected':''}>${t}</option>`).join('')}
            </select>
          </label>
          <label class="field"><span>Emblema predefinido</span>
            <select class="control" name="presetIcon" ${saving?'disabled':''}>
              ${presets.map(p=>`<option value="${escape(p.id)}" ${(sp.presetIcon??'monogram')===p.id?'selected':''}>${escape(p.label)}</option>`).join('')}
            </select>
          </label>
          <div class="field" style="justify-content:flex-end">
            <button type="submit" class="button primary" ${saving?'disabled':''}>Guardar cambios</button>
          </div>
        </div>
      </form>`).join('')}
    </div>
    <form id="franchise-sponsor-add-form" data-team-uid="${escape(teamUid)}" class="form-line" style="margin-top:14px">
      <label class="field"><span>Agregar patrocinador</span>
        <input class="control" name="name" maxlength="60" required placeholder="Ej. Banco / Cervecería..." ${saving?'disabled':''}>
      </label>
      <label class="field"><span>Categoría</span>
        <select class="control" name="tier" ${saving?'disabled':''}>
          <option value="Principal">Principal</option>
          <option value="Secundario" selected>Secundario</option>
          <option value="Oficial">Oficial</option>
        </select>
      </label>
      <label class="field"><span>Emblema predefinido</span>
        <select class="control" name="presetIcon" ${saving?'disabled':''}>
          ${presets.map(p=>`<option value="${escape(p.id)}">${escape(p.label)}</option>`).join('')}
        </select>
      </label>
      <div class="field" style="justify-content:flex-end">
        <button type="submit" class="button" ${saving?'disabled':''}>+ Agregar</button>
      </div>
    </form>
  </section>`;
}

export function renderFranchises(teams,escape,logos,sponsorLogos={},career=null,editingTeamUid='',saving=false){
  const ownTeamUid=career?.manager?.currentTeamUid;
  return `<div class="stack"><div class="franchise-grid">
    ${teams.map(team=>{
      const liveTeam=career?.teams?.[team.teamUid]??team;
      const econ=franchiseEconomics(team.teamUid);
      const sponsors=readTeamSponsors(liveTeam);
      const isOwn=ownTeamUid===team.teamUid;
      return `<section class="card franchise-card" data-team="${escape(team.id)}">
      <h2 class="section-title team-identity">${teamLogo(logos,team.teamUid)}${escape(team.name)}</h2>
      <p class="franchise-city">${escape(team.city)}</p>
      <p class="small">${escape(econ.profileTitle)} · ${Math.round(econ.factor*100)}% del tope</p>
      <p class="franchise-stadium">${stadiumLink(stadiumForTeam(team.teamUid),escape)}</p>
      <div class="franchise-sponsors-mini">${sponsors.slice(0,2).map(sp=>renderSponsorBadge(sp,sponsorLogos,escape)).join('')}</div>
      <div class="button-row">
        <button type="button" class="button franchise-cta" data-act="franchise-profile" data-id="${escape(team.teamUid)}"
          aria-label="Ver ficha de ${escape(team.name)}">Ver franquicia</button>
        ${isOwn?`<button type="button" class="button ghost" data-act="open-management-sponsors"
          aria-label="Gestionar patrocinadores y finanzas de ${escape(team.name)} en Gerencia">Gestionar en Gerencia</button>`:''}
      </div>
    </section>`;
    }).join('')}
  </div></div>`;
}

export function renderFranchise(team,careerTeam,career,originCount,escape,logos,sponsorLogos={},editingTeamUid='',saving=false){
  const econ=franchiseEconomics(team.teamUid);
  const sponsors=readTeamSponsors(careerTeam??team);
  const isOwn=career?.manager?.currentTeamUid===team.teamUid;
  return `<div class="button-row"><button type="button" class="button ghost" data-act="back-franchises">← Volver a franquicias</button></div>
    <section class="card dugout-next venue-heading">
      <h2 id="franchise-title" class="team-identity" tabindex="-1">${teamLogo(logos,team.teamUid)}${escape(team.name)}</h2>
      <p class="franchise-city">${escape(team.city)} · ${escape(econ.profileTitle)}</p>
      <p class="small">${escape(econ.backing)}</p>
      <dl class="venue-details">
        <div><dt>Estadio local</dt><dd>${stadiumLink(stadiumForTeam(team.teamUid),escape)}</dd></div>
        <div><dt>${careerTeam?'Jugadores de la franquicia':'Jugadores en el catálogo de origen'}</dt>
          <dd>${careerTeam?.candidatePlayerUids.length??originCount}</dd></div>
        ${careerTeam?`<div><dt>Temporada de carrera</dt><dd>${escape(career.universe.seasonLabel)}</dd></div>`:''}
      </dl>
      <div class="sponsor-strip">${sponsors.map(sp=>renderSponsorBadge(sp,sponsorLogos,escape)).join('')}</div>
      <div class="button-row">
        <button type="button" class="button primary" data-act="franchise-calendar" data-id="${escape(team.teamUid)}">Ver calendario del equipo</button>
        ${isOwn?`<button type="button" class="button ghost" data-act="open-management-sponsors">Gestionar patrocinadores y taquilla en Gerencia</button>`:''}
      </div>
    </section>
    <section class="card franchise-staff">${renderReferenceStaff(team.teamUid,escape,career)}</section>`;
}

export function renderStadium(stadium,teams,backLabel,escape,{career=null,saving=false,canMutate=false}={}){
  const home=teams.filter(team=>stadiumForTeam(team.teamUid)?.id===stadium.id);
  const number=new Intl.NumberFormat('es-DO');
  const capacity=stadium.capacity==null?'Por confirmar':`${number.format(stadium.capacity)} ${escape(stadium.capacityUnit??'espectadores')}`;
  const capacityQualifier=stadium.capacityQualifier?` · ${escape(stadium.capacityQualifier)}`:'';
  const sourceLink=source=>`<a href="${escape(source.url)}" target="_blank" rel="noopener">${escape(source.label)}</a>`;
  const capacitySources=stadium.capacitySources?.map(source=>{
    const value=source.value==null?'':`${number.format(source.value)} ${escape(source.unit)} · `;
    return `<li>${value}${sourceLink(source)}</li>`;
  }).join('');
  const dimensions=[['Línea izquierda','leftField'],['Jardín central','centerField'],['Línea derecha','rightField']];
  const ownTeamUid=career?.manager?.currentTeamUid;
  const ownClub=ownTeamUid&&home.some(t=>t.teamUid===ownTeamUid)?career.teams[ownTeamUid]:null;
  const boxCfg=ownClub?readTeamBoxOffice(ownClub):null;
  const boxPreview=ownClub?calculateGameBoxOffice(career,{homeTeamUid:ownTeamUid,awayTeamUid:Object.keys(career.teams).find(u=>u!==ownTeamUid)??'team_licey'}):null;
  return `<div class="button-row"><button type="button" class="button ghost" data-act="back-stadium">← ${backLabel}</button></div>
    <section class="card dugout-next venue-heading">
      <h2 id="stadium-title" tabindex="-1">${escape(stadium.name)}</h2>
      <dl class="venue-details">
        <div><dt>${home.length>1?'Franquicias locales':'Franquicia local'}</dt><dd>${home.map(team=>escape(team.name)).join(' · ')}</dd></div>
        <div><dt>Capacidad</dt><dd>${capacity}${capacityQualifier}</dd></div>
      </dl>
      ${capacitySources?`<ul class="small" aria-label="Fuentes de capacidad">${capacitySources}</ul>`:''}
      ${home.length>1?'<p class="franchise-city stadium-shared">Sede compartida · Una localía por fecha en el calendario.</p>':''}
    </section>
    ${ownClub&&boxPreview?`<section class="card" aria-labelledby="stadium-box-office-title">
      <div class="row-head">
        <div>
          <h2 id="stadium-box-office-title" class="section-title">Taquilla y Noches Temáticas · ${escape(ownClub.name)}</h2>
          <p class="small">Resumen operativo del estadio. La configuración comercial de precios y noches temáticas se gestiona en Gerencia.</p>
        </div>
        <button type="button" class="button ghost" data-act="open-management-sponsors">Configurar en Gerencia</button>
      </div>
      <dl class="venue-details">
        <div><dt>Nivel de precios</dt><dd>${escape(TICKET_PRICE_TIERS[boxCfg.priceTier]?.label??boxCfg.priceTier)}</dd></div>
        <div><dt>Noche temática</dt><dd>${escape(THEME_NIGHTS[boxCfg.themeNight]?.label??boxCfg.themeNight)}</dd></div>
        <div><dt>Proyección base</dt><dd>${number.format(boxPreview.attendance)} asistentes (${boxPreview.occupancyPct}%)</dd></div>
      </dl>
    </section>`:''}
    <section class="card">
      <h2 class="section-title">Dimensiones del terreno</h2>
      <dl class="venue-details">
        ${dimensions.map(([label,key])=>{
          const distance=stadium.dimensions?.[key];
          return `<div><dt>${label}</dt><dd>${distance==null?'Por documentar':escape(distance)+' pies'}</dd></div>`;
        }).join('')}
      </dl>
      ${stadium.dimensionsSource?`<p class="small">Fuente de las medidas · ${sourceLink(stadium.dimensionsSource)}</p>`:''}
    </section>`;
}
import {teamLogo} from './team-logos.js';
