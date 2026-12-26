/**
 * Quisqueya Dugout V6 · Bloque 20 · Audio Sintetizado del Estadio (Web Audio API).
 * Cero archivos externos, 100% offline y seguro en entorno Node.
 */

const KEY_MUTED = 'qd_audio_muted';
const KEY_VOLUME = 'qd_audio_volume';

let ctx = null;

function safeStorage() {
  try {
    return typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null;
  } catch {
    return null;
  }
}

export function getAudioSettings() {
  const st = safeStorage();
  const muted = st?.getItem(KEY_MUTED) === '1';
  const rawVol = Number(st?.getItem(KEY_VOLUME));
  const volume = Number.isFinite(rawVol) && rawVol >= 0 && rawVol <= 1 ? rawVol : 0.45;
  return { muted, volume };
}

export function setAudioMuted(muted) {
  const st = safeStorage();
  st?.setItem(KEY_MUTED, muted ? '1' : '0');
  return getAudioSettings();
}

export function setAudioVolume(volume) {
  const v = Math.max(0, Math.min(1, Number(volume) || 0));
  const st = safeStorage();
  st?.setItem(KEY_VOLUME, String(v));
  return getAudioSettings();
}

function getContext() {
  if (ctx) return ctx;
  const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    ctx = new AudioCtx();
    if (ctx.state === 'suspended') ctx.resume?.().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
}

function createNoiseBuffer(audioCtx, durationSec = 0.25) {
  const sampleRate = audioCtx.sampleRate || 44100;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = audioCtx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

export function playSound(type) {
  const { muted, volume } = getAudioSettings();
  if (muted || volume <= 0.01) return false;
  const audioCtx = getContext();
  if (!audioCtx) return false;
  if (audioCtx.state === 'suspended') audioCtx.resume?.().catch(() => {});

  const now = audioCtx.currentTime;
  const master = audioCtx.createGain();
  master.gain.setValueAtTime(volume, now);
  master.connect(audioCtx.destination);

  if (type === 'bat_crack') {
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(175, now + 0.075);
    g.gain.setValueAtTime(0.8, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + 0.095);

    const noise = audioCtx.createBufferSource();
    noise.buffer = createNoiseBuffer(audioCtx, 0.08);
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1900, now);
    const ng = audioCtx.createGain();
    ng.gain.setValueAtTime(0.55, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    noise.connect(filter);
    filter.connect(ng);
    ng.connect(master);
    noise.start(now);
    return true;
  }

  if (type === 'glove_pop') {
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.06);
    g.gain.setValueAtTime(0.55, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + 0.075);
    return true;
  }

  if (type === 'umpire_strike') {
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.setValueAtTime(340, now + 0.06);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + 0.17);
    return true;
  }

  if (type === 'crowd_roar' || type === 'homerun_horn') {
    const dur = type === 'homerun_horn' ? 1.1 : 0.7;
    const noise = audioCtx.createBufferSource();
    noise.buffer = createNoiseBuffer(audioCtx, dur);
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(780, now);
    filter.frequency.linearRampToValueAtTime(1450, now + dur * 0.35);
    filter.frequency.linearRampToValueAtTime(520, now + dur);
    const ng = audioCtx.createGain();
    ng.gain.setValueAtTime(0.02, now);
    ng.gain.linearRampToValueAtTime(0.45, now + 0.15);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(filter);
    filter.connect(ng);
    ng.connect(master);
    noise.start(now);

    if (type === 'homerun_horn') {
      const horn = audioCtx.createOscillator();
      const hg = audioCtx.createGain();
      horn.type = 'sawtooth';
      horn.frequency.setValueAtTime(196, now);
      horn.frequency.setValueAtTime(246.94, now + 0.18);
      hg.gain.setValueAtTime(0.25, now);
      hg.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
      horn.connect(hg);
      hg.connect(master);
      horn.start(now);
      horn.stop(now + 0.88);
    }
    return true;
  }

  if (type === 'replay_review') {
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, now);
    osc.frequency.setValueAtTime(659.25, now + 0.09);
    g.gain.setValueAtTime(0.25, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + 0.25);
    return true;
  }

  return false;
}

export function playSoundForMatchEvent(event) {
  if (!event) return false;
  if (event.type === 'PLATE_APPEARANCE_ENDED') {
    if (event.result === 'HOME_RUN') return playSound('homerun_horn');
    if (['DOUBLE', 'TRIPLE', 'SINGLE'].includes(event.result)) return playSound('crowd_roar');
    if (event.result === 'STRIKEOUT_CALLED' || event.result === 'STRIKEOUT_SWINGING') return playSound('umpire_strike');
    return playSound('bat_crack');
  }
  if (event.type === 'BALL_IN_PLAY') {
    if (event.outcome === 'HOME_RUN') return playSound('homerun_horn');
    return playSound('bat_crack');
  }
  if (event.type === 'PITCH_RESOLVED') {
    if (['FAIR_CONTACT', 'FOUL', 'FOUL_TIP'].includes(event.outcome)) return playSound('bat_crack');
    if (event.outcome === 'CALLED_STRIKE') return playSound('umpire_strike');
    return playSound('glove_pop');
  }
  if (event.type === 'REPLAY_CHALLENGE_RESOLVED') {
    return playSound('replay_review');
  }
  return false;
}
