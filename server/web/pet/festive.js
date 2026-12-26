/* Confetti, steam and smoke for Ben's January activities (pet.js), drawn on one canvas in front of him.
 * Coordinates are px across the stage (x) and px up from the floor (y), like pet.js and snow.js.
 * The canvas covers only a strip WIDE px across round what is happening, and only the part that was drawn on is
 * wiped: he often runs without a graphics card, where every pixel costs processor time. */
(() => {
  const el = document.getElementById('festive');
  if (!el) return;
  const c = el.getContext('2d');
  const WIDE = 520, TAU = Math.PI * 2, R = Math.random;
  const CONFETTI = ['#e0457b', '#ffd23f', '#2f55d4', '#35b56a', '#ff7a2f', '#8a4fd8'];
  let left = 0, W = 0, H = 0, dpr = 1, dirty = null;
  const parts = [];

  /** Puts the canvas round x. What is still falling somewhere else is dropped. */
  function open(x) {
    const stage = el.parentElement, h = stage.clientHeight, r = window.devicePixelRatio || 1;
    const at = Math.round(Math.max(0, Math.min(Math.max(0, stage.clientWidth - WIDE), x - WIDE / 2)));
    if (at === left && W && h === H && r === dpr) return;
    if (at !== left) parts.length = 0;
    left = at; W = WIDE; H = h; dpr = r; dirty = null;
    el.width = Math.round(W * dpr); el.height = Math.round(H * dpr);
    el.style.width = `${W}px`; el.style.height = `${H}px`; el.style.transform = `translateX(${left}px)`;
  }
  const add = (p) => { parts.push({ age: 0, vx: 0, vy: 0, ...p }); };
  const pick = (list) => list[Math.floor(R() * list.length)];

  /** A party popper going off at (x, y): paper thrown up, fluttering down and lying on the taskbar for a moment. */
  function confetti(x, y, { n = 100, up = 560, spread = 460, dir = 0, colors = CONFETTI, streamers = true } = {}) {
    open(x);
    for (let k = 0; k < n; k++) {
      add({ kind: 'paper', x, y, vx: (R() - 0.5) * 2 * spread + dir * spread * 0.5, vy: up * (0.3 + R() * 0.8), color: pick(colors),
        w: 4 + R() * 4, h: 2.5 + R() * 3, a: R() * TAU, spin: (R() - 0.5) * 14, flip: R() * TAU, sway: 1.5 + R() * 2.5, life: 4 + R() * 2.2,
        streamer: streamers && k % 11 === 0 });
    }
  }

  /** A puff from the pot. shade: 0 is black, 200 is steam. */
  function smoke(x, y, n = 16, { shade = 50, size = 1 } = {}) {
    open(x);
    for (let k = 0; k < n; k++) {
      add({ kind: 'smoke', x: x + (R() - 0.5) * 20, y: y + R() * 14, vx: (R() - 0.5) * 120 * size, vy: 40 + R() * 90 * size, r: (10 + R() * 12) * size, grow: (20 + R() * 16) * size, life: 0.9 + R() * 0.8, shade: shade + Math.round(R() * 55) });
    }
  }

  function step(dt) {
    for (let k = parts.length - 1; k >= 0; k--) {
      const p = parts[k];
      p.age += dt;
      if (p.age > p.life) { parts.splice(k, 1); continue; }
      if (p.kind === 'paper') {
        if (p.y <= 2 && p.vy <= 0) { p.y = 2; continue; }                  // lying on the taskbar
        p.vy -= 620 * dt; p.vx *= Math.exp(-1.9 * dt);
        if (p.vy < -95) p.vy = -95;                                        // paper flutters down, it does not drop
        p.a += p.spin * dt; p.flip += 9 * dt;
        p.x += (p.vx + Math.sin(p.age * p.sway * 2.4 + p.flip * 0.1) * 26) * dt; p.y += p.vy * dt;
      } else {   // smoke
        p.vx *= Math.exp(-2 * dt); p.vy *= Math.exp(-0.8 * dt); p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.grow * dt;
      }
    }
  }

  let waited = 0;
  function draw(now, dt) {
    if (!parts.length && !dirty) return;
    waited += dt;
    if (waited < 0.04 && parts.length && parts.every((p) => p.kind === 'smoke')) return;   // steam and smoke are slow: fewer drawings will do
    for (let due = Math.min(0.2, waited); due > 0; due -= 0.04) step(Math.min(0.04, due));   // (small steps, also when he draws slowly)
    waited = 0;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (dirty) c.clearRect(dirty[0], dirty[1], dirty[2] - dirty[0], dirty[3] - dirty[1]);
    dirty = null;
    if (!parts.length) return;
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    c.lineCap = 'round';
    for (const p of parts) {
      const x = p.x - left, y = H - p.y, fade = Math.min(1, (1 - p.age / p.life) * 2.5);
      let reach = 14;
      if (p.kind === 'paper') {
        c.save(); c.globalAlpha = fade; c.translate(x, y); c.rotate(p.a); c.fillStyle = p.color;
        if (p.streamer) {
          reach = 22; c.strokeStyle = p.color; c.lineWidth = 2; c.beginPath(); c.moveTo(-11, 0);
          for (let i = 0; i <= 8; i++) c.lineTo(-11 + i * 2.75, Math.sin(i * 1.6 + p.flip) * 3.2);
          c.stroke();
        } else { c.scale(1, p.y <= 2 ? 0.45 : Math.max(0.15, Math.abs(Math.cos(p.flip)))); c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); }
        c.restore();
      } else {
        const g = c.createRadialGradient(x, y, 0, x, y, p.r), rgb = `${p.shade}, ${p.shade}, ${p.shade + 4}`;
        g.addColorStop(0, `rgba(${rgb}, 0.75)`); g.addColorStop(0.55, `rgba(${rgb}, 0.5)`); g.addColorStop(1, `rgba(${rgb}, 0)`);
        reach = p.r + 2; c.globalAlpha = fade; c.fillStyle = g;
        c.beginPath(); c.arc(x, y, p.r, 0, TAU); c.fill();
      }
      x0 = Math.min(x0, x - reach); y0 = Math.min(y0, y - reach); x1 = Math.max(x1, x + reach); y1 = Math.max(y1, y + reach);
    }
    c.globalAlpha = 1;
    dirty = [Math.floor(x0) - 2, Math.floor(y0) - 2, Math.ceil(x1) + 2, Math.ceil(y1) + 2];
  }

  /** Everything gone at once. */
  function clear() { parts.length = 0; if (dirty) { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, el.width, el.height); dirty = null; } }

  window.festive = { open, confetti, smoke, draw, clear, busy: () => parts.length > 0, count: () => parts.length };
})();
