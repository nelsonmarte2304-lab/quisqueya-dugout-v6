import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCareer} from '../js/core/game-state.js';
import {seasonYear} from '../js/league/calendar-seasons.js';
import {editPayrollBudget,registerRosterContract} from '../js/league/roster-contracts.js';
import {editTradeDraft,tradePayrollProjection} from '../js/league/trade-draft.js';
import {validateState} from '../js/storage/validation.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url),'utf8'));
const catalog=read('catalogo_v6_base.json'),decisions=read('approved/decisiones_protegidas.json');
const fresh=()=>createCareer({managerName:'Prueba de intercambios',teamId:'licey',catalog,decisions});
const uid=name=>catalog.players.find(player=>player.name===name).playerUid;
const draft={offeredUid:uid('Albert Abreu'),requestedUid:uid('Junior Lake')};
const club=career=>career.teams[career.manager.currentTeamUid];

test('B5.5 guarda y quita el borrador sin cambiar plantillas ni datos del jugador',()=>{
  const career=fresh();
  const next=editTradeDraft(career,draft);
  assert.equal(next.players,career.players);
  assert.deepEqual(club(next),{...club(career),tradeDraft:draft});
  assert.equal(editTradeDraft(next,draft),next);
  assert.deepEqual(editTradeDraft(next,null),career);
  const restored=JSON.parse(JSON.stringify(next));
  assert.ok(validateState(restored,{catalog,decisions}).ok);
  for(const invalid of [[],null,{...draft,requestedUid:draft.offeredUid},{...draft,offeredUid:draft.requestedUid},
    {...draft,requestedUid:'desconocido'},{...draft,status:'approved'}]){
    club(restored).tradeDraft=invalid;
    assert.ok(validateState(restored,{catalog,decisions}).errors.some(issue=>issue.code==='TRADE_DRAFT'));
  }
  assert.throws(()=>editTradeDraft(career,{...draft,requestedUid:uid('Kevin Alcántara')}),/franquicia rival/);
});

test('B5.5 proyecta salarios de ambas franquicias por año y avisa si alguna excede su límite',()=>{
  const career=fresh();
  const year=seasonYear(career.universe.seasonLabel);
  const rivalUid=catalog.teams.find(team=>team.id==='escogido').teamUid;
  const contract=(seasonCount,perSeasonPesos)=>({seasonCount,perSeasonPesos});
  const signed=registerRosterContract(career,draft.offeredUid,contract(1,300000));
  const capped=editPayrollBudget(editPayrollBudget(signed,year,450000),year+1,400000);
  const switched={...capped,manager:{...career.manager,currentTeamUid:rivalUid}};
  const rivalSigned=registerRosterContract(switched,draft.requestedUid,contract(2,550000));
  const restored={...rivalSigned,manager:career.manager};
  const drafted=editTradeDraft(restored,draft);
  assert.ok(validateState(drafted,{catalog,decisions}).ok);
  assert.deepEqual(tradePayrollProjection(drafted,club(drafted),draft),[
    {season:year,
      own:{payroll:300000n,projected:550000n,overBudget:true},
      rival:{payroll:550000n,projected:300000n,overBudget:false}},
    {season:year+1,
      own:{payroll:0n,projected:550000n,overBudget:true},
      rival:{payroll:550000n,projected:0n,overBudget:false}}
  ]);
  assert.equal(drafted.teams[rivalUid],restored.teams[rivalUid]);
  assert.equal(club(drafted).rosterContracts,club(restored).rosterContracts);
});
