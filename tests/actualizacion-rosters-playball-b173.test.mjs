import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

import {RULES} from '../js/core/rules.js';
import {createCareer} from '../js/core/game-state.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {DEPTH_CHART_LEVELS,buildDepthChartColumns} from '../js/league/depth-chart.js';
import {careerPitcherRole} from '../js/league/career-pitcher-roles.js';
import {officialAttributes} from '../js/league/official-attributes-data.js';
import {officialOvr} from '../js/league/official-ovr-data.js';
import {effectivePlayerRating} from '../js/engine/career-attributes-official.js';
import {SUPPORTED_CATALOG_HASHES,validateState} from '../js/storage/validation.js';
import {renderDepthChartScreen} from '../js/ui/depth-chart-screen.js';
import {renderPlayerProfile} from '../js/ui/player-profile-screen.js';

const read=f=>JSON.parse(readFileSync(new URL('../data/'+f,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json');
const decisions=read('approved/decisiones_protegidas.json');
const review=new Map(read('revision_roster_b35.json').jugadores.map(r=>[r.id,r]));
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

test('B17.3 (1): Topes oficiales 50 Semanal / 28 Diario y cero eliminaciones en el catálogo (462 jugadores)',()=>{
  assert.equal(RULES.weeklyRosterMax,50);
  assert.equal(RULES.dailyRosterMax,28);
  assert.equal(catalog.players.length,462);
  assert.equal(new Set(catalog.players.map(p=>p.playerUid)).size,462);
  assert.ok(SUPPORTED_CATALOG_HASHES.has(catalog.generatedCatalogSha256),'Hash del catálogo actualizado debe estar soportado');

  for(const t of catalog.teams){
    const teamPlayers=catalog.players.filter(p=>p.sourceTeamId===t.id);
    const latest=teamPlayers.filter(p=>p.inLatestWeeklyRoster);
    assert.ok(latest.length>=50,`Franquicia ${t.id} debe tener al menos 50 jugadores marcados en inLatestWeeklyRoster`);
    assert.ok(teamPlayers.length>50,`Franquicia ${t.id} debe conservar jugadores en reserva seleccionable`);
  }
});

test('B17.3 (2): 5 traspasos actualizados sin duplicados y 63 altas con atributos oficiales y afiliación 2026',()=>{
  const byName=name=>catalog.players.filter(p=>p.name===name);
  assert.equal(byName('Esmil Rogers').length,1);
  assert.equal(byName('Esmil Rogers')[0].sourceTeamId,'aguilas');
  assert.equal(byName('Dinelson Lamet')[0].sourceTeamId,'gigantes');
  assert.equal(byName('Jaime Barria')[0].sourceTeamId,'toros');
  assert.equal(byName('Cam Robinson')[0].sourceTeamId,'toros');
  assert.equal(byName('Misael Tamarez')[0].sourceTeamId,'toros');

  const added=catalog.players.filter(p=>p.provenance?.registry==='PLAYBALL_RD_2026_11');
  assert.equal(added.length,63);

  const career=withDefaultLeagueContracts(createCareer({managerName:'PlayBall 2026',teamId:'licey',catalog,decisions}));
  for(const p of added){
    assert.ok(officialAttributes.active[p.playerUid],`Faltan officialAttributes para ${p.name}`);
    assert.ok(Number.isFinite(officialOvr.byUid[p.playerUid]),`Falta officialOvr para ${p.name}`);
    assert.equal(typeof p.esImportado,'boolean');
    assert.equal(p.tipoContrato,p.esImportado?'Importado':'Nativo');
    assert.ok(p.nivelSistemaMLB,`Falta nivelSistemaMLB para ${p.name}`);
    assert.ok(p.parentOrg,`Falta parentOrg para ${p.name}`);
    if(p.listedPosition==='P'){
      assert.ok(['SP','RP','CP'].includes(careerPitcherRole(p.playerUid)),`Falta rol de pitcheo para ${p.name}`);
      assert.ok(Number.isFinite(effectivePlayerRating(career,p.playerUid,'K9')));
    }else{
      assert.ok(Number.isFinite(effectivePlayerRating(career,p.playerUid,'CON')));
    }
  }
});

test('B17.3 (3): Depth Chart, Ficha de Jugador y Autocompletado (50/28) reflejan procedencia 2026 y priorizan roster semanal reciente',()=>{
  for(const lvl of ['MLB','AAA','AA','A+/A','NPB','Independiente','Solo LIDOM']){
    assert.ok(DEPTH_CHART_LEVELS.includes(lvl),`Falta nivel ${lvl} en DEPTH_CHART_LEVELS`);
  }

  let career=withDefaultLeagueContracts(createCareer({managerName:'QA Depth',teamId:'escogido',catalog,decisions}));
  const d1=career.universe.rosterCalendar[0].date;

  // Sin activar aún, el Depth Chart muestra NPB / Independiente / MLB y parentOrg
  const cols=buildDepthChartColumns(career,'team_escogido','');
  const rpCol=cols['RP/CL']??[];
  const jorge=rpCol.find(p=>p.name==='Jorge Gonzalez');
  assert.ok(jorge);
  assert.equal(jorge.level,'NPB');
  assert.equal(jorge.parentOrg,'Saitama Seibu Lions');

  const dcHtml=renderDepthChartScreen({career,rosterDate:'',logos:{}},esc);
  assert.ok(dcHtml.includes('Saitama Seibu Lions'));

  const jorgePlayer=Object.values(career.players).find(p=>p.name==='Jorge Gonzalez');
  const profileHtml=renderPlayerProfile({player:jorgePlayer,career,developmentMode:false,logos:{},playerPhotos:{}},esc);
  assert.ok(profileHtml.includes('Procedencia (2026)'));
  assert.ok(profileHtml.includes('NPB'));
  assert.ok(profileHtml.includes('Saitama Seibu Lions'));

  career=completeCareerRosters(career,{date:d1,reviewByUid:review}).career;
  const plan=career.teams.team_escogido.rosterPlan;
  const wkKey=Object.keys(plan.weekly)[0];
  assert.ok(plan.weekly[wkKey].length<=50);
  assert.ok(plan.daily[d1].length<=28);
  assert.equal(validateState(career,{catalog,decisions}).ok,true);
});
