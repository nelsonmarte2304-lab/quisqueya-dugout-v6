import {playerAgeInSeason} from './player-ages.js';
import {
  classifyTradePlayerTier,
  computeTeamNeeds,
  isCoherentAiTrade,
  playerNeedGroups
} from './trade-intelligence.js';
import {
  canRunAiTrades,
  clubPayrollFits,
  executeClubTrade,
  findPlayerTeamRumorTargets,
  hasSafePostTradeDepth
} from './ai-trades.js';
import {
  careerPitchingStamina,
  careerPitchingWorkload,
  HIGH_FATIGUE,
  pitchingFatigue
} from './pitching-workload.js';
import {
  adjustPlayerMorale,
  applyPostGameMorale,
  moraleTier,
  playerMoraleValue,
  teamRecentStreak
} from './player-morale.js';
import {editTradeDraft,tradeContainsImport} from './trade-draft.js';
import {IMPORT_TRADE_FORBIDDEN_MESSAGE,isImportPlayer} from './rosters.js';
import {playerContractRole,roleMetadata} from './contract-roles.js';
import {tradePlayerOvr} from './trade-evaluation.js';
import {evaluateMonthlyAwards,evaluateWeeklyAwards} from './awards.js';
import {evaluateStatIncentiveBonuses} from './roster-contracts.js';
import {updateBoardConfidence} from './board-expectations.js';
import {buildPostGameCoachReport,buildPreGameCoachReport} from './bench-coach.js';
import {runDailyAutomaticMedicalEngine} from './medical-engine.js';
import {buildMondayRosterInboxNotice} from './weekly-roster-gate.js';
import {runWeeklyAutoTrainingDelegation} from './training-plan.js';
import {creditHomeTicketRevenue} from './sponsors.js';
import {generateSocialPostsForEvent} from './social-feed.js';
import {runAiImportSignings} from './international-imports.js';
import {resolveDueTradeNegotiations} from './trade-negotiations.js';
import {simulateParallelLeagueDay} from './parallel-league.js';

export const MAX_INBOX_MESSAGES = 80;

function isIsoDate(str){
  return typeof str === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(str) && Number.isFinite(Date.parse(str + 'T00:00:00Z'));
}

function daysBetween(fromIso, toIso){
  if(!isIsoDate(fromIso) || !isIsoDate(toIso)) return 999;
  return Math.round((Date.parse(toIso + 'T00:00:00Z') - Date.parse(fromIso + 'T00:00:00Z')) / 86400000);
}

function hashSeed(text){
  let h = 2166136261;
  const str = String(text ?? '');
  for(let i = 0; i < str.length; i++){
    h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  }
  return (h >>> 0) || 1;
}

function activeInjuredSet(career, currentDate){
  const set = new Set();
  for(const club of Object.values(career?.teams ?? {})){
    for(const period of club?.injuryPeriods ?? []){
      if(!period?.playerUid) continue;
      if(!currentDate || (period.startDate <= currentDate && currentDate < period.returnDate)){
        set.add(period.playerUid);
      }
    }
  }
  return set;
}

export function readInboxState(career){
  const isOnline = Boolean(career?.universe?.onlineLeague?.enabled);
  const teamUid = career?.manager?.currentTeamUid;
  if(isOnline && teamUid){
    const teamRaw = career?.universe?.inboxByTeam?.[teamUid];
    if(teamRaw && Array.isArray(teamRaw.messages)){
      return {
        messages: teamRaw.messages,
        lastTradeOfferDate: isIsoDate(teamRaw.lastTradeOfferDate) ? teamRaw.lastTradeOfferDate : '',
        lastMorningDigestDate: isIsoDate(teamRaw.lastMorningDigestDate) ? teamRaw.lastMorningDigestDate : ''
      };
    }
    return createWelcomeInbox(career);
  }
  const raw = career?.universe?.inbox;
  return {
    messages: Array.isArray(raw?.messages) ? raw.messages : [],
    lastTradeOfferDate: isIsoDate(raw?.lastTradeOfferDate) ? raw.lastTradeOfferDate : '',
    lastMorningDigestDate: isIsoDate(raw?.lastMorningDigestDate) ? raw.lastMorningDigestDate : ''
  };
}

export function unreadInboxCount(career){
  return readInboxState(career).messages.filter(m => !m.read).length;
}

export function urgentInboxMessages(career){
  return readInboxState(career).messages.filter(m => m.priority === 'urgent' && (!m.read || !m.resolved));
}

export function createWelcomeInbox(career, date = ''){
  const ownTeamUid = career?.manager?.currentTeamUid ?? 'club';
  const ownTeam = career?.teams?.[ownTeamUid];
  const openingDate = isIsoDate(date) ? date : (career?.universe?.rosterCalendar?.[0]?.date ?? '2026-10-15');
  const managerName = career?.manager?.name ?? 'Dirigente';
  return {
    messages: [
      {
        id: `msg_welcome_${ownTeamUid}_${career?.universe?.seasonLabel ?? '2026'}`,
        date: openingDate,
        category: 'board',
        priority: 'normal',
        sender: `Directiva · ${ownTeam?.name ?? 'Club LIDOM'}`,
        subject: `Bienvenido al despacho de ${ownTeam?.name ?? 'tu franquicia'}`,
        body: `Estimado ${managerName}, la junta directiva confía en tu conducción para la temporada ${career?.universe?.seasonLabel ?? ''}. Mantén la química del clubhouse saludable, vigila la carga del bullpen y revisa esta bandeja para ofertas de cambio y reportes diarios del cuerpo técnico.`,
        read: false,
        resolved: true
      }
    ],
    lastTradeOfferDate: '',
    lastMorningDigestDate: ''
  };
}

function withInboxState(career, nextInbox){
  const trimmed = {
    ...nextInbox,
    messages: nextInbox.messages.slice(0, MAX_INBOX_MESSAGES)
  };
  const isOnline = Boolean(career?.universe?.onlineLeague?.enabled);
  const teamUid = career?.manager?.currentTeamUid;
  if(isOnline && teamUid){
    return {
      ...career,
      universe: {
        ...career.universe,
        inboxByTeam: {
          ...(career.universe?.inboxByTeam ?? {}),
          [teamUid]: trimmed
        }
      }
    };
  }
  return {
    ...career,
    universe: {
      ...career.universe,
      inbox: trimmed
    }
  };
}

export function appendInboxMessageToAllOnlineHumans(career, message){
  if(!career?.universe || !message) return career;
  const humanTeams = career.universe?.onlineLeague?.humanTeamUids;
  if(!career.universe?.onlineLeague?.enabled || !Array.isArray(humanTeams) || !humanTeams.length){
    return appendInboxMessage(career, message);
  }
  let next = career;
  const origMgr = career.manager;
  for(const tUid of humanTeams){
    const scoped = { ...next, manager: { ...origMgr, currentTeamUid: tUid } };
    const updated = appendInboxMessage(scoped, { ...message, id: `${message.id}_${tUid}` });
    next = { ...updated, manager: origMgr };
  }
  return next;
}

export function syncOnlineGuestTeamDailyInbox(career, teamUid, currentDate, completedGames = []){
  if(!career?.universe?.onlineLeague?.enabled || !teamUid || !isIsoDate(currentDate)) return career;
  const mgrEntry = career.universe.onlineLeague.managersByTeamUid?.[teamUid];
  const origMgr = career.manager;
  const scoped = {
    ...career,
    manager: {
      ...origMgr,
      name: mgrEntry?.displayName ?? origMgr.name,
      currentTeamUid: teamUid
    }
  };
  const inbox = readInboxState(scoped);
  const existingIds = new Set(inbox.messages.map(m => m.id));
  const added = [];
  for(const m of buildMedicalAndStaffMessages(scoped, currentDate, existingIds)){
    const tagged = { ...m, id: `${m.id}_${teamUid}` };
    if(!existingIds.has(tagged.id)){ existingIds.add(tagged.id); added.push(tagged); }
  }
  for(const g of completedGames){
    const postMsg = buildPostGameCoachReport(scoped, g, currentDate);
    if(postMsg){
      const tagged = { ...postMsg, id: `${postMsg.id}_${teamUid}` };
      if(!existingIds.has(tagged.id)){ existingIds.add(tagged.id); added.push(tagged); }
    }
  }
  const preMsg = buildPreGameCoachReport(scoped, currentDate);
  if(preMsg){
    const tagged = { ...preMsg, id: `${preMsg.id}_${teamUid}` };
    if(!existingIds.has(tagged.id)){ existingIds.add(tagged.id); added.push(tagged); }
  }
  const mondayMsg = buildMondayRosterInboxNotice(scoped, currentDate);
  if(mondayMsg){
    const tagged = { ...mondayMsg, id: `${mondayMsg.id}_${teamUid}` };
    if(!existingIds.has(tagged.id)){ existingIds.add(tagged.id); added.push(tagged); }
  }
  if(!added.length) return career;
  const saved = withInboxState(scoped, {
    ...inbox,
    messages: [...added, ...inbox.messages]
  });
  return { ...saved, manager: origMgr };
}

export function markInboxRead(career, messageId){
  if(!career?.universe || !messageId) return career;
  const inbox = readInboxState(career);
  let changed = false;
  const messages = inbox.messages.map(m => {
    if(m.id === messageId && !m.read){
      changed = true;
      return { ...m, read: true };
    }
    return m;
  });
  return changed ? withInboxState(career, { ...inbox, messages }) : career;
}

export function markAllInboxRead(career){
  if(!career?.universe) return career;
  const inbox = readInboxState(career);
  if(inbox.messages.every(m => m.read)) return career;
  return withInboxState(career, {
    ...inbox,
    messages: inbox.messages.map(m => (m.read ? m : { ...m, read: true }))
  });
}

export function appendInboxMessage(career, message){
  if(!career?.universe || !message) return career;
  const inbox = readInboxState(career);
  if(inbox.messages.some(m => m.id === message.id)) return career;
  return withInboxState(career, {
    ...inbox,
    messages: [message, ...inbox.messages]
  });
}

function isProspectPlayer(player, seasonLabel){
  const age = playerAgeInSeason(player, { universe: { seasonLabel } });
  return age !== null && age <= 24;
}

export function generateIncomingTradeOffer(career, currentDate){
  if(!career?.teams || !career?.players || !isIsoDate(currentDate)) return null;
  if(!canRunAiTrades(career)) return null;

  const inbox = readInboxState(career);
  if(inbox.lastTradeOfferDate){
    const gap = daysBetween(inbox.lastTradeOfferDate, currentDate);
    const minDays = (hashSeed(`${career.careerUid}:${inbox.lastTradeOfferDate}:cadence`) % 2 === 0) ? 3 : 4;
    if(gap < minDays) return null;
  }

  const pendingOffers = inbox.messages.filter(m => m.category === 'trade_offer' && m.tradeOffer?.status === 'pending');
  if(pendingOffers.length >= 2) return null;

  const ownUid = career.manager?.currentTeamUid;
  const ownTeam = career.teams[ownUid];
  if(!ownTeam) return null;

  const injured = activeInjuredSet(career, currentDate);
  const seasonLabel = career.universe.seasonLabel;
  const pendingPairs = new Set(
    pendingOffers.map(m => `${(m.tradeOffer.rivalOfferedUids ?? []).join('+')}:${(m.tradeOffer.userRequestedUids ?? []).join('+')}`)
  );

  const ownNeeds = computeTeamNeeds(career, ownUid);
  const ownNeedSet = new Set((ownNeeds.needs ?? []).map(n => n.group));
  const ownSurplusSet = new Set((ownNeeds.surplus ?? []).map(s => s.group));
  const untouchables = new Set(Array.isArray(ownTeam.untouchablePlayerUids) ? ownTeam.untouchablePlayerUids : []);
  const ownPool = (ownTeam.candidatePlayerUids ?? [])
    .filter(uid => !injured.has(uid) && !untouchables.has(uid) && !isImportPlayer(career.players[uid]))
    .map(uid => {
      const player = career.players[uid];
      const ovr = tradePlayerOvr(uid, career);
      if(!player || player.retired || ovr === null || ovr < 60 || ovr > 79) return null;
      const tier = classifyTradePlayerTier(career, uid, ownUid);
      if(tier.isStarOrAce) return null;
      const needGroups = playerNeedGroups(player, ovr);
      return {
        uid,
        player,
        ovr,
        isProspect: isProspectPlayer(player, seasonLabel),
        needGroups,
        inSurplus: needGroups.some(g => ownSurplusSet.has(g)) ? 1 : 0
      };
    })
    .filter(Boolean);

  if(!ownPool.length) return null;

  const seed = hashSeed(`${career.careerUid}:${seasonLabel}:${currentDate}:incoming-trade:${inbox.messages.length}`);
  const humanSet = career.universe?.onlineLeague?.enabled
    ? new Set(career.universe.onlineLeague.humanTeamUids ?? [])
    : null;
  const rivals = Object.values(career.teams).filter(t => t && t.teamUid !== ownUid && !humanSet?.has(t.teamUid));
  const candidates = [];

  const pushCandidate = (rival, rivalPicks, userPicks, rivalNeedSet, bonus = 0) => {
    const rUids = rivalPicks.map(x => x.uid);
    const uUids = userPicks.map(x => x.uid);
    if(pendingPairs.has(`${rUids.join('+')}:${uUids.join('+')}`)) return false;
    const afterRival = [...rival.candidatePlayerUids.filter(u => !rUids.includes(u)), ...uUids];
    const afterOwn = [...ownTeam.candidatePlayerUids.filter(u => !uUids.includes(u)), ...rUids];
    if(!hasSafePostTradeDepth(rival.candidatePlayerUids, afterRival, career.players)) return false;
    if(!hasSafePostTradeDepth(ownTeam.candidatePlayerUids, afterOwn, career.players)) return false;
    if(!isCoherentAiTrade(career, rival, ownTeam, rUids, uUids)) return false;
    if(!clubPayrollFits(career, rival, ownTeam, rUids, uUids)) return false;

    const rCoversOwn = rivalPicks.some(r => r.needGroups.some(g => ownNeedSet.has(g))) ? 5 : 0;
    const uCoversRival = userPicks.some(u => u.needGroups.some(g => rivalNeedSet.has(g))) ? 5 : 0;
    const surplusBonus = rivalPicks.reduce((s, r) => s + r.inSurplus * 2, 0);
    const rAvg = rivalPicks.reduce((s, r) => s + r.ovr, 0) / rivalPicks.length;
    const uAvg = userPicks.reduce((s, u) => s + u.ovr, 0) / userPicks.length;
    const score = 14 + bonus + rCoversOwn + uCoversRival + surplusBonus
      - Math.abs(rAvg - uAvg) * 1.4
      + (hashSeed(`${seed}:${rUids.join('+')}:${uUids.join('+')}`) % 5);
    candidates.push({ rival, rivalPicks, userPicks, score });
    return true;
  };

  for(const rival of rivals){
    const rivalNeeds = computeTeamNeeds(career, rival.teamUid);
    const rivalNeedSet = new Set((rivalNeeds.needs ?? []).map(n => n.group));
    const rivalSurplusSet = new Set((rivalNeeds.surplus ?? []).map(s => s.group));
    const rivalPool = (rival.candidatePlayerUids ?? [])
      .filter(uid => !injured.has(uid) && !isImportPlayer(career.players[uid]))
      .map(uid => {
        const player = career.players[uid];
        const ovr = tradePlayerOvr(uid, career);
        if(!player || player.retired || ovr === null || ovr < 62 || ovr > 79) return null;
        const tier = classifyTradePlayerTier(career, uid, rival.teamUid);
        if(tier.isStarOrAce) return null;
        const needGroups = playerNeedGroups(player, ovr);
        const inSurplus = needGroups.some(g => rivalSurplusSet.has(g)) ? 1 : 0;
        return {
          uid,
          player,
          ovr,
          isProspect: isProspectPlayer(player, seasonLabel),
          needGroups,
          inSurplus
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.inSurplus - a.inSurplus || Math.abs(a.ovr - 71) - Math.abs(b.ovr - 71) || a.uid.localeCompare(b.uid))
      .slice(0, 18);

    const rivalDepth = rivalPool.filter(r => r.ovr >= 62 && r.ovr <= 71);
    const ownDepth = ownPool.filter(u => u.ovr >= 61 && u.ovr <= 71);
    const rot = seed % Math.max(1, ownPool.length);
    const rotatedOwn = [...ownPool.slice(rot), ...ownPool.slice(0, rot)];
    const rotDepth = seed % Math.max(1, ownDepth.length);
    const rotatedOwnDepth = [...ownDepth.slice(rotDepth), ...ownDepth.slice(0, rotDepth)];

    // 1) Paquetes variados LIDOM: 2x1, 1x2, 2x2 y 3x2 (con rotación por fecha para no repetir jugadores)
    let pkgAdded = 0;
    const rRot = seed % Math.max(1, rivalPool.length);
    const rotatedRival = [...rivalPool.slice(rRot), ...rivalPool.slice(0, rRot)];
    for(const rLead of rotatedRival.filter(r => r.ovr >= 68).slice(0, 10)){
      const rComp = rivalDepth.find(x => x.uid !== rLead.uid && x.player.listedPosition !== rLead.player.listedPosition) ?? rivalDepth.find(x => x.uid !== rLead.uid);
      const rComp2 = rivalDepth.find(x => x.uid !== rLead.uid && x.uid !== rComp?.uid);

      // 2x1: Rival envía 2 piezas (rol + profundidad/prospecto) por 1 regular del usuario
      const uTarget = rotatedOwn.find(u => u.ovr >= rLead.ovr + 1 && u.ovr <= Math.min(79, rLead.ovr + 6) && u.needGroups.some(g => rivalNeedSet.has(g)))
        ?? rotatedOwn.find(u => u.ovr >= rLead.ovr && u.ovr <= Math.min(79, rLead.ovr + 5));
      if(rComp && uTarget && pushCandidate(rival, [rLead, rComp], [uTarget], rivalNeedSet, 12)){
        pkgAdded++;
      }

      // 2x2: Paquete equilibrado de 2 por 2
      const uLead = rotatedOwn.find(u => u.ovr >= 68 && u.ovr <= 78 && Math.abs(u.ovr - rLead.ovr) <= 3);
      const uComp = uLead ? rotatedOwnDepth.find(x => x.uid !== uLead.uid && x.player.listedPosition !== uLead.player.listedPosition) : null;
      if(rComp && uLead && uComp && pushCandidate(rival, [rLead, rComp], [uLead, uComp], rivalNeedSet, 12)){
        pkgAdded++;
      }

      // 1x2: Rival envía 1 pieza sólida por 2 del usuario (titular/rol + joven)
      if(uLead && uComp && rLead.ovr >= 72 && pushCandidate(rival, [rLead], [uLead, uComp], rivalNeedSet, 12)){
        pkgAdded++;
      }

      // 3x2: Paquete amplio de profundidad
      if(rComp && rComp2 && uLead && uComp && rLead.ovr <= 74 && pushCandidate(rival, [rLead, rComp, rComp2], [uLead, uComp], rivalNeedSet, 11)){
        pkgAdded++;
      }
      if(pkgAdded >= 5) break;
    }

    // 2) Respaldo 1x1 solo con menor prioridad cuando no apliquen paquetes
    for(const rPick of rivalPool.slice(0, 8)){
      const matchingOwn = ownPool.filter(uPick => {
        const diff = Math.abs(uPick.ovr - rPick.ovr);
        if(diff <= 3) return true;
        return uPick.isProspect && uPick.ovr >= rPick.ovr - 5;
      });
      for(const uPick of matchingOwn.slice(0, 3)){
        pushCandidate(rival, [rPick], [uPick], rivalNeedSet, 0);
        if(candidates.length >= 24) break;
      }
      if(candidates.length >= 24) break;
    }
  }

  if(!candidates.length) return null;
  candidates.sort((a, b) => b.score - a.score);
  const chosen = candidates[seed % Math.min(4, candidates.length)];
  const { rival, rivalPicks, userPicks } = chosen;
  const rLead = rivalPicks[0];
  const uLead = userPicks[0];
  const rNames = rivalPicks.map(x => `${x.player.name} (${x.player.listedPosition}, OVR ${x.ovr})`).join(' + ');
  const uNames = userPicks.map(x => `${x.player.name} (${x.player.listedPosition}, OVR ${x.ovr})`).join(' + ');
  const rShort = rivalPicks.map(x => x.player.name).join(' + ');
  const uShort = userPicks.map(x => x.player.name).join(' + ');
  const prospectNote = userPicks.some(u => u.isProspect) && rivalPicks.length !== userPicks.length
    ? ` (paquete estilo LIDOM)`
    : '';

  return {
    id: `msg_trade_${currentDate}_${rival.teamUid}_${rivalPicks.map(x => x.uid).join('_')}`,
    date: currentDate,
    category: 'trade_offer',
    priority: 'urgent',
    sender: `Gerencia · ${rival.name}`,
    subject: `Oferta oficial de cambio (${rivalPicks.length}x${userPicks.length}): ${rShort} por ${uShort}`,
    body: `${rival.name} se ha comunicado formalmente con tu oficina para proponer un traspaso: te ofrecen ${rNames} a cambio de ${uNames}${prospectNote}. Puedes aceptar de inmediato, rechazar o contraofertar en el Mercado.`,
    read: false,
    resolved: false,
    tradeOffer: {
      rivalTeamUid: rival.teamUid,
      rivalName: rival.name,
      rivalOfferedUids: rivalPicks.map(x => x.uid),
      userRequestedUids: userPicks.map(x => x.uid),
      rivalOvr: rLead.ovr,
      userOvr: uLead.ovr,
      isProspect: userPicks.some(x => x.isProspect),
      status: 'pending'
    }
  };
}

export function respondToTradeOffer(career, messageId, decision){
  if(!career?.universe) throw Error('Abre una carrera activa para responder a la oferta.');
  if(!['accept', 'reject', 'counter'].includes(decision)) throw Error('Decisión de cambio inválida.');
  const inbox = readInboxState(career);
  const msg = inbox.messages.find(m => m.id === messageId);
  if(!msg || msg.category !== 'trade_offer' || !msg.tradeOffer){
    throw Error('No se encontró la oferta de cambio seleccionada.');
  }
  if(msg.tradeOffer.status !== 'pending'){
    throw Error('Esta oferta de cambio ya fue atendida.');
  }

  const ownUid = career.manager.currentTeamUid;
  const offer = msg.tradeOffer;
  let next = career;

  if(decision === 'accept'){
    if(!canRunAiTrades(career)){
      throw Error('La ventana de cambios ya cerró para esta temporada.');
    }
    if(tradeContainsImport(career, { offeredUids: offer.rivalOfferedUids, requestedUids: offer.userRequestedUids })){
      throw Error(IMPORT_TRADE_FORBIDDEN_MESSAGE);
    }
    next = executeClubTrade(career, offer.rivalTeamUid, ownUid, {
      offeredUids: offer.rivalOfferedUids,
      requestedUids: offer.userRequestedUids
    });
  }else if(decision === 'counter'){
    if(!canRunAiTrades(career)){
      throw Error('La ventana de cambios ya cerró para esta temporada.');
    }
    if(tradeContainsImport(career, { offeredUids: offer.userRequestedUids, requestedUids: offer.rivalOfferedUids })){
      throw Error(IMPORT_TRADE_FORBIDDEN_MESSAGE);
    }
    next = editTradeDraft(career, {
      offeredUids: offer.userRequestedUids,
      requestedUids: offer.rivalOfferedUids
    });
  }

  const nextStatus = decision === 'accept' ? 'accepted' : decision === 'reject' ? 'rejected' : 'countered';
  const nextInbox = readInboxState(next);
  const updatedMessages = nextInbox.messages.map(m => (
    m.id === messageId
      ? {
          ...m,
          read: true,
          resolved: decision !== 'counter',
          tradeOffer: { ...m.tradeOffer, status: nextStatus }
        }
      : m
  ));

  return {
    career: withInboxState(next, { ...nextInbox, messages: updatedMessages }),
    decision,
    targetUid: offer.rivalOfferedUids[0]
  };
}

const MEETING_OPTIONS = Object.freeze({
  promise: {
    delta: 14,
    label: 'Prometer más tiempo de juego en la rotación/alineación',
    reply: 'El jugador agradece la franqueza y sale motivado a aprovechar sus próximos turnos.'
  },
  explain: {
    delta: 6,
    label: 'Explicar su rol táctico dentro del plan del equipo',
    reply: 'Acepta el rol colectivo, aunque seguirá atento a sus oportunidades en el terreno.'
  },
  strict: {
    delta: -6,
    label: 'Exigir disciplina y paciencia en el dugout',
    reply: 'La reunión cerró con frialdad; el pelotero continúa inconforme con su situación.'
  }
});

export function respondToPlayerMeeting(career, messageId, optionId){
  if(!career?.universe) throw Error('Abre una carrera activa.');
  const opt = MEETING_OPTIONS[optionId];
  if(!opt) throw Error('Opción de respuesta inválida.');
  const inbox = readInboxState(career);
  const msg = inbox.messages.find(m => m.id === messageId);
  if(!msg || msg.category !== 'player' || !msg.playerMeeting){
    throw Error('No se encontró el mensaje del jugador.');
  }
  if(msg.playerMeeting.status !== 'pending'){
    throw Error('Esta reunión ya fue atendida.');
  }

  let next = adjustPlayerMorale(career, msg.playerMeeting.playerUid, opt.delta);
  const updatedMessages = inbox.messages.map(m => (
    m.id === messageId
      ? {
          ...m,
          read: true,
          resolved: true,
          playerMeeting: {
            ...m.playerMeeting,
            status: 'resolved',
            chosenOptionId: optionId,
            outcomeText: opt.reply,
            delta: opt.delta
          }
        }
      : m
  ));
  next = withInboxState(next, { ...inbox, messages: updatedMessages });
  const player = next.players[msg.playerMeeting.playerUid];
  return {
    career: next,
    delta: opt.delta,
    morale: playerMoraleValue(player),
    reply: opt.reply
  };
}

function buildMedicalAndStaffMessages(career, currentDate, existingIds){
  const ownUid = career.manager?.currentTeamUid;
  const ownTeam = career.teams?.[ownUid];
  if(!ownTeam || !isIsoDate(currentDate)) return [];
  const messages = [];

  for(const period of ownTeam.injuryPeriods ?? []){
    const player = career.players[period.playerUid];
    if(!player) continue;
    if(period.startDate === currentDate){
      const id = `msg_med_in_${currentDate}_${period.playerUid}`;
      if(!existingIds.has(id)){
        messages.push({
          id,
          date: currentDate,
          category: 'medical',
          priority: 'urgent',
          sender: 'Cuerpo Médico · LIDOM',
          subject: `Parte médico: ${player.name} pasa a lista de lesionados`,
          body: `${player.name} (${player.listedPosition}) presenta molestias físicas y queda inhabilitado desde hoy hasta el ${period.returnDate}. Ajusta tu roster diario y alineación antes del próximo juego.`,
          read: false,
          resolved: true,
          playerUid: period.playerUid
        });
      }
    }
    if(period.returnDate === currentDate){
      const id = `msg_med_out_${currentDate}_${period.playerUid}`;
      if(!existingIds.has(id)){
        messages.push({
          id,
          date: currentDate,
          category: 'medical',
          priority: 'normal',
          sender: 'Cuerpo Médico · LIDOM',
          subject: `Alta médica: ${player.name} listo para regresar`,
          body: `${player.name} completó su rehabilitación y recibió el alta médica para volver al roster activo desde hoy.`,
          read: false,
          resolved: true,
          playerUid: period.playerUid
        });
      }
    }
  }

  // Reporte de lanzadores fatigados en días de partido
  const scheduledToday = (career.universe?.rosterCalendar ?? []).some(
    day => day.date === currentDate && day.games.some(g => g.homeTeamUid === ownUid || g.awayTeamUid === ownUid)
  );
  if(scheduledToday){
    const staffId = `msg_staff_fatigue_${currentDate}`;
    if(!existingIds.has(staffId)){
      const workload = careerPitchingWorkload(career, ownTeam, currentDate);
      const tired = [];
      for(const uid of ownTeam.candidatePlayerUids ?? []){
        const p = career.players[uid];
        if(!p || p.retired || p.listedPosition !== 'P') continue;
        const stamina = careerPitchingStamina(career, p, currentDate);
        const fatigue = pitchingFatigue(workload, currentDate, uid, stamina);
        if(fatigue.arrival >= HIGH_FATIGUE){
          tired.push({ name: p.name, arrival: fatigue.arrival });
        }
      }
      if(tired.length){
        tired.sort((a, b) => b.arrival - a.arrival);
        const list = tired.slice(0, 5).map(t => `${t.name} (${t.arrival} pts)`).join(', ');
        messages.push({
          id: staffId,
          date: currentDate,
          category: 'staff',
          priority: 'normal',
          sender: 'Coach de Pitcheo',
          subject: `Alerta de fatiga en el bullpen antes del juego`,
          body: `Previo al compromiso de hoy, los siguientes brazos llegan con carga alta acumulada: ${list}. Recomendamos protegerlos o darles descanso en el roster diario.`,
          read: false,
          resolved: true
        });
      }
    }
  }

  return messages;
}

export function processDailyClubEvents(career, currentDate, { completedGames = [] } = {}){
  if(!career?.universe || !isIsoDate(currentDate)) return { career, addedCount: 0 };

  let next = career;
  let discontentUids = [];
  if(completedGames.length){
    const moraleResult = applyPostGameMorale(next, completedGames, currentDate);
    next = moraleResult.career;
    discontentUids = moraleResult.discontentUids;
  }

  const parallelStep = simulateParallelLeagueDay(next, currentDate);
  next = parallelStep.career;

  const inbox = readInboxState(next);
  const existingIds = new Set(inbox.messages.map(m => m.id));
  const newMessages = [];
  for(const msg of parallelStep.inboxMessages ?? []){
    if(!existingIds.has(msg.id)){
      existingIds.add(msg.id);
      newMessages.push(msg);
    }
  }
  let lastTradeOfferDate = inbox.lastTradeOfferDate;
  let lastMorningDigestDate = inbox.lastMorningDigestDate;

function buildPlayingTimeComplaintMessage(player, mVal, currentDate, msgId, contract){
  const roleId = playerContractRole(player, contract);
  const roleLabel = roleMetadata(roleId).label;
  let subject;
  let body;
  if(player.listedPosition === 'P'){
    if(roleId === 'cerrador_estelar'){
      subject = `${player.name} (Cerrador) reclama oportunidades de rescate`;
      body = `Dirigente, firmé con rol de ${roleLabel} para cerrar los juegos en el 9no inning, pero llevo varios partidos sin ver acción ni oportunidades de salvamento. Mi moral está en ${mVal}/100 (${moraleTier(mVal).label}) y necesito la bola al cierre.`;
    }else if(roleId === 'ace' || roleId === 'rotacion_habitual'){
      subject = `${player.name} (${roleLabel}) solicita claridad en la rotación`;
      body = `Dirigente, mi rol es ${roleLabel} y necesito ritmo de aperturas para mantener mi brazo afinado. Mi moral bajó a ${mVal}/100 (${moraleTier(mVal).label}) por falta de salidas.`;
    }else{
      subject = `${player.name} (${roleLabel}) pide más entradas desde el bullpen`;
      body = `Dirigente, estoy listo en el bullpen como ${roleLabel}, pero llevo días sin lanzar entradas importantes. Mi moral está en ${mVal}/100 (${moraleTier(mVal).label}) y quiero aportar desde el montículo.`;
    }
  }else{
    subject = `${player.name} (${roleLabel}) solicita más turnos en el lineup`;
    body = `Dirigente, necesito hablar sobre mi rol de ${roleLabel} en el equipo. Mi moral está en ${mVal}/100 (${moraleTier(mVal).label}) y siento que puedo aportar mucho más si recibo más turnos al bate y continuidad en el terreno.`;
  }
  return {
    id: msgId,
    date: currentDate,
    category: 'player',
    priority: 'urgent',
    sender: `${player.name} · Clubhouse`,
    subject,
    body,
    read: false,
    resolved: false,
    playerUid: player.playerUid,
    playerMeeting: {
      playerUid: player.playerUid,
      status: 'pending'
    }
  };
}

  // 1. Mensajes de jugadores descontentos (moral <= 25)
  const tracker = next.universe?.moraleTracker ?? { benchStreaks: {}, alertCooldownByUid: {} };
  const cooldowns = { ...(tracker.alertCooldownByUid ?? {}) };
  const ownTeam = next.teams?.[next.manager?.currentTeamUid];
  for(const uid of discontentUids){
    const lastAlert = cooldowns[uid];
    if(lastAlert && daysBetween(lastAlert, currentDate) < 5) continue;
    const player = next.players[uid];
    if(!player) continue;
    const msgId = `msg_player_morale_${currentDate}_${uid}`;
    if(existingIds.has(msgId)) continue;
    cooldowns[uid] = currentDate;
    const mVal = playerMoraleValue(player);
    const contract = ownTeam?.rosterContracts?.[uid]?.at(-1);
    newMessages.push(buildPlayingTimeComplaintMessage(player, mVal, currentDate, msgId, contract));
  }
  if(discontentUids.length){
    next = {
      ...next,
      universe: {
        ...next.universe,
        moraleTracker: { ...tracker, alertCooldownByUid: cooldowns }
      }
    };
  }

  // 2. Oferta de cambio entrante de rival IA (máximo 1 cada 3-4 días con ventana abierta)
  const tradeMsg = generateIncomingTradeOffer(next, currentDate);
  if(tradeMsg && !existingIds.has(tradeMsg.id)){
    newMessages.push(tradeMsg);
    lastTradeOfferDate = currentDate;
  }

  // 2b. Resolución diferida de negociaciones de cambio estilo FM (1-3 días)
  const negRes = resolveDueTradeNegotiations(next, currentDate);
  next = negRes.career;
  for(const nMsg of negRes.inboxMessages){
    if(!existingIds.has(nMsg.id)) newMessages.push(nMsg);
  }

  // 3. Motor médico automático y reportes médicos/staff
  const medRun = runDailyAutomaticMedicalEngine(next, completedGames, currentDate);
  next = medRun.career;
  for(const medMsg of medRun.inboxMessages){
    if(!existingIds.has(medMsg.id)) newMessages.push(medMsg);
  }
  newMessages.push(...buildMedicalAndStaffMessages(next, currentDate, existingIds));

  // 4. Resumen matutino de rumores (cada 3 días o si no ha salido)
  if(!lastMorningDigestDate || daysBetween(lastMorningDigestDate, currentDate) >= 3){
    const rumors = canRunAiTrades(next) ? findPlayerTeamRumorTargets(next, { limit: 2 }) : [];
    const digestId = `msg_rumors_${currentDate}`;
    if(rumors.length && !existingIds.has(digestId)){
      const lines = rumors.map(r => `• ${r.targetPlayer.name} (${r.rivalName}, OVR ${r.targetOvr}) suena en la órbita de tu gerencia.`).join('\n');
      newMessages.push({
        id: digestId,
        date: currentDate,
        category: 'rumors',
        priority: 'normal',
        sender: 'Mesa de Rumores · Prensa LIDOM',
        subject: 'Resumen matutino de rumores y sondeos',
        body: `Movimiento matutino en los despachos invernales:\n${lines}`,
        read: false,
        resolved: true
      });
      lastMorningDigestDate = currentDate;
    }
  }

  // 5. Mensaje de la directiva por racha notable (4+ victorias o 4+ derrotas)
  const ownUid = next.manager?.currentTeamUid;
  const streak = teamRecentStreak(next, ownUid);
  if(streak.count >= 4){
    const boardId = `msg_board_streak_${streak.type}_${streak.count}_${next.universe.seasonLabel}`;
    if(!existingIds.has(boardId)){
      const ownName = next.teams[ownUid]?.name ?? 'el club';
      newMessages.push({
        id: boardId,
        date: currentDate,
        category: 'board',
        priority: streak.type === 'L' ? 'urgent' : 'normal',
        sender: `Directiva · ${ownName}`,
        subject: streak.type === 'W'
          ? `Respaldo de la directiva tras racha de ${streak.count} victorias`
          : `Preocupación de la directiva tras ${streak.count} derrotas al hilo`,
        body: streak.type === 'W'
          ? `Excelente momento del club. La racha de ${streak.count} triunfos consecutivos ha elevado la química del clubhouse y el entusiasmo de la fanaticada.`
          : `La junta directiva sigue de cerca la racha de ${streak.count} derrotas seguidas. Revisa el estado anímico del vestuario y evalúa ajustes en el Mercado o alineación.`,
        read: false,
        resolved: true
      });
    }
  }

  // 6. Premios semanales (cada lunes día libre) y premios mensuales al cierre de mes
  const weeklyEval = evaluateWeeklyAwards(next, currentDate);
  next = weeklyEval.career;
  if(weeklyEval.inboxMessage && !existingIds.has(weeklyEval.inboxMessage.id)){
    newMessages.push(weeklyEval.inboxMessage);
  }
  const monthlyEval = evaluateMonthlyAwards(next, currentDate);
  next = monthlyEval.career;
  for(const mMsg of monthlyEval.inboxMessages){
    if(!existingIds.has(mMsg.id)) newMessages.push(mMsg);
  }

  // 6b. Evaluación de bonos por metas estadísticas contractuales
  if(completedGames.length){
    next = evaluateStatIncentiveBonuses(next, currentDate).career;
  }

  // 7. Confianza de la directiva y alertas críticas
  const boardEval = updateBoardConfidence(next, currentDate);
  next = boardEval.career;
  if(boardEval.alertMessage && !existingIds.has(boardEval.alertMessage.id)){
    newMessages.push(boardEval.alertMessage);
  }

  // 8. Informes Post-Partido y Pre-Partido del Coach de Banca
  for(const game of completedGames){
    const postMsg = buildPostGameCoachReport(next, game, currentDate);
    if(postMsg && !existingIds.has(postMsg.id)) newMessages.push(postMsg);
  }
  const preMsg = buildPreGameCoachReport(next, currentDate);
  if(preMsg && !existingIds.has(preMsg.id)) newMessages.push(preMsg);

  // 9. Aviso obligatorio de entrega de Roster Semanal los lunes
  const mondayMsg = buildMondayRosterInboxNotice(next, currentDate);
  if(mondayMsg && !existingIds.has(mondayMsg.id)) newMessages.push(mondayMsg);

  // 10. Delegación semanal automática de entrenamientos (lunes)
  const autoTrain = runWeeklyAutoTrainingDelegation(next, currentDate);
  if(autoTrain.applied){
    next = autoTrain.career;
    if(autoTrain.inboxMessage && !existingIds.has(autoTrain.inboxMessage.id)){
      newMessages.push(autoTrain.inboxMessage);
    }
  }

  // 11. Ingresos por taquilla local y reacciones de la jornada en LIDOM en X
  if(completedGames.length){
    next = creditHomeTicketRevenue(next, completedGames);
    next = generateSocialPostsForEvent(next, { type: 'jornada', date: currentDate, games: completedGames });
  }

  // 12. Contrataciones periódicas de importados por clubes IA
  if(canRunAiTrades(next)){
    const aiImp = runAiImportSignings(next, currentDate);
    if(aiImp.signed.length) next = aiImp.career;
  }

  if(!newMessages.length){
    return { career: next, addedCount: 0 };
  }

  const latestInbox = readInboxState(next);
  const combined = [...newMessages, ...latestInbox.messages];
  return {
    career: withInboxState(next, {
      messages: combined,
      lastTradeOfferDate,
      lastMorningDigestDate
    }),
    addedCount: newMessages.length
  };
}
