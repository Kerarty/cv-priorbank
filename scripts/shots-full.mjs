/**
 * Полные снимки актов: прокручиваем окно шагами и склеиваем кадры.
 * Запуск: node scripts/shots-full.mjs [ширина] [высота]
 */
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';

const W = Number(process.argv[2] ?? 1280);
const H = Number(process.argv[3] ?? 1000);
const OUT = 'D:/study/CV/Priorbank/shots';
mkdirSync(OUT, { recursive: true });

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9600 + Math.floor(Math.random() * 200);
const proc = spawn(
  EDGE,
  [
    '--headless=new', '--disable-gpu', '--hide-scrollbars',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=C:/Users/kukar/AppData/Local/Temp/edge-shot-${PORT}`,
    `--window-size=${W},${H}`,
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
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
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

/** Скролл + снимок по частям */
async function capture(name) {
  // высота документа и текущая позиция
  const m = await evalJs(`(() => {
    const se = document.scrollingElement;
    return { h: se.scrollHeight, vh: window.innerHeight };
  })()`);
  const docH = Number(m.result?.result?.value?.h ?? H);
  const vh = Number(m.result?.result?.value?.vh ?? H);
  const parts = Math.max(1, Math.ceil(docH / vh));

  for (let i = 0; i < parts; i++) {
    await evalJs(`window.scrollTo(0, ${i * vh})`);
    await sleep(450);
    const res = await send('Page.captureScreenshot', { format: 'png' });
    if (!res.result?.data) {
      console.error(`  ! ${name} part ${i}`);
      continue;
    }
    writeFileSync(`${OUT}/${name}-p${i + 1}.png`, Buffer.from(res.result.data, 'base64'));
  }
  await evalJs('window.scrollTo(0,0)');
  await sleep(250);
  console.log(`  ✓ ${name}: ${parts} ч. (${docH}px)`);
}

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: W, height: H, deviceScaleFactor: 1, mobile: W < 600,
});
await send('Page.navigate', { url: 'http://localhost:5173/' });
await sleep(2500);
await evalJs("localStorage.clear(); location.href='/'");
await sleep(2000);

console.log(`Сегменты ${W}×${H}:`);
await capture('title');

await evalJs("document.querySelector('.title-actions button').click()");
await sleep(800);
await capture('act1');

await evalJs(`(async () => {
  const ans = {'HD-48211':'Инцидент','HD-48214':'Запрос на обслуживание','HD-48215':'Проблема','HD-48216':'Изменение'};
  for (const art of [...document.querySelectorAll('article.panel')]) {
    const id = art.querySelector('.panel-title')?.textContent?.trim();
    if (ans[id]) [...art.querySelectorAll('button[role="radio"]')].find(b=>b.textContent.includes(ans[id]))?.click();
    await new Promise(r=>setTimeout(r,80));
  }
  await new Promise(r=>setTimeout(r,500));
})()`);
await evalJs("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Дальше: 23:30'))?.click()");
await sleep(800);
await capture('act2');

await evalJs(`(async () => {
  document.querySelectorAll('.job')[1]?.click();
  await new Promise(r=>setTimeout(r,120));
  [...document.querySelectorAll('button')].find(b=>b.textContent.includes('Подтвердить разрыв'))?.click();
  await new Promise(r=>setTimeout(r,450));
})()`);
await evalJs("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Дальше: 00:40'))?.click()");
await sleep(800);
await capture('act3');

await evalJs(`(async () => {
  document.querySelectorAll('.choice')[1]?.click();
  await new Promise(r=>setTimeout(r,150));
  [...document.querySelectorAll('button')].find(b=>b.textContent.includes('Зафиксировать причину'))?.click();
  await new Promise(r=>setTimeout(r,500));
  const prev=[...document.querySelectorAll('.choice')].slice(4);
  [0,1,3].forEach(i=>prev[i]?.click());
  await new Promise(r=>setTimeout(r,150));
  [...document.querySelectorAll('button')].find(b=>b.textContent.includes('Применить меры'))?.click();
  await new Promise(r=>setTimeout(r,500));
})()`);
await evalJs("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Дальше: 01:20'))?.click()");
await sleep(3000);
await capture('act4');

await evalJs(`(async () => {
  for (let i=0;i<4;i++) {
    [...document.querySelectorAll('.sql-chips .sql-chip')].slice(0,4)[i]?.click();
    await new Promise(r=>setTimeout(r,180));
    document.querySelector('.editor-actions .sql-chip')?.click();
    await new Promise(r=>setTimeout(r,150));
    [...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Выполнить')?.click();
    await new Promise(r=>setTimeout(r,700));
  }
  await new Promise(r=>setTimeout(r,500));
})()`);
await capture('act4solved');

await evalJs(`(async () => {
  const cb=document.querySelector('#fix-confirm');
  if(cb){cb.checked=true;cb.dispatchEvent(new Event('change',{bubbles:true}));}
  await new Promise(r=>setTimeout(r,150));
  [...document.querySelectorAll('button')].find(b=>b.textContent.includes('Применить коррекцию'))?.click();
  await new Promise(r=>setTimeout(r,900));
})()`);
await evalJs("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Дальше: 03:00'))?.click()");
await sleep(800);
await capture('act5');

await evalJs(`(async () => {
  const w=['grant','deny','grant','deny','grant'];
  [...document.querySelectorAll('.access-card')].forEach((c,i)=>c.querySelector('button[data-value="'+w[i]+'"]')?.click());
  await new Promise(r=>setTimeout(r,600));
})()`);
await evalJs("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Дальше: 04:30'))?.click()");
await sleep(800);
await capture('act6');

await evalJs(`(async () => {
  for(let i=0;i<6;i++){document.querySelector('.order-item[data-taken="false"]')?.click();await new Promise(r=>setTimeout(r,90));}
  await new Promise(r=>setTimeout(r,400));
})()`);
await capture('act6smoke');

await evalJs(`(async () => {
  [...document.querySelectorAll('.choice')].find(c=>c.textContent.includes('Откатываю'))?.click();
  await new Promise(r=>setTimeout(r,450));
})()`);
await evalJs("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Дальше: 06:00'))?.click()");
await sleep(900);
await capture('act7');

// режим инженера
await evalJs("[...document.querySelectorAll('.mode button')].find(b=>b.textContent.trim()==='Инженер')?.click()");
await sleep(600);
await capture('engineer');

ws.close();
proc.kill();
console.log('Готово.');
