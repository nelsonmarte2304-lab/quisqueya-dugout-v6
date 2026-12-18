import { isV6Save, looksLikeLegacySave, SUPPORTED_CATALOG_HASHES } from './validation.js';
import { RULES } from '../core/rules.js';
import { initialPlayerMorale } from '../league/player-morale.js';
import { withDefaultLeagueContracts } from '../league/default-contracts.js';
import { payrollForYear } from '../league/roster-contracts.js';
import { migrateSavedRookiesToParallelLeague } from '../league/parallel-league.js';
export const encodeCareerExport=state=>JSON.stringify(state);

export async function readCareerImport(file){
  let content;
  try{content=await file.text();}
  catch{throw Error('No se pudo leer el archivo de carrera.');}
  try{return JSON.parse(content);}
  catch{throw Error('El archivo no contiene un JSON válido.');}
}

export function inspectImport(data) {
  if(isV6Save(data)) return {kind:'V6',canImport:true,message:'Partida V6 detectada. Se validará contra el catálogo y decisiones protegidas.'};
  if(looksLikeLegacySave(data))return {kind:'LEGACY',canImport:false,message:'Partida V2/V3 detectada. Se conserva intacta: la migración jugable completa queda pendiente de un bloque posterior. No se importará ni sobrescribirá ninguna carrera.'};
  return {kind:'UNKNOWN',canImport:false,message:'Formato desconocido o incompatible. No se modificó ningún guardado.'};
}

function sameLegacyRatings(a, b) {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

export function syncCatalogImportStatus(state,catalog){
  if(!state||typeof state!=='object'||!state.players||!Array.isArray(catalog?.players))return state;
  let changed=false;
  const nextPlayers={...state.players};
  for(const item of catalog.players){
    const current=nextPlayers[item.playerUid];
    if(!current||typeof current!=='object')continue;
    if(typeof item.esImportado!=='boolean')continue;
    const targetNat=item.nacionalidad??current.nacionalidad??'República Dominicana';
    const targetContract=item.tipoContrato??(item.esImportado?'Importado':'Nativo');
    if(current.esImportado!==item.esImportado||current.nacionalidad!==targetNat||current.tipoContrato!==targetContract){
      nextPlayers[item.playerUid]={
        ...current,
        esImportado:item.esImportado,
        nacionalidad:targetNat,
        tipoContrato:targetContract
      };
      changed=true;
    }
  }

  let nextTeams=state.teams;
  let addedNewPlayers=false;
  const oldCatalogSha=state.source?.catalogSha256;
  const canInjectCatalogPlayers=Boolean(
    nextTeams&&typeof nextTeams==='object'
    &&typeof oldCatalogSha==='string'
    &&oldCatalogSha!==catalog.generatedCatalogSha256
    &&SUPPORTED_CATALOG_HASHES.has(oldCatalogSha)
  );
  if(canInjectCatalogPlayers){
    const teamUidById=new Map((catalog.teams??[]).map(t=>[t.id,t.teamUid]));
    const ownedUids=new Set(
      Object.values(nextTeams).flatMap(t=>Array.isArray(t?.candidatePlayerUids)?t.candidatePlayerUids:[])
    );
    const clonedTeams={...nextTeams};
    let teamsMutated=false;
    for(const item of catalog.players){
      if(Object.hasOwn(nextPlayers,item.playerUid))continue;
      const teamUid=teamUidById.get(item.sourceTeamId)??`team_${item.sourceTeamId}`;
      const targetTeam=clonedTeams[teamUid];
      if(!targetTeam||!Array.isArray(targetTeam.candidatePlayerUids))continue;
      const p=structuredClone(item);
      p.legacyRatings=p.legacyRatings??null;
      p.careerRatings=null;
      p.effectiveRatings=null;
      p.status='CATALOGO_PENDIENTE_DE_INSCRIPCION';
      p.retired=false;
      p.moral=initialPlayerMorale(
        p,
        teamUid===state.manager?.currentTeamUid,
        state.managerProfile,
        state.universe?.seasonLabel??RULES.seasonLabel
      );
      nextPlayers[item.playerUid]=p;
      if(!ownedUids.has(item.playerUid)){
        clonedTeams[teamUid]={
          ...targetTeam,
          candidatePlayerUids:[...targetTeam.candidatePlayerUids,item.playerUid]
        };
        ownedUids.add(item.playerUid);
      }
      teamsMutated=true;
      addedNewPlayers=true;
      changed=true;
    }
    if(teamsMutated)nextTeams=clonedTeams;
  }

  let candidateState=changed?{...state,players:nextPlayers,teams:nextTeams}:state;
  if(addedNewPlayers&&nextTeams&&Object.values(nextTeams).some(t=>t?.rosterContracts&&Object.keys(t.rosterContracts).length>0)){
    candidateState=withDefaultLeagueContracts(candidateState,{overwriteMissingOnly:true});
    const adjustedTeams={...candidateState.teams};
    let budgetsChanged=false;
    for(const [teamUid,team] of Object.entries(adjustedTeams)){
      if(!team?.payrollBudgets)continue;
      let teamBudgetChanged=false;
      const nextBudgets={...team.payrollBudgets};
      for(const [yKey,limitVal] of Object.entries(nextBudgets)){
        const yr=Number(yKey);
        if(!Number.isInteger(yr))continue;
        const committed=Number(payrollForYear(team,yr));
        if(committed>Number(limitVal??0)){
          nextBudgets[yKey]=Math.ceil((committed+1500000)/500000)*500000;
          teamBudgetChanged=true;
        }
      }
      if(teamBudgetChanged){
        adjustedTeams[teamUid]={...team,payrollBudgets:nextBudgets};
        budgetsChanged=true;
      }
    }
    if(budgetsChanged){
      candidateState={...candidateState,teams:adjustedTeams};
    }
    changed=true;
  }

  let nextSource=candidateState.source;
  if(catalog.generatedCatalogSha256&&candidateState.source?.catalogSha256
    &&candidateState.source.catalogSha256!==catalog.generatedCatalogSha256
    &&SUPPORTED_CATALOG_HASHES.has(candidateState.source.catalogSha256)){
    const allMatchCatalog=catalog.players.every(item=>{
      const saved=candidateState.players[item.playerUid];
      return Boolean(
        saved
        &&saved.name===item.name
        &&saved.listedPosition===item.listedPosition
        &&saved.sourceTeamId===item.sourceTeamId
        &&sameLegacyRatings(saved.legacyRatings,item.legacyRatings)
      );
    });
    if(allMatchCatalog){
      nextSource={...candidateState.source,catalogSha256:catalog.generatedCatalogSha256};
      changed=true;
    }
  }
  const synced = changed ? {...candidateState,source:nextSource} : state;
  return migrateSavedRookiesToParallelLeague(synced);
}

export { migrateSavedRookiesToParallelLeague };

export function forkImportedCareer(state,createUid,now=new Date().toISOString()) {
  const imported=structuredClone(state);const originalUid=imported.careerUid;
  imported.careerUid=createUid('car');imported.createdAt=now;imported.updatedAt=now;imported.revision=0;
  imported.migration={source:'IMPORTACION_V6_COPIA',fromCareerUid:originalUid,warnings:[]};
  return imported;
}
