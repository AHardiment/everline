/**
 * Automated accessibility audit with axe-core in headless Chrome.
 *
 * Usage:
 *   npm run build && npm run preview      (in one terminal)
 *   npm run a11y                          (in another terminal)
 *
 * Override the target with A11Y_URL=http://127.0.0.1:4188/ and the browser
 * with CHROME_PATH=/path/to/chrome. Exits 1 when axe reports serious or
 * critical WCAG A/AA violations. This is one automated check only; it does not
 * replace keyboard or screen-reader testing.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.A11Y_URL || 'http://127.0.0.1:4188/';
const CHROME =
  process.env.CHROME_PATH ||
  (process.platform === 'darwin'
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : process.platform === 'win32'
      ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
      : 'google-chrome');
const PORT = Number(process.env.A11Y_PORT || 9334);
const PROFILE = path.join(process.env.TMPDIR || '/tmp', 'everline-a11y-profile');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await fs.rm(PROFILE, { recursive: true, force: true });
const axeSource = await fs.readFile(path.join(root, 'node_modules/axe-core/axe.min.js'), 'utf8');

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${PROFILE}`,
    '--window-size=1440,1000',
    '--hide-scrollbars',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

async function waitForChrome() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (res.ok) return;
    } catch {
      /* not ready yet */
    }
    await sleep(250);
  }
  throw new Error('Chrome did not start.');
}

let ws;
let seq = 0;
const pending = new Map();
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, (msg) => (msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result)));
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  return res.result?.value;
}

const results = [];
let totalSerious = 0;

async function audit(name, tags) {
  const raw = await evaluate(`axe.run(document, { runOnly: { type: 'tag', values: ${JSON.stringify(tags)} }, resultTypes: ['violations'] }).then(r => JSON.stringify(r.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, helpUrl: v.helpUrl, nodes: v.nodes.slice(0, 4).map(n => ({ target: n.target, summary: n.failureSummary })) }))))`);
  const violations = JSON.parse(raw || '[]');
  const serious = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  totalSerious += serious.length;
  results.push({ state: name, violations });
  console.log(`\n== ${name}: ${violations.length} violation rule(s), ${serious.length} serious/critical ==`);
  for (const v of violations) {
    console.log(`  [${v.impact}] ${v.id}: ${v.help} (${v.nodes.length} shown)`);
    for (const n of v.nodes) console.log(`    - ${n.target.join(' ')} :: ${String(n.summary || '').replace(/\n/g, ' ~ ').slice(0, 700)}`);
  }
}

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];

try {
  await waitForChrome();
  const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = rej;
  });
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: BASE });
  await sleep(3000);

  await evaluate(axeSource);
  await audit('welcome dialog (dark)', WCAG);

  await evaluate(`(() => { const b=[...document.querySelectorAll('.welcome-dialog button')].find(x=>/start exploring/i.test(x.textContent)); b?.click(); })()`);
  await sleep(500);

  const routes = [
    ['home', ''],
    ['constellation', 'constellation'],
    ['atlas', 'atlas'],
    ['timeline', 'timeline'],
    ['people', 'people'],
    ['stories', 'stories'],
    ['accessibility', 'accessibility'],
  ];
  for (const [name, hash] of routes) {
    await evaluate(`window.location.hash = '#/${hash}'`);
    await sleep(name === 'constellation' ? 2200 : 900);
    await audit(`${name} (dark)`, WCAG);
  }

  // Profile panel opened from the people list
  await evaluate(`window.location.hash = '#/people'`);
  await sleep(800);
  await evaluate(`document.querySelector('.person-row')?.click()`);
  await sleep(700);
  await audit('profile dialog (dark)', WCAG);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(400);

  // Reflow: at a 320 CSS pixel wide viewport the page must not scroll sideways.
  await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: 2, mobile: true });
  console.log('\n== reflow check at 320 px ==');
  for (const [name, hash] of routes) {
    await evaluate(`window.location.hash = '#/${hash}'`);
    await sleep(600);
    const overflow = await evaluate(`(() => { const w = document.documentElement; const over = w.scrollWidth - w.clientWidth; return JSON.stringify({ over, wide: [...document.querySelectorAll('body *')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > w.clientWidth + 1 && getComputedStyle(e).position !== 'fixed'; }).slice(0, 3).map(e => e.className && typeof e.className === 'string' ? e.className.split(' ')[0] : e.tagName) }); })()`);
    console.log(`  ${name}: ${overflow}`);
  }
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await sleep(400);

  // Panels
  await evaluate(`document.querySelector('.tree-trigger')?.click()`);
  await sleep(700);
  await audit('family trees dialog (dark)', WCAG);
  await evaluate(`document.querySelector('.tree-overlay .icon-button[aria-label^="Close"]')?.click()`);
  await sleep(400);

  await evaluate(`document.querySelector('.settings-trigger')?.click()`);
  await sleep(500);
  await audit('appearance dialog (dark)', WCAG);
  await evaluate(`document.querySelector('.settings-overlay .icon-button[aria-label^="Close"]')?.click()`);
  await sleep(400);

  await evaluate(`document.querySelector('.search-trigger')?.click()`);
  await sleep(500);
  await audit('search dialog (dark)', WCAG);
  await evaluate(`document.querySelector('.search-overlay .icon-button[aria-label^="Close"]')?.click()`);
  await sleep(400);

  // Light theme on the heaviest pages
  await evaluate(`(() => { const s = JSON.parse(localStorage.getItem('everline.settings') || '{}'); s.theme = 'light'; localStorage.setItem('everline.settings', JSON.stringify(s)); })()`);
  await send('Page.reload');
  await sleep(2500);
  await evaluate(axeSource);
  for (const [name, hash] of [['home', ''], ['people', 'people'], ['stories', 'stories']]) {
    await evaluate(`window.location.hash = '#/${hash}'`);
    await sleep(900);
    await audit(`${name} (light)`, WCAG);
  }
  await evaluate(`document.querySelector('.tree-trigger')?.click()`);
  await sleep(700);
  await audit('family trees dialog (light)', WCAG);

  console.log(`\nSUMMARY: ${totalSerious} serious/critical violation rule(s) across ${results.length} states.`);
} finally {
  try {
    ws?.close();
  } catch {
    /* ignore */
  }
  chrome.kill('SIGKILL');
  await fs.rm(PROFILE, { recursive: true, force: true });
}
process.exit(totalSerious > 0 ? 1 : 0);
