import {readManagerProfile} from '../core/manager-profile.js';
import {renderExpandedRatings} from './career-expanded-ratings-screen.js';
import {renderPositionAttributeGuide} from './attribute-framework-screen.js';
import {renderProfileAttributeCoverage} from './attribute-pilot-screen.js';
import {scheduleDateLabel} from '../league/regular-schedule.js';
import {careerStatPhases} from '../league/career-season-stats.js';
import {careerSabermetrics,renderSabermetricsPanel} from '../league/career-sabermetrics.js';
import {playerAwardsHistory} from '../league/awards.js';
import {rosterConditionReference} from '../league/rosters.js';
import {renderCareerProgression} from './career-progression-screen.js';
import {teamLogo} from './team-logos.js';
import {moraleTier,playerMoraleValue,readPlayerFormBoost} from '../league/player-morale.js';
import {renderIndividualTalkSection} from './clubhouse-talks-ui.js';
import {resolveCurrentCareerDate} from '../league/fm-calendar.js';
import {playerMlbPermissionUsage} from '../league/mlb-permissions.js';
import {playerMedicalStatus} from '../league/medical-engine.js';
import {playerAgeInSeason} from '../league/player-ages.js';
import {renderPlayerAvatar} from './player-avatar.js';
import {formatHandednessLong,playerHandedness,playerPrimaryPosition,playerSecondaryPositions} from '../league/player-bt-positions.js';

function playerAgeLabel(player,career){
  const age=playerAgeInSeason(player,career);
  return Number.isFinite(age)?`${age} años`:'Por documentar';
}

function playerSilhouetteSvg(isPitcher){
  if(isPitcher){
    return `<svg class="profile-silhouette" viewBox="0 0 120 140" aria-hidden="true">
      <defs>
        <linearGradient id="qdSilGradP" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.9"/>
          <stop offset="100%" stop-color="#f59e0b" stop-opacity="0.85"/>
        </linearGradient>
      </defs>
      <circle cx="60" cy="28" r="14" fill="url(#qdSilGradP)"/>
      <path d="M44 21c6-7 26-7 32 0l8 3-10 4H46z" fill="#0f172a" stroke="#f59e0b" stroke-width="1.5"/>
      <path d="M42 46c4-4 32-4 36 0l14 18-10 10-10-12v34l16 32H74l-14-24-14 24H32l16-32V62L34 74 24 64z" fill="url(#qdSilGradP)" opacity="0.92"/>
      <circle cx="95" cy="54" r="5" fill="#f8fafc" stroke="#f59e0b" stroke-width="1.5"/>
    </svg>`;
  }
  return `<svg class="profile-silhouette" viewBox="0 0 120 140" aria-hidden="true">
    <defs>
      <linearGradient id="qdSilGradB" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.9"/>
        <stop offset="100%" stop-color="#f59e0b" stop-opacity="0.85"/>
      </linearGradient>
    </defs>
    <circle cx="58" cy="28" r="14" fill="url(#qdSilGradB)"/>
    <path d="M43 21c6-7 24-7 30 0l8 3-10 4H45z" fill="#0f172a" stroke="#38bdf8" stroke-width="1.5"/>
    <path d="M40 46c4-4 32-4 36 0l12 16-8 10-10-10v34l14 32H70l-12-24-12 24H32l14-32V62L32 72l-8-10z" fill="url(#qdSilGradB)" opacity="0.92"/>
    <path d="M80 22l22 36-5 3-22-36z" fill="#f59e0b" stroke="#0f172a" stroke-width="1.2"/>
  </svg>`;
}

export function playerOwners(career){
  const owners=new Map();
  for(const team of Object.values(career?.teams??{})){
    for(const uid of team.candidatePlayerUids)owners.set(uid,team);
  }
  return owners;
}

export function playerProfileLink(player,escape){
  return `<button type="button" class="nav-link player-profile-link" data-act="detail" data-id="${escape(player.playerUid)}"
    aria-label="Ver ficha de ${escape(player.name)}">${escape(player.name)}</button>`;
}

const rate=(value,digits)=>value?.toFixed(digits)??'—';
const savePercentage=new Intl.NumberFormat('es-DO',{style:'percent',minimumFractionDigits:1,maximumFractionDigits:1});
export const formatSavePercentage=value=>value==null?'—':savePercentage.format(value);
const innings=outs=>`${Math.floor(outs/3)}.${outs%3}`;

function statCards(row,kind,teams,escape){
  const batting=kind==='Bateo';
  const data=batting
    ?[['Juegos',row.GP],['AVG',rate(row.AVG,3)],['OPS',rate(row.OPS,3)],['Hits',row.H],['Jonrones',row.HR],['Bases robadas',row.SB],...(row.PB?[['Passed Balls',row.PB]]:[])]
    :[['Juegos',row.GP],['Aperturas',row.GS],['Innings',innings(row.outs)],['Efectividad',rate(row.ERA,2)],['WHIP',rate(row.WHIP,2)],['Ponches',row.SO],
      ['Wild Pitches',row.WP??0],['Ganados',row.W],['Perdidos',row.L],['Salvamentos',row.SV],['Salvamentos desperdiciados',row.BS??'—'],['Oportunidades de salvamento',row.SVO??'—'],
      ['Porcentaje de salvamento',formatSavePercentage(row.SVPct)],['Holds',row.HLD??'—']];
  const teamNames=row.teams.map(uid=>teams[uid]?.name??uid);
  return `<div class="profile-stat-block">
    <h3>${kind}</h3>
    <p class="small">${escape(teamNames.join(' · '))}</p>
    <dl class="profile-stats">${data.map(([label,value])=>`<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>
    ${!batting&&row.unresolvedER?'<p class="small">Efectividad pendiente por carreras limpias sin resolver.</p>':''}
  </div>`;
}

const option=(value,text,selected,escape)=>
  `<option value="${escape(value)}"${value===selected?' selected':''}>${escape(text)}</option>`;

export function renderPlayerProfile({player,career,sourceTeam,review,owner,season,phase,stats,backLabel,matchContext,developmentMode=true,logos={},playerPhotos={},individualTalkOpen=false,lastIndividualTalk=null,saving=false,canMutate=true},escape){
  const {condition,source}=rosterConditionReference(player,review);
  const birth=review?.paisNacimiento??'Por documentar';
  const nationality=review?.nacionalidadPublicada??'Por documentar';
  const references=[
    ['País de nacimiento',review?.nacimientoFuentes??[]],
    ['Nacionalidad publicada',(review?.nacionalidadFuentes??[]).map(entry=>entry.fuente)],
    ['Condición LIDOM',(review?.condicionFuentes??[]).map(entry=>entry.fuente)]
  ].flatMap(([label,urls])=>[...new Set(urls)].filter(url=>url.startsWith('https://')).map(url=>({label,url})));
  const batting=stats?.batting.find(row=>row.playerUid===player.playerUid);
  const pitching=stats?.pitching.find(row=>row.playerUid===player.playerUid);
  const seasons=career?[career.universe.seasonLabel,...(career.universe.calendarArchive??[]).map(item=>item.seasonLabel).reverse()]:[];
  const displayTeam=career?(owner?.name??'Sin franquicia asignada'):sourceTeam;
  const teamUid=owner?.teamUid??player.sourceTeamId;
  const isPitcher=String(player.listedPosition??'').toUpperCase().startsWith('P');
  const ageText=playerAgeLabel(player,career);
  const moralVal=career?playerMoraleValue(player):null;
  const moralInfo=moralVal!==null?moraleTier(moralVal):null;
  const formBoost=career?readPlayerFormBoost(career,player.playerUid):null;
  const isOwnActivePlayer=Boolean(career&&owner?.teamUid&&owner.teamUid===career.manager?.currentTeamUid&&!player.retired);
  const moralNote=moralVal!==null?(moralVal>=80?'Bono clutch activo (+2% a +3% en turnos clave).':moralVal<=25?'Descontento: -3% en rendimiento y posible pedido de reunión.':'Estado anímico estable.'):'';
  const awardsList=career?playerAwardsHistory(career,player.playerUid):[];
  const currentCareerDate=career?resolveCurrentCareerDate(career):'';
  const mlbPerm=career?playerMlbPermissionUsage(career,player.playerUid,currentCareerDate):null;
  const medStatus=career&&owner&&currentCareerDate?playerMedicalStatus(owner,player.playerUid,currentCareerDate,career):null;
  const isInjured=Boolean(medStatus&&medStatus.status!=='healthy'&&medStatus.event?.kind!=='mlb_shutdown');
  const recoveryDays=isInjured&&medStatus.event?.returnDate&&currentCareerDate
    ?Math.max(1,Math.round((Date.parse(medStatus.event.returnDate)-Date.parse(currentCareerDate))/86400000))
    :null;
  const profileAction=isOwnActivePlayer
    ?`<button type="button" class="button primary" data-act="inbox-open-contract" data-id="${escape(player.playerUid)}" ${saving?'disabled':''}>Negociar contrato</button>`
    :(career&&!player.retired
      ?(owner?.teamUid
        ?`<button type="button" class="button ghost" data-act="nav" data-id="market">Proponer cambio en Mercado</button>`
        :`<button type="button" class="button primary" data-act="nav" data-id="free-agency">Negociar en Agencia Libre</button>`)
      :'');
  return `<div class="button-row" style="justify-content:space-between;align-items:center"><button type="button" class="button ghost" data-act="back-players">← ${backLabel}</button>${profileAction}</div>
    <section class="card dugout-next profile-heading profile-hero" aria-labelledby="player-profile-title">
      <div class="profile-hero-layout">
        <div class="profile-visual">
          ${renderPlayerAvatar({player,teamUid,photos:playerPhotos,size:'lg',extraSvgClass:'profile-silhouette'},escape)}
          ${teamUid?`<div class="profile-team-badge">${teamLogo(logos,teamUid)}</div>`:''}
          <div class="profile-photo-actions">
            <label class="button ghost small-btn"><span>${playerPhotos?.[player.playerUid]?'Cambiar foto':'Subir foto'}</span>
              <input type="file" hidden data-player-photo="${escape(player.playerUid)}" accept="image/png,image/jpeg,image/webp" aria-label="Subir foto de ${escape(player.name)}">
            </label>
            ${playerPhotos?.[player.playerUid]?`<button type="button" class="button ghost small-btn" data-act="player-photo-remove" data-id="${escape(player.playerUid)}">Quitar</button>`:''}
          </div>
        </div>
        <div class="profile-meta-pane">
          <div class="profile-title-row">
            <h2 id="player-profile-title" tabindex="-1">${escape(player.name)}</h2>
            <span class="profile-age-pill">Edad: ${escape(ageText)}</span>
            ${isInjured?`<span class="tag ${medStatus.status==='out'?'bad':'warn'}">${medStatus.status==='out'?'Lesionado':'Cuestionable'}${recoveryDays!==null?` · ${recoveryDays} ${recoveryDays===1?'día':'días'}`:''}</span>`:''}
            ${moralInfo?`<span class="morale-pill morale-${moralInfo.code}">Moral: ${escape(moralInfo.label)} (${moralVal})</span>`:''}
            ${career&&readManagerProfile(career).modifiers.scoutingErrorMargin===0?'<span class="tag good">Evaluación real Sabermétrica (±0)</span>':''}
          </div>
          <dl class="profile-details">
            <div><dt>Edad</dt><dd>${escape(ageText)}</dd></div>
            <div><dt>Posición</dt><dd>${escape(playerPrimaryPosition(player))}</dd></div>
            <div><dt>B/L (Batea / Lanza)</dt><dd><span class="bt-pill">${escape(formatHandednessLong(playerHandedness(player).bateo,playerHandedness(player).lanzamiento))}</span></dd></div>
            ${playerSecondaryPositions(player).length?`<div><dt>Posiciones secundarias</dt><dd>${playerSecondaryPositions(player).map(pos=>`<span class="sec-pos-chip">${escape(pos)}</span>`).join(' ')}</dd></div>`:''}
            ${displayTeam?`<div><dt>${career?'Franquicia actual':'Franquicia de origen'}</dt><dd>${escape(displayTeam)}</dd></div>`:''}
            <div><dt>Condición LIDOM</dt><dd>${condition}${source&&developmentMode?` <span class="small">· ${source}</span>`:''}</dd></div>
            <div><dt>País de nacimiento</dt><dd>${escape(birth)}</dd></div>
            <div><dt>Nacionalidad publicada</dt><dd>${escape(nationality)}</dd></div>
            ${(player.nivelSistemaMLB||player.parentOrg)?`<div><dt>Procedencia (2026)</dt><dd>${escape(player.nivelSistemaMLB??'LIDOM')}${player.parentOrg?` · ${escape(player.parentOrg)}`:''}</dd></div>`:''}
            ${mlbPerm?`<div><dt>Permiso MLB</dt><dd><span class="tag ${mlbPerm.shutdown?'warn':mlbPerm.warning?'warn':'good'}">${escape(mlbPerm.summaryLabel)}</span></dd></div>`:''}
            ${isInjured?`<div><dt>Estado médico</dt><dd><span class="tag ${medStatus.status==='out'?'bad':'warn'}">${escape(medStatus.event?.title??medStatus.label)}</span><div class="small" style="margin-top:4px">${recoveryDays!==null?`Recuperación estimada: <strong>${recoveryDays} ${recoveryDays===1?'día':'días'}</strong> (regresa el ${escape(scheduleDateLabel(medStatus.event.returnDate)||medStatus.event.returnDate)})`:escape(medStatus.label)}</div></dd></div>`:''}
            ${moralInfo?`<div><dt>Moral individual</dt><dd><span class="morale-pill morale-${moralInfo.code}">${escape(moralInfo.label)} · ${moralVal}/100</span>${formBoost?` <span class="form-boost-pill ${formBoost.delta>=0?'is-up':'is-down'}">${escape(formBoost.label)} (${formBoost.gamesLeft} j.)</span>`:''}<div class="morale-meter" role="progressbar" aria-valuenow="${moralVal}" aria-valuemin="0" aria-valuemax="100"><span class="morale-meter-fill morale-${moralInfo.code}" style="width:${moralVal}%"></span></div><span class="small">${escape(moralNote)}</span></dd></div>`:''}
          </dl>
          ${developmentMode&&references.length?`<details class="profile-source">
            <summary>Fuentes documentales</summary>
            <ul>${references.map(({label,url})=>`<li><a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${label} · ${escape(new URL(url).hostname)}</a></li>`).join('')}</ul>
          </details>`:''}
        </div>
      </div>
    </section>
    ${isOwnActivePlayer?renderIndividualTalkSection(career,player,{currentDate:resolveCurrentCareerDate(career),open:individualTalkOpen,lastResult:lastIndividualTalk,saving,canMutate},escape):''}
    ${renderExpandedRatings(player.playerUid,escape,developmentMode,player)}
    ${developmentMode?renderProfileAttributeCoverage(player.playerUid,escape)+renderPositionAttributeGuide(player.listedPosition,escape):''}
    ${career?`<section class="card" aria-labelledby="profile-stat-title">
      <h2 class="section-title" id="profile-stat-title">Estadísticas de carrera</h2>
      ${matchContext?`<p class="small">Partido consultado · ${escape(matchContext.away)} en ${escape(matchContext.home)} · ${escape(scheduleDateLabel(matchContext.date))}</p>`:''}
      <div class="form-line">
        <label class="field"><span>Temporada</span><select id="profile-season" class="control">${seasons.map(item=>
          option(item,item===seasons[0]?item+' · actual':item,season,escape)).join('')}</select></label>
        <label class="field"><span>Fase</span><select id="profile-phase" class="control">${Object.entries(careerStatPhases).map(([key,label])=>
          option(key,label,phase,escape)).join('')}</select></label>
      </div>
      ${batting?statCards(batting,'Bateo',career.teams,escape):''}
      ${pitching?statCards(pitching,'Pitcheo',career.teams,escape):''}
      ${(()=>{const sb=careerSabermetrics(career,season,phase);return renderSabermetricsPanel(sb.batting[player.playerUid],sb.pitching[player.playerUid],escape);})()}
      ${!batting&&!pitching?'<p class="empty">Sin apariciones en esta temporada y fase.</p>':''}
    </section><section class="card" aria-labelledby="profile-awards-title">
      <h2 class="section-title" id="profile-awards-title">Premios y reconocimientos LIDOM</h2>
      ${awardsList.length?`<div class="profile-awards-grid">${awardsList.map(a=>`<article class="award-card">
        <span class="award-label">${escape(a.seasonLabel)}${a.date?` · ${escape(a.date)}`:''}</span>
        <strong>${escape(a.title)}</strong>
        ${a.teamName?`<p class="small">${escape(a.teamName)}</p>`:''}
        ${a.summary?`<p class="small">${escape(a.summary)}</p>`:''}
      </article>`).join('')}</div>`:'<p class="small">Sin premios oficiales registrados todavía en esta carrera.</p>'}
    </section>${renderCareerProgression(career,player,escape)}`:''}`;
}
