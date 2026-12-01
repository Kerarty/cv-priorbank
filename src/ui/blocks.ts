/** Переиспользуемые UI-блоки: чипы, панели, отметки результата, варианты ответа. */

import { h, on } from '../core/dom';

export function chip(
  text: string,
  kind: 'default' | 'signal' | 'ok' | 'fail' | 'warn' = 'default',
): HTMLElement {
  return h('span', { class: `chip${kind === 'default' ? '' : ' chip-' + kind}` }, text);
}

export function panel(title: string, ...body: (HTMLElement | string | null)[]): HTMLElement {
  const head = title ? h('div', { class: 'panel-head' }, h('span', { class: 'panel-title' }, title)) : null;
  return h('section', { class: 'panel' }, head, h('div', { class: 'panel-body' }, ...body));
}

export interface ChoiceOption {
  value: string;
  label: string;
  hint?: string;
}

export interface ChoiceProps {
  options: ChoiceOption[];
  /** Выбранное значение */
  value: string | null;
  onPick: (value: string) => void;
  /** Совершён ли уже выбор — показываем состояние */
  revealed?: boolean;
  correct?: string;
  /** Множественный выбор для мер предотвращения */
  multiple?: boolean;
  selected?: string[];
  name?: string;
  disabled?: boolean;
}

/** Список крупных вариантов: радио-семантика, тач-цель 44+, без drag. */
export function choiceList(props: ChoiceProps): HTMLElement {
  const root = h('div', { class: 'choices', role: props.multiple ? 'group' : 'radiogroup' });
  if (props.name) root.setAttribute('aria-label', props.name);

  for (const opt of props.options) {
    const isSelected = props.multiple
      ? (props.selected ?? []).includes(opt.value)
      : props.value === opt.value;
    const isCorrect = props.revealed && props.correct === opt.value;
    const isWrongPick = props.revealed && isSelected && props.correct !== opt.value;

    const state = isCorrect ? 'correct' : isWrongPick ? 'wrong' : isSelected ? 'picked' : 'idle';

    const btn = h(
      'button',
      {
        type: 'button',
        class: 'choice',
        'data-state': state,
        role: props.multiple ? 'checkbox' : 'radio',
        'aria-checked': isSelected ? 'true' : 'false',
        disabled: props.disabled || undefined,
      },
      h('span', { class: 'choice-mark', 'aria-hidden': 'true' }),
      h(
        'span',
        { class: 'choice-text' },
        h('span', { class: 'choice-label' }, opt.label),
        opt.hint ? h('span', { class: 'choice-hint' }, opt.hint) : null,
      ),
    );

    on(btn, 'click', () => {
      if (props.disabled) return;
      props.onPick(opt.value);
    });
    root.appendChild(btn);
  }
  return root;
}

/** Плашка «верно / неверно» с объяснением. */
export function verdict(ok: boolean, text: string): HTMLElement {
  return h(
    'div',
    { class: 'verdict', 'data-ok': ok ? 'true' : 'false', role: 'status' },
    h('span', { class: 'verdict-icon', 'aria-hidden': 'true' }, ok ? '✓' : '!'),
    h('span', {}, text),
  );
}

/** Строка «ключ — значение» для панелей состояния. */
export function kv(key: string, value: string | HTMLElement, cls = ''): HTMLElement {
  return h(
    'div',
    { class: `kv ${cls}`.trim() },
    h('span', { class: 'kv-k' }, key),
    typeof value === 'string' ? h('span', { class: 'kv-v' }, value) : value,
  );
}

/** Таблица SQL-результата; на мобиле — карточки. */
export function resultTable(
  columns: string[],
  rows: (string | number | null)[][],
  limit = 12,
): HTMLElement {
  const shown = rows.slice(0, limit);
  const table = h('table', { class: 'rtable' });
  const thead = h('thead');
  const trh = h('tr');
  for (const c of columns) trh.appendChild(h('th', { scope: 'col' }, c));
  thead.appendChild(trh);
  table.appendChild(thead);

  const tbody = h('tbody');
  for (const row of shown) {
    const tr = h('tr');
    for (const cell of row) {
      const td = h('td', {}, cell === null ? 'NULL' : String(cell));
      if (cell === null) td.classList.add('is-null');
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);

  const wrap = h('div', { class: 'rtable-wrap' }, table);
  if (rows.length > limit) {
    wrap.appendChild(h('p', { class: 'rtable-more' }, `Показано ${limit} из ${rows.length} строк`));
  }
  return wrap;
}
