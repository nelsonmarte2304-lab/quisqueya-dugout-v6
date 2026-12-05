// Configuración pública de Supabase para Quisqueya Dugout V6 (Bloque 19).
// La Anon Key es pública por diseño y está protegida mediante políticas RLS en PostgreSQL.
export const SUPABASE_DEFAULT_URL = 'https://tmbtceklfkrodunyzsik.supabase.co';
export const SUPABASE_DEFAULT_ANON_KEY = 'sb_publishable_mGrbRhXC2dQzoL7kY_A9dg_uvVgw7Ar';

const OVERRIDE_STORAGE_KEY = 'qd_v6_b19_supabase_override';

export function readSupabaseConfig(storage = globalThis.localStorage) {
  let url = SUPABASE_DEFAULT_URL.trim();
  let anonKey = SUPABASE_DEFAULT_ANON_KEY.trim();
  try {
    const raw = storage?.getItem?.(OVERRIDE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed?.url === 'string' && parsed.url.trim()) url = parsed.url.trim();
      if (typeof parsed?.anonKey === 'string' && parsed.anonKey.trim()) anonKey = parsed.anonKey.trim();
    }
  } catch {}
  const normalizedUrl = url.replace(/\/+$/, '');
  const configured = Boolean(normalizedUrl.startsWith('https://') && anonKey.length > 20);
  return {
    url: normalizedUrl,
    anonKey,
    configured,
    mode: configured ? 'supabase-cloud' : 'local-multitab'
  };
}

export function saveSupabaseConfigOverride({ url = '', anonKey = '' } = {}, storage = globalThis.localStorage) {
  const cleanUrl = String(url ?? '').trim().replace(/\/+$/, '');
  const cleanKey = String(anonKey ?? '').trim();
  if (!cleanUrl && !cleanKey) {
    try { storage?.removeItem?.(OVERRIDE_STORAGE_KEY); } catch {}
    return readSupabaseConfig(storage);
  }
  if (!cleanUrl.startsWith('https://')) {
    throw new Error('La URL del proyecto Supabase debe comenzar con https:// (ej. https://xyz.supabase.co).');
  }
  if (cleanKey.length < 20) {
    throw new Error('La Anon Key pública de Supabase no parece válida.');
  }
  try {
    storage?.setItem?.(OVERRIDE_STORAGE_KEY, JSON.stringify({ url: cleanUrl, anonKey: cleanKey }));
  } catch {}
  return readSupabaseConfig(storage);
}
