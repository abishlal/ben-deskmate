// Ben, the desktop pet's original 3D character: a chibi kid with chestnut hair, green eyes, an olive zip jacket
// over a white tee, black trousers, sneakers and a headset whose visor glows green when he listens.
// Built from simple rounded shapes with soft lighting, so it needs no model files.
import * as THREE from 'three';

const C = {
  skin: 0xe9b890, cheek: 0xf0a58a, hair: 0x6e3f22, hairDark: 0x55301a, brow: 0x5a321b,
  eyeWhite: 0xffffff, iris: 0x3e9e4c, pupil: 0x1d1a17, mouth: 0x8c3a2c, tongue: 0xd9665a,
  jacket: 0x3f5240, jacketDark: 0x2f3e31, tee: 0xf5f5f2, trousers: 0x26272b, shoe: 0x1c1c1f, sole: 0xf3f3f0,
  headset: 0x1f2124, visorGlow: 0x4fe060, visorQuiet: 0xf2b632, zip: 0xc9c9c4,
};

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.0, ...opts });
}
function mesh(geo, material, { x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, shadow = true } = {}) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(rx, ry, rz);
  m.castShadow = shadow; m.receiveShadow = false;
  return m;
}
let detail = 1;   // mesh detail; lite mode halves it (he is only ~150 px tall in the pet window)
const sphere = (r = 1, seg = 40) => new THREE.SphereGeometry(r, Math.max(8, Math.round(seg * detail)), Math.max(6, Math.round(seg * 0.75 * detail)));
const capsule = (r, len) => new THREE.CapsuleGeometry(r, len, Math.round(10 * detail), Math.round(24 * detail));

function softShadowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.35)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function textTexture(text, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.font = 'bold 96px Consolas, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = color; g.fillText(text, 128, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function codeTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = '#10161a'; g.fillRect(0, 0, 256, 160);
  const colors = ['#8df59a', '#7cc7ff', '#e8e6df', '#f2b632'];
  for (let row = 0; row < 9; row++) {
    let x = 14 + (row % 3) * 14;
    for (let i = 0; i < 3 && x < 220; i++) {
      const w = 22 + ((row * 37 + i * 53) % 60);
      g.fillStyle = colors[(row + i) % colors.length]; g.fillRect(x, 14 + row * 15, w, 6); x += w + 8;
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function checklistTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = '#fbfaf5'; g.fillRect(0, 0, 128, 160);
  g.lineWidth = 5; g.lineCap = 'round'; g.lineJoin = 'round';
  for (let row = 0; row < 4; row++) {
    const y = 30 + row * 34;
    g.strokeStyle = '#8a8f96'; g.strokeRect(12, y - 10, 20, 20);
    g.fillStyle = '#c3c7cc'; g.fillRect(42, y - 4, 70 - (row % 2) * 18, 8);
    if (row < 2) { g.strokeStyle = '#2f9b45'; g.beginPath(); g.moveTo(14, y); g.lineTo(21, y + 8); g.lineTo(34, y - 12); g.stroke(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildBen() {
  const root = new THREE.Group();          // stands on y = 0
  const body = new THREE.Group(); root.add(body);

  // ---- legs and shoes
  const legMat = mat(C.trousers, { roughness: 0.8 });
  const legs = [];
  for (const side of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(side * 0.24, 1.05, 0); body.add(hip);
    hip.add(mesh(capsule(0.2, 0.55), legMat, { y: -0.45 }));
    const shoe = new THREE.Group(); shoe.position.set(0, -0.9, 0.06); hip.add(shoe);
    shoe.add(mesh(sphere(1), mat(C.shoe, { roughness: 0.45 }), { sx: 0.24, sy: 0.15, sz: 0.36, y: 0.02, z: 0.04 }));
    shoe.add(mesh(sphere(1), mat(C.sole, { roughness: 0.6 }), { sx: 0.25, sy: 0.07, sz: 0.37, y: -0.07, z: 0.04 }));
    shoe.add(mesh(new THREE.TorusGeometry(0.1, 0.02, 8, 24), mat(C.sole), { y: 0.1, z: 0.22, rx: Math.PI / 2.6, sx: 1.2 }));
    legs.push(hip);
  }

  // ---- torso: olive jacket over a white tee
  const torso = new THREE.Group(); torso.position.y = 1.55; body.add(torso);
  const jacketMat = mat(C.jacket, { roughness: 0.75 });
  torso.add(mesh(capsule(0.48, 0.42), jacketMat, { sx: 1.05, sz: 0.82 }));
  // a coder's hoodie: hood resting behind the neck, a sliver of white tee, drawstrings, a front pocket, a "</>" print
  const darkMat = mat(C.jacketDark, { roughness: 0.85 });
  torso.add(mesh(sphere(1), darkMat, { sx: 0.5, sy: 0.3, sz: 0.3, y: 0.5, z: -0.3 }));                          // hood
  torso.add(mesh(new THREE.TorusGeometry(0.2, 0.07, 12, 32), darkMat, { y: 0.52, z: 0.04, rx: Math.PI / 2.3 })); // collar
  torso.add(mesh(sphere(1), mat(C.tee, { roughness: 0.7 }), { sx: 0.13, sy: 0.05, sz: 0.08, y: 0.5, z: 0.2 }));
  for (const side of [-1, 1]) {
    torso.add(mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.3, 8), mat(C.tee), { x: side * 0.09, y: 0.3, z: 0.4, rz: side * 0.08 }));
    torso.add(mesh(sphere(1, 12), mat(C.tee), { sx: 0.022, sy: 0.035, sz: 0.022, x: side * 0.102, y: 0.14, z: 0.405 }));
  }
  torso.add(mesh(sphere(1), darkMat, { sx: 0.34, sy: 0.15, sz: 0.08, y: -0.24, z: 0.36 }));                       // front pocket
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.17), new THREE.MeshBasicMaterial({ map: textTexture('</>', '#8df59a'), transparent: true }));
  logo.position.set(0, 0.06, 0.412); torso.add(logo);
  torso.add(mesh(new THREE.TorusGeometry(0.44, 0.06, 12, 40), darkMat, { y: -0.42, rx: Math.PI / 2, sz: 1, sy: 0.82 }));

  // ---- arms (pivot at the shoulder) with white cuffs and hands
  const skinMat = mat(C.skin, { roughness: 0.6 });
  const arms = {}, hands = [];
  for (const [name, side] of [['left', -1], ['right', 1]]) {
    const shoulder = new THREE.Group(); shoulder.position.set(side * 0.55, 0.3, 0); torso.add(shoulder);
    const upper = new THREE.Group(); shoulder.add(upper);
    upper.add(mesh(capsule(0.15, 0.32), jacketMat, { y: -0.25 }));
    const elbow = new THREE.Group(); elbow.position.y = -0.48; upper.add(elbow);
    elbow.add(mesh(capsule(0.135, 0.2), jacketMat, { y: -0.14 }));
    elbow.add(mesh(new THREE.TorusGeometry(0.13, 0.04, 10, 24), darkMat, { y: -0.3, rx: Math.PI / 2 }));
    const hand = mesh(sphere(1), skinMat, { sx: 0.13, sy: 0.14, sz: 0.12, y: -0.42 });
    elbow.add(hand); hands.push(hand);
    upper.rotation.z = side * 0.12;
    arms[name] = { shoulder, upper, elbow, hand, side };
  }

  // ---- props held in the hands. Each hand has a holder that pose() keeps lined up with the body, so a glass
  // stays level whatever the arm is doing. Props are oversized: he is only ~150 px tall on screen.
  const holders = {};
  for (const name of ['left', 'right']) {
    const h = new THREE.Group(); h.position.y = -0.42; arms[name].elbow.add(h); holders[name] = h;
  }
  const props = {};
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xeaf7ff, transparent: true, opacity: 0.38, roughness: 0.05, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false });
  const glass = new THREE.Group(); glass.position.set(-0.04, 0.1, 0.16);
  const water = mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.3, 24), new THREE.MeshStandardMaterial({ color: 0x3f9fea, transparent: true, opacity: 0.85, roughness: 0.15, emissive: 0x1d5f99, emissiveIntensity: 0.3 }), { y: -0.06, shadow: false });
  glass.add(water);
  glass.add(mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.44, 24, 1, true), glassMat, { shadow: false }));
  glass.add(mesh(new THREE.CircleGeometry(0.14, 24), glassMat, { y: -0.22, rx: -Math.PI / 2, shadow: false }));
  glass.add(mesh(new THREE.TorusGeometry(0.17, 0.014, 6, 24), mat(0xffffff, { roughness: 0.1 }), { y: 0.22, rx: Math.PI / 2, shadow: false }));
  holders.right.add(glass); props.glass = glass;

  const thumb = mesh(capsule(0.05, 0.1), skinMat, { x: 0.02, y: 0.15, z: 0.02 });
  holders.right.add(thumb); props.thumb = thumb;

  const pencil = new THREE.Group(); pencil.position.set(-0.04, 0.02, 0.1); pencil.rotation.set(-0.7, 0, 0.6);
  pencil.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.36, 8), mat(0xf2c230)));
  pencil.add(mesh(new THREE.ConeGeometry(0.035, 0.08, 8), mat(0x3a2f28), { y: -0.22, rx: Math.PI }));
  pencil.add(mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.05, 8), mat(0xe58a9a), { y: 0.2 }));
  holders.right.add(pencil); props.pencil = pencil;

  const clipboard = new THREE.Group(); clipboard.position.set(0.2, 0.22, 0.22); clipboard.rotation.set(-0.2, 0.15, -0.08);
  clipboard.add(mesh(new THREE.BoxGeometry(0.62, 0.8, 0.04), mat(0xa8774a, { roughness: 0.7 })));
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.66), new THREE.MeshBasicMaterial({ map: checklistTexture() }));
  paper.position.set(0, -0.04, 0.022); clipboard.add(paper);
  clipboard.add(mesh(new THREE.BoxGeometry(0.26, 0.09, 0.06), mat(0xc9c9c4, { metalness: 0.6, roughness: 0.3 }), { y: 0.38, z: 0.02 }));
  holders.left.add(clipboard); props.clipboard = clipboard;

  const mugMat = mat(0xd9643a, { roughness: 0.5 });
  const mug = new THREE.Group(); mug.position.set(0.06, 0.1, 0.16);
  mug.add(mesh(new THREE.CylinderGeometry(0.16, 0.15, 0.3, 24), mugMat));
  mug.add(mesh(new THREE.CircleGeometry(0.145, 24), mat(0x4a2a17), { y: 0.151, rx: -Math.PI / 2, shadow: false }));
  mug.add(mesh(new THREE.TorusGeometry(0.08, 0.028, 8, 16), mugMat, { x: -0.18 }));
  const steam = [];
  for (let i = 0; i < 2; i++) {
    const puff = mesh(sphere(1, 10), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }), { sx: 0.07, sy: 0.1, sz: 0.07, shadow: false });
    mug.add(puff); steam.push(puff);
  }
  holders.left.add(mug); props.mug = mug;

  // a book he reads sitting on the taskbar: we see its red cover, the pages face him
  const book = new THREE.Group(); book.position.set(0.3, 0.16, 0.24); book.rotation.set(-0.45, 0, 0);
  const coverMat = mat(0xc4473a, { roughness: 0.6 }), pageMat = mat(0xfbf7ec, { roughness: 0.9 });
  for (const side of [-1, 1]) {
    const half = new THREE.Group(); half.rotation.y = side * 0.28; book.add(half);
    half.add(mesh(new THREE.BoxGeometry(0.34, 0.48, 0.03), coverMat, { x: side * 0.17 }));
    half.add(mesh(new THREE.BoxGeometry(0.31, 0.44, 0.05), pageMat, { x: side * 0.16, z: -0.035 }));
  }
  book.add(mesh(new THREE.BoxGeometry(0.05, 0.48, 0.05), mat(0x8e2f26), { z: 0.01 }));   // spine
  holders.left.add(book); props.book = book;

  // a folded paper plane
  const plane = new THREE.Group(); plane.position.set(0, 0.12, 0.12); plane.rotation.set(0, 0, 0.3);
  const paperMat = mat(0xffffff, { roughness: 0.8, side: THREE.DoubleSide });
  plane.add(mesh(new THREE.ConeGeometry(0.17, 0.55, 3), paperMat, { sz: 0.3, rz: -Math.PI / 2 }));
  plane.add(mesh(new THREE.BoxGeometry(0.42, 0.015, 0.36), paperMat, { x: 0.04, y: 0.02 }));
  holders.right.add(plane); props.plane = plane;

  // a watch on his left wrist, for "it's time"
  const watch = new THREE.Group(); watch.position.y = -0.27; arms.left.elbow.add(watch);
  watch.add(mesh(new THREE.TorusGeometry(0.145, 0.045, 8, 20), mat(0xe2b13c, { metalness: 0.5, roughness: 0.3 }), { rx: Math.PI / 2 }));
  for (const z of [-0.17, 0.17]) watch.add(mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 16), mat(0xffffff, { emissive: 0xbfe6ff, emissiveIntensity: 0.4 }), { z, rx: Math.PI / 2 }));
  props.watch = watch;

  // ---- Christmas props: a snowball, a carrot nose and a little top hat for the snowman, a mug of hot cocoa
  const snowMat = mat(0xffffff, { roughness: 0.95, emissive: 0xdfe8f5, emissiveIntensity: 0.25 });
  const snowball = mesh(sphere(0.2, 20), snowMat, { x: -0.16, y: 0.06, z: 0.14 });
  holders.right.add(snowball); props.snowball = snowball;
  const carrot = new THREE.Group(); carrot.position.set(-0.02, 0.02, 0.16); carrot.rotation.set(Math.PI / 2, 0, 0);
  carrot.add(mesh(new THREE.ConeGeometry(0.06, 0.36, 12), mat(0xf07a1a, { roughness: 0.7 }), { y: 0.14 }));
  carrot.add(mesh(new THREE.ConeGeometry(0.05, 0.1, 6), mat(0x3e9a3a), { y: -0.06, rx: Math.PI }));
  holders.right.add(carrot); props.carrot = carrot;
  const tophat = new THREE.Group(); tophat.position.set(-0.02, 0.2, 0.1);
  const hatMat = mat(0x1d1d22, { roughness: 0.5 });
  tophat.add(mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.03, 24), hatMat));
  tophat.add(mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.28, 24), hatMat, { y: 0.15 }));
  tophat.add(mesh(new THREE.CylinderGeometry(0.172, 0.172, 0.06, 24), mat(0xc62d2d), { y: 0.05 }));
  holders.right.add(tophat); props.tophat = tophat;
  const cocoa = new THREE.Group(); cocoa.position.set(0.1, 0.16, 0.26);
  const cocoaMat = mat(0xfbf7ee, { roughness: 0.45 });
  cocoa.add(mesh(new THREE.CylinderGeometry(0.17, 0.16, 0.32, 24), cocoaMat));
  cocoa.add(mesh(new THREE.CylinderGeometry(0.172, 0.172, 0.07, 24), mat(0x2f8f45, { roughness: 0.6 }), { y: 0.03 }));
  cocoa.add(mesh(new THREE.CylinderGeometry(0.173, 0.173, 0.025, 24), mat(0xc62d2d, { roughness: 0.6 }), { y: -0.04 }));
  cocoa.add(mesh(new THREE.CircleGeometry(0.155, 24), mat(0x5a3220), { y: 0.161, rx: -Math.PI / 2, shadow: false }));
  for (const [mx, mz] of [[-0.06, 0.03], [0.05, -0.04], [0.02, 0.07]]) {
    cocoa.add(mesh(new THREE.BoxGeometry(0.07, 0.06, 0.07), mat(0xfff8f0, { roughness: 0.9 }), { x: mx, y: 0.18, z: mz, ry: mx * 9, shadow: false }));
  }
  cocoa.add(mesh(new THREE.TorusGeometry(0.085, 0.03, 8, 16), cocoaMat, { x: -0.19 }));
  const cocoaSteam = [];
  for (let i = 0; i < 3; i++) {
    const puff = mesh(sphere(1, 10), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }), { sx: 0.07, sy: 0.1, sz: 0.07, shadow: false });
    cocoa.add(puff); cocoaSteam.push(puff);
  }
  holders.left.add(cocoa); props.cocoa = cocoa;

  // ---- New Year props. The barbell and the skipping rope need both hands: pose() keeps them between his hands.
  const steel = mat(0xb9bec7, { metalness: 0.6, roughness: 0.3 });
  const weight = (r, len, x, color) => mesh(new THREE.CylinderGeometry(r, r, len, 28), mat(color, { roughness: 0.55 }), { x, rz: Math.PI / 2 });
  const barbell = new THREE.Group();
  barbell.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.7, 12), steel, { rz: Math.PI / 2 }));
  for (const side of [-1, 1]) {
    barbell.add(weight(0.46, 0.13, side * 1.1, 0xd8402f)); barbell.add(weight(0.33, 0.12, side * 1.23, 0x2f6fd0));
    barbell.add(weight(0.12, 0.14, side * 1.1, 0xf3f3f0));   // the hub
  }
  body.add(barbell); props.barbell = barbell;
  const dumbbell = new THREE.Group(); dumbbell.position.set(0, 0, 0.1);
  dumbbell.add(mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.5, 10), steel, { rz: Math.PI / 2 }));
  for (const side of [-1, 1]) dumbbell.add(weight(0.18, 0.15, side * 0.24, 0x2b2e35), weight(0.185, 0.04, side * 0.24, 0xd8402f));
  holders.right.add(dumbbell); props.dumbbell = dumbbell;
  // half a loop of rope from hand to hand; pose() swings it round and makes it longer on the way over his (big) head
  const skiprope = new THREE.Group(), ropeArc = [];
  for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI; ropeArc.push(new THREE.Vector3(-Math.cos(a), -Math.pow(Math.sin(a), 0.7), 0)); }
  skiprope.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ropeArc), 48, 0.042, 8, false), mat(0xe0457b, { roughness: 0.6 })));
  body.add(skiprope); props.skiprope = skiprope;
  // a laddu: a golden ball of little pearls; it gets smaller as he eats it
  const laddu = new THREE.Group(); laddu.position.set(0.06, 0.14, 0.14);
  const ladduBall = new THREE.Group(); laddu.add(ladduBall);
  const pearl = mat(0xf2932a, { roughness: 0.55 }), pearlDark = mat(0xe07a12, { roughness: 0.55 }), LR = seeded(77);
  ladduBall.add(mesh(sphere(0.17, 24), pearlDark, {}));
  for (let i = 0; i < 60; i++) {
    const u = LR() * 2 - 1, a = LR() * Math.PI * 2, r = Math.sqrt(1 - u * u);
    ladduBall.add(mesh(sphere(0.026 + LR() * 0.016, 8), LR() < 0.5 ? pearl : pearlDark, { x: Math.cos(a) * r * 0.165, y: u * 0.165, z: Math.sin(a) * r * 0.165, shadow: false }));
  }
  ladduBall.add(mesh(sphere(0.035, 8), mat(0x6f9f3a), { y: 0.19, z: 0.06, sx: 1.5, shadow: false }));   // a pistachio on top
  holders.left.add(laddu); props.laddu = laddu;
  // his list for the year, with a red line that crosses it out
  const board = new THREE.Group(); board.position.set(0.3, 0.02, 0.28); board.rotation.set(-0.15, 0.12, -0.06);
  board.add(mesh(new THREE.BoxGeometry(0.98, 1.06, 0.04), mat(0xa8774a, { roughness: 0.7 })));
  const list = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.94), new THREE.MeshBasicMaterial({ map: resolutionTexture() }));
  list.position.set(0, -0.03, 0.022); board.add(list);
  board.add(mesh(new THREE.BoxGeometry(0.34, 0.1, 0.07), mat(0xc9c9c4, { metalness: 0.6, roughness: 0.3 }), { y: 0.51, z: 0.02 }));
  const strike = new THREE.Group(); strike.position.set(-0.42, -0.24, 0.03); strike.rotation.z = 0.32; board.add(strike);
  strike.add(new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.09).translate(0.43, 0, 0), new THREE.MeshBasicMaterial({ color: 0xd8202f })));
  holders.left.add(board); props.board = board;
  // a tall glass of green smoothie with a straw
  const smoothie = new THREE.Group(); smoothie.position.set(0.1, 0.18, 0.26);
  smoothie.add(mesh(new THREE.CylinderGeometry(0.155, 0.12, 0.4, 24), mat(0x6fae2e, { roughness: 0.55, emissive: 0x2c5210, emissiveIntensity: 0.35 }), { y: -0.02 }));
  smoothie.add(mesh(new THREE.CylinderGeometry(0.175, 0.13, 0.52, 24, 1, true), glassMat, { y: 0.02, shadow: false }));
  smoothie.add(mesh(new THREE.TorusGeometry(0.175, 0.014, 6, 24), mat(0xffffff, { roughness: 0.1 }), { y: 0.28, rx: Math.PI / 2, shadow: false }));
  smoothie.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.62, 10), mat(0xf5f5f2), { x: 0.06, y: 0.2, z: -0.02, rz: -0.22 }));
  for (const y of [0.1, 0.22, 0.34, 0.46]) smoothie.add(mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.05, 10), mat(0xe0457b), { x: 0.06 + (y - 0.2) * 0.22, y, z: -0.02, rz: -0.22, shadow: false }));
  for (const [sx, sy] of [[-0.09, 0.02], [0.03, -0.1], [0.08, 0.06], [-0.03, 0.1]]) smoothie.add(mesh(sphere(0.02, 6), mat(0x3f7318), { x: sx, y: sy, z: 0.14, shadow: false }));
  holders.left.add(smoothie); props.smoothie = smoothie;
  // a party popper, and a match for the fire under the pot
  const popper = new THREE.Group(); popper.position.set(0, 0.16, 0.08);
  popper.add(mesh(new THREE.CylinderGeometry(0.17, 0.09, 0.42, 20, 1, true), new THREE.MeshStandardMaterial({ map: partyTexture('#e0457b', '#ffd23f'), roughness: 0.6, side: THREE.DoubleSide }), {}));
  popper.add(mesh(new THREE.TorusGeometry(0.17, 0.02, 6, 20), mat(0xffd23f), { y: 0.21, rx: Math.PI / 2 }));
  holders.right.add(popper); props.popper = popper;
  const match = new THREE.Group(); match.position.set(0, 0.05, 0.12); match.rotation.x = 0.9;
  match.add(mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.46, 6), mat(0xe2c48f), { y: 0.14 }));
  const flame = mesh(sphere(1, 10), new THREE.MeshBasicMaterial({ color: 0xffa51f }), { sx: 0.055, sy: 0.1, sz: 0.055, y: 0.44, shadow: false });
  flame.add(mesh(sphere(0.55, 8), new THREE.MeshBasicMaterial({ color: 0xfff2a8 }), { y: -0.3, z: 0.6, shadow: false })); match.add(flame);
  holders.right.add(match); props.match = match;
  // ---- January's Pongal props. The stream of coffee is placed by pose().
  const wood = mat(0xc98b4a, { roughness: 0.7 }), steelCup = mat(0xc9ced6, { metalness: 0.55, roughness: 0.25 }), coffeeMat = mat(0x6b3d1e, { roughness: 0.5 });
  const cup = (r0, r1, h, y = 0) => mesh(new THREE.CylinderGeometry(r0, r1, h, 24), steelCup, { y });
  const tumbler = new THREE.Group(); tumbler.position.set(0, 0.08, 0.12);
  tumbler.add(cup(0.13, 0.105, 0.28), mesh(new THREE.TorusGeometry(0.13, 0.02, 6, 24), steelCup, { y: 0.14, rx: Math.PI / 2 }), mesh(new THREE.CircleGeometry(0.115, 20), coffeeMat, { y: 0.141, rx: -Math.PI / 2, shadow: false }));
  holders.right.add(tumbler); props.tumbler = tumbler;
  const davara = new THREE.Group(); davara.position.set(0.02, 0.1, 0.16);
  davara.add(cup(0.21, 0.16, 0.15), mesh(new THREE.TorusGeometry(0.21, 0.022, 6, 24), steelCup, { y: 0.075, rx: Math.PI / 2 }), mesh(new THREE.CircleGeometry(0.19, 20), coffeeMat, { y: 0.077, rx: -Math.PI / 2, shadow: false }));
  holders.left.add(davara); props.davara = davara;
  const stream = new THREE.Group(); stream.add(mesh(new THREE.CylinderGeometry(0.03, 0.04, 1, 8), mat(0x8a5228, { roughness: 0.4 }), { shadow: false }));
  body.add(stream); props.stream = stream;
  const coffee = new THREE.Group(); coffee.position.set(0.1, 0.12, 0.24);   // the tumbler standing in its davara
  coffee.add(cup(0.21, 0.16, 0.13, -0.06), cup(0.135, 0.11, 0.3, 0.06), mesh(new THREE.TorusGeometry(0.21, 0.02, 6, 24), steelCup, { y: 0.005, rx: Math.PI / 2 }),
    mesh(new THREE.TorusGeometry(0.135, 0.018, 6, 24), steelCup, { y: 0.21, rx: Math.PI / 2 }), mesh(sphere(0.12, 14), mat(0xe9d3b0, { roughness: 0.9 }), { y: 0.2, sy: 0.35, shadow: false }));
  const coffeeSteam = [];
  for (let i = 0; i < 3; i++) {
    const puff = mesh(sphere(1, 10), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }), { sx: 0.07, sy: 0.1, sz: 0.07, shadow: false });
    coffee.add(puff); coffeeSteam.push(puff);
  }
  holders.left.add(coffee); props.coffee = coffee;
  const ladle = new THREE.Group();   // (this and the sugarcane go in whichever hand is the right one: pose() places them)
  ladle.add(mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.85, 8), wood, { y: -0.12 }), mesh(sphere(0.055, 10), wood, { y: 0.31 }));   // (its bowl is down in the pot)
  body.add(ladle); props.ladle = ladle;
  const bowl = new THREE.Group(); bowl.position.set(0.12, 0.12, 0.24);   // sweet pongal: golden rice, cashews and raisins
  bowl.add(cup(0.27, 0.15, 0.17), mesh(new THREE.TorusGeometry(0.27, 0.022, 6, 24), steelCup, { y: 0.085, rx: Math.PI / 2 }), mesh(sphere(0.24, 18), mat(0xe0a02c, { roughness: 0.85 }), { y: 0.08, sy: 0.5 }));
  for (const [bx, bz, c] of [[-0.1, 0.1, 0xf6e3b8], [0.08, 0.13, 0x5a2f1a], [0, 0.02, 0xf6e3b8], [0.12, -0.02, 0xf6e3b8], [-0.04, 0.17, 0x5a2f1a]]) bowl.add(mesh(sphere(0.04, 8), mat(c), { x: bx, y: 0.19 - (bx * bx + bz * bz) * 2, z: bz, sx: 1.4, shadow: false }));
  holders.left.add(bowl); props.bowl = bowl;
  const cane = new THREE.Group();   // a tall stick of sugarcane
  for (let i = 0; i < 6; i++) {
    cane.add(mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.36, 12), mat(i % 2 ? 0x8a4a78 : 0x7a3f6c, { roughness: 0.5 }), { y: -0.95 + i * 0.39 }));
    cane.add(mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.045, 12), mat(0xd9c98a), { y: -0.76 + i * 0.39 }));
  }
  for (const [rz, len] of [[0.75, 0.75], [-0.65, 0.8], [0.25, 0.95], [-0.2, 0.9], [1.25, 0.5], [-1.15, 0.5]]) {
    const leaf = new THREE.Group(); leaf.position.y = 1.3; leaf.rotation.z = rz; cane.add(leaf);
    leaf.add(mesh(new THREE.ConeGeometry(0.075, len, 6), mat(0x4f9a35, { roughness: 0.7 }), { y: len / 2, sz: 0.35 }));
  }
  body.add(cane); props.cane = cane;
  for (const p of Object.values(props)) { p.scale.setScalar(0.001); p.visible = false; }

  // ---- head
  const neck = mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.2, 16), skinMat, { y: 2.12 });
  body.add(neck);
  // a laptop that appears in front of him while he works on an answer
  const laptop = new THREE.Group(); laptop.position.set(0, 1.38, 0.8); laptop.scale.setScalar(0.001); body.add(laptop);
  const shell = mat(0xb9bcc2, { metalness: 0.7, roughness: 0.3 });
  laptop.add(mesh(new THREE.BoxGeometry(0.78, 0.035, 0.5), shell));
  const lid = new THREE.Group(); lid.position.set(0, 0.02, 0.25); lid.rotation.x = 0.35; laptop.add(lid);
  lid.add(mesh(new THREE.BoxGeometry(0.78, 0.5, 0.03), shell, { y: 0.25 }));
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.42), new THREE.MeshBasicMaterial({ map: codeTexture() }));
  screen.position.set(0, 0.25, -0.017); screen.rotation.y = Math.PI; lid.add(screen);

  const head = new THREE.Group(); head.position.y = 2.8; head.scale.setScalar(0.88); body.add(head);
  head.add(mesh(sphere(0.78, 64), skinMat, { sx: 1, sy: 0.96, sz: 0.94 }));
  const cheekMat = mat(C.cheek, { roughness: 0.9, transparent: true, opacity: 0.45 });
  for (const side of [-1, 1]) {
    head.add(mesh(sphere(1), skinMat, { sx: 0.13, sy: 0.18, sz: 0.09, x: side * 0.76, y: -0.04 }));
    head.add(mesh(sphere(1), cheekMat, { sx: 0.13, sy: 0.07, sz: 0.04, x: side * 0.4, y: -0.22, z: 0.63, shadow: false }));
  }
  head.add(mesh(sphere(1), skinMat, { sx: 0.07, sy: 0.06, sz: 0.06, y: -0.08, z: 0.74 }));   // nose

  // eyes: big and green, with a highlight; blink by scaling the eye group
  const eyes = [];
  for (const side of [-1, 1]) {
    const eye = new THREE.Group(); eye.position.set(side * 0.27, 0.06, 0.62); eye.rotation.y = side * 0.22; head.add(eye);
    eye.add(mesh(sphere(1), mat(C.eyeWhite, { roughness: 0.25 }), { sx: 0.17, sy: 0.2, sz: 0.1, shadow: false }));
    const look = new THREE.Group(); eye.add(look);   // iris, pupil and highlight move together when he looks around
    look.add(mesh(sphere(1), mat(C.iris, { roughness: 0.2 }), { sx: 0.11, sy: 0.13, sz: 0.05, z: 0.07, shadow: false }));
    look.add(mesh(sphere(1), mat(C.pupil, { roughness: 0.2 }), { sx: 0.06, sy: 0.075, sz: 0.03, z: 0.1, shadow: false }));
    look.add(mesh(sphere(1), mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.6 }), { sx: 0.03, sy: 0.03, sz: 0.02, x: 0.035, y: 0.05, z: 0.12, shadow: false }));
    const brow = mesh(capsule(0.03, 0.18), mat(C.brow), { x: side * 0.27, y: 0.33, z: 0.66, rz: Math.PI / 2 - side * 0.08, shadow: false });
    head.add(brow);
    eyes.push({ eye, look, brow, side });
  }

  // glasses: thin dark round frames
  // (in their own group, so they can go askew when he is startled)
  const frame = mat(0x23262b, { roughness: 0.35, metalness: 0.3 });
  const glasses = new THREE.Group(); glasses.position.set(0, 0.07, 0.75); head.add(glasses);
  for (const side of [-1, 1]) {
    glasses.add(mesh(new THREE.TorusGeometry(0.225, 0.02, 10, 40), frame, { x: side * 0.27, y: -0.01, z: -0.02, ry: side * 0.22, shadow: false }));
    glasses.add(mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.7, 8), frame, { x: side * 0.63, y: 0.01, z: -0.37, rx: Math.PI / 2, shadow: false }));
  }
  glasses.add(mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.12, 8), frame, { y: 0.01, z: 0.04, rz: Math.PI / 2, shadow: false }));

  // mouth: a smile that can open while talking
  const mouth = new THREE.Group(); mouth.position.set(0.04, -0.3, 0.68); head.add(mouth);
  const smile = mesh(new THREE.TorusGeometry(0.1, 0.022, 8, 24, Math.PI), mat(C.mouth), { rz: Math.PI, rx: -0.2, shadow: false });
  mouth.add(smile);
  const open = mesh(sphere(1), mat(C.mouth, { roughness: 0.4 }), { sx: 0.09, sy: 0.07, sz: 0.04, y: -0.05, shadow: false });
  open.add(mesh(sphere(1), mat(C.tongue), { sx: 0.6, sy: 0.4, sz: 0.5, y: -0.4, z: 0.3, shadow: false }));
  open.visible = false; mouth.add(open);

  // hair: tousled chestnut, swept to one side, covering the tops of the ears
  const hairMat = mat(C.hair, { roughness: 0.7 }), hairDarkMat = mat(C.hairDark, { roughness: 0.75 });
  head.add(mesh(sphere(0.8, 48), hairMat, { sx: 1.04, sy: 0.82, sz: 0.98, y: 0.2, z: -0.05 }));
  const tufts = [
    [-0.45, 0.62, 0.32, 0.26, -0.5], [-0.15, 0.72, 0.42, 0.28, -0.25], [0.18, 0.7, 0.42, 0.26, 0.1], [0.45, 0.6, 0.3, 0.24, 0.4],
    [-0.62, 0.35, 0.3, 0.22, -0.9], [0.66, 0.32, 0.26, 0.22, 0.9], [0.0, 0.82, 0.0, 0.3, 0], [-0.3, 0.75, -0.3, 0.28, -0.3], [0.3, 0.74, -0.32, 0.28, 0.3],
  ];
  for (const [x, y, z, r, rz] of tufts) head.add(mesh(sphere(1), hairMat, { sx: r, sy: r * 0.8, sz: r, x, y, z, rz }));
  // the fringe, swept to his right with loose locks over the forehead
  for (const [x, y, z, rz, s] of [[-0.32, 0.5, 0.58, 0.9, 1], [-0.08, 0.52, 0.64, 0.7, 1.1], [0.16, 0.5, 0.62, 0.5, 0.9], [0.36, 0.44, 0.55, 0.3, 0.8]]) {
    head.add(mesh(new THREE.ConeGeometry(0.11 * s, 0.42 * s, 16), hairDarkMat, { x, y, z, rz: Math.PI / 2 + rz, rx: 0.5 }));
  }

  // headset with a fold-down visor
  const hsMat = mat(C.headset, { roughness: 0.35, metalness: 0.2 });
  head.add(mesh(new THREE.TorusGeometry(0.86, 0.045, 12, 48, Math.PI), hsMat, { y: 0.02, z: -0.05 }));
  for (const side of [-1, 1]) head.add(mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.12, 28), hsMat, { x: side * 0.86, y: 0.02, z: -0.05, rz: Math.PI / 2 }));
  const visorPivot = new THREE.Group(); visorPivot.position.set(0, 0.02, -0.05); head.add(visorPivot);
  const visorMat = new THREE.MeshStandardMaterial({ color: 0x9ff5a6, emissive: C.visorGlow, emissiveIntensity: 0.0, transparent: true, opacity: 0.35, roughness: 0.1, metalness: 0.1, side: THREE.DoubleSide });
  const visor = mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.22, 48, 1, true, -1.15, 2.3), visorMat, { y: 0.06, shadow: false });
  visorPivot.add(visor);
  const dots = [];
  for (let i = -1; i <= 1; i++) {
    const d = mesh(sphere(1, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 }), { sx: 0.03, sy: 0.03, sz: 0.01, x: i * 0.16, y: 0.06, z: 0.9, shadow: false });
    visorPivot.add(d); dots.push(d);
  }

  // ---- the Christmas outfit (shown in December, see setOutfit): a soft felt Santa hat whose tip flops over,
  // a chunky knitted scarf, and knitted mittens. He keeps his own jacket.
  const xmas = {};
  const feltMat = mat(0xffffff, { roughness: 1, map: feltTexture() });
  const furMat = mat(0xf7f3ea, { roughness: 1 });
  const hat = new THREE.Group(); hat.position.set(0, 0.56, -0.05); hat.rotation.set(-0.2, 0, 0.12); head.add(hat);
  // the crown: a soft tapering tube that sits over his hair, and the floppy tip that hangs to one side
  hat.add(mesh(taperedTube([[0, -0.02, 0], [0, 0.25, -0.02], [0.03, 0.5, -0.05]], 0.7, 0.33, 1.1), feltMat, {}));
  const hatTip = new THREE.Group(); hatTip.position.set(0.03, 0.48, -0.05); hatTip.rotation.z = -0.1; hat.add(hatTip);
  hatTip.add(mesh(sphere(0.33, 24), feltMat, { sy: 0.6 }));   // (hides the joint)
  hatTip.add(mesh(taperedTube([[0, 0, 0], [0.08, 0.26, -0.02], [0.32, 0.42, -0.05], [0.6, 0.32, -0.08], [0.78, 0.04, -0.1]], 0.32, 0.06, 1.3), feltMat, {}));
  const R = seeded(31);
  for (let i = 0; i < 34; i++) {   // the fur brim: lots of soft clumps, not a smooth ring
    const a = (i / 34) * Math.PI * 2, r = 0.69 + (R() - 0.5) * 0.04;
    hat.add(mesh(sphere(0.115 + R() * 0.05, 12), furMat, { x: Math.cos(a) * r, y: 0.02 + (R() - 0.5) * 0.06, z: Math.sin(a) * r, sx: 1.2, sy: 0.9 + R() * 0.3 }));
  }
  const pom = new THREE.Group(); pom.position.set(0.79, -0.04, -0.1); hatTip.add(pom);
  for (let i = 0; i < 14; i++) {   // the pom-pom: a fluffy cluster
    const u = R() * 2 - 1, a = R() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    pom.add(mesh(sphere(0.07 + R() * 0.03, 10), furMat, { x: Math.cos(a) * s * 0.1, y: u * 0.1, z: Math.sin(a) * s * 0.1 }));
  }
  pom.add(mesh(sphere(0.12, 14), furMat, {}));
  xmas.hat = hat; xmas.hatTip = hatTip;

  // the scarf: a thick knitted loop round his neck and one long end with a fringe
  const knitMat = mat(0xffffff, { roughness: 1, map: knitTexture('#9b2b2c', '#b8423f', '#7a2022', 3, 1) });
  const scarf = new THREE.Group(); body.add(scarf);
  scarf.add(mesh(new THREE.TorusGeometry(0.29, 0.12, 14, 36), knitMat, { y: 2.06, z: 0.02, rx: Math.PI / 2.15, sy: 1.05 }));
  scarf.add(mesh(new THREE.TorusGeometry(0.27, 0.09, 12, 36), knitMat, { y: 1.97, z: 0.05, rx: Math.PI / 1.95, rz: 0.2 }));
  const tails = [];
  const endMat = mat(0xffffff, { roughness: 1, map: knitTexture('#9b2b2c', '#b8423f', '#7a2022', 1, 3, true) });
  for (const [x, len, rz] of [[0.15, 0.7, 0.1], [0.0, 0.5, -0.08]]) {
    const pivot = new THREE.Group(); pivot.position.set(x, 1.98, 0.44); pivot.rotation.z = rz; scarf.add(pivot);
    pivot.add(mesh(new THREE.BoxGeometry(0.2, len, 0.07, 1, 6, 1), endMat, { y: -len / 2 }));
    const fringeMat = mat(0x9b2b2c, { roughness: 1 });
    for (let i = 0; i < 6; i++) pivot.add(mesh(new THREE.CylinderGeometry(0.011, 0.008, 0.09, 4), fringeMat, { x: -0.085 + i * 0.034, y: -len - 0.04, rz: (R() - 0.5) * 0.3, shadow: false }));
    tails.push({ pivot, rz });
  }
  xmas.scarf = scarf; xmas.tails = tails;

  // knitted mittens, with a ribbed cuff over his jacket sleeve
  xmas.mitten = mat(0xffffff, { roughness: 1, map: knitTexture('#a53233', '#c04a45', '#7f2224', 2, 2) });
  const cuffMat = mat(0xffffff, { roughness: 1, map: knitTexture('#f1ebe0', '#ffffff', '#d9cfbf', 1, 4) });
  xmas.cuffs = [];
  for (const side of ['left', 'right']) {
    const cuff = mesh(new THREE.CylinderGeometry(0.15, 0.14, 0.1, 18, 1, true), cuffMat, { y: -0.32 });
    cuff.material.side = THREE.DoubleSide;
    arms[side].elbow.add(cuff); xmas.cuffs.push(cuff);
  }
  for (const part of [hat, scarf, ...xmas.cuffs]) part.visible = false;

  // ---- New Year (see setOutfit): a party hat, then a gym headband and wristbands; and the soot of a burnt pot
  const newyear = {};
  const partyHat = new THREE.Group(); partyHat.position.set(0.14, 0.92, 0.06); partyHat.rotation.set(0.08, 0, -0.24); head.add(partyHat);
  partyHat.add(mesh(new THREE.ConeGeometry(0.4, 0.88, 28, 1, true), new THREE.MeshStandardMaterial({ map: partyTexture('#2f55d4', '#ffd23f'), roughness: 0.6 }), { y: 0.44 }));
  const PR = seeded(12), tinsel = mat(0xffd23f, { roughness: 0.5, emissive: 0x6a4a00, emissiveIntensity: 0.3 });
  for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2; partyHat.add(mesh(sphere(0.055 + PR() * 0.025, 8), tinsel, { x: Math.cos(a) * 0.4, y: 0.02 + (PR() - 0.5) * 0.05, z: Math.sin(a) * 0.4 })); }
  for (let i = 0; i < 12; i++) { const u = PR() * 2 - 1, a = PR() * Math.PI * 2, r = Math.sqrt(1 - u * u); partyHat.add(mesh(sphere(0.055 + PR() * 0.025, 8), tinsel, { x: Math.cos(a) * r * 0.09, y: 0.9 + u * 0.09, z: Math.sin(a) * r * 0.09 })); }
  partyHat.scale.setScalar(1.15);
  newyear.partyHat = partyHat;
  const terry = new THREE.MeshStandardMaterial({ map: headbandTexture(), roughness: 1, side: THREE.DoubleSide });
  const headband = new THREE.Group(); headband.position.set(0, 0.4, -0.03); headband.rotation.x = -0.1; head.add(headband);
  headband.add(mesh(new THREE.CylinderGeometry(0.88, 0.915, 0.21, 48, 1, true), terry, {}));
  for (const [y, r] of [[0.105, 0.88], [-0.105, 0.915]]) headband.add(mesh(new THREE.TorusGeometry(r, 0.022, 6, 48), mat(0xe8482f, { roughness: 1 }), { y, rx: Math.PI / 2 }));
  newyear.headband = headband; newyear.bands = [];
  for (const side of ['left', 'right']) {
    const band = mesh(new THREE.CylinderGeometry(0.16, 0.155, 0.15, 18, 1, true), terry, { y: -0.27 });
    arms[side].elbow.add(band); newyear.bands.push(band);
  }
  for (const part of [partyHat, headband, ...newyear.bands]) part.visible = false;
  // ---- January's Pongal outfit: a cream cloth with a gold border over one shoulder, and a garland of marigolds
  const pongal = [];
  const shawl = new THREE.Mesh(ribbon([[-0.3, -0.56, 0.43], [-0.31, -0.3, 0.47], [-0.32, 0.02, 0.48], [-0.33, 0.32, 0.4], [-0.35, 0.56, 0.18], [-0.36, 0.63, -0.04], [-0.35, 0.5, -0.27], [-0.33, 0.2, -0.43], [-0.32, -0.2, -0.46]], 0.38),
    new THREE.MeshStandardMaterial({ map: shawlTexture(), roughness: 0.85, side: THREE.DoubleSide }));
  torso.add(shawl); pongal.push(shawl);
  // (one object for all the flowers: 34 separate ones would each be drawn on their own, for three weeks)
  const garland = new THREE.Group(), GR = seeded(41), spot = new THREE.Object3D(), flower = new THREE.Color();
  const flowers = new THREE.InstancedMesh(sphere(1, 10), mat(0xffffff, { roughness: 0.95 }), 34); garland.add(flowers);
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2, low = (1 + Math.cos(a)) / 2;   // low: 1 at the front of his chest, 0 behind his neck
    const r = 0.085 + GR() * 0.012;
    spot.position.set(Math.sin(a) * 0.37, 0.52 - Math.pow(low, 0.85) * 0.8, -0.24 + Math.pow(low, 0.45) * 0.74); spot.scale.set(r, r, r * 0.8); spot.updateMatrix();
    flowers.setMatrixAt(i, spot.matrix); flowers.setColorAt(i, flower.set(i % 2 ? 0xf58a10 : 0xffc322));
  }
  garland.add(mesh(sphere(0.12, 12), mat(0xc8242b, { roughness: 0.95 }), { y: -0.4, z: 0.5, sz: 0.7 }), mesh(sphere(0.07, 10), mat(0xfdf6e6), { y: -0.53, z: 0.49, sz: 0.7 }));
  torso.add(garland); pongal.push(garland);
  for (const part of pongal) part.visible = false;
  const soot = new THREE.Group(), sootMat = new THREE.MeshBasicMaterial({ color: 0x1b1816, transparent: true, opacity: 0.82 });
  for (const [x, y, z, sx, sy] of [[-0.42, -0.16, 0.64, 0.2, 0.13], [0.45, -0.12, 0.62, 0.17, 0.14], [0.12, -0.44, 0.63, 0.24, 0.1], [-0.16, 0.36, 0.7, 0.2, 0.09],
    [0.3, 0.38, 0.66, 0.15, 0.09], [0, -0.1, 0.78, 0.09, 0.07], [-0.3, -0.46, 0.56, 0.12, 0.09]]) {
    soot.add(mesh(sphere(1, 14), sootMat, { x, y, z, sx, sy, sz: 0.05, rx: -y * 0.9, ry: x * 0.9, shadow: false }));
  }
  soot.scale.setScalar(0.001); soot.visible = false; head.add(soot); props.soot = soot;

  return { root, body, torso, head, neck, arms, legs, eyes, glasses, mouth, smile, open, visorPivot, visorMat, dots, laptop, holders, props, water, steam,
    cocoaSteam, coffeeSteam, xmas, newyear, pongal, ladduBall, strike, flame, hands, skinMat, jacketMat, darkMat, logo, cheekMat };
}

/** A small seeded random number generator (the same fluffy clumps every time). */
function seeded(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A soft tube along points, r0 thick at the start tapering to r1 (pow shapes the taper): the felt of the Santa hat. */
function taperedTube(points, r0, r1, pow = 1) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const T = 20, S = Math.max(10, Math.round(22 * detail));
  const geo = new THREE.TubeGeometry(curve, T, 1, S, false), pos = geo.attributes.position, P = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= T; i++) {
    const u = i / T, r = r1 + (r0 - r1) * Math.pow(1 - u, pow);
    curve.getPointAt(u, P);
    for (let j = 0; j <= S; j++) {
      const k = i * (S + 1) + j;
      v.fromBufferAttribute(pos, k).sub(P).multiplyScalar(r).add(P);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/** Red felt with a faint fibrous grain. */
function feltTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), R = seeded(5);
  g.fillStyle = '#b02a2e'; g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 420; i++) {
    g.fillStyle = R() < 0.5 ? 'rgba(255, 190, 180, 0.10)' : 'rgba(60, 0, 10, 0.12)';
    g.fillRect(R() * 64, R() * 64, 1 + R() * 2, 1);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3);
  return t;
}

/** Knitted wool: rows of V stitches; stripes adds two cream rows near one end (a scarf end). */
function knitTexture(base, light, dark, repX = 1, repY = 1, stripes = false) {
  const c = document.createElement('canvas'); c.width = 64; c.height = stripes ? 128 : 64;
  const g = c.getContext('2d');
  g.fillStyle = dark; g.fillRect(0, 0, c.width, c.height);
  for (let y = 0; y < c.height; y += 8) {
    const row = y / 8, cream = stripes && (row === 10 || row === 11 || row === 13);
    for (let x = 0; x < 64; x += 8) {
      g.strokeStyle = cream ? '#efe6d6' : base; g.lineWidth = 3.4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x + 1.6, y + 1.2); g.lineTo(x + 4, y + 7); g.lineTo(x + 6.4, y + 1.2); g.stroke();
      g.strokeStyle = cream ? '#fffaf0' : light; g.lineWidth = 1.1;
      g.beginPath(); g.moveTo(x + 1.8, y + 1.6); g.lineTo(x + 3.6, y + 5.6); g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repX, repY);
  return t;
}

/** Shiny party paper: slanting stripes and dots (the party hat, the popper). */
function partyTexture(base, light) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = light; g.lineWidth = 11;
  for (let x = -128; x < 256; x += 43) { g.beginPath(); g.moveTo(x, 128); g.lineTo(x + 90, 0); g.stroke(); }
  g.fillStyle = '#ffffff';
  for (let x = -128; x < 256; x += 43) for (const u of [0.2, 0.55, 0.9]) { g.beginPath(); g.arc(x + 21 + 90 * u, 128 - 128 * u, 5, 0, Math.PI * 2); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping; t.repeat.set(2, 1);
  return t;
}

/** A strip of cloth, `wide` across (in x), laid along the points. */
function ribbon(points, wide) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), n = 26, pos = [], uv = [], index = [], P = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    curve.getPointAt(i / n, P);
    for (const side of [0, 0.5, 1]) { pos.push(P.x + (side - 0.5) * wide, P.y + (side === 0.5 ? 0.012 : 0), P.z + (side === 0.5 ? 0.02 * Math.sign(P.z) : 0)); uv.push(side, i / n); }
    if (i < n) for (const k of [0, 1]) { const a = i * 3 + k; index.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index); geo.computeVertexNormals();
  return geo;
}

/** Cream cotton with a broad gold border along both sides and across the ends. */
function shawlTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#fbf4e0'; g.fillRect(0, 0, 64, 256);
  g.fillStyle = '#d99a1c'; g.fillRect(0, 0, 13, 256); g.fillRect(51, 0, 13, 256); g.fillRect(0, 0, 64, 20); g.fillRect(0, 236, 64, 20);
  g.fillStyle = '#ffd766'; g.fillRect(4, 0, 4, 256); g.fillRect(56, 0, 4, 256); g.fillRect(0, 7, 64, 5); g.fillRect(0, 244, 64, 5);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Towelling, orange-red with two white stripes. */
function headbandTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 32;
  const g = c.getContext('2d'), R = seeded(9);
  g.fillStyle = '#e8482f'; g.fillRect(0, 0, 128, 32);
  g.fillStyle = '#fdf8ee'; g.fillRect(0, 9, 128, 5); g.fillRect(0, 18, 128, 5);
  for (let i = 0; i < 500; i++) { g.fillStyle = R() < 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(70,0,0,0.12)'; g.fillRect(R() * 128, R() * 32, 1.5, 1.5); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping; t.repeat.set(3, 1);
  return t;
}

/** His resolution for the year, in big letters: on screen the sheet is only some 30 px wide. */
function resolutionTexture() {
  const c = document.createElement('canvas'); c.width = 192; c.height = 200;
  const g = c.getContext('2d');
  g.fillStyle = '#fffdf4'; g.fillRect(0, 0, 192, 200);
  g.fillStyle = '#2f55d4'; g.fillRect(0, 0, 192, 34);
  g.fillStyle = '#ffffff'; g.font = '800 26px "Segoe UI", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('MY YEAR', 96, 19);
  g.fillStyle = '#1f1c19'; g.font = '900 74px "Segoe UI", sans-serif';
  g.fillText('GET', 96, 82); g.fillText('FIT!', 96, 152);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// lite: for the pet window, which renders in software (no GPU): no real-time shadows, lower pixel density,
// and at most `fps` frames a second.
// frameHeight: the height in CSS px that he is framed in, at the bottom of the canvas; a taller canvas only adds room
// above him (for the Santa hat), without making him smaller.
export function createBen(canvas, { orbit = false, zoom = 1, lite = false, fps = 60, frameHeight = 0 } = {}) {
  detail = lite ? 0.45 : 1;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !lite, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(lite ? 1.5 : 2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = !lite;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
  camera.position.set(0, 2.2, 10.5);
  camera.lookAt(0, 1.85, 0);
  camera.zoom = zoom; camera.updateProjectionMatrix();

  // soft studio lighting: sky/ground fill, a warm key with soft shadows, a cool rim from behind
  scene.add(new THREE.HemisphereLight(0xffffff, 0xc9b9a6, 1.1));
  const key = new THREE.DirectionalLight(0xfff2e2, 2.2);
  key.position.set(3, 6, 5); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 6;
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 5, bottom: -1, near: 1, far: 20 });
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xcfe3ff, 1.4); rim.position.set(-4, 4, -5); scene.add(rim);
  const front = new THREE.DirectionalLight(0xffffff, 0.5); front.position.set(0, 2, 8); scene.add(front);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: softShadowTexture(), transparent: true, depthWrite: false }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = 0.0; scene.add(ground);

  const ben = buildBen();
  scene.add(ben.root);

  let state = 'idle', since = performance.now(), nextBlink = 1500, talkLevel = 0, dragYaw = 0, dragging = false, lastX = 0;
  let night = false, facing = 1, speaking = false, lookX = 0, lookY = 0, eyeX = 0, eyeY = 0, rTilt = 0, glassesZ = 0, waterLevel = 1;
  const propScale = {};
  const vHandL = new THREE.Vector3(), vHandR = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  let viewW = 120, viewH = 150;   // the canvas in CSS px
  const qBody = new THREE.Quaternion(), qParent = new THREE.Quaternion(), qTilt = new THREE.Quaternion(), eTilt = new THREE.Euler();
  // States where his eyes (and a little of his head) follow the mouse pointer.
  const NIGHT_MUG = new Set(['idle', 'talk', 'wave', 'quiet', 'sit', 'look']);
  const LOOKERS = new Set(['idle', 'sleepy', 'listen', 'sit', 'water', 'watch', 'happy', 'quiet', 'talk', 'hang', 'hangwave', 'cocoa']);
  // Seasons: which way he turns, and when a hat bobs and the scarf flaps.
  const FACE_WAY = new Set(['push', 'lift', 'carrot', 'tophat', 'throw', 'sled', 'skate', 'light', 'peer', 'tug']);
  const HALF_WAY = new Set(['scoop', 'pat', 'stir', 'stroke', 'ride']);
  const WINDY = new Set(['held', 'fly', 'sled', 'drop', 'dive', 'hang', 'run', 'skate', 'spin']);
  const MOVING_XMAS = new Set(['walk', 'jacks', 'dance', 'wave', 'push', 'laugh', 'shake', 'startle', 'happy', 'kick', 'popper', 'cheer']);
  // What he wears: 'christmas', 'party', 'gym', 'pongal' or null (his own clothes); and what is in his late-night mug.
  let outfit = null, cup = null, tipA = 0, tipV = 0, lastBodyY = 0, bandDown = 0, ropeTurn = 0, eaten = 0;
  function applyOutfit(name) {
    outfit = name;
    const x = ben.xmas, n = ben.newyear, xmas = name === 'christmas';
    x.hat.visible = xmas; x.scarf.visible = xmas;
    for (const c of x.cuffs) c.visible = xmas;
    for (const h of ben.hands) h.material = xmas ? x.mitten : ben.skinMat;
    ben.cheekMat.opacity = xmas ? 0.6 : 0.45;   // a little rosy from the cold
    n.partyHat.visible = name === 'party';
    n.headband.visible = name === 'gym';
    for (const b of n.bands) b.visible = name === 'gym';
    for (const part of ben.pongal) part.visible = name === 'pongal';
  }
  /** That did not taste good: eyes screwed up, tongue out, a shudder. */
  function yuck(target, t) {
    target.eyesOpen = 0.05; target.browY = -0.06; target.mouthOpen = 0.65; target.headX = -0.06;
    target.headY = Math.sin(t / 55) * 0.22; target.bodyRotZ = Math.sin(t / 45) * 0.03;
  }
  const ease01 = (p) => (p < 0 ? 0 : p > 1 ? 1 : p * p * (3 - 2 * p));
  if (orbit) {
    canvas.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; });
    addEventListener('pointerup', () => { dragging = false; });
    addEventListener('pointermove', (e) => { if (dragging) { dragYaw += (e.clientX - lastX) * 0.01; lastX = e.clientX; } });
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    viewW = w; viewH = h;
    if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false);
      const fh = frameHeight && frameHeight < h ? frameHeight : h;
      camera.aspect = w / fh;
      if (fh < h) camera.setViewOffset(w, fh, 0, fh - h, w, h); else camera.clearViewOffset();
      camera.updateProjectionMatrix();
    }
  }

  const lerp = (a, b, t) => a + (b - a) * t;
  function pose(dt, t) {
    if (state === 'manual') return;              // for tuning poses by hand
    const k = 1 - Math.pow(0.001, dt);           // smoothing that is frame-rate independent
    const s = (t - since) / 1000;
    const L = ben.arms.left, R = ben.arms.right;
    const target = {
      bodyY: 0, bodyRotZ: 0, headX: 0, headZ: 0, headY: 0,
      lUpperX: 0, lUpperZ: -0.12, lElbowX: 0, lElbowZ: 0, rUpperX: 0, rUpperZ: 0.12, rElbowX: 0, rElbowZ: 0,
      visorDown: 0, glow: 0, eyesOpen: 1, browY: 0, lLegX: 0, rLegX: 0, lLegZ: 0, rLegZ: 0,
    };
    const breathe = Math.sin(t / 700) * 0.015;
    switch (state) {
      case 'idle':
        target.headZ = Math.sin(t / 1900) * 0.05; target.headY = Math.sin(t / 2600) * 0.12;
        break;
      case 'wave':
        target.bodyY = Math.max(0, Math.sin(Math.min(s, 0.5) * Math.PI * 2)) * 0.15;
        target.rUpperZ = 2.5; target.rUpperX = -0.2; target.rElbowX = 0; target.rElbowZ = 0.4 + Math.sin(t / 110) * 0.5;
        target.headZ = -0.1; target.browY = 0.03;
        break;
      case 'listen':
        target.visorDown = 1; target.glow = 1.1 + Math.sin(t / 220) * 0.25;
        target.lUpperZ = -2.4; target.lElbowZ = -1.2;                            // hand cupped by his ear
        target.headZ = 0.1; target.headY = -0.1;
        break;
      case 'think':
        // coding on his laptop: both hands typing, eyes on the screen
        target.laptop = 1;
        target.lUpperX = -0.75 + Math.sin(t / 90) * 0.04; target.lUpperZ = 0.1; target.lElbowX = -0.85;
        target.rUpperX = -0.75 + Math.sin(t / 90 + 2) * 0.04; target.rUpperZ = -0.1; target.rElbowX = -0.85;
        target.headX = 0.22; target.headY = Math.sin(t / 900) * 0.08; target.browY = -0.02;
        break;
      case 'talk':
        target.lUpperZ = -0.5 - Math.sin(t / 380) * 0.2; target.lElbowX = -0.9 - Math.sin(t / 300) * 0.3;
        target.rUpperZ = 0.35 + Math.sin(t / 420 + 1) * 0.15; target.rElbowX = -0.4;
        target.headZ = Math.sin(t / 600) * 0.06; target.headX = Math.sin(t / 330) * 0.04;
        break;
      case 'quiet':
        target.visorDown = 1; target.glow = 0.9;
        target.rUpperX = -1.75; target.rUpperY = -0.6; target.rUpperZ = -0.55; target.rElbowX = -2.05;  // hand up to his mouth: "shh"
        break;
      case 'held':
        // picked up: arms flung up, legs kicking, eyes wide
        target.lUpperZ = -2.7; target.rUpperZ = 2.7; target.lElbowZ = -0.3; target.rElbowZ = 0.3;
        target.lLegX = Math.sin(t / 120) * 0.55; target.rLegX = -Math.sin(t / 120) * 0.55;
        target.headX = -0.15; target.headZ = Math.sin(t / 260) * 0.1; target.browY = 0.06; target.eyesOpen = 1.25;
        break;
      case 'fly':
        // thrown: arms and legs spread like a starfish
        target.lUpperZ = -1.9; target.rUpperZ = 1.9; target.lLegZ = -0.45; target.rLegZ = 0.45;
        target.headX = -0.1; target.browY = 0.06; target.eyesOpen = 1.2;
        break;
      case 'dizzy':
        // a hard landing: head going round in circles, arms hanging loose
        target.headZ = Math.sin(t / 160) * 0.22; target.headX = Math.cos(t / 160) * 0.12;
        target.bodyRotZ = Math.sin(t / 320) * 0.06; target.eyesOpen = 0.35; target.browY = -0.03;
        target.lUpperZ = -0.35; target.rUpperZ = 0.35;
        break;
      case 'sleep':
        target.eyesOpen = 0.08; target.headX = 0.32; target.headZ = 0.1; target.bodyY = -0.02;
        target.lUpperZ = -0.25; target.rUpperZ = 0.25;
        break;

      // ---- coming and going
      case 'look':     // just come up: a quick look round
        target.headY = Math.sin(s * 4.2) * 0.55; target.browY = 0.03;
        break;
      case 'climb': {  // hand over hand on a rope that hangs in front of him
        const w = t / 150;
        target.lUpperX = -1.5 + Math.sin(w) * 0.3; target.lUpperZ = 0.45; target.lElbowX = -0.4 - Math.max(0, Math.sin(w)) * 0.7;
        target.rUpperX = -1.5 - Math.sin(w) * 0.3; target.rUpperZ = -0.45; target.rElbowX = -0.4 - Math.max(0, -Math.sin(w)) * 0.7;
        target.lLegX = -0.4; target.rLegX = -0.3; target.lLegZ = 0.12; target.rLegZ = -0.12;   // knees together round the rope
        target.headX = 0.1; target.browY = 0.03;
        break;
      }
      case 'float':    // drifting down under an umbrella (the page draws it), looking where he will land
        target.rUpperZ = 2.85; target.rElbowZ = 0.25; target.rUpperX = -0.1;
        target.lUpperZ = -0.5 + Math.sin(t / 700) * 0.1;
        target.lLegX = Math.sin(t / 600) * 0.25; target.rLegX = -Math.sin(t / 600) * 0.25;
        target.bodyRotZ = Math.sin(t / 900) * 0.05; target.headX = 0.15; target.eyesOpen = 0.85;
        break;
      case 'peek':     // leaning in round the edge of the screen, with a little wave
        target.bodyRotZ = 0.25; target.headZ = 0.2; target.headY = -0.25; target.browY = 0.05; target.eyesOpen = 1.15;
        target.lUpperZ = -2.3; target.lElbowZ = -0.6 + Math.sin(t / 120) * 0.35;
        break;
      case 'walk': case 'run': {
        const fast = state === 'run', w = t / (fast ? 80 : 150), a = fast ? 0.8 : 0.5;
        target.lLegX = Math.sin(w) * a; target.rLegX = -Math.sin(w) * a;
        target.lUpperX = -Math.sin(w) * a * 0.9; target.rUpperX = Math.sin(w) * a * 0.9;
        if (fast) { target.lElbowX = -1.1; target.rElbowX = -1.1; target.headX = 0.1; }
        target.bodyY = Math.abs(Math.sin(w)) * (fast ? 0.12 : 0.05);
        break;
      }

      // ---- reminders
      case 'water':    // holding out a glass of water, nodding: "drink up"
        target.glass = 1;
        target.rUpperX = -1.05; target.rUpperZ = -0.15; target.rElbowX = -0.55;
        target.lUpperZ = -0.2; target.lUpperX = -0.25; target.lElbowX = -0.5;   // other hand relaxed
        target.headX = Math.max(0, Math.sin(t / 260)) * 0.14 - 0.04; target.headZ = 0.08; target.browY = 0.03;
        break;
      case 'sip':      // he takes a sip too, then "ahh"
        target.glass = 1;
        if (s < 1.8) {
          target.rUpperX = -1.6; target.rUpperY = -0.5; target.rUpperZ = -0.45; target.rElbowX = -1.8;
          target.rTilt = 0.9 * Math.min(1, s / 0.6); target.headX = -0.22 * Math.min(1, s / 0.6); target.eyesOpen = 0.25;
        } else {
          target.rUpperX = -1.0; target.rUpperZ = -0.1; target.rElbowX = -0.5;
          target.mouthOpen = 0.6; target.browY = 0.04; target.eyesOpen = 0.2;
        }
        if (s > 1.0) target.waterLevel = 0.55;
        break;
      case 'stretch': {  // break time: arms up, leaning side to side, the odd yawn
        const lean = Math.sin(t / 1100), c = s % 6, yawn = c < 1.6 ? Math.sin(c / 1.6 * Math.PI) : 0;
        target.lUpperZ = -2.75 - lean * 0.1; target.rUpperZ = 2.75 - lean * 0.1; target.lElbowZ = -0.7; target.rElbowZ = 0.7;
        target.bodyRotZ = lean * 0.13; target.headZ = lean * 0.1;
        target.mouthOpen = yawn; target.eyesOpen = 0.45 - yawn * 0.3; target.headX = -yawn * 0.2;
        break;
      }
      case 'watch': {  // taps his watch, then points at you: "it's time"
        target.watch = 1;
        target.lUpperX = -0.6; target.lUpperZ = 0.35; target.lElbowX = -1.9;   // forearm up in front of him, watch showing
        if (s % 3.2 < 2) {
          target.rUpperX = -0.9; target.rUpperZ = -0.5; target.rElbowX = -1.3 + Math.max(0, Math.sin(t / 70)) * 0.25;
          target.headX = 0.2; target.headY = -0.2;
        } else {
          target.rUpperX = -1.5; target.rUpperZ = 0.3; target.rElbowX = -0.05; target.browY = 0.05;   // and points at you
        }
        break;
      }
      case 'clipboard': {  // ticking things off a checklist, looking up at you now and then
        target.clipboard = 1; target.pencil = 1;
        target.lUpperX = -0.95; target.lUpperZ = 0.2; target.lElbowX = -1.0;
        target.rUpperX = -0.95; target.rUpperZ = -0.35; target.rElbowX = -0.9 + (s % 1.4 < 0.5 ? Math.sin(t / 55) * 0.15 : 0);
        if (s % 4 > 2.6) { target.browY = 0.04; } else { target.headX = 0.18; target.headY = -0.12; }
        break;
      }
      case 'happy':    // thumbs up, with a hop
        target.thumb = 1;
        target.rUpperX = -0.55; target.rUpperZ = 0.45; target.rElbowX = -1.5;
        target.lUpperZ = -0.3;
        target.bodyY = s < 1.2 ? Math.abs(Math.sin(s * Math.PI * 2.5)) * 0.35 : 0;
        target.eyesOpen = 0.35; target.browY = 0.04; target.headZ = -0.08;
        break;

      // ---- in between
      case 'startle': {  // poked: a jump, arms out, glasses knocked askew
        const p = Math.max(0, Math.sin(Math.min(1, s / 0.55) * Math.PI));
        target.bodyY = p * 0.38; target.lUpperZ = -1.6; target.rUpperZ = 1.6; target.lElbowZ = -0.6; target.rElbowZ = 0.6;
        target.lLegX = p * 0.3; target.rLegX = -p * 0.3;
        target.eyesOpen = 1.35; target.browY = 0.08; target.mouthOpen = 0.5; target.glassesZ = 0.3;
        break;
      }
      case 'sit':      // sitting on the taskbar, swinging his feet
        target.bodyY = -0.82; target.lLegX = -1.45 + Math.sin(t / 380) * 0.18; target.rLegX = -1.45 - Math.sin(t / 380) * 0.18;
        target.lUpperZ = -0.55; target.rUpperZ = 0.55; target.lElbowX = -0.3; target.rElbowX = -0.3;
        target.headZ = Math.sin(t / 1700) * 0.06; target.headY = Math.sin(t / 2300) * 0.15;
        break;
      case 'yawn': {   // a big yawn and stretch (about two seconds)
        const p = Math.sin(Math.min(1, s / 2) * Math.PI);
        target.lUpperZ = -0.12 - p * 2.6; target.rUpperZ = 0.12 + p * 2.6; target.lElbowZ = -p * 0.6; target.rElbowZ = p * 0.6;
        target.mouthOpen = p; target.eyesOpen = 1 - p * 0.85; target.headX = -p * 0.25; target.bodyY = p * 0.04;
        break;
      }
      case 'sleepy': {   // late in the day: slower, heavy eyes, a mug of something warm, a yawn now and then
        target.mug = 1;
        const c = s % 10;
        target.lUpperX = -0.85; target.lUpperZ = 0.15; target.lElbowX = -1.15;
        if (c > 3 && c < 4.6) { target.lUpperX = -1.45; target.lElbowX = -1.75; target.headX = -0.1; target.eyesOpen = 0.2; }   // a sip
        else { target.eyesOpen = 0.55; target.headX = 0.08; }
        target.headZ = Math.sin(t / 2600) * 0.08;
        if (c > 7 && c < 9) {
          const y = Math.sin((c - 7) / 2 * Math.PI);
          target.mouthOpen = y; target.eyesOpen = 0.55 - y * 0.45;
          target.rUpperX = -y * 1.5; target.rUpperZ = 0.12 - y * 0.4; target.rElbowX = -y * 1.9;   // hand over his mouth
        }
        break;
      }
      case 'doze': {   // nodding off sitting on the taskbar (the page floats "z z z" over him)
        target.bodyY = -0.82; target.lLegX = -1.45; target.rLegX = -1.4;
        target.lUpperZ = -0.3; target.rUpperZ = 0.3; target.lElbowX = -0.4; target.rElbowX = -0.4;
        target.headX = 0.42 + Math.sin(t / 1500) * 0.06; target.headZ = 0.16; target.eyesOpen = 0.04; target.browY = -0.02;
        break;
      }

      // ---- on a rope (the page draws the rope)
      case 'hang':     // hanging from a rope above his head by both hands, legs dangling
        target.lUpperZ = -2.8; target.rUpperZ = 2.8; target.lElbowZ = -0.35; target.rElbowZ = 0.35;
        target.lLegX = Math.sin(t / 500) * 0.18; target.rLegX = Math.sin(t / 500 + 0.6) * 0.18;
        target.bodyRotZ = Math.sin(t / 700) * 0.04; target.browY = 0.03;
        break;
      case 'hangwave': // hanging by one hand and waving with the other
        target.lUpperZ = -2.95; target.lElbowZ = -0.15; target.bodyRotZ = 0.12;
        target.rUpperZ = 2.4; target.rUpperX = -0.2; target.rElbowZ = 0.4 + Math.sin(t / 110) * 0.5;
        target.lLegX = Math.sin(t / 450) * 0.25; target.rLegX = -Math.sin(t / 450) * 0.2; target.browY = 0.04;
        break;
      case 'slide':    // sliding down a rope: hands above, knees together round it
        target.lUpperZ = -2.85; target.rUpperZ = 2.85; target.lElbowZ = -0.3; target.rElbowZ = 0.3;
        target.lLegX = -0.3; target.rLegX = -0.2; target.lLegZ = 0.12; target.rLegZ = -0.12;
        target.eyesOpen = 1.15; target.browY = 0.05; target.mouthOpen = 0.35 + Math.sin(t / 90) * 0.1;
        break;
      case 'drop':     // let go on purpose: arms up, feet first
        target.lUpperZ = -2.6; target.rUpperZ = 2.6; target.lLegZ = -0.12; target.rLegZ = 0.12;
        target.eyesOpen = 1.2; target.browY = 0.06; target.mouthOpen = 0.35;
        break;
      case 'crouch':   // about to jump: knees bent, arms back, looking up
        target.bodyY = -0.3; target.lLegX = -0.6; target.rLegX = -0.6;
        target.lUpperX = 0.75; target.rUpperX = 0.75; target.headX = -0.2; target.browY = 0.04;
        break;

      // ---- things he does on the taskbar while he stays on screen
      case 'kick': {   // kicks a ball (the page draws it), arms out for balance
        const p = Math.sin(Math.min(1, s / 0.45) * Math.PI);
        target.rLegX = -1.15 * p; target.lLegX = 0.15 * p;
        target.lUpperZ = -0.5 - p * 0.5; target.rUpperZ = 0.4 + p * 0.3; target.lUpperX = 0.3 * p;
        target.headX = 0.15; target.browY = 0.03;
        break;
      }
      case 'read': {   // sitting with a book, turning a page now and then
        target.book = 1;
        target.bodyY = -0.82; target.lLegX = -1.45 + Math.sin(t / 900) * 0.08; target.rLegX = -1.45 - Math.sin(t / 900) * 0.08;
        target.lUpperX = -0.95; target.lUpperZ = 0.15; target.lElbowX = -0.85;
        target.rUpperX = -0.95; target.rUpperZ = -0.3; target.rElbowX = -0.85;
        const c = s % 4.5;
        if (c < 0.6) { const f = Math.sin(c / 0.6 * Math.PI); target.rUpperZ -= f * 0.35; target.rElbowX -= f * 0.3; }   // turns the page
        target.headX = 0.3; target.headY = Math.sin(t / 1400) * 0.06; target.eyesOpen = 0.75;
        break;
      }
      case 'jacks': {  // jumping jacks
        const ph = (s / 0.7) * Math.PI * 2, p = (1 - Math.cos(ph)) / 2;
        target.lUpperZ = -0.15 - p * 2.65; target.rUpperZ = 0.15 + p * 2.65;
        target.lLegZ = -p * 0.38; target.rLegZ = p * 0.38;
        target.bodyY = Math.abs(Math.sin(ph / 2)) * 0.16; target.browY = 0.02;
        break;
      }
      case 'dance': {
        const w = t / 240, a = Math.sin(w);
        target.bodyRotZ = a * 0.14; target.bodyY = Math.abs(a) * 0.08;
        target.lUpperZ = -1.25 - a * 0.75; target.rUpperZ = 1.25 - a * 0.75; target.lElbowZ = -0.6; target.rElbowZ = 0.6;
        target.lLegX = -Math.max(0, a) * 0.45; target.rLegX = -Math.max(0, -a) * 0.45;
        target.headZ = a * 0.16; target.eyesOpen = (s % 3) < 1.5 ? 0.3 : 1;
        break;
      }
      case 'plane': {  // folds a paper plane, throws it (the page flies it), shades his eyes to watch it go
        if (s < 1.6) {
          target.plane = 1;
          target.lUpperX = -1.0; target.lUpperZ = 0.45; target.lElbowX = -0.9 + Math.sin(t / 80) * 0.1;
          target.rUpperX = -1.0; target.rUpperZ = -0.45; target.rElbowX = -0.9 - Math.sin(t / 80) * 0.1;
          target.headX = 0.25;
        } else if (s < 1.9) {
          target.plane = 1; target.rUpperZ = 2.5; target.rUpperX = 0.3; target.rElbowZ = 0.5; target.lUpperZ = -0.6;   // wind up
        } else if (s < 2.3) {
          target.rUpperX = -1.5; target.rUpperZ = 0.2; target.rElbowX = -0.1; target.lUpperZ = -0.5;                  // and throw
        } else {
          target.rUpperX = -1.9; target.rUpperZ = -0.2; target.rElbowX = -1.6;                                         // watching it fly
          target.headX = -0.2; target.browY = 0.04;
        }
        break;
      }

      // ---- Christmas (the page draws the snow, the snowman, the sled and the ice)
      case 'scoop': {  // crouched, scooping snow together
        const w = Math.sin(t / 160);
        target.bodyY = -0.35; target.lLegX = -0.7; target.rLegX = -0.7;
        target.lUpperX = -1.3 + w * 0.25; target.rUpperX = -1.3 - w * 0.25; target.lUpperZ = 0.25; target.rUpperZ = -0.25;
        target.lElbowX = -0.3; target.rElbowX = -0.3; target.headX = 0.35; target.browY = 0.02;
        break;
      }
      case 'push': {   // rolling a big snowball along in front of him
        const w = t / 170;
        target.lLegX = Math.sin(w) * 0.45; target.rLegX = -Math.sin(w) * 0.45; target.bodyY = Math.abs(Math.sin(w)) * 0.04;
        target.lUpperX = -1.3; target.rUpperX = -1.3; target.lUpperZ = 0.2; target.rUpperZ = -0.2; target.lElbowX = -0.25; target.rElbowX = -0.25;
        target.headX = 0.15; target.browY = -0.01;
        break;
      }
      case 'pat': {    // packing a snowball between his hands
        const p = Math.sin(t / 110);
        target.snowball = 1;
        target.lUpperX = -0.95; target.lUpperZ = 0.45 + p * 0.08; target.lElbowX = -0.9;
        target.rUpperX = -0.95; target.rUpperZ = -0.45 - p * 0.08; target.rElbowX = -0.9;
        target.headX = 0.25;
        break;
      }
      case 'lift':     // lifting a snowball up onto the snowman
        target.snowball = 1;
        target.lUpperX = -2.0; target.lUpperZ = 0.3; target.lElbowX = -0.5; target.rUpperX = -2.0; target.rUpperZ = -0.3; target.rElbowX = -0.5;
        target.headX = -0.15; target.browY = 0.03;
        break;
      case 'carrot': case 'tophat': {   // reaching out to give the snowman his nose, then his hat
        const high = state === 'tophat';
        target[state] = 1;
        target.rUpperX = high ? -2.3 : -1.6; target.rUpperZ = -0.1; target.rElbowX = -0.25 - Math.max(0, Math.sin(s * 4)) * 0.2;
        target.lUpperZ = -0.3; target.headX = high ? -0.15 : 0.05; target.browY = 0.02;
        break;
      }
      case 'throw':    // winds up with a snowball and throws it (the page flies it)
        if (s < 0.45) {
          target.snowball = 1;
          target.rUpperZ = 2.4; target.rUpperX = 0.4; target.rElbowZ = 0.6; target.lUpperX = -1.0; target.lUpperZ = -0.3; target.headX = -0.05;
        } else {
          target.rUpperX = -1.5; target.rUpperZ = 0.1; target.rElbowX = -0.1; target.lUpperZ = -0.6; target.browY = 0.03;
        }
        break;
      case 'splat': {  // a snowball in the face
        const p = Math.min(1, s / 0.2);
        target.headX = -0.35 * p; target.lUpperZ = -1.4; target.rUpperZ = 1.4; target.lElbowZ = -0.5; target.rElbowZ = 0.5;
        target.eyesOpen = 0.08; target.mouthOpen = 0.6; target.glassesZ = 0.25; target.browY = 0.06; target.lLegX = 0.2;
        break;
      }
      case 'shake':    // shaking the snow off
        target.headY = Math.sin(t / 45) * 0.45; target.headZ = Math.sin(t / 60) * 0.12; target.bodyRotZ = Math.sin(t / 55) * 0.07;
        target.lUpperZ = -0.6 + Math.sin(t / 50) * 0.2; target.rUpperZ = 0.6 - Math.sin(t / 50) * 0.2; target.eyesOpen = 0.15; target.mouthOpen = 0.2;
        break;
      case 'laugh':
        target.bodyY = Math.abs(Math.sin(t / 120)) * 0.06; target.eyesOpen = 0.15; target.mouthOpen = 0.45 + Math.sin(t / 90) * 0.25;
        target.lUpperX = -0.6; target.lUpperZ = 0.4; target.lElbowX = -1.2; target.rUpperX = -0.6; target.rUpperZ = -0.4; target.rElbowX = -1.2;
        target.headX = -0.12; target.headZ = Math.sin(t / 200) * 0.08;
        break;
      case 'cocoa': {  // sitting with a mug of hot cocoa in both hands: blows on it, sips, "ahh"
        target.cocoa = 1;
        target.bodyY = -0.82; target.lLegX = -1.45 + Math.sin(t / 700) * 0.1; target.rLegX = -1.45 - Math.sin(t / 700) * 0.1;
        target.lUpperX = -0.85; target.lUpperZ = 0.15; target.lElbowX = -1.15; target.rUpperX = -0.85; target.rUpperZ = -0.35; target.rElbowX = -1.1;
        const c = s % 7;
        if (c > 2 && c < 3.2) { target.mouthOpen = 0.22; target.headX = 0.12; target.eyesOpen = 0.5; }                    // blows on it
        else if (c > 4 && c < 5.6) {                                                                                         // a sip
          target.lUpperX = -1.45; target.lElbowX = -1.75; target.rUpperX = -1.3; target.rElbowX = -1.6; target.headX = -0.1; target.eyesOpen = 0.2;
        } else if (c >= 5.6 && c < 6.6) { target.mouthOpen = 0.3; target.eyesOpen = 0.15; target.browY = 0.03; }             // ahh
        else { target.eyesOpen = 0.7; target.headX = 0.12; }
        break;
      }
      case 'sled':     // sitting on the sled, holding the rope, leaning back: wheee
        target.bodyY = -0.82; target.lLegX = -1.5; target.rLegX = -1.5;
        target.lUpperX = -1.0; target.rUpperX = -1.0; target.lUpperZ = 0.3; target.rUpperZ = -0.3; target.lElbowX = -0.5; target.rElbowX = -0.5;
        target.headX = -0.1; target.eyesOpen = 1.15; target.browY = 0.05; target.mouthOpen = 0.3 + Math.sin(t / 80) * 0.1;
        target.bodyRotZ = Math.sin(t / 40) * 0.02;
        break;
      case 'slip':     // down on his bottom (off the sled, or on the ice): legs up, arms back
        target.bodyY = -0.82; target.lLegX = -1.75; target.rLegX = -1.6; target.lUpperZ = -1.1; target.rUpperZ = 1.1; target.lUpperX = 0.5; target.rUpperX = 0.5;
        target.eyesOpen = 1.3; target.mouthOpen = 0.4; target.browY = 0.07; target.glassesZ = 0.2; target.headX = -0.1;
        break;
      case 'skate': {  // gliding on the ice, pushing off one foot then the other
        const a = Math.sin(t / 320);
        target.lLegZ = -Math.max(0, a) * 0.45; target.rLegZ = Math.max(0, -a) * 0.45; target.lLegX = 0.15 * a; target.rLegX = -0.15 * a;
        target.lUpperX = a * 0.6; target.rUpperX = -a * 0.6; target.lUpperZ = -0.5; target.rUpperZ = 0.5;
        target.bodyRotZ = a * 0.08; target.headX = 0.08; target.bodyY = -0.05; target.browY = 0.02;
        break;
      }
      case 'spin':     // a pirouette on the ice (the turning is done below)
        target.lUpperX = -0.6; target.lUpperZ = 0.3; target.lElbowX = -1.8; target.rUpperX = -0.6; target.rUpperZ = -0.3; target.rElbowX = -1.8;
        target.rLegX = 0.5; target.eyesOpen = 0.3; target.bodyY = 0.02;
        break;
      case 'dive':     // head first down into the snow
        target.lUpperZ = -2.9; target.rUpperZ = 2.9; target.lLegZ = -0.08; target.rLegZ = 0.08;
        target.eyesOpen = 0.2; target.mouthOpen = 0.3; target.bodyRotZ = -facing * 1.2;
        break;

      // ---- New Year
      case 'popper':   // tugs at a party popper, and up it goes (the page throws the confetti at 0.9 s)
        target.popper = 1;
        if (s < 0.9) {
          const tug = s > 0.35 ? Math.sin(t / 28) * 0.06 : 0;
          target.lUpperX = -1.0; target.lUpperZ = 0.5; target.lElbowX = -0.95 + tug; target.rUpperX = -1.05; target.rUpperZ = -0.4; target.rElbowX = -1.0 - tug;
          target.eyesOpen = 0.35; target.browY = -0.02; target.bodyY = -0.12; target.headX = 0.12;
        } else {
          target.rUpperZ = 2.55; target.rElbowZ = 0.15; target.lUpperZ = -2.3; target.lElbowZ = -0.4 + Math.sin(t / 110) * 0.3;
          target.bodyY = Math.abs(Math.sin((s - 0.9) * 6)) * 0.28; target.mouthOpen = 0.7; target.browY = 0.06; target.headX = -0.15;
        }
        break;
      case 'resolve': case 'crossoff': {   // writes his resolution down; ten days later he crosses it out
        const off = state === 'crossoff', writing = off ? s > 0.8 && s < 1.9 : s % 1.8 < 1.2;
        target.board = 1; target.pencil = 1;
        target.lUpperX = -0.95; target.lUpperZ = 0.25; target.lElbowX = -0.95;
        target.rUpperX = -0.95; target.rUpperZ = -0.4 + (off ? Math.min(1, Math.max(0, (s - 0.8) / 1.1)) * 0.45 : 0); target.rElbowX = -0.95 + (writing ? Math.sin(t / 50) * 0.14 : 0);
        target.headX = writing ? 0.2 : 0.04; target.headY = writing ? -0.12 : 0;
        if (off) { target.strike = s > 0.8 ? Math.min(1, (s - 0.8) / 1.0) : 0; target.eyesOpen = 0.7; if (s > 2.1) { target.eyesOpen = 0.35; target.headZ = 0.08; } }
        else target.browY = writing ? -0.03 : 0.05;
        break;
      }
      case 'curl': {   // curls a barbell far too big for him: up with a heave, wobble, down again
        const c = s % 1.9, up = c < 0.55 ? ease01(c / 0.55) : c < 1.15 ? 1 : 1 - ease01((c - 1.15) / 0.6), hold = c > 0.5 && c < 1.15 ? 1 : 0;
        target.barbell = 1;
        target.lUpperX = target.rUpperX = -0.32 - up * 0.2; target.lUpperZ = -0.16; target.rUpperZ = 0.16;
        target.lElbowX = target.rElbowX = -0.15 - up * 2.0;
        target.lLegZ = -0.2; target.rLegZ = 0.2; target.bodyY = -0.06 - (1 - up) * 0.08;
        target.bodyRotZ = hold * Math.sin(t / 60) * 0.035; target.headX = -0.12 * up; target.headZ = hold * Math.sin(t / 45) * 0.03;
        target.eyesOpen = up > 0.2 ? 0.25 : 0.9; target.mouthOpen = up > 0.2 ? 0.4 : 0; target.browY = up > 0.2 ? -0.05 : 0.03;
        break;
      }
      case 'flex': {   // both arms up: look at those muscles
        const p = Math.sin(t / 170) * 0.5 + 0.5;
        target.lUpperZ = -1.5; target.rUpperZ = 1.5; target.lElbowZ = -1.55 - p * 0.35; target.rElbowZ = 1.55 + p * 0.35;
        target.lLegZ = -0.14; target.rLegZ = 0.14; target.bodyY = p * 0.03; target.headZ = Math.sin(t / 420) * 0.14; target.headX = -0.1; target.eyesOpen = 0.4; target.browY = 0.05;
        break;
      }
      case 'skiprope': {   // a hop each time the rope comes round
        target.skiprope = 1;
        target.lUpperZ = -0.5; target.rUpperZ = 0.5; target.lElbowX = -0.7; target.rElbowX = -0.7; target.lElbowZ = -0.35; target.rElbowZ = 0.35;
        target.bodyY = Math.pow(Math.max(0, Math.cos(ropeTurn)), 0.8) * 0.36; target.lLegX = target.rLegX = -target.bodyY * 0.5;
        target.browY = 0.03; target.mouthOpen = 0.25; target.headX = -0.04;
        break;
      }
      case 'tangled':  // sat down hard with the rope round his feet
        target.skiprope = 1;
        target.bodyY = -0.82; target.lLegX = -1.65; target.rLegX = -1.75; target.lLegZ = 0.1; target.rLegZ = -0.1;
        target.lUpperZ = -0.5; target.rUpperZ = 0.5; target.lUpperX = -0.6; target.rUpperX = -0.6; target.lElbowX = -0.4; target.rElbowX = -0.4;
        target.eyesOpen = s < 0.7 ? 1.3 : 0.6; target.browY = s < 0.7 ? 0.07 : -0.03; target.glassesZ = 0.22; target.headX = s < 0.7 ? -0.1 : 0.2;
        break;
      case 'tree': {   // yoga: on one leg, palms together, eyes shut, wobbling more and more
        const w = Math.min(1, s / 4) ** 2;
        target.rLegZ = 0.85; target.rLegX = -0.35; target.lLegZ = 0.05;
        target.lUpperX = -0.95; target.lUpperZ = 0.5; target.lElbowX = -1.15; target.rUpperX = -0.95; target.rUpperZ = -0.5; target.rElbowX = -1.15;
        target.bodyRotZ = -0.04 + Math.sin(s * 1000 / (170 - w * 60)) * (0.02 + w * 0.2); target.eyesOpen = w > 0.55 ? 1.1 : 0.05; target.headX = 0.05; target.browY = w > 0.55 ? 0.06 : 0.02;
        break;
      }
      case 'topple':   // arms going like windmills, over he goes
        target.rLegZ = 0.9; target.lUpperZ = -0.35 + Math.sin(t / 45) * 0.35; target.rUpperZ = 1.6 + Math.sin(t / 45) * 0.9;   // (the arm he falls towards stays low, or it leaves the picture)
        target.bodyRotZ = -Math.min(1, s / 0.55) * 0.5; target.eyesOpen = 1.35; target.mouthOpen = 0.6; target.browY = 0.08; target.glassesZ = 0.25;
        break;
      case 'snack': {  // a dumbbell in one hand, a laddu in the other; the laddu wins
        const curling = s < 5.6, c = s % 2.1, bite = c > 0.7 && c < 1.5, slow = Math.max(0.25, 1 - s / 6);
        target.laddu = 1;
        if (curling) { target.dumbbell = 1; target.rUpperZ = 0.2; target.rElbowX = -0.3 - (0.5 - 0.5 * Math.cos(s * 3.2 * slow)) * 1.6 * slow; }
        else { target.rUpperX = -0.7; target.rUpperZ = -0.35; target.rElbowX = -1.35; }   // a hand on his tummy
        if (bite) { target.lUpperX = -1.4; target.lUpperZ = 0.32; target.lElbowX = -1.75; target.headX = 0.05; target.mouthOpen = c < 1.0 ? 0.7 : 0; target.eyesOpen = 0.3; }
        else { target.lUpperX = -0.8; target.lUpperZ = 0.05; target.lElbowX = -1.2; target.mouthOpen = c > 1.5 || c < 0.4 ? Math.max(0, Math.sin(t / 70)) * 0.3 : 0; target.eyesOpen = curling ? 0.8 : 0.35; }
        target.headZ = curling ? 0 : Math.sin(t / 300) * 0.08; target.browY = 0.03;
        target.eaten = Math.min(3, Math.floor((s + 1.1) / 2.1)) ;
        break;
      }
      case 'nap':      // sound asleep on his yoga mat, the dumbbell still in his hand and the headband over his eyes
        target.dumbbell = 1; target.bandDown = 1;
        target.bodyY = -0.82; target.lLegX = -1.5; target.rLegX = -1.42; target.lLegZ = -0.12; target.rLegZ = 0.12;
        target.lUpperZ = -0.35; target.rUpperZ = 0.55; target.lElbowX = -0.4; target.rElbowX = -0.2;
        target.headX = 0.2 + Math.sin(t / 1300) * 0.07; target.headZ = 0.2; target.eyesOpen = 0.04; target.mouthOpen = 0.18 + Math.max(0, Math.sin(t / 1300)) * 0.3;
        break;
      case 'smoothie': {   // sits with something green and healthy; eyes it, sips, and regrets it
        target.smoothie = 1;
        target.bodyY = -0.82; target.lLegX = -1.45 + Math.sin(t / 700) * 0.1; target.rLegX = -1.45 - Math.sin(t / 700) * 0.1;
        target.lUpperX = -0.85; target.lUpperZ = 0.15; target.lElbowX = -1.15; target.rUpperX = -0.3; target.rUpperZ = 0.35; target.rElbowX = -0.4;
        const c = s % 6.5;
        if (c < 1.8) { target.headX = 0.22; target.headZ = 0.14; target.browY = -0.03; target.eyesOpen = 0.7; }                                     // is it meant to smell like that?
        else if (c < 3.2) { target.lUpperX = -1.3; target.lUpperZ = 0.3; target.lElbowX = -1.6; target.headX = 0.02; target.eyesOpen = 0.6; }        // a sip
        else if (c < 4.9) yuck(target, t);
        else { target.eyesOpen = 0.85; target.browY = 0.05; target.headX = 0.05; }                                                                    // healthy, though
        break;
      }
      case 'light':    // crouched, holding a match to the fire under the pot
        target.match = 1;
        target.bodyY = -0.42; target.lLegX = -0.75; target.rLegX = -0.75; target.rUpperX = -1.15; target.rUpperZ = 0.05; target.rElbowX = -0.15 + Math.sin(t / 60) * 0.03;
        target.lUpperX = 0.4; target.lUpperZ = -0.4; target.headX = 0.2; target.eyesOpen = 0.6; target.browY = -0.02;
        break;
      case 'peer':     // bending over the pot to see what happened to it
        target.bodyY = -0.38; target.lLegX = -0.7; target.rLegX = -0.7; target.lUpperX = 0.5; target.rUpperX = 0.5; target.lUpperZ = -0.3; target.rUpperZ = 0.3;
        target.headX = 0.32; target.headZ = Math.sin(t / 260) * 0.12; target.eyesOpen = 1.15; target.browY = 0.05;
        break;
      case 'sooty':    // it did go off: a black face, two blinking eyes and a cough
        target.soot = 1;
        target.lUpperZ = -0.35; target.rUpperZ = 0.35; target.eyesOpen = s % 0.9 < 0.16 ? 0.05 : 1.3; target.browY = 0.06; target.glassesZ = 0.25;
        if (s > 1.1 && s < 1.7) { target.mouthOpen = 0.45; target.headX = 0.14; target.rUpperX = -1.5; target.rUpperZ = -0.4; target.rElbowX = -1.9; }
        break;
      case 'cheer':    // both arms up, looking at the sky
        target.lUpperZ = -2.5 - Math.sin(t / 130) * 0.2; target.rUpperZ = 2.5 - Math.sin(t / 130) * 0.2; target.lElbowZ = -0.2; target.rElbowZ = 0.2;
        target.bodyY = Math.abs(Math.sin(t / 190)) * 0.2; target.headX = -0.28; target.mouthOpen = 0.55; target.browY = 0.06; target.eyesOpen = 1.1;
        break;

      // ---- January: kites and Pongal
      case 'tug': {    // pulling with all his weight on the other end of a sugarcane
        const pull = 0.5 + 0.5 * Math.sin(t / 150);
        target.lUpperX = target.rUpperX = -1.75 + pull * 0.25; target.lElbowX = target.rElbowX = -0.15 - pull * 0.7; target.lUpperZ = 0.22; target.rUpperZ = -0.22;
        target.bodyRotZ = facing * (0.1 + pull * 0.16); target.bodyY = -0.1 - pull * 0.08; target.lLegX = -0.45; target.rLegX = 0.35;
        target.eyesOpen = pull > 0.4 ? 0.2 : 0.9; target.browY = -0.04; target.mouthOpen = 0.35; target.headX = -0.1;
        break;
      }
      case 'dangle':   // both hands on the kite string, and no ground under his feet
        target.lUpperZ = -2.85; target.rUpperZ = 2.85; target.lElbowZ = 0.12; target.rElbowZ = -0.12;
        target.lLegX = Math.sin(t / 130) * 0.6; target.rLegX = -Math.sin(t / 130) * 0.6; target.bodyRotZ = Math.sin(t / 420) * 0.1;
        target.eyesOpen = 1.25; target.browY = 0.07; target.mouthOpen = 0.45; target.headX = 0.14; target.headY = Math.sin(t / 500) * 0.3;
        break;
      case 'kitefly':  // one arm up with the kite string, the other tugging at it, watching the kite
        target.rUpperZ = 2.5 + Math.sin(t / 340) * 0.12; target.rElbowZ = -0.1;
        target.lUpperX = -0.9 + Math.sin(t / 340) * 0.25; target.lUpperZ = 0.3; target.lElbowX = -0.9;
        target.headX = -0.3; target.headY = facing * 0.3; target.bodyRotZ = -facing * 0.05;
        target.eyesOpen = 1.15; target.browY = 0.05; target.mouthOpen = 0.25;
        break;
      case 'sad':      // there it goes: he reaches after it, then his shoulders drop
        if (s < 1.1) { target[facing > 0 ? 'rUpperZ' : 'lUpperZ'] = facing * 2.3; target.headX = -0.35; target.eyesOpen = 1.25; target.browY = 0.07; target.mouthOpen = 0.5; target.bodyRotZ = -facing * 0.08; }
        else { target.headX = 0.3; target.headZ = 0.08; target.bodyY = -0.07; target.lUpperX = target.rUpperX = -0.12; target.lUpperZ = -0.02; target.rUpperZ = 0.02; target.eyesOpen = 0.45; target.browY = -0.03; }
        break;
      case 'coffee': { // sits and pulls his filter coffee: a long pour from tumbler to davara, a sniff, a sip
        const c = s % 9.5;
        target.bodyY = -0.82; target.lLegX = -1.45 + Math.sin(t / 700) * 0.08; target.rLegX = -1.45 - Math.sin(t / 700) * 0.08;
        if (c < 4.4) {
          const high = c < 0.7 ? 0 : c < 3.6 ? 1 - Math.pow(Math.cos((c - 0.7) / 2.9 * Math.PI * 2) * 0.5 + 0.5, 2) : 0;
          target.tumbler = target.davara = 1; target.stream = c > 0.85 && c < 3.45 ? 1 : 0;
          target.lUpperX = -0.62 + high * 0.14; target.lUpperZ = 0.42; target.lElbowX = -0.75 + high * 0.2;
          target.rUpperX = -1.25 - high * 1.15; target.rUpperZ = -0.42; target.rElbowX = -0.8 + high * 0.55; target.rTilt = c > 0.6 && c < 3.6 ? 1.75 : 0;
          target.headX = 0.12 - high * 0.25; target.browY = 0.04; target.eyesOpen = 0.95;
        } else {
          target.coffee = 1; target.lUpperX = -0.85; target.lUpperZ = 0.15; target.lElbowX = -1.15; target.rUpperX = -0.3; target.rUpperZ = 0.35; target.rElbowX = -0.4;
          if (c < 5.8) { target.headX = 0.2; target.eyesOpen = 0.1; target.browY = 0.03; }                                                              // mmm, that smell
          else if (c < 7.4) { target.lUpperX = -1.3; target.lUpperZ = 0.3; target.lElbowX = -1.6; target.headX = 0.02; target.eyesOpen = 0.35; }      // a sip
          else { target.headX = -0.14; target.eyesOpen = 0.06; target.browY = 0.06; target.mouthOpen = c < 8.4 ? 0.5 : 0; }                            // ahh
        }
        break;
      }
      case 'stir': {   // stirring the pot beside him
        const right = facing > 0;
        target.ladle = 1;
        target[right ? 'rUpperZ' : 'lUpperZ'] = facing * (1.72 + Math.sin(t / 210) * 0.08); target[right ? 'rUpperX' : 'lUpperX'] = -0.25 + Math.cos(t / 210) * 0.2;
        target[right ? 'lUpperZ' : 'rUpperZ'] = -facing * 0.75; target[right ? 'lElbowZ' : 'rElbowZ'] = facing * 1.45;
        target.bodyRotZ = -facing * 0.06; target.headX = 0.2; target.headY = facing * 0.2; target.headZ = Math.sin(t / 600) * 0.05; target.browY = 0.02;
        break;
      }
      case 'stroke': { // a cow's nose, very gently
        const right = facing > 0;
        target[right ? 'rUpperX' : 'lUpperX'] = -0.95 + Math.sin(t / 260) * 0.14; target[right ? 'rUpperZ' : 'lUpperZ'] = facing * 0.55; target[right ? 'rElbowX' : 'lElbowX'] = -0.15;
        target.headX = 0.16; target.headY = facing * 0.2; target.headZ = facing * 0.06; target.eyesOpen = 0.55; target.browY = 0.05; target.bodyRotZ = facing * 0.05;
        break;
      }
      case 'eat': {    // sits with a bowl of sweet pongal
        const c = s % 1.7, bite = c > 0.55 && c < 1.1;
        target.bowl = 1; target.bodyY = -0.82; target.lLegX = -1.45; target.rLegX = -1.45;
        target.lUpperX = -0.8; target.lUpperZ = 0.2; target.lElbowX = -1.05;
        if (bite) { target.rUpperX = -1.45; target.rUpperZ = -0.35; target.rElbowX = -1.7; target.mouthOpen = 0.6; target.headX = 0.02; target.eyesOpen = 0.4; }
        else { target.rUpperX = -0.85; target.rUpperZ = -0.45; target.rElbowX = -0.95; target.mouthOpen = Math.max(0, Math.sin(t / 75)) * 0.3; target.headX = 0.15; target.eyesOpen = 0.3; target.headZ = Math.sin(t / 260) * 0.08; }
        target.browY = 0.05;
        break;
      }
      case 'canestick': case 'caneface': {   // a stick of sugarcane as tall as he is, behind him or in front; now and then he bites a piece off
        const c = s % 2.4, bite = c > 1.0 && c < 1.7;
        const way = state === 'canestick' ? -facing : facing, right = way > 0;
        target.cane = 1; target[right ? 'rUpperX' : 'lUpperX'] = -0.75; target[right ? 'rUpperZ' : 'lUpperZ'] = way * (bite ? -0.05 : 0.12); target[right ? 'rElbowX' : 'lElbowX'] = bite ? -1.15 : -0.85;
        target[right ? 'lUpperZ' : 'rUpperZ'] = -way * 0.75; target[right ? 'lElbowZ' : 'rElbowZ'] = way * 1.45;
        target.headY = way * (bite ? 0.45 : -0.25); target.headZ = bite ? -way * 0.14 : 0; target.mouthOpen = bite ? 0.6 : Math.max(0, Math.sin(t / 80)) * 0.25; target.eyesOpen = bite ? 0.35 : 0.85; target.browY = 0.03;
        break;
      }
      case 'salute':   // very straight, hand to his brow
        target.rUpperZ = 2.3; target.rUpperX = -0.55; target.rElbowZ = 1.15; target.lUpperZ = -0.06; target.headX = -0.12; target.bodyY = 0.02; target.browY = 0.02;
        break;
      case 'ride':     // sitting on the back of a cart, waving
        target.bodyY = -0.82; target.lLegX = -1.35 + Math.sin(t / 260) * 0.12; target.rLegX = -1.35 - Math.sin(t / 260) * 0.12;
        target[facing > 0 ? 'lUpperZ' : 'rUpperZ'] = -facing * 2.4; target[facing > 0 ? 'lElbowZ' : 'rElbowZ'] = -facing * (0.2 + Math.sin(t / 110) * 0.5); target[facing > 0 ? 'rUpperX' : 'lUpperX'] = -0.3; target.bodyRotZ = Math.sin(t / 130) * 0.03; target.browY = 0.04; target.mouthOpen = 0.2;
        break;
    }
    // Late in the day he keeps his mug in his left hand and his eyes get heavy, whatever he is doing with the other hand.
    if (night && NIGHT_MUG.has(state)) {
      target.mug = 1; target.lUpperX = -0.85; target.lUpperZ = 0.15; target.lElbowX = -1.15; target.lElbowZ = 0;
      target.eyesOpen = Math.min(target.eyesOpen, 0.62);
    }
    if (cup && target.mug) {   // his late-night mug: hot cocoa in December, a green smoothie at New Year (he sips, and shudders), filter coffee in January
      target.mug = 0; target[cup] = 1;
      if (cup === 'smoothie' && state === 'sleepy' && s % 10 > 4.6 && s % 10 < 6) yuck(target, t);
    }
    if (LOOKERS.has(state)) { target.headY += lookX * 0.4; target.headX += lookY * 0.2; }

    ben.body.position.y = lerp(ben.body.position.y, target.bodyY, k);
    ben.body.rotation.z = lerp(ben.body.rotation.z, target.bodyRotZ, k);
    ben.legs[0].rotation.x = lerp(ben.legs[0].rotation.x, target.lLegX, k);
    ben.legs[1].rotation.x = lerp(ben.legs[1].rotation.x, target.rLegX, k);
    ben.legs[0].rotation.z = lerp(ben.legs[0].rotation.z, target.lLegZ, k);
    ben.legs[1].rotation.z = lerp(ben.legs[1].rotation.z, target.rLegZ, k);
    ben.torso.scale.set(1 + breathe * 0.5, 1 + breathe, 1 + breathe * 0.5);
    ben.head.rotation.x = lerp(ben.head.rotation.x, target.headX + breathe, k);
    ben.head.rotation.z = lerp(ben.head.rotation.z, target.headZ, k);
    ben.head.rotation.y = lerp(ben.head.rotation.y, target.headY, k);
    L.upper.rotation.x = lerp(L.upper.rotation.x, target.lUpperX, k);
    L.upper.rotation.z = lerp(L.upper.rotation.z, target.lUpperZ, k);
    L.elbow.rotation.x = lerp(L.elbow.rotation.x, target.lElbowX, k);
    L.elbow.rotation.z = lerp(L.elbow.rotation.z, target.lElbowZ, k);
    R.upper.rotation.x = lerp(R.upper.rotation.x, target.rUpperX, k);
    R.upper.rotation.y = lerp(R.upper.rotation.y, target.rUpperY || 0, k);
    R.upper.rotation.z = lerp(R.upper.rotation.z, target.rUpperZ, k);
    R.elbow.rotation.x = lerp(R.elbow.rotation.x, target.rElbowX, k);
    R.elbow.rotation.z = lerp(R.elbow.rotation.z, target.rElbowZ, k);

    // props: grow in when the pose uses them, shrink away when it does not; the holders keep them level
    for (const [name, p] of Object.entries(ben.props)) {
      const v = lerp(propScale[name] || 0.001, target[name] ? 1 : 0.001, Math.min(1, k * 1.5));
      propScale[name] = v; p.scale.setScalar(v); p.visible = v > 0.03;
    }
    rTilt = lerp(rTilt, target.rTilt || 0, k);
    ben.root.updateMatrixWorld(true);
    ben.body.getWorldQuaternion(qBody);
    for (const side of ['left', 'right']) {
      const h = ben.holders[side];
      h.parent.getWorldQuaternion(qParent);
      h.quaternion.copy(qParent.invert().multiply(qBody));
      if (side === 'right' && rTilt > 0.01) h.quaternion.multiply(qTilt.setFromEuler(eTilt.set(0, 0, rTilt)));
    }
    // the barbell and the skipping rope hang between his hands
    if (ben.props.barbell.visible || ben.props.skiprope.visible) {
      const l = ben.body.worldToLocal(ben.arms.left.hand.getWorldPosition(vHandL)), r = ben.body.worldToLocal(ben.arms.right.hand.getWorldPosition(vHandR));
      ben.props.barbell.position.set((l.x + r.x) / 2, (l.y + r.y) / 2, (l.z + r.z) / 2 + 0.13);
      ben.props.barbell.rotation.z = Math.atan2(r.y - l.y, r.x - l.x);
      if (state === 'skiprope') ropeTurn = (s / 0.56) * Math.PI * 2 + Math.PI * 0.9;
      else ropeTurn = lerp(ropeTurn - Math.floor(ropeTurn / (Math.PI * 2)) * Math.PI * 2, -1.05, k);   // tangled round his feet
      const g = ben.props.skiprope, v = propScale.skiprope || 0.001, long = state === 'skiprope' ? 1.95 - Math.cos(ropeTurn) * 0.62 : 1.15;
      g.position.set((l.x + r.x) / 2, (l.y + r.y) / 2, (l.z + r.z) / 2);
      g.rotation.x = ropeTurn; g.scale.set(v * Math.abs(r.x - l.x) / 2, v * long, v);
    }
    for (const [prop, side, dy, dz, tilt] of [[ben.props.ladle, facing, 0.08, 0.05, 0.55 * facing], [ben.props.cane, state === 'canestick' ? -facing : facing, 0.25, 0.1, -0.08 * facing]]) {
      if (!prop.visible || (prop === ben.props.cane && !target.cane)) continue;   // (it stays where it was as it shrinks away)
      const p = ben.body.worldToLocal(ben.arms[side > 0 ? 'right' : 'left'].hand.getWorldPosition(vHandL));
      prop.position.set(p.x, p.y + dy, p.z + dz); prop.rotation.z = tilt;
    }
    if (ben.props.stream.visible) {   // coffee, from the lip of the tumbler down into the davara
      const top = ben.body.worldToLocal(ben.arms.right.hand.getWorldPosition(vHandR)), low = ben.body.worldToLocal(ben.arms.left.hand.getWorldPosition(vHandL)), g = ben.props.stream;
      top.x -= 0.16; top.y += 0.06; top.z += 0.12; low.x += 0.02; low.y += 0.16; low.z += 0.16;
      g.position.set((top.x + low.x) / 2, (top.y + low.y) / 2, (top.z + low.z) / 2);
      const v = propScale.stream || 0.001;
      g.scale.set(v, Math.max(0.05, top.distanceTo(low)) * v, v); g.quaternion.setFromUnitVectors(UP, top.sub(low).normalize());
    }
    eaten = lerp(eaten, target.eaten || 0, k * 1.5);
    ben.ladduBall.scale.setScalar(1 - eaten * 0.2);
    ben.strike.visible = !!target.strike; ben.strike.scale.x = target.strike || 0.001;
    if (ben.props.match.visible) ben.flame.scale.set(0.055 + Math.sin(t / 37) * 0.008, 0.1 + Math.sin(t / 23) * 0.02, 0.055);
    waterLevel = lerp(waterLevel, target.waterLevel || (state === 'sip' ? waterLevel : 1), k * 0.5);
    ben.water.scale.y = waterLevel; ben.water.position.y = -0.21 + 0.15 * waterLevel;
    for (const [cup, puffs] of [[ben.props.mug, ben.steam], [ben.props.cocoa, ben.cocoaSteam], [ben.props.coffee, ben.coffeeSteam]]) {
      if (cup.visible) puffs.forEach((puff, i) => {
        const c = ((t / 1600) + i / puffs.length) % 1;
        puff.position.set(Math.sin(c * 6 + i) * 0.04, 0.2 + c * 0.35, 0); puff.material.opacity = Math.sin(c * Math.PI) * 0.5;
      });
    }
    // the tip of his hat bounces when he moves, and the scarf flaps in the wind when he is carried, thrown or riding
    if (outfit) {
      const lift = ben.body.position.y - lastBodyY; lastBodyY = ben.body.position.y;
      const windy = WINDY.has(state), wobble = windy ? Math.sin(t / 120) * 0.3 : MOVING_XMAS.has(state) ? Math.sin(t / 180) * 0.12 : 0;
      tipV += ((wobble - tipA) * 60 - tipV * 6) * dt - lift * 25;
      tipA = Math.max(-0.8, Math.min(0.8, tipA + tipV * dt));
      ben.xmas.hatTip.rotation.z = -0.1 + tipA * 0.6;
      ben.newyear.partyHat.rotation.z = -0.24 - tipA * 0.22;   // (held on by an elastic)
      bandDown = lerp(bandDown, target.bandDown || 0, k * 0.6);   // the headband slips down over his eyes for a nap
      ben.newyear.headband.position.y = 0.4 - bandDown * 0.33;
      ben.newyear.headband.scale.set(1 + bandDown * 0.04, 1 + bandDown * 0.5, 1 + bandDown * 0.06);
      ben.newyear.headband.rotation.set(-0.1 + bandDown * 0.1, 0, bandDown * -0.08);
      for (const [i, tail] of ben.xmas.tails.entries()) {
        tail.pivot.rotation.x = lerp(tail.pivot.rotation.x, windy ? -1.0 + Math.sin(t / 70 + i) * 0.35 : 0.08, k);
        tail.pivot.rotation.z = lerp(tail.pivot.rotation.z, tail.rz + (windy ? Math.sin(t / 90 + i * 2) * 0.5 : Math.sin(t / 900 + i) * 0.05), k);
      }
    }
    glassesZ = lerp(glassesZ, target.glassesZ || 0, target.glassesZ ? k * 2 : k * 0.25);   // knocked askew fast, straightened slowly
    ben.glasses.rotation.z = glassesZ;

    // visor: folds down over the eyes and glows green (amber when he has to stay quiet)
    ben.visorPivot.rotation.x = lerp(ben.visorPivot.rotation.x, target.visorDown ? 0 : -1.25, k);
    ben.visorMat.emissive.setHex(state === 'quiet' ? C.visorQuiet : C.visorGlow);
    ben.visorMat.color.setHex(state === 'quiet' ? 0xffd27a : 0x9ff5a6);
    ben.visorMat.emissiveIntensity = lerp(ben.visorMat.emissiveIntensity, target.glow, k);
    ben.visorMat.opacity = lerp(ben.visorMat.opacity, target.visorDown ? 0.55 : 0.3, k);
    ben.dots.forEach((d) => { d.material.opacity = 0; });
    const ls = lerp(ben.laptop.scale.x, target.laptop ? 1 : 0.001, k);
    ben.laptop.scale.setScalar(ls); ben.laptop.visible = ls > 0.03;

    // blinking, and the mouth moving while he talks
    nextBlink -= dt * 1000;
    let open = target.eyesOpen;
    if (nextBlink < 0) { if (nextBlink < -130) nextBlink = 2200 + Math.random() * 3000; else open = Math.min(open, 0.1); }
    const looking = LOOKERS.has(state);
    eyeX = lerp(eyeX, looking ? lookX : 0, k); eyeY = lerp(eyeY, looking ? lookY : 0, k);
    for (const e of ben.eyes) {
      e.eye.scale.y = lerp(e.eye.scale.y, open, Math.min(1, k * 3));
      e.brow.position.y = lerp(e.brow.position.y, 0.33 + target.browY, k);
      e.look.position.set(eyeX * 0.04, -eyeY * 0.035, 0);
    }
    // the mouth moves while he talks (also while holding up a prop), and opens for a yawn or an "ahh"
    const talking = state === 'talk' || (speaking && !['sip', 'yawn', 'sleep'].includes(state));
    const level = Math.max(talking ? (talkLevel || (0.5 + 0.5 * Math.sin(t / 90) * Math.sin(t / 210))) : 0, target.mouthOpen || 0);
    ben.open.visible = level > 0.15;
    ben.smile.visible = !ben.open.visible;
    ben.open.scale.y = 0.04 + level * 0.06;

    let yaw = dragYaw;
    if (state === 'idle') yaw += Math.sin(t / 3000) * 0.15;
    else if (state === 'walk' || state === 'run') yaw += facing * 0.9;   // turned the way he is going
    else if (state === 'peek') yaw -= 0.35;
    else if (state === 'kick') yaw += facing * 0.9;
    else if (state === 'plane') yaw += facing * ((t - since) > 1600 ? 0.8 : 0.3);
    else if (state === 'dance') yaw += Math.sin(t / 600) * 0.45;
    else if (FACE_WAY.has(state)) yaw += facing * 0.9;
    else if (HALF_WAY.has(state)) yaw += facing * 0.5;
    else if (state === 'spin') yaw += (t - since) / 1000 * 14;
    ben.root.rotation.y = lerp(ben.root.rotation.y, yaw, state === 'spin' ? Math.min(1, k * 3) : k);
  }

  let last = performance.now(), raf = 0, running = true;
  let minGap = 1000 / fps - 2;
  function frame(t) {
    raf = requestAnimationFrame(frame);
    if (t - last < minGap) return;
    const dt = Math.min(0.1, (t - last) / 1000); last = t;
    resize(); pose(dt, t);
    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  return {
    setState(next) {
      if (next === state) return;
      // after a pirouette: back to the same direction without unwinding every turn
      const y = ben.root.rotation.y; ben.root.rotation.y = y - Math.round(y / (Math.PI * 2)) * Math.PI * 2;
      state = next; since = performance.now();
    },
    // What he wears ('christmas', 'party', 'gym', 'pongal' or null) and what replaces his late-night mug ('cocoa', 'smoothie', 'coffee' or null).
    setOutfit(name, drink = null) { cup = drink; if ((name || null) !== outfit) applyOutfit(name || null); },
    get outfit() { return outfit; },
    setFps(n) { minGap = 1000 / n - 2; },
    // In the air: the soft shadow under his feet goes (the page draws one on the floor instead).
    setAirborne(on) { ground.visible = !on; },
    setTalkLevel(v) { talkLevel = Math.max(0, Math.min(1, v)); },
    // His mouth moves with the voice even in poses other than 'talk' (holding the glass of water, say).
    setSpeaking(on) { speaking = !!on; },
    // Which way he faces while walking: -1 left, 1 right.
    setFacing(dir) { facing = dir < 0 ? -1 : 1; },
    // Night: the mug and sleepy eyes in most poses (the 'sleepy' idle has them anyway).
    setNight(on) { night = !!on; },
    // Where the mouse pointer is, from -1 to 1 each way (0, 0: straight ahead). His eyes and head follow it.
    setLook(x, y) { lookX = Math.max(-1, Math.min(1, x)); lookY = Math.max(-1, Math.min(1, y)); },
    // Where a hand ('left' or 'right' of the picture) is, in px from the bottom left corner of the canvas: a kite's string starts there.
    handPoint(side) {
      const p = ben.arms[side].hand.getWorldPosition(vHandL).project(camera);
      return { x: (p.x + 1) / 2 * viewW, y: (p.y + 1) / 2 * viewH };
    },
    pause() { if (running) { cancelAnimationFrame(raf); running = false; } },
    resume() { if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); } },
    get state() { return state; },
    parts: ben,
    get info() { return renderer.info.render; },
    // Draw one frame now, advancing the animation by `ms` (works even when the page is hidden).
    renderNow(ms = 16) { const t = performance.now(); resize(); pose(ms / 1000, t); renderer.render(scene, camera); },
  };
}
