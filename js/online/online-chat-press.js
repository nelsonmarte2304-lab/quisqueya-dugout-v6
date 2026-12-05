import { appendInboxMessageToAllOnlineHumans } from '../league/inbox.js';
import { readSocialFeed } from '../league/social-feed.js';

const PRESS_OUTLETS = Object.freeze([
  { id: 'el_caribe', label: 'El Caribe Deportes' },
  { id: 'diario_libre', label: 'Diario Libre' },
  { id: 'z101_digital', label: 'Z101 Digital' },
  { id: 'pio_deportes', label: 'Pío Deportes' },
  { id: 'enrique_rojas', label: 'Enrique Rojas' },
  { id: 'tenchy_rod', label: 'Tenchy Rodríguez' }
]);

export const HUMAN_PRESS_TONES = Object.freeze([
  Object.freeze({ id: 'fuego', label: '🔥 Picante / Dardo', prefix: 'CALIENTA LA LIGA' }),
  Object.freeze({ id: 'reto', label: '⚔️ Reto directo', prefix: 'RETO EN EL DUGOUT' }),
  Object.freeze({ id: 'confianza', label: '💪 Confianza total', prefix: 'MENSAJE AL PAÍS' }),
  Object.freeze({ id: 'respeto', label: '🤝 Respeto deportivo', prefix: 'DECLARACIÓN OFICIAL' })
]);

export function appendOnlineChatMessage(chatLog = [], {
  senderUserId,
  senderName = 'Mánager',
  teamUid = null,
  channel = 'lobby',
  text = '',
  timestamp = new Date().toISOString()
}) {
  const cleanText = String(text ?? '').trim().slice(0, 280);
  if (!cleanText) throw new Error('Escribe un mensaje antes de enviarlo.');
  const next = Array.isArray(chatLog) ? [...chatLog] : [];
  const msg = {
    id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    senderUserId,
    senderName: String(senderName).slice(0, 40),
    teamUid,
    channel,
    text: cleanText,
    timestamp
  };
  next.push(msg);
  return { chatLog: next.slice(-150), message: msg };
}

export function filterOnlineChat(chatLog = [], channel = 'lobby') {
  if (!Array.isArray(chatLog)) return [];
  return chatLog.filter(m => m?.channel === channel);
}

export function publishHumanPressDeclaration(career, {
  authorName = 'Dirigente',
  authorTeamUid,
  targetTeamUid = '',
  toneId = 'fuego',
  quote = '',
  currentDate = ''
}) {
  const cleanQuote = String(quote ?? '').trim().slice(0, 220);
  if (cleanQuote.length < 4) {
    throw new Error('Escribe una declaración de al menos 4 caracteres para la prensa.');
  }
  const authorTeam = career.teams?.[authorTeamUid];
  if (!authorTeam) throw new Error('Franquicia autora inválida.');
  const targetTeam = targetTeamUid ? career.teams?.[targetTeamUid] : null;
  const tone = HUMAN_PRESS_TONES.find(t => t.id === toneId) ?? HUMAN_PRESS_TONES[0];
  const outlet = PRESS_OUTLETS[Math.floor(Math.random() * PRESS_OUTLETS.length)];

  const targetPart = targetTeam ? ` hacia ${targetTeam.name}` : '';
  const postText = `🎙️ [${tone.prefix}] ${authorName} (${authorTeam.short})${targetPart}: "${cleanQuote}"`;

  const feed = readSocialFeed(career);
  const newPost = {
    id: `online_press_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    profileId: outlet.id,
    date: currentDate || career.universe?.currentDate || '2026-10-15',
    roundLabel: 'Prensa Online',
    text: postText,
    category: 'prensa',
    teamUids: [authorTeamUid, ...(targetTeamUid ? [targetTeamUid] : [])],
    replies: 24,
    reposts: 41,
    likes: 138
  };

  let next = {
    ...career,
    universe: {
      ...career.universe,
      socialFeed: {
        posts: [newPost, ...feed.posts].slice(0, 120),
        likedIds: feed.likedIds
      }
    }
  };

  next = appendInboxMessageToAllOnlineHumans(next, {
    id: `msg_press_${newPost.id}`,
    date: newPost.date,
    category: 'press',
    priority: 'normal',
    sender: outlet.label,
    subject: `${outlet.label}: ${authorName} sacude la rueda de prensa`,
    body: postText,
    read: false,
    resolved: true
  });

  return { career: next, post: newPost, outlet };
}
