// The seasonal themes: when each one shows, his New Year story, and the setting carried over from version 1.0.
// npm run test:lite
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const seasons = require('../../server/web/pet/seasons.js');
const { loadSettings } = require('./settings.js');

const day = (y, m, d, h = 12, min = 0) => new Date(y, m - 1, d, h, min);

test('by the calendar, each season starts and ends at midnight', () => {
  const showing = [
    [day(2026, 11, 30, 23, 59), null], [day(2026, 12, 1, 0, 0), 'christmas'], [day(2026, 12, 31, 23, 59), 'christmas'],
    [day(2027, 1, 1, 0, 0), 'newyear'], [day(2027, 1, 10, 23, 59), 'newyear'], [day(2027, 1, 11, 0, 0), 'kites'],
    [day(2027, 1, 31, 23, 59), 'kites'], [day(2027, 2, 1, 0, 0), null], [day(2027, 7, 1), null],
  ];
  for (const [at, want] of showing) assert.strictEqual(seasons.current('auto', at), want, at.toString());
});

test('a season can be shown whatever the date, or never', () => {
  assert.strictEqual(seasons.current('christmas', day(2027, 7, 1)), 'christmas');
  assert.strictEqual(seasons.current('newyear', day(2026, 12, 24)), 'newyear');
  assert.strictEqual(seasons.current('kites', day(2027, 7, 1)), 'kites');
  assert.strictEqual(seasons.current('off', day(2026, 12, 24)), null);
  assert.strictEqual(seasons.current('nonsense', day(2026, 12, 24)), null);
  assert.strictEqual(seasons.current('toString', day(2026, 12, 24)), null);
});

test('kite flying from 10 to 20 January', () => {
  const flying = [[day(2027, 1, 9, 23, 59), false], [day(2027, 1, 10, 0, 0), true], [day(2027, 1, 20, 23, 59), true], [day(2027, 1, 21, 0, 0), false]];
  for (const [at, want] of flying) assert.strictEqual(seasons.kiteFlying('auto', at), want, at.toString());
  assert.strictEqual(seasons.kiteFlying('kites', day(2027, 7, 1)), true);
  assert.strictEqual(seasons.kiteFlying('off', day(2027, 1, 14)), false);
});

test('no two seasons share a day', () => {
  for (let at = day(2028, 1, 1); at.getFullYear() === 2028; at.setDate(at.getDate() + 1)) {
    const today = (at.getMonth() + 1) * 100 + at.getDate();
    const on = Object.values(seasons.SEASONS).filter(({ from, to }) => today >= from[0] * 100 + from[1] && today <= to[0] * 100 + to[1]);
    assert.ok(on.length <= 1, at.toString());
  }
});

test('his resolution falls apart from day to day', () => {
  const story = Array.from({ length: 10 }, (_, i) => seasons.resolution(day(2027, 1, i + 1)));
  assert.deepStrictEqual(story, ['resolve', 'resolve', 'resolve', 'lift', 'rope', 'yoga', 'snack', 'nap', 'crossoff', 'crossoff']);
  assert.strictEqual(seasons.newYearOutfit(day(2027, 1, 3)), 'party');
  assert.strictEqual(seasons.newYearOutfit(day(2027, 1, 4)), 'gym');
  for (let d = 1; d <= 31; d++) assert.ok(seasons.resolution(day(2027, 3, d)), `31-day month, day ${d}`);
});

test('the year he welcomes', () => {
  assert.strictEqual(seasons.newYear(day(2027, 1, 4)), 2027);
  assert.strictEqual(seasons.newYear(day(2026, 12, 26)), 2027);
});

test('a special scene for each day of the kite weeks', () => {
  const scenes = Array.from({ length: 21 }, (_, i) => seasons.scene(day(2027, 1, i + 11)));
  assert.deepStrictEqual(scenes[3], { kind: 'pot', ending: 'overflows' });   // Pongal itself, the 14th
  assert.strictEqual(scenes[5].kind, 'cow');                                  // the day for thanking the cattle, the 16th
  for (let i = 1; i < 12; i++) assert.notDeepStrictEqual(scenes[i], scenes[i - 1], `January ${i + 11}`);
  const endings = (kind) => [...new Set(scenes.filter((s) => s.kind === kind).map((s) => s.ending))].sort();
  assert.deepStrictEqual(endings('pot'), ['burns', 'overflows', 'perfect']);
  assert.deepStrictEqual(endings('cow'), ['fed', 'steals', 'tugs']);
  for (let d = 11; d <= 31; d++) {
    const at = day(2027, 1, d), { kind } = seasons.scene(at);
    assert.strictEqual(seasons.pongal(at), d <= 22, `pongal, January ${d}`);
    assert.strictEqual(kind === 'planes', d === 25 || d === 26, `planes, January ${d}`);
    if (kind === 'pot' || kind === 'cow') assert.ok(seasons.pongal(at), `January ${d}`);
  }
  for (let at = day(2028, 1, 1); at.getFullYear() === 2028; at.setDate(at.getDate() + 1)) assert.ok(['coffee', 'pot', 'cow', 'planes'].includes(seasons.scene(at).kind), at.toString());
});

test('the switches in the tray menu are the ones the pet page asks for', () => {
  const main = fs.readFileSync(path.join(__dirname, 'main.js'), 'utf8'), page = fs.readFileSync(path.join(__dirname, '../../server/web/pet/pet.js'), 'utf8');
  for (const name of ['surprise', 'shawl', 'coffee', 'pot', 'cow', 'tricolour', 'kiteride', 'cart', 'kiteflying']) {
    assert.match(main, new RegExp(`\\b${name}: '`), name);
    assert.ok(page.includes(`'${name}'`) || page.includes(` ${name}: 'kites'`), name);
  }
});

test('the Christmas choice made in version 1.0 still counts', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ben-seasons-')), file = path.join(dir, 'settings.json');
  const load = (saved) => { fs.writeFileSync(file, JSON.stringify(saved)); return loadSettings(file).season; };
  try {
    assert.strictEqual(load({ christmas: 'on' }), 'christmas');
    assert.strictEqual(load({ christmas: 'off' }), 'off');
    assert.strictEqual(load({ christmas: 'auto' }), 'auto');
    assert.strictEqual(load({ christmas: 'on', season: 'newyear' }), 'newyear');
    assert.strictEqual(load({ season: 'easter' }), 'auto');
    assert.strictEqual(load({}), 'auto');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
