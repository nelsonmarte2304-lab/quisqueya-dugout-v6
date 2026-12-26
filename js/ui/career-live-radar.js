import {effectiveBattingSide,playerHandedness} from '../league/player-bt-positions.js';
import {officialRating} from '../engine/career-attributes-official.js';
import {stadiumById} from '../league/stadiums.js';
import {applyFormationToDefenderHome,normalizeFormationSetup} from '../engine/defensive-positioning.js';

const RADAR_SPEED_KEY='quisqueya.live-radar-speed.v1';

export const RADAR_WIDTH=800;
export const RADAR_HEIGHT=600;

export const RADAR_SPEEDS=Object.freeze({
  normal:{id:'normal',label:'Normal',scale:1},
  fast:{id:'fast',label:'Rápida',scale:0.5},
  instant:{id:'instant',label:'Instantánea',scale:0}
});

export const TEAM_PALETTES=Object.freeze({
  team_licey:{primary:'#1d4ed8',secondary:'#93c5fd',text:'#ffffff',short:'LIC'},
  team_aguilas:{primary:'#f59e0b',secondary:'#fef08a',text:'#1c1002',short:'AC'},
  team_escogido:{primary:'#dc2626',secondary:'#fca5a5',text:'#ffffff',short:'ESC'},
  team_estrellas:{primary:'#059669',secondary:'#6ee7b7',text:'#ffffff',short:'EO'},
  team_gigantes:{primary:'#991b1b',secondary:'#fbbf24',text:'#ffffff',short:'GIG'},
  team_toros:{primary:'#ea580c',secondary:'#fde047',text:'#ffffff',short:'TOR'}
});

const DEFAULT_DEFENSE_PALETTE={primary:'#2563eb',secondary:'#93c5fd',text:'#ffffff',short:'DEF'};
const DEFAULT_OFFENSE_PALETTE={primary:'#f97316',secondary:'#fed7aa',text:'#ffffff',short:'BAT'};

export const ROLES=Object.freeze(['P','C','1B','2B','3B','SS','LF','CF','RF']);
const BASE_KEYS=Object.freeze(['first','second','third']);
const BASE_ORDER=Object.freeze(['home','first','second','third']);
const BY_NUMBER={1:'P',2:'C',3:'1B',4:'2B',5:'3B',6:'SS',7:'LF',8:'CF',9:'RF'};

export const BASE_POINTS=Object.freeze({
  home:{x:400,y:526},
  first:{x:520,y:406},
  second:{x:400,y:286},
  third:{x:280,y:406},
  mound:{x:400,y:414},
  batterBox:{x:364,y:522},
  batterBoxRight:{x:364,y:522},
  batterBoxLeft:{x:436,y:522},
  backstop:{x:416,y:576}
});

export function batterBoxPoint(battingHand){
  return battingHand==='Z'?BASE_POINTS.batterBoxLeft:BASE_POINTS.batterBoxRight;
}

export const DEFENDER_HOME=Object.freeze({
  P:{x:400,y:412},
  C:{x:400,y:558},
  '1B':{x:554,y:366},
  '2B':{x:468,y:302},
  SS:{x:332,y:302},
  '3B':{x:246,y:366},
  LF:{x:200,y:210},
  CF:{x:400,y:144},
  RF:{x:600,y:210}
});

export const DUGOUT_POINTS=Object.freeze({
  away:{x:266,y:472,angle:Math.PI/4,side:'away'},
  home:{x:534,y:472,angle:-Math.PI/4,side:'home'}
});

export const DUGOUT_SLOTS=Object.freeze({
  left:DUGOUT_POINTS.away,
  right:DUGOUT_POINTS.home
});

export function resolveDugoutSides(match,stadiumId='quisqueya'){
  const homeUid=match?.teams?.home?.teamUid;
  const awayUid=match?.teams?.away?.teamUid;
  if(stadiumId==='quisqueya'&&(homeUid==='team_licey'||awayUid==='team_escogido')){
    return {leftSide:'home',rightSide:'away',home:'left',away:'right'};
  }
  return {leftSide:'away',rightSide:'home',home:'right',away:'left'};
}

export function stadiumHasOutfieldStands(stadiumId){
  return stadiumId==='cibao';
}

export const STADIUM_BULLPEN_LAYOUTS=Object.freeze({
  quisqueya:{
    label:'Bullpen Quisqueya',
    away:{
      angle:Math.PI/4,
      mounds:[
        {slot:1,x:86,y:274,plateX:118,plateY:306,angle:Math.PI/4},
        {slot:2,x:64,y:296,plateX:96,plateY:328,angle:Math.PI/4}
      ]
    },
    home:{
      angle:-Math.PI/4,
      mounds:[
        {slot:1,x:714,y:274,plateX:682,plateY:306,angle:-Math.PI/4},
        {slot:2,x:736,y:296,plateX:704,plateY:328,angle:-Math.PI/4}
      ]
    }
  },
  cibao:{
    label:'Bullpen Cibao',
    away:{
      angle:Math.PI/4,
      mounds:[
        {slot:1,x:88,y:278,plateX:120,plateY:310,angle:Math.PI/4},
        {slot:2,x:66,y:300,plateX:98,plateY:332,angle:Math.PI/4}
      ]
    },
    home:{
      angle:-Math.PI/4,
      mounds:[
        {slot:1,x:712,y:278,plateX:680,plateY:310,angle:-Math.PI/4},
        {slot:2,x:734,y:300,plateX:702,plateY:332,angle:-Math.PI/4}
      ]
    }
  },
  'tetelo-vargas':{
    label:'Bullpen Tetelo',
    away:{
      angle:Math.PI/4,
      mounds:[
        {slot:1,x:92,y:284,plateX:124,plateY:316,angle:Math.PI/4},
        {slot:2,x:70,y:306,plateX:102,plateY:338,angle:Math.PI/4}
      ]
    },
    home:{
      angle:-Math.PI/4,
      mounds:[
        {slot:1,x:708,y:284,plateX:676,plateY:316,angle:-Math.PI/4},
        {slot:2,x:730,y:306,plateX:698,plateY:338,angle:-Math.PI/4}
      ]
    }
  },
  'julian-javier':{
    label:'Bullpen Julián Javier',
    away:{
      angle:Math.PI/4,
      mounds:[
        {slot:1,x:90,y:280,plateX:122,plateY:312,angle:Math.PI/4},
        {slot:2,x:68,y:302,plateX:100,plateY:334,angle:Math.PI/4}
      ]
    },
    home:{
      angle:-Math.PI/4,
      mounds:[
        {slot:1,x:710,y:280,plateX:678,plateY:312,angle:-Math.PI/4},
        {slot:2,x:732,y:302,plateX:700,plateY:334,angle:-Math.PI/4}
      ]
    }
  },
  'francisco-micheli':{
    label:'Bullpen Micheli',
    away:{
      angle:Math.PI/4,
      mounds:[
        {slot:1,x:94,y:286,plateX:126,plateY:318,angle:Math.PI/4},
        {slot:2,x:72,y:308,plateX:104,plateY:340,angle:Math.PI/4}
      ]
    },
    home:{
      angle:-Math.PI/4,
      mounds:[
        {slot:1,x:706,y:286,plateX:674,plateY:318,angle:-Math.PI/4},
        {slot:2,x:728,y:308,plateX:696,plateY:340,angle:-Math.PI/4}
      ]
    }
  }
});

const FENCE_LEFT={x:68,y:194};
const FENCE_CTRL={x:400,y:-62};
const FENCE_RIGHT={x:732,y:194};

const CAUGHT_IN_AIR=new Set(['FLY_OUT','LINE_OUT','LINE_DOUBLE_PLAY','SAC_FLY','INFIELD_FLY']);
const HIT_OUTCOMES=new Set(['SINGLE','DOUBLE','TRIPLE','HOME_RUN']);
const PARTICLES=new Set(['de','la','del','los','las','san','van','von','mc']);
const SUFFIXES=new Set(['jr','jr.','sr','sr.','ii','iii','iv']);

const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const lerpPt=(a,b,t)=>({x:lerp(a.x,b.x,t),y:lerp(a.y,b.y,t)});
const easeOutCubic=t=>1-Math.pow(1-clamp(t,0,1),3);
const easeInOutQuad=t=>{const x=clamp(t,0,1);return x<0.5?2*x*x:1-Math.pow(-2*x+2,2)/2;};
const dist=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);

function quadPoint(p0,p1,p2,t){
  const u=1-t;
  return {x:u*u*p0.x+2*u*t*p1.x+t*t*p2.x,y:u*u*p0.y+2*u*t*p1.y+t*t*p2.y};
}

export function shortSurname(fullName){
  const raw=String(fullName??'').trim();
  if(!raw)return 'Jugador';
  const parts=raw.split(/\s+/).filter(Boolean);
  while(parts.length>1&&SUFFIXES.has(parts.at(-1).toLowerCase()))parts.pop();
  if(parts.length===1)return parts[0].length>13?parts[0].slice(0,12)+'…':parts[0];
  let idx=parts.length-1;
  if(parts.length>=3&&PARTICLES.has(parts[idx-1].toLowerCase())){
    idx=idx-1;
    if(idx>=2&&PARTICLES.has(parts[idx-1].toLowerCase()))idx=idx-1;
  }
  const surname=parts.slice(idx).join(' ');
  return surname.length>13?surname.slice(0,12)+'…':surname;
}

export function readLiveRadarSpeed(){
  try{
    const saved=globalThis.window?.localStorage?.getItem(RADAR_SPEED_KEY);
    return saved&&Object.hasOwn(RADAR_SPEEDS,saved)?saved:'normal';
  }catch{return 'normal';}
}

export function saveLiveRadarSpeed(speed){
  try{
    if(Object.hasOwn(RADAR_SPEEDS,speed))globalThis.window?.localStorage?.setItem(RADAR_SPEED_KEY,speed);
  }catch{}
}

function teamPalette(teamUid,fallback){
  return TEAM_PALETTES[teamUid]??fallback;
}

function buildAlignmentForSides(match,battingSide,fieldingSide,nameFn,overrideBatterUid=null,defensiveFormation=null){
  const fieldingTeam=match.teams[fieldingSide];
  const battingTeam=match.teams[battingSide];
  const byPos=new Map();
  for(const player of fieldingTeam.lineup){
    if(player.position&&!byPos.has(player.position))byPos.set(player.position,player);
  }
  const activePitcherUid=match.activePitchers[fieldingSide];
  const formationHomes=applyFormationToDefenderHome(DEFENDER_HOME,defensiveFormation);
  const defenders=ROLES.map(role=>{
    if(role==='P'){
      const pName=nameFn(activePitcherUid);
      return {role,playerUid:activePitcherUid,name:pName,surname:shortSurname(pName),homePos:{...formationHomes.P}};
    }
    const p=byPos.get(role);
    const pUid=p?.playerUid??`${fieldingSide}_${role}`;
    const pName=p?.name??(p?nameFn(p.playerUid):role);
    return {role,playerUid:pUid,name:pName,surname:shortSurname(pName),homePos:{...formationHomes[role]}};
  });
  const lineup=battingTeam.lineup;
  let orderIdx=match.battingOrderIndex[battingSide]??0;
  let batter=lineup[orderIdx];
  if(overrideBatterUid){
    const foundIdx=lineup.findIndex(p=>p.playerUid===overrideBatterUid);
    if(foundIdx>=0){orderIdx=foundIdx;batter=lineup[foundIdx];}
    else batter={playerUid:overrideBatterUid,name:nameFn(overrideBatterUid)};
  }
  const batterName=batter?.name??nameFn(batter?.playerUid);
  const pitcherObj=fieldingTeam.pitchingStaff?.find(p=>p.playerUid===activePitcherUid)??activePitcherUid;
  const batterHand=playerHandedness(batter??batter?.playerUid);
  const pitcherHand=playerHandedness(pitcherObj);
  const battingHand=effectiveBattingSide(batterHand.bateo,pitcherHand.lanzamiento);
  return {
    defenders,
    batter:{
      playerUid:batter?.playerUid??'batter',
      name:batterName,
      surname:shortSurname(batterName),
      orderNumber:orderIdx+1,
      battingHand,
      boxPos:{...batterBoxPoint(battingHand)}
    },
    fieldingTeam:{
      teamUid:fieldingTeam.teamUid,
      name:fieldingTeam.name,
      palette:teamPalette(fieldingTeam.teamUid,DEFAULT_DEFENSE_PALETTE)
    },
    battingTeam:{
      teamUid:battingTeam.teamUid,
      name:battingTeam.name,
      palette:teamPalette(battingTeam.teamUid,DEFAULT_OFFENSE_PALETTE)
    }
  };
}

function buildRunnersMap(bases,battingLineup,nameFn){
  const runners=[];
  for(const base of BASE_KEYS){
    const r=bases?.[base];
    if(!r?.playerUid)continue;
    const idx=battingLineup.findIndex(p=>p.playerUid===r.playerUid);
    const rName=nameFn(r.playerUid);
    runners.push({
      base,
      playerUid:r.playerUid,
      name:rName,
      surname:shortSurname(rName),
      orderNumber:idx>=0?idx+1:null,
      speed:officialRating(r.playerUid,'VEL_RUN')??50
    });
  }
  return runners;
}

function buildBullpenSideMounds(layoutSide,slots,side,palette){
  return layoutSide.mounds.map((m,idx)=>{
    const entry=slots?.[idx]??null;
    return {
      slot:m.slot,
      side,
      x:m.x,
      y:m.y,
      plateX:m.plateX,
      plateY:m.plateY,
      angle:m.angle,
      palette,
      pitcher:entry?{
        playerUid:entry.playerUid,
        name:entry.name,
        surname:shortSurname(entry.name),
        temperature:entry.temperature,
        pct:entry.pct,
        status:entry.status,
        label:entry.label,
        tone:entry.tone
      }:null
    };
  });
}

export function buildSettledRadarState(match,nameFn,{bullpenWarmup=null,stadiumId='quisqueya',ownSide=null,defensiveFormation=null}={}){
  const battingSide=match.half==='TOP'?'away':'home';
  const fieldingSide=battingSide==='away'?'home':'away';
  const activeFormation=normalizeFormationSetup(defensiveFormation??match.defensiveFormation);
  const align=buildAlignmentForSides(match,battingSide,fieldingSide,nameFn,null,activeFormation);
  const runners=buildRunnersMap(match.bases,match.teams[battingSide].lineup,nameFn);
  const layout=STADIUM_BULLPEN_LAYOUTS[stadiumId]??STADIUM_BULLPEN_LAYOUTS.quisqueya;
  const resolvedOwnSide=ownSide??bullpenWarmup?.ownSide??'home';
  const homePalette=teamPalette(match.teams.home.teamUid,DEFAULT_DEFENSE_PALETTE);
  const awayPalette=teamPalette(match.teams.away.teamUid,DEFAULT_OFFENSE_PALETTE);
  const homeSlots=bullpenWarmup?.home?.slots??(resolvedOwnSide==='home'?bullpenWarmup?.slots:null)??[];
  const awaySlots=bullpenWarmup?.away?.slots??(resolvedOwnSide==='away'?bullpenWarmup?.slots:null)??[];
  const sideMap=resolveDugoutSides(match,stadiumId);
  const homeLayout=sideMap.home==='left'?layout.away:layout.home;
  const awayLayout=sideMap.away==='left'?layout.away:layout.home;
  const homeMounds=buildBullpenSideMounds(homeLayout,homeSlots,'home',homePalette);
  const awayMounds=buildBullpenSideMounds(awayLayout,awaySlots,'away',awayPalette);
  const bullpenMounds=resolvedOwnSide==='away'?awayMounds:homeMounds;
  const opponentBullpenMounds=resolvedOwnSide==='away'?homeMounds:awayMounds;
  const stadium=stadiumById(stadiumId);
  const homeDugoutPt=sideMap.home==='left'?DUGOUT_SLOTS.left:DUGOUT_SLOTS.right;
  const awayDugoutPt=sideMap.away==='left'?DUGOUT_SLOTS.left:DUGOUT_SLOTS.right;
  return {
    ...align,
    defensiveFormation:activeFormation,
    runners,
    stadiumId,
    ownSide:resolvedOwnSide,
    dugoutSides:sideMap,
    bullpenMounds,
    opponentBullpenMounds,
    allBullpens:{home:homeMounds,away:awayMounds},
    dugouts:{
      away:{...awayDugoutPt,side:'away',benchSide:sideMap.away,teamUid:match.teams.away.teamUid,palette:awayPalette},
      home:{...homeDugoutPt,side:'home',benchSide:sideMap.home,teamUid:match.teams.home.teamUid,palette:homePalette}
    },
    stadiumFeatures:{
      stadiumId,
      outfieldStands:stadiumHasOutfieldStands(stadiumId),
      dimensions:stadium?.dimensions??{leftField:335,centerField:411,rightField:335}
    },
    attendancePct:Math.max(15,Math.min(100,Number(match.careerBoxOffice?.occupancyPct??68))),
    crowdPalette:homePalette,
    inning:match.inning,
    half:match.half,
    outs:match.outs,
    count:match.count?{...match.count}:{balls:0,strikes:0},
    status:match.status
  };
}

export function captureRadarSnapshot(match,nameFn){
  return {
    eventsLength:match.events.length,
    inning:match.inning,
    half:match.half,
    outs:match.outs,
    bases:structuredClone(match.bases),
    settled:buildSettledRadarState(match,nameFn)
  };
}

function applyEventToBases(bases,ev){
  if(ev.type==='HALF_STARTED')return {first:null,second:null,third:null};
  if(ev.type==='AUTOMATIC_RUNNER_PLACED'){
    return {...bases,second:{playerUid:ev.runnerUid}};
  }
  if(ev.type==='CAREER_PLAYER_SUBSTITUTED'&&ev.kind==='PR'&&ev.base){
    return {...bases,[ev.base]:bases[ev.base]?{...bases[ev.base],playerUid:ev.toUid}:{playerUid:ev.toUid}};
  }
  if(ev.type==='CAREER_RUNNER_ADVANCE'||ev.type==='RUNNER_EVENT'){
    if(ev.outcome==='ADVANCE_ON_WILD_PITCH'||ev.outcome==='ADVANCE_ON_PASSED_BALL'){
      if(Array.isArray(ev.moved)||Array.isArray(ev.held)){
        const next={first:null,second:null,third:null};
        for(const m of ev.moved??[])if(m.to!=='home')next[m.to]={playerUid:m.runnerUid};
        for(const h of ev.held??[])next[h.base]={playerUid:h.runnerUid};
        return next;
      }
      return {first:null,second:bases.first??null,third:bases.second??null};
    }
    if(ev.from&&ev.to){
      const next={...bases};
      const runner=next[ev.from];
      next[ev.from]=null;
      if(!ev.outcome?.startsWith('CAUGHT_STEALING')&&ev.to!=='home')next[ev.to]=runner??{playerUid:ev.runnerUid};
      return next;
    }
  }
  if(ev.type==='BATTER_AWARDED_FIRST'){
    const next={...bases};
    if(bases.first){
      if(bases.second)next.third=bases.second;
      next.second=bases.first;
    }
    next.first={playerUid:ev.batterUid};
    return next;
  }
  return bases;
}

function resolveMissedInfielder(event){
  const c=event.contact??{};
  return c.careerGroundFielder?.position??({LEFT:'3B',CENTER:'SS',RIGHT:'2B'}[c.sector]??'SS');
}

function resolveErrorType(event,onGround){
  const detail=event.contact?.errorDetail;
  if(detail==='THROWING_ERROR'||detail==='GROUND_BOBBLE'||detail==='DROPPED_FLY')return detail;
  const seq=Number.isFinite(event.sequence)?Math.abs(event.sequence):1;
  if(!onGround)return seq%4===0?'THROWING_ERROR':'DROPPED_FLY';
  return seq%2===0?'THROWING_ERROR':'GROUND_BOBBLE';
}

function resolveBattedPoints(event,primaryRole){
  const c=event.contact??{};
  const outcome=event.outcome;
  const sector=c.sector??'CENTER';
  const seq=Number.isFinite(event.sequence)?event.sequence:1;
  const jitter=((seq%3)-1)*6;
  const alt=seq%2;
  const homeRun=outcome==='HOME_RUN';
  const isHit=HIT_OUTCOMES.has(outcome);
  const isInfieldHit=outcome==='SINGLE'&&(c.playVariant==='INFIELD_HIT'||!!c.bunt);
  const caught=CAUGHT_IN_AIR.has(outcome);
  const onGround=c.trajectory==='GROUND'||['GROUND_OUT','DOUBLE_PLAY','TRIPLE_PLAY','FIELDERS_CHOICE','SAC_BUNT'].includes(outcome);

  if(homeRun){
    const hrTargets={
      LEFT:{x:148+jitter*1.5,y:68-Math.abs(jitter)*0.4},
      CENTER:{x:400+jitter*2,y:28+Math.abs(jitter)*0.3},
      RIGHT:{x:652+jitter*1.5,y:68-Math.abs(jitter)*0.4}
    };
    const pt=hrTargets[sector]??hrTargets.CENTER;
    return {landingPt:pt,pickupPt:pt,hasBounce:false};
  }

  if(c.bunt){
    const rolePos=DEFENDER_HOME[primaryRole]??DEFENDER_HOME.P;
    const landingPt=lerpPt(BASE_POINTS.home,rolePos,isHit?0.38:0.44);
    const pickupPt=isHit?lerpPt(BASE_POINTS.home,rolePos,0.46):landingPt;
    return {landingPt,pickupPt,hasBounce:isHit};
  }

  if(outcome==='FIELDING_ERROR'){
    const errorType=resolveErrorType(event,onGround);
    const spot=DEFENDER_HOME[primaryRole]??DEFENDER_HOME.SS;
    const landingPt={x:clamp(spot.x+jitter,120,680),y:clamp(spot.y,115,540)};
    if(errorType==='THROWING_ERROR'){
      // Clean field directly at the defender; error happens on the wild throw
      return {landingPt,pickupPt:{...landingPt},hasBounce:false,errorType};
    }
    const dirX=landingPt.x-BASE_POINTS.home.x;
    const dirY=landingPt.y-BASE_POINTS.home.y;
    const len=Math.hypot(dirX,dirY)||1;
    const nx=dirX/len,ny=dirY/len;
    const perpX=-ny,perpY=nx;
    const sideSign=alt===0?1:-1;
    if(errorType==='DROPPED_FLY'){
      // Ball pops straight out of the glove: short drop 16-24 px beside the fielder
      const dropDist=18+(Math.abs(seq)%7);
      const pickupPt={
        x:clamp(landingPt.x+perpX*dropDist*sideSign+nx*6,95,705),
        y:clamp(landingPt.y+perpY*dropDist*sideSign+ny*6,95,550)
      };
      return {landingPt,pickupPt,hasBounce:true,errorType};
    }
    // GROUND_BOBBLE: hits the glove at landingPt and deflects 28-42 px behind/aside
    const deflDist=28+(Math.abs(seq)%15);
    const latDist=sideSign*(12+(Math.abs(seq)%9));
    const pickupPt={
      x:clamp(landingPt.x+nx*deflDist+perpX*latDist,90,710),
      y:clamp(landingPt.y+ny*deflDist+perpY*latDist,90,555)
    };
    return {landingPt,pickupPt,hasBounce:true,errorType};
  }

  if(isInfieldHit){
    const spot=DEFENDER_HOME[primaryRole]??DEFENDER_HOME.SS;
    const landingPt=lerpPt(BASE_POINTS.home,spot,0.72);
    const pickupPt=lerpPt(BASE_POINTS.home,spot,0.94);
    return {landingPt,pickupPt,hasBounce:true};
  }

  if(onGround){
    if(isHit){
      const holes={
        LEFT:{landing:{x:242+jitter,y:266},pickup:{x:220+jitter,y:236}},
        CENTER:{landing:{x:400+jitter*1.5,y:234},pickup:{x:400+jitter*1.5,y:196}},
        RIGHT:{landing:{x:558+jitter,y:266},pickup:{x:580+jitter,y:236}}
      };
      const h=holes[sector]??holes.CENTER;
      return {landingPt:h.landing,pickupPt:h.pickup,hasBounce:true};
    }
    const baseSpot=DEFENDER_HOME[primaryRole]??DEFENDER_HOME.SS;
    const pt={
      x:clamp(baseSpot.x+jitter*1.4,165,635),
      y:clamp(baseSpot.y+(seq%2===0?14:-10),275,545)
    };
    return {landingPt:pt,pickupPt:pt,hasBounce:false};
  }

  if(outcome==='INFIELD_FLY'){
    const spot=DEFENDER_HOME[primaryRole]??DEFENDER_HOME.SS;
    const pt={x:spot.x+jitter*0.8,y:spot.y+18};
    return {landingPt:pt,pickupPt:pt,hasBounce:false};
  }

  if(caught||!isHit){
    const spot=DEFENDER_HOME[primaryRole]??DEFENDER_HOME.CF;
    const pt={
      x:clamp(spot.x+jitter*1.8,110,690),
      y:clamp(spot.y+(seq%3-1)*14,102,480)
    };
    return {landingPt:pt,pickupPt:pt,hasBounce:false};
  }

  if(outcome==='TRIPLE'){
    const triples={
      LEFT:[{landing:{x:108,y:194+jitter*0.5},pickup:{x:86,y:176+jitter*0.5}}],
      CENTER:[
        {landing:{x:286+jitter,y:98},pickup:{x:266+jitter,y:78}},
        {landing:{x:514+jitter,y:98},pickup:{x:534+jitter,y:78}}
      ],
      RIGHT:[{landing:{x:692,y:194+jitter*0.5},pickup:{x:714,y:176+jitter*0.5}}]
    };
    const pool=triples[sector]??triples.CENTER;
    const chosen=pool[alt%pool.length];
    return {landingPt:chosen.landing,pickupPt:chosen.pickup,hasBounce:true};
  }

  if(outcome==='DOUBLE'){
    const doubles={
      LEFT:[
        {landing:{x:118,y:208+jitter*0.6},pickup:{x:98,y:184+jitter*0.6}},
        {landing:{x:288+jitter,y:134},pickup:{x:274+jitter,y:102}}
      ],
      CENTER:[
        {landing:{x:312+jitter,y:108},pickup:{x:300+jitter,y:80}},
        {landing:{x:488+jitter,y:108},pickup:{x:500+jitter,y:80}}
      ],
      RIGHT:[
        {landing:{x:682,y:208+jitter*0.6},pickup:{x:702,y:184+jitter*0.6}},
        {landing:{x:512+jitter,y:134},pickup:{x:526+jitter,y:102}}
      ]
    };
    const pool=doubles[sector]??doubles.CENTER;
    const chosen=pool[alt%pool.length];
    return {landingPt:chosen.landing,pickupPt:chosen.pickup,hasBounce:true};
  }

  // Air / line SINGLE in open grass/gaps
  const singles={
    LEFT:[
      {landing:{x:142,y:268+jitter*0.7},pickup:{x:124,y:242+jitter*0.7}},
      {landing:{x:286+jitter,y:224},pickup:{x:274+jitter,y:196}}
    ],
    CENTER:[
      {landing:{x:334+jitter,y:216},pickup:{x:324+jitter,y:186}},
      {landing:{x:466+jitter,y:216},pickup:{x:476+jitter,y:186}}
    ],
    RIGHT:[
      {landing:{x:658,y:268+jitter*0.7},pickup:{x:676,y:242+jitter*0.7}},
      {landing:{x:514+jitter,y:224},pickup:{x:526+jitter,y:196}}
    ]
  };
  const pool=singles[sector]??singles.CENTER;
  const chosen=pool[alt%pool.length];
  return {landingPt:chosen.landing,pickupPt:chosen.pickup,hasBounce:true};
}

function resolvePrimaryFielder(event,following){
  const c=event.contact??{};
  const outcome=event.outcome;
  const defense=following.find(ev=>ev.type==='DEFENSIVE_PLAY');
  const firstNum=defense?.notation?.match(/^(?:[A-Z]+\s*)?([1-9])/)?.[1];
  const fromNotation=firstNum?BY_NUMBER[firstNum]:null;
  const isHit=HIT_OUTCOMES.has(outcome);
  const isInfieldHit=outcome==='SINGLE'&&(c.playVariant==='INFIELD_HIT'||!!c.bunt);
  const onGround=c.trajectory==='GROUND'||['GROUND_OUT','DOUBLE_PLAY','TRIPLE_PLAY','FIELDERS_CHOICE','SAC_BUNT'].includes(outcome);

  if(isHit&&outcome!=='HOME_RUN'){
    if(isInfieldHit)return c.careerGroundFielder?.position??({LEFT:'3B',CENTER:'SS',RIGHT:'2B'}[c.sector]??'SS');
    return {LEFT:'LF',CENTER:'CF',RIGHT:'RF'}[c.sector]??c.careerOutfieldFielder?.position??'CF';
  }
  if(onGround){
    return c.careerGroundFielder?.position??fromNotation??({LEFT:'3B',CENTER:'SS',RIGHT:'2B'}[c.sector]??'SS');
  }
  if(outcome==='LINE_DOUBLE_PLAY')return fromNotation??c.careerOutfieldFielder?.position??'SS';
  if(outcome==='INFIELD_FLY')return fromNotation??'SS';
  return c.careerOutfieldFielder?.position??fromNotation??({LEFT:'LF',CENTER:'CF',RIGHT:'RF'}[c.sector]??'CF');
}

function buildFieldingThrows(event,following,pickupPt,primaryRole,pickupEnd,errorType=null){
  const throws=[];
  if(event.outcome==='FIELDING_ERROR'){
    const tStart=pickupEnd+0.03;
    if(errorType==='THROWING_ERROR'){
      const throwTo2B=primaryRole==='1B';
      throws.push({
        from:pickupPt,
        to:throwTo2B?{x:445,y:248}:{x:586,y:446},
        targetBase:throwTo2B?'second':'first',
        startT:tStart,
        endT:Math.min(0.92,tStart+0.24),
        isOutThrow:false,
        isRelay:false,
        isWildThrow:true,
        wildMissedBase:throwTo2B?'second':'first',
        wildArchHigh:true
      });
      return throws;
    }
    if(errorType==='GROUND_BOBBLE'){
      throws.push({
        from:pickupPt,
        to:{...BASE_POINTS.first},
        targetBase:'first',
        startT:tStart,
        endT:Math.min(0.94,tStart+0.20),
        isOutThrow:false,
        isRelay:true,
        isLateErrorThrow:true
      });
      return throws;
    }
    if(errorType==='DROPPED_FLY'){
      throws.push({
        from:pickupPt,
        to:{...BASE_POINTS.second},
        targetBase:'second',
        startT:tStart,
        endT:Math.min(0.95,tStart+0.20),
        isOutThrow:false,
        isRelay:true
      });
      return throws;
    }
  }
  const defense=following.find(ev=>ev.type==='DEFENSIVE_PLAY');
  const notation=defense?.notation?.match(/([1-9](?:-[1-9])+)/)?.[1];
  const tStart=pickupEnd+0.04;
  if(notation){
    const roles=notation.split('-').map(n=>BY_NUMBER[n]).filter(Boolean);
    const retiredBases=(defense.retired??[]).map(o=>o.base).filter(b=>Object.hasOwn(BASE_POINTS,b));
    let from=pickupPt;
    const steps=[];
    for(let i=1;i<roles.length;i++){
      const role=roles[i];
      const base=retiredBases[i-1];
      const dest=base?BASE_POINTS[base]:DEFENDER_HOME[role];
      if(!dest)continue;
      if(i===1&&primaryRole===role)continue;
      steps.push({from,to:{...dest},targetBase:base??null,role});
      from={...dest};
    }
    const total=steps.length;
    if(total){
      const span=Math.min(0.32,0.16*total);
      const stepDur=span/total;
      steps.forEach((step,idx)=>{
        throws.push({
          ...step,
          startT:tStart+idx*stepDur,
          endT:tStart+(idx+1)*stepDur,
          isOutThrow:true,
          isRelay:false
        });
      });
    }
    return throws;
  }

  const retiredAfterHit=following.find(ev=>ev.type==='RUNNER_RETIRED'&&ev.reason==='OUT_ON_THROW_AFTER_HIT');
  if(retiredAfterHit&&BASE_POINTS[retiredAfterHit.atBase]){
    throws.push({
      from:pickupPt,
      to:{...BASE_POINTS[retiredAfterHit.atBase]},
      targetBase:retiredAfterHit.atBase,
      startT:pickupEnd+0.03,
      endT:0.88,
      isOutThrow:true,
      isRelay:false
    });
    return throws;
  }

  if(event.outcome==='SAC_FLY'&&following.some(ev=>ev.type==='RUN_SCORED')){
    throws.push({
      from:pickupPt,
      to:{...BASE_POINTS.home},
      targetBase:'home',
      startT:pickupEnd+0.04,
      endT:pickupEnd+0.24,
      isOutThrow:false,
      isRelay:true
    });
    return throws;
  }

  const isInfieldHit=event.outcome==='SINGLE'&&(event.contact?.playVariant==='INFIELD_HIT'||!!event.contact?.bunt);
  if(isInfieldHit){
    throws.push({
      from:pickupPt,
      to:{...BASE_POINTS.first},
      targetBase:'first',
      startT:pickupEnd+0.04,
      endT:0.9,
      isOutThrow:false,
      isRelay:true
    });
    return throws;
  }

  if(['SINGLE','DOUBLE','TRIPLE'].includes(event.outcome)&&['LF','CF','RF'].includes(primaryRole)){
    const relayBase=event.outcome==='TRIPLE'?'third':'second';
    const cutoffPt=lerpPt(BASE_POINTS[relayBase],BASE_POINTS.mound,0.22);
    throws.push({
      from:pickupPt,
      to:cutoffPt,
      targetBase:relayBase,
      startT:pickupEnd+0.04,
      endT:Math.min(0.96,pickupEnd+0.22),
      isOutThrow:false,
      isRelay:true
    });
  }
  return throws;
}

function buildFielderMoves(event,primaryRole,landingPt,pickupPt,hasBounce,throws,pitchEnd,landingT,pickupT,formationHomes=DEFENDER_HOME,errorType=null){
  const moves={};
  const caught=CAUGHT_IN_AIR.has(event.outcome);
  const isError=event.outcome==='FIELDING_ERROR';
  const homeRun=event.outcome==='HOME_RUN';
  const isHit=HIT_OUTCOMES.has(event.outcome);
  const isInfieldHit=event.outcome==='SINGLE'&&(event.contact?.playVariant==='INFIELD_HIT'||!!event.contact?.bunt);
  const onGround=event.contact?.trajectory==='GROUND';

  if(!homeRun){
    const homePos={...(formationHomes[primaryRole]??DEFENDER_HOME[primaryRole])};
    if(isError&&(errorType==='GROUND_BOBBLE'||errorType==='DROPPED_FLY')){
      // Two-stage move: arrive at landingPt BEFORE landingT, then chase deflected pickupPt
      const seg1Start=pitchEnd+0.02;
      const seg1End=Math.max(seg1Start+0.06,landingT-0.02);
      const seg2Start=landingT+0.06;
      const seg2End=Math.max(seg2Start+0.08,pickupT);
      moves[primaryRole]={
        from:homePos,
        to:pickupPt,
        startT:seg1Start,
        endT:seg2End,
        segments:[
          {from:homePos,to:landingPt,startT:seg1Start,endT:seg1End},
          {from:landingPt,to:pickupPt,startT:seg2Start,endT:seg2End}
        ]
      };
    }else if(isError&&errorType==='THROWING_ERROR'){
      moves[primaryRole]={
        from:homePos,
        to:landingPt,
        startT:pitchEnd+0.02,
        endT:Math.max(pitchEnd+0.08,landingT-0.02)
      };
    }else{
      moves[primaryRole]={
        from:homePos,
        to:pickupPt,
        startT:hasBounce?pitchEnd+0.06:pitchEnd+0.03,
        endT:hasBounce?pickupT:landingT
      };
    }
  }else{
    const ofRole={LEFT:'LF',CENTER:'CF',RIGHT:'RF'}[event.contact?.sector]??'CF';
    moves[ofRole]={
      from:{...(formationHomes[ofRole]??DEFENDER_HOME[ofRole])},
      to:lerpPt(formationHomes[ofRole]??DEFENDER_HOME[ofRole],landingPt,0.45),
      startT:pitchEnd+0.04,
      endT:landingT
    };
  }

  // Infielder missed lunge on groundball hits through the hole
  if(isHit&&onGround&&!isInfieldHit){
    const missedRole=resolveMissedInfielder(event);
    const homePos=formationHomes[missedRole]??DEFENDER_HOME[missedRole];
    if(homePos){
      const dx=landingPt.x-homePos.x;
      const lungeX=homePos.x+clamp(dx*0.22,-22,22);
      moves[missedRole]??={
        from:{...homePos},
        to:{x:lungeX,y:homePos.y-6},
        startT:pitchEnd+0.03,
        endT:landingT-0.05
      };
    }
  }

  // Backup / base coverage
  const wildThrow=throws.find(t=>t.isWildThrow);
  if(wildThrow){
    const cover=primaryRole==='1B'?'2B':'1B';
    const baseKey=wildThrow.wildMissedBase==='second'?'second':'first';
    const coverHome={...(formationHomes[cover]??DEFENDER_HOME[cover])};
    const basePt={...BASE_POINTS[baseKey]};
    moves[cover]??={
      from:coverHome,
      to:wildThrow.to,
      startT:pitchEnd+0.04,
      endT:Math.min(0.98,wildThrow.endT+0.08),
      segments:[
        {from:coverHome,to:basePt,startT:pitchEnd+0.04,endT:wildThrow.startT+0.02},
        {from:basePt,to:wildThrow.to,startT:wildThrow.endT-0.04,endT:Math.min(0.98,wildThrow.endT+0.08)}
      ]
    };
  }
  const throwTargets=new Set(throws.filter(t=>!t.isRelay).map(t=>t.targetBase).filter(Boolean));
  if(throwTargets.has('first')||isInfieldHit||(isError&&errorType==='GROUND_BOBBLE')){
    const cover=primaryRole==='1B'?'P':'1B';
    moves[cover]??={from:{...(formationHomes[cover]??DEFENDER_HOME[cover])},to:{...BASE_POINTS.first},startT:pitchEnd+0.05,endT:landingT+0.08};
  }
  if(throwTargets.has('second')){
    const cover=['SS','3B','LF'].includes(primaryRole)?'2B':'SS';
    moves[cover]??={from:{...(formationHomes[cover]??DEFENDER_HOME[cover])},to:{...BASE_POINTS.second},startT:pitchEnd+0.05,endT:landingT+0.08};
  }
  if(throwTargets.has('third')&&primaryRole!=='3B'){
    moves['3B']??={from:{...(formationHomes['3B']??DEFENDER_HOME['3B'])},to:{...BASE_POINTS.third},startT:pitchEnd+0.05,endT:landingT+0.08};
  }
  if(throwTargets.has('home')&&primaryRole!=='C'){
    moves.C??={from:{...(formationHomes.C??DEFENDER_HOME.C)},to:{...BASE_POINTS.home},startT:pitchEnd+0.05,endT:landingT+0.08};
  }

  if(!caught&&!homeRun&&['LF','CF','RF'].includes(primaryRole)){
    const backup=primaryRole==='CF'?'LF':'CF';
    moves[backup]??={
      from:{...(formationHomes[backup]??DEFENDER_HOME[backup])},
      to:lerpPt(formationHomes[backup]??DEFENDER_HOME[backup],pickupPt,0.28),
      startT:pitchEnd+0.06,
      endT:pickupT+0.08
    };
  }
  return moves;
}

function buildBattedRunnerPaths(event,following,basesBefore,afterMatch,halfChanged,batterInfo,battingLineup,nameFn,pitchEnd,flightEnd){
  const paths=[];
  const outcome=event.outcome;
  const scoredUids=new Set(following.filter(ev=>ev.type==='RUN_SCORED').map(ev=>ev.runnerUid));
  const retiredMap=new Map(following.filter(ev=>ev.type==='RUNNER_RETIRED').map(ev=>[ev.runnerUid,ev]));
  const advMap=new Map(following.filter(ev=>ev.type==='RUNNER_ADVANCED').map(ev=>[ev.runnerUid,ev]));

  const afterBaseOf=new Map();
  if(!halfChanged){
    for(const b of BASE_KEYS){
      const r=afterMatch.bases?.[b];
      if(r?.playerUid)afterBaseOf.set(r.playerUid,b);
    }
  }

  const slicePath=(fromIdx,toIdx)=>{
    const res=[];
    for(let i=fromIdx;i<=toIdx;i++)res.push(BASE_ORDER[i%4]);
    return res;
  };

  // Existing base runners
  for(let i=0;i<BASE_KEYS.length;i++){
    const baseKey=BASE_KEYS[i];
    const r=basesBefore?.[baseKey];
    if(!r?.playerUid)continue;
    const uid=r.playerUid;
    const rName=nameFn(uid);
    const idx=battingLineup.findIndex(p=>p.playerUid===uid);
    const info={playerUid:uid,surname:shortSurname(rName),orderNumber:idx>=0?idx+1:null,isBatter:false};
    const fromIdx=i+1;

    if(scoredUids.has(uid)){
      const tagUp=outcome==='SAC_FLY';
      paths.push({
        ...info,
        path:slicePath(fromIdx,4),
        startT:tagUp?flightEnd:pitchEnd+0.05,
        endT:tagUp?0.94:0.86,
        scored:true,
        outAtBase:null
      });
      continue;
    }

    const retired=retiredMap.get(uid);
    if(retired){
      const toIdx=retired.atBase==='home'?4:Math.max(fromIdx,BASE_ORDER.indexOf(retired.atBase));
      const path=toIdx>fromIdx?slicePath(fromIdx,toIdx):[baseKey,BASE_ORDER[Math.min(3,fromIdx+1)]];
      paths.push({
        ...info,
        path,
        startT:pitchEnd+0.05,
        endT:0.88,
        scored:false,
        outAtBase:retired.atBase??baseKey,
        partialRetreat:outcome==='LINE_DOUBLE_PLAY'
      });
      continue;
    }

    const adv=advMap.get(uid);
    const destBase=adv?.to??afterBaseOf.get(uid);
    if(destBase&&BASE_ORDER.includes(destBase)){
      const toIdx=BASE_ORDER.indexOf(destBase);
      if(toIdx>fromIdx){
        paths.push({
          ...info,
          path:slicePath(fromIdx,toIdx),
          startT:pitchEnd+0.05,
          endT:0.82,
          scored:false,
          outAtBase:null,
          safeOnHit:HIT_OUTCOMES.has(outcome)||outcome==='FIELDING_ERROR'
        });
        continue;
      }
    }

    if(HIT_OUTCOMES.has(outcome)){
      const steps={SINGLE:1,DOUBLE:2,TRIPLE:3,HOME_RUN:4}[outcome];
      const toIdx=Math.min(4,fromIdx+steps);
      paths.push({
        ...info,
        path:slicePath(fromIdx,toIdx),
        startT:pitchEnd+0.05,
        endT:0.82,
        scored:toIdx===4,
        outAtBase:null,
        safeOnHit:toIdx<4
      });
      continue;
    }

    if(outcome==='GROUND_OUT'){
      const forced=baseKey==='first'
        ||(baseKey==='second'&&Boolean(basesBefore?.first))
        ||(baseKey==='third'&&Boolean(basesBefore?.first&&basesBefore?.second));
      if(forced){
        const toIdx=Math.min(4,fromIdx+1);
        paths.push({
          ...info,
          path:slicePath(fromIdx,toIdx),
          startT:pitchEnd+0.05,
          endT:0.84,
          scored:false,
          outAtBase:null
        });
        continue;
      }
    }

    // Runner stays on base
    paths.push({...info,path:[baseKey],startT:0,endT:1,scored:false,outAtBase:null});
  }

  // Batter path
  const batterRetired=retiredMap.get(batterInfo.playerUid);
  const batterScored=scoredUids.has(batterInfo.playerUid)||outcome==='HOME_RUN';
  const caught=CAUGHT_IN_AIR.has(outcome);

  if(batterScored){
    paths.push({
      ...batterInfo,
      isBatter:true,
      path:['home','first','second','third','home'],
      startT:pitchEnd+0.05,
      endT:0.96,
      scored:true,
      outAtBase:null
    });
  }else if(HIT_OUTCOMES.has(outcome)){
    const steps={SINGLE:1,DOUBLE:2,TRIPLE:3}[outcome]??1;
    paths.push({
      ...batterInfo,
      isBatter:true,
      path:slicePath(0,steps),
      startT:pitchEnd+0.05,
      endT:steps===1?0.68:steps===2?0.78:0.84,
      scored:false,
      outAtBase:null,
      safeOnHit:true
    });
  }else if(outcome==='FIELDING_ERROR'||outcome==='FIELDERS_CHOICE'){
    paths.push({
      ...batterInfo,
      isBatter:true,
      path:['home','first'],
      startT:pitchEnd+0.05,
      endT:0.78,
      scored:false,
      outAtBase:null,
      safeOnHit:true
    });
  }else if(caught){
    paths.push({
      ...batterInfo,
      isBatter:true,
      path:['home','first'],
      startT:pitchEnd+0.05,
      endT:flightEnd,
      scored:false,
      outAtBase:'air',
      maxProgress:0.36
    });
  }else{
    paths.push({
      ...batterInfo,
      isBatter:true,
      path:['home','first'],
      startT:pitchEnd+0.05,
      endT:0.86,
      scored:false,
      outAtBase:batterRetired?.atBase??'first',
      maxProgress:0.9
    });
  }
  return paths;
}

function buildWalkOrHbpPaths(basesBefore,batterInfo,battingLineup,nameFn,startT,isHbp){
  const paths=[];
  const first=basesBefore.first,second=basesBefore.second,third=basesBefore.third;
  const pushRunner=(r,path,scored=false)=>{
    if(!r?.playerUid)return;
    const idx=battingLineup.findIndex(p=>p.playerUid===r.playerUid);
    paths.push({
      playerUid:r.playerUid,
      surname:shortSurname(nameFn(r.playerUid)),
      orderNumber:idx>=0?idx+1:null,
      isBatter:false,
      path,
      startT,
      endT:0.92,
      scored,
      outAtBase:null
    });
  };
  if(first){
    if(second){
      if(third)pushRunner(third,['third','home'],true);
      else if(third)pushRunner(third,['third'],false);
      pushRunner(second,['second','third'],false);
    }else if(third)pushRunner(third,['third'],false);
    pushRunner(first,['first','second'],false);
  }else{
    if(second)pushRunner(second,['second'],false);
    if(third)pushRunner(third,['third'],false);
  }
  paths.push({
    ...batterInfo,
    isBatter:true,
    path:['home','first'],
    startT,
    endT:0.9,
    scored:false,
    outAtBase:null,
    isHbp
  });
  return paths;
}

function resolveCallout(kind,decisive,following){
  if(kind==='BATTED'){
    const o=decisive.outcome;
    if(o==='HOME_RUN')return {text:'¡JONRÓN!',tone:'gold'};
    if(o==='TRIPLE')return {text:'TRIPLE',tone:'green'};
    if(o==='DOUBLE')return {text:'DOBLE',tone:'green'};
    if(o==='SINGLE')return {text:'HIT',tone:'green'};
    if(o==='DOUBLE_PLAY'||o==='LINE_DOUBLE_PLAY')return {text:'DOBLE PLAY',tone:'red'};
    if(o==='TRIPLE_PLAY')return {text:'TRIPLE PLAY',tone:'red'};
    if(o==='FIELDING_ERROR'){
      const errType=resolveErrorType(decisive,decisive.contact?.trajectory==='GROUND');
      if(errType==='THROWING_ERROR')return {text:'ERROR DE TIRO',tone:'amber'};
      if(errType==='DROPPED_FLY')return {text:'ERROR · SE LE CAYÓ',tone:'amber'};
      return {text:'ERROR DE FILDEO',tone:'amber'};
    }
    if(o==='SAC_FLY')return {text:'SAC FLY',tone:'cyan'};
    if(o==='SAC_BUNT')return {text:'TOQUE SAC.',tone:'cyan'};
    if(o==='FIELDERS_CHOICE')return {text:'JUGADA SEL.',tone:'amber'};
    return {text:following.some(ev=>ev.type==='OUT_RECORDED')?'OUT':'EN JUEGO',tone:'red'};
  }
  if(kind==='STRIKEOUT')return {text:'¡PONCHE! K',tone:'red'};
  if(kind==='WALK'){
    if(decisive.type==='CAREER_INTENTIONAL_WALK')return {text:'BASE INTENCIONAL',tone:'cyan'};
    if(decisive.result==='HBP'||decisive.outcome==='HBP')return {text:'PELOTAZO',tone:'amber'};
    return {text:'BOLETO',tone:'cyan'};
  }
  if(kind==='STEAL'){
    return decisive.outcome?.startsWith('CAUGHT_STEALING')
      ?{text:'OUT ROBANDO',tone:'red'}
      :{text:'¡BASE ROBADA!',tone:'green'};
  }
  if(kind==='WILD_PITCH'){
    return {text:decisive.outcome==='ADVANCE_ON_PASSED_BALL'?'PASSED BALL':'WILD PITCH',tone:'amber'};
  }
  if(kind==='FOUL')return {text:'FOUL',tone:'amber'};
  if(decisive.outcome==='BALL')return {text:'BOLA',tone:'cyan'};
  return {text:'STRIKE',tone:'amber'};
}

export function buildRadarAnimationScript(beforeSnapshot,afterMatch,nameFn,options={}){
  if(!beforeSnapshot||!afterMatch)return null;
  const newEvents=afterMatch.events.slice(beforeSnapshot.eventsLength);
  if(!newEvents.length)return null;

  const findLastIdx=pred=>{
    for(let i=newEvents.length-1;i>=0;i--)if(pred(newEvents[i]))return i;
    return -1;
  };

  let decIdx=findLastIdx(ev=>ev.type==='BALL_IN_PLAY');
  if(decIdx<0)decIdx=findLastIdx(ev=>ev.type==='RUNNER_EVENT');
  if(decIdx<0)decIdx=findLastIdx(ev=>ev.type==='CAREER_RUNNER_ADVANCE');
  if(decIdx<0)decIdx=findLastIdx(ev=>ev.type==='CAREER_INTENTIONAL_WALK');
  if(decIdx<0)decIdx=findLastIdx(ev=>ev.type==='PLATE_APPEARANCE_ENDED');
  if(decIdx<0)decIdx=findLastIdx(ev=>ev.type==='PITCH_RESOLVED');
  if(decIdx<0)decIdx=findLastIdx(ev=>ev.type==='PITCHER_CHANGED');
  if(decIdx<0)return null;

  const decisive=newEvents[decIdx];
  const following=newEvents.slice(decIdx+1);
  const finishEv=newEvents.find(ev=>ev.type==='MATCH_FINISHED');
  const isWalkOff=finishEv?.reason==='WALK_OFF';
  const gameFinished=Boolean(finishEv)||afterMatch.status==='FINISHED';
  let basesBefore=structuredClone(beforeSnapshot.bases);
  const isWalkLike=decisive.type==='CAREER_INTENTIONAL_WALK'
    ||(decisive.type==='PLATE_APPEARANCE_ENDED'&&(decisive.result==='WALK'||decisive.result==='HBP'));
  for(let i=0;i<decIdx;i++){
    const ev=newEvents[i];
    if(isWalkLike&&ev.type==='BATTER_AWARDED_FIRST'&&(!decisive.batterUid||ev.batterUid===decisive.batterUid))continue;
    basesBefore=applyEventToBases(basesBefore,ev);
  }

  const playHalf=decisive.half??beforeSnapshot.half;
  const battingSide=playHalf==='TOP'?'away':'home';
  const fieldingSide=battingSide==='away'?'home':'away';
  const activeFormation=normalizeFormationSetup(options.defensiveFormation??afterMatch.defensiveFormation);
  const formationHomes=applyFormationToDefenderHome(DEFENDER_HOME,activeFormation);
  const align=buildAlignmentForSides(afterMatch,battingSide,fieldingSide,nameFn,decisive.batterUid??null,activeFormation);
  const battingLineup=afterMatch.teams[battingSide].lineup;
  const halfChanged=beforeSnapshot.half!==afterMatch.half||beforeSnapshot.inning!==afterMatch.inning;
  const settledAfter=buildSettledRadarState(afterMatch,nameFn,options);

  if(decisive.type==='PITCHER_CHANGED'){
    const pSide=afterMatch.teams.home.teamUid===decisive.teamUid?'home':'away';
    const bpOrigin=settledAfter.allBullpens?.[pSide]?.[0]??{x:pSide==='home'?714:86,y:274};
    const dugoutDest=settledAfter.dugouts?.[pSide]??DUGOUT_POINTS[pSide]??DUGOUT_POINTS.home;
    const outName=nameFn(decisive.previousPitcherUid);
    const inName=nameFn(decisive.newPitcherUid);
    const palette=teamPalette(afterMatch.teams[pSide].teamUid,DEFAULT_DEFENSE_PALETTE);
    return {
      kind:'PITCHER_CHANGE',
      baseDurationMs:1500,
      phases:{pitchEnd:0,flightEnd:0,holdEnd:1},
      ...align,
      pitch:{from:{...BASE_POINTS.mound},to:{...DEFENDER_HOME.C},curveOffset:0,skipPitch:true},
      batted:null,
      fielderMoves:{},
      throws:[],
      runnerPaths:buildRunnersMap(basesBefore,battingLineup,nameFn).map(r=>({...r,isBatter:false,path:[r.base],startT:0,endT:1,scored:false,outAtBase:null})),
      pitcherTransition:{
        palette,
        outgoing:{playerUid:decisive.previousPitcherUid,name:outName,surname:shortSurname(outName),from:{...BASE_POINTS.mound},to:{x:dugoutDest.x,y:dugoutDest.y}},
        incoming:{playerUid:decisive.newPitcherUid,name:inName,surname:shortSurname(inName),from:{x:bpOrigin.x,y:bpOrigin.y},to:{...BASE_POINTS.mound}}
      },
      callout:{text:`RELEVO · ${shortSurname(inName)}`,tone:'cyan',anchor:{...BASE_POINTS.mound},showAtT:0.25},
      halfChanged:false,
      gameFinished,
      isWalkOff,
      settledAfter
    };
  }

  const pitchEv=newEvents.slice(0,decIdx+1).findLast(ev=>ev.type==='PITCH_RESOLVED');
  const pitchCurve=(Number.isFinite(pitchEv?.sequence)?pitchEv.sequence:1)%2===0?8:-8;

  if(decisive.type==='BALL_IN_PLAY'){
    const c=decisive.contact??{};
    const primaryRole=resolvePrimaryFielder(decisive,following);
    const {landingPt,pickupPt,hasBounce,errorType=null}=resolveBattedPoints(decisive,primaryRole);
    const homeRun=decisive.outcome==='HOME_RUN';
    const caught=CAUGHT_IN_AIR.has(decisive.outcome);
    const isHit=HIT_OUTCOMES.has(decisive.outcome);
    const isInfieldHit=decisive.outcome==='SINGLE'&&(c.playVariant==='INFIELD_HIT'||!!c.bunt);
    const onGround=c.trajectory==='GROUND'||['GROUND_OUT','DOUBLE_PLAY','TRIPLE_PLAY','FIELDERS_CHOICE','SAC_BUNT'].includes(decisive.outcome);
    const shape=onGround?'GROUND':c.trajectory==='LINE'||decisive.outcome==='LINE_OUT'||decisive.outcome==='LINE_DOUBLE_PLAY'?'LINE':c.trajectory==='POPUP'||decisive.outcome==='INFIELD_FLY'?'POPUP':'FLY';
    const pitchEnd=hasBounce?0.20:0.22;
    const isErr=decisive.outcome==='FIELDING_ERROR';
    const landingT=isErr?(errorType==='THROWING_ERROR'?0.52:0.50):(hasBounce?(shape==='FLY'||shape==='POPUP'?0.52:0.48):(shape==='FLY'||shape==='POPUP'?0.64:0.6));
    const pickupT=isErr?(errorType==='THROWING_ERROR'?0.54:0.72):(hasBounce?(decisive.outcome==='TRIPLE'?0.76:decisive.outcome==='DOUBLE'?0.72:0.68):landingT);
    const throws=buildFieldingThrows(decisive,following,pickupPt,primaryRole,pickupT,errorType);
    const fielderMoves=buildFielderMoves(decisive,primaryRole,landingPt,pickupPt,hasBounce,throws,pitchEnd,landingT,pickupT,formationHomes,errorType);
    const runnerPaths=buildBattedRunnerPaths(decisive,following,basesBefore,afterMatch,halfChanged,align.batter,battingLineup,nameFn,pitchEnd,landingT);
    const isMulti=homeRun||['DOUBLE','TRIPLE','DOUBLE_PLAY','TRIPLE_PLAY','LINE_DOUBLE_PLAY'].includes(decisive.outcome);
    const baseCallout=resolveCallout('BATTED',decisive,following);
    const calloutObj=isWalkOff
      ?(homeRun?{text:'¡WALK-OFF JONRÓN! ¡SE ACABÓ!',tone:'gold'}:{text:'¡WALK-OFF! ¡DEJADOS EN EL TERRENO!',tone:'gold'})
      :baseCallout;
    const wildThrow=throws.find(t=>t.isWildThrow);
    const calloutAnchor=errorType==='THROWING_ERROR'&&wildThrow?wildThrow.to:landingPt;
    const calloutShowT=errorType==='THROWING_ERROR'&&wildThrow?wildThrow.endT-0.06:landingT;
    return {
      kind:'BATTED',
      baseDurationMs:isWalkOff?(homeRun?2850:2400):gameFinished?2050:(homeRun?2100:isMulti?2000:1850),
      phases:{pitchEnd,flightEnd:landingT,pickupEnd:pickupT,holdEnd:1},
      ...align,
      pitch:{from:{...BASE_POINTS.mound},to:{...BASE_POINTS.home},curveOffset:pitchCurve,skipPitch:false},
      batted:{
        shape,
        from:{...BASE_POINTS.home},
        target:landingPt,
        pickupTarget:pickupPt,
        hasBounce,
        isHit,
        isInfieldHit,
        maxHeight:shape==='GROUND'?0:shape==='LINE'?12:shape==='POPUP'?95:homeRun?175:135,
        caught,
        homeRun,
        isError:isErr,
        errorType,
        bunt:!!c.bunt,
        primaryRole
      },
      fielderMoves,
      throws,
      runnerPaths,
      callout:{...calloutObj,anchor:calloutAnchor,showAtT:calloutShowT},
      halfChanged,
      gameFinished,
      isWalkOff,
      settledAfter
    };
  }

  if(decisive.type==='RUNNER_EVENT'){
    const from=decisive.from??'first';
    const to=decisive.to??'second';
    const isCS=decisive.outcome?.startsWith('CAUGHT_STEALING');
    const runnerName=nameFn(decisive.runnerUid);
    const idx=battingLineup.findIndex(p=>p.playerUid===decisive.runnerUid);
    const runnerPaths=buildRunnersMap(basesBefore,battingLineup,nameFn).map(r=>{
      if(r.playerUid!==decisive.runnerUid)return {...r,isBatter:false,path:[r.base],startT:0,endT:1,scored:false,outAtBase:null};
      return {
        ...r,
        isBatter:false,
        path:[from,to],
        startT:0.18,
        endT:0.86,
        scored:to==='home'&&!isCS,
        outAtBase:isCS?to:null
      };
    });
    const throws=[{
      from:{...DEFENDER_HOME.C},
      to:{...BASE_POINTS[to]},
      targetBase:to,
      startT:0.38,
      endT:0.78,
      isOutThrow:isCS
    }];
    const cover=to==='second'?'SS':to==='third'?'3B':'C';
    const fielderMoves={
      [cover]:{from:{...DEFENDER_HOME[cover]},to:{...BASE_POINTS[to]},startT:0.25,endT:0.72}
    };
    return {
      kind:'STEAL',
      baseDurationMs:1050,
      phases:{pitchEnd:0.34,flightEnd:0.34,holdEnd:1},
      ...align,
      pitch:{from:{...BASE_POINTS.mound},to:{...DEFENDER_HOME.C},curveOffset:pitchCurve,skipPitch:false},
      batted:null,
      fielderMoves,
      throws,
      runnerPaths,
      callout:{...resolveCallout('STEAL',decisive,following),anchor:{...BASE_POINTS[to]},showAtT:0.78},
      halfChanged,
      settledAfter
    };
  }

  if(decisive.type==='CAREER_RUNNER_ADVANCE'){
    const hasDetails=Array.isArray(decisive.moved)||Array.isArray(decisive.held);
    const movedMap=new Map((decisive.moved??[]).map(m=>[m.runnerUid,m]));
    const heldMap=new Map((decisive.held??[]).map(h=>[h.runnerUid,h]));
    const runnerPaths=buildRunnersMap(basesBefore,battingLineup,nameFn).map(r=>{
      const nextIdx=BASE_ORDER.indexOf(r.base)+1;
      const toBase=BASE_ORDER[nextIdx];
      if(hasDetails){
        const m=movedMap.get(r.playerUid);
        if(m){
          return {
            ...r,isBatter:false,path:[m.from,m.to],
            startT:0.36,endT:0.9,scored:m.to==='home',outAtBase:null,safeOnHit:m.to!=='home'
          };
        }
        return {
          ...r,isBatter:false,path:[r.base,toBase],
          startT:0.34,endT:0.78,maxProgress:0.22,retreatToStart:true,scored:false,outAtBase:null
        };
      }
      return {
        ...r,
        isBatter:false,
        path:[r.base,toBase],
        startT:0.38,
        endT:0.9,
        scored:toBase==='home',
        outAtBase:null
      };
    });
    const leadMoved=(decisive.moved??[])[0];
    const recoveryTarget=leadMoved?(BASE_POINTS[leadMoved.to]??BASE_POINTS.home):BASE_POINTS.mound;
    const throws=[{
      from:{...BASE_POINTS.backstop},
      to:{...recoveryTarget},
      targetBase:leadMoved?.to??null,
      startT:0.64,
      endT:0.92,
      isOutThrow:false,
      isRelay:true
    }];
    const noAdvance=hasDetails&&(decisive.moved?.length??0)===0;
    const calloutObj=noAdvance
      ?{text:'BLOQUEO · SE QUEDAN',tone:'amber'}
      :resolveCallout('WILD_PITCH',decisive,following);
    return {
      kind:'WILD_PITCH',
      baseDurationMs:1200,
      phases:{pitchEnd:0.34,flightEnd:0.54,holdEnd:1},
      ...align,
      pitch:{from:{...BASE_POINTS.mound},to:{...BASE_POINTS.backstop},curveOffset:pitchCurve*1.5,skipPitch:false},
      batted:null,
      fielderMoves:{C:{from:{...DEFENDER_HOME.C},to:{...BASE_POINTS.backstop},startT:0.28,endT:0.62}},
      throws,
      runnerPaths,
      callout:{...calloutObj,anchor:{...BASE_POINTS.backstop},showAtT:0.54},
      halfChanged,
      settledAfter
    };
  }

  if(decisive.type==='CAREER_INTENTIONAL_WALK'||(decisive.type==='PLATE_APPEARANCE_ENDED'&&(decisive.result==='WALK'||decisive.result==='HBP'))){
    const isIbb=decisive.type==='CAREER_INTENTIONAL_WALK';
    const isHbp=decisive.result==='HBP';
    const startT=isIbb?0.08:0.36;
    const runnerPaths=buildWalkOrHbpPaths(basesBefore,align.batter,battingLineup,nameFn,startT,isHbp);
    return {
      kind:'WALK',
      baseDurationMs:isIbb?850:1050,
      phases:{pitchEnd:startT,flightEnd:startT,holdEnd:1},
      ...align,
      pitch:{from:{...BASE_POINTS.mound},to:{...(isHbp?batterBoxPoint(align.batter.battingHand):DEFENDER_HOME.C)},curveOffset:pitchCurve,skipPitch:isIbb},
      batted:null,
      fielderMoves:{},
      throws:[],
      runnerPaths,
      callout:{...resolveCallout('WALK',decisive,following),anchor:{...BASE_POINTS.home},showAtT:startT},
      halfChanged,
      gameFinished,
      isWalkOff,
      settledAfter
    };
  }

  if(decisive.type==='PLATE_APPEARANCE_ENDED'&&decisive.result?.startsWith('STRIKEOUT')){
    const runners=buildRunnersMap(basesBefore,battingLineup,nameFn).map(r=>({...r,isBatter:false,path:[r.base],startT:0,endT:1,scored:false,outAtBase:null}));
    return {
      kind:'STRIKEOUT',
      baseDurationMs:gameFinished?1800:860,
      phases:{pitchEnd:0.56,flightEnd:0.56,holdEnd:1},
      ...align,
      pitch:{from:{...BASE_POINTS.mound},to:{...DEFENDER_HOME.C},curveOffset:pitchCurve,skipPitch:false},
      batted:null,
      fielderMoves:{},
      throws:[],
      runnerPaths:[...runners,{...align.batter,isBatter:true,path:['home'],startT:0,endT:1,scored:false,outAtBase:'home'}],
      callout:{...resolveCallout('STRIKEOUT',decisive,following),anchor:{...BASE_POINTS.home},showAtT:0.56},
      halfChanged,
      gameFinished,
      isWalkOff,
      settledAfter
    };
  }

  // PITCH_RESOLVED (BALL, CALLED_STRIKE, SWINGING_STRIKE, FOUL)
  const isFoul=decisive.outcome==='FOUL';
  const runners=buildRunnersMap(basesBefore,battingLineup,nameFn).map(r=>({...r,isBatter:false,path:[r.base],startT:0,endT:1,scored:false,outAtBase:null}));
  const foulTarget={x:decisive.sequence%2===0?140:660,y:450};
  return {
    kind:isFoul?'FOUL':'PITCH',
    baseDurationMs:isFoul?760:720,
    phases:{pitchEnd:isFoul?0.45:0.56,flightEnd:isFoul?0.85:0.56,holdEnd:1},
    ...align,
    pitch:{from:{...BASE_POINTS.mound},to:{...(isFoul?BASE_POINTS.home:DEFENDER_HOME.C)},curveOffset:pitchCurve,skipPitch:false},
    batted:isFoul?{shape:'LINE',from:{...BASE_POINTS.home},target:foulTarget,maxHeight:18,caught:false,homeRun:false,isError:false,bunt:false}:null,
    fielderMoves:{},
    throws:[],
    runnerPaths:[...runners,{...align.batter,isBatter:true,path:['home'],startT:0,endT:1,scored:false,outAtBase:null}],
    callout:{...resolveCallout(isFoul?'FOUL':'PITCH',decisive,following),anchor:{...BASE_POINTS.home},showAtT:isFoul?0.46:0.56},
    halfChanged,
    settledAfter
  };
}

export function buildHalfInningTransitionScript(prevScript,settledAfter){
  if(!settledAfter)return null;
  const outSide=prevScript?.half==='TOP'?'home':prevScript?.half==='BOTTOM'?'away':(settledAfter.half==='TOP'?'away':'home');
  const inSide=settledAfter.half==='TOP'?'home':'away';
  const outDugout=settledAfter.dugouts?.[outSide]??DUGOUT_POINTS[outSide]??DUGOUT_POINTS.home;
  const inDugout=settledAfter.dugouts?.[inSide]??DUGOUT_POINTS[inSide]??DUGOUT_POINTS.away;
  const outgoingDefenders=(prevScript?.defenders??[]).map(d=>({
    ...d,from:{...d.homePos},to:{x:outDugout.x,y:outDugout.y},palette:prevScript?.fieldingTeam?.palette??settledAfter.battingTeam.palette
  }));
  const incomingDefenders=(settledAfter.defenders??[]).map(d=>({
    ...d,from:{x:inDugout.x,y:inDugout.y},to:{...d.homePos},palette:settledAfter.fieldingTeam.palette
  }));
  return {
    kind:'INNING_CHANGE',
    baseDurationMs:1200,
    phases:{pitchEnd:0,flightEnd:0,holdEnd:1},
    defenders:[],
    fieldingTeam:settledAfter.fieldingTeam,
    battingTeam:settledAfter.battingTeam,
    batter:settledAfter.batter,
    pitch:{from:{...BASE_POINTS.mound},to:{...DEFENDER_HOME.C},curveOffset:0,skipPitch:true},
    batted:null,
    fielderMoves:{},
    throws:[],
    runnerPaths:[],
    outgoingDefenders,
    incomingDefenders,
    callout:{text:'CAMBIO DE ENTRADA',tone:'cyan',anchor:{x:400,y:406},showAtT:0.1},
    halfChanged:false,
    gameFinished:false,
    settledAfter
  };
}

function interpolateBasePath(path,u,startOverride=null){
  if(!path?.length)return {...BASE_POINTS.home};
  if(path.length===1)return {...(BASE_POINTS[path[0]]??BASE_POINTS.home)};
  const segCount=path.length-1;
  const scaled=clamp(u,0,1)*segCount;
  const segIdx=Math.min(segCount-1,Math.floor(scaled));
  const localT=scaled-segIdx;
  const fromKey=path[segIdx],toKey=path[segIdx+1];
  const a=segIdx===0&&fromKey==='home'&&startOverride?startOverride:(BASE_POINTS[fromKey]??BASE_POINTS.home);
  const b=BASE_POINTS[toKey]??BASE_POINTS.home;
  if(segCount>1){
    // Slight outward bow around basepaths when rounding bases
    const cx=400,cy=406;
    const mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
    const dx=mid.x-cx,dy=mid.y-cy;
    const len=Math.hypot(dx,dy)||1;
    const ctrl={x:mid.x+(dx/len)*16,y:mid.y+(dy/len)*16};
    return quadPoint(a,ctrl,b,localT);
  }
  return lerpPt(a,b,localT);
}

export function evaluateRadarFrame(script,rawT){
  const t=clamp(rawT,0,1);
  const {pitchEnd,flightEnd}=script.phases;
  const pickupEnd=script.phases.pickupEnd??flightEnd;
  const phase=t<pitchEnd?'pitch':t<flightEnd?'flight':'fielding';

  // Defenders
  let defenders=script.defenders.map(def=>{
    const move=script.fielderMoves?.[def.role];
    if(!move||t<move.startT)return {...def,x:def.homePos.x,y:def.homePos.y,active:false};
    if(Array.isArray(move.segments)&&move.segments.length){
      let segPos=move.segments[0].from;
      let segActive=false;
      for(const seg of move.segments){
        if(t<seg.startT)break;
        if(t<=seg.endT){
          const u=easeOutCubic((t-seg.startT)/Math.max(0.001,seg.endT-seg.startT));
          segPos=lerpPt(seg.from,seg.to,u);
          segActive=true;
          break;
        }
        segPos=seg.to;
      }
      return {...def,x:segPos.x,y:segPos.y,active:segActive||t<=move.endT};
    }
    const u=easeOutCubic((t-move.startT)/Math.max(0.001,move.endT-move.startT));
    const pos=lerpPt(move.from,move.to,u);
    return {...def,x:pos.x,y:pos.y,active:true};
  });
  let transitionActors=[];
  if(script.kind==='INNING_CHANGE'){
    const outU=easeInOutQuad(clamp(t/0.62,0,1));
    const inU=easeInOutQuad(clamp((t-0.32)/0.68,0,1));
    for(const d of script.outgoingDefenders??[]){
      const pos=lerpPt(d.from,d.to,outU);
      const alpha=clamp(1-outU*0.85,0.12,1);
      if(outU<0.98)transitionActors.push({...d,x:pos.x,y:pos.y,alpha,active:false});
    }
    for(const d of script.incomingDefenders??[]){
      const pos=lerpPt(d.from,d.to,inU);
      const alpha=clamp(0.2+inU*0.8,0.2,1);
      if(t>=0.32)transitionActors.push({...d,x:pos.x,y:pos.y,alpha,active:true});
    }
  }else if(script.kind==='PITCHER_CHANGE'&&script.pitcherTransition){
    const pt=script.pitcherTransition;
    const outU=easeInOutQuad(clamp(t/0.65,0,1));
    const inU=easeInOutQuad(clamp((t-0.2)/0.8,0,1));
    const outPos=lerpPt(pt.outgoing.from,pt.outgoing.to,outU);
    const inPos=lerpPt(pt.incoming.from,pt.incoming.to,inU);
    defenders=defenders.filter(d=>d.role!=='P');
    if(outU<0.98){
      transitionActors.push({role:'P',surname:pt.outgoing.surname,x:outPos.x,y:outPos.y,alpha:clamp(1-outU*0.9,0.1,1),palette:pt.palette,active:false});
    }
    transitionActors.push({role:'P',surname:pt.incoming.surname,x:inPos.x,y:inPos.y,alpha:clamp(0.35+inU*0.65,0.35,1),palette:pt.palette,active:true});
  }

  // Runners + Batter
  const runners=[];
  const scoreFlashes=[];
  const outRings=[];
  const safeRings=[];
  for(const rp of script.runnerPaths??[]){
    const batterBox=batterBoxPoint(rp.battingHand??script.batter?.battingHand);
    if(rp.path.length===1){
      const basePt=rp.isBatter?batterBox:(BASE_POINTS[rp.path[0]]??BASE_POINTS.home);
      const isOutK=rp.isBatter&&rp.outAtBase==='home'&&t>=pitchEnd;
      runners.push({...rp,x:basePt.x,y:basePt.y,alpha:isOutK?clamp(1-(t-pitchEnd)*2,0.25,1):1});
      continue;
    }
    if(t<rp.startT){
      const startPt=rp.isBatter?batterBox:(BASE_POINTS[rp.path[0]]??BASE_POINTS.home);
      runners.push({...rp,x:startPt.x,y:startPt.y,alpha:1});
      continue;
    }
    const rawU=(t-rp.startT)/Math.max(0.001,rp.endT-rp.startT);
    const maxP=rp.maxProgress??1;
    const progressU=rp.retreatToStart
      ?(rawU<=0.5?easeInOutQuad(Math.min(1,rawU*2)):easeInOutQuad(Math.max(0,1-(rawU-0.5)*2)))
      :easeInOutQuad(Math.min(1,rawU));
    const u=progressU*maxP;
    const pos=interpolateBasePath(rp.path,u,rp.isBatter?batterBox:null);
    let alpha=1;
    if(rp.scored&&rawU>=0.95){
      const fade=(rawU-0.95)/0.12;
      alpha=clamp(1-fade,0,1);
      if(fade>=0&&fade<=1.2)scoreFlashes.push({x:BASE_POINTS.home.x,y:BASE_POINTS.home.y,progress:clamp(fade,0,1)});
    }
    if(rp.outAtBase&&rawU>=0.92){
      const fade=(rawU-0.92)/0.15;
      alpha=clamp(1-fade,0,1);
      if(fade>=0&&fade<=1.2)outRings.push({x:pos.x,y:pos.y,progress:clamp(fade,0,1)});
    }
    if(rp.safeOnHit&&!rp.scored&&!rp.outAtBase&&rawU>=0.94){
      const pulse=(rawU-0.94)/0.22;
      if(pulse>=0&&pulse<=1)safeRings.push({x:pos.x,y:pos.y,progress:pulse});
    }
    if(alpha>0.02)runners.push({...rp,x:pos.x,y:pos.y,alpha});
  }

  // Ball & Trails
  let ball={visible:false,x:400,y:414,z:0,scale:1,shadowAlpha:0,mode:'none',trail:[],isRelay:false,isWildThrow:false};
  const activeThrow=script.throws?.find(th=>t>=th.startT&&t<=th.endT+0.08);

  if(!script.pitch.skipPitch&&t<pitchEnd){
    const u=clamp(t/Math.max(0.001,pitchEnd),0,1);
    const p0=script.pitch.from,p2=script.pitch.to;
    const p1={x:(p0.x+p2.x)/2+script.pitch.curveOffset,y:(p0.y+p2.y)/2};
    const trail=[];
    for(let i=6;i>=0;i--){
      const st=clamp(u-i*0.06,0,1);
      trail.push({...quadPoint(p0,p1,p2,st),z:0});
    }
    const cur=trail.at(-1);
    ball={visible:true,x:cur.x,y:cur.y,z:0,scale:0.95,shadowAlpha:0.25,mode:'pitch',trail,isRelay:false,isWildThrow:false};
  }else if(script.batted&&t>=pitchEnd&&(t<=flightEnd||(!script.batted.hasBounce&&!activeThrow&&t<=flightEnd+0.12))){
    const u=clamp((t-pitchEnd)/Math.max(0.001,flightEnd-pitchEnd),0,1);
    const {from,target,shape,maxHeight}=script.batted;
    const steps=shape==='GROUND'?10:12;
    const trail=[];
    for(let i=steps;i>=0;i--){
      const su=clamp(u-i*(shape==='GROUND'?0.035:0.03),0,1);
      const pos=lerpPt(from,target,shape==='GROUND'?easeOutCubic(su):su);
      const z=shape==='GROUND'?Math.abs(Math.sin(su*Math.PI*3))*4*(1-su):Math.sin(su*Math.PI)*maxHeight;
      trail.push({...pos,z});
    }
    const cur=trail.at(-1);
    const scale=1+(cur.z/175)*0.85;
    ball={
      visible:true,
      x:cur.x,
      y:cur.y,
      z:cur.z,
      scale,
      shadowAlpha:cur.z>6?clamp(0.42-(cur.z/350),0.14,0.42):0.25,
      mode:shape==='GROUND'?'ground':shape==='LINE'?'line':'fly',
      trail,
      isRelay:false,
      isWildThrow:false
    };
  }else if(script.batted?.hasBounce&&t>flightEnd&&t<=pickupEnd){
    const u=clamp((t-flightEnd)/Math.max(0.001,pickupEnd-flightEnd),0,1);
    const from=script.batted.target;
    const to=script.batted.pickupTarget??from;
    const isBobbleErr=Boolean(script.batted.isError&&(script.batted.errorType==='GROUND_BOBBLE'||script.batted.errorType==='DROPPED_FLY'));
    const isDroppedFly=script.batted.errorType==='DROPPED_FLY';
    const bounceH=isDroppedFly?18:(script.batted.shape==='GROUND'?3:10);
    const trail=[];
    for(let i=7;i>=0;i--){
      const su=clamp(u-i*0.06,0,1);
      const pos=lerpPt(from,to,easeOutCubic(su));
      const z=isDroppedFly
        ?Math.max(0,bounceH*(1-su)*(1-su)+Math.abs(Math.sin(su*Math.PI*2))*5*(1-su))
        :Math.abs(Math.sin(su*Math.PI*2))*bounceH*(1-su);
      trail.push({...pos,z});
    }
    const cur=trail.at(-1);
    ball={
      visible:true,
      x:cur.x,
      y:cur.y,
      z:cur.z,
      scale:1+(cur.z/175)*0.5,
      shadowAlpha:0.28,
      mode:isBobbleErr?'bobble':'bounce',
      trail,
      isRelay:false,
      isWildThrow:false
    };
  }else if(activeThrow){
    const u=clamp((t-activeThrow.startT)/Math.max(0.001,activeThrow.endT-activeThrow.startT),0,1);
    const isWild=Boolean(activeThrow.isWildThrow);
    const trail=[];
    for(let i=5;i>=0;i--){
      const su=clamp(u-i*0.07,0,1);
      const pos=lerpPt(activeThrow.from,activeThrow.to,su);
      const z=isWild&&activeThrow.wildArchHigh?Math.sin(su*Math.PI)*22:0;
      trail.push({...pos,z});
    }
    const cur=trail.at(-1);
    ball={visible:true,x:cur.x,y:cur.y,z:cur.z,scale:1+(cur.z/175)*0.45,shadowAlpha:0.25,mode:'throw',trail,isRelay:!!activeThrow.isRelay,isWildThrow:isWild};
  }else if(script.batted&&t>flightEnd){
    const endPos=script.throws?.length?script.throws.at(-1).to:(script.batted.pickupTarget??script.batted.target);
    ball={visible:!script.batted.homeRun,x:endPos.x,y:endPos.y,z:0,scale:1,shadowAlpha:0.25,mode:'rest',trail:[],isRelay:false,isWildThrow:false};
  }

  // Effects
  const contactFlash=script.batted&&t>=pitchEnd&&t<=pitchEnd+0.12
    ?{x:BASE_POINTS.home.x,y:BASE_POINTS.home.y,progress:(t-pitchEnd)/0.12}:null;
  const catchRing=script.batted?.caught&&t>=flightEnd&&t<=flightEnd+0.18
    ?{x:script.batted.target.x,y:script.batted.target.y,progress:(t-flightEnd)/0.18}:null;
  const wildThrowFx=script.throws?.find(th=>th.isWildThrow);
  let bounceRing=null;
  if(script.batted?.isError&&script.batted.errorType==='THROWING_ERROR'&&wildThrowFx&&t>=wildThrowFx.endT-0.06&&t<=wildThrowFx.endT+0.18){
    const baseKey=wildThrowFx.wildMissedBase==='second'?'second':'first';
    const mp=BASE_POINTS[baseKey]??wildThrowFx.to;
    bounceRing={x:mp.x,y:mp.y,progress:clamp((t-(wildThrowFx.endT-0.06))/0.24,0,1),isError:true};
  }else if(script.batted?.hasBounce&&t>=flightEnd&&t<=flightEnd+0.20){
    bounceRing={x:script.batted.target.x,y:script.batted.target.y,progress:(t-flightEnd)/0.20,isError:!!script.batted.isError};
  }
  const hrBurst=script.batted?.homeRun&&t>=flightEnd
    ?{x:script.batted.target.x,y:script.batted.target.y,progress:clamp((t-flightEnd)/0.34,0,1)}:null;
  const callout=script.callout&&t>=script.callout.showAtT
    ?{...script.callout,alpha:clamp((t-script.callout.showAtT)/0.1,0,1)}:null;

  return {
    phase,
    t,
    defenders,
    transitionActors,
    runners,
    ball,
    effects:{contactFlash,catchRing,bounceRing,hrBurst,scoreFlashes,outRings,safeRings,callout}
  };
}

function drawCrowdDot(ctx,x,y,idx,occupancyPct,palette){
  // Distribución determinista: primeros asientos cerca del terreno/home y luego se llenan gradas altas
  const threshold=((idx*37)%100);
  if(threshold>=occupancyPct)return;
  const pick=idx%5;
  ctx.fillStyle=pick===0?(palette?.primary??'#3b82f6')
    :pick===1?(palette?.secondary??'#fbbf24')
    :pick===2?'rgba(241,245,249,0.78)'
    :pick===3?(palette?.primary??'#60a5fa')
    :'rgba(203,213,225,0.62)';
  // Respaldo del asiento + silueta sutil del aficionado
  ctx.fillRect(x-2.2,y-1.6,4.4,3.2);
  ctx.beginPath();
  ctx.arc(x,y-1.4,1.75,0,Math.PI*2);
  ctx.fill();
}

function drawStadiumStands(ctx,w,h,stadiumId,occupancyPct=68,crowdPalette=null){
  ctx.save();
  // Main grandstand behind home plate & along lower 1B/3B foul lines (sin cubrir los bullpens)
  ctx.fillStyle='rgba(15,23,42,0.9)';
  ctx.strokeStyle='rgba(148,163,184,0.24)';
  ctx.lineWidth=1.5;
  ctx.beginPath();
  ctx.moveTo(156,356);
  ctx.lineTo(356,574);
  ctx.quadraticCurveTo(400,596,444,574);
  ctx.lineTo(644,356);
  ctx.lineTo(682,386);
  ctx.lineTo(468,598);
  ctx.lineTo(332,598);
  ctx.lineTo(118,386);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Tier lines, section aisles & fan attendance dots in main grandstand (4 gradas)
  let seatIdx=0;
  for(const [ti,offset] of [7,15,23,31].entries()){
    ctx.strokeStyle='rgba(100,116,139,0.24)';
    ctx.lineWidth=1;
    ctx.beginPath();
    ctx.moveTo(148-offset*0.45,364+offset*0.45);
    ctx.lineTo(348+offset*0.2,584-offset*0.2);
    ctx.quadraticCurveTo(400,602-offset*0.25,452-offset*0.2,584-offset*0.2);
    ctx.lineTo(652+offset*0.45,364+offset*0.45);
    ctx.stroke();

    ctx.save();
    ctx.globalAlpha=0.52;
    const xL0=150-offset*0.45,yL0=364+offset*0.45,xL1=346+offset*0.2,yL1=582-offset*0.2;
    const xR0=454-offset*0.2,yR0=582-offset*0.2,xR1=650+offset*0.45,yR1=364+offset*0.45;
    for(let s=0;s<28;s++){
      if(s%7===0)continue; // pasillo entre secciones
      const t=(s+0.5)/28;
      drawCrowdDot(ctx,xL0+(xL1-xL0)*t,yL0+(yL1-yL0)*t,seatIdx+ti*7,occupancyPct,crowdPalette);
      drawCrowdDot(ctx,xR0+(xR1-xR0)*t,yR0+(yR1-yR0)*t,seatIdx+ti*11+3,occupancyPct,crowdPalette);
      seatIdx++;
    }
    for(let s=0;s<12;s++){
      const t=(s+0.5)/12;
      const hx=xL1+(xR0-xL1)*t;
      const hy=yL1+Math.sin(t*Math.PI)*9;
      drawCrowdDot(ctx,hx,hy,seatIdx+ti*5+1,occupancyPct,crowdPalette);
      seatIdx++;
    }
    ctx.restore();
  }

  // Outfield bleachers: ONLY Estadio Cibao has outfield stands (4 hileras detalladas)
  if(stadiumHasOutfieldStands(stadiumId)){
    ctx.beginPath();
    ctx.moveTo(68,186);
    ctx.quadraticCurveTo(400,-72,732,186);
    ctx.lineTo(754,154);
    ctx.quadraticCurveTo(400,-112,46,154);
    ctx.closePath();
    ctx.fillStyle='rgba(15,23,42,0.94)';
    ctx.fill();
    ctx.strokeStyle='rgba(245,158,11,0.38)';
    ctx.lineWidth=1.5;
    ctx.stroke();

    for(const [bi,dy] of [-8,-16,-24,-32].entries()){
      ctx.strokeStyle='rgba(148,163,184,0.22)';
      ctx.lineWidth=1;
      ctx.beginPath();
      ctx.moveTo(60,174+dy*0.45);
      ctx.quadraticCurveTo(400,-84+dy*0.8,740,174+dy*0.45);
      ctx.stroke();

      ctx.save();
      ctx.globalAlpha=0.52;
      const yEdge=174+dy*0.45,yCtrl=-84+dy*0.8;
      for(let s=0;s<52;s++){
        if(s%13===0)continue; // pasillos verticales
        const t=(s+0.5)/52;
        const bx=(1-t)*(1-t)*60+2*(1-t)*t*400+t*t*740;
        const by=(1-t)*(1-t)*yEdge+2*(1-t)*t*yCtrl+t*t*yEdge;
        drawCrowdDot(ctx,bx,by,seatIdx+bi*13+s,occupancyPct,crowdPalette);
      }
      ctx.restore();
    }
    ctx.fillStyle='rgba(251,191,36,0.58)';
    ctx.font='700 9px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign='center';
    ctx.fillText('GRADAS JARDINES · ESTADIO CIBAO',400,20);
  }
  ctx.restore();
}

export function drawStadiumField(ctx,w=RADAR_WIDTH,h=RADAR_HEIGHT,occupiedBases=new Set(),activeBatHand=null,stadiumId='quisqueya',occupancyPct=68,crowdPalette=null){
  // 1. Night stadium backdrop
  const bg=ctx.createLinearGradient(0,0,0,h);
  bg.addColorStop(0,'#060d1a');
  bg.addColorStop(0.55,'#0b1628');
  bg.addColorStop(1,'#08111f');
  ctx.fillStyle=bg;
  ctx.fillRect(0,0,w,h);

  // Overhead stadium floodlight cones
  for(const [lx,ly,color] of [[150,20,'rgba(96,165,250,0.08)'],[650,20,'rgba(254,243,199,0.07)']]){
    const cone=ctx.createRadialGradient(lx,ly,10,400,320,460);
    cone.addColorStop(0,color);
    cone.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=cone;
    ctx.fillRect(0,0,w,h);
  }

  // Stadium stands (OF bleachers exclusively for Estadio Cibao)
  drawStadiumStands(ctx,w,h,stadiumId,occupancyPct,crowdPalette);

  // 2. Fair territory clip path (home -> left pole -> fence arc -> right pole)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(BASE_POINTS.home.x,BASE_POINTS.home.y);
  ctx.lineTo(FENCE_LEFT.x,FENCE_LEFT.y);
  ctx.quadraticCurveTo(FENCE_CTRL.x,FENCE_CTRL.y,FENCE_RIGHT.x,FENCE_RIGHT.y);
  ctx.closePath();
  ctx.clip();

  // Base dark emerald turf
  ctx.fillStyle='#0f3428';
  ctx.fillRect(0,0,w,h);

  // Alternating mowed grass stripes
  ctx.fillStyle='#144233';
  for(let x=-20;x<w+40;x+=36){
    ctx.fillRect(x,0,18,h);
  }

  // Warning track near fence
  ctx.beginPath();
  ctx.moveTo(FENCE_LEFT.x,FENCE_LEFT.y);
  ctx.quadraticCurveTo(FENCE_CTRL.x,FENCE_CTRL.y,FENCE_RIGHT.x,FENCE_RIGHT.y);
  ctx.lineWidth=34;
  ctx.strokeStyle='rgba(74,52,35,0.85)';
  ctx.stroke();
  ctx.restore();

  // 3. Outfield wall + yellow top rail + foul poles
  ctx.beginPath();
  ctx.moveTo(FENCE_LEFT.x,FENCE_LEFT.y);
  ctx.quadraticCurveTo(FENCE_CTRL.x,FENCE_CTRL.y,FENCE_RIGHT.x,FENCE_RIGHT.y);
  ctx.lineWidth=6;
  ctx.strokeStyle='#1e3a5f';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(FENCE_LEFT.x,FENCE_LEFT.y);
  ctx.quadraticCurveTo(FENCE_CTRL.x,FENCE_CTRL.y,FENCE_RIGHT.x,FENCE_RIGHT.y);
  ctx.lineWidth=2.5;
  ctx.strokeStyle='#f59e0b';
  ctx.stroke();

  // Distance markers (real stadium dimensions)
  const dims=stadiumById(stadiumId)?.dimensions??{leftField:335,centerField:411,rightField:335};
  ctx.fillStyle='rgba(226,232,240,0.5)';
  ctx.font='700 10px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign='center';
  ctx.fillText(String(dims.leftField??335),92,184);
  ctx.fillText(String(dims.centerField??411),400,56);
  ctx.fillText(String(dims.rightField??335),708,184);

  // 4. Infield dirt skin
  ctx.beginPath();
  ctx.moveTo(400,256);
  ctx.quadraticCurveTo(558,286,554,412);
  ctx.lineTo(400,554);
  ctx.lineTo(246,412);
  ctx.quadraticCurveTo(242,286,400,256);
  ctx.closePath();
  ctx.fillStyle='#6f5138';
  ctx.fill();
  ctx.lineWidth=1.5;
  ctx.strokeStyle='rgba(214,178,139,0.35)';
  ctx.stroke();

  // Inner infield grass diamond
  ctx.beginPath();
  ctx.moveTo(400,312);
  ctx.lineTo(494,406);
  ctx.lineTo(400,500);
  ctx.lineTo(306,406);
  ctx.closePath();
  ctx.fillStyle='#144233';
  ctx.fill();

  // Foul lines
  ctx.beginPath();
  ctx.moveTo(BASE_POINTS.home.x,BASE_POINTS.home.y);
  ctx.lineTo(FENCE_LEFT.x,FENCE_LEFT.y);
  ctx.moveTo(BASE_POINTS.home.x,BASE_POINTS.home.y);
  ctx.lineTo(FENCE_RIGHT.x,FENCE_RIGHT.y);
  ctx.lineWidth=2;
  ctx.strokeStyle='rgba(241,245,249,0.75)';
  ctx.stroke();

  // Basepaths
  ctx.beginPath();
  ctx.moveTo(BASE_POINTS.home.x,BASE_POINTS.home.y);
  ctx.lineTo(BASE_POINTS.first.x,BASE_POINTS.first.y);
  ctx.lineTo(BASE_POINTS.second.x,BASE_POINTS.second.y);
  ctx.lineTo(BASE_POINTS.third.x,BASE_POINTS.third.y);
  ctx.closePath();
  ctx.lineWidth=1.5;
  ctx.strokeStyle='rgba(241,245,249,0.45)';
  ctx.stroke();

  // Pitcher's mound & rubber
  ctx.beginPath();
  ctx.arc(BASE_POINTS.mound.x,BASE_POINTS.mound.y,17,0,Math.PI*2);
  ctx.fillStyle='#805e42';
  ctx.fill();
  ctx.fillStyle='#f8fafc';
  ctx.fillRect(BASE_POINTS.mound.x-6,BASE_POINTS.mound.y-1.5,12,3);

  // Home plate dirt circle & batter boxes
  ctx.beginPath();
  ctx.arc(BASE_POINTS.home.x,BASE_POINTS.home.y,26,0,Math.PI*2);
  ctx.fillStyle='#6f5138';
  ctx.fill();
  ctx.strokeStyle=activeBatHand==='D'?'rgba(251,191,36,0.72)':'rgba(241,245,249,0.4)';
  ctx.lineWidth=activeBatHand==='D'?1.6:1.2;
  ctx.strokeRect(BASE_POINTS.home.x-22,BASE_POINTS.home.y-12,11,22);
  ctx.strokeStyle=activeBatHand==='Z'?'rgba(251,191,36,0.72)':'rgba(241,245,249,0.4)';
  ctx.lineWidth=activeBatHand==='Z'?1.6:1.2;
  ctx.strokeRect(BASE_POINTS.home.x+11,BASE_POINTS.home.y-12,11,22);

  // Home plate pentagon
  ctx.beginPath();
  ctx.moveTo(BASE_POINTS.home.x-6,BASE_POINTS.home.y-4);
  ctx.lineTo(BASE_POINTS.home.x+6,BASE_POINTS.home.y-4);
  ctx.lineTo(BASE_POINTS.home.x+6,BASE_POINTS.home.y+2);
  ctx.lineTo(BASE_POINTS.home.x,BASE_POINTS.home.y+7);
  ctx.lineTo(BASE_POINTS.home.x-6,BASE_POINTS.home.y+2);
  ctx.closePath();
  ctx.fillStyle='#f8fafc';
  ctx.fill();

  // Bases (1B, 2B, 3B)
  for(const key of BASE_KEYS){
    const pt=BASE_POINTS[key];
    const occ=occupiedBases.has(key);
    ctx.save();
    ctx.translate(pt.x,pt.y);
    ctx.rotate(Math.PI/4);
    if(occ){
      ctx.shadowColor='#f59e0b';
      ctx.shadowBlur=12;
    }
    ctx.fillStyle=occ?'#fde68a':'#f8fafc';
    ctx.strokeStyle='#0f172a';
    ctx.lineWidth=1.5;
    ctx.fillRect(-6.5,-6.5,13,13);
    ctx.strokeRect(-6.5,-6.5,13,13);
    ctx.restore();
  }
}

export function drawPlayerToken(ctx,token,palette,{isOffense=false,radius=14,labelText='',alpha=1,highlight=false}={}){
  ctx.save();
  ctx.globalAlpha=alpha;
  const {x,y}=token;

  // Ground shadow
  ctx.beginPath();
  ctx.ellipse(x,y+radius-1,radius*0.85,radius*0.42,0,0,Math.PI*2);
  ctx.fillStyle='rgba(2,6,23,0.55)';
  ctx.fill();

  // Outer halo for offense or active defender
  if(isOffense||highlight){
    ctx.beginPath();
    ctx.arc(x,y,radius+3,0,Math.PI*2);
    ctx.strokeStyle=isOffense?'rgba(255,255,255,0.8)':'rgba(251,191,36,0.75)';
    ctx.lineWidth=1.6;
    ctx.stroke();
  }

  // Disc fill
  const grad=ctx.createRadialGradient(x-radius*0.35,y-radius*0.35,2,x,y,radius);
  grad.addColorStop(0,palette.secondary);
  grad.addColorStop(0.32,palette.primary);
  grad.addColorStop(1,palette.primary);
  ctx.beginPath();
  ctx.arc(x,y,radius,0,Math.PI*2);
  ctx.fillStyle=grad;
  ctx.fill();

  ctx.lineWidth=2;
  ctx.strokeStyle=palette.secondary;
  ctx.stroke();

  // Center badge text (role or order #)
  ctx.fillStyle=palette.text;
  ctx.font=`800 ${labelText.length>2?9.5:10.5}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.fillText(labelText,x,y+0.5);

  // Micro surname pill below disc
  const surname=token.surname??'';
  if(surname){
    ctx.font='700 10px "Segoe UI", system-ui, sans-serif';
    const textW=ctx.measureText(surname).width;
    const pillW=textW+10,pillH=14;
    const px=x-pillW/2,py=y+radius+3;
    ctx.fillStyle='rgba(7,14,27,0.88)';
    ctx.strokeStyle='rgba(148,163,184,0.32)';
    ctx.lineWidth=1;
    ctx.beginPath();
    ctx.roundRect(px,py,pillW,pillH,4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle='#f8fafc';
    ctx.textBaseline='middle';
    ctx.fillText(surname,x,py+pillH/2+0.5);
  }
  ctx.restore();
}

function drawCallout(ctx,callout){
  if(!callout?.text)return;
  const tones={
    gold:{bg:'rgba(120,53,15,0.94)',border:'#fbbf24',text:'#fef3c7'},
    green:{bg:'rgba(6,78,59,0.94)',border:'#34d399',text:'#ecfdf5'},
    red:{bg:'rgba(127,29,29,0.94)',border:'#f87171',text:'#fef2f2'},
    cyan:{bg:'rgba(12,74,110,0.94)',border:'#38bdf8',text:'#e0f2fe'},
    amber:{bg:'rgba(124,45,18,0.94)',border:'#fb923c',text:'#ffedd5'}
  };
  const style=tones[callout.tone]??tones.cyan;
  ctx.save();
  ctx.globalAlpha=callout.alpha??1;
  ctx.font='800 12px "Segoe UI", system-ui, sans-serif';
  const w=ctx.measureText(callout.text).width+20;
  const h=24;
  const x=clamp(callout.anchor.x,w/2+14,RADAR_WIDTH-w/2-14);
  const y=clamp(callout.anchor.y-36,24,RADAR_HEIGHT-36);
  ctx.fillStyle=style.bg;
  ctx.strokeStyle=style.border;
  ctx.lineWidth=1.5;
  ctx.beginPath();
  ctx.roundRect(x-w/2,y-h/2,w,h,999);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle=style.text;
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.fillText(callout.text,x,y+0.5);
  ctx.restore();
}

export function drawBallAndEffects(ctx,frame){
  const {ball,effects}=frame;
  if(effects.contactFlash){
    const {x,y,progress}=effects.contactFlash;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x,y,6+progress*20,0,Math.PI*2);
    ctx.strokeStyle=`rgba(254,240,138,${1-progress})`;
    ctx.lineWidth=2.5;
    ctx.stroke();
    ctx.restore();
  }
  if(effects.catchRing){
    const {x,y,progress}=effects.catchRing;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x,y,10+progress*18,0,Math.PI*2);
    ctx.strokeStyle=`rgba(52,211,153,${1-progress})`;
    ctx.lineWidth=2.5;
    ctx.stroke();
    ctx.restore();
  }
  if(effects.bounceRing){
    const {x,y,progress,isError}=effects.bounceRing;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x,y,8+progress*22,0,Math.PI*2);
    ctx.strokeStyle=isError?`rgba(251,146,60,${1-progress})`:`rgba(52,211,153,${1-progress})`;
    ctx.lineWidth=2.5;
    ctx.stroke();
    ctx.restore();
  }
  for(const ring of effects.safeRings??[]){
    ctx.save();
    ctx.beginPath();
    ctx.arc(ring.x,ring.y,11+ring.progress*18,0,Math.PI*2);
    ctx.strokeStyle=`rgba(52,211,153,${1-ring.progress})`;
    ctx.lineWidth=2.5;
    ctx.stroke();
    ctx.restore();
  }
  if(effects.hrBurst){
    const {x,y,progress}=effects.hrBurst;
    ctx.save();
    const grad=ctx.createRadialGradient(x,y,2,x,y,16+progress*42);
    grad.addColorStop(0,`rgba(254,240,138,${0.85*(1-progress)})`);
    grad.addColorStop(0.5,`rgba(249,115,22,${0.65*(1-progress)})`);
    grad.addColorStop(1,'rgba(249,115,22,0)');
    ctx.fillStyle=grad;
    ctx.beginPath();
    ctx.arc(x,y,16+progress*42,0,Math.PI*2);
    ctx.fill();
    ctx.restore();
  }
  for(const flash of effects.scoreFlashes??[]){
    ctx.save();
    ctx.beginPath();
    ctx.arc(flash.x,flash.y,12+flash.progress*24,0,Math.PI*2);
    ctx.strokeStyle=`rgba(251,191,36,${1-flash.progress})`;
    ctx.lineWidth=3;
    ctx.stroke();
    ctx.restore();
  }
  for(const ring of effects.outRings??[]){
    ctx.save();
    ctx.beginPath();
    ctx.arc(ring.x,ring.y,10+ring.progress*18,0,Math.PI*2);
    ctx.strokeStyle=`rgba(239,68,68,${1-ring.progress})`;
    ctx.lineWidth=2.5;
    ctx.stroke();
    ctx.restore();
  }

  if(!ball?.visible)return;

  // Trail
  if(ball.trail?.length>=2){
    ctx.save();
    ctx.lineCap='round';
    if(ball.mode==='bobble'){
      ctx.setLineDash([4,5]);
      ctx.strokeStyle='rgba(251,146,60,0.92)';
      ctx.lineWidth=2.8;
    }else if(ball.mode==='ground'||ball.mode==='bounce'){
      ctx.setLineDash([4,6]);
      ctx.strokeStyle=ball.mode==='bounce'?'rgba(110,231,183,0.85)':'rgba(254,240,138,0.85)';
      ctx.lineWidth=2.5;
    }else if(ball.mode==='throw'){
      ctx.strokeStyle=ball.isWildThrow?'rgba(251,146,60,0.92)':ball.isRelay?'rgba(125,211,252,0.55)':'rgba(56,189,248,0.92)';
      ctx.lineWidth=ball.isWildThrow?3.2:ball.isRelay?2:3;
    }else if(ball.mode==='pitch'){
      ctx.strokeStyle='rgba(224,242,254,0.75)';
      ctx.lineWidth=2.4;
    }else if(ball.mode==='line'){
      ctx.strokeStyle='rgba(254,240,138,0.92)';
      ctx.lineWidth=3;
    }else{
      ctx.strokeStyle='rgba(253,224,71,0.55)';
      ctx.lineWidth=2.2;
    }
    ctx.beginPath();
    ball.trail.forEach((pt,i)=>{
      const py=pt.y-(pt.z??0);
      if(i===0)ctx.moveTo(pt.x,py);
      else ctx.lineTo(pt.x,py);
    });
    ctx.stroke();
    ctx.restore();
  }

  // Ball ground shadow
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(ball.x,ball.y+2,4.5*ball.scale,2.4*ball.scale,0,0,Math.PI*2);
  ctx.fillStyle=`rgba(2,6,23,${ball.shadowAlpha})`;
  ctx.fill();

  // Ball sphere
  const by=ball.y-(ball.z??0);
  const r=4.4*ball.scale;
  ctx.beginPath();
  ctx.arc(ball.x,by,r,0,Math.PI*2);
  ctx.fillStyle='#ffffff';
  ctx.shadowColor=ball.mode==='throw'?'#38bdf8':'#fef08a';
  ctx.shadowBlur=8;
  ctx.fill();
  ctx.lineWidth=1;
  ctx.strokeStyle='#1e293b';
  ctx.stroke();
  ctx.restore();
}

const BULLPEN_TONE_COLORS=Object.freeze({
  cold:'#38bdf8',
  warm:'#f59e0b',
  hot:'#22c55e',
  overheated:'#ef4444'
});

function drawDugouts(ctx,settled){
  const dugouts=settled?.dugouts;
  if(!dugouts)return;
  for(const side of ['away','home']){
    const d=dugouts[side];
    if(!d)continue;
    ctx.save();
    ctx.translate(d.x,d.y);
    ctx.rotate(d.angle);
    ctx.fillStyle='rgba(15,23,42,0.92)';
    ctx.strokeStyle=d.palette?.secondary??'rgba(148,163,184,0.45)';
    ctx.lineWidth=1.5;
    ctx.beginPath();
    ctx.roundRect(-34,-10,68,20,4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle=d.palette?.primary??'#334155';
    ctx.fillRect(-32,-9,64,4);
    ctx.fillStyle='#e2e8f0';
    ctx.font='700 8px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.fillText(`DUGOUT ${d.palette?.short??''}`.trim(),0,2);
    ctx.restore();
  }
}

function drawBullpenMounds(ctx,settled,pulsePhase=0){
  const bullpens=settled?.allBullpens
    ?['away','home'].flatMap(side=>settled.allBullpens[side]??[])
    :(settled?.bullpenMounds??[]);
  if(!bullpens.length)return;
  for(const m of bullpens){
    ctx.save();
    const plateX=m.plateX??m.x;
    const plateY=m.plateY??(m.y+34);
    const angle=m.angle??0;
    // Dirt lane parallel to foul line (mound -> bullpen home plate)
    ctx.beginPath();
    ctx.moveTo(m.x,m.y);
    ctx.lineTo(plateX,plateY);
    ctx.lineWidth=14;
    ctx.lineCap='round';
    ctx.strokeStyle='rgba(111,81,56,0.62)';
    ctx.stroke();

    // Pitching rubber oriented perpendicular to lane (parallel to foul line axis)
    ctx.save();
    ctx.translate(m.x,m.y);
    ctx.rotate(angle);
    ctx.fillStyle='rgba(248,250,252,0.85)';
    ctx.fillRect(-4,-1.5,8,3);
    ctx.restore();

    // Bullpen home plate at end of parallel lane
    ctx.fillStyle='rgba(248,250,252,0.72)';
    ctx.beginPath();
    ctx.arc(plateX,plateY,2.8,0,Math.PI*2);
    ctx.fill();

    if(m.pitcher){
      const color=BULLPEN_TONE_COLORS[m.pitcher.tone]??'#38bdf8';
      const pulse=0.55+0.45*Math.sin(pulsePhase*Math.PI*2);
      ctx.beginPath();
      ctx.arc(m.x,m.y,13+pulse*3,0,Math.PI*2);
      ctx.strokeStyle=color;
      ctx.globalAlpha=0.4+pulse*0.42;
      ctx.lineWidth=2;
      ctx.stroke();
      ctx.globalAlpha=1;

      // Animated warmup pitch travelling along parallel lane
      const ballT=(pulsePhase*1.6)%1;
      const bx=lerp(m.x,plateX,ballT);
      const by=lerp(m.y,plateY,ballT);
      ctx.beginPath();
      ctx.arc(bx,by,2.4,0,Math.PI*2);
      ctx.fillStyle='#ffffff';
      ctx.fill();

      drawPlayerToken(ctx,{x:m.x,y:m.y,surname:m.pitcher.surname},m.palette??{
        primary:'#0f172a',secondary:color,text:'#f8fafc'
      },{isOffense:false,radius:10,labelText:`BP${m.slot}`});

      // Temperature progress bar under surname
      const barW=44,barH=4.5;
      const barX=m.x-barW/2,barY=m.y+27;
      ctx.fillStyle='rgba(15,23,42,0.9)';
      ctx.fillRect(barX,barY,barW,barH);
      ctx.fillStyle=color;
      ctx.fillRect(barX,barY,Math.round(barW*clamp((m.pitcher.pct??0)/100,0,1)),barH);
      ctx.strokeStyle='rgba(148,163,184,0.4)';
      ctx.lineWidth=0.8;
      ctx.strokeRect(barX,barY,barW,barH);
    }else{
      ctx.fillStyle='rgba(148,163,184,0.55)';
      ctx.font='700 8px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign='center';
      ctx.fillText(`BP${m.slot}`,m.x,m.y+16);
    }
    ctx.restore();
  }
}

function renderSettledFrame(ctx,settled){
  const occupied=new Set((settled.runners??[]).map(r=>r.base));
  drawStadiumField(ctx,RADAR_WIDTH,RADAR_HEIGHT,occupied,settled.batter?.battingHand??null,settled.stadiumId??'quisqueya',settled.attendancePct??68,settled.crowdPalette??null);
  drawDugouts(ctx,settled);
  drawBullpenMounds(ctx,settled,0.25);
  for(const def of settled.defenders??[]){
    drawPlayerToken(ctx,{...def,x:def.homePos.x,y:def.homePos.y},settled.fieldingTeam.palette,{
      isOffense:false,radius:14,labelText:def.role
    });
  }
  for(const r of settled.runners??[]){
    const pt=BASE_POINTS[r.base]??BASE_POINTS.home;
    drawPlayerToken(ctx,{...r,x:pt.x,y:pt.y},settled.battingTeam.palette,{
      isOffense:true,radius:13,labelText:r.orderNumber?String(r.orderNumber):r.base.toUpperCase()
    });
  }
  if(settled.batter){
    const boxPt=batterBoxPoint(settled.batter.battingHand);
    drawPlayerToken(ctx,{...settled.batter,x:boxPt.x,y:boxPt.y},settled.battingTeam.palette,{
      isOffense:true,radius:13,labelText:'BAT'
    });
  }
}

function renderAnimatedFrame(ctx,script,t){
  const frame=evaluateRadarFrame(script,t);
  drawStadiumField(ctx,RADAR_WIDTH,RADAR_HEIGHT,new Set(),script.batter?.battingHand??null,activeSettled?.stadiumId??script.settledAfter?.stadiumId??'quisqueya',activeSettled?.attendancePct??script.settledAfter?.attendancePct??68,activeSettled?.crowdPalette??script.settledAfter?.crowdPalette??null);
  drawDugouts(ctx,script.settledAfter??activeSettled);
  drawBullpenMounds(ctx,script.settledAfter??activeSettled,t*2);
  for(const def of frame.defenders){
    drawPlayerToken(ctx,def,script.fieldingTeam.palette,{
      isOffense:false,radius:14,labelText:def.role,highlight:def.active
    });
  }
  for(const actor of frame.transitionActors??[]){
    drawPlayerToken(ctx,actor,actor.palette??script.fieldingTeam.palette,{
      isOffense:false,radius:13,alpha:actor.alpha??1,labelText:actor.role,highlight:actor.active
    });
  }
  for(const r of frame.runners){
    drawPlayerToken(ctx,r,script.battingTeam.palette,{
      isOffense:true,radius:13,alpha:r.alpha,labelText:r.isBatter?'BAT':(r.orderNumber?String(r.orderNumber):'COR')
    });
  }
  drawBallAndEffects(ctx,frame);
  if(frame.effects.callout)drawCallout(ctx,frame.effects.callout);
}

// Module-level rAF controller
let activeRafId=0;
let activeTimeoutId=0;
let activeCtx=null;
let activeScript=null;
let activeSettled=null;
let activeStartMs=0;
let activeDurationMs=0;

export function cancelLiveFieldRadar(){
  if(activeRafId){globalThis.cancelAnimationFrame?.(activeRafId);activeRafId=0;}
  if(activeTimeoutId){globalThis.clearTimeout?.(activeTimeoutId);activeTimeoutId=0;}
}

export function applyLiveRadarSpeed(newSpeed){
  if(!activeCtx||!activeScript)return;
  if(newSpeed==='instant'){
    cancelLiveFieldRadar();
    renderSettledFrame(activeCtx,activeScript.settledAfter??activeSettled);
    activeScript=null;
    return;
  }
  const scale=RADAR_SPEEDS[newSpeed]?.scale??1;
  const now=globalThis.performance?.now?.()??Date.now();
  const elapsed=Math.max(0,now-activeStartMs);
  const progress=activeDurationMs>0?clamp(elapsed/activeDurationMs,0,1):1;
  activeDurationMs=Math.max(120,activeScript.baseDurationMs*scale);
  activeStartMs=now-progress*activeDurationMs;
}

let lastRadarRoot=null;
let lastRadarGame=null;
let lastRadarScript=null;

export function computeLiveRadarDurationMs(script,speed='normal',{isReplay=false}={}){
  if(!script)return 0;
  const effectiveSpeed=(isReplay&&speed==='instant')?'normal':speed;
  if(effectiveSpeed==='instant')return 0;
  const scale=RADAR_SPEEDS[effectiveSpeed]?.scale??1;
  return Math.max(120,(script.baseDurationMs??0)*scale);
}

export function replayLastLiveFieldRadar(rootOverride=null,liveGameOverride=null){
  const root=rootOverride??lastRadarRoot;
  const liveGame=liveGameOverride??lastRadarGame;
  const script=lastRadarScript??liveGame?.lastAnimation??null;
  if(!root||!liveGame||!script)return false;
  liveGame.pendingAnimation=script;
  return mountLiveFieldRadar(root,liveGame,{isReplay:true});
}

export function mountLiveFieldRadar(root,liveGame,{isReplay=false}={}){
  cancelLiveFieldRadar();
  const canvas=root?.querySelector?.('#live-radar-canvas');
  if(!canvas)return false;
  const ctx=canvas.getContext?.('2d');
  if(!ctx)return false;

  const dpr=Math.min(globalThis.window?.devicePixelRatio||1,2);
  canvas.width=RADAR_WIDTH*dpr;
  canvas.height=RADAR_HEIGHT*dpr;
  ctx.setTransform(dpr,0,0,dpr,0,0);

  const settled=JSON.parse(canvas.dataset.radar||'{}');
  const script=liveGame?.pendingAnimation??null;
  lastRadarRoot=root;
  lastRadarGame=liveGame;
  if(script){
    lastRadarScript=script;
    if(liveGame)liveGame.lastAnimation=script;
  }
  if(liveGame)liveGame.pendingAnimation=null;
  const speed=liveGame?.speed??'normal';
  const effectiveSpeed=(isReplay&&speed==='instant')?'normal':speed;
  const durationMs=computeLiveRadarDurationMs(script,speed,{isReplay});

  activeCtx=ctx;
  activeSettled=settled;

  if(!script||durationMs<=0||typeof globalThis.requestAnimationFrame!=='function'){
    activeScript=null;
    renderSettledFrame(ctx,settled);
    return false;
  }

  activeScript=script;
  const scale=RADAR_SPEEDS[effectiveSpeed]?.scale??1;
  activeDurationMs=durationMs;
  activeStartMs=globalThis.performance?.now?.()??Date.now();

  const step=now=>{
    const elapsed=Math.max(0,now-activeStartMs);
    const t=clamp(elapsed/activeDurationMs,0,1);
    renderAnimatedFrame(ctx,script,t);
    if(t<1){
      activeRafId=globalThis.requestAnimationFrame(step);
    }else{
      activeRafId=0;
      if(script.halfChanged&&!script.gameFinished&&script.settledAfter?.status!=='FINISHED'){
        const transition=buildHalfInningTransitionScript(script,script.settledAfter);
        if(transition){
          activeTimeoutId=globalThis.setTimeout(()=>{
            activeTimeoutId=0;
            activeScript=transition;
            activeDurationMs=Math.max(120,transition.baseDurationMs*scale);
            activeStartMs=globalThis.performance?.now?.()??Date.now();
            activeRafId=globalThis.requestAnimationFrame(step);
          },220);
          return;
        }
      }
      if(script.halfChanged){
        activeTimeoutId=globalThis.setTimeout(()=>{
          activeTimeoutId=0;
          activeScript=null;
          renderSettledFrame(ctx,script.settledAfter??settled);
        },260);
      }else{
        activeScript=null;
        renderSettledFrame(ctx,script.settledAfter??settled);
      }
    }
  };
  activeRafId=globalThis.requestAnimationFrame(step);
  return true;
}
