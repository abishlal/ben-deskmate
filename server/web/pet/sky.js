/* What flies in January (pet.js): the big kite Ben comes in on, the one he flies, and the paper planes with their trails.
 * Drawn on one canvas in front of him. Coordinates are px across the stage (x) and px up from the floor (y).
 * The canvas covers only the strip that is needed, only the part that was drawn on is wiped, and it draws at most
 * 30 times a second: he often runs without a graphics card, where every pixel costs processor time. */
(() => {
  const el = document.getElementById('sky');
  if (!el) return;
  const c = el.getContext('2d');
  const TAU = Math.PI * 2;
  let left = 0, W = 0, H = 0, dpr = 1, dirty = null, due = 0;
  const all = [];      // the kite and the planes

  /** Puts the canvas round x, `wide` px across. Returns its left and right edge. */
  function open(x, wide = 720) {
    const stage = el.parentElement, w = Math.min(wide, stage.clientWidth), h = stage.clientHeight, r = window.devicePixelRatio || 1;
    const at = Math.round(Math.max(0, Math.min(stage.clientWidth - w, x - w / 2)));
    if (at !== left || w !== W || h !== H || r !== dpr) {
      left = at; W = w; H = h; dpr = r; dirty = null;
      el.width = Math.round(W * dpr); el.height = Math.round(H * dpr);
      el.style.width = `${W}px`; el.style.height = `${H}px`; el.style.transform = `translateX(${left}px)`;
    }
    return [left, left + W];
  }

  // ---- kites. Six designs: [paper, second colour, painter]. The painter draws inside the diamond, 58 px wide and 68 tall.
  const half = (color, pts) => { c.fillStyle = color; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.fill(); };
  const DESIGNS = [
    ['#e02f3c', '#ffd023', (b) => { half(b, [[0, -40], [40, -4], [0, -4]]); half(b, [[0, 40], [-40, -4], [0, -4]]); }],                 // red and yellow quarters
    ['#1f5fd6', '#ffffff', (b) => { c.fillStyle = b; c.beginPath(); c.arc(0, -4, 11, 0, TAU); c.fill(); }],                            // the moon on blue
    ['#0fa36b', '#fff36b', (b) => { for (const y of [-22, -4, 14]) half(b, [[-40, y - 4], [40, y - 4], [40, y + 4], [-40, y + 4]]); }],  // green with yellow bands
    ['#ff7a1a', '#5b2a9d', (b) => {                                                                                                  // orange, with two eyes
      for (const x of [-9, 9]) { c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x, -6, 7, 0, TAU); c.fill(); c.fillStyle = b; c.beginPath(); c.arc(x + 1.5, -4.5, 3.4, 0, TAU); c.fill(); }
      half(b, [[-7, 10], [7, 10], [0, 17]]);
    }],
    ['#20262b', '#7df08c', (b) => {                                                                                                  // his own: </>
      c.strokeStyle = b; c.lineWidth = 3.2; c.lineJoin = c.lineCap = 'round';
      c.beginPath(); c.moveTo(-8, -12); c.lineTo(-16, -4); c.lineTo(-8, 4); c.moveTo(8, -12); c.lineTo(16, -4); c.lineTo(8, 4); c.moveTo(3.5, -15); c.lineTo(-3.5, 7); c.stroke();
    }],
    ['#ff5c9e', '#fff4f8', (b) => {                                                                                                  // a heart on pink
      c.fillStyle = b; c.beginPath(); c.moveTo(0, 12); c.bezierCurveTo(-22, -6, -10, -22, 0, -10); c.bezierCurveTo(10, -22, 22, -6, 0, 12); c.fill();
    }],
  ];

  /** A new kite. hand: where its string goes ({ x, y }), or null. Change x, y, a (tilt) and hand as it flies. */
  function kite(options) {
    const k = { kind: 'kite', x: 0, y: 0, a: 0, design: 0, size: 1, alpha: 1, hand: null, sag: 26, ...options };
    all.push(k);
    return k;
  }
  /** The kite he flies, t seconds into the flight: it climbs from his hand, sways high above it (towards dir), and is
   *  reeled in from 7 to 9 seconds. */
  function hold(k, hand, t, dir) {
    const p = Math.max(0, Math.min(1, t / 2.2, (9 - t) / 2)), up = p * p * (3 - 2 * p);
    const high = Math.max(0, Math.min(430, H - hand.y - 70));   // as high as there is room for
    k.hand = hand; k.sag = 6 + 30 * up;
    k.x = hand.x + dir * (40 + 130 * up) + Math.sin(t * 1.7) * 34 * up;
    k.y = hand.y + 115 + (high - 115) * up + Math.sin(t * 2.9) * 10 * up;
    k.a = dir * 0.12 + Math.sin(t * 1.7 + 0.6) * 0.2;
  }
  const drop = (o) => { const i = all.indexOf(o); if (i >= 0) all.splice(i, 1); };
  /** Everything fades away (what he was doing was cut short). */
  function fade() { for (const o of all) o.fading = true; }

  // ---- the flypast: three paper planes climb, loop the loop together and leave the screen, each with its trail
  const JETS = ['#ff8a1f', '#ffffff', '#15923a'];
  function flypast(x, y, dir) {
    JETS.forEach((color, i) => all.push({ kind: 'jet', color, dir, x, y: y + (1 - i) * 17, age: -0.13 * i, a: 0, trail: [] }));
  }
  function flyJet(p, dt) {
    p.age += dt;
    if (p.age < 0) return;
    const t = p.age, turn = 1.25;   // seconds for the loop
    p.a = t < 0.75 ? 0.28 * Math.sin(t / 0.75 * Math.PI) : t < 1.1 ? 0 : t < 1.1 + turn ? (t - 1.1) / turn * TAU : Math.sin((t - 1.1 - turn) * 3) * 0.07;
    p.x += Math.cos(p.a) * p.dir * 330 * dt; p.y += Math.sin(p.a) * 330 * dt;
    p.trail.push([p.x, p.y, p.age]);
    while (p.trail.length && p.age - p.trail[0][2] > 1.25) p.trail.shift();
    if (p.x < left - 420 || p.x > left + W + 420) drop(p);
  }

  function step(dt) {
    for (const o of [...all]) {
      if (o.fading) { o.alpha = (o.alpha ?? 1) - dt * 2.2; if (o.alpha <= 0) { drop(o); continue; } }
      if (o.kind === 'jet') flyJet(o, dt);
    }
  }

  // ---- drawing
  let box = null;
  const cover = (x, y, r = 4) => { box[0] = Math.min(box[0], x - r); box[1] = Math.min(box[1], y - r); box[2] = Math.max(box[2], x + r); box[3] = Math.max(box[3], y + r); };
  /** Near the edge of the strip things fade, so nothing is cut off in mid-air (not at the edges of the screen). */
  function edge(x) {
    const stage = el.parentElement.clientWidth, a = left > 0 ? (x - left) / 70 : 1, b = left + W < stage ? (left + W - x) / 70 : 1;
    return Math.max(0, Math.min(1, a, b));
  }
  function string(x0, y0, x1, y1, sag, alpha) {
    const px0 = x0 - left, py0 = H - y0, px1 = x1 - left, py1 = H - y1, mx = (px0 + px1) / 2, my = (py0 + py1) / 2 + sag;
    for (const [style, width] of [['rgba(30,30,40,.4)', 2.4], ['#ffffff', 1.1]]) {   // light with a dark edge: seen on any wallpaper
      c.globalAlpha = alpha; c.strokeStyle = style; c.lineWidth = width;
      c.beginPath(); c.moveTo(px0, py0); c.quadraticCurveTo(mx, my, px1, py1); c.stroke();
    }
    cover(px0, py0); cover(px1, py1); cover(mx, my);
  }
  function drawKite(k, now) {
    const [paper, second, paint] = DESIGNS[k.design % DESIGNS.length], alpha = Math.max(0, k.alpha ?? 1) * edge(k.x);
    if (alpha <= 0) return;
    const x = k.x - left, y = H - k.y, s = k.size;
    if (k.hand) string(k.hand.x, k.hand.y, k.x + Math.sin(k.a) * 4 * s, k.y + 4 * s, k.sag, alpha);
    c.save(); c.globalAlpha = alpha; c.translate(x, y); c.rotate(k.a); c.scale(s, s);
    for (let i = 0; i < 3; i++) {   // three ribbons
      c.strokeStyle = [second, paper, second][i]; c.lineWidth = 3.4; c.beginPath(); c.moveTo((i - 1) * 5, 34);
      for (let j = 1; j <= 8; j++) c.lineTo((i - 1) * (5 + j * 1.6) + Math.sin(now / 130 + j * 0.9 + i) * j * 1.1, 34 + j * 6);
      c.stroke();
    }
    c.beginPath(); c.moveTo(0, -34); c.lineTo(29, -4); c.lineTo(0, 34); c.lineTo(-29, -4); c.closePath();
    c.fillStyle = paper; c.fill();
    c.save(); c.clip(); paint(second); c.restore();
    c.strokeStyle = 'rgba(40,25,10,.55)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(0, -34); c.lineTo(29, -4); c.lineTo(0, 34); c.lineTo(-29, -4); c.closePath();
    c.moveTo(0, -34); c.lineTo(0, 34); c.moveTo(-29, -4); c.quadraticCurveTo(0, -30, 29, -4); c.stroke();   // the bamboo spine and bow
    half(second, [[0, 30], [8, 43], [-8, 43]]);   // the little tail fin
    c.restore();
    cover(x, y, 92 * s);
  }
  function drawJet(p) {
    if (p.age < 0) return;
    const alpha = Math.max(0, p.alpha ?? 1);
    c.lineCap = 'butt';
    for (let i = 1; i < p.trail.length; i++) {
      const [x0, y0] = p.trail[i - 1], [x1, y1, at] = p.trail[i], old = (p.age - at) / 1.25;
      c.globalAlpha = alpha * (1 - old) * 0.8; c.strokeStyle = p.color; c.lineWidth = 3.5 + old * 6;
      c.beginPath(); c.moveTo(x0 - left, H - y0); c.lineTo(x1 - left, H - y1); c.stroke(); cover(x0 - left, H - y0, 8); cover(x1 - left, H - y1, 8);
    }
    c.save(); c.globalAlpha = alpha; c.translate(p.x - left, H - p.y); c.scale(p.dir, 1); c.rotate(-p.a);
    half('#ffffff', [[-20, -5], [20, 0], [-10, 3]]); half('#d9dde3', [[-10, 3], [20, 0], [-7, 10]]);
    c.strokeStyle = 'rgba(40,45,55,.55)'; c.lineWidth = 1; c.beginPath(); c.moveTo(-20, -5); c.lineTo(20, 0); c.lineTo(-7, 10); c.lineTo(-10, 3); c.closePath(); c.stroke();
    c.restore(); cover(p.x - left, H - p.y, 26);
  }

  function draw(now, dt) {
    if (!all.length && !dirty) return;
    due += dt;
    if (due < 0.031 && all.length) return;
    for (let t = Math.min(0.2, due); t > 0; t -= 0.04) step(Math.min(0.04, t));
    due = 0;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (dirty) c.clearRect(dirty[0], dirty[1], dirty[2] - dirty[0], dirty[3] - dirty[1]);
    dirty = null;
    if (!all.length) return;
    box = [1e6, 1e6, -1e6, -1e6];
    for (const o of all) {
      if (o.kind === 'kite') drawKite(o, now); else drawJet(o);
    }
    c.globalAlpha = 1;
    if (box[0] < box[2]) dirty = [Math.floor(box[0]) - 2, Math.floor(box[1]) - 2, Math.ceil(box[2]) + 2, Math.ceil(box[3]) + 2];
  }

  /** Everything gone at once. */
  function clear() { all.length = 0; if (dirty) { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, el.width, el.height); dirty = null; } }

  window.sky = { open, kite, hold, fade, flypast, draw, clear, busy: () => all.length > 0, count: () => all.length, DESIGNS: DESIGNS.length };
})();
