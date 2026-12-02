import {buildBoxScore} from '../scoring/box-score.js';
import {careerPitcherRole} from './career-pitcher-roles.js';
import {careerRoundRobin} from './round-robin.js';
import {careerFinalSeries} from './final-series.js';
import {injuryForDay} from './injuries.js';
import {officialAttributes} from './official-attributes-data.js';
import {
  careerPitchingStamina,
  careerPitchingWorkload,
  HIGH_FATIGUE,
  pitchingFatigue
} from './pitching-workload.js';
import {playerMoraleValue} from './player-morale.js';
import {tradePlayerOvr} from './trade-evaluation.js';

export const TACTICAL_INSTRUCTION_CATALOG = Object.freeze({
  avoid_power_zone: {
    type: 'avoid_power_zone',
    label: 'Evitar zona de poder en conteo de bateador',
    shortLabel: 'Evitar zona de poder',
    whiffShift: 0.014,
    zoneShift: -0.015,
    exitVeloShift: -1.4
  },
  attack_outer_sliders: {
    type: 'attack_outer_sliders',
    label: 'Atacar esquina exterior con sliders',
    shortLabel: 'Sliders esquina exterior',
    whiffShift: 0.022,
    zoneShift: -0.006,
    exitVeloShift: -0.7
  },
  vary_planes_no_middle: {
    type: 'vary_planes_no_middle',
    label: 'Variar planos verticales y evitar rectas al centro',
    shortLabel: 'Variar planos verticales',
    whiffShift: 0.016,
    zoneShift: 0.012,
    exitVeloShift: -0.9
  },
  attack_early_edges: {
    type: 'attack_early_edges',
    label: 'Atacar temprano en las esquinas del plato',
    shortLabel: 'Atacar esquinas temprano',
    whiffShift: 0.015,
    zoneShift: 0.015,
    exitVeloShift: -0.6
  },
  control_running_game: {
    type: 'control_running_game',
    label: 'Cuidar robo de base y mantener envíos rápidos al plato',
    shortLabel: 'Cuidar robo de base',
    whiffShift: 0.012,
    zoneShift: 0.010,
    exitVeloShift: -0.5
  }
});

function addDaysIso(isoDate, delta){
  const [y, m, d] = String(isoDate).split('-').map(Number);
  if(!y || !m || !d) return '';
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

function collectSeasonUserFixtures(career){
  if(!career?.universe) return [];
  const ownUid = career.manager?.currentTeamUid;
  const season = career.universe.seasonLabel;
  const out = [];

  for(const day of career.universe.rosterCalendar ?? []){
    const g = (day.games ?? []).find(x => x.homeTeamUid === ownUid || x.awayTeamUid === ownUid);
    if(g){
      const isHome = g.homeTeamUid === ownUid;
      out.push({ date: day.date, game: g, rivalUid: isHome ? g.awayTeamUid : g.homeTeamUid, isHome, stageLabel: 'Serie Regular' });
    }
  }
  try{
    const rr = careerRoundRobin(career);
    for(const day of rr?.schedule ?? []){
      const g = (day.games ?? []).find(x => x.homeTeamUid === ownUid || x.awayTeamUid === ownUid);
      if(g){
        const isHome = g.homeTeamUid === ownUid;
        out.push({ date: day.date, game: g, rivalUid: isHome ? g.awayTeamUid : g.homeTeamUid, isHome, stageLabel: 'Round Robin' });
      }
    }
  }catch{}
  try{
    const fin = careerFinalSeries(career);
    for(const g of fin?.fixtures ?? []){
      if(g.homeTeamUid === ownUid || g.awayTeamUid === ownUid){
        const isHome = g.homeTeamUid === ownUid;
        out.push({ date: g.date, game: g, rivalUid: isHome ? g.awayTeamUid : g.homeTeamUid, isHome, stageLabel: 'Serie Final' });
      }
    }
  }catch{}

  const closure = career.universe.regularClosures?.[season]?.games ?? [];
  void closure;
  return out.sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

export function findScheduledUserGame(career, isoDate){
  if(!career?.universe || !isoDate) return null;
  const hit = collectSeasonUserFixtures(career).find(f => f.date === isoDate);
  if(!hit) return null;
  return {
    game: hit.game,
    rivalUid: hit.rivalUid,
    isHome: hit.isHome,
    stageLabel: hit.stageLabel
  };
}

export function findNextScheduledUserGame(career, afterIsoDate){
  if(!career?.universe || !afterIsoDate) return null;
  return collectSeasonUserFixtures(career).find(f => f.date > afterIsoDate) ?? null;
}

export function readTacticalInstructionsForDate(career, isoDate, teamUid = career?.manager?.currentTeamUid){
  if(!career?.universe?.tacticalInstructions || !isoDate) return null;
  const entry = career.universe.tacticalInstructions[isoDate];
  if(!entry || typeof entry !== 'object') return null;
  if(teamUid && entry.teamUid && entry.teamUid !== teamUid) return null;
  return entry;
}

export function applyCoachInstruction(career, { date, batterUid, instructionType, msgId } = {}){
  if(!career?.universe || !date || !batterUid) return { career, applied: false };
  const ownUid = career.manager?.currentTeamUid;
  const catalogEntry = TACTICAL_INSTRUCTION_CATALOG[instructionType] ?? TACTICAL_INSTRUCTION_CATALOG.attack_early_edges;
  const batterName = career.players?.[batterUid]?.name ?? batterUid;

  const prevMap = career.universe.tacticalInstructions ?? {};
  const prevDay = prevMap[date] ?? { date, teamUid: ownUid, instructions: {} };
  const nextDay = {
    date,
    teamUid: ownUid,
    instructions: {
      ...(prevDay.instructions ?? {}),
      [batterUid]: {
        batterUid,
        batterName,
        type: catalogEntry.type,
        label: catalogEntry.label,
        appliedAt: date
      }
    }
  };

  const prevInbox = career.universe.inbox;
  let nextInbox = prevInbox;
  if(prevInbox?.messages?.length){
    nextInbox = {
      ...prevInbox,
      messages: prevInbox.messages.map(m => {
        const matchesMsg = msgId ? m.id === msgId : (m.category === 'scouting' && m.coachReport?.kind === 'pre' && m.date === date);
        if(!matchesMsg || !m.coachReport?.scouting) return m;
        return {
          ...m,
          coachReport: {
            ...m.coachReport,
            scouting: m.coachReport.scouting.map(item =>
              item.playerUid === batterUid
                ? { ...item, applied: true, instructionType: catalogEntry.type }
                : item
            )
          }
        };
      })
    };
  }

  return {
    career: {
      ...career,
      universe: {
        ...career.universe,
        tacticalInstructions: {
          ...prevMap,
          [date]: nextDay
        },
        ...(nextInbox ? { inbox: nextInbox } : {})
      }
    },
    applied: true,
    instruction: nextDay.instructions[batterUid]
  };
}

export function computePlayerForm(career, teamUid, lookbackGames = 5){
  const team = career?.teams?.[teamUid];
  if(!team) return { hot: [], cold: [] };
  const season = career.universe?.seasonLabel;
  const allGames = [
    ...(career.universe?.games ?? []).filter(g => g.season === season),
    ...(career.universe?.roundRobin?.[season]?.games ?? []),
    ...(career.universe?.finalSeries?.[season]?.games ?? [])
  ].filter(g =>
    g?.match?.status === 'FINISHED' &&
    (g.match.teams?.home?.teamUid === teamUid || g.match.teams?.away?.teamUid === teamUid)
  );

  const recent = allGames.slice(-lookbackGames);
  const batMap = new Map();
  const pitMap = new Map();

  for(const entry of recent){
    try{
      const box = buildBoxScore(entry.match);
      const side = entry.match.teams.home.teamUid === teamUid ? 'home' : 'away';
      for(const line of Object.values(box.batting?.[side] ?? {})){
        if(!line.PA) continue;
        const prev = batMap.get(line.playerUid) ?? { playerUid: line.playerUid, AB: 0, H: 0, HR: 0, RBI: 0 };
        prev.AB += line.AB ?? 0;
        prev.H += line.H ?? 0;
        prev.HR += line.HR ?? 0;
        prev.RBI += line.RBI ?? 0;
        batMap.set(line.playerUid, prev);
      }
      for(const line of Object.values(box.pitching?.[side] ?? {})){
        if(!line.outs && !line.NP) continue;
        const prev = pitMap.get(line.playerUid) ?? { playerUid: line.playerUid, outs: 0, ER: 0, SO: 0, SV: 0 };
        prev.outs += line.outs ?? 0;
        prev.ER += line.ER ?? 0;
        prev.SO += line.SO ?? 0;
        prev.SV += line.SV ?? 0;
        pitMap.set(line.playerUid, prev);
      }
    }catch{}
  }

  const hot = [];
  const cold = [];

  for(const b of batMap.values()){
    const p = career.players?.[b.playerUid];
    if(!p) continue;
    const avg = b.AB > 0 ? b.H / b.AB : 0;
    if((b.AB >= 4 && avg >= 0.333) || b.HR >= 1){
      hot.push({
        playerUid: b.playerUid,
        name: p.name,
        position: p.listedPosition,
        summary: `${b.H}-${b.AB} (.${String(Math.round(avg * 1000)).padStart(3, '0')})${b.HR ? `, ${b.HR} HR` : ''}`
      });
    }else if(b.AB >= 6 && avg <= 0.180){
      cold.push({
        playerUid: b.playerUid,
        name: p.name,
        position: p.listedPosition,
        summary: `${b.H}-${b.AB} (.${String(Math.round(avg * 1000)).padStart(3, '0')})`
      });
    }
  }

  for(const pit of pitMap.values()){
    const p = career.players?.[pit.playerUid];
    if(!p) continue;
    const era = pit.outs > 0 ? (pit.ER * 27) / pit.outs : 9.99;
    if((pit.outs >= 6 && era <= 2.25) || pit.SV >= 1){
      hot.push({
        playerUid: pit.playerUid,
        name: p.name,
        position: 'P',
        summary: `${Math.floor(pit.outs / 3)}.${pit.outs % 3} IL · ${pit.SO} K · ERA ${era.toFixed(2)}`
      });
    }else if(pit.ER >= 3){
      cold.push({
        playerUid: pit.playerUid,
        name: p.name,
        position: 'P',
        summary: `${pit.ER} CL en ${Math.floor(pit.outs / 3)}.${pit.outs % 3} IL`
      });
    }
  }

  if(!recent.length){
    const top = (team.candidatePlayerUids ?? [])
      .map(uid => ({ p: career.players?.[uid], ovr: tradePlayerOvr(uid) ?? 65 }))
      .filter(x => x.p && !x.p.retired)
      .sort((a, b) => (playerMoraleValue(b.p) + b.ovr) - (playerMoraleValue(a.p) + a.ovr))
      .slice(0, 2);
    for(const { p, ovr } of top){
      hot.push({
        playerUid: p.playerUid,
        name: p.name,
        position: p.listedPosition,
        summary: `Listo para el arranque (OVR ${ovr})`
      });
    }
  }

  return { hot: hot.slice(0, 4), cold: cold.slice(0, 4) };
}

export function scoutOpponentBatters(career, rivalTeamUid, appliedDate = ''){
  const rival = career?.teams?.[rivalTeamUid];
  if(!rival) return [];
  const activeTactics = appliedDate ? readTacticalInstructionsForDate(career, appliedDate)?.instructions ?? {} : {};
  const hitters = (rival.candidatePlayerUids ?? [])
    .map(uid => {
      const player = career.players?.[uid];
      if(!player || player.retired || player.listedPosition === 'P') return null;
      const ovr = tradePlayerOvr(uid) ?? 64;
      const attrs = officialAttributes?.active?.[uid] ?? {};
      return { player, ovr, attrs };
    })
    .filter(Boolean)
    .sort((a, b) => b.ovr - a.ovr || a.player.name.localeCompare(b.player.name, 'es'))
    .slice(0, 3);

  return hitters.map(({ player, ovr, attrs }) => {
    const pow = attrs.POW ?? 50;
    const con = attrs.CON ?? 50;
    const dis = attrs.DIS ?? 50;
    const spd = attrs.SPD ?? 50;
    let threatTag = 'Contacto';
    let instruction = TACTICAL_INSTRUCTION_CATALOG.attack_early_edges;
    let tip = 'Secuenciar envíos en los bordes del plato y atacar temprano en el conteo.';

    if(pow >= 72){
      threatTag = 'Poder';
      instruction = TACTICAL_INSTRUCTION_CATALOG.avoid_power_zone;
      tip = 'Evitar zona de poder en conteo de bateador; trabajar abajo en las esquinas y mezclar cambios de velocidad.';
    }else if(dis <= 48){
      threatTag = 'Agresividad';
      instruction = TACTICAL_INSTRUCTION_CATALOG.attack_outer_sliders;
      tip = 'Atacar esquina exterior con sliders rompiendo fuera de la zona en conteos de ventaja.';
    }else if(spd >= 74){
      threatTag = 'Velocidad en base';
      instruction = TACTICAL_INSTRUCTION_CATALOG.control_running_game;
      tip = 'Cuidar robo de base y mantener envíos rápidos al plato con secuencias cortas.';
    }else if(con >= 72){
      threatTag = 'Contacto fino';
      instruction = TACTICAL_INSTRUCTION_CATALOG.vary_planes_no_middle;
      tip = 'Variar planos verticales y evitar repetir rectas al centro de la zona.';
    }

    return {
      playerUid: player.playerUid,
      name: player.name,
      position: player.listedPosition,
      ovr,
      threatTag,
      instructionType: instruction.type,
      instructionLabel: instruction.shortLabel,
      tip,
      applied: Boolean(activeTactics[player.playerUid])
    };
  });
}

function recentPitches3Days(workload, isoDate, playerUid){
  let sum = 0;
  for(let d = 1; d <= 3; d++){
    const day = addDaysIso(isoDate, -d);
    const dayMap = workload?.byDate?.[day] ?? workload?.[day];
    const p = dayMap?.[playerUid]?.pitches ?? dayMap?.[playerUid] ?? 0;
    if(typeof p === 'number' && Number.isFinite(p)) sum += p;
  }
  return sum;
}

export function summarizeBullpenStatus(career, teamUid, isoDate){
  const team = career?.teams?.[teamUid];
  if(!team) return { fatigued: [], injured: [], readyCount: 0, relievers: [] };
  const workload = careerPitchingWorkload(career, team, isoDate);
  const fatigued = [];
  const injured = [];
  const relievers = [];
  let readyCount = 0;

  for(const uid of team.candidatePlayerUids ?? []){
    const p = career.players?.[uid];
    if(!p || p.retired || p.listedPosition !== 'P') continue;
    const role = careerPitcherRole(uid);
    const isInjured = Boolean(injuryForDay(team, uid, isoDate, career));
    if(isInjured){
      injured.push({ playerUid: uid, name: p.name, role });
      if(role !== 'SP'){
        relievers.push({ playerUid: uid, name: p.name, role, status: 'red', statusLabel: 'Lesionado / Baja', arrival: 100, recentPitches: 0 });
      }
      continue;
    }
    const stamina = careerPitchingStamina(career, p, isoDate);
    const fat = pitchingFatigue(workload, isoDate, uid, stamina);
    const recentPitches = recentPitches3Days(workload, isoDate, uid);
    if(fat.arrival >= HIGH_FATIGUE){
      fatigued.push({ playerUid: uid, name: p.name, role, arrival: fat.arrival });
    }else{
      readyCount++;
    }
    if(role !== 'SP'){
      let status = 'green';
      let statusLabel = 'Fresco';
      if(fat.arrival >= HIGH_FATIGUE){
        status = 'red';
        statusLabel = 'Brazo fatigado / No recomendable';
      }else if(fat.arrival >= Math.round(HIGH_FATIGUE * 0.45) || recentPitches >= 18){
        status = 'yellow';
        statusLabel = 'Uso moderado';
      }
      relievers.push({ playerUid: uid, name: p.name, role, status, statusLabel, arrival: fat.arrival, recentPitches });
    }
  }
  fatigued.sort((a, b) => b.arrival - a.arrival);
  const order = { red: 0, yellow: 1, green: 2 };
  relievers.sort((a, b) => (order[a.status] - order[b.status]) || b.arrival - a.arrival || a.name.localeCompare(b.name, 'es'));
  return { fatigued: fatigued.slice(0, 5), injured: injured.slice(0, 4), readyCount, relievers: relievers.slice(0, 7) };
}

function teamStrengthProfile(career, teamUid, isoDate){
  const team = career?.teams?.[teamUid];
  if(!team) return { name: teamUid, starter: null, offenseOvr: 65, defenseOvr: 65 };
  const players = (team.candidatePlayerUids ?? [])
    .map(uid => ({ p: career.players?.[uid], ovr: tradePlayerOvr(uid) ?? 64 }))
    .filter(x => x.p && !x.p.retired);

  const hitters = players.filter(x => x.p.listedPosition !== 'P').sort((a, b) => b.ovr - a.ovr).slice(0, 9);
  const pitchers = players.filter(x => x.p.listedPosition === 'P').sort((a, b) => b.ovr - a.ovr);
  const offenseOvr = hitters.length ? Math.round(hitters.reduce((s, x) => s + x.ovr, 0) / hitters.length) : 65;
  const defenseOvr = pitchers.length ? Math.round(pitchers.slice(0, 5).reduce((s, x) => s + x.ovr, 0) / Math.min(5, pitchers.length)) : 65;

  const starterCandidate = pitchers.find(x => careerPitcherRole(x.p.playerUid) === 'SP' && !injuryForDay(team, x.p.playerUid, isoDate, career)) ?? pitchers[0];
  return {
    name: team.name ?? teamUid,
    starter: starterCandidate ? { playerUid: starterCandidate.p.playerUid, name: starterCandidate.p.name, ovr: starterCandidate.ovr } : null,
    offenseOvr,
    defenseOvr
  };
}

export function buildPreGameCoachReport(career, currentDate){
  const scheduled = findScheduledUserGame(career, currentDate);
  if(!scheduled) return null;
  const ownUid = career.manager?.currentTeamUid;
  const rivalTeam = career.teams?.[scheduled.rivalUid];
  const rivalName = rivalTeam?.name ?? scheduled.rivalUid;

  const ownProfile = teamStrengthProfile(career, ownUid, currentDate);
  const rivalProfile = teamStrengthProfile(career, scheduled.rivalUid, currentDate);
  const scouting = scoutOpponentBatters(career, scheduled.rivalUid, currentDate);
  const bullpen = summarizeBullpenStatus(career, ownUid, currentDate);
  const ownForm = computePlayerForm(career, ownUid);
  const rivalForm = computePlayerForm(career, scheduled.rivalUid);

  const offenseDiff = ownProfile.offenseOvr - rivalProfile.offenseOvr;
  const defenseDiff = ownProfile.defenseOvr - rivalProfile.defenseOvr;
  const matchupSummary = {
    stageLabel: scheduled.stageLabel,
    venueLabel: scheduled.isHome ? 'Local' : 'Visitante',
    ownStarter: ownProfile.starter,
    rivalStarter: rivalProfile.starter,
    ownOffenseOvr: ownProfile.offenseOvr,
    rivalOffenseOvr: rivalProfile.offenseOvr,
    ownDefenseOvr: ownProfile.defenseOvr,
    rivalDefenseOvr: rivalProfile.defenseOvr,
    offenseEdge: offenseDiff >= 2 ? 'Ventaja ofensiva propia' : offenseDiff <= -2 ? `Ligera ventaja ofensiva de ${rivalName}` : 'Ofensivas equilibradas',
    defenseEdge: defenseDiff >= 2 ? 'Superioridad en pitcheo/defensa' : defenseDiff <= -2 ? `Ventaja de pitcheo para ${rivalName}` : 'Duelo parejo desde la loma'
  };

  const lineupRecommendations = [];
  if(ownForm.hot.length){
    lineupRecommendations.push(`Ubicar en la parte alta o media del orden a ${ownForm.hot[0].name} (${ownForm.hot[0].summary}).`);
  }
  if(ownForm.cold.length){
    lineupRecommendations.push(`Considerar bajar en el orden o dar descanso táctico a ${ownForm.cold[0].name} (${ownForm.cold[0].summary}).`);
  }
  if(!lineupRecommendations.length){
    lineupRecommendations.push('Mantener el lineup titular habitual y vigilar los turnos clave ante el relevo rival.');
  }

  const venueText = scheduled.isHome ? 'en casa vs.' : 'de visita ante';
  const bodyLines = [
    `Dossier táctico previo al choque de ${scheduled.stageLabel} (${venueText} ${rivalName}).`,
    `Duelo de abridores: ${ownProfile.starter?.name ?? 'Por definir'} vs. ${rivalProfile.starter?.name ?? 'Por definir'}.`
  ];

  return {
    id: `msg_coach_pre_${currentDate}`,
    date: currentDate,
    category: 'scouting',
    priority: bullpen.fatigued.length >= 2 ? 'urgent' : 'normal',
    sender: 'Coach de Banca · Cuerpo Técnico',
    subject: `Informe Pre-Partido · ${venueText} ${rivalName}`,
    body: bodyLines.join('\n'),
    coachReport: {
      kind: 'pre',
      date: currentDate,
      stageLabel: scheduled.stageLabel,
      rivalTeamUid: scheduled.rivalUid,
      rivalName,
      isHome: scheduled.isHome,
      matchupSummary,
      scouting,
      bullpen,
      bullpenTrafficLight: bullpen.relievers,
      ownForm,
      rivalForm,
      lineupRecommendations
    }
  };
}

function extractTurningPointsAndRisp(career, match, ownSide, oppSide){
  const events = match.events ?? [];
  let awayScore = 0;
  let homeScore = 0;
  const candidates = [];
  let rispAB = 0;
  let rispH = 0;

  for(const e of events){
    const inning = e.inning ?? 1;
    const halfLabel = e.half === 'BOTTOM' ? 'Baja' : 'Alta';
    const inningLabel = `${halfLabel} ${inning}ª`;
    const isOwnOffense = (ownSide === 'away' && e.half === 'TOP') || (ownSide === 'home' && e.half === 'BOTTOM');

    if(e.type === 'BALL_IN_PLAY' || e.type === 'STRIKEOUT'){
      const bases = e.basesBefore ?? e.bases ?? null;
      const hasRisp = Boolean(bases && (bases[1] || bases[2]));
      if(isOwnOffense && hasRisp){
        if(e.type === 'STRIKEOUT'){
          rispAB++;
        }else if(['SINGLE', 'DOUBLE', 'TRIPLE', 'HOME_RUN'].includes(e.outcome)){
          rispAB++;
          rispH++;
        }else if(['OUT', 'GROUND_OUT', 'FLY_OUT', 'LINE_OUT', 'DOUBLE_PLAY', 'FIELDING_ERROR'].includes(e.outcome)){
          rispAB++;
        }
      }
    }

    const runs = Number(e.runsScored ?? 0);
    if(runs > 0){
      if(e.half === 'BOTTOM') homeScore += runs;
      else awayScore += runs;
    }
    const scoreLabel = `${awayScore}–${homeScore}`;
    const batterName = career.players?.[e.batterUid]?.name ?? e.batterUid ?? 'Bateador';
    const pitcherName = career.players?.[e.pitcherUid]?.name ?? e.pitcherUid ?? 'Lanzador';

    if(e.type === 'BALL_IN_PLAY' && e.outcome === 'HOME_RUN'){
      candidates.push({
        weight: 90 + runs * 10 + (inning >= 7 ? 15 : 0),
        inningLabel,
        scoreLabel,
        protagonist: batterName,
        title: runs > 1 ? `Jonrón de ${runs} carreras` : 'Cuadrangular solitario',
        detail: `${batterName} desapareció la pelota ante ${pitcherName} (${scoreLabel}).`,
        impact: isOwnOffense ? 'positive' : 'negative'
      });
    }else if(runs >= 2){
      candidates.push({
        weight: 75 + runs * 8 + (inning >= 6 ? 12 : 0),
        inningLabel,
        scoreLabel,
        protagonist: batterName,
        title: `Batazo productor de ${runs} carreras`,
        detail: `${batterName} impulsó ${runs} anotaciones clave en la ${inningLabel}.`,
        impact: isOwnOffense ? 'positive' : 'negative'
      });
    }else if(e.type === 'BALL_IN_PLAY' && e.outcome === 'FIELDING_ERROR' && inning >= 6){
      candidates.push({
        weight: 68 + inning,
        inningLabel,
        scoreLabel,
        protagonist: batterName,
        title: 'Error defensivo en entrada final',
        detail: `Pifia defensiva tras conexión de ${batterName} que comprometió el inning.`,
        impact: isOwnOffense ? 'positive' : 'negative'
      });
    }else if(e.type === 'STRIKEOUT' && inning >= 6 && Math.abs(awayScore - homeScore) <= 2){
      candidates.push({
        weight: 55 + inning,
        inningLabel,
        scoreLabel,
        protagonist: pitcherName,
        title: 'Ponche de alta tensión',
        detail: `${pitcherName} retiró por la vía del ponche a ${batterName} con juego cerrado.`,
        impact: !isOwnOffense ? 'positive' : 'negative'
      });
    }else if(e.type === 'MATCH_FINISHED' && e.reason === 'WALK_OFF'){
      candidates.push({
        weight: 120,
        inningLabel,
        scoreLabel,
        protagonist: match.teams?.home?.name ?? 'Local',
        title: 'Definición por Walk-Off',
        detail: `El choque se decidió en el último suspiro con carrera de dejar en el terreno (${scoreLabel}).`,
        impact: ownSide === 'home' ? 'positive' : 'negative'
      });
    }
  }

  // Deduplicate similar inning entries and keep 3 to 5 highest impact in chronological order
  const selected = candidates
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 5);

  if(selected.length < 3){
    for(const side of ['away', 'home']){
      (match.innings?.[side] ?? []).forEach((r, idx) => {
        if(r >= 2 && selected.length < 4){
          const teamLabel = match.teams?.[side]?.name ?? side;
          selected.push({
            weight: 50 + r,
            inningLabel: `${side === 'away' ? 'Alta' : 'Baja'} ${idx + 1}ª`,
            scoreLabel: `${match.score.away}–${match.score.home}`,
            protagonist: teamLabel,
            title: `Rally de ${r} carreras`,
            detail: `${teamLabel} fabricó ${r} carreras en el episodio ${idx + 1}.`,
            impact: side === ownSide ? 'positive' : 'negative'
          });
        }
      });
    }
  }

  return {
    turningPoints: selected.slice(0, 5),
    risp: {
      hits: rispH,
      atBats: rispAB,
      label: rispAB > 0
        ? `${rispH}-${rispAB} (.${String(Math.round((rispH / rispAB) * 1000)).padStart(3, '0')}) con corredores en posición anotadora`
        : 'Sin turnos oficiales registrados en posición anotadora'
    }
  };
}

function headToHeadRecord(career, ownUid, rivalUid){
  const season = career.universe?.seasonLabel;
  const games = [
    ...(career.universe?.games ?? []).filter(g => g.season === season),
    ...(career.universe?.roundRobin?.[season]?.games ?? []),
    ...(career.universe?.finalSeries?.[season]?.games ?? [])
  ];
  let wins = 0;
  let losses = 0;
  for(const g of games){
    const m = g?.match;
    if(!m || m.status !== 'FINISHED') continue;
    const h = m.teams?.home?.teamUid;
    const a = m.teams?.away?.teamUid;
    if(!((h === ownUid && a === rivalUid) || (a === ownUid && h === rivalUid))) continue;
    const won = (m.winner === 'home' && h === ownUid) || (m.winner === 'away' && a === ownUid);
    if(won) wins++;
    else losses++;
  }
  return { wins, losses, label: `${wins}–${losses}` };
}

export function buildPostGameCoachReport(career, gameResult, reportDate = ''){
  const match = gameResult?.match;
  if(!match || match.status !== 'FINISHED' || !match.score) return null;
  const ownUid = career.manager?.currentTeamUid;
  const ownSide = match.teams?.home?.teamUid === ownUid ? 'home'
    : match.teams?.away?.teamUid === ownUid ? 'away' : null;
  if(!ownSide) return null;

  const oppSide = ownSide === 'home' ? 'away' : 'home';
  const oppTeam = match.teams[oppSide];
  const won = match.winner === ownSide;
  const myRuns = match.score[ownSide];
  const oppRuns = match.score[oppSide];
  const date = reportDate || gameResult.date;

  const { turningPoints, risp } = extractTurningPointsAndRisp(career, match, ownSide, oppSide);
  const heavyPitchers = [];
  let topHitter = null;
  let starterLine = null;
  let bullpenER = 0;
  let bullpenOuts = 0;
  let oppScoutedSummary = '';

  const appliedTactics = readTacticalInstructionsForDate(career, date, ownUid)?.instructions ?? {};

  try{
    const box = buildBoxScore(match);
    for(const line of Object.values(box.pitching?.[ownSide] ?? {})){
      const isStarter = line.playerUid === match.teams[ownSide].pitcherUid;
      const pName = career.players?.[line.playerUid]?.name ?? line.playerUid;
      if(isStarter){
        starterLine = `${pName} (${Math.floor((line.outs ?? 0) / 3)}.${(line.outs ?? 0) % 3} IL, ${line.ER ?? 0} CL, ${line.NP ?? 0} lanz.)`;
      }else{
        bullpenER += line.ER ?? 0;
        bullpenOuts += line.outs ?? 0;
      }
      if((isStarter && line.NP >= 85) || (!isStarter && line.NP >= 28)){
        heavyPitchers.push(`${pName} (${line.NP} lanz.)`);
      }
      if(line.SV > 0 && !turningPoints.some(t => t.protagonist === pName)){
        turningPoints.push({
          inningLabel: 'Cierre',
          scoreLabel: `${match.score.away}–${match.score.home}`,
          protagonist: pName,
          title: 'Relevo salvador',
          detail: `${pName} cerró la puerta en el noveno episodio para asegurar el salvamento.`,
          impact: 'positive'
        });
      }
    }
    const hitters = Object.values(box.batting?.[ownSide] ?? {}).sort((a, b) => (b.H + b.HR * 2 + b.RBI) - (a.H + a.HR * 2 + a.RBI));
    if(hitters[0] && hitters[0].H > 0){
      topHitter = `${career.players?.[hitters[0].playerUid]?.name ?? hitters[0].playerUid} (${hitters[0].H}-${hitters[0].AB}, ${hitters[0].RBI} CE)`;
    }

    const appliedEntries = Object.values(appliedTactics);
    if(appliedEntries.length){
      let contained = 0;
      for(const inst of appliedEntries){
        const oppBat = box.batting?.[oppSide]?.[inst.batterUid];
        if(!oppBat || oppBat.H === 0) contained++;
      }
      oppScoutedSummary = `Se ejecutaron ${appliedEntries.length} instrucciones de scouting (conteniendo sin hits a ${contained} de ellos).`;
    }
  }catch{}

  if(!turningPoints.length){
    turningPoints.push({
      inningLabel: 'Final',
      scoreLabel: `${match.score.away}–${match.score.home}`,
      protagonist: match.teams[ownSide]?.name ?? 'Equipo',
      title: won ? 'Ejecución sólida' : 'Faltó el batazo oportuno',
      detail: won
        ? `Victoria sólida ${myRuns}–${oppRuns} con ejecución disciplinada del plan de juego.`
        : `Derrota ${myRuns}–${oppRuns} ante ${oppTeam.name}; faltó el batazo oportuno en momentos de presión.`,
      impact: won ? 'positive' : 'negative'
    });
  }

  const keyMoments = turningPoints.map(t => `${t.inningLabel} (${t.scoreLabel}): ${t.detail}`);

  const bullpenSummary = bullpenOuts > 0
    ? `El relevo trabajó ${Math.floor(bullpenOuts / 3)}.${bullpenOuts % 3} entradas permitiendo ${bullpenER} carreras limpias.`
    : 'El abridor cubrió toda la ruta sin necesidad de relevo.';

  const verdict = {
    won,
    scoreText: `${myRuns}–${oppRuns}`,
    headline: won
      ? `Victoria táctica ${myRuns}–${oppRuns} ante ${oppTeam.name}`
      : `Derrota ${myRuns}–${oppRuns} frente a ${oppTeam.name}`,
    tacticalEvaluation: [
      starterLine ? `Apertura: ${starterLine}.` : '',
      bullpenSummary,
      `Producción oportuna: ${risp.label}.`,
      oppScoutedSummary
    ].filter(Boolean).join(' '),
    rispSummary: risp
  };

  // Bloque 3: Notas para el próximo partido
  const ownForm = computePlayerForm(career, ownUid);
  const lowMoraleAlerts = (career.teams?.[ownUid]?.candidatePlayerUids ?? [])
    .map(uid => career.players?.[uid])
    .filter(p => p && !p.retired && playerMoraleValue(p) <= 39)
    .slice(0, 3)
    .map(p => `${p.name} (Moral ${playerMoraleValue(p)}/100)`);

  const nextGame = findNextScheduledUserGame(career, date);
  const nextOpponent = nextGame ? {
    rivalUid: nextGame.rivalUid,
    rivalName: career.teams?.[nextGame.rivalUid]?.name ?? nextGame.rivalUid,
    date: nextGame.date,
    stageLabel: nextGame.stageLabel,
    seriesRecord: headToHeadRecord(career, ownUid, nextGame.rivalUid)
  } : null;

  const mandatoryRest = heavyPitchers.length
    ? heavyPitchers
    : [];

  const nextGameNotes = {
    mandatoryRest,
    slumpOrMoraleAlerts: [
      ...ownForm.cold.map(c => `${c.name} en mala racha (${c.summary})`),
      ...lowMoraleAlerts.map(m => `Atención de vestuario: ${m}`)
    ].slice(0, 4),
    nextOpponent
  };

  const adjustments = [];
  if(heavyPitchers.length){
    adjustments.push(`Descanso obligatorio / uso limitado para: ${heavyPitchers.join(', ')}.`);
  }else{
    adjustments.push('El cuerpo de relevo terminó con carga manejable para el próximo compromiso.');
  }
  if(topHitter){
    adjustments.push(`Mantener en lugar estelar del lineup a ${topHitter}.`);
  }
  if(nextOpponent){
    adjustments.push(`Próximo rival: ${nextOpponent.rivalName} (${nextOpponent.date}) · Serie particular ${nextOpponent.seriesRecord.label}.`);
  }
  if(!won){
    adjustments.push('Evaluar ajustes en el orden al bate o rotar brazos frescos desde Rosters.');
  }

  return {
    id: `msg_coach_post_${match.matchId}`,
    date,
    category: 'scouting',
    priority: won ? 'normal' : 'urgent',
    sender: 'Coach de Banca · Cuerpo Técnico',
    subject: `Informe Post-Partido · ${won ? 'Victoria' : 'Derrota'} ${myRuns}–${oppRuns} vs. ${oppTeam.name}`,
    body: [
      `${verdict.headline}.`,
      `Veredicto: ${verdict.tacticalEvaluation}`,
      `Próximo paso: ${adjustments[0]}`
    ].join('\n'),
    coachReport: {
      kind: 'post',
      date,
      won,
      rivalName: oppTeam.name,
      score: `${myRuns}–${oppRuns}`,
      topHitter,
      verdict,
      turningPoints,
      nextGameNotes,
      keyMoments,
      adjustments
    }
  };
}
