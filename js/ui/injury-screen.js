import {scheduleDateLabel} from '../league/regular-schedule.js';
import {playerMedicalStatus} from '../league/medical-engine.js';

export function renderInjuries(team,players,dateOrRound,options={},escape=v=>String(v??'')){
  const date=typeof dateOrRound==='string'?dateOrRound:(dateOrRound?.date??'');
  const {careerSaving=false,readOnly=false,career=null}=options??{};
  const playerMap=Array.isArray(players)?Object.fromEntries(players.map(p=>[p.playerUid,p])):(players??career?.players??{});
  const activeAuto=(team.autoMedicalEvents??[]).filter(ev=>!date||(ev.startDate<=date&&date<ev.returnDate));
  const manualPeriods=(team.injuryPeriods??[]).filter(p=>!p.autoMedical);

  return `<section class="card club-unit" aria-labelledby="injury-title">
    <div class="row-head">
      <h2 class="section-title" id="injury-title">Departamento Médico y Lista de Lesionados (Automático)</h2>
      <span class="tag">Motor Médico Activo</span>
    </div>
    <p class="small">Las lesiones, enfermedades estacionales y bajas disciplinarias se generan automáticamente tras cada jornada. Los jugadores <strong>Cuestionables</strong> pueden jugar con penalización de atributos o ser enviados a la IL.</p>

    ${activeAuto.length?`<div class="medical-status-list">
      ${activeAuto.map(ev=>{
        const player=playerMap[ev.playerUid];
        if(!player)return '';
        const isQ=ev.severity==='questionable';
        return `<div class="medical-event-card ${isQ?'questionable':'out'}">
          <div>
            <strong>${escape(player.name)}</strong>
            <span class="med-pill ${isQ?'questionable':'out'}">${isQ?`Cuestionable (-${Math.round((ev.penaltyPct??0.15)*100)}%)`:'Baja Médica / IL'}</span>
            <p class="small">${escape(ev.title)} · Desde ${escape(scheduleDateLabel(ev.startDate))} hasta ${escape(scheduleDateLabel(ev.returnDate))}</p>
          </div>
          ${isQ&&!readOnly?`<button type="button" class="button" data-act="send-to-il" data-id="${escape(ev.playerUid)}" ${careerSaving?'disabled':''}>Enviar a IL</button>`:''}
        </div>`;
      }).join('')}
    </div>`:'<p class="small">No hay bajas médicas ni molestias reportadas en este momento.</p>'}

    ${manualPeriods.length?`<ul class="club-list" aria-label="Bajas registradas">${manualPeriods.map(period=>{
      const player=playerMap[period.playerUid];
      const status=date?playerMedicalStatus(team,period.playerUid,date,career):null;
      const note=period.trainingDate?`<br><span class="small">Entrenamiento del ${scheduleDateLabel(period.trainingDate)}</span>`:'';
      return `<li><span>${escape(player?.name??period.playerUid)}${note} · desde ${scheduleDateLabel(period.startDate)} hasta ${scheduleDateLabel(period.returnDate)}${status?.status==='out'?' · En IL':''}</span>
        ${readOnly||period.trainingDate?'':`<button type="button" class="button" data-act="clear-injury"
          data-id="${escape(period.playerUid)}:${period.startDate}" ${careerSaving?'disabled':''}>Quitar baja de ${escape(player?.name??period.playerUid)}</button>`}
      </li>`;
    }).join('')}</ul>`:''}
  </section>`;
}
