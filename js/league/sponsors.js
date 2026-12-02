import {seasonYear} from './calendar-seasons.js';
import {payrollBudgetYears} from './roster-contracts.js';
import {calculateGameBoxOffice} from './box-office.js';

export const BASE_TOP_BUDGET = 200_000_000;

export const FRANCHISE_ECONOMICS = Object.freeze({
  team_toros: {
    tierRank: 1,
    factor: 1.00,
    baseBudgetPesos: 200_000_000,
    profileTitle: 'Potencia Corporativa',
    backing: 'Respaldo directo de los propietarios de Central Romana Corporation.',
    ticketPerHomeGamePesos: 650_000,
    prestige: 76
  },
  team_escogido: {
    tierRank: 2,
    factor: 0.95,
    baseBudgetPesos: 190_000_000,
    profileTitle: 'Conglomerado Capitalino',
    backing: 'Respaldado por las familias Vicini, Bonetti y Najri.',
    ticketPerHomeGamePesos: 820_000,
    prestige: 84
  },
  team_gigantes: {
    tierRank: 3,
    factor: 0.90,
    baseBudgetPesos: 180_000_000,
    profileTitle: 'Respaldo Agroindustrial',
    backing: 'Propiedad de la Familia Rizek, con alta liquidez operativa.',
    ticketPerHomeGamePesos: 700_000,
    prestige: 78
  },
  team_estrellas: {
    tierRank: 4,
    factor: 0.84,
    baseBudgetPesos: 168_000_000,
    profileTitle: 'Gestión Empresarial del Este',
    backing: 'Estructura empresarial sólida y equilibrada en San Pedro de Macorís.',
    ticketPerHomeGamePesos: 720_000,
    prestige: 77
  },
  team_aguilas: {
    tierRank: 5,
    factor: 0.80,
    baseBudgetPesos: 160_000_000,
    profileTitle: 'Capital Tradicional Cibaeño',
    backing: 'Presupuesto contenido compensado por alta taquilla en el Estadio Cibao.',
    ticketPerHomeGamePesos: 1_150_000,
    prestige: 88
  },
  team_licey: {
    tierRank: 6,
    factor: 0.75,
    baseBudgetPesos: 150_000_000,
    profileTitle: 'Club Deportivo Sin Fines de Lucro',
    backing: 'Modelo de club deportivo apoyado en subvención, taquilla y patrocinadores comerciales.',
    ticketPerHomeGamePesos: 1_050_000,
    prestige: 90
  }
});

const DEFAULT_SPONSORS = {
  team_toros: [
    { id: 'sp_toros_1', name: 'Central Romana Corp.', tier: 'Principal', annualContributionPesos: 6_500_000, initials: 'CR', bg: '#ea580c', accent: '#fde047' },
    { id: 'sp_toros_2', name: 'Casa de Campo Resort', tier: 'Oficial', annualContributionPesos: 3_500_000, initials: 'CC', bg: '#9a3412', accent: '#fed7aa' }
  ],
  team_escogido: [
    { id: 'sp_esc_1', name: 'Grupo SID / MercaSID', tier: 'Principal', annualContributionPesos: 5_500_000, initials: 'SID', bg: '#dc2626', accent: '#fca5a5' },
    { id: 'sp_esc_2', name: 'Grupo Corripio', tier: 'Oficial', annualContributionPesos: 3_500_000, initials: 'GC', bg: '#7f1d1d', accent: '#fecaca' }
  ],
  team_gigantes: [
    { id: 'sp_gig_1', name: 'Grupo Rizek Cacao', tier: 'Principal', annualContributionPesos: 5_000_000, initials: 'RZ', bg: '#991b1b', accent: '#fbbf24' },
    { id: 'sp_gig_2', name: 'Agroindustria del Nordeste', tier: 'Oficial', annualContributionPesos: 3_000_000, initials: 'AN', bg: '#450a0a', accent: '#fde68a' }
  ],
  team_estrellas: [
    { id: 'sp_est_1', name: 'Consorcio Azucarero del Este', tier: 'Principal', annualContributionPesos: 4_500_000, initials: 'CAE', bg: '#059669', accent: '#6ee7b7' },
    { id: 'sp_est_2', name: 'Puertos de San Pedro', tier: 'Oficial', annualContributionPesos: 2_800_000, initials: 'PSP', bg: '#064e3b', accent: '#a7f3d0' }
  ],
  team_aguilas: [
    { id: 'sp_agu_1', name: 'Cervecería Cibao', tier: 'Principal', annualContributionPesos: 5_200_000, initials: 'CC', bg: '#d97706', accent: '#fef08a' },
    { id: 'sp_agu_2', name: 'Asociación Cibao', tier: 'Oficial', annualContributionPesos: 3_600_000, initials: 'AC', bg: '#78350f', accent: '#fde68a' }
  ],
  team_licey: [
    { id: 'sp_lic_1', name: 'Banco Popular / Alianza Azul', tier: 'Principal', annualContributionPesos: 6_000_000, initials: 'BP', bg: '#1d4ed8', accent: '#93c5fd' },
    { id: 'sp_lic_2', name: 'Cerveza Presidente', tier: 'Oficial', annualContributionPesos: 4_500_000, initials: 'PR', bg: '#1e3a8a', accent: '#bfdbfe' }
  ]
};

const SPONSOR_LOGO_KEY = 'quisqueya.sponsor-logos.v1';
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const DATA_URL_RE = /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/;

export const SPONSOR_PRESET_ICONS = Object.freeze({
  monogram: { id: 'monogram', label: 'Monograma del patrocinador', path: '' },
  crown: { id: 'crown', label: 'Corona Dorada', path: 'M8 28L10 14L16 20L20 11L24 20L30 14L32 28Z' },
  diamond: { id: 'diamond', label: 'Diamante / Béisbol', path: 'M20 7L33 20L20 33L7 20Z' },
  star: { id: 'star', label: 'Estrella Estelar', path: 'M20 7L23.8 15.2L32.8 16.4L26.2 22.6L27.9 31.5L20 27.1L12.1 31.5L13.8 22.6L7.2 16.4L16.2 15.2Z' },
  shield: { id: 'shield', label: 'Escudo Clásico', path: 'M20 7L31 11.5V21C31 27.5 26.2 31.8 20 34C13.8 31.8 9 27.5 9 21V11.5Z' },
  trophy: { id: 'trophy', label: 'Copa Campeón', path: 'M13 9H27V17C27 21 24 24 20 24C16 24 13 21 13 17ZM16 29H24M20 24V29' },
  palm: { id: 'palm', label: 'Palma Caribeña', path: 'M20 32V17M20 17C16 12 11 12 8 15M20 17C24 12 29 12 32 15M20 17C17 11 19 8 20 7C21 8 23 11 20 17' },
  bolt: { id: 'bolt', label: 'Rayo Energía', path: 'M22 7L11 22H19L17 33L29 18H21Z' }
});

export function readSponsorLogos(){
  try{
    const raw = JSON.parse(globalThis.window?.localStorage?.getItem(SPONSOR_LOGO_KEY) ?? '{}');
    if(!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    return Object.fromEntries(
      Object.entries(raw).filter(([k, v]) => /^[a-z0-9_-]{2,48}$/.test(k) && typeof v === 'string' && DATA_URL_RE.test(v))
    );
  }catch{
    return {};
  }
}

export function setSponsorLogo(sponsorId, dataUrl){
  const logos = readSponsorLogos();
  if(dataUrl === null) delete logos[sponsorId];
  else logos[sponsorId] = dataUrl;
  try{
    globalThis.window?.localStorage?.setItem(SPONSOR_LOGO_KEY, JSON.stringify(logos));
  }catch{
    throw Error('Espacio de almacenamiento del navegador lleno. Elimina alguna imagen o logo anterior antes de subir uno nuevo.');
  }
  return logos;
}

export async function loadSponsorLogo(file){
  if(!IMAGE_TYPES.includes(file?.type) || file.size > 5 * 1024 * 1024){
    throw Error('Elige un logo PNG, JPG o WebP de hasta 5 MB.');
  }
  const image = await createImageBitmap(file).catch(() => { throw Error('No pudimos abrir el logo del patrocinador.'); });
  try{
    const scale = Math.min(1, 200 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/webp', 0.88);
    if(!DATA_URL_RE.test(data)) throw Error('No pudimos guardar el logo del patrocinador.');
    return data;
  }finally{
    image.close();
  }
}

export function defaultSponsorsForTeam(teamUid){
  return (DEFAULT_SPONSORS[teamUid] ?? []).map(s => ({ ...s }));
}

export function readTeamSponsors(team){
  if(Array.isArray(team?.sponsors)) return team.sponsors;
  return defaultSponsorsForTeam(team?.teamUid);
}

export function sponsorRevenueForTeam(team){
  return readTeamSponsors(team).reduce((sum, s) => sum + (Number.isFinite(s.annualContributionPesos) ? s.annualContributionPesos : 0), 0);
}

export function franchiseEconomics(teamUid){
  return FRANCHISE_ECONOMICS[teamUid] ?? FRANCHISE_ECONOMICS.team_licey;
}

function adjustTeamBudgets(team, deltaPesos, seasonLabel){
  const year = seasonYear(seasonLabel);
  if(year === null || !deltaPesos) return team;
  const budgets = { ...(team.payrollBudgets ?? {}) };
  for(const y of payrollBudgetYears(year)){
    if(budgets[y] === undefined) continue;
    budgets[y] = Math.max(0, Math.round(budgets[y] + deltaPesos));
  }
  return { ...team, payrollBudgets: budgets };
}

export function primarySponsorForTeam(team){
  const list = readTeamSponsors(team);
  return list.find(s => s.tier === 'Principal') ?? list[0] ?? null;
}

export function addTeamSponsor(career, { teamUid = career?.manager?.currentTeamUid, name, tier = 'Oficial', annualContributionPesos = 2_500_000, logoKey = '', logoDataUrl = '', presetIcon = 'monogram', bg = '#1e293b', accent = '#fbbf24' }){
  if(!career?.teams || !teamUid || !career.teams[teamUid]) throw Error('Abre una carrera activa para gestionar patrocinadores.');
  const cleanName = String(name ?? '').trim();
  if(cleanName.length < 2 || cleanName.length > 60) throw Error('Escribe un nombre de patrocinador entre 2 y 60 caracteres.');
  const amount = Number(annualContributionPesos);
  if(!Number.isSafeInteger(amount) || amount < 100000 || amount > 50000000){
    throw Error('El aporte anual del patrocinador debe estar entre RD$100,000 y RD$50,000,000.');
  }
  const team = career.teams[teamUid];
  const current = readTeamSponsors(team);
  const id = logoKey || `sp_${teamUid.replace('team_', '')}_${Date.now().toString(36)}_${current.length + 1}`;
  const initials = cleanName.split(/\s+/).filter(Boolean).slice(0, 3).map(w => w[0].toUpperCase()).join('') || 'SP';
  const cleanLogo = typeof logoDataUrl === 'string' && DATA_URL_RE.test(logoDataUrl) ? logoDataUrl : undefined;
  const cleanIcon = Object.hasOwn(SPONSOR_PRESET_ICONS, presetIcon) ? presetIcon : 'monogram';
  const entry = {
    id,
    name: cleanName,
    tier: String(tier || 'Oficial'),
    annualContributionPesos: amount,
    initials,
    presetIcon: cleanIcon,
    ...(cleanLogo ? { logoDataUrl: cleanLogo } : {}),
    bg,
    accent
  };
  let nextTeam = { ...team, sponsors: [...current, entry] };
  nextTeam = adjustTeamBudgets(nextTeam, amount, career.universe?.seasonLabel);
  return {
    career: { ...career, teams: { ...career.teams, [teamUid]: nextTeam } },
    sponsor: entry
  };
}

export function updateTeamSponsor(career, teamUid, sponsorId, patch = {}){
  if(!career?.teams?.[teamUid]) throw Error('Franquicia no encontrada para editar patrocinadores.');
  const team = career.teams[teamUid];
  const current = readTeamSponsors(team).map(s => ({ ...s }));
  const idx = current.findIndex(s => s.id === sponsorId);
  if(idx < 0) throw Error('No se encontró el patrocinador indicado.');
  const prev = current[idx];
  const next = { ...prev };

  if(patch.name !== undefined){
    const cleanName = String(patch.name ?? '').trim();
    if(cleanName.length < 2 || cleanName.length > 60) throw Error('Escribe un nombre de patrocinador entre 2 y 60 caracteres.');
    next.name = cleanName;
    next.initials = cleanName.split(/\s+/).filter(Boolean).slice(0, 3).map(w => w[0].toUpperCase()).join('') || 'SP';
  }
  if(patch.tier !== undefined && ['Principal', 'Secundario', 'Oficial', 'Comercial'].includes(patch.tier)){
    next.tier = patch.tier;
  }
  let budgetDelta = 0;
  if(patch.annualContributionPesos !== undefined){
    const amount = Number(patch.annualContributionPesos);
    if(!Number.isSafeInteger(amount) || amount < 100000 || amount > 50000000){
      throw Error('El aporte anual del patrocinador debe estar entre RD$100,000 y RD$50,000,000.');
    }
    budgetDelta = amount - (Number(prev.annualContributionPesos) || 0);
    next.annualContributionPesos = amount;
  }
  if(patch.presetIcon !== undefined && Object.hasOwn(SPONSOR_PRESET_ICONS, patch.presetIcon)){
    next.presetIcon = patch.presetIcon;
  }
  if(patch.logoDataUrl === null || patch.logoDataUrl === ''){
    delete next.logoDataUrl;
  }else if(typeof patch.logoDataUrl === 'string' && patch.logoDataUrl.length > 0){
    if(!DATA_URL_RE.test(patch.logoDataUrl)) throw Error('Formato de logo de patrocinador inválido.');
    next.logoDataUrl = patch.logoDataUrl;
  }
  if(typeof patch.bg === 'string' && /^#[0-9a-fA-F]{6}$/.test(patch.bg)) next.bg = patch.bg;
  if(typeof patch.accent === 'string' && /^#[0-9a-fA-F]{6}$/.test(patch.accent)) next.accent = patch.accent;

  current[idx] = next;
  let nextTeam = { ...team, sponsors: current };
  if(budgetDelta) nextTeam = adjustTeamBudgets(nextTeam, budgetDelta, career.universe?.seasonLabel);
  return {
    career: { ...career, teams: { ...career.teams, [teamUid]: nextTeam } },
    sponsor: next
  };
}

export function removeTeamSponsor(career, sponsorId, teamUid = career?.manager?.currentTeamUid){
  if(!career?.teams || !teamUid || !career.teams[teamUid]) throw Error('Abre una carrera activa para gestionar patrocinadores.');
  const team = career.teams[teamUid];
  const current = readTeamSponsors(team);
  const target = current.find(s => s.id === sponsorId);
  if(!target) return career;
  let nextTeam = { ...team, sponsors: current.filter(s => s.id !== sponsorId) };
  nextTeam = adjustTeamBudgets(nextTeam, -target.annualContributionPesos, career.universe?.seasonLabel);
  return { ...career, teams: { ...career.teams, [teamUid]: nextTeam } };
}

export function creditHomeTicketRevenue(career, completedGames = []){
  if(!career?.teams || !Array.isArray(completedGames) || !completedGames.length) return career;
  const year = seasonYear(career.universe?.seasonLabel);
  if(year === null) return career;
  let nextTeams = { ...career.teams };
  let changed = false;

  for(const g of completedGames){
    const homeUid = g?.homeTeamUid ?? g?.match?.teams?.home?.teamUid;
    const awayUid = g?.awayTeamUid ?? g?.match?.teams?.away?.teamUid;
    const homeTeam = nextTeams[homeUid];
    if(!homeTeam) continue;
    const explicitBox = g?.match?.careerBoxOffice ?? g?.boxOffice ?? null;
    const boxOffice = explicitBox ?? (awayUid
      ? calculateGameBoxOffice({ ...career, teams: nextTeams }, { homeTeamUid: homeUid, awayTeamUid: awayUid })
      : null);
    const rev = Number.isFinite(boxOffice?.netRevenuePesos)
      ? boxOffice.netRevenuePesos
      : franchiseEconomics(homeUid).ticketPerHomeGamePesos;
    const prevTicket = Number.isFinite(homeTeam.ticketRevenuePesos) ? homeTeam.ticketRevenuePesos : 0;
    const budgets = { ...(homeTeam.payrollBudgets ?? {}) };
    if(budgets[year] !== undefined){
      budgets[year] = budgets[year] + rev;
    }
    nextTeams[homeUid] = {
      ...homeTeam,
      ticketRevenuePesos: prevTicket + rev,
      ...(boxOffice ? { lastBoxOffice: boxOffice } : {}),
      payrollBudgets: budgets
    };
    changed = true;
  }

  return changed ? { ...career, teams: nextTeams } : career;
}

export function renderSponsorBadge(sponsor, sponsorLogos = {}, esc = s => String(s ?? ''), { compact = false } = {}){
  const savedInJson = typeof sponsor.logoDataUrl === 'string' && DATA_URL_RE.test(sponsor.logoDataUrl) ? sponsor.logoDataUrl : null;
  const uploaded = savedInJson ?? (typeof sponsorLogos?.[sponsor.id] === 'string' && DATA_URL_RE.test(sponsorLogos[sponsor.id]) ? sponsorLogos[sponsor.id] : null);
  const preset = SPONSOR_PRESET_ICONS[sponsor.presetIcon];
  const media = uploaded
    ? `<img class="sponsor-logo-img" src="${uploaded}" alt="${esc(sponsor.name)}">`
    : `<span class="sponsor-logo-svg" aria-hidden="true">
        <svg viewBox="0 0 40 40" width="32" height="32">
          <rect x="1.5" y="1.5" width="37" height="37" rx="8" fill="${esc(sponsor.bg ?? '#1e293b')}" stroke="${esc(sponsor.accent ?? '#fbbf24')}" stroke-width="2"/>
          ${preset?.path
            ? `<path d="${preset.path}" fill="none" stroke="${esc(sponsor.accent ?? '#fbbf24')}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`
            : `<text x="20" y="21.5" text-anchor="middle" dominant-baseline="middle" fill="#ffffff" font-family="system-ui, sans-serif" font-weight="800" font-size="13">${esc((sponsor.initials ?? 'SP').slice(0, 3))}</text>`}
        </svg>
      </span>`;
  return `<div class="sponsor-badge ${compact ? 'sponsor-badge-compact' : ''}">
    ${media}
    <div class="sponsor-badge-text">
      <strong>${esc(sponsor.name)}</strong>
      <small>${esc(sponsor.tier ?? 'Oficial')}</small>
    </div>
  </div>`;
}
