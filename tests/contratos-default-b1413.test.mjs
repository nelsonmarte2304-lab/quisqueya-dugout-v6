import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {payrollForYear} from '../js/league/roster-contracts.js';
import {rosterNationality} from '../js/league/rosters.js';
import {runAiTradeStep} from '../js/league/ai-trades.js';
import {encodeCareerExport} from '../js/storage/migrations.js';
import {validateState} from '../js/storage/validation.js';
import {renderManagement} from '../js/ui/management-screen.js';

const read = file => JSON.parse(readFileSync(new URL('../data/' + file, import.meta.url), 'utf8'));
const catalog = read('catalogo_v6_base.json');
const decisions = read('approved/decisiones_protegidas.json');

test('B14.13 asigna sueldos, duraciones de 1 a 3 años y presupuestos válidos a las seis franquicias', () => {
  const base = createCareer({ managerName: 'Gerente B14.13', teamId: 'licey', catalog, decisions });
  const career = withDefaultLeagueContracts(base);

  assert.deepEqual(validateState(JSON.parse(encodeCareerExport(career)), { catalog, decisions }).errors, []);

  for(const team of Object.values(career.teams)){
    const totalPlayers = team.candidatePlayerUids.length;
    assert.equal(Object.keys(team.rosterContracts).length, totalPlayers);
    const payroll2026 = payrollForYear(team, 2026);
    assert.ok(payroll2026 > 0n, `${team.name} debe tener nómina positiva`);
    assert.ok(BigInt(team.payrollBudgets[2026]) > payroll2026, `${team.name} debe iniciar con margen disponible`);

    const durations = new Set();
    for(const uid of team.candidatePlayerUids){
      const [agreement] = team.rosterContracts[uid];
      durations.add(agreement.seasonCount);
      assert.ok(agreement.perSeasonPesos >= 150000);
      if(rosterNationality(career.players[uid]) === 'Importado'){
        assert.equal(agreement.seasonCount, 1);
      }
    }
    assert.ok(durations.has(1) && durations.has(2) && durations.has(3), `${team.name} debe mezclar contratos de 1, 2 y 3 temporadas`);
  }

  // Los trades IA siguen funcionando y respetando el presupuesto con todos los sueldos activos
  const traded = runAiTradeStep(career, { force: true });
  assert.equal(traded.executed.length, 1);
  assert.deepEqual(validateState(JSON.parse(encodeCareerExport(traded.career)), { catalog, decisions }).errors, []);

  const html = renderManagement({ career, store: {}, logos: {} }, String);
  const total = career.teams.team_licey.candidatePlayerUids.length;
  assert.match(html, new RegExp(`${total} de ${total}`));
  assert.doesNotMatch(html, /Generar sueldos base faltantes/);
});
