const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const LIDOM_TEAM_UIDS = Object.freeze([
  'team_licey',
  'team_aguilas',
  'team_escogido',
  'team_estrellas',
  'team_gigantes',
  'team_toros'
]);

export function generateRoomCode(length = 6) {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
  }
  return code;
}

export function normalizeRoomCode(raw) {
  return String(raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export async function createOnlineRoom(client, profile, {
  name = '',
  mode = 'duel',
  rosterMode = 'official',
  seriesLength = 1,
  isPublic = false,
  teamUid = 'team_licey',
  continueTimerSec = 60,
  pitchClockSec = 20,
  commissionerVeto = false
} = {}) {
  if (!profile?.user_id) throw new Error('Debes iniciar sesión para crear una sala online.');
  if (!['duel', 'career'].includes(mode)) throw new Error('Modo online inválido.');
  const validRosterMode = mode === 'duel' && rosterMode === 'express_draft' ? 'express_draft' : 'official';
  const validSeries = mode === 'duel' && [1, 3, 5, 7].includes(Number(seriesLength)) ? Number(seriesLength) : 1;
  const chosenTeam = LIDOM_TEAM_UIDS.includes(teamUid) ? teamUid : 'team_licey';

  let roomCode = generateRoomCode();
  for (let attempt = 0; attempt < 5; attempt++) {
    const check = await client.db.select('online_rooms', { room_code: `eq.${roomCode}`, limit: 1 });
    if (!check.data?.length) break;
    roomCode = generateRoomCode();
  }

  const now = new Date().toISOString();
  const hostEntry = {
    userId: profile.user_id,
    displayName: profile.display_name || 'Anfitrión',
    teamUid: chosenTeam,
    role: 'host',
    ready: false,
    connected: true,
    joinedAt: now
  };

  const roomRow = {
    room_code: roomCode,
    name: String(name ?? '').trim().slice(0, 50) || (mode === 'career' ? `Liga LIDOM de ${hostEntry.displayName}` : `Duelo de ${hostEntry.displayName}`),
    mode,
    roster_mode: validRosterMode,
    series_length: validSeries,
    is_public: Boolean(isPublic),
    status: 'waiting',
    host_user_id: profile.user_id,
    member_user_ids: [profile.user_id],
    players: [hostEntry],
    settings: {
      maxPlayers: mode === 'career' ? 6 : 2,
      continueTimerSec: Number.isFinite(Number(continueTimerSec)) ? Math.max(0, Number(continueTimerSec)) : 60,
      pitchClockSec: Number.isFinite(Number(pitchClockSec)) ? Math.max(10, Number(pitchClockSec)) : 20,
      tacticalPausesPerGame: 2,
      commissionerVeto: Boolean(commissionerVeto)
    },
    series_state: {
      winsHome: 0,
      winsAway: 0,
      gamesPlayed: 0,
      targetWins: Math.ceil(validSeries / 2),
      history: []
    },
    created_at: now,
    updated_at: now
  };

  const res = await client.db.insert('online_rooms', roomRow);
  if (res.error) throw res.error;
  return res.data?.[0] ?? roomRow;
}

export async function joinOnlineRoomByCode(client, profile, rawCode, {
  preferredTeamUid = '',
  asSpectator = false
} = {}) {
  if (!profile?.user_id) throw new Error('Debes iniciar sesión para unirte a una sala.');
  const roomCode = normalizeRoomCode(rawCode);
  if (roomCode.length < 4) throw new Error('Ingresa un código de sala válido (6 caracteres).');

  const found = await client.db.select('online_rooms', { room_code: `eq.${roomCode}`, limit: 1 });
  if (found.error) throw found.error;
  const room = found.data?.[0];
  if (!room) throw new Error(`No existe ninguna sala activa con el código ${roomCode}.`);

  const players = Array.isArray(room.players) ? [...room.players] : [];
  const existingIdx = players.findIndex(p => p.userId === profile.user_id);
  if (existingIdx >= 0) {
    players[existingIdx] = { ...players[existingIdx], connected: true, displayName: profile.display_name || players[existingIdx].displayName };
    const upd = await client.db.update('online_rooms', { room_code: `eq.${roomCode}` }, {
      players,
      updated_at: new Date().toISOString()
    });
    return upd.data?.[0] ?? { ...room, players };
  }

  const activeManagers = players.filter(p => p.role !== 'spectator');
  const maxPlayers = room.settings?.maxPlayers ?? (room.mode === 'career' ? 6 : 2);

  if (asSpectator || activeManagers.length >= maxPlayers || (room.mode === 'duel' && room.status !== 'waiting')) {
    if (room.mode === 'duel' && !asSpectator && activeManagers.length >= maxPlayers) {
      throw new Error('La sala 1v1 ya está llena (2/2 managers). Puedes entrar en Modo Espectador.');
    }
    const specEntry = {
      userId: profile.user_id,
      displayName: profile.display_name || 'Espectador',
      teamUid: null,
      role: 'spectator',
      ready: true,
      connected: true,
      joinedAt: new Date().toISOString()
    };
    players.push(specEntry);
    const upd = await client.db.update('online_rooms', { room_code: `eq.${roomCode}` }, {
      players,
      updated_at: new Date().toISOString()
    });
    return upd.data?.[0] ?? { ...room, players };
  }

  const takenTeams = new Set(activeManagers.map(p => p.teamUid).filter(Boolean));
  let assignedTeam = LIDOM_TEAM_UIDS.includes(preferredTeamUid) && !takenTeams.has(preferredTeamUid)
    ? preferredTeamUid
    : LIDOM_TEAM_UIDS.find(t => !takenTeams.has(t));
  if (!assignedTeam) throw new Error('Todas las franquicias LIDOM están ocupadas en esta sala.');

  const memberEntry = {
    userId: profile.user_id,
    displayName: profile.display_name || 'Mánager',
    teamUid: assignedTeam,
    role: 'manager',
    ready: false,
    connected: true,
    joinedAt: new Date().toISOString()
  };
  players.push(memberEntry);
  const memberIds = [...new Set([...(room.member_user_ids ?? []), profile.user_id])];

  const upd = await client.db.update('online_rooms', { room_code: `eq.${roomCode}` }, {
    players,
    member_user_ids: memberIds,
    updated_at: new Date().toISOString()
  });
  if (upd.error) throw upd.error;
  return upd.data?.[0] ?? { ...room, players, member_user_ids: memberIds };
}

export async function updateOnlineRoomSlot(client, roomCode, userId, { teamUid, ready } = {}) {
  const found = await client.db.select('online_rooms', { room_code: `eq.${roomCode}`, limit: 1 });
  const room = found.data?.[0];
  if (!room) throw new Error('Sala no encontrada.');
  const players = Array.isArray(room.players) ? [...room.players] : [];
  const idx = players.findIndex(p => p.userId === userId);
  if (idx < 0) throw new Error('No perteneces a esta sala.');

  if (teamUid && LIDOM_TEAM_UIDS.includes(teamUid) && players[idx].role !== 'spectator') {
    const occupied = players.some((p, i) => i !== idx && p.role !== 'spectator' && p.teamUid === teamUid);
    if (occupied) throw new Error('Esa franquicia ya está ocupada por otro mánager en la sala.');
    players[idx] = { ...players[idx], teamUid, ready: false };
  }
  if (typeof ready === 'boolean') {
    players[idx] = { ...players[idx], ready };
  }

  const upd = await client.db.update('online_rooms', { room_code: `eq.${roomCode}` }, {
    players,
    updated_at: new Date().toISOString()
  });
  if (upd.error) throw upd.error;
  return upd.data?.[0] ?? { ...room, players };
}

export async function listPublicOnlineRooms(client, { mode = '' } = {}) {
  const filters = { is_public: 'eq.true', order: 'updated_at.desc', limit: 25 };
  if (mode) filters.mode = `eq.${mode}`;
  const res = await client.db.select('online_rooms', filters);
  if (res.error) throw res.error;
  return (res.data ?? []).filter(r => r.status !== 'finished');
}

export async function listMyOnlineCareerRooms(client, userId) {
  if (!userId) return [];
  const res = await client.db.select('online_rooms', {
    mode: 'eq.career',
    member_user_ids: `cs.{${userId}}`,
    order: 'updated_at.desc',
    limit: 20
  });
  if (res.error) return [];
  return res.data ?? [];
}

export async function findOrCreateQuickMatch1v1(client, profile, {
  teamUid = 'team_licey',
  rosterMode = 'official',
  seriesLength = 1
} = {}) {
  const openRooms = await listPublicOnlineRooms(client, { mode: 'duel' });
  const candidate = openRooms.find(r =>
    r.status === 'waiting'
    && r.roster_mode === rosterMode
    && Number(r.series_length) === Number(seriesLength)
    && r.host_user_id !== profile.user_id
    && (r.players ?? []).filter(p => p.role !== 'spectator').length < 2
  );
  if (candidate) {
    const joined = await joinOnlineRoomByCode(client, profile, candidate.room_code, { preferredTeamUid: teamUid });
    return { room: joined, matchedExisting: true };
  }
  const created = await createOnlineRoom(client, profile, {
    name: `Partida Rápida 1v1 (${rosterMode === 'express_draft' ? 'Draft Express' : 'Oficial LIDOM'})`,
    mode: 'duel',
    rosterMode,
    seriesLength,
    isPublic: true,
    teamUid
  });
  return { room: created, matchedExisting: false };
}

export async function deleteOrLeaveOnlineRoom(client, profile, rawCode) {
  if (!profile?.user_id) throw new Error('Debes iniciar sesión para gestionar salas.');
  const roomCode = normalizeRoomCode(rawCode);
  if (!roomCode) throw new Error('Código de sala inválido.');

  const found = await client.db.select('online_rooms', { room_code: `eq.${roomCode}`, limit: 1 });
  if (found.error) throw found.error;
  const room = found.data?.[0];
  if (!room) return { deleted: true, left: false, roomCode };

  if (room.host_user_id === profile.user_id) {
    const del = await client.db.remove('online_rooms', { room_code: `eq.${roomCode}` });
    if (del.error) throw del.error;
    await client.db.remove('online_careers', { room_code: `eq.${roomCode}` }).catch(() => {});
    return { deleted: true, left: false, roomCode };
  }

  const nextPlayers = (room.players ?? []).filter(p => p.userId !== profile.user_id);
  const nextMemberIds = (room.member_user_ids ?? []).filter(uid => uid !== profile.user_id);
  const upd = await client.db.update('online_rooms', { room_code: `eq.${roomCode}` }, {
    players: nextPlayers,
    member_user_ids: nextMemberIds,
    updated_at: new Date().toISOString()
  });
  if (upd.error) throw upd.error;
  return { deleted: false, left: true, roomCode };
}
