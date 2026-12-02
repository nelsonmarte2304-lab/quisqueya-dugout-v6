import {RULES} from '../core/rules.js';
import {CONTRACT_ROLES,isPitcherStarter,playerContractRole,roleMetadata} from './contract-roles.js';
import {injuryForDay} from './injuries.js';
import {playerMedicalStatus,placePlayerOnInjuredList} from './medical-engine.js';
import {playerPrimaryPosition,playerSecondaryPositions} from './player-bt-positions.js';
import {rosterConditionReference,rosterReferenceCounts} from './rosters.js';
import {tradePlayerOvr} from './trade-evaluation.js';

export const DEPTH_CHART_POSITIONS=Object.freeze([
  'C','1B','2B','3B','SS','LF','CF','RF','DH','SP','RP/CL'
]);

export const DEPTH_CHART_LEVELS=Object.freeze([
  'ACTIVO','MLB','AAA','AA','A+/A','NPB','Independiente','Solo LIDOM','Rookie','IL'
]);

function normalizeOrgLevel(raw){
  const text=String(raw??'').trim().toUpperCase();
  if(!text)return null;
  if(text==='MLB'||text.includes('GRANDES LIGAS'))return 'MLB';
  if(text==='AAA'||text.includes('TRIPLE'))return 'AAA';
  if(text==='AA'||text.includes('DOBLE'))return 'AA';
  if(text.includes('CLASE A')||text==='A+'||text==='A'||text==='A+/A')return 'A+/A';
  if(text==='NPB'||text.includes('JAPON')||text.includes('JAPÓN'))return 'NPB';
  if(text.includes('INDEPENDIENTE')||text==='LMB'||text==='CPBL')return 'Independiente';
  if(text.includes('SOLO LIDOM')||text==='LIDOM')return 'Solo LIDOM';
  if(text.includes('ROOKIE'))return 'Rookie';
  return null;
}

export function playerOrgLevel(team,player,date,career){
  if(!player)return 'AA';
  if(date){
    const med=playerMedicalStatus(team,player.playerUid,date,career);
    if(med.status==='out')return 'IL';
  }
  if((team?.injuredListUids??[]).includes(player.playerUid))return 'IL';
  const daily=date?(team?.rosterPlan?.daily?.[date]??[]):[];
  if(daily.includes(player.playerUid))return 'ACTIVO';
  const round=date?career?.universe?.rosterCalendar?.find(d=>d.date===date):null;
  const weekly=round?.week?(team?.rosterPlan?.weekly?.[round.week]??[]):[];
  if(weekly.includes(player.playerUid))return 'ACTIVO';

  const fromTag=normalizeOrgLevel(player.nivelSistemaMLB??player.level??player.mlbLevel);
  if(fromTag)return fromTag;
  const ovr=tradePlayerOvr(player.playerUid)??65;
  if(player.rolContrato==='prospecto'||player.draftYear)return 'Rookie';
  if(ovr>=80)return 'MLB';
  if(ovr>=73)return 'AAA';
  if(ovr>=66)return 'AA';
  return 'A+/A';
}

export function playerMatchesDepthPosition(player,pos){
  if(!player)return false;
  if(pos==='SP')return player.listedPosition==='P'&&isPitcherStarter(player);
  if(pos==='RP/CL')return player.listedPosition==='P'&&!isPitcherStarter(player);
  const primary=playerPrimaryPosition(player);
  const sec=playerSecondaryPositions(player);
  if(pos==='DH')return player.listedPosition!=='P'&&(primary==='DH'||sec.includes('DH'));
  if(primary===pos||player.listedPosition===pos)return true;
  return sec.includes(pos);
}

export function buildDepthChartColumns(career,teamUid=career?.manager?.currentTeamUid,date=''){
  const team=career?.teams?.[teamUid];
  if(!team)return {};
  const candidates=(team.candidatePlayerUids??[])
    .map(uid=>career.players?.[uid])
    .filter(p=>p&&!p.retired);

  const columns={};
  for(const pos of DEPTH_CHART_POSITIONS){
    const customOrder=team.depthChartOrder?.[pos]??[];
    const orderIndex=new Map(customOrder.map((uid,idx)=>[uid,idx]));
    let matching=candidates.filter(p=>playerMatchesDepthPosition(p,pos));
    if(pos==='DH'&&matching.length<3){
      const extra=candidates
        .filter(p=>p.listedPosition!=='P'&&!matching.some(m=>m.playerUid===p.playerUid))
        .sort((a,b)=>(tradePlayerOvr(b.playerUid)??65)-(tradePlayerOvr(a.playerUid)??65))
        .slice(0,3-matching.length);
      matching=[...matching,...extra];
    }
    const enriched=matching.map(player=>{
      const contract=team.rosterContracts?.[player.playerUid]?.at(-1);
      const roleId=playerContractRole(player,contract);
      const role=roleMetadata(roleId);
      const ovr=tradePlayerOvr(player.playerUid,career)??65;
      const level=playerOrgLevel(team,player,date,career);
      const medical=date?playerMedicalStatus(team,player.playerUid,date,career):{status:'healthy',label:'Saludable'};
      const primaryPosition=playerPrimaryPosition(player);
      return {
        playerUid:player.playerUid,
        name:player.name,
        listedPosition:player.listedPosition,
        primaryPosition,
        isPrimary:primaryPosition===pos||(pos==='SP'&&isPitcherStarter(player))||(pos==='RP/CL'&&!isPitcherStarter(player)),
        ovr,
        roleId,
        role,
        level,
        parentOrg:player.parentOrg??'',
        medical,
        moral:Number.isFinite(player.moral)?player.moral:68
      };
    });
    enriched.sort((a,b)=>{
      const ia=orderIndex.has(a.playerUid)?orderIndex.get(a.playerUid):9999;
      const ib=orderIndex.has(b.playerUid)?orderIndex.get(b.playerUid):9999;
      if(ia!==ib)return ia-ib;
      if((a.level==='IL')!==(b.level==='IL'))return a.level==='IL'?1:-1;
      if(a.isPrimary!==b.isPrimary)return a.isPrimary?-1:1;
      return (a.role.priority-b.role.priority)||(b.ovr-a.ovr)||a.name.localeCompare(b.name,'es');
    });
    columns[pos]=enriched;
  }
  return columns;
}

export function buildDepthChartMatrix(career,teamUid=career?.manager?.currentTeamUid,date=''){
  const columns=buildDepthChartColumns(career,teamUid,date);
  const totalByLevel=Object.fromEntries(DEPTH_CHART_LEVELS.map(l=>[l,0]));
  const alerts=[];
  const rows=DEPTH_CHART_POSITIONS.map(position=>{
    const players=columns[position]??[];
    const counts=Object.fromEntries(DEPTH_CHART_LEVELS.map(l=>[l,0]));
    for(const item of players){
      counts[item.level]=(counts[item.level]??0)+1;
      totalByLevel[item.level]=(totalByLevel[item.level]??0)+1;
    }
    const healthyTotal=players.filter(p=>p.level!=='IL').length;
    const minNeeded=position==='SP'?5:position==='RP/CL'?6:position==='DH'?1:2;
    let alert=null;
    if(healthyTotal<minNeeded){
      alert=healthyTotal===0?'Crítico':'Bajo';
      alerts.push({position,level:alert,healthyTotal,minNeeded});
    }
    return {position,counts,total:players.length,healthyTotal,alert};
  });
  return {positions:DEPTH_CHART_POSITIONS,levels:DEPTH_CHART_LEVELS,rows,totalByLevel,alerts,columns};
}

export function moveDepthChartPlayer(career,pos,playerUid,direction){
  const teamUid=career?.manager?.currentTeamUid;
  const team=career?.teams?.[teamUid];
  if(!team||!DEPTH_CHART_POSITIONS.includes(pos))return career;
  const cols=buildDepthChartColumns(career,teamUid,'');
  const list=(cols[pos]??[]).map(p=>p.playerUid);
  const idx=list.indexOf(playerUid);
  if(idx===-1)return career;
  const target=direction==='up'?idx-1:idx+1;
  if(target<0||target>=list.length)return career;
  [list[idx],list[target]]=[list[target],list[idx]];
  return {
    ...career,
    teams:{
      ...career.teams,
      [teamUid]:{
        ...team,
        depthChartOrder:{...(team.depthChartOrder??{}),[pos]:list}
      }
    }
  };
}

export function toggleDepthChartRosterLevel(career,playerUid,date,targetLevel){
  const teamUid=career?.manager?.currentTeamUid;
  const team=career?.teams?.[teamUid];
  if(!team||!date)return career;
  if(targetLevel==='IL'){
    return placePlayerOnInjuredList(career,playerUid,date);
  }
  const dailyMap={...(team.rosterPlan?.daily??{})};
  const currentDaily=[...(dailyMap[date]??[])];
  const inDaily=currentDaily.includes(playerUid);
  if(targetLevel==='ACTIVO'&&!inDaily){
    currentDaily.push(playerUid);
  }else if(targetLevel!=='ACTIVO'&&inDaily){
    const idx=currentDaily.indexOf(playerUid);
    if(idx>-1)currentDaily.splice(idx,1);
  }
  dailyMap[date]=currentDaily;
  const nextIl=(team.injuredListUids??[]).filter(uid=>uid!==playerUid);
  return {
    ...career,
    teams:{
      ...career.teams,
      [teamUid]:{
        ...team,
        injuredListUids:nextIl,
        rosterPlan:{...(team.rosterPlan??{}),daily:dailyMap}
      }
    }
  };
}

export function depthChartRank(team,pos,playerUid){
  const list=team?.depthChartOrder?.[pos];
  if(!Array.isArray(list)||!playerUid)return Infinity;
  const idx=list.indexOf(playerUid);
  return idx>=0?idx:Infinity;
}

export function depthChartBestRank(team,player){
  if(!team?.depthChartOrder||!player?.playerUid)return Infinity;
  let best=Infinity;
  const uid=player.playerUid;
  if(player.listedPosition==='P'){
    const pCol=isPitcherStarter(player)?'SP':'RP/CL';
    best=Math.min(best,depthChartRank(team,pCol,uid));
  }else{
    const prim=playerPrimaryPosition(player);
    if(prim)best=Math.min(best,depthChartRank(team,prim,uid));
    for(const sec of playerSecondaryPositions(player)){
      best=Math.min(best,depthChartRank(team,sec,uid));
    }
    best=Math.min(best,depthChartRank(team,'DH',uid));
  }
  return best;
}

export function findNextDepthChartReplacement(career,team,injuredPlayerUid,date,{
  excludeUids=new Set(),
  weeklySet=null,
  dailyList=[],
  reviewByUid=new Map()
}={}){
  if(!career?.players||!team||!injuredPlayerUid)return null;
  const injuredPlayer=career.players[injuredPlayerUid];
  if(!injuredPlayer)return null;
  const pos=injuredPlayer.listedPosition==='P'
    ?(isPitcherStarter(injuredPlayer)?'SP':'RP/CL')
    :(playerPrimaryPosition(injuredPlayer)||injuredPlayer.listedPosition||'DH');
  const cols=buildDepthChartColumns(career,team.teamUid,date);
  const candidates=cols[pos]??[];
  const parallelSet=new Set(Array.isArray(team.parallelRosterUids)?team.parallelRosterUids:[]);
  const currentImports=rosterReferenceCounts(dailyList,career.players,reviewByUid).imports;
  for(const item of candidates){
    const uid=item.playerUid;
    if(uid===injuredPlayerUid||excludeUids.has(uid)||parallelSet.has(uid))continue;
    if(weeklySet&&!weeklySet.has(uid))continue;
    const p=career.players[uid];
    if(!p||p.retired)continue;
    if(date&&(injuryForDay(team,uid,date,career)||playerMedicalStatus(team,uid,date,career).status==='out'))continue;
    const isImp=rosterConditionReference(p,reviewByUid?.get(uid)).condition==='Importado';
    if(isImp&&currentImports>=RULES.dailyImportsMax)continue;
    return {playerUid:uid,name:p.name,position:pos,ovr:item.ovr};
  }
  return null;
}
