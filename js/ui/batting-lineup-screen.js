import {battingLineupForDate,canBatAtPosition,lineupOutOfPositionWarnings} from '../league/batting-lineups.js';
import {injuryForDay} from '../league/injuries.js';
import {playerHandedness,playerSecondaryPositions,positionFamiliarity} from '../league/player-bt-positions.js';

export function renderBattingLineup(club,players,date,careerSaving,escape,career){
  const daily=new Set(club.rosterPlan?.daily[date]??[]);
  const hitters=players.filter(player=>daily.has(player.playerUid)&&player.listedPosition!=='P');
  const lineup=battingLineupForDate(club,date);
  const used=new Set(lineup.map(slot=>slot.playerUid).filter(Boolean));
  const playerMap=Object.fromEntries(players.map(p=>[p.playerUid,p]));
  const oopWarnings=lineupOutOfPositionWarnings(lineup,playerMap);
  const hasCritical=oopWarnings.some(w=>w.severity==='CRITICAL');
  const tierRank={PRIMARY:0,SECONDARY:1,OUT_OF_POSITION:2};
  return `<section aria-labelledby="batting-lineup-title">
    <div class="row-head">
      <h3 id="batting-lineup-title" tabindex="-1" class="section-title">Alineación y orden al bate</h3>
      <strong role="status">Titulares · ${used.size}/${lineup.length}</strong>
    </div>
    ${oopWarnings.length?`<div class="oop-alert ${hasCritical?'critical':'warning'}" role="alert">
      <strong>${hasCritical?'⚠ Alerta crítica de defensa':'⚠ Aviso de alineación'}</strong>
      <ul>${oopWarnings.map(w=>`<li>${escape(w.message)}</li>`).join('')}</ul>
    </div>`:''}
    ${hitters.length?`<p class="small">Elige un bateador distinto del diario para cada posición. Puedes asignar cualquier posición (con penalización defensiva si juega fuera de posición).</p>
      <div class="button-row">
        <button type="button" class="button" data-act="complete-lineup" ${careerSaving?'disabled':''}>Completar alineación</button>
        <button type="button" class="button" data-act="complete-lineup-ratings" ${careerSaving?'disabled':''}>Completar por atributos</button>
      </div>
      <p class="small">Por atributos, los puestos libres priorizan Fildeo en defensa y Contacto para el bateador designado. Usa los valores al inicio de la jornada.</p>
      <div class="scroll-table"><table class="table" aria-label="Orden al bate">
        <thead><tr><th scope="col">Turno</th><th scope="col">Posición</th><th scope="col">Bateador</th><th scope="col">Mover turno</th></tr></thead>
        <tbody>${lineup.map(({position,playerUid},index)=>{
          const available=hitters.filter(player=>canBatAtPosition(player,position)
            &&(player.playerUid===playerUid||(!used.has(player.playerUid)&&!injuryForDay(club,player.playerUid,date,career))))
            .sort((a,b)=>tierRank[positionFamiliarity(a,position).tier]-tierRank[positionFamiliarity(b,position).tier]||a.name.localeCompare(b.name,'es'));
          const arrow=(step,caption,symbol,edge)=>`<button type="button" class="button ghost"
            data-act="${step}" data-id="${position}" aria-label="${caption} ${position}" ${edge||careerSaving?'disabled':''}>${symbol}</button>`;
          return `<tr><th scope="row">${index+1}</th><td>${position}</td>
            <td><select class="control" id="lineup-${position}" data-lineup-position="${position}"
              aria-label="Bateador ${position}" ${careerSaving?'disabled':''}>
              <option value="">Sin asignar</option>
              ${available.map(player=>{
                const fam=positionFamiliarity(player,position);
                const bt=playerHandedness(player);
                const sec=playerSecondaryPositions(player);
                const secTxt=sec.length?` (${sec.join('/')})`:'';
                const tag=fam.tier==='SECONDARY'?' · secundaria':fam.tier==='OUT_OF_POSITION'?' · fuera de posición':'';
                return `<option value="${escape(player.playerUid)}" ${player.playerUid===playerUid?'selected':''}>
                  ${escape(player.name)} · ${escape(player.listedPosition)}${escape(secTxt)} · B/L ${escape(bt.label)}${tag}</option>`;
              }).join('')}
              </select>${available.length?'':'<span class="small">Sin bateador elegible en el diario.</span>'}</td>
            <td>${arrow('lineup-up','Subir','↑',index===0)} ${arrow('lineup-down','Bajar','↓',index===lineup.length-1)}</td></tr>`;
        }).join('')}</tbody>
      </table></div>`
      :'<p class="small">Incluye jugadores de posición en el roster diario para preparar la alineación.</p>'}
  </section>`;
}
