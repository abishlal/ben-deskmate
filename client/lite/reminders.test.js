// The friend app's reminder timing and settings, with a made-up clock: npm run test:lite
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createReminders, inQuietHours, pauseEnd, SNOOZE_MS } = require('./reminders.js');
const { loadSettings, saveSettings, DEFAULTS } = require('./settings.js');

const MINUTE = 60000;
const at = (h, m = 0, day = 5) => new Date(2027, 0, day, h, m).getTime();

/** Runs the clock in 5-second steps. idle(now) is the seconds without input; held(now) holds reminders back. */
function run(from, to, settings = {}, { idle = () => 0, held = () => false, drink = () => false, reminders = createReminders(from) } = {}) {
  const s = { ...DEFAULTS, ...settings }, seen = [];
  for (let now = from; now <= to; now += 5000) {
    reminders.tick(now, idle(now));
    if (drink(now)) reminders.restart('water', now);
    if (idle(now) >= 120 || held(now)) continue;
    const kind = reminders.due(now, s);
    if (kind) { reminders.shown(kind, now); seen.push(`${kind} ${Math.round((now - from) / MINUTE)}`); }
  }
  return seen;
}

test('both every hour: stretch goes first, water ten minutes later', () => {
  assert.deepStrictEqual(run(at(9), at(11, 30)), ['stretch 60', 'water 70', 'stretch 120', 'water 130']);
});

test('they are never closer than ten minutes, whichever comes first', () => {
  const seen = run(at(8), at(22), { waterMinutes: 30, stretchMinutes: 90 }).map((s) => Number(s.split(' ')[1]));
  assert.ok(seen.length > 20);
  for (let i = 1; i < seen.length; i++) assert.ok(seen[i] - seen[i - 1] >= 10, `${seen[i - 1]} then ${seen[i]}`);
});

test('off is off', () => {
  assert.deepStrictEqual(run(at(9), at(15), { waterMinutes: 0, stretchMinutes: 0 }), []);
  assert.deepStrictEqual(run(at(9), at(10, 5), { stretchMinutes: 0 }), ['water 60']);
});

test('a drink restarts the water timer', () => {
  assert.deepStrictEqual(run(at(9), at(10, 45), { stretchMinutes: 0 }, { drink: (now) => now === at(9, 40) }), ['water 100']);
});

test('five minutes away restarts the stretch timer, four do not', () => {
  const away = (minutes) => (now) => { const s = (now - at(9, 30)) / 1000; return s > 0 && s <= minutes * 60 ? s : 0; };
  assert.deepStrictEqual(run(at(9), at(10, 30), { waterMinutes: 0 }, { idle: away(4) }), ['stretch 60']);
  assert.deepStrictEqual(run(at(9), at(10, 40), { waterMinutes: 0 }, { idle: away(6) }), ['stretch 96']);
});

test('sleep counts as a break, even when a key press woke the PC', () => {
  const reminders = createReminders(at(9));
  run(at(9), at(9, 50), {}, { reminders });
  assert.deepStrictEqual(run(at(10, 30), at(11, 35), { waterMinutes: 0 }, { reminders }), ['stretch 60']);
});

test('a held reminder appears once when the hold ends', () => {
  assert.deepStrictEqual(run(at(9), at(14, 30), { stretchMinutes: 0 }, { held: (now) => now < at(14) }), ['water 300']);
});

test('nothing in quiet hours; water once when they end', () => {
  assert.deepStrictEqual(run(at(22), at(31, 30), { stretchMinutes: 0 }), []);
  assert.deepStrictEqual(run(at(22), at(32, 30), { stretchMinutes: 0 }), ['water 600']);
  assert.deepStrictEqual(run(at(22), at(23, 5), { stretchMinutes: 0, quietHours: false }), ['water 60']);
});

test('quiet hours across midnight, within a day, and empty', () => {
  const quiet = (h, m, from, until) => inQuietHours(new Date(2027, 0, 5, h, m), from, until);
  assert.deepStrictEqual([quiet(21, 59, '22:00', '08:00'), quiet(22, 0, '22:00', '08:00'), quiet(3, 0, '22:00', '08:00'), quiet(8, 0, '22:00', '08:00')], [false, true, true, false]);
  assert.deepStrictEqual([quiet(0, 30, '01:00', '08:00'), quiet(2, 0, '01:00', '08:00'), quiet(9, 0, '01:00', '08:00')], [false, true, false]);
  assert.strictEqual(quiet(8, 0, '08:00', '08:00'), false);
});

test('the clock set back does not silence him for hours', () => {
  const reminders = createReminders(at(15));
  run(at(15), at(15, 30), {}, { reminders });
  assert.deepStrictEqual(run(at(9), at(10, 15), {}, { reminders }), ['stretch 60', 'water 70']);
});

test('a pause lasts as long as chosen', () => {
  const now = at(9);
  assert.deepStrictEqual([30, 60, 120, 180].map((m) => pauseEnd(now, m)), [at(9, 30), at(10), at(11), at(12)]);
  assert.deepStrictEqual([0, 45, undefined].map((m) => pauseEnd(now, m)), [0, 0, 0]);
});

test('remind me in 10 minutes: the same reminder comes back ten minutes later, then keeps its usual time', () => {
  assert.strictEqual(SNOOZE_MS, 10 * MINUTE);
  const reminders = createReminders(at(9));
  assert.deepStrictEqual(run(at(9), at(10)), ['stretch 60']);   // the plain run, for comparison
  run(at(9), at(10), {}, { reminders });                          // stretch shown at 10:00
  reminders.snooze('stretch', at(10));
  // back at 10:10 (water, due at 10:00, waits its ten minutes after that), then both an hour after they were shown
  assert.deepStrictEqual(run(at(10), at(11, 25), {}, { reminders }), ['stretch 10', 'water 20', 'stretch 70', 'water 80']);
});

test('remind me in 10 minutes for water, and a drink in between cancels it', () => {
  const a = createReminders(at(9));
  run(at(9), at(10, 10), { stretchMinutes: 0 }, { reminders: a });   // water at 10:00
  a.snooze('water', at(10, 10));
  assert.deepStrictEqual(run(at(10, 10), at(10, 30), { stretchMinutes: 0 }, { reminders: a }), ['water 10']);
  const b = createReminders(at(9));
  run(at(9), at(10, 10), { stretchMinutes: 0 }, { reminders: b });
  b.snooze('water', at(10, 10));
  assert.deepStrictEqual(run(at(10, 10), at(10, 30), { stretchMinutes: 0 }, { reminders: b, drink: (now) => now === at(10, 15) }), []);
});

test('a put-off reminder still waits for quiet hours and for a pause', () => {
  const r = createReminders(at(21));
  run(at(21), at(21, 55), { stretchMinutes: 0, waterMinutes: 30 }, { reminders: r });
  r.snooze('water', at(21, 55));
  assert.deepStrictEqual(run(at(21, 55), at(22, 20), { stretchMinutes: 0, waterMinutes: 120, quietHours: true, quietStart: '22:00', quietEnd: '08:00' }, { reminders: r }), []);
  const p = createReminders(at(9));
  run(at(9), at(10), { stretchMinutes: 0 }, { reminders: p });
  p.snooze('water', at(10));
  assert.deepStrictEqual(run(at(10), at(10, 30), { stretchMinutes: 0 }, { reminders: p, held: (now) => now < at(10, 20) }), ['water 20']);
});

test('settings: saved, read back, and repaired', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ben-')), 'settings.json');
  assert.deepStrictEqual(loadSettings(file), DEFAULTS);
  const changed = { ...DEFAULTS, waterMinutes: 90, stay: false, animationsOff: ['ball'], quietStart: '23:00' };
  saveSettings(file, changed);
  assert.deepStrictEqual(loadSettings(file), changed);
  fs.writeFileSync(file, '{"waterMinutes": "soon", "quietEnd": "25:00", "stay": 1, "stretchMinutes": 30, "extra": true}');
  assert.deepStrictEqual(loadSettings(file), { ...DEFAULTS, stretchMinutes: 30 });
  fs.writeFileSync(file, '{"waterMin');
  assert.deepStrictEqual(loadSettings(file), DEFAULTS);
});
