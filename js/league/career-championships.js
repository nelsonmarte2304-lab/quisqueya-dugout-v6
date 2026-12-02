import {careerForCalendarSeason} from './calendar-seasons.js';
import {careerFinalSeries} from './final-series.js';

export function careerChampionshipHistory(career){
  const {universe}=career;
  const seasons=[universe.seasonLabel,...(universe.calendarArchive??[]).map(item=>item.seasonLabel).reverse()];
  const championships=[],titles=new Map();
  for(const season of seasons){
    if((universe.finalSeries?.[season]?.games?.length??0)<4)continue;
    const series=careerFinalSeries(careerForCalendarSeason(career,season));
    if(!series?.champion)continue;
    const {champion,wins,finalists}=series;
    const runnerUp=finalists.find(uid=>uid!==champion);
    championships.push({season,champion,runnerUp,championWins:wins[champion],runnerUpWins:wins[runnerUp]});
    titles.set(champion,(titles.get(champion)??0)+1);
  }
  return {championships,titles:[...titles].sort(([a,aw],[b,bw])=>bw-aw
    ||career.teams[a].name.localeCompare(career.teams[b].name,'es'))};
}
