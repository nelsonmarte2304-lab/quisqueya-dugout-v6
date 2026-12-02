import {activeBatter} from '../engine/match-engine.js';
import {officialRating} from '../engine/career-attributes-official.js';
import {scheduleDateLabel} from '../league/regular-schedule.js';
import {stadiumForGame} from '../league/stadiums.js';

import {liveCommentaryFeed,liveSituation,pitchNames} from './career-live-commentary.js';
import {pitchLocation} from './career-live-play.js';
import {MOUND_VISIT_PITCHES} from '../engine/career-game-tactics.js';
import {renderLiveBoxScore} from './career-game-screen.js';
import {renderLiveField,renderLiveIntentionalWalk,renderLivePitcherCondition} from './career-live-field.js';
import {careerPitcherRoleLabel} from '../league/career-pitcher-roles.js';
import {lidomLogo,teamLogo} from './team-logos.js';
import {renderSponsorBadge} from '../league/sponsors.js';
import {platoonAdjustment,playerHandedness,positionFamiliarity} from '../league/player-bt-positions.js';
import {renderPlayerAvatar} from './player-avatar.js';
import {normalizeFormationSetup} from '../engine/defensive-positioning.js';
import {canReplaceCareerStarter} from '../engine/career-lineup-changes.js';
import {energyStatusFromPct} from '../league/pitcher-energy.js';
import {pitcherRealtimeStamina} from '../league/pitching-manager.js';

const baseNames={first:'1ra',second:'2da',third:'3ra'};
const buntNames={BUNT_HIT:'Toque para embasarse',SAC_BUNT:'Toque de sacrificio',SAFETY_SQUEEZE:'Toque para anotar'};
const DEF_FIELD_GRID=['P','C','1B','2B','3B','SS','LF','CF','RF','DH'];

function recentPitchSequence(match,escape,decisions=null,absAnimation=null){
  const lastTurn=match.events.findLastIndex(event=>event.type==='PLATE_APPEARANCE_ENDED'||event.type==='HALF_STARTED');
  const current=match.events.slice(lastTurn+1).filter(event=>event.type==='PITCH_RESOLVED');
  const prior=match.events[lastTurn]?.type==='PLATE_APPEARANCE_ENDED'
    ?match.events.slice(0,lastTurn).findLastIndex(event=>event.type==='PLATE_APPEARANCE_ENDED'||event.type==='HALF_STARTED'):-1;
  const sequence=current.length?current:prior>=0?match.events.slice(prior+1,lastTurn).filter(event=>event.type==='PITCH_RESOLVED'):[];
  const labels={BALL:'Bola',CALLED_STRIKE:'Strike cantado',SWINGING_STRIKE:'Swing fallido',
    FOUL:'Foul',HBP:'Pelotazo',FAIR_CONTACT:'Contacto'};
  const from=Math.max(0,sequence.length-7);
  const recent=sequence.slice(from);
  const absBonus=match.careerManagerBoosts?.absZoneReadBonus??0;
  const homeUmp=match.umpireCrew?.Home??null;
  const absChallenges=match.absChallenges??{home:2,away:2};
  const activeAbs=absAnimation??null;
  const laserPt=activeAbs?.laserPoint??{x:50,y:50};
  return `<section class="live-pitch-tracker" aria-label="Cuadro de strike">
    <div>
      <div class="live-zone-head">
        <h3>Cuadro de strike</h3>
        ${homeUmp?`<span class="umpire-zone-chip" title="${escape(homeUmp.tendencySummary??'')}">Home: <strong>${escape(homeUmp.name)}</strong> · ${escape(homeUmp.tendencyLabel)}</span>`:''}
      </div>
      <div class="live-zone">
        <span class="live-zone-square" aria-hidden="true"></span>
        ${recent.map((event,index)=>{
          const spot=pitchLocation(event.pitch);
          if(!spot)return '';
          const label=`${from+index+1}. ${labels[event.outcome]??'Lanzamiento'} · ${spot.inside?'En zona':'Fuera de zona'}`;
          return `<span class="live-pitch-dot ${spot.inside?'inside':'outside'} ${index===recent.length-1?'last':''}"
            style="--x:${spot.x}%;--y:${spot.y}%" title="${escape(label)}" aria-label="${escape(label)}">${from+index+1}</span>`;
        }).join('')}
      </div>
      <div class="abs-status-bar" aria-label="Estado de Retos ABS">
        <span class="abs-count-chip">ABS Vis: <strong>${absChallenges.away}</strong></span>
        <span class="abs-count-chip">ABS Loc: <strong>${absChallenges.home}</strong></span>
      </div>
      <p class="small">Verde · En zona. Ámbar · Fuera. Ubicación estimada.${absBonus>0?` · Lectura ABS activa (+${Math.round(absBonus*100)}% precisión)`:''}</p>
    </div>
    <div class="live-sequence"><h3>${current.length?'Secuencia del turno':recent.length?'Último turno':'Secuencia del turno'}</h3>
    ${recent.length?`<ol start="${from+1}">
    ${recent.map(({outcome,pitch,countBefore,absChallenge})=>`<li>
      <span>${countBefore.balls}-${countBefore.strikes}</span> ${escape(labels[outcome]??'Lanzamiento')}
      ${absChallenge?.triggered?`<span class="tag ${absChallenge.overturned?'good':'bad'}">${absChallenge.overturned?'ABS Revertida':'ABS Confirmada'}</span>`:''}
      <small>${escape(pitchNames[pitch?.pitchType]??pitch?.pitchType??'')}${pitch?.velocityMph?` · ${pitch.velocityMph} mph`:''}</small>
    </li>`).join('')}</ol>`:'<p class="small">Esperando el primer lanzamiento del turno.</p>'}
    </div></section>`;
}

function avatarFor(playerUid,teamUid,career,playerPhotos,escape,fallbackName){
  const player=career?.players?.[playerUid]??{playerUid,name:fallbackName??'Jugador'};
  return renderPlayerAvatar({player,teamUid,photos:playerPhotos,size:'sm'},escape);
}

function renderBullpenTab({decisions,match,fixture,teamUid,ownAtBat,career,playerPhotos,escape}){
  const warmup=decisions.bullpenWarmup??{maxSlots:2,slots:[null,null],byUid:{},activeEffect:null};
  const allRelievers=decisions.allRelievers??decisions.relievers??[];
  const reliefAllowed=new Set((decisions.relievers??[]).map(r=>r.playerUid));
  const threeBatter=decisions.threeBatterStatus??{allowed:true,remaining:0};
  const canBringIn=!ownAtBat&&match.status==='IN_PROGRESS'&&!match.pendingContact&&threeBatter.allowed&&reliefAllowed.size>0;

  const renderSlotCard=(slotNum,entry)=>{
    if(!entry){
      return `<div class="bullpen-slot-card is-empty" data-bullpen-card="${slotNum}">
        <div class="bullpen-slot-head"><span class="tag">Plaza ${slotNum}</span><span class="small">Disponible</span></div>
        <p class="small">Selecciona un relevista del Roster Diario abajo para comenzar a calentar.</p>
      </div>`;
    }
    const bringReady=canBringIn&&reliefAllowed.has(entry.playerUid);
    return `<div class="bullpen-slot-card tone-${escape(entry.tone)}" data-bullpen-card="${slotNum}">
      <div class="bullpen-slot-head">
        <span class="tag">Plaza ${slotNum}</span>
        <span class="warmup-status-pill tone-${escape(entry.tone)}">${escape(entry.label)}</span>
      </div>
      <div class="tactical-card-identity">
        ${avatarFor(entry.playerUid,teamUid,career,playerPhotos,escape,entry.name)}
        <div>
          <strong>${escape(entry.name)}</strong>
          <small class="small">${entry.temperature}% · ${entry.pitchesWarming} envíos · ${entry.halfInningsWarming} ent.</small>
        </div>
      </div>
      <div class="warmup-temp-track" role="progressbar" aria-valuenow="${entry.pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Temperatura de calentamiento">
        <span class="warmup-temp-fill tone-${escape(entry.tone)}" style="width:${entry.pct}%"></span>
      </div>
      <div class="button-row">
        <button type="button" class="btn-mini" data-act="live-bullpen-sit" data-id="${escape(entry.playerUid)}">Sentar / Descansar</button>
        <button type="button" class="btn-mini primary" data-act="live-relief-bring" data-id="${escape(entry.playerUid)}" ${bringReady?'':'disabled'}>Traer al Montículo</button>
      </div>
    </div>`;
  };

  const oppEntries=warmup.opponent?.activeEntries??[];
  return `<div class="dugout-tab-body">
    <div class="opp-bullpen-strip" aria-label="Bullpen del equipo rival">
      <strong>Bullpen Rival${warmup.opponentTeamName?` (${escape(warmup.opponentTeamName)})`:''}:</strong>
      ${oppEntries.length
        ?oppEntries.map(e=>`<span class="live-bullpen-chip is-opponent tone-${escape(e.tone)}">Plaza ${e.slot}: ${escape(e.name)} · ${escape(e.label)} (${e.pct}%)</span>`).join(' ')
        :'<span class="small">Sin actividad en el bullpen rival.</span>'}
    </div>
    ${!threeBatter.allowed&&!ownAtBat?`<div class="alert warn" role="status">
      <strong>Regla de 3 Bateadores Mínimos:</strong> El relevista actual debe enfrentar ${threeBatter.remaining} ${threeBatter.remaining===1?'bateador más':'bateadores más'} o completar la media entrada antes de salir.
    </div>`:''}
    ${warmup.activeEffect?`<div class="banner" role="status">
      <strong>Efecto de ingreso activo:</strong> ${escape(warmup.activeEffect.status==='HOT'?'Relevista entró Caliente (+comando, +velocidad, +ponches)':warmup.activeEffect.status==='COLD'?'Relevista entró Frío (-control, -velocidad)':warmup.activeEffect.status==='OVERHEATED'?'Relevista Sobrecalentado (-stamina y -control)':'Calentamiento parcial')} (${warmup.activeEffect.battersRemaining} bat. rest.)
    </div>`:''}
    <div class="bullpen-warmup-slots" aria-label="Plazas de calentamiento en bullpen">
      ${renderSlotCard(1,warmup.slots[0])}
      ${renderSlotCard(2,warmup.slots[1])}
    </div>
    <h4 class="dugout-subhead">Relevistas del Roster Diario (${allRelievers.length})</h4>
    ${allRelievers.length?`<div class="tactical-card-grid">${allRelievers.map(rel=>{
      const w=warmup.byUid?.[rel.playerUid]??{temperature:0,pct:0,warming:false,tone:'cold',label:'Frío'};
      const bt=playerHandedness(career?.players?.[rel.playerUid]??rel);
      const energy=career?.teams?.[teamUid]?pitcherRealtimeStamina(career,career.teams[teamUid],rel.playerUid,fixture?.date??''):null;
      const basePct=energy?.pct??Math.max(5,Math.min(100,Math.round(100-(rel.arrival??0))));
      const stamPct=Math.max(5,Math.min(100,Math.round(basePct-(w.staminaPenalty??0))));
      const stMeta=energyStatusFromPct(stamPct);
      const restTag=energy?.restLabel??'Descansado';
      const bringReady=canBringIn&&reliefAllowed.has(rel.playerUid);
      return `<article class="tactical-player-card ${w.warming?'is-warming':''}">
        <div class="tactical-card-identity">
          ${avatarFor(rel.playerUid,teamUid,career,playerPhotos,escape,rel.name)}
          <div>
            <strong>${escape(rel.name)}</strong>
            <div class="tactical-tags">
              <span class="tag">${escape(careerPitcherRoleLabel(rel.playerUid))}</span>
              <span class="bt-pill">B/L ${escape(bt.label)}</span>
              <span class="tag ${stMeta.tone==='good'?'good':stMeta.tone==='mid'?'':'warn'}">Stamina ${stamPct}% · ${escape(stMeta.status)}</span>
            </div>
          </div>
        </div>
        <div class="warmup-temp-track is-compact">
          <span class="warmup-temp-fill tone-${escape(w.tone)}" style="width:${w.pct}%"></span>
        </div>
        <div class="tactical-card-foot">
          <span class="small">${w.warming?`Plaza ${w.slot} · ${escape(w.label)}`:`${escape(restTag)} · ${escape(w.label)}`}</span>
          <div class="button-row">
            ${w.warming
              ?`<button type="button" class="btn-mini" data-act="live-bullpen-sit" data-id="${escape(rel.playerUid)}">Sentar</button>`
              :`<button type="button" class="btn-mini" data-act="live-bullpen-warmup" data-id="${escape(rel.playerUid)}" ${warmup.activeEntries.length>=2?'disabled':''}>Calentar</button>`}
            <button type="button" class="btn-mini primary" data-act="live-relief-bring" data-id="${escape(rel.playerUid)}" ${bringReady?'':'disabled'}>Traer al Montículo</button>
          </div>
        </div>
      </article>`;
    }).join('')}</div>`:'<p class="small">No quedan relevistas disponibles en el Roster Diario.</p>'}
  </div>`;
}

function renderPinchHittersTab({decisions,match,atBat,pitch,teamUid,ownAtBat,career,playerPhotos,escape}){
  const available=decisions.availableBench??[];
  const ownSide=ownAtBat?(match.half==='TOP'?'away':'home'):null;
  const slot=ownSide!==null?match.battingOrderIndex[ownSide]:-1;
  const onBase=ownAtBat&&Object.values(match.bases).some(r=>r?.playerUid===atBat.playerUid);
  const canPH=Boolean(ownAtBat&&match.status==='IN_PROGRESS'&&!match.pendingContact&&!onBase&&slot>=0&&canReplaceCareerStarter(match,ownSide,slot));
  const pitHand=playerHandedness(pitch);
  const pitLabel=pitHand.lanzamiento==='Z'?'Zurdo':'Derecho';

  return `<div class="dugout-tab-body">
    ${!ownAtBat?'<p class="small">Los bateadores emergentes se activan cuando tu equipo está al bate.</p>':''}
    ${onBase?'<p class="small">El bateador actual figura en base; avanza el turno antes de sustituir.</p>':''}
    ${available.length?`<div class="tactical-card-grid">${available.map(p=>{
      const bt=playerHandedness(career?.players?.[p.playerUid]??p);
      const platoon=platoonAdjustment(career?.players?.[p.playerUid]??p,pitch);
      const platoonText=platoon.advantage==='BATTER'
        ?`Ventaja vs. ${pitLabel}`
        :platoon.advantage==='PITCHER'?`Desventaja vs. ${pitLabel}`:`Parejo vs. ${pitLabel}`;
      return `<article class="tactical-player-card">
        <div class="tactical-card-identity">
          ${avatarFor(p.playerUid,teamUid,career,playerPhotos,escape,p.name)}
          <div>
            <strong>${escape(p.name)}</strong>
            <div class="tactical-tags">
              <span class="tag">${escape(p.listedPosition)}</span>
              <span class="bt-pill">B/L ${escape(bt.label)}</span>
              <span class="platoon-pill platoon-${platoon.advantage.toLowerCase()}">${escape(platoonText)}</span>
            </div>
          </div>
        </div>
        <div class="tactical-card-foot">
          <span class="small">CON ${p.con} · POW ${p.pow}</span>
          <button type="button" class="btn-mini primary" data-act="live-ph" data-id="${escape(p.playerUid)}" ${canPH?'':'disabled'}>Batear por ${escape(atBat.name)}</button>
        </div>
      </article>`;
    }).join('')}</div>`:'<p class="small">No quedan bateadores disponibles en la banca del Roster Diario.</p>'}
  </div>`;
}

function renderPinchRunnersTab({decisions,match,name,teamUid,ownAtBat,career,playerPhotos,escape}){
  const available=[...(decisions.availableBench??[])].sort((a,b)=>(b.velRun??50)-(a.velRun??50));
  const runners=[['first','1ra'],['second','2da'],['third','3ra']]
    .map(([base,label])=>({base,label,runner:match.bases?.[base]}))
    .filter(item=>item.runner?.playerUid)
    .map(item=>({...item,speed:officialRating(item.runner.playerUid,'VEL_RUN')??50}));
  const canPR=Boolean(ownAtBat&&match.status==='IN_PROGRESS'&&!match.pendingContact&&runners.length);

  return `<div class="dugout-tab-body">
    <p class="small">El corredor sustituido abandona el encuentro definitivamente.</p>
    ${runners.length?`<div class="opp-bullpen-strip" aria-label="Corredores actuales en base">
      <strong>En base ahora:</strong>
      ${runners.map(r=>`<span class="tag">${r.label}: ${escape(name(r.runner.playerUid))} · VEL ${r.speed}</span>`).join(' ')}
    </div>`:'<p class="small">No hay corredores en base en este momento.</p>'}
    ${available.length?`<div class="tactical-card-grid">${available.map(p=>{
      const bt=playerHandedness(career?.players?.[p.playerUid]??p);
      return `<article class="tactical-player-card">
        <div class="tactical-card-identity">
          ${avatarFor(p.playerUid,teamUid,career,playerPhotos,escape,p.name)}
          <div>
            <strong>${escape(p.name)}</strong>
            <div class="tactical-tags">
              <span class="tag">${escape(p.listedPosition)}</span>
              <span class="bt-pill">B/L ${escape(bt.label)}</span>
              <span class="tag good">VEL ${p.velRun}</span>
            </div>
          </div>
        </div>
        <div class="button-row">
          ${runners.length?runners.map(r=>`<button type="button" class="btn-mini primary" data-act="live-pr" data-id="${escape(r.base)}:${escape(p.playerUid)}" ${canPR?'':'disabled'}>Correr en ${r.label} por ${escape(name(r.runner.playerUid))}</button>`).join(''):''}
        </div>
      </article>`;
    }).join('')}</div>`:'<p class="small">No quedan corredores disponibles en la banca del Roster Diario.</p>'}
  </div>`;
}

function renderDefenseTab({decisions,match,teamUid,career,playerPhotos,selectedDefRole,escape}){
  const ownSide=['away','home'].find(s=>match.teams[s].teamUid===teamUid);
  const ownTeam=ownSide?match.teams[ownSide]:null;
  const activePitcherUid=ownSide?match.activePitchers[ownSide]:null;
  const available=decisions.availableBench??[];
  const byRole=new Map((ownTeam?.lineup??[]).map(slot=>[slot.position,slot]));
  const canEdit=match.status==='IN_PROGRESS'&&!match.pendingContact;

  return `<div class="dugout-tab-body">
    <p class="small">Libertad total de posición: haz clic en dos puestos para permutarlos en el terreno o selecciona una posición para traer reemplazo del Roster Diario.</p>
    <div class="def-field-grid" aria-label="Alineación defensiva interactiva">
      ${DEF_FIELD_GRID.map(role=>{
        if(role==='P'){
          const pName=career?.players?.[activePitcherUid]?.name??ownTeam?.pitcherName??'Lanzador';
          const selected=selectedDefRole==='P';
          return `<button type="button" class="def-pos-card is-pitcher ${selected?'is-selected':''}" data-act="live-def-select" data-id="P" data-def-role="P">
            <span class="def-role-badge">P</span>
            <strong>${escape(pName)}</strong>
            <small class="small">Montículo (ir a Bullpen)</small>
          </button>`;
        }
        const slot=byRole.get(role);
        const fam=slot?positionFamiliarity(career?.players?.[slot.playerUid]??slot.playerUid,role):{tier:'PRIMARY',severity:null};
        const isOop=fam.tier==='OUT_OF_POSITION';
        const isCritical=fam.severity==='CRITICAL';
        const isSelected=selectedDefRole===role;
        const swapTarget=Boolean(selectedDefRole&&selectedDefRole!=='P'&&selectedDefRole!==role&&canEdit);
        return `<button type="button" class="def-pos-card ${isSelected?'is-selected':''} ${isOop?(isCritical?'is-critical':'is-oop'):''}"
          data-act="${swapTarget?'live-def-swap':'live-def-select'}"
          data-id="${swapTarget?`${escape(selectedDefRole)}:${escape(role)}`:escape(role)}"
          data-def-role="${escape(role)}" ${canEdit?'':'disabled'}>
          <span class="def-role-badge">${escape(role)}</span>
          <strong>${escape(slot?.name??'Vacante')}</strong>
          ${isOop?`<span class="tag ${isCritical?'bad':'warn'}">Fuera de posición natural</span>`:`<small class="small">${swapTarget?`⇄ Permutar con ${escape(selectedDefRole)}`:'Posición natural'}</small>`}
        </button>`;
      }).join('')}
    </div>
    ${selectedDefRole==='P'?`<div class="banner">Para cambiar al lanzador utiliza la pestaña <button type="button" class="btn-mini primary" data-act="live-tab" data-id="bullpen">Bullpen & Calentamiento</button>.</div>`
      :selectedDefRole?`<div class="def-bench-assign">
        <h4 class="dugout-subhead">Reemplazo del Roster Diario para ${escape(selectedDefRole)} (sale del juego quien abandona)</h4>
        ${available.length?`<div class="tactical-card-grid">${available.map(p=>{
          const fam=positionFamiliarity(career?.players?.[p.playerUid]??p,selectedDefRole);
          const isOop=fam.tier==='OUT_OF_POSITION';
          const bt=playerHandedness(career?.players?.[p.playerUid]??p);
          return `<article class="tactical-player-card ${isOop?'is-oop':''}">
            <div class="tactical-card-identity">
              ${avatarFor(p.playerUid,teamUid,career,playerPhotos,escape,p.name)}
              <div>
                <strong>${escape(p.name)}</strong>
                <div class="tactical-tags">
                  <span class="tag">${escape(p.listedPosition)}</span>
                  <span class="bt-pill">B/L ${escape(bt.label)}</span>
                  <span class="tag">FLD ${p.fld} · RNG ${p.rng}</span>
                  ${isOop?`<span class="tag ${fam.severity==='CRITICAL'?'bad':'warn'}">Fuera de posición natural</span>`:''}
                </div>
              </div>
            </div>
            <div class="tactical-card-foot">
              <span class="small">${escape(fam.label)}</span>
              <button type="button" class="btn-mini primary" data-act="live-def-sub" data-id="${escape(selectedDefRole)}:${escape(p.playerUid)}" ${canEdit?'':'disabled'}>Entrar en ${escape(selectedDefRole)}</button>
            </div>
          </article>`;
        }).join('')}</div>`:'<p class="small">No quedan jugadores disponibles en la banca del Roster Diario.</p>'}
      </div>`:''}
  </div>`;
}

export function renderCareerLive({fixture,session,teamUid,choices,saving,result,teamLogos,homeSponsor=null,sponsorLogos={},boxOpen=false,speed='normal',career=null,playerPhotos={},tacticalTab='bullpen',selectedDefRole='',absDismissedSeq=null},escape){
  const match=session.state;
  const batting=match.half==='TOP'?'away':'home',fielding=batting==='away'?'home':'away';
  const names=new Map(Object.values(match.teams).flatMap(team=>[...team.initialLineup,...team.lineup,...team.pitchingStaff])
    .map(player=>[player.playerUid,player.name]));
  for(const event of match.events)if(event.type==='CAREER_PLAYER_SUBSTITUTED')names.set(event.toUid,event.toName);
  const name=uid=>names.get(uid)??'Jugador';
  const atBat=activeBatter(match);
  const pitch=match.activePitchers[fielding];
  const ownAtBat=match.teams[batting].teamUid===teamUid;
  const decisions=session.decisions;
  const {steals,pitches,visit,hitAndRun,take,intentionalWalk,bunts,pitchAround}=decisions;
  const moundVisitStatus=decisions.moundVisitStatus??{limit:1,used:visit?0:1,remaining:visit?1:0,canVisit:Boolean(visit),mustChangePitcher:!visit};
  const condition=session.pitcherCondition;
  const pitchCount=condition.pitches;
  const situation=liveSituation(match,{ownAtBat,pitch,pitchCount,condition,decisions,name});
  const innings=Array.from({length:Math.max(9,match.inning)},(_,i)=>i+1);
  const strategy=ownAtBat?'approach':'target';
  const options=ownAtBat?[['NORMAL','Normal'],['PATIENT','Paciente'],['AGGRESSIVE','Agresivo']]
    :[['EDGE','Bordes de la zona'],['ZONE','Dentro de la zona'],['CHASE','Fuera de la zona']];
  const plays=liveCommentaryFeed(match.events,name,{match}).slice(-9).reverse();
  const frame=result?'Final':match.half==='TOP'?`Alta de la ${match.inning}.ª`:`Baja de la ${match.inning}.ª`;
  const disabled=saving?'disabled':'';
  const advance=(scope,label,primary=false)=>`<button type="button" class="button ${primary?'primary':''}"
    data-act="live-advance" data-id="${scope}" ${disabled}>${label}</button>`;
  const batHand=playerHandedness(atBat);
  const pitHand=playerHandedness(pitch);
  const platoon=platoonAdjustment(atBat,pitch);
  const activeDefOop=match.teams[fielding].lineup.filter(p=>p.position!=='DH').map(p=>{
    const fam=positionFamiliarity(career?.players?.[p.playerUid]??p.playerUid,p.position);
    return fam.tier==='OUT_OF_POSITION'?{name:p.name,position:p.position,severity:fam.severity,positionName:fam.positionName}:null;
  }).filter(Boolean);
  const hasCriticalOop=activeDefOop.some(item=>item.severity==='CRITICAL');
  const latest=plays[0]??'Listo para el primer lanzamiento.';
  const stadium=stadiumForGame(fixture);
  const activeTab=['bullpen','ph','pr','defense'].includes(tacticalTab)?tacticalTab:'bullpen';
  const ownSide=['away','home'].find(s=>match.teams[s].teamUid===teamUid)??null;
  const finishEvent=result?match.events.findLast(ev=>ev.type==='MATCH_FINISHED'):null;
  const isWalkOff=finishEvent?.reason==='WALK_OFF';
  const winnerName=result?match.teams[result.match.winner]?.name??'Ganador':'';
  const umpireCrew=match.umpireCrew??session.umpireCrew??null;
  const defensiveFormation=normalizeFormationSetup(decisions.defensiveFormation??match.defensiveFormation);
  const defensiveFormations=decisions.defensiveFormations??[];
  const rawAbsAnimation=session.lastAbsAnimation??null;
  const absAnimation=rawAbsAnimation&&rawAbsAnimation.sequence!==absDismissedSeq?rawAbsAnimation:null;

  return `<div class="live-game-layout" data-box-open="${boxOpen}">
    <div class="live-landscape-hud" id="live-landscape-hud" tabindex="-1" aria-label="Marcador y situación del partido">
      <div class="live-landscape-score">
        <span class="sr-only">${escape(match.teams.away.name)}</span>${teamLogo(teamLogos,match.teams.away.teamUid)}
        <b>${match.score.away}–${match.score.home}</b>
        ${teamLogo(teamLogos,match.teams.home.teamUid)}<span class="sr-only">${escape(match.teams.home.name)}</span>
      </div>
      <span class="live-landscape-inning">${frame}</span>
      <span class="live-landscape-count" aria-label="${match.count.balls} bolas, ${match.count.strikes} strikes, ${match.outs} outs">
        ${match.count.balls} B · ${match.count.strikes} S · ${match.outs} out${match.outs===1?'':'s'}
      </span>
      <span class="live-landscape-stamina" title="Resistencia de ${escape(name(pitch))}">Res. <b>${condition.remainingPercent}%</b></span>
      <button type="button" class="button" id="live-landscape-box-toggle" data-act="live-box"
        aria-expanded="${boxOpen}" aria-controls="live-box-panel" ${disabled}>Box Score</button>
    </div>
    <div class="button-row live-game-navigation"><button type="button" class="button" id="live-box-toggle" data-act="live-box"
      aria-expanded="${boxOpen}" aria-controls="live-box-panel" ${disabled}>Box Score en vivo</button>
    <button type="button" class="button ghost" data-act="live-calendar" ${disabled}>Volver al calendario</button>
    <button type="button" class="button ghost" data-act="live-abandon" ${disabled}>Abandonar partido</button></div>
    <section class="card live-score" aria-labelledby="live-title">
      <div class="team-identity">${lidomLogo(teamLogos,{size:'sm'})}<h2 class="section-title" id="live-title" tabindex="-1" style="margin:0">${escape(fixture.stageLabel??'Jornada '+fixture.round)}</h2></div>
      <p class="small">${escape(scheduleDateLabel(fixture.date))} · ${escape(stadium?.name??'Estadio por confirmar')}${match.rules?.regulationInnings===7?' · Doble Cartelera (7 inn.)':fixture.isSuspendedContinuation?' · Reanudación Juego Suspendido (9 inn.)':''}</p>
      ${match.careerBoxOffice?`<p class="small"><strong>Taquilla:</strong> ${match.careerBoxOffice.attendance.toLocaleString('es-DO')} aficionados (${match.careerBoxOffice.occupancyPct}%)${match.careerBoxOffice.themeNight&&match.careerBoxOffice.themeNight!=='none'?` · ${escape(match.careerBoxOffice.themeLabel)}`:''}${match.careerBoxOffice.hostileCrowdActive?' · <span class="tag warn">Estadio >90%: Presión al bullpen visitante</span>':''}</p>`:''}
      ${match.rainDelayCooling?.[pitch]?`<p class="small"><span class="tag warn">Lluvia: lanzador enfriado tras pausa breve (-control / -mph)</span></p>`:''}
      ${homeSponsor?`<div class="live-sponsor-bar"><span class="micro">Transmisión presentada por</span>${renderSponsorBadge(homeSponsor,sponsorLogos,escape,{compact:true})}</div>`:''}
      <div class="live-scoreboard" aria-label="Marcador">
        <strong>${teamLogo(teamLogos,match.teams.away.teamUid)}${escape(match.teams.away.name)} <span>${match.score.away}</span></strong>
        <span class="live-frame">${frame}</span>
        <strong><span>${match.score.home}</span> ${escape(match.teams.home.name)}${teamLogo(teamLogos,match.teams.home.teamUid)}</strong>
      </div>
      <div class="scroll-table live-lines"><table aria-label="Carreras por entrada">
        <thead><tr><th scope="col">Equipo</th>${innings.map(i=>`<th scope="col">${i}</th>`).join('')}<th scope="col">C</th></tr></thead>
        <tbody>${['away','home'].map(side=>`<tr><th scope="row">${escape(match.teams[side].name)}</th>${innings.map(i=>
          `<td>${match.innings[side][i-1]??'–'}</td>`).join('')}<td><b>${match.score[side]}</b></td></tr>`).join('')}</tbody>
      </table></div>
      ${umpireCrew?`<div class="live-umpires-hud" aria-label="Cuarteta arbitral LIDOM">
        <span class="live-umpire-chip is-home"><strong>Home:</strong> ${escape(umpireCrew.Home?.name??'')} · <em>${escape(umpireCrew.Home?.tendencyLabel??'')}</em></span>
        <span class="live-umpire-chip"><strong>1B:</strong> ${escape(umpireCrew['1B']?.name??'')}</span>
        <span class="live-umpire-chip"><strong>2B:</strong> ${escape(umpireCrew['2B']?.name??'')}</span>
        <span class="live-umpire-chip"><strong>3B:</strong> ${escape(umpireCrew['3B']?.name??'')}</span>
      </div>`:''}
    </section>
    <div class="live-grid">
      <section class="card live-field" aria-label="Situación del juego">
        <p class="live-count"><strong>${match.count.balls} ${match.count.balls===1?'bola':'bolas'}</strong>
          <strong>${match.count.strikes} ${match.count.strikes===1?'strike':'strikes'}</strong>
          <strong>${match.outs} ${match.outs===1?'out':'outs'}</strong></p>
        ${renderLivePitcherCondition(condition,name(pitch),escape)}
        <div class="live-matchup-duel" aria-label="Duelo de manos">
          <span><strong>Lanza:</strong> ${escape(name(pitch))} <span class="bt-pill">${escape(pitHand.lanzamiento)}</span></span>
          <span><strong>Batea:</strong> ${escape(atBat.name)} <span class="bt-pill">${escape(batHand.bateo)}</span></span>
          <span class="platoon-pill platoon-${platoon.advantage.toLowerCase()}">${escape(platoon.label)}</span>
        </div>
        ${activeDefOop.length?`<div class="oop-alert ${hasCriticalOop?'critical':'warning'}" role="alert">
          <strong>${hasCriticalOop?'⚠ Alerta crítica en defensa':'⚠ Aviso defensivo'}</strong>
          <span>${activeDefOop.map(item=>`Advertencia: ${escape(item.name)} está jugando fuera de posición como ${escape(item.positionName)}`).join(' · ')}</span>
        </div>`:''}
        ${renderLiveField(match,fielding,atBat,name,escape,{speed,bullpenWarmup:decisions.bullpenWarmup,stadiumId:stadium?.id??'quisqueya',ownSide,defensiveFormation,absAnimation})}
        <p role="status" class="live-latest">${escape(latest)}</p>
      </section>
      ${result?`<section class="card live-final-card ${isWalkOff?'is-walkoff':''}" aria-label="Final del partido">
        <span class="fm-phase-pill">${isWalkOff?'¡WALK-OFF! · FINAL':'FINAL DEL PARTIDO'}</span>
        <h2 class="section-title" style="margin-top:8px">${isWalkOff?`¡${escape(winnerName)} deja en el terreno al rival!`:`Victoria para ${escape(winnerName)}`}</h2>
        <p class="live-latest">${escape(latest)}</p>
        <p role="status">${saving?'Guardando resultado…':'Disfruta la jugada final en el PlayCast 2D y guarda el resultado para abrir el Box Score completo.'}</p>
        <div class="button-row">
          ${saving?'':'<button type="button" class="button primary" data-act="live-save">Guardar resultado y ver Box Score</button>'}
        </div>
      </section>`:`<section class="card live-mobile-tactics" id="live-tactical-controls" aria-labelledby="live-controls-title">
        <h2 class="section-title" id="live-controls-title">${ownAtBat?'Tu equipo al bate':'Tu equipo a la defensa'}</h2>
        ${situation?`<aside class="live-situation ${situation.urgent?'urgent':''}" aria-label="Situación del partido">
          <strong>${escape(situation.title)}</strong><p>${escape(situation.detail)}</p>
        </aside>`:''}
        <label class="field"><span>${ownAtBat?'Enfoque al bate':'Zona de lanzamiento'}</span>
          <select class="control" id="live-strategy" data-strategy="${strategy}">
            ${options.map(([value,label])=>`<option value="${value}" ${choices[strategy]===value?'selected':''}>${label}</option>`).join('')}
          </select>
        </label>
        ${ownAtBat?'':`<label class="field"><span>Tipo de pitcheo</span><select class="control" id="live-pitch-type" data-strategy="pitchType">
          ${['AUTO',...pitches].map(code=>`<option value="${escape(code)}" ${choices.pitchType===code?'selected':''}>${escape(pitchNames[code]??code)}</option>`).join('')}
        </select></label>`}
        ${!ownAtBat&&defensiveFormations.length?`<div class="live-defense-formations" role="group" aria-label="Formación defensiva táctica">
          <span class="small"><strong>Formación defensiva</strong> · Infield y Outfield por separado</span>
          ${[['infield','Infield (IF)','infieldLabel'],['outfield','Outfield (OF)','outfieldLabel']].map(([unit,title,labelKey])=>`<div class="defense-formation-row" data-formation-unit="${unit}">
            <span class="defense-formation-title">${title}</span>
            <div class="defense-formation-grid">
              ${defensiveFormations.map(f=>`<button type="button" class="btn-mini ${defensiveFormation[unit]===f.id?'primary active':''}"
                data-act="live-defense-formation" data-id="${unit}:${escape(f.id)}" aria-pressed="${defensiveFormation[unit]===f.id}" title="${escape(f.description)}"
                ${match.pendingContact?'disabled':''}>${escape(f[labelKey])}</button>`).join('')}
            </div>
          </div>`).join('')}
        </div>`:''}
        <div class="button-row live-advance">
          ${advance('pitch',ownAtBat?'Siguiente lanzamiento':'Lanzar',true)}${advance('play','Siguiente jugada')}
        </div>
        ${recentPitchSequence(match,escape,decisions,absAnimation)}
        <div class="live-tactics">
          <div class="mound-visit-hud" aria-label="Visitas al montículo">
            <div class="mound-visit-meta">
              <span class="tag ${moundVisitStatus.remaining>0?'good':'bad'}">Visitas al montículo restantes: ${moundVisitStatus.remaining}</span>
              ${moundVisitStatus.remaining===0?'<span class="small">0 visitas disponibles — Cualquier nueva subida al montículo obliga a cambiar de lanzador</span>':`<span class="small">Mejora el control por ${MOUND_VISIT_PITCHES} pitcheos (1 por partido).</span>`}
            </div>
            <div class="button-row">
              <button type="button" class="button" data-act="live-visit" ${moundVisitStatus.canVisit?'':'disabled'}>Enviar coach a la lomita</button>
              ${moundVisitStatus.remaining===0&&!ownAtBat?'<button type="button" class="button primary" data-act="live-tab" data-id="bullpen">Ir al Bullpen (cambio obligatorio)</button>':''}
            </div>
          </div>
          ${take||pitchAround?`<div class="button-row">
            ${take?'<button type="button" class="button" data-act="live-call" data-id="TAKE">Tomar lanzamiento</button>':''}
            ${hitAndRun?'<button type="button" class="button" data-act="live-call" data-id="HIT_AND_RUN">Bateo y corrido <small>(Hit and run)</small></button>':''}
            ${pitchAround?'<button type="button" class="button" data-act="live-pitch-around" aria-describedby="live-around-help">Pitcheo cuidadoso</button>':''}
          </div>`:''}
          ${pitchAround?'<p class="small" id="live-around-help">Trabaja al borde y fuera de la zona durante el turno. Aumenta el riesgo de boleto.</p>':''}
          ${bunts.length?`<details class="live-fast"><summary>Toques</summary><div class="button-row">
            ${bunts.map(call=>`<button type="button" class="button" data-act="live-call" data-id="${call}">${buntNames[call]}</button>`).join('')}
          </div></details>`:''}
          ${steals.length?`<div class="button-row">${steals.map(base=>`<button type="button" class="button" data-act="live-steal" data-id="${base}">
            Intentar robo de ${base==='SECOND'?'segunda':'tercera'}</button>`).join('')}</div>`:''}

          <section class="dugout-tactics-panel" aria-label="Panel Táctico de Dugout">
            <div class="dugout-tabs" role="tablist" aria-label="Gestión táctica del dugout">
              <button type="button" role="tab" aria-selected="${activeTab==='bullpen'}" class="dugout-tab ${activeTab==='bullpen'?'active':''}" data-act="live-tab" data-id="bullpen">Bullpen & Calentamiento</button>
              <button type="button" role="tab" aria-selected="${activeTab==='ph'}" class="dugout-tab ${activeTab==='ph'?'active':''}" data-act="live-tab" data-id="ph">Bateadores Emergentes</button>
              <button type="button" role="tab" aria-selected="${activeTab==='pr'}" class="dugout-tab ${activeTab==='pr'?'active':''}" data-act="live-tab" data-id="pr">Corredores Emergentes</button>
              <button type="button" role="tab" aria-selected="${activeTab==='defense'}" class="dugout-tab ${activeTab==='defense'?'active':''}" data-act="live-tab" data-id="defense">Cambios Defensivos</button>
            </div>
            ${activeTab==='bullpen'?renderBullpenTab({decisions,match,fixture,teamUid,ownAtBat,career,playerPhotos,escape})
              :activeTab==='ph'?renderPinchHittersTab({decisions,match,atBat,pitch,teamUid,ownAtBat,career,playerPhotos,escape})
              :activeTab==='pr'?renderPinchRunnersTab({decisions,match,name,teamUid,ownAtBat,career,playerPhotos,escape})
              :renderDefenseTab({decisions,match,teamUid,career,playerPhotos,selectedDefRole,escape})}
          </section>

          ${intentionalWalk?renderLiveIntentionalWalk(match,batting,escape):''}
        </div>
        <details class="live-fast live-fast-advance"><summary>Avanzar más rápido</summary><div class="button-row">
          ${advance('turn','Completar turno')}${advance('half','Completar media entrada')}
          ${advance('inning','Completar entrada')}${advance('finish','Simular hasta el final')}</div></details>
      </section>`}
    </div>
    <div id="live-box-panel"${boxOpen?'':' hidden'}>${boxOpen?renderLiveBoxScore(match,escape):''}</div>
    <section class="card live-narration" aria-labelledby="live-plays-title">
      <h2 class="section-title" id="live-plays-title">Narración del partido</h2>
      ${result?`<p role="status" class="live-latest">${escape(latest)}</p>`:''}
      ${plays.length?`<ol class="live-log">${plays.map(play=>`<li>${escape(play)}</li>`).join('')}</ol>`:''}
    </section></div>`;
}
