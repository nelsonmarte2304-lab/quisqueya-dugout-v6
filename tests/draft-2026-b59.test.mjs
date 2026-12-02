import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {availableProspects,draftTurns,makeDraftPick,readDraft,saveDraft,startDraft} from '../js/draft/replay.js';

const config=JSON.parse(readFileSync(new URL('../data/draft/draft_2026.json',import.meta.url),'utf8'));
const turns=draftTurns(config);
const player=name=>config.prospects.find(prospect=>prospect.name===name);

test('B5.9 reconstruye las nueve rondas y los tres turnos cedidos de 2026',()=>{
  assert.equal(config.prospects.length,99);
  assert.equal(new Set(config.prospects.map(prospect=>prospect.id)).size,99);
  assert.equal(new Set(config.prospects.map(prospect=>prospect.name)).size,99);
  assert.equal(turns.length,54);
  assert.deepEqual(turns.slice(0,6).map(turn=>turn.teamId),['licey','estrellas','escogido','gigantes','toros','aguilas']);
  assert.deepEqual(turns.filter(turn=>turn.teamId!==turn.originalTeamId).map(turn=>[turn.pick,turn.round,turn.originalTeamId,turn.teamId]),[
    [22,4,'gigantes','escogido'],[35,6,'toros','aguilas'],[51,9,'escogido','aguilas']
  ]);
});

test('B5.9 cada franquicia juega sus turnos y termina sin selecciones duplicadas',()=>{
  for(const teamId of config.order){
    let session=startDraft(config,teamId,100);
    let humanPicks=0;
    while(session.picks.length<turns.length){
      assert.equal(turns[session.picks.length].teamId,teamId);
      const candidate=availableProspects(config,session.picks)[0];
      session=makeDraftPick(config,session,candidate.id);
      humanPicks++;
      if(session.picks.length<turns.length)
        assert.throws(()=>makeDraftPick(config,session,candidate.id),/ya no está disponible/);
    }
    assert.equal(humanPicks,turns.filter(turn=>turn.teamId===teamId).length);
    assert.equal(new Set(session.picks).size,54);
    assert.equal(availableProspects(config,session.picks).length,45);
    assert.throws(()=>makeDraftPick(config,session,99),/turno de tu franquicia/);
  }
});

test('B5.9 conserva la prueba al recuperar y deja filtrar por datos verificables',()=>{
  const records=new Map();
  const storage={getItem:key=>records.get(key)??null,setItem:(key,value)=>records.set(key,value)};
  assert.equal(readDraft(config,storage),null);
  const session=makeDraftPick(config,startDraft(config,'licey',123),player('Hayden Álvarez').id);
  saveDraft(config,session,storage);
  const restored=readDraft(config,storage);
  assert.deepEqual(restored,session);
  assert.equal(restored.picks.length,6);
  const filters={query:'hayden alvarez',position:'OF',organization:'Angels',level:'A+'};
  assert.equal(availableProspects(config,[],filters).length,1);
  assert.equal(availableProspects(config,restored.picks,filters).length,0);
  const available=availableProspects(config,restored.picks)[0];
  assert.deepEqual(makeDraftPick(config,restored,available.id),makeDraftPick(config,session,available.id));
  assert.throws(()=>saveDraft(config,{...session,picks:[session.picks[0],session.picks[0]]},storage),/inválido/);
  const [key]=records.keys();
  records.set(key,'{"year":2026,"teamId":"licey","picks":[999],"seed":123}');
  assert.throws(()=>readDraft(config,storage),/inválido/);
});
