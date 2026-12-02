import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const root=new URL('../',import.meta.url);
const source=new URL('data/catalogo_v6_base.json',root);
const legacy=new URL('data/legacy/roster_semanal_fuente_3_3.json',root);
const manifest=new URL('data/legacy/manifiesto_fuentes.json',root);
const html=new URL('referencia/Quisqueya_Dugout_3_3_original.html',root);
const catalog=JSON.parse(readFileSync(source,'utf8'));
const man=JSON.parse(readFileSync(manifest,'utf8'));
const raw=readFileSync(html);
const sha=x=>createHash('sha256').update(x).digest('hex');
// Canonicalización explícita: JSON.stringify de campos seleccionados en orden fijo, sin hash autorreferencial.
const canonical=JSON.stringify({schemaVersion:catalog.schemaVersion,source:catalog.source,
 teams:catalog.teams,players:catalog.players,registryWarnings:catalog.registryWarnings,
 sourceOriginalSha256:catalog.sourceOriginalSha256});
const digest=sha(canonical),pitchers=catalog.players.filter(p=>p.type==='P'&&p.listedPosition==='P').length;
const old=JSON.parse(readFileSync(legacy,'utf8'));
const fromList=Object.values(old).flat().filter(v=>String(v).split('|').at(-1)==='P').length;
const issues=[];
if(sha(raw)!==catalog.sourceOriginalSha256||sha(raw)!==man.htmlOriginalSha256)issues.push('HTML_ORIGEN_MODIFICADO');
if(pitchers<man.registeredSourcePitchers||fromList!==man.registeredSourcePitchers)issues.push(`LANZADORES_INCONSISTENTES catalogo=${pitchers} manifiesto=${man.registeredSourcePitchers} fuente=${fromList}`);
if((catalog.players?.length??0)<381)issues.push(`JUGADORES_INSUFICIENTES:${catalog.players?.length??0}`);
const seenUids=new Set();
for(const p of catalog.players??[]){
  if(seenUids.has(p.playerUid))issues.push(`UID_DUPLICADO:${p.playerUid}`);
  seenUids.add(p.playerUid);
}
if(digest!==catalog.generatedCatalogSha256)issues.push('CATALOG_HASH_INCONSISTENTE');

// Auditoría de estatus Nativo vs Importado en los 381 jugadores y las 6 franquicias
const importadosPorEquipo={};
for(const t of catalog.teams??[]){
  importadosPorEquipo[t.id]={importados:0,nativos:0};
}
for(const p of catalog.players??[]){
  if(typeof p.esImportado!=='boolean'){
    issues.push(`ES_IMPORTADO_FALTANTE:${p.playerUid}:${p.name}`);
  }
  if(typeof p.nacionalidad!=='string'||!p.nacionalidad.trim()){
    issues.push(`NACIONALIDAD_FALTANTE:${p.playerUid}:${p.name}`);
  }
  const expectedContract=p.esImportado?'Importado':'Nativo';
  if(p.tipoContrato!==expectedContract){
    issues.push(`TIPO_CONTRATO_INCONSISTENTE:${p.playerUid}:${p.name}`);
  }
  const bucket=importadosPorEquipo[p.sourceTeamId];
  if(bucket){
    if(p.esImportado)bucket.importados++;
    else bucket.nativos++;
  }
}
for(const [teamId,counts] of Object.entries(importadosPorEquipo)){
  if(counts.importados<8)issues.push(`IMPORTADOS_INSUFICIENTES:${teamId}:${counts.importados}`);
  if(counts.nativos<40)issues.push(`NATIVOS_INSUFICIENTES:${teamId}:${counts.nativos}`);
}

console.log(JSON.stringify({sha256Catalogo:digest,sha256Original:sha(raw),lanzadoresCatalogo:pitchers,lanzadoresFuente:fromList,importadosPorEquipo,errores:issues},null,2));
if(process.argv.includes('--write')){
 if(issues.filter(x=>!x.startsWith('CATALOG_HASH')).length)process.exitCode=1;
 else {catalog.generatedCatalogSha256=digest;writeFileSync(source,JSON.stringify(catalog,null,2)+'\n');console.log('Hash canónico actualizado.');}
} else if(issues.length) process.exitCode=1;
