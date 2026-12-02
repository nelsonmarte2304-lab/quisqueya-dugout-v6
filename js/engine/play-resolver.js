/**
 * B2.3: resolución de jugadas PREDEFINIDAS de laboratorio.
 * Solo devuelve un plan inmutable; NO registra anotación oficial ni estadísticas.
 * Las posiciones/avances son convenciones didácticas explícitas, no un motor físico.
 */
export const ADVANCED_PLAY_OUTCOMES = Object.freeze([
  'GROUND_OUT','FLY_OUT','LINE_OUT','INFIELD_FLY','LINE_DOUBLE_PLAY','DOUBLE_PLAY','TRIPLE_PLAY',
  'FIELDERS_CHOICE','FIELDING_ERROR','SAC_FLY','SAC_BUNT'
]);
const bases = () => ({first:null,second:null,third:null});
const requirePlay = (ok,message) => {if(!ok)throw Error(message);};
/** Devuelve {after, scored, retired, notation, hit, error}. */
export function planAdvancedPlay({outcome,occupied,outs,batter,pitcherUid,retouchAppeal=null,cutAtHome=false}={}) {
  requirePlay(ADVANCED_PLAY_OUTCOMES.includes(outcome),'Jugada avanzada desconocida.');
  requirePlay(Number.isInteger(outs)&&outs>=0&&outs<=2,'Outs inválidos.');
  requirePlay(occupied&&['first','second','third'].every(k=>Object.hasOwn(occupied,k)),'Bases inválidas.');
  requirePlay(typeof batter==='string'&&!!batter&&typeof pitcherUid==='string'&&!!pitcherUid,'Participantes inválidos.');
  const {first,second,third}=occupied;
  const after=structuredClone(occupied),scored=[],retired=[];
  const out=(uid,at,description)=>retired.push({runnerUid:uid,base:at,description});
  const batterRunner={playerUid:batter,responsiblePitcherUid:pitcherUid,automatic:false};
  let notation=null,error=false,appeal=null;
  if(retouchAppeal!==null){
    requirePlay(outcome==='LINE_DOUBLE_PLAY'&&outs===1&&first&&!second&&third&&
      ['NO_APPEAL','SUSTAINED'].includes(retouchAppeal),'Supuesto de apelación inválido.');
  }
  if(['GROUND_OUT','FLY_OUT','LINE_OUT'].includes(outcome)){
    if(outcome==='GROUND_OUT'&&cutAtHome&&first&&second&&third&&outs<2){
      after.third=second;after.second=first;after.first=batterRunner;
      out(third.playerUid,'home','FORCE_OUT_HOME');
      notation='6-2';
    }else{
      if(outcome==='GROUND_OUT'&&first){
        if(second){
          if(third){
            if(outs<2)scored.push(third);
            after.third=null;
          }
          after.third=second;after.second=null;
        }
        after.second=first;after.first=null;
      }
      out(batter,outcome==='GROUND_OUT'?'first':'air',outcome);
      notation={GROUND_OUT:'6-3',FLY_OUT:'F8',LINE_OUT:'L6'}[outcome];
    }
  }else if(outcome==='INFIELD_FLY'){
    requirePlay(!!first&&!!second&&outs<=1,'Infield fly: primera y segunda ocupadas, menos de dos outs.');
    out(batter,'air','INFIELD_FLY');notation='IF6';
  }else if(outcome==='LINE_DOUBLE_PLAY'){
    requirePlay(!!first&&outs<=1,'Doble play de línea: corredor en primera y menos de dos outs.');
    out(batter,'air','LINE_CAUGHT');
    const sustained=retouchAppeal==='SUSTAINED';
    if(sustained)out(third.playerUid,'third','APPEAL_LEFT_EARLY');
    else{
      after.first=null;
      out(first.playerUid,'first','RUNNER_DOUBLED_OFF');
    }
    notation=sustained?'L6-5 (apelación)':'L6-3';
    if(retouchAppeal){
      after.third=null;
      if(!sustained)scored.push(third);
      appeal={apparentThirdOutUid:first.playerUid,runnerFromThirdUid:third.playerUid,
        creditedThirdOutUid:sustained?third.playerUid:first.playerUid,sustained,runCounted:!sustained};
    }
  }else if(outcome==='DOUBLE_PLAY'){
    requirePlay(!!first&&outs<=1,'Doble play 6-4-3: requiere corredor en primera y menos de dos outs.');
    after.first=null;
    out(first.playerUid,'second','FORCE_OUT');out(batter,'first','BATTER_OUT');
    notation='6-4-3';
    // Otros corredores permanecen en sus bases: no se generan avances no observados.
  }else if(outcome==='TRIPLE_PLAY'){
    requirePlay(!!first&&!!second&&outs===0,'Triple play 5-4-3: requiere corredores en primera y segunda con cero outs.');
    after.first=null;after.second=null;
    out(second.playerUid,'third','FORCE_OUT');out(first.playerUid,'second','FORCE_OUT');out(batter,'first','BATTER_OUT');
    notation='5-4-3';
  }else if(outcome==='FIELDERS_CHOICE'){
    requirePlay(!!first,'Jugada de selección 6-4: requiere corredor en primera.');
    if(cutAtHome&&third&&outs<2){
      after.third=second??null;
      after.second=first;
      after.first=batterRunner;
      out(third.playerUid,'home','PLAY_AT_PLATE');notation='FC 6-2';
    }else{
      if(second){
        if(third){
          if(outs<2)scored.push(third);
          after.third=null;
        }
        after.third=second;after.second=null;
      }
      after.first=batterRunner;
      out(first.playerUid,'second','FORCE_OUT');notation='FC 6-4';
    }
  }else if(outcome==='FIELDING_ERROR'){
    // El bateador llega por error; solo avanzan los corredores forzados.
    if(first){
      if(second){
        if(third){scored.push(third);after.third=null;}
        after.third=second;after.second=null;
      }
      after.second=first;after.first=null;
    }
    after.first={...batterRunner,reachedOnError:true};
    error=true;notation='E6';
  }else if(outcome==='SAC_FLY'){
    requirePlay(!!third&&outs<=1,'Elevado de sacrificio: corredor en tercera y menos de dos outs.');
    after.third=null;scored.push(third);
    out(batter,'air','SAC_FLY');notation='SF8';
  }else if(outcome==='SAC_BUNT'){
    requirePlay(outs<=1&&!!(first||second||third),'Toque de sacrificio: requiere corredores y menos de dos outs.');
    // Avance de una base de todos los corredores (resultado guionizado, no garantizado en béisbol).
    if(third){scored.push(third);after.third=null;}
    after.third=second??null;
    after.second=first??null;
    after.first=null;
    out(batter,'first','SAC_BUNT');notation='SH1-3';
  }
  return {after,scored,retired,notation,error,hit:false,...(appeal?{appeal}:{})};
}
