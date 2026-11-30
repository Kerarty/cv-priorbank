/**
 * Схема мини-LDWH для лаборатории сверки.
 * Названия и связи повторяют устройство реальной витрины: слой загрузки (stg_),
 * измерения (dim_), факты (fact_), витрина (mart_) и контрольные суммы (ctl_).
 *
 * Все суммы — в BYN. Период отчёта — 2026-11-12 (среда).
 */

export const SCHEMA_SQL = `
CREATE TABLE dim_currency (
  code       TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  rate_to_byn REAL NOT NULL
);

CREATE TABLE dim_account (
  account_id   TEXT PRIMARY KEY,
  client_name  TEXT NOT NULL,
  branch       TEXT NOT NULL,
  currency     TEXT NOT NULL REFERENCES dim_currency(code),
  product      TEXT NOT NULL
);

CREATE TABLE stg_fx_rates (
  load_id    INTEGER PRIMARY KEY AUTOINCREMENT,
  rate_date  TEXT NOT NULL,
  currency   TEXT NOT NULL,
  rate       REAL NOT NULL,
  loaded_at  TEXT NOT NULL,
  source     TEXT NOT NULL
);

CREATE TABLE fact_balance (
  balance_id  INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id  TEXT NOT NULL REFERENCES dim_account(account_id),
  report_date TEXT NOT NULL,
  amount      REAL NOT NULL,
  currency    TEXT NOT NULL
);

CREATE TABLE mart_balance_byn (
  mart_id     INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id  TEXT NOT NULL,
  report_date TEXT NOT NULL,
  amount_byn  REAL NOT NULL
);

CREATE TABLE ctl_totals (
  check_name  TEXT PRIMARY KEY,
  expected    REAL NOT NULL,
  actual      REAL NOT NULL
);

CREATE TABLE ctl_jobs (
  job_name    TEXT PRIMARY KEY,
  chain_pos   INTEGER NOT NULL,
  planned_at  TEXT NOT NULL,
  finished_at TEXT,
  status      TEXT NOT NULL,
  depends_on  TEXT
);
`;

/**
 * Регламентная цепочка загрузки: CORE → FX → MART → SSAS → PBI.
 * В 23:30 у job_fx_daily статус failed и finished_at пуст — это и есть разрыв.
 */
export const JOB_SEED = [
  { name: 'job_core_extract', pos: 1, planned: '22:15', finished: '22:24', status: 'done', dep: null },
  { name: 'job_fx_daily', pos: 2, planned: '23:00', finished: null, status: 'failed', dep: 'job_core_extract' },
  { name: 'job_mart_rebuild', pos: 3, planned: '23:30', finished: null, status: 'blocked', dep: 'job_fx_daily' },
  { name: 'job_ssas_process', pos: 4, planned: '00:05', finished: null, status: 'blocked', dep: 'job_mart_rebuild' },
  { name: 'job_pbi_refresh', pos: 5, planned: '00:25', finished: null, status: 'blocked', dep: 'job_ssas_process' },
] as const;

/** Детерминированный PRNG — одинаковые данные при каждом открытии страницы. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SeedTables {
  currencies: [string, string, number][];
  accounts: [string, string, string, string, string][];
  fx: [string, string, number, string, string][];
  balances: [string, string, number, string][];
  mart: [string, string, number][];
  ctl: [string, number, number][];
}

const BRANCHES = [
  'Минск, отделение №1',
  'Минск, отделение №4',
  'Минск, отделение №7',
  'Гомель, отделение №2',
  'Витебск, отделение №3',
  'Гродно, отделение №1',
  'Брест, отделение №5',
  'Могилёв, отделение №2',
];

const PRODUCTS = ['Текущий счёт', 'Срочный вклад', 'Кредитная линия', 'Карт-счёт', 'Расчётный счёт'];
const CLIENTS = [
  'ООО «Вектор-Строй»',
  'ООО «БелКранСервис»',
  'СП «ТрансЛогистик»',
  'УП «АгроПродукт»',
  'ООО «МедТехника»',
  'ЗАО «СтройИнвест»',
  'ООО «ТоргСнаб»',
  'УП «КоммунСервис»',
  'ООО «ТехноПарк»',
  'СП «ЭкоПак»',
  'ООО «ФинКонсалт»',
  'УП «ГорСвет»',
];

const FX = [
  { code: 'USD', name: 'Доллар США', rate: 3.2715 },
  { code: 'EUR', name: 'Евро', rate: 3.5482 },
  { code: 'RUB', name: 'Российский рубль', rate: 0.0358 },
  { code: 'BYN', name: 'Белорусский рубль', rate: 1 },
] as const;

const CCY_WEIGHTS: [string, number][] = [
  ['BYN', 0.46],
  ['USD', 0.24],
  ['EUR', 0.14],
  ['RUB', 0.16],
];

/** ISO-дата на N дней раньше указанной (UTC, без сюрпризов часовых поясов). */
function isoDaysBefore(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

/** Курс на 2026-11-12, с которым пересчитывается витрина. */
const RATE_DAY = '2026-11-12';
/** Предыдущая загрузка — 2026-11-11, она и создаст дубль, если запустить ночной перезапуск. */
const RATE_PREV = '2026-11-11';

/**
 * Собирает все данные один раз, детерминированно.
 * mart_balance_byn намеренно содержит 1237 лишних строк — дубли из повторного пересчёта
 * на старом курсе, когда ночная загрузка курсов упала, а пересборка витрины
 * прошла по предыдущему снимку. Именно это расхождение и находит HR в акте 4.
 */
export function buildSeed(): SeedTables {
  const rnd = mulberry32(20261112);

  const currencies: SeedTables['currencies'] = FX.map((c) => [c.code, c.name, c.rate]);

  const accounts: SeedTables['accounts'] = [];
  const balances: SeedTables['balances'] = [];

  // 1500 счетов: ретрай пересборки успел обработать 1237 из них и упал,
  // поэтому дубли есть у большинства, но не у всех — так и выглядит оборванный job.
  const ACCOUNT_COUNT = 1500;

  const pickCurrency = (): string => {
    let r = rnd();
    for (const [code, w] of CCY_WEIGHTS) {
      if (r < w) return code;
      r -= w;
    }
    return 'BYN';
  };

  for (let i = 0; i < ACCOUNT_COUNT; i++) {
    const id = `BY${String(3014).padStart(4, '0')}${String(i + 100001)}`;
    const client = CLIENTS[Math.floor(rnd() * CLIENTS.length)]!;
    const branch = BRANCHES[Math.floor(rnd() * BRANCHES.length)]!;
    const currency = pickCurrency();
    const product = PRODUCTS[Math.floor(rnd() * PRODUCTS.length)]!;
    accounts.push([id, client, branch, currency, product]);

    // 30 балансов на счёт: по одному в день, последний — за отчётную дату
    for (let d = 0; d < 30; d++) {
      const date = isoDaysBefore(RATE_DAY, d);
      const base = currency === 'BYN' ? 50_000 + rnd() * 900_000 : 2_000 + rnd() * 200_000;
      const amount = Math.round(base * 100) / 100;
      balances.push([id, date, amount, currency]);
    }
  }

  // Курсы: 11-е и 12-е число. Ночная загрузка за 12-е упала, поэтому в stg_fx_rates
  // за 12-е есть только 3 из 4 валют — неполная загрузка.
  const fx: SeedTables['fx'] = [];
  for (const c of FX) {
    fx.push([RATE_PREV, c.code, Math.round((c.rate * (0.99 + rnd() * 0.02)) * 10000) / 10000, '2026-11-11T23:02:11', 'NB RB']);
  }
  for (const c of FX.slice(0, 3)) {
    fx.push([RATE_DAY, c.code, c.rate, '2026-11-12T23:01:47', 'NB RB']);
  }

  // Витрина: корректный пересчёт на 12-е + дубли по 1237 счетам на старом курсе.
  const mart: SeedTables['mart'] = [];
  const byId = new Map(accounts.map((a) => [a[0], a]));
  const rates = new Map(currencies.map((c) => [c[0], c[2]]));

  const latest = balances.filter((b) => b[1] === RATE_DAY);

  // 1237 счетов — меньше общего числа, значит часть счетов задвоится
  const DUPLICATE_TARGETS = 1237;
  let dups = 0;

  for (const b of latest) {
    const [accId, date, amount, ccy] = b as [string, string, number, string];
    const rate = rates.get(ccy) ?? 1;
    const correct = Math.round(amount * rate * 100) / 100;
    mart.push([accId, date, correct]);
  }

  for (const b of latest) {
    if (dups >= DUPLICATE_TARGETS) break;
    const [accId, date, amount] = b as [string, string, number, string];
    const acc = byId.get(accId)!;
    const ccy = acc[3];
    const prevRate = fx.find((f) => f[0] === RATE_PREV && f[1] === ccy);
    if (!prevRate) continue;
    // Строка-дубль: та же дата и счёт, но сумма по курсу 11-го числа
    const stale = Math.round(amount * prevRate[2] * 100) / 100;
    mart.push([accId, date, stale]);
    dups++;
  }

  // Контрольные суммы: expected — эталон, actual — то, что получилось после сбоя.
  // Корректной считается первая строка по счёту за период (её и оставляет коррекция),
  // поэтому эталон не MAX(), а выборка по MIN(mart_id).
  const realTotal = Math.round(mart.reduce((s, r) => s + r[2], 0) * 100) / 100;
  const firstPerAccount = new Map<string, number>();
  for (const row of mart) {
    if (!firstPerAccount.has(row[0])) firstPerAccount.set(row[0], row[2]);
  }
  const uniqueTotal =
    Math.round([...firstPerAccount.values()].reduce((s, v) => s + v, 0) * 100) / 100;

  const ctl: SeedTables['ctl'] = [
    ['SUM_BALANCE_BYN', uniqueTotal, realTotal],
    ['ROW_COUNT_MART', ACCOUNT_COUNT, mart.length],
    ['FX_RATES_LOADED', 4, 3],
  ];

  return {
    currencies,
    accounts,
    fx,
    balances,
    mart,
    ctl,
  };
}
