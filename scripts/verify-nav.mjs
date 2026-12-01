/**
 * Проверка навигации между тремя маршрутами на живой странице.
 * Запуск: node scripts/verify-nav.mjs [base]
 */
import { spawn } from 'node:child_process';

const BASE = process.argv[2] ?? 'https://kerarty.github.io/cv-priorbank/';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9600 + Math.floor(Math.random() * 200);
const proc = spawn(
  EDGE,
  [
    '--headless=new', '--disable-gpu',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=C:/Users/kukar/AppData/Local/Temp/edge-nav-${PORT}`,
    '--window-size=390,844', 'about:blank',
  ],
  { stdio: 'ignore' },
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(2500);

const list = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json());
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
const evalJs = (expression) => send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });

await send('Runtime.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });

async function go(url, wait = 5500) {
  await send('Page.navigate', { url });
  await sleep(wait);
}

async function snap(label) {
  const r = await evalJs(`(() => ({
    url: location.href,
    hash: location.hash,
    title: document.title,
    isTitle: !!document.querySelector('.title'),
    entryCards: document.querySelectorAll('.entry-card').length,
    isResume: !!document.querySelector('.resume-doc'),
    isSummary: !!document.querySelector('.summary-page, [class*="summary"]'),
    resumeLinks: [...document.querySelectorAll('a[href*="resume"]')].map(a => a.getAttribute('href')),
    summaryLinks: [...document.querySelectorAll('a[href*="summary"]')].map(a => a.getAttribute('href')),
    overflow: document.documentElement.scrollWidth - window.innerWidth,
  }))()`);
  console.log(label, JSON.stringify(r.result?.result?.value));
}

await go(BASE);
await snap('TITLE   ');

// титул -> резюме
await evalJs(`(document.querySelector('a[href="#resume"], a[href$="#resume"]')||{}).click?.(); 1`);
await sleep(1500);
await snap('→resume ');

// резюме -> выжимка
await evalJs(`(document.querySelector('.resume-actions a[href*="summary"]')||{}).click?.(); 1`);
await sleep(1500);
await snap('→summary');

// выжимка -> резюме
await evalJs(`(document.querySelector('a[href*="resume"]')||{}).click?.(); 1`);
await sleep(1500);
await snap('→resume2');

// резюме -> титул
await evalJs(`(document.querySelector('.resume-actions a[href="./"]')||{}).click?.(); 1`);
await sleep(1800);
await snap('→title  ');

console.log('JS-ошибки:', errors.length ? errors : 'нет');
ws.close(); proc.kill(); process.exit(0);
