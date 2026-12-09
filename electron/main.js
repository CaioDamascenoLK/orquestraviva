// Orquestra Viva (PC): a página da orquestra numa janela própria, com MIDI liberado,
// som tocando mesmo minimizada e atualização automática pelo GitHub.
const { app, BrowserWindow, session, shell, Menu, dialog } = require('electron');
const path = require('path');
let autoUpdater = null;
try { autoUpdater = require('electron-updater').autoUpdater; } catch { }

app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

const { iniciar } = require('../servidor.js');
let win = null, porta = 0, avisar = false;

function menu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Arquivo', submenu: [{ role: 'reload', label: 'Recarregar' }, { type: 'separator' }, { role: 'quit', label: 'Sair' }] },
    { label: 'Ver', submenu: [{ role: 'togglefullscreen', label: 'Tela cheia' }, { role: 'zoomIn', label: 'Aumentar' }, { role: 'zoomOut', label: 'Diminuir' }, { role: 'resetZoom', label: 'Tamanho normal' }, { type: 'separator' }, { role: 'toggleDevTools', label: 'Ferramentas de desenvolvedor' }] },
    { label: 'Ajuda', submenu: [
      { label: 'Procurar atualização', click: () => procurar(true) },
      { label: 'Página do projeto', click: () => shell.openExternal('https://github.com/CaioDamascenoLK/orquestraviva') },
      { label: 'Versão ' + app.getVersion(), enabled: false }
    ] }
  ]));
}
function procurar(manual) {
  if (!autoUpdater || !app.isPackaged) { if (manual) dialog.showMessageBox(win, { message: 'Atualização automática só funciona no app instalado.' }); return; }
  avisar = !!manual;
  autoUpdater.checkForUpdates().catch(e => { if (manual) dialog.showMessageBox(win, { type: 'warning', message: 'Não consegui procurar atualização.', detail: String(e.message || e) }); });
}
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(async () => {
  const ok = new Set(['midi', 'midiSysex', 'media', 'speaker-selection', 'clipboard-sanitized-write', 'fullscreen']);
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(ok.has(perm)));
  session.defaultSession.setPermissionCheckHandler((wc, perm) => ok.has(perm));
  try { porta = await iniciar(); } catch (e) { dialog.showErrorBox('Orquestra Viva', 'Não consegui abrir: ' + e.message); app.quit(); return; }
  menu();
  win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 900, minHeight: 600, backgroundColor: '#0a090e', title: 'Orquestra Viva', autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { backgroundThrottling: false, contextIsolation: true, sandbox: true }
  });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.loadURL(`http://localhost:${porta}/`);
  win.on('closed', () => { win = null; });
  if (autoUpdater && app.isPackaged) {
    autoUpdater.autoDownload = true; autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('update-not-available', () => { if (avisar) dialog.showMessageBox(win, { message: 'Você já está na versão mais nova (' + app.getVersion() + ').' }); avisar = false; });
    autoUpdater.on('update-downloaded', async i => {
      const r = await dialog.showMessageBox(win, { type: 'info', buttons: ['Reiniciar agora', 'Depois'], defaultId: 1, cancelId: 1, message: 'A versão ' + i.version + ' da Orquestra Viva está pronta.', detail: 'Se deixar pra depois, ela instala quando você fechar o app.' });
      if (r.response === 0) autoUpdater.quitAndInstall(true, true);
    });
    autoUpdater.on('error', () => {});
    procurar(false); setInterval(() => procurar(false), 6 * 3600 * 1000);
  }
});
app.on('window-all-closed', () => app.quit());
