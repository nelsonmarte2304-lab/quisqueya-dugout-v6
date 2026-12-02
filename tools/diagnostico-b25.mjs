/** Diagnóstico de SENSIBILIDAD, NO calibración contra resultados reales de LIDOM. */
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {makeScoutingMatch,scoutingReadiness} from '../js/engine/scouting-match.js';
import {simulateScoutingPitch,SCOUTING_PITCH_MODEL_VERSION} from '../js/engine/scouting-pitch-model.js';
const from=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
const catalog=from('../data/catalogo_v6_base.json');
const scouting=from('../data/simulation/perfiles_t061_b25.json');
const reference=from('../data/simulation/referencia_tasas_v5_2023_2025.json');
const readiness=scoutingReadiness(catalog,scouting);
const N=2500;
function sampleAtBats(pitcher,batter,seed){
  const counts={walks:0,strikeouts:0,hbp:0,contact:0,pitches:0,unknown:0};
  for(let ab=0;ab<N;ab++){
    let count={balls:0,strikes:0},done=false;
    for(let pitch=0;pitch<60&&!done;pitch++){
      const r=simulateScoutingPitch({rngState:seed,count,pitcher,batter,pitchType:'AUTO',target:'EDGE',approach:'NORMAL'});seed=r.rngState;
      counts.pitches++;
      if(r.outcome==='BALL'){
        if(count.balls===3){counts.walks++;done=true;}else count.balls++;
      }else if(r.outcome==='HBP'){counts.hbp++;done=true;}
      else if(r.outcome==='FAIR_CONTACT'){counts.contact++;done=true;}
      else if(r.outcome==='FOUL'){count.strikes=Math.min(2,count.strikes+1);}
      else if(count.strikes===2){counts.strikeouts++;done=true;}
      else count.strikes++;
    }
    if(!done)counts.unknown++;
  }
  return {appearanceCount:N, ...counts, walkPct:+(100*counts.walks/N).toFixed(2),strikeoutPct:+(100*counts.strikeouts/N).toFixed(2),contactPct:+(100*counts.contact/N).toFixed(2),pitchesPerAppearance:+(counts.pitches/N).toFixed(2)};
}
const duels=[];
for(let i=0;i<readiness.length;i++){
  const away=readiness[i],home=readiness[(i+1)%readiness.length];
  const match=makeScoutingMatch({matchId:`lab-diagnostic-${i+100}`,catalog,scouting,homeTeamId:home.teamId,awayTeamId:away.teamId});
  const pitcherUid=match.teams.home.pitcherUid,batterUid=match.teams.away.lineup[0].playerUid;
  duels.push({away:away.name,home:home.name,pitcherUid,batterUid,
    pitcherName:match.scouting.pitcherNames[pitcherUid],batterName:match.teams.away.lineup[0].name,
    metrics:sampleAtBats(match.scouting.pitchers[pitcherUid],match.scouting.batters[batterUid],(0xabcdef01+i*1234567)>>>0)});
}
const appearances=duels.reduce((v,d)=>v+d.metrics.appearanceCount,0);
const totals=Object.fromEntries(['walks','strikeouts','hbp','contact','pitches'].map(k=>[k,duels.reduce((v,d)=>v+d.metrics[k],0)]));
const simulatedRates={SO_per_PA:+(100*totals.strikeouts/appearances).toFixed(4),BB_per_PA:+(100*totals.walks/appearances).toFixed(4),HBP_per_PA:+(100*totals.hbp/appearances).toFixed(4)};
const deltas=Object.fromEntries(Object.keys(simulatedRates).map(k=>[k,+(simulatedRates[k]-reference.ratesPct[k]).toFixed(4)]));
const result={model:SCOUTING_PITCH_MODEL_VERSION,mode:'DEMO_NO_LIDOM',reference,simulatedRates,deltaPercentagePoints:deltas,interpretation:'Solo diagnóstico de salida y sensibilidad de probabilidades. No son predicciones ni calibración LIDOM.',
 catalogSize:scouting.players.length,ovrReviewed:scouting.players.filter(p=>p.ovrReview.value!==null).length,
 missingOvr:scouting.players.filter(p=>p.ovrReview.value===null).map(p=>({name:p.name,teamId:p.teamId})),
 partialBattingProfiles:scouting.players.filter(p=>p.requiredForBatDemo===true).length,
 partialPitchingProfiles:scouting.players.filter(p=>p.requiredForPitchDemo===true).length,
 teams:readiness,simulationSettings:{appearancesPerDuel:N,duels:duels.length,target:'EDGE',approach:'NORMAL',noPitchSpeed:true,contactOutcomeNotSimulated:true},duels};
if(process.argv.includes('--write'))writeFileSync(new URL('../DIAGNOSTICO_B25.json',import.meta.url),JSON.stringify(result,null,2)+'\n','utf8');
console.log(JSON.stringify({catalogSize:result.catalogSize,ovrReviewed:result.ovrReviewed,batters:result.partialBattingProfiles,pitchers:result.partialPitchingProfiles,duels:duels.map(d=>({pitcher:d.pitcherName,batter:d.batterName,walkPct:d.metrics.walkPct,strikeoutPct:d.metrics.strikeoutPct,contactPct:d.metrics.contactPct,pitchesPerAppearance:d.metrics.pitchesPerAppearance}))},null,2));
