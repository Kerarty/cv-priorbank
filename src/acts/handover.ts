/**
 * Акт 7 · Передача смены.
 * Финал сделан не как отчёт о себе, а как выжимка для найма:
 * паспорт, что проверено, сильные стороны, ошибки и вопросы для интервью.
 * Всё копируется в буфер — чтобы вставить в заметку или письмо коллеге.
 */

import { h } from '../core/dom';
import { store, type ShiftState } from '../core/state';
import { PROFILE } from '../data/profile';
import { buildReport } from '../core/report';
import { chip } from '../ui/blocks';

export function actHandover(s: ShiftState): HTMLElement {
  const root = h('div', { class: 'stack', style: '--stack-gap:18px' });
  const report = buildReport(s);

  root.appendChild(
    h(
      'div',
      { class: 'act-meta' },
      chip('06:00 · передача смены', 'signal'),
      chip(`верно ${report.ratio}`),
    ),
  );

  root.appendChild(passport(report.ratio, report.total));
  root.appendChild(strengthsAndConcerns(report));

  const copyBtn = h('button', { class: 'btn btn-primary', type: 'button' }, 'Скопировать выжимку');
  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(handoverText(s));
      copyBtn.textContent = 'Скопировано';
      setTimeout(() => (copyBtn.textContent = 'Скопировать выжимку'), 1600);
    } catch {
      copyBtn.textContent = 'Не удалось скопировать';
    }
  });

  root.appendChild(
    h(
      'div',
      { class: 'btn-row' },
      copyBtn,
      h(
        'a',
        { class: 'btn btn-ghost', href: './resume.pdf', download: 'Кукар_Ярослав_резюме_Приорбанк.pdf' },
        'PDF · A4',
      ),
      h('a', { class: 'btn btn-ghost', href: './#resume' }, 'Просто резюме'),
      h(
        'a',
        { class: 'btn btn-ghost', href: './#summary' },
        'Выжимка на 2 минуты',
      ),
    ),
  );

  root.appendChild(gaps());
  root.appendChild(plan());
  root.appendChild(contacts());

  return root;
}

/** Паспорт кандидата: то, что рекрутеру нужно в первую очередь. */
function passport(ratio: string, total: number): HTMLElement {
  const panel = h('section', { class: 'panel' });
  panel.appendChild(
    h(
      'div',
      { class: 'panel-head' },
      h('span', { class: 'panel-title' }, 'Паспорт'),
      chip(`${ratio} ситуаций`, total > 0 ? 'ok' : 'default'),
    ),
  );

  const body = h('div', { class: 'panel-body' });
  const rows: [string, string][] = [
    ['Кандидат', PROFILE.name],
    ['Роль', 'Специалист по сопровождению программного обеспечения'],
    ['Отдел', 'Аналитика и управление данными · Приорбанк, Минск'],
    ['Образование', `${PROFILE.education.university} · ${PROFILE.education.programme} · ${PROFILE.education.years}`],
    ['Занятость', 'Полная, на месте работодателя; дежурства по графику — принимаю'],
    ['Опыт в банках', 'Нет. Кейс показывает метод, а не стаж'],
  ];

  for (const [k, v] of rows) {
    body.appendChild(
      h(
        'div',
        { class: 'kv passport-kv' },
        h('span', { class: 'kv-k' }, k),
        h('span', { class: 'kv-v', style: 'font-family:var(--sans);text-align:left' }, v),
      ),
    );
  }

  panel.appendChild(body);
  return panel;
}

/** Сильные стороны и ошибки — наблюдаемые, без оценок «хорошо/плохо». */
function strengthsAndConcerns(report: ReturnType<typeof buildReport>): HTMLElement {
  const wrap = h('div', { class: 'stack', style: '--stack-gap:14px' });

  // сильные стороны
  const sPanel = h('section', { class: 'panel' });
  sPanel.appendChild(
    h(
      'div',
      { class: 'panel-head' },
      h('span', { class: 'panel-title' }, 'Что получилось'),
      chip(`${report.strengths.length}`, 'ok'),
    ),
  );
  const sBody = h('div', { class: 'panel-body stack', style: '--stack-gap:10px' });
  if (report.strengths.length === 0) {
    sBody.appendChild(
      h('p', { class: 'lead', style: 'font-size:0.9rem;max-width:none' },
        'Пока ни одна ситуация не решена верно — это честный результат, а не повод отказывать: ' +
          'человек впервые видит эти задачи.'),
    );
  }
  for (const o of report.strengths) {
    sBody.appendChild(
      h(
        'div',
        { class: 'obs', 'data-ok': 'true' },
        h('span', { class: 'obs-q mono' }, o.quality),
        h('p', { class: 'obs-s' }, o.situation),
        h('p', { class: 'obs-t' }, o.strength),
      ),
    );
  }
  sPanel.appendChild(sBody);
  wrap.appendChild(sPanel);

  // ошибки
  const cPanel = h('section', { class: 'panel' });
  cPanel.appendChild(
    h(
      'div',
      { class: 'panel-head' },
      h('span', { class: 'panel-title' }, 'Где ошибался — вопросы для интервью'),
      chip(`${report.concerns.length}`, report.concerns.length ? 'warn' : 'ok'),
    ),
  );
  const cBody = h('div', { class: 'panel-body stack', style: '--stack-gap:10px' });
  if (report.concerns.length === 0) {
    cBody.appendChild(
      h('p', { class: 'lead', style: 'font-size:0.9rem;max-width:none' },
        'Ошибок нет. Но это не значит «идеален»: смену проходил человек, который проектировал кейс. ' +
          'На интервью всё равно стоит проверить поведение в команде.'),
    );
  }
  for (const o of report.concerns) {
    cBody.appendChild(
      h(
        'div',
        { class: 'obs', 'data-ok': 'false' },
        h('span', { class: 'obs-q mono' }, o.quality),
        h('p', { class: 'obs-s' }, o.situation),
        h('p', { class: 'obs-t' }, o.concern),
        h('p', { class: 'obs-question' }, h('b', {}, 'Спросить: '), o.question),
      ),
    );
  }
  cPanel.appendChild(cBody);
  wrap.appendChild(cPanel);

  // общий список вопросов
  if (report.questions.length) {
    const qPanel = h('section', { class: 'panel' });
    qPanel.appendChild(
      h(
        'div',
        { class: 'panel-head' },
        h('span', { class: 'panel-title' }, 'Скрипт интервью'),
        chip('готов к копированию'),
      ),
    );
    const qBody = h('div', { class: 'panel-body' });
    const list = h('ol', { class: 'questions' });
    for (const q of report.questions) list.appendChild(h('li', {}, q));
    qBody.appendChild(list);
    qPanel.appendChild(qBody);
    wrap.appendChild(qPanel);
  }

  return wrap;
}

/** Пробелы: переформулированы как «что проверить», а не «чего нет». */
function gaps(): HTMLElement {
  const panel = h('section', { class: 'panel' });
  panel.appendChild(
    h(
      'div',
      { class: 'panel-head' },
      h('span', { class: 'panel-title' }, 'Чего нет — и что с этим делать'),
      chip('честно'),
    ),
  );

  const body = h('div', { class: 'panel-body stack', style: '--stack-gap:12px' });
  body.appendChild(
    h(
      'p',
      { class: 'lead', style: 'font-size:0.9rem;max-width:none' },
      'Кейс не приписывает опыт, которого нет. Ниже — то, что закрывается обучением, ' +
        'и формулировка из вакансии, на которую это опирается.',
    ),
  );

  for (const gap of PROFILE.honestGaps) {
    body.appendChild(
      h('div', { class: 'gap' }, h('b', {}, gap.what), h('p', {}, gap.detail)),
    );
  }

  body.appendChild(
    h(
      'blockquote',
      { class: 'quote' },
      h('span', { class: 'mono' }, 'в вакансии: '),
      '«…согласно утвержденному графику ',
      h('b', {}, 'после прохождения обучения и приобретения необходимых компетенций'),
      '».',
    ),
  );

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

function contacts(): HTMLElement {
  const panel = h('section', { class: 'panel' });
  panel.appendChild(
    h(
      'div',
      { class: 'panel-head' },
      h('span', { class: 'panel-title' }, 'Связаться'),
      chip('06:00'),
    ),
  );

  const body = h('div', { class: 'panel-body stack', style: '--stack-gap:12px' });
  body.appendChild(
    h(
      'p',
      { class: 'lead', style: 'font-size:0.95rem;max-width:none' },
      'Смена закрыта. Если метод понятен — напишите: разберу вместе с командой реальный регламент ' +
        'и первые задачи, а не только учебный кейс.',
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
      h(
        'a',
        {
          class: 'btn btn-primary',
          href: 'mailto:kukar.yar@gmail.com?subject=Отклик на вакансию специалиста по сопровождению ПО',
        },
        'Написать на email',
      ),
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
  return panel;
}

/** Текст выжимки для буфера обмена. */
export function handoverText(s: ShiftState): string {
  const report = buildReport(s);
  const lines: string[] = [
    'ВЫЖИМКА ПО КЕЙСУ «НОЧНАЯ СМЕНА В ХРАНИЛИЩЕ ДАННЫХ»',
    '',
    `Кандидат: ${PROFILE.name}`,
    'Роль: специалист по сопровождению программного обеспечения',
    'Отдел: аналитика и управление данными · Приорбанк, Минск',
    `${PROFILE.education.university} · ${PROFILE.education.programme} · ${PROFILE.education.years}`,
    'Занятость: полная, на месте работодателя; дежурства по графику — принимает',
    'Опыта работы в банках нет — кейс показывает метод, а не стаж.',
    '',
    `ИТОГ: верно ${report.ratio} ситуаций.`,
    '',
    'СИЛЬНЫЕ СТОРОНЫ:',
  ];

  if (report.strengths.length === 0) lines.push('• Ни одна ситуация не решена верно.');
  for (const o of report.strengths) lines.push(`• ${o.quality} — ${o.strength}`);

  lines.push('', 'ГДЕ ОШИБАЛСЯ:');
  if (report.concerns.length === 0) lines.push('• Ошибок нет (кейс проходил автор, поэтому это не показатель).');
  for (const o of report.concerns) lines.push(`• ${o.quality}: ${o.concern}`);

  lines.push('', 'ВОПРОСЫ ДЛЯ ИНТЕРВЬЮ:');
  report.questions.forEach((q, i) => lines.push(`${i + 1}. ${q}`));

  lines.push('', 'ЧЕГО НЕТ (закрывается обучением):');
  for (const g of PROFILE.honestGaps) lines.push(`• ${g.what}`);

  lines.push('', 'Контакты: kukar.yar@gmail.com · @Kerarty · github.com/Kerarty · +375 44 783-84-89');
  return lines.join('\n');
}
