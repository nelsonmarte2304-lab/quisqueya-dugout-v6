import {DAILY_RECOVERY,HIGH_FATIGUE,MAX_PITCHES,careerPitchingWorkload,pitchingFatigue,pitchingStamina,careerPitchingStamina,recordedGamePitches} from '../league/pitching-workload.js';
import {scheduleDateLabel} from '../league/regular-schedule.js';
import {hasShortStarterRest,starterRest} from '../league/starting-rotation.js';
import {injuryForDay} from '../league/injuries.js';
import {bullpenRestriction} from '../league/bullpen-availability.js';

export function renderPitchingWorkload(team,players,date,careerSaving,escape,career,{allowManualEdit=false}={}){
  const workload=careerPitchingWorkload(career,team,date);
  const gamePitches=recordedGamePitches(career,date);
  const starters=team.rosterPlan?.startingPitchers??{};
  const assigned=starters[date];
  const daily=new Set(team.rosterPlan?.daily[date]??[]);
  const rows=players.filter(player=>player.listedPosition==='P').map(player=>{
    const staminaForDay=day=>careerPitchingStamina(career,player,day);
    return {player,stamina:staminaForDay(date),base:pitchingStamina(player),inDaily:daily.has(player.playerUid),
      ...pitchingFatigue(workload,date,player.playerUid,staminaForDay)};
  }).filter(row=>row.inDaily||row.pitches!==null||row.lastDate!==null);
  const bullpen=rows.filter(row=>row.inDaily&&row.player.playerUid!==assigned);
  const restrictions=new Map(bullpen.map(({player})=>[player.playerUid,bullpenRestriction(team,date,player.playerUid,career)]));
  const unreserved=bullpen.filter(row=>!restrictions.get(row.player.playerUid));
  const bullpenAvailable=unreserved.filter(row=>row.arrival<HIGH_FATIGUE).length;
  const bullpenLimited=unreserved.length-bullpenAvailable;
  const reserved=[...restrictions.values()].filter(restriction=>restriction?.type==='reserved').length;
  const shortRest=assigned&&hasShortStarterRest(starterRest(starters,date,assigned));
  const starterName=players.find(player=>player.playerUid===assigned)?.name;
  return `<section aria-labelledby="pitching-workload-heading">
    <h3 id="pitching-workload-heading" class="section-title">Carga de lanzadores</h3>
    <p class="small"><strong>Abridor</strong> ${escape(starterName??'Sin asignar')}
      · <strong>Bullpen</strong> ${bullpenAvailable} ${bullpenAvailable===1?'disponible':'disponibles'} · ${bullpenLimited} con carga alta${reserved?' · '+reserved+(reserved===1?' reservado para abrir':' reservados para abrir'):''}</p>
    <p class="small">Cada salida usa la Stamina disponible al inicio de su jornada. Si falta el dato, se suma un punto por lanzamiento. Cada día transcurrido recupera ${DAILY_RECOVERY} puntos. A partir de ${HIGH_FATIGUE} puntos al llegar se muestra carga alta.</p>
    ${rows.length?`<div class="scroll-table"><table class="table">
      <thead><tr><th scope="col">Lanzador</th><th scope="col">Disponibilidad</th><th scope="col">Stamina</th><th scope="col">Al llegar</th><th scope="col">Lanzamientos de la jornada</th><th scope="col">Después de lanzar</th></tr></thead>
      <tbody>${rows.map(({player,inDaily,stamina,base,arrival,lastDate,pitches,after})=>{
        const status=arrival>=HIGH_FATIGUE?'Carga alta':arrival>0?'En recuperación':lastDate?'Recuperado':'Sin uso previo registrado';
        const name=escape(player.name);
        const injured=injuryForDay(team,player.playerUid,date,career);
        const fromGame=gamePitches[player.playerUid]>0;
        const canEdit=(inDaily&&!injured)||pitches!==null;
        const warnings=[player.playerUid===assigned&&shortRest?'Descanso corto':null,arrival>=HIGH_FATIGUE?'Uso limitado':null].filter(Boolean);
        const restriction=restrictions.get(player.playerUid);
        const role=fromGame?'Lanzó en el partido':injured?'De baja':!inDaily?'Fuera del roster diario':player.playerUid===assigned?'Abridor'
          :restriction?.type==='reserved'?'Reservado para abrir · '+scheduleDateLabel(restriction.date)
            :arrival>=HIGH_FATIGUE?'Bullpen · uso limitado':'Bullpen · disponible';
        return `<tr><th scope="row">${name}</th>
          <td>${role}${player.playerUid===assigned&&warnings.length?` · ${warnings.join(' · ')}`:''}</td>
          <td>${stamina===null?'Sin dato · carga neutra':stamina===base?stamina+' · heredada':stamina+' · carrera (+'+(stamina-base)+')'}</td>
          <td><strong>${status} · ${arrival} pts</strong>${lastDate?`<br><span class="small">Último uso · ${scheduleDateLabel(lastDate)}</span>`:''}</td>
          <td>${fromGame?`${pitches} · Box Score`:allowManualEdit&&canEdit?`<form class="form-line" data-workload-uid="${escape(player.playerUid)}">
            <input class="control" type="number" name="pitches" min="1" max="${MAX_PITCHES}" step="1" required
              aria-label="Lanzamientos · ${name}" value="${pitches??''}" ${careerSaving?'disabled':''}>
            <button class="button" type="submit" name="operation" value="apply" aria-label="Aplicar lanzamientos · ${name}" ${careerSaving?'disabled':''}>Aplicar</button>
            ${pitches===null?'':`<button class="button ghost" type="submit" name="operation" value="remove" formnovalidate aria-label="Quitar registro · ${name}" ${careerSaving?'disabled':''}>Quitar registro</button>`}
          </form>`:pitches!==null?`${pitches} lanz.`:'—'}</td>
          <td>${after===null?'—':after+' pts'}</td></tr>`;
      }).join('')}</tbody></table></div>`
      :'<p class="small">Incluye un lanzador en el roster diario para registrar su uso.</p>'}
  </section>`;
}
