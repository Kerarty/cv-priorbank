/**
 * Проверка живой страницы на GitHub Pages через CDP.
 * Запуск: node scripts/verify-live.mjs [url]
 */
import { spawn } from 'node:child_process';

const URL_ = process.argv[2] ?? 'https://kerarty.github.io/cv-priorbank/';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9600 + Math.floor(Math.random() * 200);
const proc = spawn(
  EDGE,
  [
    '--headless=new',
    '--disable-gpu',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=C:/Users/kukar/AppData/Local/Temp/edge-live-${PORT}`,
    '--window-size=390,844',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(2500);

const list = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json());
const page = list.find((t) => t.type === 'page');
if (!page) throw new Error('CDP: страница не найдена');

const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
const errors = [];
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  } else if (m.method === 'Runtime.exceptionThrown') {
    errors.push(m.params.exceptionDetails.text + ' ' + (m.params.exceptionDetails.exception?.description ?? ''));
  } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
    errors.push('console.error: ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
  }
});
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
const send = (method, params = {}) =>
  new Promise((res) => {
    const i = ++id;
    pending.set(i, res);
    ws.send(JSON.stringify({ id: i, method, params }));
  });
const evalJs = (expression) =>
  send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });

await send('Runtime.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: 390,
  height: 844,
  deviceScaleFactor: 2,
  mobile: true,
});
await send('Page.navigate', { url: URL_ });
await sleep(6000);

const probe = await evalJs(`(() => {
  const doc = document.querySelector('.resume-doc');
  const heads = [...document.querySelectorAll('.resume-h2')].map(el => el.textContent);
  const skills = [...document.querySelectorAll('.resume-skill')].map(el => ({
    name: el.querySelector('.resume-skill-name')?.textContent,
    note: el.querySelector('.resume-skill-note')?.textContent,
    gap: el.classList.contains('is-gap'),
  }));
  const acts = [...document.querySelectorAll('.resume-actions a')].map(a => a.getAttribute('href'));
  const contacts = [...document.querySelectorAll('.resume-contacts a')].map(a => a.getAttribute('href'));
  const gaps = [...document.querySelectorAll('.resume-gaps li')].map(li => li.textContent.slice(0, 60));
  const plan = [...document.querySelectorAll('.resume-plan-period')].map(el => el.textContent);
  return {
    title: document.title,
    h1: document.querySelector('.resume-head h1')?.textContent ?? null,
    role: document.querySelector('.resume-role')?.textContent ?? null,
    heads,
    skillCount: skills.length,
    skillNotes: [...new Set(skills.map(s => s.note))],
    gapSkills: skills.filter(s => s.gap).map(s => s.name),
    acts,
    contacts,
    gaps,
    plan,
    len: doc ? doc.textContent.length : 0,
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    innerWidth: window.innerWidth,
    footer: document.querySelector('.resume-foot p:last-child')?.textContent ?? null,
  };
})()`);

const value = probe.result?.result?.value;
console.log(JSON.stringify({ url: URL_, ...value, jsErrors: errors }, null, 2));

// Проверим связь обратно на титул
const back = await evalJs(`(async () => {
  const a = document.querySelector('.resume-actions a[href="./"]');
  if (!a) return { ok: false };
  a.click();
  await new Promise(r => setTimeout(r, 1500));
  return {
    ok: !!document.querySelector('.title'),
    href: location.href,
    entries: document.querySelectorAll('.entry-card').length,
  };
})()`);
console.log('BACK TO TITLE:', JSON.stringify(back.result?.result?.value));

ws.close();
proc.kill();
process.exit(0);
