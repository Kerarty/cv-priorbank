/** Акт 4 · Сверка: живой SQL-движок, задания по результату, корректирующая операция. */

import { h, on } from '../core/dom';
import { store, type ShiftState } from '../core/state';
import { Dwh, SQL_TASKS, type QueryResult } from '../sql/engine';
import { chip, verdict, resultTable } from '../ui/blocks';
import { frameBlock, candidateNote } from '../ui/frame';
import { money, count } from '../core/format';

let dwhPromise: Promise<Dwh> | null = null;
let dwh: Dwh | null = null;
let bootError: string | null = null;

function ensureEngine(): Promise<Dwh> {
  if (dwh) return Promise.resolve(dwh);
  if (!dwhPromise) {
    dwhPromise = Dwh.create().then(
      (instance) => {
        dwh = instance;
        return instance;
      },
      (err) => {
        bootError = err instanceof Error ? err.message : String(err);
        throw err;
      },
    );
  }
  return dwhPromise;
}

/** Эфемерный UI-стейт лаборатории — не сохраняется между сессиями. */
const lab = {
  taskId: SQL_TASKS[0]!.id,
  sql: '',
  result: null as QueryResult | null,
  error: null as string | null,
  check: null as { ok: boolean; reason?: string } | null,
};

export function actReconcile(s: ShiftState): HTMLElement {
  const root = h('div', { class: 'stack', style: '--stack-gap:16px' });

  const solved = SQL_TASKS.filter((t) => s.sql[t.id]).length;
  root.appendChild(
    h(
      'div',
      { class: 'act-meta' },
      chip('01:20 · сверка витрины'),
      chip(`${solved} из ${SQL_TASKS.length} запросов`, solved === SQL_TASKS.length ? 'ok' : 'default'),
      chip(s.fixed ? 'данные исправлены' : 'данные расходятся', s.fixed ? 'ok' : 'fail'),
    ),
  );

  if (s.mode === 'recruiter') root.appendChild(frameBlock(4));

  // Загрузка движка
  if (!dwh) {
    root.appendChild(bootCard());
    const p = ensureEngine();
    if (p) p.then(() => rerender()).catch(() => rerender());
    return root;
  }

  if (bootError) {
    root.appendChild(
      h('div', { class: 'sql-error', role: 'alert' }, `SQL-движок не запустился: ${bootError}`),
    );
    return root;
  }

  root.appendChild(controlPanel(s));
  root.appendChild(labPanel(s));

  if (solved === SQL_TASKS.length && !s.fixed) root.appendChild(fixPanel());
  if (s.fixed) {
    root.appendChild(
      verdict(
        true,
        'Дубли удалены, курсы за 12-е догружены, контрольные суммы сошлись. Цепочка загрузки ' +
          'перезапущена и прошла до Power BI.',
      ),
    );
    root.appendChild(
      h(
        'div',
        { class: 'btn-row' },
        h(
          'button',
          { class: 'btn btn-primary', type: 'button', onclick: () => store.go(5) },
          'Дальше: 03:00 · доступы',
          h('span', { 'aria-hidden': 'true' }, '→'),
        ),
      ),
    );
  }

  return root;
}

function bootCard(): HTMLElement {
  return h(
    'section',
    { class: 'panel' },
    h(
      'div',
      { class: 'panel-head' },
      h('span', { class: 'panel-title' }, 'Контрольные суммы · ctl_totals'),
      chip('загрузка движка'),
    ),
    h(
      'div',
      { class: 'panel-body' },
      h(
        'p',
        { class: 'lead', style: 'font-size:0.9rem' },
        'Поднимаем SQLite в браузере и разворачиваем мини-LDWH: 1 500 счетов, ' +
          '45 000 остатков, витрина с дублями. Это займёт меньше секунды.',
      ),
      h('div', { class: 'boot-bar', 'aria-hidden': 'true' }, h('i')),
    ),
  );
}

function controlPanel(s: ShiftState): HTMLElement {
  const panel = h('section', { class: 'panel' });
  panel.appendChild(
    h(
      'div',
      { class: 'panel-head' },
      h('span', { class: 'panel-title' }, 'Контрольные суммы · ctl_totals'),
      chip(s.fixed ? 'сходится' : 'расхождение', s.fixed ? 'ok' : 'fail'),
    ),
  );

  const body = h('div', { class: 'panel-body' });
  const rows = dwh!.select('SELECT check_name, expected, actual FROM ctl_totals').rows;

  for (const [name, expected, actual] of rows) {
    const exp = Number(expected);
    const act = Number(actual);
    const ok = Math.abs(exp - act) < 0.02;
    const isMoney = String(name).startsWith('SUM_');

    body.appendChild(
      h(
        'div',
        { class: 'kv' },
        h(
          'span',
          { class: 'kv-k' },
          h('span', { class: 'mono', style: 'font-size:11px' }, String(name)),
          h(
            'span',
            { style: `margin-left:6px;color:${ok ? 'var(--ok)' : 'var(--fail)'}` },
            ok ? '✓' : '!',
          ),
        ),
        h(
          'span',
          { class: 'kv-v', style: ok ? '' : 'color:#ff9b91' },
          isMoney
            ? `${money(act)} из ${money(exp)}`
            : `${count(act)} из ${count(exp)}`,
        ),
      ),
    );
  }

  if (!s.fixed) {
    body.appendChild(
      h(
        'p',
        { style: 'margin-top:11px;font-size:12px;color:var(--smoke);line-height:1.55' },
        'Расхождение — не повод паниковать. Сначала надо понять, какие счета его дают: ' +
          'это и делают задания ниже.',
      ),
    );
  }

  panel.appendChild(body);
  return panel;
}

function labPanel(s: ShiftState): HTMLElement {
  const panel = h('section', { class: 'panel' });
  const task = SQL_TASKS.find((t) => t.id === lab.taskId) ?? SQL_TASKS[0]!;
  const solved = Boolean(s.sql[task.id]);
  const isEngineer = s.mode === 'engineer';

  panel.appendChild(
    h(
      'div',
      { class: 'panel-head' },
      h('span', { class: 'panel-title' }, isEngineer ? 'SQL-консоль' : 'Сверка: четыре запроса'),
      chip(isEngineer ? 'режим инженера' : 'режим рекрутера'),
    ),
  );

  const body = h('div', { class: 'panel-body stack', style: '--stack-gap:12px' });

  body.appendChild(schemaHint());

  // Чипы заданий
  const chips = h('div', { class: 'sql-chips', role: 'tablist', 'aria-label': 'Задания сверки' });
  for (const t of SQL_TASKS) {
    const done = Boolean(s.sql[t.id]);
    const btn = h(
      'button',
      {
        type: 'button',
        class: 'sql-chip',
        'data-done': done ? 'true' : 'false',
        role: 'tab',
        'aria-selected': lab.taskId === t.id ? 'true' : 'false',
      },
      `${done ? '✓ ' : ''}${shortGoal(t.goal)}`,
    );
    on(btn, 'click', () => {
      lab.taskId = t.id;
      lab.sql = '';
      lab.result = null;
      lab.check = null;
      lab.error = null;
      rerender();
    });
    chips.appendChild(btn);
  }
  body.appendChild(chips);

  body.appendChild(
    h(
      'div',
      { class: 'sql-goal' },
      h('span', { class: 'sql-goal-k' }, solved ? 'выполнено' : 'задание'),
      h('span', { class: 'sql-goal-v' }, task.goal),
    ),
  );

  if (!isEngineer && !solved) {
    body.appendChild(h('div', { class: 'note' }, h('div', {}, h('b', {}, 'Подсказка: '), task.hint)));
  }

  // Редактор
  const editor = h('div', { class: 'editor' });
  editor.appendChild(
    h(
      'div',
      { class: 'editor-bar' },
      h('span', { class: 'editor-dots', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')),
      h('span', { class: 'editor-title' }, 'ldwh · mart_balance_byn'),
      h('span', { class: 'editor-title', style: 'text-align:right;flex:0' }, 'Ctrl+↵'),
    ),
  );

  const ta = h('textarea', {
    id: 'sql-editor',
    spellcheck: 'false',
    rows: '8',
    'aria-label': 'SQL-запрос',
    placeholder: '-- введите SELECT',
  }) as HTMLTextAreaElement;
  ta.value = lab.sql;
  on(ta, 'input', () => {
    lab.sql = ta.value;
  });
  on(ta, 'keydown', (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') {
      ev.preventDefault();
      void runTask(task.id);
    }
  });
  editor.appendChild(ta);

  const actions = h('div', { class: 'editor-actions' });

  if (!isEngineer && !solved) {
    const presets = h('div', { class: 'sql-chips' });
    for (const preset of presetQueries(task.id)) {
      const b = h('button', { type: 'button', class: 'sql-chip' }, preset.label);
      on(b, 'click', () => {
        // Источник правды — само поле: замыкание может устареть после перерисовки
        const field = document.getElementById('sql-editor') as HTMLTextAreaElement | null;
        lab.sql = preset.sql;
        if (field) {
          field.value = preset.sql;
          field.focus();
        }
      });
      presets.appendChild(b);
    }
    actions.appendChild(presets);
  }

  const runBtn = h('button', { class: 'btn btn-primary btn-sm', type: 'button' }, 'Выполнить');
  on(runBtn, 'click', () => void runTask(task.id));
  actions.appendChild(runBtn);
  editor.appendChild(actions);
  body.appendChild(editor);

  if (lab.result) {
    body.appendChild(
      h(
        'div',
        { class: 'sql-meta' },
        h('span', {}, 'строк: ', h('b', {}, String(lab.result.rows.length))),
        h('span', {}, 'колонок: ', h('b', {}, String(lab.result.columns.length))),
        h('span', {}, 'время: ', h('b', {}, `${lab.result.ms.toFixed(1)} мс`)),
      ),
    );
    body.appendChild(resultTable(lab.result.columns, lab.result.rows));
  }

  if (lab.error) {
    body.appendChild(h('div', { class: 'sql-error', role: 'alert' }, lab.error));
  }

  if (lab.check) {
    body.appendChild(
      verdict(
        lab.check.ok,
        lab.check.ok
          ? 'Запрос вернул именно то, что нужно. Задание зачтено.'
          : `Не совпадает с эталоном: ${lab.check.reason ?? 'другой результат'}.`,
      ),
    );
    if (s.mode === 'recruiter' && task.id in s.sql) {
      body.appendChild(
        candidateNote(
          Boolean(s.sql[task.id]),
          s.sql[task.id]
            ? 'Доводит проверку данных до воспроизводимого результата: не «посмотрел глазами», а посчитал запросом.'
            : 'Пока не доводит проверку до результата. Это нормально для входа: SQL-практика закрывается за месяц. ' +
              'Важно, что он пробует и читает ошибку, а не бросает.',
        ),
      );
    }
  }

  // «Показать решение»: после двух неудач или в режиме инженера
  if (!solved && (isEngineer || (s.attempts[task.id] ?? 0) >= 2)) {
    const sol = h('div', { class: 'solution', hidden: true });
    sol.appendChild(h('p', { style: 'font-size:12px;color:var(--smoke)' }, 'Эталонный запрос:'));
    sol.appendChild(h('pre', {}, task.reference));
    const showBtn = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, 'Показать решение');
    on(showBtn, 'click', () => {
      sol.hidden = !sol.hidden;
      showBtn.textContent = sol.hidden ? 'Показать решение' : 'Скрыть решение';
    });
    body.appendChild(h('div', { class: 'btn-row', style: 'margin-top:0' }, showBtn));
    body.appendChild(sol);
  }

  panel.appendChild(body);
  return panel;
}

async function runTask(taskId: string, sqlInput?: string): Promise<void> {
  // Запрос берём из поля: так исключены расхождения с устаревшим замыканием
  const field = document.getElementById('sql-editor') as HTMLTextAreaElement | null;
  const sql = (sqlInput ?? field?.value ?? lab.sql).trim();
  lab.sql = sql;

  let engine: Dwh;
  try {
    engine = await ensureEngine();
  } catch {
    rerender();
    return;
  }
  if (!engine) {
    rerender();
    return;
  }
  lab.error = null;
  lab.check = null;

  try {
    lab.result = engine.run(sql);
    const check = engine.check(taskId, lab.result);
    lab.check = check;

    if (check.ok) {
      store.update((cur) => ({
        sql: { ...cur.sql, [taskId]: true },
        mistakes: omitKey(cur.mistakes, `sql:${taskId}`),
      }));
      store.log(`Сверка: ${shortGoal(SQL_TASKS.find((t) => t.id === taskId)!.goal)} — зачтено`, 'ok');
    } else {
      store.update((cur) => ({
        attempts: { ...cur.attempts, [taskId]: (cur.attempts[taskId] ?? 0) + 1 },
        mistakes: { ...cur.mistakes, [`sql:${taskId}`]: 'не сошлось' },
      }));
      store.log(`Сверка: ${shortGoal(SQL_TASKS.find((t) => t.id === taskId)!.goal)} — результат не сошёлся`, 'warn');
    }
  } catch (e) {
    lab.error = e instanceof Error ? e.message : String(e);
    lab.result = null;
    store.update((cur) => ({
      attempts: { ...cur.attempts, [taskId]: (cur.attempts[taskId] ?? 0) + 1 },
    }));
  }
  rerender();
}

/** Пометка для чипов заданий. */
export function markAttempt(taskId: string): void {
  store.update((cur) => ({ attempts: { ...cur.attempts, [taskId]: (cur.attempts[taskId] ?? 0) + 1 } }));
}

function shortGoal(goal: string): string {
  const g = goal
    .replace(/^Показать |^Найти |^Посчитать, /, '')
    .replace(/^Проверить полноту загрузки курсов: /, 'нет курса за 12-е');
  const cut = g.split(/[,:]/)[0]!;
  return cut.length > 34 ? cut.slice(0, 32) + '…' : cut;
}

function schemaHint(): HTMLElement {
  const tables: [string, string][] = [
    ['dim_account', 'account_id, client_name, branch, currency, product'],
    ['dim_currency', 'code, name, rate_to_byn'],
    ['stg_fx_rates', 'rate_date, currency, rate, loaded_at, source'],
    ['fact_balance', 'account_id, report_date, amount, currency'],
    ['mart_balance_byn', 'mart_id, account_id, report_date, amount_byn'],
    ['ctl_totals', 'check_name, expected, actual'],
    ['ctl_jobs', 'job_name, chain_pos, planned_at, status, depends_on'],
  ];

  return h(
    'details',
    { class: 'schema-hint' },
    h('summary', {}, 'Схема данных · 7 таблиц'),
    h(
      'div',
      { class: 'schema-list' },
      ...tables.map(([name, cols]) =>
        h('div', { class: 'schema-row' }, h('b', { class: 'mono' }, name), h('span', {}, cols)),
      ),
    ),
  );
}

function presetQueries(taskId: string): { label: string; sql: string }[] {
  const presets: Record<string, { label: string; sql: string }[]> = {
    t1: [
      {
        label: 'GROUP BY + HAVING',
        sql: `SELECT account_id, COUNT(*) AS rows_cnt
FROM mart_balance_byn
WHERE report_date = '2026-11-12'
GROUP BY account_id
HAVING COUNT(*) > 1;`,
      },
      {
        label: 'Оконная функция',
        sql: `SELECT account_id, cnt AS rows_cnt
FROM (
  SELECT account_id,
         COUNT(*) OVER (PARTITION BY account_id) AS cnt
  FROM mart_balance_byn
  WHERE report_date = '2026-11-12'
)
WHERE cnt > 1
GROUP BY account_id, cnt;`,
      },
    ],
    t2: [
      {
        label: 'CTE + MIN(mart_id)',
        sql: `WITH kept AS (
  SELECT m.mart_id, m.account_id, m.amount_byn
  FROM mart_balance_byn m
  WHERE m.mart_id = (
    SELECT MIN(x.mart_id) FROM mart_balance_byn x
    WHERE x.account_id = m.account_id AND x.report_date = m.report_date
  )
)
SELECT ROUND((SELECT SUM(amount_byn) FROM mart_balance_byn) - SUM(amount_byn), 2) AS diff_byn
FROM kept;`,
      },
    ],
    t3: [
      {
        label: 'Топ-10 с клиентами',
        sql: `WITH kept AS (
  SELECT m.account_id, m.amount_byn
  FROM mart_balance_byn m
  WHERE m.mart_id = (
    SELECT MIN(x.mart_id) FROM mart_balance_byn x
    WHERE x.account_id = m.account_id AND x.report_date = m.report_date
  )
), extra AS (
  SELECT m.account_id, ROUND(SUM(m.amount_byn), 2) AS diff_byn
  FROM mart_balance_byn m
  WHERE m.mart_id > (
    SELECT MIN(x.mart_id) FROM mart_balance_byn x
    WHERE x.account_id = m.account_id AND x.report_date = m.report_date
  )
  GROUP BY m.account_id
)
SELECT e.account_id, a.client_name, e.diff_byn
FROM extra e
JOIN dim_account a ON a.account_id = e.account_id
ORDER BY e.diff_byn DESC
LIMIT 10;`,
      },
    ],
    t4: [
      {
        label: 'NOT EXISTS',
        sql: `SELECT c.code AS currency, c.name
FROM dim_currency c
WHERE NOT EXISTS (
  SELECT 1 FROM stg_fx_rates x
  WHERE x.currency = c.code AND x.rate_date = '2026-11-12'
)
GROUP BY c.code, c.name;`,
      },
      {
        label: 'LEFT JOIN',
        sql: `SELECT c.code AS currency, c.name
FROM dim_currency c
LEFT JOIN stg_fx_rates f
  ON f.currency = c.code AND f.rate_date = '2026-11-12'
WHERE f.currency IS NULL
GROUP BY c.code, c.name;`,
      },
    ],
  };
  return presets[taskId] ?? [];
}

function fixPanel(): HTMLElement {
  const panel = h('section', { class: 'panel' });
  panel.appendChild(
    h(
      'div',
      { class: 'panel-head' },
      h('span', { class: 'panel-title' }, 'Корректирующая операция'),
      chip('требует подтверждения'),
    ),
  );

  const body = h('div', { class: 'panel-body stack', style: '--stack-gap:11px' });
  body.appendChild(
    h(
      'p',
      { class: 'lead', style: 'font-size:0.94rem;max-width:none' },
      'Все четыре запроса сошлись. Данные пора приводить в порядок — по регламенту, а не построчно руками.',
    ),
  );

  body.appendChild(
    h(
      'div',
      { class: 'solution' },
      h('p', { style: 'font-size:12px;color:var(--smoke);margin-bottom:6px' }, 'Что выполнит операция:'),
      h(
        'pre',
        {},
        `DELETE FROM mart_balance_byn
WHERE mart_id NOT IN (
  SELECT MIN(mart_id) FROM mart_balance_byn
  GROUP BY account_id, report_date
);
-- догрузка курсов за 12-е и пересчёт ctl_totals`,
      ),
    ),
  );

  body.appendChild(
    h(
      'div',
      { class: 'note' },
      h(
        'div',
        {},
        h('b', {}, 'Почему это безопасно: '),
        'удаляются только повторные строки по одному счёту и дате, первая строка (MIN mart_id) остаётся. ' +
          'В жизни перед этим — бэкап и согласование по регламенту.',
      ),
    ),
  );

  const confirm = h('input', { type: 'checkbox', id: 'fix-confirm', class: 'check' });
  body.appendChild(
    h('label', { class: 'check-row', for: 'fix-confirm' }, confirm, h('span', {}, 'Понимаю, что операция изменит данные витрины')),
  );

  const btn = h('button', { class: 'btn btn-primary', type: 'button', disabled: true }, 'Применить коррекцию');
  on(confirm, 'change', () => {
    btn.disabled = !(confirm as HTMLInputElement).checked;
  });
  on(btn, 'click', () => {
    if (!dwh) return;
    const res = dwh.applyFix();
    store.update({ fixed: true });
    store.log(`Коррекция: удалено ${res.removed} дублей, контрольные суммы пересчитаны`, 'ok', '01:44');
    rerender();
  });

  body.appendChild(h('div', { class: 'btn-row' }, btn));
  panel.appendChild(body);
  return panel;
}

/** Перерисовать текущий акт через мост, который выставляет main.ts. */
function rerender(): void {
  const bridge = (window as unknown as { __renderCurrent?: () => void }).__renderCurrent;
  bridge?.();
}

function omitKey<T>(obj: Record<string, T>, key: string): Record<string, T> {
  const next = { ...obj };
  delete next[key];
  return next;
}
