import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

import {createCareer} from '../js/core/game-state.js';
import {withDefaultLeagueContracts} from '../js/league/default-contracts.js';
import {completeCareerRosters} from '../js/league/automatic-rosters.js';
import {withCareerClock,addCalendarDays} from '../js/league/fm-calendar.js';
import {checkMondayRosterGateForPlay,confirmWeeklyRosterDelivery} from '../js/league/weekly-roster-gate.js';
import {prepareCareerGame,createCareerGameSession} from '../js/league/career-games.js';
import {saveLiveGameCheckpoint,loadLiveGameCheckpoint,clearLiveGameCheckpoint,restoreLiveGameFromCheckpoint} from '../js/storage/live-checkpoint.js';
import {renderPitchingScreen} from '../js/ui/pitching-screen.js';
import {renderRosters} from '../js/ui/roster-screen.js';

const read=f=>JSON.parse(readFileSync(new URL('../data/'+f,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json');
const decisions=read('approved/decisiones_protegidas.json');
const review=new Map(read('revision_roster_b35.json').jugadores.map(r=>[r.id,r]));
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function makeMemoryStorage(){
  const map=new Map();
  return {
    getItem(k){return map.has(k)?map.get(k):null;},
    setItem(k,v){map.set(k,String(v));},
    removeItem(k){map.delete(k);}
  };
}

test('B17.1 (1): Monday Gate bloquea Play by Play y accesos directos si falta entregar el Roster Semanal',()=>{
  let career=withDefaultLeagueContracts(createCareer({managerName:'QA Monday',teamId:'licey',catalog,decisions}));
  const d1=career.universe.rosterCalendar[0].date;
  career=completeCareerRosters(career,{date:d1,reviewByUid:review}).career;
  // Asegurar lunes de semana 1
  const mondayDate=addCalendarDays(d1,-((new Date(d1+'T12:00:00Z').getUTCDay()+6)%7));
  career=withCareerClock(career,mondayDate);

  const blocked=checkMondayRosterGateForPlay(career,mondayDate);
  assert.equal(blocked.blocked,true,'Debe bloquear Play by Play y simulación si no se entregó el roster semanal');
  assert.match(blocked.message,/Roster Semanal/);

  career=confirmWeeklyRosterDelivery(career,blocked.weekKey);
  const unblocked=checkMondayRosterGateForPlay(career,mondayDate);
  assert.equal(unblocked.blocked,false,'Tras confirmar y entregar el Roster Semanal debe desbloquearse');
});

test('B17.1 (2): Checkpoint de Play by Play guarda y restaura turno/conteo/marcador tras recargar',()=>{
  let career=withDefaultLeagueContracts(createCareer({managerName:'QA Live',teamId:'licey',catalog,decisions}));
  const d1=career.universe.rosterCalendar[0].date;
  career=completeCareerRosters(career,{date:d1,reviewByUid:review}).career;

  const prepared=prepareCareerGame(career,d1,review);
  const session=createCareerGameSession(career,prepared);
  session.advance('pitch',{manageOwnBullpen:false,manageOwnSteals:false});
  session.advance('play',{manageOwnBullpen:false,manageOwnSteals:false});
  session.advance('half',{manageOwnBullpen:false,manageOwnSteals:false});

  const beforeInning=session.state.inning;
  const beforeHalf=session.state.half;
  const beforeEvents=session.state.events.length;

  const storage=makeMemoryStorage();
  const liveGame={
    fixture:prepared.fixture,
    stage:'calendar-round',
    clubs:prepared.clubs,
    session,
    career,
    choices:{approach:'NORMAL',target:'EDGE',pitchType:'AUTO',manageOwnBullpen:false,manageOwnSteals:false},
    speed:'normal',
    tacticalTab:'bullpen'
  };

  assert.equal(saveLiveGameCheckpoint(liveGame,storage),true);
  const loadedCp=loadLiveGameCheckpoint(career.careerUid,storage);
  assert.ok(loadedCp,'Debe recuperar el checkpoint del partido abierto');

  const restored=restoreLiveGameFromCheckpoint(career,loadedCp,review,storage);
  assert.ok(restored,'Debe reconstruir el objeto liveGame');
  assert.equal(restored.session.state.inning,beforeInning);
  assert.equal(restored.session.state.half,beforeHalf);
  assert.ok(restored.session.state.events.length>=beforeEvents);

  clearLiveGameCheckpoint(career.careerUid,storage);
  assert.equal(loadLiveGameCheckpoint(career.careerUid,storage),null,'Al abandonar o guardar se limpia el checkpoint');
});

test('B17.1 (3): Carga y fatiga oculta el editor manual de pitcheos al jugador normal y solo lo muestra en modo desarrollador',()=>{
  let career=withDefaultLeagueContracts(createCareer({managerName:'QA Carga',teamId:'licey',catalog,decisions}));
  const d1=career.universe.rosterCalendar[0].date;
  career=completeCareerRosters(career,{date:d1,reviewByUid:review}).career;

  const playerHtml=renderPitchingScreen({career,rosterDate:d1,section:'carga',developmentMode:false,logos:{},playerPhotos:{}},esc);
  assert.ok(!playerHtml.includes('data-workload-uid'),'El jugador normal no debe ver inputs manuales de pitcheos en Carga y fatiga');
  assert.ok(!playerHtml.includes('Aplicar lanzamientos'));

  const devHtml=renderPitchingScreen({career,rosterDate:d1,section:'carga',developmentMode:true,logos:{},playerPhotos:{}},esc);
  assert.ok(devHtml.includes('data-workload-uid'),'En modo desarrollador sí debe mostrarse el formulario de carga manual');
});

test('B17.4 (4): Versión unificada 17.4 en HTML, servidor, manual, package.json y app.js',()=>{
  const readRoot=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
  assert.match(readRoot('index.html'),/Bloque 17\.4/);
  assert.match(readRoot('servidor_local.py'),/BLOCK = '17\.4'/);
  assert.match(readRoot('server.mjs'),/Bloque 17\.4/);
  assert.match(readRoot('LEEME.md'),/Bloque 17\.4/);
  assert.match(readRoot('package.json'),/6\.0\.0-block17\.4/);
  assert.match(readRoot('js/ui/app.js'),/Bloque 17\.4/);
});

test('B17.4 (5): Rosters muestra distribución Semanal / Diario por posición entre guardar propuesta y Charlas de Clubhouse',()=>{
  let career=withDefaultLeagueContracts(createCareer({managerName:'QA Pos',teamId:'licey',catalog,decisions}));
  const d1=career.universe.rosterCalendar[0].date;
  career=completeCareerRosters(career,{date:d1,reviewByUid:review}).career;

  const html=renderRosters({career,store:true,rosterDate:d1,rosterCalendar:career.universe.rosterCalendar,rosterReviewByUid:review,section:'plantilla'},esc);
  const saveIdx=html.indexOf('Guardar propuesta');
  const summaryIdx=html.indexOf('roster-pos-summary');
  const talksIdx=html.indexOf('Charlas de Clubhouse');
  assert.ok(saveIdx>=0&&summaryIdx>saveIdx&&talksIdx>summaryIdx,'El resumen por posición debe ubicarse debajo de Guardar propuesta y arriba de Charlas de Clubhouse');
  for(const label of ['Abridores','Relevistas','C','1B','2B','3B','SS','LF','CF','RF']){
    assert.ok(html.includes(`<span class="roster-pos-name">${label}</span>`),`Debe mostrar el puesto ${label}`);
  }
  assert.ok(html.includes('rp-weekly')&&html.includes('rp-daily'),'Debe diferenciar visualmente Semanal y Diario');
  assert.ok(html.includes('Semanal')&&html.includes('Diario'),'Debe mostrar la leyenda Semanal / Diario');
});
