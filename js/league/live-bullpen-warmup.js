export const MAX_BULLPEN_WARMUP_SLOTS=2;
export const WARMUP_THRESHOLDS=Object.freeze({COLD_MAX:39,HOT_MIN:75,HOT_MAX:100});

export function classifyWarmupTemperature(temperature=0){
  const temp=Math.max(0,Math.round(Number(temperature)||0));
  if(temp<=WARMUP_THRESHOLDS.COLD_MAX){
    return {status:'COLD',label:'Frío',tone:'cold',temperature:temp};
  }
  if(temp<WARMUP_THRESHOLDS.HOT_MIN){
    return {status:'WARMING',label:'Calentando...',tone:'warm',temperature:temp};
  }
  if(temp<=WARMUP_THRESHOLDS.HOT_MAX){
    return {status:'HOT',label:'¡Listo / Caliente!',tone:'hot',temperature:temp};
  }
  return {status:'OVERHEATED',label:'Fatigado por exceso',tone:'overheated',temperature:temp};
}

export function warmupPitchModifier(status){
  if(status==='COLD'){
    return {status:'COLD',zoneShift:-0.09,whiffShift:-0.055,velocityShiftMph:-2.2,battersDuration:3};
  }
  if(status==='WARMING'){
    return {status:'WARMING',zoneShift:-0.02,whiffShift:-0.01,velocityShiftMph:-0.5,battersDuration:2};
  }
  if(status==='HOT'){
    return {status:'HOT',zoneShift:0.055,whiffShift:0.04,velocityShiftMph:1.4,battersDuration:3};
  }
  if(status==='OVERHEATED'){
    return {status:'OVERHEATED',zoneShift:-0.05,whiffShift:-0.035,velocityShiftMph:-1.8,battersDuration:6};
  }
  return null;
}

export function createBullpenWarmupController(staff=[],starterUid='',options={}){
  const warmupSpeedMultiplier=Number.isFinite(options?.warmupSpeedMultiplier)&&options.warmupSpeedMultiplier>0
    ?options.warmupSpeedMultiplier
    :1;
  const pitchWarmupStep=warmupSpeedMultiplier===1?2.4:Math.round(2.4*warmupSpeedMultiplier*10)/10;
  const halfWarmupStep=warmupSpeedMultiplier===1?12:Math.round(12*warmupSpeedMultiplier*10)/10;
  const stateByUid=new Map();
  for(const entry of staff){
    if(!entry?.playerUid||entry.playerUid===starterUid)continue;
    stateByUid.set(entry.playerUid,{
      playerUid:entry.playerUid,
      name:entry.name??entry.playerUid,
      temperature:0,
      warming:false,
      slot:null,
      pitchesWarming:0,
      halfInningsWarming:0,
      staminaPenalty:0
    });
  }

  const activeWarmers=()=>[...stateByUid.values()].filter(e=>e.warming&&e.slot!==null);

  const serializeEntry=entry=>{
    const cls=classifyWarmupTemperature(entry.temperature);
    const pct=Math.min(100,Math.max(0,entry.temperature));
    return {
      playerUid:entry.playerUid,
      name:entry.name,
      temperature:entry.temperature,
      pct,
      warming:entry.warming,
      slot:entry.slot,
      status:cls.status,
      label:cls.label,
      tone:cls.tone,
      pitchesWarming:entry.pitchesWarming,
      halfInningsWarming:entry.halfInningsWarming,
      staminaPenalty:entry.staminaPenalty,
      overheated:cls.status==='OVERHEATED'
    };
  };

  return {
    startWarmup(playerUid,usedSet=new Set(),activePitcherUid=''){
      if(!playerUid||playerUid===activePitcherUid||usedSet.has(playerUid)){
        throw Error('Ese lanzador ya participó o está activo en el montículo.');
      }
      const entry=stateByUid.get(playerUid);
      if(!entry){
        throw Error('Solo puedes calentar relevistas disponibles del Roster Diario.');
      }
      if(entry.warming&&entry.slot!==null)return serializeEntry(entry);
      const occupied=new Set(activeWarmers().map(e=>e.slot));
      if(occupied.size>=MAX_BULLPEN_WARMUP_SLOTS){
        throw Error('Máximo 2 lanzadores calentando simultáneamente en el bullpen. Sienta a uno primero.');
      }
      const freeSlot=occupied.has(1)?2:1;
      entry.warming=true;
      entry.slot=freeSlot;
      entry.temperature=Math.max(entry.temperature,15);
      return serializeEntry(entry);
    },

    sitDown(playerUid){
      const entry=stateByUid.get(playerUid);
      if(!entry)return null;
      entry.warming=false;
      entry.slot=null;
      return serializeEntry(entry);
    },

    onEvents(newEvents=[]){
      if(!Array.isArray(newEvents)||!newEvents.length)return;
      for(const ev of newEvents){
        if(ev?.type==='PITCH_RESOLVED'){
          for(const entry of stateByUid.values()){
            if(entry.warming){
              entry.pitchesWarming++;
              const step=entry.temperature>=WARMUP_THRESHOLDS.HOT_MIN?pitchWarmupStep*0.5:pitchWarmupStep;
              entry.temperature=Math.min(140,Math.round((entry.temperature+step)*10)/10);
              if(entry.temperature>WARMUP_THRESHOLDS.HOT_MAX||entry.halfInningsWarming>1.5){
                entry.staminaPenalty=Math.min(60,entry.staminaPenalty+2);
              }
            }else if(entry.temperature>0){
              entry.temperature=Math.max(0,Math.round((entry.temperature-2.5)*10)/10);
            }
          }
        }else if(ev?.type==='HALF_FINISHED'){
          for(const entry of stateByUid.values()){
            if(entry.warming){
              entry.halfInningsWarming=Math.round((entry.halfInningsWarming+0.5)*10)/10;
              const step=entry.temperature>=WARMUP_THRESHOLDS.HOT_MIN?halfWarmupStep*0.5:halfWarmupStep;
              entry.temperature=Math.min(140,Math.round((entry.temperature+step)*10)/10);
              if(entry.temperature>WARMUP_THRESHOLDS.HOT_MAX||entry.halfInningsWarming>1.5){
                entry.staminaPenalty=Math.min(60,entry.staminaPenalty+10);
              }
            }
          }
        }
      }
    },

    onPitcherEntered(playerUid){
      const entry=stateByUid.get(playerUid);
      const temp=entry?.temperature??0;
      const staminaPenalty=entry?.staminaPenalty??0;
      const cls=classifyWarmupTemperature(temp);
      const modifier=warmupPitchModifier(cls.status);
      if(entry){
        entry.warming=false;
        entry.slot=null;
        stateByUid.delete(playerUid);
      }
      return {
        playerUid,
        temperature:temp,
        status:cls.status,
        label:cls.label,
        tone:cls.tone,
        staminaPenalty,
        modifier:modifier?{...modifier,pitcherUid:playerUid,battersRemaining:modifier.battersDuration}:null
      };
    },

    snapshot(availableRelievers=[]){
      const byUid={};
      const slots=[null,null];
      for(const entry of stateByUid.values()){
        const serialized=serializeEntry(entry);
        byUid[entry.playerUid]=serialized;
        if(entry.warming&&entry.slot===1)slots[0]=serialized;
        if(entry.warming&&entry.slot===2)slots[1]=serialized;
      }
      for(const rel of availableRelievers){
        if(rel?.playerUid&&!byUid[rel.playerUid]){
          byUid[rel.playerUid]=serializeEntry({
            playerUid:rel.playerUid,name:rel.name??rel.playerUid,
            temperature:0,warming:false,slot:null,pitchesWarming:0,halfInningsWarming:0,staminaPenalty:0
          });
        }
      }
      return {
        maxSlots:MAX_BULLPEN_WARMUP_SLOTS,
        slots,
        byUid,
        activeEntries:slots.filter(Boolean)
      };
    }
  };
}
