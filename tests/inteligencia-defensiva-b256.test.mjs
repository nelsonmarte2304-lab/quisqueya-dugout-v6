import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {makeScoutingMatch} from '../js/engine/scouting-match.js';
import {makeDefensiveAlignment,positionalCost,chooseDefender,FIELD_ROLES} from '../js/engine/defensive-alignment.js';
import {simulatePositionedContact,launchAngleFromRoll,classifyTrajectory,estimatedBattedBall} from '../js/engine/positioned-contact-model.js';
import {applyMatchAction,validateMatch} from '../js/engine/match-engine.js';
import {renderLabScreen,handleLabAction} from '../js/ui/lab-screen.js';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
const json=f=>JSON.parse(readFileSync(join(root,f),'utf8'));
const catalog=json('data/catalogo_v6_base.json'),scouting=json('data/simulation/perfiles_t061_b25.json'),physical=json('data/simulation/atributos_fisicos_b255.json');
const make=(home='licey',away='aguilas')=>makeScoutingMatch({matchId:'lab-b256-exhibition',catalog,scouting,physicalData:physical,homeTeamId:home,awayTeamId:away});
const immediate=m=>applyMatchAction(applyMatchAction(applyMatchAction(m,{type:'START_MATCH'}),{type:'RESOLVE_PITCH',outcome:'FAIR_CONTACT',demoForcedContact:true}),{type:'SIMULATE_CONTACT'});
const BASES=()=>({first:null,second:null,third:null});
const fielder=(role,reach=60)=>({uid:role,name:`Jugador ${role}`,assignedRole:role,listedPosition:role,position:role,ratings:{reach,glove:65,arm:65},provenance:{}});
const fielders=()=>['P',...FIELD_ROLES].map((role,i)=>fielder(role,50+i*4));
const opts=(rngState,extra={})=>({rngState,bases:BASES(),outs:0,fieldingSide:'home',battingSide:'away',physical:{batter:{power:60,speed:65},fielders:fielders(),runnerSpeeds:{}},...extra});

test('B2.5.6 cada enfrentamiento T-061 asigna P y C/1B/2B/3B/SS/LF/CF/RF/DH sin duplicar identidades',()=>{
  for(const h of catalog.teams)for(const a of catalog.teams){
    if(h.id===a.id)continue;
    const m=make(h.id,a.id);
    assert.equal(validateMatch(m).ok,true);
    for(const side of ['home','away']){
      const al=m.scouting.defensiveAlignments[side];
      assert.equal(al.simulationOnly,true);
      assert.equal(al.roleToUid.P,m.teams[side].pitcherUid);
      assert.deepEqual(Object.keys(al.roleToUid).sort(),['P',...FIELD_ROLES].sort());
      assert.equal(new Set(Object.values(al.roleToUid)).size,10);
      for(const r of al.assignments){
        assert.equal(m.scouting.physicalProfiles[r.uid].position,r.listedPosition);
        assert.equal(al.playerRoles[r.uid],r.role);
      }
    }
  }
});
test('B2.5.6 alineación se calcula globalmente y no muta perfiles ni la lista original',()=>{
  const m=make();const before=structuredClone(m.scouting.physicalProfiles),a=m.scouting.defensiveAlignments.home;
  const second=make();assert.deepEqual(a,second.scouting.defensiveAlignments.home);
  assert.deepEqual(m.scouting.physicalProfiles,before);
  assert(positionalCost('SS','SS')<positionalCost('SS','RF'));
  assert(positionalCost('OF','LF')<positionalCost('OF','C'));
});
test('B2.5.6 motor territorial atiende el sector en el cuadro, sin asignar DH',()=>{
  const ff=fielders();
  for(const [sector,role] of [['LEFT','SS'],['CENTER','SS'],['RIGHT','2B']]){
    const f=chooseDefender({fielders:ff,sector,trajectory:'GROUND',distanceFt:130,placementRoll:.2});
    assert.equal(f.assignedRole,role);
  }
  for(const [sector,role] of [['LEFT','LF'],['CENTER','CF'],['RIGHT','RF']]){
    const f=chooseDefender({fielders:ff,sector,trajectory:'FLY',distanceFt:280,placementRoll:.2});
    assert.equal(f.assignedRole,role);
  }
});
test('B2.5.6 selección en el hueco puede priorizar al CF con mejor alcance',()=>{
  const ff=fielders();ff.find(x=>x.assignedRole==='CF').ratings.reach=99;
  const f=chooseDefender({fielders:ff,sector:'LEFT',trajectory:'FLY',distanceFt:290,placementRoll:.34});
  assert.equal(f.assignedRole,'CF');
});
test('B2.5.6 ángulo y trayectoria geométrica reproducibles y clasificados por rangos',()=>{
  for(const [roll,tr] of [[.01,'GROUND'],[.50,'LINE'],[.8,'FLY'],[.97,'POPUP']]){
    const angle=launchAngleFromRoll(roll);
    assert.equal(classifyTrajectory(angle),tr);
    const {estimatedDistanceFt,estimatedHangTimeSec,geometryStatus}=estimatedBattedBall({exitVelocityMph:91,launchAngleDeg:angle,sector:'CENTER'});
    assert(estimatedDistanceFt>=30&&estimatedDistanceFt<520);
    assert(estimatedHangTimeSec>0&&estimatedHangTimeSec<12);
    assert.equal(geometryStatus,'HEURISTIC_NOT_MEASURED');
  }
});
test('B2.5.6 seis sorteos por batazo y misma semilla siempre producen el mismo contacto',()=>{
  const a=simulatePositionedContact(opts(987121));const b=simulatePositionedContact(opts(987121));
  assert.deepEqual(a,b);assert.equal(a.contact.rolls.length,6);
  assert.notEqual(a.rngState,987121);
  assert.equal(a.contact.model,'B256_POSITIONED_CONTACT_v1');
});
test('B2.5.6 alcance mejora posibilidad de fildeo manteniendo semilla y geometría',()=>{
  const a=opts(19182),b=structuredClone(a);
  a.physical.fielders.find(x=>x.assignedRole==='SS').ratings.reach=15;
  b.physical.fielders.find(x=>x.assignedRole==='SS').ratings.reach=95;
  // Busca solo seeds que seleccionen al SS, pues los otros defensores no dependen de él.
  let found=false;
  for(let seed=1;seed<300;seed++){
    const low=simulatePositionedContact({...a,rngState:seed}),high=simulatePositionedContact({...b,rngState:seed});
    if(low.contact.fielderAssignedRole==='SS'){
      assert(high.contact.fieldingChanceDemo>low.contact.fieldingChanceDemo);
      assert.equal(high.contact.exitVelocityMph,low.contact.exitVelocityMph);
      found=true;break;
    }
  }
  assert.equal(found,true);
});
test('B2.5.6 corrección de velocidad del corredor influye en el avance sin editar su ficha física',()=>{
  let found=false;
  for(let seed=1;seed<10000;seed++){
    const a=opts(seed,{bases:{first:null,second:{playerUid:'r'},third:null}}),b=structuredClone(a);
    a.physical.runnerSpeeds.second=15;b.physical.runnerSpeeds.second=95;
    const slow=simulatePositionedContact(a),fast=simulatePositionedContact(b);
    if(slow.outcome==='SINGLE'&&slow.advance.secondScores!==fast.advance.secondScores){
      assert(!slow.advance.secondScores&&fast.advance.secondScores);found=true;break;
    }
  }
  assert.equal(found,true);
});
test('B2.5.6 no batea el designado, ni fildea en otra zona sin razón',()=>{
  for(let s=1;s<400;s++){
    const hit=simulatePositionedContact(opts(s));
    assert.notEqual(hit.contact.fielderAssignedRole,'DH');
    assert(['P','C','1B','2B','3B','SS','LF','CF','RF'].includes(hit.contact.fielderAssignedRole));
    assert(hit.contact.fieldingChanceDemo>=0&&hit.contact.fieldingChanceDemo<=1);
  }
});
test('B2.5.6 si hay infield fly con corredores en primera/segunda el bateador queda out',()=>{
  let found=false;
  for(let seed=1;seed<20000;seed++){
    const hit=simulatePositionedContact(opts(seed,{bases:{first:{playerUid:'f'},second:{playerUid:'s'},third:null}}));
    if(hit.contact.trajectory==='POPUP'){assert.equal(hit.outcome,'INFIELD_FLY');found=true;break;}
  }
  assert.equal(found,true);
});
test('B2.5.6 eventos del motor usan defensor asignado, y en anotación la posición, sin duplicar pitcheos',()=>{
  const a=applyMatchAction(applyMatchAction(make(),{type:'START_MATCH'}),{type:'RESOLVE_PITCH',outcome:'FAIR_CONTACT',demoForcedContact:true});
  const n=a.pitchCounts.home;
  const m=applyMatchAction(a,{type:'SIMULATE_CONTACT'});
  assert.equal(m.pitchCounts.home,n);
  const e=m.events.findLast(x=>x.type==='CONTACT_COMPLETED');
  assert.equal(e.model,'B256_POSITIONED_PROVISIONAL');
  assert.equal(e.contact.fielderUid,m.scouting.defensiveAlignments.home.roleToUid[e.contact.fielderAssignedRole]);
  assert.equal(e.contact.calibratedForLidom,false);
  assert.equal(e.contact.measurement,'SIMULATED_NOT_OBSERVED');
  assert.equal(validateMatch(m).ok,true);
});
test('B2.5.6 un cuadro defensivo manipulado es rechazado sin alterar el estado',()=>{
  const m=make();const before=JSON.stringify(m);
  const bad=structuredClone(m);bad.scouting.defensiveAlignments.home.roleToUid.SS=bad.scouting.defensiveAlignments.home.roleToUid['2B'];
  assert.equal(validateMatch(bad).ok,false);
  assert.throws(()=>applyMatchAction(bad,{type:'START_MATCH'}),/Estado del partido rechazado/);
  assert.equal(JSON.stringify(m),before);
});
test('B2.5.6 partidas B2.5.5 antiguas conservan su modelo y se pueden abrir',()=>{
  const old=make();delete old.scouting.defensiveAlignments;delete old.scouting.defensivePositioningModel;
  const a=immediate(old);assert.equal(validateMatch(a).ok,true);
  assert.equal(a.events.findLast(x=>x.type==='CONTACT_COMPLETED').model,'B255_PHYSICAL_PROVISIONAL');
});
test('B2.5.6 interface: asignación, trayectoria visual, panel e historial siguen accesibles',async()=>{
  const model={labMatch:make(),catalog,scoutingData:scouting,physicalData:physical};
  await handleLabAction(model,'lab-contact-auto');
  const html=renderLabScreen(model);
  for(const label of ['Cuadro defensivo provisional','Puesto asignado','Trayectoria ilustrativa','Velocidad de salida','Ángulo de salida','Batazos simulados · velocidad y ángulo'])assert.match(html,new RegExp(label));
  assert.match(html,/Simular batazo \+ fildeo \(1 clic · PROVISIONAL\)/);
  assert.equal(JSON.parse(JSON.stringify(model.labMatch)).events.findLast(x=>x.type==='CONTACT_COMPLETED').model,'B256_POSITIONED_PROVISIONAL');
});
test('B2.5.6 rechazo de datos inválidos y campos esenciales no verificados',()=>{
  const good=opts(16);
  assert.throws(()=>simulatePositionedContact({...good,rngState:-1}),/Semilla/);
  assert.throws(()=>simulatePositionedContact({...good,physical:{batter:{power:60,speed:60},fielders:[fielder('DH')]}}),/cuadro defensivo/);
  assert.throws(()=>estimatedBattedBall({exitVelocityMph:NaN,launchAngleDeg:15}),/trayectoria/);
});
test('B2.5.6 treinta juegos completos: integridad de carrera, bases y anotador sin jugadas inválidas',()=>{
  for(const h of catalog.teams)for(const a of catalog.teams){
    if(h.id===a.id)continue;
    let m=applyMatchAction(makeScoutingMatch({matchId:`lab-b256-full-${h.id}-${a.id}`,catalog,scouting,physicalData:physical,homeTeamId:h.id,awayTeamId:a.id,regulationInnings:1}),{type:'START_MATCH'});
    let actions=0;
    while(m.status==='IN_PROGRESS'&&actions<300){
      if(!m.pendingContact)m=applyMatchAction(m,{type:'RESOLVE_PITCH',outcome:'FAIR_CONTACT',demoForcedContact:true});
      m=applyMatchAction(m,{type:'SIMULATE_CONTACT'});
      assert.equal(validateMatch(m).ok,true);
      assert(Object.values(m.bases).every(x=>x===null||typeof x.playerUid==='string'));
      actions++;
    }
    assert.equal(m.status,'FINISHED',`${h.id}-${a.id}: partido no terminó en ${actions} jugadas`);
    assert(m.score.home>=0&&m.score.away>=0);
    const restored=JSON.parse(JSON.stringify(m));
    assert.equal(validateMatch(restored).ok,true);
    assert.equal(restored.events.filter(e=>e.type==='CONTACT_COMPLETED').length,actions);
  }
});
test('B2.5.6 poder del bateador influye en mph sin variar elección del sector ni RNG',()=>{
 const slow=opts(91891),strong=structuredClone(slow);
 slow.physical.batter.power=20;strong.physical.batter.power=90;
 const a=simulatePositionedContact(slow),b=simulatePositionedContact(strong);
 assert(b.contact.exitVelocityMph>a.contact.exitVelocityMph);
 assert.equal(a.contact.launchAngleDeg,b.contact.launchAngleDeg);
 assert.equal(a.contact.sector,b.contact.sector);
 assert.equal(a.rngState,b.rngState);
});
test('B2.5.6 seguridad del fildeo disminuye la probabilidad de error en una misma trayectoria',()=>{
 const low=opts(19),high=structuredClone(low);
 const position=simulatePositionedContact(low).contact.fielderAssignedRole;
 low.physical.fielders.find(f=>f.assignedRole===position).ratings.glove=20;
 high.physical.fielders.find(f=>f.assignedRole===position).ratings.glove=95;
 const a=simulatePositionedContact(low),b=simulatePositionedContact(high);
 assert(b.contact.fieldingErrorChanceDemo<a.contact.fieldingErrorChanceDemo);
});
test('B2.5.6 brazo provisional afecta avance adicional con corredor real en segunda',()=>{
 let found=false;
 for(let seed=1;seed<14000;seed++){
  const a=opts(seed,{bases:{first:null,second:{playerUid:'r'},third:null}}),b=structuredClone(a);
  a.physical.runnerSpeeds.second=65;b.physical.runnerSpeeds.second=65;
  for(const f of a.physical.fielders)f.ratings.arm=15;
  for(const f of b.physical.fielders)f.ratings.arm=95;
  const weak=simulatePositionedContact(a),strong=simulatePositionedContact(b);
  if(weak.outcome==='SINGLE'&&weak.advance.secondScores!==strong.advance.secondScores){
   assert(weak.advance.secondScores&&!strong.advance.secondScores);found=true;break;
  }
 }
 assert.equal(found,true);
});
