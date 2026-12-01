/** Оболочка: шапка, рейл смены, навигация, рендер текущего акта. */

import { h, on } from '../core/dom';
import { store, ACTS_ALL, type ShiftState } from '../core/state';
import { PROFILE } from '../data/profile';
import { actTriage } from '../acts/triage';
import { actMonitor } from '../acts/monitor';
import { actIncident } from '../acts/incident';
import { actReconcile } from '../acts/reconcile';
import { actAccess } from '../acts/access';
import { actChange } from '../acts/change';
import { actHandover } from '../acts/handover';
import { titleScreen } from './title';
import { summaryPage } from './summary';
import { resumePage } from './resume';
import { glossaryButton } from '../ui/glossary';

const ACT_RENDERERS: Record<number, (s: ShiftState) => HTMLElement> = {
  1: actTriage,
  2: actMonitor,
  3: actIncident,
  4: actReconcile,
  5: actAccess,
  6: actChange,
  7: actHandover,
};

let app: HTMLElement;

export function mount(root: HTMLElement): void {
  app = root;
  app.className = 'app';

  // Мост для локальных перерисовок из актов (SQL-движок, точечные обновления)
  (window as unknown as { __renderCurrent: () => void }).__renderCurrent = () => renderAct();

  store.subscribe(() => render());
  render();

  // Смена маршрута (#summary, #reset, возврат на главную) должна перерисовывать экран
  window.addEventListener('hashchange', () => render());
}

function render(): void {
  const s = store.get();

  // #summary — отдельный путь на 2 минуты, без игры
  if (location.hash === '#summary') {
    app.replaceChildren(summaryPage());
    return;
  }

  // #resume — обычная страница резюме, читается как документ
  if (location.hash === '#resume') {
    app.replaceChildren(resumePage());
    return;
  }

  if (s.act === 0) {
    renderTitle();
    return;
  }

  app.replaceChildren(top(), rail(s), stage(s), dock(s));
  document.title =
    s.act === 7
      ? 'Передача смены · Ярослав Кукар'
      : `Смена ${s.act}/7 · ${ACTS_ALL[s.act - 1]?.title ?? ''} · Ярослав Кукар`;
}

function renderTitle(): void {
  app.replaceChildren(titleScreen());
  document.title = 'Ночная смена в хранилище данных · Ярослав Кукар — сопровождение ПО, Приорбанк';
}

/* --------------------------------- шапка --------------------------------- */

function top(): HTMLElement {
  const s = store.get();
  return h(
    'header',
    { class: 'top' },
    h(
      'div',
      { class: 'wrap top-in' },
      h(
        'a',
        { class: 'brand', href: '#', 'aria-label': 'На титульный экран' },
        h('span', { class: 'brand-mark', 'aria-hidden': 'true' }, h('i'), h('i')),
        h(
          'span',
          { class: 'brand-text' },
          h('b', {}, PROFILE.shortName),
          h('span', {}, 'сопровождение · отдел аналитики и управления данными'),
        ),
      ),
      h(
        'div',
        { class: 'top-right' },
        s.mode === 'recruiter' ? glossaryButton() : null,
        modeSwitch(s),
        s.act > 0
          ? h(
              'button',
              {
                class: 'icon-btn',
                type: 'button',
                'aria-label': 'Сбросить прогресс смены',
                title: 'Сбросить прогресс (или #reset в адресе)',
                onclick: () => {
                  if (confirm('Сбросить прогресс смены и вернуться на титул?')) {
                    store.reset();
                    store.go(0);
                  }
                },
              },
              '⟲',
            )
          : null,
      ),
    ),
  );
}

function modeSwitch(s: ShiftState): HTMLElement {
  return h(
    'div',
    { class: 'mode', role: 'group', 'aria-label': 'Режим прохождения' },
    h(
      'button',
      {
        type: 'button',
        'aria-pressed': s.mode === 'recruiter' ? 'true' : 'false',
        onclick: () => store.update({ mode: 'recruiter' }),
        title: 'Объяснения человеческим языком, расшифровка терминов',
      },
      'Рекрутер',
    ),
    h(
      'button',
      {
        type: 'button',
        'aria-pressed': s.mode === 'engineer' ? 'true' : 'false',
        onclick: () => store.update({ mode: 'engineer' }),
        title: 'Технические формулировки, свободный SQL',
      },
      'Инженер',
    ),
  );
}

/* --------------------------------- рейл --------------------------------- */

function rail(s: ShiftState): HTMLElement {
  const railWrap = h('div', { class: 'rail' });

  // Десктоп: линия с часами
  const offsetMax = 480;
  const current = ACTS_ALL[s.act - 1];
  const pct = current ? (current.offset / offsetMax) * 100 : 0;

  const track = h('div', { class: 'rail-track wrap' });
  track.appendChild(h('span', { class: 'rail-line' }));
  const fill = h('span', { class: 'rail-fill' });
  fill.style.width = `${pct}%`;
  track.appendChild(fill);

  for (const act of ACTS_ALL) {
    const state =
      act.id < s.act || (act.id === s.act && s.act === 7)
        ? 'done'
        : act.id === s.act
          ? 'current'
          : 'locked';
    const left = (act.offset / offsetMax) * 100;
    const mark = h(
      'button',
      {
        type: 'button',
        class: 'rail-mark',
        'data-state': state,
        style: `left:${left}%`,
        'aria-label': `${act.time} · ${act.title}${state === 'locked' ? ' (недоступно)' : ''}`,
        title: `${act.time} · ${act.title}`,
        disabled: state === 'locked' || undefined,
        onclick: () => store.go(act.id),
      },
      h('span', { class: 'rail-dot', 'aria-hidden': 'true' }),
      h('span', { class: 'rail-label' }, act.time),
    );
    track.appendChild(mark);
  }
  railWrap.appendChild(track);

  // Мобилка: чипы актов
  const mobile = h('div', { class: 'rail-mobile wrap', role: 'tablist', 'aria-label': 'Акты смены' });
  for (const act of ACTS_ALL) {
    const state =
      act.id < s.act || (act.id === s.act && s.act === 7)
        ? 'done'
        : act.id === s.act
          ? 'current'
          : 'locked';
    const b = h(
      'button',
      {
        type: 'button',
        class: 'rail-step',
        'data-state': state,
        role: 'tab',
        'aria-selected': act.id === s.act ? 'true' : 'false',
        disabled: state === 'locked' || undefined,
        onclick: () => store.go(act.id),
      },
      h('i', { 'aria-hidden': 'true' }),
      `${act.time} ${shortTitle(act.title)}`,
    );
    mobile.appendChild(b);
  }
  railWrap.appendChild(mobile);
  return railWrap;
}

function shortTitle(title: string): string {
  if (title === 'Передача смены') return 'передача';
  return title.toLowerCase();
}

/* --------------------------------- сцена --------------------------------- */

function stage(s: ShiftState): HTMLElement {
  const meta = ACTS_ALL[s.act - 1];
  const stageEl = h('main', { class: 'stage', id: 'shift' });
  const wrap = h('div', { class: 'wrap' });

  if (meta) {
    wrap.appendChild(
      h(
        'div',
        { class: 'act-head' },
        h(
          'div',
          { class: 'act-meta' },
          h('span', { class: 'mono', style: 'color:var(--signal);font-size:12px;letter-spacing:.06em' }, meta.time),
          h('span', { style: 'color:var(--ink-line)' }, '/'),
          h('span', { class: 'eyebrow' }, `акт ${Math.min(s.act, 7)} из 7`),
        ),
        h('h2', { class: 'act-title' }, meta.title),
        h('p', { class: 'act-sub' }, meta.subtitle),
        h(
          'p',
          { class: 'act-duty' },
          h('b', {}, 'Обязанность вакансии: '),
          meta.duty,
        ),
      ),
    );
  }

  const body = h('div', { 'data-act-body': String(s.act), 'data-act': String(s.act) });
  const renderer = ACT_RENDERERS[s.act];
  if (renderer) body.appendChild(renderer(s));
  wrap.appendChild(body);
  stageEl.appendChild(wrap);
  return stageEl;
}

/** Перерисовать только сцену: сохраняет позицию скролла и не мигает шапкой. */
function renderAct(): void {
  const s = store.get();
  const old = app.querySelector('[data-act-body]')?.parentElement;
  if (!old || !s.act) {
    render();
    return;
  }
  const next = stage(s);
  old.replaceWith(next);
}

/* --------------------------------- док --------------------------------- */

function dock(s: ShiftState): HTMLElement {
  const prev = s.act > 1
    ? h(
        'button',
        { class: 'btn btn-ghost', type: 'button', onclick: () => store.go(s.act - 1) },
        '←',
        h('span', { class: 'dock-label' }, 'Назад'),
      )
    : null;

  const nextLabel = s.act === 7 ? 'На титул' : 'Дальше';
  const next = h(
    'button',
    {
      class: 'btn btn-primary',
      type: 'button',
      onclick: () => store.go(s.act === 7 ? 0 : s.act + 1),
    },
    h('span', { class: 'dock-label' }, nextLabel),
    h('span', { 'aria-hidden': 'true' }, s.act === 7 ? '⌂' : '→'),
  );

  return h('nav', { class: 'dock', 'aria-label': 'Навигация по смене' }, prev, next);
}

void on;
