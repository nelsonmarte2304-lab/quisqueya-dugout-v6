import {coachingStaffBonuses} from './coaching-staff.js';
import {appendInboxMessage} from './inbox.js';
import {playerAgeInSeason} from './player-ages.js';
import {playerMoraleValue} from './player-morale.js';
import {tradePlayerOvr} from './trade-evaluation.js';

export const ROLE_PROMISE_TYPES = Object.freeze({
  STARTER: { id: 'STARTER', label: 'Titular Diario', group: 'batter' },
  ACE_SP: { id: 'ACE_SP', label: 'Abridor de Rotación', group: 'pitcher' },
  CLOSER: { id: 'CLOSER', label: 'Cerrador del Club', group: 'pitcher' }
});

export function teamCaptains(career, teamUid){
  const team = career?.teams?.[teamUid];
  if(!team) return [];
  return (team.candidatePlayerUids ?? [])
    .map(uid => career.players?.[uid])
    .filter(p => p && !p.retired && playerAgeInSeason(p, career) >= 30 && tradePlayerOvr(p, career) >= 72)
    .sort((a, b) => tradePlayerOvr(b, career) - tradePlayerOvr(a, career) || playerAgeInSeason(b, career) - playerAgeInSeason(a, career))
    .slice(0, 2);
}

export function promiseComplianceStatus(career, teamUid, playerUid, promise){
  const team = career?.teams?.[teamUid];
  if(!team || !promise) return 'PENDING';
  const role = promise.role;
  if(role === 'STARTER'){
    const latestLineup = Object.values(team.rosterPlan?.battingLineups ?? {}).at(-1) ?? [];
    if(latestLineup.some(s => s?.playerUid === playerUid)) return 'FULFILLED';
    if((team.dailyRosterUids ?? []).includes(playerUid)) return 'FULFILLED';
    return latestLineup.length ? 'BROKEN' : 'PENDING';
  }
  if(role === 'ACE_SP'){
    const rot = team.startingRotationUids ?? [];
    if(rot.includes(playerUid)) return 'FULFILLED';
    return rot.length >= 3 ? 'BROKEN' : 'PENDING';
  }
  if(role === 'CLOSER'){
    const assigned = team.bullpenRoles?.[playerUid];
    if(assigned === 'CL') return 'FULFILLED';
    if(Object.values(team.bullpenRoles ?? {}).includes('CL')) return 'BROKEN';
    return 'PENDING';
  }
  return 'PENDING';
}

export function teamRolePromises(career, teamUid){
  const team = career?.teams?.[teamUid];
  const raw = team?.rolePromises ?? {};
  return Object.entries(raw).map(([playerUid, p]) => {
    const player = career.players?.[playerUid];
    if(!player || player.retired) return null;
    const status = promiseComplianceStatus(career, teamUid, playerUid, p);
    const meta = ROLE_PROMISE_TYPES[p.role] ?? { id: p.role, label: p.role };
    return {
      playerUid,
      name: player.name,
      role: p.role,
      roleLabel: meta.label,
      promisedAt: p.promisedAt ?? '',
      status
    };
  }).filter(Boolean);
}

export function teamClubhouseChemistry(career, teamUid){
  const team = career?.teams?.[teamUid];
  if(!team) return { score: 65, label: 'Estable', captains: [], promises: [] };
  const active = (team.candidatePlayerUids ?? [])
    .map(uid => career.players?.[uid])
    .filter(p => p && !p.retired);
  const avgMorale = active.length
    ? active.reduce((sum, p) => sum + playerMoraleValue(p), 0) / active.length
    : 65;
  const captains = teamCaptains(career, teamUid);
  const promises = teamRolePromises(career, teamUid);
  const coachStab = coachingStaffBonuses(career, teamUid).moraleStability ?? 0;

  let delta = captains.length * 3 + coachStab * 1.5;
  for(const pr of promises){
    if(pr.status === 'FULFILLED') delta += 3;
    else if(pr.status === 'BROKEN') delta -= 6;
  }

  const score = Math.max(15, Math.min(100, Math.round(avgMorale + delta)));
  const label = score >= 80 ? 'Unido' : score >= 62 ? 'Estable' : score >= 45 ? 'Tenso' : 'Crítico';
  return { score, label, captains, promises };
}

export function makeRolePromise(career, playerUid, promiseRole, currentDate = ''){
  if(!career?.universe) throw Error('Abre una carrera activa.');
  const ownUid = career.manager.currentTeamUid;
  const team = career.teams?.[ownUid];
  const player = career.players?.[playerUid];
  if(!team || !player || !team.candidatePlayerUids?.includes(playerUid)){
    throw Error('El jugador no pertenece a tu plantilla activa.');
  }
  const meta = ROLE_PROMISE_TYPES[promiseRole];
  if(!meta) throw Error('Rol de promesa inválido.');
  const isPitcher = player.listedPosition === 'P';
  if((isPitcher && meta.group !== 'pitcher') || (!isPitcher && meta.group !== 'batter')){
    throw Error(`El rol ${meta.label} no corresponde a la posición de ${player.name}.`);
  }

  const nextPromises = {
    ...(team.rolePromises ?? {}),
    [playerUid]: { role: promiseRole, promisedAt: currentDate || career.universe.currentDate || '2026-10-16' }
  };
  const nextMorale = Math.min(99, playerMoraleValue(player) + 4);
  return {
    career: {
      ...career,
      players: { ...career.players, [playerUid]: { ...player, morale: nextMorale } },
      teams: { ...career.teams, [ownUid]: { ...team, rolePromises: nextPromises } }
    },
    player,
    roleLabel: meta.label
  };
}

export function evaluateClubhousePromises(career, teamUid, currentDate = ''){
  const team = career?.teams?.[teamUid];
  if(!team?.rolePromises) return { career, broken: [] };
  const promises = teamRolePromises(career, teamUid);
  let nextPlayers = { ...career.players };
  const broken = [];
  let nextCareer = career;

  for(const pr of promises){
    const p = nextPlayers[pr.playerUid];
    if(!p) continue;
    const curMorale = playerMoraleValue(p);
    if(pr.status === 'FULFILLED'){
      nextPlayers[pr.playerUid] = { ...p, morale: Math.min(99, curMorale + 1) };
    }else if(pr.status === 'BROKEN'){
      nextPlayers[pr.playerUid] = { ...p, morale: Math.max(15, curMorale - 3) };
      broken.push(pr);
    }
  }

  nextCareer = { ...nextCareer, players: nextPlayers };
  if(broken.length && teamUid === career.manager?.currentTeamUid){
    const first = broken[0];
    nextCareer = appendInboxMessage(nextCareer, {
      id: `msg_promise_broken_${first.playerUid}_${currentDate || 'check'}`,
      date: currentDate || career.universe?.currentDate || '2026-10-16',
      category: 'clubhouse',
      priority: 'urgent',
      sender: `${first.name} · Vestuario`,
      subject: `Promesa incumplida: ${first.roleLabel}`,
      body: `${first.name} expresó inconformidad porque no está ocupando el rol prometido (${first.roleLabel}). Ajusta la alineación/rotación para recuperar la química del clubhouse.`,
      read: false,
      resolved: false
    });
  }
  return { career: nextCareer, broken };
}
