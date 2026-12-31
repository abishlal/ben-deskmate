// Talks to the running Ben over Chromium's debugging port, to read the page, play a scene and take a picture of it.
// node cdp.mjs state | eval <expression> | shot <file.png>
const [cmd, arg] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function target() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch('http://127.0.0.1:9222/json/list')).json();
      const page = list.find((t) => t.type === 'page' && t.url.includes('index.html'));
      if (page) return page;
    } catch {}
    await sleep(1000);
  }
  throw new Error('no Ben page on the debugging port');
}

async function session() {
  const ws = new WebSocket((await target()).webSocketDebuggerUrl);
  await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });
  let id = 0; const waiting = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } };
  const call = (method, params = {}) => new Promise((ok) => { const n = ++id; waiting.set(n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
  const evaluate = async (expression) => (await call('Runtime.evaluate', { expression, returnByValue: true })).result.result.value;
  return { ws, call, evaluate };
}

const s = await session();
if (cmd === 'state') {
  console.log(JSON.stringify(await s.evaluate(`(() => { const st = __pet.state(), m = __pet.motion(), r = document.getElementById('pet').getBoundingClientRect();
    return { present: st.present, x: st.x, y: st.y, bubble: st.bubble, activity: m.activity, entrance: m.entrance,
      cx: Math.round(screenX + r.left + r.width / 2), cy: Math.round(screenY + r.top + r.height / 2), scale: devicePixelRatio,
      wx: screenX, wy: screenY, ww: innerWidth, wh: innerHeight }; })()`)));
} else if (cmd === 'eval') {
  console.log(JSON.stringify(await s.evaluate(arg)));
} else if (cmd === 'shot') {
  const m = await s.call('Page.captureScreenshot', { format: 'png' });
  (await import('fs')).writeFileSync(arg, Buffer.from(m.result.data, 'base64'));
  console.log('saved', arg);
}
s.ws.close();
