import {buildBoxScore} from '../scoring/box-score.js';

export const careerStatPhases=Object.freeze({
  regular:'Serie regular',
  regularTiebreak:'Desempate de la serie regular',
  roundRobin:'Round Robin',
  roundRobinTiebreak:'Desempate del Round Robin',
  final:'Serie Final'
});

function gamesForPhase(universe,season,phase){
  switch(phase){
    case 'regular':return universe.games.filter(result=>result.season===season);
    case 'regularTiebreak':return universe.regularClosures?.[season]?.games??[];
    case 'roundRobin':return universe.roundRobin?.[season]?.games??[];
    case 'roundRobinTiebreak':return universe.roundRobinClosures?.[season]?.games??[];
    case 'final':return universe.finalSeries?.[season]?.games??[];
    default:throw Error('Fase de estadísticas inválida.');
  }
}

const battingFields=['PA','AB','R','H','doubles','triples','HR','RBI','BB','IBB','HBP','SO','SF','SB','CS','PB','TB'];
const pitchingFields=['outs','H','R','ER','unresolvedER','BB','IBB','SO','HR','NP','WP','W','L','SV'];
const ratio=(numerator,denominator)=>denominator?numerator/denominator:null;

function record(rows,line,team,fields){
  let row=rows.get(line.playerUid);
  if(!row){
    row={playerUid:line.playerUid,teams:new Set(),GP:0};
    for(const field of fields)row[field]=0;
    rows.set(line.playerUid,row);
  }
  row.teams.add(team.teamUid);
  row.GP++;
  for(const field of fields)row[field]+=line[field];
  return row;
}

export function careerSeasonStats(career,season=career.universe.seasonLabel,teamUid='',phase='regular'){
  const batting=new Map(),pitching=new Map();
  let games=0,pendingWins=0;
  for(const result of gamesForPhase(career.universe,season,phase)){
    const {match}=result;
    const sides=['away','home'].filter(side=>!teamUid||match.teams[side].teamUid===teamUid);
    if(!sides.length)continue;
    games++;
    const box=buildBoxScore(match);
    const pendingSavePitcher=box.decisions.saveStatus==='PENDING_WIN_DECISION'
      ? match.activePitchers[match.winner] : null;
    if(sides.includes(match.winner)&&box.decisions.winStatus!=='DERIVED')pendingWins++;
    for(const side of sides){
      const team=match.teams[side];
      for(const line of Object.values(box.batting[side])){
        if(line.PA||line.R||line.SB||line.CS||line.PB)record(batting,line,team,battingFields);
      }
      for(const line of Object.values(box.pitching[side])){
        if(!line.NP&&!line.outs&&!line.R&&!line.H&&!line.BB&&!line.BS)continue;
        const row=record(pitching,line,team,pitchingFields);
        row.GS=(row.GS??0)+Number(line.playerUid===team.pitcherUid);
        if(line.BS!==undefined){
          row.BS=(row.BS??0)+line.BS;
          if(line.playerUid!==pendingSavePitcher||line.BS){
            row.SVO=(row.SVO??0)+line.SV+line.BS;
            row.savesInCoveredGames=(row.savesInCoveredGames??0)+line.SV;
          }
        }
        if(line.HLD!==null)row.HLD=(row.HLD??0)+line.HLD;
      }
    }
  }
  const identity=row=>({...row,name:career.players[row.playerUid]?.name??row.playerUid,teams:[...row.teams]});
  return {games,pendingWins,
    batting:[...batting.values()].map(row=>{
      const AVG=ratio(row.H,row.AB);
      const OBP=ratio(row.H+row.BB+row.HBP,row.AB+row.BB+row.HBP+row.SF);
      const SLG=ratio(row.TB,row.AB);
      return {...identity(row),AVG,OBP,SLG,OPS:OBP===null||SLG===null?null:OBP+SLG};
    }),
    pitching:[...pitching.values()].map(({savesInCoveredGames=0,...row})=>({...identity(row),
      BS:row.BS??null,HLD:row.HLD??null,SVO:row.SVO??null,SVPct:ratio(savesInCoveredGames,row.SVO),
      ERA:row.unresolvedER?null:ratio(row.ER*27,row.outs),WHIP:ratio((row.H+row.BB)*3,row.outs)
    }))
  };
}
