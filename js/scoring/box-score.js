/**
 * Quisqueya Dugout V6 · B2.4 · Anotador estadístico de laboratorio (v1).
 * Proyección DETERMINISTA desde el log de eventos. Nunca modifica el partido.
 * En jugadas imposibles de anotar formalmente con la evidencia B2.3, devuelve
 * nulos/avisos: no inventa carreras limpias ni decisiones del anotador.
 */
import {assertValidMatch,CAREER_PITCHING_DECISIONS,CAREER_PITCHING_DECISIONS_B93,pitcherPitchCounts} from '../engine/match-engine.js';

export const SCORING_VERSION = 'B24_LAB_SCORING_V1';
const sides=['home','away'];
const key=(s,e)=>e.half==='TOP'?'away':'home';
const fld=(s,e)=>e.half==='TOP'?'home':'away';
const batterLine=(id,name)=>({playerUid:id,name,PA:0,AB:0,R:0,H:0,singles:0,doubles:0,triples:0,HR:0,RBI:0,BB:0,IBB:0,HBP:0,SO:0,SF:0,SH:0,GIDP:0,SB:0,CS:0,PB:0,TB:0});
const pitcherLine=(id)=>({playerUid:id,outs:0,H:0,R:0,ER:0,unresolvedER:0,BB:0,IBB:0,SO:0,HBP:0,HR:0,NP:0,WP:0,W:0,L:0,SV:0,HLD:null,ERA:null,WHIP:null,IP:'0.0'});
const PA_CLASS={
  SINGLE:{AB:1},DOUBLE:{AB:1},TRIPLE:{AB:1},HOME_RUN:{AB:1},
  OUT:{AB:1},BATTED_OUT:{AB:1},GROUND_OUT:{AB:1},FLY_OUT:{AB:1},LINE_OUT:{AB:1},INFIELD_FLY:{AB:1},
  LINE_DOUBLE_PLAY:{AB:1},DOUBLE_PLAY:{AB:1,GIDP:1},TRIPLE_PLAY:{AB:1},
  FIELDERS_CHOICE:{AB:1},FIELDING_ERROR:{AB:1},SAC_FLY:{SF:1},SAC_BUNT:{SH:1},
  WALK:{BB:1},HBP:{HBP:1},STRIKEOUT_CALLED:{AB:1,SO:1},STRIKEOUT_SWINGING:{AB:1,SO:1}
};
const HIT_CLASS={SINGLE:['singles',1],DOUBLE:['doubles',2],TRIPLE:['triples',3],HOME_RUN:['HR',4]};
const readPA=e=>e.result==='BATTED_OUT'?'OUT':e.result;
const fmtIP=outs=>`${Math.floor(outs/3)}.${outs%3}`;
const average=(n,d,scale=3)=>d?Number((n/d).toFixed(scale)):null;
const calcBatter=b=>({
  ...b,AVG:average(b.H,b.AB),OBP:average(b.H+b.BB+b.HBP,b.AB+b.BB+b.HBP+b.SF),
  SLG:average(b.TB,b.AB),OPS:b.AB&&b.AB+b.BB+b.HBP+b.SF?Number(((b.H+b.BB+b.HBP)/(b.AB+b.BB+b.HBP+b.SF)+b.TB/b.AB).toFixed(3)):null
});
function currentPitcher(active,side){return active[side];}

/** Calcula los pitchers responsables de la ventaja decisiva; no asigna W arbitraria. */
function decidePitchers(state,events,byPitcher,issues){
  const decision={winnerPitcherUid:null,loserPitcherUid:null,savePitcherUid:null,
    winStatus:'PENDING',lossStatus:'PENDING',saveStatus:'PENDING'};
  if(state.status!=='FINISHED')return decision;
  const w=state.winner,l=w==='home'?'away':'home';
  const active={home:state.teams.home.pitcherUid,away:state.teams.away.pitcherUid};
  const scoreboard={home:0,away:0};
  let lastLead=null;
  const entry=[];
  const extendedSaves=state.careerPitchingDecisions===CAREER_PITCHING_DECISIONS_B93;
  const updatedScoring=extendedSaves||state.careerPitchingDecisions===CAREER_PITCHING_DECISIONS;
  const saveSituations=new Set();
  const holdCandidates=[];
  const runsDuringAppearance=new Map();
  const scoreTrail=[];
  for(const e of events){
    if(e.type==='PITCHER_CHANGED'){
      const side=e.teamUid===state.teams.home.teamUid?'home':e.teamUid===state.teams.away.teamUid?'away':null;
      if(side){
        const outgoing=active[side];
        const lead=scoreboard[side]-scoreboard[side==='home'?'away':'home'];
        if(saveSituations.delete(outgoing)&&lead>0&&byPitcher[outgoing]?.outs>0){
          holdCandidates.push({side,uid:outgoing});
        }
        active[side]=e.newPitcherUid;
        entry.push({side,uid:e.newPitcherUid,lead,sequence:e.sequence,runners:e.runnersOnEntry});
        if(extendedSaves&&lead>0&&(lead<=3||lead<=e.runnersOnEntry+2)){
          saveSituations.add(e.newPitcherUid);
        }
      }
    }
    if(e.type==='RUN_SCORED'){
      const priorMargin=scoreboard[w]-scoreboard[l];
      const scoringSide=key(state,e);
      scoreboard[scoringSide]++;
      if(extendedSaves&&scoreboard.home===scoreboard.away){
        // El BS corresponde al relevista en el montículo, aunque la carrera se cargue al saliente.
        const uid=active[fld(state,e)];
        if(saveSituations.delete(uid)&&byPitcher[uid])byPitcher[uid].BS=1;
      }
      if(updatedScoring&&scoringSide===l){
        const uid=active[w];
        runsDuringAppearance.set(uid,(runsDuringAppearance.get(uid)??0)+1);
      }
      const margin=scoreboard[w]-scoreboard[l];
      scoreTrail.push({sequence:e.sequence,margin});
      if(priorMargin<=0&&margin>0){
        lastLead={sequence:e.sequence,winningPitcherUid:active[w],losingPitcherUid:e.responsiblePitcherUid??null};
      }
    }
  }
  if(!lastLead){issues.push('No fue posible identificar el evento de ventaja definitiva.');return decision;}
  decision.loserPitcherUid=lastLead.losingPitcherUid;
  decision.lossStatus=lastLead.losingPitcherUid?'DERIVED':'PENDING_RUNNER_RESPONSIBILITY';
  const starter=state.teams[w].pitcherUid,winningCandidate=lastLead.winningPitcherUid;
  const starterOuts=byPitcher[starter]?.outs??0;
  const requiredOuts=state.rules.regulationInnings>=6?15:Math.max(0,state.rules.regulationInnings-1)*3;
  const finalPitcher=active[w];
  if(winningCandidate===starter&&starterOuts>=requiredOuts){
    decision.winnerPitcherUid=starter;
  }else if(updatedScoring&&winningCandidate===starter){
    const relievers=entry.filter(({side,uid})=>side===w&&(byPitcher[uid]?.outs||byPitcher[uid]?.NP));
    const onlyReliever=relievers.length===1?relievers[0].uid:null;
    if(onlyReliever&&byPitcher[onlyReliever].outs>0)decision.winnerPitcherUid=onlyReliever;
  }else if(updatedScoring){
    const outs=byPitcher[winningCandidate]?.outs??0;
    // Un relevo breve con carreras y un sucesor requiere criterio del anotador.
    if(outs>0&&(outs>=3||!runsDuringAppearance.has(winningCandidate)||winningCandidate===finalPitcher)){
      decision.winnerPitcherUid=winningCandidate;
    }
  }
  if(decision.winnerPitcherUid){
    decision.winStatus='DERIVED';
  }else{
    decision.winStatus='PENDING_OFFICIAL_SCORER';
    issues.push('Victoria pendiente: el abridor no reúne los requisitos o debe intervenir el criterio del anotador sobre relevistas.');
  }
  for(const {side,uid} of holdCandidates){
    if(uid===decision.winnerPitcherUid)continue;
    // Una victoria pendiente puede terminar acreditada a uno de estos relevistas.
    byPitcher[uid].HLD=side===w&&decision.winStatus!=='DERIVED'?null:1;
  }
  const finalLine=byPitcher[finalPitcher];
  const lastEntry=entry.filter(x=>x.side===w&&x.uid===finalPitcher).at(-1);
  if(!finalLine||finalLine.outs===0){decision.saveStatus='NONE';return decision;}
  if(finalPitcher===decision.winnerPitcherUid){decision.saveStatus='NONE';return decision;}
  if(!extendedSaves&&decision.winStatus!=='DERIVED'){
    decision.saveStatus='PENDING_WIN_DECISION';
    return decision;
  }
  if(!lastEntry){decision.saveStatus='NONE';return decision;} // Terminó el abridor.
  if(scoreTrail.some(x=>x.sequence>lastEntry.sequence&&x.margin<=0)){decision.saveStatus='NONE_LEAD_LOST';return decision;}
  const leadAtEntry=lastEntry.lead;
  let qualifiedStatus;
  if(leadAtEntry>=1&&leadAtEntry<=3&&finalLine.outs>=3){
    qualifiedStatus='DERIVED_3_RUN_LEAD_AND_INNING';
  }else if(extendedSaves&&leadAtEntry>0&&leadAtEntry<=lastEntry.runners+2){
    qualifiedStatus='DERIVED_TYING_RUN';
  }else if(extendedSaves&&leadAtEntry>0&&finalLine.outs>=9){
    qualifiedStatus='DERIVED_THREE_INNINGS';
  }
  if(qualifiedStatus){
    if(decision.winStatus!=='DERIVED'){
      decision.saveStatus='PENDING_WIN_DECISION';
    }else{
      decision.savePitcherUid=finalPitcher;
      decision.saveStatus=qualifiedStatus;
    }
  }else if(extendedSaves){
    decision.saveStatus='NONE_SAVE_CONDITIONS';
  }else if(finalLine.outs>=9&&leadAtEntry>0){
    decision.saveStatus='PENDING_EFFECTIVE_THREE_INNINGS';
  }else{
    decision.saveStatus='PENDING_SAVE_CONTEXT';
  }
  return decision;
}

const FINISHED_BOX_CACHE = new WeakMap();

export function buildBoxScore(state){
  if(state?.compacted===true&&state.compactedBoxScore&&typeof state.compactedBoxScore==='object'){
    return state.compactedBoxScore;
  }
  if(state?.status==='FINISHED'&&FINISHED_BOX_CACHE.has(state)){
    const cached=FINISHED_BOX_CACHE.get(state);
    if(cached&&cached.eventCount===(state.events?.length??0))return cached;
  }
  assertValidMatch(state);
  const issues=[];
  const batting={home:Object.create(null),away:Object.create(null)};
  const pitching={home:Object.create(null),away:Object.create(null)};
  const fielding={home:{E:0,A:0,PO:0,DP:0,PB:0,players:Object.create(null)},away:{E:0,A:0,PO:0,DP:0,PB:0,players:Object.create(null)}};
  const names=Object.create(null);
  for(const side of sides){
    for(const p of [...state.teams[side].initialLineup,...state.teams[side].lineup]){names[p.playerUid]=p.name;batting[side][p.playerUid]??=batterLine(p.playerUid,p.name);}
    pitching[side][state.teams[side].pitcherUid]=pitcherLine(state.teams[side].pitcherUid);
  }
  const active={home:state.teams.home.pitcherUid,away:state.teams.away.pitcherUid};
  const person=(side,uid)=>batting[side][uid]??=batterLine(uid,names[uid]||uid);
  const pitcher=(side,uid)=>pitching[side][uid]??=pitcherLine(uid);
  const tainted=new Set();
  const autoPitchers=new Map();
  const half=e=>`${e.inning}:${e.half}`;
  let runsScored=0;
  let intentionalBatter=null;
  for(const e of state.events){
    const bat=key(state,e),def=fld(state,e);
    if(e.type==='AUTOMATIC_RUNNER_PLACED'){
      autoPitchers.set(`${half(e)}:${e.runnerUid}`,e.statisticalPitcherUid||currentPitcher(active,def));
    }else if(['CAREER_PLAYER_SUBSTITUTED','PLAYER_SUBSTITUTED_B2513','DH_FIELD_TRANSITION_B2517','PITCHER_BATTING_ORDER_B2517'].includes(e.type)){
      if(e.toUid&&e.toName){names[e.toUid]=e.toName;person(e.side,e.toUid).name=e.toName;}
      if(e.type==='CAREER_PLAYER_SUBSTITUTED'&&e.kind==='PR'&&autoPitchers.has(`${half(e)}:${e.fromUid}`))
        autoPitchers.set(`${half(e)}:${e.toUid}`,autoPitchers.get(`${half(e)}:${e.fromUid}`));
    }else if(e.type==='PITCHER_CHANGED'){
      const side=e.teamUid===state.teams.home.teamUid?'home':e.teamUid===state.teams.away.teamUid?'away':null;
      if(side){active[side]=e.newPitcherUid;pitcher(side,e.newPitcherUid);}
    }else if(e.type==='BATTER_SUBSTITUTED'){
      const side=e.teamUid===state.teams.home.teamUid?'home':'away';names[e.toUid]=state.teams[side].lineup[e.slot-1]?.playerUid===e.toUid?state.teams[side].lineup[e.slot-1].name:e.toUid;
      person(side,e.toUid).name=names[e.toUid];
    }else if(e.type==='PLAYER_SUBSTITUTED_B2513'){
      // PH, PR y refuerzo defensivo reemplazan un cupo sin borrar estadísticas previas.
      // El corredor emergente conserva la responsabilidad del pitcher en el evento.
      const side=e.teamUid===state.teams.home.teamUid?'home':'away';
      names[e.toUid]=e.toName;person(side,e.toUid).name=e.toName;
    }else if(e.type==='PITCH_RESOLVED'){
      pitcher(def,e.pitcherUid||currentPitcher(active,def));
    }else if(e.type==='BALL_IN_PLAY'){
      const uid=e.pitcherUid||currentPitcher(active,def),h=HIT_CLASS[e.outcome];
      if(h){const b=person(bat,e.batterUid),p=pitcher(def,uid);b.H++;b[h[0]]++;b.TB+=h[1];p.H++;if(e.outcome==='HOME_RUN')p.HR++;}
    }else if(e.type==='DEFENSIVE_SEQUENCE'){
      // Solo partidos B259: PO/A/E por jugador provenientes de la secuencia simulada.
      // No duplicar E del equipo: DEFENSIVE_PLAY ya lo registra.
      for(const rec of e.participants||[]){
        if(!rec.uid||!['PO','A','E','DP'].every(k=>Number.isSafeInteger(rec[k])&&rec[k]>=0))continue;
        const line=fielding[def].players[rec.uid]??={playerUid:rec.uid,
          name:names[rec.uid]||state.scouting?.pitcherNames?.[rec.uid]||rec.uid,
          role:rec.role,PO:0,A:0,E:0,DP:0};
        for(const kind of ['PO','A','E']){line[kind]+=rec[kind];if(kind!=='E')fielding[def][kind]+=rec[kind];}
        line.DP+=rec.DP;
      }
      if(e.outcome==='DOUBLE_PLAY'||e.outcome==='LINE_DOUBLE_PLAY')fielding[def].DP++;
      if(e.outcome==='TRIPLE_PLAY')fielding[def].DP++;
    }else if(e.type==='RETOUCH_APPEAL_RESOLVED_B2523'&&e.scripted){
      // La captura y el tercer out acreditado forman una sola doble matanza.
      fielding[def].DP++;
    }else if(e.type==='DEFENSIVE_PLAY'){
      if(e.error){
        fielding[def].E++;
        tainted.add(half(e));
        if(e.errorFielderUid){
          const line=fielding[def].players[e.errorFielderUid]??={playerUid:e.errorFielderUid,
            name:names[e.errorFielderUid]||e.errorFielderUid,role:e.errorFielderRole||'UT',PO:0,A:0,E:0,DP:0};
          line.E++;
        }
      }
    }else if(e.type==='CAREER_RUNNER_ADVANCE'){
      const anyMoved=e.moved===undefined||e.moved.length>0;
      if(anyMoved&&e.outcome==='ADVANCE_ON_PASSED_BALL'){
        fielding[def].PB++;
        if(e.catcherUid){
          person(def,e.catcherUid).PB++;
          const fl=fielding[def].players[e.catcherUid]??={playerUid:e.catcherUid,name:names[e.catcherUid]||e.catcherUid,role:'C',PO:0,A:0,E:0,DP:0,PB:0};
          fl.PB=(fl.PB??0)+1;
        }
      }
      if(anyMoved&&e.outcome==='ADVANCE_ON_WILD_PITCH')pitcher(def,e.pitcherUid||currentPitcher(active,def)).WP++;
    }else if(e.type==='RUNNER_EVENT'){
      if(e.outcome?.startsWith('STEAL_'))person(bat,e.runnerUid).SB++;
      if(e.outcome?.startsWith('CAUGHT_STEALING_'))person(bat,e.runnerUid).CS++;
      if(e.outcome==='ADVANCE_ON_PASSED_BALL')tainted.add(half(e));
      if((e.outcome==='ADVANCE_ON_PASSED_BALL'||e.outcome==='ADVANCE_ON_WILD_PITCH')&&e.pitchCounted===false)issues.push(`Jugada de ${e.outcome} sin lanzamiento asociado en laboratorio (no es una secuencia física completa).`);
      if(e.outcome==='ADVANCE_ON_WILD_PITCH')pitcher(def,currentPitcher(active,def)).WP++;
    }else if(e.type==='CAREER_INTENTIONAL_WALK'){
      intentionalBatter=e.batterUid;
    }else if(e.type==='PLATE_APPEARANCE_ENDED'){
      const kind=readPA(e),v=PA_CLASS[kind];
      const b=person(bat,e.batterUid),p=pitcher(def,currentPitcher(active,def));b.PA++;
      if(v){for(const [k,n] of Object.entries(v))b[k]+=n;}
      else issues.push(`PA #${e.sequence}: resultado no reconocido (${kind}).`);
      if(kind==='WALK'){
        const credited=pitcher(def,e.creditedPitcherUid||currentPitcher(active,def));
        credited.BB++;
        if(intentionalBatter===e.batterUid){b.IBB++;credited.IBB++;}
      }
      intentionalBatter=null;
      if(kind==='HBP')p.HBP++;
      if(kind==='STRIKEOUT_CALLED'||kind==='STRIKEOUT_SWINGING')p.SO++;
      // Se deja aviso cuando el pitcher cambió a mitad de PA; la regla oficial
      // puede atribuir el boleto a otro lanzador según el conteo heredado.
    }else if(e.type==='OUT_RECORDED'){
      pitcher(def,currentPitcher(active,def)).outs++;
      // En nuevas exhibiciones B259, el catcher recibe PO por ponche.
      // Los outs manuales/guionizados conservan su fuente sin adjudicaciones inventadas.
      if(state.scouting?.defensiveDecisionModel==='B259_FIELDING_AND_BASERUNNING_PROVISIONAL_v1'&&
          typeof e.reason==='string'&&e.reason.startsWith('STRIKEOUT')){
        const uid=state.scouting.defensiveAlignments?.[def]?.roleToUid?.C;
        if(uid){
          const line=fielding[def].players[uid]??={playerUid:uid,name:names[uid]||uid,role:'C',PO:0,A:0,E:0,DP:0};
          line.PO++;fielding[def].PO++;
        }
      }
    }else if(e.type==='RUN_SCORED'){
      runsScored++;
      person(bat,e.runnerUid).R++;
      const credited=Object.hasOwn(e,'rbiBatterUid')?e.rbiBatterUid:undefined;
      if(typeof credited==='string')person(bat,credited).RBI++;
      if(credited===undefined)issues.push(`Carrera #${e.sequence}: guardado anterior sin dato explícito de RBI.`);
      const pitcherResponsible=e.responsiblePitcherUid||(e.automaticRunner?autoPitchers.get(`${half(e)}:${e.runnerUid}`):null);
      if(pitcherResponsible){
        const p=pitcher(def,pitcherResponsible);p.R++;
        if(e.automaticRunner||e.earnedRunOrigin==='AUTOMATIC_RUNNER'||e.earnedRunOrigin==='PASSED_BALL'){
          // Corredor automático o carrera por passed ball: carrera no limpia por su origen.
        }else if(e.earnedRunOrigin==='REACHED_ON_ERROR'||tainted.has(half(e))){p.unresolvedER++;}
        else p.ER++;
      }else issues.push(`Carrera #${e.sequence}: no consta pitcher estadísticamente responsable (posible corredor automático de guardado antiguo).`);
    }
  }
  const counts=pitcherPitchCounts(state);
  let allPitchers=Object.create(null);
  for(const side of sides){
    for(const p of Object.values(pitching[side])){
      p.NP=counts[p.playerUid]??0;p.IP=fmtIP(p.outs);
      p.ERA=p.outs&&!p.unresolvedER?average(p.ER*27,p.outs,2):null;
      p.WHIP=p.outs?average((p.H+p.BB)*3,p.outs,2):null;
      if(p.unresolvedER)issues.push(`ER no determinados para ${p.playerUid}: revisar errores/passed balls antes de publicar ERA.`);
      if(state.status==='FINISHED'&&state.careerPitchingDecisions===CAREER_PITCHING_DECISIONS_B93){
        p.BS=0;
        p.HLD=0;
      }
      allPitchers[p.playerUid]=p;
    }
  }
  const battingTotals={home:{PA:0,AB:0,R:0,H:0,RBI:0,BB:0,SO:0,TB:0},away:{PA:0,AB:0,R:0,H:0,RBI:0,BB:0,SO:0,TB:0}};
  for(const side of sides){
    for(const b of Object.values(batting[side])){
      batting[side][b.playerUid]=calcBatter(b);
      for(const k of Object.keys(battingTotals[side]))battingTotals[side][k]+=b[k];
    }
    if(battingTotals[side].R!==state.score[side])issues.push(`Carreras de bateadores no coinciden con marcador de ${side}.`);
  }
  if(runsScored!==state.score.home+state.score.away)issues.push('Eventos de carrera no concuerdan con marcador.');
  for(const side of sides){
    const rival=side==='home'?'away':'home';
    if(Object.values(pitching[side]).reduce((a,p)=>a+p.H,0)!==battingTotals[rival].H)issues.push(`Hits permitidos no concuerdan con bateo rival (${side}).`);
  }
  const decisions=decidePitchers(state,state.events,allPitchers,issues);
  if(decisions.winStatus==='DERIVED'&&allPitchers[decisions.winnerPitcherUid])allPitchers[decisions.winnerPitcherUid].W=1;
  if(decisions.lossStatus==='DERIVED'&&allPitchers[decisions.loserPitcherUid])allPitchers[decisions.loserPitcherUid].L=1;
  if(decisions.savePitcherUid&&allPitchers[decisions.savePitcherUid])allPitchers[decisions.savePitcherUid].SV=1;
  const result={schemaVersion:1,scoringVersion:SCORING_VERSION,kind:'LAB_ONLY',matchId:state.matchId,
    matchStatus:state.status,score:structuredClone(state.score),innings:structuredClone(state.innings),
    batting,pitching,fielding,battingTotals,decisions,issues:[...new Set(issues)],
    complete:state.status==='FINISHED',officiallyVerified:false,eventCount:state.events.length};
  if(state.status==='FINISHED')FINISHED_BOX_CACHE.set(state,result);
  return result;
}
