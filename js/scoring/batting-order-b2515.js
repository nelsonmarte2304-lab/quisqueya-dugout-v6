/**
 * Quisqueya Dugout V6 · B2.5.15 · Orden histórico para el box score.
 * Solo presentación: proyecta nueve titulares + todas las sustituciones de
 * eventos sin alterar eventos, estadísticas, turnos, roster ni guardado.
 */
const SIDES=['home','away'];
const EVENTS=new Set(['PLAYER_SUBSTITUTED_B2513','BATTER_SUBSTITUTED','DH_FIELD_TRANSITION_B2517','PITCHER_BATTING_ORDER_B2517']);
const emptyLine=uid=>({playerUid:uid,name:String(uid),PA:0,AB:0,R:0,H:0,RBI:0,BB:0,SO:0,AVG:null,OPS:null,SB:0,CS:0});

function positionsForBoxScore(state,side,team){
  const positions=new Map([[team.pitcherUid,'P']]);
  const recordOutgoing=(uid,role)=>{
    if(role&&!positions.has(uid))positions.set(uid,role);
  };
  for(const event of state.events){
    if(event.teamUid?event.teamUid!==team.teamUid:event.side!==side)continue;
    switch(event.type){
      case 'PLAYER_SUBSTITUTED_B2513':
        recordOutgoing(event.fromUid,event.chain==='DOUBLE_SWITCH_B2518'?'P':event.role);
        positions.set(event.toUid,event.chainPending?event.kind:event.role);
        break;
      case 'BATTER_SUBSTITUTED':
        positions.set(event.toUid,'PH');
        break;
      case 'DEFENSIVE_POSITIONS_SWAPPED_B2513':
        positions.set(event.playerA,event.roleB);
        positions.set(event.playerB,event.roleA);
        break;
      case 'DEFENSIVE_CHAIN_RETAINED_EMERGENCY_B2517':
        positions.set(event.playerUid,event.role);
        break;
      case 'DH_FIELD_TRANSITION_B2517':
        recordOutgoing(event.fromUid,event.role);
        positions.set(event.dhUid,event.role);
        positions.set(event.toUid,'P');
        break;
      case 'PITCHER_BATTING_ORDER_B2517':
        positions.set(event.toUid,'P');
        break;
      case 'DOUBLE_SWITCH_COMPLETED_B2518':
        recordOutgoing(event.oldFielderUid,event.fieldRole);
        break;
    }
  }
  return positions;
}

export function battingOrderHistoryB2515(state,box,side){
  if(!SIDES.includes(side))throw Error('Equipo de box score desconocido.');
  const team=state.teams[side];
  const positions=positionsForBoxScore(state,side,team);
  const currentRoles=state.scouting?.defensiveAlignments?.[side]?.playerRoles;
  const lineups=team.initialLineup.map((p,index)=>({
    slot:index+1,
    participants:[{playerUid:p.playerUid,name:p.name,isStarter:true,entryKind:'STARTER',enteredSequence:null,exitedSequence:null}]
  }));
  for(const e of state.events){
    if(!EVENTS.has(e.type)||e.teamUid!==team.teamUid)continue;
    const slot=e.slot;
    if(!Number.isInteger(slot)||slot<1||slot>9)continue; // guardados anteriores incompletos
    const lineup=lineups[slot-1],participants=lineup.participants;
    const previous=participants.at(-1);
    if(previous.playerUid!==e.fromUid)continue;
    previous.exitedSequence=e.sequence;
    const now=team.lineup[slot-1];
    const name=e.toName||((now?.playerUid===e.toUid)?now.name:null)||box.batting[side][e.toUid]?.name||String(e.toUid);
    participants.push({playerUid:e.toUid,name,isStarter:false,
      entryKind:e.kind||'PH',enteredSequence:e.sequence,exitedSequence:null});
  }
  // Los guardados antiguos pueden carecer del historial completo de cambios.
  // No hacer desaparecer al jugador que permanece en el orden actual.
  for(const lineup of lineups){
    const current=team.lineup[lineup.slot-1],last=lineup.participants.at(-1);
    if(current?.playerUid!==last?.playerUid){
      last.exitedSequence??=null;
      lineup.participants.push({playerUid:current.playerUid,name:current.name,
        isStarter:false,entryKind:'LEGACY',enteredSequence:null,exitedSequence:null,legacyNoEvent:true});
    }
    for(const [i,p] of lineup.participants.entries()){
      p.isCurrent=i===lineup.participants.length-1;
      const recordedRole=positions.get(p.playerUid);
      // Una cobertura pendiente aún no convierte al emergente en defensor.
      p.position=p.isCurrent&&recordedRole!=='PH'&&recordedRole!=='PR'
        ? currentRoles?.[p.playerUid]??recordedRole??null
        : recordedRole??null;
      p.stats=box.batting[side][p.playerUid]||emptyLine(p.playerUid);
    }
  }
  return lineups;
}
