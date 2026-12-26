// Try out Ben's animations: a window with a button for each one, and Keep or Remove next to it.  npm run try
// It runs a Ben-lite of its own with its own settings, so an installed Ben is left alone. Not part of the installer.
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const GROUPS = require('./animations.js');

const DIR = path.join(__dirname, '..', 'out', 'try'), DATA = app.commandLine.getSwitchValue('user-data-dir') || path.join(DIR, 'data'), CHOICES = path.join(DIR, 'choices.json');
const OUTFITS = ['outfit', 'nyoutfit', 'shawl'];
const NAMES = [...GROUPS.flatMap((g) => g.items.map(([name]) => name)), 'surprise'];
const allOffBut = (...on) => NAMES.filter((n) => !on.includes(n) && !OUTFITS.includes(n));

// Everything off and no reminders: he does only what a button asks for.
for (const dir of [DIR, DATA]) fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(DATA, 'settings.json'), JSON.stringify({ stay: true, season: 'kites', animationsOff: allOffBut(), waterMinutes: 0, stretchMinutes: 0 }));
if (!app.commandLine.hasSwitch('user-data-dir')) app.commandLine.appendSwitch('user-data-dir', DATA);
app.setPath('userData', DATA);
require('../lite/main.js');

let panel = null;
const pet = () => BrowserWindow.getAllWindows().find((w) => w !== panel && !w.isDestroyed());
/** What was marked so far (of the animations that still exist). */
const readChoices = () => { try { return Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync(CHOICES, 'utf8'))).filter(([name]) => NAMES.includes(name))); } catch { return {}; } };

/** Runs in the pet page. Plays one thing, and resolves when it is over ('stopped' when another button was pressed). */
async function inPage(what, off, season, day) {
  const T = window.__try = window.__try || { turn: 0, Real: Date }, turn = ++T.turn, Real = T.Real;
  window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(day); } };   // the date he thinks it is
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), pet = window.__pet;
  const until = async (ok, max) => { const t = performance.now(); while (turn === T.turn && !ok() && performance.now() - t < max) await wait(50); return turn === T.turn && ok(); };
  const set = (names) => window.__tryOff(names, season);
  const free = () => { const m = pet.motion(), s = pet.state(); return s.present && !m.entrance && !m.exiting && !m.activity && !s.flying && !s.held && !s.stunned; };
  set(off.all);                                   // stops what is playing
  if (what && what.stop) { pet.setStay(true); if (!pet.state().present || pet.motion().exiting) pet.arrive('rise'); await until(free, 9000); return 'stopped'; }
  if (pet.motion().exiting || !pet.state().present) pet.arrive('rise');
  pet.setStay(true);
  if (!await until(free, 12000)) return turn === T.turn ? 'he was still busy' : 'stopped';
  set(off.now);
  await wait(500);                                // time to change clothes
  if (turn !== T.turn) return 'stopped';
  const { scene, arrive, leave, show, fling, ...options } = what;
  if (scene) {
    if (!pet.scene(scene, options)) return 'it did not start';
    await until(() => !pet.motion().activity, 90000);
  } else if (show) {
    await until(() => pet.motion().anim === 'idle', 20000);   // he may be out for a stroll
    if (show !== 'sip') pet.play(show, 2600);
    await until(() => false, 6000);
  } else if (fling) {
    pet.fling(...fling); await wait(300); await until(free, 9000);
  } else {
    pet.setStay(false); pet.leave(leave || 'hop');
    if (!await until(() => !pet.state().present, 30000)) return 'stopped';
    await wait(700);
    if (turn !== T.turn) return 'stopped';
    pet.arrive(arrive || 'rise'); pet.setStay(true);
    await until(() => !pet.motion().entrance, 20000); await wait(600);
  }
  if (turn !== T.turn) return 'stopped';
  if (!what.alsoOn) set(off.all);
  return 'done';
}

async function play(name, index) {
  const w = pet();
  if (!w) return 'Ben is not running';
  if (!name) return run(w, { stop: true }, allOffBut(), 'kites', new Date().toISOString());
  const group = GROUPS.find((g) => g.items.some(([n]) => n === name)), what = group.items.find(([n]) => n === name)[3][index][1];
  return run(w, what, allOffBut(name, what.alsoOn), group.season, what.at || group.day);
}
function run(w, what, now, season, day) {
  const code = `window.__tryOff = (off, season) => __pet.setAnimations(off, season);
    (${inPage})(${JSON.stringify(what)}, ${JSON.stringify({ all: allOffBut(), now })}, ${JSON.stringify(season)}, ${JSON.stringify(day)})`;
  return w.webContents.executeJavaScript(code).catch((e) => `something went wrong: ${e.message}`);
}

function openPanel() {
  const { workArea } = require('electron').screen.getPrimaryDisplay();
  panel = new BrowserWindow({
    x: workArea.x + 24, y: workArea.y + 24, width: 620, height: Math.min(860, workArea.height - 48), minWidth: 420, title: "Try Ben's animations",
    autoHideMenuBar: true, icon: path.join(__dirname, '..', 'lite', 'icon.png'), webPreferences: { nodeIntegration: true, contextIsolation: false },   // (a page of our own, from disk)
  });
  panel.loadFile(path.join(__dirname, 'panel.html'));
  panel.on('closed', () => { panel = null; app.quit(); });
}
ipcMain.handle('try:list', () => ({ groups: GROUPS, choices: readChoices() }));
ipcMain.handle('try:play', (_e, name, index) => play(name, index));
ipcMain.handle('try:choose', (_e, name, choice) => {
  const choices = readChoices();
  if (choice) choices[name] = choice; else delete choices[name];
  fs.writeFileSync(CHOICES, JSON.stringify(choices, null, 2) + '\n');
});
app.on('second-instance', () => { if (panel) { if (panel.isMinimized()) panel.restore(); panel.focus(); } });
app.whenReady().then(() => { if (app.hasSingleInstanceLock()) openPanel(); });
