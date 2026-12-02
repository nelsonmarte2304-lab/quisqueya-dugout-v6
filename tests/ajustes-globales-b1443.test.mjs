import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

import {createCareer} from '../js/core/game-state.js';
import {activeRepertoirePilot} from '../js/engine/career-repertoires.js';
import {CAREER_CATCHER_STEAL_MODEL} from '../js/engine/career-steal-ratings.js';
import {CAREER_HIT_ADVANCE_MODEL} from '../js/engine/career-hit-advances.js';
import {CAREER_RANGE_MODEL} from '../js/engine/career-fielding.js';
import {
  applyGlobalSimSettings,
  readGlobalSimSettings,
  saveGlobalSimSettings
} from '../js/storage/global-settings.js';
import {validateState} from '../js/storage/validation.js';

const read = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');

function makeMockStorage(){
  const map = new Map();
  return {
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v))
  };
}

test('B14.43: Ajustes de simulación globales persisten entre partidas nuevas y guardadas', () => {
  const storage = makeMockStorage();
  assert.deepEqual(readGlobalSimSettings(storage), {});

  saveGlobalSimSettings({
    attributeSimulation: activeRepertoirePilot.mode,
    stealSimulation: CAREER_CATCHER_STEAL_MODEL,
    hitAdvanceSimulation: CAREER_HIT_ADVANCE_MODEL,
    fieldingSimulation: CAREER_RANGE_MODEL
  }, storage);

  const saved = readGlobalSimSettings(storage);
  assert.equal(saved.attributeSimulation, activeRepertoirePilot.mode);
  assert.equal(saved.stealSimulation, CAREER_CATCHER_STEAL_MODEL);
  assert.equal(saved.hitAdvanceSimulation, CAREER_HIT_ADVANCE_MODEL);
  assert.equal(saved.fieldingSimulation, CAREER_RANGE_MODEL);

  // Nueva partida hereda automáticamente todos los ajustes activos
  const career1 = applyGlobalSimSettings(
    createCareer({ managerName: 'Dirigente 1', teamId: 'licey', catalog, decisions }),
    saved
  );
  assert.equal(career1.universe.attributeSimulation, activeRepertoirePilot.mode);
  assert.equal(career1.universe.stealSimulation, CAREER_CATCHER_STEAL_MODEL);
  assert.equal(career1.universe.hitAdvanceSimulation, CAREER_HIT_ADVANCE_MODEL);
  assert.equal(career1.universe.fieldingSimulation, CAREER_RANGE_MODEL);
  assert.equal(validateState(career1, { catalog, decisions }).ok, true);

  // Otra partida guardada sin esos ajustes también los recibe al cargar
  const career2 = applyGlobalSimSettings(
    createCareer({ managerName: 'Dirigente 2', teamId: 'escogido', catalog, decisions }),
    saved
  );
  assert.equal(career2.universe.attributeSimulation, activeRepertoirePilot.mode);
  assert.equal(career2.universe.fieldingSimulation, CAREER_RANGE_MODEL);
  assert.equal(validateState(career2, { catalog, decisions }).ok, true);
});
