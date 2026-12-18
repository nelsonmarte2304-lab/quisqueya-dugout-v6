import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderCatalogScope} from '../js/ui/catalog-scope-screen.js';
import {attributeInventory} from '../js/league/attribute-inventory.js';
import {renderPlayerProfile} from '../js/ui/player-profile-screen.js';
import {historicalAttributes} from '../js/league/historical-attributes.js';
import {positionAttributeGroups} from '../js/league/attribute-framework.js';
import {renderPositionAttributeGuide} from '../js/ui/attribute-framework-screen.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url)));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const revision=read('revision_roster_b35.json');
const reviewByUid=new Map(revision.jugadores.map(row=>[row.id,row]));
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');

test('B8.5 informa la cobertura de cada campo y distingue revisión ausente de revisión pendiente',()=>{
  const html=renderCatalogScope({catalog,decisions,reviewByUid,reviewDate:revision.corte},escape);
  assert.match(html,/480 jugadores de 6 franquicias/);
  assert.match(html,/País de nacimiento<\/th><td>328 documentados<\/td><td>152<\/td>/);
  assert.match(html,/Nacionalidad publicada<\/th><td>59 documentadas<\/td><td>421<\/td>/);
  assert.match(html,/Condición LIDOM<\/th><td>198 documentadas · 152 heredadas<\/td><td>130<\/td>/);
  assert.match(html,/Sauryn Lao<\/strong> · 87 mph/);
  assert.match(html,/Deury Carrasco<\/strong> · 6 lanzamientos/);
  const unavailable=renderCatalogScope({catalog,decisions,reviewByUid:new Map()},escape);
  assert.match(unavailable,/Revisión documental sin cargar/);
  assert.doesNotMatch(unavailable,/Cobertura de datos del catálogo/);
});

test('B8.5 la ficha indica el país documentado sin inferir nacionalidad y conserva las fuentes',()=>{
  const player=catalog.players.find(item=>item.name==='Alexander Cornielle');
  const review=reviewByUid.get(player.playerUid);
  const html=renderPlayerProfile({player,review,backLabel:'Volver a jugadores'},escape);
  assert.match(html,/<dt>País de nacimiento<\/dt><dd>República Dominicana<\/dd>/);
  assert.match(html,/<dt>Nacionalidad publicada<\/dt><dd>Por documentar<\/dd>/);
  assert.match(html,/<dt>Condición LIDOM<\/dt><dd>Nativo.*Documentada/);
  assert.match(html,/Fuentes documentales/);
  assert.ok(html.includes(review.nacimientoFuentes[0]));
});

test('B10.1 inventaría a los 480 jugadores y mantiene separadas las dos familias de atributos',()=>{
  const inventory=attributeInventory(catalog);
  assert.deepEqual(inventory.totals,{total:480,complete:106,partial:0,missing:374});
  assert.deepEqual(inventory.pitchers,{total:267,complete:78,partial:0,missing:189});
  assert.deepEqual(inventory.positionPlayers,{total:213,complete:28,partial:0,missing:185});
  const rows=inventory.franchises.flatMap(group=>group.players);
  assert.equal(rows.length,480);
  assert.equal(new Set(rows.map(row=>row.player.playerUid)).size,480);
  assert.equal(catalog.players.filter(player=>player.careerRatings||player.effectiveRatings).length,0);
  const html=renderCatalogScope({catalog,decisions,reviewByUid,reviewDate:revision.corte},escape);
  assert.match(html,/aria-label="Cobertura de atributos heredados"/);
  assert.equal([...html.matchAll(/data-act="detail" data-id=/g)].length,480);
  assert.match(html,/<summary>Tigres del Licey · 75 jugadores · 20 completas · 0 parciales · 55 sin valores<\/summary>/);
});

test('B10.1 clasifica los datos parciales por campos válidos y conserva la referencia original',()=>{
  const team=catalog.teams[0];
  const source=catalog.players.find(player=>player.sourceTeamId===team.id&&player.listedPosition==='P');
  const partial={...source,legacyRatings:{controlRating:79,velRating:0,staminaRating:'60',movementRating:100}};
  const base={teams:[team],players:[partial]};
  const before=JSON.stringify(base);
  const audit=attributeInventory(base);
  const row=audit.franchises[0].players[0];
  assert.equal(row.status,'partial');
  assert.equal(row.available,1);
  assert.equal(row.expected,4);
  assert.deepEqual(row.missing,['Velocidad de pitcheo','Movimiento','Resistencia']);
  assert.equal(JSON.stringify(base),before);
});

test('B10.2 documenta todas las posiciones y conserva separados bateo, defensa y repertorio',()=>{
  const configured=positionAttributeGroups.flatMap(group=>group.positions);
  assert.equal(new Set(configured).size,configured.length);
  assert.ok(catalog.players.every(player=>configured.includes(player.listedPosition)));
  const cases=[
    ['C','Bloqueo'],['1B','Recepción de tiros'],['SS','Doble matanza'],
    ['3B','Reacción'],['CF','Lectura y rutas'],['P','Datos de cada lanzamiento'],
  ];
  for(const [position,field] of cases){
    assert.ok(renderPositionAttributeGuide(position,escape).includes(field));
  }
  assert.match(renderPositionAttributeGuide('P',escape),/Movimiento horizontal/);
  assert.match(renderPositionAttributeGuide('P',escape),/Resistencia/);
  assert.doesNotMatch(renderPositionAttributeGuide('P',escape),/<strong>Contacto<\/strong>/);
  const dh=renderPositionAttributeGuide('DH',escape);
  assert.match(dh,/<strong>Contacto<\/strong>/);
  assert.doesNotMatch(dh,/<strong>(Fildeo|Brazo)<\/strong>/);
  const html=renderCatalogScope({catalog,decisions,reviewByUid,reviewDate:revision.corte},escape);
  assert.match(html,/Criterios de atributos de carrera/);
  assert.match(html,/Escala de 1 a 99 y fuentes/);
});


test('B10.2.1 recupera los 29 códigos históricos y muestra los atributos por posición',()=>{
  const codes='CON POW DIS VIS CLT_BAT VEL_RUN ROB AGR INS FLD RNG ARM ACC REA BLK POP VEL_PIT CTL MOV K9 BB9 H9 CMP STA HR9 CLT_PIT POT CNS DUR'.split(' ');
  assert.deepEqual(historicalAttributes.map(field=>field.code).sort(),codes.sort());
  assert.equal(historicalAttributes.filter(field=>field.ratingsInSource>0).length,16);
  assert.ok(historicalAttributes.every(field=>Number.isInteger(field.ratingsInSource)
    &&field.ratingsInSource>=0&&field.ratingsInSource<=384));
  const html=renderCatalogScope({catalog,decisions,reviewByUid,reviewDate:revision.corte},escape);
  assert.match(html,/aria-label="29 atributos del catálogo histórico"/);
  assert.match(html,/CLT_BAT<\/th><td>Clutch<\/td><td>Bateo/);
  assert.match(html,/CLT_PIT<\/th><td>Clutch<\/td><td>Pitcheo/);
  const expected={
    P:['Compostura','Control de jonrones (HR/9)','Calidad por lanzamiento','Durabilidad'],
    C:['Precisión','Pop Time · Tiempo de tiro a segunda','Recepción de lanzamientos'],
    DH:['Visión','Robo','Instinto','Potencial','Evitar ponches'],
  };
  for(const [position,fields] of Object.entries(expected)){
    const guide=renderPositionAttributeGuide(position,escape);
    for(const field of fields)assert.ok(guide.includes(`<strong>${field}</strong>`),`${position} · ${field}`);
  }
});

