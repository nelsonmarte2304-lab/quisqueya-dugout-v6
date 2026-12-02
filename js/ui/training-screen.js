import {MAX_TRAINING_COACH_NAME_LENGTH,REST_RECOVERY_POINTS,TRAINING_ACTIVITIES,TRAINING_FOCUSES,TRAINING_INTENSITIES,summarizeTrainingDays,
  TRAINING_OVERLOAD_THRESHOLDS,trainingAppliesToPosition,trainingDays,trainingFatigueByDate,
  trainingOverloadRisk,trainingProgressByArea} from '../league/training-plan.js';
import {scheduleDateLabel} from '../league/regular-schedule.js';
import {renderCareerProgression} from './career-progression-screen.js';
import {injuryForDay} from '../league/injuries.js';
import {playerTrainingPlan} from '../league/player-training-plan.js';
import {referenceStaff} from '../league/reference-staff.js';
import {sectionNav,sectionPanel} from './club-ui.js';
import {teamLogo} from './team-logos.js';

const weekday=new Intl.DateTimeFormat('es-DO',{weekday:'long',timeZone:'UTC'});
const riskLabels={low:'Bajo',elevated:'Elevado',high:'Alto'};

function renderCoachChoice(title,field,name,members,saving,escape){
  const input=`<input class="control" name="${field}" maxlength="${MAX_TRAINING_COACH_NAME_LENGTH}"
    value="${escape(name)}" ${saving?'disabled':''}>`;
  if(!members.length)return `<label class="field"><span>${title}</span>${input}</label>`;
  const choice=name&&!members.some(([member])=>member===name)?'custom':name;
  return `<label class="field"><span>${title}</span><select class="control" name="${field}Choice"
    data-training-coach-choice="${field}" ${saving?'disabled':''}>
    <option value="">${field==='assistantName'?'Sin asistente':'Sin nombre asignado'}</option>
    ${members.map(([member,role])=>`<option value="${escape(member)}" ${choice===member?'selected':''}>
      ${escape(member)} · ${escape(role)}</option>`).join('')}
    <option value="custom" ${choice==='custom'?'selected':''}>Escribir otro nombre</option>
  </select></label>
  <div data-training-coach-name="${field}" ${choice==='custom'?'':'hidden'}>
    <label class="field"><span>Nombre · ${title}</span>${input}</label>
  </div>`;
}

function renderTrainingProgress(player,areas,escape){
  const progress=(sessions,points)=>`${sessions} ${sessions===1?'sesión':'sesiones'} · ${points} ${points===1?'punto':'puntos'}`;
  return `<section aria-labelledby="training-progress-title" class="integrity-item">
    <h3 id="training-progress-title" class="section-title">Progreso individual · ${escape(player.name)}</h3>
    <p class="small">Solo cuenta la práctica registrada. El acumulado llega hasta el final de la semana elegida.</p>
    <div class="scroll-table"><table class="table" aria-label="Progreso por área">
      <thead><tr><th scope="col">Área</th><th scope="col">Semana elegida</th><th scope="col">Acumulado de temporada</th></tr></thead>
      <tbody>${areas.map(area=>`<tr><th scope="row">${TRAINING_ACTIVITIES[area.activity]}</th>
        <td>${progress(area.weekSessions,area.weekPoints)}</td><td>${progress(area.totalSessions,area.totalPoints)}</td></tr>`).join('')}</tbody>
    </table></div>
  </section>`;
}

export function renderTraining({career,week,playerUid='',archiveLabels=[],viewedSeason='',dirty,saving,store,section='agenda',logos},escape){
  if(!career)return `<section class="card">
    <p>Abre o crea una carrera para planificar entrenamientos.</p>
    <div class="button-row">
      <button type="button" class="button primary" data-act="nav" data-id="saves">Mis carreras</button>
      <button type="button" class="button" data-act="new" ${store?'':'disabled'}>Nueva carrera</button>
    </div>
  </section>`;

  const teamUid=career.manager.currentTeamUid;
  const team=career.teams[teamUid],plan=team.trainingPlan??{};
  const staff=team.trainingStaff,assistant=staff?.assistant;
  const announced=referenceStaff(teamUid,career.universe.seasonLabel);
  const coaches=announced?[[announced.pitching,'Coach de pitcheo'],[announced.batting,'Coach de bateo'],...announced.others]:[];
  const players=team.candidatePlayerUids.map(uid=>career.players[uid]).sort((a,b)=>a.name.localeCompare(b.name,'es'));
  const selectedPlayer=players.find(player=>player.playerUid===playerUid);
  const days=trainingDays(career.universe.rosterCalendar,teamUid);
  const weeks=[...new Set(days.map(day=>day.week))];
  const chosenWeek=weeks.includes(week)?week:weeks[0];
  const shown=days.filter(day=>day.week===chosenWeek);
  const summary=summarizeTrainingDays(plan,shown);
  const canPractice=date=>!selectedPlayer||!injuryForDay(team,selectedPlayer.playerUid,date,career);
  const individualPlan=selectedPlayer?playerTrainingPlan(career,team,selectedPlayer.playerUid):plan;
  const fatigue=trainingFatigueByDate(individualPlan,days,selectedPlayer?.listedPosition,canPractice);
  const weekStart=fatigue.get(shown[0]?.date)?.before??0;
  const weekEnd=fatigue.get(shown.at(-1)?.date)?.after??0;
  const locked=!!viewedSeason||saving;
  const injuriesBySession=new Map((team.injuryPeriods??[]).filter(period=>period.trainingDate)
    .map(period=>[period.trainingDate,period]));
  const options=(values,selected)=>Object.entries(values).map(([value,label])=>
    `<option value="${value}" ${value===selected?'selected':''}>${label}</option>`).join('');
  const sections=[['agenda','Agenda semanal'],...(selectedPlayer?[['progreso','Progreso individual']]:[]),...(!viewedSeason?[['tecnicos','Cuerpo técnico']]:[])];
  const active=sections.some(([id])=>id===section)?section:'agenda';
  const activityRows=shown.map(({date,game})=>{
    const dateName=scheduleDateLabel(date);
    const dayName=weekday.format(new Date(date+'T00:00:00Z'));
    const home=game?.homeTeamUid===teamUid;
    const opponent=game?career.teams[home?game.awayTeamUid:game.homeTeamUid].name:null;
    const session=plan[date];
    const editLocked=locked||session?.completed;
    const status=session?.completed?(session.activity==='rest'?'Descanso registrado':'Realizada'):session?'Planificada':'Sin sesión';
    const action=session?.completed?'Reabrir':session?.activity==='rest'?'Registrar descanso':'Registrar sesión';
    const {before,after}=fatigue.get(date);
    const injured=!canPractice(date);
    const otherGroup=session&&selectedPlayer&&!trainingAppliesToPosition(session.activity,selectedPlayer.listedPosition);
    const risk=trainingOverloadRisk(session,before,selectedPlayer?.listedPosition,!injured);
    const generated=injuriesBySession.get(date);
    return `<article class="training-day ${session?.completed?'is-recorded':''}" data-training-card="${date}">
      <header><div><h3>${dayName}</h3><time datetime="${date}">${dateName}</time></div>
        <span class="training-day-status">${status}</span></header>
      <p class="training-opponent">${opponent?`${home?'Local':'Visita'} · ${escape(opponent)}`:'Sin partido'}</p>
      <label class="field"><span>Actividad</span><select class="control" id="training-activity-${date}" data-training-date="${date}" data-training-field="activity"
        aria-label="Actividad · ${dateName}" ${editLocked?'disabled':''}>
        <option value="">Sin sesión</option>${options(TRAINING_ACTIVITIES,session?.activity)}
      </select></label>
      <label class="field"><span>Intensidad</span><select class="control" id="training-intensity-${date}" data-training-date="${date}" data-training-field="intensity"
        aria-label="Intensidad · ${dateName}" ${editLocked||!session?.intensity?'disabled':''}>
        <option value="">—</option>${options(TRAINING_INTENSITIES,session?.intensity)}
      </select></label>
      <div class="training-day-load"><span>Fatiga</span><strong>${before} → ${after} pts${injured?' · De baja':otherGroup?' · Otro grupo':''}</strong>
        ${selectedPlayer?`<span>Riesgo</span><strong class="${risk?.level??''}">${risk?`${riskLabels[risk.level]} · ${risk.projectedFatigue} pts`:'—'}</strong>`:''}</div>
      ${session?.practiceBonus?' <span class="tag good">+1 práctica</span>':''}${session?.practiceCoach?` <p class="small">Con ${escape(session.practiceCoach)}</p>`:''}
      ${generated?`<p class="small"><strong>Baja de entrenamiento</strong> · ${escape(career.players[generated.playerUid].name)} · Regreso ${scheduleDateLabel(generated.returnDate)}</p>`:''}
      ${session&&!viewedSeason?`<button type="button" class="button ${session.completed?'ghost':'primary'}" data-act="${session.completed?'training-reopen':'training-register'}"
        data-id="${date}" aria-label="${action} · ${dateName}" ${saving?'disabled':''}>${action}</button>`:''}
    </article>`;
  }).join('');

  return `<div class="stack"><section class="card club-hero" aria-label="Plan de entrenamientos">
    <div class="row-head">
      <h2 class="section-title team-identity">${teamLogo(logos,teamUid)}${escape(team.name)}</h2>
      ${viewedSeason?'<span class="tag">SOLO CONSULTA</span>':''}
    </div>
    <div class="form-line">
      <label class="field"><span>Temporada del plan</span><select class="control" id="training-season" ${saving?'disabled':''}>
        ${viewedSeason?'<option value="">Temporada actual</option>':`<option value="">${escape(career.universe.seasonLabel)} · actual</option>`}
        ${archiveLabels.map(label=>`<option value="${escape(label)}" ${label===viewedSeason?'selected':''}>${escape(label)} · archivada</option>`).join('')}
      </select></label>
      <label class="field"><span>Semana del plan</span><select class="control" id="training-week" ${saving?'disabled':''}>
        ${weeks.map(item=>`<option value="${item}" ${item===chosenWeek?'selected':''}>Semana del ${scheduleDateLabel(item)}</option>`).join('')}
      </select></label>
      <label class="field"><span>Jugador para fatiga y progreso</span><select class="control" id="training-player" ${saving?'disabled':''}>
        <option value="">Equipo completo</option>
        ${players.map(player=>`<option value="${escape(player.playerUid)}" ${player===selectedPlayer?'selected':''}>${escape(player.name)} · ${escape(player.listedPosition)}</option>`).join('')}
      </select></label>
    </div>
    <div class="club-metrics" role="status">
      <div class="club-metric"><span>Registros</span><strong>${summary.registered}/${summary.scheduled}</strong></div>
      <div class="club-metric" aria-label="Carga realizada ${summary.completedPoints} pts"><span>Carga realizada</span><strong>${summary.completedPoints} pts</strong><small>Carga pendiente ${summary.pendingPoints} pts</small></div>
      <div class="club-metric"><span>Fatiga de entrenamiento · ${escape(selectedPlayer?.name??'Equipo completo')}</span>
        <strong>${weekStart} → ${weekEnd} pts</strong><small>Inicio de semana ${weekStart} pts · Cierre de semana ${weekEnd} pts</small></div>
    </div>
    ${viewedSeason?'':`<div class="training-delegation-box">
      <label class="training-risk-option">
        <input type="checkbox" id="training-auto-delegation" ${team.autoTrainingDelegated?'checked':''} ${saving?'disabled':''}>
        <span><strong>Delegar entrenamientos al Cuerpo Técnico (Automático semanal)</strong> · Responsable: ${escape(staff?.coachName||announced?.pitching||'Cuerpo Técnico')}</span>
      </label>
      <p class="small" style="margin:4px 0 0">Cada lunes el coach asigna y ajusta los planes según edad, rol y atributos más débiles (desarrollo en jóvenes y mantenimiento en veteranos) y envía un resumen a tu Bandeja.</p>
    </div>
    <div class="button-row">
      <button type="button" class="button primary" data-act="save" ${!dirty||saving||!store?'disabled':''}>Guardar plan</button>
      <span class="small" role="status">${saving?'Guardando…':dirty?'Cambios sin guardar.':'Sin cambios pendientes.'}</span>
    </div>`}
  </section>
  ${sectionNav('Secciones de entrenamiento',sections,active)}
  ${sectionPanel('agenda',active,`<section class="card club-unit" aria-labelledby="training-agenda-title">
    <h2 id="training-agenda-title" class="section-title">Agenda semanal</h2>
    <div class="training-week-grid">${activityRows}</div>
    <details class="profile-source"><summary>Cómo se calcula la carga</summary>
      <p class="small">Ligera suma 1 punto, moderada 2 y alta 3. Un descanso registrado recupera hasta ${REST_RECOVERY_POINTS} puntos.</p>
      <p class="small">El pitcheo aplica a lanzadores. El bateo y la defensa aplican a jugadores de posición. El acondicionamiento y descanso aplican a toda la franquicia.</p>
    </details>
    ${viewedSeason?'':`<label class="training-risk-option"><input type="checkbox" id="training-injury-simulation" ${team.simulateTrainingInjuries?'checked':''} ${saving?'disabled':''}>
      Simular bajas por sobrecarga al registrar sesiones</label>
    <p class="small">Las bajas simuladas empiezan al día siguiente. Reabrir una sesión retira la baja que generó.</p>`}
  </section>`)}
    ${viewedSeason?'':sectionPanel('tecnicos',active,`<section class="card club-unit" aria-labelledby="training-staff-title">
      <h3 id="training-staff-title" class="section-title">Cuerpo técnico</h3>
      <label class="field"><span>Enfoque de entrenamiento</span><select class="control" id="training-focus" ${saving?'disabled':''}>
        <option value="">Sin especialidad</option>
        ${TRAINING_FOCUSES.map(activity=>`<option value="${activity}" ${activity===team.trainingFocus?'selected':''} ${activity===assistant?.focus?'disabled':''}>${TRAINING_ACTIVITIES[activity]}</option>`).join('')}
      </select></label>
      <form id="training-staff-form" class="form-line">
        ${renderCoachChoice('Entrenador principal','coachName',staff?.coachName??'',coaches,saving,escape)}
        ${renderCoachChoice('Entrenador asistente','assistantName',assistant?.name??'',coaches,saving,escape)}
        <label class="field"><span>Enfoque del asistente</span><select class="control" name="assistantFocus" ${saving?'disabled':''}>
          <option value="">Sin asistente</option>
          ${TRAINING_FOCUSES.map(activity=>`<option value="${activity}" ${activity===assistant?.focus?'selected':''} ${activity===team.trainingFocus?'disabled':''}>${TRAINING_ACTIVITIES[activity]}</option>`).join('')}
        </select></label>
        <button class="button" type="submit" ${saving?'disabled':''}>Aplicar cuerpo técnico</button>
      </form>
      ${announced?`<p class="small">Especialistas anunciados para el inicio de temporada. Pitcheo · ${escape(announced.pitching)}. Bateo · ${escape(announced.batting)}.</p>
      <button type="button" class="button ghost" data-act="use-reference-staff" ${saving?'disabled':''}>Cargar coaches de pitcheo y bateo</button>`:''}
      <p class="small">Cada especialidad aporta 1 punto de práctica a quienes participan. ${announced?'Elige a los entrenadores del listado de tu franquicia y asigna sus enfoques en el juego.':'Para retirar al asistente, borra su nombre y elige «Sin asistente» como enfoque.'} Usa «Guardar plan» para conservar los cambios.</p>
    </section>`)}
    ${selectedPlayer?sectionPanel('progreso',active,`<section class="card club-unit training-individual">
      ${renderTrainingProgress(selectedPlayer,
      trainingProgressByArea(individualPlan,days,selectedPlayer.listedPosition,chosenWeek,undefined,canPractice),escape)}
      ${renderCareerProgression(career,selectedPlayer,escape,chosenWeek)}
      <p class="small">Riesgo de sobrecarga elevado desde ${TRAINING_OVERLOAD_THRESHOLDS.elevated} puntos y alto desde ${TRAINING_OVERLOAD_THRESHOLDS.high}. Durante una baja, la fatiga solo baja con descansos registrados.</p>
    </section>`):''}
  </div>`;
}
