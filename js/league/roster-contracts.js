import {hasMlbStatus,readManagerProfile} from '../core/manager-profile.js';
import {seasonLabelForYear,seasonYear} from './calendar-seasons.js';
import {careerSeasonStats} from './career-season-stats.js';
import {CONTRACT_ROLES,inferContractRole} from './contract-roles.js';
import {playerMoraleValue} from './player-morale.js';
import {FIRST_SEASON_YEAR} from './regular-schedule.js';
import {tradePlayerOvr} from './trade-evaluation.js';

export const CONTRACT_SEASON_COUNTS=Object.freeze([1,2,3]);
export const ROOKIE_CONTRACT_SEASON_COUNTS=Object.freeze([6,7]);
export const STAT_INCENTIVE_TYPES=Object.freeze({
  HR:{id:'HR',group:'batter',label:'Jonrones (HR)',unit:'HR',presets:[5,8,10,12,15],defaultTarget:8},
  RBI:{id:'RBI',group:'batter',label:'Carreras Impulsadas (RBI)',unit:'RBI',presets:[20,30,40,50],defaultTarget:30},
  H:{id:'H',group:'batter',label:'Hits (H)',unit:'H',presets:[40,50,60,70],defaultTarget:50},
  SB:{id:'SB',group:'batter',label:'Bases Robadas (SB)',unit:'SB',presets:[5,10,15,20],defaultTarget:10},
  SO:{id:'SO',group:'pitcher',label:'Ponches (SO / K)',unit:'K',presets:[35,45,60,75],defaultTarget:45},
  SV:{id:'SV',group:'pitcher',label:'Juegos Salvados (SV)',unit:'SV',presets:[5,8,12,15],defaultTarget:10},
  W:{id:'W',group:'pitcher',label:'Victorias (W)',unit:'W',presets:[3,5,7,9],defaultTarget:5}
});
export const AWARD_INCENTIVE_TYPES=Object.freeze({
  mvp_regular:{id:'mvp_regular',label:'MVP de la Serie Regular'},
  mvp_round_robin:{id:'mvp_round_robin',label:'MVP del Round Robin'},
  mvp_final:{id:'mvp_final',label:'MVP de la Serie Final'},
  player_of_week:{id:'player_of_week',label:'Jugador de la Semana'},
  player_of_month:{id:'player_of_month',label:'Jugador del Mes'},
  gold_glove:{id:'gold_glove',label:'Guante de Oro'}
});
const pesosFmt=new Intl.NumberFormat('es-DO',{style:'currency',currency:'DOP',maximumFractionDigits:0});
export function formatIncentiveClause(clause){
  if(!clause||typeof clause!=='object')return '';
  if(clause.kind==='stat'){
    const meta=STAT_INCENTIVE_TYPES[clause.stat];
    return `${meta?.label??clause.stat} ≥ ${clause.target} ${meta?.unit??clause.stat}`;
  }
  if(clause.kind==='award'){
    return AWARD_INCENTIVE_TYPES[clause.award]?.label??clause.award;
  }
  return '';
}
const isRecord=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const validSalary=value=>Number.isSafeInteger(value)&&value>0;
const validBudget=value=>Number.isSafeInteger(value)&&value>=0;
const maxFutureYears=Math.max(...CONTRACT_SEASON_COUNTS);

export const contractEndYear=contract=>contract.startYear+contract.seasonCount-1;

export function contractYearsRemaining(history,year){
  const last=Array.isArray(history)?history.at(-1):null;
  if(!last)return 0;
  if(Number.isInteger(last.yearsRemaining))return Math.max(0,last.yearsRemaining);
  return Math.max(0,contractEndYear(last)-year+1);
}

export function contractForYear(history,year){
  return history.find(contract=>contract.startYear<=year&&year<=contractEndYear(contract));
}

export function payrollForYear(team,year){
  const salaries=Object.values(team.rosterContracts??{}).reduce((sum,history)=>
    sum+BigInt(contractForYear(history,year)?.perSeasonPesos??0),0n);
  const incentives=BigInt(team.incentivePayouts?.[year]??0);
  return salaries+incentives;
}

export function payrollBudgetYears(year){
  return Array.from({length:Math.min(maxFutureYears+1,9999-year)},(_,offset)=>year+offset);
}

export function editPayrollBudget(career,year,limit){
  const current=seasonYear(career.universe.seasonLabel);
  if(current===null||!payrollBudgetYears(current).includes(year))
    throw Error('Elige una temporada dentro del horizonte de nómina.');
  const teamUid=career.manager.currentTeamUid,team=career.teams[teamUid];
  if(limit!==null&&!validBudget(limit))throw Error('Escribe un límite en pesos enteros, mayor o igual a cero.');
  if(limit!==null&&BigInt(limit)<payrollForYear(team,year))
    throw Error('El límite debe cubrir los sueldos ya comprometidos para esa temporada.');
  const previous=team.payrollBudgets??{};
  if((previous[year]??null)===limit)return career;
  const payrollBudgets={...previous};
  if(limit===null)delete payrollBudgets[year];
  else payrollBudgets[year]=limit;
  return {...career,teams:{...career.teams,[teamUid]:{...team,payrollBudgets}}};
}

export function contractStartYear(history,year){
  const last=history.at(-1);
  if(!last||contractEndYear(last)<year)return year;
  return contractEndYear(last)===year?year+1:null;
}

function normalizeIncentives(incentives){
  if(!incentives||typeof incentives!=='object')return undefined;
  const clean={};
  const weekly=Number(incentives.weeklyAwardBonus??0);
  const season=Number(incentives.seasonAwardBonus??0);
  const stat=Number(incentives.statMilestoneBonus??0);
  if(Number.isSafeInteger(weekly)&&weekly>0)clean.weeklyAwardBonus=weekly;
  if(Number.isSafeInteger(season)&&season>0)clean.seasonAwardBonus=season;
  if(Number.isSafeInteger(stat)&&stat>0)clean.statMilestoneBonus=stat;
  if(typeof incentives.statTarget==='string'&&incentives.statTarget.trim())clean.statTarget=incentives.statTarget.trim();
  if(Array.isArray(incentives.clauses)){
    const clauses=[];
    for(const raw of incentives.clauses){
      if(!raw||typeof raw!=='object')continue;
      const bonusPesos=Math.round(Number(raw.bonusPesos??0));
      if(!Number.isSafeInteger(bonusPesos)||bonusPesos<=0)continue;
      if(raw.kind==='stat'&&Object.hasOwn(STAT_INCENTIVE_TYPES,raw.stat)){
        const target=Math.round(Number(raw.target??0));
        if(!Number.isInteger(target)||target<=0)continue;
        clauses.push({id:String(raw.id||`stat_${raw.stat}_${target}`),kind:'stat',stat:raw.stat,target,bonusPesos});
      }else if(raw.kind==='award'&&Object.hasOwn(AWARD_INCENTIVE_TYPES,raw.award)){
        clauses.push({id:String(raw.id||`award_${raw.award}`),kind:'award',award:raw.award,bonusPesos});
      }
    }
    if(clauses.length)clean.clauses=clauses;
  }
  return Object.keys(clean).length?clean:undefined;
}

function prepareRosterAgreement(career,playerUid,{seasonCount,perSeasonPesos,rolContrato,incentives}){
  const teamUid=career.manager.currentTeamUid,team=career.teams[teamUid];
  if(!team.candidatePlayerUids.includes(playerUid)||!Object.hasOwn(career.players,playerUid)||career.players[playerUid].retired)
    throw Error('Selecciona un jugador disponible de la plantilla de tu franquicia.');
  const year=seasonYear(career.universe.seasonLabel);
  if(year===null)throw Error('Abre una temporada válida para registrar un contrato.');
  const contracts=team.rosterContracts??{};
  const history=contracts[playerUid]??[];
  const startYear=contractStartYear(history,year);
  if(startYear===null)throw Error('Ya hay un contrato que cubre la próxima temporada.');
  if(!CONTRACT_SEASON_COUNTS.includes(seasonCount)||startYear+seasonCount>9999)
    throw Error('Elige una duración válida de una a tres temporadas.');
  if(!validSalary(perSeasonPesos))throw Error('Escribe un sueldo anual positivo en pesos enteros.');
  const player=career.players[playerUid];
  const hasExplicitRole=Object.hasOwn(CONTRACT_ROLES,rolContrato);
  const cleanIncentives=normalizeIncentives(incentives);
  return {
    registeredYear:year,
    startYear,
    seasonCount,
    perSeasonPesos,
    ...(hasExplicitRole?{rolContrato}:{}),
    ...(cleanIncentives?{incentives:cleanIncentives}:{})
  };
}

function firstOverBudgetYear(team,{startYear,seasonCount,perSeasonPesos}){
  for(let coveredYear=startYear;coveredYear<startYear+seasonCount;coveredYear++){
    const limit=team.payrollBudgets?.[coveredYear];
    if(limit!==undefined&&payrollForYear(team,coveredYear)+BigInt(perSeasonPesos)>BigInt(limit))
      return coveredYear;
  }
  return null;
}

export function assessRosterOffer(career,playerUid,terms,options={}){
  const agreement=prepareRosterAgreement(career,playerUid,terms);
  const team=career.teams[career.manager.currentTeamUid],player=career.players[playerUid];
  const fields=player.listedPosition==='P'?['controlRating','staminaRating']:['contact','fielding','speed'];
  const ratings=fields.map(field=>player.legacyRatings?.[field]).filter(value=>Number.isInteger(value)&&value>=1&&value<=99);
  const average=ratings.length?Math.round(ratings.reduce((sum,value)=>sum+value,0)/ratings.length):65;
  // El modelo de prueba aplica un descuento de 5 puntos porcentuales por temporada adicional.
  const baseAsk=200000+average*2000;
  const termAsk=baseAsk*(105-5*agreement.seasonCount)/100;
  const modifiers=readManagerProfile(career).modifiers;
  let askFactor=1;
  if(options.isFreeAgent&&(modifiers.freeAgentImportCostMultiplier??1)<1){
    askFactor*=modifiers.freeAgentImportCostMultiplier;
  }
  if((modifiers.mlbNegotiationDiscount??0)>0&&hasMlbStatus(player,tradePlayerOvr(playerUid))){
    askFactor*=(1-modifiers.mlbNegotiationDiscount);
  }
  const adjustedTermAsk=askFactor===1?termAsk:Math.round(termAsk*askFactor);
  const ovr=tradePlayerOvr(playerUid,career)??average;
  const ROLE_TIER={estrella:4,rotacion_principal:4,cerrador_estelar:4,titular:3,preparador:3,intermediarios:3,utilidad:2,situacional:2,relevo_largo:2,emergencia:1,prospecto:1,depth_pitcher:1};
  const expectedTier=ovr>=82?4:ovr>=74?3:ovr>=67?2:1;
  const hasExplicitRole=Object.hasOwn(CONTRACT_ROLES,agreement.rolContrato);
  const offeredRole=agreement.rolContrato??inferContractRole(player);
  const offeredTier=ROLE_TIER[offeredRole]??expectedTier;
  const roleDiff=hasExplicitRole?(offeredTier-expectedTier):0;
  const roleImpactPct=!hasExplicitRole?0:(roleDiff>=1?-7:roleDiff===0?0:roleDiff===-1?9:18);
  const moraleVal=playerMoraleValue(player);
  const moraleImpactPct=moraleVal>=78?-6:moraleVal<=38?10:0;
  const incentiveBonusTotal=(agreement.incentives?.clauses??[]).reduce((s,c)=>s+(Number(c.bonusPesos)||0),0);
  const incentiveOffset=Math.min(Math.round(adjustedTermAsk*0.20),Math.round(incentiveBonusTotal*0.45));
  const fmAsk=Math.max(100000,Math.round(adjustedTermAsk*(1+(roleImpactPct+moraleImpactPct)/100))-incentiveOffset);

  const renewal=agreement.startYear>agreement.registeredYear;
  const previousSalary=renewal?team.rosterContracts[playerUid].at(-1).perSeasonPesos:0;
  const requestedSalary=Math.max(fmAsk,previousSalary);
  const ratio=requestedSalary>0?agreement.perSeasonPesos/requestedSalary:1;
  const walkedAway=ratio<0.55||(roleDiff<=-2&&ratio<0.85);
  const counter=!walkedAway&&requestedSalary>agreement.perSeasonPesos;
  const agentMood=walkedAway?'molesto':ratio<0.90?'exigente':counter?'negociable':'satisfecho';
  const responseTerms={...agreement,perSeasonPesos:Math.max(agreement.perSeasonPesos,requestedSalary)};
  return {
    responseTerms,
    counter,
    walkedAway,
    usedNeutral:!ratings.length,
    blockedYear:firstOverBudgetYear(team,responseTerms),
    fmBreakdown:{
      roleLabel:CONTRACT_ROLES[offeredRole]?.label??offeredRole,
      roleImpactPct,
      incentiveBonusTotal,
      incentiveOffset,
      moraleVal,
      moraleImpactPct,
      agentMood,
      walkedAway,
      finalAsk:requestedSalary
    }
  };
}

export function registerRosterContract(career,playerUid,terms){
  const agreement=prepareRosterAgreement(career,playerUid,terms);
  const teamUid=career.manager.currentTeamUid,team=career.teams[teamUid];
  const blockedYear=firstOverBudgetYear(team,agreement);
  if(blockedYear!==null)throw Error(`El acuerdo supera el presupuesto de nómina de ${seasonLabelForYear(blockedYear)}.`);
  const contracts=team.rosterContracts??{},history=contracts[playerUid]??[];
  const player=career.players[playerUid];
  const nextPlayers=(player&&agreement.rolContrato)?{...career.players,[playerUid]:{...player,rolContrato:agreement.rolContrato,rolContratoManual:true}}:career.players;
  return {...career,players:nextPlayers,teams:{...career.teams,[teamUid]:{...team,rosterContracts:{
    ...contracts,[playerUid]:[...history,agreement]
  }}}};
}

function appendContractInboxNotice(career,message){
  if(!career?.universe||!message)return career;
  const prev=career.universe.inbox??{messages:[],lastTradeOfferDate:'',lastMorningDigestDate:''};
  const messages=Array.isArray(prev.messages)?prev.messages:[];
  if(messages.some(m=>m.id===message.id))return career;
  return {
    ...career,
    universe:{
      ...career.universe,
      inbox:{
        ...prev,
        messages:[message,...messages].slice(0,80)
      }
    }
  };
}

export function awardContractIncentiveBonus(career,teamUid,playerUid,kind,label='',{date=''}={}){
  if(!career?.teams?.[teamUid]||!playerUid)return {career,paid:0,inboxMessage:null};
  const year=seasonYear(career.universe?.seasonLabel);
  if(year===null)return {career,paid:0,inboxMessage:null};
  const team=career.teams[teamUid];
  const contract=contractForYear(team.rosterContracts?.[playerUid]??[],year);
  const incentives=contract?.incentives;
  if(!incentives)return {career,paid:0,inboxMessage:null};

  const paidKeys=[...(team.incentivePaidKeys??[])];
  const newKeys=[];
  let totalPaid=0;
  const triggeredLabels=[];

  const legacyKey=`${year}:${playerUid}:${kind}:${label}`;
  let legacyAmount=0;
  if(kind==='weekly'||kind==='player_of_week')legacyAmount=Number(incentives.weeklyAwardBonus??0);
  else if(kind==='season'||kind==='mvp_regular')legacyAmount=Number(incentives.seasonAwardBonus??0);
  else if(kind==='stat')legacyAmount=Number(incentives.statMilestoneBonus??0);
  if(Number.isSafeInteger(legacyAmount)&&legacyAmount>0&&!paidKeys.includes(legacyKey)){
    totalPaid+=legacyAmount;
    newKeys.push(legacyKey);
    triggeredLabels.push(kind==='weekly'||kind==='player_of_week'?'Jugador de la Semana':kind==='stat'?'Meta estadística':'Premio de Temporada');
  }

  const awardTarget=kind==='weekly'?'player_of_week':kind;
  for(const clause of incentives.clauses??[]){
    if(clause.kind==='award'&&clause.award===awardTarget){
      const cKey=`${year}:${playerUid}:${awardTarget}:${label}:${clause.id}`;
      if(!paidKeys.includes(cKey)&&Number.isSafeInteger(clause.bonusPesos)&&clause.bonusPesos>0){
        totalPaid+=clause.bonusPesos;
        newKeys.push(cKey);
        triggeredLabels.push(formatIncentiveClause(clause));
      }
    }
  }

  if(totalPaid<=0)return {career,paid:0,inboxMessage:null};

  const prevPayouts=team.incentivePayouts??{};
  const nextYearTotal=(prevPayouts[year]??0)+totalPaid;
  const nextTeam={
    ...team,
    incentivePayouts:{...prevPayouts,[year]:nextYearTotal},
    incentivePaidKeys:[...paidKeys,...newKeys]
  };
  let nextCareer={...career,teams:{...career.teams,[teamUid]:nextTeam}};
  let inboxMessage=null;
  if(teamUid===career.manager?.currentTeamUid&&career.universe){
    const playerName=career.players?.[playerUid]?.name??playerUid;
    const msgDate=date||career.universe.fmClock?.date||career.universe.rosterCalendar?.[0]?.date||'';
    inboxMessage={
      id:`msg_incentive_${year}_${playerUid}_${awardTarget}_${label}`,
      date:msgDate,
      category:'board',
      priority:'normal',
      sender:`Oficina de Contratos · ${team.name}`,
      subject:`Bono de incentivo activado: ${playerName} (${pesosFmt.format(totalPaid)})`,
      body:`${playerName} cumplió la cláusula contractual (${triggeredLabels.join(', ')}). Se desembolsaron ${pesosFmt.format(totalPaid)} desde el presupuesto de nómina de la temporada ${career.universe.seasonLabel}.`,
      read:false,
      resolved:true,
      playerUid
    };
    nextCareer=appendContractInboxNotice(nextCareer,inboxMessage);
  }
  return {
    career:nextCareer,
    paid:totalPaid,
    inboxMessage
  };
}

export function evaluateStatIncentiveBonuses(career,currentDate=''){
  if(!career?.universe||!career?.teams)return {career,payouts:[]};
  const seasonLabel=career.universe.seasonLabel;
  const year=seasonYear(seasonLabel);
  if(year===null)return {career,payouts:[]};
  let stats;
  try{
    stats=careerSeasonStats(career,seasonLabel,'','regular');
  }catch{
    return {career,payouts:[]};
  }
  const batByUid=new Map((stats.batting??[]).map(r=>[r.playerUid,r]));
  const pitByUid=new Map((stats.pitching??[]).map(r=>[r.playerUid,r]));
  let next=career;
  const payouts=[];

  for(const [teamUid,team] of Object.entries(career.teams)){
    if(!team)continue;
    for(const playerUid of team.candidatePlayerUids??[]){
      const contract=contractForYear(team.rosterContracts?.[playerUid]??[],year);
      const clauses=(contract?.incentives?.clauses??[]).filter(c=>c.kind==='stat');
      if(!clauses.length)continue;
      const bat=batByUid.get(playerUid);
      const pit=pitByUid.get(playerUid);
      for(const clause of clauses){
        const meta=STAT_INCENTIVE_TYPES[clause.stat];
        if(!meta)continue;
        const row=meta.group==='batter'?bat:pit;
        const actual=Number(row?.[clause.stat]??0);
        if(actual<clause.target)continue;
        const latestTeam=next.teams[teamUid];
        const key=`${year}:${playerUid}:stat:${clause.stat}:${clause.target}:${clause.id}`;
        const paidKeys=latestTeam.incentivePaidKeys??[];
        if(paidKeys.includes(key))continue;
        const prevPayouts=latestTeam.incentivePayouts??{};
        const nextTeam={
          ...latestTeam,
          incentivePayouts:{...prevPayouts,[year]:(prevPayouts[year]??0)+clause.bonusPesos},
          incentivePaidKeys:[...paidKeys,key]
        };
        next={...next,teams:{...next.teams,[teamUid]:nextTeam}};
        payouts.push({teamUid,playerUid,clause,actual,paid:clause.bonusPesos});
        if(teamUid===next.manager?.currentTeamUid){
          const playerName=next.players?.[playerUid]?.name??playerUid;
          const msgDate=currentDate||next.universe.fmClock?.date||'';
          const msg={
            id:`msg_stat_inc_${year}_${playerUid}_${clause.stat}_${clause.target}`,
            date:msgDate,
            category:'board',
            priority:'normal',
            sender:`Oficina de Contratos · ${latestTeam.name}`,
            subject:`Bono por meta cumplido: ${playerName} (${actual} ${meta.unit})`,
            body:`${playerName} alcanzó ${actual} ${meta.unit} (meta contractual: ${clause.target} ${meta.unit}). Bono de ${pesosFmt.format(clause.bonusPesos)} pagado desde el presupuesto de la franquicia.`,
            read:false,
            resolved:true,
            playerUid
          };
          next=appendContractInboxNotice(next,msg);
        }
      }
    }
  }
  return {career:next,payouts};
}

export function registerRookieReserveContract(career,teamUid,playerUid,{year,seasonCount,perSeasonPesos}){
  const team=career.teams?.[teamUid];
  if(!team||!team.candidatePlayerUids?.includes(playerUid)||!Object.hasOwn(career.players??{},playerUid))
    throw Error('No se pudo registrar el contrato de reserva de novato.');
  if(!ROOKIE_CONTRACT_SEASON_COUNTS.includes(seasonCount))
    throw Error('Los contratos de reserva del Draft de Novatos deben ser de 6 o 7 años.');
  if(!validSalary(perSeasonPesos))
    throw Error('El salario de novato debe ser un entero positivo.');
  const contracts=team.rosterContracts??{},history=contracts[playerUid]??[];
  const agreement={registeredYear:year,startYear:year,seasonCount,perSeasonPesos,rookieReserve:true,yearsRemaining:seasonCount};
  return {...career,teams:{...career.teams,[teamUid]:{...team,rosterContracts:{...contracts,[playerUid]:[...history,agreement]}}}};
}

export function rosterContractIssues(team,players,year){
  const contracts=team.rosterContracts;
  if(contracts===undefined)return [];
  const issue={code:'ROSTER_CONTRACTS',message:'El historial de contratos de la franquicia es inválido.'};
  if(!isRecord(contracts)||!Array.isArray(team.candidatePlayerUids)||year===null)return [issue];
  for(const [playerUid,history] of Object.entries(contracts)){
    if(!team.candidatePlayerUids.includes(playerUid)||!Object.hasOwn(players,playerUid)
      ||!Array.isArray(history)||!history.length)return [issue];
    const registered=[];
    for(const agreement of history){
      const validTerm=CONTRACT_SEASON_COUNTS.includes(agreement.seasonCount)
        ||(agreement.rookieReserve===true&&ROOKIE_CONTRACT_SEASON_COUNTS.includes(agreement.seasonCount));
      const maxRegYear=agreement.rookieReserve===true?year+1:year;
      if(!isRecord(agreement)||!Number.isInteger(agreement.registeredYear)
        ||agreement.registeredYear<FIRST_SEASON_YEAR||agreement.registeredYear>maxRegYear
        ||agreement.registeredYear<(registered.at(-1)?.registeredYear??FIRST_SEASON_YEAR)
        ||!Number.isInteger(agreement.startYear)||agreement.startYear!==contractStartYear(registered,agreement.registeredYear)
        ||!validTerm||contractEndYear(agreement)>=9999
        ||!validSalary(agreement.perSeasonPesos))return [issue];
      registered.push(agreement);
    }
  }
  return [];
}

export function payrollBudgetIssues(team,current){
  const budgets=team.payrollBudgets;
  if(budgets===undefined)return [];
  const issue={code:'PAYROLL_BUDGET',message:'Hay límites de nómina con un importe o una temporada inválidos.'};
  if(!isRecord(budgets)||current===null)return [issue];
  for(const [key,limit] of Object.entries(budgets)){
    const year=Number(key);
    if(String(year)!==key||!Number.isInteger(year)||year<FIRST_SEASON_YEAR
      ||year>current+maxFutureYears||year>=9999||!validBudget(limit))return [issue];
    if(BigInt(limit)<payrollForYear(team,year))
      return [{code:'PAYROLL_BUDGET_EXCEEDED',message:`La nómina de ${seasonLabelForYear(year)} supera el límite guardado.`}];
  }
  return [];
}
