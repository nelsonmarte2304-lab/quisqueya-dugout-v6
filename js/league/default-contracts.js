import {seasonYear} from './calendar-seasons.js';
import {inferContractRole,playerContractRole} from './contract-roles.js';
import {payrollBudgetYears,payrollForYear} from './roster-contracts.js';
import {rosterNationality} from './rosters.js';
import {defaultSponsorsForTeam,franchiseEconomics} from './sponsors.js';
import {tradePlayerOvr} from './trade-evaluation.js';

// Escala basada en reportes de mercado LIDOM / convenio FENAPEPRO (temporada invernal ~2.5 meses, tasa ~RD$60/USD):
// - Mínimo FENAPEPRO (novato/reserva): ~RD$60,000/mes -> RD$150,000/temporada
// - Rol / banca / relevo intermedio: RD$120k–RD$280k/mes -> RD$300,000–RD$700,000/temporada
// - Regular / veterano nativo: RD$300k–RD$800k/mes -> RD$750,000–RD$2,000,000/temporada
// - Importado estándar (US$8k–US$15k/mes): RD$1,200,000–RD$2,250,000/temporada (1 año)
// - Estrella LIDOM / cartel MLB / importado élite (US$15k–US$30k+/mes): RD$2,250,000–RD$5,000,000/temporada
export const LIDOM_MIN_SEASON_SALARY = 150000;

const TEAM_HEADROOM_FACTOR = {
  team_licey: 1.24,
  team_aguilas: 1.22,
  team_escogido: 1.20,
  team_estrellas: 1.17,
  team_gigantes: 1.16,
  team_toros: 1.15
};

function hashUid(str){
  let h = 2166136261;
  for(let i = 0; i < str.length; i++){
    h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  }
  return (h >>> 0) || 1;
}

function roundSalary(amount){
  const step = amount >= 1000000 ? 50000 : 15000;
  return Math.max(LIDOM_MIN_SEASON_SALARY, Math.round(amount / step) * step);
}

function roundBudget(amount){
  return Math.ceil(amount / 500000) * 500000;
}

export function defaultContractTerms(player, year){
  const ovr = tradePlayerOvr(player.playerUid);
  const seed = hashUid(`${player.playerUid}:${player.name}`);
  const jitterPct = ((seed % 11) - 5) * 0.015; // -7.5% .. +7.5%
  const isImport = rosterNationality(player) === 'Importado';

  let baseSalary;
  if(isImport){
    if(ovr === null || ovr < 66){
      baseSalary = 1200000;
    }else if(ovr < 73){
      baseSalary = 1350000 + (ovr - 66) * 125000; // 1.35M - 2.10M
    }else if(ovr < 80){
      baseSalary = 2250000 + (ovr - 73) * 190000; // 2.25M - 3.39M
    }else{
      baseSalary = 3600000 + (ovr - 80) * 260000; // 3.60M - 5.0M+
    }
  }else if(ovr === null || ovr < 60){
    // Mínimo FENAPEPRO (novatos y reservas)
    baseSalary = LIDOM_MIN_SEASON_SALARY + Math.max(0, (ovr ?? 55) - 50) * 9000;
  }else if(ovr <= 66){
    // Jugadores de rol / banca / relevo intermedio
    baseSalary = 300000 + (ovr - 60) * 65000; // 300k - 690k
  }else if(ovr <= 72){
    // Regulares y veteranos establecidos
    baseSalary = 750000 + (ovr - 67) * 160000; // 750k - 1.55M
  }else if(ovr <= 79){
    // Titulares consolidados / abridores / cerradores
    baseSalary = 1650000 + (ovr - 73) * 180000; // 1.65M - 2.73M
  }else{
    // Estrellas LIDOM / cartel Grandes Ligas
    baseSalary = 2900000 + (ovr - 80) * 320000; // 2.90M - 5.1M+
  }

  if(player.listedPosition === 'P' && ovr !== null && ovr >= 74){
    baseSalary *= 1.06;
  }

  let seasonCount;
  if(isImport){
    seasonCount = 1;
  }else{
    const roll = seed % 100;
    if(roll < 35) seasonCount = 1;
    else if(roll < 75) seasonCount = 2;
    else seasonCount = 3;
  }

  const termFactor = (105 - 5 * seasonCount) / 100;
  const perSeasonPesos = roundSalary(baseSalary * termFactor * (1 + jitterPct));
  const rolContrato = inferContractRole(player, ovr);
  return {
    registeredYear: year,
    startYear: year,
    seasonCount,
    perSeasonPesos,
    rolContrato
  };
}

export function withDefaultLeagueContracts(career, { overwriteMissingOnly = true } = {}){
  if(!career?.teams || !career?.players || !career?.universe) return career;
  const year = seasonYear(career.universe.seasonLabel);
  if(year === null) return career;

  const budgetYears = payrollBudgetYears(year);
  const nextTeams = {};
  const nextPlayers = { ...career.players };
  let changed = false;
  let playersChanged = false;

  for(const [teamUid, team] of Object.entries(career.teams)){
    const existingContracts = team.rosterContracts ?? {};
    const rosterContracts = { ...existingContracts };
    let teamChanged = false;

    for(const playerUid of team.candidatePlayerUids ?? []){
      const player = nextPlayers[playerUid];
      if(!player || player.retired) continue;
      if(!overwriteMissingOnly || !rosterContracts[playerUid]?.length){
        rosterContracts[playerUid] = [defaultContractTerms(player, year)];
        teamChanged = true;
      }
      const lastContract = rosterContracts[playerUid]?.at(-1);
      const expectedRole = playerContractRole(player, lastContract);
      if(!player.rolContrato || (!player.rolContratoManual && player.rolContrato !== expectedRole)){
        nextPlayers[playerUid] = {
          ...player,
          rolContrato: expectedRole
        };
        playersChanged = true;
      }
      if(lastContract && !lastContract.rolContratoManual && lastContract.rolContrato !== expectedRole){
        rosterContracts[playerUid] = rosterContracts[playerUid].map((c, idx, arr) =>
          idx === arr.length - 1 ? { ...c, rolContrato: expectedRole } : c
        );
        teamChanged = true;
      }
    }

    const updatedTeam = teamChanged ? { ...team, rosterContracts } : { ...team };
    if(!Array.isArray(updatedTeam.sponsors)){
      updatedTeam.sponsors = defaultSponsorsForTeam(teamUid);
      teamChanged = true;
    }
    const existingBudgets = team.payrollBudgets ?? {};
    const payrollBudgets = { ...existingBudgets };
    const econ = franchiseEconomics(teamUid);
    const tierBudget = econ.baseBudgetPesos;

    for(const y of budgetYears){
      if(overwriteMissingOnly && payrollBudgets[y] !== undefined) continue;
      const committed = Number(payrollForYear(updatedTeam, y));
      const limit = Math.max(tierBudget, committed + 4000000);
      payrollBudgets[y] = limit;
      teamChanged = true;
    }

    if(teamChanged){
      updatedTeam.payrollBudgets = payrollBudgets;
      nextTeams[teamUid] = updatedTeam;
      changed = true;
    }else{
      nextTeams[teamUid] = team;
    }
  }

  const HIERARCHY_LOW_TO_HIGH = ['team_licey', 'team_aguilas', 'team_estrellas', 'team_gigantes', 'team_escogido', 'team_toros'];
  for(const y of budgetYears){
    let prevLimit = 0;
    for(const uid of HIERARCHY_LOW_TO_HIGH){
      const t = nextTeams[uid];
      if(!t?.payrollBudgets) continue;
      const wasMissing = career.teams[uid]?.payrollBudgets?.[y] === undefined;
      let lim = Number(t.payrollBudgets[y] ?? 0);
      if((!overwriteMissingOnly || wasMissing) && prevLimit > 0 && lim <= prevLimit){
        lim = roundBudget(prevLimit + 5000000);
        nextTeams[uid] = {
          ...t,
          payrollBudgets: { ...t.payrollBudgets, [y]: lim }
        };
        changed = true;
      }
      prevLimit = lim;
    }
  }

  return (changed || playersChanged)
    ? { ...career, ...(playersChanged ? { players: nextPlayers } : {}), ...(changed ? { teams: nextTeams } : {}) }
    : career;
}
