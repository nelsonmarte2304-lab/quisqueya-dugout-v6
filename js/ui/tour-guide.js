// Tutorial interactivo paso a paso de menús y funciones (Bloque 18)

const TOUR_STORAGE_KEY = 'quisqueya.tour.completed.v1';

export const TOUR_STEPS = Object.freeze([
  {
    id: 'dugout',
    screen: 'dugout',
    targetSelector: '[data-act="nav"][data-id="dugout"]',
    title: '1. Centro de Mando',
    badge: 'Tu oficina principal',
    body: 'Aquí ves tu próximo partido, el pulso del clubhouse, líderes del equipo y accesos rápidos. Pulsa "Continuar ▶" arriba (o la barra Espaciadora) para avanzar día por día.'
  },
  {
    id: 'inbox',
    screen: 'inbox',
    targetSelector: '[data-act="nav"][data-id="inbox"]',
    title: '2. Bandeja de Entrada (Estilo FM)',
    badge: 'Despacho diario',
    body: 'Recibes ofertas formales de cambio, reportes del cuerpo técnico antes de cada juego, avisos de lesiones, reuniones con jugadores y alertas de contratos.'
  },
  {
    id: 'lineups',
    screen: 'lineups',
    targetSelector: '[data-act="nav"][data-id="lineups"]',
    title: '3. Lineups y Diamante 2D',
    badge: 'Alineación base',
    body: 'Ordena tus 9 titulares al bate (1–9), arrastra jugadores en el terreno 2D, gestiona la Banca Disponible a la derecha y ajusta tu estrategia de robos.'
  },
  {
    id: 'pitching',
    screen: 'pitching',
    targetSelector: '[data-act="nav"][data-id="pitching"]',
    title: '4. Pitcheo y Rotación',
    badge: 'Abridores y Bullpen',
    body: 'Define tu rotación de 5 abridores (SP1–SP5), asigna roles de bullpen (Cerrador, Setup, Relevo) y vigila la stamina en tiempo real para no sobrecargar brazos.'
  },
  {
    id: 'rosters',
    screen: 'rosters',
    targetSelector: '[data-act="nav"][data-id="rosters"]',
    title: '5. Rosters Semanal y Diario',
    badge: 'Reglamento LIDOM',
    body: 'Inscribe tu Roster Semanal (cupos nativos e importados) y activa el Roster Diario de 26 jugadores elegibles para cada jornada.'
  },
  {
    id: 'management',
    screen: 'management',
    targetSelector: '[data-act="nav"][data-id="management"]',
    title: '6. Gerencia Deportiva y Contratos',
    badge: 'Contratos FM, Staff y Finanzas',
    body: 'Negocia contratos con jugadores (rol, incentivos y paciencia del agente), contrata Cuerpo Técnico (coach de bateo, pitcheo, trainer), maneja patrocinadores, taquilla y química del vestuario.'
  },
  {
    id: 'market',
    screen: 'market',
    targetSelector: '[data-act="nav"][data-id="market"]',
    title: '7. Mercado de Cambios y Agencia Libre',
    badge: 'Trades y Refuerzos',
    body: 'Arma paquetes estilo LIDOM con jugadores nativos y Picks del Draft (R1–R9), revisa necesidades de cada club y ficha refuerzos importados en Agencia Libre.'
  },
  {
    id: 'press',
    screen: 'press',
    targetSelector: '[data-act="nav"][data-id="press"]',
    title: '8. Prensa, Rueda de Prensa y X',
    badge: 'Ecosistema mediático',
    body: 'Lee rumores de la liga, responde ruedas de prensa post-partido ante periodistas reales dominicanos y sigue las reacciones de la fanaticada en LIDOM en X.'
  },
  {
    id: 'stats',
    screen: 'stats',
    targetSelector: '[data-act="nav"][data-id="stats"]',
    title: '9. Estadísticas, Récords y Salón de la Fama',
    badge: 'Historia LIDOM',
    body: 'Consulta líderes individuales y colectivos, historial de campeones, récords históricos LIDOM, números retirados y el Salón de la Fama.'
  },
  {
    id: 'playball',
    screen: 'dugout',
    targetSelector: '.fm-continue-btn',
    title: '10. ¡Hora de Cantar Play Ball!',
    badge: 'Play by Play en vivo',
    body: 'Cuando llegues a un día de partido pulsa "Continuar ▶" para revisar la Previa del Partido y dirigir el Play by Play pitcheo a pitcheo, con zona de strike, retos ABS y cambios en vivo.'
  }
]);

export function hasSeenTour(){
  try{
    return globalThis.window?.localStorage?.getItem(TOUR_STORAGE_KEY) === '1';
  }catch{
    return true;
  }
}

export function markTourSeen(){
  try{
    globalThis.window?.localStorage?.setItem(TOUR_STORAGE_KEY, '1');
  }catch{}
}

export function renderTourOverlay({ open = false, stepIndex = 0 } = {}, escape = x => String(x ?? '')){
  if(!open) return '';
  const idx = Math.max(0, Math.min(TOUR_STEPS.length - 1, stepIndex));
  const step = TOUR_STEPS[idx];
  const isFirst = idx === 0;
  const isLast = idx === TOUR_STEPS.length - 1;

  return `<aside class="qd-tour-card" role="dialog" aria-modal="false" aria-labelledby="qd-tour-title">
    <div class="qd-tour-top">
      <span class="tag">${escape(step.badge)}</span>
      <span class="micro">Paso ${idx + 1} de ${TOUR_STEPS.length}</span>
    </div>
    <h3 id="qd-tour-title">${escape(step.title)}</h3>
    <p class="small">${escape(step.body)}</p>
    <div class="qd-tour-dots" aria-hidden="true">
      ${TOUR_STEPS.map((_, i) => `<span class="qd-tour-dot ${i === idx ? 'is-active' : i < idx ? 'is-done' : ''}"></span>`).join('')}
    </div>
    <div class="qd-tour-actions">
      <button type="button" class="button ghost small-btn" data-act="tour-close">Omitir</button>
      <div class="button-row" style="margin-top:0">
        ${!isFirst ? '<button type="button" class="button ghost small-btn" data-act="tour-prev">← Anterior</button>' : ''}
        <button type="button" class="button primary small-btn" data-act="${isLast ? 'tour-close' : 'tour-next'}">${isLast ? '¡Entendido, a jugar!' : 'Siguiente →'}</button>
      </div>
    </div>
  </aside>`;
}
