import { readSupabaseConfig } from './supabase-config.js';

const AUTH_SESSION_KEY = 'qd_v6_b19_online_auth_session';
const LOCAL_DB_PREFIX = 'qd_v6_b19_localdb_';
const LOCAL_BUS_CHANNEL = 'qd_v6_b19_realtime_bus';

function randomId(prefix = 'id') {
  const bytes = new Uint8Array(8);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return `${prefix}_${Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')}`;
}

function hashSimple(str) {
  let h = 2166136261;
  const s = String(str ?? '');
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function matchesFilter(row, filters = {}) {
  for (const [key, rawExpr] of Object.entries(filters)) {
    if (key === 'order' || key === 'limit' || key === 'select') continue;
    const expr = String(rawExpr ?? '');
    if (expr.startsWith('eq.')) {
      const val = expr.slice(3);
      const actual = row?.[key];
      if (typeof actual === 'boolean') {
        if (String(actual) !== val) return false;
      } else if (String(actual ?? '') !== val) {
        return false;
      }
    } else if (expr.startsWith('in.(') && expr.endsWith(')')) {
      const allowed = expr.slice(4, -1).split(',').map(s => s.replace(/^"|"$/g, ''));
      if (!allowed.includes(String(row?.[key] ?? ''))) return false;
    } else if (expr.startsWith('cs.{') && expr.endsWith('}')) {
      const needed = expr.slice(4, -1).split(',').filter(Boolean).map(s => s.replace(/^"|"$/g, ''));
      const arr = Array.isArray(row?.[key]) ? row[key].map(String) : [];
      if (!needed.every(item => arr.includes(item))) return false;
    }
  }
  return true;
}

function sortAndLimit(rows, filters = {}) {
  let out = [...rows];
  if (filters.order) {
    const [col, dir] = String(filters.order).split('.');
    const desc = dir === 'desc';
    out.sort((a, b) => {
      const va = a?.[col] ?? '';
      const vb = b?.[col] ?? '';
      return desc ? String(vb).localeCompare(String(va)) : String(va).localeCompare(String(vb));
    });
  }
  if (filters.limit) {
    const lim = Number(filters.limit);
    if (Number.isFinite(lim) && lim > 0) out = out.slice(0, lim);
  }
  return out;
}

export function createInMemoryHub() {
  const tables = new Map([
    ['online_profiles', []],
    ['online_rooms', []],
    ['online_careers', []],
    ['online_matches', []],
    ['_auth_users', []]
  ]);
  const topics = new Map();

  function getTopic(topic) {
    if (!topics.has(topic)) {
      topics.set(topic, { subscribers: new Set(), presences: new Map() });
    }
    return topics.get(topic);
  }

  return {
    tables,
    getTable(name) {
      if (!tables.has(name)) tables.set(name, []);
      return tables.get(name);
    },
    setTable(name, rows) {
      tables.set(name, rows);
    },
    subscribe(topic, clientId, handlers) {
      const entry = getTopic(topic);
      const sub = { clientId, handlers };
      entry.subscribers.add(sub);
      handlers.onPresenceState?.(Object.fromEntries(entry.presences.entries()));
      return {
        broadcast(event, payload) {
          for (const peer of entry.subscribers) {
            peer.handlers.onBroadcast?.(event, structuredClone(payload));
          }
        },
        track(presenceKey, meta) {
          const prev = entry.presences.get(presenceKey) ?? [];
          const next = [...prev.filter(p => p._clientId !== clientId), { ...structuredClone(meta), _clientId: clientId }];
          entry.presences.set(presenceKey, next);
          const snapshot = Object.fromEntries(entry.presences.entries());
          for (const peer of entry.subscribers) {
            peer.handlers.onPresenceState?.(snapshot);
          }
        },
        unsubscribe() {
          entry.subscribers.delete(sub);
          for (const [k, list] of entry.presences.entries()) {
            const filtered = list.filter(p => p._clientId !== clientId);
            if (filtered.length) entry.presences.set(k, filtered);
            else entry.presences.delete(k);
          }
          const snapshot = Object.fromEntries(entry.presences.entries());
          for (const peer of entry.subscribers) {
            peer.handlers.onPresenceState?.(snapshot);
          }
        }
      };
    }
  };
}

const DEFAULT_SHARED_HUB = createInMemoryHub();

export function createLoopbackSupabaseClient({ hub = DEFAULT_SHARED_HUB, storage = null } = {}) {
  const clientId = randomId('cli');
  let currentSession = null;
  const authListeners = new Set();
  const useBrowserStorage = Boolean(storage && typeof storage.getItem === 'function');

  const readTable = name => {
    if (useBrowserStorage) {
      try {
        const raw = storage.getItem(LOCAL_DB_PREFIX + name);
        return raw ? JSON.parse(raw) : [];
      } catch {
        return [];
      }
    }
    return hub.getTable(name);
  };

  const writeTable = (name, rows) => {
    if (useBrowserStorage) {
      try { storage.setItem(LOCAL_DB_PREFIX + name, JSON.stringify(rows)); } catch {}
    } else {
      hub.setTable(name, rows);
    }
  };

  if (useBrowserStorage) {
    try {
      const saved = storage.getItem(AUTH_SESSION_KEY);
      if (saved) currentSession = JSON.parse(saved);
    } catch {}
  }

  const persistSession = sess => {
    currentSession = sess;
    if (useBrowserStorage) {
      try {
        if (sess) storage.setItem(AUTH_SESSION_KEY, JSON.stringify(sess));
        else storage.removeItem(AUTH_SESSION_KEY);
      } catch {}
    }
    for (const fn of authListeners) {
      try { fn(sess ? 'SIGNED_IN' : 'SIGNED_OUT', sess); } catch {}
    }
  };

  const primaryKeyFor = table => {
    if (table === 'online_profiles') return 'user_id';
    if (table === 'online_rooms') return 'room_code';
    if (table === 'online_careers') return 'room_code';
    if (table === 'online_matches') return 'match_uid';
    return 'id';
  };

  return {
    mode: 'local-multitab',
    auth: {
      async getSession() {
        return { data: { session: currentSession }, error: null };
      },
      onAuthStateChange(cb) {
        authListeners.add(cb);
        return { unsubscribe: () => authListeners.delete(cb) };
      },
      async signUp({ email, password, displayName }) {
        const cleanEmail = String(email ?? '').trim().toLowerCase();
        const cleanName = String(displayName ?? '').trim() || cleanEmail.split('@')[0] || 'Mánager';
        if (!cleanEmail.includes('@')) return { data: null, error: new Error('Ingresa un correo electrónico válido.') };
        if (String(password ?? '').length < 6) return { data: null, error: new Error('La contraseña debe tener al menos 6 caracteres.') };
        const users = readTable('_auth_users');
        if (users.some(u => u.email === cleanEmail)) {
          return { data: null, error: new Error('Ya existe una cuenta registrada con ese correo.') };
        }
        const user = {
          id: `usr_${hashSimple(cleanEmail)}_${randomId('u').slice(4, 10)}`,
          email: cleanEmail,
          user_metadata: { display_name: cleanName },
          created_at: new Date().toISOString()
        };
        users.push({ ...user, passwordHash: hashSimple(password) });
        writeTable('_auth_users', users);
        const session = { access_token: `local_tok_${user.id}`, user };
        persistSession(session);
        return { data: { user, session }, error: null };
      },
      async signInWithPassword({ email, password }) {
        const cleanEmail = String(email ?? '').trim().toLowerCase();
        const users = readTable('_auth_users');
        const found = users.find(u => u.email === cleanEmail);
        if (!found || found.passwordHash !== hashSimple(password)) {
          return { data: null, error: new Error('Correo o contraseña incorrectos.') };
        }
        const user = { id: found.id, email: found.email, user_metadata: found.user_metadata, created_at: found.created_at };
        const session = { access_token: `local_tok_${user.id}`, user };
        persistSession(session);
        return { data: { user, session }, error: null };
      },
      async signInWithGoogle() {
        const email = `google_${randomId('g').slice(2, 8)}@gmail.com`;
        return this.signUp({ email, password: 'google_oauth_login', displayName: 'Mánager Google' });
      },
      async signOut() {
        persistSession(null);
        return { error: null };
      }
    },
    db: {
      async select(table, filters = {}) {
        const rows = readTable(table).filter(r => matchesFilter(r, filters));
        return { data: structuredClone(sortAndLimit(rows, filters)), error: null };
      },
      async insert(table, payload, { upsert = false, onConflict = '' } = {}) {
        const items = Array.isArray(payload) ? payload : [payload];
        const rows = readTable(table);
        const pk = onConflict || primaryKeyFor(table);
        const saved = [];
        for (const raw of items) {
          const item = structuredClone(raw);
          if (!item[pk] && pk === 'match_uid') item[pk] = randomId('om');
          const idx = rows.findIndex(r => r?.[pk] !== undefined && r[pk] === item[pk]);
          if (idx >= 0) {
            if (!upsert) return { data: null, error: new Error(`Registro duplicado en ${table} (${pk}).`) };
            rows[idx] = { ...rows[idx], ...item };
            saved.push(rows[idx]);
          } else {
            rows.push(item);
            saved.push(item);
          }
        }
        writeTable(table, rows);
        return { data: structuredClone(saved), error: null };
      },
      async update(table, filters, patch) {
        const rows = readTable(table);
        const updated = [];
        for (let i = 0; i < rows.length; i++) {
          if (matchesFilter(rows[i], filters)) {
            rows[i] = { ...rows[i], ...structuredClone(patch) };
            updated.push(rows[i]);
          }
        }
        writeTable(table, rows);
        return { data: structuredClone(updated), error: null };
      },
      async remove(table, filters) {
        const rows = readTable(table);
        const kept = rows.filter(r => !matchesFilter(r, filters));
        writeTable(table, kept);
        return { data: true, error: null };
      }
    },
    channel(topic) {
      const broadcastHandlers = new Map();
      let presenceHandler = null;
      let activeSub = null;
      let bc = null;
      const localPresenceKey = () => currentSession?.user?.id || clientId;

      return {
        onBroadcast(event, cb) {
          broadcastHandlers.set(event, cb);
          return this;
        },
        onPresence(cb) {
          presenceHandler = cb;
          return this;
        },
        async subscribe(initialPresence = null) {
          activeSub = hub.subscribe(topic, clientId, {
            onBroadcast: (ev, payload) => {
              broadcastHandlers.get(ev)?.(payload);
              broadcastHandlers.get('*')?.({ event: ev, payload });
            },
            onPresenceState: state => presenceHandler?.(state)
          });
          if (useBrowserStorage && typeof globalThis.BroadcastChannel === 'function') {
            bc = new globalThis.BroadcastChannel(`${LOCAL_BUS_CHANNEL}:${topic}`);
            bc.onmessage = e => {
              const msg = e.data;
              if (!msg || msg._sender === clientId) return;
              if (msg.kind === 'broadcast') {
                broadcastHandlers.get(msg.event)?.(msg.payload);
                broadcastHandlers.get('*')?.({ event: msg.event, payload: msg.payload });
              } else if (msg.kind === 'presence' && msg.presenceKey) {
                activeSub?.track(msg.presenceKey, msg.meta);
              }
            };
          }
          if (initialPresence) {
            this.track(initialPresence);
          }
          return this;
        },
        send(event, payload) {
          activeSub?.broadcast(event, payload);
          bc?.postMessage({ _sender: clientId, kind: 'broadcast', event, payload });
        },
        track(meta) {
          const pKey = localPresenceKey();
          activeSub?.track(pKey, meta);
          bc?.postMessage({ _sender: clientId, kind: 'presence', presenceKey: pKey, meta });
        },
        unsubscribe() {
          activeSub?.unsubscribe();
          activeSub = null;
          try { bc?.close(); } catch {}
          bc = null;
        }
      };
    }
  };
}

export function createCloudSupabaseClient({ url, anonKey, storage = globalThis.localStorage, fetchImpl = globalThis.fetch, WebSocketImpl = globalThis.WebSocket }) {
  let currentSession = null;
  const authListeners = new Set();

  try {
    const raw = storage?.getItem?.(AUTH_SESSION_KEY);
    if (raw) currentSession = JSON.parse(raw);
  } catch {}

  const persistSession = sess => {
    currentSession = sess;
    try {
      if (sess) storage?.setItem?.(AUTH_SESSION_KEY, JSON.stringify(sess));
      else storage?.removeItem?.(AUTH_SESSION_KEY);
    } catch {}
    for (const fn of authListeners) {
      try { fn(sess ? 'SIGNED_IN' : 'SIGNED_OUT', sess); } catch {}
    }
  };

  const authHeaders = (extra = {}) => {
    const bearer = currentSession?.access_token || (String(anonKey).startsWith('eyJ') ? anonKey : '');
    return {
      apikey: anonKey,
      ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      'Content-Type': 'application/json',
      ...extra
    };
  };

  const consumeUrlHashSession = async () => {
    const hash = globalThis.location?.hash ?? '';
    if (!hash.includes('access_token=')) return null;
    const params = new URLSearchParams(hash.replace(/^#/, ''));
    const accessToken = params.get('access_token');
    const refreshToken = params.get('refresh_token');
    if (!accessToken) return null;
    const res = await fetchImpl(`${url}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${accessToken}` }
    });
    if (!res.ok) return null;
    const user = await res.json();
    const sess = { access_token: accessToken, refresh_token: refreshToken, user };
    persistSession(sess);
    try { globalThis.history?.replaceState?.(null, '', globalThis.location.pathname + globalThis.location.search); } catch {}
    return sess;
  };

  return {
    mode: 'supabase-cloud',
    auth: {
      async getSession() {
        const fromHash = await consumeUrlHashSession().catch(() => null);
        if (fromHash) return { data: { session: fromHash }, error: null };
        return { data: { session: currentSession }, error: null };
      },
      onAuthStateChange(cb) {
        authListeners.add(cb);
        return { unsubscribe: () => authListeners.delete(cb) };
      },
      async signUp({ email, password, displayName }) {
        const res = await fetchImpl(`${url}/auth/v1/signup`, {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({
            email: String(email ?? '').trim(),
            password: String(password ?? ''),
            data: { display_name: String(displayName ?? '').trim() || 'Mánager LIDOM' }
          })
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { data: null, error: new Error(body.msg || body.error_description || body.message || 'No se pudo registrar la cuenta.') };
        }
        const session = body.access_token ? { access_token: body.access_token, refresh_token: body.refresh_token, user: body.user } : null;
        if (session) persistSession(session);
        return { data: { user: body.user ?? body, session }, error: null };
      },
      async signInWithPassword({ email, password }) {
        const res = await fetchImpl(`${url}/auth/v1/token?grant_type=password`, {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({ email: String(email ?? '').trim(), password: String(password ?? '') })
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { data: null, error: new Error(body.error_description || body.msg || body.message || 'Credenciales inválidas.') };
        }
        const session = { access_token: body.access_token, refresh_token: body.refresh_token, user: body.user };
        persistSession(session);
        return { data: { user: body.user, session }, error: null };
      },
      async signInWithGoogle({ redirectTo = globalThis.location?.origin || '' } = {}) {
        const authUrl = `${url}/auth/v1/authorize?provider=google${redirectTo ? `&redirect_to=${encodeURIComponent(redirectTo)}` : ''}`;
        if (globalThis.location && !String(globalThis.location.protocol).startsWith('app:')) {
          globalThis.location.assign(authUrl);
          return { data: { redirecting: true, url: authUrl }, error: null };
        }
        return { data: null, error: new Error('En la app de escritorio usa tu Correo y Contraseña para iniciar sesión directamente.') };
      },
      async signOut() {
        if (currentSession?.access_token) {
          await fetchImpl(`${url}/auth/v1/logout`, { method: 'POST', headers: authHeaders() }).catch(() => {});
        }
        persistSession(null);
        return { error: null };
      }
    },
    db: {
      async select(table, filters = {}) {
        const qs = new URLSearchParams({ select: '*', ...filters }).toString();
        const res = await fetchImpl(`${url}/rest/v1/${table}?${qs}`, { headers: authHeaders() });
        const body = await res.json().catch(() => []);
        if (!res.ok) return { data: null, error: new Error(body?.message || `Error consultando ${table}`) };
        return { data: body, error: null };
      },
      async insert(table, payload, { upsert = false, onConflict = '', minimal = false } = {}) {
        const qs = onConflict ? `?on_conflict=${encodeURIComponent(onConflict)}` : '';
        const prefer = minimal
          ? (upsert ? 'return=minimal,resolution=merge-duplicates' : 'return=minimal')
          : (upsert ? 'return=representation,resolution=merge-duplicates' : 'return=representation');
        const res = await fetchImpl(`${url}/rest/v1/${table}${qs}`, {
          method: 'POST',
          headers: authHeaders({ Prefer: prefer }),
          body: JSON.stringify(payload)
        });
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          return { data: null, error: new Error(body?.message || `Error insertando en ${table}`) };
        }
        if (minimal) return { data: true, error: null };
        const body = await res.json().catch(() => null);
        return { data: body, error: null };
      },
      async update(table, filters, patch) {
        const qs = new URLSearchParams(filters).toString();
        const res = await fetchImpl(`${url}/rest/v1/${table}?${qs}`, {
          method: 'PATCH',
          headers: authHeaders({ Prefer: 'return=representation' }),
          body: JSON.stringify(patch)
        });
        const body = await res.json().catch(() => null);
        if (!res.ok) return { data: null, error: new Error(body?.message || `Error actualizando ${table}`) };
        return { data: body, error: null };
      },
      async remove(table, filters) {
        const qs = new URLSearchParams(filters).toString();
        const res = await fetchImpl(`${url}/rest/v1/${table}?${qs}`, {
          method: 'DELETE',
          headers: authHeaders()
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          return { data: null, error: new Error(body?.message || `Error eliminando en ${table}`) };
        }
        return { data: true, error: null };
      }
    },
    channel(topic) {
      const broadcastHandlers = new Map();
      let presenceHandler = null;
      const presences = {};
      let ws = null;
      let hbTimer = null;
      let reconnectTimer = null;
      let closedByUser = false;
      let lastTrackedMeta = null;
      let refCounter = 1;
      const nextRef = () => String(refCounter++);
      let joinRef = nextRef();
      const fullTopic = `realtime:${topic}`;

      return {
        onBroadcast(event, cb) {
          broadcastHandlers.set(event, cb);
          return this;
        },
        onPresence(cb) {
          presenceHandler = cb;
          return this;
        },
        async subscribe(initialPresence = null) {
          if (!WebSocketImpl) return this;
          if (initialPresence) lastTrackedMeta = initialPresence;
          closedByUser = false;
          const wsUrl = url.replace(/^https:/, 'wss:').replace(/^http:/, 'ws:') + `/realtime/v1/websocket?apikey=${encodeURIComponent(anonKey)}&vsn=1.0.0`;
          const connectWs = () => new Promise(resolve => {
            let settled = false;
            const finish = () => { if (!settled) { settled = true; resolve(); } };
            joinRef = nextRef();
            const sock = new WebSocketImpl(wsUrl);
            ws = sock;
            sock.onopen = () => {
              sock.send(JSON.stringify({
                topic: fullTopic,
                event: 'phx_join',
                payload: {
                  config: {
                    broadcast: { ack: false, self: true },
                    presence: { key: currentSession?.user?.id || randomId('anon') }
                  },
                  access_token: currentSession?.access_token || anonKey
                },
                ref: joinRef,
                join_ref: joinRef
              }));
              if (hbTimer) clearInterval(hbTimer);
              hbTimer = setInterval(() => {
                if (sock?.readyState === 1) {
                  sock.send(JSON.stringify({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: nextRef() }));
                }
              }, 25000);
              if (lastTrackedMeta) this.track(lastTrackedMeta);
              finish();
            };
            sock.onerror = () => finish();
            sock.onclose = () => {
              if (hbTimer) { clearInterval(hbTimer); hbTimer = null; }
              if (!closedByUser) {
                clearTimeout(reconnectTimer);
                reconnectTimer = setTimeout(() => { void connectWs(); }, 1500);
              }
              finish();
            };
            sock.onmessage = msgEv => {
              try {
                const msg = JSON.parse(msgEv.data);
                if (msg.event === 'broadcast' && msg.payload?.event) {
                  broadcastHandlers.get(msg.payload.event)?.(msg.payload.payload);
                  broadcastHandlers.get('*')?.({ event: msg.payload.event, payload: msg.payload.payload });
                } else if (msg.event === 'presence_state' && msg.payload) {
                  for (const k of Object.keys(presences)) delete presences[k];
                  for (const [k, v] of Object.entries(msg.payload)) presences[k] = v.metas ?? v;
                  presenceHandler?.({ ...presences });
                } else if (msg.event === 'presence_diff' && msg.payload) {
                  for (const [k, v] of Object.entries(msg.payload.joins ?? {})) {
                    presences[k] = v.metas ?? v;
                  }
                  for (const k of Object.keys(msg.payload.leaves ?? {})) {
                    delete presences[k];
                  }
                  presenceHandler?.({ ...presences });
                }
              } catch {}
            };
          });
          await connectWs();
          return this;
        },
        send(event, payload) {
          if (ws?.readyState === 1) {
            ws.send(JSON.stringify({
              topic: fullTopic,
              event: 'broadcast',
              payload: { type: 'broadcast', event, payload },
              ref: nextRef(),
              join_ref: joinRef
            }));
          }
        },
        track(meta) {
          if (meta) lastTrackedMeta = meta;
          if (ws?.readyState === 1) {
            ws.send(JSON.stringify({
              topic: fullTopic,
              event: 'presence',
              payload: { type: 'presence', event: 'track', payload: meta },
              ref: nextRef(),
              join_ref: joinRef
            }));
          }
        },
        unsubscribe() {
          closedByUser = true;
          clearTimeout(reconnectTimer);
          if (hbTimer) clearInterval(hbTimer);
          hbTimer = null;
          try { ws?.close(); } catch {}
          ws = null;
        }
      };
    }
  };
}

export function getOnlineClient({ storage = globalThis.localStorage, hub = DEFAULT_SHARED_HUB } = {}) {
  const cfg = readSupabaseConfig(storage);
  if (cfg.configured) {
    return createCloudSupabaseClient({ url: cfg.url, anonKey: cfg.anonKey, storage });
  }
  return createLoopbackSupabaseClient({ hub, storage });
}
