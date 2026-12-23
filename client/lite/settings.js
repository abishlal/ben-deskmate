// The friend app's settings, kept in settings.json in its own folder (%APPDATA%\Ben). They are changed in the tray
// menu; anything missing or unusable in the file falls back to the default.
const fs = require('fs');

const DEFAULTS = {
  waterMinutes: 60,          // 0 is off
  stretchMinutes: 60,        // 0 is off
  quietHours: true,
  quietStart: '22:00',
  quietEnd: '08:00',
  holdDuringCalls: true,
  stay: true,                // stay on screen
  christmas: 'auto',         // auto (all of December), on or off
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
  christmas: (v) => ['auto', 'on', 'off'].includes(v),
  animationsOff: (v) => Array.isArray(v) && v.every((name) => typeof name === 'string'),
};

function loadSettings(file) {
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) || {}; } catch {}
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
