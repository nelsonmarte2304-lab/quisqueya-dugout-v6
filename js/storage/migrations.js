import { isV6Save, looksLikeLegacySave } from './validation.js';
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
const KNOWN_COMPATIBLE_CATALOG_HASHES=new Set([
  '8c99b85fb643eeb8d1ce289e27f89474404822259e135adaee8df4457e7c31f1',
  '334d3bdca2e4fee5ec3e2fda51d1a19aaea7360809aca8357ec6923692d41a4f',
  'a59ef42b9360c97dd6dbdd8b194ef086afc14bce3b9fdf7f6b69768358071dab'
]);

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
  let nextSource=state.source;
  if(catalog.generatedCatalogSha256&&state.source?.catalogSha256
    &&state.source.catalogSha256!==catalog.generatedCatalogSha256
    &&KNOWN_COMPATIBLE_CATALOG_HASHES.has(state.source.catalogSha256)){
    nextSource={...state.source,catalogSha256:catalog.generatedCatalogSha256};
    changed=true;
  }
  const synced = changed ? {...state,source:nextSource,players:nextPlayers} : state;
  return migrateSavedRookiesToParallelLeague(synced);
}

export { migrateSavedRookiesToParallelLeague };

export function forkImportedCareer(state,createUid,now=new Date().toISOString()) {
  const imported=structuredClone(state);const originalUid=imported.careerUid;
  imported.careerUid=createUid('car');imported.createdAt=now;imported.updatedAt=now;imported.revision=0;
  imported.migration={source:'IMPORTACION_V6_COPIA',fromCareerUid:originalUid,warnings:[]};
  return imported;
}
