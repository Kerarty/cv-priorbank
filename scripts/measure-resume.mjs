/**
 * Измерение вёрстки #resume без скриншотов: переполнение, касания, цвета, сетка.
 * Запуск: node scripts/measure-resume.mjs [base]
 */
import { spawn } from 'node:child_process';

const BASE = process.argv[2] ?? 'https://kerarty.github.io/cv-priorbank/#resume';
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9600 + Math.floor(Math.random() * 200);
const proc = spawn(EDGE, [
  '--headless=new', '--disable-gpu',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=C:/Users/kukar/AppData/Local/Temp/edge-meas-${PORT}`,
  '--window-size=390,900', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(2500);
const list = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json());
const page = list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
});
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
const send = (method, params = {}) => new Promise((res) => {
  const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params }));
});
const evalJs = (expression) => send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });

await send('Page.enable');

const MEASURE = `(() => {
  const doc = document.querySelector('.resume-doc');
  const vw = window.innerWidth;
  const r = (el) => el.getBoundingClientRect();
  // элементы, вылезающие за пределы документа и окна
  const over = [...doc.querySelectorAll('*')].filter(el => {
    const b = r(el);
    return b.width > 0 && (b.right > vw + 0.5 || b.left < -0.5);
  }).map(el => el.className + ' | ' + Math.round(r(el).left) + '..' + Math.round(r(el).right));
  const btns = [...document.querySelectorAll('.resume-btn')].map(el => {
    const b = r(el);
    return { text: el.textContent.trim().slice(0, 24), w: Math.round(b.width), h: Math.round(b.height) };
  });
  const links = [...document.querySelectorAll('.resume-contacts a')].map(el => {
    const b = r(el);
    return { text: el.textContent, h: Math.round(b.height), w: Math.round(b.width) };
  });
  const h2 = document.querySelectorAll('.resume-h2').length;
  const cs = (sel, prop) => {
    const el = document.querySelector(sel);
    return el ? getComputedStyle(el)[prop] : null;
  };
  const gs = (sel) => getComputedStyle(document.querySelector(sel));
  return {
    vw,
    docW: Math.round(r(doc).width),
    docLeft: Math.round(r(doc).left),
    docPadTop: gs('.resume-doc').paddingTop,
    pageBg: gs('.resume-page').backgroundColor,
    docBg: gs('.resume-doc').backgroundColor,
    docShadow: gs('.resume-doc').boxShadow !== 'none',
    docBorderRadius: gs('.resume-doc').borderTopLeftRadius,
    h1Size: cs('.resume-head h1', 'fontSize'),
    h1Weight: cs('.resume-head h1', 'fontWeight'),
    roleColor: cs('.resume-role', 'color'),
    h2Color: cs('.resume-h2', 'color'),
    h2Family: cs('.resume-h2', 'fontFamily'),
    pSize: cs('.resume-p', 'fontSize'),
    pLine: cs('.resume-p', 'lineHeight'),
    gapColor: cs('.resume-skill.is-gap .resume-skill-note', 'color'),
    gapBg: cs('.resume-skill.is-gap .resume-skill-note', 'backgroundColor'),
    quoteBorder: cs('.resume-quote', 'borderLeftColor'),
    planCols: getComputedStyle(document.querySelector('.resume-plan')).gridTemplateColumns,
    over,
    overCount: over.length,
    btns,
    links,
    h2,
  };
})()`;

for (const w of [390, 768, 1440]) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 600 });
  await send('Page.navigate', { url: BASE });
  await sleep(5500);
  const res = await evalJs(MEASURE);
  const v = res.result?.result?.value;
  console.log('\n===== ширина', w, '=====');
  console.log(JSON.stringify(v, null, 2));
}

ws.close(); proc.kill(); process.exit(0);
