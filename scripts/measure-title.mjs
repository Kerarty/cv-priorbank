/**
 * Проверка титула локально через dist (http-server не нужен — file:// не годится
 * из-за модулей, поэтому поднимаем простой статик-сервер на ноде).
 * Запуск: node scripts/measure-title.mjs
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const ROOT = 'D:/study/CV/Priorbank/dist';
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.png': 'image/png',
  '.pdf': 'application/pdf', '.json': 'application/json',
};
const server = createServer(async (req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const f = join(ROOT, normalize(p).replace(/^(\.\.[/\\])+/, ''));
  try {
    const buf = await readFile(f);
    res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' });
    res.end(buf);
  } catch {
    res.writeHead(404); res.end('nf');
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const BASE = `http://127.0.0.1:${port}/`;

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const DPORT = 9600 + Math.floor(Math.random() * 200);
const proc = spawn(EDGE, [
  '--headless=new', '--disable-gpu',
  `--remote-debugging-port=${DPORT}`,
  `--user-data-dir=C:/Users/kukar/AppData/Local/Temp/edge-mt-${DPORT}`,
  '--window-size=390,900', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(2500);
const list = await fetch(`http://127.0.0.1:${DPORT}/json/list`).then((r) => r.json());
const page = list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
const errors = [];
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.text);
});
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
const send = (method, params = {}) => new Promise((res) => {
  const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params }));
});
const evalJs = (e) => send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true });

await send('Runtime.enable');
await send('Page.enable');

const MEASURE = `(() => {
  const cards = [...document.querySelectorAll('.entry-card')];
  const boxes = cards.map(c => { const b = c.getBoundingClientRect(); return {
    text: c.querySelector('b')?.textContent,
    tag: c.tagName,
    href: c.getAttribute('href'),
    w: Math.round(b.width), h: Math.round(b.height),
    left: Math.round(b.left), top: Math.round(b.top),
  };});
  const vw = window.innerWidth;
  const doc = document.querySelector('.title-in');
  const over = doc ? [...doc.querySelectorAll('*')].filter(el => {
    const b = el.getBoundingClientRect();
    return b.width > 0 && (b.right > vw + 0.5 || b.left < -0.5);
  }).map(el => el.className).slice(0, 8) : [];
  return { vw, cards: boxes, count: cards.length, over,
    docOverflow: document.documentElement.scrollWidth - window.innerWidth };
})()`;

for (const w of [390, 768, 1024, 1440]) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 600 });
  await send('Page.navigate', { url: BASE });
  await sleep(4500);
  const r = await evalJs(MEASURE);
  const v = r.result?.result?.value;
  console.log('\n=== ширина', w, '===');
  console.log('карточек:', v.count, '| overflow:', v.docOverflow, '| за краем:', v.over);
  for (const c of v.cards) console.log(`  ${c.tag} ${c.href ?? '-'} "${c.text}" ${c.w}×${c.h} @ ${c.left},${c.top}`);
}

console.log('\nJS-ошибки:', errors.length ? errors : 'нет');
ws.close(); proc.kill(); server.close(); process.exit(0);
