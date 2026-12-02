import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {makeScoutingMatch} from '../js/engine/scouting-match.js';
import {simulateScoutingPitch} from '../js/engine/scouting-pitch-model.js';
import {applyMatchAction,assertValidMatch} from '../js/engine/match-engine.js';
import {renderLabScreen} from '../js/ui/lab-screen.js';
import {buildBoxScore} from '../js/scoring/box-score.js';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
const json=f=>JSON.parse(readFileSync(join(root,f),'utf8'));
const catalog=json('data/catalogo_v6_base.json');
const scouting=json('data/simulation/perfiles_t061_b25.json');
const observed=json('data/simulation/referencia_pitcheos_observados_b251.json');
const make=(observedPitches=observed)=>makeScoutingMatch({matchId:'lab-b251-test-01',catalog,scouting,observedPitches,homeTeamId:'licey',awayTeamId:'aguilas'});
const options={pitchType:'AUTO',target:'EDGE',approach:'NORMAL'};

test('B2.5.1: Joan Adon y Vladimir Gutierrez se identifican por su UID canónico',()=>{
  const m=make();
  assert.equal(m.scouting.pitcherNames[m.teams.away.pitcherUid],'Joan Adon');
  assert.equal(m.scouting.pitcherNames[m.teams.home.pitcherUid],'Vladimir Gutierrez');
  assert.equal(m.scouting.pitchReferences[m.teams.away.pitcherUid].totalObserved,333);
  assert.equal(m.scouting.pitchReferences[m.teams.home.pitcherUid].totalObserved,378);
  assertValidMatch(m);
});

test('B2.5.1: todas las franquicias reciben referencia para pitcher elegido si existe',()=>{
  for(const home of catalog.teams)for(const away of catalog.teams){
    if(home.id===away.id)continue;
    const m=makeScoutingMatch({matchId:`lab-b251-${home.id}-${away.id}`,catalog,scouting,observedPitches:observed,homeTeamId:home.id,awayTeamId:away.id});
    assertValidMatch(m);
    assert.equal(Object.keys(m.scouting.pitchReferences).length,2);
    for(const [uid,r] of Object.entries(m.scouting.pitchReferences)){
      assert(m.scouting.pitcherNames[uid]);
      assert.equal(r.source,'V33_OBSERVED_UNVERIFIED');
      assert(r.pitches.every(p=>p.observedN>=5&&p.meanMph>=55&&p.meanMph<=110));
    }
  }
});

test('B2.5.1: velocidad del evento sigue null aunque haya velocidad MEDIA de referencia',()=>{
  const m=applyMatchAction(applyMatchAction(make(),{type:'START_MATCH'}),{type:'SIMULATE_PITCH',...options});
  const pitch=m.events.find(e=>e.type==='PITCH_RESOLVED').pitch;
  assert.equal(pitch.pitchType,'UNSPECIFIED');
  assert.equal(pitch.velocityMph,null);
  assert.equal(pitch.verifiedRepertoire,false);
  assert(pitch.observedReference);
  assert.equal(pitch.observedReference.source,'V33_OBSERVED_UNVERIFIED');
  assert.equal(pitch.observedReference.isSimulatedInstantVelocity,false);
});

test('B2.5.1: referencia no altera resultado ni probabilidades ni la semilla',()=>{
  const a=applyMatchAction(applyMatchAction(make(),{type:'START_MATCH'}),{type:'SIMULATE_PITCH',...options});
  const b=applyMatchAction(applyMatchAction(make(null),{type:'START_MATCH'}),{type:'SIMULATE_PITCH',...options});
  const pa=a.events.find(e=>e.type==='PITCH_RESOLVED');
  const pb=b.events.find(e=>e.type==='PITCH_RESOLVED');
  assert.equal(pa.outcome,pb.outcome);
  assert.equal(a.rngState,b.rngState);
  for(const key of ['zoneProbability','swingProbability','whiffGivenSwing','foulGivenContact','actualZone'])assert.equal(pa.pitch[key],pb.pitch[key]);
  assert.equal(pb.pitch.observedReference,null);
});

test('B2.5.1: dos ejecuciones de referencia con semilla y datos idénticos coinciden',()=>{
  const one=applyMatchAction(applyMatchAction(make(),{type:'START_MATCH'}),{type:'SIMULATE_PITCH',...options});
  const two=applyMatchAction(applyMatchAction(make(),{type:'START_MATCH'}),{type:'SIMULATE_PITCH',...options});
  assert.deepEqual(one,two);
});

test('B2.5.1: el box score muestra nombres propios y no IDs técnicos',()=>{
  let m=applyMatchAction(make(),{type:'START_MATCH'});
  m=applyMatchAction(m,{type:'RESOLVE_PITCH',outcome:'BALL'});
  for(let i=0;i<3;i++)m=applyMatchAction(m,{type:'RESOLVE_PLAY',outcome:'OUT'});
  m=applyMatchAction(m,{type:'RESOLVE_PITCH',outcome:'BALL'});
  const html=renderLabScreen({labMatch:m,catalog,scoutingData:scouting});
  assert.match(html,/Lanzadores · Águilas Cibaeñas/);
  assert.match(html,/Lanzadores · Tigres del Licey/);
  assert.match(html,/Joan Adon/);
  assert.match(html,/Vladimir Gutierrez/);
  const area=html.split('Lanzadores · Águilas Cibaeñas')[1].split('Lanzadores · Tigres del Licey')[0];
  assert.match(area,/<td>Joan Adon<\/td>/);
  assert.doesNotMatch(area,/<td>pl_[a-f0-9]+<\/td>/);
});

test('B2.5.1: detalle de tipo de pitcheo referencia muestra media y aviso',()=>{
  let m=applyMatchAction(make(),{type:'START_MATCH'});
  m=applyMatchAction(m,{type:'SIMULATE_PITCH',...options});
  const html=renderLabScreen({labMatch:m,catalog,scoutingData:scouting});
  assert.match(html,/media observada V3\.3, sin verificar/);
  assert.match(html,/resultados genéricos|cálculo genérico/);
  assert.doesNotMatch(html,/NaN mph|undefined mph|null mph/);
});

test('B2.5.1: guardados anteriores sin referencias siguen válidos y no inventan velocidades',()=>{
  let m=applyMatchAction(make(null),{type:'START_MATCH'});
  delete m.scouting.pitchReferences;
  assertValidMatch(m);
  m=applyMatchAction(m,{type:'SIMULATE_PITCH',...options});
  assert.equal(m.events.find(e=>e.type==='PITCH_RESOLVED').pitch.observedReference,null);
  assert.match(renderLabScreen({labMatch:m,catalog,scoutingData:scouting}),/Modelo genérico · velocidad no disponible/);
});

test('B2.5.1: protegidos excluidos del repertorio experimental',()=>{
  assert.equal(observed.gameplayApproved,false);
  for(const [uid,ref] of Object.entries(observed.pitchers)){
    assert.equal(scouting.players.find(p=>p.playerUid===uid).protectedDecision,false);
  }
  assert(!Object.values(observed.pitchers).some(p=>['Sauryn Lao','Deury Carrasco'].includes(p.playerName)));
});

test('B2.5.1: anotador estadístico no cambia por etiquetas de presentación',()=>{
  const a=applyMatchAction(applyMatchAction(make(),{type:'START_MATCH'}),{type:'RESOLVE_PLAY',outcome:'SINGLE'});
  const b=applyMatchAction(applyMatchAction(make(null),{type:'START_MATCH'}),{type:'RESOLVE_PLAY',outcome:'SINGLE'});
  assert.deepEqual(buildBoxScore(a),buildBoxScore(b));
});
