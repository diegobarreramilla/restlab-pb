/// <reference lib="dom" />
/// <reference lib="dom.iterable" />

type Child = Node | string | number | null | undefined | false | Child[];

/** Builds an element. Text always goes in as text, so nothing written in a collection can become markup. */
export const h = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> | null = null, ...children: Child[]): HTMLElementTagNameMap[K] => {
  const element = document.createElement(tag);
  Object.entries(props ?? {}).forEach(([name, value]) => {
    if (value == null || value === false) return;
    if (name.startsWith('on')) element.addEventListener(name.slice(2), value);
    else if (name === 'class') element.className = value;
    else if (name === 'value') (element as unknown as HTMLInputElement).value = value;
    else element.setAttribute(name, value === true ? '' : String(value));
  });
  append(element, children);
  return element;
};

export const append = (parent: Node, children: Child[]): void =>
  children.forEach((child) => {
    if (child == null || child === false) return;
    if (Array.isArray(child)) append(parent, child);
    else parent.appendChild(child instanceof Node ? child : document.createTextNode(String(child)));
  });

export const replace = (parent: Element, ...children: Child[]): void => {
  parent.textContent = '';
  append(parent, children);
};

const SVG = 'http://www.w3.org/2000/svg';
const ICONS: Record<string, string> = {
  search: 'M10 4a6 6 0 1 0 0 12a6 6 0 1 0 0-12M20 20l-5.5-5.5',
  chevron: 'M9 6l6 6l-6 6',
  menu: 'M4 6h16M4 12h16M4 18h16',
  sun: 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.500 10.5z',
  copy: 'M9 9h10v11H9zM5 15V4h10',
  check: 'M5 12l5 5L20 7',
  dots: 'M5 12h.01M12 12h.01M19 12h.01'
};

export const icon = (name: string): SVGSVGElement => {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', `icon icon-${name}`);
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', ICONS[name]);
  svg.appendChild(path);
  return svg;
};

const TOKEN = /("(?:[^"\\]|\\.)*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|(\{\{[^{}]+\}\})/g;
const MAX_HIGHLIGHT = 60_000;

const withVariables = (text: string): Child[] =>
  text.split(/(\{\{[^{}]+\}\})/).map((part, index) => (index % 2 ? h('span', { class: 'tok-var' }, part) : part));

export const highlight = (text: string, language: string): Child[] => {
  if (text.length > MAX_HIGHLIGHT) return [text];
  if (language !== 'json') return withVariables(text);
  const parts: Child[] = [];
  let last = 0;
  for (const match of text.matchAll(TOKEN)) {
    const [all, string, colon, word, number] = match;
    parts.push(text.slice(last, match.index));
    if (string) parts.push(h('span', { class: colon ? 'tok-key' : 'tok-str' }, withVariables(string)), colon);
    else parts.push(h('span', { class: word ? 'tok-word' : number ? 'tok-num' : 'tok-var' }, all));
    last = (match.index ?? 0) + all.length;
  }
  parts.push(text.slice(last));
  return parts;
};
