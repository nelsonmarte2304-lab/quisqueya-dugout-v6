import {DOMINICAN_MEDIA_OUTLETS,LIDOM_X_PROFILES,mediaOutletById,mediaOutletByName,xProfileById} from '../league/media-ecosystem.js';

const STORAGE_KEY = 'quisqueya.media-avatars.v1';
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const DATA_URL_RE = /^(?:data:image\/(webp|png);base64,[A-Za-z0-9+/]+={0,2}|\.\/assets\/(?:logos|media)\/[a-z0-9_.-]+\.(png|jpg|jpeg|webp))$/;

const DEFAULT_MEDIA_AVATARS = Object.freeze({
  cdn_deportes: './assets/media/cdn_deportes.png',
  diario_libre: './assets/media/diario_libre.png',
  el_caribe: './assets/media/el_caribe.png',
  el_caribe_deportes: './assets/media/el_caribe.png',
  el_nuevo_diario: './assets/media/el_nuevo_diario.jpg',
  espn_deportes: './assets/media/espn_deportes.png',
  listin_diario: './assets/media/listin_diario.jpg',
  periodico_hoy: './assets/media/periodico_hoy.jpg',
  pio_deportes: './assets/media/pio_deportes.png',
  z101_digital: './assets/media/z101_digital.jpg',
  antonio_puesan: './assets/media/antonio_puesan.jpg',
  el_fanatico_rd: './assets/media/el_fanatico_rd.jpg',
  enrique_rojas: './assets/media/enrique_rojas.jpg',
  junior_matrille: './assets/media/junior_matrille.jpg',
  luichy_sanchez: './assets/media/luichy_sanchez.jpeg',
  mike_deportes: './assets/media/mike_deportes.jpg',
  orlando_mendez: './assets/media/orlando_mendez.jpg',
  sussy_jimenez: './assets/media/sussy_jimenez.jpg',
  tenchy_rod: './assets/media/tenchy_rod.jpg',
  vian_araujo: './assets/media/vian_araujo.jpg',
  vic_baez: './assets/media/vic_baez.jpg',
  william_aish: './assets/media/william_aish.jpg',
  winter_ball_data: './assets/media/winter_ball_data.jpg'
});

function readStoredMediaAvatars(){
  try{
    const raw = JSON.parse(globalThis.window?.localStorage?.getItem(STORAGE_KEY) ?? '{}');
    if(!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    return Object.fromEntries(
      Object.entries(raw).filter(([k, v]) => /^[a-z0-9_]{2,40}$/.test(k) && typeof v === 'string' && DATA_URL_RE.test(v))
    );
  }catch{
    return {};
  }
}

export function readMediaAvatars(){
  return { ...DEFAULT_MEDIA_AVATARS, ...readStoredMediaAvatars() };
}

export function setMediaAvatar(entityId, dataUrl){
  const avatars = readStoredMediaAvatars();
  if(dataUrl === null) delete avatars[entityId];
  else avatars[entityId] = dataUrl;
  try{
    globalThis.window?.localStorage?.setItem(STORAGE_KEY, JSON.stringify(avatars));
  }catch{
    throw Error('Espacio de almacenamiento del navegador lleno. Elimina alguna imagen o avatar anterior antes de subir uno nuevo.');
  }
  return { ...DEFAULT_MEDIA_AVATARS, ...avatars };
}

export async function loadMediaAvatar(file){
  if(!IMAGE_TYPES.includes(file?.type) || file.size > 5 * 1024 * 1024){
    throw Error('Elige una imagen PNG, JPG o WebP de hasta 5 MB.');
  }
  const image = await createImageBitmap(file).catch(() => { throw Error('No pudimos abrir esa imagen.'); });
  try{
    const scale = Math.min(1, 220 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/webp', 0.88);
    if(!DATA_URL_RE.test(data)) throw Error('No pudimos guardar esa imagen.');
    return data;
  }finally{
    image.close();
  }
}

function resolveMediaEntity(entityOrId){
  if(!entityOrId) return DOMINICAN_MEDIA_OUTLETS[0];
  if(typeof entityOrId === 'string'){
    return mediaOutletByName(entityOrId) ?? (DOMINICAN_MEDIA_OUTLETS.some(o => o.id === entityOrId) ? mediaOutletById(entityOrId) : xProfileById(entityOrId));
  }
  return entityOrId;
}

export function renderMediaAvatar(entityOrId, customAvatars = {}, esc = s => String(s ?? ''), { size = 40, variant = 'circle', teamLogos = null } = {}){
  const entity = resolveMediaEntity(entityOrId);
  const id = entity.id ?? 'listin_diario';
  const uploaded = customAvatars?.[id] ?? (entity.outletId ? customAvatars?.[entity.outletId] : null);
  const cls = `media-avatar media-avatar-${variant}`;
  if(typeof uploaded === 'string' && DATA_URL_RE.test(uploaded)){
    return `<span class="${cls}" style="width:${size}px;height:${size}px"><img src="${uploaded}" alt="${esc(entity.name ?? '')}"></span>`;
  }
  const teamLogoUrl = entity.teamUid && typeof teamLogos?.[entity.teamUid] === 'string' && DATA_URL_RE.test(teamLogos[entity.teamUid])
    ? teamLogos[entity.teamUid]
    : (id === 'lidom_rd' && typeof teamLogos?.lidom_logo === 'string' && DATA_URL_RE.test(teamLogos.lidom_logo) ? teamLogos.lidom_logo : null);
  if(teamLogoUrl){
    return `<span class="${cls} media-avatar-logo" style="width:${size}px;height:${size}px"><img src="${teamLogoUrl}" alt="${esc(entity.name ?? '')}"></span>`;
  }
  const initials = String(entity.short ?? entity.initials ?? 'RD').slice(0, 4);
  const bg = entity.bg ?? '#0f3c78';
  const accent = entity.accent ?? '#93c5fd';
  const text = entity.text ?? '#ffffff';
  const fontSize = initials.length >= 4 ? 13 : initials.length === 3 ? 15 : 18;
  const rx = variant === 'circle' ? 24 : 11;
  return `<span class="${cls}" style="width:${size}px;height:${size}px" aria-hidden="true">
    <svg viewBox="0 0 48 48" width="${size}" height="${size}" role="img" focusable="false">
      <rect x="1.5" y="1.5" width="45" height="45" rx="${rx}" fill="${esc(bg)}" stroke="${esc(accent)}" stroke-width="2.2"/>
      <text x="24" y="25.5" text-anchor="middle" dominant-baseline="middle" fill="${esc(text)}" font-family="Georgia, 'Times New Roman', serif" font-weight="800" font-size="${fontSize}" letter-spacing="-0.3">${esc(initials)}</text>
    </svg>
  </span>`;
}

export function renderMediaByline(outletOrId, customAvatars = {}, esc = s => String(s ?? ''), { reporterName = '', size = 28 } = {}){
  const outlet = typeof outletOrId === 'string'
    ? (mediaOutletByName(outletOrId) ?? mediaOutletById(outletOrId))
    : (outletOrId ?? DOMINICAN_MEDIA_OUTLETS[0]);
  return `<span class="media-byline">
    ${renderMediaAvatar(outlet, customAvatars, esc, { size, variant: 'square' })}
    <span class="media-byline-text">
      <strong>${esc(outlet.name)}</strong>
      ${reporterName ? `<small>${esc(reporterName)}</small>` : ''}
    </span>
  </span>`;
}

export function renderMediaAvatarSettings(customAvatars = {}, esc = s => String(s ?? ''), teamLogos = {}){
  const outlets = DOMINICAN_MEDIA_OUTLETS.map(o => ({ id: o.id, name: o.name, sub: o.city, entity: o }));
  const analysts = LIDOM_X_PROFILES.filter(p => p.category === 'analista' || p.category === 'datos' || p.category === 'oficial')
    .map(p => ({ id: p.id, name: p.name, sub: p.handle, entity: p }));
  const rows = [...outlets, ...analysts];
  return `<section class="card settings-card" aria-labelledby="media-avatar-settings-title">
    <h2 class="section-title" id="media-avatar-settings-title">Fotos y Logos de Medios y Cronistas</h2>
    <p>Personaliza los avatares de los periódicos dominicanos y cuentas de LIDOM en X. Si no subes ninguno, se muestran sus logotipos editoriales oficiales.</p>
    <div class="team-logo-settings">
      ${rows.map(item => `<div class="team-logo-setting">
        <div class="media-setting-head">${renderMediaAvatar(item.entity, customAvatars, esc, { size: 36, variant: 'circle', teamLogos })}
          <div><strong>${esc(item.name)}</strong><div class="small">${esc(item.sub)}</div></div>
        </div>
        <label class="field"><span>${customAvatars[item.id] ? 'Cambiar imagen' : 'Elegir imagen'}</span>
          <input class="control" type="file" data-media-avatar="${esc(item.id)}" accept="image/png,image/jpeg,image/webp" aria-label="Avatar de ${esc(item.name)}">
        </label>
        ${customAvatars[item.id] ? `<button type="button" class="button ghost" data-act="media-avatar-remove" data-id="${esc(item.id)}">Restablecer</button>` : ''}
      </div>`).join('')}
    </div>
  </section>`;
}
