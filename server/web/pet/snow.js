/* Snow for Ben's Christmas activities (pet.js), drawn on two canvases in the stage:
 *  #snowback (behind him): the snow on the ground, the snowballs he rolls, the snowman;
 *  #snowfront (in front of him): flying snowballs, powder bursts, clumps stuck to his face.
 * Coordinates are px across the stage (x) and px up from the floor (y), like pet.js.
 * The ground snow is a height field: a ball rolled over it picks the snow up and grows,
 * leaving a packed track behind; a drift can settle in, melt away, or be dented by a sled. */
(() => {
  const back = document.getElementById('snowback'), front = document.getElementById('snowfront');
  if (!back || !front) return;
  const bc = back.getContext('2d'), fc = front.getContext('2d');
  const COL = 2;                       // px per column of the height field
  let W = 0, H = 0, dpr = 1;
  let depth = new Float32Array(0), goal = new Float32Array(0), packed = new Float32Array(0);
  let grain = new Float32Array(0), swell = new Float32Array(0);   // fine roughness and slow waviness of the surface
  let settle = 2.5;                    // how fast depth moves toward goal (1/s)
  const balls = new Set(), parts = [], clumps = [], clouds = [];
  let man = null, drawn = false;

  function rng(seed) {
    return () => {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

  function fit() {
    const w = back.parentElement.clientWidth, h = back.parentElement.clientHeight, r = window.devicePixelRatio || 1;
    if (w === W && h === H && r === dpr) return;
    W = w; H = h; dpr = r;
    for (const c of [back, front]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const n = Math.ceil(W / COL) + 2;
    if (n !== depth.length) {
      const grow = (old) => { const a = new Float32Array(n); a.set(old.subarray(0, Math.min(n, old.length))); return a; };
      depth = grow(depth); goal = grow(goal); packed = grow(packed);
      grain = new Float32Array(n); swell = new Float32Array(n);
      const R = rng(1207), p1 = R() * 6, p2 = R() * 6, p3 = R() * 6;
      let v = 0;
      for (let i = 0; i < n; i++) {
        v = v * 0.55 + (R() - 0.5) * 0.9;   // a little brown noise: soft, uneven grain
        grain[i] = v;
        const x = i * COL;
        swell[i] = 0.5 * Math.sin(x / 61 + p1) + 0.3 * Math.sin(x / 23 + p2) + 0.2 * Math.sin(x / 137 + p3);
      }
    }
  }
  const col = (x) => Math.max(0, Math.min(depth.length - 1, Math.round(x / COL)));

  // ------------------------------------------------------------------ the ground
  /** Snow settles between L and R, about d px deep, tapering off over edge px at each end. */
  function drift(L, R, d = 9, edge = 60) {
    fit(); settle = 2.2;
    for (let i = 0; i < depth.length; i++) {
      const x = i * COL, env = smooth(L - edge * 0.3, L + edge, x) * (1 - smooth(R - edge, R + edge * 0.3, x));
      if (env > 0) goal[i] = Math.max(goal[i], d * env * (0.82 + 0.18 * swell[i]));
    }
  }
  /** A mound of snow h px high and about w px wide, centred on cx. */
  function bump(cx, h, w) {
    fit(); settle = 2.2;
    for (let i = 0; i < depth.length; i++) {
      const u = (i * COL - cx) / w;
      if (Math.abs(u) < 2.2) goal[i] = Math.max(goal[i], goal[i] + h * Math.exp(-u * u * 2.4) * (0.9 + 0.1 * swell[i]));
    }
  }
  /** Picks up frac of the snow between x0 and x1 (a ball rolling over it) and packs what is left; returns the area taken (px²). */
  function take(x0, x1, frac = 0.65) {
    let got = 0;
    const a = col(Math.min(x0, x1)), b = col(Math.max(x0, x1));
    for (let i = a; i <= b; i++) {
      const t = depth[i] * frac * (1 - packed[i] * 0.6);   // packed snow gives less
      got += t * COL; depth[i] -= t; goal[i] = Math.min(goal[i], depth[i]);
      packed[i] = Math.min(1, packed[i] + 0.55);
    }
    return got;
  }
  /** Presses the snow down between x0 and x1 (feet, a sled) without taking it. */
  function press(x0, x1, by = 0.35) {
    const a = col(Math.min(x0, x1)), b = col(Math.max(x0, x1));
    for (let i = a; i <= b; i++) {
      packed[i] = Math.min(1, packed[i] + 0.4);
      depth[i] *= 1 - by * 0.25; goal[i] = Math.min(goal[i], depth[i]);
    }
  }
  const depthAt = (x) => (depth.length ? depth[col(x)] : 0);
  /** All the ground snow melts away over sec seconds. */
  function melt(sec = 20) { goal.fill(0); settle = 3 / Math.max(0.5, sec); }

  function drawGround(c, now) {
    let any = false;
    for (let i = 0; i < depth.length; i++) if (depth[i] > 0.25) { any = true; break; }
    if (!any) return;
    const top = (i) => { const d = depth[i]; return d < 0.25 ? 0 : d + grain[i] * Math.min(1, d / 5) * 0.9; };
    c.save();
    c.beginPath(); c.moveTo(0, H);
    for (let i = 0; i < depth.length; i++) c.lineTo(i * COL, H - top(i));
    c.lineTo(W, H); c.closePath();
    const g = c.createLinearGradient(0, H - 16, 0, H);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, '#f2f6fb'); g.addColorStop(1, '#d9e3ef');
    c.shadowColor = 'rgba(60, 80, 115, 0.28)'; c.shadowBlur = 5; c.shadowOffsetY = -0.5;
    c.fillStyle = g; c.fill();
    c.shadowColor = 'transparent';
    c.clip();
    // packed (rolled over, trodden) snow is a little greyer and smoother
    for (let i = 0; i < depth.length; i++) {
      if (packed[i] < 0.05 || depth[i] < 0.25) continue;
      c.fillStyle = `rgba(176, 192, 214, ${(packed[i] * 0.38).toFixed(3)})`;
      c.fillRect(i * COL - 1, H - top(i) - 1, COL + 1, top(i) + 1);
    }
    // the sunlit crust along the top, and a soft blue shadow just under it
    c.lineWidth = 1.2; c.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    c.beginPath();
    for (let i = 0; i < depth.length; i++) { const y = H - top(i) + 0.6; if (i) c.lineTo(i * COL, y); else c.moveTo(0, y); }
    c.stroke();
    c.restore();
    c.save();
    c.lineWidth = 1; c.strokeStyle = 'rgba(120, 145, 180, 0.45)';
    c.beginPath();
    let pen = false;
    for (let i = 0; i < depth.length; i++) {
      const d = top(i);
      if (d < 0.5) { pen = false; continue; }
      const y = H - d;
      if (pen) c.lineTo(i * COL, y); else { c.moveTo(i * COL, y); pen = true; }
    }
    c.stroke();
    // a few glints in the fresh snow
    for (let i = 7; i < depth.length; i += 23) {
      if (depth[i] < 3 || packed[i] > 0.3) continue;
      const tw = Math.sin(now / 420 + i * 1.7);
      if (tw < 0.55) continue;
      const x = i * COL + (grain[i] * 3), y = H - top(i) * (0.35 + 0.3 * ((i * 7) % 5) / 5), s = (tw - 0.55) * 4;
      c.strokeStyle = `rgba(150, 200, 255, ${(0.25 + tw * 0.5).toFixed(2)})`; c.lineWidth = 0.8;
      c.beginPath(); c.moveTo(x - s, y); c.lineTo(x + s, y); c.moveTo(x, y - s); c.lineTo(x, y + s); c.stroke();
    }
    c.restore();
  }

  // ------------------------------------------------------------------ snowballs
  let seeds = 1;
  function lumpy(seed) {
    const R = rng(seed * 7919 + 13), N = 22, raw = [], bumps = [];
    for (let k = 0; k < N; k++) raw.push((R() - 0.5) * 2);
    for (let k = 0; k < N; k++) bumps.push((raw[(k + N - 1) % N] + raw[k] * 2 + raw[(k + 1) % N]) / 4);
    const specks = [];
    for (let k = 0; k < 9; k++) specks.push({ a: R() * Math.PI * 2, d: 0.25 + R() * 0.62, s: 0.07 + R() * 0.1, light: R() < 0.55 });
    return { bumps, specks };
  }
  /** A snowball: centre (x, y up from the floor), radius r; rot turns as it rolls. Draw it in front of him with front. */
  function ball(opts = {}) {
    const b = { x: 0, y: 0, r: 4, rot: 0, front: false, alpha: 1, ...opts, seed: seeds++ };
    Object.assign(b, lumpy(b.seed));
    balls.add(b);
    return b;
  }
  const drop = (b) => { if (b) balls.delete(b); };

  function ballPath(c, b, r, rot) {
    const N = b.bumps.length;
    c.beginPath();
    for (let k = 0; k <= 40; k++) {
      const a = (k / 40) * Math.PI * 2, u = ((((a - rot) / (Math.PI * 2)) % 1) + 1) % 1 * N, i = Math.floor(u), f = u - i;
      const bump = b.bumps[i % N] * (1 - f) + b.bumps[(i + 1) % N] * f;
      const rr = r * (1 + bump * Math.min(0.09, 0.9 / r));
      const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
      if (k) c.lineTo(px, py); else c.moveTo(px, py);
    }
    c.closePath();
  }
  /** Draws a snowball b at (x, y up from the floor), radius r, squashed to sy of its height. */
  function drawBall(c, b, x, y, r, rot = b.rot, sy = 1, alpha = b.alpha) {
    if (r < 0.8 || alpha <= 0) return;
    const cy = H - y;
    c.save();
    c.globalAlpha = alpha;
    if (y - r * sy < 4) {   // its shadow on the snow
      c.fillStyle = 'rgba(70, 95, 130, 0.16)';
      c.beginPath(); c.ellipse(x + r * 0.12, H - 1.5, r * 0.95, Math.max(1.5, r * 0.16), 0, 0, Math.PI * 2); c.fill();
    }
    c.translate(x, cy); c.scale(1, sy);
    ballPath(c, b, r, rot);
    const g = c.createRadialGradient(-r * 0.38, -r * 0.42, r * 0.05, -r * 0.1, -r * 0.1, r * 1.25);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, '#f4f7fb'); g.addColorStop(0.78, '#d6e0ec'); g.addColorStop(1, '#a9bbd1');
    c.fillStyle = g; c.fill();
    c.lineWidth = 0.8; c.strokeStyle = 'rgba(120, 145, 178, 0.45)'; c.stroke();
    c.clip();
    for (const s of b.specks) {   // clumps and hollows in the packed snow, turning with it
      const a = s.a + rot, px = Math.cos(a) * s.d * r, py = Math.sin(a) * s.d * r, sr = s.s * r;
      c.fillStyle = s.light ? 'rgba(255, 255, 255, 0.85)' : 'rgba(150, 170, 198, 0.28)';
      c.beginPath(); c.ellipse(px, py, sr * 1.3, sr, a, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }

  // ------------------------------------------------------------------ the snowman
  /** The snowman, at x (its middle): set the radii as he builds it; melt goes 0 to 1 as it melts. */
  function snowman(x) {
    man = { x, base: 0, mid: 0, head: 0, arms: false, face: false, hat: false, melt: 0, alpha: 1,
      b: [ball({ r: 1 }), ball({ r: 1 }), ball({ r: 1 })] };
    for (const b of man.b) balls.delete(b);   // drawn as part of the snowman
    man.b[0].rot = 0.4; man.b[1].rot = 2.1; man.b[2].rot = 4.4;
    return man;
  }
  /** Where the snowman's balls sit: [baseY, midY, headY] (centres up from the floor) for the current radii. */
  function stack(m = man) {
    const rb = m.base * (1 - 0.3 * m.melt), rm = m.mid * (1 - 0.42 * m.melt), rh = m.head * (1 - 0.6 * m.melt);
    const sb = 1 - 0.3 * m.melt;
    const yb = rb * 0.86 * sb, ym = yb + rb * 0.82 * sb + rm * 0.78;
    const yh = ym + rm * 0.8 + rh * 0.78;
    return { rb, rm, rh, yb, ym, yh, sb };
  }
  function drawMan(c) {
    const m = man;
    if (!m || !m.base) return;
    const { rb, rm, rh, yb, ym, yh, sb } = stack(m), x = m.x, a = m.alpha * Math.min(1, (1 - m.melt) * 6);
    c.save(); c.globalAlpha = Math.max(0, m.alpha);
    if (m.melt > 0) {   // slush spreading round its feet
      c.fillStyle = 'rgba(225, 233, 243, 0.9)';
      c.beginPath(); c.ellipse(x, H - 1, rb * (1 + m.melt * 0.9), 2 + m.melt * 4, 0, 0, Math.PI * 2); c.fill();
    }
    c.restore();
    drawBall(c, m.b[0], x, yb, rb, m.b[0].rot, sb, m.alpha);
    if (m.mid) {
      if (m.arms && m.melt < 0.75) {   // twig arms, poking out of the middle
        c.save(); c.globalAlpha = a; c.strokeStyle = '#5a3c22'; c.lineCap = 'round';
        for (const s of [-1, 1]) {
          const sx = x + s * rm * 0.82, sy = H - ym - rm * 0.1, drop = m.melt * 18;
          const ex = sx + s * rm * 1.25, ey = sy - rm * (s < 0 ? 0.55 : 0.75) + drop;
          c.lineWidth = 1.8; c.beginPath(); c.moveTo(sx, sy); c.quadraticCurveTo(sx + s * rm * 0.6, sy - rm * 0.2 + drop * 0.5, ex, ey); c.stroke();
          c.lineWidth = 1.1; c.beginPath();
          c.moveTo(sx + s * rm * 0.85, sy - rm * 0.38 + drop * 0.7); c.lineTo(sx + s * rm * 1.0, sy - rm * 0.75 + drop * 0.7);
          c.moveTo(ex, ey); c.lineTo(ex + s * 4, ey - 3);
          c.moveTo(ex, ey); c.lineTo(ex + s * 2, ey + 3.5);
          c.stroke();
        }
        c.restore();
      }
      drawBall(c, m.b[1], x - rm * 0.04, ym, rm, m.b[1].rot, 1, m.alpha);
      if (m.face && m.melt < 0.6) {   // stones for buttons
        c.save(); c.globalAlpha = a;
        for (const [k, dx] of [[0.32, 0.03], [-0.05, -0.02], [-0.42, 0.02]]) stone(c, x + dx * rm, H - ym - k * rm, 1.6);
        c.restore();
      }
    }
    if (m.head) {
      const hx = x + rh * 0.04 + m.melt * 3, hy = yh - m.melt * rh * 0.4;
      drawBall(c, m.b[2], hx, hy, rh, m.b[2].rot, 1, m.alpha);
      const cy = H - hy;
      if (m.face) {
        c.save(); c.globalAlpha = a;
        const sag = m.melt * 5;
        stone(c, hx - rh * 0.33, cy - rh * 0.2 + sag * 0.3, 1.5); stone(c, hx + rh * 0.3, cy - rh * 0.22 + sag * 0.4, 1.5);
        for (let k = 0; k < 5; k++) {   // a pebble smile
          const t = (k - 2) / 2;
          stone(c, hx + t * rh * 0.42, cy + rh * 0.42 - (1 - t * t) * rh * 0.13 + sag, 0.9);
        }
        // the carrot: tapered, a little crooked, drooping as he melts
        const nx = hx + rh * 0.05, ny = cy + rh * 0.12 + sag, len = rh * 1.05, droop = 0.12 + m.melt * 0.9;
        c.save(); c.translate(nx, ny); c.rotate(droop);
        const g = c.createLinearGradient(0, -2.5, 0, 2.5);
        g.addColorStop(0, '#ff9a3c'); g.addColorStop(0.6, '#e8701a'); g.addColorStop(1, '#b9520f');
        c.fillStyle = g;
        c.beginPath(); c.moveTo(0, -2.6); c.quadraticCurveTo(len * 0.5, -1.6, len, 0.4); c.quadraticCurveTo(len * 0.5, 1.6, 0, 2.6); c.closePath(); c.fill();
        c.strokeStyle = 'rgba(140, 60, 10, 0.55)'; c.lineWidth = 0.6;
        c.beginPath(); c.moveTo(len * 0.3, -1.6); c.lineTo(len * 0.33, 0); c.moveTo(len * 0.58, 1.2); c.lineTo(len * 0.6, 0); c.stroke();
        c.restore();
        c.restore();
      }
      if (m.hat) {   // an old felt hat, a little to one side; it slides as he melts
        c.save(); c.globalAlpha = a;
        const tilt = -0.14 + m.melt * 0.5, top = cy - rh * 0.78 + m.melt * rh * 0.9;
        c.translate(hx + rh * 0.05 + m.melt * 6, top); c.rotate(tilt);
        const w = rh * 1.75, hh = rh * 1.05;
        c.fillStyle = '#2b2a2e';
        c.beginPath(); c.ellipse(0, 0, w * 0.62, rh * 0.17, 0, 0, Math.PI * 2); c.fill();
        const g = c.createLinearGradient(-w * 0.4, 0, w * 0.4, 0);
        g.addColorStop(0, '#46444b'); g.addColorStop(0.45, '#2f2e33'); g.addColorStop(1, '#1d1c20');
        c.fillStyle = g;
        c.beginPath(); c.moveTo(-w * 0.36, 0); c.lineTo(-w * 0.33, -hh); c.quadraticCurveTo(0, -hh - 2.5, w * 0.33, -hh); c.lineTo(w * 0.36, 0); c.closePath(); c.fill();
        c.fillStyle = '#8a2a2a'; c.fillRect(-w * 0.355, -hh * 0.3, w * 0.71, hh * 0.18);
        c.fillStyle = 'rgba(255, 255, 255, 0.9)';   // a little snow on the brim
        c.beginPath(); c.ellipse(-w * 0.2, -hh - 1, w * 0.12, 1.4, 0, 0, Math.PI * 2); c.fill();
        c.restore();
      }
    }
  }
  function stone(c, x, y, r) {
    c.fillStyle = '#25221f';
    c.beginPath(); c.ellipse(x, y, r * 1.1, r * 0.9, 0.4, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255, 255, 255, 0.35)';
    c.beginPath(); c.arc(x - r * 0.35, y - r * 0.35, r * 0.35, 0, Math.PI * 2); c.fill();
  }

  // ------------------------------------------------------------------ powder
  /** A burst of powder snow at (x, y up from the floor): n flakes thrown up and out (spread px/s), and a soft cloud. */
  function burst(x, y, { n = 36, up = 260, spread = 170, dir = 0, cloud = 1, size = 1 } = {}) {
    fit();
    const R = Math.random;
    for (let k = 0; k < n; k++) {
      parts.push({
        x: x + (R() - 0.5) * 24 * size, y: y + R() * 6, vx: (R() - 0.5) * 2 * spread + dir * spread * 0.6 * R(),
        vy: up * (0.35 + R() * 0.75), r: (0.9 + R() * 2.4) * Math.sqrt(size), life: 0.7 + R() * 0.9, age: 0,
      });
    }
    for (let k = 0; k < Math.round(5 * cloud); k++) {
      clouds.push({ x: x + (R() - 0.5) * 40 * size, y: y + R() * 10, vx: (R() - 0.5) * 60 + dir * 30, vy: 15 + R() * 30,
        r: (10 + R() * 12) * size, grow: 18 + R() * 16, life: 0.9 + R() * 0.6, age: 0 });
    }
  }
  /** Clumps of snow stuck at (x, y): a snowball in the face. */
  function splat(x, y) {
    burst(x, y, { n: 22, up: 120, spread: 120, cloud: 0.4, size: 0.6 });
    const R = Math.random;
    for (let k = 0; k < 6; k++) clumps.push({ x: x + (R() - 0.5) * 26, y: y + (R() - 0.5) * 18, r: 2.5 + R() * 4.5, b: ball({ r: 3 }) });
    for (const c of clumps) balls.delete(c.b);
  }
  /** He shakes the clumps off: they fall as powder. */
  function shed() {
    for (const c of clumps) {
      for (let k = 0; k < 4; k++) parts.push({ x: c.x, y: c.y, vx: (Math.random() - 0.5) * 160, vy: 40 + Math.random() * 80, r: 1 + Math.random() * c.r * 0.5, life: 0.9, age: 0 });
    }
    clumps.length = 0;
  }

  function stepPowder(dt) {
    for (let k = parts.length - 1; k >= 0; k--) {
      const p = parts[k];
      p.age += dt; p.vy -= 520 * dt; p.vx *= Math.exp(-2.2 * dt);
      if (p.vy < -90) p.vy = -90 - (p.vy + 90) * 0.0;   // flakes drift down slowly, they do not drop like stones
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.y < 0) { p.y = 0; p.vx *= 0.5; }
      if (p.age > p.life) parts.splice(k, 1);
    }
    for (let k = clouds.length - 1; k >= 0; k--) {
      const q = clouds[k];
      q.age += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= Math.exp(-1.5 * dt); q.r += q.grow * dt;
      if (q.age > q.life) clouds.splice(k, 1);
    }
  }
  function drawPowder(c) {
    for (const q of clouds) {
      const a = 0.42 * (1 - q.age / q.life) ** 1.5, g = c.createRadialGradient(q.x, H - q.y, 0, q.x, H - q.y, q.r);
      g.addColorStop(0, `rgba(250, 252, 255, ${a.toFixed(3)})`); g.addColorStop(0.6, `rgba(232, 240, 250, ${(a * 0.6).toFixed(3)})`); g.addColorStop(1, 'rgba(225, 235, 248, 0)');
      c.fillStyle = g; c.beginPath(); c.arc(q.x, H - q.y, q.r, 0, Math.PI * 2); c.fill();
    }
    for (const p of parts) {
      const a = Math.min(1, (1 - p.age / p.life) * 2);
      c.fillStyle = `rgba(255, 255, 255, ${a.toFixed(3)})`;
      c.strokeStyle = `rgba(130, 155, 190, ${(a * 0.22).toFixed(3)})`; c.lineWidth = 0.5;
      c.beginPath(); c.arc(p.x, H - p.y, p.r, 0, Math.PI * 2); c.fill(); if (p.r > 1.3) c.stroke();
    }
    for (const k of clumps) drawBall(c, k.b, k.x, k.y, k.r, k.b.rot, 0.85, 1);
  }

  // ------------------------------------------------------------------ the frame
  function busy() {
    if (balls.size || parts.length || clouds.length || clumps.length || (man && man.base)) return true;
    for (let i = 0; i < depth.length; i++) if (depth[i] > 0.25 || goal[i] > 0.25) return true;
    return false;
  }
  function draw(now, dt) {
    if (!busy()) {
      if (drawn) { bc.setTransform(1, 0, 0, 1, 0, 0); bc.clearRect(0, 0, back.width, back.height); fc.setTransform(1, 0, 0, 1, 0, 0); fc.clearRect(0, 0, front.width, front.height); drawn = false; }
      return;
    }
    fit();
    const k = 1 - Math.exp(-settle * Math.min(0.1, dt));
    for (let i = 0; i < depth.length; i++) {
      depth[i] += (goal[i] - depth[i]) * k;
      if (depth[i] < 0.05 && goal[i] === 0) { depth[i] = 0; packed[i] = 0; }
    }
    stepPowder(Math.min(0.1, dt));
    for (const [c, el] of [[bc, back], [fc, front]]) { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, el.width, el.height); c.setTransform(dpr, 0, 0, dpr, 0, 0); }
    drawGround(bc, now);
    drawMan(bc);
    for (const b of balls) drawBall(b.front ? fc : bc, b, b.x, b.y, b.r);
    drawPowder(fc);
    drawn = true;
  }
  /** Everything gone at once. */
  function clear() {
    depth.fill(0); goal.fill(0); packed.fill(0);
    balls.clear(); parts.length = 0; clouds.length = 0; clumps.length = 0; man = null;
  }

  window.snow = {
    drift, bump, take, press, depthAt, melt, ball, drop, snowman, stack, burst, splat, shed, draw, clear, busy,
    get man() { return man; }, set man(v) { man = v; },
  };
})();
