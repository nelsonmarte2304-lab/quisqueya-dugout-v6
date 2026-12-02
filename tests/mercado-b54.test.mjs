import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {marketEntries,editMarketWatchlist} from '../js/league/player-market.js';
import {forkImportedCareer,inspectImport} from '../js/storage/migrations.js';
import {validateState} from '../js/storage/validation.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const fresh=()=>createCareer({managerName:'Prueba de mercado',teamId:'licey',catalog,decisions});
const playerUid=name=>catalog.players.find(player=>player.name===name).playerUid;
const filters={teamUid:catalog.teams.find(team=>team.id==='escogido').teamUid,position:'OF',query:'socrates brito'};
const uid=playerUid('Sócrates Brito');

test('B5.4 filtra por nombre sin tildes, franquicia y posición sin mostrar jugadores propios',()=>{
  const career=fresh();
  assert.deepEqual(marketEntries(career,filters).map(entry=>entry.player.playerUid),[uid]);
  assert.equal(marketEntries(career,{...filters,position:'P'}).length,0);
  assert.equal(marketEntries(career,{teamUid:career.manager.currentTeamUid}).length,0);
  assert.equal(marketEntries(career,{watchOnly:true}).length,0);
  assert.ok(validateState(career,{catalog,decisions}).ok);
});

test('B5.4 conserva el seguimiento al serializar sin alterar jugadores ni fichajes',()=>{
  const original=fresh(),teamUid=original.manager.currentTeamUid;
  const career=editMarketWatchlist(original,uid,true);
  assert.equal(editMarketWatchlist(career,uid,true),career);
  assert.equal(career.players,original.players);
  assert.deepEqual(career.teams[teamUid],{...original.teams[teamUid],marketWatchlist:[uid]});
  const serialized=JSON.parse(JSON.stringify(career));
  assert.ok(inspectImport(serialized).canImport);
  const imported=forkImportedCareer(serialized,()=> 'car_test_import');
  assert.ok(validateState(imported,{catalog,decisions}).ok);
  assert.deepEqual(marketEntries(imported,{watchOnly:true}).map(entry=>entry.player.playerUid),[uid]);
  assert.equal(marketEntries(editMarketWatchlist(serialized,uid,false),{watchOnly:true}).length,0);
  assert.throws(()=>editMarketWatchlist(career,playerUid('Albert Abreu'),true),/otra franquicia/);
  for(const invalid of [[uid,uid],['desconocido'],[playerUid('Albert Abreu')],null,Array(1)]){
    const broken=structuredClone(serialized);
    broken.teams[teamUid].marketWatchlist=invalid;
    assert.ok(validateState(broken,{catalog,decisions}).errors.some(issue=>issue.code==='MARKET_WATCHLIST'));
  }
});
