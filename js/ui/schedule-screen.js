import {stadiumLink} from './franchise-screen.js';
import {buildDatedSchedule,REST_DAYS_POLICY,scheduleDateLabel} from '../league/regular-schedule.js';
import {dominicanWinterHoliday} from '../league/dominican-winter-holidays.js';
import {hasShortStarterRest,starterRest} from '../league/starting-rotation.js';
import {checkGamePreparation} from '../league/game-preparation.js';
import {stadiumForGame} from '../league/stadiums.js';
import {renderCareerStandings} from './career-game-screen.js';
import {careerMatchId,careerSeasonResults} from '../league/career-games.js';
import {careerFinalSeries} from '../league/final-series.js';

export function renderSchedule(teams,teamUid,escape,{
  technical=true,
  careerTeamUid,calendar,starters={},players={},battingLineups={},careerTeam,reviewByUid,career,
  activeSeason,archiveLabels=[],viewedSeason='',canAdvance=false,calendarDatePolicy,
  selectedRoundDate='',canPlayRound=false,savingRound=false,canPlayLive=false,
  strictChronology=false,currentDate=''
}={}){
  const schedule=calendar??buildDatedSchedule(teams);
  const names=new Map(teams.map(team=>[team.teamUid,team.name]));
  const games=schedule.flatMap(({round,date,week,games})=>games.map(game=>({round,date,week,...game})));
  const visible=teamUid?games.filter(game=>game.homeTeamUid===teamUid||game.awayTeamUid===teamUid):games;
  const summary=teamUid
    ? `${visible.length} juegos · ${visible.filter(game=>game.homeTeamUid===teamUid).length} de local · ${visible.filter(game=>game.awayTeamUid===teamUid).length} de visitante`
    : `${schedule.length} jornadas · ${games.length} partidos · ${schedule.length} juegos por equipo`;
  const results=careerSeasonResults(career);
  const rounds=schedule.map(day=>({...day,finished:day.games.filter(game=>results.has(careerMatchId({...game,date:day.date}))).length}));
  const nextPendingRound=rounds.find(day=>day.finished<day.games.length)??null;
  const seasonHasChampion=!!(career&&careerFinalSeries(career)?.champion);

  const selectedRound=rounds.find(day=>day.date===selectedRoundDate)
    ??(viewedSeason?rounds.find(day=>day.finished>0):nextPendingRound)
    ??(viewedSeason?rounds[0]:rounds.at(-1));
  const isOwn=game=>!!careerTeamUid&&[game.homeTeamUid,game.awayTeamUid].includes(careerTeamUid);
  const resultFor=game=>results.get(careerMatchId(game))?.match.score;
  const isPlayableDate=date=>!strictChronology||viewedSeason||(!!nextPendingRound&&date===nextPendingRound.date);
  const preparationByDate=new Map();

  function preparationFor(game){
    if(!careerTeam)return null;
    if(!preparationByDate.has(game.date)){
      preparationByDate.set(game.date,checkGamePreparation(careerTeam,players,game,reviewByUid,career));
    }
    return preparationByDate.get(game.date);
  }

  function rosterLink(game){
    const rosterAction=viewedSeason||resultFor(game)?'Consultar roster':'Preparar roster';
    return `<button type="button" class="nav-link" data-act="roster-date" data-id="${escape(game.date)}"
      aria-label="${rosterAction} · Jornada ${game.round}">${rosterAction}</button>`;
  }

  function gameLink(game,score){
    if(!score&&(viewedSeason||!isOwn(game)))return '';
    if(!score&&strictChronology&&!isPlayableDate(game.date))return '<span class="small">En espera de fecha</span>';
    const label=score?'Ver Box Score':'Abrir partido';
    const pairing=`${names.get(game.awayTeamUid)} en ${names.get(game.homeTeamUid)}`;
    return `<button type="button" class="nav-link" data-act="career-game-open" data-id="${escape(game.date+'/'+game.gameId)}"
      aria-label="${escape(`${label} · Jornada ${game.round} · ${pairing}`)}">${label}</button>
      ${!score&&canPlayLive?`<button type="button" class="nav-link" data-act="live-regular" data-id="${escape(game.date)}"
        aria-label="${escape(`Jugar Play by Play · Jornada ${game.round} · ${pairing}`)}">Jugar Play by Play</button>`:''}`;
  }

  function renderGameColumns(game){
    const score=resultFor(game);
    const action=gameLink(game,score)||'—';
    const gameCell=`<td>${score?`<strong>${score.away} – ${score.home}</strong> · `:''}${action}</td>`;
    if(!isOwn(game))return `<td></td><td></td><td></td><td></td>${gameCell}`;
    const starterUid=starters[game.date];
    const name=players[starterUid]?.name??'Sin asignar';
    const preparation=preparationFor(game);
    const status=preparation?(preparation.ready?'Completa':'Pendiente'):'—';
    return `<td>${escape(name)}${starterUid&&hasShortStarterRest(starterRest(starters,game.date,starterUid))?' · descanso corto':''}</td>
      <td>${battingLineups[game.date]?.filter(slot=>slot.playerUid).length??0}/9</td>
      <td>${status}</td><td>${rosterLink(game)}</td>${gameCell}`;
  }

  function roundGame(game){
    const score=resultFor(game),own=isOwn(game);
    const rosterAvailable=own&&(!score||viewedSeason);
    const preparation=rosterAvailable&&!viewedSeason?preparationFor(game):null;
    const controls=gameLink(game,score)+(rosterAvailable?rosterLink(game):'');
    const badges=[
      game.doubleheader?`Doble Cartelera J${game.doubleheaderGame??1}`:null,
      game.regulationInnings===7?'7 inn.':null,
      game.isSuspendedContinuation?'Reanudación 9 inn.':null,
      !game.doubleheader&&game.rescheduledFromDate?'Reprogramado':null
    ].filter(Boolean);
    return `<article class="round-game ${own?'round-game-own':''}">
      <p class="round-game-status">${score?'Final':career?'Pendiente':'Programado'}${own?' · Tu equipo':''}${badges.length?` · ${escape(badges.join(' · '))}`:''}</p>
      <dl class="round-game-score">
        <div><dt>${escape(names.get(game.awayTeamUid))} <small class="small">· Visita</small></dt><dd>${score?.away??'—'}</dd></div>
        <div><dt>${escape(names.get(game.homeTeamUid))} <small class="small">· Local</small></dt><dd>${score?.home??'—'}</dd></div>
      </dl>
      <p class="round-game-venue">${stadiumLink(stadiumForGame(game),escape)}</p>
      ${preparation?`<p class="round-game-prep">${preparation.ready?'Preparación completa':'Preparación pendiente'}</p>`:''}
      ${controls?`<div class="button-row">${controls}</div>`:''}
    </article>`;
  }

  return `${renderCareerStandings(career,escape,technical)}<section class="card" aria-label="Calendario de la serie regular">
    ${calendarDatePolicy===REST_DAYS_POLICY||!activeSeason
      ?'<p class="small">Descanso los lunes y jueves, salvo feriados en República Dominicana.</p>'
      :'<p class="small">Calendario heredado. Conserva las fechas y los juegos de jueves de la temporada guardada.</p>'}
    ${activeSeason?`<div class="form-line">
      <label class="field"><span>Temporada del calendario</span><select class="control" id="calendar-season" ${savingRound?'disabled':''}>
        <option value="">${escape(activeSeason)} · actual</option>
        ${archiveLabels.map(label=>`<option value="${escape(label)}" ${label===viewedSeason?'selected':''}>${escape(label)} · archivada</option>`).join('')}
      </select></label>
      ${viewedSeason?'':`<button type="button" class="button" data-act="advance-calendar-season"
        ${canAdvance&&(!strictChronology||technical||seasonHasChampion)?'':'disabled'}
        title="${strictChronology&&!technical&&!seasonHasChampion?'Completa primero la temporada actual hasta definir campeón':''}">Preparar temporada siguiente</button>`}
    </div>`:''}
    ${selectedRound?`<section class="round-section" aria-labelledby="round-title">
      <div class="row-head" style="margin-bottom:6px">
        <h2 id="round-title" class="section-title" style="margin:0">Jornada ${selectedRound.round} · ${escape(scheduleDateLabel(selectedRound.date))}</h2>
        ${strictChronology&&!viewedSeason&&nextPendingRound&&selectedRound.date!==nextPendingRound.date
          ?`<button type="button" class="button ghost" data-act="fm-select-date" data-id="${escape(nextPendingRound.date)}">Volver a jornada activa (J${nextPendingRound.round})</button>`:''}
      </div>
      <p class="round-summary">${selectedRound.finished} de ${selectedRound.games.length} partidos jugados${strictChronology&&currentDate?` · Fecha actual: ${escape(scheduleDateLabel(currentDate))}`:''}</p>
      <div class="form-line">
        <label class="field"><span>Consultar jornada</span><select class="control" id="calendar-round" ${savingRound?'disabled':''}>
          ${rounds.map(day=>`<option value="${escape(day.date)}" ${day===selectedRound?'selected':''}>Jornada ${day.round} · ${escape(scheduleDateLabel(day.date))} · ${day.finished}/${day.games.length} jugados${strictChronology&&nextPendingRound&&day.date===nextPendingRound.date?' · PRÓXIMA':''}</option>`).join('')}
        </select></label>
        ${career&&!viewedSeason?`<button type="button" class="button primary" data-act="career-round-play" data-id="${escape(selectedRound.date)}"
          ${savingRound||!canPlayRound||selectedRound.finished===selectedRound.games.length||!isPlayableDate(selectedRound.date)?'disabled':''}>${savingRound?'Simulando jornada…':!isPlayableDate(selectedRound.date)&&nextPendingRound?`En espera · Juega primero la Jornada ${nextPendingRound.round}`:'Simular jornada'}</button>`:''}
      </div>
      <div id="round-games" class="round-games">
        ${selectedRound.games.map(game=>roundGame({...game,date:selectedRound.date,round:selectedRound.round,week:selectedRound.week})).join('')}
      </div>
    </section>`:''}
    <div class="field"><label for="calendar-team"><span>Franquicia en el calendario completo</span></label><select class="control" id="calendar-team" ${savingRound?'disabled':''}>
      <option value="">Todos los equipos</option>
      ${teams.map(team=>`<option value="${escape(team.teamUid)}" ${team.teamUid===teamUid?'selected':''}>${escape(team.name)}</option>`).join('')}
    </select></div>
    <p role="status"><strong>${summary}</strong></p>
    <div class="scroll-table"><table class="table" aria-label="Calendario completo de la serie regular">
      <thead><tr><th scope="col">Jornada</th><th scope="col">Fecha</th><th scope="col">Visitante</th><th scope="col">Local</th><th scope="col">Estadio</th>${careerTeamUid?'<th scope="col">Abridor</th><th scope="col">Titulares</th><th scope="col">Previa</th><th scope="col">Roster</th><th scope="col">Partido</th>':''}</tr></thead>
      <tbody>${visible.map(game=>{
        const holiday=dominicanWinterHoliday(game.date);
        return `<tr><th scope="row">${game.round}</th><td>${scheduleDateLabel(game.date)}${holiday?' · '+holiday+' (feriado)':''}</td>
        <td>${escape(names.get(game.awayTeamUid))}</td><td>${escape(names.get(game.homeTeamUid))}</td>
        <td>${stadiumLink(stadiumForGame(game),escape)}</td>
        ${careerTeamUid?renderGameColumns(game):''}
      </tr>`;}).join('')}</tbody>
    </table></div>
  </section>`;
}
