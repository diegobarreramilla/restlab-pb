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
  download: 'M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14'
};

// assets/brand/logo-wordmark.svg: «rest» in the colour of the text, «lab» in the brand's
const WORDMARK = [
  'M3.45 42.18V13.2H11.34V42.18ZM11.34 26.18 8.27 24.11Q8.83 18.81 11.41 15.71Q13.99 12.6 18.82 12.6Q20.95 12.6 22.63 13.31Q24.3 14.01 25.65 15.54L20.76 21.21Q20.07 20.46 19.15 20.11Q18.22 19.75 17.01 19.75Q14.49 19.75 12.91 21.33Q11.34 22.9 11.34 26.18Z M42.16 42.81Q37.63 42.81 34.07 40.86Q30.51 38.91 28.45 35.47Q26.4 32.02 26.4 27.69Q26.4 23.37 28.42 19.96Q30.43 16.55 33.91 14.56Q37.38 12.57 41.66 12.57Q45.83 12.57 49.03 14.44Q52.23 16.3 54.06 19.57Q55.89 22.84 55.89 27.03Q55.89 27.8 55.8 28.61Q55.71 29.41 55.5 30.42L31.11 30.46V24.62L51.84 24.57L48.63 26.98Q48.54 24.41 47.72 22.67Q46.91 20.94 45.38 20.02Q43.86 19.11 41.62 19.11Q39.28 19.11 37.56 20.14Q35.84 21.18 34.9 23.06Q33.96 24.95 33.96 27.57Q33.96 30.21 34.96 32.15Q35.95 34.09 37.8 35.14Q39.64 36.18 42.12 36.18Q44.31 36.18 46.12 35.42Q47.94 34.66 49.26 33.16L53.88 37.81Q51.75 40.29 48.72 41.55Q45.69 42.81 42.16 42.81Z M69.56 42.85Q67.06 42.85 64.71 42.2Q62.36 41.55 60.37 40.36Q58.38 39.16 56.94 37.5L61.64 32.76Q63.12 34.42 65.09 35.29Q67.05 36.15 69.45 36.15Q71.37 36.15 72.37 35.59Q73.37 35.02 73.37 33.96Q73.37 32.76 72.31 32.11Q71.25 31.47 69.59 31Q67.92 30.52 66.08 29.98Q64.23 29.43 62.56 28.48Q60.89 27.54 59.84 25.88Q58.79 24.23 58.79 21.6Q58.79 18.82 60.15 16.79Q61.52 14.76 64.02 13.63Q66.53 12.5 69.96 12.5Q73.55 12.5 76.46 13.75Q79.38 15 81.27 17.5L76.56 22.25Q75.24 20.66 73.58 19.93Q71.91 19.2 70.03 19.2Q68.27 19.2 67.34 19.73Q66.42 20.27 66.42 21.24Q66.42 22.3 67.47 22.91Q68.52 23.5 70.19 23.95Q71.85 24.41 73.69 24.98Q75.53 25.56 77.19 26.57Q78.86 27.59 79.91 29.27Q80.95 30.95 80.95 33.63Q80.95 37.88 77.88 40.36Q74.81 42.85 69.56 42.85Z M89.25 42.18V1.17H97.14V42.18ZM82.5 20.1V13.2H103.89V20.1Z',
  'M107.13 42.18V-1.2H115.02V42.18Z M132.87 42.78Q128.91 42.78 125.75 40.8Q122.6 38.82 120.77 35.41Q118.95 32.01 118.95 27.73Q118.95 23.41 120.77 20Q122.6 16.59 125.75 14.6Q128.91 12.6 132.87 12.6Q135.99 12.6 138.45 13.88Q140.91 15.15 142.4 17.39Q143.9 19.62 144 22.47V32.91Q143.9 35.76 142.43 37.99Q140.96 40.23 138.47 41.5Q135.99 42.78 132.87 42.78ZM134.34 35.52Q137.64 35.52 139.67 33.32Q141.69 31.12 141.69 27.69Q141.69 25.38 140.78 23.62Q139.86 21.86 138.21 20.86Q136.56 19.86 134.36 19.86Q132.2 19.86 130.55 20.86Q128.9 21.86 127.94 23.62Q126.99 25.39 126.99 27.69Q126.99 29.98 127.94 31.75Q128.88 33.52 130.54 34.52Q132.2 35.52 134.34 35.52ZM141.29 42.18V34.39L142.55 27.33L141.29 20.32V13.2H149.1V42.18Z M170.94 42.78Q167.81 42.78 165.28 41.47Q162.76 40.16 161.26 37.88Q159.75 35.61 159.63 32.76V22.47Q159.75 19.62 161.28 17.39Q162.81 15.15 165.33 13.88Q167.85 12.6 170.94 12.6Q174.96 12.6 178.14 14.6Q181.32 16.59 183.15 20Q184.98 23.41 184.98 27.73Q184.98 32.01 183.15 35.41Q181.32 38.82 178.14 40.8Q174.96 42.78 170.94 42.78ZM154.83 42.18V-1.2H162.72V20.32L161.38 27.33L162.64 34.39V42.18ZM169.59 35.52Q171.75 35.52 173.4 34.52Q175.05 33.52 176 31.75Q176.94 29.98 176.94 27.69Q176.94 25.39 176 23.62Q175.05 21.86 173.39 20.86Q171.73 19.86 169.57 19.86Q167.41 19.86 165.74 20.86Q164.07 21.86 163.16 23.62Q162.24 25.38 162.24 27.69Q162.24 30 163.16 31.77Q164.09 33.54 165.76 34.53Q167.43 35.52 169.59 35.52Z'
];

const drawing = (viewBox: string, shapes: string[]): SVGSVGElement => {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', viewBox);
  shapes.forEach((d) => {
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
  });
  return svg;
};

export const wordmark = (): SVGSVGElement => {
  const svg = drawing('0 0 186.66 42.18', WORDMARK);
  svg.setAttribute('class', 'wordmark');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Routejay');
  svg.children[0].setAttribute('fill', 'currentColor');
  svg.children[1].setAttribute('fill', 'var(--accent)');
  return svg;
};

export const icon = (name: string): SVGSVGElement => {
  const svg = drawing('0 0 24 24', [ICONS[name]]);
  svg.setAttribute('class', `icon icon-${name}`);
  svg.setAttribute('aria-hidden', 'true');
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
