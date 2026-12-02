import {buildBoxScore} from '../scoring/box-score.js';
import {careerStandings} from './career-games.js';
import {careerSeasonStats} from './career-season-stats.js';
import {officialAttributes} from './official-attributes-data.js';
import {careerFinalSeries} from './final-series.js';
import {roundRobinQualification} from './round-robin-qualification.js';
import {clubManagerName} from './reference-staff.js';
import {playerAgeInSeason} from './player-ages.js';
import {awardContractIncentiveBonus} from './roster-contracts.js';
import {generateSocialPostsForEvent} from './social-feed.js';

export const GOLD_GLOVE_POSITIONS = Object.freeze(['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF']);

const BATTING_FIELDS = ['PA','AB','R','H','doubles','triples','HR','RBI','BB','IBB','HBP','SO','SF','SB','CS','TB'];
const PITCHING_FIELDS = ['outs','H','R','ER','unresolvedER','BB','IBB','SO','HR','NP','W','L','SV'];

function isIsoDate(str){
  return typeof str === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(str) && Number.isFinite(Date.parse(str + 'T00:00:00Z'));
}

function addDays(isoDate, deltaDays){
  return new Date(Date.parse(isoDate + 'T00:00:00Z') + deltaDays * 86400000).toISOString().slice(0, 10);
}

function ratio(n, d){
  return d ? n / d : null;
}

function playerAgeAtSeason(player, seasonLabel){
  return playerAgeInSeason(player, { universe: { seasonLabel } });
}

export function readAwardsState(career){
  const raw = career?.universe?.awards;
  return {
    weekly: Array.isArray(raw?.weekly) ? raw.weekly : [],
    monthly: Array.isArray(raw?.monthly) ? raw.monthly : [],
    seasons: raw?.seasons && typeof raw.seasons === 'object' && !Array.isArray(raw.seasons) ? raw.seasons : {}
  };
}

export function isMondayOffDay(career, isoDate){
  if(!isIsoDate(isoDate)) return false;
  const day = new Date(isoDate + 'T00:00:00Z').getUTCDay();
  if(day !== 1) return false;
  const scheduled = (career?.universe?.rosterCalendar ?? []).some(d => d.date === isoDate);
  return !scheduled;
}

export function aggregateGamesWindow(career, gamesList){
  const batting = new Map();
  const pitching = new Map();

  const touch = (map, line, teamUid, fields) => {
    let row = map.get(line.playerUid);
    if(!row){
      row = { playerUid: line.playerUid, teams: new Set(), GP: 0 };
      for(const f of fields) row[f] = 0;
      map.set(line.playerUid, row);
    }
    row.teams.add(teamUid);
    row.GP++;
    for(const f of fields) row[f] += (line[f] ?? 0);
    return row;
  };

  for(const result of gamesList){
    const match = result?.match;
    if(!match || match.status !== 'FINISHED') continue;
    let box;
    try{
      box = buildBoxScore(match);
    }catch{
      continue;
    }
    for(const side of ['away', 'home']){
      const team = match.teams?.[side];
      if(!team) continue;
      for(const line of Object.values(box.batting?.[side] ?? {})){
        if(line.PA || line.R || line.SB || line.CS) touch(batting, line, team.teamUid, BATTING_FIELDS);
      }
      for(const line of Object.values(box.pitching?.[side] ?? {})){
        if(!line.NP && !line.outs && !line.R && !line.H && !line.BB && !line.BS) continue;
        const row = touch(pitching, line, team.teamUid, PITCHING_FIELDS);
        row.GS = (row.GS ?? 0) + Number(line.playerUid === team.pitcherUid);
        if(line.HLD !== null && line.HLD !== undefined) row.HLD = (row.HLD ?? 0) + line.HLD;
      }
    }
  }

  return {
    batting: [...batting.values()].map(r => {
      const AVG = ratio(r.H, r.AB);
      const OBP = ratio(r.H + r.BB + r.HBP, r.AB + r.BB + r.HBP + r.SF);
      const SLG = ratio(r.TB, r.AB);
      return {
        ...r,
        name: career.players?.[r.playerUid]?.name ?? r.playerUid,
        teams: [...r.teams],
        AVG,
        OBP,
        SLG,
        OPS: OBP === null || SLG === null ? null : OBP + SLG
      };
    }),
    pitching: [...pitching.values()].map(r => ({
      ...r,
      name: career.players?.[r.playerUid]?.name ?? r.playerUid,
      teams: [...r.teams],
      HLD: r.HLD ?? 0,
      ERA: r.unresolvedER ? null : ratio(r.ER * 27, r.outs),
      WHIP: ratio((r.H + r.BB) * 3, r.outs)
    }))
  };
}

function batterAwardScore(row){
  return ((row.OPS ?? 0) * 40) + (row.HR * 6) + (row.RBI * 2.5) + (row.H * 1.5) + (row.R * 1.2) + row.SB;
}

function pitcherAwardScore(row){
  return (row.outs * 0.9) + (row.SO * 1.4) + (row.W * 4) + (row.SV * 3.5) - (row.ER * 3.2);
}

function relieverAwardScore(row){
  const eraPenalty = row.ERA === null ? 0 : row.ERA * 2.5;
  return (row.SV * 7) + ((row.HLD ?? 0) * 4) + (row.outs * 0.4) + (row.SO * 0.6) - eraPenalty;
}

function withAwardPressNote(career, note){
  const prevPress = career.universe?.pressCenter ?? {};
  const prevNotes = Array.isArray(prevPress.awardNotes) ? prevPress.awardNotes : [];
  if(prevNotes.some(n => n.id === note.id)) return career;
  return {
    ...career,
    universe: {
      ...career.universe,
      pressCenter: {
        ...prevPress,
        awardNotes: [note, ...prevNotes].slice(0, 30)
      }
    }
  };
}

export function evaluateWeeklyAwards(career, currentDate){
  if(!career?.universe || !isMondayOffDay(career, currentDate)){
    return { career, award: null, inboxMessage: null };
  }
  const seasonLabel = career.universe.seasonLabel;
  const prevAwards = readAwardsState(career);
  if(prevAwards.weekly.some(w => w.seasonLabel === seasonLabel && w.date === currentDate)){
    return { career, award: null, inboxMessage: null };
  }

  const fromDate = addDays(currentDate, -7);
  const toDate = addDays(currentDate, -1);
  const windowGames = (career.universe.games ?? []).filter(
    g => g.season === seasonLabel && g.date >= fromDate && g.date <= toDate
  );
  if(!windowGames.length){
    return { career, award: null, inboxMessage: null };
  }

  const stats = aggregateGamesWindow(career, windowGames);
  const qualifiedBat = stats.batting.filter(r => r.AB >= 5);
  const batPool = qualifiedBat.length ? qualifiedBat : stats.batting;
  const batter = [...batPool].sort((a, b) => batterAwardScore(b) - batterAwardScore(a) || b.H - a.H)[0] ?? null;

  const qualifiedPit = stats.pitching.filter(r => r.outs >= 6);
  const pitPool = qualifiedPit.length ? qualifiedPit : stats.pitching;
  const pitcher = [...pitPool].sort((a, b) => pitcherAwardScore(b) - pitcherAwardScore(a) || b.outs - a.outs)[0] ?? null;

  if(!batter && !pitcher){
    return { career, award: null, inboxMessage: null };
  }

  const formatEntry = (row, kind) => row ? {
    playerUid: row.playerUid,
    name: row.name,
    teamUid: row.teams[0],
    teamName: career.teams?.[row.teams[0]]?.name ?? row.teams[0],
    summary: kind === 'bat'
      ? `AVG ${row.AVG !== null ? row.AVG.toFixed(3) : '—'} · ${row.HR} HR · ${row.RBI} CE · ${row.H} H`
      : `${Math.floor(row.outs / 3)}.${row.outs % 3} IL · ${row.SO} K · ERA ${row.ERA !== null ? row.ERA.toFixed(2) : '—'} · ${row.W} G`
  } : null;

  const award = {
    id: `wk_${seasonLabel}_${currentDate}`,
    seasonLabel,
    date: currentDate,
    fromDate,
    toDate,
    batter: formatEntry(batter, 'bat'),
    pitcher: formatEntry(pitcher, 'pit')
  };

  const headline = `Jugadores de la Semana LIDOM: ${[award.batter?.name, award.pitcher?.name].filter(Boolean).join(' y ')}`;
  const summaryParts = [];
  if(award.batter) summaryParts.push(`Bateador: ${award.batter.name} (${award.batter.teamName}, ${award.batter.summary})`);
  if(award.pitcher) summaryParts.push(`Lanzador: ${award.pitcher.name} (${award.pitcher.teamName}, ${award.pitcher.summary})`);

  let next = {
    ...career,
    universe: {
      ...career.universe,
      awards: {
        ...prevAwards,
        weekly: [award, ...prevAwards.weekly]
      }
    }
  };
  next = withAwardPressNote(next, {
    id: `press_award_${award.id}`,
    kind: 'weekly',
    seasonLabel,
    date: currentDate,
    kicker: 'Premios Semanales LIDOM',
    headline,
    summary: summaryParts.join(' · ')
  });
  next = generateSocialPostsForEvent(next, {
    type: 'award',
    date: currentDate,
    award: {
      kind: 'weekly',
      headline,
      summary: summaryParts.join(' · '),
      teamUids: [award.batter?.teamUid, award.pitcher?.teamUid].filter(Boolean)
    }
  });
  for(const w of [award.batter, award.pitcher].filter(Boolean)){
    next = awardContractIncentiveBonus(next, w.teamUid, w.playerUid, 'player_of_week', award.id, { date: currentDate }).career;
  }

  const ownUid = career.manager?.currentTeamUid;
  const ownWinners = [award.batter, award.pitcher].filter(w => w && w.teamUid === ownUid);
  const inboxMessage = {
    id: `msg_award_${award.id}`,
    date: currentDate,
    category: 'awards',
    priority: ownWinners.length ? 'urgent' : 'normal',
    sender: 'Liga Dominicana de Béisbol (LIDOM)',
    subject: ownWinners.length
      ? `¡Orgullo del club! ${ownWinners.map(w => w.name).join(' y ')} ${ownWinners.length > 1 ? 'ganan' : 'gana'} Jugador de la Semana`
      : headline,
    body: `La LIDOM anunció oficialmente a los Jugadores de la Semana (${fromDate} al ${toDate}):\n${summaryParts.map(s => `• ${s}`).join('\n')}`,
    read: false,
    resolved: true
  };

  return { career: next, award, inboxMessage };
}

const monthlyLabelFmt = new Intl.DateTimeFormat('es-DO', { month: 'long', year: 'numeric', timeZone: 'UTC' });

function formatMonthLabel(yearMonth){
  const raw = monthlyLabelFmt.format(new Date(`${yearMonth}-01T00:00:00Z`));
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function evaluateMonthlyAwards(career, currentDate, { forceMonth = '', includeCurrentMonth = false } = {}){
  if(!career?.universe || !isIsoDate(currentDate)){
    return { career, awards: [], award: null, inboxMessages: [], inboxMessage: null };
  }
  const seasonLabel = career.universe.seasonLabel;
  const currentMonth = currentDate.slice(0, 7);
  const seasonGames = (career.universe.games ?? []).filter(
    g => g.season === seasonLabel && g?.match?.status === 'FINISHED' && isIsoDate(g.date)
  );
  if(!seasonGames.length){
    return { career, awards: [], award: null, inboxMessages: [], inboxMessage: null };
  }

  const byMonth = new Map();
  for(const g of seasonGames){
    const ym = g.date.slice(0, 7);
    if(!byMonth.has(ym)) byMonth.set(ym, []);
    byMonth.get(ym).push(g);
  }

  const candidateMonths = [...byMonth.keys()].sort().filter(ym => {
    if(forceMonth) return ym === forceMonth;
    if(includeCurrentMonth) return ym <= currentMonth;
    return ym < currentMonth;
  });

  let next = career;
  const created = [];
  const inboxMessages = [];
  const ownUid = career.manager?.currentTeamUid;

  for(const ym of candidateMonths){
    const prevAwards = readAwardsState(next);
    if(prevAwards.monthly.some(m => m.seasonLabel === seasonLabel && m.month === ym)) continue;
    const monthGames = byMonth.get(ym) ?? [];
    if(!monthGames.length) continue;

    const stats = aggregateGamesWindow(next, monthGames);
    const qualBat = stats.batting.filter(r => r.AB >= 12);
    const batPool = qualBat.length ? qualBat : stats.batting;
    const batter = [...batPool].sort((a, b) => batterAwardScore(b) - batterAwardScore(a) || b.H - a.H)[0] ?? null;

    const qualPit = stats.pitching.filter(r => r.outs >= 15);
    const pitPool = qualPit.length ? qualPit : stats.pitching;
    const pitcher = [...pitPool].sort((a, b) => pitcherAwardScore(b) - pitcherAwardScore(a) || b.outs - a.outs)[0] ?? null;

    if(!batter && !pitcher) continue;

    const formatEntry = (row, kind) => row ? {
      playerUid: row.playerUid,
      name: row.name,
      teamUid: row.teams[0],
      teamName: next.teams?.[row.teams[0]]?.name ?? row.teams[0],
      summary: kind === 'bat'
        ? `AVG ${row.AVG !== null ? row.AVG.toFixed(3) : '—'} · ${row.HR} HR · ${row.RBI} CE · ${row.H} H`
        : `${Math.floor(row.outs / 3)}.${row.outs % 3} IL · ${row.SO} K · ERA ${row.ERA !== null ? row.ERA.toFixed(2) : '—'} · ${row.W} G`
    } : null;

    const monthLabel = formatMonthLabel(ym);
    const award = {
      id: `mo_${seasonLabel}_${ym}`,
      seasonLabel,
      month: ym,
      monthLabel,
      date: currentDate,
      batter: formatEntry(batter, 'bat'),
      pitcher: formatEntry(pitcher, 'pit')
    };

    const headline = `Jugador y Lanzador del Mes (${monthLabel}): ${[award.batter?.name, award.pitcher?.name].filter(Boolean).join(' y ')}`;
    const summaryParts = [];
    if(award.batter) summaryParts.push(`Jugador del Mes: ${award.batter.name} (${award.batter.teamName}, ${award.batter.summary})`);
    if(award.pitcher) summaryParts.push(`Lanzador del Mes: ${award.pitcher.name} (${award.pitcher.teamName}, ${award.pitcher.summary})`);

    next = {
      ...next,
      universe: {
        ...next.universe,
        awards: {
          ...prevAwards,
          monthly: [award, ...prevAwards.monthly]
        }
      }
    };
    next = withAwardPressNote(next, {
      id: `press_award_${award.id}`,
      kind: 'monthly',
      seasonLabel,
      date: currentDate,
      kicker: `Premios Mensuales LIDOM · ${monthLabel}`,
      headline,
      summary: summaryParts.join(' · ')
    });
    next = generateSocialPostsForEvent(next, {
      type: 'award',
      date: currentDate,
      award: {
        kind: 'monthly',
        headline,
        summary: summaryParts.join(' · '),
        teamUids: [award.batter?.teamUid, award.pitcher?.teamUid].filter(Boolean)
      }
    });
    for(const w of [award.batter, award.pitcher].filter(Boolean)){
      next = awardContractIncentiveBonus(next, w.teamUid, w.playerUid, 'player_of_month', award.id, { date: currentDate }).career;
    }

    const ownWinners = [award.batter, award.pitcher].filter(w => w && w.teamUid === ownUid);
    inboxMessages.push({
      id: `msg_award_${award.id}`,
      date: currentDate,
      category: 'awards',
      priority: ownWinners.length ? 'urgent' : 'normal',
      sender: 'Liga Dominicana de Béisbol (LIDOM)',
      subject: ownWinners.length
        ? `¡Distinción mensual! ${ownWinners.map(w => w.name).join(' y ')} ${ownWinners.length > 1 ? 'ganan' : 'gana'} Premio del Mes (${monthLabel})`
        : headline,
      body: `Al cierre de ${monthLabel}, la LIDOM oficializa a los mejores del mes en la Serie Regular:\n${summaryParts.map(s => `• ${s}`).join('\n')}`,
      read: false,
      resolved: true
    });
    created.push(award);
  }

  return {
    career: next,
    awards: created,
    award: created.at(-1) ?? null,
    inboxMessages,
    inboxMessage: inboxMessages.at(-1) ?? null
  };
}

export function isRookieEligible(career, playerUid, seasonLabel){
  const player = career?.players?.[playerUid];
  if(!player) return false;
  const hasPreviousSeasonGames = (career.universe?.games ?? []).some(g => {
    if(g.season === seasonLabel) return false;
    try{
      const box = buildBoxScore(g.match);
      return ['away', 'home'].some(side =>
        Object.hasOwn(box.batting?.[side] ?? {}, playerUid) || Object.hasOwn(box.pitching?.[side] ?? {}, playerUid)
      );
    }catch{
      return false;
    }
  });
  if(hasPreviousSeasonGames) return false;
  if(player.isRookie === true || player.rookie === true || player.draftYear != null || player.source === 'DRAFT'){
    return true;
  }
  const age = playerAgeAtSeason(player, seasonLabel);
  return age !== null && age < 23;
}

export function isRelieverEligible(pitchingRow){
  if(!pitchingRow || !pitchingRow.GP) return false;
  return (pitchingRow.GS / pitchingRow.GP) < 0.20;
}

function saveSeasonAwardFields(career, seasonLabel, fields){
  const prevAwards = readAwardsState(career);
  const prevSeason = prevAwards.seasons[seasonLabel] ?? { seasonLabel };
  return {
    ...career,
    universe: {
      ...career.universe,
      awards: {
        ...prevAwards,
        seasons: {
          ...prevAwards.seasons,
          [seasonLabel]: {
            ...prevSeason,
            ...fields
          }
        }
      }
    }
  };
}

function defensiveAttributeScore(playerUid, position){
  const attrs = officialAttributes?.active?.[playerUid] ?? {};
  const keys = position === 'P'
    ? ['FLD', 'REA', 'CTL']
    : position === 'C'
      ? ['FLD', 'BLK', 'POP', 'ARM']
      : ['FLD', 'RNG', 'ARM', 'REA', 'ACC'];
  const vals = keys.map(k => attrs[k]).filter(v => Number.isFinite(v));
  return vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : 50;
}

export function evaluateGoldGloves(career, seasonLabel = career?.universe?.seasonLabel){
  if(!career?.universe) return [];
  const byPos = new Map(GOLD_GLOVE_POSITIONS.map(pos => [pos, new Map()]));

  const touch = (pos, playerUid, teamUid) => {
    const posMap = byPos.get(pos);
    if(!posMap || !playerUid) return null;
    let row = posMap.get(playerUid);
    if(!row){
      row = { playerUid, teamUid, PO: 0, A: 0, E: 0, GP: 0 };
      posMap.set(playerUid, row);
    }
    if(teamUid) row.teamUid = teamUid;
    return row;
  };

  const games = (career.universe.games ?? []).filter(g => g.season === seasonLabel && g?.match?.status === 'FINISHED');
  for(const g of games){
    const match = g.match;
    let box = null;
    try{
      box = buildBoxScore(match);
    }catch{
      box = null;
    }
    for(const side of ['away', 'home']){
      const teamUid = match.teams?.[side]?.teamUid ?? '';
      const posByUid = new Map();
      for(const slot of match.teams?.[side]?.lineup ?? []){
        const uid = typeof slot === 'string' ? slot : slot?.playerUid;
        const pos = typeof slot === 'string' ? career.players?.[uid]?.listedPosition : (slot?.position ?? career.players?.[uid]?.listedPosition);
        if(uid && GOLD_GLOVE_POSITIONS.includes(pos)){
          posByUid.set(uid, pos);
          const row = touch(pos, uid, teamUid);
          if(row) row.GP++;
        }
      }
      if(box){
        for(const line of Object.values(box.pitching?.[side] ?? {})){
          if(!line.outs && !line.NP) continue;
          const row = touch('P', line.playerUid, teamUid);
          if(row) row.GP++;
        }
        for(const rec of Object.values(box.fielding?.[side]?.players ?? {})){
          const fallbackPos = posByUid.get(rec.playerUid) ?? career.players?.[rec.playerUid]?.listedPosition;
          const pos = GOLD_GLOVE_POSITIONS.includes(rec.role) ? rec.role : fallbackPos;
          if(!GOLD_GLOVE_POSITIONS.includes(pos)) continue;
          const row = touch(pos, rec.playerUid, teamUid);
          if(row){
            row.PO += rec.PO ?? 0;
            row.A += rec.A ?? 0;
            row.E += rec.E ?? 0;
            if(!row.GP) row.GP = 1;
          }
        }
      }
    }
  }

  return GOLD_GLOVE_POSITIONS.map(pos => {
    let candidates = [...byPos.get(pos).values()];
    if(!candidates.length){
      for(const team of Object.values(career.teams ?? {})){
        for(const uid of team.candidatePlayerUids ?? []){
          const p = career.players?.[uid];
          if(!p || p.retired) continue;
          const matchesPos = p.listedPosition === pos || (['LF', 'CF', 'RF'].includes(pos) && p.listedPosition === 'OF');
          if(matchesPos){
            candidates.push({ playerUid: uid, teamUid: team.teamUid, PO: 0, A: 0, E: 0, GP: 0 });
          }
        }
      }
    }
    if(!candidates.length) return null;

    const qualified = candidates.filter(c => c.GP >= 3);
    const pool = qualified.length ? qualified : candidates;

    const scoreOf = c => {
      const chances = c.PO + c.A + c.E;
      const fpct = chances > 0 ? (c.PO + c.A) / chances : null;
      const defAttr = defensiveAttributeScore(c.playerUid, pos);
      return (c.PO * 0.6) + (c.A * 1.1) - (c.E * 8.5)
        + (fpct !== null ? (fpct - 0.94) * 120 : 0)
        + (defAttr * 0.7) + (c.GP * 0.45);
    };

    const winner = [...pool].sort((a, b) =>
      scoreOf(b) - scoreOf(a) || a.E - b.E || (b.PO + b.A) - (a.PO + a.A)
    )[0];
    if(!winner) return null;

    const chances = winner.PO + winner.A + winner.E;
    const fpct = chances > 0 ? (winner.PO + winner.A) / chances : null;
    const defAttr = Math.round(defensiveAttributeScore(winner.playerUid, pos));
    const player = career.players?.[winner.playerUid];
    return {
      position: pos,
      playerUid: winner.playerUid,
      name: player?.name ?? winner.playerUid,
      teamUid: winner.teamUid,
      teamName: career.teams?.[winner.teamUid]?.name ?? winner.teamUid,
      PO: winner.PO,
      A: winner.A,
      E: winner.E,
      GP: winner.GP,
      FPCT: fpct,
      summary: chances > 0
        ? `FPCT ${fpct.toFixed(3)} · ${winner.PO} PO · ${winner.A} A · ${winner.E} E`
        : `Defensa ${defAttr} · ${winner.GP} JJ`
    };
  }).filter(Boolean);
}

export function evaluateSeasonAwards(career, awardedDate = ''){
  if(!career?.universe) return { career, awards: null, inboxMessage: null };
  const seasonLabel = career.universe.seasonLabel;
  const prevAwards = readAwardsState(career);
  if(prevAwards.seasons[seasonLabel]?.mvp || prevAwards.seasons[seasonLabel]?.regularEvaluated){
    return { career, awards: null, inboxMessage: null };
  }

  const effectiveDate = awardedDate || (career.universe.rosterCalendar?.at(-1)?.date ?? '');
  let baseCareer = career;
  if(isIsoDate(effectiveDate)){
    baseCareer = evaluateMonthlyAwards(baseCareer, effectiveDate, { includeCurrentMonth: true }).career;
  }

  let stats;
  try{
    stats = careerSeasonStats(baseCareer, seasonLabel, '', 'regular');
  }catch{
    return { career: baseCareer, awards: null, inboxMessage: null };
  }
  const standings = careerStandings(baseCareer, seasonLabel);

  const batQualified = stats.batting.filter(r => r.AB >= 50);
  const batPool = batQualified.length ? batQualified : stats.batting;
  const mvpRow = [...batPool].sort((a, b) => batterAwardScore(b) - batterAwardScore(a) || b.H - a.H)[0] ?? null;

  const pitQualified = stats.pitching.filter(r => r.outs >= 45);
  const pitPool = pitQualified.length ? pitQualified : stats.pitching;
  const pitcherRow = [...pitPool].sort((a, b) => pitcherAwardScore(b) - pitcherAwardScore(a) || b.outs - a.outs)[0] ?? null;

  const rookieBat = stats.batting
    .filter(r => r.AB >= 50 && isRookieEligible(career, r.playerUid, seasonLabel))
    .map(r => ({ kind: 'bat', row: r, score: batterAwardScore(r) }));
  const rookiePit = stats.pitching
    .filter(r => r.outs >= 45 && isRookieEligible(career, r.playerUid, seasonLabel))
    .map(r => ({ kind: 'pit', row: r, score: pitcherAwardScore(r) }));
  const rookiePick = [...rookieBat, ...rookiePit].sort((a, b) => b.score - a.score)[0] ?? null;

  const relieverPool = stats.pitching.filter(r => isRelieverEligible(r));
  const relieverRow = [...relieverPool].sort(
    (a, b) => relieverAwardScore(b) - relieverAwardScore(a) || b.SV - a.SV || (b.HLD ?? 0) - (a.HLD ?? 0)
  )[0] ?? null;

  const topClub = standings[0];
  const ownUid = career.manager?.currentTeamUid;
  const managerWinner = topClub ? {
    teamUid: topClub.teamUid,
    teamName: career.teams?.[topClub.teamUid]?.name ?? topClub.name,
    name: clubManagerName(career, topClub.teamUid),
    record: `${topClub.wins}-${topClub.losses}`
  } : null;

  const formatBat = r => r ? {
    playerUid: r.playerUid,
    name: r.name,
    teamUid: r.teams[0],
    teamName: career.teams?.[r.teams[0]]?.name ?? r.teams[0],
    summary: `AVG ${r.AVG !== null ? r.AVG.toFixed(3) : '—'} · OPS ${r.OPS !== null ? r.OPS.toFixed(3) : '—'} · ${r.HR} HR · ${r.RBI} CE`
  } : null;

  const formatPit = r => r ? {
    playerUid: r.playerUid,
    name: r.name,
    teamUid: r.teams[0],
    teamName: career.teams?.[r.teams[0]]?.name ?? r.teams[0],
    summary: `ERA ${r.ERA !== null ? r.ERA.toFixed(2) : '—'} · ${r.W} G · ${r.SO} K · ${r.SV} SV`
  } : null;

  const goldGloves = evaluateGoldGloves(career, seasonLabel);

  const seasonAwards = {
    seasonLabel,
    regularEvaluated: true,
    awardedDate: awardedDate || (career.universe.rosterCalendar?.at(-1)?.date ?? ''),
    mvp: formatBat(mvpRow),
    pitcherOfYear: formatPit(pitcherRow),
    rookieOfYear: rookiePick ? (rookiePick.kind === 'bat' ? formatBat(rookiePick.row) : formatPit(rookiePick.row)) : null,
    relieverOfYear: formatPit(relieverRow),
    managerOfYear: managerWinner,
    goldGloves
  };

  const lines = [
    seasonAwards.mvp && `MVP: ${seasonAwards.mvp.name} (${seasonAwards.mvp.teamName} · ${seasonAwards.mvp.summary})`,
    seasonAwards.pitcherOfYear && `Lanzador del Año: ${seasonAwards.pitcherOfYear.name} (${seasonAwards.pitcherOfYear.teamName} · ${seasonAwards.pitcherOfYear.summary})`,
    seasonAwards.rookieOfYear
      ? `Novato del Año: ${seasonAwards.rookieOfYear.name} (${seasonAwards.rookieOfYear.teamName} · ${seasonAwards.rookieOfYear.summary})`
      : 'Novato del Año: Desierto (ningún novato elegible alcanzó 50 VB o 15.0 IL)',
    seasonAwards.relieverOfYear && `Relevista del Año: ${seasonAwards.relieverOfYear.name} (${seasonAwards.relieverOfYear.teamName} · ${seasonAwards.relieverOfYear.summary})`,
    seasonAwards.managerOfYear && `Dirigente del Año: ${seasonAwards.managerOfYear.name} (${seasonAwards.managerOfYear.teamName}, ${seasonAwards.managerOfYear.record})`,
    goldGloves.length && `Guantes de Oro: ${goldGloves.map(g => `${g.position} ${g.name}`).join(', ')}`
  ].filter(Boolean);

  let next = saveSeasonAwardFields(baseCareer, seasonLabel, seasonAwards);
  next = withAwardPressNote(next, {
    id: `press_season_awards_${seasonLabel}`,
    kind: 'season',
    seasonLabel,
    date: seasonAwards.awardedDate,
    kicker: `Gala Oficial LIDOM · ${seasonLabel}`,
    headline: `Premios Oficiales ${seasonLabel}: ${seasonAwards.mvp?.name ?? 'MVP'} encabeza los galardones de la Serie Regular`,
    summary: lines.slice(0, 5).join(' | ')
  });
  if(goldGloves.length){
    next = withAwardPressNote(next, {
      id: `press_gold_gloves_${seasonLabel}`,
      kind: 'gold_gloves',
      seasonLabel,
      date: seasonAwards.awardedDate,
      kicker: `Guantes de Oro LIDOM · ${seasonLabel}`,
      headline: `Guantes de Oro ${seasonLabel}: los 9 mejores defensores de la Serie Regular`,
      summary: goldGloves.map(g => `${g.position}: ${g.name} (${g.teamName})`).join(' · ')
    });
  }
  next = generateSocialPostsForEvent(next, {
    type: 'award',
    date: seasonAwards.awardedDate,
    award: {
      kind: 'season',
      headline: `Premios Oficiales de la Serie Regular ${seasonLabel}`,
      summary: lines.slice(0, 5).join(' · '),
      teamUids: [seasonAwards.mvp?.teamUid, seasonAwards.pitcherOfYear?.teamUid, seasonAwards.managerOfYear?.teamUid].filter(Boolean)
    }
  });
  if(seasonAwards.mvp){
    next = awardContractIncentiveBonus(next, seasonAwards.mvp.teamUid, seasonAwards.mvp.playerUid, 'mvp_regular', seasonLabel, { date: seasonAwards.awardedDate }).career;
  }
  for(const w of [seasonAwards.pitcherOfYear, seasonAwards.rookieOfYear, seasonAwards.relieverOfYear].filter(Boolean)){
    next = awardContractIncentiveBonus(next, w.teamUid, w.playerUid, 'season', seasonLabel, { date: seasonAwards.awardedDate }).career;
  }
  for(const g of goldGloves){
    next = awardContractIncentiveBonus(next, g.teamUid, g.playerUid, 'gold_glove', `${seasonLabel}:${g.position}`, { date: seasonAwards.awardedDate }).career;
  }

  const ownAwardsCount = [
    seasonAwards.mvp,
    seasonAwards.pitcherOfYear,
    seasonAwards.rookieOfYear,
    seasonAwards.relieverOfYear,
    seasonAwards.managerOfYear,
    ...goldGloves
  ].filter(w => w && w.teamUid === ownUid).length;

  const inboxMessage = {
    id: `msg_season_awards_${seasonLabel}`,
    date: seasonAwards.awardedDate,
    category: 'awards',
    priority: ownAwardsCount ? 'urgent' : 'normal',
    sender: 'Comisionado · Liga Dominicana de Béisbol',
    subject: ownAwardsCount
      ? `¡Premios Oficiales ${seasonLabel}! Tu club conquista ${ownAwardsCount} ${ownAwardsCount === 1 ? 'galardón' : 'galardones'}`
      : `Premios Oficiales de la Serie Regular ${seasonLabel}`,
    body: `Al cierre de la Serie Regular ${seasonLabel}, la LIDOM oficializa a los ganadores y los Guantes de Oro:\n${lines.map(l => `• ${l}`).join('\n')}`,
    read: false,
    resolved: true
  };

  return { career: next, awards: seasonAwards, inboxMessage };
}

function pickPostseasonMvp(career, games, preferredTeamUids = [], pitcherWeight = 1.15){
  const stats = aggregateGamesWindow(career, games);
  const preferSet = new Set(preferredTeamUids);

  const batPool = preferSet.size && stats.batting.some(r => r.teams.some(t => preferSet.has(t)))
    ? stats.batting.filter(r => r.teams.some(t => preferSet.has(t)))
    : stats.batting;
  const pitPool = preferSet.size && stats.pitching.some(r => r.teams.some(t => preferSet.has(t)))
    ? stats.pitching.filter(r => r.teams.some(t => preferSet.has(t)))
    : stats.pitching;

  const topBat = [...batPool]
    .map(r => ({ kind: 'bat', row: r, score: batterAwardScore(r) + (r.teams.some(t => preferSet.has(t)) ? 8 : 0) }))
    .sort((a, b) => b.score - a.score)[0] ?? null;

  const topPit = [...pitPool]
    .map(r => ({ kind: 'pit', row: r, score: pitcherAwardScore(r) * pitcherWeight + (r.teams.some(t => preferSet.has(t)) ? 8 : 0) }))
    .sort((a, b) => b.score - a.score)[0] ?? null;

  const pick = [topBat, topPit].filter(Boolean).sort((a, b) => b.score - a.score)[0] ?? null;
  if(!pick) return null;
  const r = pick.row;
  const teamUid = r.teams[0];
  return {
    playerUid: r.playerUid,
    name: r.name,
    teamUid,
    teamName: career.teams?.[teamUid]?.name ?? teamUid,
    kind: pick.kind,
    summary: pick.kind === 'bat'
      ? `AVG ${r.AVG !== null ? r.AVG.toFixed(3) : '—'} · OPS ${r.OPS !== null ? r.OPS.toFixed(3) : '—'} · ${r.HR} HR · ${r.RBI} CE`
      : `ERA ${r.ERA !== null ? r.ERA.toFixed(2) : '—'} · ${r.W} G · ${r.SO} K · ${r.SV} SV`
  };
}

export function evaluateRoundRobinMvp(career, awardedDate = ''){
  if(!career?.universe) return { career, award: null, inboxMessage: null };
  const seasonLabel = career.universe.seasonLabel;
  const prevAwards = readAwardsState(career);
  if(prevAwards.seasons[seasonLabel]?.roundRobinMvp){
    return { career, award: null, inboxMessage: null };
  }

  const games = [
    ...(career.universe.roundRobin?.[seasonLabel]?.games ?? []),
    ...(career.universe.roundRobinClosures?.[seasonLabel]?.games ?? [])
  ].filter(g => g?.match?.status === 'FINISHED');
  if(!games.length) return { career, award: null, inboxMessage: null };

  let finalists = [];
  try{
    finalists = roundRobinQualification(career)?.finalists ?? [];
  }catch{
    finalists = [];
  }

  const mvp = pickPostseasonMvp(career, games, finalists, 1.15);
  if(!mvp) return { career, award: null, inboxMessage: null };

  const date = awardedDate || games.at(-1)?.date || '';
  const roundRobinMvp = { ...mvp, awardedDate: date };
  let next = saveSeasonAwardFields(career, seasonLabel, { roundRobinMvp });
  next = awardContractIncentiveBonus(next, roundRobinMvp.teamUid, roundRobinMvp.playerUid, 'mvp_round_robin', seasonLabel, { date }).career;
  next = withAwardPressNote(next, {
    id: `press_rr_mvp_${seasonLabel}`,
    kind: 'round_robin_mvp',
    seasonLabel,
    date,
    kicker: `MVP del Round Robin LIDOM · ${seasonLabel}`,
    headline: `${roundRobinMvp.name} elegido MVP del Round Robin ${seasonLabel}`,
    summary: `${roundRobinMvp.name} (${roundRobinMvp.teamName}) · ${roundRobinMvp.summary}`
  });

  const ownUid = career.manager?.currentTeamUid;
  const isOwn = roundRobinMvp.teamUid === ownUid;
  const inboxMessage = {
    id: `msg_rr_mvp_${seasonLabel}`,
    date,
    category: 'awards',
    priority: isOwn ? 'urgent' : 'normal',
    sender: 'Comisionado · Liga Dominicana de Béisbol',
    subject: isOwn
      ? `¡MVP del Round Robin! ${roundRobinMvp.name} conquista el galardón`
      : `MVP del Round Robin ${seasonLabel}: ${roundRobinMvp.name}`,
    body: `Al concluir el Round Robin ${seasonLabel}, la LIDOM designa a ${roundRobinMvp.name} (${roundRobinMvp.teamName}) como Jugador Más Valioso de la semifinal.\n• Línea estadística: ${roundRobinMvp.summary}`,
    read: false,
    resolved: true
  };

  return { career: next, award: roundRobinMvp, inboxMessage };
}

export function evaluateFinalSeriesMvp(career, awardedDate = ''){
  if(!career?.universe) return { career, award: null, inboxMessage: null };
  const seasonLabel = career.universe.seasonLabel;
  const prevAwards = readAwardsState(career);
  if(prevAwards.seasons[seasonLabel]?.finalSeriesMvp){
    return { career, award: null, inboxMessage: null };
  }

  let series = null;
  try{
    series = careerFinalSeries(career);
  }catch{
    series = null;
  }
  if(!series?.champion) return { career, award: null, inboxMessage: null };

  const games = (career.universe.finalSeries?.[seasonLabel]?.games ?? []).filter(g => g?.match?.status === 'FINISHED');
  if(!games.length) return { career, award: null, inboxMessage: null };

  const mvp = pickPostseasonMvp(career, games, [series.champion], 1.25);
  if(!mvp) return { career, award: null, inboxMessage: null };

  const date = awardedDate || games.at(-1)?.date || '';
  const finalSeriesMvp = { ...mvp, championTeamUid: series.champion, awardedDate: date };
  let next = saveSeasonAwardFields(career, seasonLabel, { finalSeriesMvp });
  next = awardContractIncentiveBonus(next, finalSeriesMvp.teamUid, finalSeriesMvp.playerUid, 'mvp_final', seasonLabel, { date }).career;
  next = withAwardPressNote(next, {
    id: `press_final_mvp_${seasonLabel}`,
    kind: 'final_series_mvp',
    seasonLabel,
    date,
    kicker: `MVP de la Serie Final LIDOM · ${seasonLabel}`,
    headline: `${finalSeriesMvp.name} se corona MVP de la Serie Final ${seasonLabel}`,
    summary: `${finalSeriesMvp.name} (${finalSeriesMvp.teamName}) · ${finalSeriesMvp.summary}`
  });

  const ownUid = career.manager?.currentTeamUid;
  const isOwn = finalSeriesMvp.teamUid === ownUid;
  const inboxMessage = {
    id: `msg_final_mvp_${seasonLabel}`,
    date,
    category: 'awards',
    priority: isOwn ? 'urgent' : 'normal',
    sender: 'Comisionado · Liga Dominicana de Béisbol',
    subject: isOwn
      ? `¡MVP de la Serie Final! ${finalSeriesMvp.name} guía el campeonato`
      : `MVP de la Serie Final ${seasonLabel}: ${finalSeriesMvp.name}`,
    body: `La LIDOM otorga el trofeo de Jugador Más Valioso de la Serie Final ${seasonLabel} a ${finalSeriesMvp.name} (${finalSeriesMvp.teamName}).\n• Línea estadística: ${finalSeriesMvp.summary}`,
    read: false,
    resolved: true
  };

  return { career: next, award: finalSeriesMvp, inboxMessage };
}

export function playerAwardsHistory(career, playerUid){
  if(!career?.universe || !playerUid) return [];
  const state = readAwardsState(career);
  const items = [];

  for(const s of Object.values(state.seasons)){
    const seasonLabel = s.seasonLabel ?? '';
    if(s.mvp?.playerUid === playerUid){
      items.push({ kind: 'mvp_regular', title: 'MVP de la Serie Regular', seasonLabel, date: s.awardedDate ?? '', teamName: s.mvp.teamName, summary: s.mvp.summary });
    }
    if(s.pitcherOfYear?.playerUid === playerUid){
      items.push({ kind: 'pitcher', title: 'Lanzador del Año', seasonLabel, date: s.awardedDate ?? '', teamName: s.pitcherOfYear.teamName, summary: s.pitcherOfYear.summary });
    }
    if(s.rookieOfYear?.playerUid === playerUid){
      items.push({ kind: 'rookie', title: 'Novato del Año', seasonLabel, date: s.awardedDate ?? '', teamName: s.rookieOfYear.teamName, summary: s.rookieOfYear.summary });
    }
    if(s.relieverOfYear?.playerUid === playerUid){
      items.push({ kind: 'reliever', title: 'Relevista del Año', seasonLabel, date: s.awardedDate ?? '', teamName: s.relieverOfYear.teamName, summary: s.relieverOfYear.summary });
    }
    if(s.roundRobinMvp?.playerUid === playerUid){
      items.push({ kind: 'mvp_round_robin', title: 'MVP del Round Robin', seasonLabel, date: s.roundRobinMvp.awardedDate ?? '', teamName: s.roundRobinMvp.teamName, summary: s.roundRobinMvp.summary });
    }
    if(s.finalSeriesMvp?.playerUid === playerUid){
      items.push({ kind: 'mvp_final', title: 'MVP de la Serie Final', seasonLabel, date: s.finalSeriesMvp.awardedDate ?? '', teamName: s.finalSeriesMvp.teamName, summary: s.finalSeriesMvp.summary });
    }
    for(const g of s.goldGloves ?? []){
      if(g.playerUid === playerUid){
        items.push({ kind: 'gold_glove', title: `Guante de Oro (${g.position})`, seasonLabel, date: s.awardedDate ?? '', teamName: g.teamName, summary: g.summary });
      }
    }
  }

  for(const m of state.monthly){
    if(m.batter?.playerUid === playerUid){
      items.push({ kind: 'player_of_month', title: `Jugador del Mes (${m.monthLabel})`, seasonLabel: m.seasonLabel, date: m.date ?? '', teamName: m.batter.teamName, summary: m.batter.summary });
    }
    if(m.pitcher?.playerUid === playerUid){
      items.push({ kind: 'player_of_month', title: `Lanzador del Mes (${m.monthLabel})`, seasonLabel: m.seasonLabel, date: m.date ?? '', teamName: m.pitcher.teamName, summary: m.pitcher.summary });
    }
  }

  for(const w of state.weekly){
    if(w.batter?.playerUid === playerUid){
      items.push({ kind: 'player_of_week', title: 'Jugador de la Semana', seasonLabel: w.seasonLabel, date: w.date ?? '', teamName: w.batter.teamName, summary: w.batter.summary });
    }
    if(w.pitcher?.playerUid === playerUid){
      items.push({ kind: 'player_of_week', title: 'Lanzador de la Semana', seasonLabel: w.seasonLabel, date: w.date ?? '', teamName: w.pitcher.teamName, summary: w.pitcher.summary });
    }
  }

  return items;
}
