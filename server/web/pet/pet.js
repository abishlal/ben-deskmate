/* The pet: animation, coming and going, microphone capture, speech playback and the server connection.
   Runs inside the Electron shell (window.petShell present) or in a plain browser tab for preview.

   Presence: by default the pet is out of sight. It comes up when you call it (wake word, hotkey, tray)
   or when it has something to tell you, stays for the conversation, then leaves. "Stay on screen" in the
   tray menu keeps it visible and wandering instead. */
(() => {
  const shell = window.petShell || null;
  // The app for friends (client/lite) shows this page without a server, a microphone or chat; the app itself
  // sends the few messages that are needed (localSocket).
  const lite = !!(shell && shell.lite);
  document.body.classList.toggle('browser', !shell);

  const $ = (id) => document.getElementById(id);
  const pet = $('pet'), bubble = $('bubble'), bubbleText = $('bubble-text'), typeForm = $('type-form'), typeBox = $('type-box');
  const laterButton = $('later');
  let later = null;      // { kind, body } a reminder from the friend app that can be put off ten minutes
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  const settings = {
    handsfree: !lite && store.get('handsfree') !== '0',   // wake word on unless switched off
    muted: store.get('muted') === '1',
    stay: store.get('stay') === '1',
  };
  const FOLLOW_UP_MS = 7000;    // how long it listens for a follow-up after answering
  const LINGER_MS = 6000;       // how long it stays after the conversation ends
  const HOME_FROM_RIGHT = 330;  // where it comes up, measured from the right edge

  let ws = null, connected = false;
  let mode = 'sleep';            // sleep | ambient | listen | think | talk
  let turnDone = true, replyText = '', youText = '';
  let voiceTurn = false;         // the current exchange was spoken, so listen for a spoken follow-up
  let followUp = false;          // listening for a follow-up (no wake word needed, quiet if nothing is said)
  let paused = false;            // "do not disturb", switched by the user
  let inCall = false;            // another app is using the microphone (a Teams call, a recording)
  let inMeeting = false;         // a meeting on the calendar is happening now (the server says so)
  let skipAudio = 0;             // announcement clips to drop while it must stay silent
  let silent = false;            // silent mode (settings page, Ctrl+Alt+M, "silent mode on"): messages in the bubble only
  let discard = false;           // a reply was interrupted: drop what is still arriving from it
  let dictating = false;         // dictation mode: speech is typed into the active app, not sent to the assistant
  let idleS = null;              // seconds since the last keyboard or mouse input (from the desktop shell)
  let talkKey = 'the talk shortcut';   // e.g. "Ctrl + Alt + B", sent by the desktop shell
  let quietHintAt = 0;
  let capturing = false;         // listening session: everything said until "stop" is collected, then summarised
  let captureStarted = 0;
  const CAPTURE_SILENCE_MS = 120000, CAPTURE_MAX_MS = 15 * 60000;
  const quiet = () => paused || inCall || inMeeting;   // no wake word, no follow-up listening, no speaking unprompted

  // ---------------------------------------------------------------- presence, animation and movement
  let present = false, anim = 'sleep', leaveTimer = 0;
  let tucked = false;   // hidden with the dismiss hotkey: stays away, even in stay mode, until called or the hotkey is pressed again
  let x = 0, targetX = null, speed = 0, facingLeft = false, nextDecision = 0, lastFrame = 0;

  function paint() {
    pet.className = anim + (facingLeft ? ' left' : '') + (present ? '' : ' away') + (window.ben3d ? ' three' : '')
      + (held || flying ? ' physics' : '') + (lifting ? ' lifting' : '')
      + (instant ? ' instant' : '') + (entrance && entrance.kind === 'umbrella' ? ' floating' : '') + (offEdge ? ' off-edge' : '')
      + (activity && activity.fx ? ' fx' : '') + (entrance && entrance.kind === 'sleigh' && entrance.phase === 'float' ? ' chute' : '')
      + (entrance && entrance.kind === 'balloons' && entrance.phase !== 'fall' ? ' ballooning' : '');
  }
  // While he is held, flying or dizzy the drag-and-throw code owns the animation; the rest waits (recover() catches up).
  function setAnim(name, force = false) { if (!force && (held || flying || stunned)) return; anim = name; paint(); }

  // Drag and throw (see the section below); declared here because painting and placing use them.
  let y = 0, vx = 0, vy = 0;                     // height above the floor, and velocity, in px and px/s
  let held = false, flying = false, stunned = false, lifted = false, lifting = false;
  const floorShadow = $('floor-shadow'), stage = $('stage');
  // Every screen's bounds and work area in screen DIPs (sent by the shell), and the one he is on now.
  // x and y above stay relative to that screen's work area: x from its left edge, y up from its taskbar.
  let displays = null, homeId = null;

  // ---------------------------------------------------------------- entrances, exits, reminder poses
  // How he comes up: 'rise' (from behind the taskbar), 'rope' (slides down a rope from the top of the screen),
  // 'umbrella' (floats down) or 'peek' (leans in from the right edge of the screen, then walks in).
  // Leaving: after peeking in he walks off the edge; after the rope he walks off a side or hops down behind the
  // taskbar; otherwise a wave and down behind the taskbar.
  const ENTRANCE_FOR = { nudge: 'rope', meeting: 'rope', briefing: 'umbrella', followup: 'umbrella' };
  const ACT_FOR = { water: 'water', break: 'stretch', meeting: 'watch', reminder: 'watch', nudge: 'clipboard', focus: 'happy' };
  const NIGHT_FROM = 20, NIGHT_UNTIL = 6;   // the hours he is sleepy and has a mug
  const MOVING = new Set(['talk', 'wave', 'held', 'fly', 'dizzy', 'look', 'climb', 'float', 'peek', 'walk', 'run', 'water', 'sip',
    'stretch', 'watch', 'clipboard', 'happy', 'startle', 'yawn', 'hang', 'hangwave', 'slide', 'drop', 'crouch', 'kick',
    'jacks', 'dance', 'plane', 'scoop', 'push', 'pat', 'lift', 'carrot', 'tophat', 'throw', 'splat', 'shake', 'laugh', 'cocoa',
    'sled', 'slip', 'skate', 'spin', 'dive', 'popper', 'resolve', 'crossoff', 'curl', 'flex', 'skiprope', 'tangled', 'tree', 'topple',
    'snack', 'smoothie', 'light', 'sooty', 'cheer', 'tug', 'dangle', 'sad', 'coffee', 'stir', 'eat',
    'canestick', 'caneface', 'stroke', 'salute', 'ride', 'kitefly']);
  // Things he does on his own while he stays on screen (besides wandering, sitting, coding and yawning).
  const ACTIVITIES = new Set(['ropeplay', 'ball', 'read', 'jacks', 'dance', 'plane', 'doze']);
  const HANDS_UP = 100;  // px from his feet up to his hands when they are above his head (hanging from a rope)
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let entrance = null;   // { kind, phase, t0, state } while he is coming in
  let exiting = null;    // { kind, phase, t0, state } while he is going
  let stroll = null;     // { to, speed, done } a walk to a spot (peeking in, walking off)
  let cameBy = 'rise';
  let act = null;        // { state } the pose for the reminder he is showing (water glass, stretch, ...)
  let oneShot = null;    // { state, until } a short move (sip, startle, yawn, thumbs up)
  let intro = null;      // { state, until } a wave or a look round just after coming up
  let instant = false, offEdge = false;
  let lookX = 0, lookY = 0, lookAt = 0;
  let waterAsked = 0;    // until when "done" still means "I drank it" after the water reminder
  let activity = null;   // { kind, phase, t0, state, ... } something he is doing on his own (or a rope he caught)
  let spareRope = null;  // { x, len, until, noCatch } a rope still hanging after he was grabbed off it, or going back up
  let ballObj = null;    // { x, vx, rot, out } the ball he kicks about
  let ballSnow = null;   // in December it is a snowball (snow.js)
  let paperPlane = null; // { x, y, vx, vy, dir, landed } his paper plane in flight
  let gentle = false;    // a fall he meant (let go of a rope): no dizziness when he lands
  let ropeX = 0, ropeLen = 0, lastActivity = '';
  // Animations switched off on the settings page (server names: rope, ball, read, exercise, plane, doze, abseil, climbout, catch).
  let animOff = new Set();
  const ANIM_FOR = { ropeplay: 'rope', ball: 'ball', read: 'read', jacks: 'exercise', dance: 'exercise', plane: 'plane', doze: 'doze' };
  const animOn = (name) => !animOff.has(ANIM_FOR[name] || name);
  const rope = $('rope'), umbrella = $('umbrella'), ballEl = $('ball'), planeEl = $('plane'), fx = $('fx');

  // ---- Seasonal themes: "auto" (by the calendar, seasons.js), "off", or the name of one (settings page); each part of
  // a season has its own switch.
  let seasonMode = 'auto';
  const seasons = window.seasons;
  const season = () => seasons.current(seasonMode);
  // The things he does on his own that belong to a season.
  const SEASON_ACTS = { snowman: 'christmas', snowball: 'christmas', cocoa: 'christmas', sled: 'christmas', skate: 'christmas',
    greet: 'newyear', fitness: 'newyear', smoothie: 'newyear',
    coffee: 'kites', pot: 'kites', cow: 'kites', planes: 'kites' };
  for (const k of Object.keys(SEASON_ACTS)) ACTIVITIES.add(k);
  ACTIVITIES.add('kiteflying');   // not in SEASON_ACTS: its dates (seasons.kiteFlying) start in New Year
  ANIM_FOR.greet = 'confetti'; ANIM_FOR.planes = 'tricolour';
  const xmas = () => season() === 'christmas';
  const xmasOn = (name) => xmas() && fancy() && animOn(name);
  const newYearOn = (name) => season() === 'newyear' && fancy() && animOn(name);
  const kitesOn = (name) => season() === 'kites' && fancy() && animOn(name);
  /** What he wears, and what is in his late-night mug. */
  function dress(ben) {
    const now = season();
    if (now === 'christmas') ben.setOutfit(animOn('outfit') ? 'christmas' : null, animOn('outfit') ? 'cocoa' : null);
    else if (now === 'newyear') ben.setOutfit(!animOn('nyoutfit') ? null : activity && activity.kind === 'greet' ? 'party' : seasons.newYearOutfit(), animOn('smoothie') ? 'smoothie' : null);
    else if (now === 'kites') ben.setOutfit(animOn('shawl') ? 'pongal' : null, animOn('coffee') ? 'coffee' : null);
    else ben.setOutfit(null);
  }
  const snowEl = { ice: $('ice'), sled: $('sled'), sleigh: $('sleigh') };
  const snow = window.snow;   // snow.js: the snow on the ground, snowballs, the snowman and powder, drawn on canvases
  let snowman = null;     // { x, built } the snowman he built: it stands a while, then melts away with its snow
  let outfitAt = 0;
  const partyEl = { mat: $('mat'), pot: $('pot'), cow: $('cow'), cart: $('cart') };
  partyEl.cart.querySelector('.ox').innerHTML = partyEl.cow.querySelector('.ox').innerHTML;   // the same animal pulls the cart
  const balloons = [...document.querySelectorAll('#balloons g')];
  const festive = window.festive;   // festive.js: confetti, steam and smoke on a canvas
  const sky = window.sky;           // sky.js: the kite he comes in on, and the three-coloured paper planes
  /** Show a seasonal prop at x (its left edge) and y (up from the floor), facing right or (flip) left. */
  // (several are SVG elements, which have the hidden attribute but not the .hidden property)
  const isHidden = (e) => e.hasAttribute('hidden');
  function putEl(e, x, y = 0, flip = false, extra = '') {
    if (isHidden(e) || e.classList.contains('gone')) { clearTimeout(e._fade); e.classList.remove('gone'); e.toggleAttribute('hidden', false); }
    e.style.transform = `translate(${x.toFixed(1)}px, ${(-y).toFixed(1)}px)${flip ? ' scaleX(-1)' : ''}${extra ? ' ' + extra : ''}`;
  }
  /** The legs and head of the ox (the cow, or the one before the cart), 25 times a second at most. */
  function stepOx(e, now, { walking = false, munching = false } = {}) {
    if (now - (e._ox || 0) < 40) return false;
    e._ox = now;
    e.style.setProperty('--step', walking ? Math.sin(now / 150).toFixed(2) : '0');
    e.style.setProperty('--nod', munching ? `${(1 + Math.sin(now / 95) * 3).toFixed(1)}deg` : '0deg');
    return true;
  }
  /** Fade a seasonal prop out (or hide it at once). */
  function dropEl(e, now = false) {
    if (isHidden(e)) return;
    clearTimeout(e._fade);
    if (now) { e.toggleAttribute('hidden', true); e.classList.remove('gone'); return; }
    e.classList.add('gone');
    e._fade = setTimeout(() => { e.toggleAttribute('hidden', true); e.classList.remove('gone'); }, 480);
  }
  /** Everything seasonal off the screen (he has gone), the snowman and the snow too. */
  function clearSeason() {
    for (const e of [...Object.values(snowEl), ...Object.values(partyEl)]) dropEl(e, true);
    snow.clear(); snowman = null; festive.clear(); sky.clear();
  }
  const night = () => { const h = new Date().getHours(); return h >= NIGHT_FROM || h < NIGHT_UNTIL; };
  const home = () => Math.max(0, innerWidth - HOME_FROM_RIGHT);
  const fancy = () => !!window.ben3d && !reducedMotion;   // the drawn avatar only rises and sinks

  /** How he comes up when you call him: now and then down a rope from the top of the screen, asking "What?" on the way. */
  const callWay = () => (!present && fancy() && animOn('callrope') && Math.random() < 0.35 ? 'ask' : 'rise');

  function arrive(how = 'rise') {
    if (lite && tucked) return;   // hidden in the friend app: only setHidden brings him back
    clearTimeout(leaveTimer);
    if (exiting) cancelExit();
    tucked = false;
    if (present) return;
    if (!settings.stay) { x = home(); facingLeft = true; targetX = null; }
    present = true;
    cameBy = fancy() ? how : 'rise';
    const now = performance.now();
    if (cameBy === 'rise') {
      place(); paint();
      // the 3D Ben waves hello as he comes up; for a message of his own he looks round first
      intro = mode === 'listen' || mode === 'think' ? { state: 'wave', until: now + 1500 } : { state: 'look', until: now + 1300 };
      setTimeout(() => { if (present && !held && !flying) { squash(450, performance.now()); } }, 380);   // a small bounce at the top
      return;
    }
    entrance = { kind: cameBy, phase: 'start', t0: now, state: 'idle' };
    flash();
    if (cameBy === 'peek') {
      x = area().width - 35; facingLeft = true;
      entrance.phase = 'peek'; entrance.state = 'peek';
    } else {
      setLift(true);
      y = topY() + (cameBy === 'rope' ? 170 : cameBy === 'abseil' || cameBy === 'ask' ? 30 : cameBy === 'sleigh' ? 200 : 110);
      if (cameBy === 'balloons') for (const b of balloons) b.classList.remove('popped');
      entrance.state = cameBy === 'rope' ? 'climb' : cameBy === 'abseil' || cameBy === 'ask' ? 'slide' : cameBy === 'sleigh' ? 'hang' : cameBy === 'kiteride' ? 'dangle' : 'float';
    }
    place(); paint();
  }

  /** Just above the top of the desktop, in his y (up from the taskbar). */
  const topY = () => (lifted && displays ? area().height : stage.clientHeight);
  /** No rise-and-sink transition for a moment (he appears or goes somewhere out of sight instead). */
  function flash() { instant = true; paint(); setTimeout(() => { instant = false; paint(); }, 450); }

  function showRope(bottom, rx = x + 57) {   // bottom: how far down the stage the rope reaches, in px from its top
    ropeX = rx; ropeLen = Math.max(0, bottom);
    rope.hidden = false;
    rope.style.transform = `translateX(${rx.toFixed(1)}px)`;
    rope.style.height = `${ropeLen.toFixed(1)}px`;
  }
  const hideRope = () => { rope.hidden = true; rope.style.height = '0px'; };
  const ropeShown = () => !rope.hidden && ropeLen > 60;
  /** The rope goes back up to the top of the screen (drawn by frame() through spareRope). */
  function retractRope(now) { if (!rope.hidden) spareRope = { x: ropeX, len: ropeLen, until: now, noCatch: true }; }
  function drawSpare(now) {
    const r = spareRope;
    if (now < r.until) { showRope(r.len, r.x); return; }
    const p = (now - r.until) / 400;
    if (p >= 1) { spareRope = null; hideRope(); maybeUnlift(); return; }
    showRope(r.len * (1 - ease(p)), r.x);
  }
  /** The window only stays the size of the screen while something needs the room. */
  function maybeUnlift() {
    if (lifted && !held && !flying && !activity && !entrance && !exiting && !spareRope && y <= 0) setLift(false);
  }
  const ease = (p) => (p < 0 ? 0 : p > 1 ? 1 : p * p * (3 - 2 * p));

  function stepEntrance(now, dt) {
    const e = entrance;
    if (held || flying) { abortMotion(); return; }   // picked up on the way in
    if (lifting) { e.t0 = now; return; }              // wait until the window has grown
    const s = (now - e.t0) / 1000, H = stage.clientHeight;
    if (e.kind === 'rope') {
      // The rope comes down halfway; he slides to its end, hangs for a moment, then jumps down to the taskbar.
      const end = H * 0.5, hangY = Math.max(0, H - end - 62);   // his height when his hands are at the end
      if (e.phase === 'start') {          // the rope drops from the top of the screen
        showRope(end * ease(s / 0.4));
        if (s > 0.4) { e.phase = 'slide'; e.t0 = now; e.from = y; e.dur = Math.min(1.6, Math.max(0.8, (y - hangY) / 650)); }
      } else if (e.phase === 'slide') {   // he slides down it, hand over hand
        const p = Math.min(1, s / e.dur);
        y = hangY + (e.from - hangY) * (1 - ease(p)) + Math.max(0, Math.sin(s * 14)) * 6 * (1 - p);
        showRope(end);
        if (p >= 1) { y = hangY; e.phase = 'hang'; e.t0 = now; }
      } else if (e.phase === 'hang') {    // a little swing at the end of the rope
        y = hangY + Math.sin(s * 9) * 3;
        showRope(end);
        if (s > 0.45) { e.phase = 'jump'; e.t0 = now; e.vy = 260; e.state = 'fly'; }
      } else {                            // lets go: a hop up, then down to the taskbar while the rope goes back up
        e.vy -= GRAVITY * dt; y += e.vy * dt;
        showRope(end * (1 - ease(s / 0.4)));
        if (y <= 0) { y = 0; squash(Math.min(900, -e.vy * 0.6), now); hideRope(); endEntrance(now); }
      }
    } else if (e.kind === 'ask') {        // called: down a rope from the top, hang there asking "What?", then jump down
      const hangY = Math.max(0, H * 0.58 - HANDS_UP), len = H - hangY - 45;   // the rope reaches down past his hands
      if (e.phase === 'start') {
        e.rx = x + 57; showRope(len * ease(s / 0.35), e.rx);
        if (s > 0.35) { e.phase = 'slide'; e.t0 = now; e.from = y; e.dur = Math.min(1.3, Math.max(0.6, (y - hangY) / 700)); }
      } else if (e.phase === 'slide') {
        const p = Math.min(1, s / e.dur);
        y = hangY + (e.from - hangY) * (1 - ease(p));
        showRope(len, e.rx);
        if (p >= 1) {
          y = hangY; e.phase = 'hang'; e.t0 = now; e.state = 'hang';
          if (!youText && (replyText === 'Yes?' || replyText === 'Listening…')) { replyText = 'What?'; render(); }
        }
      } else if (e.phase === 'hang') {    // both hands on the rope, a little swing, then a wave
        y = hangY + Math.sin(s * 6) * 4;
        showRope(len, e.rx);
        if (s > 0.6) e.state = 'hangwave';
        if (s > 1.6 || mode === 'think' || mode === 'talk') { e.phase = 'jump'; e.t0 = now; e.vy = 220; e.state = 'fly'; }
      } else {                            // lets go and drops to the taskbar; the rope goes back up
        e.vy -= GRAVITY * dt; y += e.vy * dt;
        showRope(len * (1 - ease(s / 0.4)), e.rx);
        if (y <= 0) { y = 0; squash(Math.min(900, -e.vy * 0.6), now); hideRope(); endEntrance(now); }
      }
    } else if (e.kind === 'abseil') {     // a rope to the floor, and down it in a few bounds
      const len = H - 30;
      if (e.phase === 'start') {
        e.rx = x + 57; showRope(len * ease(s / 0.5), e.rx);
        if (s > 0.5) { e.phase = 'slide'; e.t0 = now; }
      } else if (e.phase === 'slide') {
        y = Math.max(40, y - dt * (260 + 260 * Math.abs(Math.sin(s * 5))));
        showRope(len, e.rx);
        if (y <= 40) { e.phase = 'hop'; e.t0 = now; e.state = 'drop'; }
      } else {
        y = Math.max(0, y - dt * 260); showRope(len, e.rx);
        if (y <= 0) { squash(380, now); endEntrance(now); }
      }
    } else if (e.kind === 'umbrella') {   // drifting down, swaying, slowing near the ground
      if (e.phase === 'start') { e.phase = 'float'; e.x0 = x; }
      const speed = 240 * Math.min(1, 0.35 + y / 260);
      y = Math.max(0, y - speed * dt);
      x = e.x0 + Math.sin(s * 1.7) * 22;
      if (y <= 0) { squash(300, now); x = e.x0; endEntrance(now); }
    } else if (e.kind === 'balloons') {   // drifting down under five balloons; they pop one by one, and he drops the last bit
      if (e.phase === 'start') { e.phase = 'float'; e.x0 = x; e.popped = 0; e.vy = 0; }
      if (e.phase === 'float') {
        while (e.popped < balloons.length && y < [230, 180, 140, 105, 70][e.popped]) balloons[e.popped++].classList.add('popped');
        y = Math.max(0, y - 220 * Math.min(1, 0.35 + y / 300) * (1 + e.popped * 0.14) * dt);
        x = e.x0 + Math.sin(s * 1.6) * 24;
        if (e.popped === balloons.length) { e.phase = 'fall'; e.state = 'drop'; paint(); }
      } else {
        e.vy -= GRAVITY * 0.6 * dt; y = Math.max(0, y + e.vy * dt);
        if (y <= 0) { squash(480, now); endEntrance(now); }
      }
    } else if (e.kind === 'kiteride') {   // hanging from a big kite, he glides in from the side with more room
      if (e.phase === 'start') {
        e.phase = 'glide'; e.x0 = x; e.top = Math.max(1, y); e.side = x + 60 > area().width / 2 ? -1 : 1;
        sky.open(x + 60 + e.side * 170, 760); facingLeft = e.side > 0;
        e.k = sky.kite({ design: Math.floor(Math.random() * sky.DESIGNS), size: 1.6, sag: 2, x, y });
      }
      y = Math.max(0, y - 215 * Math.min(1, 0.35 + y / 300) * dt);
      x = e.x0 + e.side * 260 * ease(y / e.top) + Math.sin(s * 1.5) * 16 * Math.min(1, y / 120);
      const at = handAt('right');
      e.k.hand = at; e.k.x = at.x - 12 + Math.sin(s * 1.3) * 9; e.k.y = at.y + 112 + 50 * Math.min(1, y / 150); e.k.a = Math.sin(s * 1.3) * 0.13 - e.side * 0.14;
      if (y <= 0) { squash(340, now); x = e.x0; e.k.fading = true; endEntrance(now); }
    } else if (e.kind === 'sleigh') {     // a sleigh flies across the top; he drops from it under a parachute
      const W = area().width, fromLeft = e.fromLeft ?? (e.fromLeft = x + 60 > W / 2), dir = fromLeft ? 1 : -1;
      if (e.phase === 'start') { e.sx = fromLeft ? -200 : W + 10; e.phase = 'fly'; e.x0 = x; }
      e.sx += dir * 430 * dt;
      const skyY = H - 78;
      if (e.sx < -220 || e.sx > W + 30) dropEl(snowEl.sleigh, true);
      else putEl(snowEl.sleigh, e.sx, skyY, !fromLeft);
      if (e.phase === 'fly') {
        y = H + 200;                                        // out of sight above the screen until the drop
        if ((e.sx + 95 - (e.x0 + 60)) * dir >= 0) { e.phase = 'float'; e.t0 = now; y = Math.max(0, skyY - 170); paint(); }
      } else {                                              // under the parachute: drifting down, swaying
        const speed = 150 * Math.min(1, 0.4 + y / 300);
        y = Math.max(0, y - speed * dt);
        x = e.x0 + Math.sin(s * 1.5) * 26;
        if (y <= 0) { squash(300, now); x = e.x0; dropEl(snowEl.sleigh); endEntrance(now); }
      }
    } else if (e.kind === 'peek') {
      if (e.phase === 'peek' && s > 1.6) {   // had a look: walk in
        e.phase = 'walk'; e.state = 'walk'; facingLeft = true;
        stroll = { to: home(), speed: 130, done: () => endEntrance(performance.now()) };
      }
    }
    place();
  }

  function endEntrance(now) {
    const kind = entrance && entrance.kind;
    entrance = null; stroll = null;
    if (kind === 'abseil') retractRope(now); else hideRope();
    if (['rope', 'umbrella', 'sleigh', 'ask', 'balloons', 'kiteride'].includes(kind)) setLift(false);
    intro = act ? null : { state: 'wave', until: now + 1300 };
    paint(); place();
  }

  /** Grabbed, dismissed or called back while on the move: drop whatever entrance or exit is running. */
  function abortMotion() {
    const wasLifted = entrance && entrance.kind !== 'peek';
    if (exiting && exiting.kind === 'sledoff') dropEl(snowEl.sled);
    if (exiting && exiting.kind === 'cart') dropEl(partyEl.cart);
    if (entrance && entrance.k) sky.fade();
    entrance = null; exiting = null; stroll = null; hideRope(); dropEl(snowEl.sleigh);
    if (wasLifted && !held && !flying && y <= 0) setLift(false);
    paint();
  }

  /** wanted: a way to leave, for trying one out. */
  function leave(wanted) {
    if (settings.stay || !present || exiting) return;
    if (!fancy() || held || flying || stunned) { hide(); return; }
    const now = performance.now();
    act = null; oneShot = null; intro = null;
    youText = replyText = ''; render();
    // after the rope: walk off the nearer side of the screen, or hop and drop down behind the taskbar
    // ... or now and then a rope comes down and he climbs up it and out of the top of the screen
    const climb = animOn('climbout') ? ['climb'] : [];
    let how = cameBy === 'peek' ? 'walk' : cameBy === 'rope' ? pick(['walk', 'hop', ...climb]) : pick(['wave', 'wave', ...climb]);
    // December: now and then he dives head first into the snow below the screen, or rides off the screen on a sled
    if (cameBy !== 'peek' && xmasOn('snowexit') && Math.random() < 0.45) how = pick(['snowdive', 'sledoff']);
    if (cameBy !== 'peek' && kitesOn('cart') && Math.random() < 0.4) how = 'cart';   // January: a bullock cart gives him a lift home
    if (typeof wanted === 'string') how = wanted;
    const W = area().width, roomy = x + 60 < W / 2 ? 1 : -1;
    if (how === 'snowdive') {
      exiting = { kind: 'snowdive', phase: 'crouch', t0: now, state: 'crouch', dir: roomy };
      facingLeft = roomy < 0;
    } else if (how === 'sledoff') {
      exiting = { kind: 'sledoff', phase: 'sled', t0: now, state: 'idle', dir: -roomy, v: 40 };   // off the nearer edge
      facingLeft = roomy > 0;
    } else if (how === 'cart') {
      exiting = { kind: 'cart', phase: 'come', t0: now, state: 'look', dir: -roomy, v: 0, roll: 0 };
      facingLeft = roomy < 0;   // looking out for it: it comes from the side with more room
    } else if (how === 'climb') {
      exiting = { kind: 'climb', phase: 'drop', t0: now, state: 'look', rx: x + 57 };
      setLift(true);
    } else if (how === 'walk') {
      exiting = { kind: 'walk', phase: 'walk', t0: now, state: 'walk' };
      const right = cameBy === 'peek' || x + 60 > area().width / 2;
      facingLeft = !right;
      stroll = { to: right ? area().width + 20 : -140, speed: 150, done: () => hide(true) };
    } else if (how === 'hop') {
      exiting = { kind: 'hop', phase: 'hop', t0: now, state: 'startle' };
    } else {
      exiting = { kind: 'wave', phase: 'wave', t0: now, state: 'wave' };
    }
    paint();
  }

  function stepExit(now, dt) {
    const e = exiting;
    if (held || flying) { abortMotion(); return; }
    if (lifting) { e.t0 = now; return; }
    const s = (now - e.t0) / 1000, H = stage.clientHeight;
    if (e.kind === 'wave') { if (s > 0.8) hide(); return; }
    if (e.kind === 'climb') {
      const len = H - 30, step = (phase, state) => { e.phase = phase; e.t0 = now; e.state = state; };
      if (e.phase === 'drop') { showRope(len * ease(s / 0.6), e.rx); if (s > 0.7) step('crouch', 'crouch'); }
      else if (e.phase === 'crouch') { showRope(len, e.rx); if (s > 0.3) step('grab', 'hang'); }
      else if (e.phase === 'grab') { y = 40 * ease(s / 0.25); showRope(len, e.rx); if (s > 0.4) step('up', 'climb'); }
      else {
        y += dt * 320 * (0.55 + 0.45 * Math.abs(Math.sin(s * 7))); showRope(len, e.rx);
        if (y > H + 10) { hide(true); return; }   // out of the top: rope and all
      }
      place();
      return;
    }
    if (e.kind === 'snowdive') {          // he crouches and dives head first down past the floor, in a spray of powder
      if (e.phase === 'crouch') { if (s > 0.4) { e.phase = 'dive'; e.t0 = now; e.state = 'dive'; e.x0 = x; } }
      else {
        const p = Math.min(1, s / 0.55);
        x = e.x0 + e.dir * 70 * p; y = Math.sin(p * Math.PI) * 55;
        place();
        if (p >= 1) {
          const at = x + 60 + e.dir * 12;
          hide();                        // in he goes
          snow.burst(at, 0, { n: 46, up: 300, spread: 150, dir: e.dir, cloud: 1.3 });
        }
      }
      return;
    }
    if (e.kind === 'sledoff') {           // a sled slides in under him, he sits down and rides off the edge
      const W = area().width;
      if (e.phase === 'sled') {
        putEl(snowEl.sled, x + 5, 0, e.dir < 0);
        e.state = s < 0.4 ? 'idle' : 'crouch';
        if (s > 0.7) { e.phase = 'ride'; e.t0 = now; e.state = 'sled'; y = 12; }
      } else {
        e.v = Math.min(520, e.v + 380 * dt);
        x += e.dir * e.v * dt; y = 12;
        putEl(snowEl.sled, x + 5, 0, e.dir < 0);
        place();
        if (x <= -135 || x >= W - 120 + 135) { dropEl(snowEl.sled, true); hide(true); }   // (place() stops him 140 px past an edge)
      }
      if (e.phase === 'sled') place();
      return;
    }
    if (e.kind === 'cart') {              // a bullock cart comes along, he hops on the back and waves until he is off the screen
      const W = area().width, cart = partyEl.cart, seat = e.dir > 0 ? 48 : 256 - 48;   // the middle of the cart's floor
      const roll = (px) => { e.roll += e.dir * px / 25 * 57.3; cart.style.setProperty('--roll', `${(e.roll * e.dir).toFixed(1)}deg`); };
      if (e.phase === 'come') {
        const away = 250 * (1 - ease(s / 1.7));
        if (isHidden(cart)) { putEl(cart, 0); cart.classList.add('gone'); cart.getBoundingClientRect(); }   // (fades in: it did not come from the edge)
        putEl(cart, x + 60 - seat - e.dir * away, 0, e.dir < 0); roll(e.away === undefined ? 0 : e.away - away); e.away = away; stepOx(cart, now, { walking: s < 1.6 });
        if (s > 1.7) { facingLeft = e.dir < 0; e.phase = 'on'; e.t0 = now; e.state = 'crouch'; }
      } else if (e.phase === 'on') {
        y = 50 * ease(s / 0.35) + Math.sin(Math.min(1, s / 0.35) * Math.PI) * 14; if (s > 0.2) e.state = 'ride';
        if (s > 0.7) { e.phase = 'ride'; e.t0 = now; }
      } else {
        e.v = Math.min(150, e.v + 140 * dt); x += e.dir * e.v * dt; y = 50 + Math.abs(Math.sin(s * 7)) * 1.6; roll(e.v * dt); stepOx(cart, now, { walking: true });
        putEl(cart, x + 60 - seat, 0, e.dir < 0);
      }
      place();
      if (x <= -135 || x >= W - 120 + 135) { dropEl(cart, true); hide(true); }
      return;
    }
    if (e.kind === 'hop') {               // a hop up, and down he goes behind the taskbar
      y = Math.max(0, Math.sin(Math.min(1, s / 0.45) * Math.PI) * 45);
      place();
      if (s > 0.45) { y = 0; hide(); }
    }
  }

  /** Called back while leaving: stay. Walking off, he turns round and comes back. */
  function cancelExit() {
    const e = exiting;
    exiting = null; stroll = null;
    if (e.kind === 'climb') { retractRope(performance.now()); if (y > 0) dropFrom(); }
    if (e.kind === 'sledoff') dropEl(snowEl.sled);
    if (e.kind === 'cart') dropEl(partyEl.cart);
    if (e.kind === 'hop' || e.kind === 'snowdive' || e.kind === 'sledoff' || e.kind === 'cart') { y = 0; place(); }
    if (e.kind === 'walk' || e.kind === 'sledoff' || (e.kind === 'cart' && e.phase === 'ride')) { const to = Math.min(Math.max(0, x), Math.max(0, area().width - 120)); facingLeft = to < x; stroll = { to, speed: 150, done: null }; }
    paint();
  }

  /** Out of sight at once. offstage: he is already off the screen (walked past the edge), so no sinking. */
  function hide(offstage = false) {
    const wasLifted = lifted && !held && !flying;
    entrance = null; exiting = null; stroll = null; act = null; oneShot = null; intro = null; hideRope();
    activity = null; spareRope = null; ballObj = null; stepBall(0);
    clearSeason();
    if (offstage) flash();
    present = false; offEdge = false;
    if (offstage || wasLifted) y = 0;
    if (offstage) x = home();
    if (wasLifted) setLift(false);
    paint(); place();
    shell && shell.setIgnoreMouse(true);
  }

  /** The pose for a reminder, held while its message is up. */
  function startAct(kind) {
    const state = ACT_FOR[kind];
    act = state && fancy() ? { state, kind } : null;
  }

  /** "Done" (or a click on him) while he holds out the water: he has a sip too. */
  function drinkUp() {
    const now = performance.now();
    if (!(act && act.state === 'water') && now > waterAsked) return false;
    waterAsked = 0;
    oneShot = { state: 'sip', until: now + 2600 };
    if (lite) { ws.send(JSON.stringify({ type: 'drink' })); leaveSoon(LINGER_MS); }   // the glass is empty: no need to stay for it
    setTimeout(() => {
      if (!present) return;
      act = null; oneShot = { state: 'happy', until: performance.now() + 1700 };
      say(pick(['Cheers!', 'Ahh, much better.', 'Nice one!']), 2500);
    }, 2600);
    return true;
  }
  const DRANK = /\b(done|drank|drunk|had (it|some)|finished|cheers|ok(ay)?)\b/i;

  /** "Remind me in 10 minutes" on a reminder's bubble: the friend app shows it again in ten minutes. */
  function putOffReminder() {
    if (!later) return;
    ws.send(JSON.stringify({ type: 'snooze', kind: later.kind }));
    later = null; act = null; waterAsked = 0;
    say(pick(['Okay, back in ten minutes.', 'Sure, I\'ll remind you in ten.', 'No problem, ten more minutes.']), 2500);
    leaveSoon(3000);
  }

  /** A short move on top of everything but being carried or thrown. */
  function play(state, ms) { if (fancy() && present) oneShot = { state, until: performance.now() + ms }; }

  // The 3D Ben (pet3d.js sets window.ben3d when WebGL works) follows the same states as the drawn one.
  function benState(now) {
    if (anim === 'held' || anim === 'fly' || anim === 'dizzy' || anim === 'drop') return anim;
    if (entrance) return entrance.state;
    if (exiting) return exiting.state;
    if (activity) return activity.state;
    if (stroll) return 'walk';
    if (oneShot) { if (now < oneShot.until) return oneShot.state; oneShot = null; }
    let state = { listen: 'listen', think: 'think', talk: 'talk', sleep: 'sleep', walk: 'walk', run: 'run', sit: 'sit', type: 'think' }[anim]
      || (quiet() ? 'quiet' : night() ? 'sleepy' : 'idle');
    const busy = mode === 'think' || (mode === 'listen' && !followUp);
    if (act && !busy) state = act.state;
    if (intro) {
      if (now > intro.until) intro = null;
      else if (['idle', 'sleepy', 'quiet', 'listen'].includes(state) || (act && state === act.state)) state = intro.state;
    }
    return state;
  }

  function syncBen(now, level) {
    const ben = window.ben3d;
    if (!ben) return;
    if (!present) { ben.pause(); return; }   // out of sight: no rendering
    ben.resume();
    const state = benState(now);
    ben.setState(state);
    ben.setFps(MOVING.has(state) ? 24 : 12);   // he renders in software: keep it light
    if (ben.setAirborne) ben.setAirborne(held || y > 2);
    ben.setTalkLevel(level);
    if (ben.setSpeaking) {
      ben.setSpeaking(playing);
      ben.setFacing(facingLeft ? -1 : 1);
      if (ben.setNight) ben.setNight(night());
      if (ben.setOutfit && now > outfitAt) { outfitAt = now + 2000; dress(ben); }   // dressed for the season
      if (now - lookAt > 4000) { lookX *= 0.9; lookY *= 0.9; }   // the pointer went still or away: back to looking ahead
      ben.setLook(lookX, lookY);
    }
  }

  function leaveSoon(ms) {
    clearTimeout(leaveTimer);
    if (settings.stay && !tucked) return;
    leaveTimer = setTimeout(() => {
      if (mode !== 'ambient' && mode !== 'sleep' || !typeForm.hidden || playing || held || flying || stunned || entrance || activity) { leaveSoon(3000); return; }
      youText = replyText = ''; render(); leave();
    }, ms);
  }

  function setMode(next) {
    mode = next;
    targetX = null;
    if (next === 'think' || (next === 'listen' && !followUp)) {   // a new request: the reminder pose is over
      if (act && act.state === 'water') waterAsked = performance.now() + 120000;   // "done" can still come
      act = null;
      if (intro && intro.state === 'look') intro.state = 'wave';   // called up: wave hello rather than look round
    }
    if (next === 'listen' || next === 'think' || next === 'talk') arrive(next === 'listen' && !followUp ? callWay() : 'rise');
    if (next === 'ambient') {
      setAnim('idle'); nextDecision = performance.now() + 3000 + Math.random() * 3000;
      if (settings.stay && !tucked) arrive(); else leaveSoon(LINGER_MS);
    } else if (next === 'sleep') {
      setAnim('sleep');
      if (settings.stay && !tucked) arrive(); else leaveSoon(1500);
    } else setAnim({ listen: 'listen', think: 'think', talk: 'talk' }[next]);
  }

  function place() {
    const max = Math.max(0, area().width - 120);
    // Peeking in or walking off, he may be partly past an edge of the screen.
    const pastEdge = (entrance && entrance.kind === 'peek') || (exiting && (exiting.kind === 'walk' || exiting.kind === 'sledoff' || exiting.kind === 'cart'))
      || (stroll && (stroll.to > max || stroll.to < 0));
    x = pastEdge ? Math.min(max + 140, Math.max(-140, x)) : Math.min(max, Math.max(0, x));
    const beyond = x > max + 1 || x < -1;
    if (beyond !== offEdge) { offEdge = beyond; paint(); }   // the bubble waits until he is on the screen
    pet.style.transform = `translate(${x}px, ${-y}px)`;
    bubble.classList.toggle('edge-left', x < 110);
    bubble.classList.toggle('edge-right', x > max - 110);
    // A shadow on the floor under him while he is off it: smaller and fainter the higher he is.
    const high = Math.min(1, y / 400), off = present && (held || y > 2) && !(entrance && entrance.kind === 'sleigh' && entrance.phase === 'fly');
    floorShadow.style.opacity = off ? (1 - high * 0.6).toFixed(2) : '0';
    floorShadow.style.transform = `translateX(${x}px) scale(${(1 - high * 0.5).toFixed(2)})`;
  }

  /** What he does next while on screen with nothing to do (stay mode): wander, sit, code a bit, yawn, or one of
      the activities (rope climbing, a ball, a book, jumping jacks, a dance, a paper plane, a nap). */
  function decide(now) {
    if (special(now)) return;   // the scene of the day comes first
    const late = night(), can = fancy() ? 1 : 0;
    const options = late
      ? [['walk', 15], ['sit', 14], ['yawn', 10], ['idle', 6], ['doze', 22 * can], ['read', 14 * can], ['ropeplay', 6 * can], ['plane', 5 * can]]
      : [['walk', 22], ['run', 5], ['sit', 10], ['type', 8], ['yawn', 4], ['idle', 4], ['ropeplay', 10 * can],
        ['ball', 10 * can], ['read', 7 * can], ['jacks', 5 * can], ['dance', 5 * can], ['plane', 6 * can]];
    if (xmas()) {   // December: the snow comes out
      options.push(...(late ? [['cocoa', 16 * can], ['snowman', 5 * can]]
        : [['snowman', 9 * can], ['snowball', 8 * can], ['cocoa', 6 * can], ['sled', 7 * can], ['skate', 7 * can]]));
      for (const o of options) if (o[0] === 'snowman' && snowman) o[1] = 0;   // one snowman at a time
    }
    if (season() === 'newyear') {   // his resolution of the day, and that smoothie
      const today = seasons.resolution();
      options.push(...(late ? [['smoothie', 14 * can], ['fitness', today === 'nap' ? 14 * can : 0]]
        : [['fitness', 22 * can], ['smoothie', 9 * can]]));
    }
    if (season() === 'kites') {   // coffee, and until the 22nd the Pongal pot and the cow
      const pongal = seasons.pongal() ? 1 : 0;
      options.push(...(late ? [['coffee', 18 * can]]
        : [['coffee', 12 * can], ['pot', 14 * can * pongal], ['cow', 13 * can * pongal], ['planes', seasons.republicDay() ? 14 * can : 0]]));
    }
    if (!late && seasons.kiteFlying(seasonMode)) options.push(['kiteflying', 12 * can]);
    for (const o of options) if (ACTIVITIES.has(o[0]) && !animOn(o[0])) o[1] = 0;   // switched off on the settings page
    let choice = 'idle';
    for (let tries = 0; tries < 3; tries++) {   // not the same activity twice in a row
      let r = Math.random() * options.reduce((n, [, w]) => n + w, 0);
      for (const [name, w] of options) { if ((r -= w) < 0) { choice = name; break; } }
      if (choice !== lastActivity) break;
    }
    if (choice === 'walk' || choice === 'run') {
      targetX = Math.random() * Math.max(0, innerWidth - 120);
      speed = choice === 'run' ? 190 : 55;
      facingLeft = targetX < x;
      setAnim(choice);
      return;
    }
    if (ACTIVITIES.has(choice)) { lastActivity = choice; startActivity(choice, now); return; }
    if (choice === 'sit') setAnim('sit');
    else if (choice === 'type') setAnim('type');
    else if (choice === 'yawn') { setAnim('idle'); play('yawn', 2100); }
    else setAnim('idle');
    nextDecision = now + 5000 + Math.random() * 9000;
  }

  // ---------------------------------------------------------------- activities (stay mode)
  function startActivity(kind, now) {
    if (activity || !fancy() || !present || held || flying) return;
    const dir = x + 60 < area().width / 2 ? 1 : -1;   // towards the side with more room
    const r = Math.random();
    activity = { kind, phase: 'start', t0: now, state: 'idle', dir,
      until: now + ({ read: 12000 + r * 8000, doze: 15000 + r * 15000, jacks: 4300, dance: 6500, cocoa: 11000 + r * 8000, smoothie: 12600 + Math.round(r) * 6500, coffee: 9000 + Math.round(r) * 9500 }[kind] || 0) };
    if (kind === 'doze' || kind === 'dance') {
      activity.fx = true;
      for (const span of fx.children) span.textContent = kind === 'doze' ? 'z' : '♪';
    }
    if (kind === 'ropeplay' || kind === 'kiteflying') setLift(true);   // room above the strip
    if (kind === 'greet') outfitAt = 0;   // the party hat, at once
    setAnim('idle');
    paint();
  }

  function endActivity(now) {
    if (activity) tidySeason(activity, true);
    activity = null; paint();
    setAnim('idle');
    if (y > 0 && !held && !flying) { dropFrom(); return; }   // never left standing on thin air
    nextDecision = now + 4000 + Math.random() * 6000;
    maybeUnlift();
    if ((!settings.stay || tucked) && (mode === 'ambient' || mode === 'sleep')) leaveSoon(LINGER_MS);   // he had caught a rope
  }

  /** Called away from it (a message, a call, picked up): a rope he is hanging from, he lets go. */
  function stopActivity(now) {
    const a = activity;
    if (!a) return;
    tidySeason(a, false);
    activity = null; paint();
    if (ropeShown() && !spareRope) retractRope(now);
    if (ballObj && !ballObj.out) ballObj = null;
    if (y > 0 && !held && !flying) dropFrom();
    else maybeUnlift();
  }

  /** He lets go on purpose and falls feet first (the throw physics does the falling and the landing). */
  function dropFrom() {
    flying = true; gentle = true; vx = 0; vy = 0; hardest = 0;
    setAnim('drop', true);
  }

  function activityOver() {
    const a = activity;
    const talking = !bubble.hidden && !(lastQuip && replyText === lastQuip && !youText);   // his own quip is not a message
    return !present || entrance || exiting
      || (a.kind === 'greet' && (mode !== 'ambient' || talking))   // (the first hello of the year also comes when he is not staying)
      || (!a.caught && a.kind !== 'greet' && (!settings.stay || mode !== 'ambient' || talking || !typeForm.hidden));
  }

  function stepActivity(now, dt) {
    const a = activity;
    if (lifting) { a.t0 = now; return; }
    const s = (now - a.t0) / 1000, H = stage.clientHeight;
    const to = (phase, state) => { a.phase = phase; a.t0 = now; if (state) a.state = state; };
    switch (a.kind) {
      case 'read': case 'doze': case 'jacks': case 'dance': case 'cocoa': case 'smoothie': case 'coffee':
        a.state = a.kind;
        if (now > a.until) endActivity(now);
        return;
      case 'snowman': case 'snowball': case 'sled': case 'skate':
        stepSnowPlay(a, now, dt, s, to);
        if (activity === a) place();
        return;
      case 'greet': case 'fitness':
        stepNewYear(a, now, dt, s, to);
        if (activity === a) place();
        return;
      case 'pot': case 'cow': case 'planes': case 'kiteflying':
        stepJanuary(a, now, dt, s, to);
        if (activity === a) place();
        return;
      case 'plane':   // folds it, throws it towards the side with more room, watches it glide down
        a.state = 'plane'; facingLeft = a.dir < 0;
        if (!a.thrown && s > 1.95) { a.thrown = true; launchPlane(a.dir); }
        if (s > 5.4) endActivity(now);
        return;
      case 'ropeplay': {   // a rope comes down; he climbs up it, hangs and waves, slides down
        const low = Math.max(30, H - a.len - HANDS_UP);   // as low as he can be with his hands still on it
        if (a.phase === 'start') { a.rx = x + 57; a.len = H - 30; to('drop', 'look'); }
        else if (a.phase === 'drop') { showRope(a.len * ease(s / 0.6), a.rx); if (s > 0.8) to('crouch', 'crouch'); }
        else if (a.phase === 'crouch') { showRope(a.len, a.rx); if (s > 0.35) to('grab', 'hang'); }
        else if (a.phase === 'grab') { y = 40 * ease(s / 0.25); showRope(a.len, a.rx); if (s > 0.4) { a.top = H * (0.3 + Math.random() * 0.25); to('up', 'climb'); } }
        else if (a.phase === 'up') {
          y = Math.min(a.top, y + dt * 95 * (0.45 + 0.55 * Math.abs(Math.sin(s * 6))));
          showRope(a.len, a.rx);
          if (y >= a.top) to('wave', 'hangwave');
        } else if (a.phase === 'wave') { y = a.top + Math.sin(s * 3) * 2; showRope(a.len, a.rx); if (s > 2.2) to('slide', 'slide'); }
        else if (a.phase === 'caught') { showRope(a.len, a.rx); if (s > 1.1) to('slide', 'slide'); }   // after catching it
        else if (a.phase === 'slide') {
          y = Math.max(low, y - dt * (160 + 420 * Math.min(1, s)));
          showRope(a.len, a.rx);
          if (y <= low) {
            if (low > 45) { activity = null; retractRope(now); dropFrom(); paint(); return; }   // a short rope: he drops off its end
            to('hop', 'drop');
          }
        } else if (a.phase === 'hop') {
          y = Math.max(0, y - dt * 260); showRope(a.len, a.rx);
          if (y <= 0) { squash(380, now); retractRope(now); endActivity(now); }
        }
        place();
        return;
      }
      case 'ball': {   // kicks a ball along the taskbar, runs after it, and boots it off the screen on the third kick
        const W = area().width, max = Math.max(0, W - 120);
        if (a.phase === 'start') {
          a.kicks = 0; a.kickDir = a.dir; facingLeft = a.dir < 0;
          ballObj = { x: x + 60 + a.dir * 36, vx: 0, rot: 0, out: false };
          if (xmas()) {   // December: a snowball instead of the beach ball, rolled along a layer of snow; it grows as it goes
            snow.drift(-60, W + 60, 6, 80);
            ballSnow = snow.ball({ x: ballObj.x, y: 8, r: 8 });
          }
          to('ready', 'idle');
        } else if (a.phase === 'ready') { if (s > 0.7) to('kick', 'kick'); }
        else if (a.phase === 'kick') {
          if (!ballObj) { endActivity(now); return; }   // the ball has gone (rolled off the screen)
          facingLeft = a.kickDir < 0;
          if (!a.hit && s > 0.2) {
            a.hit = true; a.kicks++;
            ballObj.out = a.kicks >= 3;
            ballObj.vx = a.kickDir * (ballObj.out ? 900 : 380 + Math.random() * 220);
          }
          if (s > 0.6) { a.hit = false; if (ballObj.out) to('bye', 'wave'); else to('chase', 'run'); }
        } else if (a.phase === 'chase') {
          if (!ballObj) { endActivity(now); return; }
          // the next kick goes the way with more room; the last one off the nearer edge of the screen
          const last = a.kicks >= 2, left = ballObj.x < W / 2;
          a.kickDir = last ? (left ? -1 : 1) : (left ? 1 : -1);
          const spot = Math.min(max, Math.max(0, ballObj.x - 60 - a.kickDir * 36)), gap = spot - x, step = 190 * dt;
          if (Math.abs(gap) > step) { x += Math.sign(gap) * step; facingLeft = gap < 0; a.state = 'run'; }
          else { x = spot; facingLeft = a.kickDir < 0; a.state = 'idle'; if (Math.abs(ballObj.vx) < 25) to('kick', 'kick'); }
          if (s > 15) { ballObj = null; endActivity(now); return; }
        } else if (a.phase === 'bye') { if (s > 1.4) endActivity(now); }
        place();
        return;
      }
    }
  }

  // ---------------------------------------------------------------- Christmas activities (December, stay mode)
  /** Moves v toward goal by at most step; returns the new value. */
  const approach = (v, goal, step) => (Math.abs(goal - v) <= step ? goal : v + Math.sign(goal - v) * step);

  function stepSnowPlay(a, now, dt, s, to) {
    const W = area().width, max = Math.max(0, W - 120), cx = x + 60;
    switch (a.kind) {
      case 'snowman': {   // in the bottom-left corner: snow settles, he rolls a ball through it so it grows into the base,
        // rolls a second one for the middle and lifts it on, packs the head by hand, then a carrot nose and a hat
        const SX = 62;   // the snowman's middle
        const roll = (goal, cap) => {   // pushes a.b toward goal; it picks up the snow it rolls over and grows
          const b = a.b, before = b.x, speed = Math.max(34, 62 - b.r);
          b.x = approach(b.x, goal, speed * dt);
          const lead = (p) => p + a.dir * b.r * 0.35;
          if (b.r < cap) b.r = Math.min(cap, Math.sqrt(b.r * b.r + 0.3 * snow.take(lead(before), lead(b.x))));
          else snow.press(lead(before), lead(b.x));
          b.rot += (b.x - before) / b.r;
          b.y = b.r - 1 + snow.depthAt(b.x) * 0.4;
          x = Math.min(max, b.x - a.dir * (b.r + 24) - 60); facingLeft = a.dir < 0;
          return b.x === goal;
        };
        const lift = (p, from, toX, toY) => {   // the ball in his hands, up and over onto the snowman
          const e = ease(Math.min(1, p));
          a.b.x = from.x + (toX - from.x) * e; a.b.y = from.y + (toY - from.y) * e + Math.sin(e * Math.PI) * 22;
        };
        if (a.phase === 'start') {
          a.dir = -1; a.R = Math.min(W - 30, SX + 470);
          snow.drift(-40, a.R, 9, 80);
          a.walk = Math.min(max, SX + 260 + 30);   // where he starts the base: its ball will be 260 px from the corner
          to('walk', 'walk');
        } else if (a.phase === 'walk') {
          const before = x; x = approach(x, a.walk, 110 * dt);
          if (x !== before) facingLeft = x < before;
          else a.state = 'idle';
          if (x === a.walk && s > 1.2) {   // (the snow has settled by now)
            facingLeft = true; a.part = 0;
            a.b = snow.ball({ x: x + 60 - 30, y: 2, r: 2.5 });
            to('scoop', 'scoop');
          }
        } else if (a.phase === 'scoop') {   // packs a small ball to start it (or, by hand, the head)
          a.b.r = 2.5 + Math.min(1, s / 1.2) * (a.part === 2 ? 8.5 : 4.5); a.b.y = a.b.r;
          if (s > 1.3) {
            if (a.part === 2) { a.from = { x: a.b.x, y: a.b.y }; to('lift', 'lift'); }
            else to('roll', 'push');
          }
        } else if (a.phase === 'roll') {
          if (a.part === 0 && roll(SX, 26)) {   // the base, in the corner
            a.man = snow.snowman(SX); a.man.b[0] = a.b; a.man.base = a.b.r; snow.drop(a.b); a.b = null;
            to('pat', 'pat');
          } else if (a.part === 1 && roll(SX + a.man.base + a.b.r + 2, a.man.base * 0.74)) {
            a.from = { x: a.b.x, y: a.b.y }; to('lift', 'lift');
          }
        } else if (a.phase === 'pat') {   // pats the snow firm
          if (s > 1.2) {
            if (a.part === 0) {   // off to the untouched snow at the far end for the middle ball
              a.part = 1; a.walk = Math.min(max, a.R - 70); to('fetch', 'walk');
            } else {
              a.part = 2; a.b = snow.ball({ x: x + 60 - 28, y: 2, r: 2.5 }); snow.take(x + 20, x + 50, 0.4); to('scoop', 'scoop');
            }
          }
        } else if (a.phase === 'fetch') {
          const before = x; x = approach(x, a.walk, 120 * dt);
          if (x !== before) facingLeft = x < before;
          if (x === a.walk) { facingLeft = true; a.b = snow.ball({ x: x + 60 - 30, y: 2, r: 2.5 }); to('scoop', 'scoop'); }
        } else if (a.phase === 'lift') {
          const st = snow.stack(a.man);
          const toY = a.part === 1 ? st.yb + st.rb * 0.82 + a.b.r * 0.78 : st.ym + st.rm * 0.8 + a.b.r * 0.78;
          lift(s / 0.9, a.from, SX, toY);
          if (s > 0.95) {
            if (a.part === 1) { a.man.b[1] = a.b; a.man.mid = a.b.r; } else { a.man.b[2] = a.b; a.man.head = a.b.r; }
            snow.drop(a.b); a.b = null;
            if (a.part === 1) to('pat', 'pat'); else to('carrot', 'carrot');
          }
        } else if (a.phase === 'carrot') {
          if (s > 0.7) { a.man.face = true; a.man.arms = true; }
          if (s > 1.25) to('tophat', 'tophat');
        } else if (a.phase === 'tophat') {
          if (s > 0.8) a.man.hat = true;
          if (s > 1.3) { a.back = Math.min(max, x + 50); to('back', 'walk'); }
        } else if (a.phase === 'back') {   // a few steps back, still looking at it
          x = approach(x, a.back, 70 * dt); facingLeft = true;
          if (x === a.back || s > 1.5) { to('admire', 'happy'); quip(pick(['Meet Mr. Snow!', 'Ta-da! A snowman.', 'Not bad, if I say so myself.']), 2200); }
        } else if (a.phase === 'admire' && s > 2.0) {
          snowman = { x: SX, built: now };
          endActivity(now);
        }
        return;
      }
      case 'snowball': {   // packs a snowball, throws it off the edge of the screen, and one comes flying back
        const fx0 = cx + a.dir * 4, fy0 = 108;   // his face
        if (a.b) {
          a.b.vy -= 260 * dt; a.b.x += a.b.vx * dt; a.b.y += a.b.vy * dt; a.b.rot += a.b.vx * dt / 40;
          if (!a.b.incoming && (a.b.x < -20 || a.b.x > W + 20)) { snow.drop(a.b); a.b = null; }
        }
        if (a.phase === 'start') {
          a.round = 0; facingLeft = a.dir < 0;
          if (!snowman) snow.drift(cx - 110, cx + 110, 6, 60);   // a little snow to make them from
          to('pat', 'pat');
        } else if (a.phase === 'pat') {
          facingLeft = a.dir < 0;
          if (s > 0.2 && !a.dug) { a.dug = true; snow.take(cx + a.dir * 10, cx + a.dir * 40, 0.5); }
          if (s > 1.1) { a.thrown = false; a.dug = false; to('throw', 'throw'); }
        } else if (a.phase === 'throw') {
          if (!a.thrown && s > 0.45) { a.thrown = true; a.b = snow.ball({ x: cx + a.dir * 28, y: 112, r: 5.5, front: true, vx: a.dir * 780, vy: 170 }); }
          if (s > 0.9) to('wait', 'idle');
        } else if (a.phase === 'wait') {
          if (!a.b && s > 1.0) {   // here it comes, from where his went
            const from = a.dir > 0 ? W + 10 : -10, T = Math.abs(fx0 - from) / 780;
            a.b = snow.ball({ x: from, y: 125, r: 6, front: true, vx: -a.dir * 780, vy: (fy0 - 125 + 0.5 * 260 * T * T) / T, incoming: true });
            to('incoming', 'idle');
          }
        } else if (a.phase === 'incoming') {
          if (a.b && (a.b.x - fx0) * a.dir <= 12) {   // splat: it bursts on his face and some of it sticks
            snow.drop(a.b); a.b = null;
            snow.splat(fx0, fy0);
            to('splat', 'splat'); quip(pick(['Hey!', 'Pfft!', 'Ack! Snow!', 'Right in the face…']), 1500);
          } else if (s > 4) to('laugh', 'laugh');
        } else if (a.phase === 'splat') { if (s > 0.9) { snow.shed(); to('shake', 'shake'); } }
        else if (a.phase === 'shake') {
          if (s > 1.0) { a.round++; if (a.round < 2) to('pat', 'pat'); else to('laugh', 'laugh'); }
        } else if (a.phase === 'laugh' && s > 1.6) endActivity(now);
        return;
      }
      case 'sled': {   // snow along the way and a drift; he rides, jumps off the drift and tumbles off onto his bottom
        const lift = () => snow.depthAt(x + 60) * 0.85;   // the sled rides on top of the snow
        if (a.phase === 'start') {
          const room = a.dir > 0 ? max - x : x;
          if (room < 220) { endActivity(now); return; }
          a.travel = Math.min(room - 30, 560); a.x0 = x; a.bump = cx + a.dir * a.travel * 0.72;
          facingLeft = a.dir < 0;
          const L = Math.min(cx, cx + a.dir * a.travel), R = Math.max(cx, cx + a.dir * a.travel);
          snow.drift(L - 90, R + 90, 7, 70); snow.bump(a.bump, 20, 30);
          putEl(snowEl.sled, x + 5, 0, a.dir < 0);
          to('settle', 'idle');
        } else if (a.phase === 'settle') { putEl(snowEl.sled, x + 5, lift(), a.dir < 0); if (s > 1.0) to('hop', 'crouch'); }
        else if (a.phase === 'hop') { putEl(snowEl.sled, x + 5, lift(), a.dir < 0); if (s > 0.35) { y = 12 + lift(); a.v = 40; to('ride', 'sled'); } }
        else if (a.phase === 'ride') {
          const before = x;
          a.v = Math.min(360, a.v + 260 * dt); x += a.dir * a.v * dt; y = 12 + lift();
          snow.press(before + 25, x + 95, 0.3);   // its runners leave a track
          putEl(snowEl.sled, x + 5, lift(), a.dir < 0);
          if ((x + 60 - a.bump) * a.dir >= 0) {   // off the top of the drift
            a.vy = 300; a.sv = a.v; a.sx = x + 5;
            snow.burst(a.bump, 18, { n: 26, up: 200, spread: 120, dir: a.dir, cloud: 0.7, size: 0.8 });
            to('jump', 'fly'); quip('Wheee!', 1200);
          }
        } else {
          if (a.sv > 5) {
            a.sx += a.dir * a.sv * dt; a.sv *= Math.exp(-1.4 * dt);
            putEl(snowEl.sled, a.sx, snow.depthAt(a.sx + 55) * 0.85, a.dir < 0);
          }
          if (a.phase === 'jump') {
            a.vy -= 1100 * dt; y += a.vy * dt; x = Math.min(max, Math.max(0, x + a.dir * a.v * 0.8 * dt));
            if (y <= 0 && a.vy < 0) {
              y = 0; squash(500, now);
              snow.burst(x + 60, 0, { n: 34, up: 230, spread: 170, cloud: 1.1 });
              to('down', 'slip'); quip(pick(['Oof!', 'Again! Again!', 'Nailed it. Sort of.']), 1600);
            }
          } else if (a.phase === 'down') { if (s > 1.3) to('laugh', 'laugh'); }
          else if (a.phase === 'laugh' && s > 1.4) endActivity(now);
        }
        return;
      }
      case 'skate': {   // a strip of ice: he glides up and down it, spins, and slips onto his bottom
        if (a.phase === 'start') {
          const c = Math.min(W - 170, Math.max(170, cx + a.dir * 90));
          a.L = c - 150; a.R = c + 150; a.c = c; a.legs = 0; a.goal = a.dir > 0 ? a.R - 25 : a.L + 25;
          snowEl.ice.style.width = '300px'; putEl(snowEl.ice, a.L);
          to('glide', 'skate');
        } else if (a.phase === 'glide' || a.phase === 'glide2') {
          const goal = a.goal - 60, before = x;
          x = approach(x, goal, (a.phase === 'glide' ? 140 : 110) * dt); if (x !== before) facingLeft = x < before;
          if (a.phase === 'glide2') { if (s > 1.0) { to('slip', 'slip'); quip(pick(['Whoa—!', 'Ice is slippery. Who knew?', 'Ow!']), 1600); } }
          else if (x === goal) {
            a.legs++;
            if (a.legs >= 2) to('spin', 'spin');
            else a.goal = a.goal > a.c ? a.L + 25 : a.R - 25;
          }
        } else if (a.phase === 'spin') { if (s > 1.7) { a.goal = a.goal > a.c ? a.L + 25 : a.R - 25; to('glide2', 'skate'); } }
        else if (a.phase === 'slip') { if (s > 1.5) to('laugh', 'laugh'); }
        else if (a.phase === 'laugh' && s > 1.3) endActivity(now);
        return;
      }
    }
  }

  // ---------------------------------------------------------------- New Year activities (1 to 10 January)
  // His resolution to get fit, by the story of the day (seasons.js): what he does, for how long, and what he says.
  // Each step: [pose, seconds, words, extra]. mat: on his yoga mat; thud: something heavy lands as the step starts.
  const FITNESS = {
    resolve: () => [['resolve', 4.4], ['resolve', 1.6, pick(['This is my year!', '"Get fit." Easy.', 'New year, new Ben!'])], ['happy', 1.8]],
    lift: () => [['curl', 1.5], ['curl', 4.2, pick(['One… and two…', 'Light weight!', 'Feel the burn!'])], ['flex', 2.8, pick(['Too easy.', 'Who needs a gym?', 'Look at these!']), { thud: 520 }]],
    rope: () => [['skiprope', 3.0], ['skiprope', 1.7, pick(['Forty-eight… forty-nine…', 'I could do this all day!'])],
      ['tangled', 2.0, pick(['I meant to do that.', 'The rope started it.', 'Ow. Still counts.']), { thud: 560 }], ['laugh', 1.4]],
    yoga: () => [['tree', 2.0, null, { mat: true }], ['tree', 2.3, pick(['Inner peace…', 'I am a tree.', 'Breathe in…'])], ['topple', 0.6],
      ['slip', 1.7, pick(['Timber!', 'Found the floor.', 'The tree has fallen.']), { thud: 560 }], ['laugh', 1.4]],
    snack: () => [['snack', 2.2], ['snack', 3.4, pick(['It has protein. Probably.', 'Balance is important.', 'One for me, one for my muscles.'])],
      ['snack', 3.6, pick(['Okay, just the laddu.', 'Rest day starts now.']), { thud: 460 }], ['happy', 1.7]],
    nap: () => [['nap', 15 + Math.random() * 9, null, { mat: true, fx: true }]],
    crossoff: () => [['crossoff', 2.2], ['crossoff', 2.2, pick(['Get fit: done.', 'Crossed off. That counts.', 'Next year, then.'])], ['happy', 1.8]],
  };

  function stepNewYear(a, now, dt, s, to) {
    const W = area().width, max = Math.max(0, W - 120), cx = x + 60;
    switch (a.kind) {
      case 'greet':     // the first time he sees you in the new year: a party popper, confetti, and a little dance
        if (a.phase === 'start') to('pull', 'popper');
        else if (a.phase === 'pull' && s > 0.9) {
          festive.confetti(cx + 32, y + 118);
          greeted(true);
          quip(`Happy New Year! Welcome to ${seasons.newYear()}.`, 6500);
          to('cheer', 'popper'); squash(260, now);
        } else if (a.phase === 'cheer' && s > 2.2) to('dance', 'dance');
        else if (a.phase === 'dance' && s > 3.6) endActivity(now);
        return;
      case 'fitness': {
        const next = () => {
          const step = a.steps[a.at];
          if (!step) { endActivity(now); return; }
          const [state, , words, extra = {}] = step;
          if (extra.mat) { putEl(partyEl.mat, cx - 85); a.mat = true; }
          if (extra.thud) squash(extra.thud, now);
          if (extra.fx) { a.fx = true; for (const span of fx.children) span.textContent = 'z'; }
          a.phase = `${a.plan}-${a.at}`; a.t0 = now; a.state = state; paint();
          if (words) quip(words, 2600);
        };
        if (a.phase === 'start') { a.plan = a.plan || seasons.resolution(); a.steps = FITNESS[a.plan](); a.at = 0; next(); }
        else if (s > a.steps[a.at][1]) { a.at++; next(); }
        return;
      }
    }
  }

  // ---------------------------------------------------------------- Kites and Pongal (11 to 31 January)
  /** Where one of his hands is on the stage (the kite he comes in on hangs from it). */
  function handAt(side) {
    const p = window.ben3d && window.ben3d.handPoint ? window.ben3d.handPoint(side) : { x: 60, y: 110 };
    return { x: x + p.x, y: y + p.y };
  }
  const PETALS = ['#ff8a14', '#ffc927', '#ffb01c', '#e8452c'];

  function stepJanuary(a, now, dt, s, to) {
    const W = area().width, H = stage.clientHeight, max = Math.max(0, W - 120), cx = x + 60;
    const face = (dir) => { if (facingLeft !== dir < 0) { facingLeft = dir < 0; paint(); } };
    const once = (key, when, run) => { if (when && !a[key]) { a[key] = true; run(); } };
    switch (a.kind) {
      case 'pot': {    // Pongal in a clay pot over a fire: it boils over (as it should), he burns it, or it is perfect
        const pot = partyEl.pot, show = (name, v) => pot.style.setProperty(name, v.toFixed(3)), steam = (every, shade, n = 1) => { if (now > (a.puffAt || 0)) { a.puffAt = now + every; festive.smoke(a.px, 82, n, { shade, size: 0.55 }); } };
        if (now > (a.flameAt || 0)) { a.flameAt = now + 90; show('--flame', 0.86 + Math.random() * 0.28); pot.style.setProperty('--lean', `${(Math.random() * 8 - 4).toFixed(1)}deg`); }
        if (a.phase === 'start') {
          a.ending = a.ending || pick(['overflows', 'overflows', 'perfect', 'burns']);
          face(a.dir); a.px = Math.min(W - 48, Math.max(48, cx + a.dir * 63)); pot.classList.remove('lit', 'burnt'); show('--foam', 0); show('--drip', 0); putEl(pot, a.px - 42);
          to('fire', 'light');
        } else if (a.phase === 'fire') {
          once('lit', s > 0.9, () => pot.classList.add('lit'));
          if (s > 1.6) { to('stir', 'stir'); quip(pick(['Rice, milk, jaggery\u2026', 'Low flame. Patience.', 'Smells good already.']), 2600); }
        } else if (a.phase === 'stir') {
          steam(420, 200);
          if (s > 4.4) { if (a.ending === 'burns') { face(-a.dir); to('away', 'yawn'); } else if (a.ending === 'perfect') { pot.classList.remove('lit'); to('eat', 'eat'); } else to('rise', 'stir'); }
        } else if (a.phase === 'rise') {   // up comes the foam, and over
          show('--foam', ease(s / 1.5)); steam(260, 200);
          if (s > 1.5) { to('over', 'cheer'); quip('Pongalo Pongal!', 3600); festive.confetti(a.px, 90, { n: 80, up: 430, spread: 380, colors: PETALS, streamers: false }); }
        } else if (a.phase === 'over') { show('--drip', ease(s / 1.1)); if (a.flameAt === now + 90) show('--foam', 0.96 + Math.random() * 0.08); steam(300, 200); if (s > 3.4) { pot.classList.remove('lit'); to('end', 'happy'); } }
        else if (a.phase === 'eat') {
          steam(700, 200); once('q1', s > 1.2, () => quip(pick(['Sweet pongal. Perfect.', 'Mmm. Just like home.', 'I saved you some.']), 2600));
          if (s > 5.2) to('end', 'happy');
        } else if (a.phase === 'away') {   // he is not watching it
          if (s > 0.6) steam(300, 70); if (s > 1.4) pot.classList.add('burnt');
          show('--foam', 0.7 * ease((s - 1.2) / 1)); if (s > 2.2) { to('sniff', 'look'); quip('Do you smell something?', 1900); }
        } else if (a.phase === 'sniff') { steam(200, 45); if (s > 1.5) { face(a.dir); squash(300, now); to('oh', 'startle'); } }
        else if (a.phase === 'oh') { steam(160, 30); if (s > 0.9) to('see', 'peer'); }
        else if (a.phase === 'see') { steam(200, 30); if (s > 1.1) { festive.smoke(a.px - a.dir * 26, 78, 14, { shade: 25, size: 0.8 }); pot.classList.remove('lit'); to('sooty', 'sooty'); } }
        else if (a.phase === 'sooty') { once('q2', s > 1, () => quip(pick(['Crispy.', 'It is meant to look like that.', 'We can order in.']), 2400)); if (s > 3.2) to('end', 'shake'); }
        else if (a.phase === 'end' && s > 1.5) endActivity(now);
        return;
      }
      case 'cow': {    // he has sugarcane, and a cow has noticed: she takes it, he gives it to her, or they both hold on
        const cow = partyEl.cow, side = a.side, put = (walking) => { if (stepOx(cow, now, { walking, munching: a.phase === 'pat' }) || isHidden(cow)) putEl(cow, a.cowX - 80, 0, a.cowDir < 0); };
        const by = cx + side * 114;   // where she stands when her nose reaches him
        const leaves = () => { if (a.cowX > W + 130 || a.cowX < -130) { dropEl(cow, true); return true; } a.cowX += side * 125 * dt; a.cowDir = side; put(true); return false; };
        if (a.phase === 'start') {
          a.ending = a.ending || pick(['steals', 'fed', 'tugs']); a.side = -a.dir;   // she comes in from the nearer edge
          a.stand = Math.min(Math.max(x, a.side < 0 ? 190 : 0), a.side > 0 ? max - 190 : max); a.stand = Math.min(max, Math.max(0, a.stand));
          cow.classList.remove('fed'); to('make room', x === a.stand ? 'idle' : 'walk');
        } else if (a.phase === 'make room') {
          face(a.stand < x ? -1 : 1); x = approach(x, a.stand, 90 * dt);
          if (x === a.stand) { face(a.dir); a.cowX = side > 0 ? W + 100 : -100; a.cowDir = -side; a.from = a.cowX; to('chew', 'canestick'); }
        } else if (a.phase === 'chew') {   // he looks the other way
          once('q1', s > 0.6, () => quip(pick(['Fresh sugarcane!', 'Best snack in the village.']), 2000));
          const p = ease((s - 1.4) / 2.6); if (s > 1.4) { a.cowX = a.from + (by - a.from) * p; put(p < 1); }
          if (p >= 1) { if (a.ending === 'steals') to('sly', 'canestick'); else { face(side); to('meet', 'caneface'); } }
        } else if (a.phase === 'sly') { put(false); if (s > 0.7) { cow.classList.add('fed'); squash(280, now); face(side); to('hey', 'startle'); quip(pick(['Hey! My sugarcane!', 'Excuse me?!']), 2300); } }
        else if (a.phase === 'hey') { if (s > 0.8) to('chase', 'run'); }
        else if (a.phase === 'chase') {
          leaves(); x = Math.min(max, Math.max(0, x + side * 95 * dt)); if (x === 0 || x === max) a.state = 'idle';
          if (s > 1.5) { to('gone', 'sad'); a.state = 'sad'; }
        } else if (a.phase === 'gone') { const off = isHidden(cow) || leaves(); if (s > 2.4 && a.state === 'sad') { a.state = 'laugh'; quip(pick(['Fair enough.', 'She needed it more.', 'Good taste, though.']), 2000); } if (off && s > 4) endActivity(now); }
        else if (a.phase === 'meet') {   // face to face
          put(false); once('q2', s > 0.3, () => quip(a.ending === 'fed' ? pick(['For you. Thank you for all the milk.', 'Happy Pongal, big girl.']) : pick(['No. Mine.', 'Oh no you don\u2019t.']), 2400));
          if (s > 1.3) { cow.classList.add('fed'); if (a.ending === 'fed') to('pat', 'stroke'); else to('tug', 'tug'); }
        } else if (a.phase === 'pat') { put(false); if (s > 3) to('bye', 'wave'); }
        else if (a.phase === 'bye') { const off = isHidden(cow) || leaves(); if (s > 1.8) a.state = 'happy'; if (off && s > 3) endActivity(now); }
        else if (a.phase === 'tug') {
          const pull = Math.sin(s * 6.5) * 7; x = a.stand + pull; a.cowX = a.stand + 60 + side * 114 + pull; put(true);
          once('q3', s > 0.5, () => quip('Let\u2026 go\u2026!', 1700));
          if (s > 3) { squash(620, now); to('fell', 'slip'); quip(pick(['Fine. Half each.', 'She has been working out.', 'Take it. Take it.']), 2400); }
        } else if (a.phase === 'fell') { const off = isHidden(cow) || leaves(); if (s > 1.9) a.state = 'laugh'; if (off && s > 3.2) endActivity(now); }
        return;
      }
      case 'kiteflying':   // 10 to 20 January: a kite high above the taskbar, then he reels it in
        if (a.phase === 'start') {
          face(a.dir); sky.open(cx + a.dir * 170, 760);
          a.k = sky.kite({ design: Math.floor(Math.random() * sky.DESIGNS), size: 1.2 });
          to('fly', 'kitefly'); sky.hold(a.k, handAt('right'), 0, a.dir);
        } else if (a.phase === 'fly') {
          sky.hold(a.k, handAt('right'), s, a.dir);
          once('q1', s > 3, () => quip(pick(['Look at it go!', 'Higher, higher!', 'Perfect wind today.']), 2400));
          if (s > 9) { a.k.fading = true; to('end', 'happy'); quip(pick(['Got it back.', 'Not a single tangle.', 'Same time tomorrow?']), 2000); }
        } else if (s > 1.6) endActivity(now);
        return;
      case 'planes':   // 25 and 26 January: three paper planes in three colours fly a loop over the taskbar
        a.state = a.phase === 'start' || a.phase === 'throw' ? 'plane' : a.state;
        if (a.phase === 'start') { face(a.dir); to('throw', 'plane'); }
        else if (a.phase === 'throw') { if (s > 1.95) { sky.open(W / 2, W); sky.flypast(cx + a.dir * 30, 84, a.dir); to('watch', 'plane'); a.state = 'look'; } }
        else if (a.phase === 'watch') { if (s > 0.8) { to('salute', 'salute'); quip(new Date().getDate() === 25 ? 'Practising for tomorrow.' : 'Happy Republic Day!', 3600); } }
        else if (a.phase === 'salute') { if (s > 2.6 && !sky.busy()) to('end', 'happy'); }
        else if (a.phase === 'end' && s > 1.5) endActivity(now);
        return;
    }
  }

  // ---- the special scene of the day (seasons.js): the first thing he does once he sees you, once a day
  const today = () => { const at = new Date(); return `${at.getFullYear()}-${at.getMonth() + 1}-${at.getDate()}`; };
  function special(now) {
    const theme = season(), hour = new Date().getHours(), last = store.get('surprise');
    if ((theme !== 'newyear' && theme !== 'kites') || !fancy() || !animOn('surprise') || last === today() || hour < 7 || hour >= 22 || now - userSeenAt > 180000) return false;
    if (theme === 'newyear' && animOn('confetti') && !greeted()) return false;   // "Happy New Year!" first
    // (somebody who has only just installed him sees the pot boil over straight away, while it is Pongal)
    const scene = theme === 'newyear' ? { kind: 'fitness' } : last || !seasons.pongal() ? seasons.scene() : { kind: 'pot', ending: 'overflows' };
    if (!animOn(scene.kind)) return false;
    startActivity(scene.kind, now);
    if (!activity) return false;
    Object.assign(activity, scene, { special: true });
    lastActivity = scene.kind;
    return true;
  }

  // ---- the first hello of the year: when he can see that somebody is at the PC, not at an empty desk at midnight
  let userSeenAt = -1e9, greetCheck = 0;
  addEventListener('mousemove', () => { userSeenAt = performance.now(); });
  /** Whether he has wished a happy new year for this one; greeted(true) remembers that he has. */
  function greeted(done = false) {
    if (done) store.set('greeted', String(seasons.newYear()));
    return store.get('greeted') === String(seasons.newYear());
  }
  function maybeGreet(now) {
    if (now < greetCheck) return;
    greetCheck = now + 700;
    if (season() !== 'newyear' || !animOn('confetti') || greeted() || now - userSeenAt > 2500) return;
    if (!connected || quiet() || tucked || mode !== 'ambient' || !bubble.hidden || !typeForm.hidden || playing || act
      || held || flying || stunned || lifting || entrance || exiting || stroll) return;
    if (!present) {   // out of sight: he comes up for this, but not in the middle of the night (New Year's night is fine)
      const at = new Date(), day = at.getHours() >= 7 && at.getHours() < 22;
      if (!day && !(at.getMonth() === 0 && at.getDate() === 1)) return;
      if (!fancy()) { arrive(); greeted(true); say(`Happy New Year! Welcome to ${seasons.newYear()}.`, 7000); leaveSoon(7500); return; }
      arrive(newYearOn('balloons') && !silent ? 'balloons' : 'rise'); leaveSoon(15000);
      return;                                       // the popper comes at the next look, once he has landed
    }
    if (!fancy()) { greeted(true); say(`Happy New Year! Welcome to ${seasons.newYear()}.`, 7000); return; }
    if (intro) return;
    if (activity) stopActivity(now);
    if (y > 0) return;
    targetX = null; greetCheck = now + 20000;       // (cut short, he tries again a little later)
    startActivity('greet', now);
  }

  /** Clears away what a seasonal activity left out. finished: it ran to the end (so the snowman stays). */
  function tidySeason(a, finished) {
    if (a.special && finished) store.set('surprise', today());   // (cut short, it comes again)
    if (SEASON_ACTS[a.kind] === 'newyear') dropEl(partyEl.mat);
    if (SEASON_ACTS[a.kind] === 'kites') { dropEl(partyEl.pot); dropEl(partyEl.cow); sky.fade(); }
    if (a.kind === 'kiteflying') sky.fade();
    if (SEASON_ACTS[a.kind] !== 'christmas') return;
    dropEl(snowEl.ice); dropEl(snowEl.sled);
    if (a.b) snow.drop(a.b);
    snow.shed();
    if (a.kind === 'snowman' && !finished) snow.man = null;
    if (!snowman) snow.melt(a.kind === 'snowman' && !finished ? 2 : 6);   // the snow he played in melts (or stays with the snowman)
  }

  /** The snowman stands for a couple of minutes, then slowly melts away, and the snow round it. */
  function stepSnowman(now) {
    if (!snowman) return;
    const age = (now - snowman.built) / 1000;
    if (age < 150 || !snow.man) return;
    const p = Math.min(1, (age - 150) / 25);
    if (!snowman.melting) { snowman.melting = true; snow.melt(25); }
    snow.man.melt = p * 0.9; snow.man.alpha = 1 - Math.max(0, p - 0.75) / 0.25;
    if (p >= 1) { snowman = null; snow.man = null; }
  }

  /** The rope he was grabbed off is still there for a few seconds: let go of him next to it and he catches it. */
  function tryCatch(now) {
    const r = spareRope, H = stage.clientHeight;
    if (r.noCatch || now > r.until || !fancy() || !animOn('catch')) return false;
    if (Math.abs(x + 57 - r.x) > 30 || y < 25 || y + HANDS_UP > H - 10 || H - (y + HANDS_UP) > r.len) return false;
    flying = false; gentle = false; vx = vy = 0; hardest = 0; tilt = tiltV = 0;
    x = r.x - 57; spareRope = null;
    activity = { kind: 'ropeplay', phase: 'caught', t0: now, state: 'hang', rx: r.x, len: r.len, caught: true, dir: 1 };
    setAnim('idle', true); paint();
    quip(pick(['Got it!', 'Phew!', 'Nice catch, me.']), 1400);
    return true;
  }

  function stepBall(dt) {
    const b = ballObj;
    if (!b && ballSnow) {   // gone: the snowball, and the snow melts (unless a snowman stands in it)
      snow.drop(ballSnow); ballSnow = null;
      if (!snowman) snow.melt(6);
    }
    if (!b) { ballEl.hidden = true; return; }
    const W = area().width, before = b.x;
    b.x += b.vx * dt;
    if (!b.out) {
      b.vx *= Math.exp(-1.1 * dt); if (Math.abs(b.vx) < 5) b.vx = 0;
      if ((b.x < 110 && b.vx < 0) || (b.x > W - 110 && b.vx > 0)) b.vx = -b.vx * 0.6;   // keeps clear of the edges
    } else if (b.x < -40 || b.x > W + 40) { ballObj = null; ballEl.hidden = true; return; }
    b.rot += (b.vx * dt / 11) * 57.3;
    if (ballSnow) {
      const sb = ballSnow, lead = (p) => p + Math.sign(b.vx) * sb.r * 0.35;
      if (sb.r < 17 && b.vx) sb.r = Math.min(17, Math.sqrt(sb.r * sb.r + 0.12 * snow.take(lead(before), lead(b.x), 0.5)));
      sb.rot += (b.x - before) / sb.r; sb.x = b.x; sb.y = sb.r - 1 + snow.depthAt(b.x) * 0.4;
      ballEl.hidden = true;
      return;
    }
    ballEl.hidden = false;
    ballEl.style.transform = `translateX(${(b.x - 11).toFixed(1)}px) rotate(${b.rot.toFixed(1)}deg)`;
  }

  function launchPlane(dir) {
    paperPlane = { x: x + 60 + dir * 30, y: y + 95, vx: dir * 300, vy: 190, dir, landed: 0 };
  }
  function stepPlane(now, dt) {
    const p = paperPlane;
    if (!p) { planeEl.toggleAttribute('hidden', true); return; }
    const W = area().width;
    if (!p.landed) {
      p.vy = Math.max(-60, p.vy - 320 * dt); p.vx *= Math.exp(-0.15 * dt);
      p.x += p.vx * dt; p.y += p.vy * dt + Math.sin(now / 160) * 0.4;
      if (p.y <= 3) { p.y = 3; p.landed = now; }
    } else { p.x += p.vx * dt; p.vx *= Math.exp(-6 * dt); }
    if (p.x < -40 || p.x > W + 40 || (p.landed && now - p.landed > 1600)) { paperPlane = null; planeEl.toggleAttribute('hidden', true); return; }
    const tilt = p.landed ? 0 : -Math.atan2(p.vy, Math.abs(p.vx)) * 57.3;
    planeEl.toggleAttribute('hidden', false);
    planeEl.style.opacity = p.landed ? String(Math.max(0, 1 - (now - p.landed) / 1600)) : '1';
    planeEl.style.transform = `translate(${(p.x - 21).toFixed(1)}px, ${(-p.y).toFixed(1)}px) scaleX(${p.dir}) rotate(${tilt.toFixed(1)}deg)`;
  }

  function stepStroll(dt) {
    const step = stroll.speed * dt, gap = stroll.to - x;
    facingLeft = gap < 0;
    if (Math.abs(gap) <= step) { x = stroll.to; const done = stroll.done; stroll = null; if (done) done(); }
    else x += Math.sign(gap) * step;
    place();
  }

  function frame(now) {
    // Next frame first: a mistake in one step must never freeze him for good.
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - lastFrame) / 1000);
    lastFrame = now;
    const moved = present && physics(dt, now);
    if (pose(now) || moved) place();
    if (present && (entrance || exiting || stroll)) {
      if (held || flying) abortMotion();             // picked up on the way in or out
      else {
        if (entrance) stepEntrance(now, dt);
        else if (exiting) stepExit(now, dt);
        if (stroll) stepStroll(dt);
      }
    }
    if (present && activity && !held && !flying) {
      if (activityOver()) stopActivity(now); else stepActivity(now, dt);
    }
    stepBall(dt); stepPlane(now, dt); stepSnowman(now); snow.draw(now, dt); festive.draw(now, dt); sky.draw(now, dt);
    maybeGreet(now);
    if (spareRope) drawSpare(now);
    if (act && bubble.hidden && !entrance && !oneShot) act = null;   // the reminder's message has gone
    if (settings.stay && present && mode === 'ambient' && bubble.hidden && !held && !flying && !stunned && !entrance && !exiting && !stroll && !activity) {   // wandering only in stay mode
      if (targetX !== null) {
        const step = speed * dt, gap = targetX - x;
        if (Math.abs(gap) <= step) { x = targetX; targetX = null; setAnim('idle'); nextDecision = now + 1500 + Math.random() * 5000; }
        else x += Math.sign(gap) * step;
        place();
      } else if (now > nextDecision) decide(now);
    }
    syncBen(now, updateMouth());
  }

  // ---------------------------------------------------------------- speech bubble
  let hideTimer = 0;
  function render() {
    bubbleText.replaceChildren();
    if (youText) { const you = document.createElement('div'); you.className = 'you'; you.textContent = youText; bubbleText.append(you); }
    if (replyText) bubbleText.append(document.createTextNode(replyText));
    laterButton.hidden = !(later && !youText && replyText === later.body);   // only while that reminder is the message
    bubble.hidden = !(youText || replyText) && typeForm.hidden;
  }
  /** How long a message stays up in silent mode: long enough to read it (about 200 words a minute). */
  const readMs = (text) => Math.min(60000, Math.max(LINGER_MS, 2500 + String(text || '').length * 70));
  function say(text, ms = 0) { youText = ''; replyText = text; render(); hideLater(ms); }
  function hideLater(ms) {
    clearTimeout(hideTimer);
    if (ms) hideTimer = setTimeout(() => { if (!typeForm.hidden) return; youText = replyText = ''; render(); }, ms);
  }

  // ---------------------------------------------------------------- audio out
  let actx = null, analyser = null, currentSrc = null, playing = false;
  const playQueue = [];
  const levels = new Uint8Array(256);

  function audio() {
    if (!actx) {
      actx = new AudioContext();
      analyser = actx.createAnalyser(); analyser.fftSize = 256; analyser.connect(actx.destination);
    }
    if (actx.state === 'suspended') actx.resume();
    return actx;
  }

  function enqueueAudio(buf) {
    if (settings.muted || silent) return;
    playQueue.push(buf);
    if (!playing) playNext();
  }

  async function playNext() {
    const buf = playQueue.shift();
    if (!buf) { playing = false; currentSrc = null; if (turnDone) finishTurn(); return; }
    playing = true;
    try {
      const decoded = await audio().decodeAudioData(buf);
      if (!playing) return;                       // interrupted while decoding
      const src = actx.createBufferSource();
      src.buffer = decoded; src.connect(analyser);
      src.onended = () => { if (currentSrc === src) playNext(); };
      currentSrc = src;
      if (mode !== 'listen' || followUp) { followUp = false; setMode('talk'); }
      src.start();
    } catch { playNext(); }
  }

  function stopSpeaking() {
    playQueue.length = 0; playing = false;
    const src = currentSrc; currentSrc = null;
    try { src && src.stop(); } catch {}
  }

  function updateMouth() {
    let level = 0;
    if (playing && analyser) {
      analyser.getByteTimeDomainData(levels);
      let sum = 0; for (const v of levels) sum += (v - 128) * (v - 128);
      level = Math.min(1, Math.sqrt(sum / levels.length) / 40);
    }
    pet.style.setProperty('--mouth', level.toFixed(2));
    return level;
  }

  /** The pet has finished answering (or announcing). After a spoken exchange it keeps listening for a follow-up. */
  function finishTurn() {
    if (mode === 'listen' && !followUp) return;
    if (!connected) { setMode('sleep'); return; }
    if (voiceTurn && micReady && typeForm.hidden && !quiet() && !silent) {
      resetVad(); listenStart = performance.now(); followUp = true;
      setMode('listen');                           // the reply stays in the bubble while it listens
    } else {
      // Silent mode: the bubble is the only way the reply reaches you, so it stays up long enough to read.
      const ms = silent ? readMs(replyText) : LINGER_MS;
      setMode('ambient'); hideLater(ms);
      if (silent && !settings.stay) leaveSoon(ms + 500);
    }
  }

  // ---------------------------------------------------------------- microphone and voice activity detection
  let micReady = false, micFailed = false;
  let floor = 0.005, hot = 0, speaking = false, silenceMs = 0, totalMs = 0, voicedMs = 0, listenStart = 0;
  let chunks = [], preroll = [];
  let wakeEngine = false;        // the server has a wake-word detector (openWakeWord)
  let lastUtterance = null;      // the most recent thing heard while waiting, kept for two seconds at most

  let mic = null;                // { stream, src, proc, sink } of the open microphone
  let lastBlockAt = 0;           // when audio last arrived; the watchdog reopens the microphone if this goes stale
  let micOpening = null, micReopens = 0, micPeak = 0;
  let deadSince = 0;             // when the microphone started delivering pure digital silence (a dead capture)

  function closeMic() {
    micReady = false;
    const m = mic; mic = null;
    if (!m) return;
    try { m.proc.onaudioprocess = null; m.src.disconnect(); m.proc.disconnect(); m.sink.disconnect(); } catch {}
    try { m.stream.getTracks().forEach((t) => { t.onended = null; t.stop(); }); } catch {}
  }

  /** Open (or reopen) the microphone. Windows can end the capture after sleep, a device change or another app's call. */
  function openMic() {
    if (micOpening) return micOpening;
    micOpening = (async () => {
      closeMic();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
        const c = audio(), src = c.createMediaStreamSource(stream), proc = c.createScriptProcessor(2048, 1, 1), sink = c.createGain();
        sink.gain.value = 0;
        src.connect(proc); proc.connect(sink); sink.connect(c.destination);
        proc.onaudioprocess = (e) => onBlock(e.inputBuffer.getChannelData(0), c.sampleRate);
        stream.getAudioTracks().forEach((t) => { t.onended = () => { micReady = false; }; });
        mic = { stream, src, proc, sink };
        lastBlockAt = performance.now(); resetVad();
        micReady = true; micFailed = false;
        return true;
      } catch {
        if (!micFailed && present) say("I can't reach the microphone. Double-click me to type instead.", 7000);
        micFailed = true;
        return false;
      } finally { micOpening = null; }
    })();
    return micOpening;
  }

  const micAlive = () => micReady && performance.now() - lastBlockAt < 4000;

  async function ensureMic() {
    if (micAlive()) { audio(); return true; }
    return openMic();
  }

  // Watchdog: while the wake word is on, make sure audio is really arriving, and report status to the server.
  setInterval(() => {
    if (actx && actx.state === 'suspended') actx.resume();
    if (settings.handsfree && connected && !micAlive() && !micOpening) { micReopens++; openMic(); }
    // After sleep Windows sometimes keeps the capture running but sends only zeros. A real microphone is never
    // exactly silent, so thirty seconds of zeros means it has to be reopened.
    if (settings.handsfree && connected && deadSince && performance.now() - deadSince > 30000 && !micOpening) {
      deadSince = 0; micReopens++; openMic();
    }
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify({ type: 'status', mic: micAlive(), mic_reopens: micReopens, mic_level: +micPeak.toFixed(4),
        wake_word: settings.handsfree, paused, in_call: inCall, in_meeting: inMeeting, dictating, capturing, idle_s: idleS,
        muted: settings.muted, silent, mode, present, shell: !!shell }));
    }
    micPeak = 0;
    if (capturing && performance.now() - captureStarted > CAPTURE_MAX_MS) endCapture();   // fifteen minutes at most
  }, 5000);
  if (!lite && navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
    navigator.mediaDevices.addEventListener('devicechange', () => { if (settings.handsfree && connected) setTimeout(() => { micReopens++; openMic(); }, 1500); });
  }

  function resetVad() { hot = 0; speaking = false; silenceMs = 0; totalMs = 0; voicedMs = 0; chunks = []; preroll = []; }

  // The loudness of the last ~3 seconds of microphone blocks; its minimum is the background noise right now.
  const NOISE_WINDOW_BLOCKS = 70;
  const recentRms = [];
  const noiseNow = () => recentRms.length ? Math.min(...recentRms) : floor;

  // The voice service's speech detector (Silero) runs on the same live audio as the wake word and says when
  // speech starts and stops. While its answer is current, a request ends when it hears no speech, so clatter,
  // music or a TV across the room no longer keep it open. Without it, loudness alone decides.
  let heardSpeech = false, vadFresh = false, vadWorks = false, lastStreamAt = 0;

  function onBlock(samples, rate) {
    lastBlockAt = performance.now();
    let blockPeak = 0;
    for (let i = 0; i < samples.length; i += 16) { const v = Math.abs(samples[i]); if (v > blockPeak) blockPeak = v; }
    if (blockPeak > micPeak) micPeak = blockPeak;
    if (blockPeak === 0) { if (!deadSince) deadSince = performance.now(); } else deadSince = 0;
    const waitingForWake = settings.handsfree && !quiet() && (mode === 'ambient' || mode === 'sleep') && connected;
    // While it talks or thinks, the wake-word detector keeps listening, so "Hey Jarvis" interrupts it.
    // (Echo cancellation keeps its own voice out of the microphone; its replies never contain the wake phrase.)
    if ((mode === 'talk' || mode === 'think') && settings.handsfree && wakeEngine && connected && !quiet() && !dictating) streamWake(samples, rate);
    // Quiet for a meeting or call: still notice "Hey Jarvis", only to explain silently why it is not answering.
    if (settings.handsfree && wakeEngine && connected && !paused && (inCall || inMeeting) && (mode === 'ambient' || mode === 'sleep')) streamWake(samples, rate);
    // Just after a request was sent, and before any answer, speaking again means you had not finished: keep listening.
    const resumable = mode === 'think' && lastSent && !playing && performance.now() - lastSent.at < RESUME_MS;
    if (mode !== 'listen' && !waitingForWake && !resumable) { if (speaking || preroll.length) resetVad(); return; }
    if (waitingForWake && wakeEngine && mode !== 'listen') streamWake(samples, rate);
    if (mode === 'listen' && wakeEngine && connected) streamWake(samples, rate);   // for the speech detector
    let sum = 0; for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
    const rms = Math.sqrt(sum / samples.length), blockMs = samples.length / rate * 1000;
    recentRms.push(rms); if (recentRms.length > NOISE_WINDOW_BLOCKS) recentRms.shift();
    const threshold = Math.max(0.012, floor * 3.5);
    const copy = new Float32Array(samples);

    if (!speaking) {
      if (rms < threshold) floor = floor * 0.95 + rms * 0.05;
      preroll.push(copy); if (preroll.length > 8) preroll.shift();
      hot = rms > threshold ? hot + 1 : 0;
      if (hot >= 3) {
        speaking = true; chunks = preroll.slice(); preroll = []; silenceMs = 0; totalMs = voicedMs = chunks.length * blockMs;
        if (resumable) resumeRequest();
      } else if (mode === 'listen' && performance.now() - listenStart > (capturing ? CAPTURE_SILENCE_MS : dictating ? 12000 : followUp ? FOLLOW_UP_MS : 10000)) {
        resetVad();
        if (capturing) { listenStart = performance.now(); endCapture(); }   // two minutes of silence: work with what was said
        else if (dictating) stopDictation('Done dictating.');
        else if (followUp) { followUp = false; setMode('ambient'); hideLater(LINGER_MS); }   // nothing more to say: leave quietly
        else { say("I didn't catch anything.", 3000); chime(true); reportHeard('(listened after the wake word, heard nothing)'); setMode('ambient'); }
      }
      return;
    }
    chunks.push(copy); totalMs += blockMs;
    // Steady background sound (a fan, traffic, a TV) is not speech: compare with the quietest moment of the last
    // few seconds as well, since speech always dips between words and noise does not. Without this, noise louder
    // than the starting threshold kept a request open until it turned into a listening session.
    const loud = rms > Math.max(threshold * 0.6, noiseNow() * 1.8);
    // Your voice: speech, by the detector, and loud enough to be someone at the PC (not a TV across the room).
    const voiceNow = vadWorks && vadFresh && mode === 'listen' ? loud && heardSpeech : loud;
    silenceMs = voiceNow ? 0 : silenceMs + blockMs;
    if (!silenceMs) voicedMs += blockMs;
    const request = mode === 'listen' && !capturing && !dictating;
    // A request that has gone on for a while gets a longer pause before it counts as finished (people pause to think).
    const endSilence = request && totalMs + (carry ? carry.ms : 0) > 4000 ? 1500 : 850;
    // A request with ~15 s of actual speech is dictation (meeting minutes, say): turn it into a listening session.
    // Pauses and background noise do not count, so a short answer said slowly stays an ordinary request.
    if (request && connected && voicedMs + (carry ? carry.voiced : 0) >= LONG_REQUEST_MS) { goLong(); return; }
    // While waiting for the wake word, cap the length: long background speech is not worth transcribing.
    if (silenceMs >= endSilence || totalMs >= (mode !== 'listen' ? 12000 : capturing ? 40000 : 30000)) finishUtterance(rate);
  }

  const RESUME_MS = 2500, LONG_REQUEST_MS = 15000;   // of voiced audio
  let lastSent = null;   // the request just sent: { parts, rate, ms, at }
  let carry = null;      // its audio, while you carry on speaking; it goes in front of what comes next

  function sendUtterance(parts, rate, wake, voiced = 0) {
    ws.send(JSON.stringify({ type: 'audio', wake }));
    ws.send(encodeWav(parts, rate));
    voiceTurn = true;
    lastSent = wake ? null : { parts, rate, ms: parts.reduce((n, p) => n + p.length, 0) / rate * 1000, voiced, at: performance.now() };
  }

  /** You started speaking again right after a request was sent: drop that request and keep listening. */
  function resumeRequest() {
    carry = lastSent; lastSent = null;
    stopSpeaking();
    if (connected) ws.send(JSON.stringify({ type: 'interrupt' }));
    discard = true; turnDone = true;
    listenStart = performance.now(); followUp = false;
    setMode('listen'); say('Listening…');
  }

  /** The request has run long: from here it is a listening session that ends when you say "stop". */
  function goLong() {
    if (carry) { chunks = carry.parts.concat(chunks); totalMs += carry.ms; voicedMs += carry.voiced; carry = null; }
    capturing = true; captureStarted = performance.now(); listenStart = performance.now();
    ws.send(JSON.stringify({ type: 'capture_start', auto: true }));   // the recording so far becomes its first piece
    chime();
    say('Still listening. Say "stop" when you\'re done.');
  }

  function finishUtterance(rate) {
    const spokenMs = totalMs - silenceMs;
    let parts = chunks, voiced = voicedMs;
    resetVad();
    // Learn the room's noise, so the same background sound does not start the next recording (capped, so a
    // stretch of loud speech without pauses cannot make it deaf to normal speech).
    floor = Math.max(floor, Math.min(noiseNow(), 0.015));
    if (carry && !capturing && !dictating) {     // what you said before the pause goes first
      parts = spokenMs < 350 ? carry.parts : carry.parts.concat(parts);
      voiced = spokenMs < 350 ? carry.voiced : carry.voiced + voiced;
      carry = null;
    } else if (spokenMs < 350 || !connected) { if (mode === 'listen') listenStart = performance.now(); return; }
    if (!connected) return;
    if (capturing && mode === 'listen') {          // listening session: send this piece and keep listening
      ws.send(JSON.stringify({ type: 'audio', capture: true }));
      ws.send(encodeWav(parts, rate));
      listenStart = performance.now();
      return;
    }
    if (dictating && mode === 'listen') {          // dictation: transcribe this piece and keep listening
      ws.send(JSON.stringify({ type: 'audio', dictate: true }));
      ws.send(encodeWav(parts, rate));
      listenStart = performance.now();
      return;
    }
    if (mode !== 'listen') {
      // Heard while waiting to be called. With the wake-word detector nothing is transcribed: the recording
      // is only kept for a moment in case the detector reports that it was the wake phrase.
      if (wakeEngine) lastUtterance = { parts, rate, voiced, at: performance.now() };
      else sendUtterance(parts, rate, true);      // no detector: the server looks for the wake phrase in the text
      return;
    }
    sendUtterance(parts, rate, false, voiced);
    wasFollowUp = followUp; followUp = false; setMode('think'); if (!wasFollowUp) say('…');
  }
  let wasFollowUp = false;

  /** Live microphone audio for the wake-word detector: 16 kHz 16-bit samples behind a 'WAKE' tag. */
  function streamWake(samples, rate) {
    if (!ws || ws.readyState !== 1) return;
    const now = performance.now();
    if (now - lastStreamAt > 1000) vadFresh = false;   // the detector starts afresh after a gap: wait for its answer
    lastStreamAt = now;
    const ratio = rate / 16000, n = Math.floor(samples.length / ratio);
    const view = new DataView(new ArrayBuffer(4 + n * 2));
    view.setUint32(0, 0x57414b45);                // "WAKE"
    for (let i = 0; i < n; i++) {
      const from = Math.floor(i * ratio), to = Math.min(samples.length, Math.floor((i + 1) * ratio));
      let acc = 0; for (let j = from; j < to; j++) acc += samples[j];
      view.setInt16(4 + i * 2, Math.max(-1, Math.min(1, acc / Math.max(1, to - from))) * 0x7fff, true);
    }
    ws.send(view.buffer);
  }

  /** The detector heard the wake phrase. A rising chime says "I'm listening" even when you are not looking. */
  function onWakeWord() {
    if (quiet()) {
      if (!paused && performance.now() - quietHintAt > 60000 && (mode === 'ambient' || mode === 'sleep')) {
        quietHintAt = performance.now();
        arrive();
        say(`I'm keeping quiet because you're ${inMeeting ? 'in a meeting' : 'on a call'}. Press ${talkKey} to talk to me.`, 7000);
        leaveSoon(8000);
      }
      return;
    }
    if (dictating || capturing) return;
    // The request was sent a moment ago: this is the detector catching up, not a new call. Never drop the request.
    if (mode === 'think' && lastSent && performance.now() - lastSent.at < 1500) return;
    chime();
    if (mode === 'talk' || mode === 'think') {      // called while answering: stop and listen
      interrupt(); followUp = false; voiceTurn = true; resetVad(); listenStart = performance.now();
      setMode('listen'); say('Yes?');
      return;
    }
    if (mode !== 'ambient' && mode !== 'sleep') return;
    voiceTurn = true; followUp = false; listenStart = performance.now();
    if (speaking) { setMode('listen'); say('Listening…'); return; }   // still talking: keep recording the same sentence
    const last = lastUtterance; lastUtterance = null;
    if (last && performance.now() - last.at < 2000) {                 // the sentence had just ended: use it
      setMode('listen'); sendUtterance(last.parts, last.rate, false, last.voiced);
      wasFollowUp = false; setMode('think'); say('…');
    } else { resetVad(); setMode('listen'); say('Yes?'); }
  }

  /** Diagnostics for the status page's "heard" list (kept in the server's memory only). */
  function reportHeard(text) { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ type: 'heard', text })); }

  /** 16 kHz mono 16-bit WAV from float blocks at the capture rate. */
  function encodeWav(parts, rate) {
    const total = parts.reduce((n, p) => n + p.length, 0), input = new Float32Array(total);
    let o = 0; for (const p of parts) { input.set(p, o); o += p.length; }
    const ratio = rate / 16000, n = Math.floor(total / ratio);
    const view = new DataView(new ArrayBuffer(44 + n * 2));
    const text = (at, s) => { for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i)); };
    text(0, 'RIFF'); view.setUint32(4, 36 + n * 2, true); text(8, 'WAVEfmt '); view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, 16000, true); view.setUint32(28, 32000, true);
    view.setUint16(32, 2, true); view.setUint16(34, 16, true); text(36, 'data'); view.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) {
      const from = Math.floor(i * ratio), to = Math.min(total, Math.floor((i + 1) * ratio));
      let acc = 0; for (let j = from; j < to; j++) acc += input[j];
      const v = Math.max(-1, Math.min(1, acc / Math.max(1, to - from)));
      view.setInt16(44 + i * 2, v * 0x7fff, true);
    }
    return view.buffer;
  }

  // ---------------------------------------------------------------- actions
  function interrupt() {
    lastSent = carry = null;
    stopSpeaking();
    if (connected && !turnDone) { ws.send(JSON.stringify({ type: 'interrupt' })); discard = true; }
    turnDone = true;
  }

  /** Dictation: what you say is typed into the app that has the keyboard focus. The hotkey again stops it. */
  async function toggleDictation() {
    if (dictating) { stopDictation('Stopped dictating.'); return; }
    arrive();
    if (!connected) { say("I'm not connected to my server yet.", 4000); leaveSoon(5000); return; }
    interrupt(); followUp = false;
    if (!(await ensureMic())) { leaveSoon(8000); return; }
    dictating = true; resetVad(); listenStart = performance.now();
    setMode('listen'); say('Dictating. Speak, and I will type it where your cursor is.');
  }
  /** Listening session: the pet listens until you say "stop", then summarises or rephrases what you said.
      The hotkey starts one; pressing it again ends it. Saying "summarise this" to the pet starts one too. */
  function toggleCapture() {
    if (!connected) { arrive(); say("I'm not connected to my server yet.", 4000); leaveSoon(5000); return; }
    if (capturing) endCapture();
    else ws.send(JSON.stringify({ type: 'capture_start' }));
  }
  function endCapture() {
    if (connected) ws.send(JSON.stringify({ type: 'capture_stop' }));
    say('Working on it…');
  }
  async function beginCapture() {
    if (dictating) stopDictation('');
    arrive(); stopSpeaking(); turnDone = true; followUp = false;   // the server has already stopped any running turn
    if (!(await ensureMic())) { leaveSoon(8000); return; }
    capturing = true; captureStarted = performance.now();
    resetVad(); listenStart = performance.now(); voiceTurn = true;
    setMode('listen'); say('Listening. Say "stop" when you\'re done.');
    chime();
  }
  /** A short two-note sound: rising when it starts listening, falling when it gives up. */
  let lastChime = 0;
  function chime(down = false) {
    if (settings.muted || silent) return;
    lastChime = performance.now();
    try {
      const c = audio(), t = c.currentTime;
      (down ? [660, 495] : [660, 880]).forEach((f, i) => {
        const o = c.createOscillator(), g = c.createGain();
        o.frequency.value = f; g.gain.setValueAtTime(0.0001, t + i * 0.12);
        g.gain.exponentialRampToValueAtTime(0.12, t + i * 0.12 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.12 + 0.18);
        o.connect(g); g.connect(c.destination); o.start(t + i * 0.12); o.stop(t + i * 0.12 + 0.2);
      });
    } catch {}
  }

  function stopDictation(message) {
    dictating = false; resetVad();
    if (message) say(message, 2500);
    setMode('ambient');
  }

  /** Call the pet: it comes up and listens. Calling it again while it listens sends it away. */
  async function talk() {
    if (lite) { wave(); return; }
    if (capturing) { endCapture(); return; }      // the talk hotkey during a session ends it
    if (dictating) stopDictation('');
    arrive(connected ? callWay() : 'rise');
    if (!connected) { say("I'm not connected to my server yet.", 4000); leaveSoon(5000); return; }
    if (mode === 'listen' && !followUp) { resetVad(); youText = replyText = ''; render(); setMode('ambient'); leaveSoon(800); return; }
    interrupt(); followUp = false;
    if (!(await ensureMic())) { leaveSoon(8000); return; }
    resetVad(); listenStart = performance.now(); voiceTurn = true;
    setMode('listen'); say('Listening…');
  }

  /** The friend app has nothing to talk to: called or clicked, he waves. */
  function wave() {
    const busy = !bubble.hidden;                   // a reminder is up: it keeps its own time
    arrive();
    setTimeout(() => play('wave', 1700), oneShot && oneShot.state === 'startle' ? 450 : 0);
    quip(pick(['Hi!', 'Hello!', 'Hey there!']), 1700);
    if (!busy) leaveSoon(LINGER_MS);
  }

  /** The friend app hides him or brings him back. The app remembers which, so he stays hidden when the page reloads. */
  function setHidden(on) {
    if (on) { if (present || exiting) dismiss(); tucked = true; return; }
    if (!tucked) return;
    tucked = false;
    arrive(); leaveSoon(LINGER_MS);
  }

  /** The dismiss hotkey: stop whatever it is doing (talking, thinking, listening, dictating, a listening session,
      a rephrase) and hide at once, even in "stay on screen" mode. Pressing it again while he is hidden brings him back. */
  function dismiss() {
    if (tucked || (!present && !exiting)) { arrive(); return; }
    tucked = true;
    clearTimeout(leaveTimer); clearTimeout(hideTimer);
    interrupt(); followUp = false;
    if (capturing) { capturing = false; if (connected) ws.send(JSON.stringify({ type: 'capture_cancel' })); }
    dictating = false;
    if (rephraseId) { shell && shell.rephraseResult(rephraseId, '', 'dismissed'); rephraseId = null; rephraseOwnsMode = false; }
    resetVad();
    typeForm.hidden = true; typeBox.value = '';
    youText = replyText = ''; render();
    setMode('ambient');
    clearTimeout(leaveTimer);
    act = null; oneShot = null;
    if (held || flying || stunned) { abortMotion(); return; }   // mid-air: he lands, then leaves on his own
    hide();
  }

  function openTypeBox() {
    arrive(); interrupt(); followUp = false;
    if (mode === 'listen') setMode('ambient');
    youText = replyText = ''; typeForm.hidden = false; render();
    shell && shell.setIgnoreMouse(false);
    typeBox.focus();
  }
  function closeTypeBox() { typeForm.hidden = true; typeBox.value = ''; render(); if (mode === 'ambient') leaveSoon(LINGER_MS); }

  function sendText(text) {
    if (!connected) return;
    audio(); arrive();
    voiceTurn = false; turnDone = false; youText = text; replyText = ''; render();
    if (DRANK.test(text)) drinkUp();
    ws.send(JSON.stringify({ type: 'text', text, speak: !settings.muted }));
  }

  function setHandsfree(on) {
    settings.handsfree = on; store.set('handsfree', on ? '1' : '0');
    if (on) ensureMic();
  }
  function setMuted(on) { settings.muted = on; store.set('muted', on ? '1' : '0'); if (on) stopSpeaking(); }
  /** Stop listening on its own. A wake-word capture or follow-up in progress is dropped. */
  function goQuiet() {
    if (speaking || preroll.length) resetVad();
    if (mode === 'listen' && followUp) { followUp = false; setMode('ambient'); }
  }
  function setPaused(on) {
    paused = on;
    if (on) goQuiet();
    arrive(); say(on ? "Paused. I won't listen or speak until you resume me." : "I'm listening again.", 3500);
    if (mode === 'ambient' || mode === 'sleep') leaveSoon(3500);
  }
  function setInCall(on) { inCall = on; if (on) goQuiet(); }
  function setSilent(on) {
    silent = on;
    if (on) { stopSpeaking(); if (mode === 'listen' && followUp) { followUp = false; setMode('ambient'); } }
    shell && shell.silent && shell.silent(on);   // the tray menu shows it
  }
  function toggleSilent() {
    if (connected && ws && ws.readyState === 1) ws.send(JSON.stringify({ type: 'silent_toggle' }));
    else { arrive(); say("I'm not connected to my server, so I can't switch silent mode.", 4000); leaveSoon(4500); }
  }

  /** Which animations are switched off, and the seasonal theme. One that is playing now and was just switched off stops. */
  function setAnimations(off, theme) {
    animOff = new Set(Array.isArray(off) ? off : []);
    if (typeof theme === 'string') seasonMode = theme;
    outfitAt = 0;
    const of = activity && SEASON_ACTS[activity.kind];
    if (activity && !activity.caught && (!animOn(activity.kind) || (of && of !== season()) || (activity.kind === 'kiteflying' && !seasons.kiteFlying(seasonMode)))) stopActivity(performance.now());
    if (snowman && (!xmas() || !animOn('snowman'))) { snowman = null; snow.man = null; snow.melt(2); }
    if (spareRope && !animOn('catch')) spareRope.noCatch = true;
  }

  /** "Stay on screen", as stored on the server (voice, the settings page, the tray menu or Claude changed it). */
  function setStay(on) {
    shell && shell.stay && shell.stay(on);   // so the tray menu's tick matches
    if (settings.stay === on) return;
    settings.stay = on; store.set('stay', on ? '1' : '0');
    if (on) { arrive(); if (mode === 'ambient') setMode('ambient'); }
    else if (mode === 'ambient' || mode === 'sleep') leaveSoon(800);
  }

  /** A reminder, nudge or briefing. How he comes up and what he holds depend on its kind; when he has to be
      discreet (silent mode, a call, a meeting) he only peeks in from the edge of the screen. */
  function onNotify(m) {
    let how = silent || quiet() ? 'peek' : ENTRANCE_FOR[m.kind] || (animOn('abseil') && Math.random() < 0.3 ? 'abseil' : 'rise');
    // December: the sleigh brings him for the briefing and meeting follow-ups, and now and then for other messages
    if (xmasOn('sleigh') && (how === 'umbrella' || (how === 'rise' && Math.random() < 0.2))) how = 'sleigh';
    // New Year: the same under balloons
    if (newYearOn('balloons') && (how === 'umbrella' || (how === 'rise' && Math.random() < 0.2))) how = 'balloons';
    // the kite weeks: hanging from a kite
    if (kitesOn('kiteride') && (how === 'umbrella' || (how === 'rise' && Math.random() < 0.2))) how = 'kiteride';
    arrive(how);
    startAct(m.kind);
    later = m.snooze && m.body ? { kind: m.kind, body: m.body } : null;
    youText = ''; replyText = m.body; render(); turnDone = true;
    if (m.toast !== false) shell && shell.notify(m.title, m.body);   // (demos skip the Windows notification)
    voiceTurn = settings.handsfree;      // so "snooze that ten minutes" works straight after
    if (m.has_audio && quiet()) skipAudio++;   // paused or on a call: show it, do not say it aloud
    if (!m.has_audio || settings.muted || quiet()) {
      const ms = m.show_ms || (silent ? Math.max(12000, readMs(m.body)) : 12000);
      if (mode === 'ambient' || mode === 'sleep') { setMode('ambient'); leaveSoon(ms); }
      hideLater(ms);
    }
    else if (mode === 'ambient' || mode === 'sleep') setMode('talk');
  }

  // ---------------------------------------------------------------- server connection
  /** The friend app has no server: the same messages go to and from the app, through something shaped like a WebSocket. */
  function localSocket() {
    const socket = { readyState: 1, send: (data) => shell.toApp(JSON.parse(data)) };
    shell.connect((m) => socket.onmessage({ data: JSON.stringify(m) }));
    return socket;
  }
  function connect() {
    ws = lite ? localSocket() : new WebSocket(`ws://${location.host}/ws`);
    ws.binaryType = 'arraybuffer';
    ws.onclose = () => { connected = false; stopSpeaking(); turnDone = true; followUp = false; setMode('sleep'); setTimeout(connect, 3000); };
    ws.onmessage = (e) => {
      if (typeof e.data !== 'string') { if (skipAudio > 0) skipAudio--; else if (!discard) { lastSent = null; enqueueAudio(e.data); } return; }
      const m = JSON.parse(e.data);
      if (discard && (m.type === 'reply_delta' || m.type === 'reply_done' || m.type === 'audio')) return;   // from an interrupted reply
      if (m.type === 'state' || m.type === 'notify' || m.type === 'transcript') discard = false;
      switch (m.type) {
        case 'host_call':   // the server asks the desktop shell to reach Outlook or OneNote
          if (shell && shell.hostCall) {
            shell.hostCall(m.op, m.args)
              .catch((err) => ({ ok: false, error: String(err && err.message || err) }))
              .then((res) => { if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'host_result', id: m.id, ok: !!res.ok, data: res.data, error: res.error })); });
          }
          break;
        case 'wake_word': onWakeWord(); break;
        case 'vad': heardSpeech = !!m.speech; vadFresh = true; vadWorks = true; break;
        case 'hello':
          if (lite) tucked = !!m.hidden;
          connected = true; wakeEngine = !!m.wake_engine; inMeeting = !!m.meeting_quiet; setMode('ambient');
          setSilent(!!m.silent);
          if (m.stay === null || m.stay === undefined) {   // the server has never stored it: hand over the old local value
            if (settings.stay) ws.send(JSON.stringify({ type: 'stay_set', on: true }));
          } else setStay(!!m.stay);
          setAnimations(m.animations_off, m.season);
          ws.send(JSON.stringify({ type: 'client', host: !!(shell && shell.hostCall) }));
          if (settings.handsfree) ensureMic();
          if (!m.voice) { arrive(); say('My voice service is offline, so I can only type for now.', 6000); leaveSoon(7000); }
          break;
        case 'state':
          if (m.state === 'thinking') { turnDone = false; replyText = ''; if (mode !== 'listen') setMode('think'); }
          break;
        case 'transcript':
          youText = m.text; replyText = ''; render();
          if (DRANK.test(m.text || '')) drinkUp();   // "done", after the water reminder
          break;
        case 'reply_delta':   // the answer has started: no more resuming
          lastSent = null; replyText += m.text; render(); clearTimeout(hideTimer);
          break;
        case 'reply_done':
          turnDone = true; replyText = m.text; render();
          if (!playing) finishTurn();
          break;
        case 'notify': onNotify(m); break;   // a reminder, nudge or briefing: come up and say it
        case 'cheer': if (present) play('happy', 1800); break;   // a task was just marked done
        case 'silent':   // silent mode switched: by the hotkey, a setting, or office hours starting or ending
          setSilent(!!m.on);
          if ((m.announce || m.changed) && (mode === 'ambient' || mode === 'sleep')) {
            const text = m.on ? "Silent mode on. I'll show my messages here instead of speaking."
              : "Silent mode off. I'll talk again.";
            arrive(); say(text, 4000);
            if (!settings.stay) leaveSoon(4500);
          }
          break;
        case 'stay':   // "stay on screen" / "turn off stay on screen", said or typed
          setStay(!!m.on);
          break;
        case 'animations':   // switched on the settings page
          setAnimations(m.off, m.season);
          break;
        case 'meeting_quiet':   // a calendar meeting started or ended
          inMeeting = !!m.on;
          if (inMeeting) goQuiet();
          break;
        case 'dismissed':   // "stop", "never mind", "thanks": go away without an answer
          stopSpeaking(); turnDone = true; followUp = false; youText = replyText = ''; render();
          setMode('ambient'); leaveSoon(600);
          break;
        case 'capture_start': if (!(m.auto && capturing)) beginCapture(); break;   // auto: already listening (goLong)
        case 'capture_progress':
          youText = `${m.words} words so far`; replyText = `…${m.last}`; render();
          break;
        case 'capture_end':
          if (m.cancelled && !capturing) break;   // thrown away by the dismiss hotkey: nothing to say
          capturing = false; resetVad();
          if (m.cancelled) { say('Okay, I threw that away.', 3000); setMode('ambient'); }
          else if (m.empty) { say("I didn't hear anything to work with.", 4000); setMode('ambient'); }
          else { youText = `${m.words} words`; replyText = '…'; render(); turnDone = false; setMode('think'); }
          break;
        case 'result_text':   // the full summary or rewrite: onto the clipboard
          if (shell && shell.copyText) shell.copyText(m.text);
          break;
        case 'type_text':     // "paste it"
          if (shell && shell.typeText) shell.typeText(m.text);
          break;
        case 'rephrased': endRephrase(m); break;   // the rewrite of the selected text, or why there is none
        case 'dictation':
          if (!m.text) break;
          if (shell && shell.typeText) shell.typeText(m.text + ' ');
          youText = ''; replyText = m.text; render();
          break;
        case 'wake':        // just the name was said: come up and wait for the request
          if (performance.now() - lastChime > 3000) chime();
          listenStart = performance.now(); followUp = false; voiceTurn = true;
          setMode('listen'); say('Yes?');
          break;
        case 'ignored':     // speech without the wake word, or nothing intelligible
          if (mode === 'think') {
            if (wasFollowUp) { setMode('ambient'); hideLater(LINGER_MS); }
            else { say("I didn't catch that.", 3000); setMode('ambient'); }
          }
          break;
        case 'error': turnDone = true; stopSpeaking(); arrive(); say(m.message, 8000); setMode('ambient'); leaveSoon(9000); break;
      }
    };
  }

  // ---------------------------------------------------------------- rephrase (Ctrl+Alt+R)
  // The shell copies the selected text and pastes the rewrite over it; here the text goes to the server and Ben
  // shows he is on it. He never speaks for this, so it works the same during calls, meetings and a pause.
  let rephraseId = null, rephraseOwnsMode = false;
  const REPHRASE_STATUS = {
    empty: ['Select some text first, then press the keys again.', 4000],
    keys: ['Let go of the keys and try again.', 3000],
    long: ["That's too long for one go. Select under 5000 characters.", 5000],
    failed: ["I couldn't copy the selection from that app.", 5000],
    busy: ['Still working on the last one.', 2500],
    clipboard: ['You switched windows, so the rewrite is on your clipboard. Press Ctrl+V.', 7000],
  };
  function rephraseSay(text, ms) {
    arrive(); say(text, ms);
    if (mode === 'ambient') leaveSoon(ms + 500);
  }
  function startRephrase(job) {
    if (!job || !job.id) return;
    if (!connected || !ws || ws.readyState !== 1) {
      shell && shell.rephraseResult(job.id, '', 'offline');
      rephraseSay("I'm not connected to my server, so I can't rephrase right now.", 5000);
      return;
    }
    rephraseId = job.id;
    rephraseOwnsMode = mode === 'ambient' || mode === 'sleep';
    arrive();
    if (rephraseOwnsMode) setMode('think');
    say('Rephrasing…');
    ws.send(JSON.stringify({ type: 'rephrase', id: job.id, text: String(job.text || '') }));
  }
  function endRephrase(m) {
    shell && shell.rephraseResult(m.id, m.text || '', m.error || '');
    if (m.id !== rephraseId) return;
    rephraseId = null;
    if (rephraseOwnsMode && mode === 'think') setMode('ambient');
    rephraseOwnsMode = false;
    if (m.error) rephraseSay(m.error, 6000);
    else rephraseSay('Done.', 1500);
  }

  // ---------------------------------------------------------------- drag and throw
  // Pick Ben up and drop him, or fling him: he flies, bounces off the screen edges and lands with a squash
  // (dizzy after a hard one). While he is off the floor the shell grows the window to the whole work area.
  const GRAVITY = 2600, MAX_THROW = 3200, FLOOR_BOUNCE = 0.42, WALL_BOUNCE = 0.55, DIZZY_IMPACT = 1700;
  let grab = null;            // { id, offX, offY, sx, sy } while the button is down on him
  let samples = [];           // recent positions while held, for the throw speed
  let suppressClick = false, liftTimer = 0, dizzyTimer = 0;
  let tilt = 0, tiltV = 0, squashAt = 0, squashAmt = 0, hardest = 0, lastPose = '';
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const ceiling = () => Math.max(0, (lifted ? area().height : stage.clientHeight) - 150);

  /** The work area he is on, in screen DIPs. In a browser tab (no shell) it is the page itself, in page pixels. */
  function area() {
    const d = displays && (displays.find((s) => s.id === homeId) || displays[0]);
    if (d) return d.area;
    return { x: 0, y: stage.getBoundingClientRect().bottom - stage.clientHeight, width: innerWidth, height: stage.clientHeight };
  }
  /** Pointer position in the same frame as area(). */
  const pointer = (e) => (displays ? { px: e.screenX, py: e.screenY } : { px: e.clientX, py: e.clientY });
  const screenAt = (px, py) => displays && displays.find((d) => px >= d.bounds.x && px < d.bounds.x + d.bounds.width && py >= d.bounds.y && py < d.bounds.y + d.bounds.height);

  /** He crossed onto another screen: keep where he is on the desktop, and move the window there. */
  function moveToScreen(id) {
    const a = area(), gx = a.x + x, feet = a.y + a.height - y;
    homeId = id;
    const b = area();
    x = gx - b.x; y = b.y + b.height - feet;
    if (shell && shell.lift) {
      lifting = true; paint(); shell.lift(true, homeId);
      clearTimeout(liftTimer); liftTimer = setTimeout(endLifting, 300);
    }
  }

  function setLift(on) {
    if (lifted === on) return;
    lifted = on;
    document.body.classList.toggle('lifted', on);
    if (!shell || !shell.lift) { place(); return; }
    lifting = true; paint();                       // hidden until the window has its new size, so he never jumps
    shell.lift(on, homeId);
    clearTimeout(liftTimer); liftTimer = setTimeout(endLifting, 300);
  }
  function endLifting() { if (!lifting) return; lifting = false; clearTimeout(liftTimer); place(); paint(); }

  /** A one-liner in the bubble, only when it is not showing anything else. */
  let lastQuip = '';
  function quip(text, ms) { if (bubble.hidden && typeForm.hidden) { lastQuip = text; say(text, ms); } }

  function pickUp() {
    const now = performance.now(), wasRope = ropeShown() && !(spareRope && spareRope.noCatch) ? { x: ropeX, len: ropeLen } : null;
    held = true; flying = false; stunned = false; samples = []; targetX = null; tiltV = 0; gentle = false;
    stopActivity(now);
    if (wasRope && fancy()) spareRope = { ...wasRope, until: now + 5000, noCatch: false };   // let go next to it: he grabs it
    clearTimeout(clickTimer); clearTimeout(leaveTimer); clearTimeout(dizzyTimer);
    setLift(true); setAnim('held', true);
    if (Math.random() < 0.6) quip(pick(['Whoa!', 'Hey!', 'Put me down!', 'Where are we going?']), 1200);
  }

  function release() {
    grab = null;
    if (!held) return;
    held = false;
    suppressClick = true; setTimeout(() => { suppressClick = false; }, 400);
    const a = samples[0], b = samples[samples.length - 1], now = performance.now();
    const span = a && b ? (b.t - a.t) / 1000 : 0;
    if (span > 0.01 && now - b.t < 80) { vx = (b.x - a.x) / span; vy = (b.y - a.y) / span; }
    else vx = vy = 0;                               // he was held still before letting go: just drop
    const speed = Math.hypot(vx, vy);
    if (speed > MAX_THROW) { vx *= MAX_THROW / speed; vy *= MAX_THROW / speed; }
    samples = []; hardest = 0; flying = true;
    setAnim('fly', true);
    if (speed > 1600) quip(pick(['Wheee!', 'Aaaah!', 'I can fly!']), 1400);
  }

  function squash(impact, now) { squashAt = now; squashAmt = Math.min(0.32, impact / 5000); }

  function land() {
    flying = false; vx = vy = 0;
    if (!spareRope) setLift(false);
    const meant = gentle; gentle = false;
    if (hardest > DIZZY_IMPACT && !meant && xmasOn('snowland')) {
      // December: he lands in a puff of powder snow, sits there dazed, then shakes it off
      stunned = true; setAnim('dizzy', true);
      snow.burst(x + 60, 0, { n: 42, up: 260, spread: 190, cloud: 1.4 });
      quip(pick(['Oof… soft landing.', 'Pfff, snow!', 'Brrr!', 'Everything is spinning…']), 2200);
      dizzyTimer = setTimeout(recover, 2600);
    } else if (hardest > DIZZY_IMPACT && !meant) {
      stunned = true; setAnim('dizzy', true);
      quip(pick(['Oof…', 'Ow, my head…', 'Everything is spinning…', 'Again! …No, wait.']), 2200);
      dizzyTimer = setTimeout(recover, 2600);
    } else recover();
  }
  function recover() {
    if (held || flying) return;
    stunned = false;
    setAnim({ listen: 'listen', think: 'think', talk: 'talk', sleep: 'sleep' }[mode] || 'idle', true);
    nextDecision = performance.now() + 2500;
    if (mode === 'ambient' || mode === 'sleep') leaveSoon(LINGER_MS);
  }

  /** A damped spring: he swings when carried and leans into a throw, then settles upright. */
  function swingTo(target, dt) {
    tiltV += ((target - tilt) * 90 - tiltV * 7) * dt; tilt += tiltV * dt;
    if (target === 0 && Math.abs(tilt) < 0.05 && Math.abs(tiltV) < 0.5) tilt = tiltV = 0;
  }

  /** One step of the physics. Returns true when he moved. */
  function physics(dt, now) {
    if (held) {
      const a = samples[0], b = samples[samples.length - 1];
      const v = a && b && b.t - a.t > 10 && now - b.t < 80 ? (b.x - a.x) / ((b.t - a.t) / 1000) : 0;
      swingTo(clamp(-v * 0.015, -40, 40), dt);     // the body trails behind the hand
      return false;
    }
    if (!flying) { if (tilt || tiltV) swingTo(0, dt); return false; }
    vy -= GRAVITY * dt; x += vx * dt; y += vy * dt;
    if (spareRope && tryCatch(now)) return true;
    // Onto other screens. Going up he passes behind the upper screen's taskbar once his middle crosses the edge;
    // if the throw runs out before he clears it, he falls back to the screen his feet are over.
    const other = (s) => (s && s.id !== homeId ? s : null);
    let a = area();
    const cx = () => a.x + x + 60;
    const above = () => other(screenAt(cx(), a.y - 1));
    if (vy > 0 && y > a.height - 75 && above()) { moveToScreen(above().id); a = area(); }
    else if (vy <= 0 && y < 0) {
      const below = other(screenAt(cx(), a.y + a.height - y));
      if (below) { moveToScreen(below.id); a = area(); }
    }
    let max = Math.max(0, a.width - 120);
    if (x < 0 || x > max) {
      const side = other(screenAt(x < 0 ? a.x - 1 : a.x + a.width + 1, a.y + a.height - y - 75));
      if (side) { moveToScreen(side.id); a = area(); max = Math.max(0, a.width - 120); }
    }
    if (x < 0 || x > max) {                        // a screen edge with nothing beyond it
      x = clamp(x, 0, max); hardest = Math.max(hardest, Math.abs(vx));
      vx = -vx * WALL_BOUNCE; tiltV += vx * 0.05;
    }
    const top = ceiling();
    if (y > top && !above()) { y = top; vy = -Math.abs(vy) * WALL_BOUNCE; }   // the top of the desktop
    // (Just after rising onto a screen above he can be below its taskbar for a moment: that is not a landing.)
    if (y <= 0 && vy <= 0) {
      y = 0;
      const impact = -vy;
      hardest = Math.max(hardest, impact);
      if (impact > 380) { vy = impact * FLOOR_BOUNCE; vx *= 0.75; squash(impact, now); }
      else {
        if (impact > 150) squash(impact, now);
        vy = 0; vx *= Math.exp(-7 * dt);           // sliding to a stop
        if (Math.abs(vx) < 25) { land(); return true; }
      }
    }
    if (Math.abs(vx) > 40 && facingLeft !== vx < 0) { facingLeft = vx < 0; paint(); }
    swingTo(clamp(vx * 0.012, -30, 30), dt);
    return true;
  }

  /** Squash, stretch and swing go into --pose on the sprite (not the bubble). Returns true while it changes. */
  function pose(now) {
    const t = (now - squashAt) / 1000;
    let s = 0;
    if (squashAmt) { if (t < 1.2) s = squashAmt * Math.exp(-t * 7) * Math.cos(t * 26); else squashAmt = 0; }
    // scale about his feet, swing about his head:
    // translate(60,150) scale translate(-60,-150) translate(60,30) rotate translate(-60,-30), with the middle two merged
    const next = s || tilt ? `translate(60px,150px) scale(${(1 + s * 0.7).toFixed(3)},${(1 - s).toFixed(3)}) translate(0,-120px) rotate(${tilt.toFixed(2)}deg) translate(-60px,-30px)` : '';
    if (next === lastPose) return false;
    lastPose = next;
    if (next) pet.style.setProperty('--pose', next); else pet.style.removeProperty('--pose');
    return true;
  }

  // Positions are taken in screen coordinates, so they stay right while the window grows or moves to another screen.
  $('flip').addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !present) return;
    const { px, py } = pointer(e), a = area();
    grab = { id: e.pointerId, offX: px - (a.x + x), offY: a.y + a.height - y - py, sx: px, sy: py };
    try { $('flip').setPointerCapture(e.pointerId); } catch {}
  });
  $('flip').addEventListener('pointermove', (e) => {
    if (!grab || e.pointerId !== grab.id) return;
    const { px, py } = pointer(e);
    if (!held) { if (Math.hypot(px - grab.sx, py - grab.sy) < 6) return; pickUp(); }
    const over = screenAt(px, py);                 // carried onto another screen
    if (over && over.id !== homeId) moveToScreen(over.id);
    const a = area();
    x = px - grab.offX - a.x;
    y = clamp(a.y + a.height - (py + grab.offY), 0, ceiling());
    const now = performance.now();
    samples.push({ t: now, x, y });
    while (samples.length > 2 && now - samples[0].t > 100) samples.shift();
    place();
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    $('flip').addEventListener(type, (e) => { if (grab && e.pointerId === grab.id) release(); });
  }
  addEventListener('blur', () => { if (grab) release(); });

  // ---------------------------------------------------------------- input wiring
  laterButton.addEventListener('click', (e) => { e.stopPropagation(); putOffReminder(); });
  let clickTimer = 0;
  $('flip').addEventListener('click', () => {
    if (suppressClick) return;
    clearTimeout(clickTimer);
    if (drinkUp()) return;                         // holding out the water: a click means "done, I drank it"
    // poked while busy with his own thing (sitting, napping, wandering, coding): he jumps, then listens
    const calm = activity && (['read', 'doze', 'dance', 'jacks', 'ball', 'plane'].includes(activity.kind) || SEASON_ACTS[activity.kind]);
    if ((mode === 'ambient' || mode === 'sleep') && (calm || ['sit', 'sleep', 'type', 'walk', 'run'].includes(anim))) {
      if (activity) stopActivity(performance.now());
      targetX = null; setAnim('idle'); play('startle', 750);
      quip(pick(['Whoa! Oh, hi!', 'Huh? I\'m up!', 'You scared me!']), 1500);
    }
    clickTimer = setTimeout(talk, 240);
  });
  // His eyes follow the mouse pointer when it is near him (the shell forwards mouse moves even while clicks go through).
  addEventListener('mousemove', (e) => {
    if (!present) return;
    const r = $('flip').getBoundingClientRect();
    const dx = (e.clientX - (r.left + 60)) / 260, dy = (e.clientY - (r.top + 45)) / 260;
    if (Math.hypot(dx, dy) > 2.6) return;          // too far away to notice
    lookX = dx; lookY = dy; lookAt = performance.now();
  });
  if (lite) pet.title = 'Click to say hi · drag to pick him up';
  else $('flip').addEventListener('dblclick', () => { if (suppressClick) return; clearTimeout(clickTimer); openTypeBox(); });

  typeForm.addEventListener('submit', (e) => { e.preventDefault(); const t = typeBox.value.trim(); closeTypeBox(); if (t) sendText(t); });
  typeBox.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeTypeBox(); });
  addEventListener('resize', () => { place(); if (lifting) requestAnimationFrame(endLifting); });

  if (shell) {
    // The window covers the full width above the taskbar; let clicks through everywhere except the pet.
    addEventListener('mousemove', (e) => shell.setIgnoreMouse(!(held || present && e.target.closest && e.target.closest('#pet'))));
    shell.onCommand((cmd, value) => {
      if (cmd === 'talk') talk();
      else if (cmd === 'dismiss') dismiss();
      else if (cmd === 'hidden') setHidden(!!value);
      else if (cmd === 'type') openTypeBox();
      else if (cmd === 'handsfree') setHandsfree(!!value);
      else if (cmd === 'mute') setMuted(!!value);
      else if (cmd === 'silent') toggleSilent();
      else if (cmd === 'stay') {   // the tray tick: store it on the server, which tells every pet
        setStay(!!value);
        if (connected && ws && ws.readyState === 1) ws.send(JSON.stringify({ type: 'stay_set', on: !!value }));
      }
      else if (cmd === 'pause') setPaused(!!value);
      else if (cmd === 'incall') setInCall(!!value);
      else if (cmd === 'dictate') toggleDictation();
      else if (cmd === 'capture') toggleCapture();
      else if (cmd === 'rephrase') startRephrase(value);
      else if (cmd === 'rephrase-status') { const [text, ms] = REPHRASE_STATUS[value] || REPHRASE_STATUS.failed; rephraseSay(text, ms); }
      else if (cmd === 'idle') idleS = Number(value);
      else if (cmd === 'mic-reset') { micReopens++; openMic(); }
      else if (cmd === 'hotkey') talkKey = String(value);
      else if (cmd === 'displays' && value && Array.isArray(value.list)) {
        displays = value.list;
        if (!held && !flying) homeId = value.home;
        place();
      }
    });
    shell.ready({ handsfree: settings.handsfree, muted: settings.muted, stay: settings.stay });
    if (shell.lift) shell.lift(false, null);   // reloaded while the window was grown (after a long sleep): back to the strip
  }

  x = Math.max(0, innerWidth - HOME_FROM_RIGHT);
  place(); paint(); connect();
  requestAnimationFrame((t) => { lastFrame = t; frame(t); });

  // Hooks for automated checks and the browser preview.
  window.__pet = {
    state: () => ({ screen: homeId, mode, connected, present, followUp, paused, inCall, inMeeting, silent, dictating, capturing, wakeEngine, micReady, x: Math.round(x), y: Math.round(y), held, flying, stunned, cls: pet.className, bubble: bubble.hidden ? null : bubbleText.textContent }),
    fling: (sx, sy, fromY = 200) => { arrive(); setLift(true); held = true; y = fromY; samples = [{ t: performance.now() - 50, x, y }, { t: performance.now(), x: x + sx / 20, y: y + sy / 20 }]; release(); },
    sendText, talk, dismiss, setStay, toggleSilent, arrive, setAnim, setAnimations, toggleDictation, toggleCapture, setMode, feed: onBlock,
    // e.g. __pet.notify({ kind: 'water', title: 'Drink water', body: 'Time for some water.' }) to try an entrance and pose
    notify: (m) => onNotify({ title: '', body: '', has_audio: false, ...m }), leave, play, drinkUp,
    motion: () => ({ animOff: [...animOff], entrance: entrance && entrance.kind, exiting: exiting && exiting.kind, act: act && act.state, oneShot: oneShot && oneShot.state, ben: window.ben3d && window.ben3d.state, lifted,
      activity: activity && `${activity.kind}:${activity.phase}`, spareRope: !!spareRope, anim }),
    activity: (kind) => { stopActivity(performance.now()); startActivity(kind, performance.now()); return !!activity; },
    // e.g. __pet.season('newyear') to try a seasonal theme outside its dates, __pet.scene('fitness', { plan: 'yoga' }) or
    // for one part of it, __pet.scene('greet') for the first hello of the year;
    // __pet.season('kites'), then __pet.scene('pot', { ending: 'overflows' }) (or perfect, burns),
    // 'cow' (steals, fed, tugs), 'planes' or 'coffee'; __pet.leave('cart') for the bullock cart
    season: (mode) => { setAnimations([...animOff], mode); return season(); },
    scene: (kind, options = {}) => { stopActivity(performance.now()); startActivity(kind, performance.now()); if (activity) Object.assign(activity, options); return !!activity; },
    snowman: () => snowman && { ...snowman },
  };
})();
