/** Акт 7 · Передача смены: счёт, журнал, честный разговор о пробелах и план. */

import { h, on } from '../core/dom';
import { store, type ShiftState } from '../core/state';
import { PROFILE, shiftScore } from '../data/profile';
import { chip } from '../ui/blocks';

export function actHandover(s: ShiftState): HTMLElement {
  const root = h('div', { class: 'stack', style: '--stack-gap:20px' });
  const score = shiftScore(s);

  root.appendChild(
    h(
      'div',
      { class: 'act-meta' },
      chip('06:00 · передача смены', 'signal'),
      chip('журнал готов'),
    ),
  );

  // Счёт смены
  const scoreCard = h('section', { class: 'score' });
  scoreCard.appendChild(h('span', { class: 'score-num' }, `${score.score}`));
  scoreCard.appendChild(
    h(
      'span',
      { class: 'score-sub' },
      `из ${score.total} баллов · ${verdictFor(score.score, score.total)}`,
    ),
  );

  const rows = h('div', { class: 'score-list' });
  for (const item of score.items) {
    rows.appendChild(
      h(
        'div',
        { class: 'score-row', 'data-got': item.got === 0 ? '0' : '1' },
        h('span', {}, item.label),
        h('span', {}, item.got === item.max ? `+${item.max}` : `${item.got} / ${item.max}`),
      ),
    );
  }
  scoreCard.appendChild(rows);
  root.appendChild(scoreCard);

  // Журнал
  if (s.log.length) {
    const logPanel = h('section', { class: 'panel' });
    logPanel.appendChild(
      h(
        'div',
        { class: 'panel-head' },
        h('span', { class: 'panel-title' }, 'Журнал смены'),
        h(
          'button',
          {
            class: 'btn btn-ghost btn-sm',
            type: 'button',
            onclick: async (ev: Event) => {
              const btn = ev.currentTarget as HTMLButtonElement;
              const text = s.log.map((e) => `${e.at}  ${e.text}`).join('\n');
              try {
                await navigator.clipboard.writeText(text);
                btn.textContent = 'Скопировано';
                setTimeout(() => (btn.textContent = 'Скопировать'), 1600);
              } catch {
                btn.textContent = 'Не удалось';
              }
            },
          },
          'Скопировать',
        ),
      ),
    );

    const log = h('div', { class: 'log' });
    for (const e of s.log) {
      log.appendChild(
        h(
          'div',
          { class: 'log-row', 'data-kind': e.kind },
          h('span', { class: 'log-at' }, e.at),
          h('span', { class: 'log-text' }, e.text),
        ),
      );
    }
    logPanel.appendChild(log);
    root.appendChild(logPanel);
  }

  // Что показала смена — связка с вакансией
  root.appendChild(mapping());

  // Честные пробелы
  root.appendChild(gaps());

  // План 30/60/90
  root.appendChild(plan());

  // Контакты
  root.appendChild(contactCard(s));

  return root;
}

function verdictFor(score: number, total: number): string {
  const ratio = score / total;
  if (ratio >= 0.9) return 'смена закрыта полностью';
  if (ratio >= 0.6) return 'смена закрыта с замечаниями';
  if (ratio > 0) return 'часть смены осталась на утро';
  return 'смена не начата';
}

function mapping(): HTMLElement {
  const rows: [string, string][] = [
    ['Эксплуатация и сопровождение АИС по ITSM', 'Акт 1 · классификация четырёх заявок'],
    ['Контроль регламентных процедур и полноты загрузки', 'Акт 2 · разрыв цепочки CORE → PBI'],
    ['Инциденты, анализ первопричин, меры против повтора', 'Акт 3 · RCA и предотвращение'],
    ['Анализ расхождений данных, корректирующие операции', 'Акт 4 · SQL-сверка и починка витрины'],
    ['Администрирование доступов и права по ИБ', 'Акт 5 · пять заявок, две ловушки'],
    ['Эксплуатационное тестирование и обновления', 'Акт 6 · порядок окна и откат'],
    ['Подготовка и выполнение запросов, отчётность', 'Акт 7 · журнал смены'],
  ];

  const panel = h('section', { class: 'panel' });
  panel.appendChild(
    h(
      'div',
      { class: 'panel-head' },
      h('span', { class: 'panel-title' }, 'Смена ↔ обязанности вакансии'),
      chip('7 из 7 закрыто', 'ok'),
    ),
  );

  const body = h('div', { class: 'panel-body' });
  for (const [duty, where] of rows) {
    body.appendChild(
      h(
        'div',
        { class: 'kv' },
        h('span', { class: 'kv-k', style: 'max-width:62%' }, duty),
        h('span', { class: 'kv-v', style: "font-family:var(--sans);font-size:12px" }, where),
      ),
    );
  }
  panel.appendChild(body);
  return panel;
}

function gaps(): HTMLElement {
  const panel = h('section', { class: 'panel' });
  panel.appendChild(
    h(
      'div',
      { class: 'panel-head' },
      h('span', { class: 'panel-title' }, 'Чего у меня пока нет'),
      chip('честно'),
    ),
  );

  const body = h('div', { class: 'panel-body stack', style: '--stack-gap:12px' });
  body.appendChild(
    h(
      'p',
      { class: 'lead', style: 'font-size:0.92rem;max-width:none' },
      'Кейс показывает метод, а не производственный стаж. Ниже — то, что я не умею на уровне, ' +
        'которого требует вакансия, и как собираюсь это закрыть.',
    ),
  );

  for (const gap of PROFILE.honestGaps) {
    body.appendChild(
      h(
        'div',
        { class: 'gap' },
        h('b', {}, gap.what),
        h('p', {}, gap.detail),
      ),
    );
  }

  panel.appendChild(body);
  return panel;
}

function plan(): HTMLElement {
  const panel = h('section', { class: 'panel' });
  panel.appendChild(
    h(
      'div',
      { class: 'panel-head' },
      h('span', { class: 'panel-title' }, 'План на первые 90 дней'),
      chip('30 / 60 / 90'),
    ),
  );

  const body = h('div', { class: 'panel-body' });
  const grid = h('div', { class: 'plan-grid' });

  for (const stage of PROFILE.plan) {
    const card = h('div', { class: 'plan-card' });
    card.appendChild(h('span', { class: 'plan-period mono' }, stage.period));
    const ul = h('ul', { class: 'plan-list' });
    for (const p of stage.points) ul.appendChild(h('li', {}, p));
    card.appendChild(ul);
    grid.appendChild(card);
  }

  body.appendChild(grid);
  panel.appendChild(body);
  return panel;
}

function contactCard(s: ShiftState): HTMLElement {
  const panel = h('section', { class: 'panel contact' });
  panel.appendChild(
    h(
      'div',
      { class: 'panel-head' },
      h('span', { class: 'panel-title' }, 'Передача смены'),
      chip('06:00'),
    ),
  );

  const body = h('div', { class: 'panel-body stack', style: '--stack-gap:14px' });

  body.appendChild(
    h(
      'p',
      { class: 'lead', style: 'font-size:1rem;max-width:none' },
      'Смена закрыта. Если подход к работе понятен — напишите: разберу вместе с командой ' +
        'реальный регламент и первые задачи, а не только учебный кейс.',
    ),
  );

  const links = h('div', { class: 'contact-links' });
  for (const c of PROFILE.contacts) {
    links.appendChild(
      h('a', { class: 'contact-link', href: c.href }, h('span', {}, c.label), h('b', {}, c.value)),
    );
  }
  body.appendChild(links);

  body.appendChild(
    h(
      'div',
      { class: 'btn-row' },
      h('a', { class: 'btn btn-primary', href: `mailto:${'kukar.yar@gmail.com'}?subject=Отклик на вакансию специалиста по сопровождению ПО` }, 'Написать на email'),
      h('a', { class: 'btn btn-ghost', href: './resume.pdf', download: 'Кукар_Ярослав_резюме_Приорбанк.pdf' }, 'Скачать PDF'),
      h(
        'button',
        {
          class: 'btn btn-ghost',
          type: 'button',
          onclick: () => {
            store.reset();
            store.go(0);
          },
        },
        'Пройти смену заново',
      ),
    ),
  );

  panel.appendChild(body);
  void s;
  return panel;
}

void on;
