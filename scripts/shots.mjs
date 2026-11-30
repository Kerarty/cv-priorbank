/**
 * Съёмка всех экранов через CDP: прогоняет смену и сохраняет PNG.
 * Запуск: node scripts/shots.mjs [ширина] [высота]
 * Требует запущенный `npm run dev` на :5173.
 */
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';

const W = Number(process.argv[2] ?? 1280);
const H = Number(process.argv[3] ?? 1000);
const OUT = 'D:/study/CV/Priorbank/shots';
mkdirSync(OUT, { recursive: true });

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9333 + Math.floor(Math.random() * 200);
const profile = `C:/Users/kukar/AppData/Local/Temp/edge-shot-${PORT}`;

const proc = spawn(
  EDGE,
  [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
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

async function shot(name, fullPage = false) {
  if (fullPage) {
    // Полный снимок акта: временно снимаем ограничения высоты у оболочки,
    // чтобы весь акт встал в один поток, затем режем по фактической высоте контента.
    await evalJs(`(() => {
      document.documentElement.style.setProperty('--shot', '1');
      const app = document.querySelector('.app');
      if (app) { app.style.minHeight = '0'; app.style.height = 'auto'; }
      document.body.style.overflow = 'visible';
      document.body.style.height = 'auto';
      document.querySelector('.stage')?.style.setProperty('flex', 'none');
    })()`);
    await sleep(500);

    const m = await evalJs(
      `Math.ceil((document.querySelector('[data-act-body]')?.getBoundingClientRect().height ?? 600) + 200)`,
    );
    const height = Math.min(Math.max(Number(m.result?.result?.value ?? H), 600), 9000);
    await send('Emulation.setDeviceMetricsOverride', {
      width: W, height, deviceScaleFactor: 1, mobile: W < 600,
    });
    await sleep(600);
    const res = await send('Page.captureScreenshot', { format: 'png' });
    if (res.result?.data) {
      writeFileSync(`${OUT}/${name}.png`, Buffer.from(res.result.data, 'base64'));
      console.log(`  ✓ ${name}.png (${W}×${height})`);
    } else {
      console.error(`  ! ${name}: пустой ответ`);
    }

    // Возвращаем как было
    await evalJs(`(() => {
      const app = document.querySelector('.app');
      if (app) { app.style.minHeight = ''; app.style.height = ''; }
      document.body.style.overflow = '';
      document.body.style.height = '';
      document.querySelector('.stage')?.style.removeProperty('flex');
    })()`);
    await send('Emulation.setDeviceMetricsOverride', {
      width: W, height: H, deviceScaleFactor: 1, mobile: W < 600,
    });
    await sleep(400);
    return;
  }

  const res = await send('Page.captureScreenshot', { format: 'png' });
  if (!res.result?.data) {
    console.error(`  ! ${name}: пустой ответ`);
    return;
  }
  writeFileSync(`${OUT}/${name}.png`, Buffer.from(res.result.data, 'base64'));
  console.log(`  ✓ ${name}.png`);
}

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: W,
  height: H,
  deviceScaleFactor: 1,
  mobile: W < 600,
});
await send('Page.navigate', { url: 'http://localhost:5173/' });
await sleep(2500);

// чистый старт
await evalJs("localStorage.clear(); location.href='/'");
await sleep(2000);

console.log(`Снимаю ${W}×${H}:`);
await shot(`title-${W}`);

// --- акт 1 ---
await evalJs("document.querySelector('.title-actions button').click()");
await sleep(700);
await shot(`act1-${W}`, true);

await evalJs(`(async () => {
  const ans = {'HD-48211':'Инцидент','HD-48214':'Запрос на обслуживание','HD-48215':'Проблема','HD-48216':'Изменение'};
  for (const art of [...document.querySelectorAll('article.panel')]) {
    const id = art.querySelector('.panel-title')?.textContent?.trim();
    if (ans[id]) [...art.querySelectorAll('button[role="radio"]')].find(b=>b.textContent.includes(ans[id]))?.click();
    await new Promise(r=>setTimeout(r,60));
  }
  await new Promise(r=>setTimeout(r,400));
})()`);

// --- акт 2 ---
await evalJs("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Дальше: 23:30'))?.click()");
await sleep(600);
await shot(`act2-${W}`, true);
await evalJs(`(async () => {
  document.querySelectorAll('.job')[1]?.click();
  await new Promise(r=>setTimeout(r,100));
  [...document.querySelectorAll('button')].find(b=>b.textContent.includes('Подтвердить разрыв'))?.click();
  await new Promise(r=>setTimeout(r,400));
})()`);

// --- акт 3 ---
await evalJs("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Дальше: 00:40'))?.click()");
await sleep(600);
await shot(`act3-${W}`, true);
await evalJs(`(async () => {
  document.querySelectorAll('.choice')[1]?.click();
  await new Promise(r=>setTimeout(r,120));
  [...document.querySelectorAll('button')].find(b=>b.textContent.includes('Зафиксировать причину'))?.click();
  await new Promise(r=>setTimeout(r,400));
  const prev=[...document.querySelectorAll('.choice')].slice(4);
  [0,1,3].forEach(i=>prev[i]?.click());
  await new Promise(r=>setTimeout(r,120));
  [...document.querySelectorAll('button')].find(b=>b.textContent.includes('Применить меры'))?.click();
  await new Promise(r=>setTimeout(r,400));
})()`);

// --- акт 4 ---
await evalJs("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Дальше: 01:20'))?.click()");
await sleep(2500);
await shot(`act4-${W}`, true);
await evalJs(`(async () => {
  for (let i=0;i<4;i++) {
    [...document.querySelectorAll('.sql-chips .sql-chip')].slice(0,4)[i]?.click();
    await new Promise(r=>setTimeout(r,150));
    document.querySelector('.editor-actions .sql-chip')?.click();
    await new Promise(r=>setTimeout(r,120));
    [...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Выполнить')?.click();
    await new Promise(r=>setTimeout(r,650));
  }
  await new Promise(r=>setTimeout(r,400));
})()`);
await shot(`act4solved-${W}`, true);
await evalJs(`(async () => {
  const cb=document.querySelector('#fix-confirm');
  if(cb){cb.checked=true;cb.dispatchEvent(new Event('change',{bubbles:true}));}
  await new Promise(r=>setTimeout(r,120));
  [...document.querySelectorAll('button')].find(b=>b.textContent.includes('Применить коррекцию'))?.click();
  await new Promise(r=>setTimeout(r,800));
})()`);

// --- акт 5 ---
await evalJs("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Дальше: 03:00'))?.click()");
await sleep(600);
await shot(`act5-${W}`, true);
await evalJs(`(async () => {
  const w=['grant','deny','grant','deny','grant'];
  [...document.querySelectorAll('.access-card')].forEach((c,i)=>c.querySelector('button[data-value="'+w[i]+'"]')?.click());
  await new Promise(r=>setTimeout(r,500));
})()`);

// --- акт 6 ---
await evalJs("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Дальше: 04:30'))?.click()");
await sleep(600);
await shot(`act6-${W}`, true);
await evalJs(`(async () => {
  for(let i=0;i<6;i++){document.querySelector('.order-item[data-taken="false"]')?.click();await new Promise(r=>setTimeout(r,70));}
  await new Promise(r=>setTimeout(r,300));
})()`);
await shot(`act6smoke-${W}`, true);
await evalJs(`(async () => {
  [...document.querySelectorAll('.choice')].find(c=>c.textContent.includes('Откатываю'))?.click();
  await new Promise(r=>setTimeout(r,400));
})()`);

// --- акт 7 ---
await evalJs("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Дальше: 06:00'))?.click()");
await sleep(700);
await shot(`act7-${W}`, true);

// режим инженера: посмотрим SQL-консоль
await evalJs("localStorage.clear(); location.href='/'");
await sleep(1800);

// консольные ошибки
const errs = await evalJs(`JSON.stringify(window.__errors ?? [])`);
console.log('JS-ошибки:', errs.result?.result?.value ?? 'нет данных');

ws.close();
proc.kill();
console.log('Готово.');
