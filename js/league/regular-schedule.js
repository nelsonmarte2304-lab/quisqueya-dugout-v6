import {RULES} from '../core/rules.js';
import {dominicanWinterHoliday} from './dominican-winter-holidays.js';

export const FIRST_SEASON_YEAR=2026;
export const REST_DAYS_POLICY='rd-lunes-jueves-v1';
export const LEGACY_DATE_POLICY='lunes-v1';
const legacySeed=0x31d06;
export const scheduleSeed=year=>(legacySeed+Math.imul(year-FIRST_SEASON_YEAR,0x9e3779b1))>>>0;
const dateFormat=new Intl.DateTimeFormat('es-DO',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
export const scheduleDateLabel=date=>dateFormat.format(new Date(date+'T00:00:00Z'));

function shuffleCycle(cycle,seed){
  const rounds=[...cycle];
  for(let i=rounds.length-1;i>0;i--){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const j=Math.floor(seed/0x100000000*(i+1));
    [rounds[i],rounds[j]]=[rounds[j],rounds[i]];
  }
  return {rounds,seed};
}

export function buildRegularSchedule(teams,year=FIRST_SEASON_YEAR){
  const ids=teams.map(team=>team.teamUid);
  if(ids.length!==6||ids.some(id=>typeof id!=='string'||!id)||new Set(ids).size!==6)
    throw Error('El calendario requiere seis franquicias distintas.');

  const stadiumPartners=teams.filter(team=>['licey','escogido'].includes(team.id))
    .map(team=>team.teamUid);
  const rotation=[...ids];
  const firstLeg=[];
  for(let round=0;round<ids.length-1;round++){
    const games=[];
    const quisqueyaHost=stadiumPartners[round%2];
    for(let pair=0;pair<ids.length/2;pair++){
      const a=rotation[pair],b=rotation[ids.length-1-pair];
      const sharesStadiumA=stadiumPartners.includes(a),sharesStadiumB=stadiumPartners.includes(b);
      // Si los socios juegan por separado, solo uno recibe en el Quisqueya.
      const aHosts=stadiumPartners.length===2&&sharesStadiumA!==sharesStadiumB
        ? sharesStadiumA?a===quisqueyaHost:b!==quisqueyaHost
        : (round+pair)%2===0;
      const [home,away]=aHosts?[a,b]:[b,a];
      games.push({home,away});
    }
    firstLeg.push(games);
    rotation.splice(1,0,rotation.pop());
  }

  // Cada vuelta de diez jornadas incluye la ida y la vuelta de todos los cruces.
  const cycle=[...firstLeg,...firstLeg.map(games=>games.map(({home,away})=>({home:away,away:home})))];
  if(RULES.regularGamesPerTeam%cycle.length!==0)
    throw Error('El número de juegos debe permitir vueltas completas de ida y vuelta.');
  // Mezclar jornadas completas conserva el reparto de sedes y los cruces.
  let seed=scheduleSeed(year);
  const rounds=[];
  for(let start=0;start<RULES.regularGamesPerTeam;start+=cycle.length){
    const shuffled=shuffleCycle(cycle,seed);
    seed=shuffled.seed;
    if(start===0&&year>FIRST_SEASON_YEAR){
      // La fecha inaugural cambia entre temporadas consecutivas aun si coincide el sorteo.
      const legacyFirst=cycle.indexOf(shuffleCycle(cycle,legacySeed).rounds[0]);
      const opening=cycle[(legacyFirst+year-FIRST_SEASON_YEAR)%cycle.length];
      const index=shuffled.rounds.indexOf(opening);
      [shuffled.rounds[0],shuffled.rounds[index]]=[shuffled.rounds[index],shuffled.rounds[0]];
    }
    rounds.push(...shuffled.rounds);
  }
  return rounds.map((games,index)=>({
    round:index+1,
    games:games.map(({home,away},pair)=>({
      gameId:`regular-${index+1}-${pair+1}`,homeTeamUid:home,awayTeamUid:away
    }))
  }));
}

export function datedRounds(year,datePolicy=REST_DAYS_POLICY){
  // El primer martes a partir del 20 de octubre.
  const day=new Date(Date.UTC(year,9,20));
  day.setUTCDate(20+(2-day.getUTCDay()+7)%7);
  const iso=date=>date.toISOString().slice(0,10);
  return Array.from({length:RULES.regularGamesPerTeam},()=>{
    const monday=new Date(day);
    monday.setUTCDate(day.getUTCDate()-(day.getUTCDay()+6)%7);
    const dated={date:iso(day),week:iso(monday)};
    do{
      day.setUTCDate(day.getUTCDate()+1);
    }while(datePolicy===LEGACY_DATE_POLICY
      ?day.getUTCDay()===1
      :[1,4].includes(day.getUTCDay())&&!dominicanWinterHoliday(iso(day)));
    return dated;
  });
}

export function buildDatedSchedule(teams,year=FIRST_SEASON_YEAR,datePolicy=REST_DAYS_POLICY){
  const dates=datedRounds(year,datePolicy);
  return buildRegularSchedule(teams,year).map((round,index)=>({...round,...dates[index]}));
}

export function scheduleIsValid(calendar,teams,year,datePolicy=REST_DAYS_POLICY){
  const dates=datedRounds(year,datePolicy);
  if(!Array.isArray(calendar)||calendar.length<dates.length)return false;
  const hasReschedules=calendar.length!==dates.length||calendar.some(day=>day?.isMakeupRound||Array.isArray(day?.games)&&day.games.some(g=>g?.doubleheader||g?.rescheduledFromDate));
  const ids=new Set(teams.map(team=>team.teamUid));
  const shared=new Set(teams.filter(team=>['licey','escogido'].includes(team.id)).map(team=>team.teamUid));
  const pairings=new Map();
  if(!hasReschedules){
    if(calendar.length!==dates.length)return false;
    for(const [index,round] of calendar.entries()){
      if(round?.round!==index+1||round.date!==dates[index].date||round.week!==dates[index].week
        ||!Array.isArray(round.games)||round.games.length!==3)return false;
      const used=new Set();
      let sharedHosts=0;
      for(const [pair,game] of round.games.entries()){
        if(!game||game.gameId!==`regular-${index+1}-${pair+1}`)return false;
        const {homeTeamUid:home,awayTeamUid:away}=game;
        if(!ids.has(home)||!ids.has(away)||home===away||used.has(home)||used.has(away))return false;
        used.add(home);used.add(away);
        if(shared.has(home))sharedHosts++;
        const key=home+'|'+away;
        pairings.set(key,(pairings.get(key)??0)+1);
      }
      if(sharedHosts>1)return false;
    }
  }else{
    for(const round of calendar){
      if(!round||typeof round.date!=='string'||!Array.isArray(round.games))return false;
      const sharedHomeSet=new Set();
      for(const game of round.games){
        if(!game||typeof game.gameId!=='string'||!game.gameId)return false;
        const {homeTeamUid:home,awayTeamUid:away}=game;
        if(!ids.has(home)||!ids.has(away)||home===away)return false;
        if(shared.has(home))sharedHomeSet.add(home);
        const key=home+'|'+away;
        pairings.set(key,(pairings.get(key)??0)+1);
      }
      if(sharedHomeSet.size>1)return false;
    }
  }
  const gamesPerPair=RULES.regularGamesPerTeam/(ids.size-1)/2;
  return pairings.size===ids.size*(ids.size-1)&&[...pairings.values()].every(count=>count===gamesPerPair);
}
