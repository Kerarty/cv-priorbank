/** Сравнение режимов: что реально есть в DOM в «Рекрутер» и «Инженер». */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const ROOT = 'D:/study/CV/Priorbank/dist';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.pdf': 'application/pdf' };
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
const D = 9600 + Math.floor(Math.random() * 200);
const proc = spawn(EDGE, ['--headless=new', '--disable-gpu', `--remote-debugging-port=${D}`,
  `--user-data-dir=C:/Users/kukar/AppData/Local/Temp/edge-mode-${D}`, '--window-size=1280,900', 'about:blank'], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(2500);
const list = await fetch(`http://127.0.0.1:${D}/json/list`).then((r) => r.json());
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
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });

const PROBE = `(() => ({
  mode: [...document.querySelectorAll('.mode button')].find(b => b.getAttribute('aria-pressed') === 'true')?.textContent,
  glossary: !!document.querySelector('[aria-label*="арь"], .glossary-btn, .glossary-trigger'),
  frame: document.querySelectorAll('.frame').length,
  frameText: document.querySelector('.frame-text')?.textContent?.slice(0, 70) ?? null,
  candidateNotes: document.querySelectorAll('.candidate-note').length,
  panels: document.querySelectorAll('.panel').length,
  mlabTitle: document.querySelector('.panel-title')?.textContent ?? null,
  chips: [...document.querySelectorAll('.sql-chip')].map(c => c.textContent.trim()),
  hint: !!document.querySelector('.note b'),
  hintText: document.querySelector('.note')?.textContent?.slice(0, 60) ?? null,
  solutionBtn: [...document.querySelectorAll('button')].some(b => b.textContent.includes('Показать решение')),
  words: document.body.innerText.length,
  h3s: [...document.querySelectorAll('h3')].map(x => x.textContent.slice(0, 40)),
}))()`;

await send('Page.navigate', { url: `http://127.0.0.1:${port}/#reset` });
await sleep(3000);
await send('Page.navigate', { url: `http://127.0.0.1:${port}/` });
await sleep(4500);

// входим в акт 1
await evalJs(`(() => { const b=[...document.querySelectorAll('.entry-card')].find(x=>x.textContent.includes('Первый акт')); b?.click(); return 1; })()`);
await sleep(2000);

for (const mode of ['Рекрутер', 'Инженер']) {
  await evalJs(`(() => { const b=[...document.querySelectorAll('.mode button')].find(x=>x.textContent==='${mode}'); b?.click(); return 1; })()`);
  await sleep(1500);
  // разбираем первую заявку, чтобы появилось объяснение и пометка о кандидате
  await evalJs(`(() => { const c = document.querySelector('.panel .choice'); c?.click(); return 1; })()`);
  await sleep(1200);
  const r = await evalJs(PROBE);
  console.log(`\n===== АКТ 1 · ${mode} =====`);
  console.log(JSON.stringify(r.result?.result?.value, null, 1));
}

// акт 4
await evalJs(`(() => {
  const st = JSON.parse(localStorage.getItem('cv-priorbank-shift-v1') || '{}');
  st.act = 4; st.reached = 4; st.mode = 'recruiter';
  st.triage = { 'INC-8841': 'incident', 'REQ-1207': 'request', 'CHG-4431': 'change', 'REQ-1219': 'request' };
  st.triageDone = true; st.monitorDone = true; st.incidentDone = true;
  localStorage.setItem('cv-priorbank-shift-v1', JSON.stringify(st));
  location.reload(); return 1;
})()`);
await sleep(4000);

for (const mode of ['Рекрутер', 'Инженер']) {
  await evalJs(`(() => { const b=[...document.querySelectorAll('.mode button')].find(x=>x.textContent==='${mode}'); b?.click(); return 1; })()`);
  await sleep(1500);
  const r = await evalJs(PROBE);
  const v = r.result?.result?.value;
  console.log(`\n===== АКТ 4 · ${mode} =====`);
  console.log(JSON.stringify({ mode: v.mode, frame: v.frame, chips: v.chips, hint: v.hint, hintText: v.hintText, solutionBtn: v.solutionBtn, words: v.words, mlabTitle: v.mlabTitle }, null, 1));
}

console.log('\nJS-ошибки:', errors.length ? errors : 'нет');
ws.close(); proc.kill(); server.close(); process.exit(0);
