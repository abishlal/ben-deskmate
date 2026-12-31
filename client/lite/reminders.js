// When the app for friends reminds: water every so many minutes, stretching after so many minutes of continuous use.
// Only the timing lives here, with the time passed in, so it can be tested with a made-up clock (reminders.test.js).
// main.js asks due() every few seconds and calls shown() once the reminder is really on the screen; a reminder that
// is held back (away, hidden, paused, on a call) simply stays due, so it appears once when the hold ends.
const MINUTE = 60000;
const BREAK_MS = 5 * MINUTE;    // away this long counts as a break: continuous use starts again
const APART_MS = 10 * MINUTE;   // the two reminders are never closer together than this
const SNOOZE_MS = 10 * MINUTE;  // "Remind me in 10 minutes" on the bubble

/** Whether the time of day is inside the quiet hours ("22:00" to "08:00" runs past midnight). */
function inQuietHours(at, start, end) {
  const minutes = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const now = at.getHours() * 60 + at.getMinutes(), from = minutes(start), until = minutes(end);
  return from <= until ? now >= from && now < until : now >= from || now < until;
}

/** When a pause chosen in the tray ends; 0 (not paused) for anything but the four choices. */
function pauseEnd(now, minutes) {
  return [30, 60, 120, 180].includes(minutes) ? now + minutes * MINUTE : 0;
}

function createReminders(now) {
  let lastTick = now;
  let waterFrom = now;            // the last drink or water reminder
  let usingSince = now;           // start of continuous use; null while away
  const shownAt = { water: -Infinity, stretch: -Infinity };
  const snoozedUntil = { water: 0, stretch: 0 };   // put off from the bubble: due again at this time, 0 if not

  return {
    /** Call every few seconds with the seconds since the last keyboard or mouse input. */
    tick(now, idleS) {
      if (now < lastTick) {       // the clock was set back: nothing may lie in the future
        waterFrom = Math.min(waterFrom, now);
        if (usingSince !== null) usingSince = Math.min(usingSince, now);
        for (const kind of Object.keys(shownAt)) shownAt[kind] = Math.min(shownAt[kind], now);
        for (const kind of Object.keys(snoozedUntil)) if (snoozedUntil[kind]) snoozedUntil[kind] = Math.min(snoozedUntil[kind], now + SNOOZE_MS);
      }
      // A gap between calls means the PC was asleep, which is a break too, even if a key woke it a moment ago.
      if (idleS * 1000 >= BREAK_MS || now - lastTick >= BREAK_MS) usingSince = null;
      if (usingSince === null && idleS * 1000 < BREAK_MS) usingSince = now - idleS * 1000;
      lastTick = now;
    },

    /** 'stretch', 'water' or null. If both are due, stretching goes first and water waits its ten minutes. */
    due(now, settings) {
      if (settings.quietHours && inQuietHours(new Date(now), settings.quietStart, settings.quietEnd)) return null;
      const again = (kind) => snoozedUntil[kind] > 0 && now >= snoozedUntil[kind];
      const stretch = settings.stretchMinutes > 0 && usingSince !== null && (again('stretch') || now - usingSince >= settings.stretchMinutes * MINUTE);
      const water = settings.waterMinutes > 0 && (again('water') || now - waterFrom >= settings.waterMinutes * MINUTE);
      if (stretch && now - shownAt.water >= APART_MS) return 'stretch';
      if (water && now - shownAt.stretch >= APART_MS) return 'water';
      return null;
    },

    /** The reminder is on the screen: its timer starts again. */
    shown(kind, now) {
      shownAt[kind] = now;
      this.restart(kind, now);
    },

    /** "Remind me in 10 minutes", pressed on the bubble: the same reminder comes back in ten minutes. */
    snooze(kind, now) {
      if (kind in snoozedUntil) snoozedUntil[kind] = now + SNOOZE_MS;
    },

    /** A drink, or a new interval picked in the tray: count from now. */
    restart(kind, now) {
      snoozedUntil[kind] = 0;
      if (kind === 'water') waterFrom = now;
      else if (usingSince !== null) usingSince = now;
    },
  };
}

module.exports = { createReminders, inQuietHours, pauseEnd, SNOOZE_MS };
