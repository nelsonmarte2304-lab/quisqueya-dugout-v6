import {seasonYear} from './calendar-seasons.js';

export const TRADABLE_DRAFT_ROUNDS = 9;

export const DRAFT_PICK_VALUES = Object.freeze({
  1: 18,
  2: 14,
  3: 11,
  4: 8,
  5: 6,
  6: 4.5,
  7: 3.5,
  8: 2.5,
  9: 1.5
});

export function makeDraftPickId(year, round, originTeamUid){
  return `pick_${year}_r${round}_${originTeamUid}`;
}

export function parseDraftPickId(pickId){
  if(typeof pickId !== 'string') return null;
  const match = /^pick_(\d{4})_r(\d+)_(team_[a-z0-9_]+)$/i.exec(pickId.trim());
  if(!match) return null;
  const year = Number(match[1]);
  const round = Number(match[2]);
  const originTeamUid = match[3];
  if(!Number.isInteger(year) || year < 2024 || year > 2100) return null;
  if(!Number.isInteger(round) || round < 1 || round > TRADABLE_DRAFT_ROUNDS) return null;
  return { year, round, originTeamUid };
}

export function tradableDraftYears(career){
  const seasonY = seasonYear(career?.universe?.seasonLabel) ?? 2026;
  const drafts = career?.universe?.careerRookieDrafts ?? {};
  const nextUnstarted = [seasonY, seasonY + 1, seasonY + 2].find(y => !drafts[y]?.started && !drafts[y]?.complete)
    ?? (seasonY + 1);
  return [nextUnstarted, nextUnstarted + 1];
}

export function pickOwner(career, year, round, originTeamUid){
  const pickId = makeDraftPickId(year, round, originTeamUid);
  const customOwner = career?.universe?.draftPickOwners?.[pickId];
  return customOwner && career?.teams?.[customOwner] ? customOwner : originTeamUid;
}

export function draftPickOwnerById(career, pickId){
  const parsed = parseDraftPickId(pickId);
  if(!parsed) return null;
  return pickOwner(career, parsed.year, parsed.round, parsed.originTeamUid);
}

export function draftPickValue(career, pickId){
  const parsed = parseDraftPickId(pickId);
  if(!parsed) return 0;
  const base = DRAFT_PICK_VALUES[parsed.round] ?? 1.5;
  const [firstYear] = tradableDraftYears(career);
  const yearFactor = parsed.year > firstYear ? 0.85 : 1;
  return Math.round(base * yearFactor * 10) / 10;
}

export function formatDraftPickLabel(career, pickId, viewerTeamUid = null){
  const parsed = parseDraftPickId(pickId);
  if(!parsed) return String(pickId ?? '');
  const originTeam = career?.teams?.[parsed.originTeamUid];
  const originLabel = originTeam?.short ?? originTeam?.name ?? parsed.originTeamUid;
  const suffix = viewerTeamUid && parsed.originTeamUid === viewerTeamUid
    ? 'Propio'
    : `vía ${originLabel}`;
  return `Pick Ronda ${parsed.round} (${parsed.year}) - ${suffix}`;
}

export function teamOwnedDraftPicks(career, teamUid){
  if(!career?.teams?.[teamUid]) return [];
  const years = tradableDraftYears(career);
  const drafts = career?.universe?.careerRookieDrafts ?? {};
  const teamUids = Object.keys(career.teams);
  const owned = [];
  for(const year of years){
    if(drafts[year]?.started || drafts[year]?.complete) continue;
    for(let round = 1; round <= TRADABLE_DRAFT_ROUNDS; round++){
      for(const originTeamUid of teamUids){
        const owner = pickOwner(career, year, round, originTeamUid);
        if(owner === teamUid){
          const pickId = makeDraftPickId(year, round, originTeamUid);
          owned.push({
            pickId,
            year,
            round,
            originTeamUid,
            ownerTeamUid: owner,
            isOwn: originTeamUid === teamUid,
            value: draftPickValue(career, pickId),
            label: formatDraftPickLabel(career, pickId, teamUid)
          });
        }
      }
    }
  }
  return owned.sort((a, b) => a.year - b.year || a.round - b.round || (a.isOwn === b.isOwn ? a.originTeamUid.localeCompare(b.originTeamUid) : a.isOwn ? -1 : 1));
}

export function transferDraftPicks(career, transfers){
  if(!Array.isArray(transfers) || !transfers.length) return career;
  const nextOwners = { ...(career?.universe?.draftPickOwners ?? {}) };
  for(const item of transfers){
    const parsed = parseDraftPickId(item?.pickId);
    if(!parsed || !career?.teams?.[item.toTeamUid]) continue;
    if(item.toTeamUid === parsed.originTeamUid){
      delete nextOwners[item.pickId];
    }else{
      nextOwners[item.pickId] = item.toTeamUid;
    }
  }
  return {
    ...career,
    universe: {
      ...career.universe,
      draftPickOwners: nextOwners
    }
  };
}

export function validateDraftPickOwners(state, catalog){
  const owners = state?.universe?.draftPickOwners;
  if(owners === undefined) return [];
  if(!owners || typeof owners !== 'object' || Array.isArray(owners)){
    return [{ code: 'DRAFT_PICK_OWNERS', message: 'El registro de propiedad de picks del draft es inválido.' }];
  }
  const validTeams = new Set((catalog?.teams ?? []).map(t => t.teamUid));
  for(const [pickId, ownerUid] of Object.entries(owners)){
    const parsed = parseDraftPickId(pickId);
    if(!parsed || !validTeams.has(parsed.originTeamUid) || !validTeams.has(ownerUid)){
      return [{ code: 'DRAFT_PICK_OWNERS', message: `Propiedad de pick inválida en el registro del draft (${pickId}).` }];
    }
  }
  return [];
}
