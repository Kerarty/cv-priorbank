/**
 * Проверка сида и заданий вне браузера: тот же sql.js и тот же код схемы.
 * Транспиляция — esbuild из состава Vite, поэтому проверяется реальный TS.
 * Запуск: node scripts/verify-engine.mjs
 */
import initSqlJs from 'sql.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { transform } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const src = readFileSync(join(root, 'src/sql/schema.ts'), 'utf8');
const { code } = await transform(src, { loader: 'ts', format: 'esm', target: 'es2022' });

const mod = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
const { SCHEMA_SQL, buildSeed, JOB_SEED } = mod;

const SQL = await initSqlJs({ locateFile: () => join(root, 'node_modules/sql.js/dist/sql-wasm.wasm') });
const db = new SQL.Database();
db.run(SCHEMA_SQL);

const seed = buildSeed();

function insert(sql, rows) {
  const st = db.prepare(sql);
  for (const r of rows) st.run(r);
  st.free();
}

db.run('BEGIN');
insert('INSERT INTO dim_currency VALUES (?,?,?)', seed.currencies);
insert('INSERT INTO dim_account VALUES (?,?,?,?,?)', seed.accounts);
insert('INSERT INTO stg_fx_rates (rate_date,currency,rate,loaded_at,source) VALUES (?,?,?,?,?)', seed.fx);
insert('INSERT INTO fact_balance (account_id,report_date,amount,currency) VALUES (?,?,?,?)', seed.balances);
insert('INSERT INTO mart_balance_byn (account_id,report_date,amount_byn) VALUES (?,?,?)', seed.mart);
insert('INSERT INTO ctl_totals VALUES (?,?,?)', seed.ctl);
insert(
  'INSERT INTO ctl_jobs VALUES (?,?,?,?,?,?)',
  JOB_SEED.map((j) => [j.name, j.pos, j.planned, j.finished, j.status, j.dep]),
);
db.run('COMMIT');

const q = (sql) => {
  const res = db.exec(sql);
  if (!res.length) return { columns: [], rows: [] };
  return { columns: res[res.length - 1].columns, rows: res[res.length - 1].values };
};

const fail = [];
const check = (label, cond, extra = '') => {
  console.log(`${cond ? '  OK  ' : ' FAIL '} ${label}${extra ? ' — ' + extra : ''}`);
  if (!cond) fail.push(label);
};

console.log('\n=== СХЕМА ===');
const tables = q("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name");
check('таблиц 7', tables.rows.length === 7, tables.rows.map((r) => r[0]).join(', '));

console.log('\n=== СИД ===');
const c = q(`SELECT
  (SELECT COUNT(*) FROM dim_account),
  (SELECT COUNT(*) FROM fact_balance),
  (SELECT COUNT(*) FROM mart_balance_byn),
  (SELECT COUNT(*) FROM stg_fx_rates)`);
const [accN, balN, martN, fxN] = c.rows[0];
check('счетов 1500', accN === 1500, String(accN));
check('балансов 45 000', balN === 45000, String(balN));
check('витрина 2 737 строк (1500 + 1237)', martN === 2737, String(martN));
check('курсов 7 (4 за 11-е + 3 за 12-е)', fxN === 7, String(fxN));

const dupN = q(`SELECT COUNT(*) FROM (
  SELECT account_id FROM mart_balance_byn WHERE report_date='2026-11-12'
  GROUP BY account_id HAVING COUNT(*)>1)`);
check('счетов с дублями 1237', dupN.rows[0][0] === 1237, String(dupN.rows[0][0]));

console.log('\n=== ЦЕЛОСТНОСТЬ ===');
const ccyBad = q(`SELECT COUNT(*) FROM fact_balance b
  JOIN dim_account a USING(account_id) WHERE b.currency <> a.currency`);
check('валюта баланса совпадает со счётом', ccyBad.rows[0][0] === 0, String(ccyBad.rows[0][0]));

const dates = q('SELECT COUNT(DISTINCT report_date) FROM fact_balance');
check('у счёта 30 разных дат', dates.rows[0][0] === 30, String(dates.rows[0][0]));

const perDate = q('SELECT report_date, COUNT(*) FROM fact_balance GROUP BY report_date ORDER BY report_date DESC LIMIT 2');
check('на отчётную дату 1500 балансов', perDate.rows[0][0] === '2026-11-12' && perDate.rows[0][1] === 1500,
  JSON.stringify(perDate.rows));

const fxDay = q("SELECT COUNT(*) FROM stg_fx_rates WHERE rate_date='2026-11-12'");
check('за 12-е неполная загрузка (3 из 4)', fxDay.rows[0][0] === 3, String(fxDay.rows[0][0]));

console.log('\n=== КОНТРОЛЬНЫЕ СУММЫ ===');
const ctl = q('SELECT * FROM ctl_totals');
for (const [name, exp, act] of ctl.rows) {
  console.log(`  ${name}: эталон ${exp}, факт ${act}`);
}
const sumRow = ctl.rows.find((r) => r[0] === 'SUM_BALANCE_BYN');
const rowRow = ctl.rows.find((r) => r[0] === 'ROW_COUNT_MART');
check('сумма расходится', Math.abs(sumRow[1] - sumRow[2]) > 1);
check('строки расходятся ровно на 1237', Math.abs(rowRow[1] - rowRow[2]) === 1237);

console.log('\n=== ЗАДАНИЯ ===');
const t1 = q(`SELECT account_id, COUNT(*) AS rows_cnt FROM mart_balance_byn
  WHERE report_date='2026-11-12' GROUP BY account_id HAVING COUNT(*)>1`);
check('T1: 1237 строк', t1.rows.length === 1237, String(t1.rows.length));
check('T1: колонки account_id, rows_cnt', t1.columns.join(',').toLowerCase() === 'account_id,rows_cnt');

const t2 = q(`WITH kept AS (
    SELECT m.mart_id, m.account_id, m.amount_byn FROM mart_balance_byn m
    WHERE m.mart_id = (SELECT MIN(x.mart_id) FROM mart_balance_byn x
      WHERE x.account_id = m.account_id AND x.report_date = m.report_date)
  )
  SELECT ROUND((SELECT SUM(amount_byn) FROM mart_balance_byn) - SUM(amount_byn), 2) AS diff_byn FROM kept`);
check('T2: одна строка diff_byn', t2.rows.length === 1, String(t2.rows[0]?.[0]));
console.log(`  расхождение: ${t2.rows[0][0]} BYN`);

const t3 = q(`WITH kept AS (
    SELECT m.account_id, m.amount_byn FROM mart_balance_byn m
    WHERE m.mart_id = (SELECT MIN(x.mart_id) FROM mart_balance_byn x
      WHERE x.account_id = m.account_id AND x.report_date = m.report_date)
  ), extra AS (
    SELECT m.account_id, ROUND(SUM(m.amount_byn), 2) AS diff_byn FROM mart_balance_byn m
    WHERE m.mart_id > (SELECT MIN(x.mart_id) FROM mart_balance_byn x
      WHERE x.account_id = m.account_id AND x.report_date = m.report_date)
    GROUP BY m.account_id
  )
  SELECT e.account_id, a.client_name, e.diff_byn FROM extra e
  JOIN dim_account a ON a.account_id = e.account_id
  ORDER BY e.diff_byn DESC LIMIT 10`);
check('T3: 10 строк', t3.rows.length === 10, String(t3.rows.length));
check('T3: колонки три', t3.columns.length === 3, t3.columns.join(','));

const t4 = q(`SELECT c.code AS currency, c.name
  FROM dim_currency c
  WHERE NOT EXISTS (SELECT 1 FROM stg_fx_rates x
    WHERE x.currency = c.code AND x.rate_date = '2026-11-12')
  GROUP BY c.code, c.name`);
check('T4: одна валюта без курса', t4.rows.length === 1, JSON.stringify(t4.rows));

console.log('\n=== КОРРЕКЦИЯ ===');
const beforeSum = q('SELECT ROUND(SUM(amount_byn),2) FROM mart_balance_byn')[0] ?? q('SELECT ROUND(SUM(amount_byn),2) AS s FROM mart_balance_byn');
void beforeSum;
db.run(`DELETE FROM mart_balance_byn WHERE mart_id NOT IN (
  SELECT MIN(mart_id) FROM mart_balance_byn GROUP BY account_id, report_date)`);
const afterN = q('SELECT COUNT(*) FROM mart_balance_byn');
const afterSum = q('SELECT ROUND(SUM(amount_byn),2) FROM mart_balance_byn');
check('после удаления дублей 1500 строк', afterN.rows[0][0] === 1500, String(afterN.rows[0][0]));
check('сумма сошлась с эталоном', Math.abs(afterSum.rows[0][0] - sumRow[1]) < 0.02,
  `${afterSum.rows[0][0]} vs ${sumRow[1]}`);
const dupAfter = q(`SELECT COUNT(*) FROM (SELECT account_id FROM mart_balance_byn
  GROUP BY account_id, report_date HAVING COUNT(*)>1)`);
check('дублей не осталось', dupAfter.rows[0][0] === 0);

console.log('\n=== ПЛАН ЗАПРОСА ===');
const planBefore = q(`EXPLAIN QUERY PLAN SELECT * FROM mart_balance_byn WHERE account_id='BY30140300137'`);
const scanBefore = JSON.stringify(planBefore.rows).includes('SCAN');
console.log('  до индекса:', planBefore.rows.map((r) => r[3]).join(' | '));
db.run('CREATE INDEX ix_mart_acc ON mart_balance_byn(account_id, report_date)');
const planAfter = q(`EXPLAIN QUERY PLAN SELECT * FROM mart_balance_byn WHERE account_id='BY30140300137'`);
const searchAfter = JSON.stringify(planAfter.rows).includes('SEARCH');
console.log('  после индекса:', planAfter.rows.map((r) => r[3]).join(' | '));
check('до индекса был SCAN', scanBefore);
check('после индекса SEARCH', searchAfter);

console.log('\n=== ИТОГ ===');
if (fail.length) {
  console.error(`Провалено ${fail.length}: ${fail.join('; ')}`);
  process.exit(1);
}
console.log('Все проверки пройдены.\n');
