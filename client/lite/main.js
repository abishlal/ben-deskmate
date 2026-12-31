// Ben for friends: the pet on its own, with water and stretch reminders. No server, account, microphone or internet.
// It shows the same page as the full Ben (server/web/pet), from disk, and answers it in place of the server.
// Everything is set in the tray menu.
const { app, Tray, Menu, globalShortcut, ipcMain, nativeImage, powerMonitor, session } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');
const petWindow = require('../window.js');
const { logLine, send, sendDisplays } = petWindow;
const { micInUse } = require('../calls.js');
const { createReminders, pauseEnd } = require('./reminders.js');
const { loadSettings, saveSettings } = require('./settings.js');

// Also the name of the "Start with Windows" entry, which the uninstaller removes (installer.nsh).
const APP_ID = 'Ben.Deskmate';
app.setName('Ben');
app.setAppUserModelId(APP_ID);
if (!app.commandLine.hasSwitch('user-data-dir')) app.setPath('userData', path.join(app.getPath('appData'), 'Ben'));

const PAGE = app.isPackaged ? path.join(__dirname, '..', 'pet', 'index.html')
  : path.join(__dirname, '..', '..', 'server', 'web', 'pet', 'index.html');
const PAGE_URL = pathToFileURL(PAGE).href;
const SETTINGS_FILE = path.join(app.getPath('userData'), 'settings.json');
const settings = loadSettings(SETTINGS_FILE);

// Drawn by the graphics card, the window can stop painting after the PC has slept a number of times: Ben is there
// but cannot be seen. So he is drawn by the processor unless the friend chooses otherwise.
if (!settings.graphicsCard) app.disableHardwareAcceleration();

// Ben never goes online, so do not look up the PC's proxy settings either (Chromium would at every start).
app.commandLine.appendSwitch('no-proxy-server');

const HIDE_HOTKEY = 'Control+Alt+X';
const AWAY_S = 120;                     // no keyboard or mouse for this long: nobody is there to see a reminder
const GLASS_MS = 120000;                // how long he holds out the water

const TEXTS = {
  water: [
    'Time for some water. Grab a glass and take a few sips.',
    'Quick reminder to drink some water. Your brain works better hydrated.',
    'Water break! Have a glass, then carry on.',
    "It's been a while since your last drink. How about some water?",
  ],
  stretch: [
    "You've been at it for a while. Stand up, stretch, and look at something far away for a minute.",
    'Time for a short break. Roll your shoulders, stand up, and come back fresh.',
    'Quick break? A minute away from the screen will help your eyes and your back.',
  ],
};
// What can be switched off, by the page's names (animOn in pet.js).
const ANIMATIONS = {
  rope: 'Rope climbing', ball: 'Beach ball', read: 'Reading a book', exercise: 'Jumping jacks and dance',
  plane: 'Paper plane', doze: 'Dozing at night', abseil: 'Abseil entrance', climbout: 'Climb-out exit', catch: 'Rope catch',
};
// The same for each season's theme, by its name in seasons.js.
const SEASON_ANIMATIONS = {
  newyear: ['New Year (1 to 10 January)', {
    nyoutfit: 'Party hat and headband', confetti: 'Confetti for the new year', fitness: 'Getting fit',
    smoothie: 'Green smoothie', balloons: 'Balloon entrance',
  }],
  kites: ['Kites and Pongal (11 to 31 January)', {
    shawl: 'Shoulder cloth and garland', coffee: 'Filter coffee', pot: 'Pongal pot (until 22 January)',
    cow: 'The cow and the sugarcane (until 22 January)', tricolour: 'Republic Day paper planes (25 and 26 January)',
    kiteride: 'Kite entrance', cart: 'Bullock cart exit', kiteflying: 'Kite flying (10 to 20 January)',
  }],
  christmas: ['Christmas (December)', {
    outfit: 'Christmas outfit', snowman: 'Building a snowman', snowball: 'Snowball fight', cocoa: 'Hot cocoa', sled: 'Sledding',
    skate: 'Ice skating', sleigh: 'Sleigh entrance', snowexit: 'Snow dive and sled exits', snowland: 'Powder snow landing',
  }],
};

let win = null, tray = null;
let connected = false;      // the page is loaded and listening
let hotkeyOk = true;
// Hidden and paused last until the friend changes them; a restart for the graphics card setting passes them on.
const passedOn = (name) => { const arg = process.argv.find((a) => a.startsWith(`--${name}=`)); return arg ? Number(arg.split('=')[1]) || 0 : 0; };
let hidden = !!passedOn('hidden');
let pausedUntil = passedOn('paused-until');
let quitReason = 'unknown (Windows shutdown or sign-out, or the process was ended)';
const reminders = createReminders(Date.now());

process.on('uncaughtException', (e) => logLine('uncaught exception:', e && e.stack || e));
process.on('unhandledRejection', (e) => logLine('unhandled rejection:', e && e.stack || e));

const message = (m) => { if (win && !win.isDestroyed()) win.webContents.send('pet:message', m); };

// ---- reminders ----
let askingCalls = false;
function checkReminders() {
  const now = Date.now(), idle = powerMonitor.getSystemIdleTime();
  reminders.tick(now, idle);
  if (pausedUntil && now >= pausedUntil) setPaused(0);
  if (idle >= AWAY_S || powerMonitor.getSystemIdleState(AWAY_S) === 'locked') return;
  const kind = reminders.due(now, settings);
  if (!kind || askingCalls || !canRemind()) return;
  if (!settings.holdDuringCalls) { remind(kind); return; }
  askingCalls = true;                   // only asked when something is due
  micInUse((busy) => { askingCalls = false; if (!busy && canRemind()) remind(kind); });
}
const canRemind = () => connected && !hidden && !pausedUntil;

function remind(kind) {
  const text = TEXTS[kind][Math.floor(Math.random() * TEXTS[kind].length)];
  // The page calls a stretch reminder "break". No toast: the bubble only, without a Windows notification.
  // snooze: the bubble shows "Remind me in 10 minutes", which comes back as { type: 'snooze' } (see pet:to-app below).
  message({ type: 'notify', kind: kind === 'stretch' ? 'break' : kind, title: '', body: text, has_audio: false, toast: false, snooze: true,
    ...(kind === 'water' ? { show_ms: GLASS_MS } : {}) });
  reminders.shown(kind, Date.now());
  logLine('reminder:', kind);
}

// ---- what the friend can change ----
function change(key, value) {
  settings[key] = value;
  try { saveSettings(SETTINGS_FILE, settings); } catch (e) { logLine('could not save the settings:', e.message); }
  buildMenu();
}
function setMinutes(kind, minutes) {
  reminders.restart(kind, Date.now());   // counted from the moment it is chosen
  change(`${kind}Minutes`, minutes);
}
function setAnimation(name, on) {
  change('animationsOff', settings.animationsOff.filter((n) => n !== name).concat(on ? [] : name));
  sendAnimations();
}
const sendAnimations = () => message({ type: 'animations', off: settings.animationsOff, season: settings.season });

function setHidden(on) {
  hidden = on;
  send('hidden', on);
  showState();
}
function setPaused(minutes) {   // 0 resumes; a pause ends by itself
  pausedUntil = pauseEnd(Date.now(), minutes);
  showState();
}
/** Clicked in the tray, or started a second time: bring him back if he is hidden, otherwise he waves. */
function callHim() { if (hidden) setHidden(false); else send('talk'); }

function setGraphicsCard(on) {
  change('graphicsCard', on);
  const args = process.argv.slice(1).filter((a) => !/^--(hidden|paused-until)=/.test(a));
  app.relaunch({ args: [...args, `--hidden=${hidden ? 1 : 0}`, `--paused-until=${pausedUntil}`] });
  quitReason = 'restarting for the graphics card setting';
  app.quit();
}

// Start with Windows: a per-user startup entry. The same path and arguments must be used to read it back.
const LOGIN_ITEM = { path: process.execPath, args: app.isPackaged ? [] : [__filename] };
function setAutostart(on) {
  app.setLoginItemSettings({ openAtLogin: on, ...LOGIN_ITEM });
  logLine('start with Windows', on ? 'on' : 'off');
  buildMenu();
}

// ---- tray ----
const icons = {};
function loadIcons() {
  const icon = nativeImage.createFromPath(path.join(__dirname, 'icon.png')).resize({ width: 32, height: 32, quality: 'best' });
  const pixels = icon.toBitmap(), { width, height } = icon.getSize();
  for (let i = 0; i < pixels.length; i += 4) pixels[i] = pixels[i + 1] = pixels[i + 2] = Math.round((pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3);
  icons.normal = icon;
  icons.dim = nativeImage.createFromBitmap(pixels, { width, height });   // grey while he is hidden or paused
}
const clock = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

function showState() {
  tray.setImage(hidden || pausedUntil ? icons.dim : icons.normal);
  tray.setToolTip(hidden ? 'Ben is hidden' : pausedUntil ? `Ben: reminders paused until ${clock(pausedUntil)}` : 'Ben');
  buildMenu();
}

function buildMenu() {
  const tick = (label, checked, click) => ({ label, type: 'checkbox', checked, click: (item) => click(item.checked) });
  const choice = (options, current, click) => options.map(([value, label]) => ({ label, type: 'radio', checked: value === current, click: () => click(value) }));
  const every = (kind) => choice([[0, 'Off'], ...[30, 60, 90, 120].map((m) => [m, `Every ${m} minutes`])], settings[`${kind}Minutes`], (m) => setMinutes(kind, m));
  const hours = (from, count) => Array.from({ length: count }, (_, i) => {
    const h = (from + i) % 24;
    return [`${String(h).padStart(2, '0')}:00`, `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`];
  });
  const switches = (names) => Object.entries(names).map(([name, label]) => tick(label, !settings.animationsOff.includes(name), (on) => setAnimation(name, on)));

  tray.setContextMenu(Menu.buildFromTemplate([
    tick(`Hide Ben  (${hotkeyOk ? 'Ctrl + Alt + X' : 'shortcut taken by another app'})`, hidden, setHidden),
    { label: pausedUntil ? `Pause reminders  (until ${clock(pausedUntil)})` : 'Pause reminders', submenu: [
      // Plain items, not radio ones: a radio group always shows one as picked, also when nothing is paused.
      ...[[30, 'For 30 minutes'], [60, 'For 1 hour'], [120, 'For 2 hours'], [180, 'For 3 hours']].map(([m, label]) => ({ label, click: () => setPaused(m) })),
      ...(pausedUntil ? [{ type: 'separator' }, { label: 'Resume reminders', click: () => setPaused(0) }] : []),
    ] },
    { type: 'separator' },
    { label: 'Water reminder', submenu: every('water') },
    { label: 'Stretch reminder', submenu: every('stretch') },
    { label: 'Quiet hours', submenu: [
      tick('No reminders during quiet hours', settings.quietHours, (on) => change('quietHours', on)),
      { label: 'From', enabled: settings.quietHours, submenu: choice(hours(18, 9), settings.quietStart, (t) => change('quietStart', t)) },
      { label: 'Until', enabled: settings.quietHours, submenu: choice(hours(4, 9), settings.quietEnd, (t) => change('quietEnd', t)) },
    ] },
    tick('Hold reminders during calls', settings.holdDuringCalls, (on) => change('holdDuringCalls', on)),
    { type: 'separator' },
    tick('Stay on screen', settings.stay, (on) => { change('stay', on); message({ type: 'stay', on }); }),
    { label: 'Animations', submenu: switches(ANIMATIONS) },
    { label: 'Seasonal theme', submenu: [
      ...choice([['auto', 'By the calendar'], ['newyear', 'New Year, whatever the date'], ['kites', 'Kites and Pongal, whatever the date'],
        ['christmas', 'Christmas, whatever the date'], ['off', 'Never']],
        settings.season, (season) => { change('season', season); sendAnimations(); }),
      { type: 'separator' },
      ...switches({ surprise: 'A special scene each day in January' }),
      ...Object.values(SEASON_ANIMATIONS).map(([label, names]) => ({ label, submenu: switches(names) })),
    ] },
    { type: 'separator' },
    tick('Use graphics card  (less work for the processor; restarts Ben)', settings.graphicsCard, setGraphicsCard),
    tick('Start with Windows', app.getLoginItemSettings(LOGIN_ITEM).openAtLogin, setAutostart),
    { label: 'Quit', click: () => { quitReason = 'Quit from the tray menu'; app.quit(); } },
  ]));
}

// ---- start ----
app.on('before-quit', () => logLine('quitting:', quitReason));
app.on('second-instance', () => callHim());
if (!app.requestSingleInstanceLock()) { quitReason = 'another copy was already running'; app.quit(); }
else app.whenReady().then(() => {
  // Nothing on the page needs a permission (the microphone least of all) or the internet.
  session.defaultSession.setPermissionRequestHandler((_wc, _permission, done) => done(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (details, done) => {
    logLine('blocked a request to', details.url);
    done({ cancel: true });
  });

  logLine('started', process.argv.slice(1).join(' '));
  loadIcons();
  tray = new Tray(icons.normal);
  tray.on('click', () => callHim());
  try { hotkeyOk = globalShortcut.register(HIDE_HOTKEY, () => setHidden(!hidden)); } catch { hotkeyOk = false; }
  if (!hotkeyOk) logLine('Ctrl+Alt+X is taken by another app');
  showState();

  ipcMain.on('pet:ready', () => sendDisplays());
  // The page is up, or was loaded again after sleep: the "hello" the server would send.
  ipcMain.on('pet:connect', () => {
    connected = true;
    message({ type: 'hello', voice: true, stay: settings.stay, hidden, animations_off: settings.animationsOff, season: settings.season });
  });
  ipcMain.on('pet:to-app', (_e, m) => {
    if (m && m.type === 'drink') reminders.restart('water', Date.now());
    if (m && m.type === 'snooze') {   // the page calls the stretch reminder "break"
      const kind = m.kind === 'break' ? 'stretch' : m.kind;
      if (kind === 'water' || kind === 'stretch') { reminders.snooze(kind, Date.now()); logLine('reminder put off 10 minutes:', kind); }
    }
  });

  win = petWindow.open({
    preload: path.join(__dirname, 'preload.js'),
    load: (w) => { connected = false; w.loadFile(PAGE).catch(() => {}); },
    isPetPage: (url) => url === PAGE_URL,
  });
  powerMonitor.on('shutdown', () => { quitReason = 'Windows shutting down'; });
  setInterval(checkReminders, 5000);
});

app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => { quitReason = 'all windows closed'; app.quit(); });
