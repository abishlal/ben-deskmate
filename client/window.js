// The pet's window, shared by your Ben (main.js) and the app for friends (lite/main.js): a transparent,
// click-through, always-on-top strip just above the taskbar that grows while he is off the floor, follows him to
// other screens, and puts itself right again after sleep, a locked screen or a monitor change.
const { app, BrowserWindow, ipcMain, powerMonitor, screen, shell } = require('electron');
const fs = require('fs');
const path = require('path');

const STRIP_HEIGHT = 300;
let win = null;
// Set by open(): load(win) shows the pet page, isPetPage(url) says which pages this window may show,
// onWake(ms away) runs at once after sleep or unlock, onShortWake() after a short one (no page reload).
let options = null;

// ---- a small log of starts, stops and crashes, so "the pet is gone" can be explained afterwards ----
// shell.log in the app's folder under %APPDATA%, kept under 1 MB. It never contains what you say or your data.
function logLine(...parts) {
  try {
    const file = path.join(app.getPath('userData'), 'shell.log');
    if (fs.existsSync(file) && fs.statSync(file).size > 1_000_000) fs.renameSync(file, file + '.old');
    fs.appendFileSync(file, `${new Date().toISOString()} ${parts.map(String).join(' ')}\n`);
  } catch {}
}

// While you hold or throw the pet the window grows to the whole work area so he can fly above the strip;
// it shrinks back once he has landed. The bottom edge stays put, so nothing on the page moves.
// He can be carried or thrown onto another screen: the window then moves to that screen's work area, and his
// strip stays on the screen he last landed on (homeId) until he is moved again.
let lifted = false, homeId = null;
function homeDisplay() { return screen.getAllDisplays().find((d) => d.id === homeId) || screen.getPrimaryDisplay(); }
function placeWindow() {
  const display = homeDisplay(), area = display.workArea;   // excludes the taskbar
  const height = lifted ? area.height : STRIP_HEIGHT;
  const bounds = { x: area.x, y: area.y + area.height - height, width: area.width, height };
  const moving = win.__displayId !== display.id;
  win.setBounds(bounds);
  // Moving onto a screen with a different scale can leave the size off by the ratio; the second call settles it.
  if (moving) { win.setBounds(bounds); win.__displayId = display.id; }
}
function sendDisplays() {
  send('displays', { home: homeDisplay().id, list: screen.getAllDisplays().map((d) => ({ id: d.id, bounds: d.bounds, area: d.workArea })) });
}

// After sleep, unlock or a monitor change: put the strip back in place, on top, and make it draw again.
// After a longer absence the page is reloaded too, which costs nothing and clears any stuck drawing.
function reassertWindow(reload) {
  if (!win || win.isDestroyed()) return;
  resetMouseForwarding();
  placeWindow();
  win.setAlwaysOnTop(true, 'screen-saver');
  win.moveTop();
  if (!win.isVisible()) win.showInactive();
  win.webContents.invalidate();
  if (reload) { logLine('reloading the pet page after', reload); load(); }
}

// ---- mouse forwarding ----
// The strip is click-through; Electron forwards mouse moves to the page through a Windows low-level mouse hook,
// and the page switches clicks back on while the pointer is over Ben. Windows silently removes such a hook when
// the process is slow to answer it (typically right after waking from sleep), and Electron never notices: the
// page stops seeing the pointer, so Ben can no longer be clicked or dragged until the shell restarts.
// Switching the forwarding off and on installs a fresh hook.
let lastPageMouseAt = 0;     // when the page last reported a mouse move (it does on every forwarded move)
function resetMouseForwarding(why) {
  if (!win || win.isDestroyed()) return;
  if (why) logLine('mouse forwarding reset:', why);
  win.setIgnoreMouseEvents(false);
  win.setIgnoreMouseEvents(true, { forward: true });
}
// Watchdog: the pointer keeps moving over the strip but the page hears nothing, so the hook is gone.
let lastCursor = null, silentMoves = 0, lastReset = 0;
function checkMouseForwarding() {
  if (!win || win.isDestroyed() || !win.isVisible()) return;
  const p = screen.getCursorScreenPoint(), b = win.getBounds();
  const moved = lastCursor && (p.x !== lastCursor.x || p.y !== lastCursor.y);
  lastCursor = p;
  const inside = p.x >= b.x && p.x < b.x + b.width && p.y >= b.y && p.y < b.y + b.height;
  if (!moved || !inside || Date.now() - lastPageMouseAt < 1500) { silentMoves = 0; return; }
  if (++silentMoves < 3 || Date.now() - lastReset < 30000) return;
  silentMoves = 0; lastReset = Date.now();
  resetMouseForwarding('the page stopped receiving mouse moves');
}

/** A command for the pet page (pet.js, shell.onCommand). */
function send(name, value) {
  if (!win || win.isDestroyed()) return;
  if (['talk', 'dictate', 'capture', 'rephrase'].includes(name)) { win.setAlwaysOnTop(true, 'screen-saver'); win.moveTop(); }
  win.webContents.send('pet:command', name, value);
}

function load() {
  if (win && !win.isDestroyed()) options.load(win);
}

let quitting = false;
app.on('before-quit', () => { quitting = true; });
app.on('child-process-gone', (_e, details) => logLine('helper process gone:', details.type, details.reason, details.exitCode));

function createWindow(preload) {
  win = new BrowserWindow({
    transparent: true, frame: false, resizable: false, movable: false, hasShadow: false,
    skipTaskbar: true, alwaysOnTop: true, show: false, backgroundColor: '#00000000',
    webPreferences: {
      preload,
      contextIsolation: true, nodeIntegration: false, sandbox: true,
      autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false,
    },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setIgnoreMouseEvents(true, { forward: true });
  placeWindow();
  win.once('ready-to-show', () => win.showInactive());
  // The window must never close on its own (Alt+F4 while the type box has focus would otherwise quit the pet).
  win.on('close', (e) => { if (!quitting) { e.preventDefault(); logLine('window close blocked'); } });
  // If the page's process dies (out of memory, GPU trouble after sleep), load it again.
  win.webContents.on('render-process-gone', (_e, details) => {
    logLine('pet page process gone:', details.reason, details.exitCode);
    setTimeout(load, 2000);
  });
  win.webContents.on('unresponsive', () => logLine('pet page unresponsive'));

  // The backend may not be up yet (Docker still starting): keep retrying quietly.
  win.webContents.on('did-fail-load', (_e, _code, _desc, _url, isMainFrame) => { if (isMainFrame) setTimeout(load, 3000); });
  // This window only ever shows the pet page; anything else opens in the normal browser.
  win.webContents.on('will-navigate', (e, url) => { if (!options.isPetPage(url)) e.preventDefault(); });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  load();
}

/** Sleep and locked screens: tell the app how long you were away, then put the window right. */
function watchPower() {
  let suspendedAt = 0;
  powerMonitor.on('suspend', () => { suspendedAt = Date.now(); logLine('suspend'); });
  powerMonitor.on('lock-screen', () => { suspendedAt = suspendedAt || Date.now(); });
  const wake = () => {
    logLine('resume');
    const away = suspendedAt ? Date.now() - suspendedAt : 0;
    if (options.onWake) options.onWake(away);
    suspendedAt = 0;
    setTimeout(() => {
      if (away >= 60000 || !away) reassertWindow('waking up');
      else { reassertWindow(); if (options.onShortWake) options.onShortWake(); }
    }, 2000);
  };
  powerMonitor.on('resume', wake);
  powerMonitor.on('unlock-screen', wake);
}

/** Create the window and keep it in place, on top and clickable. Call once, after the app is ready. */
function open({ preload, ...rest }) {
  options = rest;
  ipcMain.on('pet:ignore-mouse', (_e, ignore) => { lastPageMouseAt = Date.now(); win.setIgnoreMouseEvents(ignore, { forward: true }); });
  ipcMain.on('pet:lift', (_e, on, displayId) => {
    if (screen.getAllDisplays().some((d) => d.id === displayId)) homeId = displayId;
    lifted = !!on; placeWindow();
  });
  createWindow(preload);
  watchPower();
  for (const ev of ['display-metrics-changed', 'display-added', 'display-removed']) screen.on(ev, () => setTimeout(() => { reassertWindow(); sendDisplays(); }, 1000));
  // Other always-on-top windows (a full-screen Citrix or remote desktop session, full-screen video, some meeting apps)
  // put themselves above the strip whenever they are clicked: raise it back every few seconds. The strip is
  // click-through and see-through, so being on top costs nothing; moveTop never takes the keyboard focus.
  setInterval(() => {
    if (!win || win.isDestroyed()) return;
    win.setAlwaysOnTop(true, 'screen-saver');
    win.moveTop();
  }, 3000);
  setInterval(checkMouseForwarding, 400);
  return win;
}

module.exports = { open, load, send, sendDisplays, logLine };
