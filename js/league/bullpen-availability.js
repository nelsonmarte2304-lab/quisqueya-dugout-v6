import {injuryForDay} from './injuries.js';
import {starterRest,TARGET_REST_DAYS} from './starting-rotation.js';

export function bullpenRestriction(team,date,playerUid,career){
  if(injuryForDay(team,playerUid,date,career))return {type:'injured'};
  const {next}=starterRest(team.rosterPlan?.startingPitchers??{},date,playerUid);
  return next&&next.days<TARGET_REST_DAYS?{type:'reserved',date:next.date}:null;
}
