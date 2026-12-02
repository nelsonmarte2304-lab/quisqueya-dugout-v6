/**
 * B2.5.6 — defensa de exhibición: asignación combinatoria de puestos.
 * Estas asignaciones son FICTICIAS y nunca sustituyen la posición oficial.
 * La alineación experimental de T-061 se forma por disponibilidad de atributos
 * y NO equivale a una alineación/campo real de LIDOM.
 */
export const ALIGNMENT_MODEL='B256_PROVISIONAL_ALIGNMENT_v1';
export const FIELD_ROLES=Object.freeze(['C','1B','2B','3B','SS','LF','CF','RF','DH']);
const INFIELD=new Set(['1B','2B','3B','SS']);
const OUTFIELD=new Set(['LF','CF','RF','OF']);
const supported=new Set([...FIELD_ROLES,'OF','P','UT','IF']);

/** La posición real de origen se guarda aparte de la posición asignada en el juego. */
export function positionalCost(listed,role,glove=50){
  const p=supported.has(listed)?listed:'UT';
  if(p===role)return 0;
  if(role==='DH')return p==='DH'?0:11+Math.round(glove/16);
  if(p==='DH')return 34;
  if(OUTFIELD.has(p)&&OUTFIELD.has(role))return p==='OF'?2:4;
  if(INFIELD.has(p)&&INFIELD.has(role))return p==='SS'&&role==='2B'?5:8;
  if(p==='IF'&&INFIELD.has(role))return 7;
  if(p==='C'&&INFIELD.has(role))return 16;
  if(INFIELD.has(p)&&role==='C')return 25;
  if(p==='C'&&OUTFIELD.has(role))return 31;
  if(p==='UT')return 20;
  return 29;
}

/** DP de bitmask: minimiza el coste total asignando cada rol una sola vez. */
export function makeDefensiveAlignment({lineup,pitcherUid,physicalProfiles}={}){
  if(!Array.isArray(lineup)||lineup.length!==9||new Set(lineup.map(p=>p.playerUid)).size!==9)throw Error('B2.5.6: alineación experimental requiere nueve bateadores únicos.');
  if(typeof pitcherUid!=='string'||!physicalProfiles?.[pitcherUid])throw Error('B2.5.6: lanzador sin perfil físico.');
  const rows=lineup.map((player,index)=>{
    const rec=physicalProfiles[player.playerUid];
    if(!rec||!rec.ratings||typeof rec.position!=='string')throw Error('B2.5.6: bateador sin perfil físico.');
    return {uid:player.playerUid,name:player.name,listed:rec.position,glove:rec.ratings.glove,index};
  });
  // Impide a un jugador ocupar dos posiciones y registra de forma explícita los cambios.
  const memo=new Map();
  function solve(roleIndex,mask){
    if(roleIndex===FIELD_ROLES.length)return {cost:0,players:[]};
    if(memo.has(mask))return memo.get(mask);
    let best=null;
    for(let i=0;i<rows.length;i++){
      if(mask&(1<<i))continue;
      const later=solve(roleIndex+1,mask|(1<<i));
      const cost=positionalCost(rows[i].listed,FIELD_ROLES[roleIndex],rows[i].glove)+later.cost;
      if(!best||cost<best.cost){best={cost,players:[i,...later.players]};}
    }
    memo.set(mask,best);
    return best;
  }
  const optimum=solve(0,0);
  const roleToUid={P:pitcherUid},playerRoles={[pitcherUid]:'P'},assignments=[];
  FIELD_ROLES.forEach((role,j)=>{
    const p=rows[optimum.players[j]];
    roleToUid[role]=p.uid;playerRoles[p.uid]=role;
    assignments.push({uid:p.uid,name:p.name,role,listedPosition:p.listed,
      provisional:positionalCost(p.listed,role,p.glove)>0});
  });
  return {kind:ALIGNMENT_MODEL,simulationOnly:true,provisional:true,roleToUid,playerRoles,
    assignments,numberOutOfPosition:assignments.filter(p=>p.provisional&&p.role!=='DH').length};
}

/** Selección territorial, sin azar adicional, de un defensor activo en el campo. */
export function chooseDefender({fielders,sector,trajectory,distanceFt,placementRoll}={}){
  if(!Array.isArray(fielders)||fielders.length===0)return null;
  const infield=distanceFt<140;
  let roles;
  if(trajectory==='GROUND'||(trajectory==='LINE'&&infield)){
    roles=sector==='LEFT'?['SS','3B']:sector==='RIGHT'?['2B','1B']:['SS','2B','P'];
  }else if(trajectory==='POPUP'){
    roles=sector==='LEFT'?['3B','SS','C']:sector==='RIGHT'?['1B','2B','C']:['P','2B','SS','C'];
  }else{
    roles=sector==='LEFT'?['LF','CF']:sector==='RIGHT'?['RF','CF']:['CF','LF','RF'];
  }
  // En el sector, la posición primaria es quien hace el intento.
  // En una pelota hacia el hueco el CF puede cubrir si tiene mayor alcance.
  const options=fielders.filter(f=>roles.includes(f.assignedRole));
  if(!options.length)return fielders.find(f=>f.assignedRole!=='DH')??null;
  if(trajectory==='FLY'&&options.length>1&&Number.isFinite(placementRoll)&&
      (Math.abs(placementRoll-.36)<.07||Math.abs(placementRoll-.67)<.07)){
    return [...options].sort((a,b)=>(b.ratings?.reach??50)-(a.ratings?.reach??50)||roles.indexOf(a.assignedRole)-roles.indexOf(b.assignedRole))[0];
  }
  return options.sort((a,b)=>roles.indexOf(a.assignedRole)-roles.indexOf(b.assignedRole))[0];
}
