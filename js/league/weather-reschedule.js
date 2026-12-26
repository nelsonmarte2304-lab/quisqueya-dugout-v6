import {RULES} from '../core/rules.js';
import {stadiumForGame,stadiumForTeam} from './stadiums.js';

export const RAIN_MONTHS = Object.freeze([10, 11]);

export const RAIN_COOLING_MODIFIER = Object.freeze({
  battersRemaining: 6,
  zoneShift: -0.045,
  whiffShift: -0.02,
  velocityShiftMph: -1.5
});

const STADIUM_RAIN_FACTOR = Object.freeze({
  quisqueya: 1.0,
  cibao: 1.15,
  'julian-javier': 1.1,
  'tetelo-vargas': 0.95,
  'francisco-micheli': 0.9
});

function parseIsoDate(date){
  if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return null;
  const [y,m,d]=date.split('-').map(Number);
  return {y,m,d,utc:new Date(Date.UTC(y,m-1,d))};
}

function addDaysIso(date,days){
  const parsed=parseIsoDate(date);
  if(!parsed)throw Error('Fecha inválida para reprogramación.');
  const next=new Date(parsed.utc);
  next.setUTCDate(next.getUTCDate()+days);
  return next.toISOString().slice(0,10);
}

function weekMondayIso(date){
  const parsed=parseIsoDate(date);
  if(!parsed)return date;
  const monday=new Date(parsed.utc);
  monday.setUTCDate(monday.getUTCDate()-((monday.getUTCDay()+6)%7));
  return monday.toISOString().slice(0,10);
}

export function isRainSeasonDate(date){
  const parsed=parseIsoDate(date);
  if(!parsed)return false;
  return RAIN_MONTHS.includes(parsed.m);
}

export function rainProbabilityForDate(date,stadiumId='quisqueya'){
  if(!isRainSeasonDate(date))return 0;
  const month=Number(date.slice(5,7));
  const base=month===10?0.15:0.13;
  const factor=STADIUM_RAIN_FACTOR[stadiumId]??1.0;
  return Math.round(Math.min(0.24,base*factor)*1000)/1000;
}

/**
 * Reglamento LIDOM moderno:
 * - Juego Legal Oficial tras completar 5 entradas (o 4½ con el local ganando), sin empate.
 * - Empate o < 4½ entradas (o 5ª baja sin completar con local abajo/empatado) -> Juego Suspendido.
 */
export function isOfficialRainGame(matchState){
  if(!matchState||!matchState.score)return false;
  const {inning,half,outs=0,score}=matchState;
  if(score.home===score.away)return false;
  if(inning>5)return true;
  if(inning===5&&half==='BOTTOM'){
    if(score.home>score.away)return true;
    if(outs>=3)return true;
  }
  return false;
}

export function evaluateWeatherInterruption(matchState,date,{forcedEvent=null,roll=null,stadiumId='quisqueya'}={}){
  if(forcedEvent==='BRIEF_DELAY'){
    return {kind:'BRIEF_DELAY',minutes:35,cooling:RAIN_COOLING_MODIFIER};
  }
  if(forcedEvent==='STOPPAGE'){
    return {kind:isOfficialRainGame(matchState)?'OFFICIAL_GAME':'SUSPENDED'};
  }
  if(!isRainSeasonDate(date)||typeof roll!=='number'||!Number.isFinite(roll)){
    return {kind:'CLEAR'};
  }
  const prob=rainProbabilityForDate(date,stadiumId);
  if(roll>=prob)return {kind:'CLEAR'};
  if(roll<prob*0.6)return {kind:'BRIEF_DELAY',minutes:35,cooling:RAIN_COOLING_MODIFIER};
  return {kind:isOfficialRainGame(matchState)?'OFFICIAL_GAME':'SUSPENDED'};
}

export function isDoubleheaderDateForTeam(career,date,teamUid){
  if(!career?.universe?.rosterCalendar||!date||!teamUid)return false;
  const day=career.universe.rosterCalendar.find(d=>d?.date===date);
  if(!day||!Array.isArray(day.games))return false;
  const count=day.games.filter(g=>!g.postponed&&!g.cancelled&&(g.homeTeamUid===teamUid||g.awayTeamUid===teamUid)).length;
  return count>=2;
}

export function dailyRosterLimitForDate(career,date,teamUid){
  return RULES.dailyRosterMax+(isDoubleheaderDateForTeam(career,date,teamUid)?1:0);
}

function dayGamesMap(calendar){
  const map=new Map();
  for(const day of calendar??[]){
    if(!day?.date)continue;
    map.set(day.date,Array.isArray(day.games)?day.games:[]);
  }
  return map;
}

function teamBusyOnDate(games,teamUid){
  return games.some(g=>!g.postponed&&!g.cancelled&&(g.homeTeamUid===teamUid||g.awayTeamUid===teamUid));
}

function stadiumBusyOnDate(games,stadiumId){
  if(!stadiumId)return false;
  return games.some(g=>!g.postponed&&!g.cancelled&&stadiumForGame(g)?.id===stadiumId);
}

/**
 * Prioridad 1: Siguiente fecha libre común en su sede original (respetando estadio compartido).
 * Prioridad 2: Doble Cartelera en la próxima visita del rival a la casa del home club original.
 * Fallback: Primer día libre posterior al final del calendario regular con sede original libre.
 */
export function findRescheduleSlot(career,fixture,{mode='POSTPONED'}={}){
  const calendar=career?.universe?.rosterCalendar??[];
  if(!fixture?.date||!fixture?.homeTeamUid||!fixture?.awayTeamUid)
    throw Error('Partido inválido para reprogramar.');
  const byDate=dayGamesMap(calendar);
  const dates=calendar.map(d=>d.date).filter(Boolean).sort();
  const lastDate=dates.at(-1)??fixture.date;
  const originalStadiumId=stadiumForTeam(fixture.homeTeamUid)?.id??null;

  // Prioridad 1: recorrer cada día calendario desde fixture.date + 1 hasta lastDate buscando fecha libre común
  let cursor=addDaysIso(fixture.date,1);
  while(cursor<=lastDate){
    const games=byDate.get(cursor)??[];
    const homeBusy=teamBusyOnDate(games,fixture.homeTeamUid);
    const awayBusy=teamBusyOnDate(games,fixture.awayTeamUid);
    const venueBusy=stadiumBusyOnDate(games,originalStadiumId);
    if(!homeBusy&&!awayBusy&&!venueBusy){
      return {
        strategy:'COMMON_OFF_DAY',
        targetDate:cursor,
        doubleheader:false,
        homeTeamUid:fixture.homeTeamUid,
        awayTeamUid:fixture.awayTeamUid,
        stadiumId:originalStadiumId,
        regulationInnings:9,
        isSuspendedContinuation:mode==='SUSPENDED'
      };
    }
    cursor=addDaysIso(cursor,1);
  }

  // Prioridad 2: próxima visita del rival a la casa del home club original (doble cartelera)
  for(const day of calendar){
    if(!day?.date||day.date<=fixture.date)continue;
    const matchVisit=(day.games??[]).find(g=>
      g.homeTeamUid===fixture.homeTeamUid&&g.awayTeamUid===fixture.awayTeamUid&&!g.doubleheader);
    if(matchVisit){
      const isSuspended=mode==='SUSPENDED';
      return {
        strategy:'DOUBLEHEADER_ORIGINAL_HOME',
        targetDate:day.date,
        doubleheader:true,
        homeTeamUid:fixture.homeTeamUid,
        awayTeamUid:fixture.awayTeamUid,
        stadiumId:originalStadiumId,
        existingGameId:matchVisit.gameId,
        game1RegulationInnings:isSuspended?9:7,
        game2RegulationInnings:isSuspended?9:7,
        isSuspendedContinuation:isSuspended
      };
    }
  }

  // Fallback: primer día tras cierre del calendario con sede libre
  let afterDate=addDaysIso(lastDate,1);
  for(let i=0;i<30;i++){
    const games=byDate.get(afterDate)??[];
    if(!teamBusyOnDate(games,fixture.homeTeamUid)&&!teamBusyOnDate(games,fixture.awayTeamUid)&&!stadiumBusyOnDate(games,originalStadiumId)){
      return {
        strategy:'POST_SEASON_MAKEUP',
        targetDate:afterDate,
        doubleheader:false,
        homeTeamUid:fixture.homeTeamUid,
        awayTeamUid:fixture.awayTeamUid,
        stadiumId:originalStadiumId,
        regulationInnings:9,
        isSuspendedContinuation:mode==='SUSPENDED'
      };
    }
    afterDate=addDaysIso(afterDate,1);
  }
  throw Error('No se encontró fecha disponible para reprogramar el partido.');
}

function nextMakeupGameId(calendar,basePrefix='makeup'){
  const existing=new Set(calendar.flatMap(d=>(d.games??[]).map(g=>g.gameId)));
  let idx=1;
  while(existing.has(`${basePrefix}-${idx}`))idx++;
  return `${basePrefix}-${idx}`;
}

export function rescheduleRainGame(career,fixture,{mode='POSTPONED',suspendedState=null}={}){
  if(!career?.universe?.rosterCalendar)throw Error('Calendario no disponible para reprogramar.');
  const slot=findRescheduleSlot(career,fixture,{mode});
  const calendar=career.universe.rosterCalendar.map(day=>({...day,games:[...(day.games??[])]}));

  // Remover juego original de fixture.date
  const origDayIdx=calendar.findIndex(d=>d.date===fixture.date);
  if(origDayIdx<0)throw Error('La jornada original no existe en el calendario.');
  const origGame=calendar[origDayIdx].games.find(g=>
    g.gameId===fixture.gameId||(g.homeTeamUid===fixture.homeTeamUid&&g.awayTeamUid===fixture.awayTeamUid));
  if(!origGame)throw Error('No se encontró el partido original en la jornada.');
  calendar[origDayIdx].games=calendar[origDayIdx].games.filter(g=>g!==origGame);

  const newGameId=origGame.gameId||nextMakeupGameId(calendar);
  let rescheduledGame;

  if(slot.doubleheader){
    const targetIdx=calendar.findIndex(d=>d.date===slot.targetDate);
    if(targetIdx<0)throw Error('La fecha destino de doble cartelera no existe.');
    const targetDay=calendar[targetIdx];
    const existingIdx=targetDay.games.findIndex(g=>g.gameId===slot.existingGameId);
    if(existingIdx<0)throw Error('No se encontró el partido base para la doble cartelera.');
    const existingGame=targetDay.games[existingIdx];

    if(mode==='SUSPENDED'){
      // Juego 1: continuación del juego suspendido hasta completar 9 innings completos.
      // Juego 2: juego programado originalmente en esa visita.
      const game1={
        ...origGame,
        gameId:newGameId,
        doubleheader:true,
        doubleheaderGame:1,
        regulationInnings:9,
        isSuspendedContinuation:true,
        rescheduledFromDate:fixture.date
      };
      const game2={
        ...existingGame,
        doubleheader:true,
        doubleheaderGame:2,
        regulationInnings:9
      };
      targetDay.games.splice(existingIdx,1,game1,game2);
      rescheduledGame={...game1,date:slot.targetDate,round:targetDay.round,week:targetDay.week};
    }else{
      // Juego nuevo pospuesto sin iniciar -> ambos juegos de la doble cartelera a 7 entradas.
      const game1={
        ...existingGame,
        doubleheader:true,
        doubleheaderGame:1,
        regulationInnings:7
      };
      const game2={
        ...origGame,
        gameId:newGameId,
        doubleheader:true,
        doubleheaderGame:2,
        regulationInnings:7,
        rescheduledFromDate:fixture.date
      };
      targetDay.games.splice(existingIdx,1,game1,game2);
      rescheduledGame={...game2,date:slot.targetDate,round:targetDay.round,week:targetDay.week};
    }
  }else{
    rescheduledGame={
      ...origGame,
      gameId:newGameId,
      regulationInnings:9,
      ...(mode==='SUSPENDED'?{isSuspendedContinuation:true}:{}),
      rescheduledFromDate:fixture.date
    };
    const existingDayIdx=calendar.findIndex(d=>d.date===slot.targetDate);
    if(existingDayIdx>=0){
      calendar[existingDayIdx].games.push(rescheduledGame);
      rescheduledGame={...rescheduledGame,date:slot.targetDate,round:calendar[existingDayIdx].round,week:calendar[existingDayIdx].week};
    }else{
      const maxRound=calendar.reduce((m,d)=>Math.max(m,Number(d.round)||0),0);
      const newDay={
        round:maxRound+1,
        date:slot.targetDate,
        week:weekMondayIso(slot.targetDate),
        isMakeupRound:true,
        games:[rescheduledGame]
      };
      calendar.push(newDay);
      calendar.sort((a,b)=>a.date.localeCompare(b.date));
      rescheduledGame={...rescheduledGame,date:newDay.date,round:newDay.round,week:newDay.week};
    }
  }

  const prevWeather=career.universe?.weather??{};
  const prevSuspended={...(prevWeather.suspendedGames??{})};
  if(mode==='SUSPENDED'&&suspendedState){
    prevSuspended[newGameId]=structuredClone(suspendedState);
  }
  const prevDoubleheaders={...(prevWeather.doubleheaderDates??{})};
  if(slot.doubleheader){
    const currentSet=new Set(prevDoubleheaders[slot.targetDate]??[]);
    currentSet.add(fixture.homeTeamUid);
    currentSet.add(fixture.awayTeamUid);
    prevDoubleheaders[slot.targetDate]=[...currentSet];
  }
  const reschedules=[
    ...(prevWeather.reschedules??[]),
    {
      gameId:newGameId,
      fromDate:fixture.date,
      toDate:slot.targetDate,
      homeTeamUid:fixture.homeTeamUid,
      awayTeamUid:fixture.awayTeamUid,
      strategy:slot.strategy,
      doubleheader:slot.doubleheader,
      mode
    }
  ];

  const nextTeams={...career.teams};
  const origDayGames=calendar[origDayIdx].games;
  for(const tUid of [fixture.homeTeamUid,fixture.awayTeamUid]){
    const team=nextTeams[tUid];
    if(!team?.rosterPlan)continue;
    if(!teamBusyOnDate(origDayGames,tUid)){
      const rp={...team.rosterPlan};
      if(rp.daily&&Object.hasOwn(rp.daily,fixture.date)){
        const nextDaily={...rp.daily};
        delete nextDaily[fixture.date];
        rp.daily=nextDaily;
      }
      if(rp.startingPitchers&&Object.hasOwn(rp.startingPitchers,fixture.date)){
        const nextSp={...rp.startingPitchers};
        delete nextSp[fixture.date];
        rp.startingPitchers=nextSp;
      }
      if(rp.battingLineups&&Object.hasOwn(rp.battingLineups,fixture.date)){
        const nextLineups={...rp.battingLineups};
        delete nextLineups[fixture.date];
        rp.battingLineups=nextLineups;
      }
      nextTeams[tUid]={...team,rosterPlan:rp};
    }
  }

  return {
    career:{
      ...career,
      teams:nextTeams,
      universe:{
        ...career.universe,
        rosterCalendar:calendar,
        weather:{
          ...prevWeather,
          suspendedGames:prevSuspended,
          doubleheaderDates:prevDoubleheaders,
          reschedules
        }
      }
    },
    slot,
    rescheduledGame
  };
}

export function resumeSuspendedMatchState(suspendedState,{resumedDate=null,newMatchId=null}={}){
  if(!suspendedState||typeof suspendedState!=='object')throw Error('No hay estado suspendido para reanudar.');
  const next=structuredClone(suspendedState);
  next.rules={...(next.rules??{}),regulationInnings:9};
  if(newMatchId){
    next.matchId=newMatchId;
  }
  next.events=(next.events??[]).map((ev,idx)=>({
    ...ev,
    sequence:idx+1,
    eventId:`${next.matchId}:${idx+1}`
  }));
  next.nextSequence=next.events.length+1;
  if(next.bases&&typeof next.bases==='object'){
    const defSide=next.half==='BOTTOM'?'away':'home';
    for(const base of ['first','second','third']){
      if(typeof next.bases[base]==='string'&&next.bases[base]){
        next.bases[base]={
          playerUid:next.bases[base],
          automatic:false,
          responsiblePitcherUid:next.activePitchers?.[defSide]??null
        };
      }
    }
  }
  const wasSuspended=Boolean(suspendedState.suspendedRain)||suspendedState.status==='PAUSED';
  if(suspendedState.status==='PAUSED'){
    next.status='IN_PROGRESS';
  }
  if(wasSuspended){
    next.events.push({
      eventId:`${next.matchId}:${next.nextSequence}`,
      sequence:next.nextSequence++,
      type:'GAME_RESUMED_RAIN',
      inning:next.inning,
      half:next.half,
      resumedDate
    });
  }
  return next;
}
