import {careerStealStrategies} from '../engine/career-steal-strategy.js';
import {getUnifiedLineup} from '../league/lineup-manager.js';
import {careerSabermetrics} from '../league/career-sabermetrics.js';
import {renderPlayerAvatar} from './player-avatar.js';
import {teamLogo} from './team-logos.js';

const DIAMOND_COORDS=Object.freeze({
  CF:'pos-cf',
  LF:'pos-lf',
  RF:'pos-rf',
  SS:'pos-ss',
  '2B':'pos-2b',
  '3B':'pos-3b',
  '1B':'pos-1b',
  C:'pos-c',
  DH:'pos-dh'
});

export function renderLineupsScreen({career,rosterDate='',saving=false,readOnly=false,selectedPos='',logos={},playerPhotos={}},escape){
  if(!career){
    return `<section class="card">
      <p>Abre o crea una carrera para configurar tu Lineup y el terreno 2D.</p>
      <div class="button-row"><button type="button" class="button primary" data-act="nav" data-id="saves">Mis carreras</button></div>
    </section>`;
  }

  const disabled=saving||readOnly;
  const teamUid=career.manager?.currentTeamUid;
  const team=career.teams?.[teamUid];
  const data=getUnifiedLineup(career,teamUid,rosterDate);
  const saber=careerSabermetrics(career,career.universe?.seasonLabel,'regular');
  const slotByPos=new Map(data.slots.map(s=>[s.position,s]));
  const warnings=data.outOfPositionWarnings??[];
  const hasCritical=warnings.some(w=>w.severity==='CRITICAL');
  const validationBanner=warnings.length
    ?`<div class="lineup-validation-alert ${hasCritical?'is-critical':'is-warn'}" role="status">
      <strong>${hasCritical?'⚠ Alerta defensiva crítica':'⚠ Advertencia de posición defensiva'}</strong>
      <ul class="lineup-validation-list">${warnings.map(w=>`<li>${escape(w.message)}</li>`).join('')}</ul>
    </div>`
    :'';

  return `<div class="stack">
    <section class="card club-hero lineups-hero" aria-labelledby="lineups-title">
      <div class="row-head">
        <div>
          <p class="dugout-eyebrow">Pizarra Táctica · MLB The Show × LIDOM</p>
          <h2 class="section-title team-identity" id="lineups-title">${teamLogo(logos,teamUid)}${escape(team?.name??'Franquicia')} · Lineup General</h2>
        </div>
        <div class="button-row">
          <button type="button" class="button primary" data-act="lineup-autofill" ${disabled||!data.eligibleCount?'disabled':''}>Auto-completar Lineup</button>
          <button type="button" class="button ghost" data-act="nav" data-id="rosters">Ir a Rosters</button>
        </div>
      </div>
      <p class="small">Solo aparecen bateadores habilitados en tu <strong>Roster Semanal activo</strong> (${data.eligibleCount} bateadores disponibles de ${data.weeklyCount} inscritos). Arrastra y suelta en el diamante 2D para intercambiar posiciones o desde la banca para sustituir.</p>
    </section>

    ${validationBanner}

    <div class="lineups-layout">
      <!-- Panel Izquierdo: Orden al Bate 1-9 + Banca -->
      <section class="card lineups-order-panel" aria-labelledby="lineup-order-title">
        <div class="row-head">
          <h3 class="section-title" id="lineup-order-title">Orden al Bate (1–9)</h3>
          <span class="tag">${data.slots.filter(s=>s.player).length}/9</span>
        </div>
        <ol class="lineup-order-list">
          ${data.slots.map((slot,idx)=>{
            const p=slot.player;
            const isSelected=selectedPos===slot.position;
            const outWarn=p?.familiarity?.tier==='OUT_OF_POSITION';
            const outCritical=p?.familiarity?.severity==='CRITICAL';
            return `<li class="lineup-order-row ${isSelected?'is-selected':''} ${outWarn?'out-of-pos':''} ${outCritical?'out-of-pos-critical':''}" draggable="${Boolean(p)&&!disabled}" data-drag-kind="order" data-drop-kind="order" data-drag-index="${idx}" data-drop-index="${idx}" data-drag-pos="${escape(slot.position)}" data-drop-pos="${escape(slot.position)}" data-player-uid="${escape(p?.playerUid??'')}">
              <span class="lineup-bat-num">${slot.order}</span>
              <span class="lineup-pos-pill">${escape(slot.position)}${outWarn?' ⚠':''}</span>
              ${p?`
                <div class="lineup-player-mini">
                  ${renderPlayerAvatar({player:{playerUid:p.playerUid,name:p.name},teamUid,photos:playerPhotos,size:'sm'},escape)}
                  <div class="lineup-player-text">
                    <button type="button" class="lineup-name-btn" data-act="detail" data-id="${escape(p.playerUid)}">${escape(p.name)}</button>
                    <div class="lineup-player-tags">
                      <span class="tag">OVR ${p.ovr}</span>
                      <span class="role-badge role-${escape(p.role.color)}">${escape(p.role.shortLabel)}</span>
                      <span class="bt-pill">${escape(p.bt.label)}</span>
                      ${(()=>{const adv=saber.batting?.[p.playerUid];if(!adv||adv.OPSPlus===null)return '';return `<span class="tag" title="OPS+ y Splits vs Derecho / Zurdo">OPS+ ${adv.OPSPlus}</span>`;})()}
                    </div>
                    <div class="energy-bar" title="Energía/Salud ${p.energyPct}%"><span class="energy-fill" style="width:${p.energyPct}%"></span></div>
                  </div>
                </div>
              `:'<span class="small">Vacante (arrastra desde banca)</span>'}
              <div class="lineup-order-actions">
                <button type="button" class="btn-mini" data-act="lineup-move-up" data-id="${idx}" ${disabled||idx===0?'disabled':''} title="Subir turno">↑</button>
                <button type="button" class="btn-mini" data-act="lineup-move-down" data-id="${idx}" ${disabled||idx===8?'disabled':''} title="Bajar turno">↓</button>
                <button type="button" class="btn-mini ${isSelected?'active':''}" data-act="lineup-select-slot" data-id="${escape(slot.position)}" ${disabled?'disabled':''} title="Seleccionar para intercambiar">⇄</button>
              </div>
            </li>`;
          }).join('')}
        </ol>
      </section>

      <!-- Panel Central: Terreno 2D Interactivo Drag & Drop -->
      <section class="card lineups-diamond-panel" aria-labelledby="lineup-diamond-title">
        <div class="row-head">
          <h3 class="section-title" id="lineup-diamond-title">Terreno de Béisbol 2D (Drag &amp; Drop)</h3>
          <span class="small">${selectedPos?`Posición seleccionada: <strong>${escape(selectedPos)}</strong> (clic en otra para intercambiar)`:'Arrastra jugadores entre posiciones'}</span>
        </div>
        <div class="lineup-diamond-2d" role="region" aria-label="Diamante defensivo interactivo">
          <div class="diamond-grass-ring"></div>
          <div class="diamond-infield-dirt"></div>
          <div class="diamond-base base-2b"></div>
          <div class="diamond-base base-3b"></div>
          <div class="diamond-base base-1b"></div>
          <div class="diamond-base base-home"></div>
          <div class="diamond-mound"></div>

          ${Object.entries(DIAMOND_COORDS).map(([pos,cls])=>{
            const slot=slotByPos.get(pos);
            const p=slot?.player;
            const isSelected=selectedPos===pos;
            const outWarn=p?.familiarity?.tier==='OUT_OF_POSITION';
            const outCritical=p?.familiarity?.severity==='CRITICAL';
            return `<div class="diamond-slot ${cls} ${isSelected?'is-selected':''} ${outWarn?'out-of-pos':''} ${outCritical?'out-of-pos-critical':''}"
              draggable="${Boolean(p)&&!disabled}" data-drag-kind="field" data-drop-kind="field" data-drag-pos="${escape(pos)}" data-drop-pos="${escape(pos)}" data-drag-index="${slot?slot.order-1:-1}" data-player-uid="${escape(p?.playerUid??'')}"
              data-act="lineup-select-slot" data-id="${escape(pos)}" tabindex="0" role="button" aria-label="Posición ${escape(pos)}: ${escape(p?.name??'Vacante')}">
              <div class="diamond-slot-head">
                <span class="diamond-pos-badge">${escape(pos)}</span>
                ${p?`<span class="diamond-ovr">${p.ovr}</span>`:''}
              </div>
              <strong class="diamond-player-name">${escape(p?.name??'Vacante')}</strong>
              ${p?`<span class="diamond-player-sub">${escape(p.bt.label)}${outWarn?' · ⚠':''}</span>`:''}
            </div>`;
          }).join('')}
        </div>
      </section>

      <!-- Panel Derecho: Banca + Táctica Ofensiva + Accesos Directos -->
      <aside class="stack lineups-side-panel" aria-label="Banca, táctica ofensiva y accesos rápidos">
        <section class="card lineup-bench-section" style="margin-top:0;border-top:0;padding-top:16px" data-drop-kind="bench" data-drop-bench="true" aria-labelledby="lineup-bench-title">
          <div class="row-head">
            <h3 id="lineup-bench-title" class="section-title">Banca Disponible (Roster Semanal)</h3>
            <span class="tag">${data.bench.length}</span>
          </div>
          ${data.bench.length?`<ul class="lineup-bench-list">
            ${data.bench.map(b=>`<li class="lineup-bench-item" draggable="${!disabled}" data-drag-kind="bench" data-drop-kind="bench" data-player-uid="${escape(b.playerUid)}">
              <div class="lineup-bench-info">
                <strong>${escape(b.name)}</strong>
                <span class="tag">${escape(b.primaryPosition)} · OVR ${b.ovr}</span>
                <span class="role-badge role-${escape(b.role.color)}">${escape(b.role.shortLabel)}</span>
                <span class="bt-pill">${escape(b.bt.label)}</span>
              </div>
              ${selectedPos?`<button type="button" class="btn-mini" data-act="lineup-assign-bench" data-id="${escape(selectedPos)}:${escape(b.playerUid)}" ${disabled?'disabled':''}>→ ${escape(selectedPos)}</button>`:''}
            </li>`).join('')}
          </ul>`:'<p class="small">Todos los bateadores del Roster Semanal están en el orden titular.</p>'}
        </section>

        <section class="card" aria-labelledby="steal-strategy-title">
          <h3 id="steal-strategy-title" class="section-title">Estrategia de robos</h3>
          <p class="small">Ajusta la agresividad de tus corredores en el terreno durante los próximos partidos.</p>
          <div class="button-row" role="group" aria-label="Estrategia de robos">
            ${Object.entries(careerStealStrategies).map(([id,{label}])=>{
              const active=(career.manager?.stealStrategy??'balanced')===id;
              return `<button type="button" class="button ${active?'primary':''}" data-act="steal-strategy" data-id="${escape(id)}"
                aria-pressed="${active}" ${disabled?'disabled':''}>${escape(label)}</button>`;
            }).join('')}
          </div>
        </section>

        <section class="card">
          <h3 class="section-title">Accesos rápidos</h3>
          <div class="weekly-lock-badge ${data.lockStatus.locked?'locked':'open'}">
            ${data.lockStatus.locked
              ?'🔒 Roster Semanal bloqueado hasta el lunes'
              :'🔓 Ventana semanal abierta'}
          </div>
          <p class="small" style="margin-top:8px">Inscritos: <strong>${data.weeklyCount}</strong> · Elegibles: <strong>${data.eligibleCount}</strong>${data.lockStatus.replaceableInjuredUids.length?` · <span class="warn-text">${data.lockStatus.replaceableInjuredUids.length} lesionado(s) en IL</span>`:''}</p>
          <div class="button-row" style="margin-top:10px">
            <button type="button" class="button ghost" data-act="nav" data-id="rosters">Ir a Rosters</button>
            <button type="button" class="button ghost" data-act="nav" data-id="inbox">Bandeja de entrada</button>
          </div>
        </section>
      </aside>
    </div>
  </div>`;
}
