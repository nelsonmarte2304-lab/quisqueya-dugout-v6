/** Simulation-only B2.5.5: individual proxy ratings are NOT historical/approved ratings. */
export const PHYSICAL_BUNDLE_KIND='B255_SIMULATION_ONLY_PHYSICAL';
export const PHYSICAL_RATING_KEYS=Object.freeze(['speed','glove','reach','arm','power']);
const CLASSES=new Set(['LEGACY_NON_VERIFIED','T061_PROVISIONAL','LIDOM_INDIRECT_PROXY','POSITION_FALLBACK','COMPOSITE_PROXY']);
export function validatePhysicalBundle(catalog,scouting,bundle){
  if(bundle?.kind!==PHYSICAL_BUNDLE_KIND||bundle.schemaVersion!==1||bundle.gameplayEnabled!==false||!bundle.players||Array.isArray(bundle.players))throw Error('B2.5.5: capa física de simulación no válida o intenta habilitar gameplay.');
  if(Object.keys(bundle.players).length!==catalog.players.length||bundle.sourceCoverage?.canonicalPlayers!==catalog.players.length)throw Error('B2.5.5: cobertura del catálogo físico incompleta.');
  const byS=new Map(scouting.players.map(p=>[p.playerUid,p]));
  for(const p of catalog.players){
    const physical=bundle.players[p.playerUid],s=byS.get(p.playerUid);
    if(!physical||!s||physical.name!==p.name||physical.teamId!==p.sourceTeamId||physical.protectedDecision!==s.protectedDecision||physical.type!==p.type)throw Error('B2.5.5: identidad y protección física incompatibles.');
    for(const k of PHYSICAL_RATING_KEYS){
      const item=physical.values?.[k];
      if(!item||!Number.isInteger(item.value)||item.value<0||item.value>99||!CLASSES.has(item.sourceClass)||typeof item.confidence!=='number'||item.confidence<0||item.confidence>1||!Array.isArray(item.evidence))throw Error('B2.5.5: rating físico inválido '+p.name+' '+k);
    }
  }
  return true;
}
export function physicalSnapshot(bundle,uid){
  const row=bundle.players[uid];
  if(!row)throw Error('Atributo físico sin identidad canónica');
  return {name:row.name,position:row.position,teamId:row.teamId,
    ratings:Object.fromEntries(PHYSICAL_RATING_KEYS.map(k=>[k,row.values[k].value])),
    provenance:Object.fromEntries(PHYSICAL_RATING_KEYS.map(k=>[k,{sourceClass:row.values[k].sourceClass,confidence:row.values[k].confidence}]))};
}
