import {sanitizeCareerState,validateState} from './validation.js';
import {withSeasonCalendar} from '../league/calendar-seasons.js';
import {buildBoxScore} from '../scoring/box-score.js';
import {pitcherPitchCounts} from '../engine/match-engine.js';
import {extractMatchSplits} from '../league/career-sabermetrics.js';
import {extractCompactWinProb} from '../scoring/win-probability.js';
const DB_NAME='QuisqueyaDugoutV6_Block1';const DB_VERSION=1;
export const CAREER_REVISION_CONFLICT='CAREER_REVISION_CONFLICT';
const sides=['home','away'];

function collectSideParticipants(match,side){
  const set=new Set();
  const team=match?.teams?.[side];
  if(!team)return [];
  if(team.pitcherUid)set.add(team.pitcherUid);
  for(const p of team.initialLineup??[]){if(p?.playerUid)set.add(p.playerUid);}
  for(const e of match.events??[]){
    if(e.type==='PITCHER_CHANGED'&&e.side===side&&e.newPitcherUid)set.add(e.newPitcherUid);
    if(e.type==='CAREER_PLAYER_SUBSTITUTED'&&e.side===side&&e.toUid)set.add(e.toUid);
  }
  return [...set];
}

export function compactFinishedMatch(match){
  if(!match||match.status!=='FINISHED'||match.compacted===true||!Array.isArray(match.events)||!match.events.length){
    return match;
  }
  const compactedBoxScore=buildBoxScore(match);
  const compactedPitchCounts=pitcherPitchCounts(match);
  const compactedSplits=extractMatchSplits(match);
  const compactedWinProb=extractCompactWinProb(match);
  const homeParticipants=collectSideParticipants(match,'home');
  const awayParticipants=collectSideParticipants(match,'away');
  const compactedParticipants=[...new Set([...homeParticipants,...awayParticipants])];
  const lastEvent=match.events.at(-1);
  const compactedEvents=lastEvent?.type==='MATCH_FINISHED'?[lastEvent]:[];
  return {
    ...match,
    compacted:true,
    compactedEventCount:match.events.length,
    compactedBoxScore,
    compactedPitchCounts,
    compactedSplits,
    compactedWinProb,
    compactedParticipants,
    compactedParticipantsBySide:{home:homeParticipants,away:awayParticipants},
    events:compactedEvents
  };
}

function compactGameEntry(entry,currentSeason,ownUid,compactAllFinished){
  const m=entry?.match;
  if(!m||m.status!=='FINISHED'||m.compacted===true||!Array.isArray(m.events)||m.events.length<=1)return entry;
  const isPastSeason=entry.season&&currentSeason&&entry.season!==currentSeason;
  const isAiVsAi=ownUid&&m.teams?.home?.teamUid!==ownUid&&m.teams?.away?.teamUid!==ownUid;
  if(!compactAllFinished&&!isPastSeason&&!isAiVsAi)return entry;
  const compactedMatch=compactFinishedMatch(m);
  return compactedMatch===m?entry:{...entry,match:compactedMatch};
}

export function compactCareerGames(state,{compactAllFinished=false}={}){
  if(!state?.universe)return state;
  const currentSeason=state.universe.seasonLabel;
  const ownUid=state.manager?.currentTeamUid;
  let changed=false;

  const compactList=(list)=>{
    if(!Array.isArray(list)||!list.length)return list;
    let listChanged=false;
    const next=list.map(entry=>{
      const c=compactGameEntry(entry,currentSeason,ownUid,compactAllFinished);
      if(c!==entry)listChanged=true;
      return c;
    });
    if(listChanged){changed=true;return next;}
    return list;
  };

  const nextGames=compactList(state.universe.games);
  let nextRr=state.universe.roundRobin;
  if(nextRr&&typeof nextRr==='object'){
    let rrChanged=false;
    const updatedRr={};
    for(const [season,stage] of Object.entries(nextRr)){
      if(stage&&Array.isArray(stage.games)){
        const cg=compactList(stage.games);
        if(cg!==stage.games){rrChanged=true;updatedRr[season]={...stage,games:cg};continue;}
      }
      updatedRr[season]=stage;
    }
    if(rrChanged)nextRr=updatedRr;
  }
  let nextFinal=state.universe.finalSeries;
  if(nextFinal&&typeof nextFinal==='object'){
    let fsChanged=false;
    const updatedFs={};
    for(const [season,series] of Object.entries(nextFinal)){
      if(series&&Array.isArray(series.games)){
        const cg=compactList(series.games);
        if(cg!==series.games){fsChanged=true;updatedFs[season]={...series,games:cg};continue;}
      }
      updatedFs[season]=series;
    }
    if(fsChanged)nextFinal=updatedFs;
  }

  if(!changed)return state;
  return {
    ...state,
    universe:{
      ...state.universe,
      games:nextGames,
      roundRobin:nextRr,
      finalSeries:nextFinal
    }
  };
}

function structuralFingerprint(state){
  if(!state?.universe)return '';
  const u=state.universe;
  return JSON.stringify({
    rev:state.revision??0,
    season:u.seasonLabel,
    gamesLen:u.games?.length??0,
    rrLen:u.roundRobin?.[u.seasonLabel]?.games?.length??0,
    fsLen:u.finalSeries?.[u.seasonLabel]?.games?.length??0,
    trades:u.tradeHistory?.length??0,
    exp:u.contractExpirations?.length??0,
    sign:u.nativePoolSignings?.length??0,
    sourceSha:state.source?.originalHtmlSha256??'',
    approved:state.approvedDecisionSnapshot??null,
    teams:Object.entries(state.teams??{}).map(([uid,t])=>[
      uid,
      t?.candidatePlayerUids?.length??0,
      t?.weeklyRosterUids?.length??0,
      t?.dailyRosterUids?.length??0,
      Object.keys(t?.rosterPlan?.daily??{}).length,
      Object.keys(t?.rosterPlan?.battingLineups??{}).length,
      t?.injuryPeriods?.length??0,
      Boolean(t?.tradeDraft)
    ])
  });
}
const request=(r)=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error||new Error('Fallo de IndexedDB'));});
const transactionDone=(tx)=>new Promise((resolve,reject)=>{tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||new Error('Transacción cancelada'));tx.onerror=()=>{};});
async function readSummaries(tx,store,project,key){
  const done=transactionDone(tx);
  const scan=new Promise((resolve,reject)=>{
    const items=[];
    const open=key===undefined?store.openCursor():store.openCursor(key);
    open.onsuccess=()=>{
      const cursor=open.result;
      if(!cursor){resolve(items);return;}
      try{
        items.push(project(cursor.value));
        cursor.continue();
      }catch(error){
        reject(error);
      }
    };
    open.onerror=()=>reject(open.error||new Error('No se pudo leer la lista de guardados.'));
  });
  const [items]=await Promise.all([scan,done]);
  return items;
}
export async function openStorage(){
  if(!globalThis.indexedDB)throw new Error('IndexedDB no disponible. Abre el juego desde localhost en un navegador compatible.');
  const db=await new Promise((resolve,reject)=>{
    const r=indexedDB.open(DB_NAME,DB_VERSION);
    r.onupgradeneeded=()=>{const db=r.result;
      if(!db.objectStoreNames.contains('careers'))db.createObjectStore('careers',{keyPath:'careerUid'});
      if(!db.objectStoreNames.contains('backups')){const s=db.createObjectStore('backups',{keyPath:'backupUid'});s.createIndex('careerUid','careerUid');}
    };
    r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error||new Error('No se pudo abrir la base de datos'));
    r.onblocked=()=>reject(new Error('La base de datos está bloqueada por otra pestaña.'));
  });
  return new CareerStore(db);
}
export class CareerStore{
  constructor(db){this.db=db;this._lastValidatedFingerprint=new Map();}
  async list(){
    const tx=this.db.transaction('careers','readonly');
    const rows=await readSummaries(tx,tx.objectStore('careers'),({careerUid,revision,savedAt,state})=>
      ({careerUid,revision,savedAt,managerName:state.manager.name,teamUid:state.manager.currentTeamUid,season:state.universe.seasonLabel}));
    return rows.sort((a,b)=>String(b.savedAt).localeCompare(String(a.savedAt)));
  }
  async load(uid){
    const tx=this.db.transaction('careers','readonly');
    const row=await request(tx.objectStore('careers').get(uid));
    await transactionDone(tx);
    return row?.state?sanitizeCareerState(row.state).state:null;
  }
  async save(state,{catalog,decisions,expectedRevision,skipCompaction=false,forceValidate=false}={}){
    if(!catalog||!decisions)throw new Error('Guardado rechazado: catálogo y decisiones protegidas son obligatorios.');
    const prepared=skipCompaction?state:compactCareerGames(state);
    const fp=structuralFingerprint(prepared);
    const cachedFp=this._lastValidatedFingerprint.get(prepared.careerUid);
    const needsValidation=forceValidate||!fp||fp!==cachedFp;
    let clone=structuredClone(prepared);
    if(needsValidation){
      const validated=validateState(clone,{catalog,decisions});
      if(!validated.ok)throw new Error('Guardado rechazado: '+validated.errors.map(e=>e.message).slice(0,4).join('; '));
    }
    clone=withSeasonCalendar(clone,catalog.teams);
    // Todas las lecturas/escrituras ocurren en callbacks de la MISMA transacción.
    // Si falla una operación, IndexedDB revierte el lote completo.
    return new Promise((resolve,reject)=>{
      let tx,finished=false;
      const fail=e=>{if(!finished){finished=true;reject(e instanceof Error?e:new Error('No fue posible completar el guardado.'));}};
      try {
        tx=this.db.transaction(['careers','backups'],'readwrite');
        const careers=tx.objectStore('careers'),backups=tx.objectStore('backups');
        const getOld=careers.get(clone.careerUid);
        getOld.onsuccess=()=>{
          const old=getOld.result;
          if(expectedRevision!==undefined&&old?.revision!==expectedRevision){
            fail(Object.assign(new Error('La carrera cambió en otra pestaña. Exporta tus cambios si quieres conservarlos o vuelve a abrir la versión guardada.'),
              {code:CAREER_REVISION_CONFLICT}));
            tx.abort();
            return;
          }
          const getBackups=backups.index('careerUid').getAllKeys(clone.careerUid);
          getBackups.onsuccess=()=>{
            try{
              const revision=old?old.revision+1:1;
              const savedAt=new Date().toISOString();
              const prefix=clone.careerUid+':';
              for(const key of getBackups.result){
                if(typeof key==='string'&&key.startsWith(prefix)&&Number(key.slice(prefix.length))<revision-3)backups.delete(key);
              }
              if(old)backups.put({backupUid:old.careerUid+':'+old.revision,
                careerUid:old.careerUid,revision:old.revision,savedAt:old.savedAt,state:old.state});
              clone.revision=revision;clone.updatedAt=savedAt;
              careers.put({careerUid:clone.careerUid,revision,savedAt,state:clone});
            }catch(e){fail(e);try{tx.abort();}catch{}}
          };
        };
        tx.oncomplete=()=>{if(!finished){finished=true;this._lastValidatedFingerprint.set(clone.careerUid,structuralFingerprint(clone));resolve(clone);}};
        tx.onabort=()=>fail(tx.error||new Error('El guardado se canceló; la versión anterior no se modificó.'));
        tx.onerror=()=>{};
      }catch(e){if(tx)try{tx.abort();}catch{}fail(e);}
    });
  }
  async backups(uid){
    const tx=this.db.transaction('backups','readonly');
    const store=tx.objectStore('backups').index('careerUid');
    const rows=await readSummaries(tx,store,({backupUid,careerUid,revision,savedAt})=>
      ({backupUid,careerUid,revision,savedAt}),uid);
    return rows.sort((a,b)=>b.revision-a.revision);
  }
  async loadBackup(backupUid){const tx=this.db.transaction('backups','readonly');const row=await request(tx.objectStore('backups').get(backupUid));await transactionDone(tx);return row?.state??null;}
  async delete(uid,{expectedRevision}={}){
    const tx=this.db.transaction(['careers','backups'],'readwrite');
    const done=transactionDone(tx);
    const careers=tx.objectStore('careers'),backups=tx.objectStore('backups');
    let conflict=false;
    const remove=()=>{
      const keys=backups.index('careerUid').getAllKeys(uid);
      keys.onsuccess=()=>{
        careers.delete(uid);
        for(const key of keys.result)backups.delete(key);
      };
    };
    if(expectedRevision===undefined)remove();
    else{
      const saved=careers.get(uid);
      saved.onsuccess=()=>{
        if(saved.result?.revision===expectedRevision)remove();
        else{
          conflict=true;
          tx.abort();
        }
      };
    }
    try{await done;}
    catch(error){
      if(conflict)throw Object.assign(new Error('La carrera cambió en otra pestaña o ya se borró. Revisa la lista antes de volver a intentarlo.'),{code:CAREER_REVISION_CONFLICT});
      throw error;
    }
  }
}
