/**
 * Минимальный hyperscript-хелпер: без фреймворка, но с типами.
 * h('div', { class: 'row', onclick: () => ... }, 'текст', child)
 */

type Child = Node | string | number | null | undefined | false;

/**
 * Значение атрибута. Функции трактуются как обработчики событий
 * (ключ должен начинаться с on: onclick, onkeydown…), всё остальное — атрибут.
 */
export type AttrValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | ((ev: Event) => void);

export type Attrs = Record<string, AttrValue>;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: (Child | Child[])[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);

  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;

    if (key === 'class') {
      el.className = String(value);
    } else if (key === 'html') {
      el.innerHTML = String(value);
    } else if (typeof value === 'function') {
      // Только on* — остальные функции считать ошибкой использования
      if (!key.startsWith('on')) {
        throw new Error(`Функция в атрибуте "${key}": обработчики должны начинаться с on*`);
      }
      el.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === 'style') {
      el.setAttribute('style', String(value));
    } else if (value === true) {
      el.setAttribute(key, '');
    } else {
      el.setAttribute(key, String(value));
    }
  }

  append(el, children);
  return el;
}

/** Событийные варианты h — когда удобнее навесить обработчик после создания. */
export function on<K extends keyof HTMLElementEventMap>(
  el: HTMLElement,
  type: K,
  handler: (ev: HTMLElementEventMap[K]) => void,
  options?: AddEventListenerOptions,
): void {
  el.addEventListener(type, handler as EventListener, options);
}

export function append(parent: Element, children: (Child | Child[])[]): void {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    if (Array.isArray(child)) append(parent, child);
    else if (child instanceof Node) parent.appendChild(child);
    else parent.appendChild(document.createTextNode(String(child)));
  }
}

/** Пересоздать содержимое узла. */
export function fill(parent: Element, ...children: (Child | Child[])[]): void {
  parent.textContent = '';
  append(parent, children);
}

export function qs<T extends Element = HTMLElement>(sel: string, root: ParentNode = document): T {
  const el = root.querySelector<T>(sel);
  if (!el) throw new Error(`Не найден элемент: ${sel}`);
  return el;
}

/** Клавиатурный фолбэк: активация Enter/Space для кастомных «кнопок». */
export function keyActivate(el: HTMLElement, action: () => void): void {
  el.tabIndex = 0;
  el.setAttribute('role', 'button');
  el.addEventListener('click', action);
  el.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      action();
    }
  });
}
