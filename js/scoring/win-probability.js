/**
 * Quisqueya Dugout V6 · Bloque 20 · Win Probability & WPA.
 * Cálculo determinista de probabilidad de victoria en vivo y post-partido.
 */

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

export function estimateHomeWinProbability({
  inning = 1,
  half = 'TOP',
  outs = 0,
  bases = {},
  scoreDiff = 0,
  regulationInnings = 9
} = {}) {
  const baseValue = (bases?.first ? 0.26 : 0) + (bases?.second ? 0.42 : 0) + (bases?.third ? 0.62 : 0);
  const outDiscount = outs === 0 ? 1 : outs === 1 ? 0.68 : 0.35;
  const expectedRunsRemainingHalf = baseValue * outDiscount;

  const isTop = half === 'TOP';
  const effectiveDiff = isTop
    ? scoreDiff - expectedRunsRemainingHalf * 0.55
    : scoreDiff + expectedRunsRemainingHalf * 0.72;

  const inningsRemaining = Math.max(
    0.15,
    (regulationInnings - Math.min(inning, regulationInnings)) + (isTop ? 0.85 : 0.42) - outs * 0.11
  );
  const scale = 0.42 + 0.24 * Math.sqrt(inningsRemaining);
  const homeAdvantage = 0.12 * (inningsRemaining / Math.max(1, regulationInnings));
  const z = (effectiveDiff + homeAdvantage) / scale;
  const prob = 1 / (1 + Math.exp(-z));
  return Number(clamp(prob, 0.01, 0.99).toFixed(3));
}

export function computeMatchWinProbability(match) {
  if (!match) {
    return { timeline: [{ seq: 0, inning: 1, half: 'TOP', label: 'Inicio', homeWinProb: 0.52 }], currentHomeWinProb: 0.52, maxSwing: 0 };
  }
  if (match.compacted === true && match.compactedWinProb && typeof match.compactedWinProb === 'object') {
    return match.compactedWinProb;
  }

  const reg = match.rules?.regulationInnings ?? 9;
  const timeline = [{ seq: 0, inning: 1, half: 'TOP', label: '1▲', homeWinProb: estimateHomeWinProbability({ inning: 1, half: 'TOP', outs: 0, bases: {}, scoreDiff: 0, regulationInnings: reg }) }];

  let scoreHome = 0;
  let scoreAway = 0;
  let outs = 0;
  let inning = 1;
  let half = 'TOP';
  let maxSwing = 0;

  for (const ev of match.events ?? []) {
    if (ev.type === 'HALF_STARTED') {
      inning = ev.inning ?? inning;
      half = ev.half ?? half;
      outs = 0;
    } else if (ev.type === 'OUT_RECORDED') {
      outs = Math.min(3, outs + 1);
    } else if (ev.type === 'RUN_SCORED') {
      if (ev.half === 'TOP') scoreAway++;
      else scoreHome++;
    } else if (ev.type === 'PLATE_APPEARANCE_ENDED' || ev.type === 'HALF_FINISHED' || ev.type === 'MATCH_FINISHED') {
      const prob = ev.type === 'MATCH_FINISHED'
        ? (ev.winner === 'home' ? 1 : 0)
        : estimateHomeWinProbability({
            inning: ev.inning ?? inning,
            half: ev.half ?? half,
            outs,
            bases: {},
            scoreDiff: scoreHome - scoreAway,
            regulationInnings: reg
          });
      const prev = timeline.at(-1)?.homeWinProb ?? 0.5;
      const swing = Math.abs(prob - prev);
      if (swing > maxSwing) maxSwing = Number(swing.toFixed(3));
      const arrow = (ev.half ?? half) === 'TOP' ? '▲' : '▼';
      timeline.push({
        seq: ev.sequence ?? timeline.length,
        inning: ev.inning ?? inning,
        half: ev.half ?? half,
        label: ev.type === 'MATCH_FINISHED' ? 'Final' : `${ev.inning ?? inning}${arrow}`,
        homeWinProb: prob
      });
    }
  }

  let currentHomeWinProb = timeline.at(-1)?.homeWinProb ?? 0.52;
  if (match.status === 'FINISHED') {
    currentHomeWinProb = match.winner === 'home' ? 1 : 0;
  } else if (match.status === 'IN_PROGRESS') {
    currentHomeWinProb = estimateHomeWinProbability({
      inning: match.inning,
      half: match.half,
      outs: match.outs,
      bases: match.bases,
      scoreDiff: (match.score?.home ?? 0) - (match.score?.away ?? 0),
      regulationInnings: reg
    });
  }

  return { timeline, currentHomeWinProb, maxSwing };
}

export function extractCompactWinProb(match) {
  const full = computeMatchWinProbability(match);
  const step = Math.max(1, Math.floor(full.timeline.length / 28));
  const sampled = full.timeline.filter((_, i) => i === 0 || i === full.timeline.length - 1 || i % step === 0);
  return {
    timeline: sampled,
    currentHomeWinProb: full.currentHomeWinProb,
    maxSwing: full.maxSwing
  };
}

export function renderWinProbabilityChart(winProbData, homeShort = 'LOC', awayShort = 'VIS', esc = s => String(s ?? '')) {
  const data = winProbData ?? { timeline: [{ label: '1▲', homeWinProb: 0.52 }], currentHomeWinProb: 0.52 };
  const pts = data.timeline?.length ? data.timeline : [{ label: '1▲', homeWinProb: 0.52 }];
  const w = 320;
  const h = 92;
  const padX = 8;
  const padY = 8;
  const usableW = w - padX * 2;
  const usableH = h - padY * 2;

  const coords = pts.map((p, idx) => {
    const x = pts.length === 1 ? w / 2 : padX + (idx / (pts.length - 1)) * usableW;
    const y = padY + (1 - clamp(p.homeWinProb, 0, 1)) * usableH;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const polyline = coords.join(' ');
  const homePct = Math.round(clamp(data.currentHomeWinProb ?? 0.5, 0, 1) * 100);
  const awayPct = 100 - homePct;

  return `<div class="wpa-card" aria-label="Probabilidad de Victoria">
    <div class="wpa-head">
      <span class="wpa-team">${esc(awayShort)} <strong>${awayPct}%</strong></span>
      <span class="wpa-title">WIN PROBABILITY</span>
      <span class="wpa-team">${esc(homeShort)} <strong>${homePct}%</strong></span>
    </div>
    <svg viewBox="0 0 ${w} ${h}" class="wpa-svg" role="img" aria-label="Gráfica de probabilidad de victoria">
      <line x1="${padX}" y1="${h / 2}" x2="${w - padX}" y2="${h / 2}" stroke="rgba(148,163,184,0.35)" stroke-dasharray="3 3" stroke-width="1"/>
      <polyline fill="none" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" points="${polyline}"/>
    </svg>
  </div>`;
}
