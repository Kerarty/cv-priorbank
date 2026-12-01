/**
 * Акт 1 · Приём смены.
 * Ошибка не блокирует движение: она записывается, объясняется и становится
 * материалом для выжимки. Человек без ИТ-фона должен дойти до конца.
 */

import { h } from '../core/dom';
import { store, type ShiftState } from '../core/state';
import { TICKETS, PROCESSES, FRAMES } from '../data/shift';
import { choiceList, chip } from '../ui/blocks';
import { frameBlock, candidateNote } from '../ui/frame';

export function actTriage(s: ShiftState): HTMLElement {
  const root = h('div', { class: 'stack', style: '--stack-gap: 18px' });
  const isRecruiter = s.mode === 'recruiter';

  const decided = TICKETS.filter((t) => s.triage[t.id]).length;
  const right = TICKETS.filter((t) => s.triage[t.id] === t.correct).length;

  root.appendChild(
    h(
      'div',
      { class: 'act-meta' },
      chip(`${decided} из ${TICKETS.length} разобрано`, right === TICKETS.length ? 'ok' : 'default'),
      decided > 0 ? chip(`верно ${right}`, right === decided ? 'ok' : 'default') : null,
    ),
  );

  if (isRecruiter) root.appendChild(frameBlock(1));

  for (const ticket of TICKETS) {
    const picked = s.triage[ticket.id] ?? null;
    const isRight = picked === ticket.correct;

    const card = h('article', { class: 'panel' });
    card.appendChild(
      h(
        'div',
        { class: 'panel-head' },
        h('span', { class: 'panel-title mono' }, ticket.id),
        picked
          ? chip(isRight ? 'верно' : 'записано', isRight ? 'ok' : 'warn')
          : chip('новая'),
      ),
    );

    const body = h('div', { class: 'panel-body stack', style: '--stack-gap:10px' });
    body.appendChild(h('h3', { style: 'font-size:1.1rem;font-weight:750' }, ticket.title));
    body.appendChild(
      h('p', { class: 'lead', style: 'font-size:0.94rem;max-width:none' }, ticket.detail),
    );
    body.appendChild(h('p', { class: 'mono', style: 'font-size:11px;color:var(--smoke)' }, ticket.from));

    body.appendChild(
      choiceList({
        options: PROCESSES.map((p) => ({ value: p.id, label: p.name, hint: p.hint })),
        value: picked,
        revealed: Boolean(picked),
        correct: ticket.correct,
        name: `Процесс для заявки ${ticket.id}`,
        onPick: (value) => {
          const correct = value === ticket.correct;
          store.update((prev) => {
            const triage = { ...prev.triage, [ticket.id]: value };
            return {
              triage,
              // Акт закрыт, когда разобраны ВСЕ заявки — верность не важна:
              // ошибки уже записаны и объяснены, блокировать движение нельзя.
              triageDone: TICKETS.every((t) => triage[t.id]),
              mistakes: correct
                ? omit(prev.mistakes, `triage:${ticket.id}`)
                : { ...prev.mistakes, [`triage:${ticket.id}`]: value },
            };
          });
          store.log(
            `${ticket.id} → ${PROCESSES.find((p) => p.id === value)!.name}${correct ? '' : ' (ошибка записана)'}`,
            correct ? 'ok' : 'warn',
          );
        },
      }),
    );

    if (picked) {
      // Объяснение показывается всегда: и при верном, и при неверном ответе
      body.appendChild(
        h(
          'div',
          { class: 'verdict', 'data-ok': isRight ? 'true' : 'false', role: 'status' },
          h('span', { class: 'verdict-icon', 'aria-hidden': 'true' }, isRight ? '✓' : '!'),
          h(
            'span',
            {},
            isRight ? h('b', {}, 'Верно. ') : h('b', {}, `Это ${processName(ticket.correct)}. `),
            isRight ? ticket.why : `${ticket.why}`,
          ),
        ),
      );

      if (isRecruiter) {
        body.appendChild(
          candidateNote(
            isRight,
            isRight
              ? 'Отличает аварию от плановой просьбы — не утонет в очереди и не забудет про пожар.'
              : 'Пока не различает аварию и плановую заявку: может неверно отдать приоритет. ' +
                'Это нормальный вопрос для интервью, а не повод отказывать.',
          ),
        );
      }
    }

    card.appendChild(body);
    root.appendChild(card);
  }

  // Движение дальше доступно всем, кто разобрал очередь — даже с ошибками
  if (decided === TICKETS.length) {
    root.appendChild(
      h(
        'div',
        { class: 'note' },
        h(
          'div',
          {},
          h('b', {}, 'Очередь разобрана. '),
          right === TICKETS.length
            ? 'Все четыре заявки классифицированы верно — это уровень уверенного владения ITSM.'
            : `Верно ${right} из ${TICKETS.length}. Ошибки записаны и попадут в выжимку для интервью — это нормально: важно, что видно направление мышления.`,
        ),
      ),
    );
    root.appendChild(
      h(
        'div',
        { class: 'btn-row' },
        h(
          'button',
          { class: 'btn btn-primary', type: 'button', onclick: () => store.go(2) },
          'Дальше: 23:30 · регламент',
          h('span', { 'aria-hidden': 'true' }, '→'),
        ),
      ),
    );
  }

  return root;
}

function processName(id: string): string {
  return PROCESSES.find((p) => p.id === id)?.name ?? id;
}

function omit(obj: Record<string, string>, key: string): Record<string, string> {
  const next = { ...obj };
  delete next[key];
  return next;
}

void FRAMES;
