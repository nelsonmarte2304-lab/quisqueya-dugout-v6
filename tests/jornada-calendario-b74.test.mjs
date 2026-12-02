import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {careerMatchId,careerSeasonResults,playCareerGame,playCareerRound} from '../js/league/career-games.js';
import {advanceCalendarSeason,careerForCalendarSeason} from '../js/league/calendar-seasons.js';
import {renderSchedule} from '../js/ui/schedule-screen.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url)));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const fresh=()=>createCareer({catalog,decisions,teamId:'licey',managerName:'Jornada B7.4'});
const inRound=html=>html.split('id="round-games"')[1].split('</section>')[0];
const findActions=(html,action)=>[...html.matchAll(new RegExp('data-act="'+action+'"','g'))].length;
function render(career,opts={}){
  const uid=career.manager.currentTeamUid;
  return renderSchedule(catalog.teams,uid,String,{
    career,careerTeamUid:uid,calendar:career.universe.rosterCalendar,
    careerTeam:career.teams[uid],players:career.players,canPlayRound:true,...opts
  });
}

test('B7.4 la jornada mantiene sus tres juegos con el calendario filtrado y refleja los resultados parciales',()=>{
  const original=fresh();
  const day=original.universe.rosterCalendar[0];
  const pending=render(original);
  const cards=inRound(pending);
  assert.equal((cards.match(/<article /g)??[]).length,3);
  assert.equal(findActions(cards,'career-game-open'),1);
  assert.equal(findActions(cards,'roster-date'),1);
  assert.match(cards,/Preparación pendiente/);

  const partlyPlayed=playCareerGame(original,day.date);
  const partial=render(partlyPlayed);
  assert.match(partial,/1 de 3 partidos jugados/);
  assert.equal(findActions(inRound(partial),'career-game-open'),1);
  assert.match(inRound(partial),/Ver Box Score/);
  assert.equal(findActions(inRound(partial),'roster-date'),0);
  assert.match(partial,/aria-label="Consultar roster · Jornada 1"/);
  assert.match(partial,/aria-label="Preparar roster · Jornada 2"/);

  const complete=playCareerRound(partlyPlayed,day.date);
  const allPlayed=render(complete,{selectedRoundDate:day.date});
  assert.match(allPlayed,/3 de 3 partidos jugados/);
  assert.match(allPlayed,/data-act="career-round-play"[^>]*\sdisabled>/);
  const results=careerSeasonResults(complete);
  const scores=[...inRound(allPlayed).matchAll(/<dd>(\d+)<\/dd>/g)].map(match=>Number(match[1]));
  assert.deepEqual(scores,day.games.flatMap(game=>{
    const score=results.get(careerMatchId({...game,date:day.date})).match.score;
    return [score.away,score.home];
  }));
});

test('B7.4 en un archivo se selecciona una fecha jugada y solo se accede a partidos guardados',()=>{
  const career=fresh(), season=career.universe.seasonLabel;
  const gameDay=career.universe.rosterCalendar[1];
  const played=playCareerRound(career,gameDay.date);
  const archived=careerForCalendarSeason(advanceCalendarSeason(played,catalog.teams),season);
  const html=render(archived,{viewedSeason:season});
  assert.ok(html.includes('value="'+gameDay.date+'" selected'));
  assert.equal(findActions(inRound(html),'career-game-open'),3);
  assert.match(inRound(html),/Consultar roster/);
  assert.doesNotMatch(html,/data-act="career-round-play"/);

  const firstDay=career.universe.rosterCalendar[0].date;
  const unplayed=render(archived,{viewedSeason:season,selectedRoundDate:firstDay});
  assert.equal(findActions(inRound(unplayed),'career-game-open'),0);
  assert.match(unplayed,/0 de 3 partidos jugados/);
});
