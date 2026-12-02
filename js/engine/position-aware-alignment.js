/**
 * Bloque 2.5.7. Alineación de exhibición por puestos, NO roster oficial.
 * Primera elección: posición primaria explícita (incluye OF como comodín natural).
 * Segunda: secundaria disponible en la referencia V3.3 SIN VERIFICAR.
 * ÚLTIMA: emergencia con penalización; catcher nunca sin C documentada.
 * Todos los candidatos elegibles compiten por los nueve puestos ANTES de
 * crear la alineación, evitando forzar bateadores preseleccionados.
 */
import {FIELD_ROLES,positionalCost} from './defensive-alignment.js';
export const ALIGNMENT_B257='B257_POSITION_AWARE_ALIGNMENT_v1';
export const POSITION_MODEL_B257='B257_POSITION_AWARE_EXPERIMENTAL_v1';
// Nueva norma, solo para exhibiciones B2.5.8. Se conserva B2.5.7 para guardados existentes.
export const ALIGNMENT_B258='B258_POSITION_AWARE_ALIGNMENT_v1';
export const POSITION_MODEL_B258='B258_POSITION_AWARE_ARM_INTACT_v1';
const validPos=new Set(['P','C','1B','2B','3B','SS','LF','CF','RF','OF','DH','IF']);
const OF=new Set(['LF','CF','RF']);
const IF=new Set(['1B','2B','3B','SS']);
const inRange=x=>Number.isInteger(x)&&x>=0&&x<=99;
const covers=(listed,role)=>listed===role||(listed==='OF'&&OF.has(role))||(listed==='IF'&&IF.has(role));

export function validatePositionReferences(catalog,refs){
 if(refs?.kind!=='B257_SIMULATION_ONLY_POSITION_REFERENCES'||refs.schemaVersion!==1||refs.gameplayEnabled!==false||
    !refs.players||Array.isArray(refs.players)||!Number.isInteger(refs.linkedPlayers)||refs.linkedPlayers!==Object.keys(refs.players).length||
    !/^[0-9a-f]{64}$/.test(refs.source?.sha256||''))throw Error('B2.5.7: referencias secundarias inválidas.');
 const byUid=new Map(catalog.players.map(p=>[p.playerUid,p]));
 for(const [uid,ref] of Object.entries(refs.players)){
  const original=byUid.get(uid);
  if(!original||original.type==='P'||ref.name!==original.name||ref.teamId!==original.sourceTeamId||
     ref.verified!==false||ref.sourceClass!=='V33_LEGACY_SECONDARY_UNVERIFIED'||
     !Array.isArray(ref.secondaryPositions)||ref.secondaryPositions.length<1||ref.secondaryPositions.length>3||
     new Set(ref.secondaryPositions).size!==ref.secondaryPositions.length||
     ref.secondaryPositions.some(p=>!validPos.has(p)||p==='P'))throw Error('B2.5.7: referencia secundaria mal vinculada: '+uid);
 }
 return true;
}

export function positionEligibility(primary,secondaries,role){
 if(role==='DH')return {class:'DH_ONLY',penalty:null,source:'REGLA_DH_NO_FILDEA'};
 if(covers(primary,role))return {class:'PRIMARY',penalty:null,source:'CATALOGO_V6_POSICION_PRINCIPAL_NO_VERIFICADA'};
 if(Array.isArray(secondaries)&&secondaries.some(pos=>covers(pos,role)))
  return {class:'SECONDARY_UNVERIFIED',penalty:{reachPct:0.045,glovePct:0.05,armPct:0.04},source:'V33_LEGACY_SECONDARY_UNVERIFIED'};
 if(role==='C')return {class:'FORBIDDEN_CATCHER',penalty:null,source:'RECEPTOR_RESTRINGIDO'};
 return {class:'EMERGENCY',penalty:{reachPct:0.24,glovePct:0.22,armPct:0.18},source:'SIMULATION_EMERGENCY_POSITION_PENALTY'};
}

/** B2.5.8: la fuerza física del brazo nunca depende de la posición asignada.
 * La experiencia posicional solo afecta alcance, guante y resolución de la jugada.
 * Conservar la función B2.5.7 para validar sin cambios partidas anteriores.
 */
export function positionEligibilityB258(primary,secondaries,role){
 const result=positionEligibility(primary,secondaries,role);
 if(!result.penalty)return result;
 return {...result,penalty:{...result.penalty,armPct:0}};
}

// Algoritmo húngaro, matriz rectangular n puestos × m bateadores (n <= m),
// óptimo global determinista sin elegir a un jugador para dos puestos.
function minCostAssignment(matrix){
 const n=matrix.length,m=matrix[0]?.length||0;
 if(m<n)throw Error('B2.5.7: faltan bateadores elegibles para el cuadro.');
 const u=Array(n+1).fill(0),v=Array(m+1).fill(0),p=Array(m+1).fill(0),way=Array(m+1).fill(0);
 for(let i=1;i<=n;i++){
  p[0]=i;let j0=0;const minv=Array(m+1).fill(Infinity),used=Array(m+1).fill(false);
  do{
   used[j0]=true;const i0=p[j0];let delta=Infinity,j1=0;
   for(let j=1;j<=m;j++)if(!used[j]){
    const cur=matrix[i0-1][j-1]-u[i0]-v[j];
    if(cur<minv[j]){minv[j]=cur;way[j]=j0;}
    if(minv[j]<delta){delta=minv[j];j1=j;}
   }
   for(let j=0;j<=m;j++){if(used[j]){u[p[j]]+=delta;v[j]-=delta;}else minv[j]-=delta;}
   j0=j1;
  }while(p[j0]!==0);
  do{const j1=way[j0];p[j0]=p[j1];j0=j1;}while(j0!==0);
 }
 const out=Array(n).fill(-1);
 for(let j=1;j<=m;j++)if(p[j])out[p[j]-1]=j-1;
 if(out.some(n=>n<0))throw Error('B2.5.7: no se pudo completar el cuadro.');
 return out;
}

export function buildPositionAwareLineup({candidates,pitcherUid,physicalData,positionReferences,positioningRules='B257'}={}){
 if(!['B257','B258'].includes(positioningRules))throw Error('Norma de posiciones desconocida.');
 const eligibilityFor=positioningRules==='B258'?positionEligibilityB258:positionEligibility;
 if(!Array.isArray(candidates)||candidates.length<9||!physicalData?.players||!positionReferences?.players)
  throw Error('B2.5.7: faltan candidatos o procedencia de posiciones.');
 if(!physicalData.players[pitcherUid]||physicalData.players[pitcherUid].position!=='P')throw Error('B2.5.7: pitcher sin posición primaria P.');
 const seen=new Set(),rows=candidates.map(p=>{
  if(seen.has(p.playerUid))throw Error('B2.5.7: jugador duplicado.');seen.add(p.playerUid);
  const profile=physicalData.players[p.playerUid];
  if(!profile||profile.type==='P'||!validPos.has(profile.position)||
      !['contacto','disciplina','evitar_ponches'].every(k=>Number.isInteger(p.partialAttributes?.[k])))
   throw Error('B2.5.7: candidato sin perfil o sin datos mínimos.');
  const secondary=(positionReferences.players[p.playerUid]?.secondaryPositions||[]).filter(x=>validPos.has(x));
  return {uid:p.playerUid,name:p.name,primary:profile.position,secondary,source:p,
    quality:Math.round((1-Math.max(0,Math.min(1,p.partialAttributesConfidence??0)))*100)};
 }).sort((a,b)=>a.uid.localeCompare(b.uid));
 const catcherEligible=rows.filter(row=>eligibilityFor(row.primary,row.secondary,'C').class!=='FORBIDDEN_CATCHER');
 if(!catcherEligible.length)throw Error('B2.5.7: no hay receptor apto registrado; prohibido inventar un catcher.');
 const cost=FIELD_ROLES.map(role=>rows.map((row,i)=>{
  const eligibility=eligibilityFor(row.primary,row.secondary,role);
  const kindCost={PRIMARY:0,SECONDARY_UNVERIFIED:10000,DH_ONLY:20000,EMERGENCY:1000000,FORBIDDEN_CATCHER:1000000000}[eligibility.class];
  // Los ajustes de talento sirven solo para desempatar dentro de la MISMA categoría.
  return kindCost+row.quality*2+Math.min(120,Math.max(0,positionalCost(row.primary,role)))*2+i/1000;
 }));
 const columns=minCostAssignment(cost),roleToUid={P:pitcherUid},playerRoles={[pitcherUid]:'P'},assignments=[];
 for(const [index,role] of FIELD_ROLES.entries()){
  const row=rows[columns[index]],eligibility=eligibilityFor(row.primary,row.secondary,role);
  if(eligibility.class==='FORBIDDEN_CATCHER')throw Error('B2.5.7: receptor inválido en cuadro.');
  roleToUid[role]=row.uid;playerRoles[row.uid]=role;
  assignments.push({uid:row.uid,name:row.name,role,listedPosition:row.primary,
    secondaryPositions:row.secondary,eligibility:eligibility.class,
    sourceClass:eligibility.source,penalty:eligibility.penalty,
    provisional:eligibility.class==='EMERGENCY'||eligibility.class==='SECONDARY_UNVERIFIED'});
 }
 const candidatesByUid=new Map(candidates.map(p=>[p.playerUid,p]));
 const lineup=assignments.map(a=>candidatesByUid.get(a.uid));
 return {lineup,alignment:{kind:positioningRules==='B258'?ALIGNMENT_B258:ALIGNMENT_B257,simulationOnly:true,provisional:true,roleToUid,playerRoles,
   assignments,numberOutOfPosition:assignments.filter(x=>x.eligibility==='EMERGENCY').length,
   numberSecondaries:assignments.filter(x=>x.eligibility==='SECONDARY_UNVERIFIED').length,
   selectionMethod:'GLOBAL_MINIMUM_OUT_OF_POSITION_WITH_ALL_ELIGIBLE_BATTERS',
   sourceHash:positionReferences.source.sha256}};
}
