/** Акт 2 · Регламент: найти разрыв в цепочке загрузки LDWH. */

import { h, on } from '../core/dom';
import { store, type ShiftState } from '../core/state';
import { JOBS } from '../data/shift';
import { chip, verdict } from '../ui/blocks';
import { frameBlock, candidateNote } from '../ui/frame';

const CORRECT = 'job_fx_daily';

export function actMonitor(s: ShiftState): HTMLElement {
  const root = h('div', { class: 'stack', style: '--stack-gap:16px' });
  const picked = s.monitorPicked;

  root.appendChild(
    h(
      'div',
      { class: 'act-meta' },
      chip('23:30 · плановый контроль'),
      chip('5 задач в цепочке'),
    ),
  );

  if (s.mode === 'recruiter') root.appendChild(frameBlock(2));

  const panel = h('section', { class: 'panel' });
  panel.appendChild(
    h(
      'div',
      { class: 'panel-head' },
      h('span', { class: 'panel-title' }, 'Ночная цепочка LDWH'),
      chip('CORE → FX → MART → SSAS → PBI'),
    ),
  );

  const jobs = h('div', { class: 'jobs' });
  for (const job of JOBS) {
    const row = h(
      'div',
      {
        class: 'job',
        'data-status': job.status,
        'data-picked': picked === job.name ? 'true' : 'false',
        role: 'button',
        tabindex: '0',
        'aria-pressed': picked === job.name ? 'true' : 'false',
        'aria-label': `${job.label}, статус ${statusWord(job.status)}, план ${job.planned}`,
      },
      h('span', { class: 'job-dot', 'aria-hidden': 'true' }, job.pos),
      h(
        'div',
        { class: 'job-main' },
        h('span', { class: 'job-name' }, job.label),
        h(
          'span',
          { class: 'job-sub' },
          `${job.name} · план ${job.planned}`,
          job.finished ? ` · факт ${job.finished}` : '',
        ),
      ),
      h('span', { class: 'job-status' }, statusLabel(job.status)),
    );

    const pick = () => {
      if (store.get().monitorDone) return;
      store.update({ monitorPicked: job.name });
    };
    on(row, 'click', pick);
    on(row, 'keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        pick();
      }
    });

    jobs.appendChild(row);
  }

  panel.appendChild(h('div', { class: 'panel-body' }, jobs));
  root.appendChild(panel);

  if (picked && !s.monitorDone) {
    const job = JOBS.find((j) => j.name === picked);
    if (job) {
      root.appendChild(
        h('div', { class: 'note' }, h('div', {}, h('b', {}, `${job.label}: `), job.impact)),
      );
    }
  }

  if (!s.monitorDone) {
    root.appendChild(
      h(
        'div',
        { class: 'btn-row' },
        h(
          'button',
          {
            class: 'btn btn-primary',
            type: 'button',
            disabled: !picked,
            onclick: () => {
              const ok = picked === CORRECT;
              store.update((prev) => ({
                monitorDone: true,
                mistakes: ok
                  ? omitKey(prev.mistakes, 'monitor')
                  : { ...prev.mistakes, monitor: picked ?? '' },
              }));
              store.log(
                `Разрыв цепочки: ${labelOf(picked!)} — ${ok ? 'верно' : 'ошибка записана'}`,
                ok ? 'ok' : 'warn',
              );
            },
          },
          'Подтвердить разрыв',
        ),
        h(
          'button',
          {
            class: 'btn btn-ghost',
            type: 'button',
            onclick: () => store.update({ monitorPicked: null }),
          },
          'Сбросить',
        ),
      ),
    );
  }

  if (s.monitorDone) {
    const ok = picked === CORRECT;
    root.appendChild(
      verdict(
        ok,
        ok
          ? 'Верно: упал шаг «Загрузка курсов НБ РБ». Он и заблокировал цепочку: план 23:00, ' +
            'фактического завершения нет, три следующих шага стоят в статусе blocked.'
          : `Выбран «${labelOf(picked ?? '')}». Он стоит ниже по цепочке и не мог выполниться раньше ` +
            `предыдущего шага. Упавшее звено — «${labelOf(CORRECT)}»: именно оно держит все остальные. ` +
            'Ошибка записана и попадёт в выжимку.',
      ),
    );
    if (s.mode === 'recruiter') {
      root.appendChild(
        candidateNote(
          ok,
          ok
            ? 'Ищет упавшее звено, а не перезапускает всё подряд — это системное мышление, а не перебор.'
            : 'Пока не видит цепочку зависимостей: есть риск тушить следствие вместо причины. ' +
              'Хороший вопрос на интервью — как он разбирается с последовательными загрузками.',
        ),
      );
    }
    root.appendChild(
      h(
        'div',
        { class: 'btn-row' },
        h(
          'button',
          { class: 'btn btn-primary', type: 'button', onclick: () => store.go(3) },
          'Дальше: 00:40 · инцидент',
          h('span', { 'aria-hidden': 'true' }, '→'),
        ),
      ),
    );
  }

  return root;
}

function labelOf(name: string): string {
  return JOBS.find((j) => j.name === name)?.label ?? name;
}

function omitKey<T>(obj: Record<string, T>, key: string): Record<string, T> {
  const next = { ...obj };
  delete next[key];
  return next;
}

function statusLabel(status: string): string {
  return status === 'done' ? 'DONE' : status === 'failed' ? 'FAILED' : 'BLOCKED';
}

function statusWord(status: string): string {
  return status === 'done' ? 'завершено' : status === 'failed' ? 'ошибка' : 'заблокировано';
}
