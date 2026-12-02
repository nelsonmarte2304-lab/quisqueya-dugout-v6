import {REFERENCE_STAFF_SEASON,referenceStaff} from '../league/reference-staff.js';
import {scheduleDateLabel} from '../league/regular-schedule.js';

export function renderReferenceStaff(teamUid,escape,career=null){
  const staff=referenceStaff(teamUid);
  if(!staff)return '';
  const isUserTeam=career?.manager?.currentTeamUid===teamUid&&Boolean(career?.manager?.name);
  const activeManager=isUserTeam?career.manager.name:staff.manager;
  const change=isUserTeam?null:staff.managerChange;
  const roles=[
    [activeManager,isUserTeam?'Dirigente (Tú)':(change?'Dirigente al inicio de temporada':'Dirigente')],
    [staff.pitching,'Coach de pitcheo'],[staff.batting,'Coach de bateo'],...staff.others
  ];
  return `<details>
    <summary>Cuerpo técnico ${REFERENCE_STAFF_SEASON}</summary>
    ${change?`<p><strong>${escape(change.manager)}</strong> · Dirigente nombrado el <time datetime="${escape(change.announcedOn)}">${scheduleDateLabel(change.announcedOn)}</time></p>
    <p><a class="nav-link" href="${escape(change.source)}" target="_blank" rel="noopener noreferrer">Ver anuncio del relevo</a></p>`:''}
    <p class="small">Anuncio de pretemporada.</p>
    <dl>${roles.map(([name,role])=>`<dt class="candidate-name">${escape(name)}</dt><dd class="small">${escape(role)}</dd>`).join('')}</dl>
    <p><a class="nav-link" href="${escape(staff.source)}" target="_blank" rel="noopener noreferrer">Ver comunicado oficial</a></p>
  </details>`;
}
