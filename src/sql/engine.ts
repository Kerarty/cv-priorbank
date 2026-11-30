/**
 * SQL-движок: sql.js (SQLite в WASM), собирается локально, без сети.
 * WASM подключается через ?url — Vite кладёт файл в сборку, base './' работает и на Pages.
 *
 * Принцип проверки: задания сверяются по РЕЗУЛЬТАТУ, а не по тексту запроса.
 * Значит правильных решений может быть несколько, а «говнокод с правильным ответом» пройдёт —
 * так же, как в жизни. Дополнительно считаем число строк и колонок.
 */

import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url';
import { SCHEMA_SQL, buildSeed, JOB_SEED } from './schema';

export interface QueryResult {
  columns: string[];
  rows: (string | number | null)[][];
  /** Время выполнения в миллисекундах — для честного «почему индекс» */
  ms: number;
  /** План выполнения, если запрос его возвращает */
  plan?: string[];
}

export interface SqlTask {
  id: string;
  /** Что нужно получить */
  goal: string;
  /** Запрос-эталон (не показывается до сдачи) */
  reference: string;
  /** Ожидаемое число строк результата; undefined — любое */
  expectRows?: number;
  /** Колонки, которые обязаны быть в результате (в нижнем регистре) */
  expectColumns: string[];
  /** Сравнивать ли значения построчно (порядок не важен) */
  compareValues: boolean;
  /** Показывать ли как «свободный SQL» в режиме инженера */
  free?: boolean;
  hint: string;
}

let sqlPromise: Promise<SqlJsStatic> | null = null;

function loadEngine(): Promise<SqlJsStatic> {
  sqlPromise ??= initSqlJs({ locateFile: () => wasmUrl });
  return sqlPromise;
}

export class Dwh {
  private db: Database;
  private engine: SqlJsStatic;
  /** Эталонные результаты, посчитанные тем же движком при инициализации */
  private expected = new Map<string, QueryResult>();

  private constructor(db: Database, engine: SqlJsStatic) {
    this.db = db;
    this.engine = engine;
  }

  static async create(): Promise<Dwh> {
    const engine = await loadEngine();
    const db = new engine.Database();
    db.run(SCHEMA_SQL);
    const seed = buildSeed();

    db.run('BEGIN');
    const stmt = (sql: string) => db.prepare(sql);

    const insCcy = stmt('INSERT INTO dim_currency VALUES (?,?,?)');
    for (const r of seed.currencies) insCcy.run(r);
    insCcy.free();

    const insAcc = stmt('INSERT INTO dim_account VALUES (?,?,?,?,?)');
    for (const r of seed.accounts) insAcc.run(r);
    insAcc.free();

    const insFx = stmt('INSERT INTO stg_fx_rates (rate_date,currency,rate,loaded_at,source) VALUES (?,?,?,?,?)');
    for (const r of seed.fx) insFx.run(r);
    insFx.free();

    const insBal = stmt('INSERT INTO fact_balance (account_id,report_date,amount,currency) VALUES (?,?,?,?)');
    for (const r of seed.balances) insBal.run(r);
    insBal.free();

    const insMart = stmt('INSERT INTO mart_balance_byn (account_id,report_date,amount_byn) VALUES (?,?,?)');
    for (const r of seed.mart) insMart.run(r);
    insMart.free();

    const insCtl = stmt('INSERT INTO ctl_totals VALUES (?,?,?)');
    for (const r of seed.ctl) insCtl.run(r);
    insCtl.free();

    const insJob = stmt('INSERT INTO ctl_jobs VALUES (?,?,?,?,?,?)');
    for (const j of JOB_SEED) insJob.run([j.name, j.pos, j.planned, j.finished, j.status, j.dep]);
    insJob.free();

    db.run('COMMIT');

    // Индексы по умолчанию НЕ созданы: задача оптимизации должна быть честной.
    const dwh = new Dwh(db, engine);
    dwh.cacheExpected();
    return dwh;
  }

  /** Прогнать эталонные запросы один раз, чтобы сравнение шло с реальными данными. */
  private cacheExpected(): void {
    for (const task of SQL_TASKS) {
      try {
        this.expected.set(task.id, this.runUnchecked(task.reference));
      } catch {
        // эталон сломан — обнаружится при первом использовании
      }
    }
  }

  private runUnchecked(sql: string): QueryResult {
    const started = performance.now();
    const res = this.db.exec(sql);
    const ms = performance.now() - started;

    if (res.length === 0) {
      return { columns: [], rows: [], ms };
    }

    // Объединяем результаты всех наборов (для нескольких запросов через ;)
    const last = res[res.length - 1]!;
    return {
      columns: last.columns,
      rows: last.values as (string | number | null)[][],
      ms,
    };
  }

  /** Выполнить запрос пользователя. Ошибки синтаксиса возвращаются как исключение. */
  run(sql: string): QueryResult {
    const trimmed = sql.trim();
    if (!trimmed) throw new Error('Пустой запрос');
    const started = performance.now();
    const res = this.db.exec(trimmed);
    const ms = performance.now() - started;

    // PLAN / EXPLAIN QUERY PLAN возвращает свои колонки — сохраняем их как есть
    if (res.length === 0) return { columns: [], rows: [], ms };

    // Берём результат последнего SELECT, чтобы работали многошаговые скрипты
    const last = res[res.length - 1]!;
    return {
      columns: last.columns,
      rows: last.values as (string | number | null)[][],
      ms,
    };
  }

  /** Проверить задание по результату: колонки, число строк, значения. */
  check(taskId: string, result: QueryResult): { ok: boolean; reason?: string } {
    const task = SQL_TASKS.find((t) => t.id === taskId);
    if (!task) return { ok: false, reason: 'неизвестное задание' };

    const ref = this.expected.get(taskId);
    if (!ref) return { ok: false, reason: 'эталон не рассчитан' };

    if (result.columns.length === 0) {
      return { ok: false, reason: 'запрос ничего не вернул' };
    }

    // Колонки: требуется наличие ожидаемых имён (регистр и порядок не важны)
    const have = new Set(result.columns.map((c) => c.toLowerCase()));
    const missing = task.expectColumns.filter((c) => !have.has(c.toLowerCase()));
    if (missing.length) {
      return { ok: false, reason: `в результате нет колонок: ${missing.join(', ')}` };
    }

    if (task.expectRows !== undefined && result.rows.length !== task.expectRows) {
      return {
        ok: false,
        reason: `строк ${result.rows.length}, а должно быть ${task.expectRows}`,
      };
    }

    if (task.compareValues) {
      // Сравниваем с эталоном по выбранным колонкам: берём проекцию.
      const project = (r: QueryResult): string[] => {
        const idx = task.expectColumns.map((c) =>
          r.columns.findIndex((col) => col.toLowerCase() === c.toLowerCase()),
        );
        return r.rows
          .map((row) => idx.map((i) => normalize(row[i])).join('\u0001'))
          .sort();
      };
      const a = project(result);
      const b = project(ref);
      if (a.length !== b.length) {
        return { ok: false, reason: `строк ${a.length}, а должно быть ${b.length}` };
      }
      for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) {
          return { ok: false, reason: 'значения не совпадают с эталоном' };
        }
      }
    }

    return { ok: true };
  }

  /** Вернуть эталонный результат для показа после сдачи. */
  referenceResult(taskId: string): QueryResult | undefined {
    return this.expected.get(taskId);
  }

  /** Применить корректирующую операцию: удалить дубли, догрузить курсы, пересчитать контроль. */
  applyFix(): { removed: number; rowsBefore: number; rowsAfter: number } {
    const before = this.scalar('SELECT COUNT(*) FROM mart_balance_byn');

    this.db.run('BEGIN');
    this.db.run(`
      DELETE FROM mart_balance_byn
      WHERE mart_id NOT IN (
        SELECT MIN(mart_id) FROM mart_balance_byn GROUP BY account_id, report_date
      )
    `);

    // Причина верхнего уровня — незавершённая загрузка курсов за 12-е.
    // Корректная корректирующая операция закрывает её, иначе дубли вернутся на следующем прогоне.
    this.db.run(
      `INSERT INTO stg_fx_rates (rate_date, currency, rate, loaded_at, source)
       SELECT '2026-11-12', code, rate_to_byn, '2026-11-12T01:44:02', 'NB RB'
       FROM dim_currency
       WHERE code NOT IN (SELECT currency FROM stg_fx_rates WHERE rate_date = '2026-11-12')`,
    );

    const after = this.scalar('SELECT COUNT(*) FROM mart_balance_byn');

    // Пересчитать контрольные суммы по фактическому состоянию
    const sum = this.scalar('SELECT ROUND(SUM(amount_byn), 2) FROM mart_balance_byn');
    const fxCount = this.scalar("SELECT COUNT(*) FROM stg_fx_rates WHERE rate_date = '2026-11-12'");

    this.db.run('UPDATE ctl_totals SET actual = ? WHERE check_name = ?', [sum, 'SUM_BALANCE_BYN']);
    this.db.run('UPDATE ctl_totals SET actual = ? WHERE check_name = ?', [after, 'ROW_COUNT_MART']);
    this.db.run('UPDATE ctl_totals SET actual = ? WHERE check_name = ?', [fxCount, 'FX_RATES_LOADED']);

    // Регламент восстановлен: цепочка перезапущена и прошла до конца
    this.db.run("UPDATE ctl_jobs SET status='done', finished_at='01:44' WHERE job_name='job_fx_daily'");
    this.db.run("UPDATE ctl_jobs SET status='done', finished_at='01:51' WHERE job_name='job_mart_rebuild'");
    this.db.run("UPDATE ctl_jobs SET status='done', finished_at='01:58' WHERE job_name='job_ssas_process'");
    this.db.run("UPDATE ctl_jobs SET status='done', finished_at='02:06' WHERE job_name='job_pbi_refresh'");
    this.db.run('COMMIT');

    return { removed: before - after, rowsBefore: before, rowsAfter: after };
  }

  private scalar(sql: string): number {
    const res = this.db.exec(sql);
    if (!res.length || !res[0]!.values.length) return 0;
    return Number(res[0]!.values[0]![0] ?? 0);
  }

  /** Универсальный SELECT для панелей (мониторинг, контрольные суммы). */
  select(sql: string): QueryResult {
    return this.run(sql);
  }

  /** Создать индекс для задачи оптимизации. */
  createIndex(): void {
    this.db.run('CREATE INDEX IF NOT EXISTS ix_mart_acc_period ON mart_balance_byn(account_id, report_date)');
  }

  destroy(): void {
    this.db.close();
    void this.engine;
  }
}

function normalize(v: string | number | null): string {
  if (v === null) return '∅';
  if (typeof v === 'number') return v.toFixed(2);
  return String(v).trim();
}

/** Задания сверки. Эталон хранится как SQL — считается на инициализации. */
export const SQL_TASKS: SqlTask[] = [
  {
    id: 't1',
    goal: 'Найти счета, у которых в витрине за 2026-11-12 больше одной строки',
    reference: `SELECT account_id, COUNT(*) AS rows_cnt
                FROM mart_balance_byn
                WHERE report_date = '2026-11-12'
                GROUP BY account_id
                HAVING COUNT(*) > 1`,
    expectRows: 1237,
    expectColumns: ['account_id', 'rows_cnt'],
    compareValues: false,
    hint: 'GROUP BY по счёту, HAVING по COUNT(*).',
  },
  {
    id: 't2',
    goal: 'Посчитать, на сколько сумма витрины завышена относительно корректной (первая строка по счёту)',
    reference: `WITH kept AS (
                 SELECT m.mart_id, m.account_id, m.amount_byn
                 FROM mart_balance_byn m
                 WHERE m.mart_id = (
                   SELECT MIN(x.mart_id) FROM mart_balance_byn x
                   WHERE x.account_id = m.account_id AND x.report_date = m.report_date
                 )
               )
               SELECT ROUND((SELECT SUM(amount_byn) FROM mart_balance_byn) - SUM(amount_byn), 2) AS diff_byn
               FROM kept`,
    expectRows: 1,
    expectColumns: ['diff_byn'],
    compareValues: true,
    hint: 'CTE: корректные строки — это MIN(mart_id) по счёту. Разница = сумма всех − сумма корректных.',
  },
  {
    id: 't3',
    goal: 'Показать 10 крупнейших расхождений по счетам с именами клиентов',
    reference: `WITH kept AS (
                 SELECT m.account_id, m.amount_byn
                 FROM mart_balance_byn m
                 WHERE m.mart_id = (
                   SELECT MIN(x.mart_id) FROM mart_balance_byn x
                   WHERE x.account_id = m.account_id AND x.report_date = m.report_date
                 )
               ),
               extra AS (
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
               LIMIT 10`,
    expectRows: 10,
    expectColumns: ['account_id', 'client_name', 'diff_byn'],
    compareValues: true,
    hint: 'Лишние строки = всё, что не MIN(mart_id). JOIN с dim_account, ORDER BY DESC, LIMIT 10.',
  },
  {
    id: 't4',
    goal: 'Проверить полноту загрузки курсов: покажите валюты, у которых нет курса за 2026-11-12',
    reference: `SELECT c.code AS currency, c.name,
                      MAX(CASE WHEN f.rate_date = '2026-11-12' THEN f.rate END) AS rate_today
               FROM dim_currency c
               LEFT JOIN stg_fx_rates f ON f.currency = c.code
               WHERE NOT EXISTS (
                 SELECT 1 FROM stg_fx_rates x
                 WHERE x.currency = c.code AND x.rate_date = '2026-11-12'
               )
               GROUP BY c.code, c.name`,
    expectRows: 1,
    expectColumns: ['currency', 'name'],
    compareValues: true,
    hint: 'LEFT JOIN или NOT EXISTS по stg_fx_rates с условием на дату.',
  },
];

/** Задание на индекс — отдельно, потому что проверяет план, а не строки. */
export const INDEX_TASK = {
  goal: 'Ускорить поиск по счёту: создать индекс и сравнить план',
  hint: 'CREATE INDEX по (account_id, report_date), затем EXPLAIN QUERY PLAN.',
  probe: `SELECT * FROM mart_balance_byn WHERE account_id = 'BY30140300137' AND report_date = '2026-11-12'`,
};
