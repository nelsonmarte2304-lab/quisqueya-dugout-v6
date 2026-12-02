import {readManagerProfile} from '../core/manager-profile.js';
import {battingLineupForDate} from './batting-lineups.js';
import {careerMatchId,careerSeasonResults,careerStandings} from './career-games.js';
import {careerFinalSeries} from './final-series.js';
import {checkGamePreparation} from './game-preparation.js';
import {reentryDraftView} from './reentry-draft.js';
import {regularQualification} from './regular-qualification.js';
import {rosterForRound} from './roster-planning.js';
import {careerRoundRobin} from './round-robin.js';
import {roundRobinQualification} from './round-robin-qualification.js';
import {stadiumForGame} from './stadiums.js';
import {unreadInboxCount,urgentInboxMessages} from './inbox.js';
import {clubhouseChemistry} from './player-morale.js';
import {computeBoardBreakdown,readBoardState} from './board-expectations.js';
import {resolveCurrentCareerDate} from './fm-calendar.js';
import {mondayWeeklyRosterRequirement} from './weekly-roster-gate.js';

const includesTeam=(game,uid)=>game?.homeTeamUid===uid||game?.awayTeamUid===uid;

function nextGame(schedule,played,uid){
  for(const {date,round,week,games} of schedule){
    for(const fixture of games){
      const game={...fixture,date,round,week};
      if((!uid||includesTeam(game,uid))&&!played(game))return game;
    }
  }
  return null;
}

function phaseFor(career,uid,stage,final){
  if(!stage){
    const qualification=regularQualification(career);
    if(qualification.status==='incomplete'){
      const saved=careerSeasonResults(career);
      const played=game=>saved.has(careerMatchId(game));
      const schedule=career.universe.rosterCalendar??[];
      const own=nextGame(schedule,played,uid);
      return {label:'Serie regular',title:'Próxima jornada',game:own??nextGame(schedule,played),target:'calendar-round',canPrepare:!!own};
    }
    const tiebreak=qualification.status==='tiebreak';
    return {label:'Serie regular',title:tiebreak?'Desempate de la serie regular':'Cierre de la serie regular',
      game:tiebreak?qualification.fixtures[career.universe.regularClosures[career.universe.seasonLabel].games.length]:null,target:'regular-qualification-title'};
  }


  if(final){
    if(final.champion)return {label:'Serie Final',title:'Temporada concluida',champion:final.champion,target:'final-series-title'};
    if(final.draftPending)return {label:'Serie Final',title:'Draft de Importados pendiente',target:'final-import-draft-title'};
    return {label:'Serie Final',title:final.started?'Próximo juego de la final':'Calendario de la final pendiente',
      game:final.next,target:'final-series-title',canPrepare:includesTeam(final.next,uid)};
  }
  if(stage.complete){
    const qualification=roundRobinQualification(career);
    const tiebreak=qualification.status==='tiebreak';
    const game=tiebreak?qualification.next:null;
    return {label:'Round Robin',title:tiebreak?'Desempate del Round Robin':'Cierre del Round Robin',
      game,target:'round-robin-qualification-title',canPrepare:includesTeam(game,uid)};
  }

  const draft=reentryDraftView(career);
  if(!stage.started)return {label:'Round Robin',title:'Calendario del Round Robin pendiente',target:'round-robin-title'};
  if(!draft.complete&&!draft.legacy)return {label:'Round Robin',title:'Draft de Reingreso pendiente',target:'reentry-title'};
  const played=game=>stage.results.has(careerMatchId(game));
  const own=nextGame(stage.schedule,played,uid);
  return {label:'Round Robin',title:own?'Próxima jornada':'Próxima jornada de la liga',game:own??nextGame(stage.schedule,played),target:'round-robin-title',canPrepare:!!own};
}

export function careerDashboard(career,reviewByUid){
  const uid=career.manager.currentTeamUid, team=career.teams[uid];
  const stage=careerRoundRobin(career);
  const final=stage?.complete?careerFinalSeries(career):null;
  const phase=phaseFor(career,uid,stage,final);
  const teamOutcome=stage&&!stage.teams.includes(uid)?'regular-eliminated'
    :final&&!final.finalists.includes(uid)?'round-robin-eliminated':null;
  const roundRobinTable=stage?.started&&stage.teams.includes(uid);
  const standings=roundRobinTable?stage.standings:careerStandings(career);
  const row=standings.find(entry=>entry.teamUid===uid);
  const rank=row.pct===null?null:1+standings.filter(entry=>entry.pct!==null&&entry.pct>row.pct).length;
  let preparation=null;

  if(phase.canPrepare){
    const {game}=phase;
    const roster=rosterForRound(team,game,career);
    const lineup=battingLineupForDate(team,game.date);
    const report=checkGamePreparation(team,career.players,game,reviewByUid,career);
    const starter=career.players[team.rosterPlan?.startingPitchers?.[game.date]];
    preparation={...report,weekly:roster.weeklyRosterUids.length,daily:roster.dailyRosterUids.length,
      filled:lineup.filter(slot=>slot.playerUid).length,slots:lineup.length,
      starter:report.pending.some(issue=>issue.code==='STARTER_MISSING')?null:starter?.name};
  }
  const urgent=urgentInboxMessages(career);
  return {
    season:career.universe.seasonLabel, uid, phase, teamOutcome, preparation, standings, rank,
    standingsLabel:roundRobinTable?'Round Robin':'Serie regular',
    stadium:stadiumForGame(phase.game)?.name,
    venue:!includesTeam(phase.game,uid)?'':phase.game.homeTeamUid===uid?'Local':'Visitante',
    inbox:{
      unreadCount:unreadInboxCount(career),
      urgentCount:urgent.length,
      latestUrgent:urgent[0]??null
    },
    chemistry:clubhouseChemistry(career,uid),
    board:computeBoardBreakdown(career),
    boardState:readBoardState(career),
    managerProfile:readManagerProfile(career),
    mondayGate:mondayWeeklyRosterRequirement(career,resolveCurrentCareerDate(career))
  };
}
