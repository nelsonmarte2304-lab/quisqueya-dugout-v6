import {activeRepertoirePilot,repertoirePilotForMode} from '../engine/career-repertoires.js';
import {CAREER_STEAL_MODEL,CAREER_CATCHER_STEAL_MODEL} from '../engine/career-steal-ratings.js';
import {CAREER_HIT_ADVANCE_MODEL} from '../engine/career-hit-advances.js';
import {CAREER_RANGE_MODEL,isCareerFieldingModel} from '../engine/career-fielding.js';
import {MLB_PERMISSION_MODE_LABELS,mlbPermissionsMode} from '../league/mlb-permissions.js';
import {renderManagerProfileCard} from './manager-profile-ui.js';

export function renderPlayerSettings({career,canChange,saving},escape=x=>String(x??'')){
  if(!career)return `<section class="card settings-card">
    <h2 class="section-title">Simulación</h2>
    <p>Abre una carrera para ajustar sus partidos.</p>
    <button class="button primary" data-act="nav" data-id="saves" type="button">Mis carreras</button>
  </section>`;
  const {attributeSimulation,stealSimulation,hitAdvanceSimulation,fieldingSimulation}=career.universe;
  const repertoire=attributeSimulation===activeRepertoirePilot.mode;
  const catcher=stealSimulation===CAREER_CATCHER_STEAL_MODEL;
  const runner=stealSimulation===CAREER_STEAL_MODEL;
  const advances=hitAdvanceSimulation===CAREER_HIT_ADVANCE_MODEL;
  const fielding=fieldingSimulation===CAREER_RANGE_MODEL;
  const mlbMode=mlbPermissionsMode(career);
  const disabled=saving||!canChange?'disabled':'';
  const button=(action,label,pressed,id)=>`<button class="button ${pressed?'selected-setting':''}"
    type="button" data-act="${action}" ${id?`data-id="${id}"`:''} aria-pressed="${pressed}" ${disabled}>${label}</button>`;
  const row=(title,description,buttons)=>`<div class="settings-row"><div><h3>${title}</h3><p>${description}</p></div><div class="button-row">${buttons}</div></div>`;
  return `${renderManagerProfileCard(career,escape,{showLegacyPicker:true,saving,canMutate:canChange})}<section class="card settings-card" aria-labelledby="game-settings-title">
    <h2 class="section-title" id="game-settings-title">Simulación</h2>
    <p>Los cambios se guardan automáticamente y se mantienen en todas tus partidas.</p>
    ${row('Repertorios','Usa el repertorio registrado de los lanzadores con muestras suficientes.',
      button('attribute-simulation',repertoire?'Desactivar repertorios':repertoirePilotForMode(attributeSimulation)?'Actualizar repertorios':'Activar repertorios',repertoire,'repertoires'))}
    ${row('Robos de base','Ajusta los robos según los atributos del corredor o también los del receptor.',
      button('steal-simulation','Atributos del corredor',runner)+button('catcher-steal-simulation','Corredor y receptor',catcher))}
    ${row('Avances tras hits','La velocidad del corredor influye al tomar una base extra.',
      button('hit-advance-simulation',advances?'Desactivar avances':'Activar avances',advances))}
    ${row('Defensa','Usa Fildeo, Alcance y Reacción en los batazos al cuadro y a los jardines.',
      button('fielding-simulation',fielding?'Desactivar defensa':isCareerFieldingModel(fieldingSimulation)?'Actualizar defensa':'Activar defensa',fielding))}
    ${row('Permisos y Paradas MLB','Regula los topes escalonados de innings, turnos y fechas límite impuestos por organizaciones MLB/MiLB.',
      Object.entries(MLB_PERMISSION_MODE_LABELS).map(([modeKey,label])=>button('mlb-permissions-mode',label,mlbMode===modeKey,modeKey)).join(''))}
  </section>`;
}
