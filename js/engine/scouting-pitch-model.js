/**
 * B2.5 — Enfrentamiento EXPLORATORIO T-061 sin repertorio ni velocidad inventados.
 * Lee solamente control/ponches y contacto/disciplina/evitar_ponches de fichas
 * parciales del visor de atributos; OVR no participa en ninguna probabilidad.
 * Ajuste exploratorio sobre tasas agregadas del V5 2023-25 (K/PA, BB/PA, HBP/PA).
 * NO es calibración individual ni validación fuera de muestra; no representa proyecciones.
 */
export const SCOUTING_PITCH_MODEL_VERSION='B25_T061_EXPERIMENTAL_v1';
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const next=s=>{const state=(Math.imul(s,1664525)+1013904223)>>>0;return {state,roll:state/4294967296};};
const needed=(data,keys,name)=>{for(const k of keys){if(!Number.isInteger(data?.[k])||data[k]<0||data[k]>100)throw Error(`El ${name} no dispone del atributo ${k}; no se inventará.`);}};
export function simulateScoutingPitch({rngState,count,pitcher,batter,observedPitchReference=null,pitchType='AUTO',target='EDGE',approach='NORMAL'}={}){
  if(!Number.isSafeInteger(rngState)||rngState<0||rngState>0xffffffff)throw Error('Semilla inválida para scouting.');
  if(!count||!Number.isInteger(count.balls)||count.balls<0||count.balls>3||!Number.isInteger(count.strikes)||count.strikes<0||count.strikes>2)throw Error('Conteo de scouting inválido.');
  if(pitchType!=='AUTO')throw Error('Repertorio no disponible: solo lanzamiento genérico AUTO en scouting B2.5.');
  if(!['ZONE','EDGE','CHASE'].includes(target)||!['NORMAL','PATIENT','AGGRESSIVE'].includes(approach))throw Error('Estrategia de scouting inválida.');
  needed(pitcher,['control','ponches'],'lanzador');needed(batter,['contacto','disciplina','evitar_ponches'],'bateador');
  let seed=rngState;const rolls=[];
  for(let i=0;i<6;i++){const r=next(seed);seed=r.state;rolls.push(r.roll);}
  const [choice,location,hbpRoll,swingRoll,whiffRoll,foulRoll]=rolls;
  // Selección informativa ponderada por observaciones V3.3. NO afecta
  // el resultado del lanzamiento: seguimos utilizando el modelo genérico.
  let observedReference=null;
  if(observedPitchReference?.source==='V33_OBSERVED_UNVERIFIED'&&Array.isArray(observedPitchReference.pitches)){
    const options=observedPitchReference.pitches.filter(x=>Number.isInteger(x.observedN)&&x.observedN>=5&&Number.isFinite(x.meanMph)&&x.meanMph>=55&&x.meanMph<=110&&typeof x.name==='string');
    const total=options.reduce((sum,x)=>sum+x.observedN,0);
    if(total>0){
      let threshold=choice*total;
      const selected=options.find(x=>(threshold-=x.observedN)<0)??options.at(-1);
      observedReference={name:selected.name,code:selected.code,meanMph:selected.meanMph,observedN:selected.observedN,
        observedUsagePct:selected.observedUsagePct,source:'V33_OBSERVED_UNVERIFIED',isSimulatedInstantVelocity:false};
    }
  }
  // B2.5: EDGE .47 y HBP fuera .0067, exploratorios para reproducir tasas agregadas V5.
  const zoneProbability=clamp(({ZONE:.82,EDGE:.47,CHASE:.22}[target])+(pitcher.control-50)*.003,.08,.95);
  const inZone=location<zoneProbability;
  const strategyShift=({NORMAL:0,PATIENT:-.11,AGGRESSIVE:.11})[approach];
  const swingProbability=clamp((inZone?.63:.25)-(batter.disciplina-50)*.0025+strategyShift+(count.strikes===2?.09:0)-(count.balls===3?.04:0),.05,.94);
  const whiffProbability=clamp(.22+(pitcher.ponches-batter.evitar_ponches)*.003+(50-batter.contacto)*.002+(!inZone?.07:0),.045,.65);
  const foulProbability=clamp(.43+(batter.contacto-50)*.002+(count.strikes===2?.025:0),.25,.65);
  let outcome;
  if(!inZone&&hbpRoll<.0067)outcome='HBP';
  else if(swingRoll>=swingProbability)outcome=inZone?'CALLED_STRIKE':'BALL';
  else if(whiffRoll<whiffProbability)outcome='SWINGING_STRIKE';
  else outcome=foulRoll<foulProbability?'FOUL':'FAIR_CONTACT';
  return {rngState:seed,outcome,pitch:{source:SCOUTING_PITCH_MODEL_VERSION,pitchType:'UNSPECIFIED',velocityMph:null,verifiedRepertoire:false,observedReference,
    target,actualZone:inZone?'IN_ZONE':'OUT_ZONE',approach,
    zoneProbability:+zoneProbability.toFixed(4),swingProbability:+swingProbability.toFixed(4),
    whiffGivenSwing:+whiffProbability.toFixed(4),foulGivenContact:+foulProbability.toFixed(4),
    inputs:{pitcherControl:pitcher.control,pitcherPonches:pitcher.ponches,batterContacto:batter.contacto,batterDisciplina:batter.disciplina,batterEvitarPonches:batter.evitar_ponches},
    rolls:rolls.map(x=>+x.toFixed(8))}};
}
