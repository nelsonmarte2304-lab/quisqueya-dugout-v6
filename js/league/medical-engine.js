import {RULES} from '../core/rules.js';
import {readManagerProfile} from '../core/manager-profile.js';
import {coachingStaffBonuses} from './coaching-staff.js';
import {pruneBattingLineups} from './batting-lineups.js';
import {findNextDepthChartReplacement} from './depth-chart.js';
import {playerMlbPermissionUsage} from './mlb-permissions.js';
import {generateSocialPostsForEvent} from './social-feed.js';
import {tradePlayerOvr} from './trade-evaluation.js';

const addDays=(isoDate,days)=>new Date(Date.parse(isoDate+'T00:00:00Z')+days*86400000).toISOString().slice(0,10);

function hashSeed(str){
  let h=2166136261;
  for(let i=0;i<str.length;i++){
    h=Math.imul(h^str.charCodeAt(i),16777619);
  }
  return (h>>>0)||1;
}

function seededUnit(seedStr){
  return (hashSeed(seedStr)%10000)/10000;
}

const BATTER_INJURIES={
  leve:[
    {title:'Sobrecarga en el tendón de la corva',minDays:2,maxDays:5,penaltyPct:0.15},
    {title:'Esguince leve de tobillo',minDays:3,maxDays:5,penaltyPct:0.18},
    {title:'Contusión en la mano por pelotazo',minDays:2,maxDays:4,penaltyPct:0.12},
    {title:'Rigidez lumbar',minDays:2,maxDays:4,penaltyPct:0.14}
  ],
  moderada:[
    {title:'Distensión grado 1 en isquiotibial',minDays:7,maxDays:12,penaltyPct:0.22},
    {title:'Esguince moderado de muñeca',minDays:8,maxDays:14,penaltyPct:0.24},
    {title:'Tensión en el oblicuo izquierdo',minDays:9,maxDays:15,penaltyPct:0.25}
  ],
  grave:[
    {title:'Desgarro muscular en pantorrilla',minDays:21,maxDays:35,penaltyPct:0.25},
    {title:'Esguince severo de rodilla',minDays:24,maxDays:42,penaltyPct:0.25},
    {title:'Fractura por estrés en costilla',minDays:28,maxDays:45,penaltyPct:0.25}
  ]
};

const PITCHER_INJURIES={
  leve:[
    {title:'Ampolla en el dedo índice',minDays:2,maxDays:4,penaltyPct:0.12},
    {title:'Tendinitis leve en el antebrazo',minDays:3,maxDays:5,penaltyPct:0.16},
    {title:'Fatiga leve en el hombro de lanzar',minDays:2,maxDays:5,penaltyPct:0.15}
  ],
  moderada:[
    {title:'Inflamación en el manguito rotador',minDays:8,maxDays:15,penaltyPct:0.22},
    {title:'Sobrecarga en el flexor del codo',minDays:7,maxDays:14,penaltyPct:0.24},
    {title:'Distensión en la ingle al caer del montículo',minDays:9,maxDays:15,penaltyPct:0.20}
  ],
  grave:[
    {title:'Inflamación severa de codo',minDays:21,maxDays:40,penaltyPct:0.25},
    {title:'Desgarro en el dorsal ancho',minDays:28,maxDays:45,penaltyPct:0.25}
  ]
};

const ILLNESSES=[
  {title:'Cuadro viral / gripe estacional',minDays:2,maxDays:4,penaltyPct:0.15},
  {title:'Infección estomacal',minDays:2,maxDays:3,penaltyPct:0.14},
  {title:'Fiebre y deshidratación',minDays:2,maxDays:4,penaltyPct:0.18}
];

const INDISCIPLINE_EVENTS=[
  {title:'Llegada tarde injustificada a práctica oficial',minDays:1,maxDays:2,finePesos:35000},
  {title:'Ausencia en reunión técnica del clubhouse',minDays:1,maxDays:2,finePesos:50000},
  {title:'Incidente nocturno fuera de concentración',minDays:1,maxDays:2,finePesos:75000}
];

export function activeMedicalEventForPlayer(team,playerUid,date,career){
  const teams=career?.teams?Object.values(career.teams):[team].filter(Boolean);
  for(const club of teams){
    const ev=(club?.autoMedicalEvents??[]).find(item=>
      item.playerUid===playerUid&&item.startDate<=date&&date<item.returnDate
    );
    if(ev)return ev;
  }
  return null;
}

export function playerMedicalStatus(team,playerUid,date,career){
  const ev=activeMedicalEventForPlayer(team,playerUid,date,career);
  if(ev){
    return {
      status:ev.severity==='questionable'?'questionable':'out',
      event:ev,
      penaltyPct:ev.severity==='questionable'?(ev.penaltyPct??0.15):0,
      label:ev.severity==='questionable'
        ?`Cuestionable (-${Math.round((ev.penaltyPct??0.15)*100)}%): ${ev.title}`
        :`Baja Médica (${ev.returnDate}): ${ev.title}`
    };
  }
  const manual=(team?.injuryPeriods??[]).find(p=>p.playerUid===playerUid&&p.startDate<=date&&date<p.returnDate);
  if(manual){
    return {
      status:'out',
      event:{playerUid,startDate:manual.startDate,returnDate:manual.returnDate,severity:'out',kind:'injury',title:'Baja médica / IL'},
      penaltyPct:0,
      label:`Baja Médica (hasta ${manual.returnDate})`
    };
  }
  if(career&&date){
    const perm=playerMlbPermissionUsage(career,playerUid,date);
    if(perm?.shutdown){
      return {
        status:'out',
        event:{playerUid,startDate:date,returnDate:'2099-12-31',severity:'out',kind:'mlb_shutdown',title:perm.summaryLabel},
        penaltyPct:0,
        label:perm.summaryLabel
      };
    }
  }
  return {status:'healthy',event:null,penaltyPct:0,label:'Saludable'};
}

export function applyMedicalPenaltyToRatings(ratings,playerUid,team,date,career){
  if(!ratings||!date)return ratings;
  const status=playerMedicalStatus(team,playerUid,date,career);
  if(status.status!=='questionable'||!status.penaltyPct)return ratings;
  const factor=1-status.penaltyPct;
  const scaled={...ratings};
  const keys=['contact','power','eye','speed','fielding','arm','plateDiscipline',
    'controlRating','staminaRating','movementRating','stuffRating','velocityRating'];
  for(const key of keys){
    if(Number.isFinite(scaled[key])){
      scaled[key]=Math.max(15,Math.round(scaled[key]*factor));
    }
  }
  return scaled;
}

export function placePlayerOnInjuredList(career,playerUid,date){
  const teamUid=career?.manager?.currentTeamUid;
  const team=career?.teams?.[teamUid];
  if(!team||!team.candidatePlayerUids?.includes(playerUid))
    throw Error('Selecciona un jugador de tu franquicia para enviarlo a Lista de Lesionados.');
  const current=activeMedicalEventForPlayer(team,playerUid,date,career);
  const startDate=date;
  const returnDate=current?.returnDate&&current.returnDate>startDate?current.returnDate:addDays(startDate,7);
  const nextEvent={
    id:current?.id??`med_il_${startDate}_${playerUid}`,
    playerUid,
    teamUid,
    kind:current?.kind??'injury',
    tier:current?.tier??'moderada',
    severity:'out',
    title:current?.title??'Enviado a Lista de Lesionados (IL)',
    startDate,
    returnDate,
    penaltyPct:0,
    autoMedical:true
  };
  const nextAuto=[
    ...(team.autoMedicalEvents??[]).filter(e=>!(e.playerUid===playerUid&&e.startDate<=date&&date<e.returnDate)),
    nextEvent
  ];
  const injuredListUids=Array.from(new Set([...(team.injuredListUids??[]),playerUid]));
  const updatedTeam={...team,autoMedicalEvents:nextAuto,injuredListUids};
  const nextCareerForLookup={
    ...career,
    teams:{...career.teams,[teamUid]:updatedTeam}
  };
  let replacement=null;
  if(Array.isArray(team.dailyRosterUids)){
    const hadDaily=team.dailyRosterUids.includes(playerUid);
    const filteredDaily=team.dailyRosterUids.filter(uid=>uid!==playerUid);
    if(hadDaily&&filteredDaily.length<RULES.dailyRosterMax&&Array.isArray(team.weeklyRosterUids)&&team.weeklyRosterUids.length){
      const rep=findNextDepthChartReplacement(nextCareerForLookup,updatedTeam,playerUid,date,{
        excludeUids:new Set(filteredDaily),
        weeklySet:new Set(team.weeklyRosterUids),
        dailyList:filteredDaily
      });
      if(rep){
        filteredDaily.push(rep.playerUid);
        replacement=rep;
      }
    }
    updatedTeam.dailyRosterUids=filteredDaily;
  }
  if(team.rosterPlan&&typeof team.rosterPlan==='object'){
    const nextPlan={...team.rosterPlan};
    if(team.rosterPlan.daily){
      const weekByDate=new Map((career.universe?.rosterCalendar??[]).map(r=>[r.date,r.week]));
      const nextDaily=Object.fromEntries(
        Object.entries(team.rosterPlan.daily).map(([d,list])=>{
          if(d<date||!Array.isArray(list))return [d,list];
          const hadPlayer=list.includes(playerUid);
          const filtered=list.filter(uid=>uid!==playerUid);
          if(hadPlayer&&filtered.length<RULES.dailyRosterMax){
            const wk=weekByDate.get(d);
            const weeklyList=wk?team.rosterPlan.weekly?.[wk]:null;
            if(Array.isArray(weeklyList)&&weeklyList.length){
              const rep=findNextDepthChartReplacement(nextCareerForLookup,updatedTeam,playerUid,d,{
                excludeUids:new Set(filtered),
                weeklySet:new Set(weeklyList),
                dailyList:filtered
              });
              if(rep){
                filtered.push(rep.playerUid);
                if(d===date&&!replacement)replacement=rep;
              }
            }
          }
          return [d,filtered];
        })
      );
      nextPlan.daily=nextDaily;
      if(team.rosterPlan.battingLineups){
        nextPlan.battingLineups=pruneBattingLineups(team.rosterPlan.battingLineups,nextDaily);
      }
    }
    if(team.rosterPlan.startingPitchers){
      nextPlan.startingPitchers=Object.fromEntries(
        Object.entries(team.rosterPlan.startingPitchers).filter(([d,uid])=>!(d>=date&&uid===playerUid))
      );
    }
    updatedTeam.rosterPlan=nextPlan;
  }
  return {
    ...career,
    teams:{
      ...career.teams,
      [teamUid]:updatedTeam
    }
  };
}

export function resolveIndisciplineAction(career,messageId,action){
  const inbox=career?.universe?.inbox;
  if(!inbox||!Array.isArray(inbox.messages))return career;
  const msg=inbox.messages.find(m=>m.id===messageId);
  if(!msg||!msg.indisciplineEvent||msg.indisciplineEvent.status!=='pending')return career;
  const {playerUid,teamUid,finePesos=40000}=msg.indisciplineEvent;
  const player=career.players?.[playerUid];
  let nextPlayers=career.players;
  if(player){
    const currentMorale=Number.isFinite(player.moral)?player.moral:68;
    const delta=action==='fine'?-4:1;
    nextPlayers={
      ...career.players,
      [playerUid]:{...player,moral:Math.max(0,Math.min(100,currentMorale+delta))}
    };
  }
  const team=career.teams?.[teamUid];
  let nextTeams=career.teams;
  if(team&&action==='fine'){
    const prevFines=team.disciplinaryFinesPesos??0;
    nextTeams={
      ...career.teams,
      [teamUid]:{...team,disciplinaryFinesPesos:prevFines+finePesos}
    };
  }
  const resolutionText=action==='fine'
    ?`Multa económica aplicada (RD$${finePesos.toLocaleString('en-US')}).`
    :'Amonestación verbal registrada en el expediente del jugador.';
  const nextMessages=inbox.messages.map(m=>m.id===messageId?{
    ...m,
    read:true,
    resolved:true,
    indisciplineEvent:{...m.indisciplineEvent,status:action,resolutionText}
  }:m);
  return {
    ...career,
    players:nextPlayers,
    teams:nextTeams,
    universe:{...career.universe,inbox:{...inbox,messages:nextMessages}}
  };
}

function buildAutoEvent(player,teamUid,date,seedStr){
  const roll=seededUnit(seedStr);
  const isPitcher=player.listedPosition==='P';
  let kind='injury';
  let tier='leve';
  let template;

  if(roll<0.03){
    kind='indiscipline';
    tier='leve';
    template=INDISCIPLINE_EVENTS[hashSeed(seedStr+':ind')%INDISCIPLINE_EVENTS.length];
  }else if(roll<0.18){
    kind='illness';
    tier='leve';
    template=ILLNESSES[hashSeed(seedStr+':ill')%ILLNESSES.length];
  }else{
    const sevRoll=seededUnit(seedStr+':sev');
    if(sevRoll<0.62)tier='leve';
    else if(sevRoll<0.90)tier='moderada';
    else tier='grave';
    const pool=(isPitcher?PITCHER_INJURIES:BATTER_INJURIES)[tier];
    template=pool[hashSeed(seedStr+':tpl')%pool.length];
  }

  const span=template.maxDays-template.minDays+1;
  const days=template.minDays+(hashSeed(seedStr+':days')%span);
  const severity=(tier==='leve'&&kind!=='indiscipline'&&seededUnit(seedStr+':q')<0.55)
    ?'questionable'
    :'out';

  return {
    id:`med_${date}_${player.playerUid}`,
    playerUid:player.playerUid,
    teamUid,
    kind,
    tier,
    severity,
    title:template.title,
    startDate:date,
    returnDate:addDays(date,days),
    days,
    penaltyPct:severity==='questionable'?(template.penaltyPct??0.15):0,
    finePesos:template.finePesos??0,
    autoMedical:true
  };
}

export function dailyInjuryTriggerChance(career,teamUid,playedCount=0){
  const base=playedCount>0?0.12:0.04;
  if(!career||teamUid!==career.manager?.currentTeamUid)return base;
  const mult=(readManagerProfile(career).modifiers.injuryRiskMultiplier??1)*(1-(coachingStaffBonuses(career,teamUid).injuryRiskReduction??0));
  return Math.round(base*mult*10000)/10000;
}

export function aggravationTriggerChance(career,teamUid){
  const base=0.22;
  if(!career||teamUid!==career.manager?.currentTeamUid)return base;
  const mult=(readManagerProfile(career).modifiers.injuryRiskMultiplier??1)*(1-(coachingStaffBonuses(career,teamUid).injuryRiskReduction??0));
  return Math.round(base*mult*10000)/10000;
}

export function runDailyAutomaticMedicalEngine(career,completedGames,currentDate){
  if(!career?.teams||!career?.players||!currentDate)return {career,inboxMessages:[]};
  let next=career;
  const inboxMessages=[];
  const ownUid=career.manager?.currentTeamUid;

  const playedByTeam=new Map();
  for(const g of completedGames??[]){
    const m=g?.match;
    if(!m||m.status!=='FINISHED')continue;
    for(const side of ['away','home']){
      const tUid=m.teams?.[side]?.teamUid;
      if(!tUid)continue;
      if(!playedByTeam.has(tUid))playedByTeam.set(tUid,new Set());
      const set=playedByTeam.get(tUid);
      for(const uid of m.lineups?.[side]??[])set.add(uid);
      if(m.activePitchers?.[side])set.add(m.activePitchers[side]);
      for(const ev of m.events??[]){
        if(ev.pitcherUid)set.add(ev.pitcherUid);
        if(ev.batterUid)set.add(ev.batterUid);
      }
    }
  }

  const nextTeams={...next.teams};
  const socialAlerts=[];

  for(const [teamUid,team] of Object.entries(next.teams)){
    const prevAuto=(team.autoMedicalEvents??[]).filter(e=>e.returnDate>currentDate);
    const prevPeriods=team.injuryPeriods??[];
    const playedSet=playedByTeam.get(teamUid)??new Set();
    let updatedAuto=[...prevAuto];
    const ilSet=new Set((team.injuredListUids??[]).filter(uid=>
      updatedAuto.some(e=>e.playerUid===uid&&e.severity!=='questionable'&&e.startDate<=currentDate&&currentDate<e.returnDate)
    ));

    // 1. Revisar agravamiento si jugó estando Cuestionable
    for(let i=0;i<updatedAuto.length;i++){
      const ev=updatedAuto[i];
      if(ev.severity==='questionable'&&ev.startDate<currentDate&&playedSet.has(ev.playerUid)){
        const aggRoll=seededUnit(`agg:${currentDate}:${ev.playerUid}`);
        if(aggRoll<aggravationTriggerChance(next,teamUid)){
          const player=next.players[ev.playerUid];
          const extraDays=7+(hashSeed(`aggd:${currentDate}:${ev.playerUid}`)%8);
          const returnDate=addDays(currentDate,extraDays);
          const aggravated={
            ...ev,
            severity:'out',
            tier:'moderada',
            penaltyPct:0,
            title:`Agravamiento: ${ev.title}`,
            startDate:currentDate,
            returnDate,
            days:extraDays
          };
          updatedAuto[i]=aggravated;
          ilSet.add(ev.playerUid);
          if(teamUid===ownUid&&player){
            inboxMessages.push({
              id:`msg_med_agg_${currentDate}_${ev.playerUid}`,
              date:currentDate,
              category:'medical',
              priority:'urgent',
              sender:'Cuerpo Médico · LIDOM',
              subject:`Agravamiento médico: ${player.name} pasa a Baja Médica`,
              body:`${player.name} jugó con molestia leve (${ev.title}) y sufrió un agravamiento. Queda fuera de acción hasta el ${returnDate} (${extraDays} días) y pasa automáticamente a la Lista de Lesionados (IL).`,
              read:false,
              resolved:true,
              playerUid:ev.playerUid
            });
          }
        }
      }
    }

    // 2. Generar evento médico/enfermedad/indisciplina diario (máx 1 por equipo/día)
    const activeCandidates=(team.candidatePlayerUids??[]).filter(uid=>{
      const p=next.players[uid];
      if(!p||p.retired)return false;
      return !updatedAuto.some(e=>e.playerUid===uid&&e.startDate<=currentDate&&currentDate<e.returnDate)
        &&!prevPeriods.some(per=>per.playerUid===uid&&per.startDate<=currentDate&&currentDate<per.returnDate);
    });

    const alreadyTriggeredToday=updatedAuto.some(e=>e.startDate===currentDate);
    if(!alreadyTriggeredToday&&activeCandidates.length>=22){
      const triggerChance=dailyInjuryTriggerChance(next,teamUid,playedSet.size);
      const teamRoll=seededUnit(`medteam:${currentDate}:${teamUid}`);
      if(teamRoll<triggerChance){
        const pool=playedSet.size
          ?activeCandidates.filter(uid=>playedSet.has(uid))
          :activeCandidates;
        const pickPool=pool.length?pool:activeCandidates;
        const chosenUid=pickPool[hashSeed(`medpick:${currentDate}:${teamUid}`)%pickPool.length];
        const player=next.players[chosenUid];
        if(player){
          const ev=buildAutoEvent(player,teamUid,currentDate,`medev:${currentDate}:${chosenUid}`);
          updatedAuto.push(ev);
          if(ev.severity==='out'){
            ilSet.add(chosenUid);
          }
          const ovr=tradePlayerOvr(chosenUid)??65;
          if(ev.severity==='out'&&(ovr>=74||teamUid===ownUid)){
            socialAlerts.push({player,teamUid,ev});
          }
          if(teamUid===ownUid){
            if(ev.kind==='indiscipline'){
              inboxMessages.push({
                id:`msg_indiscipline_${currentDate}_${chosenUid}`,
                date:currentDate,
                category:'staff',
                priority:'urgent',
                sender:'Gerencia / Disciplina Interna',
                subject:`Falta disciplinaria: ${player.name}`,
                body:`Reportamos una indisciplina (${ev.title}). El jugador queda apartado por ${ev.days} día(s) hasta el ${ev.returnDate}. ¿Cómo deseas proceder?`,
                read:false,
                resolved:false,
                playerUid:chosenUid,
                indisciplineEvent:{
                  id:ev.id,
                  playerUid:chosenUid,
                  teamUid,
                  status:'pending',
                  finePesos:ev.finePesos||40000
                }
              });
            }else{
              const isQ=ev.severity==='questionable';
              inboxMessages.push({
                id:`msg_med_${currentDate}_${chosenUid}`,
                date:currentDate,
                category:'medical',
                priority:isQ?'normal':'urgent',
                sender:'Cuerpo Médico · LIDOM',
                subject:isQ
                  ?`Parte médico (Cuestionable): ${player.name}`
                  :`Baja médica oficial: ${player.name} (${ev.days} días)`,
                body:isQ
                  ?`${player.name} presenta ${ev.title}. Está catalogado como Cuestionable: puede jugar con una penalización de -${Math.round(ev.penaltyPct*100)}% en sus atributos (con riesgo de agravamiento), o puedes enviarlo a la IL desde Rosters.`
                  :`${player.name} sufrió ${ev.title}. Queda como No Apto hasta el ${ev.returnDate} y ha sido colocado automáticamente en la Lista de Lesionados (IL).`,
                read:false,
                resolved:true,
                playerUid:chosenUid
              });
            }
          }
        }
      }
    }

    nextTeams[teamUid]={
      ...team,
      autoMedicalEvents:updatedAuto,
      injuredListUids:[...ilSet]
    };
  }

  next={...next,teams:nextTeams};
  for(const alert of socialAlerts.slice(0,2)){
    next=generateSocialPostsForEvent(next,{
      type:'injury',
      date:currentDate,
      injury:{
        playerName:alert.player.name,
        teamUid:alert.teamUid,
        title:alert.ev.title,
        days:alert.ev.days,
        returnDate:alert.ev.returnDate
      }
    });
  }
  return {career:next,inboxMessages};
}
