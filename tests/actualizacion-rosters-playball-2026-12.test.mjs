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
import {syncCatalogImportStatus} from '../js/storage/migrations.js';

const read=f=>JSON.parse(readFileSync(new URL('../data/'+f,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json');
const decisions=read('approved/decisiones_protegidas.json');
const review=new Map(read('revision_roster_b35.json').jugadores.map(r=>[r.id,r]));

test('PlayBall RD Dic 2026 (1): Catálogo íntegro con 480 jugadores únicos y hash soportado',()=>{
  assert.equal(catalog.players.length,480);
  assert.equal(new Set(catalog.players.map(p=>p.playerUid)).size,480);
  assert.ok(SUPPORTED_CATALOG_HASHES.has(catalog.generatedCatalogSha256),'El hash actual del catálogo debe estar en SUPPORTED_CATALOG_HASHES');

  const expectedLatest={aguilas:50,escogido:51,estrellas:50,gigantes:50,licey:50,toros:50};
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
  // Devin Smeltzer fue traspasado a aguilas en la actualización del 14 dic
  assert.deepEqual(byTeamCount,{aguilas:5,escogido:2,estrellas:3,gigantes:5,licey:1,toros:2});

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

test('PlayBall RD Dic 2026 (4): Partidas guardadas previas de 444 jugadores reciben automáticamente los 18 jugadores nuevos con contratos y presupuesto válidos',()=>{
  let career=withDefaultLeagueContracts(createCareer({managerName:'Save Previo',teamId:'gigantes',catalog,decisions}));
  const round=career.universe.rosterCalendar.find(r=>(r.games??[]).some(g=>g.homeTeamUid==='team_gigantes'||g.awayTeamUid==='team_gigantes'));
  career=completeCareerRosters(career,{date:round.date,reviewByUid:review}).career;

  const oldSave=structuredClone(career);
  const newUids=new Set(catalog.players.filter(p=>['PLAYBALL_RD_2026_12','PLAYBALL_RD_2026_12_14'].includes(p.provenance?.registry)).map(p=>p.playerUid));
  assert.equal(newUids.size,36);

  oldSave.source.catalogSha256='b525d4107238ac49f27c3337f60273fe021043bf696d47a03e086d88f45280ee';
  for(const uid of newUids){
    delete oldSave.players[uid];
  }
  for(const team of Object.values(oldSave.teams)){
    team.candidatePlayerUids=team.candidatePlayerUids.filter(u=>!newUids.has(u));
    team.weeklyRosterUids=team.weeklyRosterUids.filter(u=>!newUids.has(u));
    team.dailyRosterUids=team.dailyRosterUids.filter(u=>!newUids.has(u));
    if(team.rosterContracts){
      for(const uid of newUids)delete team.rosterContracts[uid];
    }
    if(team.rosterPlan?.weekly){
      for(const wk of Object.keys(team.rosterPlan.weekly)){
        team.rosterPlan.weekly[wk]=team.rosterPlan.weekly[wk].filter(u=>!newUids.has(u));
      }
    }
    if(team.rosterPlan?.daily){
      for(const dt of Object.keys(team.rosterPlan.daily)){
        team.rosterPlan.daily[dt]=team.rosterPlan.daily[dt].filter(u=>!newUids.has(u));
      }
    }
  }
  // Presupuesto justo para probar ajuste automático cuando se suman contratos nuevos
  if(oldSave.teams.team_gigantes.payrollBudgets?.['2026']){
    oldSave.teams.team_gigantes.payrollBudgets['2026']=1;
  }

  assert.equal(Object.keys(oldSave.players).length,444);
  const migrated=syncCatalogImportStatus(oldSave,catalog);

  assert.equal(Object.keys(migrated.players).length,480);
  assert.equal(migrated.source.catalogSha256,catalog.generatedCatalogSha256);
  for(const p of catalog.players.filter(pl=>newUids.has(pl.playerUid))){
    const t=migrated.teams[`team_${p.sourceTeamId}`];
    assert.ok(t.candidatePlayerUids.includes(p.playerUid),`Falta ${p.name} en team_${p.sourceTeamId}`);
    assert.ok(t.rosterContracts[p.playerUid]?.length>=1,`Falta contrato para ${p.name}`);
  }
  assert.equal(validateState(migrated,{catalog,decisions}).ok,true);

  // Idempotencia
  const secondPass=syncCatalogImportStatus(migrated,catalog);
  assert.equal(Object.keys(secondPass.players).length,480);
  assert.equal(validateState(secondPass,{catalog,decisions}).ok,true);
});

test('PlayBall RD 14 Dic 2026 (5): 18 altas nuevas, 2 traspasos sin duplicados y migración desde save de 462 jugadores',()=>{
  const devin=catalog.players.filter(p=>p.name==='Devin Smeltzer');
  assert.equal(devin.length,1);
  assert.equal(devin[0].sourceTeamId,'aguilas');

  const carlosJ=catalog.players.filter(p=>p.name==='Carlos Jimenez');
  assert.equal(carlosJ.length,1);
  assert.equal(carlosJ[0].sourceTeamId,'licey');

  const added14=catalog.players.filter(p=>p.provenance?.registry==='PLAYBALL_RD_2026_12_14');
  assert.equal(added14.length,18);
  const countByTeam={};
  for(const p of added14)countByTeam[p.sourceTeamId]=(countByTeam[p.sourceTeamId]??0)+1;
  assert.deepEqual(countByTeam,{aguilas:5,escogido:2,estrellas:1,gigantes:5,licey:4,toros:1});

  const career=withDefaultLeagueContracts(createCareer({managerName:'PlayBall 14 Dic',teamId:'licey',catalog,decisions}));
  for(const p of added14){
    assert.ok(officialAttributes.active[p.playerUid],`Faltan officialAttributes para ${p.name}`);
    assert.ok(Number.isFinite(officialOvr.byUid[p.playerUid]),`Falta officialOvr para ${p.name}`);
    assert.ok(preferredRatings.profiles[p.playerUid],`Falta preferredRatings para ${p.name}`);
    const age=playerAgeInSeason(p,career);
    assert.ok(Number.isInteger(age)&&age>=18&&age<=48,`Edad inválida para ${p.name}: ${age}`);
    if(p.listedPosition==='P'){
      assert.ok(['SP','RP','CP'].includes(careerPitcherRole(p.playerUid)));
      assert.ok(reportedRepertoires[p.playerUid]);
      assert.ok(Number.isFinite(effectivePlayerRating(career,p.playerUid,'K9')));
    }else{
      assert.notEqual(positionFamiliarity(p.playerUid,p.listedPosition).tier,'OUT_OF_POSITION');
      assert.ok(Number.isFinite(effectivePlayerRating(career,p.playerUid,'CON')));
    }
  }

  // Simular save de 462 jugadores (previo a 14 dic, con Devin en toros y Carlos Jimenez en escogido)
  const save462=structuredClone(career);
  const uids14=new Set(added14.map(p=>p.playerUid));
  save462.source.catalogSha256='1071a2e7e10ee0a7a1fb05a65682f21f9766dd2676b9824d1f320f26f1daac4c';
  for(const u of uids14)delete save462.players[u];
  for(const t of Object.values(save462.teams)){
    t.candidatePlayerUids=t.candidatePlayerUids.filter(u=>!uids14.has(u));
    if(t.rosterContracts)for(const u of uids14)delete t.rosterContracts[u];
  }
  save462.players[devin[0].playerUid].sourceTeamId='toros';
  save462.teams.team_aguilas.candidatePlayerUids=save462.teams.team_aguilas.candidatePlayerUids.filter(u=>u!==devin[0].playerUid);
  save462.teams.team_toros.candidatePlayerUids.push(devin[0].playerUid);
  save462.teams.team_toros.rosterContracts[devin[0].playerUid]=save462.teams.team_aguilas.rosterContracts[devin[0].playerUid];
  delete save462.teams.team_aguilas.rosterContracts[devin[0].playerUid];

  save462.players[carlosJ[0].playerUid].sourceTeamId='escogido';
  save462.teams.team_licey.candidatePlayerUids=save462.teams.team_licey.candidatePlayerUids.filter(u=>u!==carlosJ[0].playerUid);
  save462.teams.team_escogido.candidatePlayerUids.push(carlosJ[0].playerUid);
  save462.teams.team_escogido.rosterContracts[carlosJ[0].playerUid]=save462.teams.team_licey.rosterContracts[carlosJ[0].playerUid];
  delete save462.teams.team_licey.rosterContracts[carlosJ[0].playerUid];

  assert.equal(Object.keys(save462.players).length,462);
  const migrated462=syncCatalogImportStatus(save462,catalog);
  assert.equal(Object.keys(migrated462.players).length,480);
  assert.equal(validateState(migrated462,{catalog,decisions}).ok,true);
});
