import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {validateState} from '../js/storage/validation.js';
import {buildDatedSchedule,LEGACY_DATE_POLICY,REST_DAYS_POLICY} from '../js/league/regular-schedule.js';
import {renderSchedule} from '../js/ui/schedule-screen.js';

const read=path=>JSON.parse(readFileSync(new URL('../data/'+path,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const fresh=()=>createCareer({catalog,decisions,teamId:'licey',managerName:'Auditoría B3'});

test('B3.17 valida registros de jugador nulos o de tipo incorrecto al importar',()=>{
  for(const player of [null,[],42,'registro']){
    const state=fresh();
    const [uid]=state.teams.team_licey.candidatePlayerUids;
    state.players[uid]=player;
    state.teams.team_licey.weeklyRosterUids=[uid];
    state.teams.team_licey.dailyRosterUids=[uid];
    const result=validateState(state,{catalog,decisions});
    assert.equal(result.ok,false);
    assert.ok(result.errors.some(issue=>issue.code==='PLAYER_ID'));
    assert.ok(result.errors.some(issue=>issue.code==='ROSTER_MISSING'));
  }
  const state=fresh();
  state.players.pl_x=null;
  assert.ok(validateState(state,{catalog,decisions}).errors.some(issue=>issue.code==='PLAYER_ID'));
  assert.ok(validateState(fresh(),{catalog:{},decisions}).errors.some(issue=>issue.code==='CATALOG_REQUIRED'));
});

test('B3.17 explica la pauta de fechas que corresponde a cada calendario',()=>{
  for(const policy of [undefined,LEGACY_DATE_POLICY]){
    const html=renderSchedule(catalog.teams,'',String,{
      activeSeason:'2026–27',calendarDatePolicy:policy,calendar:buildDatedSchedule(catalog.teams,2026,LEGACY_DATE_POLICY),
    });
    assert.match(html,/Calendario heredado.*jueves/);
    assert.doesNotMatch(html,/Descanso los lunes y jueves/);
  }
  assert.match(renderSchedule(catalog.teams,'',String,{
    activeSeason:'2027–28',calendarDatePolicy:REST_DAYS_POLICY,
  }),/Descanso los lunes y jueves/);
});
