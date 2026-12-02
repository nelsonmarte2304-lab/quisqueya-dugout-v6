import {buildBoxScore} from '../scoring/box-score.js';
import {formatDraftPickLabel} from './draft-picks.js';
import {careerFinalSeries} from './final-series.js';
import {LIDOM_X_PROFILES,xProfileById,xProfileForTeam} from './media-ecosystem.js';
import {scheduleDateLabel} from './regular-schedule.js';
import {regularQualification} from './regular-qualification.js';
import {careerRoundRobin} from './round-robin.js';
import {tradePlayerGroups} from './trade-player-groups.js';

function resolveProjectedStarterName(career, teamUid, targetDate){
  const team = career?.teams?.[teamUid];
  if(!team) return 'Por anunciar';
  const plannedUid = team.rosterPlan?.startingPitchers?.[targetDate];
  const rotUid = team.startingRotationUids?.[0];
  const fallbackUid = (team.candidatePlayerUids ?? []).find(u => career.players?.[u]?.listedPosition === 'P' && !career.players[u]?.retired);
  const uid = [plannedUid, rotUid, fallbackUid].find(u => u && career.players?.[u]);
  return uid ? career.players[uid].name : 'Por anunciar';
}

export function buildNextDayStartersPost(career, currentDate = ''){
  const cal = Array.isArray(career?.universe?.rosterCalendar) ? career.universe.rosterCalendar : [];
  const nextRound = cal.find(r => (!currentDate || r.date > currentDate) && Array.isArray(r.games) && r.games.length);
  if(!nextRound) return null;
  const matchups = nextRound.games.slice(0, 3).map(g => {
    const awayShort = resolveTeamShort(career, g.awayTeamUid, g.awayTeamUid);
    const homeShort = resolveTeamShort(career, g.homeTeamUid, g.homeTeamUid);
    const awaySp = resolveProjectedStarterName(career, g.awayTeamUid, nextRound.date);
    const homeSp = resolveProjectedStarterName(career, g.homeTeamUid, nextRound.date);
    return `${awayShort} (${awaySp}) vs. ${homeShort} (${homeSp})`;
  });
  if(!matchups.length) return null;
  const label = scheduleDateLabel(nextRound.date) || nextRound.date;
  return makePost({
    id: `x_luichy_sp_${nextRound.date}`,
    profileId: 'luichy_sanchez',
    date: currentDate || nextRound.date,
    roundLabel: `Abridores · ${label}`,
    text: `Abridores anunciados para mañana (${label}) en #LIDOM: ${matchups.join(' | ')}. #PelotaInvernal`,
    category: 'tendencia',
    teamUids: nextRound.games.flatMap(g => [g.awayTeamUid, g.homeTeamUid])
  });
}

export const MAX_SOCIAL_POSTS = 75;

function resolveTeamName(career, uid, fallback = 'la franquicia'){
  const t = uid ? career?.teams?.[uid] : null;
  const name = t?.name || t?.short;
  if(name && !/^(unnamed|undefined)$/i.test(String(name).trim())) return String(name);
  return fallback;
}

function resolveTeamShort(career, uid, fallback = 'LIDOM'){
  const t = uid ? career?.teams?.[uid] : null;
  const short = t?.short || t?.name;
  if(short && !/^(unnamed|undefined)$/i.test(String(short).trim())) return String(short);
  return fallback;
}

function sanitizeSocialText(text){
  return String(text ?? '')
    .replace(/\bUnnamed\b/gi, 'la franquicia')
    .replace(/\bundefined\b/gi, 'LIDOM');
}

function isUserTeamEliminated(career){
  const ownUid = career?.manager?.currentTeamUid;
  if(!ownUid) return false;
  if(career?.universe?.board?.fired || career?.manager?.unemployed) return true;
  const fin = (() => { try { return careerFinalSeries(career); } catch { return null; } })();
  if(fin?.champion) return true;
  if(fin?.finalists?.length && !fin.finalists.includes(ownUid)) return true;
  const rr = (() => { try { return careerRoundRobin(career); } catch { return null; } })();
  if(rr?.teams?.length && !rr.teams.includes(ownUid)) return true;
  const reg = (() => { try { return regularQualification(career); } catch { return null; } })();
  if(reg?.status === 'qualified' && !reg.qualified?.includes(ownUid)) return true;
  return false;
}

function extractGameStars(career, match){
  const out = { winBat: null, winPit: null, loseBat: null };
  if(!match) return out;
  const winSide = match.winner === 'home' ? 'home' : 'away';
  const loseSide = winSide === 'home' ? 'away' : 'home';
  try{
    const box = buildBoxScore(match);
    const pickBat = side => {
      const rows = Object.entries(box.batting?.[side] ?? {})
        .map(([uid, s]) => ({
          uid,
          name: career?.players?.[uid]?.name || s?.name,
          hr: s?.HR ?? 0,
          rbi: s?.RBI ?? 0,
          h: s?.H ?? 0,
          ab: s?.AB ?? 0
        }))
        .filter(r => r.name && !/undefined|unnamed/i.test(r.name))
        .sort((a, b) => (b.hr * 4 + b.rbi * 2 + b.h) - (a.hr * 4 + a.rbi * 2 + a.h));
      return rows[0] ?? null;
    };
    const pickPit = side => {
      const rows = Object.entries(box.pitching?.[side] ?? {})
        .map(([uid, s]) => ({
          uid,
          name: career?.players?.[uid]?.name || s?.name,
          so: s?.SO ?? 0,
          outs: s?.outs ?? 0,
          er: s?.ER ?? 0
        }))
        .filter(r => r.name && !/undefined|unnamed/i.test(r.name))
        .sort((a, b) => (b.outs + b.so * 2 - b.er * 3) - (a.outs + a.so * 2 - a.er * 3));
      return rows[0] ?? null;
    };
    out.winBat = pickBat(winSide);
    out.winPit = pickPit(winSide);
    out.loseBat = pickBat(loseSide);
  }catch{}
  if(!out.winBat){
    const uid = match.teams?.[winSide]?.initialLineup?.[0]?.playerUid;
    const name = (uid && career?.players?.[uid]?.name) || match.teams?.[winSide]?.initialLineup?.[0]?.name;
    if(name) out.winBat = { uid, name, hr: 0, rbi: 1, h: 2, ab: 4 };
  }
  if(!out.winPit){
    const uid = match.teams?.[winSide]?.pitcherUid;
    const name = (uid && career?.players?.[uid]?.name) || match.teams?.[winSide]?.pitcherName;
    if(name) out.winPit = { uid, name, so: 5, outs: 15, er: 1 };
  }
  if(!out.loseBat){
    const uid = match.teams?.[loseSide]?.initialLineup?.[0]?.playerUid;
    const name = (uid && career?.players?.[uid]?.name) || match.teams?.[loseSide]?.initialLineup?.[0]?.name;
    if(name) out.loseBat = { uid, name, hr: 0, rbi: 1, h: 1, ab: 4 };
  }
  return out;
}

function hashSeed(text){
  let h = 2166136261;
  const str = String(text ?? '');
  for(let i = 0; i < str.length; i++){
    h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  }
  return (h >>> 0) || 1;
}

export function readSocialFeed(career){
  const raw = career?.universe?.socialFeed;
  const posts = Array.isArray(raw?.posts) ? raw.posts : [];
  const likedIds = Array.isArray(raw?.likedIds) ? raw.likedIds : [];
  return { posts, likedIds };
}

function makePost({ id, profileId, date, roundLabel, text, category = 'tendencia', teamUids = [], metricsSeed = '' }){
  const profile = xProfileById(profileId);
  const h = hashSeed(metricsSeed || id);
  const isOfficial = profile.badge === 'gold';
  const replies = 8 + (h % (isOfficial ? 95 : 48));
  const reposts = 12 + ((h >>> 4) % (isOfficial ? 240 : 110));
  const likes = 45 + ((h >>> 8) % (isOfficial ? 980 : 420));
  return {
    id,
    profileId: profile.id,
    date: date || '',
    roundLabel: roundLabel || 'LIDOM',
    text: sanitizeSocialText(text),
    category,
    teamUids: [...new Set(teamUids.filter(Boolean))],
    replies,
    reposts,
    likes
  };
}

export function ensureInitialSocialFeed(career, date = ''){
  if(!career?.universe) return career;
  const current = readSocialFeed(career);
  if(current.posts.length) return career;
  const ownUid = career.manager?.currentTeamUid;
  const ownTeam = career.teams?.[ownUid];
  const ownClubProfile = xProfileForTeam(ownUid);
  const openDate = date || career.universe.rosterCalendar?.[0]?.date || '2026-10-15';
  const season = career.universe.seasonLabel ?? '2026–27';
  const manager = career.manager?.name ?? 'el nuevo dirigente';

  const ownClub = career.teams?.[ownUid];
  const starA = career.players?.[ownClub?.candidatePlayerUids?.[0]]?.name ?? 'su núcleo titular';
  const starB = career.players?.[ownClub?.candidatePlayerUids?.[1]]?.name ?? 'su rotación abridora';

  const seedPosts = [
    makePost({
      id: `x_init_lidom_${season}`,
      profileId: 'lidom_rd',
      date: openDate,
      roundLabel: `Apertura ${season}`,
      text: `¡Arranca oficialmente la temporada ${season} de la #LIDOM! Seis franquicias, un solo trofeo de campeón. #PelotaInvernal`,
      category: 'tendencia',
      teamUids: Object.keys(career.teams ?? {})
    }),
    makePost({
      id: `x_init_enrique_${season}`,
      profileId: 'enrique_rojas',
      date: openDate,
      roundLabel: 'Pretemporada',
      text: `Mucho ojo con la llegada de ${manager} a la cueva de ${ownTeam?.name ?? 'su club'} y el liderazgo de ${starA}. La exigencia en esta pelota corta no da tregua desde el día uno. #LIDOM`,
      category: 'club',
      teamUids: ownUid ? [ownUid] : []
    }),
    makePost({
      id: `x_init_wbd_${season}`,
      profileId: 'winter_ball_data',
      date: openDate,
      roundLabel: 'Análisis',
      text: `Modelo de proyección ${season}: piezas como ${starA} y ${starB} marcarán el ritmo ofensivo rumbo al Round Robin. #WinterBallData`,
      category: 'tendencia',
      teamUids: ownUid ? [ownUid] : []
    }),
    makePost({
      id: `x_init_tenchy_${season}`,
      profileId: 'tenchy_rod',
      date: openDate,
      roundLabel: 'Ambiente',
      text: `Los seis estadios ya huelen a pelota invernal. ¿Cómo ven a ${starB} para este arranque de la #SerieRegular? Los leo.`,
      category: 'tendencia',
      teamUids: ownUid ? [ownUid] : []
    }),
    makePost({
      id: `x_init_club_${season}`,
      profileId: ownClubProfile?.id ?? 'pelota_invernal',
      date: openDate,
      roundLabel: 'Vestuario',
      text: `Todo listo en el clubhouse de ${ownTeam?.name ?? 'nuestro equipo'} bajo las órdenes de ${manager} junto a ${starA}. ¡Vamos por la corona! #PelotaInvernal`,
      category: 'club',
      teamUids: ownUid ? [ownUid] : []
    }),
    makePost({
      id: `x_init_vian_${season}`,
      profileId: 'vian_araujo',
      date: openDate,
      roundLabel: 'Debate',
      text: `Con los nuevos refuerzos importados disponibles y el tope salarial diferenciado por franquicia, veremos estrategias muy distintas en la gerencia este año. #LIDOM`,
      category: 'mercado'
    })
  ];

  return {
    ...career,
    universe: {
      ...career.universe,
      socialFeed: { posts: seedPosts, likedIds: current.likedIds }
    }
  };
}

function appendPosts(career, incoming){
  if(!career?.universe || !incoming.length) return career;
  const current = readSocialFeed(career);
  const seen = new Set(current.posts.map(p => p.id));
  const fresh = incoming.filter(p => p && !seen.has(p.id));
  if(!fresh.length) return career;
  const posts = [...fresh, ...current.posts].slice(0, MAX_SOCIAL_POSTS);
  return {
    ...career,
    universe: {
      ...career.universe,
      socialFeed: { ...current, posts }
    }
  };
}

export function generateSocialPostsForEvent(career, payload = {}){
  if(!career?.universe || !career?.teams) return career;
  const {
    type = 'jornada',
    date = '',
    games = [],
    trade = null,
    signing = null,
    managerChange = null,
    rosterDelivery = null,
    conference = null,
    postGamePress = null,
    award = null,
    champion = null,
    offseason = null,
    rookieDraft = null,
    injury = null
  } = payload;
  const ownUid = career.manager?.currentTeamUid;
  const roundLabel = date ? scheduleDateLabel(date) : (career.universe.seasonLabel ?? 'LIDOM');
  const posts = [];

  const validGames = type === 'jornada'
    ? games.filter(g => g?.match?.teams?.home && g?.match?.teams?.away && g?.match?.score && g?.match?.winner)
    : [];
  if(type === 'jornada' && validGames.length){
    const seed = hashSeed(`jornada:${date}:${validGames.length}`);
    const g0 = validGames[0];
    const ownGame = validGames.find(g => g.match.teams.home.teamUid === ownUid || g.match.teams.away.teamUid === ownUid) ?? null;
    const focusGame = ownGame ?? g0;
    const eliminated = isUserTeamEliminated(career);

    for(const g of validGames.slice(0, 3)){
      const m = g.match;
      const winSide = m.winner;
      const loseSide = winSide === 'home' ? 'away' : 'home';
      const winUid = m.teams[winSide].teamUid;
      const loseUid = m.teams[loseSide].teamUid;
      const winName = resolveTeamName(career, winUid, m.teams[winSide].name);
      const loseName = resolveTeamName(career, loseUid, m.teams[loseSide].name);
      const wScore = m.score[winSide];
      const lScore = m.score[loseSide];
      const stars = extractGameStars(career, m);
      const starPhrase = stars.winBat
        ? ` Con ${stars.winBat.name} encendido al bate (${stars.winBat.h} H${stars.winBat.hr ? `, ${stars.winBat.hr} HR` : ''}${stars.winBat.rbi ? `, ${stars.winBat.rbi} CI` : ''}).`
        : stars.winPit
          ? ` Gran labor monticular de ${stars.winPit.name} (${stars.winPit.so} K).`
          : '';
      const clubAcc = xProfileForTeam(winUid);
      if(clubAcc){
        posts.push(makePost({
          id: `x_g_${date}_${winUid}`,
          profileId: clubAcc.id,
          date,
          roundLabel,
          text: `¡VICTORIA! ${winName} se impone ${wScore}–${lScore} ante ${loseName}.${starPhrase} #LIDOM`,
          category: 'jornada',
          teamUids: [winUid, loseUid]
        }));
      }
    }

    if(focusGame?.match){
      const m = focusGame.match;
      const winSide = m.winner;
      const loseSide = winSide === 'home' ? 'away' : 'home';
      const winUid = m.teams[winSide].teamUid;
      const loseUid = m.teams[loseSide].teamUid;
      const winName = resolveTeamName(career, winUid, m.teams[winSide].name);
      const loseName = resolveTeamName(career, loseUid, m.teams[loseSide].name);
      const wScore = m.score[winSide];
      const lScore = m.score[loseSide];
      const blowout = wScore - lScore >= 5;
      const stars = extractGameStars(career, m);
      const analysts = ['enrique_rojas', 'tenchy_rod', 'antonio_puesan', 'vian_araujo', 'junior_matrille', 'orlando_mendez'];
      const p1 = analysts[seed % analysts.length];
      const p2 = analysts[(seed + 2) % analysts.length];

      const pitNote = stars.winPit ? ` ${stars.winPit.name} dominó desde la loma (${stars.winPit.so} ponches).` : '';
      posts.push(makePost({
        id: `x_an1_${date}_${focusGame.gameId ?? seed}`,
        profileId: p1,
        date,
        roundLabel,
        text: blowout
          ? `Paliza categórica: ${winName} aplastó ${wScore}–${lScore} a ${loseName}.${pitNote} #PelotaInvernal`
          : `Cerrado duelo el ${roundLabel}: ${winName} superó ${wScore}–${lScore} a ${loseName}.${pitNote}`,
        category: 'jornada',
        teamUids: [winUid, loseUid]
      }));

      if(ownGame && !eliminated){
        const ownStar = stars.winBat?.name || stars.loseBat?.name || stars.winPit?.name || 'el núcleo titular';
        posts.push(makePost({
          id: `x_an2_${date}_${focusGame.gameId ?? seed}`,
          profileId: p2,
          date,
          roundLabel,
          text: `Pulso de ${resolveTeamName(career, ownUid)}: ${ownStar} estuvo en el foco de la jornada y el manejo del bullpen sigue bajo análisis. #LIDOM`,
          category: 'club',
          teamUids: [ownUid]
        }));
      }else if(eliminated){
        const ownClub = career.teams?.[ownUid];
        const sampleUid = ownClub?.candidatePlayerUids?.[seed % Math.max(1, ownClub?.candidatePlayerUids?.length ?? 1)];
        const sampleName = career.players?.[sampleUid]?.name || 'sus jóvenes reservas';
        posts.push(makePost({
          id: `x_off_${date}_${seed}`,
          profileId: p2,
          date,
          roundLabel: 'Evaluación Offseason',
          text: `Mientras sigue la acción de postemporada, en las oficinas de ${resolveTeamName(career, ownUid)} ya evalúan el futuro de ${sampleName}, posibles cambios y el próximo Draft. #LIDOM`,
          category: 'mercado',
          teamUids: [ownUid]
        }));
      }
    }

    const scoreboard = validGames
      .map(g => `${resolveTeamShort(career, g.match.teams.away.teamUid, g.match.teams.away.short)} ${g.match.score.away}-${g.match.score.home} ${resolveTeamShort(career, g.match.teams.home.teamUid, g.match.teams.home.short)}`)
      .join(' | ');
    const leadStars = extractGameStars(career, focusGame.match);
    const heroName = leadStars.winBat?.name || leadStars.winPit?.name || 'las figuras del terreno';
    posts.push(makePost({
      id: `x_wbd_${date}_${seed}`,
      profileId: 'winter_ball_data',
      date,
      roundLabel,
      text: `Resumen numérico (${roundLabel}): ${scoreboard}. Figura: ${heroName}. #WinterBallData`,
      category: 'tendencia',
      teamUids: validGames.flatMap(g => [g.match.teams.away.teamUid, g.match.teams.home.teamUid])
    }));
    posts.push(makePost({
      id: `x_listin_${date}_${seed}`,
      profileId: 'listin_deportes',
      date,
      roundLabel,
      text: `${heroName} encabezó los titulares en la jornada del ${roundLabel} en #LIDOM. Revisa la crónica y los números completos en nuestra edición.`,
      category: 'jornada',
      teamUids: validGames.flatMap(g => [g.match.teams.away.teamUid, g.match.teams.home.teamUid])
    }));
    const pitName = leadStars.winPit?.name || leadStars.loseBat?.name || heroName;
    posts.push(makePost({
      id: `x_pi_${date}_${seed}`,
      profileId: 'pelota_invernal',
      date,
      roundLabel,
      text: `¿Qué les pareció la actuación de ${pitName} esta noche en la pelota dominicana? El ambiente en los estadios estuvo eléctrico. #PelotaInvernal`,
      category: 'tendencia'
    }));

    const luichyPost = buildNextDayStartersPost(career, date);
    if(luichyPost) posts.push(luichyPost);

    // Datos a la carta (@ELFANATICORD) y sabermetría (@OrlandoMendezM)
    posts.push(makePost({
      id: `x_fanatico_${date}_${seed}`,
      profileId: 'el_fanatico_rd',
      date,
      roundLabel: 'Datos a la Carta',
      text: `Dato que nos piden los fanáticos: ${heroName} lidera el ritmo ofensivo de la jornada del ${roundLabel} y responde en momentos de presión con corredores en posición anotadora. #LIDOM`,
      category: 'tendencia',
      teamUids: validGames.flatMap(g => [g.match.teams.away.teamUid, g.match.teams.home.teamUid])
    }));

    // Reacciones en caliente de la rivalidad Licey / Escogido (@CesarAFrias y @kory_kosky)
    const liceyGame = validGames.find(g => g.match.teams.home.teamUid === 'team_licey' || g.match.teams.away.teamUid === 'team_licey');
    if(liceyGame){
      const m = liceyGame.match;
      const winUid = m.teams[m.winner].teamUid;
      const liceyWon = winUid === 'team_licey';
      const vsEscogido = m.teams.home.teamUid === 'team_escogido' || m.teams.away.teamUid === 'team_escogido';
      posts.push(makePost({
        id: `x_cesar_${date}_${seed}`,
        profileId: 'cesar_frias',
        date,
        roundLabel: 'En Caliente',
        text: liceyWon
          ? `¡Así ruge El Glorioso!${vsEscogido ? ' Y ante el Escogido sabe el doble.' : ''} Victoria azul ${m.score[m.winner]}–${m.score[m.winner === 'home' ? 'away' : 'home']} que pone a gozar al Quisqueya. #TigresDelLicey`
          : `Noche dura para el Licey (${m.score.away}–${m.score.home}). Hay que ajustar rápido el bullpen antes de la próxima jornada. #LIDOM`,
        category: 'club',
        teamUids: ['team_licey']
      }));
    }
    const escogidoGame = validGames.find(g => g.match.teams.home.teamUid === 'team_escogido' || g.match.teams.away.teamUid === 'team_escogido');
    if(escogidoGame){
      const m = escogidoGame.match;
      const winUid = m.teams[m.winner].teamUid;
      const escWon = winUid === 'team_escogido';
      posts.push(makePost({
        id: `x_kory_${date}_${seed}`,
        profileId: 'kory_kosky',
        date,
        roundLabel: 'La Fuerza Roja',
        text: escWon
          ? `¡ROJOS HASTA LOS HUESOS! Ganó el Escogido ${m.score[m.winner]}–${m.score[m.winner === 'home' ? 'away' : 'home']} y que sigan haciendo fila en el sótano los que dudaron. #LeonesDelEscogido`
          : `Doloroso revés del Escogido (${m.score.away}–${m.score.home}), pero esto es pelota invernal y mañana volvemos a rugir en el Quisqueya. #LIDOM`,
        category: 'club',
        teamUids: ['team_escogido']
      }));
    }
  }

  if(type === 'trade' && trade){
    const groups = tradePlayerGroups(trade);
    const teamA = career.teams[trade.teamUid];
    const teamB = career.teams[trade.rivalUid];
    const inAssetsA = [
      ...(groups?.requestedUids ?? []).map(u => career.players[u]?.name ?? u),
      ...(trade.requestedPickIds ?? []).map(k => formatDraftPickLabel(career, k, trade.teamUid))
    ];
    const inAssetsB = [
      ...(groups?.offeredUids ?? []).map(u => career.players[u]?.name ?? u),
      ...(trade.offeredPickIds ?? []).map(k => formatDraftPickLabel(career, k, trade.rivalUid))
    ];
    const inA = inAssetsA.join(' y ') || 'activos del draft';
    const inB = inAssetsB.join(' y ') || 'activos del draft';
    const key = `tr_${trade.teamUid}_${trade.rivalUid}_${(career.universe.tradeHistory ?? []).length}`;
    const clubA = xProfileForTeam(trade.teamUid);
    const clubB = xProfileForTeam(trade.rivalUid);

    posts.push(makePost({
      id: `x_${key}_vicbaez`,
      profileId: 'vic_baez',
      date,
      roundLabel: 'Mercado · Insider',
      text: `CONFIRMADO en oficinas de #LIDOM: ${teamA?.short} recibe a ${inA} desde ${teamB?.short} por ${inB}. Negociación trabajada al detalle en la gerencia.`,
      category: 'mercado',
      teamUids: [trade.teamUid, trade.rivalUid]
    }));

    posts.push(makePost({
      id: `x_${key}_enrique`,
      profileId: 'enrique_rojas',
      date,
      roundLabel: 'Última Hora · Cambio',
      text: `ÚLTIMA HORA: ${teamA?.name} y ${teamB?.name} completan cambio oficial en #LIDOM. ${inA} pasa a ${teamA?.short} y ${inB} va hacia ${teamB?.short}.`,
      category: 'mercado',
      teamUids: [trade.teamUid, trade.rivalUid]
    }));
    posts.push(makePost({
      id: `x_${key}_lidom`,
      profileId: 'lidom_rd',
      date,
      roundLabel: 'Transacción Oficial',
      text: `OFICIAL: Aprobado el intercambio entre ${teamA?.name} (${inB}) y ${teamB?.name} (${inA}). Ambos peloteros quedan habilitados de inmediato. #LIDOM`,
      category: 'mercado',
      teamUids: [trade.teamUid, trade.rivalUid]
    }));
    posts.push(makePost({
      id: `x_${key}_tenchy`,
      profileId: 'tenchy_rod',
      date,
      roundLabel: 'Mercado',
      text: `Movimiento interesante de despachos: ${teamA?.short} refuerza una zona clave con ${inA}, mientras ${teamB?.short} apuesta por ${inB}. ¿Quién ganó el cambio?`,
      category: 'mercado',
      teamUids: [trade.teamUid, trade.rivalUid]
    }));
    posts.push(makePost({
      id: `x_${key}_wbd`,
      profileId: 'winter_ball_data',
      date,
      roundLabel: 'Impacto OVR',
      text: `Balance de valor del traspaso ${teamA?.short} ↔ ${teamB?.short}: intercambio equilibrado según profundidad posicional y nómina disponible. #WinterBallData`,
      category: 'mercado',
      teamUids: [trade.teamUid, trade.rivalUid]
    }));
    if(clubA){
      posts.push(makePost({
        id: `x_${key}_clubA`,
        profileId: clubA.id,
        date,
        roundLabel: 'Bienvenido',
        text: `¡Damos la bienvenida a ${inA} a nuestra organización! Listos para seguir compitiendo al máximo nivel. Gracias a ${inB} por su entrega.`,
        category: 'club',
        teamUids: [trade.teamUid]
      }));
    }
    if(clubB){
      posts.push(makePost({
        id: `x_${key}_clubB`,
        profileId: clubB.id,
        date,
        roundLabel: 'Bienvenido',
        text: `¡Bienvenido ${inB}! Sumamos talento probado a nuestro roster tras el acuerdo con ${teamA?.short}. #PelotaInvernal`,
        category: 'club',
        teamUids: [trade.rivalUid]
      }));
    }
    posts.push(makePost({
      id: `x_${key}_vian`,
      profileId: 'vian_araujo',
      date,
      roundLabel: 'Opinión',
      text: `Cuando los teléfonos suenan así en #LIDOM es porque nadie quiere quedarse atrás rumbo a diciembre. Atención a nuevos movimientos esta semana.`,
      category: 'tendencia',
      teamUids: [trade.teamUid, trade.rivalUid]
    }));
  }

  if(type === 'signing' && signing){
    const team = career.teams[signing.teamUid];
    const player = career.players[signing.playerUid];
    const clubAcc = xProfileForTeam(signing.teamUid);
    const key = `sig_${signing.teamUid}_${signing.playerUid}`;
    const origin = signing.country ? ` (${signing.country})` : '';
    const roleLabel = signing.roleLabel ? ` · Rol: ${signing.roleLabel}` : '';

    posts.push(makePost({
      id: `x_${key}_antonio`,
      profileId: 'antonio_puesan',
      date,
      roundLabel: 'Firma Importado',
      text: `OFICIAL: ${team?.name} firma al refuerzo importado ${player?.name ?? signing.playerName}${origin}${roleLabel}. Llega para aportar de inmediato en #LIDOM.`,
      category: 'mercado',
      teamUids: [signing.teamUid]
    }));
    posts.push(makePost({
      id: `x_${key}_orlando`,
      profileId: 'orlando_mendez',
      date,
      roundLabel: 'Mercado Internacional',
      text: `Buen movimiento de la gerencia de ${team?.short} cerrando a ${player?.name ?? signing.playerName}. Había varios clubes detrás de su firma.`,
      category: 'mercado',
      teamUids: [signing.teamUid]
    }));
    if(clubAcc){
      posts.push(makePost({
        id: `x_${key}_club`,
        profileId: clubAcc.id,
        date,
        roundLabel: 'Nuevo Refuerzo',
        text: `¡Bienvenido ${player?.name ?? signing.playerName}! El ${player?.listedPosition ?? 'refuerzo'} se une a ${team?.name} para esta campaña. #PelotaInvernal`,
        category: 'club',
        teamUids: [signing.teamUid]
      }));
    }
    posts.push(makePost({
      id: `x_${key}_wbd`,
      profileId: 'winter_ball_data',
      date,
      roundLabel: 'Scouting',
      text: `Perfil de ${player?.name ?? signing.playerName}: experiencia en ${signing.background ?? 'ligas profesionales'} y encaje directo para ${team?.short}. #WinterBallData`,
      category: 'tendencia',
      teamUids: [signing.teamUid]
    }));
    posts.push(makePost({
      id: `x_${key}_listin`,
      profileId: 'listin_deportes',
      date,
      roundLabel: 'Contratación',
      text: `${team?.name} utiliza su músculo financiero y anuncia la incorporación de ${player?.name ?? signing.playerName} al roster de la temporada.`,
      category: 'mercado',
      teamUids: [signing.teamUid]
    }));
    posts.push(makePost({
      id: `x_${key}_mike`,
      profileId: 'mike_deportes',
      date,
      roundLabel: 'Permisos y Refuerzos',
      text: `Reporte internacional: ${team?.name} obtuvo luz verde para integrar a ${player?.name ?? signing.playerName}${origin}. Refuerzo listo para entrar en acción en #LIDOM.`,
      category: 'mercado',
      teamUids: [signing.teamUid]
    }));
    posts.push(makePost({
      id: `x_${key}_junior`,
      profileId: 'junior_matrille',
      date,
      roundLabel: 'Pulso',
      text: `Con la llegada de ${player?.name ?? signing.playerName}, la competencia por tiempo de juego en ${team?.short} sube de temperatura. #LIDOM`,
      category: 'club',
      teamUids: [signing.teamUid]
    }));
  }

  if(type === 'roster' && rosterDelivery){
    const team = career.teams[ownUid];
    const clubAcc = xProfileForTeam(ownUid);
    const key = `ros_${date}_${ownUid}`;
    posts.push(makePost({
      id: `x_${key}_lidom`,
      profileId: 'lidom_rd',
      date,
      roundLabel: 'Roster Semanal',
      text: `${team?.name} depositó oficialmente su Roster Semanal en las oficinas de #LIDOM para la semana del ${roundLabel}.`,
      category: 'club',
      teamUids: [ownUid]
    }));
    if(clubAcc){
      posts.push(makePost({
        id: `x_${key}_club`,
        profileId: clubAcc.id,
        date,
        roundLabel: 'Inscripción',
        text: `Roster semanal confirmado para los compromisos de esta semana. ¡Seguimos enfocados! #PelotaInvernal`,
        category: 'club',
        teamUids: [ownUid]
      }));
    }
    posts.push(makePost({
      id: `x_${key}_junior`,
      profileId: 'junior_matrille',
      date,
      roundLabel: 'Análisis',
      text: `Revisando la entrega semanal de ${team?.short}: decisiones interesantes en la distribución entre nativos, importados y brazos del bullpen.`,
      category: 'club',
      teamUids: [ownUid]
    }));
    posts.push(makePost({
      id: `x_${key}_pi`,
      profileId: 'pelota_invernal',
      date,
      roundLabel: 'Lunes de Roster',
      text: `Lunes de inscripción en #LIDOM: los seis conjuntos ajustan sus listas de 50 hombres antes de volver al diamante.`,
      category: 'tendencia',
      teamUids: [ownUid]
    }));
    posts.push(makePost({
      id: `x_${key}_vian`,
      profileId: 'vian_araujo',
      date,
      roundLabel: 'Opinión',
      text: `Cada lunes en esta liga es clave: dejar fuera a un relevista o activar a un bateador puede definir dos juegos cerrados.`,
      category: 'tendencia',
      teamUids: [ownUid]
    }));
    posts.push(makePost({
      id: `x_${key}_wbd`,
      profileId: 'winter_ball_data',
      date,
      roundLabel: 'Rosters',
      text: `Actualizados los registros semanales de ${team?.short}. La rotación proyectada mantiene estabilidad en el tope. #WinterBallData`,
      category: 'club',
      teamUids: [ownUid]
    }));
    posts.push(makePost({
      id: `x_${key}_waish`,
      profileId: 'william_aish',
      date,
      roundLabel: 'Terreno',
      text: `De última hora desde el estadio: ${team?.short} entregó su listado semanal de 50 peloteros con ajustes en el bullpen y la reserva. #LIDOM`,
      category: 'club',
      teamUids: [ownUid]
    }));
  }

  if(type === 'managerChange' && managerChange){
    const { fromTeamUid, toTeamUid, managerName } = managerChange;
    const fromTeam = career.teams[fromTeamUid];
    const toTeam = career.teams[toTeamUid];
    const key = `mgr_${fromTeamUid}_${toTeamUid}_${date}`;
    posts.push(makePost({
      id: `x_${key}_enrique`,
      profileId: 'enrique_rojas',
      date,
      roundLabel: 'Cambio de Dirigente',
      text: `BOMBAZO EN #LIDOM: Tras salir de ${fromTeam?.name ?? 'su anterior club'}, ${managerName} asume de inmediato las riendas de ${toTeam?.name}.`,
      category: 'tendencia',
      teamUids: [fromTeamUid, toTeamUid]
    }));
    posts.push(makePost({
      id: `x_${key}_listin`,
      profileId: 'listin_deportes',
      date,
      roundLabel: 'Oficial',
      text: `Nueva etapa en ${toTeam?.name}: la directiva presenta a ${managerName} como nuevo dirigente en busca de enderezar el rumbo.`,
      category: 'club',
      teamUids: [toTeamUid]
    }));
    posts.push(makePost({
      id: `x_${key}_tenchy`,
      profileId: 'tenchy_rod',
      date,
      roundLabel: 'Dugout',
      text: `La paciencia en la pelota invernal es corta. ¿Logrará ${managerName} cambiar la dinámica de ${toTeam?.short} desde hoy?`,
      category: 'tendencia',
      teamUids: [fromTeamUid, toTeamUid]
    }));
    posts.push(makePost({
      id: `x_${key}_vian`,
      profileId: 'vian_araujo',
      date,
      roundLabel: 'Debate',
      text: `Movida valiente de ${toTeam?.short} trayendo a ${managerName}. El vestuario necesita un mensaje claro desde el primer inning.`,
      category: 'club',
      teamUids: [toTeamUid]
    }));
    posts.push(makePost({
      id: `x_${key}_orlando`,
      profileId: 'orlando_mendez',
      date,
      roundLabel: 'Reacción',
      text: `Se calientan las redes tras el cambio de mánager. Todos los ojos puestos en el próximo partido de ${toTeam?.name}. #PelotaInvernal`,
      category: 'tendencia',
      teamUids: [toTeamUid]
    }));
    posts.push(makePost({
      id: `x_${key}_lidom`,
      profileId: 'lidom_rd',
      date,
      roundLabel: 'Registro',
      text: `Registrado oficialmente el nombramiento de ${managerName} al frente de ${toTeam?.name} en la presente campaña. #LIDOM`,
      category: 'tendencia',
      teamUids: [toTeamUid]
    }));
  }

  if(type === 'award' && award){
    const key = `awd_${date}_${award.kind ?? 'lidom'}`;
    const teamUids = [...new Set((award.teamUids ?? []).filter(Boolean))];
    posts.push(makePost({
      id: `x_${key}_lidom`,
      profileId: 'lidom_rd',
      date,
      roundLabel: award.kind === 'season' ? 'Premios Oficiales' : award.kind === 'monthly' ? 'Premios del Mes' : 'Premios de la Semana',
      text: `OFICIAL: ${award.headline}. ${award.summary ?? ''} #LIDOM`,
      category: 'tendencia',
      teamUids
    }));
    posts.push(makePost({
      id: `x_${key}_listin`,
      profileId: 'listin_deportes',
      date,
      roundLabel: 'Reconocimiento',
      text: `${award.headline} — Destacada actuación que marca el pulso del campeonato invernal. ${award.summary ?? ''}`,
      category: 'tendencia',
      teamUids
    }));
    posts.push(makePost({
      id: `x_${key}_orlando_awd`,
      profileId: 'orlando_mendez',
      date,
      roundLabel: 'Métricas Avanzadas',
      text: `Los números respaldan el premio: ${award.headline}. Producción sostenida en salidas y turnos de alto apalancamiento. #SabermetríaLIDOM`,
      category: 'tendencia',
      teamUids
    }));
    posts.push(makePost({
      id: `x_${key}_imjuanca_awd`,
      profileId: 'imjuanca',
      date,
      roundLabel: 'Destacados',
      text: `¡Qué nivel en la liga! ${award.headline}. Nivel élite esta semana en #LIDOM.`,
      category: 'tendencia',
      teamUids
    }));
  }

  if(type === 'conference' && conference){
    const team = career.teams[ownUid];
    const key = `conf_${conference.id}`;
    posts.push(makePost({
      id: `x_${key}_antonio`,
      profileId: 'antonio_puesan',
      date,
      roundLabel: 'Rueda de Prensa',
      text: `Declaraciones de ${career.manager?.name} (${resolveTeamShort(career, ownUid)}): «${conference.quote}». Fuerte mensaje en sala de prensa. #LIDOM`,
      category: 'club',
      teamUids: [ownUid]
    }));
    posts.push(makePost({
      id: `x_${key}_sussy`,
      profileId: 'sussy_jimenez',
      date,
      roundLabel: 'Dugout',
      text: `Desde el dugout de ${resolveTeamShort(career, ownUid)}: ambiente intenso tras las palabras de ${career.manager?.name} («${conference.quote}»). #PelotaInvernal`,
      category: 'club',
      teamUids: [ownUid]
    }));
    posts.push(makePost({
      id: `x_${key}_pi`,
      profileId: 'pelota_invernal',
      date,
      roundLabel: 'Titular',
      text: `${conference.headline}. La rueda de prensa de ${resolveTeamName(career, ownUid, team?.name)} dio mucho de qué hablar hoy.`,
      category: 'club',
      teamUids: [ownUid]
    }));
  }

  if(type === 'postGamePress' && postGamePress){
    const targetTeamUid = postGamePress.ownUid || ownUid;
    const targetShort = resolveTeamShort(career, targetTeamUid);
    const key = `pgp_${postGamePress.id}`;
    const reporterId = postGamePress.reporterProfileId || 'luichy_sanchez';
    const secondaryPool = ['sussy_jimenez', 'william_aish', 'luichy_sanchez'].filter(id => id !== reporterId);
    const secondaryId = secondaryPool[0] || 'sussy_jimenez';
    const teamList = [targetTeamUid, postGamePress.opponentUid].filter(Boolean);

    posts.push(makePost({
      id: `x_${key}_primary`,
      profileId: reporterId,
      date,
      roundLabel: `Post-Partido · ${postGamePress.triggerLabel || 'LIDOM'}`,
      text: `EN SALA DE PRENSA (${targetShort}): ${career.manager?.name ?? 'El dirigente'} ${postGamePress.socialSummary || 'respondió sin filtros.'} «${postGamePress.quote}» #LIDOM`,
      category: 'club',
      teamUids: teamList
    }));

    const fanPulseNote = (postGamePress.fansDelta ?? 0) >= 4
      ? 'La fanaticada encendida en las redes tras estas declaraciones.'
      : (postGamePress.boardDelta ?? 0) < 0
        ? 'Ojo con cómo caiga este mensaje en los despachos de la directiva.'
        : 'El vestuario toma nota del tono del dirigente.';

    posts.push(makePost({
      id: `x_${key}_reaction`,
      profileId: secondaryId,
      date,
      roundLabel: postGamePress.personality || 'Reacción',
      text: `${postGamePress.headline}. ${fanPulseNote} #PelotaInvernal`,
      category: 'tendencia',
      teamUids: teamList
    }));
  }

  if(type === 'champion' && champion){
    const champName = resolveTeamName(career, champion.teamUid);
    const runnerName = resolveTeamName(career, champion.runnerUpUid, 'su rival');
    const mvpName = champion.mvp?.name || 'su figura más valiosa';
    const clubAcc = xProfileForTeam(champion.teamUid);
    const key = `champ_${champion.teamUid}_${date}`;
    posts.push(makePost({
      id: `x_${key}_lidom`,
      profileId: 'lidom_rd',
      date,
      roundLabel: 'Campeón Nacional',
      text: `¡CAMPEONES! ${champName} derrota a ${runnerName} y levanta la corona nacional de la #LIDOM con ${mvpName} como MVP. ¡Felicidades al campeón!`,
      category: 'tendencia',
      teamUids: [champion.teamUid, champion.runnerUpUid].filter(Boolean)
    }));
    if(clubAcc){
      posts.push(makePost({
        id: `x_${key}_club`,
        profileId: clubAcc.id,
        date,
        roundLabel: '¡Campeones!',
        text: `¡LO LOGRAMOS! ${champName} es Campeón de la #LIDOM gracias al liderazgo de ${mvpName} y todo el clubhouse. #PelotaInvernal`,
        category: 'club',
        teamUids: [champion.teamUid]
      }));
    }
    posts.push(makePost({
      id: `x_${key}_enrique`,
      profileId: 'enrique_rojas',
      date,
      roundLabel: 'MVP Final',
      text: `${mvpName} se consagra como MVP de la Serie Final guiando a ${champName} al campeonato invernal. Actuación histórica. #LIDOM`,
      category: 'tendencia',
      teamUids: [champion.teamUid]
    }));
    posts.push(makePost({
      id: `x_${key}_listin`,
      profileId: 'listin_deportes',
      date,
      roundLabel: 'Modo Offseason',
      text: `Con ${champName} coronado campeón y ${mvpName} como MVP, la liga entra oficialmente en temporada muerta rumbo al corte del 15 de marzo y el Draft de Novatos.`,
      category: 'mercado',
      teamUids: [champion.teamUid]
    }));
  }

  if(type === 'offseason' && offseason){
    const key = `off_${offseason.kind}_${offseason.year ?? date}`;
    const names = (offseason.releasedPlayers ?? []).map(p => `${p.name} (${p.position || 'LIDOM'})`).slice(0, 4);
    const listText = names.length ? ` Destacan ${names.join(', ')}.` : '';
    posts.push(makePost({
      id: `x_${key}_lidom`,
      profileId: 'lidom_rd',
      date,
      roundLabel: 'Corte 15 de Marzo',
      text: `OFICIAL: Ejecutado el corte contractual del 15 de marzo (${offseason.year}). ${offseason.releasedCount ?? 0} peloteros pasan a la Agencia Libre.${listText} #LIDOM`,
      category: 'mercado'
    }));
    posts.push(makePost({
      id: `x_${key}_antonio`,
      profileId: 'antonio_puesan',
      date,
      roundLabel: 'Agencia Libre',
      text: `Mercado nativo en movimiento tras el 15 de marzo:${listText || ' varios veteranos quedaron disponibles.'} Los novatos de 6-7 años siguen protegidos. #PelotaInvernal`,
      category: 'mercado'
    }));
  }

  if(type === 'rookieDraft' && rookieDraft){
    const teamName = resolveTeamName(career, rookieDraft.teamUid);
    const teamShort = resolveTeamShort(career, rookieDraft.teamUid);
    const key = `rd_${rookieDraft.draftYear}_${rookieDraft.pick}`;
    posts.push(makePost({
      id: `x_${key}_enrique`,
      profileId: 'enrique_rojas',
      date,
      roundLabel: `Draft ${rookieDraft.draftYear}`,
      text: `Pick #${rookieDraft.pick} (Ronda ${rookieDraft.round}): ${teamName} selecciona a ${rookieDraft.playerName} (${rookieDraft.position}, ${rookieDraft.province}) con control de ${rookieDraft.seasonCount} años. #LIDOM`,
      category: 'mercado',
      teamUids: [rookieDraft.teamUid]
    }));
    posts.push(makePost({
      id: `x_${key}_wbd`,
      profileId: 'winter_ball_data',
      date,
      roundLabel: 'Scouting Draft',
      text: `${teamShort} asegura a ${rookieDraft.playerName} en la Ronda ${rookieDraft.round} del Draft de Novatos ${rookieDraft.draftYear}. Talento criollo bajo reserva por ${rookieDraft.seasonCount} campañas. #WinterBallData`,
      category: 'club',
      teamUids: [rookieDraft.teamUid]
    }));
    posts.push(makePost({
      id: `x_${key}_imjuanca`,
      profileId: 'imjuanca',
      date,
      roundLabel: 'Joya del Draft',
      text: `¡Tremendo pick de ${teamShort}! ${rookieDraft.playerName} (${rookieDraft.position}, ${rookieDraft.province}) tiene herramientas para brillar pronto en #LIDOM.`,
      category: 'club',
      teamUids: [rookieDraft.teamUid]
    }));
  }

  if(type === 'injury' && injury){
    const teamName = resolveTeamName(career, injury.teamUid);
    const teamShort = resolveTeamShort(career, injury.teamUid);
    const key = `inj_${date}_${hashSeed(injury.playerName + injury.title)}`;
    posts.push(makePost({
      id: `x_${key}_waish`,
      profileId: 'william_aish',
      date,
      roundLabel: 'Primicia Médica',
      text: `ÚLTIMA HORA (${teamShort}): ${injury.playerName} queda fuera ~${injury.days} días por ${injury.title} (regreso estimado ${injury.returnDate}). El cuerpo técnico evalúa ajustes en el roster. #LIDOM`,
      category: 'club',
      teamUids: [injury.teamUid]
    }));
    posts.push(makePost({
      id: `x_${key}_sussy`,
      profileId: 'sussy_jimenez',
      date,
      roundLabel: 'Clubhouse',
      text: `Reacción en la cueva de ${teamShort} tras la baja de ${injury.playerName} (${injury.title}): el dirigente confía en la profundidad de la banca para cubrir estos ${injury.days} días.`,
      category: 'club',
      teamUids: [injury.teamUid]
    }));
    posts.push(makePost({
      id: `x_${key}_parte`,
      profileId: 'pelota_invernal',
      date,
      roundLabel,
      text: `PARTE MÉDICO: ${injury.playerName} (${teamShort}) pasa a la Lista de Lesionados por ${injury.title}. Regreso estimado: ${injury.returnDate} (${injury.days}d). #LIDOM`,
      category: 'club',
      teamUids: [injury.teamUid]
    }));
    const teamProf = xProfileForTeam(injury.teamUid);
    if(teamProf){
      posts.push(makePost({
        id: `x_${key}_club`,
        profileId: teamProf.id,
        date,
        roundLabel,
        text: `Baja sensible en ${teamName}: ${injury.playerName} estará fuera ~${injury.days} días (${injury.title}). Oportunidad para la profundidad del Depth Chart.`,
        category: 'club',
        teamUids: [injury.teamUid]
      }));
    }
  }

  return appendPosts(career, posts);
}

export function toggleSocialPostLike(career, postId){
  if(!career?.universe || !postId) return career;
  const current = readSocialFeed(career);
  const exists = current.likedIds.includes(postId);
  const likedIds = exists
    ? current.likedIds.filter(id => id !== postId)
    : [...current.likedIds, postId];
  return {
    ...career,
    universe: {
      ...career.universe,
      socialFeed: { ...current, likedIds }
    }
  };
}

export function filterSocialPosts(career, filter = 'all'){
  const { posts, likedIds } = readSocialFeed(career);
  const ownUid = career?.manager?.currentTeamUid;
  const likedSet = new Set(likedIds);
  const list = posts.filter(post => {
    if(filter === 'own') return ownUid && post.teamUids?.includes(ownUid);
    if(filter === 'trends') return post.category === 'tendencia' || post.category === 'mercado' || post.likes >= 350;
    return true;
  });
  return list.map(post => ({
    ...post,
    profile: xProfileById(post.profileId),
    liked: likedSet.has(post.id),
    displayLikes: post.likes + (likedSet.has(post.id) ? 1 : 0)
  }));
}
