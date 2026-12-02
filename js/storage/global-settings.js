export const GLOBAL_SIM_SETTINGS_KEY = 'qd_v6_global_simulation_settings';

export const GLOBAL_SIM_SETTING_KEYS = Object.freeze([
  'attributeSimulation',
  'stealSimulation',
  'hitAdvanceSimulation',
  'fieldingSimulation'
]);

function resolveStorage(storage){
  if(storage) return storage;
  try{
    return globalThis.localStorage ?? null;
  }catch{
    return null;
  }
}

export function readGlobalSimSettings(storage){
  const store = resolveStorage(storage);
  if(!store) return {};
  try{
    const raw = store.getItem(GLOBAL_SIM_SETTINGS_KEY);
    if(!raw) return {};
    const parsed = JSON.parse(raw);
    if(!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out = {};
    for(const key of GLOBAL_SIM_SETTING_KEYS){
      if(Object.hasOwn(parsed, key) && parsed[key] !== undefined){
        out[key] = parsed[key];
      }
    }
    return out;
  }catch{
    return {};
  }
}

export function saveGlobalSimSettings(patch, storage){
  if(!patch || typeof patch !== 'object') return readGlobalSimSettings(storage);
  const current = readGlobalSimSettings(storage);
  const next = { ...current };
  let changed = false;
  for(const key of GLOBAL_SIM_SETTING_KEYS){
    if(Object.hasOwn(patch, key) && patch[key] !== undefined && next[key] !== patch[key]){
      next[key] = patch[key];
      changed = true;
    }
  }
  const store = resolveStorage(storage);
  if(changed && store){
    try{
      store.setItem(GLOBAL_SIM_SETTINGS_KEY, JSON.stringify(next));
    }catch{}
  }
  return next;
}

export function applyGlobalSimSettings(career, settings = readGlobalSimSettings()){
  if(!career?.universe || !settings || typeof settings !== 'object') return career;
  let changed = false;
  const nextUniverse = { ...career.universe };
  for(const key of GLOBAL_SIM_SETTING_KEYS){
    if(Object.hasOwn(settings, key) && settings[key] !== undefined && nextUniverse[key] !== settings[key]){
      nextUniverse[key] = settings[key];
      changed = true;
    }
  }
  if(!changed) return career;
  return { ...career, universe: nextUniverse };
}
