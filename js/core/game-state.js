import { createUid } from './identities.js';
import { createManagerProfile } from './manager-profile.js';
import { APP_VERSION, RULES, SCHEMA_VERSION } from './rules.js';
import { withSeasonCalendar } from '../league/calendar-seasons.js';
import { REST_DAYS_POLICY } from '../league/regular-schedule.js';
import { initialPlayerMorale } from '../league/player-morale.js';
import { createWelcomeInbox } from '../league/inbox.js';
import { createBoardExpectations } from '../league/board-expectations.js';
import { ensureInitialSocialFeed } from '../league/social-feed.js';

export function createCareer({managerName,teamId,backgroundId=null,catalog,decisions,now=new Date().toISOString()}) {
  if (!catalog || catalog.teams?.length!==6 || !Array.isArray(catalog.players)) throw new Error('Catálogo de origen inválido');
  const team=catalog.teams.find(t=>t.id===teamId);
  if (!team) throw new Error('Franquicia no encontrada');
  const name=String(managerName??'').trim();
  if (!name || name.length>70) throw new Error('El nombre del dirigente debe tener entre 1 y 70 caracteres');
  const managerProfile=createManagerProfile(name,backgroundId);
  const players={};
  for (const item of catalog.players) {
    if (players[item.playerUid]) throw new Error('Identidad de jugador duplicada en catálogo');
    const p=structuredClone(item);
    p.legacyRatings=p.legacyRatings??null;
    p.careerRatings=null;
    p.effectiveRatings=null;
    p.status='CATALOGO_PENDIENTE_DE_INSCRIPCION';
    p.retired=false;
    p.moral=initialPlayerMorale(p,p.sourceTeamId===team.id,managerProfile,RULES.seasonLabel);
    players[p.playerUid]=p;
  }
  const teams={};
  for(const t of catalog.teams) {
    teams[t.teamUid]={teamUid:t.teamUid,legacyTeamId:t.id,name:t.name,short:t.short,
      candidatePlayerUids:catalog.players.filter(p=>p.sourceTeamId===t.id).map(p=>p.playerUid),
      weeklyRosterUids:[],dailyRosterUids:[],
      rosterStatus:'PENDIENTE_DE_REGLAS_Y_INSCRIPCION',
      financialStatus:'MODULO_NO_IMPLEMENTADO',
      managerUid:null};
  }
  const managerUid=createUid('mgr');
  teams[team.teamUid].managerUid=managerUid;
  const career={
    schemaVersion:SCHEMA_VERSION,appVersion:APP_VERSION,careerUid:createUid('car'),
    createdAt:now,updatedAt:now,revision:0,
    source:{catalogSha256:catalog.generatedCatalogSha256,originalHtmlSha256:catalog.sourceOriginalSha256,
      rosterSource:catalog.source,approvedDecisionsSource:decisions.source},
    manager:{managerUid,name,currentTeamUid:team.teamUid,history:[],reputation:null,careerMode:'PENDIENTE'},
    managerProfile,
    universe:{seasonLabel:RULES.seasonLabel,phase:'PREPARACION_TECNICA',gameplayEnabled:false,
      calendarDatePolicy:REST_DAYS_POLICY,schedule:[],games:[],seasonHistory:[],rules:structuredClone(RULES)},
    teams,players,events:[],statistics:{},
    approvedDecisionSnapshot:structuredClone(decisions.players),
    migration:{source:'NUEVA_CARRERA',warnings:[]}
  };
  const withCal=withSeasonCalendar(career,catalog.teams);
  const seeded={
    ...withCal,
    universe:{
      ...withCal.universe,
      inbox:createWelcomeInbox(withCal),
      board:createBoardExpectations(withCal),
      awards:{weekly:[],seasons:{}}
    }
  };
  return ensureInitialSocialFeed(seeded);
}
