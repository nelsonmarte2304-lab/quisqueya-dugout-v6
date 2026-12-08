import test from 'node:test';import assert from 'node:assert/strict';
import crypto from 'node:crypto';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {createCareer} from '../js/core/game-state.js';
import {validateState,looksLikeLegacySave} from '../js/storage/validation.js';
import {inspectImport,forkImportedCareer} from '../js/storage/migrations.js';
import {createUid} from '../js/core/identities.js';
import {RULES} from '../js/core/rules.js';
const dir=path.dirname(fileURLToPath(import.meta.url));const read=p=>JSON.parse(fs.readFileSync(path.join(dir,'..','data',p),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const fresh=()=>createCareer({managerName:'Dirigente de prueba',teamId:'licey',catalog,decisions});
const copy=s=>structuredClone(s);
test('hay exactamente seis franquicias de origen',()=>assert.equal(catalog.teams.length,6));
test('el registro actualizado conserva las 381 entradas originales y suma las altas PlayBall RD (462)',()=>assert.equal(catalog.players.length,462));
test('los UID de jugadores de origen son únicos',()=>assert.equal(new Set(catalog.players.map(p=>p.playerUid)).size,catalog.players.length));
test('las franquicias tienen identificadores permanentes y únicos',()=>assert.equal(new Set(catalog.teams.map(t=>t.teamUid)).size,6));
test('la base no inventa ratings faltantes',()=>{const p=catalog.players.find(p=>p.legacyRatings===null);assert.ok(p);assert.equal(p.careerRatings,null);});
test('Sauryn Lao conserva la referencia aprobada de 87 mph',()=>assert.equal(decisions.players['Sauryn Lao'].approvedStatcastVelocityMph,87));
test('Deury Carrasco conserva los seis envíos aprobados',()=>assert.deepEqual(decisions.players['Deury Carrasco'].approvedPitches.map(x=>x.code),['FF','SI','SL','FC','CH','CU']));
test('el universo inicial válido no finge tener campeonato activo',()=>{const s=fresh();assert.equal(s.universe.gameplayEnabled,false);assert.equal(s.universe.games.length,0);assert.equal(validateState(s,{catalog,decisions}).ok,true);});
test('la identidad del jugador persiste durante exportar/importar JSON',()=>{const s=fresh();const restored=JSON.parse(JSON.stringify(s));assert.equal(validateState(restored,{catalog,decisions}).ok,true);assert.deepEqual(Object.keys(s.players),Object.keys(restored.players));});
test('cambiar atributos históricos causa rechazo',()=>{const s=fresh();const u=catalog.players.find(p=>p.legacyRatings).playerUid;s.players[u].legacyRatings.age+=1;assert.ok(validateState(s,{catalog,decisions}).errors.some(e=>e.code==='PROTECTED_RATING'));});
test('modificar aprobaciones protegidas causa rechazo',()=>{const s=fresh();s.approvedDecisionSnapshot['Sauryn Lao'].approvedStatcastVelocityMph=90;assert.ok(validateState(s,{catalog,decisions}).errors.some(e=>e.code==='APPROVED_DATA'));});
test('quitar un jugador de base causa rechazo',()=>{const s=fresh();delete s.players[catalog.players[0].playerUid];assert.equal(validateState(s,{catalog,decisions}).ok,false);});
test('roster semanal de más de 50 es inválido',()=>{const s=fresh();s.teams.team_licey.weeklyRosterUids=s.teams.team_licey.candidatePlayerUids.slice(0,51);assert.ok(validateState(s,{catalog,decisions}).errors.some(e=>e.code==='WEEKLY_LIMIT'));});
test('roster diario fuera del semanal es inválido',()=>{const s=fresh();s.teams.team_licey.dailyRosterUids=s.teams.team_licey.candidatePlayerUids.slice(0,1);assert.ok(validateState(s,{catalog,decisions}).errors.some(e=>e.code==='DAILY_ELIGIBILITY'));});
test('se respeta alcance: draft de novatos futuro',()=>assert.equal(RULES.rookieDraft,'FUTURA_ACTUALIZACION'));
test('un archivo legado solo se inspecciona y no se importa como jugable',()=>{const legacy={teams:{licey:{}},userTeamId:'licey',schedule:[]};assert.equal(looksLikeLegacySave(legacy),true);assert.equal(inspectImport(legacy).canImport,false);});
test('importar un JSON compatible genera una carrera independiente',()=>{const s=fresh();const f=forkImportedCareer(s,createUid);assert.notEqual(s.careerUid,f.careerUid);assert.equal(validateState(f,{catalog,decisions}).ok,true);});
test('un original conocido permanece bit por bit intacto',()=>{const bytes=fs.readFileSync(path.join(dir,'..','referencia','Quisqueya_Dugout_3_3_original.html'));assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),catalog.sourceOriginalSha256);});

test('alterar el catálogo de candidatos no pasa validación',()=>{const s=fresh();s.teams.team_licey.candidatePlayerUids.pop();assert.ok(validateState(s,{catalog,decisions}).errors.some(e=>e.code==='CATALOG_MEMBERSHIP'));});
test('el primer bloque rechaza partidas que fingen partidos simulados',()=>{const s=fresh();s.universe.games.push({id:'partido-falso'});assert.ok(validateState(s,{catalog,decisions}).errors.some(e=>e.code==='BLOCK1_EVENTS'));});

test('validación sin catálogo y decisiones es rechazada',()=>{
 const state=fresh(); const result=validateState(state);
 assert.equal(result.ok,false);
 assert.ok(result.errors.some(e=>e.code==='CATALOG_REQUIRED'));
 assert.ok(result.errors.some(e=>e.code==='DECISIONS_REQUIRED'));
});
test('hash reproducible del catálogo V6',()=>{
 const data={schemaVersion:catalog.schemaVersion,source:catalog.source,teams:catalog.teams,players:catalog.players,registryWarnings:catalog.registryWarnings,sourceOriginalSha256:catalog.sourceOriginalSha256};
 assert.equal(crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex'),catalog.generatedCatalogSha256);
});
test('el manifiesto coincide con las fuentes y conserva los 214 pitchers originales más altas 2026',()=>{
 const manifest=read('legacy/manifiesto_fuentes.json');const rows=read('legacy/roster_semanal_fuente_3_3.json');
 const sourceCount=Object.values(rows).flat().filter(v=>v.split('|').at(-1)==='P').length;
 const catalogCount=catalog.players.filter(p=>p.type==='P'&&p.listedPosition==='P').length;
 assert.equal(sourceCount,214);assert.equal(manifest.registeredSourcePitchers,sourceCount);assert.equal(catalogCount,257);
});
test('la política no inventa valores en jugadores sin rating heredado',()=>{
 const policy=read('simulation/politica_atributos.json');
 assert.equal(policy.gameplayEnabled,false);
 assert.equal(policy.missingLegacyRatingsCount,catalog.players.filter(p=>p.legacyRatings===null).length);
 assert.equal(policy.simulationProvisionalRatings,'NO_GENERADOS');
});

test('CareerStore.save exige fuentes protegidas aun si no se pasa por interfaz',async()=>{
 const {CareerStore}=await import('../js/storage/save-manager.js');
 const store=new CareerStore(null);
 await assert.rejects(store.save(fresh()),/catálogo y decisiones protegidas son obligatorios/);
});
test('nueva carrera mantiene exactamente 462 identidades referenciables',()=>{
 const s=fresh();
 assert.equal(Object.keys(s.players).length,462);
 assert.equal(Object.values(s.teams).reduce((a,t)=>a+t.candidatePlayerUids.length,0),462);
});
