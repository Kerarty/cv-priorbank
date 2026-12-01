/** Акт 6 · Окно обновления: порядок шагов и решение по упавшему smoke-тесту. */

import { h, on } from '../core/dom';
import { store, type ShiftState } from '../core/state';
import { CHANGE_DECISION, CHANGE_STEPS, SMOKE_CHECKS } from '../data/shift';
import { chip, verdict } from '../ui/blocks';
import { frameBlock, candidateNote } from '../ui/frame';

export function actChange(s: ShiftState): HTMLElement {
  const root = h('div', { class: 'stack', style: '--stack-gap:16px' });

  root.appendChild(
    h(
      'div',
      { class: 'act-meta' },
      chip('04:30 · окно обновления'),
      chip('патч СУБД 19.14'),
      chip('согласовано CAB'),
    ),
  );

  if (s.mode === 'recruiter') root.appendChild(frameBlock(6));

  const orderDone = s.changeOrder.length === CHANGE_STEPS.length;

  // Шаг 1: порядок
  if (!orderDone || !s.changeDone) {
    root.appendChild(orderPanel(s));
  }

  // Шаг 2: smoke-тест и решение
  if (orderDone || s.changeDone) {
    root.appendChild(smokePanel(s));
  }

  if (s.changeDone && s.changeDecision === 'rollback') {
    root.appendChild(
      verdict(
        true,
        'Смена передана без изменений в проде, патч откатан, инцидент зафиксирован. ' +
          'Это правильный финал: отчётность работает, а причина известна.',
      ),
    );
    root.appendChild(
      h(
        'div',
        { class: 'btn-row' },
        h(
          'button',
          { class: 'btn btn-primary', type: 'button', onclick: () => store.go(7) },
          'Дальше: 06:00 · передача смены',
          h('span', { 'aria-hidden': 'true' }, '→'),
        ),
      ),
    );
  }

  return root;
}

function orderPanel(s: ShiftState): HTMLElement {
  const panel = h('section', { class: 'panel' });
  panel.appendChild(
    h(
      'div',
      { class: 'panel-head' },
      h('span', { class: 'panel-title' }, 'Порядок выполнения'),
      chip(`${s.changeOrder.length} из ${CHANGE_STEPS.length}`, s.changeOrder.length === 6 ? 'ok' : 'default'),
    ),
  );

  const body = h('div', { class: 'panel-body stack', style: '--stack-gap:11px' });
  body.appendChild(
    h(
      'p',
      { class: 'lead', style: 'font-size:0.94rem;max-width:none' },
      'Соберите порядок: нажимайте шаги в нужной последовательности. Ошибка порядка — это не мелочь, ' +
        'а риск потерять данные.',
    ),
  );

  const list = h('div', { class: 'order' });
  const available = CHANGE_STEPS.filter((step) => !s.changeOrder.includes(step.id));

  // Уже выбранные шаги — сверху, по порядку
  for (const id of s.changeOrder) {
    const step = CHANGE_STEPS.find((x) => x.id === id)!;
    const pos = s.changeOrder.indexOf(id) + 1;
    list.appendChild(
      h(
        'button',
        {
          type: 'button',
          class: 'order-item',
          'data-taken': 'true',
          onclick: () => {
            if (s.changeDone) return;
            store.update((cur) => ({ changeOrder: cur.changeOrder.filter((x) => x !== id) }));
          },
        },
        h('span', { class: 'order-num' }, pos),
        h('span', {}, step.text),
      ),
    );
  }

  // Доступные шаги
  for (const step of available) {
    list.appendChild(
      h(
        'button',
        {
          type: 'button',
          class: 'order-item',
          'data-taken': 'false',
          onclick: () => {
            if (s.changeDone) return;
            store.update((cur) => ({ changeOrder: [...cur.changeOrder, step.id] }));
          },
        },
        h('span', { class: 'order-num', 'aria-hidden': 'true' }, '+'),
        h('span', {}, step.text),
      ),
    );
  }

  body.appendChild(list);

  // Проверка порядка. Побочных эффектов здесь нет намеренно:
  // запись в журнал делается обработчиком клика, иначе рендер зацикливается.
  if (s.changeOrder.length === CHANGE_STEPS.length) {
    const correct = s.changeOrder.every((id, i) => CHANGE_STEPS[i]!.id === id);
    body.appendChild(
      verdict(
        correct,
        correct
          ? 'Порядок верный: бэкап → остановка → патч → запуск → smoke → журнал. Продолжаем к проверке.'
          : 'Порядок нарушен. Подумайте, что должно случиться раньше: точка восстановления, остановка ' +
              'сервисов или установка. Нажмите на выбранные шаги, чтобы снять их, и соберите заново.',
      ),
    );
  }

  panel.appendChild(body);
  return panel;
}

function smokePanel(s: ShiftState): HTMLElement {
  const panel = h('section', { class: 'panel' });
  panel.appendChild(
    h(
      'div',
      { class: 'panel-head' },
      h('span', { class: 'panel-title' }, 'Smoke-тест после установки'),
      s.changeDecision ? chip(s.changeDecision === 'rollback' ? 'откат' : 'принято', s.changeDecision === 'rollback' ? 'ok' : 'fail') : chip('требуется решение'),
    ),
  );

  const body = h('div', { class: 'panel-body stack', style: '--stack-gap:12px' });

  const smoke = h('div', { class: 'smoke' });
  for (const c of SMOKE_CHECKS) {
    smoke.appendChild(
      h(
        'div',
        { class: 'smoke-row', 'data-ok': c.ok ? 'true' : 'false' },
        h('span', { class: 'smoke-icon', 'aria-hidden': 'true' }, c.ok ? '✓' : '✕'),
        h(
          'div',
          { class: 'smoke-name' },
          h('b', {}, c.name),
          h('span', {}, c.detail),
        ),
      ),
    );
  }
  body.appendChild(smoke);

  body.appendChild(
    h(
      'p',
      { class: 'lead', style: 'font-size:0.94rem;max-width:none;margin-top:2px' },
      CHANGE_DECISION.question,
    ),
  );

  for (const opt of CHANGE_DECISION.options) {
    const jsd = s.changeDecision;
    const state = jsd
      ? opt.correct
        ? 'correct'
        : jsd === opt.value
          ? 'wrong'
          : 'idle'
      : jsd === opt.value
        ? 'picked'
        : 'idle';

    const btn = h(
      'button',
      {
        type: 'button',
        class: 'choice',
        'data-state': state,
        role: 'radio',
        'aria-checked': jsd === opt.value ? 'true' : 'false',
        disabled: Boolean(jsd) || undefined,
      },
      h('span', { class: 'choice-mark', 'aria-hidden': 'true' }),
      h('span', { class: 'choice-text' }, h('span', { class: 'choice-label' }, opt.label)),
    );

    on(btn, 'click', () => {
      if (store.get().changeDecision) return;
      store.update((prev) => ({
        changeDecision: opt.value,
        changeDone: true,
        mistakes: opt.correct
          ? omitKey(prev.mistakes, 'changeDecision')
          : { ...prev.mistakes, changeDecision: opt.value },
      }));
      store.log(
        `Окно обновления: ${opt.value === 'rollback' ? 'выполнен откат' : 'патч оставлен в проде'} — ${opt.correct ? 'верно' : 'ошибка записана'}`,
        opt.correct ? 'ok' : 'warn',
        '05:10',
      );
    });

    body.appendChild(btn);

    if (jsd === opt.value) {
      body.appendChild(verdict(opt.correct, opt.why));
      if (s.mode === 'recruiter') {
        body.appendChild(
          candidateNote(
            opt.correct,
            opt.correct
              ? 'Готов откатить изменение, если проверка не прошла, — не оставляет систему в подвешенном состоянии.'
              : 'Может оставить неисправную систему, чтобы не признавать неудачу обновления. ' +
                'Это ключевой вопрос на интервью: что для него важнее — результат или признание ошибки.',
          ),
        );
      }
    }
  }

  if (s.changeDecision && s.changeDecision !== 'rollback') {
    body.appendChild(
      h(
        'div',
        { class: 'btn-row' },
        h(
          'button',
          {
            class: 'btn btn-ghost',
            type: 'button',
            onclick: () => {
              store.update({ changeDecision: null, changeDone: false });
            },
          },
          'Пересмотреть решение',
        ),
      ),
    );
  }

  panel.appendChild(body);
  return panel;
}

function omitKey<T>(obj: Record<string, T>, key: string): Record<string, T> {
  const next = { ...obj };
  delete next[key];
  return next;
}
