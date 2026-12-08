import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reportedRepertoireSummary,reportedRepertoires} from '../js/league/reported-repertoires.js';
import {renderExpandedRatings} from '../js/ui/career-expanded-ratings-screen.js';

const catalogue=JSON.parse(readFileSync(new URL('../data/catalogo_v6_base.json',import.meta.url)));
const pitchers=catalogue.players.filter(player=>player.type==='P');
const profile=name=>pitchers.find(player=>player.name===name).playerUid;
const render=name=>renderExpandedRatings(profile(name),String);

test('B10.14 vincula una ficha externa por UID de lanzador',()=>{
  assert.equal(pitchers.length,257);
  assert.deepEqual(Object.keys(reportedRepertoires).sort(),pitchers.map(player=>player.playerUid).sort());
  assert.deepEqual(reportedRepertoireSummary.omitted,[]);
  const values=Object.values(reportedRepertoires);
  assert.equal(values.filter(row=>row.source==='playball').length,230);
  assert.equal(values.filter(row=>row.source==='mlb').length,3);
  assert.equal(values.filter(row=>row.source==='estimated').length,24);
  assert.equal(values.filter(row=>row.protectedReference).length,2);
  assert.equal(values.flatMap(row=>row.rows??[]).filter(row=>row.peakMph===null).length,100);
});

test('B10.14 muestra mediciones con procedencia y omite estimaciones de velocidad',()=>{
  const adon=reportedRepertoires[profile('Joan Adon')];
  assert.equal(adon.rows.find(row=>row.code==='SI').count,140);
  assert.equal(adon.rows.find(row=>row.code==='SI').meanMph,93.8);
  assert.match(render('Joan Adon'),/Repertorio y velocidades · PlayBall RD \(LIDOM\)/);
  const cruz=reportedRepertoires[profile('José Cruz')];
  assert.equal(cruz.peakMph,null);
  assert(cruz.rows.every(row=>row.peakMph===null));
  assert.match(render('José Cruz'),/Repertorio y velocidades · MLB Pitch Arsenal/);
  const santy=reportedRepertoires[profile('Marino Santy')];
  assert.deepEqual(santy,{source:'estimated'});
  assert.match(render('Marino Santy'),/Sin mediciones disponibles/);
});

test('B10.14 mantiene las velocidades protegidas en una sección propia',()=>{
  for(const name of ['Sauryn Lao','Deury Carrasco']){
    assert.match(render(name),/Repertorio · referencias protegidas/);
    assert.match(render(name),/Referencia externa por conciliar/);
  }
  assert.match(render('Sauryn Lao'),/87 mph · referencia aprobada/);
  assert.match(render('Deury Carrasco'),/93–94 mph/);
  assert.match(render('Deury Carrasco'),/91–92 mph/);
  assert.match(render('A.J. Puckett'),/Repertorio y velocidades · PlayBall RD \(LIDOM\)/);
  assert.match(render('Thomas Szapucki'),/Repertorio y velocidades · MLB Pitch Arsenal/);
  assert.match(render('Gabe Mosser'),/Sin mediciones disponibles/);
});