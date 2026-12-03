import {readAwardsState} from './awards.js';
import {careerSeasonStats} from './career-season-stats.js';
import {appendInboxMessage} from './inbox.js';
import {playerPrimaryPosition} from './player-bt-positions.js';
import {generateSocialPostsForEvent} from './social-feed.js';
import {tradePlayerOvr} from './trade-evaluation.js';

export const LIDOM_HISTORICAL_RECORDS = Object.freeze([
  { label: 'Jonrones de por vida (LIDOM)', holder: 'Mendy López', value: 61, note: 'Récord histórico LIDOM' },
  { label: 'Hits de por vida (LIDOM)', holder: 'Luis Polonia', value: 927, note: 'Récord histórico LIDOM' },
  { label: 'Bases robadas de por vida', holder: 'Miguel Diloné', value: 395, note: 'Récord histórico LIDOM' },
  { label: 'Salvamentos de por vida', holder: 'Jairo Asencio', value: 168, note: 'Récord histórico LIDOM' }
]);

const HOF_LEGEND_NAMES = new Set([
  'Robinson Canó', 'Emilio Bonifácio', 'Yamaico Navarro', 'Junior Lake',
  'Francisco Peña', 'César Valdez', 'Esmil Rogers', 'Fernando Rodney',
  'Jairo Asencio', 'Pedro Strop', 'Raúl Valdés', 'Moisés Sierra'
]);

export function careerAllTimeLeaders(career){
  if(!career?.universe) return { batting: [], pitching: [] };
  const seasons = [
    ...(career.universe.calendarArchive ?? []).map(a => a.seasonLabel),
    career.universe.seasonLabel
  ].filter(Boolean);
  const batMap = new Map();
  const pitMap = new Map();

  for(const s of new Set(seasons)){
    const stats = careerSeasonStats(career, s);
    for(const b of stats?.batting ?? []){
      const cur = batMap.get(b.playerUid) ?? {
        playerUid: b.playerUid, name: b.name, teams: new Set(),
        GP: 0, AB: 0, H: 0, doubles: 0, HR: 0, RBI: 0, SB: 0
      };
      cur.GP += b.GP ?? 0; cur.AB += b.AB ?? 0; cur.H += b.H ?? 0;
      cur.doubles += b.doubles ?? 0; cur.HR += b.HR ?? 0;
      cur.RBI += b.RBI ?? 0; cur.SB += b.SB ?? 0;
      for(const t of b.teams ?? []) cur.teams.add(t);
      batMap.set(b.playerUid, cur);
    }
    for(const p of stats?.pitching ?? []){
      const cur = pitMap.get(p.playerUid) ?? {
        playerUid: p.playerUid, name: p.name, teams: new Set(),
        GP: 0, W: 0, L: 0, SV: 0, SO: 0, outs: 0
      };
      cur.GP += p.GP ?? 0; cur.W += p.W ?? 0; cur.L += p.L ?? 0;
      cur.SV += p.SV ?? 0; cur.SO += p.SO ?? 0; cur.outs += p.outs ?? 0;
      for(const t of p.teams ?? []) cur.teams.add(t);
      pitMap.set(p.playerUid, cur);
    }
  }

  return {
    batting: [...batMap.values()].map(r => ({ ...r, teams: [...r.teams] })).sort((a, b) => b.H - a.H || b.HR - a.HR),
    pitching: [...pitMap.values()].map(r => ({ ...r, teams: [...r.teams] })).sort((a, b) => b.SO - a.SO || b.W - a.W)
  };
}

export function readHallOfFame(career){
  return Array.isArray(career?.universe?.hallOfFame) ? career.universe.hallOfFame : [];
}

export function teamRetiredNumbers(career, teamUid){
  const list = career?.teams?.[teamUid]?.retiredNumbers;
  return Array.isArray(list) ? list : [];
}

function playerAwardsCount(career, playerUid){
  const awards = readAwardsState(career);
  let count = 0;
  for(const s of Object.values(awards.seasons ?? {})){
    for(const key of ['mvp', 'pitcherOfYear', 'rookieOfYear', 'relieverOfYear', 'roundRobinMvp', 'finalSeriesMvp']){
      if(s[key]?.playerUid === playerUid) count++;
    }
    for(const g of s.goldGloves ?? []){
      if(g.playerUid === playerUid) count++;
    }
  }
  return count;
}

export function evaluateHallOfFameInductions(career, retiredUids = [], year = null){
  if(!career?.universe || !retiredUids.length) return { career, inducted: [] };
  const existing = readHallOfFame(career);
  const existingSet = new Set(existing.map(e => e.playerUid));
  const leaders = careerAllTimeLeaders(career);
  const batByUid = new Map(leaders.batting.map(b => [b.playerUid, b]));
  const pitByUid = new Map(leaders.pitching.map(p => [p.playerUid, p]));
  const inducted = [];

  for(const uid of retiredUids){
    if(existingSet.has(uid)) continue;
    const p = career.players?.[uid];
    if(!p) continue;
    const ovr = tradePlayerOvr(p, career);
    const awardsCount = playerAwardsCount(career, uid);
    const bat = batByUid.get(uid);
    const pit = pitByUid.get(uid);
    const statScore = (bat ? bat.H * 0.4 + bat.HR * 3 + bat.RBI * 0.4 : 0)
      + (pit ? pit.W * 5 + pit.SV * 4 + pit.SO * 0.5 : 0);
    const score = Math.round(ovr * 0.45 + awardsCount * 18 + statScore + (HOF_LEGEND_NAMES.has(p.name) ? 25 : 0));

    const eligible = HOF_LEGEND_NAMES.has(p.name) || awardsCount >= 2 || score >= 62;
    if(!eligible) continue;

    const ownerUid = Object.values(career.teams ?? {}).find(t => t.candidatePlayerUids?.includes(uid))?.teamUid ?? p.sourceTeamId;
    const summaryParts = [];
    if(bat && bat.GP > 0) summaryParts.push(`${bat.H} H · ${bat.HR} HR · ${bat.RBI} CI`);
    if(pit && pit.GP > 0) summaryParts.push(`${pit.W}-${pit.L} · ${pit.SV} SV · ${pit.SO} K`);
    if(awardsCount > 0) summaryParts.push(`${awardsCount} premio(s) LIDOM`);
    if(!summaryParts.length) summaryParts.push(`OVR ${ovr} · Trayectoria legendaria`);

    inducted.push({
      playerUid: uid,
      name: p.name,
      position: playerPrimaryPosition(p),
      teamUid: ownerUid ? (ownerUid.startsWith('team_') ? ownerUid : `team_${ownerUid}`) : 'team_licey',
      inductedYear: year ?? p.retiredYear ?? 2026,
      score,
      awardsCount,
      summary: summaryParts.join(' · ')
    });
  }

  if(!inducted.length) return { career, inducted: [] };

  let next = {
    ...career,
    universe: {
      ...career.universe,
      hallOfFame: [...existing, ...inducted]
    }
  };
  const names = inducted.map(i => `${i.name} (${i.position})`).join(', ');
  next = appendInboxMessage(next, {
    id: `msg_hof_${year ?? 'induct'}_${inducted.length}`,
    date: `${year ?? 2026}-03-15`,
    category: 'board',
    priority: 'normal',
    sender: 'Salón de la Fama · LIDOM',
    subject: `Exaltación al Salón de la Fama (${year ?? ''}): ${inducted.length} nueva(s) placa(s)`,
    body: `El Comité Histórico exaltó oficialmente a: ${names}. Consulta sus placas y retira su dorsal desde Estadísticas → Salón de la Fama.`,
    read: false,
    resolved: true
  });
  next = generateSocialPostsForEvent(next, {
    type: 'award',
    date: `${year ?? 2026}-03-15`,
    awardHeadline: `¡Inmortales LIDOM! Exaltados al Salón de la Fama: ${names}.`
  });

  return { career: next, inducted };
}

export function retireTeamNumber(career, playerUid, jerseyNumber){
  if(!career?.universe) throw Error('Abre una carrera activa.');
  const ownUid = career.manager?.currentTeamUid;
  const team = career.teams?.[ownUid];
  if(!team) throw Error('Franquicia no encontrada.');

  const num = Number(jerseyNumber);
  if(!Number.isInteger(num) || num < 0 || num > 99){
    throw Error('El dorsal a retirar debe ser un número entero entre 0 y 99.');
  }

  const player = career.players?.[playerUid];
  const hofEntry = readHallOfFame(career).find(h => h.playerUid === playerUid);
  if(!player && !hofEntry) throw Error('Jugador no encontrado.');

  const current = teamRetiredNumbers(career, ownUid);
  if(current.some(r => r.number === num)){
    throw Error(`El dorsal #${num} ya fue retirado por esta franquicia.`);
  }
  if(current.some(r => r.playerUid === playerUid)){
    throw Error(`${player?.name ?? hofEntry?.name} ya tiene su número retirado.`);
  }

  const entry = {
    playerUid,
    name: player?.name ?? hofEntry?.name ?? 'Leyenda',
    number: num,
    year: new Date().getUTCFullYear()
  };

  return {
    career: {
      ...career,
      teams: {
        ...career.teams,
        [ownUid]: { ...team, retiredNumbers: [...current, entry] }
      }
    },
    entry
  };
}
