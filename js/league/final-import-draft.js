import {careerForCalendarSeason,seasonYear} from './calendar-seasons.js';
import {injuryForDay} from './injuries.js';
import {playerMedicalStatus} from './medical-engine.js';
import {teamForRosterDate} from './reentry-membership.js';
import {roundRobinQualification} from './round-robin-qualification.js';
import {careerRoundRobin} from './round-robin.js';
import {dayAfter} from './regular-qualification.js';
import {rosterConditionReference,rosterNationality} from './rosters.js';
import {tradePlayerOvr} from './trade-evaluation.js';
import {candidatesDuringSeason} from './trade-history.js';

const model='B692_FINAL_IMPORT_DRAFT_v1';
const semifinal={gameId:'round-robin-draft-source'};
const draftFor=career=>career.universe.finalImportDrafts?.[career.universe.seasonLabel];
const finalHasGames=career=>!!career.universe.finalSeries?.[career.universe.seasonLabel]?.games?.length;
const pickOrder=finalists=>[...finalists,...finalists];
const picksBefore=(draft,uid)=>draft.turns.some(turn=>turn.playerUid===uid);

export function finalImportDraftView(career){
  const qualification=roundRobinQualification(career);
  if(qualification?.status!=='qualified')return null;
  const {finalists}=qualification,draft=draftFor(career);
  if(!draft)return {finalists,legacy:finalHasGames(career),started:false,complete:false,turns:[]};
  const order=pickOrder(finalists),turn=order[draft.turns.length]??null;
  const sourceByUid=new Map(draft.pool.map(p=>[p.playerUid,p.sourceTeamUid]));
  const schedule=order.map((teamUid,idx)=>{
    const turnEntry=draft.turns[idx]??null;
    const sourceTeamUid=turnEntry?.playerUid?(sourceByUid.get(turnEntry.playerUid)??null):null;
    return {
      pickNo:idx+1,
      round:Math.floor(idx/finalists.length)+1,
      teamUid,
      completed:idx<draft.turns.length,
      onClock:Boolean(turn)&&idx===draft.turns.length,
      turnEntry,
      sourceTeamUid
    };
  });
  const progress=finalists.map(teamUid=>({
    teamUid,
    picks:draft.turns.filter(t=>t.teamUid===teamUid&&t.playerUid!==null).length,
    turnsUsed:draft.turns.filter(t=>t.teamUid===teamUid).length
  }));
  return {finalists,started:true,complete:!turn,turn,turns:draft.turns,
    rounds:2,totalPicks:order.length,round:Math.min(2,Math.floor(draft.turns.length/finalists.length)+1),
    pool:draft.pool,schedule,progress,
    choices:draft.pool.filter(player=>!picksBefore(draft,player.playerUid))};
}

function withDraft(career,draft){
  const {universe}=career;
  return {...career,universe:{...universe,finalImportDrafts:{...universe.finalImportDrafts,
    [universe.seasonLabel]:draft}}};
}

export function startFinalImportDraft(career,reviewByUid){
  const view=finalImportDraftView(career);
  if(!view||view.started||view.legacy)throw Error('El Draft de Importados solo se abre una vez antes del primer juego de la final.');
  const stage=careerRoundRobin(career),qualification=roundRobinQualification(career);
  const draftDate=dayAfter(qualification.fixtures.at(-1)?.date??stage.schedule.at(-1).date);
  const pool=[];
  for(const sourceTeamUid of stage.teams.filter(uid=>!view.finalists.includes(uid))){
    const team=teamForRosterDate(career,career.teams[sourceTeamUid],semifinal);
    const parallelSet=new Set(team.parallelRosterUids??[]);
    for(const playerUid of team.candidatePlayerUids){
      if(parallelSet.has(playerUid))continue;
      const player=career.players[playerUid];
      const {condition,source}=rosterConditionReference(player,reviewByUid?.get(playerUid));
      if(player&&condition==='Importado'&&!player.retired&&!injuryForDay(team,playerUid,draftDate,career)
        &&playerMedicalStatus(team,playerUid,draftDate,career).status!=='out')
        pool.push({sourceTeamUid,playerUid,source});
    }
  }
  return withDraft(career,{model,pool,turns:[]});
}

function registerTurn(career,teamUid,playerUid){
  const draft=draftFor(career);
  return withDraft(career,{...draft,turns:[...draft.turns,{teamUid,playerUid}]});
}

export function makeFinalImportPick(career,playerUid){
  const view=finalImportDraftView(career);
  if(!view?.turn||view.turn!==career.manager.currentTeamUid||finalHasGames(career))
    throw Error('Espera el turno de tu equipo.');
  if(playerUid!==null&&!view.choices.some(item=>item.playerUid===playerUid))
    throw Error('Ese jugador ya no está disponible.');
  return registerTurn(career,view.turn,playerUid);
}

function rating(player){
  const ovr=tradePlayerOvr(player.playerUid,player);
  if(Number.isFinite(ovr))return ovr;
  const ratings=player.legacyRatings;
  return player.listedPosition==='P'?(ratings?.controlRating??50)+(ratings?.staminaRating??50)*0.25
    :(ratings?.contactRating??ratings?.contact??50)+(ratings?.powerRating??50)*0.25;
}

function chooseAiFinalImportPick(career,view){
  const picked=new Set(view.turns.filter(turn=>turn.teamUid===view.turn&&turn.playerUid!==null)
    .map(turn=>career.players[turn.playerUid].listedPosition));
  const score=uid=>rating(career.players[uid])+(picked.has(career.players[uid].listedPosition)?0:10);
  return [...view.choices].sort((a,b)=>score(b.playerUid)-score(a.playerUid)||a.playerUid.localeCompare(b.playerUid))[0]??null;
}

export function simulateFinalImportOnePick(career,{allowUserAuto=false}={}){
  const view=finalImportDraftView(career);
  if(!view?.turn||finalHasGames(career))throw Error('El Draft de Importados no está activo.');
  if(!allowUserAuto&&view.turn===career.manager.currentTeamUid)
    throw Error('El turno actual requiere tu elección.');
  const choice=chooseAiFinalImportPick(career,view);
  return registerTurn(career,view.turn,choice?.playerUid??null);
}

export function simulateFinalImportTurns(career){
  const own=career.manager.currentTeamUid;
  let view=finalImportDraftView(career);
  if(!view?.turn||view.turn===own||finalHasGames(career))throw Error('El turno actual requiere tu elección o el sorteo terminó.');
  let next=career;
  while(view.turn&&view.turn!==own){
    const choice=chooseAiFinalImportPick(next,view);
    next=registerTurn(next,view.turn,choice?.playerUid??null);
    view=finalImportDraftView(next);
  }
  return next;
}

export function simulateFinalImportRound(career,{autoPickUser=true}={}){
  let view=finalImportDraftView(career);
  if(!view?.started||finalHasGames(career))throw Error('Inicia el Draft de Importados primero.');
  if(view.complete)return career;
  const targetRound=view.round,own=career.manager.currentTeamUid;
  let next=career;
  while(view.turn&&view.round===targetRound){
    if(!autoPickUser&&view.turn===own)break;
    const choice=chooseAiFinalImportPick(next,view);
    next=registerTurn(next,view.turn,choice?.playerUid??null);
    view=finalImportDraftView(next);
  }
  return next;
}

export function simulateFinalImportComplete(career){
  let view=finalImportDraftView(career);
  if(!view?.started||finalHasGames(career))throw Error('Inicia el Draft de Importados primero.');
  if(view.complete)return career;
  let next=career;
  while(view.turn){
    const choice=chooseAiFinalImportPick(next,view);
    next=registerTurn(next,view.turn,choice?.playerUid??null);
    view=finalImportDraftView(next);
  }
  return next;
}

export function finalImportDraftIssues(career){
  const drafts=career.universe?.finalImportDrafts;
  const invalid={code:'FINAL_IMPORT_DRAFT',message:'El Draft de Importados de la Serie Final contiene turnos o jugadores inválidos.'};
  if(drafts===undefined)return [];
  if(!drafts||typeof drafts!=='object'||Array.isArray(drafts))return [invalid];
  const issues=[];
  for(const [season,draft] of Object.entries(drafts)){
    try{
      const viewed=careerForCalendarSeason(career,season),year=seasonYear(season);
      if(viewed.universe.seasonLabel!==season||draft.model!==model||!Array.isArray(draft.pool)
        ||!Array.isArray(draft.turns)||draft.turns.length>4)throw Error();
      const qualification=roundRobinQualification(viewed);
      if(qualification?.status!=='qualified'||finalHasGames(viewed)&&draft.turns.length!==4)throw Error();
      const {finalists}=qualification,eliminated=careerRoundRobin(viewed).teams.filter(uid=>!finalists.includes(uid));
      const eligible=new Map(eliminated.map(uid=>{
        const team=viewed.teams[uid];
        const candidates=candidatesDuringSeason(team,career.universe.tradeHistory,year,career.universe);
        const source=teamForRosterDate(viewed,{...team,candidatePlayerUids:[...candidates]},semifinal);
        return [uid,new Set(source.candidatePlayerUids)];
      }));
      const pool=new Set();
      for(const {sourceTeamUid,playerUid,source} of draft.pool){
        const player=viewed.players[playerUid];
        if(!player||player.retired||pool.has(playerUid)||!eligible.get(sourceTeamUid)?.has(playerUid)
          ||!['Documentada','Heredada'].includes(source)||source==='Heredada'&&rosterNationality(player)!=='Importado')throw Error();
        pool.add(playerUid);
      }
      const order=pickOrder(finalists),used=new Set();
      for(const [index,{teamUid,playerUid}] of draft.turns.entries()){
        if(teamUid!==order[index]||playerUid!==null&&(!pool.has(playerUid)||used.has(playerUid)))throw Error();
        if(playerUid!==null)used.add(playerUid);
      }
    }catch{issues.push(invalid);}
  }
  return issues;
}
