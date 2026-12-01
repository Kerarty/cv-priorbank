/** Акт 5 · Доступы: пять запросов на права, две ловушки. */

import { h, on } from '../core/dom';
import { store, type ShiftState } from '../core/state';
import { ACCESS_REQUESTS } from '../data/shift';
import { chip, verdict } from '../ui/blocks';
import { frameBlock, candidateNote } from '../ui/frame';

export function actAccess(s: ShiftState): HTMLElement {
  const root = h('div', { class: 'stack', style: '--stack-gap:16px' });

  const decided = Object.keys(s.access).length;
  root.appendChild(
    h(
      'div',
      { class: 'act-meta' },
      chip('03:00 · заявки на доступ'),
      chip(`${decided} из ${ACCESS_REQUESTS.length} рассмотрено`, decided === ACCESS_REQUESTS.length ? 'ok' : 'default'),
      chip('ИБ · регламент'),
    ),
  );

  if (s.mode === 'recruiter') root.appendChild(frameBlock(5));

  root.appendChild(
    h('div', { class: 'note' }, h('div', {}, h('b', {}, 'Правило: '),
      'минимум прав, необходимый для работы; срок и согласование владельца данных. ' +
      'Совет «выдать побольше, чтобы не мешать» — самый частый источник нарушений.',
    )),
  );

  for (const req of ACCESS_REQUESTS) {
    const decidedValue = s.access[req.id];
    const isRight = decidedValue === req.correct;

    const card = h('article', {
      class: 'access-card',
      'data-state': decidedValue ?? 'idle',
      'data-trap': req.severity === 'trap' ? 'true' : 'false',
      'data-revealed': s.accessDone ? 'true' : 'false',
    });

    card.appendChild(
      h(
        'div',
        { class: 'access-head' },
        h(
          'div',
          { class: 'access-who' },
          h('b', {}, req.who),
          h('span', {}, req.role),
        ),
        h('p', { class: 'access-asks' }, req.asks),
        h('p', { class: 'access-context' }, req.context),
      ),
    );

    const actions = h('div', { class: 'access-actions' });
    const grantBtn = h(
      'button',
      {
        type: 'button',
        'data-value': 'grant',
        'aria-pressed': decidedValue === 'grant' ? 'true' : 'false',
        disabled: s.accessDone || undefined,
      },
      'Выдать',
    );
    const denyBtn = h(
      'button',
      {
        type: 'button',
        'data-value': 'deny',
        'aria-pressed': decidedValue === 'deny' ? 'true' : 'false',
        disabled: s.accessDone || undefined,
      },
      'Отказать',
    );

    on(grantBtn, 'click', () => decide(req.id, 'grant'));
    on(denyBtn, 'click', () => decide(req.id, 'deny'));

    actions.appendChild(grantBtn);
    actions.appendChild(denyBtn);
    card.appendChild(actions);

    if (decidedValue && s.mode === 'recruiter') {
      card.appendChild(
        candidateNote(
          isRight,
          isRight
            ? req.severity === 'trap'
              ? 'Видит риск в «разумной» просьбе и держит границу информационной безопасности.'
              : 'Работает по процедуре: права выдаются с согласованием и сроком.'
            : req.severity === 'trap'
              ? 'Может выдать лишние права из добрых побуждений — в банке это нарушение. ' +
                'Хороший вопрос на интервью: где граница между помощью и превышением прав.'
              : 'Пока не опирается на процедуру выдачи доступа — это закрывается обучением.',
        ),
      );
    }

    if (decidedValue) {
      const rightText = req.correct === 'grant' ? 'выдать' : 'отказать';
      card.appendChild(
        h(
          'div',
          { class: 'access-why' },
          h(
            'span',
            { style: `color:${isRight ? 'var(--ok)' : 'var(--fail)'};font-weight:700` },
            isRight ? 'Верно · ' : `Неверно · следовало ${rightText} · `,
          ),
          req.why,
        ),
      );
    }

    root.appendChild(card);
  }

  // Итог по акту
  const allDecided = ACCESS_REQUESTS.every((r) => s.access[r.id]);
  const allRight = ACCESS_REQUESTS.every((r) => s.access[r.id] === r.correct);

  if (allDecided) {
    const traps = ACCESS_REQUESTS.filter((r) => r.severity === 'trap');
    const passedTraps = traps.filter((r) => s.access[r.id] === r.correct).length;

    root.appendChild(
      verdict(
        allRight,
        allRight
          ? `Все решения верны. Ловушки пройдены: ${passedTraps} из ${traps.length} — постоянный sysadmin ` +
            'подрядчику и сохранение доступа при переводе отклонены.'
          : `Есть ошибочные решения: ${ACCESS_REQUESTS.filter((r) => s.access[r.id] !== r.correct).length}. ` +
            'Исправьте — в ИБ такие ошибки стоят дороже, чем в коде.',
      ),
    );
  }

  if (s.accessDone) {
    root.appendChild(
      h(
        'div',
        { class: 'btn-row' },
        h(
          'button',
          { class: 'btn btn-primary', type: 'button', onclick: () => store.go(6) },
          'Дальше: 04:30 · окно обновления',
          h('span', { 'aria-hidden': 'true' }, '→'),
        ),
      ),
    );
  }

  return root;

  function decide(id: string, value: 'grant' | 'deny'): void {
    if (store.get().accessDone) return;
    const req = ACCESS_REQUESTS.find((r) => r.id === id)!;
    const next = { ...store.get().access, [id]: value };
    const allSet = ACCESS_REQUESTS.every((r) => next[r.id]);
    const key = `access:${id}`;
    store.update((prev) => ({
      access: next,
      accessDone: allSet,
      mistakes:
        value === req.correct
          ? omitKey(prev.mistakes, key)
          : { ...prev.mistakes, [key]: value },
    }));
    store.log(
      `Доступ ${req.who}: ${value === 'grant' ? 'выдан' : 'отклонён'} — ${value === req.correct ? 'верно' : 'ошибка записана'}`,
      value === req.correct ? 'ok' : 'warn',
    );
    if (allSet) {
      const right = ACCESS_REQUESTS.filter((r) => next[r.id] === r.correct).length;
      store.log(
        right === ACCESS_REQUESTS.length
          ? 'Доступы: все пять заявок рассмотрены верно'
          : `Доступы: верно ${right} из ${ACCESS_REQUESTS.length}, ошибки записаны`,
        right === ACCESS_REQUESTS.length ? 'ok' : 'warn',
        '03:40',
      );
    }
  }
}

function omitKey<T>(obj: Record<string, T>, key: string): Record<string, T> {
  const next = { ...obj };
  delete next[key];
  return next;
}
