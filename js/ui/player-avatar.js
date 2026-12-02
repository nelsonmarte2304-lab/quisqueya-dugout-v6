import {DEFAULT_PLAYER_PHOTOS} from './player-photos-data.js';

const storageKey = 'quisqueya.player-photos.v1';
const imageTypes = ['image/png', 'image/jpeg', 'image/webp'];
const photoDataPattern = /^(?:data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/]+={0,2}|\.\/assets\/players\/[a-z0-9_.-]+\.(png|jpg|jpeg|webp))$/;

const TEAM_COLORS = Object.freeze({
  team_licey: { primary: '#1d4ed8', cap: '#0f2f7f', trim: '#93c5fd', short: 'L' },
  licey: { primary: '#1d4ed8', cap: '#0f2f7f', trim: '#93c5fd', short: 'L' },
  team_aguilas: { primary: '#d97706', cap: '#92400e', trim: '#fde047', short: 'AC' },
  aguilas: { primary: '#d97706', cap: '#92400e', trim: '#fde047', short: 'AC' },
  team_escogido: { primary: '#dc2626', cap: '#7f1d1d', trim: '#fca5a5', short: 'E' },
  escogido: { primary: '#dc2626', cap: '#7f1d1d', trim: '#fca5a5', short: 'E' },
  team_estrellas: { primary: '#059669', cap: '#064e3b', trim: '#6ee7b7', short: 'EO' },
  estrellas: { primary: '#059669', cap: '#064e3b', trim: '#6ee7b7', short: 'EO' },
  team_toros: { primary: '#ea580c', cap: '#9a3412', trim: '#fed7aa', short: 'T' },
  toros: { primary: '#ea580c', cap: '#9a3412', trim: '#fed7aa', short: 'T' },
  team_gigantes: { primary: '#881337', cap: '#4c0519', trim: '#fbbf24', short: 'G' },
  gigantes: { primary: '#881337', cap: '#4c0519', trim: '#fbbf24', short: 'G' }
});

const SKIN_TONES = ['#f3cfb3', '#e0b08a', '#c68b59', '#9f6840', '#7c4b2b', '#5a341d'];
const HAIR_COLORS = ['#18181b', '#2d1e17', '#4a3222', '#1f2937'];

function hashSeed(text){
  let h = 2166136261;
  const str = String(text ?? 'qd');
  for(let i = 0; i < str.length; i++){
    h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  }
  return (h >>> 0) || 1;
}

function readStoredPlayerPhotos(){
  try{
    const data = JSON.parse(globalThis.window?.localStorage.getItem(storageKey) ?? '{}');
    return Object.fromEntries(Object.entries(data).filter(([key, value]) =>
      typeof key === 'string' && key.length > 0 && typeof value === 'string' && photoDataPattern.test(value)
    ));
  }catch{
    return {};
  }
}

export function readPlayerPhotos(){
  return { ...DEFAULT_PLAYER_PHOTOS, ...readStoredPlayerPhotos() };
}

export async function loadPlayerPhoto(file){
  if(!imageTypes.includes(file.type) || file.size > 5 * 1024 * 1024){
    throw Error('Elige una foto PNG, JPG o WebP de hasta 5 MB.');
  }
  const image = await createImageBitmap(file).catch(() => { throw Error('No pudimos abrir la imagen seleccionada.'); });
  try{
    const scale = Math.min(1, 256 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/webp', 0.88);
    if(!photoDataPattern.test(data)) throw Error('No pudimos procesar la foto del jugador.');
    return data;
  }finally{
    image.close();
  }
}

export function setPlayerPhoto(playerUid, data){
  const photos = readStoredPlayerPhotos();
  if(data === null) delete photos[playerUid];
  else photos[playerUid] = data;
  try{
    globalThis.window?.localStorage?.setItem(storageKey, JSON.stringify(photos));
  }catch{
    throw Error('Espacio de almacenamiento del navegador lleno. Elimina alguna foto anterior antes de subir una nueva.');
  }
  return { ...DEFAULT_PLAYER_PHOTOS, ...photos };
}

export function extractMlbId(player){
  const raw = player?.mlbId ?? player?.legacyRatings?.mlbId ?? player?.externalIds?.mlbId;
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export function mlbHeadshotUrl(mlbId){
  return `https://img.mlbstatic.com/mlb-photos/image/upload/d_people:generic:headshot:67:current.png/w_213,q_auto:best/v1/people/${mlbId}/headshot/67/current`;
}

export function generatePlayerSvgAvatar(player, teamUid = '', { extraClass = '' } = {}){
  const uid = player?.playerUid ?? player?.name ?? 'qd';
  const seed = hashSeed(uid);
  const skin = SKIN_TONES[seed % SKIN_TONES.length];
  const hair = HAIR_COLORS[(seed >>> 3) % HAIR_COLORS.length];
  const beardStyle = (seed >>> 5) % 5; // 0: limpio, 1: candado, 2: barba corta, 3: bigote, 4: barba completa
  const colors = TEAM_COLORS[teamUid] ?? TEAM_COLORS[player?.sourceTeamId] ?? { primary: '#1e3a8a', cap: '#0f172a', trim: '#60a5fa', short: 'QD' };

  const beardSvg = beardStyle === 1
    ? `<path d="M51 64 Q60 72 69 64 L66 72 Q60 76 54 72 Z" fill="${hair}" opacity="0.88"/>`
    : beardStyle === 2
      ? `<path d="M44 55 Q46 74 60 75 Q74 74 76 55 Q70 67 60 67 Q50 67 44 55 Z" fill="${hair}" opacity="0.72"/>`
      : beardStyle === 3
        ? `<path d="M51 60 Q60 57 69 60 Q64 63 60 62 Q56 63 51 60 Z" fill="${hair}" opacity="0.9"/>`
        : beardStyle === 4
          ? `<path d="M43 52 Q44 77 60 78 Q76 77 77 52 Q71 64 60 64 Q49 64 43 52 Z" fill="${hair}" opacity="0.9"/>`
          : '';

  const cls = ['player-avatar-svg', extraClass].filter(Boolean).join(' ');
  return `<svg class="${cls}" viewBox="0 0 120 120" aria-hidden="true">
    <defs>
      <linearGradient id="qdBg_${seed}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#0f172a"/>
        <stop offset="100%" stop-color="#1e293b"/>
      </linearGradient>
    </defs>
    <rect width="120" height="120" rx="18" fill="url(#qdBg_${seed})"/>
    <path d="M18 120 C22 92, 40 84, 60 84 C80 84, 98 92, 102 120 Z" fill="${colors.primary}"/>
    <path d="M48 84 L60 98 L72 84" fill="none" stroke="${colors.trim}" stroke-width="3" stroke-linecap="round"/>
    <rect x="52" y="71" width="16" height="17" rx="6" fill="${skin}"/>
    <ellipse cx="60" cy="52" rx="18" ry="21" fill="${skin}"/>
    <circle cx="53" cy="50" r="2.2" fill="#0f172a"/>
    <circle cx="67" cy="50" r="2.2" fill="#0f172a"/>
    <path d="M55 63 Q60 66 65 63" fill="none" stroke="#3f2718" stroke-width="1.8" stroke-linecap="round"/>
    ${beardSvg}
    <path d="M41 42 C41 25, 79 25, 79 42 Z" fill="${colors.cap}"/>
    <path d="M38 41 Q60 36 86 43 Q62 46 38 41 Z" fill="${colors.trim}"/>
    <text x="60" y="37" text-anchor="middle" font-size="11" font-weight="900" fill="${colors.trim}" font-family="sans-serif">${colors.short}</text>
  </svg>`;
}

export function renderPlayerAvatar({ player, teamUid = '', photos = {}, size = 'md', extraSvgClass = '' } = {}, esc = x => String(x ?? '')){
  const uid = player?.playerUid ?? '';
  const name = player?.name ?? 'Pelotero';
  const customUrl = photos?.[uid] ?? DEFAULT_PLAYER_PHOTOS[uid] ?? (typeof player?.customPhotoUrl === 'string' ? player.customPhotoUrl : '');

  if(customUrl){
    return `<div class="player-avatar size-${size}" data-avatar-tier="custom">
      <img class="player-avatar-img" draggable="false" src="${esc(customUrl)}" alt="Retrato de ${esc(name)}">
      ${extraSvgClass ? `<span class="player-avatar-compat ${esc(extraSvgClass)}" aria-hidden="true" hidden></span>` : ''}
    </div>`;
  }

  const mlbId = extractMlbId(player);
  const svg = generatePlayerSvgAvatar(player, teamUid, { extraClass: extraSvgClass });
  if(mlbId){
    return `<div class="player-avatar size-${size}" data-avatar-tier="mlb">
      <img class="player-avatar-img" draggable="false" src="${esc(mlbHeadshotUrl(mlbId))}" alt="Retrato de ${esc(name)}" loading="lazy"
        onerror="this.hidden=true;if(this.nextElementSibling)this.nextElementSibling.hidden=false;">
      <span class="player-avatar-fallback" hidden>${svg}</span>
    </div>`;
  }

  return `<div class="player-avatar size-${size}" data-avatar-tier="svg">${svg}</div>`;
}
