import {repertoirePilotSample} from '../league/repertoire-pilot-b111-data.js';

export const REPERTOIRE_PILOT_MODE='B11.1';
export const REPERTOIRE_PILOT_GAME='CAREER_GAME_B111';
export const REPERTOIRE_PILOT_OFFENSE='CAREER_OFFENSE_B111';
export const REPERTOIRE_PILOT_PITCH='B111_PLAYBALL';
export {repertoirePilotSample};

export function selectPilotPitch(pitches,roll,weights=null){
  const total=pitches.reduce((sum,pitch,index)=>sum+(weights?.[index]??pitch.count),0);
  let position=roll*total;
  for(const [index,pitch] of pitches.entries()){
    const weight=weights?.[index]??pitch.count;
    if(position<weight){
      // La posición dentro del tramo sigue siendo uniforme dado el tipo elegido.
      const velocityMph=Math.round((pitch.meanMph+(position/weight-.5)*3)*10)/10;
      return {pitch,velocityMph};
    }
    position-=weight;
  }
  throw Error('Selección fuera de la muestra del piloto de repertorios.');
}

export function validatePilotPitchEvent(event,{source,sample,countWeights}){
  const count=event.countBefore;
  if(countWeights&&(!Number.isInteger(count?.balls)||count.balls<0||count.balls>3
    ||!Number.isInteger(count.strikes)||count.strikes<0||count.strikes>2))return false;
  const pitches=Object.hasOwn(sample,event.pitcherUid)?sample[event.pitcherUid].pitches:null;
  if(!pitches)return event.pitch?.source==='B22_DEMO_v1';
  if(event.pitch?.source!==source)return false;
  const measured=pitches.find(pitch=>pitch.code===event.pitch.pitchType);
  const mph=event.pitch.velocityMph;
  const roll=event.pitch.rolls?.[0];
  if(!measured||!Number.isFinite(mph)||!Number.isFinite(roll)||roll<0||roll>1)return false;
  const called=event.pitch.calledPitch;
  if(called!==undefined&&called!==true)return false;
  const weights=called?null:countWeights?.(pitches,count);
  const warmupShift=event.pitch.warmupVelocityShift;
  if(warmupShift!==undefined&&(!Number.isFinite(warmupShift)||warmupShift<-3||warmupShift>2))return false;
  // El log redondea la tirada a ocho decimales.
  for(const adjusted of [Math.max(0,roll-.0000000051),Math.min(1-Number.EPSILON,roll+.0000000051)]){
    const expected=selectPilotPitch(called?[measured]:pitches,adjusted,weights);
    const expectedMph=warmupShift?Math.round((expected.velocityMph+warmupShift)*10)/10:expected.velocityMph;
    if(expected.pitch===measured&&expectedMph===mph)return true;
  }
  return false;
}
