/** Акт 3 · Инцидент: хронология, гипотезы первопричины, меры предотвращения. */

import { h, on } from '../core/dom';
import { store, type ShiftState } from '../core/state';
import { HYPOTHESES, INCIDENT_TIMELINE, PREVENTIONS } from '../data/shift';
import { chip, verdict } from '../ui/blocks';
import { frameBlock, candidateNote } from '../ui/frame';

export function actIncident(s: ShiftState): HTMLElement {
  const root = h('div', { class: 'stack', style: '--stack-gap:16px' });

  root.appendChild(
    h(
      'div',
      { class: 'act-meta' },
      chip('INC-2026-11-12-041', 'signal'),
      chip('приоритет 1 · критический'),
      chip('витрина остатков'),
    ),
  );

  if (s.mode === 'recruiter') root.appendChild(frameBlock(3));

  root.appendChild(timeline());

  // --- гипотезы ---
  const hyp = h('section', { class: 'panel' });
  hyp.appendChild(
    h(
      'div',
      { class: 'panel-head' },
      h('span', { class: 'panel-title' }, 'Ваша гипотеза первопричины'),
      s.incidentDone ? chip('зафиксирована', 'ok') : chip('выберите одну'),
    ),
  );

  const hypBody = h('div', { class: 'panel-body stack', style: '--stack-gap:10px' });
  const chosen = s.rootCause;

  for (const item of HYPOTHESES) {
    const isPicked = chosen === item.id;
    const btn = h(
      'button',
      {
        type: 'button',
        class: 'choice',
        'data-state': chosen
          ? item.correct
            ? 'correct'
            : isPicked
              ? 'wrong'
              : 'idle'
          : isPicked
            ? 'picked'
            : 'idle',
        role: 'radio',
        'aria-checked': isPicked ? 'true' : 'false',
      },
      h('span', { class: 'choice-mark', 'aria-hidden': 'true' }),
      h(
        'span',
        { class: 'choice-text' },
        h('span', { class: 'choice-label' }, item.text),
        chosen && (isPicked || item.correct)
          ? h('span', { class: 'choice-hint' }, roleWord(item.kind))
          : null,
      ),
    );

    on(btn, 'click', () => {
      if (s.incidentDone) return;
      store.update({ rootCause: item.id });
    });
    hypBody.appendChild(btn);
  }

  if (chosen) {
    const picked = HYPOTHESES.find((x) => x.id === chosen)!;
    hypBody.appendChild(verdict(picked.correct, picked.verdict));
  }

  if (chosen && !s.incidentDone) {
    hypBody.appendChild(
      h(
        'div',
        { class: 'btn-row' },
        h(
          'button',
          {
            class: 'btn btn-primary',
            type: 'button',
            onclick: () => {
              const picked = HYPOTHESES.find((x) => x.id === store.get().rootCause)!;
              store.update((prev) => ({
                incidentDone: true,
                mistakes: picked.correct
                  ? omitKey(prev.mistakes, 'incident')
                  : { ...prev.mistakes, incident: picked.id },
              }));
              store.log(
                `INC-2026-11-12-041: причина — ${picked.correct ? 'верна' : 'ошибка записана'}`,
                picked.correct ? 'ok' : 'warn',
              );
            },
          },
          'Зафиксировать причину',
        ),
        h(
          'button',
          {
            class: 'btn btn-ghost',
            type: 'button',
            onclick: () => store.update({ rootCause: null }),
          },
          'Изменить',
        ),
      ),
    );
  }

  // Что решение говорит о кандидате — только в режиме рекрутера
  if (chosen && s.mode === 'recruiter') {
    const picked = HYPOTHESES.find((x) => x.id === chosen)!;
    hypBody.appendChild(
      candidateNote(
        picked.correct,
        picked.correct
          ? 'Ищет причину, а не симптом: такой человек снимет повторяемость, а не только последствия.'
          : 'Принимает симптом за причину. Это нормальная ошибка новичка — на интервью стоит спросить, ' +
            'как он отличает причину от следствия.',
      ),
    );
  }

  hyp.appendChild(hypBody);
  root.appendChild(hyp);

  // --- меры против повтора ---
  if (s.incidentDone) {
    root.appendChild(preventions(s));
    if (s.preventionsDone) {
      root.appendChild(
        h(
          'div',
          { class: 'btn-row' },
          h(
            'button',
            { class: 'btn btn-primary', type: 'button', onclick: () => store.go(4) },
            'Дальше: 01:20 · сверка данных',
            h('span', { 'aria-hidden': 'true' }, '→'),
          ),
        ),
      );
    }
  }

  return root;
}

function timeline(): HTMLElement {
  const tl = h('section', { class: 'panel' });
  tl.appendChild(
    h(
      'div',
      { class: 'panel-head' },
      h('span', { class: 'panel-title' }, 'Хронология инцидента'),
      chip('открыт в 00:40'),
    ),
  );
  const body = h('div', { class: 'log' });
  for (const e of INCIDENT_TIMELINE) {
    body.appendChild(
      h(
        'div',
        { class: 'log-row', 'data-kind': e.kind },
        h('span', { class: 'log-at' }, e.at),
        h('span', { class: 'log-text' }, e.text),
      ),
    );
  }
  tl.appendChild(body);
  return tl;
}

function roleWord(kind: string): string {
  switch (kind) {
    case 'root':
      return 'первопричина';
    case 'contributing':
      return 'сопутствующий фактор';
    case 'symptom':
      return 'симптом';
    default:
      return 'фактами не подтверждается';
  }
}

function preventions(s: ShiftState): HTMLElement {
  const root = h('section', { class: 'panel' });
  root.appendChild(
    h(
      'div',
      { class: 'panel-head' },
      h('span', { class: 'panel-title' }, 'Меры против повтора'),
      chip(s.preventionsDone ? 'применено' : 'можно несколько', s.preventionsDone ? 'ok' : 'default'),
    ),
  );

  const body = h('div', { class: 'panel-body stack', style: '--stack-gap:10px' });
  body.appendChild(
    h(
      'p',
      { class: 'lead', style: 'font-size:0.94rem;max-width:none' },
      'Выберите все меры, которые устраняют причину или сужают окно отказа.',
    ),
  );

  const chosen = new Set(s.preventions);
  const done = s.preventionsDone;

  for (const p of PREVENTIONS) {
    const isPicked = chosen.has(p.id);
    const state = done
      ? p.correct
        ? 'correct'
        : isPicked
          ? 'wrong'
          : 'idle'
      : isPicked
        ? 'picked'
        : 'idle';

    const btn = h(
      'button',
      {
        type: 'button',
        class: 'choice',
        'data-state': state,
        role: 'checkbox',
        'aria-checked': isPicked ? 'true' : 'false',
      },
      h('span', { class: 'choice-mark', 'aria-hidden': 'true' }),
      h(
        'span',
        { class: 'choice-text' },
        h('span', { class: 'choice-label' }, p.text),
        done && (p.correct || isPicked) ? h('span', { class: 'choice-hint' }, p.why) : null,
      ),
    );

    on(btn, 'click', () => {
      if (done) return;
      const next = new Set(store.get().preventions);
      if (next.has(p.id)) next.delete(p.id);
      else next.add(p.id);
      store.update({ preventions: [...next] });
    });
    body.appendChild(btn);
  }

  if (!done) {
    body.appendChild(
      h(
        'div',
        { class: 'btn-row' },
        h(
          'button',
          {
            class: 'btn btn-primary',
            type: 'button',
            disabled: s.preventions.length === 0,
            onclick: () => {
              const cur = store.get();
              const right = PREVENTIONS.filter((p) => p.correct).map((p) => p.id);
              const ok = right.length === cur.preventions.length && right.every((id) => cur.preventions.includes(id));
              // Акт закрывается в любом случае: неверный набор записывается и объясняется.
              store.update((prev) => ({
                preventionsDone: true,
                mistakes: ok
                  ? omitKey(prev.mistakes, 'preventions')
                  : { ...prev.mistakes, preventions: cur.preventions.join(',') },
              }));
              store.log(`Меры против повтора: ${ok ? 'полный набор' : 'набор неполон (записано)'}`, ok ? 'ok' : 'warn');
            },
          },
          'Применить меры',
        ),
      ),
    );
  } else {
    const right = PREVENTIONS.filter((p) => p.correct).map((p) => p.id);
    const ok = right.length === s.preventions.length && right.every((id) => s.preventions.includes(id));
    body.appendChild(
      verdict(
        ok,
        ok
          ? 'Полный набор: закрыт корень (полнота загрузки), поставлен барьер перед витриной и снижена ' +
              'вероятность первичного отказа. Ручные перезапуски и запрет пользователям лечат симптом.'
          : 'Набор неполон: нужны меры, которые закрывают причину, — проверка полноты курсов, барьер перед ' +
              'витриной и снижение вероятности отказа источника. Выбор записан и попадёт в выжимку.',
      ),
    );
  }

  root.appendChild(body);
  return root;
}

function omitKey<T>(obj: Record<string, T>, key: string): Record<string, T> {
  const next = { ...obj };
  delete next[key];
  return next;
}
