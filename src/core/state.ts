/**
 * Состояние смены: один объект, localStorage, подписчики.
 * Прогресс можно сбросить через #reset — как в остальных резюме серии.
 */

export type Mode = 'recruiter' | 'engineer';

export interface ShiftState {
  mode: Mode;
  /** Текущий акт 0–6 (0 — титул) */
  act: number;
  /** Максимально открытый акт — навигация назад всегда доступна */
  reached: number;
  triage: Record<string, string>;
  triageDone: boolean;
  monitorPicked: string | null;
  monitorDone: boolean;
  /** Гипотеза первопричины инцидента */
  rootCause: string | null;
  incidentDone: boolean;
  /** Выбранные меры предотвращения */
  preventions: string[];
  preventionsDone: boolean;
  /** Выполненные SQL-задания */
  sql: Record<string, boolean>;
  /** Неудачные попытки по заданиям SQL — для подсказки «показать решение» */
  attempts: Record<string, number>;
  /** Применена ли корректирующая операция */
  fixed: boolean;
  access: Record<string, 'grant' | 'deny'>;
  accessDone: boolean;
  /** Порядок шагов окна обновления */
  changeOrder: string[];
  changeDecision: 'rollback' | 'proceed' | null;
  changeDone: boolean;
  /**
   * Реестр ошибок: ключ вида `triage:HD-48211` → выбранный (неверный) вариант.
   * Ошибка не блокирует движение дальше — она записывается и объясняется.
   * Это и есть основа выжимки для найма.
   */
  mistakes: Record<string, string>;
  /** Журнал смены: что кандидат сделал */
  log: LogEntry[];
}

export interface LogEntry {
  at: string;
  text: string;
  kind: 'ok' | 'warn' | 'fail' | 'info';
}

const KEY = 'cv-priorbank-shift-v1';

function fresh(): ShiftState {
  return {
    mode: 'recruiter',
    act: 0,
    reached: 0,
    triage: {},
    triageDone: false,
    monitorPicked: null,
    monitorDone: false,
    rootCause: null,
    incidentDone: false,
    preventions: [],
    preventionsDone: false,
    sql: {},
    attempts: {},
    fixed: false,
    access: {},
    accessDone: false,
    changeOrder: [],
    changeDecision: null,
    changeDone: false,
    mistakes: {},
    log: [],
  };
}

type Listener = (state: ShiftState) => void;

class Store {
  private state: ShiftState;
  private listeners = new Set<Listener>();

  constructor() {
    this.state = this.load();
  }

  private load(): ShiftState {
    if (location.hash === '#reset') {
      localStorage.removeItem(KEY);
      clearResetHash();
      return fresh();
    }
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return fresh();
      const parsed = JSON.parse(raw) as Partial<ShiftState>;
      const base = fresh();
      // Мягкое слияние: новые поля не ломают сохранённое состояние
      const merged: ShiftState = { ...base, ...parsed, log: parsed.log ?? [] };
      // Массив акта должен быть в диапазоне 0..7
      merged.act = Math.min(7, Math.max(0, Number(merged.act) || 0));
      merged.reached = Math.min(7, Math.max(0, Number(merged.reached) || 0));
      return merged;
    } catch {
      return fresh();
    }
  }

  get(): ShiftState {
    return this.state;
  }

  update(patch: Partial<ShiftState> | ((s: ShiftState) => Partial<ShiftState>)): void {
    const next = typeof patch === 'function' ? patch(this.state) : patch;
    this.state = { ...this.state, ...next };
    this.persist();
    this.emit();
  }

  /** Записать строку в журнал смены. */
  log(text: string, kind: LogEntry['kind'] = 'info', at?: string): void {
    this.update((s) => ({
      log: [...s.log, { at: at ?? clockNow(s.act), text, kind }],
    }));
  }

  go(act: number): void {
    this.update((s) => ({ act, reached: Math.max(s.reached, act) }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private persist(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.state));
    } catch {
      /* приватный режим — не критично */
    }
  }

  private emit(): void {
    for (const fn of this.listeners) fn(this.state);
  }

  reset(): void {
    localStorage.removeItem(KEY);
    this.state = fresh();
    this.persist();
    this.emit();
  }
}

/** Время журнала привязано к акту, а не к реальным часам. */
function clockNow(act: number): string {
  const times = ['22:04', '22:12', '23:34', '00:41', '01:20', '03:02', '04:33', '06:00'];
  return times[Math.min(act, times.length - 1)];
}

export const store = new Store();

/**
 * #reset работает и при переходе внутри уже открытой страницы.
 * Событие hashchange не перезапускает модуль, поэтому подписываемся явно.
 */
function clearResetHash(): void {
  history.replaceState(null, '', location.pathname + location.search);
}

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    if (location.hash !== '#reset') return;
    clearResetHash();
    store.reset();
    // Титул показываем без записи хеша, чтобы не перебить маршруты (#summary)
    store.update({ act: 0, reached: 0 });
    window.scrollTo({ top: 0, behavior: 'auto' });
  });
}

export interface ActMeta {
  id: number;
  time: string;
  /** Время начала акта в минутах от 22:00 — для рейла смены */
  offset: number;
  title: string;
  subtitle: string;
  /** Обязанность вакансии, которую акт показывает */
  duty: string;
}

export const ACTS: ActMeta[] = [
  {
    id: 1,
    time: '22:00',
    offset: 0,
    title: 'Приём смены',
    subtitle: 'Четыре заявки в очереди. Разложите их по процессам ITSM.',
    duty: 'Эксплуатация и сопровождение АИС по практикам ITSM',
  },
  {
    id: 2,
    time: '23:30',
    offset: 90,
    title: 'Регламент',
    subtitle: 'Ночной цикл загрузок встал. Найдите задачу, которая держит всю цепочку.',
    duty: 'Контроль регламентных процедур, полноты и своевременности загрузки',
  },
  {
    id: 3,
    time: '00:40',
    offset: 160,
    title: 'Инцидент',
    subtitle: 'Алерт по витрине остатков. Соберите первопричину.',
    duty: 'Обработка инцидентов, анализ первопричин, предотвращение повторов',
  },
  {
    id: 4,
    time: '01:20',
    offset: 200,
    title: 'Сверка',
    subtitle: '1237 счетов расходятся. Найдите их SQL-запросами и почините данные.',
    duty: 'Анализ расхождений данных и корректирующие операции',
  },
  {
    id: 5,
    time: '03:00',
    offset: 300,
    title: 'Доступы',
    subtitle: 'Пять запросов на права. Два из них — ловушки.',
    duty: 'Администрирование учётных записей и управление правами доступа',
  },
  {
    id: 6,
    time: '04:30',
    offset: 390,
    title: 'Окно обновления',
    subtitle: 'Патч СУБД по регламенту. Соберите порядок и примите решение по сбою.',
    duty: 'Эксплуатационное тестирование и обновления ПО',
  },
];

export const ACTS_ALL = [
  ...ACTS,
  {
    id: 7,
    time: '06:00',
    offset: 480,
    title: 'Передача смены',
    subtitle: 'Журнал, результат и честный разговор о том, что дальше.',
    duty: 'Подготовка и выполнение запросов, отчётность',
  },
];
