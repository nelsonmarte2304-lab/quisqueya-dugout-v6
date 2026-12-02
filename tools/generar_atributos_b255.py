#!/usr/bin/env python3
"""Generates strictly separate simulation-only proxies from local immutable supplied data.
    Usage: python tools/generar_atributos_b255.py
    NEVER writes into catalog, T-061 or approved decisions.
"""
from pathlib import Path
import collections,hashlib,json,math,unicodedata
ROOT=Path(__file__).resolve().parent.parent
refs=ROOT/'data/references'
canonical=ROOT/'data/catalogo_v6_base.json'
scouting=ROOT/'data/simulation/perfiles_t061_b25.json'
profiles=refs/'perfiles_381_jugadores_v5.json'
history=refs/'registro_historico_v5.json'
sha=lambda path: hashlib.sha256(path.read_bytes()).hexdigest()
load=lambda path: json.loads(path.read_text(encoding='utf-8'))
cat=load(canonical);sc=load(scouting);prof=load(profiles);hist=load(history)
normalize=lambda s:''.join(c for c in unicodedata.normalize('NFD',s.casefold().strip()) if unicodedata.category(c)!='Mn')
byprof={(p['team_current'],normalize(p['name'])):p for p in prof}
assert len(byprof)==len(prof)==len(cat['players'])==381
byattr={p['playerUid']:p for p in sc['players']}
assert len(byattr)==381
hitmap=collections.defaultdict(list)
for h in hist:
 if h['phase']=='R' and h['group']=='hitting': hitmap[h['player_id']].append(h)
PRIORS={'P':(49,61,56,64),'C':(41,73,52,79),'1B':(47,72,57,66),'2B':(65,71,70,65),'3B':(55,69,64,74),'SS':(67,72,73,73),'OF':(67,69,70,72),'LF':(64,68,66,72),'CF':(74,70,76,69),'RF':(63,70,67,78),'DH':(46,58,49,58)}
clamp=lambda v,a=30,b=95:max(a,min(b,round(v)))
status={'legacy':'LEGACY_NON_VERIFIED','t061':'T061_PROVISIONAL','proxy':'LIDOM_INDIRECT_PROXY','fallback':'POSITION_FALLBACK','mixed':'COMPOSITE_PROXY'}
records={};distribution=collections.defaultdict(collections.Counter)
for p in cat['players']:
 uid=p['playerUid']; scp=byattr[uid]
 assert (scp['name'],scp['teamId'])==(p['name'],p['sourceTeamId'])
 pp=byprof[(p['sourceTeamId'],normalize(p['name']))]
 assert pp['player_id'] is None or isinstance(pp['player_id'],int)
 pos=p['listedPosition'].upper();pos='P' if p['type']=='P' else pos
 prior=list(PRIORS.get(pos,PRIORS['OF']))
 legacy=p.get('legacyRatings') or {}; attr=scp['partialAttributes']
 def metric(value,origin,evidence,confidence):return {'value':clamp(value),'sourceClass':origin,'confidence':confidence,'evidence':evidence}
 # Some rows in the historical registry have the same name. Use the explicit player_id
 # from the V5 identity ledger; ambiguous and unidentified rows NEVER get historic data.
 assert pp['identity_status'] in ('VINCULADO','IDENTIFICADO_SIN_STATS_LIDOM','AMBIGUO','NO IDENTIFICADO')
 years=hitmap.get(pp['player_id'],[]) if pp['player_id'] is not None and pp['identity_status'] not in ('AMBIGUO','NO IDENTIFICADO') else []
 years=sorted(years,key=lambda x:x['season'],reverse=True)[:3]
 # Use three most recent participating seasons; weighted more heavily by recency,
 # independent of the current team (historical team transfers are allowed).
 weights=[1,.65,.4]
 numer=collections.defaultdict(float)
 n_seasons=0
 for h,w in zip(years,weights):
  st=h['stats'];n_seasons+=1
  for k in ('plateAppearances','stolenBases','caughtStealing','triples'):
   numer[k]+=max(0,float(st.get(k,0) or 0))*w
 pa=numer['plateAppearances'];sb=numer['stolenBases'];cs=numer['caughtStealing'];attempts=sb+cs;triples=numer['triples']
 historic={'status':pp['identity_status'],'playerId':pp['player_id'] if years else None,
   'recentSeasons':[h['season_label'] for h in years],
   'weightedPA':round(pa,1),'weightedSB':round(sb,2),'weightedCS':round(cs,2),'weightedTriples':round(triples,2)}
 # BASE speed: legacy attributes were generated in V3.3 and are NOT verified.
 if isinstance(legacy.get('speed'),int) and 0<=legacy['speed']<=99:
  speed=metric(legacy['speed'],status['legacy'],['V3.3 speed (unverified rating)'],.52)
 elif pa>=5 and (attempts>0 or triples>0):
  attRate=attempts/max(pa,1);tripleRate=triples/max(pa,1)
  success=sb/max(attempts,1) if attempts else .72
  signal=max(-24,min(24,(attRate-.027)*320+(tripleRate-.006)*180+(success-.72)*7*min(1,attempts/8)))
  reliability=min(.80, .18 + .50*pa/(pa+130)+.24*attempts/(attempts+5))
  speed=metric(prior[0]+signal*reliability,status['proxy'],['Robo/intentos, triples y PA de hasta 3 temporadas; NO son medición de sprint'],round(reliability*.55,2))
 else:
  speed=metric(prior[0],status['fallback'],[f'Posición {pos}: no hay medición individual de velocidad'],.08)
 # Fielding security: prefer T061 specialized rating; older V3.3 is alternative.
 if isinstance(attr.get('seguridad_defensiva'),int):
  glove=metric(attr['seguridad_defensiva'],status['t061'],['T-061 seguridad_defensiva provisional'],round(min(.65,scp.get('partialAttributesConfidence') or .3),2))
 elif isinstance(legacy.get('fielding'),int):
  glove=metric(legacy['fielding'],status['legacy'],['V3.3 fielding (unverified rating)'],.45)
 else:
  glove=metric(prior[1],status['fallback'],[f'Posición {pos}: no hay errores, oportunidades de fildeo ni medición directa'],.08)
 if isinstance(legacy.get('arm'),int):
  arm=metric(legacy['arm'],status['legacy'],['V3.3 arm (unverified rating)'],.45)
 else:
  arm=metric(prior[3],status['fallback'],[f'Posición {pos}: no hay velocidad de tiro ni asistencias defensivas individuales'],.08)
 # No available direct range data. This is an explicit game-only model proxy, not a measured attribute.
 reach=metric(prior[2]+(speed['value']-prior[0])*.34+(glove['value']-prior[1])*.18,status['mixed'],
   [f'Base por posición {pos}; ajustes suaves por velocidad y seguridad provisional (no OAA ni rango medido)'],.12 if speed['sourceClass']==status['fallback'] else .25)
 if isinstance(attr.get('poder'),int):
  power=metric(attr['poder'],status['t061'],['T-061 poder provisional'],round(min(.65,scp.get('partialAttributesConfidence') or .3),2))
 elif isinstance(legacy.get('power'),int):
  power=metric(legacy['power'],status['legacy'],['V3.3 power no verificado'],.45)
 else:
  power=metric(58,status['fallback'],['Poder sin datos: perfil ficticio neutro'],.08)
 vals={'speed':speed,'glove':glove,'reach':reach,'arm':arm,'power':power}
 for k,v in vals.items():distribution[k][v['sourceClass']]+=1
 records[uid]={'name':p['name'],'teamId':p['sourceTeamId'],'position':pos,'type':p['type'],'protectedDecision':scp['protectedDecision'],
   'values':vals,'historicalEvidence':historic}
report={'schemaVersion':1,'kind':'B255_SIMULATION_ONLY_PHYSICAL','gameplayEnabled':False,'sourceHashes':{
  'catalog':sha(canonical),'t061':sha(scouting),'identityLedger':sha(profiles),'historicalRegularSeason':sha(history)},
  'sourceCoverage':{'canonicalPlayers':381,'historicalIdentificationsWithBatting':sum(bool(x['historicalEvidence']['recentSeasons']) for x in records.values()),
    'historicSeasonsAvailable':'2015-16 to 2025-26, regular season only','sourceRows':len(hist)},
  'ratingMethod':'POSITION_PRIORS_THEN_T061_LEGACY_OR_SHRUNK_HISTORICAL_PROXY_v1',
  'metricPolicy':'0–99; all playable ratings are experimental only; not verified player abilities, OVR or approved decisions',
  'knownLimits':['No fielding chances/errors/assists, no OAA, no arm throw speed or sprint speed in supplied source.',
                 'Historical steals/triples are weak indirect indicators; limited data shrinks to position prior.',
                 'Historic batting data only from ID-identified players; no name-only identity attribution.',
                 'Outfield/infield nine-person lineups are illustrative, NOT validated fielding rosters.',
                 'Do not overwrite original T-061, catalog, protected decisions or game career.'],
  'distribution':{k:dict(v) for k,v in distribution.items()},'players':records}
out=ROOT/'data/simulation/atributos_fisicos_b255.json'
out.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps(report['sourceCoverage'],ensure_ascii=False));print('distribution',json.dumps(report['distribution'],ensure_ascii=False));
