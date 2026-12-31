// Talks to the running Ben over Chromium's debugging port, to read the page, take a picture of it and press the button.
// node cdp.mjs state | shot <file.png> | click-later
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
  console.log(JSON.stringify(await s.evaluate(`(() => {
    const b = document.getElementById('later'), r = b ? b.getBoundingClientRect() : null;
    return { bubbleHidden: document.getElementById('bubble').hidden, bubble: document.getElementById('bubble-text').textContent,
      laterHidden: b ? b.hidden : 'missing', laterText: b ? b.textContent : null,
      laterVisible: !!(b && !b.hidden && r.width > 0 && getComputedStyle(document.getElementById('bubble')).visibility !== 'hidden'),
      x: r ? Math.round(screenX + r.left + r.width / 2) : null, y: r ? Math.round(screenY + r.top + r.height / 2) : null,
      scale: devicePixelRatio, petClass: document.getElementById('pet').className };
  })()`)));
} else if (cmd === 'shot') {
  const m = await s.call('Page.captureScreenshot', { format: 'png' });
  (await import('fs')).writeFileSync(arg, Buffer.from(m.result.data, 'base64'));
  console.log('saved', arg);
} else if (cmd === 'click-later') {
  console.log(await s.evaluate(`(() => { const b = document.getElementById('later'); if (!b || b.hidden) return 'no button'; b.click(); return 'clicked'; })()`));
}
s.ws.close();
