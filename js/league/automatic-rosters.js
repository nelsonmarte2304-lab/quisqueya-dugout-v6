import {RULES} from '../core/rules.js';
import {editDatedRoster,rosterForRound,rosterPlanningCalendar,roundsForTeam} from './roster-planning.js';
import {editCareerRoster,rosterConditionReference,rosterNationality,rosterReferenceCounts} from './rosters.js';
import {HIGH_FATIGUE,careerPitchingWorkload,pitchingFatigue,careerPitchingStamina} from './pitching-workload.js';
import {injuryForDay} from './injuries.js';
import {finalImportPicks,isFinalDate,usesReentryRoster} from './reentry-membership.js';
import {careerPitcherRole} from './career-pitcher-roles.js';
import {depthChartBestRank} from './depth-chart.js';
import {realLidomBatterBonus,realLidomStarterBonus} from './lidom-real-lineups.js';
import {tradePlayerOvr} from './trade-evaluation.js';

const weeklyTargets={C:3,'1B':3,'2B':3,'3B':3,SS:3,OF:10,P:25};
const dailyTargets={C:2,'1B':2,'2B':2,'3B':2,SS:2,OF:5,P:13};
const position=player=>['LF','CF','RF'].includes(player.listedPosition)?'OF':player.listedPosition;
const conditionOrder={Nativo:0,Importado:1,'Por verificar':2};

function fillRoster(existing,pool,players,reviewByUid,targets,max,importLimit,arrivalFor,reinforcements,starterTarget,team=null){
  const selected=new Set(existing);
  let referenceImports=rosterReferenceCounts(selected,players,reviewByUid).imports;
  let legacyImports=existing.filter(uid=>rosterNationality(players[uid])==='Importado').length;
  const options=pool.map(uid=>{
    const player=players[uid];
    const {condition}=rosterConditionReference(player,reviewByUid.get(uid));
    const teamUid=team?.teamUid??'';
    const ovr=tradePlayerOvr(uid)??65;
    const realBonus=player.listedPosition==='P'
      ?realLidomStarterBonus(teamUid,player)
      :realLidomBatterBonus(teamUid,player);
    return {uid,player,condition,group:position(player),arrival:arrivalFor(player),
      depthRank:team?depthChartBestRank(team,player):Infinity,
      managerScore:ovr+realBonus,
      ovr,
      inLatest:player?.inLatestWeeklyRoster?1:0,
      legacyImport:rosterNationality(player)==='Importado'};
  }).filter(option=>option.arrival<HIGH_FATIGUE)
    .sort((a,b)=>Number(reinforcements.has(b.uid))-Number(reinforcements.has(a.uid))
      ||(a.depthRank===b.depthRank?0:a.depthRank-b.depthRank)
      ||(b.managerScore-a.managerScore)
      ||(b.ovr-a.ovr)
      ||(b.inLatest-a.inLatest)
      ||a.arrival-b.arrival||conditionOrder[a.condition]-conditionOrder[b.condition]
      ||a.player.name.localeCompare(b.player.name,'es')||a.uid.localeCompare(b.uid));

  const add=({uid,condition,legacyImport})=>{
    if(selected.size>=max||selected.has(uid))return false;
    if((condition==='Importado'&&referenceImports>=importLimit)||(legacyImport&&legacyImports>=importLimit))return false;
    selected.add(uid);
    if(condition==='Importado')referenceImports++;
    if(legacyImport)legacyImports++;
    return true;
  };

  for(const [group,target] of Object.entries(targets)){
    let covered=[...selected].filter(uid=>position(players[uid])===group).length;
    if(group==='P'){
      let starters=[...selected].filter(uid=>careerPitcherRole(uid)==='SP').length;
      for(const option of options){
        if(covered>=target||starters>=starterTarget||selected.size>=max)break;
        if(careerPitcherRole(option.uid)==='SP'&&add(option)){covered++;starters++;}
      }
    }
    for(const option of options){
      if(covered>=target||selected.size>=max)break;
      if(option.group===group&&add(option))covered++;
    }
  }
  for(const option of options){
    if(selected.size>=max)break;
    add(option);
  }
  return [...selected];
}

export function completeCareerRosters(career,{schedule=[],date='',reviewByUid=new Map()}={}){
  const teamUid=career.manager.currentTeamUid,team=career.teams[teamUid];
  const calendar=rosterPlanningCalendar(career,schedule);
  const round=date?roundsForTeam(calendar,teamUid).find(item=>item.date===date):null;
  if(date&&!round)throw Error('Selecciona una fecha con partido de tu franquicia.');
  const proposal=round?rosterForRound(team,round,career):team;
  const {weeklyRosterUids:weekly,dailyRosterUids:daily}=proposal;
  const players=career.players;
  const reinforcements=new Set(isFinalDate(round)?finalImportPicks(career)
    .filter(pick=>pick.teamUid===teamUid).map(pick=>pick.playerUid):[]);
  const dailyOnly=Boolean(round&&usesReentryRoster(round));
  if((!dailyOnly&&rosterReferenceCounts(weekly,players,reviewByUid).imports>RULES.weeklyImportsMax)
    ||rosterReferenceCounts(daily,players,reviewByUid).imports>RULES.dailyImportsMax)
    throw Error('Ajusta el cupo de importados de la propuesta antes de completarla automáticamente.');

  const parallelSet=new Set(Array.isArray(team.parallelRosterUids)?team.parallelRosterUids:[]);
  const bigRosterCandidates=proposal.candidatePlayerUids.filter(uid=>!parallelSet.has(uid));
  const extraDailySlots=round&&(round.games??[]).filter(g=>g.homeTeamUid===teamUid||g.awayTeamUid===teamUid).length>=2?1:0;

  if(dailyOnly){
    const workload=careerPitchingWorkload(career,proposal,date);
    const dailyCandidates=bigRosterCandidates.filter(uid=>!injuryForDay(team,uid,date,career));
    const fullDaily=fillRoster(daily,dailyCandidates,players,reviewByUid,dailyTargets,
      RULES.dailyRosterMax+extraDailySlots,RULES.dailyImportsMax,
      player=>player.listedPosition==='P'
        ?pitchingFatigue(workload,date,player.playerUid,day=>careerPitchingStamina(career,player,day)).arrival:0,reinforcements,4,team);
    let updated=career;
    for(const playerUid of fullDaily.slice(daily.length)){
      updated=editDatedRoster(updated,calendar,date,{list:'daily',playerUid,included:true},{bypassWeeklyLock:true});
    }
    return {career:updated,weeklyCount:0,dailyCount:fullDaily.length,dailyOnly:true};
  }

  const fullWeekly=fillRoster(weekly,bigRosterCandidates,players,reviewByUid,weeklyTargets,
    RULES.weeklyRosterMax,RULES.weeklyImportsMax,()=>0,reinforcements,6,team);
  const workload=careerPitchingWorkload(career,proposal,date);
  const dailyCandidates=round?fullWeekly.filter(uid=>!injuryForDay(team,uid,date,career)):fullWeekly;
  const fullDaily=fillRoster(daily,dailyCandidates,players,reviewByUid,dailyTargets,
    RULES.dailyRosterMax+extraDailySlots,RULES.dailyImportsMax,
    player=>round&&player.listedPosition==='P'
      ?pitchingFatigue(workload,date,player.playerUid,day=>careerPitchingStamina(career,player,day)).arrival:0,reinforcements,4,team);
  let updated=career;
  for(const [list,added] of [['weekly',fullWeekly.slice(weekly.length)],['daily',fullDaily.slice(daily.length)]]){
    for(const playerUid of added){
      const selection={list,playerUid,included:true};
      updated=round?editDatedRoster(updated,calendar,date,selection,{bypassWeeklyLock:true}):editCareerRoster(updated,selection);
    }
  }
  return {career:updated,weeklyCount:fullWeekly.length,dailyCount:fullDaily.length};
}
