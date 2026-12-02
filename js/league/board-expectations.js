import {seasonYear} from './calendar-seasons.js';
import {careerStandings} from './career-games.js';
import {generateSocialPostsForEvent} from './social-feed.js';
import {careerFinalSeries} from './final-series.js';
import {readPressState} from './press-center.js';
import {regularQualification} from './regular-qualification.js';
import {payrollForYear} from './roster-contracts.js';
import {roundRobinQualification} from './round-robin-qualification.js';
import {tradePlayerOvr} from './trade-evaluation.js';

export const BOARD_OBJECTIVES = Object.freeze({
  win_crown: { code: 'win_crown', label: 'Ganar la Corona', minTargetRank: 1, tier: 'contender', startConfidence: 65 },
  reach_final: { code: 'reach_final', label: 'Llegar a la Serie Final', minTargetRank: 2, tier: 'playoff', startConfidence: 68 },
  make_round_robin: { code: 'make_round_robin', label: 'Clasificar al Round Robin', minTargetRank: 4, tier: 'rebuild', startConfidence: 72 }
});

function isIsoDate(str){
  return typeof str === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(str) && Number.isFinite(Date.parse(str + 'T00:00:00Z'));
}

function daysBetween(fromIso, toIso){
  if(!isIsoDate(fromIso) || !isIsoDate(toIso)) return 999;
  return Math.round((Date.parse(toIso + 'T00:00:00Z') - Date.parse(fromIso + 'T00:00:00Z')) / 86400000);
}

function clampConfidence(v){
  if(!Number.isFinite(v)) return 65;
  return Math.max(0, Math.min(100, Math.round(v)));
}

function teamStrengthScore(team){
  const ovrs = (team?.candidatePlayerUids ?? [])
    .map(uid => tradePlayerOvr(uid) ?? 64)
    .sort((a, b) => b - a)
    .slice(0, 20);
  if(!ovrs.length) return 65;
  return ovrs.reduce((sum, v) => sum + v, 0) / ovrs.length;
}

function objectiveForTeam(career, teamUid){
  const ranked = Object.values(career?.teams ?? {})
    .map(t => ({ teamUid: t.teamUid, strength: teamStrengthScore(t) }))
    .sort((a, b) => b.strength - a.strength || a.teamUid.localeCompare(b.teamUid));
  const idx = ranked.findIndex(r => r.teamUid === teamUid);
  if(idx >= 0 && idx <= 1) return BOARD_OBJECTIVES.win_crown;
  if(idx >= 2 && idx <= 3) return BOARD_OBJECTIVES.reach_final;
  return BOARD_OBJECTIVES.make_round_robin;
}

export function createBoardExpectations(career, teamUid = career?.manager?.currentTeamUid){
  const obj = objectiveForTeam(career, teamUid);
  return {
    seasonLabel: career?.universe?.seasonLabel ?? '',
    teamUid,
    tier: obj.tier,
    objectiveCode: obj.code,
    objectiveLabel: obj.label,
    minTargetRank: obj.minTargetRank,
    confidence: obj.startConfidence,
    pressConfidenceDelta: 0,
    evaluatedStages: { regular: false, roundRobin: false, final: false },
    fired: false,
    firedFromTeamUid: null,
    firedReason: '',
    jobOffers: [],
    careerEnded: false,
    lastCriticalAlertDate: ''
  };
}

export function isManagerUnemployed(career){
  return Boolean(career?.universe?.board?.fired || career?.manager?.unemployed);
}

function clampPressDelta(v){
  if(!Number.isFinite(v)) return 0;
  return Math.max(-25, Math.min(25, Math.round(v)));
}

export function readBoardState(career){
  const saved = career?.universe?.board;
  if(saved && typeof saved === 'object' && !Array.isArray(saved)){
    if(saved.fired || saved.seasonLabel === career?.universe?.seasonLabel){
      return {
        ...createBoardExpectations(career, saved.teamUid ?? career?.manager?.currentTeamUid),
        ...saved,
        confidence: clampConfidence(saved.confidence),
        pressConfidenceDelta: clampPressDelta(saved.pressConfidenceDelta),
        evaluatedStages: { regular: false, roundRobin: false, final: false, ...(saved.evaluatedStages ?? {}) },
        jobOffers: Array.isArray(saved.jobOffers) ? saved.jobOffers : []
      };
    }
  }
  return createBoardExpectations(career);
}

export function boardConfidenceStatus(confidence){
  const val = clampConfidence(confidence);
  if(val >= 75) return { code: 'secure', label: 'Respaldo total' };
  if(val >= 50) return { code: 'stable', label: 'Estable' };
  if(val >= 25) return { code: 'pressure', label: 'Bajo presión' };
  if(val >= 15) return { code: 'critical', label: 'Zona crítica' };
  return { code: 'fired', label: 'Puesto en peligro extremo' };
}

export function computeBoardBreakdown(career){
  const board = readBoardState(career);
  const ownUid = board.fired ? (board.firedFromTeamUid ?? career.manager.currentTeamUid) : career.manager.currentTeamUid;
  const team = career.teams?.[ownUid];
  const standings = careerStandings(career);
  const row = standings.find(r => r.teamUid === ownUid) ?? { wins: 0, losses: 0, pct: null };
  const rank = row.pct === null ? null : 1 + standings.filter(r => r.pct !== null && r.pct > row.pct).length;
  const gamesPlayed = row.wins + row.losses;

  const year = seasonYear(career?.universe?.seasonLabel);
  const committed = team && year ? payrollForYear(team, year) : 0n;
  const limit = team?.payrollBudgets?.[year];
  const payrollOk = limit === undefined || committed <= BigInt(limit);
  const payrollDelta = limit === undefined ? 0n : BigInt(limit) - committed;

  const fansPulse = readPressState(career).pulse.fans;

  let recordScore = 0;
  if(gamesPlayed > 0 && rank !== null){
    const weight = Math.min(1, gamesPlayed / 15);
    const diffRank = board.minTargetRank - rank;
    recordScore = Math.round((diffRank * 6 + (row.wins - row.losses) * 0.8) * weight);
  }
  const payrollScore = payrollOk ? 4 : -12;
  const fansScore = Math.round((fansPulse - 60) * 0.25);
  const pressScore = clampPressDelta(board.pressConfidenceDelta);

  const dynamicConfidence = board.fired
    ? clampConfidence(board.confidence)
    : clampConfidence((BOARD_OBJECTIVES[board.objectiveCode]?.startConfidence ?? 68) + recordScore + payrollScore + fansScore + pressScore);

  const effectiveConfidence = (board.evaluatedStages.regular || board.evaluatedStages.roundRobin || board.evaluatedStages.final)
    ? clampConfidence(board.confidence)
    : dynamicConfidence;

  return {
    confidence: effectiveConfidence,
    status: boardConfidenceStatus(board.fired ? board.confidence : effectiveConfidence),
    objectiveCode: board.objectiveCode,
    objectiveLabel: board.objectiveLabel,
    minTargetRank: board.minTargetRank,
    rank,
    wins: row.wins,
    losses: row.losses,
    recordScore,
    payrollOk,
    payrollDelta,
    fansPulse,
    pressScore,
    fired: board.fired,
    careerEnded: board.careerEnded
  };
}

export function adjustBoardConfidence(career, delta, { currentDate = '' } = {}){
  const board = readBoardState(career);
  if(!career?.universe || !Number.isFinite(delta) || delta === 0 || board.fired || board.careerEnded){
    return { career, confidence: board.confidence, delta: 0 };
  }
  const prevConfidence = board.confidence;
  const nextPressDelta = clampPressDelta((board.pressConfidenceDelta ?? 0) + delta);
  const stageEvaluated = board.evaluatedStages.regular || board.evaluatedStages.roundRobin || board.evaluatedStages.final;
  const provisionalBoard = { ...board, pressConfidenceDelta: nextPressDelta };
  const provisionalCareer = {
    ...career,
    universe: {
      ...career.universe,
      board: provisionalBoard
    }
  };
  const nextConfidence = stageEvaluated
    ? clampConfidence(prevConfidence + delta)
    : computeBoardBreakdown(provisionalCareer).confidence;
  const nextBoard = {
    ...provisionalBoard,
    confidence: nextConfidence,
    ...(currentDate && nextConfidence <= 25 && !board.lastCriticalAlertDate ? { lastCriticalAlertDate: currentDate } : {})
  };
  return {
    career: {
      ...career,
      universe: {
        ...career.universe,
        board: nextBoard
      }
    },
    confidence: nextConfidence,
    delta: nextConfidence - prevConfidence
  };
}

export function updateBoardConfidence(career, currentDate){
  if(!career?.universe) return { career, alertMessage: null };
  const board = readBoardState(career);
  if(board.fired || board.careerEnded) return { career, alertMessage: null };

  const breakdown = computeBoardBreakdown(career);
  let nextBoard = { ...board, confidence: breakdown.confidence };
  let alertMessage = null;

  if(breakdown.confidence <= 25 && (!board.lastCriticalAlertDate || daysBetween(board.lastCriticalAlertDate, currentDate) >= 5)){
    const ownName = career.teams?.[career.manager.currentTeamUid]?.name ?? 'el club';
    nextBoard = { ...nextBoard, lastCriticalAlertDate: currentDate };
    alertMessage = {
      id: `msg_board_critical_${currentDate}`,
      date: currentDate,
      category: 'board',
      priority: 'urgent',
      sender: `Directiva · ${ownName}`,
      subject: `Alerta crítica de la directiva: confianza en ${breakdown.confidence}%`,
      body: `La junta directiva de ${ownName} expresa seria preocupación por el rumbo del equipo frente al objetivo («${board.objectiveLabel}»). Si la confianza cae por debajo del 15% al cierre de la etapa, el club procederá a tu destitución.`,
      read: false,
      resolved: true
    };
  }

  return {
    career: {
      ...career,
      universe: {
        ...career.universe,
        board: nextBoard
      }
    },
    alertMessage
  };
}

export function buildJobOffers(career, excludedTeamUid){
  return Object.values(career?.teams ?? {})
    .filter(t => t && t.teamUid !== excludedTeamUid)
    .slice(0, 3)
    .map(t => {
      const obj = objectiveForTeam(career, t.teamUid);
      return {
        teamUid: t.teamUid,
        teamName: t.name,
        objectiveCode: obj.code,
        objectiveLabel: obj.label,
        startingConfidence: obj.startConfidence
      };
    });
}

export function evaluateBoardStage(career, stage, currentDate){
  if(!career?.universe || !['regular', 'roundRobin', 'final'].includes(stage)){
    return { career, fired: false, inboxMessage: null };
  }
  const board = readBoardState(career);
  if(board.fired || board.careerEnded || board.evaluatedStages[stage]){
    return { career, fired: board.fired, inboxMessage: null };
  }

  const ownUid = career.manager.currentTeamUid;
  const ownName = career.teams?.[ownUid]?.name ?? ownUid;
  let delta = 0;
  let failedMinimum = false;
  let summary = '';

  if(stage === 'regular'){
    const qual = regularQualification(career);
    if(qual?.status !== 'qualified'){
      return { career, fired: false, inboxMessage: null };
    }
    const qualified = qual.qualified?.includes(ownUid);
    if(qualified){
      delta = 10;
      summary = `${ownName} aseguró su boleto al Round Robin cumpliendo el primer tramo hacia el objetivo («${board.objectiveLabel}»).`;
    }else{
      delta = -42;
      failedMinimum = true;
      summary = `${ownName} quedó eliminado en la Serie Regular y no alcanzó el Round Robin.`;
    }
  }else if(stage === 'roundRobin'){
    const rrQual = roundRobinQualification(career);
    if(rrQual?.status !== 'qualified'){
      return { career, fired: false, inboxMessage: null };
    }
    const finalist = rrQual?.finalists?.includes(ownUid);
    if(finalist){
      delta = 10;
      summary = `${ownName} avanzó a la Serie Final de la LIDOM.`;
    }else{
      delta = board.objectiveCode === 'make_round_robin' ? -5 : -34;
      failedMinimum = board.objectiveCode === 'win_crown' || board.objectiveCode === 'reach_final';
      summary = `${ownName} quedó fuera de la Serie Final en el Round Robin.`;
    }
  }else if(stage === 'final'){
    const final = careerFinalSeries(career) ?? career.universe.finalSeries?.[career.universe.seasonLabel];
    const won = final?.champion === ownUid;
    if(won){
      delta = 25;
      summary = `¡${ownName} se coronó Campeón Nacional de la LIDOM! La directiva celebra el éxito de la gestión.`;
    }else{
      delta = board.objectiveCode === 'win_crown' ? -20 : -8;
      failedMinimum = board.objectiveCode === 'win_crown';
      summary = `${ownName} cayó en la Serie Final y quedó como subcampeón.`;
    }
  }

  const nextConfidence = clampConfidence(board.confidence + delta);
  const shouldFire = nextConfidence < 15 || (failedMinimum && nextConfidence < 25);
  const stageNames = { regular: 'Serie Regular', roundRobin: 'Round Robin', final: 'Serie Final' };

  if(shouldFire){
    const offers = buildJobOffers(career, ownUid);
    const nextBoard = {
      ...board,
      confidence: Math.min(nextConfidence, 14),
      evaluatedStages: { ...board.evaluatedStages, [stage]: true },
      fired: true,
      unemployed: true,
      firedFromTeamUid: ownUid,
      firedReason: summary,
      jobOffers: offers
    };
    const inboxMessage = {
      id: `msg_board_fired_${stage}_${career.universe.seasonLabel}`,
      date: currentDate || '',
      category: 'board',
      priority: 'urgent',
      sender: `Junta Directiva · ${ownName}`,
      subject: `Resolución oficial: destitución del dirigente de ${ownName}`,
      body: `${summary} Tras la evaluación de la etapa (${stageNames[stage]}), la confianza cayó a ${nextBoard.confidence}% y la directiva ha decidido prescindir de tus servicios.\nOtras franquicias de la LIDOM han mostrado interés en contratarte para continuar tu carrera.`,
      read: false,
      resolved: false,
      firingEvent: {
        status: 'pending',
        firedFromTeamUid: ownUid,
        offers
      }
    };
    return {
      career: {
        ...career,
        manager: {
          ...career.manager,
          unemployed: true,
          employmentStatus: 'DESEMPLEADO'
        },
        teams: {
          ...career.teams,
          [ownUid]: { ...career.teams[ownUid], managerUid: null }
        },
        universe: { ...career.universe, board: nextBoard }
      },
      fired: true,
      inboxMessage
    };
  }

  const nextBoard = {
    ...board,
    confidence: nextConfidence,
    evaluatedStages: { ...board.evaluatedStages, [stage]: true }
  };
  const inboxMessage = {
    id: `msg_board_eval_${stage}_${career.universe.seasonLabel}`,
    date: currentDate || '',
    category: 'board',
    priority: nextConfidence <= 25 ? 'urgent' : 'normal',
    sender: `Directiva · ${ownName}`,
    subject: `Evaluación de la directiva tras ${stageNames[stage]} (Confianza: ${nextConfidence}%)`,
    body: `${summary} La confianza de la directiva se sitúa en ${nextConfidence}/100 (${boardConfidenceStatus(nextConfidence).label}).`,
    read: false,
    resolved: true
  };
  return {
    career: { ...career, universe: { ...career.universe, board: nextBoard } },
    fired: false,
    inboxMessage
  };
}

export function acceptJobOffer(career, newTeamUid){
  if(!career?.universe || !career?.teams?.[newTeamUid]) throw Error('Franquicia de destino inválida.');
  const board = readBoardState(career);
  if(!board.fired) throw Error('No hay un proceso de destitución activo.');
  const offer = board.jobOffers.find(o => o.teamUid === newTeamUid);
  if(!offer) throw Error('La franquicia seleccionada no ha presentado oferta.');

  const oldUid = career.manager.currentTeamUid;
  const nextTeams = {
    ...career.teams,
    [oldUid]: { ...career.teams[oldUid], managerUid: null },
    [newTeamUid]: { ...career.teams[newTeamUid], managerUid: career.manager.managerUid }
  };
  const nextHistory = [
    ...(career.manager.history ?? []),
    {
      teamUid: oldUid,
      seasonLabel: career.universe.seasonLabel,
      outcome: 'DESTITUIDO'
    }
  ];

  const newBoard = {
    ...createBoardExpectations({ ...career, teams: nextTeams }, newTeamUid),
    unemployed: false
  };
  const prevInbox = career.universe.inbox ?? { messages: [], lastTradeOfferDate: '', lastMorningDigestDate: '' };
  const resolvedMessages = (prevInbox.messages ?? []).map(m => (
    m.firingEvent?.status === 'pending'
      ? { ...m, read: true, resolved: true, firingEvent: { ...m.firingEvent, status: 'accepted', chosenTeamUid: newTeamUid } }
      : m
  ));
  const welcomeMsg = {
    id: `msg_board_rehire_${newTeamUid}_${career.universe.seasonLabel}`,
    date: resolvedMessages[0]?.date ?? '',
    category: 'board',
    priority: 'normal',
    sender: `Directiva · ${career.teams[newTeamUid].name}`,
    subject: `Nuevo nombramiento: bienvenido a ${career.teams[newTeamUid].name}`,
    body: `La directiva de ${career.teams[newTeamUid].name} te da la bienvenida. Nuestro objetivo para esta campaña es: ${newBoard.objectiveLabel}.`,
    read: false,
    resolved: true
  };

  const updated = {
    ...career,
    manager: {
      ...career.manager,
      currentTeamUid: newTeamUid,
      unemployed: false,
      employmentStatus: 'ACTIVO',
      history: nextHistory
    },
    teams: nextTeams,
    universe: {
      ...career.universe,
      board: newBoard,
      inbox: {
        ...prevInbox,
        messages: [welcomeMsg, ...resolvedMessages].slice(0, 80)
      }
    }
  };
  return generateSocialPostsForEvent(updated, {
    type: 'managerChange',
    date: welcomeMsg.date,
    managerChange: { fromTeamUid: oldUid, toTeamUid: newTeamUid, managerName: career.manager.name }
  });
}

export function endFiredCareer(career){
  if(!career?.universe) throw Error('No hay carrera activa.');
  const board = readBoardState(career);
  if(!board.fired) throw Error('No hay una destitución pendiente.');
  const prevInbox = career.universe.inbox ?? { messages: [], lastTradeOfferDate: '', lastMorningDigestDate: '' };
  const resolvedMessages = (prevInbox.messages ?? []).map(m => (
    m.firingEvent?.status === 'pending'
      ? { ...m, read: true, resolved: true, firingEvent: { ...m.firingEvent, status: 'ended' } }
      : m
  ));
  return {
    ...career,
    universe: {
      ...career.universe,
      board: { ...board, careerEnded: true },
      inbox: { ...prevInbox, messages: resolvedMessages }
    }
  };
}
