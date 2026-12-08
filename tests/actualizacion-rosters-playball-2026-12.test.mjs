import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

import {RULES} from '../js/core/rules.js';
import {createCareer} from '../js/core/game-state.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {careerPitcherRole} from '../js/league/career-pitcher-roles.js';
import {officialAttributes} from '../js/league/official-attributes-data.js';
import {officialOvr} from '../js/league/official-ovr-data.js';
import {preferredRatings} from '../js/league/career-preferred-ratings.js';
import {reportedRepertoires} from '../js/league/reported-repertoires.js';
import {playerAgeInSeason} from '../js/league/player-ages.js';
import {positionFamiliarity} from '../js/league/player-bt-positions.js';
import {effectivePlayerRating} from '../js/engine/career-attributes-official.js';
import {SUPPORTED_CATALOG_HASHES,validateState} from '../js/storage/validation.js';

const read=f=>JSON.parse(readFileSync(new URL('../data/'+f,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json');
const decisions=read('approved/decisiones_protegidas.json');
const review=new Map(read('revision_roster_b35.json').jugadores.map(r=>[r.id,r]));

test('PlayBall RD Dic 2026 (1): Catálogo íntegro con 462 jugadores únicos y hash soportado',()=>{
  assert.equal(catalog.players.length,462);
  assert.equal(new Set(catalog.players.map(p=>p.playerUid)).size,462);
  assert.ok(SUPPORTED_CATALOG_HASHES.has(catalog.generatedCatalogSha256),'El hash actual del catálogo debe estar en SUPPORTED_CATALOG_HASHES');

  const expectedLatest={aguilas:50,escogido:50,estrellas:50,gigantes:50,licey:50,toros:52};
  for(const [teamId,expectedCount] of Object.entries(expectedLatest)){
    const latest=catalog.players.filter(p=>p.sourceTeamId===teamId&&p.inLatestWeeklyRoster);
    assert.equal(latest.length,expectedCount,`Franquicia ${teamId} debe tener ${expectedCount} jugadores en inLatestWeeklyRoster`);
  }
});

test('PlayBall RD Dic 2026 (2): Los 18 jugadores nuevos están en sus equipos con atributos, OVR, edad, posiciones y repertorios completos',()=>{
  const added=catalog.players.filter(p=>p.provenance?.registry==='PLAYBALL_RD_2026_12');
  assert.equal(added.length,18);

  const byTeamCount={};
  for(const p of added){
    byTeamCount[p.sourceTeamId]=(byTeamCount[p.sourceTeamId]??0)+1;
  }
  assert.deepEqual(byTeamCount,{aguilas:4,escogido:2,estrellas:3,gigantes:5,licey:1,toros:3});

  const career=withDefaultLeagueContracts(createCareer({managerName:'PlayBall Dic 2026',teamId:'toros',catalog,decisions}));
  for(const p of added){
    assert.ok(officialAttributes.active[p.playerUid],`Faltan officialAttributes para ${p.name}`);
    assert.ok(Number.isFinite(officialOvr.byUid[p.playerUid]),`Falta officialOvr para ${p.name}`);
    assert.ok(preferredRatings.profiles[p.playerUid],`Falta preferredRatings para ${p.name}`);
    assert.equal(typeof p.esImportado,'boolean');
    assert.equal(p.tipoContrato,p.esImportado?'Importado':'Nativo');
    assert.ok(p.nivelSistemaMLB,`Falta nivelSistemaMLB para ${p.name}`);
    assert.ok(p.parentOrg,`Falta parentOrg para ${p.name}`);

    const age=playerAgeInSeason(p,career);
    assert.ok(Number.isInteger(age)&&age>=18&&age<=48,`Edad inválida para ${p.name}: ${age}`);

    if(p.listedPosition==='P'){
      assert.ok(['SP','RP','CP'].includes(careerPitcherRole(p.playerUid)),`Falta rol de pitcheo para ${p.name}`);
      assert.ok(reportedRepertoires[p.playerUid],`Falta reportedRepertoires para ${p.name}`);
      assert.ok(Number.isFinite(effectivePlayerRating(career,p.playerUid,'K9')));
    }else{
      const fam=positionFamiliarity(p.playerUid,p.listedPosition);
      assert.notEqual(fam.tier,'OUT_OF_POSITION',`${p.name} no debe dar OUT_OF_POSITION en ${p.listedPosition}`);
      assert.ok(Number.isFinite(effectivePlayerRating(career,p.playerUid,'CON')));
    }
  }
});

test('PlayBall RD Dic 2026 (3): Autocompletado respeta límites 50/28 en las 6 franquicias (incluido Toros con 52 en lista semanal)',()=>{
  for(const t of catalog.teams){
    let career=withDefaultLeagueContracts(createCareer({managerName:`QA ${t.id}`,teamId:t.id,catalog,decisions}));
    const round=career.universe.rosterCalendar.find(r=>(r.games??[]).some(g=>g.homeTeamUid===`team_${t.id}`||g.awayTeamUid===`team_${t.id}`));
    assert.ok(round,`Debe existir jornada para ${t.id}`);
    career=completeCareerRosters(career,{date:round.date,reviewByUid:review}).career;
    const plan=career.teams[`team_${t.id}`].rosterPlan;
    const wkKey=Object.keys(plan.weekly)[0];
    assert.ok(plan.weekly[wkKey].length<=RULES.weeklyRosterMax);
    assert.ok(plan.daily[round.date].length<=RULES.dailyRosterMax);
    assert.equal(validateState(career,{catalog,decisions}).ok,true);
  }
});
