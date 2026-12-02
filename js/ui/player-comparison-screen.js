import {officialRosterRatings as expandedRatings} from '../league/official-roster-ratings.js';
import {careerStatPhases} from '../league/career-season-stats.js';

const {profiles,labels}=expandedRatings;
const rate=value=>value==null?'—':value.toFixed(3);
const avg=(numerator,denominator)=>denominator>0?numerator/denominator:null;
const batting=[['Juegos','GP'],['Apariciones','PA'],['Hits','H'],['Jonrones','HR'],['Boletos','BB'],
  ['Ponches','SO'],['Robos','SB'],['AVG','AVG',rate],['OPS','OPS',rate]];
const pitching=[['Juegos','GP'],['Aperturas','GS'],['Entradas','outs',v=>Math.floor(v/3)+'.'+v%3],
  ['Hits permitidos','H'],['Boletos','BB'],['Ponches','SO'],['Efectividad','ERA',v=>v.toFixed(2)],
  ['WHIP','WHIP',rate],['Salvamentos','SV']];
const mapping={
  batting:{GP:'gamesPlayed',PA:'plateAppearances',AB:'atBats',H:'hits',HR:'homeRuns',BB:'baseOnBalls',
    SO:'strikeOuts',SB:'stolenBases',TB:'totalBases',HBP:'hitByPitch',SF:'sacFlies'},
  pitching:{GP:'gamesPitched',GS:'gamesStarted',outs:'outs',H:'hits',BB:'baseOnBalls',SO:'strikeOuts',
    ER:'earnedRuns',SV:'saves'},
};
export function historicalComparison(records,players,season,kind){
  const keys=mapping[kind];
  const group=kind==='batting'?'hitting':'pitching';
  return players.map(({playerUid})=>{
    const id=profiles[playerUid]?.identity.id;
    const matches=id?records.filter(row=>row.player_id===id&&row.league_id===131&&row.phase==='R'&&row.group===group&&String(row.season)===season):[];
    if(!matches.length)return null;
    const stats=Object.fromEntries(Object.entries(keys).map(([field,key])=>{
      const values=matches.map(row=>row.stats[key]);
      return [field,values.every(Number.isFinite)?values.reduce((a,b)=>a+b,0):null];
    }));
    const {H,AB,BB,HBP,SF,TB,outs,ER}=stats;
    stats.AVG=H!=null?avg(H,AB):null;
    stats.OPS=[H,AB,BB,HBP,SF,TB].every(Number.isFinite)&&AB>0?avg(H+BB+HBP,AB+BB+HBP+SF)+avg(TB,AB):null;
    stats.ERA=ER!=null?avg(ER*27,outs):null;
    stats.WHIP=H!=null&&BB!=null?avg((H+BB)*3,outs):null;
    return stats;
  });
}
const option=(key,label,value,escape,disabled=false)=>`<option value="${escape(key)}"${key===value?' selected':''}${disabled?' disabled':''}>${escape(label)}</option>`;
function table(name,players,rows,escape){
  return `<div class="scroll-table"><table class="table" aria-label="${escape(name)}">
    <thead><tr><th scope="col">Indicador</th>${players.map(p=>`<th scope="col">${escape(p.name)} · ${escape(p.listedPosition)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(([label,values])=>`<tr><th scope="row">${escape(label)}</th>${values.map(value=>`<td>${escape(value??'—')}</td>`).join('')}</tr>`).join('')}</tbody>
  </table></div>`;
}
export function renderComparison({pool,selection,mode,filters,career,seasons,stats,historical,loading},escape){
  const players=selection.flatMap(uid=>pool.find(p=>p.playerUid===uid)??[]);
  return `<section class="card" aria-labelledby="comparison-title">
    <div class="button-row"><button type="button" class="button ghost" data-act="compare-close">Volver a jugadores</button></div>
    <h2 id="comparison-title" tabindex="-1">Comparar jugadores</h2>
    <p class="small">Elige entre 2 y 4 jugadores.</p>
    <div class="two-col">${selection.map((uid,index)=>`<label class="field"><span>Jugador ${index+1}</span>
      <select class="control" id="compare-player-${index}">${option('','Seleccionar jugador',uid,escape)}
        ${pool.map(p=>option(p.playerUid,p.name+' · '+p.listedPosition,uid,escape,p.playerUid!==uid&&selection.includes(p.playerUid))).join('')}
      </select></label>`).join('')}</div>
    <div class="button-row">
      <button type="button" class="button" aria-pressed="${mode==='attributes'}" data-act="compare-mode" data-id="attributes">Atributos</button>
      <button type="button" class="button" aria-pressed="${mode==='stats'}" data-act="compare-mode" data-id="stats">Estadísticas</button>
    </div>
    ${players.length<2?'<p class="empty">Selecciona al menos dos jugadores.</p>':mode==='attributes'?
      table('Comparación de atributos',players,[
        ['OVR por posición',players.map(p=>profiles[p.playerUid]?.ovr)],
        ['Posición o rol de valoración',players.map(p=>profiles[p.playerUid]?.externalRole)],
        ...Object.keys(labels).filter(key=>players.some(p=>profiles[p.playerUid]?.ratings[key])).map(key=>[
          labels[key]+(key==='CLT_BAT'?' de bateo':key==='CLT_PIT'?' de pitcheo':''),
          players.map(p=>{
            const rating=profiles[p.playerUid]?.ratings[key];
            return rating?`${rating.value} · ${rating.source==='neutral'?'Base de juego':rating.source==='protected'?'Protegido':rating.sample.origin}`:'—';
          }),
        ]),
      ],escape):renderComparisonStats({players,filters,career,seasons,stats,historical,loading},escape)}
  </section>`;
}
function renderComparisonStats({players,filters,career,seasons,stats,historical,loading},escape){
  const {source,kind,phase,season,historicalSeason}=filters;
  const real=source==='historical';
  const rows=real?(historical?historicalComparison(historical,players,historicalSeason,kind):[])
    :players.map(p=>stats?.[kind].find(row=>row.playerUid===p.playerUid));
  const select=(id,label,options,value)=>`<label class="field"><span>${label}</span><select id="compare-${id}" class="control">
    ${options.map(([key,text])=>option(key,text,value,escape)).join('')}</select></label>`;
  return `<div class="form-line">
    ${select('source','Fuente',[['historical','LIDOM histórica'],['career','Mi carrera']],source)}
    ${select('kind','Tipo',[['batting','Bateo'],['pitching','Pitcheo']],kind)}
    ${real?select('historicalSeason','Temporada',[2025,2024,2023,2022,2021].map(year=>[String(year),year+'–'+String(year+1).slice(-2)]),historicalSeason)
      :career?select('season','Temporada',seasons.map(year=>[year,year]),season)+select('phase','Fase',Object.entries(careerStatPhases),phase):''}
    </div>
    ${real&&!historical?`<p role="status">${loading?'Cargando estadísticas históricas…':'El histórico no está disponible.'}</p>
      ${loading?'':'<button type="button" class="button" data-act="compare-retry">Reintentar</button>'}`
      :!real&&!career?'<p>Abre una carrera para comparar sus estadísticas.</p>'
      :`<p class="small">${real?'Serie regular oficial de LIDOM. ':''}— indica que falta un dato o que el jugador no registró apariciones.</p>
      ${table('Comparación de estadísticas',players,(kind==='batting'?batting:pitching).map(([name,key,format])=>[
        name,rows.map(row=>row?.[key]==null?'—':format?format(row[key]):row[key]),
      ]),escape)}`}`;
}
