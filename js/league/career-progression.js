import {isYoungOrDraftRookie,readManagerProfile} from '../core/manager-profile.js';
import {seasonYear} from './calendar-seasons.js';
import {infrastructureBonuses} from './club-infrastructure.js';
import {coachingStaffBonuses} from './coaching-staff.js';
import {trainingDays,trainingProgressByArea} from './training-plan.js';
import {injuryForDay} from './injuries.js';
import {playerTrainingPlan} from './player-training-plan.js';

export const PRACTICE_POINTS_PER_GAIN=10;
const MAX_RATING=99;
const areaRatings={
  batting:{key:'contact',label:'Contacto'},
  fielding:{key:'fielding',label:'Fildeo'},
  pitching:{key:'controlRating',label:'Control'},
  conditioning:{key:'speed',label:'Velocidad de carrera'}
};
const staminaRating={key:'staminaRating',label:'Stamina'};

export function careerProgressionForPlayer(career,player,week,beforeDate){
  const teamUid=career?.manager.currentTeamUid;
  const team=career?.teams[teamUid];
  if(!team?.candidatePlayerUids.includes(player.playerUid))return [];
  const {seasonLabel,rosterCalendar,calendarArchive=[]}=career.universe;
  const days=trainingDays(rosterCalendar,teamUid);
  const position=player.listedPosition;
  const canPractice=date=>!injuryForDay(team,player.playerUid,date,career);
  const areas=trainingProgressByArea(playerTrainingPlan(career,team,player.playerUid),days,position,week??days.at(-1)?.week,beforeDate,canPractice);
  const points=new Map(areas.map(area=>[area.activity,area.totalPoints]));
  for(const season of calendarArchive){
    if(seasonYear(season.seasonLabel)>=seasonYear(seasonLabel))continue;
    const plan=playerTrainingPlan(career,team,player.playerUid,season);
    const archivedDays=trainingDays(season.rosterCalendar,teamUid);
    for(const area of trainingProgressByArea(plan,archivedDays,position,archivedDays.at(-1)?.week,undefined,canPractice)){
      points.set(area.activity,points.get(area.activity)+area.totalPoints);
    }
  }
  const isProtected=Object.hasOwn(career.approvedDecisionSnapshot??{},player.name);
  const youthMult=readManagerProfile(career).modifiers.youthProgressionMultiplier??1;
  const appliesYouth=youthMult>1&&isYoungOrDraftRookie(player,seasonLabel);
  const academyMult=(infrastructureBonuses(team).trainingMultiplier??1)*(1+(coachingStaffBonuses(career,team?.teamUid).trainingGrowthBonus??0));
  const totalMult=(appliesYouth?youthMult:1)*academyMult;
  return [...points].map(([activity,rawPractice])=>{
    const practice=totalMult!==1?Math.round(rawPractice*totalMult*100)/100:rawPractice;
    const {key,label}=activity==='conditioning'&&position==='P'?staminaRating:areaRatings[activity];
    const legacy=player.legacyRatings?.[key];
    const base=Number.isInteger(legacy)&&legacy>=1&&legacy<=MAX_RATING?legacy:null;
    const gain=base===null||isProtected?0:Math.min(MAX_RATING-base,Math.floor(practice/PRACTICE_POINTS_PER_GAIN));
    return {activity,label,practice,base,gain,value:base===null?null:base+gain,isProtected};
  });
}
