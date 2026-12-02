let offlineReady = false;
let installPrompt = null;
export function mobileDevice() {
  return Boolean(globalThis.matchMedia?.('(pointer: coarse) and (max-width: 950px), (pointer: coarse) and (max-height: 650px)').matches);
}

function canInstall() {
  return mobileDevice() && globalThis.isSecureContext && globalThis.navigator?.serviceWorker
    && ['http:', 'https:'].includes(globalThis.location?.protocol);
}

function updatePanel() {
  const status = document.getElementById('mobile-offline-status');
  const button = document.getElementById('mobile-install-button');
  if (status && offlineReady) status.textContent = 'Listo para jugar sin conexión';
  if (button) button.hidden = !offlineReady || !installPrompt;
}

export function renderMobileInstall() {
  if (!canInstall()) return '';
  return `<details class="mobile-install-panel">
    <summary id="mobile-offline-status">${offlineReady ? 'Listo para jugar sin conexión' : 'Preparando el juego sin conexión…'}</summary>
    <p>En iPhone, usa Compartir → Añadir a pantalla de inicio. En Android, abre el menú del navegador y elige Instalar aplicación.</p>
    <button type="button" id="mobile-install-button" class="button" ${offlineReady && installPrompt ? '' : 'hidden'}>Instalar Quisqueya Dugout</button>
  </details>`;
}

export function setupMobileInstall() {
  if (!canInstall()) return;
  const workers = globalThis.navigator?.serviceWorker;
  globalThis.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    installPrompt = event;
    updatePanel();
  });
  globalThis.addEventListener('appinstalled', () => {
    installPrompt = null;
    updatePanel();
  });
  document.addEventListener('click', async event => {
    if (event.target?.id !== 'mobile-install-button' || !installPrompt) return;
    const prompt = installPrompt;
    installPrompt = null;
    updatePanel();
    await prompt.prompt();
  });
  workers.register(new URL('../../sw.js', import.meta.url), { updateViaCache: 'none' })
    .then(() => workers.ready)
    .then(() => {
      offlineReady = true;
      updatePanel();
    })
    .catch(() => {
      const status = document.getElementById('mobile-offline-status');
      if (status) status.textContent = 'Modo sin conexión pendiente. Vuelve a abrir el juego con internet.';
    });
}
