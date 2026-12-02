import {renderFranchises,renderStadium} from '../js/ui/franchise-screen.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {advanceCalendarSeason,careerForCalendarSeason} from '../js/league/calendar-seasons.js';
import {stadiumById,stadiumForGame,stadiumForTeam} from '../js/league/stadiums.js';
import {renderSchedule} from '../js/ui/schedule-screen.js';
import {renderRosters} from '../js/ui/roster-screen.js';

const read=path=>JSON.parse(readFileSync(new URL('../data/'+path,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const expected={
  team_licey:'Estadio Quisqueya Juan Marichal',
  team_escogido:'Estadio Quisqueya Juan Marichal',
  team_aguilas:'Estadio Cibao',
  team_estrellas:'Estadio Tetelo Vargas',
  team_gigantes:'Estadio Julián Javier',
  team_toros:'Estadio Francisco A. Micheli',
};

test('B3.15 cada sede tiene una identidad propia y Licey y Escogido comparten el mismo estadio',()=>{
  const ids=catalog.teams.map(({teamUid})=>{
    const stadium=stadiumForGame({homeTeamUid:teamUid});
    assert.equal(stadium.name,expected[teamUid]);
    return stadium.id;
  });
  assert.equal(new Set(ids).size,5);
  assert.strictEqual(stadiumForGame({homeTeamUid:'team_licey'}),stadiumForGame({homeTeamUid:'team_escogido'}));
  assert.equal(stadiumForGame({homeTeamUid:'team_unknown'}),null);
});

test('B3.15 muestra el estadio del local en el calendario y el roster de una temporada archivada',()=>{
  const original=createCareer({catalog,decisions,teamId:'licey',managerName:'Prueba de estadio'});
  const next=advanceCalendarSeason(original,catalog.teams);
  const archived=careerForCalendarSeason(JSON.parse(JSON.stringify(next)),original.universe.seasonLabel);
  const calendar=archived.universe.rosterCalendar;
  assert.deepEqual(calendar,original.universe.rosterCalendar);
  const html=renderSchedule(catalog.teams,'',String,{calendar});
  assert.match(html,/<th scope="col">Estadio<\/th>/);
  const rows=[...html.matchAll(/<tr><th scope="row">\d+<\/th><td>[^<]+<\/td>\s*<td>[^<]+<\/td><td>([^<]+)<\/td>\s*<td><button[^>]+data-id="([^"]+)"[^>]*>([^<]+)<\/button><\/td>/g)];
  assert.equal(rows.length,150);
  const byName=new Map(catalog.teams.map(team=>[team.name,expected[team.teamUid]]));
  for(const [,home,id,stadium] of rows){
    assert.equal(stadium,byName.get(home));
    assert.equal(stadiumById(id).name,stadium);
  }
  const visiting=calendar.find(round=>round.games.some(game=>game.awayTeamUid==='team_licey'&&game.homeTeamUid!=='team_escogido'));
  const home=visiting.games.find(game=>game.awayTeamUid==='team_licey').homeTeamUid;
  const roster=renderRosters({career:archived,rosterDate:visiting.date,readOnly:true},String);
  assert.ok(roster.includes('<strong>Estadio</strong> · '+expected[home]));
});

test('B9.1 las dos franquicias del Quisqueya usan la misma ficha con capacidad y dimensiones',()=>{
  const quisqueya=stadiumById('quisqueya');
  assert.strictEqual(quisqueya,stadiumForTeam('team_licey'));
  assert.strictEqual(quisqueya,stadiumForTeam('team_escogido'));
  assert.equal(stadiumById('no-existe'),null);
  const directory=renderFranchises(catalog.teams,String);
  assert.equal([...directory.matchAll(/data-act="franchise-profile"/g)].length,6);
  assert.equal([...directory.matchAll(/data-act="stadium-profile" data-id="quisqueya"/g)].length,2);
  const profile=renderStadium(quisqueya,catalog.teams,'Volver al calendario',String);
  for(const id of ['team_licey','team_escogido']){
    assert.ok(profile.includes(catalog.teams.find(team=>team.teamUid===id).name));
  }
  assert.match(profile,/Sede compartida/);
  const seats=new Intl.NumberFormat('es-DO').format(13186);
  assert.ok(profile.includes('<dt>Capacidad</dt><dd>'+seats+' espectadores</dd>'));
  assert.match(profile,/<dt>Línea izquierda<\/dt><dd>335 pies<\/dd>/);
  assert.match(profile,/<dt>Jardín central<\/dt><dd>411 pies<\/dd>/);
  assert.match(profile,/<dt>Línea derecha<\/dt><dd>335 pies<\/dd>/);
  assert.ok(profile.includes(quisqueya.capacitySources[0].url));
  assert.ok(profile.includes(quisqueya.dimensionsSource.url));
});
test('B9.1.2 presenta una estimación del Tetelo Vargas y una sola referencia del Julián Javier',()=>{
  const fields={
    quisqueya:[335,411,335],
    cibao:[335,385,335],
    'tetelo-vargas':[335,385,335],
    'julian-javier':[335,385,330],
    'francisco-micheli':[330,390,330],
  };
  const number=new Intl.NumberFormat('es-DO');
  for(const [id,distances] of Object.entries(fields)){
    const stadium=stadiumById(id);
    const profile=renderStadium(stadium,catalog.teams,'Volver a franquicias',String);
    assert.deepEqual(Object.values(stadium.dimensions),distances);
    assert.ok(profile.includes(stadium.dimensionsSource.url));
    assert.ok(stadium.capacity>0);
    for(const source of stadium.capacitySources)assert.ok(profile.includes(source.url));
    if(id==='tetelo-vargas'){
      assert.deepEqual(stadium.capacitySources.map(source=>source.value),[5623,1064]);
      assert.equal(stadium.capacity,5623+1064);
      assert.ok(profile.includes(number.format(6687)+' asientos · estimación'));
      assert.match(profile,/asientos añadidos en 2024/);
    }
    if(id==='julian-javier'){
      assert.equal(stadium.capacity,12000);
      assert.match(profile,/Gigantes del Cibao · boletín de prensa/);
      assert.equal(stadium.capacitySources.length,1);
      assert.ok(profile.includes(number.format(12000)+' asientos · referencia de 2019–20'));
      assert.ok(!profile.includes(number.format(7744)));
    }
  }
});
