import {seasonYear} from './calendar-seasons.js';
import {careerSeasonStats} from './career-season-stats.js';
import {franchiseEconomics} from './sponsors.js';

export const MLB_PERMISSIONS_MODES=Object.freeze(['standard','strict','off']);
export const MLB_PERMISSION_MODE_LABELS=Object.freeze({
  standard:'Estándar LIDOM (escalonado)',
  strict:'Estricto MLB (topes reducidos)',
  off:'Sin paradas MLB'
});

const ELIGIBLE_LEVELS=new Set(['MLB','AAA','AA','A+/A','A+','A','ROOKIE']);

function hashSeed(str){
  let h=2166136261;
  for(let i=0;i<str.length;i++){
    h=Math.imul(h^str.charCodeAt(i),16777619);
  }
  return (h>>>0)||1;
}

function normalizeLevel(raw){
  const text=String(raw??'').trim().toUpperCase();
  if(!text)return '';
  if(text==='MLB'||text.includes('GRANDES LIGAS'))return 'MLB';
  if(text==='AAA'||text.includes('TRIPLE'))return 'AAA';
  if(text==='AA'||text.includes('DOBLE'))return 'AA';
  if(text.includes('CLASE A')||text==='A+'||text==='A'||text==='A+/A')return 'A+/A';
  if(text==='ROOKIE')return 'Rookie';
  return text;
}

export function mlbPermissionsMode(career){
  const mode=career?.universe?.mlbPermissionsMode;
  return MLB_PERMISSIONS_MODES.includes(mode)?mode:'standard';
}

export function playerMlbPermissionSpec(career,player,season=career?.universe?.seasonLabel){
  const mode=mlbPermissionsMode(career);
  if(mode==='off'||!player)return null;
  const level=normalizeLevel(player.nivelSistemaMLB??player.level??player.mlbLevel);
  if(!ELIGIBLE_LEVELS.has(level))return null;
  if(player.esImportado&&!player.parentOrg)return null;

  const y=seasonYear(season)??2026;
  const seed=hashSeed(`${player.playerUid}:${y}:${level}`);
  const roll=seed%100;

  // Calibración escalonada: no todos los afiliados tienen tope restrictivo
  // AAA: ~45% con tope amplio; AA/A+: ~65% con tope de carga; MLB: ~70% con ventana o carga
  if(level==='AAA'&&roll>=45)return null;
  if((level==='AA'||level==='A+/A'||level==='Rookie')&&roll>=65)return null;
  if(level==='MLB'&&roll>=72)return null;

  const isPitcher=player.type==='P'||player.listedPosition==='P';
  const isStarter=isPitcher&&player.legacyRatings?.role==='SP';
  const strictScale=mode==='strict'?0.82:1;

  // Extensiones aprobadas previamente por el club
  const teamUid=Object.keys(career?.teams??{}).find(uid=>career.teams[uid]?.candidatePlayerUids?.includes(player.playerUid));
  const ext=teamUid?(career?.teams?.[teamUid]?.mlbPermissionExtensions?.[player.playerUid]??null):null;
  const extraIp=Number(ext?.extraIp??0);
  const extraPa=Number(ext?.extraPa??0);
  const extraDays=Number(ext?.extraDays??0);

  if(isPitcher){
    let baseIp;
    if(level==='MLB')baseIp=isStarter?(22+(seed%12)):(14+(seed%9));
    else if(level==='AAA')baseIp=isStarter?(36+(seed%15)):(22+(seed%11));
    else baseIp=isStarter?(26+(seed%15)):(16+(seed%10));
    const maxIp=Math.max(10,Math.round(baseIp*strictScale)+extraIp);
    return {
      kind:'IP',
      level,
      parentOrg:player.parentOrg||'Organización MLB',
      limit:maxIp,
      unit:'IP',
      extended:extraIp>0,
      extensionRequested:Boolean(ext?.requested)
    };
  }

  // Bateadores: alternar entre tope de PA y fecha escalonada para que no paren todos el mismo día
  if(level==='MLB'&&roll<30){
    const dayOffset=18+(seed%34)+extraDays; // ventana escalonada entre ~3 nov y ~10 dic
    const baseStart=`${y}-10-16`;
    const limitDate=new Date(Date.parse(baseStart+'T00:00:00Z')+dayOffset*86400000).toISOString().slice(0,10);
    return {
      kind:'DATE',
      level,
      parentOrg:player.parentOrg||'Organización MLB',
      limitDate,
      unit:'Fecha',
      extended:extraDays>0,
      extensionRequested:Boolean(ext?.requested)
    };
  }

  let basePa;
  if(level==='MLB')basePa=85+(seed%45);
  else if(level==='AAA')basePa=160+(seed%55);
  else basePa=105+(seed%60);
  const maxPa=Math.max(40,Math.round(basePa*strictScale)+extraPa);
  return {
    kind:'PA',
    level,
    parentOrg:player.parentOrg||'Organización MLB',
    limit:maxPa,
    unit:'PA',
    extended:extraPa>0,
    extensionRequested:Boolean(ext?.requested)
  };
}

export function playerMlbPermissionUsage(career,playerUid,date=''){
  const player=career?.players?.[playerUid];
  const spec=playerMlbPermissionSpec(career,player);
  if(!spec)return null;

  if(spec.kind==='DATE'){
    const currentDate=date||career?.universe?.currentDate||'';
    const shutdown=Boolean(currentDate&&currentDate>=spec.limitDate);
    const daysLeft=currentDate
      ?Math.round((Date.parse(spec.limitDate+'T00:00:00Z')-Date.parse(currentDate+'T00:00:00Z'))/86400000)
      :null;
    const warning=!shutdown&&daysLeft!==null&&daysLeft<=7;
    return {
      ...spec,
      used:currentDate,
      remaining:daysLeft,
      pct:shutdown?100:warning?85:35,
      warning,
      shutdown,
      summaryLabel:shutdown
        ?`Parada MLB (${spec.parentOrg} · venció ${spec.limitDate})`
        :`Permiso hasta ${spec.limitDate} (${spec.parentOrg})`
    };
  }

  let used=0;
  if(career?.universe?.games?.length){
    const stats=careerSeasonStats(career,{season:career?.universe?.seasonLabel});
    if(spec.kind==='IP'){
      const p=stats.pitching.find(r=>r.playerUid===playerUid);
      used=Number(((p?.outs??0)/3).toFixed(1));
    }else{
      const b=stats.batting.find(r=>r.playerUid===playerUid);
      used=Number(b?.PA??0);
    }
  }
  const pct=Math.min(100,Math.round((used/Math.max(1,spec.limit))*100));
  const shutdown=used>=spec.limit;
  const warning=!shutdown&&pct>=80;
  const remaining=Math.max(0,Number((spec.limit-used).toFixed(1)));
  return {
    ...spec,
    used,
    remaining,
    pct,
    warning,
    shutdown,
    summaryLabel:shutdown
      ?`Parada MLB (${used}/${spec.limit} ${spec.unit} · ${spec.parentOrg})`
      :`${used}/${spec.limit} ${spec.unit} (${spec.parentOrg})`
  };
}

export function teamMlbPermissionSummary(career,teamUid=career?.manager?.currentTeamUid,date=''){
  const team=career?.teams?.[teamUid];
  if(!team)return [];
  const rows=[];
  for(const uid of team.candidatePlayerUids??[]){
    const player=career.players?.[uid];
    if(!player||player.retired)continue;
    const status=playerMlbPermissionUsage(career,uid,date);
    if(!status)continue;
    rows.push({
      playerUid:uid,
      name:player.name,
      position:player.listedPosition,
      ...status
    });
  }
  return rows.sort((a,b)=>(b.shutdown-a.shutdown)||(b.warning-a.warning)||(b.pct-a.pct)||a.name.localeCompare(b.name,'es'));
}

export function requestMlbPermissionExtension(career,playerUid){
  const teamUid=career?.manager?.currentTeamUid;
  const team=career?.teams?.[teamUid];
  const player=career?.players?.[playerUid];
  if(!team||!player||!team.candidatePlayerUids?.includes(playerUid)){
    throw Error('El jugador no pertenece a la franquicia activa.');
  }
  const current=playerMlbPermissionUsage(career,playerUid);
  if(!current)throw Error('Este jugador no tiene restricción MLB activa.');
  const existing=team.mlbPermissionExtensions?.[playerUid];
  if(existing?.requested)throw Error(`Ya se gestionó una solicitud de prórroga para ${player.name} esta temporada.`);

  const prestige=franchiseEconomics(teamUid)?.prestige??78;
  const moral=Number.isFinite(player.moral)?player.moral:68;
  const seed=hashSeed(`ext:${career.careerUid}:${playerUid}:${career.universe?.seasonLabel}`);
  const chance=Math.min(88,Math.max(32,40+Math.round((prestige-75)*1.4)+Math.round((moral-65)*0.5)));
  const approved=(seed%100)<chance;

  const grant=approved
    ?(current.kind==='IP'?{extraIp:8}:current.kind==='PA'?{extraPa:35}:{extraDays:12})
    :{};

  const nextTeam={
    ...team,
    mlbPermissionExtensions:{
      ...(team.mlbPermissionExtensions??{}),
      [playerUid]:{
        requested:true,
        approved,
        ...grant
      }
    }
  };
  const nextCareer={
    ...career,
    teams:{...career.teams,[teamUid]:nextTeam}
  };
  const msg=approved
    ?`${current.parentOrg} aprobó la prórroga para ${player.name} (${current.kind==='IP'?'+8 IP':current.kind==='PA'?'+35 PA':'+12 días'}).`
    :`${current.parentOrg} denegó la prórroga para ${player.name}; se mantiene el límite original.`;
  return {career:nextCareer,approved,message:msg};
}
