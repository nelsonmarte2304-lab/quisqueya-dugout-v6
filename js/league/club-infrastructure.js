import {seasonYear} from './calendar-seasons.js';
import {payrollBudgetYears} from './roster-contracts.js';

export const INFRASTRUCTURE_FACILITIES=Object.freeze([
  {
    id:'academy',
    name:'Academia de Liga Paralela',
    short:'Academia',
    description:'Acelera el progreso de atributos en entrenamientos y Liga Paralela (+15% por nivel).',
    maxLevel:3,
    costs:[0,3500000,6000000,9500000]
  },
  {
    id:'medical',
    name:'Centro Médico y Recuperación',
    short:'Centro Médico',
    description:'Reduce la fatiga acumulada de lanzadores y acorta bajas leves (-10% desgaste por nivel).',
    maxLevel:3,
    costs:[0,3000000,5500000,8500000]
  },
  {
    id:'videoLab',
    name:'Sala de Video y Análisis',
    short:'Sala de Video',
    description:'Mejora la preparación ofensiva en casa y la lectura de zonas en partidos locales.',
    maxLevel:3,
    costs:[0,2800000,5000000,8000000]
  }
]);

export function teamInfrastructure(team){
  const raw=team?.infrastructure??{};
  return {
    academy:Math.max(0,Math.min(3,Number(raw.academy??0)||0)),
    medical:Math.max(0,Math.min(3,Number(raw.medical??0)||0)),
    videoLab:Math.max(0,Math.min(3,Number(raw.videoLab??0)||0))
  };
}

export function infrastructureBonuses(team){
  const levels=teamInfrastructure(team);
  return {
    levels,
    trainingMultiplier:1+levels.academy*0.15,
    fatigueReductionPct:levels.medical*0.10,
    homeOffenseBonus:levels.videoLab*0.45
  };
}

export function upgradeTeamInfrastructure(career,facilityId){
  const facility=INFRASTRUCTURE_FACILITIES.find(f=>f.id===facilityId);
  if(!facility)throw Error('Instalación desconocida.');
  const teamUid=career?.manager?.currentTeamUid;
  const team=career?.teams?.[teamUid];
  if(!team)throw Error('No hay franquicia activa.');
  const current=teamInfrastructure(team);
  const currentLevel=current[facilityId]??0;
  if(currentLevel>=facility.maxLevel){
    throw Error(`${facility.name} ya alcanzó el nivel máximo (${facility.maxLevel}).`);
  }
  const nextLevel=currentLevel+1;
  const cost=facility.costs[nextLevel];
  const year=seasonYear(career?.universe?.seasonLabel)??2026;
  const budget=Number(team.payrollBudgets?.[year]??0);
  if(budget<cost){
    throw Error(`Presupuesto insuficiente para mejorar ${facility.name} (requiere RD$ ${cost.toLocaleString('es-DO')}).`);
  }
  const nextBudgets={...(team.payrollBudgets??{})};
  for(const y of payrollBudgetYears(year)){
    if(Number.isFinite(nextBudgets[y]))nextBudgets[y]=Math.max(0,nextBudgets[y]-cost);
  }
  const nextTeam={
    ...team,
    infrastructure:{...current,[facilityId]:nextLevel},
    payrollBudgets:nextBudgets,
    infrastructureSpendPesos:Number(team.infrastructureSpendPesos??0)+cost
  };
  return {
    career:{...career,teams:{...career.teams,[teamUid]:nextTeam}},
    facility,
    level:nextLevel,
    cost
  };
}
