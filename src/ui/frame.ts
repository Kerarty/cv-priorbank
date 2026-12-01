/**
 * Два компонента, на которых держится «понятность»:
 *   frameBlock — что проверяет акт и откуда это в вакансии;
 *   candidateNote — что ответ говорит о человеке при найме.
 */

import { h } from '../core/dom';
import { FRAMES } from '../data/shift';

/**
 * Рамка акта: рабочая ситуация бытовым языком, качество для найма,
 * зачем банку, и дословная цитата из объявления.
 */
export function frameBlock(actId: number): HTMLElement {
  const frame = FRAMES[actId];
  if (!frame) return h('div');

  return h(
    'section',
    { class: 'frame' },
    h(
      'div',
      { class: 'frame-main' },
      h('span', { class: 'frame-k mono' }, 'что здесь проверяется'),
      h('p', { class: 'frame-text' }, frame.what),
      h(
        'p',
        { class: 'frame-why' },
        h('b', {}, `${frame.quality}. `),
        frame.why,
      ),
    ),
    h(
      'blockquote',
      { class: 'frame-quote' },
      h('span', { class: 'frame-quote-k mono' }, 'в вакансии это'),
      h('p', {}, frame.quote),
    ),
  );
}

/**
 * Пометка для рекрутера: что решение говорит о кандидате.
 * Показывается только в режиме «Рекрутер» — в инженерном остаётся техника.
 */
export function candidateNote(correct: boolean, text: string): HTMLElement {
  return h(
    'div',
    { class: 'candidate-note', 'data-ok': correct ? 'true' : 'false' },
    h('span', { class: 'candidate-note-k mono' }, 'что это говорит о кандидате'),
    h('p', {}, text),
  );
}
