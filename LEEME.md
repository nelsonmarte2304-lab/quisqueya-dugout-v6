# Quisqueya Dugout V6 — Bloque 17.4

Abre `iniciar_quisqueya.bat` desde la carpeta extraída para entrar en la vista del jugador. En **Ajustes** puedes modificar la simulación de tu carrera. **Mis carreras** conserva los controles para importar, exportar y recuperar tus guardados.

## Calendario estilo Football Manager, Prensa y Cambios IA (B14.11)

- **Reloj diario y avance estilo Football Manager:** la barra superior muestra la fecha actual, una tira semanal de 7 días (partidos, descansos de lunes/jueves, feriados y postemporada) y el botón **Continuar ▶**. El calendario avanza día por día en estricto orden cronológico sin permitir jugar jornadas futuras salteadas, y al completar tu partido del día se cierran también los demás juegos de esa fecha.
- **Sitio de prensa y Sala de Rueda de Prensa:** sigue la **Mesa de Rumores de Cambio**, el **Cable Oficial de Transacciones** y ofrece ruedas de prensa con impacto en fanaticada, dugout y medios.
- **Intercambios autónomos IA ↔ IA:** durante la serie regular, las franquicias rivales negocian y cierran traspasos entre sí respetando nómina, OVR oficial y profundidad posicional.

Para acceder al laboratorio, a Integridad o a las referencias técnicas, ejecuta `iniciar_quisqueya.bat --desarrollo` con el servidor anterior cerrado. Si el juego ya está abierto, agrega `&modo=desarrollo` a la dirección del navegador. Ambos modos usan el mismo puerto y conservan el acceso a tus carreras. El laboratorio tiene su propio guardado.

## Play by Play

Entra desde el menú de temporada, el Centro de mando o el Calendario. En la serie regular puedes elegir un partido pendiente de tu franquicia. En los desempates, el Round Robin y la Serie Final puedes dirigir el siguiente juego habilitado si participa tu equipo. Al completar un juego del Round Robin, se simula el otro partido de la jornada y se guardan ambos resultados.

Al bate puedes cambiar el enfoque, ordenar un robo de segunda o tercera y usar un bateador o corredor emergente. A la defensa puedes elegir el pitcheo y la zona, traer un relevista disponible y sustituir a un defensor. El banco usa el roster diario. El suplente debe cubrir el mismo puesto y queda en el turno del jugador sustituido. Los jugadores retirados no pueden volver al juego.

El relevo manual se habilita entre turnos tras tres bateadores o al completar media entrada. Si diriges jugada a jugada, tú decides cuándo ordenar los robos y relevos de tu equipo. El rival sigue jugando con su dirigente automático. En **Avanzar más rápido** puedes completar media entrada o delegar todo el resto del juego.

La narración escrita usa expresiones del béisbol dominicano. El panel de decisiones avisa cuando un lanzador está recibiendo castigo, acumula muchos pitcheos o enfrenta una situación cerrada con corredores en posición anotadora.

- **Enviar coach a la lomita** mejora temporalmente el control de ese pitcher durante dos lanzamientos. Se permite una visita por lanzador, entre turnos y después de que ya haya lanzado.
- **Bateo y corrido (Hit and run)** pone en movimiento al corredor de primera con segunda libre y menos de dos outs. Si el bateador falla el swing, el receptor puede sacar al corredor. La orden también modifica las opciones de avance cuando hay contacto.
- **Tomar lanzamiento** indica que el bateador deje pasar el próximo pitcheo. **Dar base intencional** está disponible en cualquier conteo mientras tu equipo defiende. Puedes comparar al bateador actual con el siguiente antes de ordenar el boleto. La pantalla avisa de los avances forzados y el Box Score registra el boleto como BB y BI.

Puedes continuar el partido desde el calendario en la misma pestaña. Si cierras o recargas la pestaña, se pierde el avance del partido abierto. Al terminar, se guarda el resultado y el Box Score muestra a los titulares y sustitutos.

## Roles de lanzadores

La clasificación aportada de PlayBall RD se cruza por identificador con los 214 pitchers del catálogo. Incluye 55 abridores, 138 relevistas y 21 cerradores. Puedes ver el rol habitual al revisar la rotación y al seleccionar un relevista durante un partido.

Al preparar el roster automáticamente, el juego reserva cupos para abridores. Para abrir un partido prioriza a los abridores disponibles por descanso y carga, y desempata por control. Usa un relevista como alternativa si falta un abridor elegible. Los cerradores quedan fuera de la selección automática. Puedes asignar manualmente cualquier lanzador disponible de tu roster diario.

**Box Score en vivo** muestra el bateo y el pitcheo de ambos equipos mientras juegas. La secuencia del turno indica el conteo previo, el resultado y el pitcheo con su velocidad.

El **Cuadro de strike** numera los últimos lanzamientos del turno. El verde señala un pitcheo en la zona y el ámbar uno fuera. El diamante muestra el último batazo con línea intermitente y distingue si la pelota picó, fue capturada o salió del parque. Las líneas continuas representan los tiros registrados. Las ubicaciones en ambos gráficos son estimaciones del motor.

La narración reúne el resultado del batazo y los corredores que anotaron. Los jonrones y las jugadas de dos o más carreras también se pueden consultar en **Batazos destacados** en el Box Score final.

El diamante muestra a los nueve defensores, el bateador y los corredores. La **Resistencia actual** estima qué porcentaje de su salida le queda al lanzador, a partir de su stamina, su carga de llegada y sus pitcheos de hoy. El medidor usa la referencia de carga del bullpen. Al agotarse esa referencia, el dirigente todavía puede dejar al lanzador en el juego.

En **Ajustes → Logos de los equipos** puedes cargar una imagen PNG, JPG o WebP para cada franquicia. Los logos aparecen en Franquicias, el Centro de mando y Play by Play. Se guardan en el navegador donde los cargaste.

El **Mercado** y los desplegables de **Intercambios** muestran el OVR oficial por posición.

## Paneles del club

- **Rosters** agrupa las fichas por posición. Tras elegir la jornada, abre **Alineación y abridor** para preparar el orden al bate y **Disponibilidad** para revisar bajas y carga de pitcheo.
- **Entrenamientos** muestra la semana con una tarjeta por día. Selecciona un jugador para abrir **Progreso individual** o entra en **Cuerpo técnico** para elegir coaches y enfoques.
- **Gerencia** separa **Contratos**, **Nómina** y **Estrategia**. Los indicadores de cobertura, vencimientos y presupuesto quedan en el resumen.
- **Jugadores** y **Mercado** muestran fichas con el OVR y filtros. Pulsa el nombre de un jugador para consultar su ficha o usa **Mostrar más** para ampliar los resultados.

Al evaluar o confirmar un intercambio, el rival usa ese mismo OVR oficial. En un cambio de uno por uno compara directamente las dos valoraciones. Para un paquete se le resta 60 al OVR de cada jugador y se suman las diferencias. Si falta un OVR oficial, la evaluación queda pendiente. El juego comprueba la nómina de ambos equipos antes de permitir la confirmación.

- **Toques.** Puedes sorprender con un toque para embasarte, sacrificarte para mover a un corredor en primera o segunda, u ordenar un toque para anotar desde tercera con menos de dos outs. Cada orden se aplica al próximo lanzamiento. Un foul de toque con dos strikes es ponche.
- **Pitcheo cuidadoso.** Trabaja el turno al borde y fuera de la zona según el conteo. El rival puede perseguir un pitcheo o negociar un boleto.
- **Avanzar más rápido.** Además del avance por lanzamiento o jugada, puedes completar el turno o la entrada.

[Manual oficial de OOTP sobre controles de partido](https://manuals.ootpdevelopments.com/index.php?man=ootp21&page=game_controls)

## Defensa de carrera B13.2

En **Integridad → Piloto de atributos de carrera**, activa el piloto de defensa B13.2 o cambia desde B13.1. En el Box Score puedes consultar el **Fildeo en rodados** y la **Cobertura de los jardines**.

[Reglas y resultados de B13.2](PILOTO_DEFENSA_B13_2.md)

## Fildeo en rodados B13.1

En **Integridad → Piloto de atributos de carrera → Activar piloto de fildeo**, activa el ajuste para los próximos partidos. En **Box Score → Fildeo en rodados · Piloto B13.1** puedes ver los rodados asignados y los errores de cada jugador del cuadro.

[Reglas y resultados de B13.1](PILOTO_FILDEO_B13_1.md)

## Estrategia de robos B12.4

En **Gerencia → Estrategia de robos**, elige **Conservadora**, **Equilibrada** o **Agresiva**. La opción se guarda al pulsarla y se aplica al equipo que diriges en los partidos nuevos.

[Reglas y resultados de B12.4](ESTRATEGIA_ROBOS_B12_4.md)

## Piloto del receptor B12.3

En **Integridad → Piloto de atributos de carrera → Modelo de robos de base**, pulsa **Activar robos con receptor B12.3**. En los partidos nuevos, abre **Box Score → Robos frente al receptor · Piloto B12.3** para ver los intentos, las bases permitidas y las capturas.

[Reglas y resultados de B12.3](PILOTO_RECEPTOR_B12_3.md)

## Piloto de avances B12.2

En **Integridad → Piloto de atributos de carrera → Piloto de avances tras hits B12.2**, activa la prueba para los partidos nuevos. Abre **Box Score → Avances tras hits · Piloto B12.2** para ver los avances completados por equipo.

[Reglas y resultados de B12.2](PILOTO_AVANCES_B12_2.md)

## Piloto de robos B12.1

En **Integridad → Piloto de atributos de carrera → Piloto de robos de base B12.1**, activa la prueba para los partidos nuevos. El Box Score los identifica con **Robos con atributos · Piloto B12.1**. Las columnas **BR** y **OR** muestran bases robadas y outs robando.

[Reglas y resultados de B12.1](PILOTO_ROBOS_B12_1.md)

## Piloto de repertorios B11.4

En **Integridad → Piloto de atributos de carrera**, activa B11.4 o cambia desde un piloto anterior. El repertorio de los mismos 127 lanzadores se ajusta al conteo. En el **Box Score → Repertorios del partido**, puedes ver qué lanzaron con tres bolas y con dos strikes y hasta dos bolas.

[Reglas y resultados de B11.4](REPERTORIOS_PILOTO_B11_4.md)

## Piloto B11.3

En **Integridad → Piloto de atributos de carrera**, activa B11.3 o pulsa **Cambiar al piloto B11.3** si ya usas un piloto anterior. Los 127 lanzadores elegibles se agrupan por equipo. En **Jugadores → Repertorio y velocidades** puedes consultar si un lanzador usa su repertorio en el piloto.

[Cobertura y resultados de B11.3](REPERTORIOS_PILOTO_B11_3.md)

## Piloto B11.2

En **Integridad → Piloto de atributos de carrera**, activa el piloto de repertorios B11.2. Si la carrera ya usa B11.1, pulsa **Cambiar al piloto B11.2**. El piloto nuevo cubre 24 lanzadores. En el Box Score, compara el uso por tipo en el partido y el de la muestra de referencia.

[Ampliación y resultados de B11.2](REPERTORIOS_PILOTO_B11_2.md)

## Piloto original B11.1

En una carrera, abre **Integridad → Piloto de atributos de carrera → Activar piloto de repertorios**. Simula una jornada nueva y abre el **Box Score → Repertorios del partido · Piloto B11.1**. El panel muestra cuántos envíos hizo cada lanzador del piloto y compara sus millas promedio con PlayBall RD. Desde Integridad puedes volver a Atributos oficiales.

[Diseño y comprobación del piloto](REPERTORIOS_PILOTO_B11_1.md)

## Repertorios de consulta de B10.14

En **Jugadores**, abre la ficha de un lanzador y despliega **Repertorio y velocidades**. El panel indica la fuente, el uso, los envíos, las millas promedio y los swings fallidos cuando hay datos. En **Integridad → Atributos de plantilla** aparece el resumen de cobertura.

Consulta [Repertorios y fuentes](REPERTORIOS_B10_14.md) para ver el tratamiento de los máximos, las estimaciones y las referencias protegidas. Estos datos son de consulta en la ficha. La simulación usa los atributos oficiales de la versión anterior.

## Historial de cambios de atributos

Jugadores, fichas y comparador usan los OVR del archivo actualizado del usuario. Se incorporaron sus 381 valores por UID y 356 cambiaron respecto de B10.12. Los atributos y el modelo oficial de partidos de B10.12 siguen vigentes.

Consulta [Atributos oficiales](ATRIBUTOS_OFICIALES_B10_12.md) para ver la cobertura y el modo de simulación.

Jugadores, fichas y comparador usan los OVR originales de la valoración externa para las 381 fichas del catálogo V6. Los atributos muestran su procedencia y las referencias protegidas de Sauryn Lao y Deury Carrasco permanecen en sus fichas. El modelo de simulación disponible sigue siendo Plantilla B10.7.

El explorador, las fichas y el comparador muestran el OVR conciliado. Consulta el [criterio de conciliación](CONCILIACION_OVR_B10_10.md) y la [hoja de revisión](REVISION_OVR_B10_10.csv).

La ficha y el comparador usan la nueva escala 35/65, con cortes por mano y OVR ponderado por posición o rol más el bono LIDOM de 13 puntos. [Fórmulas, fuentes y criterios](CALIBRACION_HIBRIDA_B10_9.md).

En **Jugadores → Comparar jugadores**, elige de dos a cuatro fichas. **Atributos** muestra el OVR y la procedencia de las valoraciones. **Estadísticas** compara bateo o pitcheo de LIDOM histórica o de una carrera abierta. La carrera permite elegir temporada y fase.

## Plantilla revisada de 381 jugadores

Abre **Integridad → Atributos de plantilla** para ver la cobertura por franquicia. Desde **Jugadores** puedes consultar el OVR, el respaldo de cada atributo y los repertorios disponibles. En una carrera, **Integridad → Piloto de atributos de carrera → Activar plantilla B10.7** aplica los cambios a los próximos partidos. [Método, fuentes y controles de equilibrio](ATRIBUTOS_PLANTILLA_B10_7.md).

La [primera plantilla de referencia B10.6](ATRIBUTOS_PLANTILLA_B10_6.md) queda documentada para comparar la cobertura.

## Calibración e integración gradual de B10

En **Integridad → Piloto de atributos de carrera**, abre **Validación de la calibración B10**. Con una carrera abierta puedes pulsar **Activar atributos B10** y simular la próxima jornada. Los Box Score nuevos indican **Atributos B10**. El ajuste es por carrera, empieza desactivado y solo afecta a partidos que se jueguen a partir del cambio. Puedes desactivarlo desde el mismo panel.

B10.5 contrasta los dos métodos en una temporada reservada y habilita ajustes pequeños de Contacto, Poder, Disciplina, K/9 y BB/9 en 60 fichas con evidencia suficiente para este piloto. El mínimo para la integración es 150 PA y 100 AB para bateo o 45 IP para pitcheo, con dos temporadas registradas incluida 2025–26. Se aplica una contracción hacia 50. Los relevistas elegibles solo aportan ajustes de pitcheo cuando entran como relevistas. El modelo de base cubre los campos pendientes. Los perfiles protegidos y T-061 conservan su propia ruta. Consulta [calibración y límites](CALIBRACION_B10.md).

El índice parcial en la ficha resume el conjunto disponible para su rol con peso igual, se muestra por separado y queda fuera de la simulación. El OVR general seguirá pendiente hasta incorporar evidencia de las demás habilidades por posición.

## Cobertura histórica de atributos

B10.4 aplica el piloto de B10.3 al catálogo de 381 jugadores. Abre **Integridad → Piloto de atributos de carrera** para revisar los totales por franquicia y los motivos pendientes. Desde el inventario o **Jugadores**, abre una ficha y consulta **Atributos de carrera · Cobertura histórica**.

- **115** jugadores con estimaciones provisionales, 72 de posición y 43 lanzadores, con **388** valores entre los siete atributos evaluados.
- **266** jugadores pendientes: 131 con muestra insuficiente, 125 sin coincidencia en el histórico, 5 con rol mixto de pitcheo, 2 con decisión protegida, 2 sin registros en el rol requerido y 1 cuya identidad falta confirmar.
- Se conservan las dos estimaciones de B10.3 para cada métrica aplicable. La cobertura histórica se calcula para las fichas de origen y acompaña al jugador por su identificador si cambia de equipo en la carrera.

El vínculo por nombre es provisional. Las estimaciones se muestran en las fichas y quedan pendientes de revisión antes de asignar valores de carrera. La muestra inicial de doce jugadores sigue disponible en **Integridad**.

## Método del piloto de B10.3

La muestra inicial incluye un bateador y un lanzador por franquicia, con 42 estimaciones.

Se usó el consolidado V5 de serie regular LIDOM 2023–24 a 2025–26 y se sumaron las estadísticas antes de calcular cada tasa. Para el bateo se exigieron 100 apariciones y 75 turnos oficiales. Para el pitcheo se exigieron 90 outs (30 entradas). Los abridores tuvieron al menos la mitad de sus apariciones como aperturas. Los relevistas tuvieron hasta el 10%. Los perfiles intermedios quedan pendientes de una comparación propia. Se incluyó al candidato elegible con mayor muestra de cada franquicia y grupo. El catálogo se vinculó por nombre completo normalizado, con coincidencia única en ambos registros. Esa coincidencia se considera provisional.

Contacto usa H/AB, Poder usa ISO (bases totales menos hits por turno oficial), y Disciplina usa boletos no intencionales por aparición. Son indicadores indirectos. Ponches, boletos, hits y jonrones por nueve entradas se calcularon con outs registrados. El orden relativo promedia empates y el método robusto usa la mediana y la desviación absoluta mediana. Ambos se probaron sobre las mismas tasas y se acotan de 1 a 99. Esta prueba de sensibilidad del método robusto usa las tasas observadas sin la contracción por tamaño de muestra de V1.9. Los cortes del piloto quedan sujetos a revisión.

El generador se ejecuta con `node tools/generate-attribute-pilot.mjs`. Las estimaciones del piloto quedan en la pantalla **Integridad**. Quedan pendientes las valoraciones definitivas, la incorporación al motor, el OVR y los atributos que requieren otras fuentes.

## Criterios de atributos

B10.2.1 vuelve a incorporar los 29 atributos de la base histórica V1.9. En **Integridad → Criterios de atributos de carrera → 29 atributos del catálogo histórico** puedes consultar sus códigos y la cobertura de la referencia de 384 fichas. La ficha de cada jugador muestra los que corresponden a su posición. Las valoraciones definitivas del catálogo requieren la revisión del piloto.

En **Integridad → Criterios de atributos de carrera** se muestran las habilidades previstas por posición y los estados de evidencia. Al abrir la ficha de un jugador puedes desplegar **Atributos previstos** para su posición. Consulta el [diseño del piloto](DISENO_ATRIBUTOS_B10_2.md) para ver el método de conversión y los datos que se necesitan para cada tipo de atributo.

## Inventario de atributos

En **Integridad → Inventario de atributos** consulta los totales de los 381 jugadores del catálogo y abre el desglose por franquicia. Pulsa un nombre para entrar a la ficha del jugador.

| Grupo | Jugadores | Campos completos de V3.3 | Parciales | Sin valores heredados |
|---|---:|---:|---:|---:|
| Lanzadores | 214 | 25 | 0 | 189 |
| Jugadores de posición | 167 | 28 | 0 | 139 |
| Total | 381 | 53 | 0 | 328 |

Se revisa si cada campo numérico de V3.3 contiene un entero entre 1 y 99. Para lanzadores se cuentan velocidad de pitcheo, control, movimiento y resistencia. Para jugadores de posición se cuentan contacto, poder, disciplina, velocidad de carrera, fildeo y brazo. Tener esos campos completos permite localizar una ficha de partida. Los 53 registros todavía requieren revisión de sus valores.

Los perfiles experimentales T-061, las estimaciones físicas y las mejoras de entrenamiento pertenecen a sus respectivos sistemas. El inventario de B10.1 sigue consultando el catálogo de origen. El piloto B10.3 compara los métodos con un grupo reducido.

## Inicio en Windows

1. Extrae todo el ZIP.
2. Cierra el servidor de la versión anterior y abre `iniciar_quisqueya.bat`.
3. Usa el mismo navegador y perfil para recuperar tus partidas en **Mis carreras**.

[Arranque en Windows](LEEME_BLOQUE_8_7.md) · [Guardados y respaldos](LEEME_BLOQUE_8_6.md) · [Auditoría anterior](LEEME_BLOQUE_9_7.md)
