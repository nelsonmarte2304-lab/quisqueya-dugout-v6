export async function ensureOnlineProfile(client, user, fallbackDisplayName = '') {
  if (!user?.id) throw new Error('Sesión de usuario inválida.');
  const existing = await client.db.select('online_profiles', { user_id: `eq.${user.id}`, limit: 1 });
  if (existing.data?.length) {
    return existing.data[0];
  }
  const displayName = String(
    fallbackDisplayName || user.user_metadata?.display_name || user.user_metadata?.full_name || user.email?.split('@')[0] || 'Mánager LIDOM'
  ).trim().slice(0, 40);
  const row = {
    user_id: user.id,
    email: user.email ?? '',
    display_name: displayName,
    duels_won: 0,
    duels_lost: 0,
    championships: 0,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };
  const inserted = await client.db.insert('online_profiles', row, { upsert: true, onConflict: 'user_id' });
  if (inserted.error) throw inserted.error;
  return inserted.data?.[0] ?? row;
}

export async function signUpOnlineManager(client, { email, password, displayName }) {
  const cleanName = String(displayName ?? '').trim();
  if (cleanName.length < 2) throw new Error('Escribe un nombre de mánager de al menos 2 caracteres.');
  const { data, error } = await client.auth.signUp({ email, password, displayName: cleanName });
  if (error) throw error;
  if (!data?.session) {
    return {
      user: data?.user ?? null,
      session: null,
      profile: null,
      pendingEmailConfirmation: true
    };
  }
  const profile = await ensureOnlineProfile(client, data.user, cleanName);
  return { user: data.user, session: data.session, profile, pendingEmailConfirmation: false };
}

export async function signInOnlineManager(client, { email, password }) {
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  const profile = await ensureOnlineProfile(client, data.user);
  return { user: data.user, session: data.session, profile };
}

export async function loadActiveOnlineIdentity(client) {
  const { data } = await client.auth.getSession();
  const session = data?.session ?? null;
  if (!session?.user) return null;
  const profile = await ensureOnlineProfile(client, session.user);
  return { user: session.user, session, profile };
}

export async function recordOnlineDuelOutcome(client, { winnerUserId, loserUserId, roomCode, homeUserId, awayUserId, scoreHome, scoreAway, paceMode }) {
  if (winnerUserId) {
    const w = await client.db.select('online_profiles', { user_id: `eq.${winnerUserId}`, limit: 1 });
    if (w.data?.[0]) {
      await client.db.update('online_profiles', { user_id: `eq.${winnerUserId}` }, {
        duels_won: (Number(w.data[0].duels_won) || 0) + 1,
        updated_at: new Date().toISOString()
      });
    }
  }
  if (loserUserId && loserUserId !== winnerUserId) {
    const l = await client.db.select('online_profiles', { user_id: `eq.${loserUserId}`, limit: 1 });
    if (l.data?.[0]) {
      await client.db.update('online_profiles', { user_id: `eq.${loserUserId}` }, {
        duels_lost: (Number(l.data[0].duels_lost) || 0) + 1,
        updated_at: new Date().toISOString()
      });
    }
  }
  await client.db.insert('online_matches', {
    room_code: roomCode,
    home_user_id: homeUserId,
    away_user_id: awayUserId,
    winner_user_id: winnerUserId ?? null,
    pace_mode: paceMode ?? 'turn',
    score_home: Number(scoreHome) || 0,
    score_away: Number(scoreAway) || 0,
    finished_at: new Date().toISOString()
  });
}
