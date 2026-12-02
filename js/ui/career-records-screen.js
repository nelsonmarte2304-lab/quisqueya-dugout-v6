export function renderCareerRecords(board,teams,escape){
  const teamNames=uids=>escape(uids.map(uid=>teams[uid]?.name??uid).join(' / '));
  return `<section class="card" aria-labelledby="career-records-title">
    <div class="row-head"><h2 id="career-records-title" class="section-title" tabindex="-1">Récords históricos</h2>
      <button type="button" class="button ghost" data-act="career-season-stats">Volver a estadísticas</button>
    </div>
    <p>Mejores marcas individuales en una serie regular completa de esta carrera.</p>
    ${board.seasons.length?`<p class="small">Temporadas incluidas · ${board.seasons.map(escape).join(' · ')}</p>
      <div class="scroll-table"><table class="table" aria-label="Récords de una serie regular">
        <thead><tr><th scope="col">Categoría</th><th scope="col">Marca</th><th scope="col">Jugador</th>
          <th scope="col">Franquicia</th><th scope="col">Temporada</th></tr></thead>
        <tbody>${board.records.map(({label,best,holders})=>holders.length?holders.map(holder=>`<tr>
          <th scope="row">${escape(label)}</th><td>${best}</td><td>${escape(holder.name)}</td>
          <td>${teamNames(holder.teams)}</td><td>${escape(holder.season)}</td></tr>`).join('')
          :`<tr><th scope="row">${escape(label)}</th><td colspan="4">Sin marca registrada</td></tr>`).join('')}</tbody>
      </table></div>
      <p class="small">Si hay empate, aparecen todas las marcas. Las victorias y los salvamentos cuentan solo si el anotador los acreditó.</p>`
      :'<p class="empty">Completa los juegos de una serie regular para ver sus récords aquí.</p>'}
  </section>`;
}
