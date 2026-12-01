/** Проверка клика по карточке «Просто резюме» на титуле (локальный dist). */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const ROOT = 'D:/study/CV/Priorbank/dist';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.png': 'image/png', '.pdf': 'application/pdf' };
const server = createServer(async (req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  try {
    const buf = await readFile(join(ROOT, normalize(p).replace(/^(\.\.[/\\])+/, '')));
    res.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream' });
    res.end(buf);
  } catch { res.writeHead(404); res.end('nf'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const DPORT = 9600 + Math.floor(Math.random() * 200);
const proc = spawn(EDGE, ['--headless=new', '--disable-gpu', `--remote-debugging-port=${DPORT}`,
  `--user-data-dir=C:/Users/kukar/AppData/Local/Temp/edge-click-${DPORT}`, '--window-size=390,900', 'about:blank'], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(2500);
const list = await fetch(`http://127.0.0.1:${DPORT}/json/list`).then((r) => r.json());
const ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
let id = 0; const pending = new Map(); const errors = [];
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.text);
});
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const evalJs = (e) => send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true });

await send('Runtime.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await send('Page.navigate', { url: `http://127.0.0.1:${port}/` });
await sleep(4500);

const r = await evalJs(`(async () => {
  const card = document.querySelector('.entry-card[href="#resume"]');
  if (!card) return { ok: false, reason: 'карточки нет' };
  card.click();
  await new Promise(r => setTimeout(r, 1200));
  return {
    ok: !!document.querySelector('.resume-doc'),
    hash: location.hash,
    title: document.title,
    sections: document.querySelectorAll('.resume-h2').length,
    skills: document.querySelectorAll('.resume-skill').length,
  };
})()`);
console.log('КЛИК «Просто резюме»:', JSON.stringify(r.result?.result?.value));

// «Назад» — обычная навигация, контекст выполнения умирает, поэтому кликаем и ждём отдельно
await evalJs(`document.querySelector('.resume-actions a[href="./"]').click(); 1`);
await sleep(3000);
const back = await evalJs(`({ ok: !!document.querySelector('.title'), cards: document.querySelectorAll('.entry-card').length, hash: location.hash, href: location.href })`);
console.log('НАЗАД:', JSON.stringify(back.result?.result?.value));
console.log('JS-ошибки:', errors.length ? errors : 'нет');

ws.close(); proc.kill(); server.close(); process.exit(0);
