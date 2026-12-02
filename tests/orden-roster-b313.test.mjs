import test from 'node:test';
import assert from 'node:assert/strict';
import {renderRosters} from '../js/ui/roster-screen.js';

test('B3.13 ordena las fichas del roster por posición y por nombre dentro de cada grupo',()=>{
  const positions=['P','C','1B','2B','3B','SS','LF','CF','RF','OF','DH','UT'];
  const players=Object.fromEntries(positions.flatMap(position=>['Zapata','Arias'].map(name=>{
    const uid='pl_'+position+'_'+name;
    return [uid,{playerUid:uid,name:name+' '+position,listedPosition:position}];
  })));
  const uids=Object.keys(players).reverse();
  const original=[...uids];
  const career={
    universe:{},
    manager:{currentTeamUid:'team_test'},
    players,
    teams:{team_test:{name:'Prueba',candidatePlayerUids:uids,weeklyRosterUids:[],dailyRosterUids:[]}},
  };
  const html=renderRosters({career,store:true},String);
  const rows=[...html.matchAll(/data-roster-position-group="([^"]+)"([\s\S]*?)<\/section>/g)]
    .flatMap(([,position,group])=>[...group.matchAll(/<h4><button[^>]*>([^<]+)<\/button>/g)]
      .map(([,name])=>[name,position]));
  assert.deepEqual(rows,positions.flatMap(position=>['Arias','Zapata'].map(name=>[name+' '+position,position])));
  assert.deepEqual(career.teams.team_test.candidatePlayerUids,original);
});
