import {careerMatchId} from './career-games.js';
import {careerSeasonStats} from './career-season-stats.js';

const categories=[
  ['batting','H','Hits'],['batting','doubles','Dobles'],['batting','HR','Jonrones'],
  ['batting','RBI','Carreras empujadas'],['batting','SB','Bases robadas'],
  ['pitching','SO','Ponches de lanzador'],['pitching','W','Victorias acreditadas'],
  ['pitching','SV','Salvamentos acreditados']
];

function completeRegularSeason(calendar,games){
  const expected=calendar?.flatMap(({date,games:fixtures})=>fixtures.map(game=>careerMatchId({...game,date})));
  if(!expected?.length||games.length!==expected.length)return false;
  const played=new Set(games.filter(({match})=>match.status==='FINISHED').map(({match})=>match.matchId));
  return expected.every(id=>played.has(id));
}

export function careerRegularSeasonRecords(career){
  const {universe}=career;
  const schedules=[...(universe.calendarArchive??[]),universe];
  const gamesBySeason=Map.groupBy(universe.games,result=>result.season);
  const records=categories.map(([kind,field,label])=>({kind,field,label,best:0,holders:[]}));
  const seasons=[];
  for(const {seasonLabel,rosterCalendar} of schedules){
    const games=gamesBySeason.get(seasonLabel)??[];
    if(!completeRegularSeason(rosterCalendar,games))continue;
    seasons.push(seasonLabel);
    const view={...career,universe:{...universe,games}};
    const stats=careerSeasonStats(view,seasonLabel);
    for(const record of records){
      for(const player of stats[record.kind]){
        const value=player[record.field];
        if(value<=0||value<record.best)continue;
        if(value>record.best){
          record.best=value;
          record.holders=[];
        }
        record.holders.push({season:seasonLabel,playerUid:player.playerUid,name:player.name,teams:player.teams});
      }
    }
  }
  for(const record of records){
    record.holders.sort((a,b)=>a.season.localeCompare(b.season)||a.name.localeCompare(b.name,'es')
      ||a.playerUid.localeCompare(b.playerUid));
  }
  return {seasons,records};
}
