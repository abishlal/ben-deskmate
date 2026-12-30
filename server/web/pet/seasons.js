/* Ben's seasonal themes and when each one shows. The only place the dates are kept: the pet page reads them
 * (window.seasons), and so do the checks (client/lite/seasons.test.js). The setting is
 *   'auto' (by the calendar), 'off', or the name of a season to show it whatever the date. */
((root) => {
  // [month, day], both ends included
  const SEASONS = {
    christmas: { from: [12, 1], to: [12, 31] },
    newyear: { from: [1, 1], to: [1, 10] },
    kites: { from: [1, 11], to: [1, 31] },
  };
  const key = ([month, day]) => month * 100 + day;

  /** The season showing on that day, or null. */
  function current(mode = 'auto', at = new Date()) {
    if (Object.hasOwn(SEASONS, mode)) return mode;
    if (mode !== 'auto') return null;
    const today = key([at.getMonth() + 1, at.getDate()]);
    for (const [name, { from, to }] of Object.entries(SEASONS)) if (today >= key(from) && today <= key(to)) return name;
    return null;
  }

  // ---- New Year: "New Year, new Ben". His resolution to get fit falls apart from day to day.
  const RESOLUTION = ['resolve', 'resolve', 'resolve', 'lift', 'rope', 'yoga', 'snack', 'nap', 'crossoff', 'crossoff'];
  /** Which day of the story it is, 1 to 10. Switched on by hand outside those dates, it runs round every ten days. */
  const storyDay = (at = new Date()) => (at.getDate() - 1) % RESOLUTION.length + 1;
  const resolution = (at = new Date()) => RESOLUTION[storyDay(at) - 1];
  /** A party hat for the first three days, then the headband. */
  const newYearOutfit = (at = new Date()) => (storyDay(at) <= 3 ? 'party' : 'gym');
  /** The year being welcomed (the next one, when the theme is switched on late in the year). */
  const newYear = (at = new Date()) => at.getFullYear() + (at.getMonth() >= 6 ? 1 : 0);

  // ---- Kites and Pongal, 11 to 31 January: the special scene of each day, as [activity, ending].
  const SCENES = [
    ['cow', 'tugs'], ['pot', 'burns'], ['cow', 'steals'], ['pot', 'overflows'], ['pot', 'perfect'], ['cow', 'fed'],   // 11 to 16
    ['pot', 'burns'], ['cow', 'steals'], ['pot', 'perfect'], ['cow', 'fed'], ['cow', 'tugs'], ['pot', 'overflows'],   // 17 to 22
    ['coffee'], ['coffee'], ['planes'], ['planes'], ['coffee'], ['coffee'], ['coffee'], ['coffee'], ['coffee'],       // 23 to 31
  ];
  const january = (at) => at.getMonth() === 0 && at.getDate() >= 11;
  /** The Pongal pot and the cow: 11 to 22 January, or any day the theme is switched on by hand outside those weeks. */
  const pongal = (at = new Date()) => !january(at) || at.getDate() <= 22;
  /** The three-coloured paper planes: only for Republic Day, 26 January, and the day before. */
  const republicDay = (at = new Date()) => at.getMonth() === 0 && (at.getDate() === 25 || at.getDate() === 26);
  /** The special scene of that day: { kind, ending }. Outside those dates it runs round every three weeks. */
  function scene(at = new Date()) {
    const [kind, ending] = SCENES[((at.getDate() - 11) % SCENES.length + SCENES.length) % SCENES.length];
    return kind === 'planes' && !republicDay(at) ? { kind: 'coffee' } : { kind, ending };
  }

  /** Flying a kite over the taskbar: 10 to 20 January (the 10th is still New Year), or any day the kite weeks are
   *  switched on by hand, except 21 to 31 January. */
  function kiteFlying(mode = 'auto', at = new Date()) {
    const now = current(mode, at), inJanuary = at.getMonth() === 0;
    if (now === 'newyear') return inJanuary && at.getDate() === 10;
    return now === 'kites' && !(inJanuary && at.getDate() > 20);
  }

  const api = { SEASONS, current, kiteFlying, storyDay, resolution, newYearOutfit, newYear, pongal, republicDay, scene };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.seasons = api;
})(globalThis);
