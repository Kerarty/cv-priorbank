/** Акт 1 · Приём смены: классификация заявок по процессам ITSM. */

import { h, on } from '../core/dom';
import { store, type ShiftState } from '../core/state';
import { TICKETS, PROCESSES } from '../data/shift';
import { choiceList, verdict, chip } from '../ui/blocks';

export function actTriage(s: ShiftState): HTMLElement {
  const root = h('div', { class: 'stack', style: '--stack-gap: 18px' });

  const done = TICKETS.filter((t) => s.triage[t.id]).length;
  const allRight = TICKETS.every((t) => s.triage[t.id] === t.correct);

  root.appendChild(
    h(
      'div',
      { class: 'act-meta' },
      chip(`${done} из ${TICKETS.length} размечено`, allRight ? 'ok' : 'default'),
      chip('очередь · HD', 'default'),
    ),
  );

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
          ? chip(isRight ? 'верно' : 'пересмотреть', isRight ? 'ok' : 'fail')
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
          const next = { ...store.get().triage, [ticket.id]: value };
          const allRight = TICKETS.every((t) => next[t.id] === t.correct);
          store.update({
            triage: next,
            // Фиксация акта — здесь, в обработчике, а не в рендере
            triageDone: allRight || store.get().triageDone,
          });
          store.log(
            `${ticket.id} → ${PROCESSES.find((p) => p.id === value)!.name}`,
            value === ticket.correct ? 'ok' : 'warn',
          );
          if (allRight && !store.get().triageDone) {
            store.log('Смена принята: очередь разобрана без ошибок', 'ok');
          }
        },
      }),
    );

    if (picked) {
      body.appendChild(
        verdict(
          isRight,
          isRight ? ticket.why : `Это ${processName(ticket.correct)}. ${ticket.why}`,
        ),
      );
    }

    card.appendChild(body);
    root.appendChild(card);
  }

  if (allRight) {
    root.appendChild(
      verdict(
        true,
        'Очередь разобрана. У инцидента HD-48211 наивысший приоритет: сервис недоступен, ' +
          'работа бизнеса остановлена, обходного решения нет.',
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

void on;
