import {MANAGER_BACKGROUNDS,readManagerProfile} from '../core/manager-profile.js';

export function renderManagerBackgroundSelector(
  {selectedId='ex_pelotero_estrella',inputName='background',disabled=false}={},
  escape=x=>String(x??'')
){
  const activeId=MANAGER_BACKGROUNDS.some(bg=>bg.id===selectedId)?selectedId:MANAGER_BACKGROUNDS[0].id;
  return `<div class="manager-bg-grid" role="radiogroup" aria-label="Experiencia pasada del mánager">
    ${MANAGER_BACKGROUNDS.map(bg=>{
      const checked=bg.id===activeId;
      return `<label class="manager-bg-card ${checked?'is-selected':''}" data-bg-card="${escape(bg.id)}">
        <input type="radio" class="manager-bg-radio" name="${escape(inputName)}" value="${escape(bg.id)}" ${checked?'checked':''} ${disabled?'disabled':''}>
        <div class="manager-bg-card-head">
          <span class="manager-bg-icon" aria-hidden="true">${bg.icon}</span>
          <strong class="manager-bg-title">${escape(bg.title)}</strong>
        </div>
        <ul class="manager-boost-list">
          ${bg.boostsSummary.map(item=>`<li>${escape(item)}</li>`).join('')}
        </ul>
      </label>`;
    }).join('')}
  </div>`;
}

export function renderManagerProfileCard(
  career,
  escape=x=>String(x??''),
  {compact=false,showLegacyPicker=false,saving=false,canMutate=false}={}
){
  if(!career)return '';
  const profile=readManagerProfile(career);
  const canPick=profile.canSelectOnce===true;
  if(compact){
    return `<section class="card manager-profile-card is-compact" aria-label="Perfil del Mánager">
      <div class="row-head">
        <div class="manager-profile-ident">
          <span class="manager-bg-icon" aria-hidden="true">${profile.icon}</span>
          <div>
            <span class="micro">Perfil del Mánager · ${escape(profile.name)}</span>
            <h2 class="section-title" style="margin:2px 0 0">${escape(profile.backgroundTitle)}</h2>
          </div>
        </div>
        ${canPick
          ?`<button type="button" class="button ghost" data-act="nav" data-id="management">Elegir trasfondo (1 vez)</button>`
          :`<span class="tag good">Boosts Activos</span>`}
      </div>
      <ul class="manager-boost-list is-compact">
        ${profile.boostsSummary.map(item=>`<li>${escape(item)}</li>`).join('')}
      </ul>
    </section>`;
  }

  return `<section class="card manager-profile-card" aria-labelledby="manager-profile-card-title">
    <div class="row-head">
      <div class="manager-profile-ident">
        <span class="manager-bg-icon" aria-hidden="true">${profile.icon}</span>
        <div>
          <span class="micro">Ficha del Mánager · ${escape(profile.name)}</span>
          <h2 id="manager-profile-card-title" class="section-title" style="margin:2px 0 0">${escape(profile.backgroundTitle)}</h2>
        </div>
      </div>
      <span class="tag ${canPick?'warn':'good'}">${canPick?'Partida heredada · Sin asignar':'Trasfondo Activo'}</span>
    </div>
    <ul class="manager-boost-list">
      ${profile.boostsSummary.map(item=>`<li>${escape(item)}</li>`).join('')}
    </ul>
    ${showLegacyPicker&&canPick?`<form id="legacy-manager-background-form" class="legacy-manager-bg-form">
      <p class="small"><strong>Partida anterior detectada:</strong> Puedes elegir tu Experiencia Pasada una sola vez para activar sus bonificaciones en esta carrera.</p>
      ${renderManagerBackgroundSelector({selectedId:'ex_pelotero_estrella',inputName:'background',disabled:saving||!canMutate},escape)}
      <div class="button-row" style="margin-top:12px">
        <button type="submit" class="button primary" ${saving||!canMutate?'disabled':''}>Confirmar experiencia del mánager</button>
      </div>
    </form>`:''}
  </section>`;
}
