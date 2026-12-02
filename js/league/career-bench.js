import {battingSide,fieldingSide} from '../engine/match-engine.js';
import {canReplaceCareerStarter,careerLineupTracker} from '../engine/career-lineup-changes.js';
import {FIELD_ROLES} from '../engine/defensive-alignment.js';
import {RULES} from '../core/rules.js';
import {canBatAtPosition} from './batting-lineups.js';
import {injuryForDay} from './injuries.js';
import {playerMedicalStatus} from './medical-engine.js';
import {positionFamiliarity} from './player-bt-positions.js';

export function careerBench(career,team,date,lineup){
  const starters=new Set((lineup??[]).map(player=>player.playerUid));
  const parallelSet=new Set(Array.isArray(team?.parallelRosterUids)?team.parallelRosterUids:[]);
  const rotationAndFuture=new Set([
    ...(team.startingRotationUids??[]).slice(0,5),
    ...Object.entries(team.rosterPlan?.startingPitchers??{}).filter(([d,uid])=>uid&&(!date||d>=date)).map(([,uid])=>uid)
  ]);
  const dailyList=team?.rosterPlan?.daily?.[date]??[];
  return dailyList.filter(uid=>{
    const p=career.players?.[uid];
    return p&&!p.retired&&!starters.has(uid)&&!parallelSet.has(uid)&&!rotationAndFuture.has(uid)
      &&!injuryForDay(team,uid,date,career)&&playerMedicalStatus(team,uid,date,career).status!=='out';
  })
    .map(playerUid=>{
      const player=career.players[playerUid];
      return {
        playerUid,name:player.name,listedPosition:player.listedPosition,
        bateo:player.bateo,lanzamiento:player.lanzamiento,
        posicionesSecundarias:player.posicionesSecundarias??[],
        positions:FIELD_ROLES.filter(role=>canBatAtPosition(player,role))
      };
    }).filter(player=>player.positions.length);
}

export function careerBenchOptions(match,club,managerTeamUid){
  if(!['PRE_GAME','IN_PROGRESS'].includes(match.status)||match.pendingContact)return [];
  const batting=battingSide(match),ownAtBat=match.teams[batting].teamUid===managerTeamUid;
  const side=ownAtBat?batting:fieldingSide(match),team=match.teams[side];
  const used=new Set(match.events.filter(event=>event.type==='CAREER_PLAYER_SUBSTITUTED').map(event=>event.toUid));
  const available=club.filter(player=>!used.has(player.playerUid));
  const build=(slot,kind,base)=>{
    const player=team.lineup[slot];
    if(!player||!canReplaceCareerStarter(match,side,slot))return null;
    const choices=available.filter(entry=>entry.positions.includes(player.position)).map(entry=>{
      const fam=kind==='DEFENSE'?positionFamiliarity(entry,player.position):{tier:'PRIMARY',severity:null};
      return {...entry,familiarity:fam.tier,outOfPosition:fam.tier==='OUT_OF_POSITION',severity:fam.severity};
    });
    return choices.length?{kind,base,player,choices}:null;
  };
  if(!ownAtBat)return team.lineup.flatMap((player,slot)=>player.position==='DH'?[]:[build(slot,'DEFENSE')]).filter(Boolean);
  const pitchSlot=match.battingOrderIndex[side];
  return [build(pitchSlot,'PH'),...Object.entries(match.bases).flatMap(([base,runner])=>runner
    ?[build(team.lineup.findIndex(player=>player.playerUid===runner.playerUid),'PR',base)]:[])].filter(Boolean);
}

export function validCareerBench(match,players,managerTeamUid){
  const changes=match.events.filter(event=>event.type==='CAREER_PLAYER_SUBSTITUTED');
  const swaps=match.events.filter(event=>event.type==='CAREER_DEFENSIVE_SWAPPED');
  if(!changes.length&&!swaps.length)return match.careerBench===undefined
    &&['away','home'].every(side=>match.teams[side].lineup.every((player,i)=>
      player.playerUid===match.teams[side].initialLineup[i]?.playerUid));
  const bench=match.careerBench;
  const side=bench?['away','home'].find(s=>match.teams[s].teamUid===bench.teamUid)
    :['away','home'].find(s=>match.teams[s].teamUid===managerTeamUid);
  if(!side)return false;
  if(changes.length){
    if(bench?.teamUid!==managerTeamUid||!Array.isArray(bench?.players))return false;
    const team=match.teams[side],other=match.teams[side==='home'?'away':'home'];
    const maxDaily=RULES.dailyRosterMax+(match.isDoubleheader?1:0);
    if(bench.players.length+team.initialLineup.length+team.pitchingStaff.length>maxDaily)return false;
  }
  const team=match.teams[side],other=match.teams[side==='home'?'away':'home'];
  const occupied=new Set([team,other].flatMap(club=>[...club.initialLineup,...club.pitchingStaff].map(player=>player.playerUid)));
  const eligible=new Map();
  for(const reserve of bench?.players??[]){
    const player=players[reserve.playerUid];
    const positions=FIELD_ROLES.filter(role=>canBatAtPosition(player,role));
    if(!positions.length||player.name!==reserve.name||occupied.has(reserve.playerUid)
      ||eligible.has(reserve.playerUid)||!Array.isArray(reserve.positions)||positions.join()!==reserve.positions.join())return false;
    eligible.set(reserve.playerUid,reserve);
  }
  const tracker=careerLineupTracker(match),used=new Set();
  for(const event of match.events){
    if(event.type==='CAREER_DEFENSIVE_SWAPPED'){
      if(event.side!==side||event.teamUid!==managerTeamUid||!FIELD_ROLES.includes(event.toRoleA)||!FIELD_ROLES.includes(event.toRoleB)
        ||event.fromRoleA===event.toRoleA||!tracker.apply(event))return false;
      continue;
    }
    if(event.type!=='CAREER_PLAYER_SUBSTITUTED')continue;
    const reserve=eligible.get(event.toUid),slot=event.slot-1;
    const role=tracker.lineups[side][slot]?.position;
    const atBat=battingSide(event)===side;
    const legalKind=event.kind==='DEFENSE'?FIELD_ROLES.includes(role):atBat&&['PH','PR'].includes(event.kind);
    const before=match.events.slice(0,event.sequence-1);
    if(!legalKind||event.side!==side||event.teamUid!==bench.teamUid||event.position!==role
      ||!reserve?.positions.includes(role)||reserve.name!==event.toName||used.has(event.toUid)
      ||(event.kind!=='DEFENSE'&&!canReplaceCareerStarter(match,side,slot,before))||!tracker.apply(event)
      ||(event.kind==='PR'?!['first','second','third'].includes(event.base):event.base!==undefined))return false;
    used.add(event.toUid);
  }
  return ['away','home'].every(side=>match.teams[side].lineup.every((player,i)=>{
    const expected=tracker.lineups[side][i];
    return player.playerUid===expected?.playerUid&&player.name===expected.name&&player.position===expected.position;
  }));
}
