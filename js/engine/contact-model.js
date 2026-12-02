/**
 * B2.3 DEMO: generación condicionada de contacto, tipo de batazo, fildeo y bases.
 * Todos los parámetros, dimensiones y perfiles son INVENTADOS para pruebas del motor.
 * No son estadísticas LIDOM, ni valores aprobados, ni física real de pelota.
 */
import {careerGroundErrorShift,careerGroundFielder,careerOutfieldFielder,careerRangeShift,outOfPositionPenalty} from './career-fielding.js';
import {careerHitAdvanceShift} from './career-hit-advances.js';
import {defensiveFormationModifiers,isNeutralFormationSetup,normalizeFormationSetup} from './defensive-positioning.js';

export const CONTACT_MODEL_VERSION='B23_DEMO_v1';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const next=seed=>{const state=(Math.imul(seed,1664525)+1013904223)>>>0;return {state,roll:state/4294967296};};
const DEFENDERS={home:{reach:62,glove:67,arm:60},away:{reach:58,glove:62,arm:64}};
const BATTERS={home:{power:61,speed:58},away:{power:57,speed:64}};
/** Los seis RNG consumidos por contacto son constantes incluso al cambiar la rama de resolución. */
export function simulateDemoContact({rngState,bases,outs,fieldingSide,battingSide,physical=null,profile=null,careerHitAdvances=false,careerInfield=null,careerRange=false,hitAndRun=false,batterSpeed=null,baserunningSpeedMultiplier=1,stadiumCenterFt=null,fieldingLineup=null,defensiveFormation='NORMAL',dynamicRatings=null}={}){
  if(!Number.isSafeInteger(rngState)||rngState<0||rngState>0xffffffff)throw Error('Semilla de contacto inválida.');
  if(!['home','away'].includes(fieldingSide)||!['home','away'].includes(battingSide)||fieldingSide===battingSide)throw Error('Equipos de contacto inválidos.');
  if(!bases||!['first','second','third'].every(k=>Object.hasOwn(bases,k))||!Number.isSafeInteger(outs)||outs<0||outs>2)throw Error('Situación de contacto inválida.');
  let seed=rngState;const rolls=[];
  for(let i=0;i<6;i++){const r=next(seed);seed=r.state;rolls.push(r.roll);}
  const [powerRoll,angleRoll,directionRoll,fieldRoll,outcomeRoll,advanceRoll]=rolls;
  const launchAngleDeg=Math.round(-16+angleRoll*(profile?.angleSpan??85));
  const rated=(value,fallback)=>Number.isInteger(value)&&value>=0&&value<=99?value:fallback;
  const batter=physical?.batter?{power:rated(physical.batter.power,BATTERS[battingSide].power),speed:rated(physical.batter.speed,BATTERS[battingSide].speed)}:BATTERS[battingSide];
  // The client chooses a fielder from the real lineup by position and ball trajectory,
  // but every rating remains an explicitly provisional game proxy.
  const available=physical?.fielders;
  let selectedFielder=null;
  if(Array.isArray(available)&&available.length){
    const positions=trajectory=>trajectory==='GROUND'?['P','1B','2B','3B','SS']:
      trajectory==='POPUP'?['C','P','1B','2B','3B','SS']:['OF','LF','CF','RF'];
    const tr=launchAngleDeg<8?'GROUND':launchAngleDeg<18?'LINE':launchAngleDeg<49?'FLY':'POPUP';
    const matches=available.filter(p=>positions(tr).includes(p.position));
    const candidates=matches.length?matches:available;
    selectedFielder=candidates[Math.min(candidates.length-1,Math.floor(directionRoll*candidates.length))];
  }
  const defender=selectedFielder?{
    reach:rated(selectedFielder.ratings?.reach,DEFENDERS[fieldingSide].reach),
    glove:rated(selectedFielder.ratings?.glove,DEFENDERS[fieldingSide].glove),
    arm:rated(selectedFielder.ratings?.arm,DEFENDERS[fieldingSide].arm)}:DEFENDERS[fieldingSide];
  const exitVelocityMph=Math.round(clamp(65+powerRoll*42+(batter.power-50)*.12+(profile?.exitVelocityAdjustment??0),55,114)*10)/10;
  const sector=directionRoll<.36?'LEFT':directionRoll<.67?'CENTER':'RIGHT';
  const trajectory=launchAngleDeg<8?'GROUND':launchAngleDeg<18?'LINE':launchAngleDeg<49?'FLY':'POPUP';
  // Distancia meramente heurística; NO usar como predicción física.
  const estimatedDistanceFt=Math.round(Math.max(0,exitVelocityMph*3.4+70-Math.abs(launchAngleDeg-29)*8));
  const fenceFt={LEFT:338,CENTER:402,RIGHT:335}[sector]+(profile?.fenceAdjustment??0);
  const groundFielder=careerInfield&&trajectory==='GROUND'?careerGroundFielder(careerInfield,directionRoll):undefined;
  const outfieldFielder=careerRange&&careerInfield&&['LINE','FLY'].includes(trajectory)?careerOutfieldFielder(careerInfield,directionRoll):undefined;
  const rangeFielder=careerRange?(groundFielder??outfieldFielder):undefined;
  const rangeShift=rangeFielder?careerRangeShift(rangeFielder.fielderUid,dynamicRatings):0;
  const activeCareerFielder=groundFielder??outfieldFielder;
  const fallbackFielder=!activeCareerFielder&&Array.isArray(fieldingLineup)&&fieldingLineup.length===9
    ?(trajectory==='GROUND'?careerGroundFielder(fieldingLineup,directionRoll):['LINE','FLY'].includes(trajectory)?careerOutfieldFielder(fieldingLineup,directionRoll):undefined)
    :undefined;
  const rawOopPenalty=activeCareerFielder&&Array.isArray(careerInfield)&&careerInfield.length===9
    ?outOfPositionPenalty(activeCareerFielder.fielderUid,activeCareerFielder.position)
    :fallbackFielder?outOfPositionPenalty(fallbackFielder.fielderUid,fallbackFielder.position):null;
  const oopPenalty=rawOopPenalty&&(activeCareerFielder||rawOopPenalty.tier==='OUT_OF_POSITION')
    ?rawOopPenalty:{rangeShift:0,errorShift:0};
  const effectiveSpeed=Number.isFinite(batterSpeed)?batterSpeed:batter.speed;
  const activeFormation=normalizeFormationSetup(defensiveFormation);
  const formationMods=defensiveFormationModifiers(activeFormation,{bases,outs,trajectory,exitVelocityMph,sector});
  const formationFieldShift=trajectory==='GROUND'?formationMods.groundFieldingShift:trajectory==='LINE'?formationMods.lineFieldingShift:trajectory==='FLY'?formationMods.flyFieldingShift:0;
  const fieldingChance=clamp(.66+(profile?.fieldingAdjustment??0)+(defender.reach-50)*.004-(exitVelocityMph-85)*.005+rangeShift+oopPenalty.rangeShift+formationFieldShift,.08,.95);
  const fieldingErrorChance=clamp(.032+(60-defender.glove)*.0015+(groundFielder?careerGroundErrorShift(groundFielder.fielderUid,dynamicRatings)+oopPenalty.errorShift:0),.012,.22);
  const outfieldErrorChance=careerRange?clamp(.012+(outfieldFielder?careerGroundErrorShift(outfieldFielder.fielderUid,dynamicRatings)+oopPenalty.errorShift:0),.004,.16):0;
  let outcome,playVariant,errorDetail,cutAtHome=false;
  if(trajectory==='GROUND'){
    const dpChance=clamp(.15+(defender.reach-50)*.002+(60-effectiveSpeed)*.002+formationMods.dpShift,.05,formationMods.dpMaxCap)*(hitAndRun?.45:1)*formationMods.dpMultiplier;
    if(fieldRoll<fieldingErrorChance){
      outcome='FIELDING_ERROR';
      errorDetail=outcomeRoll<.45?'THROWING_ERROR':'GROUND_BOBBLE';
    }else if(bases.first&&bases.second&&outs===0&&outcomeRoll<.0004)outcome='TRIPLE_PLAY';
    else if(bases.first&&outs<=1&&outcomeRoll<dpChance)outcome='DOUBLE_PLAY';
    else if(bases.first&&outcomeRoll<.33)outcome='FIELDERS_CHOICE';
    else if(fieldRoll<fieldingChance){
      const infieldHitWindow=careerInfield&&effectiveSpeed>=62?clamp((effectiveSpeed-55)*.0025,0,.055):0;
      if(infieldHitWindow>0&&fieldRoll>=fieldingChance-infieldHitWindow){
        outcome='SINGLE';
        playVariant='INFIELD_HIT';
      }else if(bases.first&&careerInfield&&!hitAndRun&&groundFielder&&groundFielder.position!=='1B'&&outcomeRoll<.78){
        outcome='FIELDERS_CHOICE';
      }else outcome='GROUND_OUT';
    }else{
      outcome='SINGLE';
      if(effectiveSpeed>=66&&outcomeRoll>.62)playVariant='INFIELD_HIT';
    }
    if(formationMods.cutAtHomeEligible&&['GROUND_OUT','FIELDERS_CHOICE'].includes(outcome)){
      cutAtHome=true;
    }
  }else if(trajectory==='LINE'){
    if(fieldRoll<fieldingChance*.37){
      outcome=bases.first&&outs<=1&&outcomeRoll<.16?'LINE_DOUBLE_PLAY':'LINE_OUT';
    }else if(exitVelocityMph>103&&outcomeRoll>.66){
      const rawExtra=effectiveSpeed>=65&&advanceRoll<.14?'TRIPLE':'DOUBLE';
      outcome=(formationMods.cornerDoubleReduction>0&&advanceRoll<formationMods.cornerDoubleReduction)?'SINGLE':rawExtra;
    }else outcome='SINGLE';
  }else if(trajectory==='FLY'){
    if(exitVelocityMph>(profile?.homeRunVelocity??91)&&estimatedDistanceFt>fenceFt
      &&launchAngleDeg<=(profile?.homeRunMaxAngle??49))outcome='HOME_RUN';
    else if(outfieldErrorChance>0&&fieldRoll<outfieldErrorChance){
      outcome='FIELDING_ERROR';
      errorDetail='DROPPED_FLY';
    }else if(fieldRoll<fieldingChance){
      outcome=bases.third&&outs<2&&outcomeRoll<(estimatedDistanceFt>=250?.58:.47)?'SAC_FLY':'FLY_OUT';
    }else if(estimatedDistanceFt>270){
      const deepBonus=Number.isFinite(stadiumCenterFt)?(stadiumCenterFt>=400?.04:stadiumCenterFt>=385?.02:0):0;
      const tripleChance=clamp(.15+(effectiveSpeed-50)*.0035+deepBonus,.08,.38);
      const rawExtra=advanceRoll<tripleChance?'TRIPLE':'DOUBLE';
      outcome=(formationMods.cornerDoubleReduction>0&&advanceRoll<formationMods.cornerDoubleReduction)?'SINGLE':rawExtra;
    }else outcome='SINGLE';
  }else{
    outcome=fieldRoll<.95?(bases.first&&bases.second&&outs<=1?'INFIELD_FLY':'FLY_OUT'):
      fieldRoll<.98?'FIELDING_ERROR':'SINGLE';
    if(outcome==='FIELDING_ERROR')errorDetail='DROPPED_FLY';
  }
  const runnerSpeed=base=>rated(physical?.runnerSpeeds?.[base],effectiveSpeed);
  const speedShift=base=>careerHitAdvances?careerHitAdvanceShift(bases[base]?.playerUid,baserunningSpeedMultiplier,dynamicRatings):0;
  const secondScoreChance=clamp(.38+(runnerSpeed('second')-defender.arm)*.005+speedShift('second'),.10,.72);
  const firstToThirdChance=clamp(.22+(runnerSpeed('first')-defender.arm)*.005+speedShift('first')+(hitAndRun?.26:0),.05,hitAndRun?.82:.6);
  const firstDoubleScoreChance=clamp(.44+(runnerSpeed('first')-defender.arm)*.005+speedShift('first'),.10,.82);
  const throwOutWindow=(careerHitAdvances&&(careerRange||Number.isFinite(batterSpeed))&&outs<2)?.048:0;
  const advance={
    secondScores:outcome==='SINGLE'&&bases.second&&advanceRoll<secondScoreChance,
    secondCaughtHome:Boolean(throwOutWindow>0&&outcome==='SINGLE'&&bases.second&&advanceRoll>=secondScoreChance&&advanceRoll<secondScoreChance+throwOutWindow),
    firstToThird:outcome==='SINGLE'&&bases.first&&advanceRoll<firstToThirdChance,
    firstCaughtThird:Boolean(throwOutWindow>0&&outcome==='SINGLE'&&bases.first&&!bases.second&&advanceRoll>=firstToThirdChance&&advanceRoll<firstToThirdChance+throwOutWindow),
    firstScoresOnDouble:outcome==='DOUBLE'&&bases.first&&advanceRoll<firstDoubleScoreChance,
    firstCaughtHome:Boolean(throwOutWindow>0&&outcome==='DOUBLE'&&bases.first&&advanceRoll>=firstDoubleScoreChance&&advanceRoll<firstDoubleScoreChance+throwOutWindow)
  };
  return {rngState:seed,outcome,advance,contact:{model:CONTACT_MODEL_VERSION,exitVelocityMph,launchAngleDeg,sector,trajectory,estimatedDistanceFt,
    defenderRangeDemo:defender.reach,defenderGloveDemo:defender.glove,defenderArmDemo:defender.arm,fieldingChanceDemo:Math.round(fieldingChance*10000)/10000,
    ...(!isNeutralFormationSetup(activeFormation)?{defensiveFormation:activeFormation}:{}),
    ...(cutAtHome?{cutAtHome:true}:{}),
    ...(playVariant?{playVariant}:{}),
    ...(errorDetail?{errorDetail}:{}),
    ...(groundFielder?{careerGroundFielder:groundFielder}:{}),
    ...(outfieldFielder&&outcome!=='HOME_RUN'?{careerOutfieldFielder:outfieldFielder}:{}),
    ...(selectedFielder?{fielderUid:selectedFielder.uid,fielderName:selectedFielder.name,fielderPosition:selectedFielder.position,
      fielderProvenance:selectedFielder.provenance,battingPowerUsed:batter.power,battingSpeedUsed:batter.speed,
      runnerSpeedsUsed:{first:bases.first?runnerSpeed('first'):null,second:bases.second?runnerSpeed('second'):null}}:{}),
    rolls:rolls.map(x=>Math.round(x*1e8)/1e8)}};
}
