import {stadiumForTeam} from '../league/stadiums.js';

export const HOME_CLUB_ANNOUNCERS = Object.freeze({
  team_licey: {
    booth: 'Licey Home Club · Franklin Mirabal / Fernando Ravelo',
    hrTag: '¡Palo de vuelta entera, qué emoción en el Quisqueya!',
    clutchTag: '¡Rugido azul en las gradas!'
  },
  team_escogido: {
    booth: 'Escogido Home Club · José Antonio Mena',
    hrTag: '¡Batazo monumental para la causa escarlata!',
    clutchTag: '¡La afición roja se levanta de sus asientos!'
  },
  team_aguilas: {
    booth: 'Águilas Home Club · Santana Martínez',
    hrTag: '¡Vuela la pelota sobre el Valle del Cibao!',
    clutchTag: '¡El Estadio Cibao ruge con fuerza aguilucha!'
  },
  team_gigantes: {
    booth: 'Gigantes Home Club · Orlando Méndez',
    hrTag: '¡Se fue por los aires en el Julián Javier!',
    clutchTag: '¡San Francisco de Macorís vibra en la cueva!'
  },
  team_toros: {
    booth: 'Toros Home Club · Trujillo',
    hrTag: '¡Qué tablazo en el Corral del Francisco Micheli!',
    clutchTag: '¡La embestida taurina hace ruido en La Romana!'
  },
  team_estrellas: {
    booth: 'Estrellas Home Club · Cabina Oriental',
    hrTag: '¡Se voló la cerca del Tetelo Vargas!',
    clutchTag: '¡San Pedro de Macorís celebra en el estadio!'
  }
});

export const NARRATION_BANK = Object.freeze({
  SINGLE: {
    LF: [
      '{BATTER} suelta línea limpia al jardín izquierdo; {LF} corta rápido antes de que tome más vuelo.',
      '¡Sencillo al prado izquierdo! {BATTER} castiga a {PITCHER} y {LF} devuelve la bola al cuadro.',
      'Batazo rasante por la raya del left; {BATTER} llega a primera mientras {LF} fildea en un bote.',
      'Machucón con ojos que pica delante de {LF}; {BATTER} se apunta imparable ante {PITCHER}.',
      '{BATTER} deposita la pelota en terreno de nadie por el izquierdo; {LF} contiene a los corredores.'
    ],
    CF: [
      '¡Línea sólida al jardín central! {BATTER} dispara hit frente a {PITCHER} y {CF} recoge de frente.',
      'Cañonazo por el medio del diamante; pasa entre {SS} y {2B} hasta el guante de {CF}.',
      '{BATTER} parte el diamante en dos; {CF} ataca la esférica con prisa para limitar el daño.',
      'Hit limpio al centro del {STADIUM}; {BATTER} ancla en la inicial bajo la mirada de {CF}.',
      'Batazo con fuerza que pica frente a {CF}; {BATTER} descifra el envío de {PITCHER}.'
    ],
    RF: [
      '¡Hit a la banda contraria! {BATTER} la coloca delante de {RF} y toma la primera almohadilla.',
      'Línea tendida al bosque derecho; {RF} entra a toda velocidad y dispara al cuadro.',
      '{BATTER} castiga por la raya derecha; {RF} corta el ángulo con brazo atento.',
      'Sencillo oportuno sobre {1B}; {RF} recoge en el césped y frena cualquier intento extra.',
      'Batazo seco al right field; {BATTER} vence a {PITCHER} mientras {RF} devuelve a {2B}.'
    ],
    GENERAL: [
      '¡Imparable de {BATTER}! La pelota encuentra hueco ante {PITCHER}.',
      '{BATTER} conecta sencillo limpio y enciende el dugout.',
      '¡Picó de hit! {BATTER} pisa primera con buena lectura del pitcheo de {PITCHER}.'
    ]
  },
  INFIELD_HIT: {
    '3B': [
      '¡Infield hit por tercera! {BATTER} quema las bases y llega antes que el disparo de {3B} a {1B}.',
      'Roletazo lento por la esquina caliente; {3B} carga a mano limpia pero {BATTER} vence el tiro a {1B}.'
    ],
    SS: [
      '¡Hit dentro del cuadro! Roletazo profundo al hueco de {SS}, cuyo tiro largo no alcanza a {BATTER} en {1B}.',
      '{BATTER} arranca a toda máquina; {SS} fildea en el borde de la grama pero no hay jugada en primera.'
    ],
    '2B': [
      'Bote alto sobre la lomita; {2B} llega tarde y {BATTER} se embasa por velocidad en {1B}.',
      '¡Piernas de acero! {BATTER} vence el tiro apresurado de {2B} hacia {1B}.'
    ],
    '1B': [
      'Toque y carrera por la raya; {1B} fildea lejos de la base y {PITCHER} no logra cubrir a tiempo.',
      'Rodado lento que {1B} toma en la grama, pero {BATTER} pisa la almohadilla primero.'
    ],
    P: [
      'Machucón frente al plato; {PITCHER} baja de la lomita, pero {BATTER} gana la carrera a {1B}.',
      'Bola muerta frente a {C}; {BATTER} corre con el alma y conquista el infield hit.'
    ]
  },
  DOUBLE: {
    LF: [
      '¡Contra la pared del izquierdo! {BATTER} dobla por primera y {LF} persigue la bola hasta la esquina.',
      '¡Tabla por la raya del left! {BATTER} castiga a {PITCHER} con doblete mientras {LF} busca el rebote.',
      '¡Batazo profundo al callejón izquierdo-central! {CF} y {LF} corren, y {BATTER} se desliza en segunda.',
      '¡Doble al bosque izquierdo! La pelota rebota en el muro del {STADIUM} y {LF} tira al cortador {SS}.'
    ],
    CF: [
      '¡Al hueco del central! {BATTER} parte la defensa y {CF} tiene que ir hasta la cerca del {STADIUM}.',
      '¡Batazo gigante al center field! Pica lejos de {CF} y {BATTER} llega parado a la intermedia.',
      '¡Línea incendiaria sobre {CF}! {BATTER} descose la costura frente a {PITCHER} con doble de calibre.',
      '¡Contra el muro del jardín central! {CF} recoge el rebote y {BATTER} celebra en segunda.'
    ],
    RF: [
      '¡Disparo por la raya del derecho! {RF} corre hasta la esquina y {BATTER} ancla con doblete.',
      '¡Al callejón entre {CF} y {RF}! La pelota rueda hasta la valla del {STADIUM}; doble de {BATTER}.',
      '¡Cañonazo al right field! {BATTER} castiga el envío de {PITCHER} y {RF} busca la bola en la franja.',
      '¡Batazo contra la pared derecha! {RF} suelta el tiro de relevo hacia {2B}, pero {BATTER} ya está quieto.'
    ]
  },
  TRIPLE: {
    LF: [
      '¡A lo más profundo del callejón izquierdo! {LF} y {CF} persiguen la bola y {BATTER} vuela hasta tercera.',
      '¡Triple por la esquina del left! La pelota besa la pared del {STADIUM}, {LF} se desliza tarde y {BATTER} entra de pie en la antesala.',
      '¡Batazo descomunal al izquierdo! {BATTER} devora las bases y vence el relevo de {LF} a {3B}.'
    ],
    CF: [
      '¡A lo hondo del jardín central! {CF} corre de espalda hasta la cerca, {BATTER} dobla por segunda y se mete en tercera.',
      '¡Triple en el {STADIUM}! {BATTER} manda un cohete sobre la cabeza de {CF} y desata la locura.',
      '¡Hasta la zona de seguridad del central! {CF} recoge contra la malla y {BATTER} se desliza quieto en {3B}.'
    ],
    RF: [
      '¡Por el callejón del derecho hasta la pared! {RF} va hasta la esquina y {BATTER} llega barriéndose a tercera.',
      '¡Triple de piernas y poder! {BATTER} pega línea abierta que esquiva a {RF} y alcanza la antesala ante {3B}.',
      '¡Batazo que rueda por todo el rincón derecho! {RF} suelta el tiro largo pero {BATTER} ya está en tercera.'
    ]
  },
  HOME_RUN: {
    LF: [
      '¡Abran paso que esa pelota no vuelve! {BATTER} la desaparece por el jardín izquierdo ante {PITCHER}.',
      '¡Cuadrangular por todo el left field! {LF} solo la ve pasar sobre la cerca del {STADIUM}.',
      '¡Tabla por la raya del izquierdo! {BATTER} la manda a las gradas con sello invernal.'
    ],
    CF: [
      '¡Batazo monstruoso por el jardín central! {CF} ni se mueve y {BATTER} la saca del {STADIUM}.',
      '¡Por encima de la pared del center! {BATTER} castiga sin piedad el pitcheo de {PITCHER}.',
      '¡Adiós pelota por el medio del diamante! Tremendo jonrón de {BATTER} en el {STADIUM}.'
    ],
    RF: [
      '¡Palo de vuelta entera por el bosque derecho! {RF} mira al cielo mientras {BATTER} inicia el trote.',
      '¡La sacó del parque por el right field! {BATTER} enciende la noche ante {PITCHER}.',
      '¡Vuela la esférica por la esquina derecha! Jonrón limpio de {BATTER} en el {STADIUM}.'
    ]
  },
  GROUND_OUT: {
    '3B': [
      'Roletazo fuerte a la esquina caliente; {3B} se faja con el guante y dispara a {1B} para el out.',
      '{3B} ataca el rodado de frente y completa el tiro certero a {1B} sobre {BATTER}.',
      'Bote alto por tercera base; {3B} mide el salto y saca de out a {BATTER} en primera.'
    ],
    SS: [
      'Rodado de rutina al campo corto; {SS} fildea con elegancia y suelta a {1B} para retirar a {BATTER}.',
      '{SS} se desplaza hacia el hueco, planta los pies y saca un disparo exacto a {1B} sobre {BATTER}.',
      'Batazo por el suelo al medio del cuadro; {SS} corta y completa la jugada con {1B}.'
    ],
    '2B': [
      'Roletazo cómodo hacia {2B}, que recoge con seguridad y pasa a {1B} para el out.',
      '{2B} ataca el rodado entre primera y segunda y retira sin problemas a {BATTER} en {1B}.',
      'La puso por el suelo {BATTER}; {2B} cubre terreno y tira firme a {1B}.'
    ],
    '1B': [
      'Rodado por la raya de primera; {1B} fildea solo y pisa la almohadilla antes que {BATTER}.',
      '{1B} se queda con el roletazo duro y completa el out sin asistencia en la inicial.'
    ],
    P: [
      'Machucón devuelto al box; {PITCHER} fildea frente a la lomita y tira cómodo a {1B}.'
    ]
  },
  FLY_OUT: {
    LF: [
      'Elevado al jardín izquierdo; {LF} pide la bola, se acomoda y la guarda en el guante.',
      '{BATTER} levanta batazo alto hacia el left; {LF} retrocede dos pasos y completa la atrapada.',
      'Batazo profundo al izquierdo, pero {LF} llega a la zona de seguridad y captura de aire.'
    ],
    CF: [
      'Elevado tendido al jardín central; {CF} recorre el césped con zancada larga y atrapa.',
      '{CF} lee el vuelo desde el contacto y se queda con el elevado de {BATTER}.',
      'Batazo alto al center field del {STADIUM}; {CF} cierra los pasos y asegura el out.'
    ],
    RF: [
      'Elevado hacia el bosque derecho; {RF} espera debajo de la bola y concreta el out.',
      '{BATTER} busca la banda contraria por aire, pero {RF} se desliza en la raya y atrapa.',
      'Fly profundo al derecho que muere en la mascota de {RF} antes de la pared.'
    ],
    C: [
      'Elevado altísimo detrás del plato; {C} se quita la careta y atrapa en zona buena.'
    ]
  },
  LINE_OUT: {
    LF: ['¡Línea violenta al izquierdo! {LF} se lanza y se queda con un out de película ante {BATTER}.'],
    CF: ['¡Cohete directo al jardín central! {CF} apenas da un paso y captura la línea de {BATTER}.'],
    RF: ['¡Línea tendida al derecho! {RF} lee la trayectoria y atrapa a la altura del pecho.'],
    '3B': ['¡Sablazo por tercera! {3B} muestra reflejos felinos y roba un hit a {BATTER}.'],
    SS: ['¡Línea durísima al campo corto! {SS} salta en el aire y se queda con la pelota.'],
    '2B': ['¡Batazo de línea sobre la segunda! {2B} extiende el guante y corta el rally de {BATTER}.'],
    '1B': ['¡Línea venenosa por primera! {1B} reacciona justo a tiempo y asegura el out.'],
    P: ['¡Línea peligrosa por el centro! {PITCHER} mete el guante por puro instinto y atrapa.']
  },
  DOUBLE_PLAY: {
    '3B': ['¡Doble matanza 5-4-3! {3B} inicia el giro hacia {2B} y completan en {1B} para apagar la amenaza.'],
    SS: [
      '¡Doble play clásico 6-4-3! {SS} alimenta a {2B}, pivote rápido y out en {1B}.',
      '¡Dos por el precio de uno! {SS} fildea, toca a {2B} y el disparo llega a {1B} a tiempo.'
    ],
    '2B': [
      '¡Doble matanza 4-6-3! {2B} suelta de revés a {SS} y completan la jugada en {1B}.',
      '{2B} inicia el doble play pasando por encima de la almohadilla hacia {SS} y {1B}.'
    ],
    '1B': ['¡Doble play 3-6-3! {1B} tira a {SS} en segunda y recibe de vuelta en primera para cerrar la puerta.'],
    P: ['¡Doble matanza por el centro! {PITCHER} fildea, gira hacia {SS} y completan en {1B}.']
  },
  LINE_DOUBLE_PLAY: {
    GENERAL: [
      '¡Línea al guante de {FIELDER} y doblan al corredor fuera de base! Doble matanza eléctrica.',
      '¡Atrapada de línea de {FIELDER}! Tiro inmediato para sorprender al corredor que había arrancado.'
    ]
  },
  TRIPLE_PLAY: {
    GENERAL: [
      '¡INCREÍBLE TRIPLE PLAY! {FIELDER} inicia una joya histórica por todo el cuadro y liquida la entrada de golpe.',
      '¡TRIPLE MATANZA EN EL {STADIUM}! La defensa gira tres outs en una sola jugada de museo.'
    ]
  },
  FIELDERS_CHOICE: {
    '3B': ['Roletazo a tercera; {3B} decide cortar al corredor adelantado en jugada de selección mientras {BATTER} llega a {1B}.'],
    SS: ['Rodado al campo corto; {SS} fuerza al corredor en segunda con {2B} en jugada de selección.'],
    '2B': ['Batazo por segunda; {2B} pasa a {SS} para sacar al corredor principal, {BATTER} queda en inicial.'],
    '1B': ['{1B} fildea el rodado y prefiere retirar al corredor de avance en segunda; jugada de selección.']
  },
  FIELDING_ERROR: {
    GROUND_BOBBLE: [
      '¡Se le escurrió por debajo del guante a {FIELDER}! Hay error de fildeo y {BATTER} aprovecha para embasarse.',
      'Roletazo manejable que le da un mal bote a {FIELDER}; la pelota sigue de largo y se anota el error.',
      '¡Pifia en el cuadro! {FIELDER} no logra asegurar la bola y {BATTER} llega a salvo a primera.'
    ],
    THROWING_ERROR: [
      '¡Mal tiro de {FIELDER} hacia {1B}! La pelota se abre por la raya y {BATTER} se embasa por error.',
      '{FIELDER} fildea bien, pero su disparo pica abierto ante {1B}; error de tiro en la jugada.'
    ],
    DROPPED_FLY: [
      '¡Se le cayó el elevado a {FIELDER}! Tenía la jugada medida en el jardín y la pelota se escapa del guante.',
      '¡Error costoso en los bosques! {FIELDER} choca con el viento y deja caer el batazo de {BATTER}.'
    ]
  },
  SAC_FLY: {
    LF: ['Elevado profundo al izquierdo; {LF} captura pero el corredor arranca en pisa y corre hacia el plato.'],
    CF: ['Fly de sacrificio al central; {CF} hace el tiro largo a {C}, pero el pisa y corre es exitoso.'],
    RF: ['Batazo elevado al derecho; {RF} atrapa y suelta un cañonazo al home tras el pisa y corre.']
  },
  SAC_BUNT: {
    GENERAL: [
      '¡Toque de sacrificio perfecto de {BATTER}! {FIELDER} recoge y saca el out en {1B} mientras avanzan los corredores.',
      '{BATTER} cuadra el bate y ejecuta el toque por la raya; avanzan los hombres en circulación.'
    ]
  },
  INFIELD_FLY: {
    GENERAL: [
      'Elevadito al cuadro; el árbitro decreta Infield Fly y {FIELDER} asegura la pelota sin apuros.',
      'Batazo alto dentro del diamante; regla de Infield Fly aplicada y {FIELDER} completa el out.'
    ]
  },
  WILD_PITCH: {
    GENERAL: [
      '¡Wild pitch de {PITCHER}! El envío pica lejos del alcance de {C} y los corredores aprovechan para avanzar.',
      '¡Se le escapó un lanzamiento descontrolado a {PITCHER}! {C} corre atrás hacia la malla mientras avanza el corredor.'
    ]
  },
  PASSED_BALL: {
    GENERAL: [
      '¡Passed ball de {C}! La pelota cruza la mascota ante un envío atrapable de {PITCHER} y avanzan las bases.',
      'Se le escurre la esférica a {C} detrás del plato; error de receptoría que regala una base.'
    ]
  },
  OUT_ON_THROW_AFTER_HIT: {
    home: [
      '¡Disparo de relevo monumental de {FIELDER} al plato! {C} aplica el toque y retira a {RUNNER} en home.',
      '¡Cañonazo desde los jardines de {FIELDER}! {C} bloquea el plato y pone out a {RUNNER}.'
    ],
    third: [
      '¡Tiro certero de {FIELDER} a la antesala! {3B} recibe a tiempo y enfría a {RUNNER} intentando tomar tercera.',
      '¡Brazo de hierro de {FIELDER}! El relevo sorprende a {RUNNER} deslizándose en {3B}.'
    ]
  }
});

export function countNarrationTemplates(){
  let total = 0;
  for(const group of Object.values(NARRATION_BANK)){
    for(const list of Object.values(group)){
      total += list.length;
    }
  }
  return total;
}

const SECTOR_TO_OF = { LEFT: 'LF', CENTER: 'CF', RIGHT: 'RF' };
const SECTOR_TO_IF = { LEFT: '3B', CENTER: 'SS', RIGHT: '2B' };

function buildRoleNames(match, name){
  const roles = {};
  if(!match) return roles;
  const fieldSide = match.half === 'TOP' ? 'home' : 'away';
  const lineup = match.teams?.[fieldSide]?.lineup ?? [];
  for(const slot of lineup){
    if(slot?.position && slot?.playerUid){
      roles[slot.position] = name(slot.playerUid);
    }
  }
  if(match.activePitchers?.[fieldSide]){
    roles.P = name(match.activePitchers[fieldSide]);
  }
  return roles;
}

function resolveFielderRole(event, following){
  const c = event.contact ?? {};
  if(c.careerGroundFielder?.position) return c.careerGroundFielder.position;
  if(c.careerOutfieldFielder?.position) return c.careerOutfieldFielder.position;
  if(c.fielderAssignedRole) return c.fielderAssignedRole;
  const defPlay = following?.find(item => item.type === 'DEFENSIVE_PLAY');
  const posNum = defPlay?.notation?.match(/^(?:[A-Z]+\s*)?([1-9])/)?.[1];
  const byNum = { 1: 'P', 2: 'C', 3: '1B', 4: '2B', 5: '3B', 6: 'SS', 7: 'LF', 8: 'CF', 9: 'RF' };
  if(posNum && byNum[posNum]) return byNum[posNum];
  if(c.trajectory === 'GROUND') return SECTOR_TO_IF[c.sector] ?? 'SS';
  if(c.trajectory === 'POPUP') return 'C';
  return SECTOR_TO_OF[c.sector] ?? 'CF';
}

function interpolate(template, tokens){
  return template.replace(/\{([A-Z0-9_]+)\}/g, (_, key) => tokens[key] ?? key);
}

function pickTemplate(group, zone, sequence){
  if(!group) return null;
  const pool = group[zone] ?? group.GENERAL ?? Object.values(group)[0];
  if(!pool?.length) return null;
  return pool[Math.abs(sequence ?? 0) % pool.length];
}

const runnersList = new Intl.ListFormat('es-DO', { type: 'conjunction' });

export function narrateBattedPlay(play, name, score, context = {}){
  const { event, runs, following } = play;
  const match = context.match ?? null;
  const batter = name(event.batterUid);
  const pitcher = event.pitcherUid ? name(event.pitcherUid) : 'el lanzador';
  const roleNames = buildRoleNames(match, name);
  const fielderRole = resolveFielderRole(event, following);
  const c = event.contact ?? {};
  const fielderName = c.careerGroundFielder?.fielderUid
    ? name(c.careerGroundFielder.fielderUid)
    : c.careerOutfieldFielder?.fielderUid
      ? name(c.careerOutfieldFielder.fielderUid)
      : (roleNames[fielderRole] ?? `el ${fielderRole}`);

  const homeTeamUid = match?.teams?.home?.teamUid;
  const stadiumName = stadiumForTeam(homeTeamUid)?.name ?? 'el estadio';
  const booth = HOME_CLUB_ANNOUNCERS[homeTeamUid] ?? HOME_CLUB_ANNOUNCERS.team_estrellas;

  const tokens = {
    BATTER: batter,
    PITCHER: pitcher,
    FIELDER: fielderName,
    P: roleNames.P ?? pitcher,
    C: roleNames.C ?? 'el receptor',
    '1B': roleNames['1B'] ?? 'el inicialista',
    '2B': roleNames['2B'] ?? 'el intermedista',
    '3B': roleNames['3B'] ?? 'el antesalista',
    SS: roleNames.SS ?? 'el campocorto',
    LF: roleNames.LF ?? 'el jardinero izquierdo',
    CF: roleNames.CF ?? 'el jardinero central',
    RF: roleNames.RF ?? 'el jardinero derecho',
    STADIUM: stadiumName
  };

  let summary;
  if(event.outcome === 'HOME_RUN' && runs.length === 4){
    summary = `¡Grand slam de ${batter}! ¡Palo con las bases llenas y se limpia la casa!`;
  }else if(event.outcome === 'HOME_RUN' && runs.length > 1){
    const zone = SECTOR_TO_OF[c.sector] ?? 'CF';
    const tpl = pickTemplate(NARRATION_BANK.HOME_RUN, zone, event.sequence);
    summary = `¡Jonrón de ${runs.length === 2 ? 'dos' : 'tres'} carreras de ${batter}! ${interpolate(tpl, tokens)}`;
  }else if(event.contact?.bunt === 'SAFETY_SQUEEZE' && runs.length){
    summary = `¡Le salió el toque suicida a ${batter}! El corredor de tercera anota.`;
  }else{
    let bankKey = event.outcome;
    let zoneKey = fielderRole;
    if(event.outcome === 'SINGLE' && c.playVariant === 'INFIELD_HIT'){
      bankKey = 'INFIELD_HIT';
    }else if(event.outcome === 'FIELDING_ERROR'){
      zoneKey = c.errorDetail ?? 'GROUND_BOBBLE';
    }else if(['SINGLE', 'DOUBLE', 'TRIPLE', 'HOME_RUN'].includes(event.outcome)){
      zoneKey = SECTOR_TO_OF[c.sector] ?? 'CF';
    }else if(event.outcome === 'SAC_FLY'){
      zoneKey = SECTOR_TO_OF[c.sector] ?? fielderRole;
    }
    const tpl = pickTemplate(NARRATION_BANK[bankKey], zoneKey, event.sequence);
    summary = tpl ? interpolate(tpl, tokens) : `${batter} · Pelota en juego.`;
  }

  if(runs.length){
    const crossing = runnersList.format(runs.map(run => name(run.runnerUid)));
    summary += ` ${runs.length === 1 ? 'Anota' : 'Anotan'} ${crossing}.`;
    if(score){
      const [own, rival] = event.half === 'TOP' ? [score.away, score.home] : [score.home, score.away];
      if(own <= rival && own + runs.length > rival) summary += ` ¡Se van arriba! ${booth.clutchTag}`;
      else if(own < rival && own + runs.length === rival) summary += ' ¡Juego igualado!';
    }
  }

  const out = following.find(item => item.type === 'RUNNER_RETIRED' && item.reason === 'OUT_ON_THROW_AFTER_HIT');
  if(out){
    const outTpl = pickTemplate(NARRATION_BANK.OUT_ON_THROW_AFTER_HIT, out.atBase, event.sequence);
    if(outTpl){
      summary += ' ' + interpolate(outTpl, { ...tokens, RUNNER: name(out.runnerUid) });
    }else{
      summary += ` ¡El tiro le gana a ${name(out.runnerUid)}!`;
    }
  }
  return summary;
}

export function narrateSpecialRunnerEvent(event, name, context = {}){
  const roleNames = buildRoleNames(context.match, name);
  const tokens = {
    PITCHER: event.pitcherUid ? name(event.pitcherUid) : (roleNames.P ?? 'el lanzador'),
    C: event.catcherUid ? name(event.catcherUid) : (roleNames.C ?? 'el receptor')
  };
  const baseEs = { first: 'primera', second: 'segunda', third: 'tercera', home: 'home' };
  const describeDecision = () => {
    const moved = event.moved ?? [];
    const held = event.held ?? [];
    const parts = [];
    if(moved.length){
      const scored = moved.filter(m => m.to === 'home');
      const advanced = moved.filter(m => m.to !== 'home');
      if(scored.length) parts.push(`${runnersList.format(scored.map(m => name(m.runnerUid)))} anota desde tercera`);
      if(advanced.length) parts.push(`${runnersList.format(advanced.map(m => `${name(m.runnerUid)} a ${baseEs[m.to]}`))} avanza`);
    }
    if(held.length){
      parts.push(`${runnersList.format(held.map(h => name(h.runnerUid)))} ${held.length === 1 ? 'se queda' : 'se quedan'} en base`);
    }
    return parts.length ? ' ' + parts.join('; ') + '.' : '';
  };
  if(event.outcome === 'ADVANCE_ON_WILD_PITCH'){
    const baseText = interpolate(pickTemplate(NARRATION_BANK.WILD_PITCH, 'GENERAL', event.sequence), tokens);
    return baseText + describeDecision();
  }
  if(event.outcome === 'ADVANCE_ON_PASSED_BALL'){
    const oopNote = event.catcherOutOfPosition ? ` (${tokens.C} jugando fuera de posición detrás del plato)` : '';
    const baseText = interpolate(pickTemplate(NARRATION_BANK.PASSED_BALL, 'GENERAL', event.sequence), tokens);
    return baseText + oopNote + describeDecision();
  }
  return null;
}
