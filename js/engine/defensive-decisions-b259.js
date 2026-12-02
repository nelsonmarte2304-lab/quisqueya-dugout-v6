/**
 * Quisqueya Dugout V6 — Bloque 2.5.9.
 * Decisiones de fildeo, tiros y corrido de bases: DEMOSTRACIÓN ESTOCÁSTICA.
 * No emplea tasas oficiales LIDOM, ni mide precisión de tiro.
 * SOLO se aplica a partidos con scouting.defensiveDecisionModel B259.
 * ARM es fuerza física: jamás se altera por el puesto asignado (regla B258).
 */
export const DEFENSIVE_DECISIONS_B259='B259_FIELDING_AND_BASERUNNING_PROVISIONAL_v1';
export const TIME_PLAY_MODEL_B2526='B2526_PROVISIONAL_THIRD_BASE_TIMING_v1';

// Solo el caso de un sencillo con dos outs, primera y tercera, y toque en tercera.
export function estimateTimePlayB2526({outcome,bases,outs,decision,physicalProfiles,rngState}){
 if(outcome!=='SINGLE'||outs!==2||!bases.first||bases.second||!bases.third||
   decision?.fromBase!=='first'||decision.targetBase!=='third'||decision.outcome!=='OUT')return null;
 const rating=physicalProfiles?.[bases.third.playerUid]?.ratings?.speed;
 const leadSpeed=Number.isInteger(rating)?rating:50;
 const runFirstChance=clamp(.65+(leadSpeed-decision.fielderArmUsed)*.005,.25,.92);
 const [nextState,roll]=next(rngState);
 return {rngState:nextState,timing:roll<runFirstChance?'RUN_FIRST':'TAG_FIRST',
   evidence:{model:TIME_PLAY_MODEL_B2526,leadSpeed,fielderArm:decision.fielderArmUsed,
     runFirstChance:round(runFirstChance),roll:round(roll),nonOfficial:true}};
}
export const RETOUCH_APPEAL_MODEL_B2527='B2527_PROVISIONAL_EARLY_DEPARTURE_v1';
export function simulateEarlyDepartureB2527(rngState){
 const [state,roll]=next(rngState);
 const chance=.18; // Probabilidad de laboratorio sin calibrar.
 return {rngState:state,roll,chance,eligible:roll<chance};
}
export const POSITION_NUMBERS=Object.freeze({P:1,C:2,'1B':3,'2B':4,'3B':5,SS:6,LF:7,CF:8,RF:9});
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const round=n=>Math.round(n*1000)/1000;
const next=seed=>{const updated=(Math.imul(seed,1664525)+1013904223)>>>0;return [updated,updated/4294967296];};

/** Produce una anotación compatible con los puestos ASIGNADOS (sin fingir un 6-4-3 fijo).
 * Las jugadas son aproximaciones; no representan una hoja oficial de anotación.
 */
export function plannedThrowRouteB259({outcome,firstRole='SS',retouchTarget='1B'}={}){
 if(!POSITION_NUMBERS[firstRole]||firstRole==='DH')throw Error('B259: rol defensor inválido.');
 const from=POSITION_NUMBERS[firstRole];
 const middle=firstRole==='2B'?'SS':'2B',pivot=POSITION_NUMBERS[middle];
 let roles=[],notation='—',outs=0,errors=0;
 if(outcome==='GROUND_OUT'||outcome==='SAC_BUNT'){
  roles=firstRole==='1B'?['1B']: [firstRole,'1B'];notation=firstRole==='1B'?'3U':`${from}-3`;outs=1;
 }else if(outcome==='LINE_OUT'||outcome==='FLY_OUT'||outcome==='INFIELD_FLY'||outcome==='SAC_FLY'){
  roles=[firstRole];notation=(outcome==='LINE_OUT'?'L':outcome==='SAC_FLY'?'SF':outcome==='INFIELD_FLY'?'IF':'F')+from;outs=1;
 }else if(outcome==='DOUBLE_PLAY'){
  roles=firstRole===middle?[firstRole,'1B']:[firstRole,middle,'1B'];
  notation=roles.map(r=>POSITION_NUMBERS[r]).join('-');outs=2;
 }else if(outcome==='TRIPLE_PLAY'){
  // Primera eliminación forzada en tercera, luego segunda y primera.
  roles=[firstRole,'3B','2B','1B'];
  roles=roles.filter((r,i)=>i===0||r!==roles[i-1]);
  notation=roles.map(r=>POSITION_NUMBERS[r]).join('-');outs=3;
 }else if(outcome==='FIELDERS_CHOICE'){
  roles=[firstRole,middle];notation=`FC ${from}-${pivot}`;outs=1;
 }else if(outcome==='LINE_DOUBLE_PLAY'){
  roles=[firstRole,retouchTarget];notation=`L${from}-${POSITION_NUMBERS[retouchTarget]}`;outs=2;
 }else if(outcome==='FIELDING_ERROR'){
  roles=[firstRole];notation=`E${from}`;errors=1;
 }else if(!['SINGLE','DOUBLE','TRIPLE','HOME_RUN'].includes(outcome))throw Error('B259: outcome no reconocido.');
 return {notation,roles,outs,errors};
}

/** Construye acciones de cada defensor. Cada PO/A/E se deriva del recorrido.
 * En FC/DP las asistencias se atribuyen solo a los que transmiten la bola.
 */
export function defensiveParticipationB259({outcome,firstRole,alignment,retouchTarget}={}){
 if(!alignment?.roleToUid)throw Error('B259: se requiere un cuadro defensivo.');
 const route=plannedThrowRouteB259({outcome,firstRole,retouchTarget});
 const participants={};
 const get=role=>{
  const uid=alignment.roleToUid[role];if(!uid)throw Error('B259: rol no cubierto '+role);
  participants[uid]??={uid,role,PO:0,A:0,E:0,DP:0};return participants[uid];
 };
 if(route.errors)get(firstRole).E++;
 else if(route.outs){
  if(outcome==='DOUBLE_PLAY'){
   get(route.roles[0]).A++;
   get(route.roles.at(-2)).PO++;get(route.roles.at(-2)).A++;
   get('1B').PO++;
   for(const role of new Set(route.roles))get(role).DP++;
  }else if(outcome==='TRIPLE_PLAY'){
   for(const role of route.roles.slice(0,-1))get(role).A++;
   get('3B').PO++;get('2B').PO++;get('1B').PO++;
   for(const role of new Set(route.roles))get(role).DP++;
  }else if(outcome==='LINE_DOUBLE_PLAY'){
   get(firstRole).PO++;get(firstRole).A++;get(route.roles.at(-1)).PO++;
   for(const role of new Set(route.roles))get(role).DP++;
  }else if(outcome==='FIELDERS_CHOICE'){
   get(firstRole).A++;get(route.roles.at(-1)).PO++;
  }else if(['GROUND_OUT','SAC_BUNT'].includes(outcome)){
   if(route.roles.length===1)get(firstRole).PO++;
   else{get(firstRole).A++;get('1B').PO++;}
  }else get(firstRole).PO++;
 }
 return {notation:route.notation,throws:route.roles.slice(1).map((role,i)=>({fromRole:route.roles[i],toRole:role})),participants:Object.values(participants),outsPlanned:route.outs,errorsPlanned:route.errors};
}

/** Evalúa una decisión de avance por contacto con tres supuestos provisionales:
 * velocidad individual del corredor, fuerza original del brazo y contexto.
 * Consume dos tiradas por candidato y devuelve el nuevo estado RNG para guardado.
 * Se permite UN intento disputado por batazo; no crea tiros simultáneos imposibles.
 */
export function decideRunnerThrowB259({outcome,bases,outs,contact,physicalProfiles,rngState,alignment}={}){
 const defaultResult={rngState,advance:{},decision:null,throwParticipation:null};
 if(!['SINGLE','DOUBLE'].includes(outcome)||!contact||!alignment?.roleToUid)return defaultResult;
 const candidates=outcome==='SINGLE'?(bases?.second?[{base:'second',target:'home'}]:bases?.first&&!bases?.second?[{base:'first',target:'third'}]:[]):(bases?.first?[{base:'first',target:'home'}]:[]);
 if(!candidates.length)return defaultResult;
 const {base,target}=candidates[0],uid=bases[base].playerUid;
 const speed=physicalProfiles?.[uid]?.ratings?.speed;
 const runnerSpeed=Number.isInteger(speed)?speed:50;
 const arm=Number.isInteger(contact.defenderArmDemo)?contact.defenderArmDemo:50;
 const distance=contact.estimatedDistanceFt??175;
 let seed=rngState;const [s1,riskRoll]=next(seed);seed=s1;const [s2,throwRoll]=next(seed);seed=s2;
 const tryChance=clamp((target==='home'?.51:.30)+(runnerSpeed-arm)*.006+(outs===2?.17:0)+(distance>230?.055:0),.05,.89);
 const tries=riskRoll<tryChance;
 const successChance=clamp((target==='home'?.68:.72)+(runnerSpeed-arm)*.006+(distance>230?.04:0),.2,.94);
 const safe=tries&&throwRoll<successChance;
 const result={...defaultResult,rngState:seed};
 if(target==='home'&&base==='second'){
  result.advance.secondScores=safe;
  result.advance.secondCaughtHome=tries&&!safe;
 }else if(target==='third'){
  result.advance.firstToThird=safe;
  result.advance.firstCaughtThird=tries&&!safe;
 }else if(target==='home'&&base==='first'){
  result.advance.firstScoresOnDouble=safe;
  result.advance.firstCaughtHome=tries&&!safe;
 }
 result.decision={model:DEFENSIVE_DECISIONS_B259,runnerUid:uid,fromBase:base,targetBase:target,
   choice:tries?'ATTEMPT':'HOLD',outcome:!tries?'HOLD':safe?'SAFE':'OUT',
   runnerSpeedUsed:runnerSpeed,fielderArmUsed:arm,armPenaltyApplied:0,
   attemptProbabilityDemo:round(tryChance),safeProbabilityDemo:round(successChance),
   riskRoll:round(riskRoll),throwRoll:round(throwRoll),nonOfficial:true};
 if(tries){
  const receivingRole=target==='home'?'C':'3B';
  result.throwParticipation={fromRole:contact.fielderAssignedRole,toRole:receivingRole,
    fromUid:alignment.roleToUid[contact.fielderAssignedRole],toUid:alignment.roleToUid[receivingRole],caught:!safe};
 }
 return result;
}

/** Integra descripción del fildeo con la decisión de tiro en un solo plan auditable. */
export function buildDefensiveSequenceB259({outcome,contact,alignment,throwParticipation=null,retouchTarget}={}){
 if(!contact?.fielderAssignedRole||contact.fielderAssignedRole==='DH')throw Error('B259: contacto sin defensor válido.');
 const b=defensiveParticipationB259({outcome,firstRole:contact.fielderAssignedRole,alignment,retouchTarget});
 if(throwParticipation){
  b.throws.push({fromRole:throwParticipation.fromRole,toRole:throwParticipation.toRole,runnerAdvanceAttempt:true});
  if(throwParticipation.caught){
   const get=(uid,role)=>{let p=b.participants.find(x=>x.uid===uid);if(!p){p={uid,role,PO:0,A:0,E:0,DP:0};b.participants.push(p);}return p;};
   get(throwParticipation.fromUid,throwParticipation.fromRole).A++;
   get(throwParticipation.toUid,throwParticipation.toRole).PO++;
  }
 }
 return {...b,model:DEFENSIVE_DECISIONS_B259,simulationOnly:true,nonOfficial:true};
}

/** B259: un intento de doble matanza no garantiza que el relevo llegue antes
 * que el bateador. Si el primer out es en segunda, una transferencia tardía
 * deja una selección de fildeador (FC), sin inventar dos outs.
 */
export function resolveDoublePlayAttemptB259({outcome,contact,alignment,physicalProfiles,batterUid,rngState}={}){
 const unchanged={rngState,outcome,decision:null};
 if(outcome!=='DOUBLE_PLAY')return unchanged;
 if(!alignment?.roleToUid||!contact?.fielderAssignedRole)throw Error('B259: no hay defensa para doble play.');
 const pivotRole=contact.fielderAssignedRole==='2B'?'SS':'2B';
 const pivotUid=alignment.roleToUid[pivotRole];
 const primaryArm=contact.defenderArmDemo;
 const pivotArm=physicalProfiles?.[pivotUid]?.ratings?.arm;
 const batterSpeed=physicalProfiles?.[batterUid]?.ratings?.speed;
 if(!Number.isInteger(primaryArm)||!Number.isInteger(pivotArm)||!Number.isInteger(batterSpeed))throw Error('B259: atributos provisionales de doble play no disponibles.');
 const completionChance=clamp(.64+(primaryArm-50)*.002+(pivotArm-50)*.003-(batterSpeed-50)*.004,.22,.93);
 const [seed,roll]=next(rngState);
 const completed=roll<completionChance;
 return {rngState:seed,outcome:completed?'DOUBLE_PLAY':'FIELDERS_CHOICE',decision:{
  model:DEFENSIVE_DECISIONS_B259,attempt:'DOUBLE_PLAY_RELAY',
  firstFielderRole:contact.fielderAssignedRole,pivotRole,pivotUid,
  firstFielderArmUsed:primaryArm,pivotArmUsed:pivotArm,batterSpeedUsed:batterSpeed,
  physicalArmPenaltyApplied:0,completionProbabilityDemo:round(completionChance),rollDemo:round(roll),
  completed,outsExpected:completed?2:1,nonOfficial:true
 }};
}
