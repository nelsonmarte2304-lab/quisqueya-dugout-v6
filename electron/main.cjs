const { app, BrowserWindow, dialog, protocol, net, shell } = require('electron');
const { autoUpdater } = require('electron-updater');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const APP_ROOT = path.resolve(__dirname, '..');

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true
    }
  }
]);

function createMainWindow() {
  const win = new BrowserWindow({
    width: 1366,
    height: 860,
    minWidth: 1024,
    minHeight: 700,
    title: 'Quisqueya Dugout V6',
    backgroundColor: '#0b1628',
    icon: path.join(__dirname, 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.loadURL('app://quisqueya-dugout/index.html');
  return win;
}

function setupAutoUpdater(win) {
  if (!app.isPackaged) return;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('update-downloaded', async (info) => {
    const version = info?.version ? `v${info.version}` : 'una nueva versión';
    const { response } = await dialog.showMessageBox(win, {
      type: 'info',
      buttons: ['Reiniciar y actualizar ahora', 'Actualizar al cerrar'],
      defaultId: 0,
      cancelId: 1,
      title: 'Actualización disponible — Quisqueya Dugout V6',
      message: `Se descargó ${version} de Quisqueya Dugout V6.`,
      detail: 'Tus partidas guardadas se conservan intactas. ¿Deseas reiniciar ahora para aplicar la actualización?'
    });
    if (response === 0) {
      autoUpdater.quitAndInstall();
    }
  });

  autoUpdater.on('error', () => {
    // Silencioso si no hay conexión a internet
  });

  setTimeout(() => {
    autoUpdater.checkForUpdates().catch(() => {});
  }, 2500);
}

app.whenReady().then(() => {
  protocol.handle('app', (request) => {
    const url = new URL(request.url);
    let relPath = decodeURIComponent(url.pathname).replace(/^\/+/, '');
    if (!relPath) relPath = 'index.html';
    const resolved = path.resolve(APP_ROOT, relPath);
    if (!resolved.startsWith(APP_ROOT + path.sep) && resolved !== APP_ROOT) {
      return new Response('Forbidden', { status: 403 });
    }
    return net.fetch(pathToFileURL(resolved).href);
  });

  const win = createMainWindow();
  setupAutoUpdater(win);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
