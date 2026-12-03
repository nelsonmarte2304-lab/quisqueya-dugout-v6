// Banco de 110+ preguntas y respuestas adaptadas para Rueda de Prensa Post-Partido (Bloque 18)

function pickText(template, ctx){
  return String(template)
    .replace(/\{manager\}/g, ctx.managerName)
    .replace(/\{team\}/g, ctx.ownName)
    .replace(/\{short\}/g, ctx.ownShort)
    .replace(/\{opp\}/g, ctx.oppName)
    .replace(/\{oppShort\}/g, ctx.oppShort)
    .replace(/\{score\}/g, `${ctx.ownRuns}–${ctx.oppRuns}`)
    .replace(/\{inning\}/g, String(ctx.keyInningLabel))
    .replace(/\{inningRuns\}/g, String(ctx.keyInningRuns))
    .replace(/\{streak\}/g, String(ctx.streakCount))
    .replace(/\{player\}/g, ctx.mentionedPlayerName || 'su figura');
}

const QUESTION_TEMPLATES = Object.freeze([
  // 1) Qué pasó en tal inning (14)
  { id: 'inn_01', category: 'inning_key', label: 'Lectura de inning clave',
    q: 'Dirigente {manager}, en el {inning} inning cambió por completo la historia del partido ({score} vs {oppShort}). ¿Qué vio usted desde el dugout en esa entrada?',
    toneHint: 'ese episodio decisivo' },
  { id: 'inn_02', category: 'inning_key', label: 'Lectura de inning clave',
    q: '¿Qué pasó exactamente en el {inning} inning cuando se abrió el marcador ante {oppShort}? ¿Fue ajuste de bateo o lectura del pitcheo rival?',
    toneHint: 'el giro del partido en esa entrada' },
  { id: 'inn_03', category: 'inning_key', label: 'Lectura de inning clave',
    q: 'En la {inning} entrada hubo mucho tráfico en las bases y {inningRuns} carreras en la pizarra. ¿Qué indicación le dio a sus peloteros en ese momento?',
    toneHint: 'el manejo de la presión en ese inning' },
  { id: 'inn_04', category: 'inning_key', label: 'Lectura de inning clave',
    q: 'Dirigente, ¿sintió que el juego se definió ahí mismo en el {inning} inning frente a {opp}?',
    toneHint: 'el punto de quiebre del choque' },
  { id: 'inn_05', category: 'inning_key', label: 'Lectura de inning clave',
    q: 'La fanaticada todavía comenta lo ocurrido en el {inning} inning. ¿Se ejecutó la jugada que usted tenía en mente o improvisaron sobre la marcha?',
    toneHint: 'la ejecución táctica de esa entrada' },
  { id: 'inn_06', category: 'inning_key', label: 'Lectura de inning clave',
    q: '¿Por qué decidió mantener el plan en el {inning} inning cuando {oppShort} amenazaba con cambiar el ritmo del juego?',
    toneHint: 'la paciencia táctica en el dugout' },
  { id: 'inn_07', category: 'inning_key', label: 'Lectura de inning clave',
    q: '¿Qué ajuste hicieron los bateadores de {short} en el {inning} inning para castigar los envíos rompientes?',
    toneHint: 'el enfoque en el plato' },
  { id: 'inn_08', category: 'inning_key', label: 'Lectura de inning clave',
    q: 'En ese {inning} inning el bullpen tuvo que caminar sobre la cuerda floja. ¿Qué le dijo el coach de pitcheo antes de salir a la loma?',
    toneHint: 'la comunicación con el pitcheo' },
  { id: 'inn_09', category: 'inning_key', label: 'Lectura de inning clave',
    q: 'Vimos señas agresivas corriendo las bases en el {inning} inning. ¿Buscaba meterle presión temprana a la defensa de {oppShort}?',
    toneHint: 'el corrido agresivo de bases' },
  { id: 'inn_10', category: 'inning_key', label: 'Lectura de inning clave',
    q: 'Dirigente {manager}, si pudiera repetir una sola decisión de ese {inning} inning, ¿la jugaría igual o cambiaría el libreto?',
    toneHint: 'las decisiones bajo presión' },
  { id: 'inn_11', category: 'inning_key', label: 'Lectura de inning clave',
    q: '¿Cuánto pesó la defensa en el {inning} inning para sostener o frenar el empuje en el marcador?',
    toneHint: 'el guante en momentos calientes' },
  { id: 'inn_12', category: 'inning_key', label: 'Lectura de inning clave',
    q: 'A partir del {inning} inning cambió la energía del estadio por completo. ¿Se sintió en la cueva ese cambio de momentum?',
    toneHint: 'el momentum del estadio' },
  { id: 'inn_13', category: 'inning_key', label: 'Lectura de inning clave',
    q: '¿Qué tan determinante fue el turno clave del {inning} inning para el desenlace {score}?',
    toneHint: 'la calidad de los turnos' },
  { id: 'inn_14', category: 'inning_key', label: 'Lectura de inning clave',
    q: 'En la transmisión destacaron la secuencia de pitcheos del {inning} inning. ¿Fue plan previo de scouting contra {oppShort}?',
    toneHint: 'el plan de scouting' },

  // 2) Qué se siente ganar (14)
  { id: 'win_01', category: 'win_feeling', label: 'Sensaciones de la victoria',
    q: 'Dirigente {manager}, ¿qué se siente ganar un partido tan peleado ({score}) frente a un rival como {opp}?',
    toneHint: 'esta victoria trabajada' },
  { id: 'win_02', category: 'win_feeling', label: 'Sensaciones de la victoria',
    q: 'Triunfo sólido de {team} por {score}. ¿Qué es lo que más satisfacción le deja de esta noche?',
    toneHint: 'el sabor del triunfo' },
  { id: 'win_03', category: 'win_feeling', label: 'Sensaciones de la victoria',
    q: 'Ganar en la pelota dominicana nunca es fácil. ¿Cómo describe el alivio y la alegría de sumar esta victoria ante {oppShort}?',
    toneHint: 'el valor de cada triunfo en LIDOM' },
  { id: 'win_04', category: 'win_feeling', label: 'Sensaciones de la victoria',
    q: '¿Siente que esta victoria {score} manda un mensaje claro sobre de qué está hecho {short}?',
    toneHint: 'la identidad ganadora del club' },
  { id: 'win_05', category: 'win_feeling', label: 'Sensaciones de la victoria',
    q: 'La fanaticada salió celebrando del estadio tras el {score}. ¿A quién le dedica especialmente este triunfo?',
    toneHint: 'la conexión con la fanaticada' },
  { id: 'win_06', category: 'win_feeling', label: 'Sensaciones de la victoria',
    q: 'Más allá del {score} en la pizarra, ¿qué detalle invisible del juego le hizo sonreír hoy al llegar al camerino?',
    toneHint: 'los pequeños detalles ganadores' },
  { id: 'win_07', category: 'win_feeling', label: 'Sensaciones de la victoria',
    q: 'Cuando cae el último out y se confirma el {score}, ¿qué es lo primero que pasa por la cabeza de un dirigente?',
    toneHint: 'la emoción del último out' },
  { id: 'win_08', category: 'win_feeling', label: 'Sensaciones de la victoria',
    q: 'Hoy ganaron ejecutando los fundamentos. ¿Se disfruta más una victoria así que un festival de batazos?',
    toneHint: 'ganar con fundamentos' },
  { id: 'win_09', category: 'win_feeling', label: 'Sensaciones de la victoria',
    q: '¿Qué tanto oxígeno da este triunfo {score} frente a {oppShort} para la semana tan cargada que viene en el calendario?',
    toneHint: 'el impulso para el calendario' },
  { id: 'win_10', category: 'win_feeling', label: 'Sensaciones de la victoria',
    q: 'Vimos abrazos sinceros en el terreno al terminar el partido. ¿Se siente especial ganar así con este grupo?',
    toneHint: 'la unión tras la victoria' },
  { id: 'win_11', category: 'win_feeling', label: 'Sensaciones de la victoria',
    q: '¿Qué nota le pone del 1 al 10 al partido de hoy de {team} en esta victoria {score}?',
    toneHint: 'la evaluación del triunfo' },
  { id: 'win_12', category: 'win_feeling', label: 'Sensaciones de la victoria',
    q: 'El pitcheo y la ofensiva respondieron a la hora buena. ¿Es este el molde de béisbol que quiere ver todas las noches?',
    toneHint: 'el estilo de juego ganador' },
  { id: 'win_13', category: 'win_feeling', label: 'Sensaciones de la victoria',
    q: '¿Cuánto vale vencer a {oppShort} ({score}) considerando lo apretada que suele ser la tabla en LIDOM?',
    toneHint: 'el peso en la tabla' },
  { id: 'win_14', category: 'win_feeling', label: 'Sensaciones de la victoria',
    q: 'Después de una victoria tan redonda, ¿se celebra esta noche o ya están viendo video para mañana?',
    toneHint: 'disfrutar hoy y pensar en mañana' },

  // 3) Reacción tras derrota (12)
  { id: 'loss_01', category: 'loss_reaction', label: 'Lectura tras la derrota',
    q: 'Dirigente {manager}, derrota dolorosa {score} ante {opp}. ¿Dónde estuvo la diferencia principal en el terreno?',
    toneHint: 'la autopsia de esta derrota' },
  { id: 'loss_02', category: 'loss_reaction', label: 'Lectura tras la derrota',
    q: 'Se escapó el juego por {score} frente a {oppShort}. ¿Pesó más la falta de batazo oportuno o el comando desde la loma?',
    toneHint: 'los puntos a corregir' },
  { id: 'loss_03', category: 'loss_reaction', label: 'Lectura tras la derrota',
    q: '¿Qué le dice a la afición de {short} que se va con sabor amargo tras este {score}?',
    toneHint: 'dar la cara tras caer' },
  { id: 'loss_04', category: 'loss_reaction', label: 'Lectura tras la derrota',
    q: '¿Cree que {oppShort} ganó por mérito propio hoy o sienten en el dugout que ustedes dejaron ir el partido?',
    toneHint: 'mérito rival vs errores propios' },
  { id: 'loss_05', category: 'loss_reaction', label: 'Lectura tras la derrota',
    q: 'En derrotas cerradas como este {score}, ¿qué tan rápido hay que pasar la página en la pelota invernal?',
    toneHint: 'pasar la página rápido' },
  { id: 'loss_06', category: 'loss_reaction', label: 'Lectura tras la derrota',
    q: '¿Le preocupa el nivel de ejecución con corredores en posición anotadora tras lo visto hoy?',
    toneHint: 'el bateo situacional' },
  { id: 'loss_07', category: 'loss_reaction', label: 'Lectura tras la derrota',
    q: 'Hubo momentos donde {short} pudo empatar o irse arriba. ¿Faltó paciencia en el plato ante los relevistas de {oppShort}?',
    toneHint: 'disciplina en el cajón' },
  { id: 'loss_08', category: 'loss_reaction', label: 'Lectura tras la derrota',
    q: 'Cuando el pitcheo rival domina así, ¿qué charla rápida da usted al final del juego?',
    toneHint: 'el mensaje post-derrota' },
  { id: 'loss_09', category: 'loss_reaction', label: 'Lectura tras la derrota',
    q: '¿Habrá movimientos en el orden al bate mañana después de caer {score}?',
    toneHint: 'posibles ajustes de lineup' },
  { id: 'loss_10', category: 'loss_reaction', label: 'Lectura tras la derrota',
    q: '¿Siente que el cansancio del calendario empezó a notarse hoy ante {oppShort}?',
    toneHint: 'la carga física del plantel' },
  { id: 'loss_11', category: 'loss_reaction', label: 'Lectura tras la derrota',
    q: '¿Qué fue lo único rescatable que se lleva usted de este partido a pesar del {score}?',
    toneHint: 'rescatar lo positivo en la derrota' },
  { id: 'loss_12', category: 'loss_reaction', label: 'Lectura tras la derrota',
    q: '¿Cómo se evita que una derrota como la de hoy frente a {oppShort} deje secuelas en la confianza?',
    toneHint: 'proteger la confianza del grupo' },

  // 4) Buena racha del equipo (12)
  { id: 'good_01', category: 'good_streak', label: 'Buena racha en LIDOM',
    q: 'Ya suman {streak} victorias seguidas, dirigente {manager}. ¿Cuál ha sido el secreto de esta buena racha de {short}?',
    toneHint: 'la fórmula de esta racha positiva' },
  { id: 'good_02', category: 'good_streak', label: 'Buena racha en LIDOM',
    q: 'Con {streak} triunfos al hilo el equipo luce imparable. ¿Cómo mantiene los pies sobre la tierra en el clubhouse?',
    toneHint: 'humildad en medio de la racha' },
  { id: 'good_03', category: 'good_streak', label: 'Buena racha en LIDOM',
    q: 'En medio de esta racha de {streak} victorias, ¿siente que todo lo que toca el cuerpo técnico se convierte en oro?',
    toneHint: 'el buen momento del cuerpo técnico' },
  { id: 'good_04', category: 'good_streak', label: 'Buena racha en LIDOM',
    q: '¿Qué cambia en la rutina diaria de {team} cuando se encadenan {streak} triunfos seguidos?',
    toneHint: 'mantener la rutina ganadora' },
  { id: 'good_05', category: 'good_streak', label: 'Buena racha en LIDOM',
    q: 'Los rivales ya ven a {short} como el equipo más caliente de la liga con {streak} ganados. ¿Les gusta esa etiqueta?',
    toneHint: 'asumir el cartel de favorito' },
  { id: 'good_06', category: 'good_streak', label: 'Buena racha en LIDOM',
    q: 'Cuando un club entra en racha de {streak} victorias, hasta los peloteros de banca producen. ¿A qué lo atribuye?',
    toneHint: 'el aporte de todo el roster' },
  { id: 'good_07', category: 'good_streak', label: 'Buena racha en LIDOM',
    q: '¿Le da miedo que un exceso de confianza rompa esta bonita racha de {streak} triunfos?',
    toneHint: 'evitar la relajación' },
  { id: 'good_08', category: 'good_streak', label: 'Buena racha en LIDOM',
    q: '¿Qué parte del juego ha sido el motor principal de estas {streak} victorias al hilo: abridores, bullpen o bateo?',
    toneHint: 'el motor de la racha' },
  { id: 'good_09', category: 'good_streak', label: 'Buena racha en LIDOM',
    q: 'Se respira aire ganador en {short}. ¿Hasta dónde cree que puede estirarse esta seguidilla?',
    toneHint: 'la ambición del grupo' },
  { id: 'good_10', category: 'good_streak', label: 'Buena racha en LIDOM',
    q: 'Con {streak} ganados en fila, ¿se duerme más tranquilo como dirigente en LIDOM o la presión sigue igual?',
    toneHint: 'la presión aun ganando' },
  { id: 'good_11', category: 'good_streak', label: 'Buena racha en LIDOM',
    q: '¿Qué papel juegan los veteranos para que los jóvenes no se mareen en esta racha de {streak} victorias?',
    toneHint: 'liderazgo veterano en racha' },
  { id: 'good_12', category: 'good_streak', label: 'Buena racha en LIDOM',
    q: 'Si tuviera que resumir esta racha de {streak} triunfos de {team} en una sola palabra, ¿cuál elegiría?',
    toneHint: 'la palabra que define al equipo' },

  // 5) Mala racha del equipo (12)
  { id: 'bad_01', category: 'bad_streak', label: 'Mala racha y presión',
    q: 'Son ya {streak} derrotas consecutivas para {team}. ¿Cómo frena la sangría antes de que se complique la clasificación?',
    toneHint: 'frenar la mala racha' },
  { id: 'bad_02', category: 'bad_streak', label: 'Mala racha y presión',
    q: 'Dirigente {manager}, en rachas negativas de {streak} juegos pesa el bate y se encoge el brazo. ¿Qué está haciendo para quitarles tensión?',
    toneHint: 'quitarle presión al vestuario' },
  { id: 'bad_03', category: 'bad_streak', label: 'Mala racha y presión',
    q: 'La prensa y las redes ya hablan de crisis tras {streak} caídas seguidas. ¿Usted compra esa palabra o confía en un giro rápido?',
    toneHint: 'manejar el ruido externo' },
  { id: 'bad_04', category: 'bad_streak', label: 'Mala racha y presión',
    q: '¿Qué mensaje le manda a la directiva y a la fanaticada tras acumular {streak} derrotas al hilo?',
    toneHint: 'calmar las aguas' },
  { id: 'bad_05', category: 'bad_streak', label: 'Mala racha y presión',
    q: 'Con {streak} tropiezos seguidos, ¿es momento de sacudir el lineup o de respaldar a los titulares de confianza?',
    toneHint: 'sacudir vs respaldar' },
  { id: 'bad_06', category: 'bad_streak', label: 'Mala racha y presión',
    q: '¿Se siente usted respaldado por el vestuario en este bache de {streak} derrotas?',
    toneHint: 'la unidad en momentos duros' },
  { id: 'bad_07', category: 'bad_streak', label: 'Mala racha y presión',
    q: 'En LIDOM los torneos son cortos y {streak} derrotas pesan el doble. ¿Habrá reunión a puertas cerradas mañana?',
    toneHint: 'reacción interna inmediata' },
  { id: 'bad_08', category: 'bad_streak', label: 'Mala racha y presión',
    q: '¿Qué falla más en estas {streak} caídas: la cabeza, la ejecución o simplemente mala suerte con los batazos?',
    toneHint: 'diagnóstico del bache' },
  { id: 'bad_09', category: 'bad_streak', label: 'Mala racha y presión',
    q: '¿Ha pensado en pedir algún refuerzo o movimiento en el mercado si continúa esta racha de {streak} juegos?',
    toneHint: 'evaluar opciones externas' },
  { id: 'bad_10', category: 'bad_streak', label: 'Mala racha y presión',
    q: 'Cuando la racha llega a {streak} derrotas, ¿quién da la voz cantante en el camerino de {short}?',
    toneHint: 'voces de liderazgo' },
  { id: 'bad_11', category: 'bad_streak', label: 'Mala racha y presión',
    q: '¿Qué tan cerca siente que está {team} de romper este maleficio de {streak} derrotas?',
    toneHint: 'romper la racha mañana mismo' },
  { id: 'bad_12', category: 'bad_streak', label: 'Mala racha y presión',
    q: 'Dirigente, ¿siente que la presión de la silla caliente aumenta con estas {streak} derrotas seguidas?',
    toneHint: 'asumir la presión del cargo' },

  // 6) Ánimo del equipo en el momento (14)
  { id: 'mood_01', category: 'team_mood', label: 'Ánimo del clubhouse',
    q: 'Más allá de la pizarra ({score}), ¿cómo siente el ánimo del vestuario de {short} en este momento de la temporada?',
    toneHint: 'el pulso anímico del clubhouse' },
  { id: 'mood_02', category: 'team_mood', label: 'Ánimo del clubhouse',
    q: '¿Cómo está la química entre veteranos y novatos dentro de la cueva después de un partido como el de hoy?',
    toneHint: 'la química interna' },
  { id: 'mood_03', category: 'team_mood', label: 'Ánimo del clubhouse',
    q: 'Se comenta mucho sobre la vibra del camerino de {team}. ¿Diría que el grupo está enchufado o buscando chispa?',
    toneHint: 'la energía del camerino' },
  { id: 'mood_04', category: 'team_mood', label: 'Ánimo del clubhouse',
    q: '¿Qué pelotero siente usted que está levantando la moral del dugout cada noche en este tramo?',
    toneHint: 'el motor emocional del dugout' },
  { id: 'mood_05', category: 'team_mood', label: 'Ánimo del clubhouse',
    q: 'Cuando el juego se aprieta, ¿cómo responde emocionalmente este plantel de {short}?',
    toneHint: 'el carácter en momentos tensos' },
  { id: 'mood_06', category: 'team_mood', label: 'Ánimo del clubhouse',
    q: '¿Nota ansiedad en los jugadores jóvenes o ve al clubhouse tranquilo y enfocado?',
    toneHint: 'madurez emocional del roster' },
  { id: 'mood_07', category: 'team_mood', label: 'Ánimo del clubhouse',
    q: '¿Cómo maneja los egos y el ánimo de quienes quieren más turnos en un roster tan competitivo?',
    toneHint: 'gestión de roles y ánimo' },
  { id: 'mood_08', category: 'team_mood', label: 'Ánimo del clubhouse',
    q: '¿Cree que la moral actual de {team} es suficiente para pelear de tú a tú contra cualquiera en LIDOM?',
    toneHint: 'convicción competitiva' },
  { id: 'mood_09', category: 'team_mood', label: 'Ánimo del clubhouse',
    q: 'Después de este choque ante {oppShort}, ¿qué temperatura emocional dejó el partido en el camerino?',
    toneHint: 'el ambiente post-juego' },
  { id: 'mood_10', category: 'team_mood', label: 'Ánimo del clubhouse',
    q: '¿Qué hace su cuerpo técnico cuando siente que el ánimo del dugout baja un par de decibeles?',
    toneHint: 'levantar el ánimo del grupo' },
  { id: 'mood_11', category: 'team_mood', label: 'Ánimo del clubhouse',
    q: 'Vimos mucha comunicación en el dogout hoy. ¿Siente que este equipo ya encontró su verdadera voz?',
    toneHint: 'la comunicación en la cueva' },
  { id: 'mood_12', category: 'team_mood', label: 'Ánimo del clubhouse',
    q: '¿Está el camerino de {short} disfrutando la pelota o sintiendo el peso de la camiseta?',
    toneHint: 'disfrutar la presión de LIDOM' },
  { id: 'mood_13', category: 'team_mood', label: 'Ánimo del clubhouse',
    q: '¿Qué tan importante es mantener la armonía fuera del terreno para que los resultados salgan adentro?',
    toneHint: 'armonía y rendimiento' },
  { id: 'mood_14', category: 'team_mood', label: 'Ánimo del clubhouse',
    q: 'Si hoy entrara un cronista al vestuario sin avisar, ¿qué ambiente encontraría en {team}?',
    toneHint: 'la realidad puertas adentro' },

  // 7) Preguntas jocosas (14)
  { id: 'joc_01', category: 'jocosa', label: 'Pregunta jocosa · Dugout',
    q: 'Dirigente {manager}, en el dugout vimos un festejo bastante peculiar hoy. ¿Ya hay cábala oficial en {short} o todavía están ensayando el baile?',
    toneHint: 'la cábala y el buen humor del dugout' },
  { id: 'joc_02', category: 'jocosa', label: 'Pregunta jocosa · Clubhouse',
    q: 'Se rumora que el DJ del camerino de {team} subió el volumen hoy. ¿Usted aprueba la música o prefiere su merengue clásico?',
    toneHint: 'el ambiente musical del camerino' },
  { id: 'joc_03', category: 'jocosa', label: 'Pregunta jocosa · Pelota invernal',
    q: 'En el séptimo inning lo vimos tomando café con cara de pocos amigos. ¿Estaba fuerte el colado o era por el conteo del árbitro?',
    toneHint: 'el café del séptimo inning' },
  { id: 'joc_04', category: 'jocosa', label: 'Pregunta jocosa · Camerino',
    q: '¿Quién paga el pica-pollo o la cena del equipo después de una jornada como esta ante {oppShort}?',
    toneHint: 'la camaradería post-partido' },
  { id: 'joc_05', category: 'jocosa', label: 'Pregunta jocosa · Superstición',
    q: '¿Tiene usted alguna superstición rara de no pisar la raya de cal o usar la misma gorra cuando {short} está jugando bien?',
    toneHint: 'las cábalas beisboleras' },
  { id: 'joc_06', category: 'jocosa', label: 'Pregunta jocosa · Gradas',
    q: 'Un fanático detrás del dugout estuvo dirigiéndole el bullpen los últimos tres innings. ¿Le tomó algún consejo o lo dejó hablando solo?',
    toneHint: 'el calor del fanático dominicano' },
  { id: 'joc_07', category: 'jocosa', label: 'Pregunta jocosa · Dugout',
    q: 'Vimos a varios muchachos peleándose por la última funda de semillas de girasol en la cueva. ¿Controla eso el gerente o el mánager?',
    toneHint: 'las anécdotas de la cueva' },
  { id: 'joc_08', category: 'jocosa', label: 'Pregunta jocosa · Estadio',
    q: 'Con el ruido de los tambores y las cornetas hoy en el estadio, ¿escuchaban las señas o tocó leer labios?',
    toneHint: 'la fiesta en las gradas de LIDOM' },
  { id: 'joc_09', category: 'jocosa', label: 'Pregunta jocosa · Veteranos',
    q: '¿Quién es el pelotero más bromista de {team} ahora mismo y quién es el que nunca cae en los chistes?',
    toneHint: 'el buen humor del roster' },
  { id: 'joc_10', category: 'jocosa', label: 'Pregunta jocosa · Post-juego',
    q: 'Si su esposa o su familia le preguntan cómo estuvo el trabajo hoy después de este {score}, ¿qué les responde sin mentir?',
    toneHint: 'el lado humano del dirigente' },
  { id: 'joc_11', category: 'jocosa', label: 'Pregunta jocosa · Sabermetría',
    q: 'Aquí los muchachos de datos sacan tablas hasta de cuántas veces parpadea el pitcher. ¿Usted mira todo eso o manda el ojo clínico?',
    toneHint: 'datos modernos vs instinto clásico' },
  { id: 'joc_12', category: 'jocosa', label: 'Pregunta jocosa · Viaje',
    q: 'En la guagua de regreso con este grupo, ¿se habla de béisbol o se arma torneo de dominó desde que salen del estadio?',
    toneHint: 'la vida en la carretera LIDOM' },
  { id: 'joc_13', category: 'jocosa', label: 'Pregunta jocosa · Uniforme',
    q: '¿Es verdad que los jugadores rinden mejor cuando usan el uniforme alternativo o eso es puro cuento de los fanáticos?',
    toneHint: 'mitos del uniforme' },
  { id: 'joc_14', category: 'jocosa', label: 'Pregunta jocosa · Cierre',
    q: 'Dirigente, ¿qué quita más sueño en diciembre: el tráfico saliendo del estadio o decidir quién cierra la novena entrada?',
    toneHint: 'el humor en plena temporada' },

  // 8) Preguntas serias y tácticas (12)
  { id: 'ser_01', category: 'seria_tactica', label: 'Análisis serio y táctico',
    q: 'Dirigente {manager}, hablando en serio de cara a la tabla: ¿en qué aspecto puntual debe mejorar {team} desde mañana mismo?',
    toneHint: 'la mejora táctica inmediata' },
  { id: 'ser_02', category: 'seria_tactica', label: 'Análisis serio y táctico',
    q: 'El manejo del bullpen en LIDOM suele decidir campeonatos. ¿Siente que tiene definidos sus roles de séptimo, octavo y noveno inning?',
    toneHint: 'la estructura del bullpen' },
  { id: 'ser_03', category: 'seria_tactica', label: 'Análisis serio y táctico',
    q: '¿Qué tan exigente está siendo la directiva con los resultados inmediatos y cómo equilibra eso con el desarrollo de los jóvenes?',
    toneHint: 'equilibrar presente y futuro' },
  { id: 'ser_04', category: 'seria_tactica', label: 'Análisis serio y táctico',
    q: 'La defensa y el corrido de bases definen juegos cerrados. ¿Está satisfecho con la disciplina táctica que mostró {short} hoy?',
    toneHint: 'la disciplina táctica' },
  { id: 'ser_05', category: 'seria_tactica', label: 'Análisis serio y táctico',
    q: '¿Preocupa la carga de entradas acumuladas en su rotación abridora pensando en la recta decisiva del torneo?',
    toneHint: 'proteger la salud del pitcheo' },
  { id: 'ser_06', category: 'seria_tactica', label: 'Análisis serio y táctico',
    q: 'Frente a equipos contendores como {oppShort}, ¿cambia su libreto agresivo o muere con la misma filosofía?',
    toneHint: 'la filosofía frente a contendores' },
  { id: 'ser_07', category: 'seria_tactica', label: 'Análisis serio y táctico',
    q: '¿Qué peso real tienen las métricas avanzadas en sus decisiones dentro del juego frente a la corazonada del dugout?',
    toneHint: 'analítica y criterio humano' },
  { id: 'ser_08', category: 'seria_tactica', label: 'Análisis serio y táctico',
    q: 'El público pide resultados cada noche. ¿Cómo protege usted al grupo de la ansiedad por los standings diarios?',
    toneHint: 'enfoque proceso vs tabla' },
  { id: 'ser_09', category: 'seria_tactica', label: 'Análisis serio y táctico',
    q: '¿Cree que la profundidad actual de la banca le da margen suficiente para maniobrar en los innings finales?',
    toneHint: 'profundidad de la banca' },
  { id: 'ser_10', category: 'seria_tactica', label: 'Análisis serio y táctico',
    q: 'Cuando un plan de juego no sale como se preparó en la reunión previa, ¿qué tan rápido reacciona el staff?',
    toneHint: 'capacidad de ajuste en vivo' },
  { id: 'ser_11', category: 'seria_tactica', label: 'Análisis serio y táctico',
    q: '¿Qué estándar de exigencia se ha puesto usted personalmente para esta campaña con {team}?',
    toneHint: 'la meta del dirigente' },
  { id: 'ser_12', category: 'seria_tactica', label: 'Análisis serio y táctico',
    q: 'De cara a los próximos diez partidos, ¿veremos rotaciones constantes para cuidar piernas o irá con su cuadro de gala?',
    toneHint: 'planificación de cargas' },

  // 9) Variantes para disparadores específicos (10)
  { id: 'ctx_benched_01', category: 'benched_star', label: 'Estrella sentada en la banca',
    q: 'Dirigente, llamó mucho la atención en el clubhouse y en las gradas que {player} no viera acción hoy ante {oppShort}. ¿Se debe a descanso programado o a una decisión táctica?',
    toneHint: 'el descanso de esa figura' },
  { id: 'ctx_benched_02', category: 'benched_star', label: 'Estrella sentada en la banca',
    q: '¿Por qué quedó en la banca {player} durante todo el partido frente a {oppShort}? ¿Está al 100% físicamente o buscaba otro emparejamiento?',
    toneHint: 'la rotación del lineup' },
  { id: 'ctx_benched_03', category: 'benched_star', label: 'Estrella sentada en la banca',
    q: 'Muchos fanáticos preguntan en redes por qué {player} no tomó ni un turno hoy. ¿Fue manejo de carga pensando en la semana?',
    toneHint: 'proteger la carga del jugador' },
  { id: 'ctx_comeback_win', category: 'comeback_9th', label: 'Remontada épica en el 9no',
    q: 'Dirigente {manager}, ¡vaya remontada en la novena entrada para vencer {score} a {opp}! ¿Qué se dijo en el dugout antes de ese rally?',
    toneHint: 'la remontada del noveno' },
  { id: 'ctx_comeback_loss', category: 'comeback_9th', label: 'Dura derrota en el 9no inning',
    q: 'Dirigente, {opp} les arrebató el partido en el noveno inning ({score}) luego de ir abajo. ¿Qué falló en el cierre?',
    toneHint: 'el cierre del noveno inning' },
  { id: 'ctx_tired_01', category: 'tired_pitcher', label: 'Decisión polémica de pitcheo',
    q: 'Dirigente {manager}, vimos a {player} extender su labor hasta quedar al límite antes del relevo. ¿Por qué decidió dejarlo en el montículo?',
    toneHint: 'la extensión en la lomita' },
  { id: 'ctx_tired_02', category: 'tired_pitcher', label: 'Decisión polémica de pitcheo',
    q: '¿Confió demasiado en el brazo de {player} cuando ya mostraba señales de fatiga ante {oppShort}?',
    toneHint: 'la lectura de fatiga del lanzador' },
  { id: 'ctx_rivalry_win', category: 'rivalry_classic', label: 'Clásico LIDOM',
    q: 'Dirigente {manager}, victoria de alto voltaje {score} frente a {opp} en un clásico que paraliza el país. ¿Qué mensaje manda este triunfo al resto de la liga?',
    toneHint: 'ganar el clásico' },
  { id: 'ctx_rivalry_loss', category: 'rivalry_classic', label: 'Clásico LIDOM',
    q: 'Dirigente {manager}, caer {score} ante {opp} en un clásico siempre pesa doble en la fanaticada. ¿Cómo responde el equipo mañana?',
    toneHint: 'la respuesta tras caer en el clásico' },
  { id: 'ctx_streak3_loss', category: 'losing_streak_3', label: 'Racha adversa',
    q: 'Dirigente {manager}, ya son {streak} derrotas al hilo para {team} tras caer {score} ante {oppShort}. ¿Cómo evita que cunda el desespero en el vestuario?',
    toneHint: 'mantener la calma en racha adversa' }
]);

export const POSTGAME_QUESTION_BANK = QUESTION_TEMPLATES;

export function buildAdaptedOptionsForQuestion(entry, ctx){
  const ownName = ctx.ownName;
  const ownShort = ctx.ownShort;
  const oppShort = ctx.oppShort;
  const managerName = ctx.managerName;
  const playerRef = ctx.mentionedPlayerName || 'el grupo';
  const topic = entry.toneHint || 'lo ocurrido hoy';
  const inn = ctx.keyInningLabel;
  const sc = `${ctx.ownRuns}–${ctx.oppRuns}`;
  const st = ctx.streakCount;
  const cat = entry.category;

  const byCategory = {
    jocosa: [
      {
        id: 'autocritica', personality: 'Seguir la broma con clase', tone: 'Cercanía', badge: 'Buen humor',
        label: 'Responder entre risas pero manteniendo el enfoque en la pelota',
        quote: `Ja, ja, ja, en ${ownShort} siempre hay espacio para reírnos un poco de ${topic}, pero cuando se canta playball todo el mundo se pone serio.`,
        headline: `${managerName} saca risas en rueda de prensa al hablar de ${topic}`,
        socialSummary: `respondió con simpatía y buen humor sobre ${topic}.`,
        effects: { playerMorale: 0, clubhouseMorale: 3, boardDelta: 1, fansDelta: 4, mediaDelta: 4 }
      },
      {
        id: 'respaldar_jugador', personality: 'Elogiar ambiente del camerino', tone: 'Camaradería', badge: 'Buen ambiente',
        label: `Destacar lo sano que está el vestuario de ${ownShort}`,
        quote: `Ese relajo sano es parte de la pelota invernal. Me encanta ver a los muchachos de ${ownShort} unidos y disfrutando ${topic} dentro del camerino.`,
        headline: `${managerName} celebra la camaradería de ${ownShort} tras el partido`,
        socialSummary: `elogió la unión y la alegría del vestuario de ${ownShort}.`,
        effects: { playerMorale: 0, clubhouseMorale: 4, boardDelta: 0, fansDelta: 3, mediaDelta: 2 }
      },
      {
        id: 'criticar_arbitro', personality: 'Soltar anécdota del dugout', tone: 'Pícaro', badge: 'Anécdota',
        label: `Contar una ocurrencia del camerino sobre ${topic}`,
        quote: `Si les cuento todo lo que pasa en esa cueva con ${topic} no terminamos hoy... pero mientras sigamos compitiendo así, ¡que siga el vacilón!`,
        headline: `¡Viral en LIDOM! ${managerName} suelta anécdota sobre ${topic}`,
        socialSummary: `dejó una frase divertida sobre ${topic} que encendió las redes.`,
        effects: { playerMorale: 0, clubhouseMorale: 3, boardDelta: 0, fansDelta: 5, mediaDelta: 6 }
      },
      {
        id: 'exigir_intensidad', personality: 'Poner límite con humor', tone: 'Firme', badge: 'Disciplina',
        label: 'Aclarar que fuera de la raya vale el chiste, pero adentro manda el trabajo',
        quote: `Está bueno el relajo con ${topic}, pero en ${ownName} primero se gana en el terreno y después celebramos lo que quieran en la cueva.`,
        headline: `${managerName} marca la línea en ${ownShort}: «Primero se gana en el terreno»`,
        socialSummary: `puso orden con una sonrisa al comentar ${topic}.`,
        effects: { playerMorale: 0, clubhouseMorale: -1, boardDelta: 3, fansDelta: 3, mediaDelta: 3 }
      }
    ],
    inning_key: [
      {
        id: 'autocritica', personality: 'Lectura táctica del inning', tone: 'Análisis', badge: 'Autocrítica',
        label: `Explicar lo que viste en el ${inn}mo inning y qué ajustarías`,
        quote: `Ese ${inn}mo inning (${ctx.keyInningRuns} carreras) nos puso a prueba en ${topic}. Como staff ya anotamos un par de ajustes para la próxima serie vs ${oppShort}.`,
        headline: `${managerName} desmenuza el clave ${inn}mo inning ante ${oppShort}`,
        socialSummary: `analizó con detalle táctico lo ocurrido en el ${inn}mo inning.`,
        effects: { playerMorale: 0, clubhouseMorale: 2, boardDelta: 2, fansDelta: 2, mediaDelta: 4 }
      },
      {
        id: 'respaldar_jugador', personality: 'Destacar ejecución de los peloteros', tone: 'Respaldo', badge: 'Respaldo',
        label: `Darle crédito a los peloteros por responder en el ${inn}mo episodio`,
        quote: `En el ${inn}mo inning los muchachos no bajaron la guardia y ejecutaron pitcheo a pitcheo. El crédito de ${topic} es todo del grupo.`,
        headline: `${managerName} aplaude la respuesta del plantel en el ${inn}mo inning`,
        socialSummary: `elogió a sus jugadores por la ejecución en la entrada clave.`,
        effects: { playerMorale: 0, clubhouseMorale: 4, boardDelta: 0, fansDelta: 3, mediaDelta: 2 }
      },
      {
        id: 'criticar_arbitro', personality: 'Señalar detalles del inning', tone: 'Firmeza', badge: 'Polémica',
        label: `Cuestionar una llamada apretada que pesó en el ${inn}mo inning`,
        quote: `Ese ${inn}mo inning cambió por un par de pitcheos milimétricos que no nos cantaron. Aun así, ${ownShort} peleó hasta el último out.`,
        headline: `${managerName} apunta a un pitcheo clave en el ${inn}mo inning vs ${oppShort}`,
        socialSummary: `señaló lo apretado que estuvo el arbitraje en la entrada decisiva.`,
        effects: { playerMorale: 0, clubhouseMorale: 2, boardDelta: -2, fansDelta: 4, mediaDelta: 6 }
      },
      {
        id: 'exigir_intensidad', personality: 'Exigir cierre implacable', tone: 'Mano dura', badge: 'Exigencia',
        label: `Pedir mayor concentración en entradas calientes como la ${inn}ta`,
        quote: `No podemos regalar ni un centímetro en episodios así. En ${ownShort} tenemos que ejecutar los fundamentos desde el primer pitcheo de cada entrada.`,
        headline: `${managerName} exige cero concesiones en innings clave`,
        socialSummary: `pidió máxima concentración en las entradas decisivas.`,
        effects: { playerMorale: 0, clubhouseMorale: -2, boardDelta: 4, fansDelta: 3, mediaDelta: 3 }
      }
    ],
    win_feeling: [
      {
        id: 'autocritica', personality: 'Alegría mesurada y autocrítica', tone: 'Equilibrio', badge: 'Mesura',
        label: 'Disfrutar el triunfo pero recordar que el torneo es largo',
        quote: `Ganar ${sc} frente a ${oppShort} siempre sabe bien, pero mañana hay otro juego y toca seguir puliendo detalles desde el dugout.`,
        headline: `${managerName} mantiene los pies en la tierra tras vencer ${sc} a ${oppShort}`,
        socialSummary: `celebró el triunfo ${sc} con mesura y enfoque en el próximo juego.`,
        effects: { playerMorale: 0, clubhouseMorale: 2, boardDelta: 3, fansDelta: 3, mediaDelta: 3 }
      },
      {
        id: 'respaldar_jugador', personality: 'Dedicar triunfo al vestuario y afición', tone: 'Orgullo', badge: 'Orgullo',
        label: 'Agradecer la entrega del vestuario y el apoyo de la fanaticada',
        quote: `Se siente increíble ganar así con este grupo. Este triunfo ${sc} es para nuestra fanaticada y para cada pelotero de ${ownShort} que se faja diario.`,
        headline: `${managerName} dedica la victoria ${sc}: «Este grupo se faja cada noche»`,
        socialSummary: `dedicó el triunfo ${sc} al vestuario y a la fanaticada de ${ownShort}.`,
        effects: { playerMorale: 0, clubhouseMorale: 4, boardDelta: 1, fansDelta: 5, mediaDelta: 3 }
      },
      {
        id: 'criticar_arbitro', personality: 'Mensaje directo a la liga', tone: 'Ambición', badge: 'Declaración',
        label: 'Mandar un aviso competitivo al resto de la LIDOM',
        quote: `Que tome nota la liga: cuando ${ownShort} juega su béisbol como hoy (${sc}), podemos ganarle a cualquiera en cualquier estadio del país.`,
        headline: `¡Aviso a la LIDOM! ${managerName}: «Cuando jugamos así podemos vencer a cualquiera»`,
        socialSummary: `lanzó un mensaje ambicioso a toda la liga tras ganar ${sc}.`,
        effects: { playerMorale: 0, clubhouseMorale: 3, boardDelta: 1, fansDelta: 6, mediaDelta: 6 }
      },
      {
        id: 'exigir_intensidad', personality: 'No conformarse con un triunfo', tone: 'Exigencia', badge: 'Hambre',
        label: 'Dejar claro que un triunfo no relaja el estándar del club',
        quote: `Celebramos hoy el ${sc}, pero mañana quiero la misma hambre desde la práctica de bateo. En ${ownName} no nos conformamos con ganar un partido.`,
        headline: `${managerName} no baja la guardia tras el ${sc}: «Mañana quiero la misma hambre»`,
        socialSummary: `exigió mantener la intensidad pese a la victoria ${sc}.`,
        effects: { playerMorale: 0, clubhouseMorale: -1, boardDelta: 4, fansDelta: 4, mediaDelta: 3 }
      }
    ],
    loss_reaction: [
      {
        id: 'autocritica', personality: 'Asumir la derrota de frente', tone: 'Autocrítica', badge: 'Autocrítica',
        label: `Asumir responsabilidad por caer ${sc} ante ${oppShort}`,
        quote: `Duele caer ${sc}, pero el primer responsable soy yo. Toca revisar el video esta misma noche y corregir lo que nos faltó para ganar.`,
        headline: `${managerName} da la cara tras caer ${sc}: «El primer responsable soy yo»`,
        socialSummary: `asumió la derrota ${sc} ante ${oppShort} con autocrítica.`,
        effects: { playerMorale: 0, clubhouseMorale: 2, boardDelta: 2, fansDelta: 2, mediaDelta: 4 }
      },
      {
        id: 'respaldar_jugador', personality: 'Proteger la confianza del grupo', tone: 'Respaldo', badge: 'Respaldo',
        label: 'Pasar la página rápido y respaldar al vestuario',
        quote: `En pelota invernal no hay tiempo para lamentarse por un ${sc}. Confío plenamente en este roster de ${ownShort} y mañana salimos a empatar la serie.`,
        headline: `${managerName} pasa la página tras el ${sc}: «Confío plenamente en este roster»`,
        socialSummary: `blindó la confianza de ${ownShort} tras la derrota ${sc}.`,
        effects: { playerMorale: 0, clubhouseMorale: 4, boardDelta: -1, fansDelta: 1, mediaDelta: 2 }
      },
      {
        id: 'criticar_arbitro', personality: 'Señalar detalles del partido', tone: 'Tensión', badge: 'Frustración',
        label: `Reconocer que hubo jugadas y pitcheos apretados que inclinaron el ${sc}`,
        quote: `Fue un juego cerrado que se definió por detalles y un par de conteos bien apretados en contra. Duele perder así, pero no nos vamos a rendir.`,
        headline: `${managerName} lamenta los detalles apretados en la derrota ${sc} vs ${oppShort}`,
        socialSummary: `mostró frustración contenida por cómo se escapó el choque ${sc}.`,
        effects: { playerMorale: 0, clubhouseMorale: 1, boardDelta: -2, fansDelta: 3, mediaDelta: 5 }
      },
      {
        id: 'exigir_intensidad', personality: 'Apretar tuercas tras caer', tone: 'Mano dura', badge: 'Exigencia',
        label: 'Exigir mejor ejecución ofensiva y en la loma desde mañana',
        quote: `No podemos regalar turnos ni pitcheos como hoy. En ${ownShort} cada jugador sabe que tiene que dar un extra si queremos pelear arriba.`,
        headline: `${managerName} aprieta tuercas tras caer ${sc}: «Hay que dar un extra desde mañana»`,
        socialSummary: `exigió respuesta inmediata y mayor ejecución tras caer ${sc}.`,
        effects: { playerMorale: 0, clubhouseMorale: -2, boardDelta: 4, fansDelta: 3, mediaDelta: 3 }
      }
    ],
    good_streak: [
      {
        id: 'autocritica', personality: 'Humildad en plena racha', tone: 'Enfoque', badge: 'Humildad',
        label: `Mantener la calma pese a sumar ${st} victorias seguidas`,
        quote: `Llevar ${st} triunfos al hilo es bonito, pero en LIDOM todo cambia en una semana. Seguimos partido a partido sin mirar demasiado la tabla.`,
        headline: `${managerName} pide calma pese a la racha de ${st} victorias de ${ownShort}`,
        socialSummary: `mantuvo los pies sobre la tierra en medio de la racha de ${st} triunfos.`,
        effects: { playerMorale: 0, clubhouseMorale: 2, boardDelta: 3, fansDelta: 3, mediaDelta: 3 }
      },
      {
        id: 'respaldar_jugador', personality: 'Dar todo el crédito al vestuario', tone: 'Unión', badge: 'Vestuario',
        label: `Atribuir estas ${st} victorias al trabajo colectivo del grupo`,
        quote: `El secreto de estas ${st} victorias está en la armonía del clubhouse: el que entra desde la banca responde igual que el titular.`,
        headline: `${managerName}: «El secreto de estas ${st} victorias es la unión del clubhouse»`,
        socialSummary: `destacó el trabajo colectivo detrás de la racha de ${st} triunfos.`,
        effects: { playerMorale: 0, clubhouseMorale: 4, boardDelta: 1, fansDelta: 4, mediaDelta: 2 }
      },
      {
        id: 'criticar_arbitro', personality: 'Sacar pecho por el momento', tone: 'Confianza', badge: 'En llamas',
        label: 'Reconocer que el equipo vive un gran momento competitivo',
        quote: `Son ${st} al hilo y el equipo se siente con una confianza enorme. Cuando ${ownShort} agarra este ritmo, es muy difícil frenarnos.`,
        headline: `¡${ownShort} encendido! ${managerName}: «Con este ritmo es difícil frenarnos»`,
        socialSummary: `sacó pecho por la seguidilla de ${st} victorias consecutivas.`,
        effects: { playerMorale: 0, clubhouseMorale: 3, boardDelta: 1, fansDelta: 6, mediaDelta: 5 }
      },
      {
        id: 'exigir_intensidad', personality: 'Evitar relajación', tone: 'Exigencia', badge: 'Sin relajo',
        label: 'Advertir que no tolerará exceso de confianza en la racha',
        quote: `Llevamos ${st} ganados, pero en ${ownName} nadie se puede dormir. La misma intensidad de la primera entrada la quiero todos los días.`,
        headline: `${managerName} frena cualquier exceso de confianza pese a las ${st} al hilo`,
        socialSummary: `advirtió que no habrá relajación pese a la buena racha.`,
        effects: { playerMorale: 0, clubhouseMorale: -1, boardDelta: 4, fansDelta: 3, mediaDelta: 3 }
      }
    ],
    bad_streak: [
      {
        id: 'autocritica', personality: 'Asumir el bache con serenidad', tone: 'Autocrítica', badge: 'Serenidad',
        label: `Dar la cara por la racha de ${st} derrotas sin perder el norte`,
        quote: `Son ${st} derrotas seguidas y el responsable de buscar soluciones soy yo. Vamos a hacer ajustes tácticos puntuales para cortar esto mañana mismo.`,
        headline: `${managerName} asume el bache de ${st} derrotas: «Mañana empezamos a revertirlo»`,
        socialSummary: `dio la cara con serenidad en medio de la racha de ${st} derrotas.`,
        effects: { playerMorale: 0, clubhouseMorale: 2, boardDelta: 2, fansDelta: 2, mediaDelta: 4 }
      },
      {
        id: 'respaldar_jugador', personality: 'Blindar al grupo en la tormenta', tone: 'Respaldo', badge: 'Cierre de filas',
        label: 'Quitarle presión al vestuario y defender el esfuerzo del plantel',
        quote: `Cuando vienen ${st} tropiezos al hilo la presión sube, pero este vestuario trabaja como nadie. Voy a muerte con mis peloteros para salir de esto juntos.`,
        headline: `${managerName} blinda a ${ownShort} tras ${st} caídas: «Voy a muerte con mis peloteros»`,
        socialSummary: `cerró filas con su plantel para quitar presión en la mala racha.`,
        effects: { playerMorale: 0, clubhouseMorale: 4, boardDelta: -1, fansDelta: 1, mediaDelta: 2 }
      },
      {
        id: 'criticar_arbitro', personality: 'Rechazar la palabra crisis', tone: 'Firmeza', badge: 'Firmeza',
        label: 'Cortar los rumores de crisis y pedir paciencia a la prensa',
        quote: `Aquí nadie habla de crisis. En LIDOM una buena semana te cambia la tabla; con un par de batazos oportunos ${ownShort} vuelve a pelear arriba.`,
        headline: `${managerName} frena los rumores de crisis tras ${st} derrotas`,
        socialSummary: `rechazó la etiqueta de crisis y defendió la pelea en la tabla.`,
        effects: { playerMorale: 0, clubhouseMorale: 2, boardDelta: -2, fansDelta: 3, mediaDelta: 6 }
      },
      {
        id: 'exigir_intensidad', personality: 'Sacudir el vestuario', tone: 'Mano dura', badge: 'Sacudida',
        label: 'Anunciar cambios en el lineup y exigir reacción inmediata',
        quote: `No podemos normalizar ${st} derrotas seguidas. Mañana habrá ajustes en el orden al bate y quien entre al terreno tiene que dejar el alma.`,
        headline: `¡Habrá sacudida en ${ownShort}! ${managerName} exige reacción inmediata`,
        socialSummary: `anunció ajustes urgentes tras acumular ${st} derrotas seguidas.`,
        effects: { playerMorale: 0, clubhouseMorale: -3, boardDelta: 4, fansDelta: 4, mediaDelta: 4 }
      }
    ],
    team_mood: [
      {
        id: 'autocritica', personality: 'Lectura honesta del camerino', tone: 'Equilibrio', badge: 'Honestidad',
        label: 'Describir el pulso real del grupo y cómo mantenerlo estable',
        quote: `El vestuario de ${ownShort} está enfocado. Hay autocrítica cuando toca y ganas de competir; mi trabajo es mantener esa balanza estable toda la campaña.`,
        headline: `${managerName} radiografía el ánimo de ${ownShort}: «Veo un grupo enfocado»`,
        socialSummary: `compartió una lectura honesta sobre el estado anímico del clubhouse.`,
        effects: { playerMorale: 0, clubhouseMorale: 2, boardDelta: 2, fansDelta: 2, mediaDelta: 3 }
      },
      {
        id: 'respaldar_jugador', personality: 'Elogiar la química interna', tone: 'Unión', badge: 'Química',
        label: 'Resaltar la hermandad entre veteranos y jóvenes',
        quote: `La vibra allá adentro es de familia. Los veteranos arropan a los jóvenes y todos reman hacia el mismo lado en ${ownShort}.`,
        headline: `${managerName} destaca la hermandad en la cueva de ${ownShort}`,
        socialSummary: `elogió la química entre veteranos y jóvenes en ${ownShort}.`,
        effects: { playerMorale: 0, clubhouseMorale: 4, boardDelta: 1, fansDelta: 4, mediaDelta: 2 }
      },
      {
        id: 'criticar_arbitro', personality: 'Defender la privacidad del vestuario', tone: 'Firmeza', badge: 'Privacidad',
        label: 'Aclarar que el ambiente interno se maneja puertas adentro',
        quote: `Lo que se conversa en nuestro vestuario se queda en nuestro vestuario. Solo les aseguro que ${ownShort} tiene hambre de ganar.`,
        headline: `${managerName} protege el camerino: «Lo nuestro se queda puertas adentro»`,
        socialSummary: `protegió la privacidad del clubhouse frente a la prensa.`,
        effects: { playerMorale: 0, clubhouseMorale: 2, boardDelta: 0, fansDelta: 3, mediaDelta: 5 }
      },
      {
        id: 'exigir_intensidad', personality: 'Pedir mentalidad ganadora', tone: 'Exigencia', badge: 'Mentalidad',
        label: 'Recordar que el buen ánimo solo sirve si se traduce en victorias',
        quote: `Es importante llevarse bien, pero en ${ownName} la verdadera alegría llega cuando se gana en el terreno y se compite cada inning.`,
        headline: `${managerName}: «En ${ownShort} la alegría real llega compitiendo cada inning»`,
        socialSummary: `pidió convertir el buen ambiente del dugout en resultados.`,
        effects: { playerMorale: 0, clubhouseMorale: -1, boardDelta: 3, fansDelta: 3, mediaDelta: 3 }
      }
    ],
    seria_tactica: [
      {
        id: 'autocritica', personality: 'Análisis estratégico profundo', tone: 'Táctica', badge: 'Estrategia',
        label: `Explicar el plan del cuerpo técnico respecto a ${topic}`,
        quote: `Sobre ${topic}, evaluamos los números y las cargas a diario con el staff. Sabemos exactamente dónde ajustar para llegar fuertes a diciembre y enero.`,
        headline: `${managerName} detalla el plan estratégico de ${ownShort} sobre ${topic}`,
        socialSummary: `explicó con rigor táctico el enfoque del cuerpo técnico.`,
        effects: { playerMorale: 0, clubhouseMorale: 1, boardDelta: 3, fansDelta: 2, mediaDelta: 4 }
      },
      {
        id: 'respaldar_jugador', personality: 'Confiar en la profundidad del roster', tone: 'Respaldo', badge: 'Roster',
        label: 'Respaldar a los peloteros que ejecutan el plan táctico',
        quote: `Tenemos el talento y la profundidad para responder en ${topic}. Confío en cada brazo del bullpen y en cada bate del roster.`,
        headline: `${managerName} respalda la profundidad de ${ownShort} de cara al tramo clave`,
        socialSummary: `mostró plena confianza en la profundidad del plantel.`,
        effects: { playerMorale: 0, clubhouseMorale: 3, boardDelta: 1, fansDelta: 3, mediaDelta: 2 }
      },
      {
        id: 'criticar_arbitro', personality: 'Defender criterio del dugout', tone: 'Firmeza', badge: 'Criterio',
        label: 'Marcar postura sobre las decisiones tácticas del cuerpo técnico',
        quote: `Las decisiones sobre ${topic} se toman con información completa del clubhouse, no por lo que se opine desde afuera. Morimos con nuestro libreto.`,
        headline: `${managerName} defiende su libreto táctico: «Morimos con nuestro plan»`,
        socialSummary: `defendió con firmeza las decisiones tácticas del staff.`,
        effects: { playerMorale: 0, clubhouseMorale: 2, boardDelta: -1, fansDelta: 4, mediaDelta: 5 }
      },
      {
        id: 'exigir_intensidad', personality: 'Fijar estándar de campeonato', tone: 'Exigencia', badge: 'Estándar',
        label: 'Fijar la meta de clasificar y pelear la corona LIDOM',
        quote: `En ${ownName} la vara siempre está en el campeonato. Quien vista esta camiseta sabe la exigencia diaria que conlleva.`,
        headline: `${managerName} fija la vara alta en ${ownShort}: «La meta es el campeonato»`,
        socialSummary: `reafirmó el estándar de campeonato en ${ownShort}.`,
        effects: { playerMorale: 0, clubhouseMorale: -1, boardDelta: 4, fansDelta: 5, mediaDelta: 3 }
      }
    ]
  };

  if(byCategory[cat]) return byCategory[cat];

  // Fallback para disparadores especiales (tired_pitcher, comeback_9th, rivalry_classic, losing_streak_3)
  return [
    {
      id: 'autocritica', personality: 'Autocrítica', tone: 'Responsabilidad', badge: 'Autocrítica',
      label: `Asumir la responsabilidad táctica sobre ${topic}`,
      quote: ctx.won
        ? `Ganamos ${sc}, pero en ${topic} me toca revisar primero lo que pudimos manejar mejor desde el dugout.`
        : `Sobre ${topic}, la responsabilidad principal es mía. Toca corregir de inmediato en ${ownShort}.`,
      headline: `${managerName} hace autocrítica sobre ${topic} ante ${oppShort}`,
      socialSummary: `asumió la responsabilidad táctica al hablar de ${topic}.`,
      effects: { playerMorale: ctx.mentionedPlayerUid ? 3 : 0, clubhouseMorale: 2, boardDelta: 2, fansDelta: 2, mediaDelta: 4 }
    },
    {
      id: 'respaldar_jugador', personality: 'Respaldar al jugador', tone: 'Blindar el vestuario', badge: 'Respaldo',
      label: ctx.mentionedPlayerName ? `Respaldar públicamente a ${ctx.mentionedPlayerName}` : 'Respaldar al vestuario',
      quote: ctx.mentionedPlayerName
        ? `Respaldo al 100% a ${ctx.mentionedPlayerName}. Confiamos plenamente en lo que aporta a ${ownShort}.`
        : `Voy a defender a mis peloteros siempre; este vestuario se entrega en cada inning.`,
      headline: `${managerName} blinda a ${playerRef} tras el choque ante ${oppShort}`,
      socialSummary: `respaldó abiertamente a ${playerRef} en rueda de prensa.`,
      effects: { playerMorale: ctx.mentionedPlayerUid ? 7 : 0, clubhouseMorale: 4, boardDelta: -1, fansDelta: ctx.won ? 3 : 0, mediaDelta: 2 }
    },
    {
      id: 'criticar_arbitro', personality: 'Respuesta firme', tone: 'Firmeza mediática', badge: 'Firmeza',
      label: `Fijar postura firme sobre ${topic}`,
      quote: `Cada partido en LIDOM se pelea hasta el último out. En ${ownShort} defendemos nuestro trabajo con carácter frente a cualquier rival.`,
      headline: `¡Titular caliente! ${managerName} fija postura firme sobre ${topic}`,
      socialSummary: `fijó una postura firme sobre ${topic} ante ${oppShort}.`,
      effects: { playerMorale: ctx.mentionedPlayerUid ? 2 : 0, clubhouseMorale: 2, boardDelta: -2, fansDelta: 5, mediaDelta: 6 }
    },
    {
      id: 'exigir_intensidad', personality: 'Exigir más intensidad', tone: 'Mano dura', badge: 'Exigencia',
      label: `Exigir máxima intensidad respecto a ${topic}`,
      quote: `En ${ownShort} nadie puede relajarse; exijo enfoque total desde el primer lanzamiento de mañana.`,
      headline: `${managerName} exige máxima intensidad en ${ownName}`,
      socialSummary: `pidió máxima entrega e intensidad al plantel de ${ownShort}.`,
      effects: { playerMorale: ctx.mentionedPlayerUid ? -4 : 0, clubhouseMorale: -2, boardDelta: 4, fansDelta: 4, mediaDelta: 3 }
    }
  ];
}

export function formatBankQuestion(entry, ctx){
  return {
    questionId: entry.id,
    category: entry.category,
    triggerLabel: entry.label,
    question: pickText(entry.q, ctx),
    options: buildAdaptedOptionsForQuestion(entry, ctx)
  };
}
