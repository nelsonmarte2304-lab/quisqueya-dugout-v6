import {
  aiTradesThisSeason,
  canRunAiTrades,
  findAiTradeCandidates,
  findPlayerTeamRumorTargets,
  formatClubTradeHeadline
} from './ai-trades.js';
import {seasonLabelForYear,seasonYear} from './calendar-seasons.js';
import {careerDashboard} from './career-dashboard.js';
import {careerStandings} from './career-games.js';
import {scheduleDateLabel} from './regular-schedule.js';
import {tradePlayerOvr} from './trade-evaluation.js';
import {tradePlayerGroups} from './trade-player-groups.js';
import {readManagerProfile} from '../core/manager-profile.js';
import {isImportPlayer} from './rosters.js';
import {adjustTeamMorale,computeTeamTalkMoraleDelta} from './player-morale.js';
import {DOMINICAN_MEDIA_OUTLETS,mediaOutletById,pickMediaOutlet} from './media-ecosystem.js';
import {generateSocialPostsForEvent} from './social-feed.js';

export const DEFAULT_PRESS_PULSE = Object.freeze({
  fans: 64,
  clubhouse: 68,
  media: 62
});

export const PRESS_TOPICS = Object.freeze({
  jornada: 'Actualidad y terreno',
  mercado: 'Rumores y gerencia',
  clubhouse: 'Vestuario y estrategia'
});

const OUTLETS_BY_CITY = {
  team_licey: DOMINICAN_MEDIA_OUTLETS[0],
  team_escogido: DOMINICAN_MEDIA_OUTLETS[1],
  team_aguilas: DOMINICAN_MEDIA_OUTLETS[2],
  team_gigantes: DOMINICAN_MEDIA_OUTLETS[5],
  team_estrellas: DOMINICAN_MEDIA_OUTLETS[7],
  team_toros: DOMINICAN_MEDIA_OUTLETS[6]
};

const REPORTERS = [
  { name: 'Enrique Rojas', outletId: 'espn_deportes', outlet: 'ESPN Deportes' },
  { name: 'Tenchy Rodríguez', outletId: 'cdn_deportes', outlet: 'CDN Deportes' },
  { name: 'Antonio Puesán', outletId: 'diario_libre', outlet: 'Diario Libre' },
  { name: 'Vian Araujo', outletId: 'z101_digital', outlet: 'Z101 Digital' },
  { name: 'Junior Matrillé', outletId: 'el_nuevo_diario', outlet: 'El Nuevo Diario' },
  { name: 'Orlando Méndez', outletId: 'pio_deportes', outlet: 'Pío Deportes' },
  { name: 'Redacción Listín', outletId: 'listin_diario', outlet: 'Listín Diario' },
  { name: 'Redacción Hoy', outletId: 'periodico_hoy', outlet: 'Periódico Hoy' },
  { name: 'Redacción El Caribe', outletId: 'el_caribe', outlet: 'El Caribe' }
];

function clampPulse(val){
  return Math.max(0, Math.min(100, Math.round(val)));
}

export function readPressState(career){
  const raw = career?.universe?.pressCenter;
  const ownUid = career?.manager?.currentTeamUid;
  const onlinePulse = career?.universe?.onlineLeague?.enabled && ownUid
    ? career?.universe?.pressCenterByTeam?.[ownUid]?.pulse
    : null;
  const pulseSource = onlinePulse ?? raw?.pulse;
  const pulse = {
    fans: Number.isFinite(pulseSource?.fans) ? clampPulse(pulseSource.fans) : DEFAULT_PRESS_PULSE.fans,
    clubhouse: Number.isFinite(pulseSource?.clubhouse) ? clampPulse(pulseSource.clubhouse) : DEFAULT_PRESS_PULSE.clubhouse,
    media: Number.isFinite(pulseSource?.media) ? clampPulse(pulseSource.media) : DEFAULT_PRESS_PULSE.media
  };
  const conferences = Array.isArray(raw?.conferences) ? raw.conferences : [];
  const awardNotes = Array.isArray(raw?.awardNotes) ? raw.awardNotes : [];
  const tradeReports = Array.isArray(raw?.tradeReports) ? raw.tradeReports : [];
  return { pulse, conferences, awardNotes, tradeReports };
}

function heatBadgeForIndex(index){
  if(index === 0) return { code: 'hot', label: 'Caliente · Despachos en línea' };
  if(index <= 2) return { code: 'active', label: 'Conversaciones activas' };
  return { code: 'watch', label: 'Sondeo de gerencia' };
}

function rumorNarrative(career, candidate, index){
  const teamA = career.teams[candidate.teamUid];
  const teamB = career.teams[candidate.rivalUid];
  const namesA = candidate.offeredUids.map(u => career.players[u]?.name).join(' y ');
  const namesB = candidate.requestedUids.map(u => career.players[u]?.name).join(' y ');
  const templates = [
    `Fuentes cercanas a la gerencia de ${teamA.name} aseguran que las conversaciones con ${teamB.name} avanzaron en las últimas horas alrededor de ${namesA} y ${namesB}.`,
    `En los pasillos de la liga trascendió que ${teamB.name} escuchó con buenos ojos una propuesta desde ${teamA.short} que involucra a ${namesB} por ${namesA}.`,
    `Ejecutivos consultados ven sentido deportivo en el cruce entre ${teamA.name} y ${teamB.name}: ${namesA} cambiaría de uniforme si se cierra el ajuste salarial por ${namesB}.`,
    `Reportes de prensa invernal colocan a ${namesB} en la órbita de ${teamA.name}, mientras ${teamB.name} valora sumar a ${namesA} para equilibrar su roster semanal.`
  ];
  return templates[index % templates.length];
}

function buildCatalogPreviewRumors(catalog){
  if(!catalog?.teams?.length || !catalog?.players?.length) return [];
  const pairs = [
    ['licey', 'aguilas', 'Pretemporada invernal: gerencias de Santo Domingo y Santiago evalúan profundidad de relevo y cuadro.'],
    ['escogido', 'estrellas', 'Sondeos tempranos entre el Quisqueya y el Tetelo Vargas para apuntalar bateo oportuno.'],
    ['gigantes', 'toros', 'Ejecutivos del Cibao y La Romana monitorean brazos disponibles antes del canto de Play Ball.']
  ];
  return pairs.map(([idA, idB, copy], idx) => {
    const teamA = catalog.teams.find(t => t.id === idA);
    const teamB = catalog.teams.find(t => t.id === idB);
    const pA = catalog.players.find(p => p.sourceTeamId === idA && !isImportPlayer(p) && tradePlayerOvr(p.playerUid) >= 68) ?? catalog.players.find(p => p.sourceTeamId === idA && !isImportPlayer(p));
    const pB = catalog.players.find(p => p.sourceTeamId === idB && !isImportPlayer(p) && tradePlayerOvr(p.playerUid) >= 68) ?? catalog.players.find(p => p.sourceTeamId === idB && !isImportPlayer(p));
    return {
      id: `preview-${idx}`,
      teamUid: teamA?.teamUid,
      rivalUid: teamB?.teamUid,
      teamName: teamA?.name ?? idA,
      rivalName: teamB?.name ?? idB,
      offeredPlayers: pA ? [pA] : [],
      requestedPlayers: pB ? [pB] : [],
      heat: heatBadgeForIndex(idx),
      outletId: (OUTLETS_BY_CITY[teamA?.teamUid] ?? DOMINICAN_MEDIA_OUTLETS[0]).id,
      outlet: (OUTLETS_BY_CITY[teamA?.teamUid] ?? DOMINICAN_MEDIA_OUTLETS[0]).name,
      headline: `${teamA?.short ?? idA} y ${teamB?.short ?? idB} mantienen líneas abiertas rumbo al torneo`,
      body: copy,
      rationale: 'Abre o crea una carrera para activar negociaciones reales entre la IA y tu gerencia.'
    };
  });
}

function recentGamesDigest(career){
  const season = career.universe.seasonLabel;
  const allGames = [
    ...(career.universe.games ?? []).filter(g => g.season === season).map(g => ({ ...g, stage: 'Serie regular' })),
    ...(career.universe.roundRobin?.[season]?.games ?? []).map(g => ({ ...g, stage: 'Round Robin' })),
    ...(career.universe.finalSeries?.[season]?.games ?? []).map(g => ({ ...g, stage: 'Serie Final' }))
  ];
  const ownUid = career.manager.currentTeamUid;
  const recent = allGames.slice(-6).reverse().map(entry => {
    const { away, home } = entry.match.teams;
    const winnerSide = entry.match.winner;
    const winner = entry.match.teams[winnerSide];
    const loser = entry.match.teams[winnerSide === 'home' ? 'away' : 'home'];
    const winRuns = entry.match.score[winnerSide];
    const loseRuns = entry.match.score[winnerSide === 'home' ? 'away' : 'home'];
    const involvesUser = away.teamUid === ownUid || home.teamUid === ownUid;
    return {
      date: entry.date,
      dateLabel: scheduleDateLabel(entry.date),
      stage: entry.stage,
      awayUid: away.teamUid,
      homeUid: home.teamUid,
      awayName: away.name,
      homeName: home.name,
      awayRuns: entry.match.score.away,
      homeRuns: entry.match.score.home,
      involvesUser,
      headline: `${winner.name} se impone ${winRuns}–${loseRuns} ante ${loser.name}`,
      summary: `${entry.stage} · Jornada del ${scheduleDateLabel(entry.date)}.`
    };
  });
  const ownLastGame = allGames.filter(
    g => g.match.teams.away.teamUid === ownUid || g.match.teams.home.teamUid === ownUid
  ).at(-1) ?? null;
  return { recent, ownLastGame, totalSeasonGames: allGames.length };
}

export function buildPressEdition(career, catalog, reviewByUid = new Map()){
  if(!career){
    return {
      hasCareer: false,
      seasonLabel: '2026–27',
      windowOpen: false,
      aiTradesCount: 0,
      totalTradesCount: 0,
      aiRumors: buildCatalogPreviewRumors(catalog),
      clubRumors: [],
      transactions: [],
      recentGames: [],
      pulse: { ...DEFAULT_PRESS_PULSE },
      conferences: [],
      awardNotes: [],
      leadStory: {
        kicker: 'Edición Especial · Prensa Invernal Dominicana',
        title: 'La pelota invernal calienta motores: despachos atentos al mercado de cambios y ruedas de prensa',
        summary: 'Crea o carga tu carrera para seguir rumores en tiempo real, ver traspasos autónomos entre las franquicias rivales controladas por la IA y comparecer ante los cronistas deportivos.',
        badge: 'Pretemporada LIDOM'
      }
    };
  }

  const ownUid = career.manager.currentTeamUid;
  const ownTeam = career.teams[ownUid];
  const windowOpen = canRunAiTrades(career);
  const aiCandidates = windowOpen ? findAiTradeCandidates(career, { limit: 6 }) : [];
  const aiRumors = aiCandidates.map((cand, index) => {
    const teamA = career.teams[cand.teamUid];
    const teamB = career.teams[cand.rivalUid];
    const offeredPlayers = cand.offeredUids.map(uid => career.players[uid]).filter(Boolean);
    const requestedPlayers = cand.requestedUids.map(uid => career.players[uid]).filter(Boolean);
    return {
      id: cand.id,
      teamUid: cand.teamUid,
      rivalUid: cand.rivalUid,
      teamName: teamA.name,
      rivalName: teamB.name,
      offeredPlayers,
      requestedPlayers,
      offeredScore: cand.offeredScore,
      requestedScore: cand.requestedScore,
      multiPlayer: cand.multiPlayer,
      heat: heatBadgeForIndex(index),
      outletId: (OUTLETS_BY_CITY[cand.teamUid] ?? pickMediaOutlet(cand.id)).id,
      outlet: (OUTLETS_BY_CITY[cand.teamUid] ?? pickMediaOutlet(cand.id)).name,
      headline: `${teamA.name} y ${teamB.name} negocian alrededor de ${requestedPlayers.map(p => p.name).join(', ')}`,
      body: rumorNarrative(career, cand, index),
      rationale: cand.rationale
    };
  });

  const clubRumors = windowOpen ? findPlayerTeamRumorTargets(career, { limit: 3 }).map((item, index) => {
    const outletObj = OUTLETS_BY_CITY[item.rivalUid] ?? pickMediaOutlet(item.targetUid);
    return {
      ...item,
      outletId: outletObj.id,
      outlet: outletObj.name,
      headline: `Analistas vinculan a ${item.targetPlayer.name} (${career.teams[item.rivalUid]?.short}) con ${ownTeam.name}`,
    body: item.suggestedOwnPlayer
      ? `Cronistas sugieren que ${item.rivalName} escucharía propuestas si ${ownTeam.name} pone sobre la mesa un perfil cercano a ${item.suggestedOwnPlayer.name} (OVR ${item.suggestedOwnOvr}).`
      : `La gerencia de ${item.rivalName} cuenta con profundidad en esa posición y vería con buenos ojos conversar con ${ownTeam.name}.`,
    badge: index === 0 ? 'Encaje ideal para tu club' : 'Radar del mercado'
    };
  }) : [];

  const allTrades = [...(career.universe.tradeHistory ?? [])].map((trade, index) => {
    const groups = tradePlayerGroups(trade);
    const isUserTrade = trade.teamUid === ownUid || trade.rivalUid === ownUid;
    const offeredPlayers = (groups?.offeredUids ?? []).map(u => career.players[u]).filter(Boolean);
    const requestedPlayers = (groups?.requestedUids ?? []).map(u => career.players[u]).filter(Boolean);
    const outletObj = pickMediaOutlet(`${trade.teamUid}:${trade.rivalUid}:${index}`);
    return {
      index: index + 1,
      seasonLabel: seasonLabelForYear(trade.year),
      year: trade.year,
      teamUid: trade.teamUid,
      rivalUid: trade.rivalUid,
      teamName: career.teams[trade.teamUid]?.name ?? trade.teamUid,
      rivalName: career.teams[trade.rivalUid]?.name ?? trade.rivalUid,
      offeredPlayers,
      requestedPlayers,
      isUserTrade,
      kindLabel: isUserTrade ? 'Tu gerencia' : 'Cambio IA ↔ IA',
      outletId: outletObj.id,
      outlet: outletObj.name,
      headline: formatClubTradeHeadline(career, trade)
    };
  }).reverse();

  const { pulse, conferences, awardNotes } = readPressState(career);
  const { recent: recentGames } = recentGamesDigest(career);
  const standings = careerStandings(career);
  const leader = standings[0];
  const seasonAiTrades = aiTradesThisSeason(career);
  const dash = careerDashboard(career, reviewByUid);

  let leadStory;
  const latestTrade = allTrades[0];
  const latestConf = conferences.at(-1);
  const latestAward = awardNotes.find(n => n.seasonLabel === career.universe.seasonLabel);
  if(latestAward && (!latestTrade || latestAward.kind === 'season')){
    leadStory = {
      kicker: latestAward.kicker,
      title: latestAward.headline,
      summary: latestAward.summary,
      badge: latestAward.kind === 'season' ? 'Premios LIDOM' : 'Jugador de la Semana'
    };
  }else if(latestTrade && latestTrade.year === seasonYear(career.universe.seasonLabel)){
    leadStory = {
      kicker: latestTrade.isUserTrade ? 'Última Hora · Movimiento de tu Franquicia' : 'Última Hora · Mercado Autónomo LIDOM (IA)',
      title: latestTrade.headline,
      summary: latestTrade.isUserTrade
        ? `El despacho dirigido por ${career.manager.name} sacude el panorama de la temporada ${career.universe.seasonLabel} con un movimiento oficial ya inscrito en la liga.`
        : `Los gerentes generales de ${latestTrade.teamName} y ${latestTrade.rivalName} cerraron el acuerdo en los despachos, reconfigurando la lucha por la clasificación.`,
      badge: latestTrade.kindLabel
    };
  }else if(latestConf && latestConf.seasonLabel === career.universe.seasonLabel){
    leadStory = {
      kicker: `Portada · Declaraciones desde el Dugout (${ownTeam.name})`,
      title: latestConf.headline,
      summary: `${career.manager.name} compareció ante ${latestConf.reporterOutlet}: «${latestConf.quote}»`,
      badge: 'Rueda de prensa'
    };
  }else if(leader && leader.pct !== null){
    leadStory = {
      kicker: `Pulso Invernal · ${dash.phase.label}`,
      title: `${leader.name} marca el paso (${leader.wins}-${leader.losses}) mientras hierven los teléfonos en las oficinas`,
      summary: aiRumors[0]
        ? `${aiRumors[0].headline}. Entretanto, ${ownTeam.name} se prepara para su próximo compromiso (${dash.phase.title.toLowerCase()}).`
        : `La batalla por la postemporada entra en calor en todos los estadios del país.`,
      badge: dash.phase.label
    };
  }else{
    leadStory = {
      kicker: `Apertura · Temporada ${career.universe.seasonLabel}`,
      title: `${career.manager.name} asume las riendas de ${ownTeam.name} bajo los reflectores de la prensa deportiva`,
      summary: aiRumors[0]
        ? `Desde temprano suenan los primeros rumores en la liga: ${aiRumors[0].headline}. Visita la Sala de Rueda de Prensa para fijar el tono de tu gestión.`
        : 'Los seis conjuntos ultiman detalles de rotación y alineación para la jornada inaugural.',
      badge: 'Cobertura LIDOM'
    };
  }

  return {
    hasCareer: true,
    seasonLabel: career.universe.seasonLabel,
    windowOpen,
    phaseLabel: dash.phase.label,
    phaseTitle: dash.phase.title,
    ownTeam,
    rank: dash.rank,
    standings,
    aiTradesCount: seasonAiTrades.length,
    totalTradesCount: allTrades.length,
    aiRumors,
    clubRumors,
    transactions: allTrades,
    recentGames,
    pulse,
    conferences: [...conferences].reverse(),
    awardNotes,
    leadStory
  };
}

export function buildPressConferenceQuestions(career, topic = 'jornada', reviewByUid = new Map()){
  const ownUid = career.manager.currentTeamUid;
  const ownTeam = career.teams[ownUid];
  const dash = careerDashboard(career, reviewByUid);
  const { ownLastGame } = recentGamesDigest(career);
  const aiRumors = canRunAiTrades(career) ? findAiTradeCandidates(career, { limit: 3 }) : [];
  const clubRumors = canRunAiTrades(career) ? findPlayerTeamRumorTargets(career, { limit: 2 }) : [];
  const lastTrade = (career.universe.tradeHistory ?? []).at(-1);

  const ownRow = dash.standings.find(r => r.teamUid === ownUid) ?? { wins: 0, losses: 0, pct: null };
  const recordText = `${ownRow.wins}-${ownRow.losses}`;
  const nextRivalUid = dash.phase.game
    ? (dash.phase.game.homeTeamUid === ownUid ? dash.phase.game.awayTeamUid : dash.phase.game.homeTeamUid)
    : null;
  const nextRivalName = nextRivalUid ? (career.teams[nextRivalUid]?.name ?? 'el próximo rival') : 'la siguiente fase';

  let q1Prompt;
  if(ownLastGame){
    const userSide = ownLastGame.match.teams.home.teamUid === ownUid ? 'home' : 'away';
    const oppSide = userSide === 'home' ? 'away' : 'home';
    const won = ownLastGame.match.winner === userSide;
    const myRuns = ownLastGame.match.score[userSide];
    const oppRuns = ownLastGame.match.score[oppSide];
    const oppName = ownLastGame.match.teams[oppSide].name;
    q1Prompt = won
      ? `Dirigente ${career.manager.name}, tras la victoria ${myRuns}–${oppRuns} frente a ${oppName} (récord ${recordText}), ¿cuál fue la clave en el terreno para ${ownTeam.name}?`
      : `Dirigente, luego del revés ${myRuns}–${oppRuns} ante ${oppName} (${recordText}), la fanaticada de ${ownTeam.name} pide ajustes inmediatos. ¿Qué lectura hace del partido?`;
  }else{
    q1Prompt = `Dirigente ${career.manager.name}, la afición de ${ownTeam.name} espera una temporada grande en este campeonato ${career.universe.seasonLabel}. ¿Cuál es el compromiso desde el primer día?`;
  }

  const targetName = clubRumors[0]?.targetPlayer?.name;
  const targetClub = clubRumors[0]?.rivalName;
  const aiRumorHeadline = aiRumors[0]
    ? `${career.teams[aiRumors[0].teamUid]?.short} y ${career.teams[aiRumors[0].rivalUid]?.short}`
    : null;
  let q2Prompt;
  if(lastTrade && lastTrade.year === seasonYear(career.universe.seasonLabel)){
    const tradeHeadline = formatClubTradeHeadline(career, lastTrade);
    q2Prompt = `El mercado ya se movió en LIDOM («${tradeHeadline}»)${targetName ? ` y en prensa suena ${targetName} (${targetClub}) para ${ownTeam.name}` : ''}. ¿Planea responder desde los despachos?`;
  }else if(targetName){
    q2Prompt = `En los pasillos se comenta con fuerza un posible interés de ${ownTeam.name} en ${targetName} (${targetClub})${aiRumorHeadline ? `, mientras ${aiRumorHeadline} también negocian` : ''}. ¿Hay conversaciones abiertas?`;
  }else{
    q2Prompt = `Con la fecha límite cerrada para cambios directos y el foco puesto en ${dash.phase.label}, ¿cómo valora la profundidad actual del roster de ${ownTeam.name}?`;
  }

  const q3Prompt = topic === 'mercado'
    ? `Cuando circulan tantos rumores de cambio en la prensa dominicana, algunos peloteros sienten presión en el clubhouse. ¿Cómo maneja la comunicación interna en ${ownTeam.name}?`
    : topic === 'clubhouse'
      ? `El calendario invernal no da tregua en el pitcheo ni en la defensa. ¿Qué mensaje le transmite hoy a sus veteranos y brazos del bullpen rumbo al choque ante ${nextRivalName}?`
      : `Mirando al compromiso frente a ${nextRivalName}${dash.stadium ? ` en ${dash.stadium}` : ''}, ¿mantendrá la línea táctica o veremos ajustes en alineación y manejo del bullpen?`;

  return [
    {
      id: 'q1',
      reporter: REPORTERS[0],
      category: 'Terreno y resultado',
      question: q1Prompt,
      options: [
        {
          id: 'clubhouse',
          tone: 'Respaldo al grupo',
          label: 'Dar todo el crédito y respaldo a los peloteros del dugout',
          quote: `En ${ownTeam.name} ganamos y batallamos juntos; confío plenamente en el talento que sale cada noche a defender esta chaqueta.`,
          headline: `${career.manager.name} cierra filas con el clubhouse de ${ownTeam.name}: «Confío plenamente en mis peloteros»`,
          delta: { fans: 2, clubhouse: 6, media: 1 }
        },
        {
          id: 'demanding',
          tone: 'Exigencia competitiva',
          label: 'Marcar estándar alto y exigir ejecución en cada entrada',
          quote: `En esta pelota invernal nadie regala un out. En ${ownTeam.name} la exigencia es ejecutar los fundamentos desde el primer pitcheo hasta el out 27.`,
          headline: `${career.manager.name} exige máxima intensidad en ${ownTeam.name}: «Aquí nadie regala un out»`,
          delta: { fans: 4, clubhouse: -1, media: 4 }
        },
        {
          id: 'fanbase',
          tone: 'Mensaje a la fanaticada',
          label: 'Encender el ánimo de la fanaticada rumbo a la clasificación',
          quote: `Que la fanaticada de ${ownTeam.name} llene el estadio: este equipo va a pelear cada jornada como si fuera enero.`,
          headline: `${career.manager.name} enciende a la afición de ${ownTeam.name}: «Vamos a pelear cada jornada como en enero»`,
          delta: { fans: 7, clubhouse: 2, media: 2 }
        },
        {
          id: 'measured',
          tone: 'Cautela táctica',
          label: 'Mantener enfoque sereno juego a juego',
          quote: `En LIDOM ni te coronas en octubre ni te entregas por una racha; vamos día a día ajustando los pequeños detalles.`,
          headline: `${career.manager.name} pide calma y enfoque diario en el dugout de ${ownTeam.name}`,
          delta: { fans: 1, clubhouse: 3, media: 3 }
        }
      ]
    },
    {
      id: 'q2',
      reporter: REPORTERS[1],
      category: 'Mercado y rumores de cambio',
      question: q2Prompt,
      options: [
        {
          id: 'open-market',
          tone: 'Puerta abierta al cambio',
          label: 'Confirmar que la gerencia escucha ofertas para mejorar el club',
          quote: targetName
            ? `Respetamos a cada franquicia, pero si aparece un cambio que fortalezca a ${ownTeam.name}, nuestro teléfono siempre está encendido.`
            : `La gerencia de ${ownTeam.name} no duerme; evaluamos cada escenario para blindar el roster.`,
          headline: `${career.manager.name} no descarta movimientos en ${ownTeam.name}: «Nuestro teléfono siempre está encendido»`,
          delta: { fans: 5, clubhouse: -2, media: 6 }
        },
        {
          id: 'back-roster',
          tone: 'Blindar al vestuario',
          label: 'Desmentir rumores y respaldar a los jugadores actuales',
          quote: `Los rumores son parte del espectáculo de la prensa, pero mi enfoque está en los muchachos que tenemos hoy en el clubhouse de ${ownTeam.name}.`,
          headline: `${career.manager.name} enfría los rumores de cambio y respalda la plantilla actual de ${ownTeam.name}`,
          delta: { fans: 1, clubhouse: 7, media: 0 }
        },
        {
          id: 'pressure-rivals',
          tone: 'Dardo estratégico',
          label: 'Señalar que los demás equipos se mueven para intentar alcanzarlos',
          quote: `Es normal que las otras oficinas hagan movimientos y busquen piezas; todos saben lo que significa enfrentarse a ${ownTeam.name}.`,
          headline: `Picante respuesta de ${career.manager.name} sobre el mercado LIDOM: «Saben lo que pesa enfrentarse a ${ownTeam.name}»`,
          delta: { fans: 6, clubhouse: 3, media: 4 }
        },
        {
          id: 'no-comment',
          tone: 'Hermetismo de oficina',
          label: 'Dejar las negociaciones en privado con Operaciones de Béisbol',
          quote: `Las conversaciones de oficina se manejan bajo llave con la gerencia deportiva; cuando haya algo oficial, ustedes serán los primeros en saberlo.`,
          headline: `Hermetismo en ${ownTeam.name}: ${career.manager.name} deja los movimientos en manos de Operaciones`,
          delta: { fans: 0, clubhouse: 2, media: 4 }
        }
      ]
    },
    {
      id: 'q3',
      reporter: REPORTERS[2],
      category: 'Estrategia y pitcheo',
      question: q3Prompt,
      options: [
        {
          id: 'bullpen-trust',
          tone: 'Confianza en el pitcheo',
          label: 'Destacar la preparación de abridores y relevo',
          quote: `Nuestro cuerpo monticular está preparado para atacar la zona temprano; vamos a usar cada brazo en el rol donde más daño hace.`,
          headline: `${career.manager.name} apuesta al pitcheo de ${ownTeam.name} para marcar diferencia ante ${nextRivalName}`,
          delta: { fans: 3, clubhouse: 5, media: 2 }
        },
        {
          id: 'aggressive-ball',
          tone: 'Pelota pequeña y agresiva',
          label: 'Anunciar béisbol agresivo en las bases y presión constante',
          quote: `Contra ${nextRivalName} vamos a jugar pelota caribeña agresiva: presionar a la defensa, mover corredores y aprovechar cada parpadeo.`,
          headline: `${career.manager.name} promete pelota agresiva con ${ownTeam.name} frente a ${nextRivalName}`,
          delta: { fans: 5, clubhouse: 3, media: 3 }
        },
        {
          id: 'lineup-merit',
          tone: 'Competencia interna',
          label: 'Avisar que jugará quien esté produciendo en el momento',
          quote: `En un torneo corto de 50 juegos juega el que esté caliente. Revisamos los enfrentamientos día por día sin atarnos las manos.`,
          headline: `${career.manager.name} abre la competencia interna en ${ownTeam.name}: «En torneo corto juega el que esté caliente»`,
          delta: { fans: 4, clubhouse: 0, media: 5 }
        }
      ]
    }
  ];
}

export function submitPressConference(career, { topic = 'jornada', answers = {}, reviewByUid = new Map() } = {}){
  if(!career?.universe) throw Error('Abre una carrera activa para ofrecer una rueda de prensa.');
  const validTopic = Object.hasOwn(PRESS_TOPICS, topic) ? topic : 'jornada';
  const questions = buildPressConferenceQuestions(career, validTopic, reviewByUid);
  const chosen = questions.map(q => {
    const pick = q.options.find(opt => opt.id === answers[q.id]) ?? q.options[0];
    return { questionId: q.id, category: q.category, reporter: q.reporter, pick };
  });

  const current = readPressState(career);
  const talkMult = readManagerProfile(career).modifiers.teamTalkMultiplier ?? 1;
  const totalDelta = chosen.reduce(
    (acc, { pick }) => ({
      fans: acc.fans + pick.delta.fans,
      clubhouse: acc.clubhouse + (pick.delta.clubhouse > 0 && talkMult > 1 ? Math.round(pick.delta.clubhouse * talkMult) : pick.delta.clubhouse),
      media: acc.media + pick.delta.media
    }),
    { fans: 0, clubhouse: 0, media: 0 }
  );

  const nextPulse = {
    fans: clampPulse(current.pulse.fans + totalDelta.fans),
    clubhouse: clampPulse(current.pulse.clubhouse + totalDelta.clubhouse),
    media: clampPulse(current.pulse.media + totalDelta.media)
  };

  const lead = [...chosen].sort(
    (a, b) => (Math.abs(b.pick.delta.fans) + Math.abs(b.pick.delta.media))
      - (Math.abs(a.pick.delta.fans) + Math.abs(a.pick.delta.media))
  )[0];

  const baseMoraleDelta = totalDelta.clubhouse > 0
    ? Math.min(8, Math.max(1, Math.round(totalDelta.clubhouse * 0.5)))
    : totalDelta.clubhouse < 0
      ? Math.max(-8, totalDelta.clubhouse * 2)
      : 0;
  const moraleDelta = computeTeamTalkMoraleDelta(baseMoraleDelta, career);

  const gamesPlayed = (career.universe.games ?? []).filter(g => g.season === career.universe.seasonLabel).length;
  const entry = {
    id: `pc_${career.universe.seasonLabel}_${current.conferences.length + 1}_${gamesPlayed}`,
    seasonLabel: career.universe.seasonLabel,
    gamesPlayed,
    topic: validTopic,
    topicLabel: PRESS_TOPICS[validTopic],
    managerName: career.manager.name,
    teamUid: career.manager.currentTeamUid,
    headline: lead.pick.headline,
    quote: lead.pick.quote,
    reporterName: lead.reporter.name,
    reporterOutletId: lead.reporter.outletId,
    reporterOutlet: lead.reporter.outlet,
    delta: totalDelta,
    moraleDelta,
    exchanges: chosen.map(({ category, reporter, pick }) => ({
      category,
      reporter: `${reporter.name} · ${reporter.outlet}`,
      outletId: reporter.outletId,
      tone: pick.tone,
      quote: pick.quote
    }))
  };

  const conferences = [...current.conferences, entry].slice(-24);
  const ownUid = career.manager.currentTeamUid;
  const isOnline = Boolean(career.universe?.onlineLeague?.enabled);
  const updatedCareer = adjustTeamMorale({
    ...career,
    universe: {
      ...career.universe,
      pressCenter: {
        ...career.universe.pressCenter,
        pulse: nextPulse,
        conferences
      },
      ...(isOnline && ownUid ? {
        pressCenterByTeam: {
          ...(career.universe?.pressCenterByTeam ?? {}),
          [ownUid]: { pulse: nextPulse }
        }
      } : {})
    }
  }, ownUid, moraleDelta);
  const nextWithSocial = generateSocialPostsForEvent(updatedCareer, { type: 'conference', conference: entry });
  return {
    career: nextWithSocial,
    entry,
    pulse: nextPulse,
    moraleDelta
  };
}
