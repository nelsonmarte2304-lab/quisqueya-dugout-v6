import {PLAYER_AGES_DATA} from './player-ages-data.js';

function currentSeasonYear(career){
  const yearMatch=String(career?.universe?.seasonLabel??'').match(/\d{4}/);
  return yearMatch?Number(yearMatch[0]):2026;
}

export function playerAgeInSeason(player,career=null){
  if(!player)return null;
  const year=currentSeasonYear(career);
  const exact=player.playerUid?PLAYER_AGES_DATA[player.playerUid]:null;
  if(exact&&Number.isFinite(exact.age)){
    return exact.age+Math.max(0,year-2026);
  }
  const baseAge=player.legacyRatings?.age;
  if(Number.isFinite(baseAge)){
    return baseAge+Math.max(0,year-2024);
  }
  if(Number.isFinite(player.age)){
    return player.age;
  }
  return null;
}

export function playerBirthDate(player){
  if(!player)return null;
  return player.birthDate??(player.playerUid?PLAYER_AGES_DATA[player.playerUid]?.birthDate??null:null);
}
