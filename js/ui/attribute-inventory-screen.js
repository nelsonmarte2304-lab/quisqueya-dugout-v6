import {attributeInventory} from '../league/attribute-inventory.js';
import {MARKET_POSITIONS} from '../league/player-market.js';
import {playerProfileLink} from './player-profile-screen.js';

const rank=new Map(MARKET_POSITIONS.map((position,index)=>[position,index]));
const byPosition=(left,right)=>(rank.get(left.player.listedPosition)??rank.size)-
  (rank.get(right.player.listedPosition)??rank.size)||left.player.name.localeCompare(right.player.name,'es');
const statusLabel={complete:'Completa',partial:'Parcial',missing:'Sin valores'};

export function renderAttributeInventory(catalog,escape){
  const {totals,pitchers,positionPlayers,franchises}=attributeInventory(catalog);
  const summaryRows=[['Todo el catálogo',totals],['Lanzadores',pitchers],['Jugadores de posición',positionPlayers]];
  return `<section class="card" aria-labelledby="attribute-inventory-title">
    <h2 id="attribute-inventory-title" class="section-title">Inventario de atributos</h2>
    <div class="scroll-table"><table class="table" aria-label="Cobertura de atributos heredados">
      <thead><tr><th scope="col">Grupo</th><th scope="col">Jugadores</th><th scope="col">Fichas completas</th><th scope="col">Parciales</th><th scope="col">Sin valores</th></tr></thead>
      <tbody>${summaryRows.map(([label,n])=>`<tr><th scope="row">${label}</th><td>${n.total}</td>
        <td>${n.complete}</td><td>${n.partial}</td><td>${n.missing}</td></tr>`).join('')}</tbody>
    </table></div>
    <p class="small">«Completa» indica que están todos los campos numéricos esperados de V3.3. Son valores heredados pendientes de revisión. Las estimaciones del laboratorio y las mejoras de entrenamiento quedan fuera de este conteo.</p>
    <p class="small">Lanzadores · Velocidad de pitcheo, control, movimiento y resistencia. Jugadores de posición · Contacto, poder, disciplina, velocidad de carrera, fildeo y brazo.</p>
    ${franchises.map(({team,players,counts})=>`<details class="profile-source">
      <summary>${escape(team.name)} · ${counts.total} jugadores · ${counts.complete} completas · ${counts.partial} parciales · ${counts.missing} sin valores</summary>
      <div class="scroll-table"><table class="table" aria-label="Atributos heredados de ${escape(team.name)}">
        <thead><tr><th scope="col">Jugador</th><th scope="col">Pos.</th><th scope="col">Ficha heredada</th><th scope="col">Campos con valor</th></tr></thead>
        <tbody>${players.sort(byPosition).map(({player,available,expected,missing,status})=>`<tr>
          <th scope="row">${playerProfileLink(player,escape)}</th><td>${escape(player.listedPosition)}</td>
          <td>${statusLabel[status]}${status==='partial'?`<span class="small"> · Faltan ${escape(missing.join(', '))}</span>`:''}</td>
          <td>${available}/${expected}</td></tr>`).join('')}</tbody>
      </table></div>
    </details>`).join('')}
  </section>`;
}
