/**
 * TONY STONKS PRO TRADER, the Windows app.
 *
 * The game is the same build the website serves; this gives it a window of its own. Files are read
 * from inside the app over a private `game://` address, so nothing is fetched from the internet and
 * saves live in the player's own profile (%APPDATA%/Tony Stonks Pro Trader), surviving updates.
 */
const { app, BrowserWindow, Menu, ipcMain, net, powerSaveBlocker, protocol, screen } = require('electron');
const { existsSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

// Beside the app, not inside its archive: an update then replaces the files that changed, not 200 MB.
const GAME = app.isPackaged ? path.join(process.resourcesPath, 'game') : path.join(__dirname, 'game');
const ORIGIN = 'game://tonystonks';

// A laptop with two graphics chips must use the fast one; and the game never waits for a click to play sound.
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

protocol.registerSchemesAsPrivileged([{ scheme: 'game', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);

if (!app.requestSingleInstanceLock()) app.quit();

const statePath = () => path.join(app.getPath('userData'), 'window.json');
let state = { fullscreen: true, width: 1600, height: 900 };
const loadState = () => { try { state = { ...state, ...JSON.parse(readFileSync(statePath(), 'utf8')) }; } catch { /* first run */ } };
const saveState = () => { try { mkdirSync(path.dirname(statePath()), { recursive: true }); writeFileSync(statePath(), JSON.stringify(state)); } catch { /* read-only profile: the game still runs */ } };

/** Set by the install check, so testing the app never takes over somebody's screen. */
const HIDDEN = process.env.TSP_HIDDEN === '1';

let win = null;

function setFullscreen(on) {
  if (!win) return;
  win.setFullScreen(on); state.fullscreen = on; saveState();
}

function createWindow() {
  const area = screen.getPrimaryDisplay().workAreaSize;
  win = new BrowserWindow({
    width: Math.min(state.width, area.width), height: Math.min(state.height, area.height), minWidth: 960, minHeight: 540,
    fullscreen: state.fullscreen && !HIDDEN, show: false, backgroundColor: '#0d1117', autoHideMenuBar: true, title: 'Tony Stonks Pro Trader',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: !HIDDEN, spellcheck: false },
  });
  if (!HIDDEN) win.once('ready-to-show', () => { win.show(); win.focus(); });
  win.on('resize', () => { if (!win.isFullScreen() && !win.isMaximized()) [state.width, state.height] = win.getSize(); });
  win.on('enter-full-screen', () => win.webContents.send('fullscreen', true));
  win.on('leave-full-screen', () => win.webContents.send('fullscreen', false));
  win.on('close', saveState);
  win.on('closed', () => { win = null; });

  const wc = win.webContents;
  wc.on('before-input-event', (e, k) => {
    if (k.type !== 'keyDown') return;
    if (k.key === 'F11' || (k.alt && k.key === 'Enter')) { setFullscreen(!win.isFullScreen()); e.preventDefault(); }
    // Browser habits that would end a run: reload, zoom, close-tab.
    else if ((k.control || k.meta) && ['r', 'w', '+', '-', '=', '0'].includes(k.key.toLowerCase())) e.preventDefault();
    else if (k.key === 'F5' || (k.key === 'F12' && app.isPackaged)) e.preventDefault();
  });
  // It is one page, for ever: nothing may take the window anywhere else.
  wc.on('will-navigate', (e, url) => { if (!url.startsWith(ORIGIN)) e.preventDefault(); });
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.session.setPermissionRequestHandler((_wc, _what, cb) => cb(false));
  wc.on('render-process-gone', (_e, d) => { console.error('[desktop] renderer gone:', d.reason); if (d.reason !== 'clean-exit' && win) win.reload(); });

  win.loadURL(`${ORIGIN}/index.html`);
}

ipcMain.handle('quit', () => app.quit());
ipcMain.handle('fullscreen:get', () => !!win?.isFullScreen());
ipcMain.handle('fullscreen:set', (_e, on) => setFullscreen(!!on));

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => app.quit());

app.whenReady().then(() => {
  protocol.handle('game', (req) => {
    const rel = decodeURIComponent(new URL(req.url).pathname).replace(/^\/+/, '') || 'index.html', file = path.normalize(path.join(GAME, rel));
    if (!file.startsWith(GAME + path.sep) || !existsSync(file)) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  Menu.setApplicationMenu(null);
  loadState();
  powerSaveBlocker.start('prevent-display-sleep');   // a controller does not count as activity to Windows
  createWindow();
});
