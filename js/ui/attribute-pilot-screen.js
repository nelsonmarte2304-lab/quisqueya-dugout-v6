import {CAREER_FIELDING_MODEL,CAREER_RANGE_MODEL} from '../engine/career-fielding.js';
import {CAREER_HIT_ADVANCE_MODEL} from '../engine/career-hit-advances.js';
import {CAREER_CATCHER_STEAL_MODEL,CAREER_STEAL_MODEL} from '../engine/career-steal-ratings.js';
import {activeRepertoirePilot,repertoirePilotForMode} from '../engine/career-repertoires.js';
import {OFFICIAL_ATTRIBUTE_MODE} from '../engine/career-attributes-official.js';
import {EXPANDED_ATTRIBUTE_MODE} from '../engine/career-attributes-b107.js';
import {attributeCoverage,attributePilot} from '../league/attribute-pilot-data.js';
import {attributeCalibration} from '../league/attribute-calibration-data.js';
import {historicalAttributes} from '../league/historical-attributes.js';


function partialIndex(ratings,position){
  if(!ratings)return null;
  const keys=position==='P'?['K9','BB9','H9','HR9']:['CON','POW','DIS'];
  if(keys.some(key=>ratings[key]===undefined))return null;
  return Math.round(keys.reduce((sum,key)=>sum+ratings[key],0)/keys.length);
}

const names=new Map(historicalAttributes.map(({code,name})=>[code,name]));
const decimal=new Intl.NumberFormat('es-DO',{minimumFractionDigits:3,maximumFractionDigits:3});
const pendingLabels={
  'small-sample':'Muestra insuficiente',
  'no-record':'Sin coincidencia en el histórico',
  'no-role-record':'Sin registros en el rol requerido',
  'mixed-role':'Rol mixto de pitcheo',
  'protected':'Revisión de decisión protegida',
  'ambiguous':'Identidad por confirmar',
  'incomplete':'Estadísticas incompletas o inconsistentes',
  'small-cohort':'Grupo de comparación insuficiente',
};

function sampleText(stats){
  return stats.outs===undefined
    ? `${stats.plateAppearances} apariciones al plato · ${stats.atBats} turnos oficiales`
    : `${Math.floor(stats.outs/3)}.${stats.outs%3} entradas · ${stats.gamesStarted} aperturas en ${stats.gamesPitched} juegos`;
}

function estimateTable({name,stats,cohort,estimates,playerUid},escape){
  const ratings=attributeCalibration.active[playerUid];
  return `<p class="small">${sampleText(stats)} · Referencia de ${attributePilot.cohortSizes[cohort]} ${cohort}</p>
    <div class="scroll-table"><table class="table" aria-label="Estimaciones de ${escape(name)}">
      <thead><tr><th scope="col">Atributo</th><th scope="col">Métrica</th><th scope="col">Tasa observada</th><th scope="col">Orden relativo</th><th scope="col">Método robusto</th><th scope="col">Calibrado B10</th></tr></thead>
      <tbody>${estimates.map(({code,metric,rate,percentile,robust})=>`<tr>
        <th scope="row">${escape(names.get(code))}</th><td>${escape(metric)}</td><td>${decimal.format(rate)}</td><td>${percentile}</td><td>${robust??'—'}</td><td>${ratings?.[code]??'—'}</td>
      </tr>`).join('')}</tbody>
    </table></div>`;
}

export function renderProfileAttributeCoverage(playerUid,escape){
  if(!Object.hasOwn(attributeCoverage,playerUid))return '';
  const row=attributeCoverage[playerUid];
  const index=partialIndex(attributeCalibration.active[playerUid],row.position);
  return `<section class="card" aria-labelledby="attribute-profile-coverage-title">
    <h2 id="attribute-profile-coverage-title" class="section-title">Atributos de carrera · Cobertura histórica</h2>
    ${row.status==='estimated'?`
      <p class="small">Estimaciones provisionales de serie regular LIDOM 2023–24 a 2025–26. El vínculo por nombre está en revisión. Los demás atributos siguen pendientes.</p>
      ${estimateTable(row,escape)}
      ${index===null?'':`<p>Índice parcial de ${row.position==='P'?'pitcheo':'bateo'} · <strong>${index}</strong></p>`}
      <p class="small">OVR general pendiente de completar las habilidades por posición.</p>`: `
      <p><strong>Pendiente</strong> · ${pendingLabels[row.status]}</p>
      ${row.stats?`<p class="small">${sampleText(row.stats)}</p>`:''}
      ${row.status==='small-sample'?`<p class="small">Mínimo del piloto · ${row.position==='P'
        ?'30 entradas':'100 apariciones al plato y 75 turnos oficiales'}.</p>`:''}`}
  </section>`;
}

function integrationPanel({career,canChange,saving},teams,escape){
  if(!career)return '<p class="small">Abre una carrera para elegir su modelo de simulación.</p>';
  const selected=career.universe.attributeSimulation;
  const pilot=selected===true;
  const expanded=selected===EXPANDED_ATTRIBUTE_MODE;
  const official=selected===OFFICIAL_ATTRIBUTE_MODE;
  const activePilot=repertoirePilotForMode(selected);
  const repertoire=activePilot===activeRepertoirePilot;
  const disabled=saving||!canChange?'disabled':'';
  const profiles=Object.values(activeRepertoirePilot.sample);
  const pilotLabel=activeRepertoirePilot.mode;
  const activateLabel=activePilot?`Cambiar al piloto ${pilotLabel}`:`Activar piloto de repertorios ${pilotLabel}`;
  return `<div class="integrity-item">
    <h3>Modelo de atributos para los próximos partidos</h3>
    <p class="small">${activePilot?`Piloto de repertorios ${activePilot.mode}`:official?'Atributos oficiales':expanded?'Plantilla B10.7':pilot?'Piloto B10.5':'Modelo de base'}</p>
    <div class="button-row">
      <button type="button" class="button primary" aria-pressed="${repertoire}" data-act="attribute-simulation" data-id="repertoires"
        ${disabled}>${saving?'Guardando…':repertoire?'Volver a atributos oficiales':activateLabel}</button>
      <button type="button" class="button" aria-pressed="${official}" data-act="attribute-simulation" data-id="official"
        ${disabled}>${saving?'Guardando…':official?'Desactivar atributos oficiales':'Activar atributos oficiales'}</button>
      <button type="button" class="button" aria-pressed="${expanded}" data-act="attribute-simulation" data-id="expanded"
        ${disabled}>${saving?'Guardando…':expanded?'Desactivar plantilla B10.7':'Activar plantilla B10.7'}</button>
      <button type="button" class="button ghost" aria-pressed="${pilot}" data-act="attribute-simulation" data-id="pilot"
        ${disabled}>${saving?'Guardando…':pilot?'Desactivar atributos B10':'Activar atributos B10'}</button>
    </div>
    <details class="profile-source"><summary>Lanzadores del piloto ${pilotLabel} · ${profiles.length}</summary>
      <p class="small">Datos de PlayBall RD para partidos nuevos. Cada jugador figura en su franquicia del catálogo.</p>
      <p class="small">El piloto B11.4 favorece las rectas con tres bolas y los pitcheos rompientes con dos strikes y menos de tres bolas.</p>
      ${teams.map(({id,name})=>{
        const members=profiles.filter(player=>player.team===id).sort((a,b)=>a.name.localeCompare(b.name,'es'));
        return `<details class="profile-source"><summary>${escape(name)} · ${members.length}</summary>
          <ul>${members.map(player=>`<li>${escape(player.name)}</li>`).join('')}</ul>
        </details>`;
      }).join('')}
    </details>
  </div>`;
}

function stealPilotPanel({career,canChange,saving}){
  if(!career)return '';
  const selected=career.universe.stealSimulation;
  const runnerOnly=selected===CAREER_STEAL_MODEL;
  const catcher=selected===CAREER_CATCHER_STEAL_MODEL;
  const disabled=saving||!canChange?'disabled':'';
  return `<div class="integrity-item">
    <h3>Modelo de robos de base</h3>
    <p class="small">${catcher?'Piloto B12.3 · corredor y receptor':runnerOnly?'Piloto B12.1 · atributos del corredor':'Robos habituales'}</p>
    <div class="button-row">
      <button type="button" class="button" data-act="steal-simulation" aria-pressed="${runnerOnly}" ${disabled}>
        ${saving?'Guardando…':runnerOnly?'Desactivar piloto de robos':catcher?'Volver a robos B12.1':'Activar piloto de robos'}
      </button>
      <button type="button" class="button" data-act="catcher-steal-simulation" aria-pressed="${catcher}" ${disabled}>
        ${saving?'Guardando…':catcher?'Volver a robos habituales':'Activar robos con receptor B12.3'}
      </button>
    </div>
  </div>`;
}

function hitAdvancePilotPanel({career,canChange,saving}){
  if(!career)return '';
  const selected=career.universe.hitAdvanceSimulation===CAREER_HIT_ADVANCE_MODEL;
  return `<div class="integrity-item">
    <h3>Piloto de avances tras hits B12.2</h3>
    <p class="small">La Velocidad del corredor influye al ir de primera a tercera con un sencillo o al intentar anotar con un hit.</p>
    <button type="button" class="button" data-act="hit-advance-simulation" aria-pressed="${selected}" ${saving||!canChange?'disabled':''}>
      ${saving?'Guardando…':selected?'Desactivar piloto de avances':'Activar piloto de avances'}
    </button>
  </div>`;
}

function fieldingPilotPanel({career,canChange,saving}){
  if(!career)return '';
  const mode=career.universe.fieldingSimulation;
  const selected=mode===CAREER_RANGE_MODEL;
  const label=selected?'Volver a la defensa habitual':mode===CAREER_FIELDING_MODEL?'Cambiar al piloto de defensa B13.2':'Activar piloto de defensa B13.2';
  return `<div class="integrity-item">
    <h3>Piloto de defensa</h3>
    <p class="small">B13.2 usa Alcance y Reacción en rodados, líneas y elevados. El Fildeo sigue influyendo en los errores en rodados.</p>
    ${mode===CAREER_FIELDING_MODEL?'<p class="small">Activo · Fildeo en rodados B13.1</p>':''}
    <button type="button" class="button" data-act="fielding-simulation" aria-pressed="${selected}" ${saving||!canChange?'disabled':''}>
      ${saving?'Guardando…':label}
    </button>
  </div>`;
}

function calibrationSummary(escape){
  const rows=Object.entries(attributeCalibration.comparison).map(([code,result])=>`<tr>
    <th scope="row">${escape(names.get(code))}</th>
    <td>${result.method==='robust'?'Robusto':'Orden relativo'}</td><td>${result.validated}</td>
    <td>${result.mae.percentile??'—'}</td><td>${result.mae.robust??'—'}</td>
  </tr>`);
  return `<details class="profile-source"><summary>Validación de la calibración B10</summary>
    <p class="small">Comparación de 2023–24 y 2024–25 con la temporada regular 2025–26. Los errores son diferencias promedio en puntos de valoración. Un error menor indica más cercanía al orden observado en 2025–26.</p>
    <div class="scroll-table"><table class="table" aria-label="Validación de atributos B10">
      <thead><tr><th scope="col">Atributo</th><th scope="col">Método elegido</th><th scope="col">Casos</th><th scope="col">Error por orden</th><th scope="col">Error robusto</th></tr></thead>
      <tbody>${rows.join('')}</tbody>
    </table></div>
  </details>`;
}

export function renderAttributePilot(teams,escape,simulation={}){
  const teamNames=new Map(teams.map(({id,name})=>[id,name]));
  const {cohortSizes,sample}=attributePilot;
  const rows=Object.values(attributeCoverage);
  const estimated=rows.filter(row=>row.status==='estimated');
  const countEstimates=estimated.reduce((sum,row)=>sum+row.estimates.length,0);
  const groups=teams.map(({id,name})=>{
    const members=rows.filter(row=>row.teamId===id);
    const ready=members.filter(row=>row.status==='estimated').length;
    return `<tr><th scope="row">${escape(name)}</th><td>${members.length}</td><td>${ready}</td><td>${members.length-ready}</td></tr>`;
  });
  return `<section class="card" aria-labelledby="attribute-pilot-title">
    <h2 id="attribute-pilot-title" class="section-title">Piloto de atributos de carrera</h2>
    ${integrationPanel(simulation,teams,escape)}
    ${stealPilotPanel(simulation)}
    ${hitAdvancePilotPanel(simulation)}
    ${fieldingPilotPanel(simulation)}
    ${calibrationSummary(escape)}
    <p>${estimated.length} de ${rows.length} jugadores con estimaciones · ${countEstimates} valores en revisión</p>
    <p class="small">Serie regular LIDOM de 2023–24 a 2025–26. Abre una ficha desde Jugadores o desde el inventario para consultar sus estimaciones o el motivo pendiente.</p>
    <div class="scroll-table"><table class="table" aria-label="Cobertura histórica de atributos por franquicia">
      <thead><tr><th scope="col">Franquicia</th><th scope="col">Jugadores</th><th scope="col">Con estimaciones</th><th scope="col">Pendientes</th></tr></thead>
      <tbody>${groups.join('')}</tbody>
    </table></div>
    <details class="profile-source"><summary>Motivos pendientes</summary>
      <dl>${Object.entries(pendingLabels).map(([status,label])=>{
        const count=rows.filter(row=>row.status===status).length;
        return count?`<dt>${label}</dt><dd>${count} jugadores</dd>`:'';
      }).join('')}</dl>
    </details>
    <details class="profile-source"><summary>Muestra inicial de 12 jugadores</summary>
      <p class="small">Grupos de comparación del archivo V5 · ${cohortSizes.bateadores} bateadores, ${cohortSizes.abridores} abridores y ${cohortSizes.relevistas} relevistas.</p>
      <p class="small">El orden relativo usa la posición dentro del grupo. El método robusto mide la distancia a su mediana.</p>
      ${sample.map(row=>`<details class="profile-source">
        <summary>${escape(row.name)} · ${escape(teamNames.get(row.teamId)??row.teamId)} · ${escape(row.position)}</summary>
        ${estimateTable(row,escape)}
      </details>`).join('')}
    </details>
  </section>`;
}
