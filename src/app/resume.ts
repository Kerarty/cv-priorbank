/**
 * #resume — обычная страница резюме: светлый документ, читается как файл.
 * Нужна, когда некогда проходить смену и хочется просто прочитать,
 * кто этот человек и что он умеет.
 */

import { h } from '../core/dom';
import { PROFILE } from '../data/profile';

export function resumePage(): HTMLElement {
  const root = h('div', { class: 'resume-page' });
  const doc = h('div', { class: 'resume-doc' });

  // ── шапка документа ──
  doc.appendChild(
    h(
      'header',
      { class: 'resume-head' },
      h('h1', {}, PROFILE.name),
      h('p', { class: 'resume-role' }, PROFILE.role),
      h('p', { class: 'resume-dept' }, `${PROFILE.company} · ${PROFILE.department} · ${PROFILE.location}`),
      h(
        'p',
        { class: 'resume-contacts' },
        ...PROFILE.contacts.flatMap((c, i) => [
          i > 0 ? h('span', { class: 'resume-sep', 'aria-hidden': 'true' }, '·') : null,
          h('a', { href: c.href }, c.value),
        ]),
      ),
    ),
  );

  // ── кратко ──
  doc.appendChild(
    section(
      'Кратко',
      ...PROFILE.summary.map((p) => h('p', { class: 'resume-p' }, p)),
    ),
  );

  // ── навыки ──
  doc.appendChild(
    section(
      'Навыки',
      h(
        'div',
        { class: 'resume-skills' },
        ...PROFILE.skills.map((s) =>
          h(
            'div',
            { class: `resume-skill${s.gap ? ' is-gap' : ''}` },
            h(
              'div',
              { class: 'resume-skill-head' },
              h('span', { class: 'resume-skill-name' }, s.name),
              h('span', { class: 'resume-skill-note mono' }, s.gap ? 'нет опыта' : levelNote(s.level)),
            ),
            h('p', { class: 'resume-skill-proof' }, s.proof),
          ),
        ),
      ),
    ),
  );

  // ── проекты ──
  doc.appendChild(
    section(
      'Опыт и проекты',
      ...PROFILE.projects.map((p) =>
        h(
          'article',
          { class: 'resume-entry' },
          h(
            'div',
            { class: 'resume-entry-head' },
            h('b', {}, p.title),
            h('span', { class: 'resume-entry-meta' }, ` — ${p.kind}`),
          ),
          h(
            'ul',
            { class: 'resume-list' },
            ...p.bullets.map((b) => h('li', {}, b)),
          ),
          p.link
            ? h(
                'p',
                { class: 'resume-link' },
                h('a', { href: p.link }, p.linkLabel ?? p.link),
              )
            : null,
        ),
      ),
    ),
  );

  // ── образование ──
  doc.appendChild(
    section(
      'Образование',
      h(
        'div',
        { class: 'resume-entry' },
        h(
          'div',
          { class: 'resume-entry-head' },
          h('b', {}, PROFILE.education.universityFull),
          h('span', { class: 'resume-entry-meta' }, ` — ${PROFILE.education.years}`),
        ),
        h('p', { class: 'resume-p' }, `${PROFILE.education.faculty}. ${PROFILE.education.programme}.`),
        h('p', { class: 'resume-p resume-muted' }, PROFILE.education.level),
      ),
    ),
  );

  // ── чего нет ──
  doc.appendChild(
    section(
      'Чего пока нет — прямо',
      h('p', { class: 'resume-p' },
        'Резюме не приписывает опыт, которого нет. Ниже — то, что закрывается обучением, и как это соотносится с вакансией.'),
      h(
        'ul',
        { class: 'resume-list resume-gaps' },
        ...PROFILE.honestGaps.map((g) => h('li', {}, h('b', {}, `${g.what}. `), g.detail)),
      ),
      h(
        'blockquote',
        { class: 'resume-quote' },
        'В вакансии: «Участие в сопровождении банковских систем в режиме дежурств… согласно утвержденному графику ',
        h('b', {}, 'после прохождения обучения и приобретения необходимых компетенций'),
        '».',
      ),
    ),
  );

  // ── план ──
  doc.appendChild(
    section(
      'План на первые 90 дней',
      h(
        'div',
        { class: 'resume-plan' },
        ...PROFILE.plan.map((stage) =>
          h(
            'div',
            { class: 'resume-plan-col' },
            h('span', { class: 'resume-plan-period mono' }, stage.period),
            h('ul', { class: 'resume-list' }, ...stage.points.map((p) => h('li', {}, p))),
          ),
        ),
      ),
    ),
  );

  // ── ссылки на остальное ──
  doc.appendChild(
    h(
      'div',
      { class: 'resume-actions' },
      h(
        'a',
        { class: 'resume-btn resume-btn-main', href: './#summary' },
        'Выжимка и скрипт интервью →',
      ),
      h(
        'a',
        { class: 'resume-btn', href: './' },
        'Интерактивный кейс · 6 минут',
      ),
      h(
        'a',
        { class: 'resume-btn', href: './resume.pdf', download: 'Кукар_Ярослав_резюме_Приорбанк.pdf' },
        'Скачать PDF',
      ),
    ),
  );

  doc.appendChild(
    h(
      'footer',
      { class: 'resume-foot' },
      h('p', {}, `${PROFILE.name} · ${PROFILE.location} · 2026`),
      h('p', {}, 'Резюме для вакансии «Специалист по сопровождению программного обеспечения». Учебный кейс не является официальным материалом банка.'),
    ),
  );

  root.appendChild(doc);
  document.title = 'Кукар Ярослав — резюме · сопровождение программного обеспечения';
  return root;
}

function section(title: string, ...content: (HTMLElement | null)[]): HTMLElement {
  return h(
    'section',
    { class: 'resume-section' },
    h('h2', { class: 'resume-h2' }, title),
    ...content,
  );
}

/** Честная шкала словами, без графиков и процентов. */
function levelNote(level: number): string {
  if (level >= 5) return 'эксперт';
  if (level === 4) return 'уверенно';
  if (level === 3) return 'учебные задачи';
  if (level === 2) return 'базово';
  return 'нет опыта';
}
