import {officialRating} from '../engine/career-attributes-official.js';
import {DEFENSIVE_FORMATIONS,isNeutralFormationSetup,normalizeFormationSetup} from '../engine/defensive-positioning.js';
import {latestFieldPlay} from './career-live-play.js';
import {buildSettledRadarState,RADAR_SPEEDS} from './career-live-radar.js';

const positions=['LF','CF','RF','SS','2B','3B','1B','P','C'];
const bases=[['third','3B'],['second','2B'],['first','1B']];

export function renderLiveField(match,side,batter,name,escape,{speed='normal',bullpenWarmup=null,stadiumId='quisqueya',ownSide=null,defensiveFormation=null,absAnimation=null,liveViewMode='3d',liveCamPreset='home'}={}){
  const activeFormation=normalizeFormationSetup(defensiveFormation??match.defensiveFormation);
  const formationLabel=`IF: ${DEFENSIVE_FORMATIONS[activeFormation.infield].infieldLabel} · OF: ${DEFENSIVE_FORMATIONS[activeFormation.outfield].outfieldLabel}`;
  const settled=buildSettledRadarState(match,name,{bullpenWarmup,stadiumId,ownSide,defensiveFormation:activeFormation});
  const positionNames=new Map(settled.defenders.map(def=>[def.role,def.name]));
  const play=latestFieldPlay(match.events);
  const defenders=positions.map(role=>`<li data-position="${role}">${escape(role)}: ${escape(positionNames.get(role))}</li>`).join('');
  const speedButtons=Object.values(RADAR_SPEEDS).map(item=>`<button type="button" class="live-speed-btn${speed===item.id?' active':''}"
    data-act="live-speed" data-id="${item.id}" aria-pressed="${speed===item.id}">${escape(item.label)}</button>`).join('');
  const ownMounds=(settled.bullpenMounds??[]).filter(m=>m.pitcher);
  const oppMounds=(settled.opponentBullpenMounds??[]).filter(m=>m.pitcher);
  const moundsHud=(ownMounds.length||oppMounds.length)
    ?`<div class="live-bullpen-hud" aria-label="Bullpen en el estadio">
      ${ownMounds.map(m=>`<span class="live-bullpen-chip tone-${escape(m.pitcher.tone)}" data-bullpen-slot="${m.slot}">
        <strong>BP${m.slot}:</strong> ${escape(m.pitcher.surname)} · ${escape(m.pitcher.label)} (${m.pitcher.pct}%)
      </span>`).join('')}
      ${oppMounds.map(m=>`<span class="live-bullpen-chip is-opponent tone-${escape(m.pitcher.tone)}" data-opp-bullpen-slot="${m.slot}">
        <strong>Rival BP${m.slot}:</strong> ${escape(m.pitcher.surname)} · ${escape(m.pitcher.label)} (${m.pitcher.pct}%)
      </span>`).join('')}
    </div>`
    :'';
  const runnersSpeedHud=(settled.runners??[]).length
    ?`<div class="live-runners-speed-hud" aria-label="Velocidad de corredores en base">
      ${settled.runners.map(r=>{
        const baseLabel=r.base==='first'?'1B':r.base==='second'?'2B':'3B';
        return `<span class="live-runner-speed-chip" data-runner-base="${escape(r.base)}" data-runner-speed="${r.speed}">
          <strong>${baseLabel}:</strong> ${escape(r.surname)} · <span class="tag good">VEL ${r.speed}</span>
        </span>`;
      }).join('')}
    </div>`
    :'';
  return `<div class="live-radar-toolbar">
    <div class="live-radar-clubs" aria-label="Equipos en el campo">
      <span class="live-radar-club"><i class="live-club-dot" style="background:${settled.fieldingTeam.palette.primary};border-color:${settled.fieldingTeam.palette.secondary}" aria-hidden="true"></i>Def. ${escape(settled.fieldingTeam.palette.short)}</span>
      <span class="live-radar-club"><i class="live-club-dot" style="background:${settled.battingTeam.palette.primary};border-color:${settled.battingTeam.palette.secondary}" aria-hidden="true"></i>Bat. ${escape(settled.battingTeam.palette.short)}</span>
      <span class="live-formation-pill ${isNeutralFormationSetup(activeFormation)?'':'is-active'}" data-defensive-formation="${escape(activeFormation.infield)}/${escape(activeFormation.outfield)}">Defensa · ${escape(formationLabel)}</span>
    </div>
    <div class="live-speed-toggle" role="group" aria-label="Velocidad de animación">${speedButtons}</div>
  </div>
  ${moundsHud}
  ${runnersSpeedHud}
  <div class="live-diamond ${liveViewMode==='3d'?'is-3d-mode':''}" aria-label="Radar táctico del diamante">
    <div id="live-3d-mount" class="qd-3d-mount ${liveViewMode==='3d'?'':'is-hidden'}" data-view-mode="${escape(liveViewMode)}" data-cam="${escape(liveCamPreset)}"></div>
    <canvas class="live-radar-canvas ${liveViewMode==='3d'?'is-hidden-for-3d':''}" id="live-radar-canvas" width="800" height="600"
      data-radar="${escape(JSON.stringify(settled))}" aria-label="Campo de béisbol animado en 2D"></canvas>
    ${absAnimation?renderAbsPlaycastOverlay(absAnimation,escape):''}
    <ol class="live-defense sr-only" aria-label="Defensa de ${escape(match.teams[side].name)}">${defenders}</ol>
    <ol class="live-base-markers sr-only" aria-label="Corredores en base">${bases.map(([base,label])=>{
      const runner=match.bases[base];
      return `<li>${label}: ${runner?escape(name(runner.playerUid)):'Vacía'}</li>`;
    }).join('')}</ol>
    <div class="sr-only">Batea: ${escape(batter.name)}</div>
  </div>
  ${play?`<p class="live-radar-caption" id="live-batted-play">
    <strong>Último batazo · ${escape(name(play.batterUid))}</strong> · ${escape(play.land)} · ${play.half==='TOP'?'Alta':'Baja'} de la ${play.inning}.ª
  </p>`:''}`;
}

function renderAbsPlaycastOverlay(abs,escape){
  const laser=abs.laserPoint??{x:50,y:50};
  return `<div class="abs-challenge-overlay is-playcast ${abs.overturned?'is-overturned':'is-confirmed'}" data-abs-animation="active" role="status" aria-live="polite">
    <div class="abs-helmet-banner">
      <span class="abs-helmet-icon" aria-hidden="true">🪖</span>
      <span>RETO ABS SOLICITADO — ${escape(abs.challengerName)} vs. ${escape(abs.umpireName)}</span>
    </div>
    <svg class="abs-laser-svg" viewBox="0 0 100 100" aria-hidden="true">
      <rect class="abs-laser-box" x="30" y="24" width="40" height="52" rx="1.5" />
      <line class="abs-laser-beam" x1="50" y1="97" x2="${laser.x}" y2="${laser.y}" />
      <circle class="abs-laser-ring" cx="${laser.x}" cy="${laser.y}" r="5.5" />
      <circle class="abs-laser-dot" cx="${laser.x}" cy="${laser.y}" r="2.8" />
    </svg>
    <div class="abs-verdict-pill ${abs.overturned?'is-green':'is-red'}">
      <strong>${abs.overturned?'¡DECISIÓN REVERTIDA!':'DECISIÓN CONFIRMADA'}</strong>
      <small>${escape(abs.marginLabel??'')} · Retos restantes: ${abs.remainingAfter}</small>
    </div>
    <button type="button" class="abs-dismiss-btn" data-act="live-abs-dismiss" aria-label="Cerrar animación ABS">✕</button>
  </div>`;
}
export function renderLivePitcherCondition(condition,pitcherName,escape){
  const {remainingPercent,pitches,budget,stamina,arrival}=condition;
  const level=remainingPercent<=20?'critical':remainingPercent<=45?'low':'ready';
  return `<section class="live-pitcher-condition ${level}" aria-labelledby="live-stamina-title">
    <div class="live-stamina-head"><div><h3 id="live-stamina-title">Resistencia actual</h3>
      <span>${escape(pitcherName)}</span></div><strong id="live-stamina-value">${remainingPercent}%</strong></div>
    <meter aria-labelledby="live-stamina-title" min="0" max="100" low="20" high="45" optimum="100" value="${remainingPercent}">${remainingPercent}%</meter>
    <p>${pitches} de ${budget} lanzamientos de referencia · Stamina base ${stamina??'—'} · Carga de llegada ${arrival} pts</p>
  </section>`;
}

export function renderLiveIntentionalWalk(match,batting,escape){
  const {lineup}=match.teams[batting];
  const slot=match.battingOrderIndex[batting];
  const current=lineup[slot],next=lineup[(slot+1)%lineup.length];
  const basesLoaded=bases.every(([base])=>match.bases[base]);
  const runnerOnFirst=!!match.bases.first;
  const detail=basesLoaded?'Con las bases llenas, el boleto fuerza una carrera.'
    :runnerOnFirst?'El corredor de primera será forzado a avanzar.'
    :match.bases.second?'Primera está libre. Con el boleto, un rodado podría permitir el out forzado en tercera.'
    :match.bases.third?'Primera está libre. El corredor de tercera se queda en su base.'
    :'Primera está libre. Puedes elegir el siguiente enfrentamiento.';
  const rating=player=>{
    const power=officialRating(player.playerUid,'POW'),contact=officialRating(player.playerUid,'CON');
    return [power==null?'':`Poder ${power}`,contact==null?'':`Contacto ${contact}`].filter(Boolean).join(' · ');
  };
  return `<section class="live-ibb${basesLoaded?' urgent':''}" aria-label="Base por bolas intencional">
    <div class="live-next-hit">
      <div><span>Al bate</span><strong>${escape(current.name)}</strong><small>${rating(current)}</small></div>
      <div><span>En espera</span><strong>${escape(next.name)}</strong><small>${rating(next)}</small></div>
    </div>
    <p id="live-ibb-risk">${detail}</p>
    <button type="button" class="button" data-act="live-intentional-walk" aria-describedby="live-ibb-risk">Dar base intencional</button>
  </section>`;
}
