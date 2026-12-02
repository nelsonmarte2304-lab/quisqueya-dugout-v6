/**
 * B2.5.6: trayectorias y defensa TERRITORIAL didácticas.
 * NO es física validada ni una distribución ajustada a la LIDOM.
 * Conserva seis tiradas LCG para reproducibilidad y guardados.
 * El motor B2.3/B2.5.5 permanece disponible para partidas anteriores.
 */
import {chooseDefender} from './defensive-alignment.js';
export const POSITIONED_CONTACT_MODEL='B256_POSITIONED_CONTACT_v1';
const clamp=(x,low,high)=>Math.max(low,Math.min(high,x));
const validRating=(v,f=50)=>Number.isInteger(v)&&v>=0&&v<=99?v:f;
const round=(v,n=1)=>Math.round(v*10**n)/10**n;
function next(state){const s=(Math.imul(state,1664525)+1013904223)>>>0;return [s,s/4294967296];}

export function launchAngleFromRoll(r){
  if(r<.44)return Math.round(-15+(r/.44)*23); // 44% rodados [-15,8]
  if(r<.71)return Math.round(9+((r-.44)/.27)*15); // 27% líneas [9,24]
  if(r<.94)return Math.round(25+((r-.71)/.23)*24); // 23% elevados [25,49]
  return Math.round(50+((r-.94)/.06)*24); // 6% globos [50,74]
}
export const classifyTrajectory=angle=>angle<=8?'GROUND':angle<=24?'LINE':angle<=49?'FLY':'POPUP';
export function estimatedBattedBall({exitVelocityMph,launchAngleDeg,sector}={}){
  if(!Number.isFinite(exitVelocityMph)||!Number.isFinite(launchAngleDeg))throw Error('B2.5.6: valores de trayectoria no válidos.');
  const trajectory=classifyTrajectory(launchAngleDeg);
  const v=exitVelocityMph,angle=launchAngleDeg;
  let distance,hang;
  if(trajectory==='GROUND'){distance=clamp(25+v*1.45,70,195);hang=.3+distance/240;}
  else if(trajectory==='LINE'){distance=clamp(v*3.25-82+(angle-16)*2,100,350);hang=.8+distance/115;}
  else if(trajectory==='FLY'){
    distance=clamp(400*(v/100)**2*(Math.sin(angle*Math.PI/90)/Math.sin(Math.PI/3)),110,505);
    hang=1.25+distance/84;
  }else{distance=clamp(26+v*.67,35,125);hang=2+distance/52;}
  const fenceFt={LEFT:338,CENTER:402,RIGHT:335}[sector]??370;
  return {trajectory,estimatedDistanceFt:Math.round(distance),estimatedHangTimeSec:round(hang,2),fenceFt,
    geometryStatus:'HEURISTIC_NOT_MEASURED'};
}

export function simulatePositionedContact({rngState,bases,outs,fieldingSide,battingSide,physical}={}){
  if(!Number.isSafeInteger(rngState)||rngState<0||rngState>0xffffffff)throw Error('Semilla de contacto inválida.');
  if(!['home','away'].includes(fieldingSide)||!['home','away'].includes(battingSide)||fieldingSide===battingSide)throw Error('Equipos de contacto inválidos.');
  if(!bases||!['first','second','third'].every(k=>Object.hasOwn(bases,k))||!Number.isSafeInteger(outs)||outs<0||outs>2)throw Error('Situación de contacto inválida.');
  if(!physical?.batter||!Array.isArray(physical.fielders)||!physical.fielders.some(f=>f.assignedRole==='P'))throw Error('B2.5.6: requiere cuadro defensivo provisional con pitcher.');
  let seed=rngState;const rolls=[];
  for(let i=0;i<6;i++){const [s,r]=next(seed);seed=s;rolls.push(r);}
  const [powerRoll,angleRoll,directionRoll,fieldRoll,outcomeRoll,advanceRoll]=rolls;
  const batter={power:validRating(physical.batter.power,55),speed:validRating(physical.batter.speed,55)};
  const velocity=round(clamp(64+powerRoll*42+(batter.power-50)*.18,55,118));
  const angle=launchAngleFromRoll(angleRoll);
  const sector=directionRoll<.36?'LEFT':directionRoll<.67?'CENTER':'RIGHT';
  const flight=estimatedBattedBall({exitVelocityMph:velocity,launchAngleDeg:angle,sector});
  const {trajectory,estimatedDistanceFt,estimatedHangTimeSec,fenceFt}=flight;
  const defender=chooseDefender({fielders:physical.fielders,sector,trajectory,distanceFt:estimatedDistanceFt,placementRoll:directionRoll});
  if(!defender||defender.assignedRole==='DH')throw Error('B2.5.6: defensor territorial ausente.');
  const baseF={reach:validRating(defender.ratings?.reach,50),glove:validRating(defender.ratings?.glove,50),arm:validRating(defender.ratings?.arm,50)};
  const assignment=defender.assignmentEligibility||null,adjust=defender.assignmentPenalty||null;
  const f=adjust?{reach:Math.round(baseF.reach*(1-adjust.reachPct)),glove:Math.round(baseF.glove*(1-adjust.glovePct)),arm:Math.round(baseF.arm*(1-adjust.armPct))}:baseF;
  const native=defender.listedPosition===defender.assignedRole||defender.listedPosition==='OF'&&['LF','CF','RF'].includes(defender.assignedRole);
  const outOfPositionPenalty=assignment?(assignment==='EMERGENCY'?.075:assignment==='SECONDARY_UNVERIFIED'?.018:0):(native?0:.055);
  let chance=trajectory==='GROUND'?.70:trajectory==='LINE'?.44:trajectory==='FLY'?.84:.94;
  chance+=(f.reach-50)*.0033+(f.glove-50)*.0011-(velocity-86)*(trajectory==='GROUND'?.0035:.0026)-outOfPositionPenalty;
  if(trajectory==='FLY'&&estimatedDistanceFt>320)chance-=(estimatedDistanceFt-320)*.00125;
  if(trajectory==='LINE'&&estimatedDistanceFt>240)chance-=(estimatedDistanceFt-240)*.0009;
  chance=clamp(chance,.08,.97);
  const error=clamp(.018+(58-f.glove)*.0009+(outOfPositionPenalty>0?.012:0),.004,.085);
  const runnerSpeed=base=>validRating(physical.runnerSpeeds?.[base],batter.speed);
  let outcome;
  if(trajectory==='GROUND'){
    if(fieldRoll<chance){
      if(outcomeRoll<error)outcome='FIELDING_ERROR';
      else if(bases.first&&bases.second&&outs===0&&outcomeRoll<error+.003)outcome='TRIPLE_PLAY';
      else if(bases.first&&outs<=1&&outcomeRoll<error+clamp(.14+(f.reach-50)*.0015+(60-batter.speed)*.0015,.05,.30))outcome='DOUBLE_PLAY';
      else if(bases.first&&outcomeRoll<error+.40)outcome='FIELDERS_CHOICE';
      else outcome='GROUND_OUT';
    }else outcome='SINGLE';
  }else if(trajectory==='LINE'){
    if(fieldRoll<chance)outcome=bases.first&&outs<=1&&outcomeRoll<.07?'LINE_DOUBLE_PLAY':'LINE_OUT';
    else outcome=velocity>=101&&estimatedDistanceFt>=260&&outcomeRoll>.56?'DOUBLE':'SINGLE';
  }else if(trajectory==='FLY'){
    if(velocity>=98&&angle<=39&&estimatedDistanceFt>=fenceFt+8)outcome='HOME_RUN';
    else if(fieldRoll<chance)outcome=bases.third&&outs<2&&advanceRoll<clamp(.42+(runnerSpeed('third')-f.arm)*.004,.12,.72)?'SAC_FLY':'FLY_OUT';
    else outcome=estimatedDistanceFt>305?(velocity>100&&batter.speed>70&&advanceRoll<.12?'TRIPLE':'DOUBLE'):'SINGLE';
  }else{
    // Infield fly: el bateador queda out aunque se caiga la pelota.
    if(bases.first&&bases.second&&outs<=1)outcome='INFIELD_FLY';
    else if(fieldRoll<chance)outcome='FLY_OUT';
    else if(outcomeRoll<error)outcome='FIELDING_ERROR';
    else outcome='SINGLE';
  }
  // Los corredores deben ser los ocupantes reales de las bases; el brazo se
  // contrapone a su velocidad individual. No aplicar un mismo SPD a todos.
  const advance={
    secondScores:outcome==='SINGLE'&&!!bases.second&&advanceRoll<clamp(.37+(runnerSpeed('second')-f.arm)*.0046,.12,.74),
    firstToThird:outcome==='SINGLE'&&!!bases.first&&advanceRoll<clamp(.22+(runnerSpeed('first')-f.arm)*.004,.05,.64),
    firstScoresOnDouble:outcome==='DOUBLE'&&!!bases.first&&advanceRoll<clamp(.46+(runnerSpeed('first')-f.arm)*.0044,.12,.82)
  };
  return {rngState:seed,outcome,advance,contact:{model:POSITIONED_CONTACT_MODEL,exitVelocityMph:velocity,launchAngleDeg:angle,
    sector,trajectory,estimatedDistanceFt,estimatedHangTimeSec,fenceFt,geometryStatus:flight.geometryStatus,
    fielderUid:defender.uid,fielderName:defender.name,fielderPosition:defender.listedPosition,
    fielderAssignedRole:defender.assignedRole,defenderPositionProvisional:true,
    defenderRangeDemo:f.reach,defenderGloveDemo:f.glove,defenderArmDemo:f.arm,
    fieldingChanceDemo:round(chance,4),fieldingErrorChanceDemo:round(error,4),
    battingPowerUsed:batter.power,battingSpeedUsed:batter.speed,
    runnerSpeedsUsed:{first:bases.first?runnerSpeed('first'):null,second:bases.second?runnerSpeed('second'):null,third:bases.third?runnerSpeed('third'):null},
    fielderProvenance:defender.provenance,
    ...(assignment?{positionEligibility:assignment,positionPenalty:adjust,defensiveRatingsBeforePenalty:baseF}:{}),
    rolls:rolls.map(r=>round(r,8))}};
}
