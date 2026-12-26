/**
 * Quisqueya Dugout V6 · Bloque 20 · Sabermetría Avanzada, Splits y Spray Chart.
 * Módulo puro y determinista (compatible con Node y navegador).
 */
import { buildBoxScore } from '../scoring/box-score.js';

const SABER_CACHE = new WeakMap();

const DEFAULT_LEAGUE = {
  lgOBP: 0.328,
  lgSLG: 0.382,
  lgERA: 3.65,
  lgFIP: 3.65,
  fipConstant: 3.15
};

const HIT_RESULTS = new Set(['SINGLE', 'DOUBLE', 'TRIPLE', 'HOME_RUN']);
const PA_RESULTS = new Set([
  'SINGLE', 'DOUBLE', 'TRIPLE', 'HOME_RUN',
  'OUT', 'BATTED_OUT', 'GROUND_OUT', 'FLY_OUT', 'LINE_OUT', 'INFIELD_FLY',
  'LINE_DOUBLE_PLAY', 'DOUBLE_PLAY', 'TRIPLE_PLAY',
  'FIELDERS_CHOICE', 'FIELDING_ERROR', 'SAC_FLY', 'SAC_BUNT',
  'WALK', 'HBP', 'STRIKEOUT_CALLED', 'STRIKEOUT_SWINGING'
]);

const emptySplitLine = () => ({ PA: 0, AB: 0, H: 0, HR: 0, BB: 0, HBP: 0, SO: 0, SF: 0, TB: 0 });
const emptyPlayerSplits = () => ({
  vsR: emptySplitLine(),
  vsL: emptySplitLine(),
  home: emptySplitLine(),
  away: emptySplitLine(),
  spray: { pull: 0, center: 0, oppo: 0, points: [] }
});

function roundTo(val, digits = 3) {
  if (!Number.isFinite(val)) return null;
  return Number(val.toFixed(digits));
}

function mergeSplitLine(target, src) {
  if (!src) return;
  for (const k of ['PA', 'AB', 'H', 'HR', 'BB', 'HBP', 'SO', 'SF', 'TB']) {
    target[k] += src[k] ?? 0;
  }
}

function calcSplitRates(s) {
  const avg = s.AB ? roundTo(s.H / s.AB, 3) : null;
  const obpDen = s.AB + s.BB + s.HBP + s.SF;
  const obp = obpDen ? roundTo((s.H + s.BB + s.HBP) / obpDen, 3) : null;
  const slg = s.AB ? roundTo(s.TB / s.AB, 3) : null;
  const ops = obp !== null && slg !== null ? roundTo(obp + slg, 3) : null;
  return { ...s, AVG: avg, OBP: obp, SLG: slg, OPS: ops };
}

function classifySprayZone(event, batterHand = 'R') {
  const rawAngle = event.sprayAngle ?? event.battedBall?.angle ?? event.battedBall?.sprayAngle ?? null;
  if (Number.isFinite(rawAngle)) {
    const isLeft = batterHand === 'L';
    if (rawAngle < -14) return isLeft ? 'oppo' : 'pull';
    if (rawAngle > 14) return isLeft ? 'pull' : 'oppo';
    return 'center';
  }
  const seq = Number(event.sequence ?? 1);
  const mod = Math.abs((seq * 17 + (event.result?.length ?? 3) * 7) % 10);
  if (mod <= 3) return 'pull';
  if (mod <= 6) return 'center';
  return 'oppo';
}

function sprayCoordinates(zone, batterHand, result, seed = 1) {
  const isLeft = batterHand === 'L';
  let angleDeg = ((seed * 13) % 24) - 12;
  if (zone === 'pull') angleDeg = isLeft ? 20 + (seed % 20) : -(20 + (seed % 20));
  if (zone === 'oppo') angleDeg = isLeft ? -(20 + (seed % 20)) : 20 + (seed % 20);
  const rad = (angleDeg * Math.PI) / 180;
  let dist = 42 + (seed % 32);
  if (result === 'HOME_RUN') dist = 94 + (seed % 10);
  else if (result === 'TRIPLE') dist = 80 + (seed % 12);
  else if (result === 'DOUBLE') dist = 68 + (seed % 14);
  else if (result === 'SINGLE') dist = 46 + (seed % 18);
  else if (result === 'GROUND_OUT' || result === 'DOUBLE_PLAY') dist = 22 + (seed % 18);
  const x = Math.max(12, Math.min(188, 100 + Math.sin(rad) * dist));
  const y = Math.max(12, Math.min(156, 166 - Math.cos(rad) * dist));
  return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
}

export function extractMatchSplits(match) {
  if (!match) return { batting: {}, pitching: {} };
  if (match.compacted === true && match.compactedSplits && typeof match.compactedSplits === 'object') {
    return match.compactedSplits;
  }
  const batting = Object.create(null);
  const pitching = Object.create(null);
  const hands = new Map();
  for (const side of ['home', 'away']) {
    for (const p of [...(match.teams?.[side]?.initialLineup ?? []), ...(match.teams?.[side]?.lineup ?? []), ...(match.teams?.[side]?.pitchingStaff ?? [])]) {
      if (p?.playerUid) hands.set(p.playerUid, { bats: p.bats ?? p.hand ?? 'R', throws: p.throws ?? 'R' });
    }
  }
  const ensureBat = (uid) => (batting[uid] ??= emptyPlayerSplits());
  const ensurePit = (uid) => (pitching[uid] ??= { vsR: emptySplitLine(), vsL: emptySplitLine(), home: emptySplitLine(), away: emptySplitLine() });

  let activePitcherHome = match.teams?.home?.pitcherUid ?? null;
  let activePitcherAway = match.teams?.away?.pitcherUid ?? null;
  let lastContact = null;

  for (const e of match.events ?? []) {
    if (e.type === 'PITCHER_CHANGED') {
      if (e.teamUid === match.teams?.home?.teamUid) activePitcherHome = e.newPitcherUid;
      else if (e.teamUid === match.teams?.away?.teamUid) activePitcherAway = e.newPitcherUid;
      continue;
    }
    if (e.type === 'BALL_IN_PLAY' || e.type === 'CONTACT_COMPLETED') {
      lastContact = e.contact ?? lastContact;
      continue;
    }
    if (e.type !== 'PLATE_APPEARANCE_ENDED' || !PA_RESULTS.has(e.result)) continue;
    const batterUid = e.batterUid;
    const defSide = e.half === 'TOP' ? 'home' : 'away';
    const batSide = e.half === 'TOP' ? 'away' : 'home';
    const pitcherUid = e.pitcherUid ?? (defSide === 'home' ? activePitcherHome : activePitcherAway);
    if (!batterUid) { lastContact = null; continue; }

    const batHand = e.batterHand ?? hands.get(batterUid)?.bats ?? 'R';
    const pitHand = e.pitcherHand ?? (pitcherUid ? hands.get(pitcherUid)?.throws : null) ?? 'R';
    const res = e.result === 'BATTED_OUT' ? 'OUT' : e.result;
    const isHit = HIT_RESULTS.has(res);
    const isBB = res === 'WALK';
    const isHBP = res === 'HBP';
    const isSF = res === 'SAC_FLY';
    const isSH = res === 'SAC_BUNT';
    const isSO = res === 'STRIKEOUT_CALLED' || res === 'STRIKEOUT_SWINGING';
    const isAB = !isBB && !isHBP && !isSF && !isSH;
    const tb = res === 'HOME_RUN' ? 4 : res === 'TRIPLE' ? 3 : res === 'DOUBLE' ? 2 : res === 'SINGLE' ? 1 : 0;

    const applyTo = (line) => {
      line.PA++;
      if (isAB) line.AB++;
      if (isHit) line.H++;
      if (res === 'HOME_RUN') line.HR++;
      if (isBB) line.BB++;
      if (isHBP) line.HBP++;
      if (isSO) line.SO++;
      if (isSF) line.SF++;
      line.TB += tb;
    };

    const bRec = ensureBat(batterUid);
    applyTo(pitHand === 'L' ? bRec.vsL : bRec.vsR);
    applyTo(batSide === 'home' ? bRec.home : bRec.away);

    if (!isBB && !isHBP && !isSO) {
      const zone = classifySprayZone({ ...e, battedBall: e.battedBall ?? lastContact }, batHand);
      bRec.spray[zone]++;
      if (bRec.spray.points.length < 60) {
        const pt = sprayCoordinates(zone, batHand, res, (e.sequence ?? 1) + bRec.spray.points.length);
        bRec.spray.points.push({ zone, x: pt.x, y: pt.y, result: res, isHit });
      }
    }
    lastContact = null;

    if (pitcherUid) {
      const pRec = ensurePit(pitcherUid);
      applyTo(batHand === 'L' ? pRec.vsL : pRec.vsR);
      applyTo(defSide === 'home' ? pRec.home : pRec.away);
    }
  }
  return { batting, pitching };
}

export function computeAdvancedBattingMetrics(line, league = DEFAULT_LEAGUE) {
  if (!line || !line.PA) {
    return { OPSPlus: null, wOBA: null, BABIP: null, ISO: null, WAR: null };
  }
  const ab = line.AB ?? 0;
  const h = line.H ?? 0;
  const hr = line.HR ?? 0;
  const doubles = line.doubles ?? 0;
  const triples = line.triples ?? 0;
  const singles = line.singles ?? Math.max(0, h - doubles - triples - hr);
  const bb = line.BB ?? 0;
  const ibb = line.IBB ?? 0;
  const ubb = Math.max(0, bb - ibb);
  const hbp = line.HBP ?? 0;
  const sf = line.SF ?? 0;
  const so = line.SO ?? 0;

  const avg = ab ? h / ab : 0;
  const obpDen = ab + bb + hbp + sf;
  const obp = obpDen ? (h + bb + hbp) / obpDen : 0;
  const slg = ab ? (line.TB ?? (singles + 2 * doubles + 3 * triples + 4 * hr)) / ab : 0;
  const iso = ab ? roundTo(slg - avg, 3) : null;

  const babipDen = ab - so - hr + sf;
  const babip = babipDen > 0 ? roundTo((h - hr) / babipDen, 3) : null;

  const wobaDen = ab + ubb + sf + hbp;
  const woba = wobaDen > 0
    ? roundTo((0.69 * ubb + 0.72 * hbp + 0.88 * singles + 1.24 * doubles + 1.56 * triples + 2.00 * hr) / wobaDen, 3)
    : null;

  const lgOBP = league?.lgOBP || DEFAULT_LEAGUE.lgOBP;
  const lgSLG = league?.lgSLG || DEFAULT_LEAGUE.lgSLG;
  const opsPlus = obpDen > 0 && ab > 0 ? Math.round(100 * ((obp / lgOBP) + (slg / lgSLG) - 1)) : null;

  // WAR invernal (escala LIDOM 50 juegos: ~10 carreras por victoria en temporada corta, 1.15 escala wOBA)
  const wRAA = woba !== null ? ((woba - 0.320) / 1.15) * line.PA : 0;
  const replacement = (line.PA / 200) * 1.2;
  const war = line.PA >= 5 ? roundTo((wRAA / 9.5) + replacement, 1) : null;

  return { OPSPlus: opsPlus, wOBA: woba, BABIP: babip, ISO: iso, WAR: war };
}

export function computeAdvancedPitchingMetrics(line, league = DEFAULT_LEAGUE) {
  const outs = line?.outs ?? 0;
  if (!line || outs <= 0) {
    return { FIP: null, ERAPlus: null, K9: null, BB9: null, WHIP: line?.WHIP ?? null, WAR: null };
  }
  const ip = outs / 3;
  const fipConst = league?.fipConstant ?? DEFAULT_LEAGUE.fipConstant;
  const fip = roundTo(((13 * (line.HR ?? 0) + 3 * ((line.BB ?? 0) + (line.HBP ?? 0)) - 2 * (line.SO ?? 0)) / ip) + fipConst, 2);
  const era = line.ERA ?? ((line.ER ?? 0) * 27) / outs;
  const lgERA = league?.lgERA || DEFAULT_LEAGUE.lgERA;
  const eraPlus = era !== null ? Math.round(100 * (lgERA / Math.max(era, 0.50))) : null;
  const k9 = roundTo(((line.SO ?? 0) * 9) / ip, 1);
  const bb9 = roundTo(((line.BB ?? 0) * 9) / ip, 1);
  const whip = line.WHIP ?? roundTo(((line.H ?? 0) + (line.BB ?? 0)) / ip, 2);
  const lgFIP = league?.lgFIP || DEFAULT_LEAGUE.lgFIP;
  const war = outs >= 6 ? roundTo((((lgFIP - fip) / 9) * (ip / 9)) + (ip / 65) * 0.6, 1) : null;
  return { FIP: fip, ERAPlus: eraPlus, K9: k9, BB9: bb9, WHIP: whip, WAR: war };
}

export function careerSabermetrics(career, season = career?.universe?.seasonLabel, phase = 'all') {
  const universe = career?.universe;
  if (!universe) return { league: DEFAULT_LEAGUE, batting: {}, pitching: {}, splits: { batting: {}, pitching: {} } };
  const phaseGames = [];
  if (phase === 'all' || phase === 'regular') {
    for (const g of universe.games ?? []) if (g.season === season) phaseGames.push(g);
  }
  if (phase === 'all' || phase === 'regularTiebreak') {
    phaseGames.push(...(universe.regularClosures?.[season]?.games ?? []));
  }
  if (phase === 'all' || phase === 'roundRobin') {
    phaseGames.push(...(universe.roundRobin?.[season]?.games ?? []));
  }
  if (phase === 'all' || phase === 'roundRobinTiebreak') {
    phaseGames.push(...(universe.roundRobinClosures?.[season]?.games ?? []));
  }
  if (phase === 'all' || phase === 'final') {
    phaseGames.push(...(universe.finalSeries?.[season]?.games ?? []));
  }
  const cacheAnchor = universe.games ?? universe;
  const cacheKey = `${season}:${phase}:${phaseGames.length}`;
  let byKey = SABER_CACHE.get(cacheAnchor);
  if (!byKey) {
    byKey = new Map();
    SABER_CACHE.set(cacheAnchor, byKey);
  }
  if (byKey.has(cacheKey)) return byKey.get(cacheKey);

  const batTotals = Object.create(null);
  const pitTotals = Object.create(null);
  const batSplits = Object.create(null);
  const pitSplits = Object.create(null);

  let lgAB = 0, lgH = 0, lgBB = 0, lgHBP = 0, lgSF = 0, lgTB = 0, lgER = 0, lgOuts = 0;

  for (const entry of phaseGames) {
    const match = entry?.match;
    if (!match) continue;
    const box = buildBoxScore(match);
    for (const side of ['home', 'away']) {
      for (const [uid, b] of Object.entries(box.batting?.[side] ?? {})) {
        const cur = (batTotals[uid] ??= { PA: 0, AB: 0, H: 0, singles: 0, doubles: 0, triples: 0, HR: 0, BB: 0, IBB: 0, HBP: 0, SO: 0, SF: 0, TB: 0 });
        for (const k of Object.keys(cur)) cur[k] += b[k] ?? 0;
        lgAB += b.AB ?? 0; lgH += b.H ?? 0; lgBB += b.BB ?? 0; lgHBP += b.HBP ?? 0; lgSF += b.SF ?? 0; lgTB += b.TB ?? 0;
      }
      for (const [uid, p] of Object.entries(box.pitching?.[side] ?? {})) {
        const cur = (pitTotals[uid] ??= { outs: 0, H: 0, R: 0, ER: 0, BB: 0, SO: 0, HBP: 0, HR: 0 });
        for (const k of Object.keys(cur)) cur[k] += p[k] ?? 0;
        lgER += p.ER ?? 0; lgOuts += p.outs ?? 0;
      }
    }
    const sp = extractMatchSplits(match);
    for (const [uid, bSp] of Object.entries(sp.batting ?? {})) {
      const target = (batSplits[uid] ??= emptyPlayerSplits());
      for (const k of ['vsR', 'vsL', 'home', 'away']) mergeSplitLine(target[k], bSp[k]);
      target.spray.pull += bSp.spray?.pull ?? 0;
      target.spray.center += bSp.spray?.center ?? 0;
      target.spray.oppo += bSp.spray?.oppo ?? 0;
      if (Array.isArray(bSp.spray?.points) && target.spray.points.length < 75) {
        target.spray.points.push(...bSp.spray.points.slice(0, 75 - target.spray.points.length));
      }
    }
    for (const [uid, pSp] of Object.entries(sp.pitching ?? {})) {
      const target = (pitSplits[uid] ??= { vsR: emptySplitLine(), vsL: emptySplitLine(), home: emptySplitLine(), away: emptySplitLine() });
      for (const k of ['vsR', 'vsL', 'home', 'away']) mergeSplitLine(target[k], pSp[k]);
    }
  }

  const lgObpDen = lgAB + lgBB + lgHBP + lgSF;
  const league = {
    lgOBP: lgObpDen > 30 ? (lgH + lgBB + lgHBP) / lgObpDen : DEFAULT_LEAGUE.lgOBP,
    lgSLG: lgAB > 30 ? lgTB / lgAB : DEFAULT_LEAGUE.lgSLG,
    lgERA: lgOuts > 30 ? (lgER * 27) / lgOuts : DEFAULT_LEAGUE.lgERA,
    lgFIP: lgOuts > 30 ? (lgER * 27) / lgOuts : DEFAULT_LEAGUE.lgFIP,
    fipConstant: DEFAULT_LEAGUE.fipConstant
  };

  const batting = Object.create(null);
  for (const [uid, line] of Object.entries(batTotals)) {
    const sp = batSplits[uid] ?? emptyPlayerSplits();
    batting[uid] = {
      ...computeAdvancedBattingMetrics(line, league),
      splits: {
        vsR: calcSplitRates(sp.vsR),
        vsL: calcSplitRates(sp.vsL),
        home: calcSplitRates(sp.home),
        away: calcSplitRates(sp.away)
      },
      spray: sp.spray
    };
  }

  const pitching = Object.create(null);
  for (const [uid, line] of Object.entries(pitTotals)) {
    const sp = pitSplits[uid] ?? { vsR: emptySplitLine(), vsL: emptySplitLine(), home: emptySplitLine(), away: emptySplitLine() };
    pitching[uid] = {
      ...computeAdvancedPitchingMetrics(line, league),
      splits: {
        vsR: calcSplitRates(sp.vsR),
        vsL: calcSplitRates(sp.vsL),
        home: calcSplitRates(sp.home),
        away: calcSplitRates(sp.away)
      }
    };
  }

  const result = { league, batting, pitching };
  byKey.set(cacheKey, result);
  return result;
}

export function renderSprayChartSvg(spray, esc = s => String(s ?? '')) {
  const s = spray ?? { pull: 0, center: 0, oppo: 0, points: [] };
  const total = s.pull + s.center + s.oppo;
  const pct = (n) => total ? `${Math.round((n / total) * 100)}%` : '0%';
  const dots = (s.points ?? []).map(p => {
    const fill = p.result === 'HOME_RUN' ? '#f59e0b' : p.isHit ? '#10b981' : '#94a3b8';
    const r = p.result === 'HOME_RUN' ? 4 : p.isHit ? 3.2 : 2.3;
    return `<circle cx="${p.x}" cy="${p.y}" r="${r}" fill="${fill}" fill-opacity="0.9" stroke="#08121f" stroke-width="0.7"><title>${esc(p.result)} (${esc(p.zone)})</title></circle>`;
  }).join('');
  return `<div class="saber-spray-box">
    <svg viewBox="0 0 200 180" class="saber-spray-svg" role="img" aria-label="Spray Chart de batazos">
      <path d="M100 166 L16 82 A118 118 0 0 1 184 82 Z" fill="#143a26" stroke="#2c6b48" stroke-width="1.5"/>
      <polygon points="100,166 130,136 100,106 70,136" fill="#7a5230" fill-opacity="0.65" stroke="#c89b6c" stroke-width="0.8"/>
      <line x1="100" y1="166" x2="54" y2="34" stroke="rgba(255,255,255,0.16)" stroke-dasharray="3 3"/>
      <line x1="100" y1="166" x2="146" y2="34" stroke="rgba(255,255,255,0.16)" stroke-dasharray="3 3"/>
      ${dots}
    </svg>
    <div class="saber-spray-legend small">
      <span>Pull: <strong>${pct(s.pull)}</strong></span> ·
      <span>Centro: <strong>${pct(s.center)}</strong></span> ·
      <span>Oppo: <strong>${pct(s.oppo)}</strong></span>
    </div>
  </div>`;
}

export function renderSabermetricsPanel(batSaber, pitSaber, esc = s => String(s ?? '')) {
  if (!batSaber && !pitSaber) return '';
  const fmt = (v, d = 3) => v === null || v === undefined ? '—' : typeof v === 'number' && d === 3 ? v.toFixed(3).replace(/^0\./, '.') : String(v);
  const splitRow = (label, sp) => `<tr><td>${esc(label)}</td><td>${sp?.PA ?? 0}</td><td>${fmt(sp?.AVG)}</td><td>${fmt(sp?.OBP)}</td><td>${fmt(sp?.SLG)}</td><td>${fmt(sp?.OPS)}</td></tr>`;

  return `<div class="saber-panel">
    ${batSaber ? `<div class="saber-block">
      <h3>Sabermetría de Bateo</h3>
      <div class="saber-kpi-grid">
        <div class="saber-kpi"><span>OPS+</span><strong>${batSaber.OPSPlus ?? '—'}</strong></div>
        <div class="saber-kpi"><span>wOBA</span><strong>${fmt(batSaber.wOBA)}</strong></div>
        <div class="saber-kpi"><span>BABIP</span><strong>${fmt(batSaber.BABIP)}</strong></div>
        <div class="saber-kpi"><span>ISO</span><strong>${fmt(batSaber.ISO)}</strong></div>
        <div class="saber-kpi"><span>WAR (LIDOM)</span><strong>${batSaber.WAR ?? '—'}</strong></div>
      </div>
      <div class="saber-detail-row">
        <div class="table-wrap"><table class="saber-splits-table">
          <thead><tr><th>Split</th><th>PA</th><th>AVG</th><th>OBP</th><th>SLG</th><th>OPS</th></tr></thead>
          <tbody>
            ${splitRow('vs Lanz. Derecho', batSaber.splits?.vsR)}
            ${splitRow('vs Lanz. Zurdo', batSaber.splits?.vsL)}
            ${splitRow('Como Local', batSaber.splits?.home)}
            ${splitRow('Como Visitante', batSaber.splits?.away)}
          </tbody>
        </table></div>
        ${renderSprayChartSvg(batSaber.spray, esc)}
      </div>
    </div>` : ''}
    ${pitSaber ? `<div class="saber-block">
      <h3>Sabermetría de Pitcheo</h3>
      <div class="saber-kpi-grid">
        <div class="saber-kpi"><span>FIP</span><strong>${pitSaber.FIP !== null ? pitSaber.FIP.toFixed(2) : '—'}</strong></div>
        <div class="saber-kpi"><span>ERA+</span><strong>${pitSaber.ERAPlus ?? '—'}</strong></div>
        <div class="saber-kpi"><span>K/9</span><strong>${pitSaber.K9 ?? '—'}</strong></div>
        <div class="saber-kpi"><span>BB/9</span><strong>${pitSaber.BB9 ?? '—'}</strong></div>
        <div class="saber-kpi"><span>WAR (LIDOM)</span><strong>${pitSaber.WAR ?? '—'}</strong></div>
      </div>
      <div class="table-wrap"><table class="saber-splits-table">
        <thead><tr><th>Split Rival</th><th>PA</th><th>AVG</th><th>OBP</th><th>SLG</th><th>OPS</th></tr></thead>
        <tbody>
          ${splitRow('vs Bat. Derecho', pitSaber.splits?.vsR)}
          ${splitRow('vs Bat. Zurdo', pitSaber.splits?.vsL)}
          ${splitRow('En Casa', pitSaber.splits?.home)}
          ${splitRow('De Visita', pitSaber.splits?.away)}
        </tbody>
      </table></div>
    </div>` : ''}
  </div>`;
}
