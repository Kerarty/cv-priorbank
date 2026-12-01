/**
 * Титульный экран. Две колонки: слева смысл, справа — вертикальный маршрут смены
 * (семь актов на оси ночи, это же и навигация). Композиция держится высотой,
 * без провалов: маршрут тянется от шапки до подвала.
 */

import { h } from '../core/dom';
import { store, ACTS_ALL, type ShiftState } from '../core/state';
import { count } from '../core/format';
import { glossaryButton } from '../ui/glossary';

interface ActNote {
  note: string;
  metric?: string;
}

/** Подписи к актам на маршруте — по одному факту, без пересказа текста. */
const NOTES: Record<number, ActNote> = {
  1: { note: '4 заявки', metric: 'ITSM' },
  2: { note: 'разрыв цепочки', metric: '5 задач' },
  3: { note: 'первопричина', metric: 'RCA' },
  4: { note: '1237 дублей', metric: 'SQL' },
  5: { note: '5 запросов', metric: 'ИБ' },
  6: { note: 'порядок + откат', metric: 'change' },
  7: { note: 'журнал смены', metric: 'итог' },
};

export function titleScreen(): HTMLElement {
  const s = store.get();
  const started = s.reached > 0;

  const root = h('div', { class: 'title' });
  const inner = h('div', { class: 'wrap title-in' });

  // ---- шапка ----
  inner.appendChild(
    h(
      'div',
      { class: 'title-top' },
      h(
        'span',
        { class: 'title-brand' },
        h('span', { class: 'brand-mark', 'aria-hidden': 'true' }, h('i'), h('i')),
        h('span', {}, 'Кукар Ярослав'),
      ),
      h('span', { class: 'title-vac mono' }, 'Приорбанк · отдел аналитики и управления данными'),
      h('span', { class: 'title-stamp mono' }, 'отклик 2026'),
      glossaryButton(),
    ),
  );

  // ---- смысл ----
  const main = h('div', { class: 'title-main' });
  main.appendChild(h('p', { class: 'title-kicker mono' }, '22:00 → 06:00 · одна ночная смена дежурного'));

  main.appendChild(
    h(
      'h1',
      { class: 'display' },
      'Ночная',
      h('br'),
      'смена',
      h('span', { class: 'title-mark', 'aria-hidden': 'true' }),
    ),
  );

  main.appendChild(
    h(
      'div',
      { class: 'explain' },
      h(
        'p',
        {},
        h('b', {}, 'LDWH'),
        ' — хранилище данных банка: ночью туда загружаются остатки, курсы валют и проводки, ' +
          'а утром из них собираются отчёты. Если ночная загрузка ломается, утром отделы видят неверные цифры.',
      ),
    ),
  );

  main.appendChild(
    h(
      'p',
      { class: 'lead title-lead' },
      'Это смена дежурного, который отвечает за такое хранилище. В 01:20 обнаруживается, что ',
      h('b', { class: 'num' }, '1 237'),
      ' счетов задвоены. Вы пройдёте ночь целиком: от разбора входящих заявок до передачи смены утром.',
    ),
  );

  // Четыре входа: текст резюме, выжимка, первый акт, вся смена.
  // Резюме стоит первым: если человек пришёл просто прочитать — он не должен искать.
  main.appendChild(
    h(
      'div',
      { class: 'entries' },
      h(
        'a',
        { class: 'entry-card', href: '#resume' },
        h('span', { class: 'entry-time mono' }, '1 минута'),
        h(
          'span',
          { class: 'entry-body' },
          h('b', {}, 'Просто резюме'),
          h('span', {}, 'Документ без игры: навыки с честными уровнями, проекты, образование, пробелы'),
        ),
      ),
      h(
        'a',
        { class: 'entry-card', href: '#summary' },
        h('span', { class: 'entry-time mono' }, '2 минуты'),
        h(
          'span',
          { class: 'entry-body' },
          h('b', {}, 'Что проверяет кейс'),
          h('span', {}, 'Без игры: что проверено, что это значит, что спросить на интервью'),
        ),
      ),
      h(
        'button',
        {
          class: 'entry-card entry-card-main',
          type: 'button',
          onclick: () => store.go(1),
        },
        h('span', { class: 'entry-time mono' }, '40 секунд'),
        h(
          'span',
          { class: 'entry-body' },
          h('b', {}, started ? 'Продолжить смену' : 'Первый акт'),
          h('span', {}, 'Разложить 4 заявки — уже видно, как кандидат расставляет приоритеты'),
        ),
      ),
      h(
        'button',
        {
          class: 'entry-card',
          type: 'button',
          onclick: () => store.go(startAt(s)),
        },
        h('span', { class: 'entry-time mono' }, '6 минут'),
        h(
          'span',
          { class: 'entry-body' },
          h('b', {}, 'Вся смена'),
          h('span', {}, '7 актов, живой SQL, финальная выжимка для найма'),
        ),
      ),
    ),
  );

  main.appendChild(
    h(
      'div',
      { class: 'title-sub' },
      h('a', { class: 'btn btn-ghost btn-sm', href: './resume.pdf', download: 'Кукар_Ярослав_резюме_Приорбанк.pdf' }, 'PDF · A4'),
      h('span', { class: 'title-sub-note' }, 'Ошибки не блокируют: они записываются и объясняются'),
    ),
  );

  // Цифры: это размер настоящего сида, который поднимется в акте 4
  main.appendChild(
    h(
      'dl',
      { class: 'title-stats' },
      stat('1 500', 'счетов в DWH'),
      stat(count(45000), 'строк остатков'),
      stat('1 237', 'счетов с дублями'),
      stat('437,3 млн', 'BYN расхождения'),
    ),
  );

  inner.appendChild(main);

  // ---- маршрут смены ----
  inner.appendChild(route(s));

  // ---- подвал ----
  inner.appendChild(
    h(
      'div',
      { class: 'title-foot' },
      h(
        'p',
        {},
        'БГУИР, 4 курс · выпуск 2027 · Минск · ',
        h('a', { href: 'mailto:kukar.yar@gmail.com' }, 'kukar.yar@gmail.com'),
        ' · ',
        h('a', { href: 'https://t.me/Kerarty' }, 'Telegram'),
        ' · ',
        h('a', { href: 'https://github.com/Kerarty' }, 'GitHub'),
      ),
      h(
        'p',
        { class: 'title-disclaimer' },
        'Учебный кейс · не официальный материал банка · данные синтетические',
      ),
    ),
  );

  root.appendChild(inner);
  return root;
}

function stat(value: string, label: string): HTMLElement {
  return h(
    'div',
    { class: 'title-stat' },
    h('dt', { class: 'mono' }, value),
    h('dd', {}, label),
  );
}

function startAt(s: ShiftState): number {
  if (s.reached === 0) return 1;
  if (!s.triageDone) return 1;
  if (!s.monitorDone) return 2;
  if (!s.incidentDone) return 3;
  if (!s.fixed) return 4;
  if (!s.accessDone) return 5;
  if (!s.changeDone) return 6;
  return 7;
}

/**
 * Маршрут: вертикальная ось ночи с семью актами.
 * Позиция узла на оси — реальное время акта, поэтому линия рисуется по offset.
 */
function route(s: ShiftState): HTMLElement {
  const nav = h('nav', { class: 'route', 'aria-label': 'Маршрут смены' });

  nav.appendChild(
    h(
      'div',
      { class: 'route-head' },
      h('span', { class: 'route-title mono' }, 'смена 22:00 → 06:00'),
      h(
        'span',
        { class: 'route-status mono' },
        s.reached === 0 ? 'не начата' : s.act === 7 ? 'закрыта' : `акт ${s.act} из 7`,
      ),
    ),
  );

  const list = h('div', { class: 'route-list' });
  const maxOffset = 480;

  for (const act of ACTS_ALL) {
    const done = act.id < s.act || (act.id === s.act && s.act === 7);
    const current = act.id === s.act && s.act !== 7;
    const state = done ? 'done' : current ? 'current' : 'idle';
    const note = NOTES[act.id];

    const item = h(
      'button',
      {
        type: 'button',
        class: 'route-act',
        'data-state': state,
        onclick: () => store.go(act.id),
        'aria-label': `${act.time} · ${act.title}${done ? ' — пройдено' : current ? ' — сейчас' : ''}`,
      },
      h('span', { class: 'route-time mono' }, act.time),
      h(
        'span',
        { class: 'route-node', 'aria-hidden': 'true' },
        h('i', {}),
      ),
      h(
        'span',
        { class: 'route-body' },
        h('span', { class: 'route-name' }, act.title),
        h(
          'span',
          { class: 'route-note mono' },
          note?.note ?? '',
          note?.metric ? h('b', {}, ` · ${note.metric}`) : null,
        ),
      ),
      h('span', { class: 'route-arrow', 'aria-hidden': 'true' }, '→'),
    );
    list.appendChild(item);
  }

  nav.appendChild(list);

  // Ось: доля ночи, пройденная к текущему акту
  const currentAct = ACTS_ALL[s.act - 1];
  const progress = currentAct ? Math.min(100, (currentAct.offset / maxOffset) * 100) : 0;
  const axis = h('span', { class: 'route-axis', 'aria-hidden': 'true' }, h('i', {}));
  (axis.firstChild as HTMLElement).style.height = `${progress}%`;
  nav.appendChild(axis);

  return nav;
}
