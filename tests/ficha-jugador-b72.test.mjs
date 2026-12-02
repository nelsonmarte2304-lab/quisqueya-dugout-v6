import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {advanceCalendarSeason} from '../js/league/calendar-seasons.js';
import {playCareerRound} from '../js/league/career-games.js';
import {careerSeasonStats} from '../js/league/career-season-stats.js';
import {renderPlayerProfile,playerOwners} from '../js/ui/player-profile-screen.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url)));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const review=new Map(read('revision_roster_b35.json').jugadores.map(row=>[row.id,row]));
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');

test('B7.2 conserva los números de una temporada archivada y separa el rendimiento por fase',()=>{
  const career=createCareer({managerName:'Ficha B7.2',teamId:'licey',catalog,decisions});
  const {seasonLabel:season,rosterCalendar}=career.universe;
  const played=playCareerRound(career,rosterCalendar[0].date,review);
  const advanced=advanceCalendarSeason(played,catalog.teams);
  const stats=careerSeasonStats(advanced,season,'','regular');
  const row=stats.pitching.find(item=>item.outs>0);
  const options={player:advanced.players[row.playerUid],career:advanced,
    owner:playerOwners(advanced).get(row.playerUid),season,phase:'regular',stats,backLabel:'Volver a estadísticas'};
  const before=JSON.stringify(advanced);
  const html=renderPlayerProfile(options,escape);
  assert.ok(html.includes('Franquicia actual'));
  assert.ok(html.includes(escape(options.owner.name)));
  assert.ok(html.includes('value="'+season+'" selected'));
  assert.ok(html.includes('<dt>Innings</dt><dd>'+Math.floor(row.outs/3)+'.'+row.outs%3+'</dd>'));
  assert.ok(html.includes('<dt>Ponches</dt><dd>'+row.SO+'</dd>'));
  assert.ok(!html.includes('Sin apariciones'));
  const final=renderPlayerProfile({...options,phase:'final',stats:careerSeasonStats(advanced,season,'','final')},escape);
  assert.ok(final.includes('Sin apariciones en esta temporada y fase.'));
  assert.equal(JSON.stringify(advanced),before);
});

test('B7.2 muestra la franquicia vigente de un jugador que solo existe en la carrera',()=>{
  const career=createCareer({managerName:'Ficha B7.2',teamId:'licey',catalog,decisions});
  const uid='agente_de_prueba',owner=career.teams.team_licey;
  const player={playerUid:uid,name:'Agente & refuerzo',listedPosition:'P'};
  career.players[uid]=player;
  owner.candidatePlayerUids.push(uid);
  const html=renderPlayerProfile({player,career,owner:playerOwners(career).get(uid),
    season:career.universe.seasonLabel,phase:'regular',backLabel:'Volver a rosters'},escape);
  assert.ok(html.includes('Agente &amp; refuerzo'));
  assert.ok(html.includes(escape(owner.name)));
  assert.ok(!html.includes('Franquicia de origen'));
});
