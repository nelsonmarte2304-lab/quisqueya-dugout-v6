import {RULES} from '../core/rules.js';
import {completeCareerRosters} from './automatic-rosters.js';
import {pruneBattingLineups} from './batting-lineups.js';
import {careerPitcherRole} from './career-pitcher-roles.js';
import {findNextDepthChartReplacement} from './depth-chart.js';
import {injuryForDay} from './injuries.js';
import {playerMedicalStatus} from './medical-engine.js';
import {getStartingRotation} from './pitching-manager.js';
import {careerPitchingStamina,careerPitchingWorkload,pitchingFatigue} from './pitching-workload.js';
import {teamForRosterDate,usesReentryRoster} from './reentry-membership.js';
import {rosterPlanningCalendar,roundsForTeam} from './roster-planning.js';
import {rosterConditionReference,rosterReferenceCounts} from './rosters.js';

export const DAILY_ROSTER_PRESET_SLOTS = Object.freeze([
  Object.freeze({ id: 'vs_rhp', label: 'Preset 1: Base / vs. Derechos' }),
  Object.freeze({ id: 'vs_lhp', label: 'Preset 2: vs. Zurdos' }),
  Object.freeze({ id: 'custom', label: 'Preset 3: Personalizado' })
]);

function rosterWeekKey(round){
  if(!round) return '';
  if(String(round.gameId ?? '').startsWith('round-robin-') || round.games?.some(g => String(g.gameId ?? '').startsWith('round-robin-'))){
    return `round-robin:${round.week}`;
  }
  if(String(round.gameId ?? '').startsWith('serie-final-') || round.games?.some(g => String(g.gameId ?? '').startsWith('serie-final-'))){
    return `serie-final:${round.week}`;
  }
  return round.week;
}

function isPlayerHealthyForDay(career, team, uid, date){
  const player = career.players?.[uid];
  if(!player || player.retired) return false;
  if(!date) return true;
  if(injuryForDay(team, uid, date, career)) return false;
  if(playerMedicalStatus(team, uid, date, career).status === 'out') return false;
  return true;
}

function resolveScheduledStarterUid(career, team, teamUid, date, weeklySet, clubForDate){
  const explicit = team.rosterPlan?.startingPitchers?.[date];
  if(explicit && weeklySet.has(explicit) && isPlayerHealthyForDay(career, clubForDate, explicit, date)){
    return explicit;
  }
  const rotUids = Array.isArray(team.startingRotationUids) && team.startingRotationUids.length
    ? team.startingRotationUids
    : getStartingRotation(career, teamUid, date).rotationUids;
  for(const uid of rotUids){
    if(weeklySet.has(uid) && isPlayerHealthyForDay(career, clubForDate, uid, date)){
      return uid;
    }
  }
  return null;
}

function findPitcherToDeactivate(career, clubForDate, dailyList, targetDate, scheduledSpUid, prevStarterUid, requireImport){
  const players = career.players ?? {};
  const isImport = uid => rosterConditionReference(players[uid]).condition === 'Importado';
  const pitchers = dailyList.filter(uid => uid !== scheduledSpUid && players[uid]?.listedPosition === 'P');
  if(!pitchers.length) return null;

  if(prevStarterUid && pitchers.includes(prevStarterUid) && (!requireImport || isImport(prevStarterUid))){
    return prevStarterUid;
  }

  const workload = targetDate ? careerPitchingWorkload(career, clubForDate, targetDate) : {};
  const scored = pitchers
    .filter(uid => !requireImport || isImport(uid))
    .map(uid => {
      const player = players[uid];
      const isSp = careerPitcherRole(uid) === 'SP';
      const arrival = targetDate
        ? pitchingFatigue(workload, targetDate, uid, day => careerPitchingStamina(career, player, day)).arrival
        : 0;
      return { uid, isSp, arrival };
    })
    .sort((a, b) => Number(b.isSp) - Number(a.isSp) || b.arrival - a.arrival || a.uid.localeCompare(b.uid));

  return scored[0]?.uid ?? null;
}

function activateScheduledStarterSurgically(career, team, clubForDate, dailyList, targetDate, scheduledSpUid, prevStarterUid, reviewByUid){
  if(!scheduledSpUid) return { list: dailyList, starterActivated: false, starterDeactivated: null };
  const players = career.players ?? {};
  const next = [...dailyList];
  let starterDeactivated = null;

  if(next.includes(scheduledSpUid)){
    return { list: next, starterActivated: false, starterDeactivated: null };
  }

  const spIsImport = rosterConditionReference(players[scheduledSpUid], reviewByUid?.get(scheduledSpUid)).condition === 'Importado';

  // Desactivar primero al abridor del día anterior (sin tocar bateadores)
  if(prevStarterUid && prevStarterUid !== scheduledSpUid && next.includes(prevStarterUid)){
    const idx = next.indexOf(prevStarterUid);
    next.splice(idx, 1);
    starterDeactivated = prevStarterUid;
  }

  // Si aún falta cupo de roster diario o de importados, liberar espacio con otro lanzador
  let currentImports = rosterReferenceCounts(next, players, reviewByUid).imports;
  const needsImportSlot = spIsImport && currentImports >= RULES.dailyImportsMax;
  const needsRosterSlot = next.length >= RULES.dailyRosterMax;
  if(needsRosterSlot || needsImportSlot){
    const dropUid = findPitcherToDeactivate(career, clubForDate, next, targetDate, scheduledSpUid, prevStarterUid, needsImportSlot);
    if(dropUid){
      const idx = next.indexOf(dropUid);
      next.splice(idx, 1);
      if(!starterDeactivated) starterDeactivated = dropUid;
    }
  }

  const afterImports = rosterReferenceCounts(next, players, reviewByUid).imports;
  if(next.length < RULES.dailyRosterMax && (!spIsImport || afterImports < RULES.dailyImportsMax)){
    next.push(scheduledSpUid);
    return { list: next, starterActivated: true, starterDeactivated };
  }
  return { list: next, starterActivated: false, starterDeactivated };
}

function resolvePreviousDailySource(team, targetDate){
  const dailyMap = team.rosterPlan?.daily ?? {};
  const prevDates = Object.keys(dailyMap)
    .filter(d => d < targetDate && Array.isArray(dailyMap[d]) && dailyMap[d].length > 0)
    .sort();
  if(prevDates.length){
    const prevDate = prevDates[prevDates.length - 1];
    return { prevDate, prevDaily: dailyMap[prevDate] };
  }
  if(Array.isArray(team.dailyRosterUids) && team.dailyRosterUids.length){
    return { prevDate: null, prevDaily: team.dailyRosterUids };
  }
  return { prevDate: null, prevDaily: null };
}

function ensureWeeklyForRound(career, team, clubForDate, round, prevDaily, reviewByUid){
  const weekKey = rosterWeekKey(round);
  const existingWeekly = team.rosterPlan?.weekly?.[weekKey];
  if(Array.isArray(existingWeekly) && existingWeekly.length >= 10){
    return { weekKey, weeklyUids: existingWeekly };
  }
  const candSet = new Set(clubForDate.candidatePlayerUids ?? []);
  const weeklyMap = team.rosterPlan?.weekly ?? {};
  const prevWeekKeys = Object.keys(weeklyMap).filter(k => k < weekKey && Array.isArray(weeklyMap[k]) && weeklyMap[k].length > 0).sort();
  const baseWeekly = prevWeekKeys.length
    ? weeklyMap[prevWeekKeys[prevWeekKeys.length - 1]]
    : (Array.isArray(team.weeklyRosterUids) ? team.weeklyRosterUids : []);

  const merged = [];
  const seen = new Set();
  for(const uid of [...(prevDaily ?? []), ...baseWeekly]){
    if(candSet.has(uid) && !seen.has(uid)){
      seen.add(uid);
      merged.push(uid);
    }
  }
  if(merged.length >= 10){
    return { weekKey, weeklyUids: merged.slice(0, RULES.weeklyRosterMax) };
  }
  // Si aún no hay un semanal previo suficiente, completamos semanal respetando el límite
  const filled = completeCareerRosters(career, { date: round.date, reviewByUid }).career;
  const filledWeekly = filled.teams[team.teamUid]?.rosterPlan?.weekly?.[weekKey] ?? merged;
  return { weekKey, weeklyUids: filledWeekly };
}

export function inheritDailyRosterForDate(career, targetDate, {
  teamUid = career?.manager?.currentTeamUid,
  reviewByUid = new Map(),
  forceRebuild = false
} = {}){
  if(!career?.universe || !teamUid || !targetDate){
    return { career, inherited: false, alerts: [], activeCount: 0, starterUid: null };
  }
  const team = career.teams?.[teamUid];
  if(!team) return { career, inherited: false, alerts: [], activeCount: 0, starterUid: null };

  const calendar = rosterPlanningCalendar(career);
  const round = roundsForTeam(calendar, teamUid).find(r => r.date === targetDate);
  if(!round){
    return { career, inherited: false, alerts: [], activeCount: 0, starterUid: null };
  }

  const existingDaily = team.rosterPlan?.daily?.[targetDate];
  if(!forceRebuild && Array.isArray(existingDaily) && existingDaily.length > 0){
    return {
      career,
      inherited: false,
      alreadySet: true,
      alerts: [],
      activeCount: existingDaily.length,
      starterUid: team.rosterPlan?.startingPitchers?.[targetDate] ?? null
    };
  }

  const { prevDate, prevDaily } = resolvePreviousDailySource(team, targetDate);
  if(forceRebuild || !prevDaily || !prevDaily.length){
    const scoped = { ...career, manager: { ...career.manager, currentTeamUid: teamUid } };
    const completed = completeCareerRosters(scoped, { date: targetDate, reviewByUid }).career;
    const restored = {
      ...completed,
      manager: career.manager
    };
    const dailyCount = restored.teams[teamUid]?.rosterPlan?.daily?.[targetDate]?.length ?? 0;
    return {
      career: restored,
      inherited: false,
      rebuilt: true,
      alerts: [],
      activeCount: dailyCount,
      starterUid: restored.teams[teamUid]?.rosterPlan?.startingPitchers?.[targetDate] ?? null
    };
  }

  const clubForDate = teamForRosterDate(career, team, round);
  const candSet = new Set(clubForDate.candidatePlayerUids ?? []);
  const dailyOnly = usesReentryRoster(round);
  const parallelSet = new Set(Array.isArray(team.parallelRosterUids) ? team.parallelRosterUids : []);
  const { weekKey, weeklyUids } = dailyOnly
    ? { weekKey: rosterWeekKey(round), weeklyUids: (clubForDate.candidatePlayerUids ?? []).filter(uid => !parallelSet.has(uid)) }
    : ensureWeeklyForRound(career, team, clubForDate, round, prevDaily, reviewByUid);
  const weeklySet = new Set(weeklyUids);

  const alerts = [];
  const inheritedList = [];
  const injuredRemoved = [];
  for(const uid of prevDaily){
    if(!candSet.has(uid) || !weeklySet.has(uid)) continue;
    if(!isPlayerHealthyForDay(career, clubForDate, uid, targetDate)){
      const pName = career.players?.[uid]?.name ?? uid;
      alerts.push(`${pName} pasó a Lista de Lesionados y liberó su plaza en el Roster Diario.`);
      injuredRemoved.push(uid);
      continue;
    }
    inheritedList.push(uid);
  }

  for(const injUid of injuredRemoved){
    if(inheritedList.length >= RULES.dailyRosterMax) break;
    const rep = findNextDepthChartReplacement(career, clubForDate, injUid, targetDate, {
      excludeUids: new Set(inheritedList),
      weeklySet,
      dailyList: inheritedList,
      reviewByUid
    });
    if(rep){
      inheritedList.push(rep.playerUid);
      alerts.push(`Reemplazo automático (Depth Chart · ${rep.position}): ${rep.name} activado en el Roster Diario.`);
    }
  }

  const prevStarterUid = prevDate ? (team.rosterPlan?.startingPitchers?.[prevDate] ?? null) : null;
  const scheduledSpUid = resolveScheduledStarterUid(career, team, teamUid, targetDate, weeklySet, clubForDate);
  const spStep = activateScheduledStarterSurgically(
    career,
    team,
    clubForDate,
    inheritedList,
    targetDate,
    scheduledSpUid,
    prevStarterUid,
    reviewByUid
  );

  const nextDaily = spStep.list.slice(0, RULES.dailyRosterMax);
  const nextStartingPitchers = { ...(team.rosterPlan?.startingPitchers ?? {}) };
  if(scheduledSpUid && nextDaily.includes(scheduledSpUid) && !nextStartingPitchers[targetDate]){
    nextStartingPitchers[targetDate] = scheduledSpUid;
  }

  const nextTeam = {
    ...team,
    rosterPlan: {
      ...(team.rosterPlan ?? {}),
      weekly: dailyOnly
        ? { ...(team.rosterPlan?.weekly ?? {}) }
        : {
            ...(team.rosterPlan?.weekly ?? {}),
            [weekKey]: weeklyUids
          },
      daily: {
        ...(team.rosterPlan?.daily ?? {}),
        [targetDate]: nextDaily
      },
      startingPitchers: nextStartingPitchers
    }
  };

  return {
    career: {
      ...career,
      teams: {
        ...career.teams,
        [teamUid]: nextTeam
      }
    },
    inherited: true,
    alerts,
    activeCount: nextDaily.length,
    starterUid: nextStartingPitchers[targetDate] ?? scheduledSpUid ?? null,
    starterActivated: spStep.starterActivated,
    starterDeactivated: spStep.starterDeactivated
  };
}

export function listDailyRosterPresets(team){
  const saved = team?.rosterPlan?.dailyPresets ?? {};
  return DAILY_ROSTER_PRESET_SLOTS.map(slot => {
    const entry = saved[slot.id];
    const playerUids = Array.isArray(entry?.playerUids) ? entry.playerUids : [];
    return {
      id: slot.id,
      label: entry?.label || slot.label,
      playerUids,
      count: playerUids.length,
      updatedAt: entry?.updatedAt ?? null
    };
  });
}

export function saveDailyRosterPreset(career, presetId, date = '', { label = '' } = {}){
  const slot = DAILY_ROSTER_PRESET_SLOTS.find(s => s.id === presetId);
  if(!slot) throw Error('Preset de Roster Diario no válido.');
  const teamUid = career?.manager?.currentTeamUid;
  const team = career?.teams?.[teamUid];
  if(!team) throw Error('Franquicia activa no encontrada.');

  const activeDaily = date
    ? (team.rosterPlan?.daily?.[date] ?? [])
    : (team.dailyRosterUids ?? []);
  if(!activeDaily.length){
    throw Error('Activa al menos un jugador en el Roster Diario antes de guardarlo en un preset.');
  }

  const prevPresets = team.rosterPlan?.dailyPresets ?? {};
  const nextPreset = {
    id: slot.id,
    label: label || slot.label,
    playerUids: [...new Set(activeDaily)],
    updatedAt: date || new Date().toISOString().slice(0, 10)
  };

  return {
    ...career,
    teams: {
      ...career.teams,
      [teamUid]: {
        ...team,
        rosterPlan: {
          ...(team.rosterPlan ?? { weekly: {}, daily: {} }),
          weekly: { ...(team.rosterPlan?.weekly ?? {}) },
          daily: { ...(team.rosterPlan?.daily ?? {}) },
          dailyPresets: {
            ...prevPresets,
            [slot.id]: nextPreset
          }
        }
      }
    }
  };
}

export function applyDailyRosterPreset(career, presetId, date = '', { reviewByUid = new Map() } = {}){
  const slot = DAILY_ROSTER_PRESET_SLOTS.find(s => s.id === presetId);
  if(!slot) throw Error('Preset de Roster Diario no válido.');
  const teamUid = career?.manager?.currentTeamUid;
  const team = career?.teams?.[teamUid];
  if(!team) throw Error('Franquicia activa no encontrada.');

  const preset = team.rosterPlan?.dailyPresets?.[slot.id];
  if(!preset || !Array.isArray(preset.playerUids) || !preset.playerUids.length){
    throw Error(`El ${slot.label} aún está vacío. Guarda primero una configuración.`);
  }

  if(!date){
    const weeklySet = new Set(team.weeklyRosterUids ?? []);
    const candSet = new Set(team.candidatePlayerUids ?? []);
    const players = career.players ?? {};
    const valid = [];
    let importCount = 0;
    for(const uid of preset.playerUids){
      if(valid.length >= RULES.dailyRosterMax) break;
      if(!weeklySet.has(uid) || !candSet.has(uid)) continue;
      const isImp = rosterConditionReference(players[uid], reviewByUid?.get(uid)).condition === 'Importado';
      if(isImp && importCount >= RULES.dailyImportsMax) continue;
      valid.push(uid);
      if(isImp) importCount++;
    }
    return {
      career: {
        ...career,
        teams: {
          ...career.teams,
          [teamUid]: { ...team, dailyRosterUids: valid }
        }
      },
      activeCount: valid.length,
      skippedCount: preset.playerUids.length - valid.length,
      starterAdjusted: false
    };
  }

  const calendar = rosterPlanningCalendar(career);
  const round = roundsForTeam(calendar, teamUid).find(r => r.date === date);
  if(!round) throw Error('Selecciona una jornada válida para aplicar el preset.');

  const clubForDate = teamForRosterDate(career, team, round);
  const dailyOnly = usesReentryRoster(round);
  const weekKey = rosterWeekKey(round);
  const parallelSet = new Set(Array.isArray(team.parallelRosterUids) ? team.parallelRosterUids : []);
  const weeklyUids = dailyOnly
    ? (clubForDate.candidatePlayerUids ?? []).filter(uid => !parallelSet.has(uid))
    : (team.rosterPlan?.weekly?.[weekKey] ?? []);
  if(!dailyOnly && !weeklyUids.length){
    throw Error('Configura el Roster Semanal de esa semana antes de aplicar un preset.');
  }
  const weeklySet = new Set(weeklyUids);
  const candSet = new Set(clubForDate.candidatePlayerUids ?? []);
  const players = career.players ?? {};

  const nextDaily = [];
  let importCount = 0;
  let skippedCount = 0;
  for(const uid of preset.playerUids){
    if(nextDaily.length >= RULES.dailyRosterMax){ skippedCount++; continue; }
    if(!weeklySet.has(uid) || !candSet.has(uid) || !isPlayerHealthyForDay(career, clubForDate, uid, date)){
      skippedCount++;
      continue;
    }
    const isImp = rosterConditionReference(players[uid], reviewByUid?.get(uid)).condition === 'Importado';
    if(isImp && importCount >= RULES.dailyImportsMax){
      skippedCount++;
      continue;
    }
    nextDaily.push(uid);
    if(isImp) importCount++;
  }

  const scheduledSpUid = resolveScheduledStarterUid(career, team, teamUid, date, weeklySet, clubForDate);
  const spStep = activateScheduledStarterSurgically(
    career,
    team,
    clubForDate,
    nextDaily,
    date,
    scheduledSpUid,
    null,
    reviewByUid
  );
  const finalDaily = spStep.list.slice(0, RULES.dailyRosterMax);
  const nextStartingPitchers = { ...(team.rosterPlan?.startingPitchers ?? {}) };
  if(scheduledSpUid && finalDaily.includes(scheduledSpUid)){
    nextStartingPitchers[date] = scheduledSpUid;
  }else if(nextStartingPitchers[date] && !finalDaily.includes(nextStartingPitchers[date])){
    delete nextStartingPitchers[date];
  }
  const nextDailyMap = { ...(team.rosterPlan?.daily ?? {}), [date]: finalDaily };
  const nextRosterPlan = {
    ...(team.rosterPlan ?? {}),
    weekly: dailyOnly
      ? { ...(team.rosterPlan?.weekly ?? {}) }
      : { ...(team.rosterPlan?.weekly ?? {}), [weekKey]: weeklyUids },
    daily: nextDailyMap,
    startingPitchers: nextStartingPitchers
  };
  if(team.rosterPlan?.battingLineups){
    nextRosterPlan.battingLineups = pruneBattingLineups(team.rosterPlan.battingLineups, nextDailyMap);
  }

  return {
    career: {
      ...career,
      teams: {
        ...career.teams,
        [teamUid]: {
          ...team,
          rosterPlan: nextRosterPlan
        }
      }
    },
    activeCount: finalDaily.length,
    skippedCount,
    starterAdjusted: spStep.starterActivated
  };
}
