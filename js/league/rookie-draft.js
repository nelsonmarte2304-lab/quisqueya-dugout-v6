import {normalizeName} from '../core/identities.js';
import {seasonYear} from './calendar-seasons.js';
import {careerStandings} from './career-games.js';
import {pickOwner} from './draft-picks.js';
import {careerFinalSeries} from './final-series.js';
import {registerRookieReserveContract} from './roster-contracts.js';
import {careerRoundRobin} from './round-robin.js';
import {generateSocialPostsForEvent} from './social-feed.js';
import {PARALLEL_ROSTER_MAX,teamParallelRosterUids} from './parallel-league.js';

export const ROOKIE_DRAFT_ROUNDS = 16;
export const ROOKIE_CLASS_SIZE = 100;

const FIRST_NAMES = [
  'José', 'Carlos', 'Luis', 'Juan', 'Pedro', 'Miguel', 'Rafael', 'Ángel', 'Manuel', 'Ramón',
  'Junior', 'Starling', 'Yordan', 'Ezequiel', 'Félix', 'Cristian', 'Kelvin', 'Brayan', 'Edwin', 'Darío',
  'Ronny', 'Maikel', 'Willy', 'Leody', 'Orelvis', 'Eddy', 'Jasson', 'Roderick', 'Samuel', 'Gabriel',
  'Elly', 'Noelvi', 'Marco', 'Kevin', 'Héctor', 'Víctor', 'Anderson', 'Fernando', 'Franyer', 'Jeimer'
];

const LAST_NAMES = [
  'Martínez', 'Rodríguez', 'Pérez', 'Sánchez', 'Ramírez', 'Gómez', 'Cruz', 'Méndez', 'Almonte', 'De la Cruz',
  'Mercedes', 'Santana', 'Vargas', 'Reyes', 'Polanco', 'Taveras', 'Encarnación', 'Peguero', 'Valdez', 'Rosario',
  'Mejía', 'Tejada', 'Severino', 'Núñez', 'Jiménez', 'Báez', 'Castillo', 'Guerrero', 'Peralta', 'Bautista',
  'Alcantara', 'Abreu', 'De los Santos', 'Marte', 'Caminero', 'Arias', 'Brito', 'Espinal', 'Díaz', 'Peña'
];

const PROVINCES = [
  'San Pedro de Macorís', 'Baní', 'San Cristóbal', 'Santiago', 'La Romana',
  'Santo Domingo', 'Bonao', 'Mao', 'San Francisco de Macorís', 'Higüey',
  'Barahona', 'Puerto Plata', 'Azua', 'Moca', 'Bajos de Haina'
];

const MLB_LEVELS = ['Rookie', 'Clase A', 'Clase A+', 'Doble-A', 'Triple-A'];
const POSITIONS = ['P', 'P', 'P', 'P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];
const SECONDARY_BY_POS = {
  P: [],
  C: ['1B'],
  '1B': ['LF', 'RF'],
  '2B': ['SS', '3B'],
  '3B': ['2B', '1B', 'SS'],
  SS: ['2B', '3B'],
  LF: ['CF', 'RF'],
  CF: ['LF', 'RF'],
  RF: ['LF', 'CF']
};

function hashSeed(str){
  let h = 2166136261;
  const s = String(str ?? '');
  for(let i = 0; i < s.length; i++){
    h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  }
  return (h >>> 0) || 1;
}

function makeRng(seedInput){
  let state = hashSeed(seedInput);
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function clamp(v, min, max){
  return Math.max(min, Math.min(max, Math.round(v)));
}

export function buildRookieDetailedAttributes(source){
  if(!source || typeof source !== 'object') return {};
  const uid = String(source.playerUid ?? source.uid ?? source.name ?? 'rookie');
  const pos = String(source.listedPosition ?? source.position ?? 'OF').toUpperCase();
  const lr = source.legacyRatings ?? {};
  const ovr = clamp(Number(source.ovr ?? lr.ovr ?? 62), 40, 99);
  const pot = clamp(Number(source.potential ?? lr.potential ?? Math.max(ovr + 6, 74)), ovr, 99);
  const rng = makeRng(`${uid}:detailed-attrs`);
  const j = (span = 6) => Math.floor(rng() * (span * 2 + 1)) - span;
  const pick = (base, fallbackDelta = 0, min = 35, max = 95) =>
    clamp(Number.isFinite(base) ? base : (ovr + fallbackDelta + j(6)), min, max);

  if(pos === 'P'){
    const ctl = pick(lr.controlRating, -1);
    const sta = pick(lr.staminaRating, -2);
    const stuff = pick(lr.stuffRating, 2);
    return {
      VEL_PIT: clamp(stuff + j(4), 38, 97),
      MOV: clamp(stuff - 1 + j(5), 38, 96),
      CTL: ctl,
      K9: clamp(stuff + 1 + j(5), 38, 96),
      BB9: clamp(ctl + j(4), 36, 95),
      H9: clamp(ovr + j(5), 38, 95),
      HR9: clamp(ovr - 1 + j(5), 38, 95),
      STA: sta,
      CLT_PIT: clamp(ovr + j(6), 38, 95),
      POT: pot
    };
  }

  const con = pick(lr.contactRating ?? lr.contact, 1);
  const pow = pick(lr.powerRating, -2);
  const fld = pick(lr.fielding, 0);
  const spd = pick(lr.speed, 0);
  const arm = pick(lr.armRating, 0);
  const attrs = {
    CON: con,
    POW: pow,
    DIS: clamp(con - 1 + j(5), 35, 95),
    VIS: clamp(con + j(5), 35, 95),
    CLT_BAT: clamp(ovr + j(6), 35, 95),
    VEL_RUN: spd,
    ROB: clamp(spd - 2 + j(6), 30, 95),
    FLD: fld,
    RNG: clamp(fld + j(5), 35, 95),
    ARM: arm,
    ACC: clamp(Math.round((arm + fld) / 2) + j(4), 35, 95),
    REA: clamp(fld + j(5), 35, 95),
    POT: pot
  };
  if(pos === 'C'){
    attrs.BLK = clamp(fld + 1 + j(4), 38, 95);
    attrs.POP = clamp(arm + j(4), 38, 95);
  }
  return attrs;
}

export function generateDominicanRookieClass(career, draftYear){
  const rng = makeRng(`${career?.careerUid ?? 'car'}:rookie-class:${draftYear}`);
  const existingNames = new Set(Object.values(career?.players ?? {}).map(p => normalizeName(p.name)));
  const prospects = [];
  const jewelCount = 3 + Math.floor(rng() * 3); // 3 a 5 joyas generacionales

  for(let i = 0; i < ROOKIE_CLASS_SIZE; i++){
    let name = '';
    for(let tries = 0; tries < 25; tries++){
      const fn = FIRST_NAMES[Math.floor(rng() * FIRST_NAMES.length)];
      const ln1 = LAST_NAMES[Math.floor(rng() * LAST_NAMES.length)];
      const ln2 = tries > 5 ? ` ${LAST_NAMES[Math.floor(rng() * LAST_NAMES.length)][0]}.` : '';
      const candidate = `${fn} ${ln1}${ln2}`;
      if(!existingNames.has(normalizeName(candidate))){
        name = candidate;
        existingNames.add(normalizeName(candidate));
        break;
      }
    }
    if(!name) name = `Prospecto ${draftYear}-${i + 1}`;

    const tier = i < jewelCount ? 'joya' : i < jewelCount + 36 ? 'balanceado' : 'proyecto';
    const position = POSITIONS[Math.floor(rng() * POSITIONS.length)];
    const age = tier === 'joya' ? 18 + Math.floor(rng() * 3) : 18 + Math.floor(rng() * 5);
    const levelIdx = tier === 'joya'
      ? 2 + Math.floor(rng() * 3)
      : tier === 'balanceado'
        ? 1 + Math.floor(rng() * 3)
        : Math.floor(rng() * 3);
    const level = MLB_LEVELS[Math.min(MLB_LEVELS.length - 1, levelIdx)];
    const province = PROVINCES[Math.floor(rng() * PROVINCES.length)];

    const ovr = tier === 'joya'
      ? 72 + Math.floor(rng() * 8)
      : tier === 'balanceado'
        ? 62 + Math.floor(rng() * 10)
        : 52 + Math.floor(rng() * 11);
    const potential = tier === 'joya'
      ? clamp(Math.max(ovr + 10, 88 + Math.floor(rng() * 9)), ovr, 97)
      : tier === 'balanceado'
        ? clamp(Math.max(ovr + 6, 76 + Math.floor(rng() * 11)), ovr, 88)
        : clamp(Math.max(ovr + 8, 66 + Math.floor(rng() * 17)), ovr, 84);

    const lanzamiento = rng() < (position === 'P' ? 0.28 : 0.14) ? 'Z' : 'D';
    const bateo = position === 'P'
      ? lanzamiento
      : (rng() < 0.14 ? 'A' : rng() < 0.36 ? 'Z' : 'D');
    const secPool = SECONDARY_BY_POS[position] ?? [];
    const posicionesSecundarias = secPool.length && rng() < 0.72
      ? secPool.slice(0, 1 + Math.floor(rng() * secPool.length))
      : [];

    const jitter = () => Math.floor(rng() * 13) - 6;
    const isPitcher = position === 'P';
    const legacyRatings = isPitcher ? {
      age,
      nationality: 'Nativo',
      ovr,
      potential,
      province,
      level,
      controlRating: clamp(ovr + jitter(), 38, 95),
      staminaRating: clamp(ovr - 2 + jitter(), 38, 95),
      stuffRating: clamp(ovr + 3 + jitter(), 40, 96)
    } : {
      age,
      nationality: 'Nativo',
      ovr,
      potential,
      province,
      level,
      contact: clamp(ovr + jitter(), 38, 95),
      contactRating: clamp(ovr + jitter(), 38, 95),
      powerRating: clamp(ovr - 2 + jitter(), 35, 95),
      fielding: clamp(ovr + jitter(), 40, 95),
      speed: clamp(ovr + jitter(), 35, 96),
      armRating: clamp(ovr + jitter(), 40, 95)
    };

    const uid = `rookie_${draftYear}_${String(i + 1).padStart(3, '0')}`;
    const detailedAttributes = buildRookieDetailedAttributes({
      uid,
      position,
      ovr,
      potential,
      legacyRatings
    });

    prospects.push({
      uid,
      name,
      age,
      province,
      level,
      position,
      posicionesSecundarias,
      bateo,
      lanzamiento,
      ovr,
      potential,
      tier,
      legacyRatings,
      detailedAttributes
    });
  }

  return prospects.sort((a, b) => b.ovr - a.ovr || b.potential - a.potential || a.name.localeCompare(b.name, 'es'));
}

export function computeRookieDraftOrder(career){
  const teamUids = Object.keys(career?.teams ?? {});
  if(teamUids.length !== 6) return teamUids;

  const standings = careerStandings(career);
  const regOrder = standings.map(r => r.teamUid);
  const rr = (() => { try { return careerRoundRobin(career); } catch { return null; } })();
  const fin = (() => { try { return careerFinalSeries(career); } catch { return null; } })();

  const order = [];
  const pushUnique = uid => {
    if(uid && teamUids.includes(uid) && !order.includes(uid)) order.push(uid);
  };

  // Eliminados de Serie Regular: 6to lugar escoge #1, 5to escoge #2
  if(rr?.teams?.length === 4){
    const elimReg = regOrder.filter(uid => !rr.teams.includes(uid)).reverse();
    elimReg.forEach(pushUnique);
  }else{
    [...regOrder].reverse().slice(0, 2).forEach(pushUnique);
  }

  // Eliminados del Round Robin: 4to RR escoge #3, 3ro RR escoge #4
  if(rr?.standings?.length){
    const finalists = fin?.finalists ?? [];
    const elimRr = rr.standings.map(r => r.teamUid).filter(uid => !finalists.includes(uid)).reverse();
    elimRr.forEach(pushUnique);
  }

  // Subcampeón escoge #5, Campeón escoge #6
  if(fin?.champion && fin?.finalists?.length === 2){
    const runnerUp = fin.finalists.find(uid => uid !== fin.champion);
    pushUnique(runnerUp);
    pushUnique(fin.champion);
  }

  for(const uid of [...regOrder].reverse()){
    pushUnique(uid);
  }
  for(const uid of teamUids){
    pushUnique(uid);
  }
  return order.slice(0, 6);
}

export function rookieContractTermsForPick(prospect, round, draftYear){
  const sevenYears = round <= 5 || (prospect?.age ?? 20) <= 19 || ['Rookie', 'Clase A'].includes(prospect?.level);
  const seasonCount = sevenYears ? 7 : 6;
  const perSeasonPesos = round <= 2 ? 210000 : round <= 6 ? 180000 : 150000;
  return { year: draftYear, seasonCount, perSeasonPesos };
}

function seasonDraftMap(career){
  return career?.universe?.careerRookieDrafts ?? {};
}

export function activeRookieDraftYear(career){
  const y = seasonYear(career?.universe?.seasonLabel);
  if(y === null) return null;
  const startedYears = Object.keys(seasonDraftMap(career)).map(Number).filter(Number.isFinite).sort((a, b) => b - a);
  if(startedYears.length && startedYears[0] >= y) return startedYears[0];
  const fin = (() => { try { return careerFinalSeries(career); } catch { return null; } })();
  return fin?.champion ? y + 1 : y;
}

export function startCareerRookieDraft(career, draftYear = activeRookieDraftYear(career)){
  if(!career?.universe || !draftYear) throw Error('No hay temporada activa para iniciar el Draft de Novatos.');
  const existing = seasonDraftMap(career)[draftYear];
  if(existing?.started) return career;
  const order = computeRookieDraftOrder(career);
  const prospects = generateDominicanRookieClass(career, draftYear);
  const draft = {
    year: draftYear,
    order,
    rounds: ROOKIE_DRAFT_ROUNDS,
    prospects,
    picks: [],
    started: true,
    complete: false
  };
  return {
    ...career,
    universe: {
      ...career.universe,
      careerRookieDrafts: { ...seasonDraftMap(career), [draftYear]: draft }
    }
  };
}

export function buildRookieScoutingReport(career, draft, teamUid){
  const picked = new Set((draft?.picks ?? []).map(p => p.playerUid));
  const available = (draft?.prospects ?? []).filter(p => !picked.has(p.uid));
  const top10 = [...available]
    .sort((a, b) => (b.ovr * 0.55 + b.potential * 0.45) - (a.ovr * 0.55 + a.potential * 0.45))
    .slice(0, 10);

  const team = career?.teams?.[teamUid];
  const counts = { P: 0, C: 0, IF: 0, OF: 0 };
  for(const uid of team?.candidatePlayerUids ?? []){
    const pos = career.players?.[uid]?.listedPosition;
    if(pos === 'P') counts.P++;
    else if(pos === 'C') counts.C++;
    else if(['1B', '2B', '3B', 'SS'].includes(pos)) counts.IF++;
    else if(['LF', 'CF', 'RF'].includes(pos)) counts.OF++;
  }
  const targets = { P: 18, C: 4, IF: 10, OF: 8 };
  const teamNeeds = Object.entries(counts)
    .map(([group, count]) => ({ group, count, target: targets[group], gap: targets[group] - count }))
    .sort((a, b) => b.gap - a.gap);

  return { top10, teamNeeds };
}

export function careerRookieDraftView(career, draftYear = activeRookieDraftYear(career)){
  if(!career?.universe || !draftYear) return null;
  const draft = seasonDraftMap(career)[draftYear];
  if(!draft) return { year: draftYear, started: false, complete: false, order: computeRookieDraftOrder(career), picks: [], prospects: [], available: [] };
  const totalPicks = draft.order.length * draft.rounds;
  const pickedSet = new Set(draft.picks.map(p => p.playerUid));
  const available = draft.prospects.filter(p => !pickedSet.has(p.uid));
  const pickIndex = draft.picks.length;
  const complete = pickIndex >= totalPicks || available.length === 0;
  const round = Math.min(draft.rounds, Math.floor(pickIndex / draft.order.length) + 1);
  const originTeamUid = complete ? null : draft.order[pickIndex % draft.order.length];
  const turnTeamUid = complete ? null : pickOwner(career, draftYear, round, originTeamUid);
  const schedule = Array.from({ length: totalPicks }, (_, i) => {
    const slotRound = Math.floor(i / draft.order.length) + 1;
    const slotOriginUid = draft.order[i % draft.order.length];
    const ownerTeamUid = pickOwner(career, draftYear, slotRound, slotOriginUid);
    return {
      pick: i + 1,
      round: slotRound,
      originTeamUid: slotOriginUid,
      ownerTeamUid,
      completed: i < draft.picks.length,
      onClock: !complete && i === pickIndex,
      pickEntry: draft.picks[i] ?? null
    };
  });
  const teamColumns = draft.order.map(teamUid => ({
    teamUid,
    picks: draft.picks.filter(p => p.teamUid === teamUid)
  }));
  return {
    ...draft,
    available,
    complete,
    round,
    pickNumber: pickIndex + 1,
    totalPicks,
    originTeamUid,
    turnTeamUid,
    schedule,
    teamColumns,
    scouting: buildRookieScoutingReport(career, draft, career.manager?.currentTeamUid)
  };
}

function applyRookiePick(career, draftYear, teamUid, prospectUid){
  const draft = seasonDraftMap(career)[draftYear];
  const prospect = draft?.prospects.find(p => p.uid === prospectUid);
  if(!draft || !prospect) throw Error('Prospecto no encontrado en el Draft de Novatos.');
  const pickIndex = draft.picks.length;
  const round = Math.floor(pickIndex / draft.order.length) + 1;
  const pickNumber = pickIndex + 1;
  const originTeamUid = draft.order[pickIndex % draft.order.length];
  const terms = rookieContractTermsForPick(prospect, round, draftYear);
  const playerObj = {
    playerUid: prospect.uid,
    name: prospect.name,
    sourceTeamId: null,
    listedPosition: prospect.position,
    bateo: prospect.bateo,
    lanzamiento: prospect.lanzamiento,
    posicionesSecundarias: prospect.posicionesSecundarias,
    type: 'NOVATO_DRAFT',
    rookieProfile: {
      draftYear,
      round,
      pick: pickNumber,
      province: prospect.province,
      level: prospect.level,
      ovr: prospect.ovr,
      potential: prospect.potential,
      tier: prospect.tier
    },
    legacyRatings: prospect.legacyRatings,
    detailedAttributes: prospect.detailedAttributes ?? buildRookieDetailedAttributes(prospect),
    careerRatings: null,
    effectiveRatings: null,
    rolContrato: 'prospecto',
    status: 'ACTIVO',
    retired: false
  };

  const team = career.teams[teamUid];
  const pickEntry = {
    pick: pickNumber,
    round,
    teamUid,
    originTeamUid,
    playerUid: prospect.uid,
    playerName: prospect.name,
    position: prospect.position,
    province: prospect.province,
    level: prospect.level,
    ovr: prospect.ovr,
    potential: prospect.potential,
    seasonCount: terms.seasonCount
  };
  const nextPicks = [...draft.picks, pickEntry];
  const complete = nextPicks.length >= draft.order.length * draft.rounds || nextPicks.length >= draft.prospects.length;
  const nextDraft = { ...draft, picks: nextPicks, complete };
  const signingEntry = {
    playerUid: prospect.uid,
    teamUid,
    year: draftYear,
    round,
    pick: pickNumber,
    seasonCount: terms.seasonCount
  };

  const currentParallel = teamParallelRosterUids(team);
  const nextParallel = currentParallel.length < PARALLEL_ROSTER_MAX && !currentParallel.includes(prospect.uid)
    ? [...currentParallel, prospect.uid]
    : currentParallel;

  let next = {
    ...career,
    players: { ...career.players, [prospect.uid]: playerObj },
    teams: {
      ...career.teams,
      [teamUid]: {
        ...team,
        candidatePlayerUids: [...team.candidatePlayerUids, prospect.uid],
        parallelRosterUids: nextParallel
      }
    },
    universe: {
      ...career.universe,
      careerRookieDrafts: { ...seasonDraftMap(career), [draftYear]: nextDraft },
      rookieDraftSignings: [...(career.universe.rookieDraftSignings ?? []), signingEntry]
    }
  };

  next = registerRookieReserveContract(next, teamUid, prospect.uid, terms);

  if(round === 1 || prospect.tier === 'joya'){
    const date = `${draftYear}-09-15`;
    const teamName = career.teams[teamUid]?.name ?? teamUid;
    const prevReports = next.universe.pressCenter?.tradeReports ?? [];
    const report = {
      id: `press_rookie_${draftYear}_${pickNumber}`,
      date,
      kicker: `Draft de Novatos ${draftYear} · Ronda ${round}`,
      headline: `${teamName} selecciona a ${prospect.name} (${prospect.position}, ${prospect.province}) con el pick #${pickNumber}`,
      summary: `Control contractual de ${terms.seasonCount} años · Nivel ${prospect.level} · OVR ${prospect.ovr} / Potencial ${prospect.potential}.`
    };
    next = {
      ...next,
      universe: {
        ...next.universe,
        pressCenter: {
          ...(next.universe.pressCenter ?? {}),
          tradeReports: [report, ...prevReports].slice(0, 30)
        }
      }
    };
    next = generateSocialPostsForEvent(next, {
      type: 'rookieDraft',
      date,
      rookieDraft: {
        draftYear,
        round,
        pick: pickNumber,
        teamUid,
        playerUid: prospect.uid,
        playerName: prospect.name,
        position: prospect.position,
        province: prospect.province,
        seasonCount: terms.seasonCount
      }
    });
  }

  return next;
}

function chooseAiRookieProspect(career, draft, teamUid){
  const picked = new Set(draft.picks.map(p => p.playerUid));
  const available = draft.prospects.filter(p => !picked.has(p.uid));
  if(!available.length) return null;
  const scouting = buildRookieScoutingReport(career, draft, teamUid);
  const topNeedGroup = scouting.teamNeeds[0]?.group;
  const scored = available.map(p => {
    const posGroup = p.position === 'P' ? 'P' : p.position === 'C' ? 'C' : ['1B', '2B', '3B', 'SS'].includes(p.position) ? 'IF' : 'OF';
    const needBonus = posGroup === topNeedGroup ? 4 : 0;
    return { p, score: p.ovr * 0.55 + p.potential * 0.45 + needBonus };
  }).sort((a, b) => b.score - a.score || a.p.uid.localeCompare(b.p.uid));
  return scored[0].p;
}

export function makeCareerRookiePick(career, prospectUid, draftYear = activeRookieDraftYear(career)){
  const view = careerRookieDraftView(career, draftYear);
  if(!view?.started || view.complete) throw Error('El Draft de Novatos no está activo.');
  if(view.turnTeamUid !== career.manager?.currentTeamUid) throw Error('Espera el turno de tu franquicia.');
  if(!view.available.some(p => p.uid === prospectUid)) throw Error('Ese prospecto ya fue seleccionado.');
  return applyRookiePick(career, draftYear, view.turnTeamUid, prospectUid);
}

export function simulateCareerRookieOnePick(career, draftYear = activeRookieDraftYear(career), { allowUserAuto = false } = {}){
  const view = careerRookieDraftView(career, draftYear);
  if(!view?.started) throw Error('Inicia el Draft de Novatos primero.');
  if(view.complete) return career;
  const ownUid = career.manager?.currentTeamUid;
  const ownUnemployed = Boolean(career.universe?.board?.fired || career.manager?.unemployed);
  if(!allowUserAuto && !ownUnemployed && view.turnTeamUid === ownUid){
    throw Error('El turno actual corresponde a tu franquicia.');
  }
  const pick = chooseAiRookieProspect(career, view, view.turnTeamUid);
  if(!pick) return career;
  return applyRookiePick(career, draftYear, view.turnTeamUid, pick.uid);
}

export function simulateCareerRookieUntilUserTurn(career, draftYear = activeRookieDraftYear(career)){
  let next = career;
  let view = careerRookieDraftView(next, draftYear);
  if(!view?.started) throw Error('Inicia el Draft de Novatos primero.');
  const ownUid = next.manager?.currentTeamUid;
  const ownUnemployed = Boolean(next.universe?.board?.fired || next.manager?.unemployed);
  while(view && !view.complete && (ownUnemployed || view.turnTeamUid !== ownUid)){
    const pick = chooseAiRookieProspect(next, view, view.turnTeamUid);
    if(!pick) break;
    next = applyRookiePick(next, draftYear, view.turnTeamUid, pick.uid);
    view = careerRookieDraftView(next, draftYear);
  }
  return next;
}

export function simulateCareerRookieRound(career, draftYear = activeRookieDraftYear(career), { autoPickUser = true } = {}){
  let next = career;
  let view = careerRookieDraftView(next, draftYear);
  if(!view?.started) throw Error('Inicia el Draft de Novatos primero.');
  if(view.complete) return next;
  const targetRound = view.round;
  const ownUid = next.manager?.currentTeamUid;
  const ownUnemployed = Boolean(next.universe?.board?.fired || next.manager?.unemployed);
  while(view && !view.complete && view.round === targetRound){
    if(!autoPickUser && !ownUnemployed && view.turnTeamUid === ownUid) break;
    const pick = chooseAiRookieProspect(next, view, view.turnTeamUid);
    if(!pick) break;
    next = applyRookiePick(next, draftYear, view.turnTeamUid, pick.uid);
    view = careerRookieDraftView(next, draftYear);
  }
  return next;
}

export function delegateCareerRookieDraft(career, draftYear = activeRookieDraftYear(career)){
  let next = career;
  let view = careerRookieDraftView(next, draftYear);
  if(!view?.started) throw Error('Inicia el Draft de Novatos primero.');
  while(view && !view.complete){
    const pick = chooseAiRookieProspect(next, view, view.turnTeamUid);
    if(!pick) break;
    next = applyRookiePick(next, draftYear, view.turnTeamUid, pick.uid);
    view = careerRookieDraftView(next, draftYear);
  }
  return next;
}

export const simulateCareerRookieComplete = delegateCareerRookieDraft;

export function validatedRookieDraftSignings(state, catalog){
  const entries = state.universe?.rookieDraftSignings;
  const issue = { code: 'ROOKIE_DRAFT_SIGNINGS', message: 'Las selecciones del Draft de Novatos son inválidas.' };
  const owners = new Map();
  const baseUids = new Set(catalog.players.map(p => p.playerUid));
  const teams = new Set(catalog.teams.map(t => t.teamUid));
  if(entries !== undefined && !Array.isArray(entries)) return { issue };

  for(const entry of entries ?? []){
    if(!entry || typeof entry !== 'object' || Array.isArray(entry)
      || !['playerUid', 'teamUid', 'year', 'seasonCount'].every(k => Object.hasOwn(entry, k))){
      return { issue };
    }
    const { playerUid, teamUid, seasonCount } = entry;
    if(baseUids.has(playerUid) || owners.has(playerUid) || !teams.has(teamUid)
      || ![6, 7].includes(seasonCount) || !Object.hasOwn(state.players, playerUid)){
      return { issue };
    }
    owners.set(playerUid, teamUid);
  }
  return { owners };
}
