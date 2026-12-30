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

// assets/brand/logo-wordmark.svg: «route» in the colour of the text, «jay» in the brand's
const WORDMARK = [
  'M5.75 0V-48.3H18.9V-43.97Q18.96 -44.05 19.02 -44.12Q23.32 -49.3 31.38 -49.3Q34.92 -49.3 37.71 -48.12Q40.5 -46.95 42.75 -44.4L34.6 -34.95Q33.45 -36.2 31.91 -36.79Q30.37 -37.38 28.35 -37.38Q24.15 -37.38 21.52 -34.76Q18.9 -32.14 18.9 -26.67V0ZM74.85 1.05Q67.57 1.05 61.71 -2.3Q55.85 -5.65 52.42 -11.4Q49 -17.15 49 -24.25Q49 -31.35 52.41 -37Q55.83 -42.65 61.69 -46Q67.55 -49.35 74.82 -49.35Q82.18 -49.35 88.03 -46.04Q93.88 -42.72 97.3 -37.04Q100.72 -31.35 100.72 -24.25Q100.72 -17.15 97.31 -11.4Q93.9 -5.65 88.05 -2.3Q82.2 1.05 74.85 1.05ZM74.82 -11.2Q78.53 -11.2 81.35 -12.85Q84.18 -14.5 85.74 -17.46Q87.3 -20.42 87.3 -24.22Q87.3 -28.02 85.69 -30.91Q84.07 -33.8 81.3 -35.45Q78.53 -37.1 74.82 -37.1Q71.22 -37.1 68.4 -35.44Q65.57 -33.78 64 -30.89Q62.42 -28 62.42 -24.2Q62.42 -20.42 64 -17.46Q65.57 -14.5 68.4 -12.85Q71.22 -11.2 74.82 -11.2ZM132.68 1.05Q126.33 1.05 121.36 -1.68Q116.4 -4.4 113.61 -9.2Q110.82 -14 110.82 -20.28V-48.3H123.97V-20.6Q123.97 -17.6 125 -15.47Q126.02 -13.33 128 -12.19Q129.97 -11.05 132.7 -11.05Q136.8 -11.05 139.08 -13.55Q141.35 -16.05 141.35 -20.6V-48.3H154.5V-20.27Q154.5 -13.93 151.72 -9.12Q148.95 -4.32 144.03 -1.64Q139.11 1.05 132.68 1.05ZM174.95 0V-36.8H163.7V-48.3H174.95V-68.35H188.1V-48.3H199.35V-36.8H188.1V0ZM232.88 1.05Q225.32 1.05 219.39 -2.2Q213.45 -5.45 210.03 -11.19Q206.6 -16.92 206.6 -24.15Q206.6 -31.35 209.96 -37.04Q213.32 -42.72 219.11 -46.04Q224.9 -49.35 232.02 -49.35Q238.98 -49.35 244.31 -46.24Q249.65 -43.12 252.7 -37.67Q255.75 -32.22 255.75 -25.25Q255.75 -23.98 255.6 -22.62Q255.45 -21.27 255.1 -19.6L219.79 -19.53Q220.19 -18.03 220.86 -16.71Q222.52 -13.48 225.6 -11.74Q228.68 -10 232.8 -10Q236.45 -10 239.47 -11.26Q242.5 -12.52 244.7 -15.02L252.4 -7.28Q248.85 -3.15 243.8 -1.05Q238.75 1.05 232.88 1.05ZM219.8 -29.29 243.18 -29.34Q242.81 -31.1 242.14 -32.51Q240.77 -35.4 238.24 -36.93Q235.7 -38.45 231.98 -38.45Q228.07 -38.45 225.2 -36.73Q222.32 -35 220.76 -31.86Q220.17 -30.66 219.8 -29.29Z',
  'M263.02 21.4Q257.83 21.4 254.35 19.72Q250.88 18.05 248.12 14.93L256.42 6.62Q257.58 8.07 258.91 8.72Q260.25 9.38 262.1 9.38Q264.55 9.38 266.25 7.9Q267.95 6.43 267.95 3.47V-48.3H281.1V3.3Q281.1 9 278.66 13.04Q276.23 17.08 272.15 19.24Q268.08 21.4 263.02 21.4ZM274.67 -56.05Q271.5 -56.05 269.4 -58.21Q267.3 -60.38 267.3 -63.55Q267.3 -66.72 269.4 -68.89Q271.5 -71.05 274.67 -71.05Q277.95 -71.05 280 -68.89Q282.05 -66.72 282.05 -63.55Q282.05 -60.38 280 -58.21Q277.95 -56.05 274.67 -56.05ZM315.75 1Q309.15 1 303.89 -2.3Q298.62 -5.6 295.59 -11.28Q292.55 -16.95 292.55 -24.08Q292.55 -31.27 295.59 -36.96Q298.62 -42.65 303.89 -45.98Q309.15 -49.3 315.75 -49.3Q320.95 -49.3 325.05 -47.17Q327.77 -45.77 329.77 -43.66V-48.3H342.8V0H329.77V-4.59Q327.79 -2.51 325.09 -1.12Q320.95 1 315.75 1ZM318.2 -11.1Q323.7 -11.1 327.08 -14.76Q330.45 -18.42 330.45 -24.15Q330.45 -28 328.93 -30.94Q327.4 -33.88 324.65 -35.54Q321.9 -37.2 318.23 -37.2Q314.62 -37.2 311.88 -35.54Q309.12 -33.88 307.54 -30.93Q305.95 -27.98 305.95 -24.15Q305.95 -20.33 307.53 -17.38Q309.1 -14.43 311.86 -12.76Q314.62 -11.1 318.2 -11.1ZM359.17 20.25 370.72 -4.09 352.35 -48.3H366.62L377.64 -17.64L389.1 -48.3H403.42L381.88 0.38L373.12 20.25Z'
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
  const svg = drawing('3.8 -73.1 401.7 96.5', WORDMARK);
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
