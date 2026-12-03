import {formatSavePercentage,playerProfileLink} from './player-profile-screen.js';
import {normalizeName} from '../core/identities.js';
import {careerStatPhases} from '../league/career-season-stats.js';
import {readAwardsState} from '../league/awards.js';
import {teamLogo} from './team-logos.js';
import {renderPlayerAvatar} from './player-avatar.js';
import {clubManagerName} from '../league/reference-staff.js';
import {LIDOM_HISTORICAL_RECORDS,careerAllTimeLeaders,readHallOfFame,teamRetiredNumbers} from '../league/hall-of-fame.js';

const rate=(value,digits)=>value===null||value===undefined?'—':value.toFixed(digits);
const innings=outs=>`${Math.floor(outs/3)}.${outs%3}`;
const columns={
  batting:[
    ['GP','J'],['PA','AP'],['AB','VB'],['R','C'],['H','H'],['doubles','2B'],['triples','3B'],
    ['HR','HR'],['RBI','CE'],['BB','BB'],['IBB','BI'],['SO','K'],['SB','BR'],['CS','OR'],['PB','PB'],['AVG','AVG',3],['OBP','OBP',3],['SLG','SLG',3],['OPS','OPS',3]
  ],
  pitching:[
    ['GP','J'],['GS','JI'],['W','G'],['L','P'],['SV','SV'],['BS','BS'],['SVO','SVO'],['SVPct','SV%'],['HLD','HLD'],['outs','IL'],['H','H'],['R','C'],
    ['ER','CL'],['BB','BB'],['IBB','BI'],['SO','K'],['HR','HR'],['NP','Lanz.'],['WP','WP'],['ERA','ERA',2],['WHIP','WHIP',2]
  ]
};
const labels={
  GP:'Juegos',PA:'Apariciones al plato',AB:'Veces al bate',R:'Carreras',H:'Hits',doubles:'Dobles',triples:'Triples',
  HR:'Jonrones',RBI:'Carreras empujadas',BB:'Boletos',IBB:'Bases por bolas intencionales',SO:'Ponches',SB:'Bases robadas',CS:'Outs robando',PB:'Passed Balls',AVG:'Promedio de bateo',
  OBP:'Porcentaje de embasado',SLG:'Slugging',OPS:'OPS',GS:'Juegos iniciados',W:'Ganados acreditados',L:'Perdidos',
  SV:'Salvados acreditados',BS:'Salvamentos desperdiciados',SVO:'Oportunidades de salvamento',SVPct:'Porcentaje de salvamento',HLD:'Holds acreditados',outs:'Innings lanzados',ER:'Carreras limpias',NP:'Lanzamientos',WP:'Wild Pitches',ERA:'Efectividad',WHIP:'WHIP'
};
const option=(value,text,selected,escape)=>
  `<option value="${escape(value)}" ${value===selected?'selected':''}>${escape(text)}</option>`;

function initials(name){
  return String(name??'').trim().split(/\s+/).slice(0,2).map(w=>w[0]??'').join('').toUpperCase()||'QD';
}

function aggregateTeamStats(stats,teams,kind){
  const byTeam=new Map(Object.values(teams).map(team=>[team.teamUid,{
    teamUid:team.teamUid,name:team.name,short:team.short,
    GP:0,PA:0,AB:0,R:0,H:0,doubles:0,triples:0,HR:0,RBI:0,BB:0,IBB:0,SO:0,SB:0,CS:0,
    GS:0,W:0,L:0,SV:0,BS:0,SVO:0,HLD:0,outs:0,ER:0,NP:0,unresolvedER:false
  }]));
  for(const row of stats?.[kind]??[]){
    const primaryUid=row.teams?.[0];
    const bucket=byTeam.get(primaryUid);
    if(!bucket)continue;
    if(kind==='batting'){
      for(const k of ['PA','AB','R','H','doubles','triples','HR','RBI','BB','IBB','SO','SB','CS','PB'])bucket[k]+=row[k]??0;
      bucket.GP=Math.max(bucket.GP,row.GP??0);
    }else{
      for(const k of ['GS','W','L','SV','BS','SVO','HLD','outs','H','R','ER','BB','IBB','SO','HR','NP','WP'])bucket[k]+=row[k]??0;
      bucket.GP=Math.max(bucket.GP,row.GP??0);
      if(row.unresolvedER)bucket.unresolvedER=true;
    }
  }
  return [...byTeam.values()].filter(b=>kind==='batting'?b.PA>0:b.outs>0).map(b=>{
    if(kind==='batting'){
      const singles=Math.max(0,b.H-b.doubles-b.triples-b.HR);
      const tb=singles+b.doubles*2+b.triples*3+b.HR*4;
      const AVG=b.AB?b.H/b.AB:null;
      const OBP=b.PA?(b.H+b.BB)/b.PA:null;
      const SLG=b.AB?tb/b.AB:null;
      const OPS=OBP!==null&&SLG!==null?OBP+SLG:null;
      return {...b,AVG,OBP,SLG,OPS};
    }
    const ERA=b.outs&&!b.unresolvedER?(b.ER*27)/b.outs:null;
    const WHIP=b.outs?((b.H+b.BB)*3)/b.outs:null;
    const SVPct=b.SVO?b.SV/b.SVO:null;
    return {...b,ERA,WHIP,SVPct};
  });
}

function renderMicroStatCell(key,rawValue,displayValue){
  if(rawValue===null||rawValue===undefined||displayValue==='—')return `<td>${displayValue}</td>`;
  let pct=null,good=false;
  if(key==='AVG'){pct=Math.min(100,Math.max(5,Math.round((rawValue/0.400)*100)));good=rawValue>=0.280;}
  else if(key==='OPS'){pct=Math.min(100,Math.max(5,Math.round((rawValue/1.050)*100)));good=rawValue>=0.780;}
  else if(key==='ERA'){pct=Math.min(100,Math.max(8,Math.round(((7-Math.min(7,rawValue))/7)*100)));good=rawValue<=3.20;}
  else if(key==='WHIP'){pct=Math.min(100,Math.max(8,Math.round(((2.2-Math.min(2.2,rawValue))/2.2)*100)));good=rawValue<=1.20;}
  if(pct===null)return `<td>${displayValue}</td>`;
  return `<td><div class="stat-micro-wrap"><strong>${displayValue}</strong><span class="stat-micro-bar ${good?'good':''}" aria-hidden="true"><span style="width:${pct}%"></span></span></div></td>`;
}

function renderLeagueLeaders(stats,teams,filters,logos,escape,photos={}){
  const scope=filters.scope==='teams'?'teams':'players';
  if(!stats?.games)return '';
  const cards=[];
  if(scope==='players'){
    if(filters.kind==='batting'){
      const pool=stats.batting;
      const minAB=Math.max(1,Math.min(15,Math.floor(stats.games/2)));
      const qualified=pool.filter(r=>r.AB>=minAB);
      const bestAvg=(qualified.length?qualified:pool).filter(r=>r.AVG!==null).sort((a,b)=>b.AVG-a.AVG||b.H-a.H)[0];
      const bestHr=[...pool].sort((a,b)=>b.HR-a.HR||b.RBI-a.RBI)[0];
      const bestRbi=[...pool].sort((a,b)=>b.RBI-a.RBI||b.H-a.H)[0];
      if(bestAvg)cards.push({title:'Líder de Bateo (AVG)',playerUid:bestAvg.playerUid,plainName:bestAvg.name,name:playerProfileLink(bestAvg,escape),teamUid:bestAvg.teams[0],teamName:teams[bestAvg.teams[0]]?.name,value:rate(bestAvg.AVG,3),sub:`${bestAvg.H} H en ${bestAvg.AB} VB`,highlight:true,monogram:initials(bestAvg.name)});
      if(bestHr)cards.push({title:'Líder de Jonrones (HR)',playerUid:bestHr.playerUid,plainName:bestHr.name,name:playerProfileLink(bestHr,escape),teamUid:bestHr.teams[0],teamName:teams[bestHr.teams[0]]?.name,value:String(bestHr.HR),sub:`OPS ${rate(bestHr.OPS,3)} · ${bestHr.RBI} CE`,monogram:initials(bestHr.name)});
      if(bestRbi)cards.push({title:'Líder de Impulsadas (CE)',playerUid:bestRbi.playerUid,plainName:bestRbi.name,name:playerProfileLink(bestRbi,escape),teamUid:bestRbi.teams[0],teamName:teams[bestRbi.teams[0]]?.name,value:String(bestRbi.RBI),sub:`${bestRbi.R} carreras anotadas`,monogram:initials(bestRbi.name)});
    }else{
      const pool=stats.pitching;
      const qualified=pool.filter(r=>r.outs>=6&&r.ERA!==null);
      const bestEra=(qualified.length?qualified:pool.filter(r=>r.ERA!==null)).sort((a,b)=>a.ERA-b.ERA||b.outs-a.outs)[0];
      const bestSo=[...pool].sort((a,b)=>b.SO-a.SO||b.outs-a.outs)[0];
      const bestSv=[...pool].sort((a,b)=>b.SV-a.SV||b.W-a.W)[0];
      if(bestEra)cards.push({title:'Mejor Efectividad (ERA)',playerUid:bestEra.playerUid,plainName:bestEra.name,name:playerProfileLink(bestEra,escape),teamUid:bestEra.teams[0],teamName:teams[bestEra.teams[0]]?.name,value:rate(bestEra.ERA,2),sub:`${innings(bestEra.outs)} IL · WHIP ${rate(bestEra.WHIP,2)}`,highlight:true,monogram:initials(bestEra.name)});
      if(bestSo)cards.push({title:'Líder en Ponches (K)',playerUid:bestSo.playerUid,plainName:bestSo.name,name:playerProfileLink(bestSo,escape),teamUid:bestSo.teams[0],teamName:teams[bestSo.teams[0]]?.name,value:String(bestSo.SO),sub:`${innings(bestSo.outs)} entradas lanzadas`,monogram:initials(bestSo.name)});
      if(bestSv)cards.push({title:'Líder en Salvados (SV)',playerUid:bestSv.playerUid,plainName:bestSv.name,name:playerProfileLink(bestSv,escape),teamUid:bestSv.teams[0],teamName:teams[bestSv.teams[0]]?.name,value:String(bestSv.SV),sub:`${bestSv.W} victorias acreditadas`,monogram:initials(bestSv.name)});
    }
  }else{
    const batTeams=aggregateTeamStats(stats,teams,'batting');
    const pitTeams=aggregateTeamStats(stats,teams,'pitching');
    const bestBat=[...batTeams].filter(t=>t.AVG!==null).sort((a,b)=>b.AVG-a.AVG)[0];
    const bestRuns=[...batTeams].sort((a,b)=>b.R-a.R||b.HR-a.HR)[0];
    const bestPit=[...pitTeams].filter(t=>t.ERA!==null).sort((a,b)=>a.ERA-b.ERA)[0];
    if(bestBat)cards.push({title:'Mejor Bateo Colectivo',name:escape(bestBat.name),teamUid:bestBat.teamUid,teamName:`OPS ${rate(bestBat.OPS,3)}`,value:rate(bestBat.AVG,3),sub:`${bestBat.H} hits totales`,highlight:true,isTeam:true});
    if(bestRuns)cards.push({title:'Ofensiva Más Productiva',name:escape(bestRuns.name),teamUid:bestRuns.teamUid,teamName:`${bestRuns.HR} jonrones`,value:`${bestRuns.R} C`,sub:`${bestRuns.RBI} impulsadas`,isTeam:true});
    if(bestPit)cards.push({title:'Mejor Pitcheo Colectivo',name:escape(bestPit.name),teamUid:bestPit.teamUid,teamName:`WHIP ${rate(bestPit.WHIP,2)}`,value:rate(bestPit.ERA,2),sub:`${bestPit.SO} ponches · ${bestPit.SV} SV`,isTeam:true});
  }
  if(!cards.length)return '';
  return `<section class="stats-leaders-section" aria-label="Líderes de la liga">
    <h3 class="stats-leaders-heading">Líderes de la liga · ${scope==='teams'?'Colectivos':'Individuales'}</h3>
    <div class="stats-leaders-grid">${cards.map(c=>`<article class="leader-card ${c.highlight?'leader-highlight':''}">
      <div class="leader-card-top">
        <div class="leader-avatar">${c.isTeam?teamLogo(logos,c.teamUid):renderPlayerAvatar({player:{playerUid:c.playerUid,name:c.plainName},teamUid:c.teamUid,photos,size:'sm'},escape)}</div>
        <div style="min-width:0">
          <span class="leader-label">${escape(c.title)}</span>
          <div class="leader-name">${c.name}</div>
          <p class="small team-identity" style="margin:3px 0 0">${!c.isTeam?teamLogo(logos,c.teamUid):''}${escape(c.teamName??'')}</p>
        </div>
      </div>
      <div class="leader-stat-row">
        <span class="small">${escape(c.sub)}</span>
        <strong class="leader-value">${escape(c.value)}</strong>
      </div>
    </article>`).join('')}</div>
  </section>`;
}

export function renderCareerStatRows(stats,teams,filters,escape,logos={},photos={}){
  if(!stats?.games)return '<p class="empty">Todavía no hay partidos guardados para esta selección.</p>';
  const scope=filters.scope==='teams'?'teams':'players';
  const order=filters.sort||(filters.kind==='batting'?'H':'outs');
  const sign=['ERA','WHIP'].includes(order)?1:-1;
  const leadersHtml=renderLeagueLeaders(stats,teams,filters,logos,escape,photos);

  if(scope==='teams'){
    const rows=aggregateTeamStats(stats,teams,filters.kind);
    if(!rows.length)return '<p class="empty">No hay acumulados por equipo en esta selección.</p>';
    rows.sort((a,b)=>{
      const left=a[order]??null,right=b[order]??null;
      if(left===null&&right!==null)return 1;
      if(right===null&&left!==null)return -1;
      return sign*((left??0)-(right??0))||a.name.localeCompare(b.name,'es');
    });
    return `${leadersHtml}<p class="small">${rows.length} franquicias · ${stats.games} partidos en la selección</p>
      <div class="stats-modern-table-wrap"><table class="stats-modern-table" aria-label="Estadísticas colectivas de ${filters.kind==='batting'?'bateo':'pitcheo'}">
        <thead><tr><th scope="col">Franquicia</th>${columns[filters.kind].map(([key,label])=>
          `<th scope="col" title="${labels[key]}"${key===order?` aria-sort="${sign===1?'ascending':'descending'}"`:''}>${label}${key===order?(sign===1?' ▲':' ▼'):''}</th>`).join('')}</tr></thead>
        <tbody>${rows.map(row=>`<tr><th scope="row" class="stats-team-cell"><span class="team-identity">${teamLogo(logos,row.teamUid)}${escape(row.name)}</span></th>
          ${columns[filters.kind].map(([key,,digits])=>{
            const raw=key==='ER'&&row.unresolvedER?null:row[key];
            const display=key==='SVPct'?formatSavePercentage(row.SVPct):
              key==='outs'?innings(row.outs):key==='ER'&&row.unresolvedER?'—':digits?rate(row[key],digits):(row[key]??'—');
            return renderMicroStatCell(key,raw,display);
          }).join('')}</tr>`).join('')}</tbody>
      </table></div>`;
  }

  const query=normalizeName(filters.query);
  const rows=stats[filters.kind].filter(row=>!query||normalizeName(row.name).includes(query));
  if(!rows.length)return `${leadersHtml}<p class="empty">Ningún jugador coincide con la búsqueda.</p>`;
  const sortValue=row=>order==='ER'&&row.unresolvedER?null:row[order];
  rows.sort((a,b)=>{
    const left=sortValue(a),right=sortValue(b);
    if(left===null&&right!==null)return 1;
    if(right===null&&left!==null)return -1;
    return sign*((left??0)-(right??0))||a.name.localeCompare(b.name,'es')||a.playerUid.localeCompare(b.playerUid);
  });
  return `${leadersHtml}<p class="small">${rows.length} jugadores · ${stats.games} partidos en la selección</p>
    ${filters.kind==='pitching'?'<p class="small">G y SV muestran las decisiones acreditadas por el anotador. Las victorias pendientes quedan fuera de los totales y los récords. CL y ERA aparecen como — cuando quedan carreras limpias por resolver. BS y HLD se calculan en los partidos con registro de corredores.</p>':''}
    ${filters.kind==='pitching'&&stats.pendingWins?`<p class="small">${stats.pendingWins} victorias de lanzador pendientes de anotación.</p>`:''}
    <div class="stats-modern-table-wrap"><table class="stats-modern-table" aria-label="${filters.kind==='batting'?'Estadísticas de bateo':'Estadísticas de pitcheo'}">
      <thead><tr><th scope="col">Jugador</th><th scope="col">Equipo</th>${columns[filters.kind].map(([key,label])=>
        `<th scope="col" title="${labels[key]}"${key===order?` aria-sort="${sign===1?'ascending':'descending'}"`:''}>${label}${key===order?(sign===1?' ▲':' ▼'):''}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(row=>`<tr><th scope="row"><div class="club-person-head">${renderPlayerAvatar({player:{playerUid:row.playerUid,name:row.name},teamUid:row.teams[0],photos,size:'sm'},escape)}${playerProfileLink(row,escape)}</div></th><td class="stats-team-cell"><span class="team-identity">${teamLogo(logos,row.teams[0])}${escape(row.teams.map(uid=>teams[uid]?.short??teams[uid]?.name??uid).join(' / '))}</span></td>
        ${columns[filters.kind].map(([key,,digits])=>{
          const raw=key==='ER'&&row.unresolvedER?null:row[key];
          const display=key==='SVPct'?formatSavePercentage(row.SVPct):
            key==='outs'?innings(row.outs):key==='ER'&&row.unresolvedER?'—':digits?rate(row[key],digits):(row[key]??'—');
          return renderMicroStatCell(key,raw,display);
        }).join('')}</tr>`).join('')}</tbody>
    </table></div>`;
}

function renderChampionshipHistory(history,teams,logos,escape){
  const team=uid=>escape(teams[uid]?.name??uid);
  return `<section class="card" aria-labelledby="career-champions-title">
    <h2 id="career-champions-title" class="section-title">Historial de campeones</h2>
    ${history.championships.length?`<div class="stats-modern-table-wrap"><table class="stats-modern-table" aria-label="Temporadas con campeón">
      <thead><tr><th scope="col">Temporada</th><th scope="col">Campeón</th><th scope="col">Subcampeón</th>
        <th scope="col">Serie</th><th scope="col">Estadísticas</th></tr></thead>
      <tbody>${history.championships.map(row=>`<tr><th scope="row">${escape(row.season)}</th>
        <td class="stats-team-cell"><span class="team-identity">${teamLogo(logos,row.champion)}${team(row.champion)}</span></td>
        <td class="stats-team-cell"><span class="team-identity">${teamLogo(logos,row.runnerUp)}${team(row.runnerUp)}</span></td>
        <td>${row.championWins} – ${row.runnerUpWins}</td>
        <td><button type="button" class="nav-link" data-act="championship-stats" data-id="${escape(row.season)}"
          aria-label="Ver estadísticas de la final ${escape(row.season)}">Ver final</button></td></tr>`).join('')}</tbody>
    </table></div><p class="small" style="margin-top:10px">Títulos en esta carrera · ${history.titles.map(([uid,count])=>`${team(uid)} ${count}`).join(' · ')}</p>`
    :'<p class="small">El historial se actualiza cuando un equipo gana la Serie Final.</p>'}
  </section>`;
}

function renderAwardsHistory(career,logos,escape){
  const awards=readAwardsState(career);
  const seasonEntries=Object.values(awards.seasons).reverse();
  const monthly=awards.monthly??[];
  const weekly=awards.weekly;
  const winnerCard=(title,entry,{gold=false,emptyText='Sin candidato elegible'}={})=>{
    if(!entry)return `<article class="award-card ${gold?'award-card-gold':''}"><span class="award-label">${escape(title)}</span><strong>${gold?'Pendiente':'Desierto'}</strong><p class="small">${escape(emptyText)}</p></article>`;
    const player=entry.playerUid?career.players?.[entry.playerUid]:null;
    const resolvedName=!player&&entry.teamUid&&typeof entry.name==='string'&&entry.name.startsWith('Dirigente · ')
      ?clubManagerName(career,entry.teamUid)
      :entry.name;
    const nameHtml=player?playerProfileLink(player,escape):escape(resolvedName);
    return `<article class="award-card ${gold?'award-card-gold':''}">
      <span class="award-label">${escape(title)}</span>
      <div class="award-winner-name">${nameHtml}</div>
      <p class="small team-identity">${teamLogo(logos,entry.teamUid)}${escape(entry.teamName??'')}</p>
      <p class="small">${escape(entry.summary??entry.record??'')}</p>
    </article>`;
  };
  return `<div class="stack" aria-label="Premios e historial LIDOM">
    <section class="card">
      <h3 class="section-title">Premios Oficiales de Temporada</h3>
      ${seasonEntries.length?seasonEntries.map(s=>`<div class="award-season-block">
        <h4>Temporada ${escape(s.seasonLabel)}</h4>
        <div class="awards-gallery">
          ${winnerCard('MVP · Jugador Más Valioso',s.mvp)}
          ${winnerCard('Lanzador del Año',s.pitcherOfYear)}
          ${winnerCard('Novato del Año',s.rookieOfYear)}
          ${winnerCard('Relevista del Año',s.relieverOfYear)}
          ${winnerCard('Dirigente del Año',s.managerOfYear)}
        </div>
        <div class="gold-gloves-section">
          <h5 class="award-subhead">MVP de Postemporada</h5>
          <div class="awards-gallery">
            ${winnerCard('MVP del Round Robin',s.roundRobinMvp,{gold:true,emptyText:'Pendiente de definir'})}
            ${winnerCard('MVP de la Serie Final',s.finalSeriesMvp,{gold:true,emptyText:'Pendiente de definir'})}
          </div>
        </div>
        ${Array.isArray(s.goldGloves)&&s.goldGloves.length?`<div class="gold-gloves-section">
          <h5 class="award-subhead">Guantes de Oro LIDOM</h5>
          <div class="gold-gloves-grid">${s.goldGloves.map(g=>{
            const player=g.playerUid?career.players?.[g.playerUid]:null;
            const nameHtml=player?playerProfileLink(player,escape):escape(g.name);
            return `<article class="gold-glove-card">
              <div class="gold-glove-head">
                <span class="gold-glove-pos">${escape(g.position)}</span>
                <div class="gold-glove-name">${nameHtml}</div>
              </div>
              <p class="small team-identity">${teamLogo(logos,g.teamUid)}${escape(g.teamName??'')}</p>
              <p class="small">${escape(g.summary??'')}</p>
            </article>`;
          }).join('')}</div>
        </div>`:''}
      </div>`).join(''):'<p class="small">Los premios oficiales de temporada se otorgan automáticamente al cerrar la Serie Regular.</p>'}
    </section>
    <section class="card">
      <h3 class="section-title">Jugadores del Mes</h3>
      ${monthly.length?`<div class="stats-modern-table-wrap"><table class="stats-modern-table" aria-label="Jugadores del Mes">
        <thead><tr><th scope="col">Mes</th><th scope="col">Temporada</th><th scope="col">Jugador del Mes</th><th scope="col">Lanzador del Mes</th></tr></thead>
        <tbody>${monthly.slice(0,20).map(m=>`<tr>
          <td>${escape(m.monthLabel??m.month)}</td><td>${escape(m.seasonLabel)}</td>
          <td>${m.batter?`<strong>${escape(m.batter.name)}</strong> (${escape(m.batter.teamName)})<br><span class="small">${escape(m.batter.summary)}</span>`:'—'}</td>
          <td>${m.pitcher?`<strong>${escape(m.pitcher.name)}</strong> (${escape(m.pitcher.teamName)})<br><span class="small">${escape(m.pitcher.summary)}</span>`:'—'}</td>
        </tr>`).join('')}</tbody>
      </table></div>`:'<p class="small">Los premios mensuales (Jugador del Mes y Lanzador del Mes) se otorgan al cerrar cada mes calendario de la serie regular.</p>'}
    </section>
    <section class="card">
      <h3 class="section-title">Jugadores de la Semana (Lunes)</h3>
      ${weekly.length?`<div class="stats-modern-table-wrap"><table class="stats-modern-table" aria-label="Jugadores de la Semana">
        <thead><tr><th scope="col">Fecha</th><th scope="col">Temporada</th><th scope="col">Bateador de la Semana</th><th scope="col">Lanzador de la Semana</th></tr></thead>
        <tbody>${weekly.slice(0,20).map(w=>`<tr>
          <td>${escape(w.date)}</td><td>${escape(w.seasonLabel)}</td>
          <td>${w.batter?`<strong>${escape(w.batter.name)}</strong> (${escape(w.batter.teamName)})<br><span class="small">${escape(w.batter.summary)}</span>`:'—'}</td>
          <td>${w.pitcher?`<strong>${escape(w.pitcher.name)}</strong> (${escape(w.pitcher.teamName)})<br><span class="small">${escape(w.pitcher.summary)}</span>`:'—'}</td>
        </tr>`).join('')}</tbody>
      </table></div>`:'<p class="small">Los premios semanales se publican cada lunes sin partidos según el rendimiento de los últimos 7 días.</p>'}
    </section>
  </div>`;
}

function renderHallOfFameSection(career,logos,escape){
  const hof=readHallOfFame(career);
  const leaders=careerAllTimeLeaders(career);
  const ownUid=career.manager?.currentTeamUid;
  const retiredNums=teamRetiredNumbers(career,ownUid);
  const retiredLegends=Object.values(career.players??{}).filter(p=>p.retired&&career.teams?.[ownUid]?.candidatePlayerUids?.includes(p.playerUid));
  return `<div class="stack" aria-label="Salón de la Fama y Récords LIDOM">
    <section class="card">
      <h3 class="section-title">Salón de la Fama LIDOM (${hof.length})</h3>
      ${hof.length?`<div class="awards-gallery">${hof.map(entry=>`<article class="award-card award-card-gold">
        <span class="award-label">Exaltado ${entry.inductedYear} · ${escape(entry.position)}</span>
        <div class="award-winner-name">${escape(entry.name)}</div>
        <p class="small team-identity">${teamLogo(logos,entry.teamUid)}${escape(career.teams?.[entry.teamUid]?.name??'')}</p>
        <p class="small">${escape(entry.summary)}</p>
      </article>`).join('')}</div>`:'<p class="small">Los jugadores legendarios ingresan automáticamente al Salón de la Fama cuando anuncian su retiro oficial en temporada baja.</p>'}
    </section>
    <section class="card">
      <h3 class="section-title">Dorsales Retirados de tu Franquicia (${retiredNums.length})</h3>
      ${retiredNums.length?`<div class="button-row" style="margin-bottom:10px">${retiredNums.map(r=>`<span class="tag good">#${r.number} · ${escape(r.name)}</span>`).join('')}</div>`:'<p class="small">Todavía no has retirado ningún dorsal en tu franquicia.</p>'}
      ${retiredLegends.length?`<form class="form-line" data-act-form="retire-jersey-number">
        <label class="field"><span>Leyenda retirada</span><select class="control" name="playerUid">${retiredLegends.map(p=>`<option value="${escape(p.playerUid)}">${escape(p.name)}</option>`).join('')}</select></label>
        <label class="field"><span>Dorsal (0–99)</span><input class="control" type="number" name="number" min="0" max="99" value="24" required></label>
        <button type="submit" class="button primary">Retirar número</button>
      </form>`:''}
    </section>
    <section class="card">
      <h3 class="section-title">Récords Históricos LIDOM (Referencia Real)</h3>
      <div class="awards-gallery">${LIDOM_HISTORICAL_RECORDS.map(r=>`<article class="award-card">
        <span class="award-label">${escape(r.label)}</span>
        <strong>${escape(r.holder)} · ${r.value}</strong>
        <p class="small">${escape(r.note)}</p>
      </article>`).join('')}</div>
    </section>
    <section class="card">
      <h3 class="section-title">Líderes Históricos de tu Carrera</h3>
      <div class="stats-modern-table-wrap"><table class="stats-modern-table" aria-label="Líderes históricos de bateo">
        <thead><tr><th scope="col">Bateador</th><th scope="col">J</th><th scope="col">H</th><th scope="col">2B</th><th scope="col">HR</th><th scope="col">CE</th><th scope="col">BR</th></tr></thead>
        <tbody>${leaders.batting.slice(0,10).map(b=>`<tr><th scope="row">${escape(b.name)}</th><td>${b.GP}</td><td><strong>${b.H}</strong></td><td>${b.doubles}</td><td>${b.HR}</td><td>${b.RBI}</td><td>${b.SB}</td></tr>`).join('')||'<tr><td colspan="7">Sin estadísticas acumuladas todavía.</td></tr>'}</tbody>
      </table></div>
      <div class="stats-modern-table-wrap" style="margin-top:12px"><table class="stats-modern-table" aria-label="Líderes históricos de pitcheo">
        <thead><tr><th scope="col">Lanzador</th><th scope="col">J</th><th scope="col">G-P</th><th scope="col">SV</th><th scope="col">K</th><th scope="col">IP</th></tr></thead>
        <tbody>${leaders.pitching.slice(0,10).map(p=>`<tr><th scope="row">${escape(p.name)}</th><td>${p.GP}</td><td>${p.W}-${p.L}</td><td>${p.SV}</td><td><strong>${p.SO}</strong></td><td>${innings(p.outs)}</td></tr>`).join('')||'<tr><td colspan="6">Sin estadísticas de pitcheo acumuladas todavía.</td></tr>'}</tbody>
      </table></div>
    </section>
  </div>`;
}

export function renderCareerStats(career,stats,filters,escape,history,logos={},photos={}){
  if(!career)return '<section class="card"><p class="empty">Abre o crea una carrera para consultar sus estadísticas.</p></section>';
  const active=career.universe.seasonLabel;
  const archives=(career.universe.calendarArchive??[]).map(item=>item.seasonLabel).reverse();
  const order=filters.sort||(filters.kind==='batting'?'H':'outs');
  const scope=['teams','awards','hof'].includes(filters.scope)?filters.scope:'players';
  return `<div class="stack">${renderChampionshipHistory(history,career.teams,logos,escape)}<section class="card" aria-label="Estadísticas de temporada">
    <div class="stats-topbar">
      <div class="button-row">
        <button class="button ghost" type="button" id="career-records-open" data-act="career-records">Récords históricos</button>
      </div>
      <div class="stats-scope-toggle" role="group" aria-label="Cambiar vista de estadísticas">
        <button type="button" class="stats-scope-btn" data-act="stats-scope" data-id="players" aria-pressed="${scope==='players'}">Jugadores</button>
        <button type="button" class="stats-scope-btn" data-act="stats-scope" data-id="teams" aria-pressed="${scope==='teams'}">Equipos</button>
        <button type="button" class="stats-scope-btn" data-act="stats-scope" data-id="awards" aria-pressed="${scope==='awards'}">Premios e Historial</button>
        <button type="button" class="stats-scope-btn" data-act="stats-scope" data-id="hof" aria-pressed="${scope==='hof'}">Salón de la Fama</button>
      </div>
    </div>
    ${scope==='awards'?renderAwardsHistory(career,logos,escape):scope==='hof'?renderHallOfFameSection(career,logos,escape):`<div class="filters">
      <label class="field"><span>Temporada</span><select class="control" id="career-stats-season">${option('',active+' · actual',filters.season,escape)}
        ${archives.map(label=>option(label,label+' · archivada',filters.season,escape)).join('')}</select></label>
      <label class="field"><span>Fase</span><select class="control" id="career-stats-phase">
        ${Object.entries(careerStatPhases).map(([key,label])=>option(key,label,filters.phase,escape)).join('')}</select></label>
      ${scope==='players'?`<label class="field"><span>Franquicia</span><select class="control" id="career-stats-team">${option('','Todos los equipos',filters.team,escape)}
        ${Object.values(career.teams).map(team=>option(team.teamUid,team.name,filters.team,escape)).join('')}</select></label>`:''}
      <label class="field"><span>Categoría</span><select class="control" id="career-stats-kind">
        ${option('batting','Bateo',filters.kind,escape)}${option('pitching','Pitcheo',filters.kind,escape)}</select></label>
      <label class="field"><span>Ordenar por</span><select class="control" id="career-stats-sort">
        ${columns[filters.kind].map(([key])=>option(key,labels[key],order,escape)).join('')}</select></label>
      ${scope==='players'?`<label class="field"><span>Buscar jugador</span><input class="control" type="search" id="career-stats-query" value="${escape(filters.query)}"></label>`:''}
    </div>
    <div id="career-stats-results">${renderCareerStatRows(stats,career.teams,filters,escape,logos,photos)}</div>`}
  </section></div>`;
}
