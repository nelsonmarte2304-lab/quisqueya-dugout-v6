import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {makeScoutingMatch,scoutingReadiness,validateScoutingBundle} from '../js/engine/scouting-match.js';
import {simulateScoutingPitch} from '../js/engine/scouting-pitch-model.js';
import {makeDemoMatch,applyMatchAction,validateMatch,assertValidMatch} from '../js/engine/match-engine.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
import {renderLabScreen} from '../js/ui/lab-screen.js';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
const catalog=JSON.parse(readFileSync(join(root,'data/catalogo_v6_base.json'),'utf8'));
const scouting=JSON.parse(readFileSync(join(root,'data/simulation/perfiles_t061_b25.json'),'utf8'));
const decisions=JSON.parse(readFileSync(join(root,'data/approved/decisiones_protegidas.json'),'utf8'));
const make=()=>makeScoutingMatch({matchId:'lab-scout-test-1001',catalog,scouting,homeTeamId:'licey',awayTeamId:'aguilas'});
const sha=path=>createHash('sha256').update(readFileSync(join(root,path))).digest('hex');

test('381 identidades exactas y sin añadidos del visor 384',()=>{
  assert.equal(validateScoutingBundle(catalog,scouting),true);
  assert.equal(scouting.players.length,catalog.players.length);
  assert.equal(new Set(scouting.players.map(p=>p.playerUid)).size,catalog.players.length);
  const catalogUids=new Set(catalog.players.map(p=>p.playerUid));
  assert.ok(scouting.players.every(p=>catalogUids.has(p.playerUid)));
});
test('329 OVR originales, 51 nuevos, 1 pendiente: ningún OVR operativo',()=>{
  const cnt={};for(const p of scouting.players)cnt[p.ovrReview.status]=(cnt[p.ovrReview.status]||0)+1;
  assert.deepEqual(cnt,{CSV_ORIGINAL_PROVISIONAL:392,T061_NUEVO_PROVISIONAL:51,SIN_OVR:1});
  assert.equal(scouting.players.find(p=>p.name==='José Cruz'&&p.teamId==='estrellas').ovrReview.value,null);
  assert.equal(scouting.gameplayEnabled,false);
  assert.equal(JSON.parse(readFileSync(join(root,'data/simulation/politica_atributos.json'),'utf8')).gameplayEnabled,false);
});
test('fuente canónica conservada con hash registrado',()=>{
  assert.equal(scouting.sources.catalogSha256,sha('data/catalogo_v6_base.json'));
  assert.equal(catalog.generatedCatalogSha256,'b525d4107238ac49f27c3337f60273fe021043bf696d47a03e086d88f45280ee');
});
test('decisiones de Sauryn Lao y Deury Carrasco preservadas',()=>{
  assert.equal(decisions.players['Sauryn Lao'].approvedStatcastVelocityMph,87);
  assert.equal(decisions.players['Deury Carrasco'].approvedPitches.length,6);
  assert.equal(decisions.players['Deury Carrasco'].approvedPitches[0].speedMphRange[0],93);
  assert.equal(decisions.players['Deury Carrasco'].approvedPitches[1].speedMphRange[0],91);
});
test('las seis franquicias cuentan con 9 bateadores y 1 pitcher completos para scouting',()=>{
  const teams=scoutingReadiness(catalog,scouting);
  assert.equal(teams.length,6);
  teams.forEach(t=>{assert(t.battersReady>=9);assert(t.pitchersReady>=1);assert.equal(t.enabledForCareer,false);assert.equal(t.fullPitchRepertoireValidated,0);});
});
test('se crea exhibición con IDs y nombres del catálogo V6',()=>{
  const m=make();assert.equal(m.kind,'B21_LAB_ONLY');assert.equal(m.rules.regulationInnings,1);
  assert.equal(m.teams.home.name,'Tigres del Licey');assert.equal(m.teams.away.name,'Águilas Cibaeñas');
  assert.equal(m.teams.home.lineup.length,9);assert.equal(m.teams.away.lineup.length,9);
  assert(catalog.players.some(p=>p.playerUid===m.teams.home.pitcherUid));
  assert.equal(validateMatch(m).ok,true);
});
test('no permite elegir el mismo equipo',()=>{
  assert.throws(()=>makeScoutingMatch({matchId:'lab-scout-test-2001',catalog,scouting,homeTeamId:'licey',awayTeamId:'licey'}),/distintos/);
});
test('identidades alteradas son rechazadas y no modifican catálogo',()=>{
  const modified=structuredClone(scouting);modified.players[0].teamId='toros';
  assert.throws(()=>validateScoutingBundle(catalog,modified),/Identidad/);
});
test('estado de scouting corrupto se rechaza por falta de atributo',()=>{
  const m=make();delete m.scouting.batters[m.teams.home.lineup[0].playerUid].contacto;
  assert.equal(validateMatch(m).ok,false);
});
test('lanzamiento con atributos reales genera velocidad nula y repertorio sin verificar',()=>{
  let m=applyMatchAction(make(),{type:'START_MATCH'});
  m=applyMatchAction(m,{type:'SIMULATE_PITCH',pitchType:'AUTO',target:'ZONE',approach:'NORMAL'});
  const e=m.events.find(e=>e.type==='PITCH_RESOLVED');
  assert.equal(e.model,'B25_T061_EXPERIMENTAL');assert.equal(e.pitch.velocityMph,null);
  assert.equal(e.pitch.pitchType,'UNSPECIFIED');assert.equal(e.pitch.verifiedRepertoire,false);
  assert(!Object.hasOwn(e.pitch,'mph'));
});
test('rechaza selección de slider, recta u otro repertorio no verificado',()=>{
  const m=applyMatchAction(make(),{type:'START_MATCH'});
  for(const pitchType of ['SLIDER','FOUR_SEAM','CHANGEUP']){
    assert.throws(()=>applyMatchAction(m,{type:'SIMULATE_PITCH',pitchType}),/Repertorio no disponible/);
  }
  assert.equal(m.events.some(e=>e.type==='PITCH_RESOLVED'),false);
});
test('falta de control o disciplina bloquea simulación; no crea defaults silenciosos',()=>{
  assert.throws(()=>simulateScoutingPitch({rngState:1,count:{balls:0,strikes:0},pitcher:{ponches:60},batter:{contacto:70,disciplina:60,evitar_ponches:50}}),/control/);
  assert.throws(()=>simulateScoutingPitch({rngState:1,count:{balls:0,strikes:0},pitcher:{ponches:60,control:60},batter:{contacto:70,disciplina:null,evitar_ponches:50}}),/disciplina/);
});
test('determinismo: dos estados y acciones idénticos producen mismos eventos',()=>{
  const a=applyMatchAction(applyMatchAction(make(),{type:'START_MATCH'}),{type:'SIMULATE_PITCH',pitchType:'AUTO',target:'EDGE'});
  const b=applyMatchAction(applyMatchAction(make(),{type:'START_MATCH'}),{type:'SIMULATE_PITCH',pitchType:'AUTO',target:'EDGE'});
  assert.deepEqual(a,b);
});
test('modificar solo el OVR de consulta no altera lanzamientos',()=>{
  const a=applyMatchAction(make(),{type:'START_MATCH'}),b=structuredClone(a);
  Object.keys(b.scouting.playerOVR).forEach(uid=>b.scouting.playerOVR[uid]=99);
  const x=applyMatchAction(a,{type:'SIMULATE_PITCH',pitchType:'AUTO'});
  const y=applyMatchAction(b,{type:'SIMULATE_PITCH',pitchType:'AUTO'});
  assert.deepEqual(x.events.find(e=>e.type==='PITCH_RESOLVED').pitch,y.events.find(e=>e.type==='PITCH_RESOLVED').pitch);
});
test('scouting permite contacto automático didáctico sin asumir defensa ni mediciones reales',()=>{
  let m=applyMatchAction(make(),{type:'START_MATCH'});
  for(let i=0;i<70&&!m.pendingContact&&m.status==='IN_PROGRESS';i++)m=applyMatchAction(m,{type:'SIMULATE_PITCH',pitchType:'AUTO'});
  assert(m.pendingContact,'Debe producir contacto válido en una serie reproducible');
  const after=applyMatchAction(m,{type:'SIMULATE_CONTACT'});
  assert.equal(after.pendingContact,null);
  assert.equal(after.events.filter(e=>e.type==='PITCH_RESOLVED').length,m.events.filter(e=>e.type==='PITCH_RESOLVED').length);
  const contact=after.events.findLast(e=>e.type==='CONTACT_COMPLETED');
  assert.equal(contact.model,'B252_SCOUTING_PROVISIONAL');
  assert.equal(contact.contact.measurement,'SIMULATED_NOT_OBSERVED');
  assert.equal(contact.contact.defensiveAttributes,'FICTITIOUS_SHARED_DEMO');
  assert(Number.isFinite(contact.contact.exitVelocityMph));
  assert(Number.isFinite(contact.contact.launchAngleDeg));
  assert.equal(contact.contact.calibratedForLidom,false);
  assert.equal(validateMatch(after).ok,true);
  const html=renderLabScreen({labMatch:after,catalog,scoutingData:scouting});
  assert.match(html,/Velocidad de salida \(simulada\)/);
  assert.match(html,/Ángulo de salida \(simulado\)/);
  assert.match(html,/Batazos simulados · velocidad y ángulo/);
});
test('scouting bloquea reemplazos sin perfiles aprobados',()=>{
  const m=applyMatchAction(make(),{type:'START_MATCH'});
  assert.throws(()=>applyMatchAction(m,{type:'CHANGE_PITCHER',pitcherUid:'lab_new_test'}),/relevistas reales no habilitados/);
  assert.throws(()=>applyMatchAction(m,{type:'SUBSTITUTE_BATTER',playerUid:'lab_new_test',name:'Emergente'}),/emergentes reales no habilitados/);
});
test('compatibilidad: los partidos ficticios B2.4 siguen sin campo scouting',()=>{
  const m=makeDemoMatch({matchId:'lab-demo-test-002'});assert.equal(m.scouting,undefined);
  const s=applyMatchAction(applyMatchAction(m,{type:'START_MATCH'}),{type:'SIMULATE_PITCH'});
  assert(s.events.some(e=>e.model==='B22_DEMO'));
});
test('render del laboratorio ofrece equipos reales, reconoce el modo y marca la ausencia de mph',()=>{
  let m=applyMatchAction(make(),{type:'START_MATCH'});
  m=applyMatchAction(m,{type:'SIMULATE_PITCH',pitchType:'AUTO'});
  const html=renderLabScreen({labMatch:m,catalog,scoutingData:scouting,scoutingAway:'aguilas',scoutingHome:'licey'});
  assert.match(html,/Crear exhibición T-061/);assert.match(html,/velocidad no disponible/);
  assert.match(html,/EXHIBICIÓN CON IDENTIDADES REALES/);
});

test('referencia V5 2023-25 conserva muestras y tasas calculables desde conteos',()=>{
  const ref=JSON.parse(readFileSync(join(root,'data/simulation/referencia_tasas_v5_2023_2025.json'),'utf8'));
  assert.equal(ref.records,626);
  assert.equal(ref.sums.plateAppearances,34300);
  assert.equal(ref.sums.strikeOuts,6805);
  assert.equal(ref.sums.baseOnBalls,3428);
  assert.equal(ref.sums.hitByPitch,406);
  assert.equal(ref.dataKind,'AGGREGATE_SAMPLE_REFERENCE_NOT_OFFICIAL_LEAGUE_TOTAL');
  for(const [k,n] of [['SO_per_PA','strikeOuts'],['BB_per_PA','baseOnBalls'],['HBP_per_PA','hitByPitch']])
    assert(Math.abs(ref.ratesPct[k]-100*ref.sums[n]/ref.sums.plateAppearances)<0.00005);
});
test('diagnóstico B2.5 compara tasas sin afirmar validación fuera de muestra',()=>{
  const r=JSON.parse(readFileSync(join(root,'referencia','DIAGNOSTICO_B25.json'),'utf8'));
  assert.equal(r.simulationSettings.appearancesPerDuel,2500);
  assert.equal(r.duels.length,6);
  assert.equal(r.simulationSettings.noPitchSpeed,true);
  assert.equal(r.simulationSettings.contactOutcomeNotSimulated,true);
  assert.equal(r.reference.sums.plateAppearances,34300);
  const n=r.duels.reduce((sum,d)=>sum+d.metrics.appearanceCount,0);
  assert.equal(n,15000);
  for(const key of ['SO_per_PA','BB_per_PA','HBP_per_PA']){
    assert(Math.abs(r.simulatedRates[key]-r.reference.ratesPct[key])<1.0);
    assert.equal(+(r.simulatedRates[key]-r.reference.ratesPct[key]).toFixed(4),r.deltaPercentagePoints[key]);
  }
  assert.match(r.interpretation,/No son predicciones/);
});
