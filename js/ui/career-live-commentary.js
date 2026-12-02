import {CAREER_BUNT_CALLS} from '../engine/career-game-tactics.js';
import {describeBattedPlay} from './career-live-play.js';
import {narrateBattedPlay,narrateSpecialRunnerEvent} from './play-by-play-narrations.js';

export const pitchNames={AUTO:'Selección automática',FOUR_SEAM:'Recta de cuatro costuras',FF:'Recta de cuatro costuras',
  SI:'Sinker',FC:'Cutter',SLIDER:'Slider',SL:'Slider',CHANGEUP:'Cambio',CH:'Cambio',CU:'Curva',KC:'Curva de nudillos',
  FS:'Splitter',ST:'Sweeper',SV:'Slurve',KN:'Nudillos',FA:'Recta',EP:'Eephus',FO:'Forkball',SC:'Screwball'};

const pitchCalls={
  BALL:['Se le fue de la zona. Bola.','Por fuera. El bateador la deja pasar.'],
  CALLED_STRIKE:['¡Strike cantado! La dejó pasar.','Por la zona. Esa se la canta el árbitro.'],
  SWINGING_STRIKE:['¡Le tiró y no encontró nada!','Abanicó. La pelota se fue al guante.'],
  FOUL:['¡De foul! La mandó a las gradas.','La sacó de línea. Sigue el turno.']
};
const contactCalls={
  SINGLE:['¡Hit! La pelota encuentra terreno de nadie.','¡La puso donde no había nadie! Sencillo.','¡Picó de hit! Se embasa con un sencillo.'],
  DOUBLE:['¡Al hueco! Llega a segunda.','¡Buen palo! Batazo de dos bases.','¡Eso va para dos! El bateador dobla por primera.'],
  TRIPLE:['¡Hasta la pared! Va rumbo a tercera.','¡Dobla por segunda y se mete en tercera!','¡Tres bases! La defensa trae la pelota tarde.'],
  HOME_RUN:['¡Se fue! ¡Palo de vuelta entera!','¡Esa pelota no vuelve! Tremendo jonrón.','¡Adiós, pelota! Se voló la cerca.'],
  GROUND_OUT:['Rodadito al cuadro. Sacan el out.','La puso por el suelo. Out en primera.'],
  FLY_OUT:['La levantó y se quedó en el guante.','Elevado. El defensor la espera y la coge.','¡Se metió debajo de la bola y la guardó!'],
  LINE_OUT:['¡Una línea! Se la quedó el defensor.','Le dio duro, pero directo al guante.'],
  DOUBLE_PLAY:['¡Doble matanza! Se apagó el rally.','¡Dos por uno! El cuadro completó el doble play.'],
  TRIPLE_PLAY:['¡Triple play! Se fue la entrada de una vez.'],
  LINE_DOUBLE_PLAY:['¡Línea al guante y doblaron al corredor!'],
  FIELDERS_CHOICE:['El cuadro prefirió sacar al corredor adelantado.'],
  FIELDING_ERROR:['¡Se le escapó! Hay error en la jugada.'],
  SAC_FLY:['Elevado de sacrificio. El corredor hace el pisa y corre.'],
  SAC_BUNT:['¡Bien puesto el toque! Avanzan los corredores.','La tocó suave. Se sacrifica el bateador.'],
  INFIELD_FLY:['Elevadito al cuadro. El árbitro canta infield fly.'],
  OUT:['Sacaron el out.']
};
const variant=(list,event)=>list?.[event.sequence%list.length];
const runnersList=new Intl.ListFormat('es-DO',{type:'conjunction'});

export function describeLiveContact(play,name,score,context={}){
  return narrateBattedPlay(play,name,score,context);
}

export function liveCommentaryFeed(events,name,context={}){
  const messages=[];
  const narratedRuns=new Set();
  const score={away:0,home:0};
  const start=Math.max(0,events.length-110);
  for(let i=0;i<events.length;i++){
    const event=events[i];
    if(event.type==='RUN_SCORED')score[event.half==='TOP'?'away':'home']++;
    if(i<start)continue;
    if(event.type==='BALL_IN_PLAY'){
      const play=describeBattedPlay(events,i);
      messages.push(describeLiveContact(play,name,score,context));
      for(const run of play.runs)narratedRuns.add(run.sequence);
    }else if(!narratedRuns.has(event.sequence)){
      const message=liveCommentary(event,name,context);
      if(message)messages.push(message);
    }
  }
  return messages;
}

export function liveCommentary(event,name,context={}){
  if(event.type==='PITCH_RESOLVED'){
    const bunt=CAREER_BUNT_CALLS.includes(event.careerCall);
    if(event.outcome==='FAIR_CONTACT'){
      if(bunt)return event.careerCall==='SAFETY_SQUEEZE'?'¡La puso por el piso! El corredor de tercera lee la jugada.':'¡Tocó la bola!';
      return event.careerCall==='HIT_AND_RUN'?'¡Arrancó el corredor y el bateador puso la bola en juego!':'';
    }
    if(event.outcome==='HBP')return '';
    const pitch=event.pitch;
    const description=pitch?` · ${pitchNames[pitch.pitchType]??pitch.pitchType}${pitch.velocityMph?` · ${pitch.velocityMph} mph`:''}`:'';
    const call=event.careerCall==='TAKE'?'Tomó el pitcheo. ':event.careerCall==='HIT_AND_RUN'?'¡Salió el corredor! ':
      bunt?'Mostró el toque. ':event.careerDefense==='PITCH_AROUND'?'Le trabaja con cuidado. ':'';
    return call+(variant(pitchCalls[event.outcome],event)??'Lanzamiento.')+description;
  }
  if(event.type==='BALL_IN_PLAY')return `${name(event.batterUid)} · ${variant(contactCalls[event.outcome],event)??'Pelota en juego.'}`;
  if(event.type==='PLATE_APPEARANCE_ENDED'){
    if(event.result.startsWith('STRIKEOUT'))return `¡Ponchao! Se va ${name(event.batterUid)}.`;
    if(event.result==='WALK')return `${name(event.batterUid)} negocia el boleto. A primera.`;
    if(event.result==='HBP')return `¡Le dio! ${name(event.batterUid)} se embasa por pelotazo.`;
  }
  if(event.type==='CAREER_RUNNER_ADVANCE'){
    return narrateSpecialRunnerEvent(event,name,context)??'';
  }
  if(event.type==='RUNNER_EVENT'){
    const special=narrateSpecialRunnerEvent(event,name,context);
    if(special)return special;
    const base=event.to==='second'?'segunda':'tercera';
    if(event.outcome.startsWith('CAUGHT_STEALING'))return `¡Lo enfriaron en ${base}! Retiran a ${name(event.runnerUid)}.`;
    if(event.outcome.startsWith('STEAL'))return `¡Quieto en ${base}! ${name(event.runnerUid)} se la robó.`;
  }
  if(event.type==='RUN_SCORED')return `¡Una más pa’ la pizarra! Anota ${name(event.runnerUid)}.`;
  if(event.type==='PITCHER_CHANGED')return `Se acabó el trabajo en la lomita. Entra ${name(event.newPitcherUid)}.`;
  if(event.type==='CAREER_MOUND_VISIT')return `El coach de pitcheo va a la lomita a hablar con ${name(event.pitcherUid)}.`;
  if(event.type==='CAREER_INTENTIONAL_WALK')return `Le dan la base intencional a ${name(event.batterUid)}. Van contra el que sigue.`;
  if(event.type==='CAREER_PLAYER_SUBSTITUTED')return `${event.toName} entra por ${name(event.fromUid)} · ${event.position}`;
  if(event.type==='CAREER_DEFENSIVE_SWAPPED')return `Cambio defensivo: ${event.playerAName} pasa a ${event.toRoleA} y ${event.playerBName} pasa a ${event.toRoleB}.`;
  if(event.type==='ABS_CHALLENGE_RESOLVED'){
    const verdict=event.overturned
      ?`¡DECISIÓN REVERTIDA! Pasa de ${event.calledOutcome==='CALLED_STRIKE'?'Strike cantado':'Bola'} a ${event.finalOutcome==='CALLED_STRIKE'?'Strike cantado':'Bola'}`
      :`DECISIÓN CONFIRMADA (${event.finalOutcome==='CALLED_STRIKE'?'Strike cantado':'Bola'})`;
    return `Reto ABS: ${event.challengerName} se toca el casco vs. ${event.umpireName}. ${verdict} (${event.marginLabel}). Retos restantes: ${event.remainingAfter}.`;
  }
  if(event.type==='AUTOMATIC_RUNNER_PLACED')return `Arrancan los extras con ${name(event.runnerUid)} en segunda.`;
  if(event.type==='RAIN_DELAY')return `Retraso breve por lluvia (${event.minutes??35} min). Al reanudar, los lanzadores activos quedan enfriados.`;
  if(event.type==='GAME_SUSPENDED_RAIN')return `Juego suspendido por lluvia en la ${event.half==='TOP'?'alta':'baja'} del ${event.inning}º. Se reanudará desde este punto hasta completar 9 innings.`;
  if(event.type==='GAME_RESUMED_RAIN')return `Se reanuda el partido suspendido por lluvia${event.resumedDate?` (${event.resumedDate})`:''}.`;
  if(event.type==='MATCH_FINISHED')return event.reason==='WALK_OFF'?'¡Se acabó! Dejaron al rival en el terreno.':event.reason==='RAIN_OFFICIAL_GAME'?'¡Juego Legal Oficial por lluvia! Se cierra con marcador definitivo.':'¡Se acabó la pelota por hoy!';
  return '';
}

export function liveSituation(match,{ownAtBat,pitch,pitchCount,condition,decisions,name}){
  if(match.status!=='IN_PROGRESS')return null;
  const close=Math.abs(match.score.home-match.score.away)<=2;
  const scoring=!!(match.bases.second||match.bases.third);
  if(ownAtBat){
    if(close&&scoring&&match.inning>=7)return {
      title:'Una carrera pesa',detail:'Hay corredor en posición anotadora y el juego está cerrado.'
    };
    if(decisions.hitAndRun&&match.outs<2)return {
      title:'Opción de bateo y corrido',detail:'Segunda está libre. Si el bateador falla el swing, el corredor queda expuesto al tiro.'
    };
    return null;
  }
  const inningEvents=match.events.filter(event=>event.inning===match.inning&&event.half===match.half);
  const hits=inningEvents.filter(event=>event.type==='BALL_IN_PLAY'&&event.pitcherUid===pitch
    &&['SINGLE','DOUBLE','TRIPLE','HOME_RUN'].includes(event.outcome)).length;
  const runs=inningEvents.filter(event=>event.type==='RUN_SCORED'&&event.responsiblePitcherUid===pitch).length;
  const side=match.half==='TOP'?'home':'away';
  const tired=condition?condition.remainingPercent<=20:pitchCount>=(match.teams[side].pitcherUid===pitch?85:30);
  const choice=decisions.relievers.length?'Puedes ir al bullpen.':decisions.visit?'Puedes mandar al coach a la lomita.'
    :'Revisa las opciones al terminar el turno.';
  if(runs>=2||hits>=3||(hits>=2&&scoring))return {
    title:`Le están dando duro a ${name(pitch)}`,
    detail:`${hits} ${hits===1?'hit':'hits'} y ${runs} ${runs===1?'carrera':'carreras'} en esta entrada. ${choice}`,urgent:true
  };
  if(tired)return {title:`${name(pitch)} lleva ${pitchCount} lanzamientos`,detail:`La salida se está alargando. ${choice}`};
  if(close&&scoring&&match.inning>=7)return {
    title:'La entrada se puso caliente',
    detail:`Hay un corredor en posición anotadora y la diferencia es de dos carreras o menos. ${choice}`,urgent:true
  };
  return null;
}
