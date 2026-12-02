/**
 * B2.4 · Acumulador aislado de partidos de laboratorio finalizados.
 * No escribe carreras reales ni permite consolidar dos veces el mismo matchId.
 * Los promedios se recalculan sobre TOTALES, nunca se promedian promedios.
 */
import {buildBoxScore,SCORING_VERSION} from './box-score.js';
import {assertValidMatch} from '../engine/match-engine.js';
const sides=['home','away'];
const bfields=['PA','AB','R','H','singles','doubles','triples','HR','RBI','BB','HBP','SO','SF','SH','GIDP','SB','CS','TB'];
const pfields=['outs','H','R','ER','unresolvedER','BB','SO','HBP','HR','NP','WP'];
const avg=(num,den,digits=3)=>den?Number((num/den).toFixed(digits)):null;
const sum=(dict,uid,fields,item)=>{
  const entry=dict[uid]??={playerUid:uid,name:item.name||uid,GP:0};entry.GP++;
  for(const f of fields)entry[f]=(entry[f]||0)+(item[f]||0);
};
export function aggregateLabSeason(matches){
  if(!Array.isArray(matches))throw Error('La temporada de laboratorio requiere una lista de partidos.');
  const result={kind:'LAB_ONLY',scoringVersion:SCORING_VERSION,games:0,teams:Object.create(null),
    batting:Object.create(null),pitching:Object.create(null),audits:[],matchIds:[]};
  const seen=new Map();
  for(const match of matches){
    if(!match?.compacted)assertValidMatch(match);
    if(match.status!=='FINISHED')throw Error(`Partido ${match.matchId}: no se puede consolidar sin resultado final.`);
    const fingerprint=match.compacted
      ?JSON.stringify({id:match.matchId,score:match.score,eventCount:match.compactedEventCount??0})
      :JSON.stringify(match.events);
    if(seen.has(match.matchId)){
      if(seen.get(match.matchId)!==fingerprint)throw Error(`Conflicto de matchId ${match.matchId}: dos resultados distintos.`);
      continue; // idempotencia
    }
    seen.set(match.matchId,fingerprint);result.games++;result.matchIds.push(match.matchId);
    const box=buildBoxScore(match);
    for(const side of sides){
      const uid=match.teams[side].teamUid;
      const t=result.teams[uid]??={teamUid:uid,name:match.teams[side].name,G:0,W:0,L:0,R:0,RA:0,H:0,E:0};
      t.G++;t.W+=Number(match.winner===side);t.L+=Number(match.winner!==side);
      t.R+=match.score[side];t.RA+=match.score[side==='home'?'away':'home'];
      t.H+=box.battingTotals[side].H;t.E+=box.fielding[side].E;
      result.teams[uid]=t;
      for(const b of Object.values(box.batting[side]))if(b.PA||b.R||b.SB||b.CS)sum(result.batting,b.playerUid,bfields,b);
      for(const p of Object.values(box.pitching[side]))if(p.NP||p.outs||p.R||p.H||p.BB)sum(result.pitching,p.playerUid,pfields,p);
    }
    if(box.issues.length)result.audits.push({matchId:match.matchId,issues:box.issues});
  }
  for(const b of Object.values(result.batting)){
    b.AVG=avg(b.H,b.AB);b.OBP=avg(b.H+b.BB+b.HBP,b.AB+b.BB+b.HBP+b.SF);
    b.SLG=avg(b.TB,b.AB);b.OPS=b.AB&&b.AB+b.BB+b.HBP+b.SF?Number(((b.H+b.BB+b.HBP)/(b.AB+b.BB+b.HBP+b.SF)+b.TB/b.AB).toFixed(3)):null;
  }
  for(const p of Object.values(result.pitching)){
    p.IP=`${Math.floor(p.outs/3)}.${p.outs%3}`;
    p.ERA=p.outs&&!p.unresolvedER?avg(p.ER*27,p.outs,2):null;
    p.WHIP=avg((p.H+p.BB)*3,p.outs,2);
  }
  return result;
}
