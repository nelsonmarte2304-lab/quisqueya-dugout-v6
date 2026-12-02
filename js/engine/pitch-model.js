/**
 * B2.2 — Modelo PROBABILÍSTICO DIDÁCTICO de lanzamiento.
 * Los perfiles son completamente FICTICIOS y ningún número procede de un jugador LIDOM.
 * NO calibrado contra estadísticas LIDOM y NO habilitado en carreras reales.
 * Determinista dado (estado RNG, conteo, bateador, pitcher, opciones).
 */
import {selectPilotPitch} from './repertoire-pilot-b111.js';
import {CAREER_BUNT_CALLS,MOUND_VISIT_ZONE_BOOST} from './career-game-tactics.js';

export const DEMO_PITCH_TYPES = Object.freeze(['FOUR_SEAM','SLIDER','CHANGEUP']);
export const PITCH_TARGETS = Object.freeze(['ZONE','EDGE','CHASE']);
export const BATTING_APPROACHES = Object.freeze(['NORMAL','PATIENT','AGGRESSIVE']);
export const MODEL_VERSION = 'B22_DEMO_v1';

const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const valid=(v,items)=>items.includes(v);
const nextRandom=seed=>{
  const state=(Math.imul(seed,1664525)+1013904223)>>>0;
  return {state,value:state/4294967296};
};

const DEMO_PITCHERS=Object.freeze({
  home:{control:62,stuff:63,pitches:[
    {type:'FOUR_SEAM',mph:93,movement:45,weight:58},
    {type:'SLIDER',mph:85,movement:72,weight:27},
    {type:'CHANGEUP',mph:84,movement:59,weight:15}
  ]},
  away:{control:55,stuff:57,pitches:[
    {type:'FOUR_SEAM',mph:91,movement:49,weight:50},
    {type:'SLIDER',mph:83,movement:64,weight:32},
    {type:'CHANGEUP',mph:82,movement:55,weight:18}
  ]}
});
const DEMO_BATTERS=Object.freeze({
  home:{contact:62,discipline:59,aggression:48},
  away:{contact:54,discipline:56,aggression:55}
});

/** Reutiliza arquetipos ficticios de prueba por equipo; no usa IDs ni OVR reales. */
export function getDemoMatchup({pitchingSide,battingSide}){
  if(!valid(pitchingSide,['home','away'])||!valid(battingSide,['home','away'])||pitchingSide===battingSide)throw Error('Enfrentamiento de laboratorio inválido.');
  return {pitcher:DEMO_PITCHERS[pitchingSide],batter:DEMO_BATTERS[battingSide]};
}

/** Retorna resultado y nuevo estado RNG; jamás modifica el RNG ni los perfiles entrantes. */
export function simulateDemoPitch({rngState,count,pitchingSide,battingSide,pitchType='AUTO',target='EDGE',approach='NORMAL',profile=null,pilotPitches=null,pilotSource=null,pilotCountWeights=null,careerCall,moundVisit=false,moundVisitMultiplier=1,warmupEffect=null,rainCoolingEffect=null,umpireEffect=null}={}){
  if(!Number.isSafeInteger(rngState)||rngState<0||rngState>0xffffffff)throw Error('Semilla RNG inválida.');
  if(!count||!Number.isInteger(count.balls)||count.balls<0||count.balls>3||!Number.isInteger(count.strikes)||count.strikes<0||count.strikes>2)throw Error('Conteo del lanzamiento inválido.');
  const pitchTypes=pilotPitches?.map(pitch=>pitch.code)??DEMO_PITCH_TYPES;
  if(!valid(target,PITCH_TARGETS)||!valid(approach,BATTING_APPROACHES)||!valid(pitchType,['AUTO',...pitchTypes]))throw Error('Selección de lanzamiento inválida.');
  const {pitcher,batter}=getDemoMatchup({pitchingSide,battingSide});
  let seed=rngState;
  const rolls=[];
  for(let i=0;i<6;i++){const r=nextRandom(seed);seed=r.state;rolls.push(r.value);}
  const [choiceRoll,locationRoll,hbpRoll,swingRoll,whiffRoll,foulRoll]=rolls;
  const pilot=pilotPitches?selectPilotPitch(
    pitchType==='AUTO'?pilotPitches:pilotPitches.filter(pitch=>pitch.code===pitchType),
    choiceRoll,pitchType==='AUTO'?pilotCountWeights?.(pilotPitches,count):null
  ):null;
  let pitch;
  if(pilot)pitch={type:pilot.pitch.code,mph:pilot.pitch.meanMph};
  else if(pitchType==='AUTO'){
    // Selección ponderada: lanzamientos rompientes algo más probables con dos strikes.
    const weights=pitcher.pitches.map(p=>p.weight*(count.strikes===2&&p.type==='SLIDER'?1.25:1));
    const total=weights.reduce((a,b)=>a+b,0);
    let position=choiceRoll*total;
    for(let i=0;i<weights.length;i++){position-=weights[i];if(position<0){pitch=pitcher.pitches[i];break;}}
    pitch??=pitcher.pitches.at(-1);
  }else pitch=pitcher.pitches.find(p=>p.type===pitchType);
  if(!pitch)throw Error('Pitcheo inexistente en repertorio del pitcher ficticio.');
  const baseZone={ZONE:0.87,EDGE:0.60,CHASE:0.24}[target];
  const rainZone=rainCoolingEffect&&!profile?(rainCoolingEffect.zoneShift??0):0;
  const rainWhiff=rainCoolingEffect&&!profile?(rainCoolingEffect.whiffShift??0):0;
  const rawZoneProbability=clamp(baseZone+(profile?.zoneAdjustment??0)+(pitcher.control-50)*0.0035
    +(moundVisit?MOUND_VISIT_ZONE_BOOST*(Number.isFinite(moundVisitMultiplier)?moundVisitMultiplier:1):0)+(warmupEffect?.zoneShift??0)+rainZone,0.07,0.97);
  const umpireZoneShift=Number.isFinite(umpireEffect?.zoneShift)?umpireEffect.zoneShift:0;
  const zoneProbability=clamp(rawZoneProbability+umpireZoneShift,0.07,0.97);
  const inZone=locationRoll<zoneProbability;
  const approachShift={NORMAL:0,PATIENT:-0.115,AGGRESSIVE:0.115}[approach];
  const bunt=CAREER_BUNT_CALLS.includes(careerCall);
  const swingProbability=careerCall==='TAKE'?0:careerCall==='HIT_AND_RUN'?1:bunt?(inZone?1:.12):clamp(
    (inZone?0.64:(profile?.outsideSwing??0.27))+(batter.aggression-50)*0.0025-(batter.discipline-50)*0.0018
    +approachShift+(count.strikes===2?0.09:0)-(count.balls===3?0.04:0),0.04,0.94);
  const whiffProbability=pilot
    ?clamp((profile?.whiffBase??0.23)+(pitcher.stuff-batter.contact)*0.0025
      +clamp((pitch.mph-90)*0.002,-0.025,0.025)+(inZone?0:0.10)+(warmupEffect?.whiffShift??0)+rainWhiff,0.04,0.70)
    :clamp((profile?.whiffBase??0.23)+(pitcher.stuff-batter.contact)*0.0025+(pitch.movement-50)*0.002+(pitch.mph-90)*0.004+(inZone?0:0.10)+(warmupEffect?.whiffShift??0)+rainWhiff,0.04,0.70);
  const foulProbability=bunt?(inZone?.23:.50):clamp(0.43+(batter.contact-50)*0.001+(count.strikes===2?0.03:0),0.24,0.62);
  const hbpProbability=inZone?0:0.003;
  let outcome;
  if(!inZone&&hbpRoll<hbpProbability)outcome='HBP';
  else if(swingRoll>=swingProbability)outcome=inZone?'CALLED_STRIKE':'BALL';
  else if(whiffRoll<whiffProbability)outcome='SWINGING_STRIKE';
  else outcome=foulRoll<foulProbability?'FOUL':'FAIR_CONTACT';
  const warmupVeloShift=Number.isFinite(warmupEffect?.velocityShiftMph)?warmupEffect.velocityShiftMph:0;
  const rainVeloShift=Number.isFinite(rainCoolingEffect?.velocityShiftMph)?rainCoolingEffect.velocityShiftMph:0;
  const baseVelocityMph=pilot?.velocityMph??Math.round((pitch.mph+(choiceRoll-0.5)*3)*10)/10;
  const velocityMph=(warmupVeloShift||rainVeloShift)?Math.round((baseVelocityMph+warmupVeloShift+rainVeloShift)*10)/10:baseVelocityMph;
  return {
    outcome, rngState:seed,
    pitch:{source:pilot?pilotSource:MODEL_VERSION,pitchType:pitch.type,velocityMph,target,actualZone:inZone?'IN_ZONE':'OUT_ZONE',approach,locationProbability:Math.round(zoneProbability*10000)/10000,
      ...(pitchType!=='AUTO'&&pilot?{calledPitch:true}:{}),
      ...(moundVisit?{moundVisit:true}:{}),
      ...(warmupEffect?.status?{warmupStatus:warmupEffect.status,warmupVelocityShift:warmupVeloShift}:{}),
      ...(rainCoolingEffect?{rainCooled:true}:{}),
      ...(umpireEffect?{trueLocationProbability:Math.round(rawZoneProbability*10000)/10000,umpireZoneShift:Math.round(umpireZoneShift*10000)/10000}:{}),
      // Probabilidades CONDICIONADAS (no son porcentajes exhaustivos de cada resultado).
      swingProbability:Math.round(swingProbability*10000)/10000,
      whiffGivenSwing:Math.round(whiffProbability*10000)/10000,
      foulGivenContact:Math.round(foulProbability*10000)/10000,
      rolls:rolls.map(x=>Math.round(x*1e8)/1e8)}
  };
}
