// The friend app's settings, kept in settings.json in its own folder (%APPDATA%\Ben). They are changed in the tray
// menu; anything missing or unusable in the file falls back to the default.
const fs = require('fs');
const path = require('path');

// (in the installed app the pet page's files are in pet/, see "files" in package.json)
const { SEASONS } = require(fs.existsSync(path.join(__dirname, '../pet/seasons.js')) ? '../pet/seasons.js' : '../../server/web/pet/seasons.js');

const DEFAULTS = {
  waterMinutes: 60,          // 0 is off
  stretchMinutes: 60,        // 0 is off
  quietHours: true,
  quietStart: '22:00',
  quietEnd: '08:00',
  holdDuringCalls: true,
  stay: true,                // stay on screen
  season: 'auto',            // auto (by the calendar), off, or a season's name to show it whatever the date
  animationsOff: [],         // names from ANIMATIONS in main.js
  graphicsCard: false,
};

const isMinutes = (v) => Number.isInteger(v) && v >= 0 && v <= 24 * 60;
const isTime = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const VALID = {
  waterMinutes: isMinutes,
  stretchMinutes: isMinutes,
  quietStart: isTime,
  quietEnd: isTime,
  season: (v) => v === 'auto' || v === 'off' || Object.hasOwn(SEASONS, v),
  animationsOff: (v) => Array.isArray(v) && v.every((name) => typeof name === 'string'),
};

function loadSettings(file) {
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) || {}; } catch {}
  // Version 1.0 had only Christmas, on or off: that choice still counts.
  if (saved.season === undefined && saved.christmas) saved.season = saved.christmas === 'on' ? 'christmas' : saved.christmas;
  const settings = { ...DEFAULTS, animationsOff: [] };
  for (const key of Object.keys(DEFAULTS)) {
    const ok = VALID[key] || ((v) => typeof v === 'boolean');
    if (ok(saved[key])) settings[key] = saved[key];
  }
  return settings;
}

/** Written beside the old file and then swapped in, so switching the PC off halfway cannot leave half a file. */
function saveSettings(file, settings) {
  fs.writeFileSync(file + '.new', JSON.stringify(settings, null, 2) + '\n');
  fs.renameSync(file + '.new', file);
}

module.exports = { loadSettings, saveSettings, DEFAULTS };
