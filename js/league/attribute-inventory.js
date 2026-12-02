const pitcherFields=[
  ['velRating','Velocidad de pitcheo'],['controlRating','Control'],
  ['movementRating','Movimiento'],['staminaRating','Resistencia'],
];
const positionFields=[
  ['contact','Contacto'],['power','Poder'],['eye','Disciplina'],
  ['speed','Velocidad de carrera'],['fielding','Fildeo'],['arm','Brazo'],
];

function checkLegacyAttributes(player){
  const isPitcher=player.listedPosition==='P';
  const fields=isPitcher?pitcherFields:positionFields;
  const missing=fields.filter(([key])=>{
    const value=player.legacyRatings?.[key];
    return !Number.isInteger(value)||value<1||value>99;
  }).map(([,label])=>label);
  const available=fields.length-missing.length;
  const status=available===fields.length?'complete':available?'partial':'missing';
  return {player,isPitcher,status,available,expected:fields.length,missing};
}

function count(rows){
  const totals={total:rows.length,complete:0,partial:0,missing:0};
  for(const row of rows)totals[row.status]++;
  return totals;
}

export function attributeInventory(catalog){
  const rows=catalog.players.map(checkLegacyAttributes);
  return {
    totals:count(rows),
    pitchers:count(rows.filter(row=>row.isPitcher)),
    positionPlayers:count(rows.filter(row=>!row.isPitcher)),
    franchises:catalog.teams.map(team=>{
      const players=rows.filter(row=>row.player.sourceTeamId===team.id);
      return {team,players,counts:count(players)};
    }),
  };
}
