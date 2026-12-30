/// <reference lib="dom" />
import { buildModel, DocsPage, trailOf } from '../model';
import { modelToMarkdown, pageToMarkdown } from '../markdown';
import { h, icon, replace, wordmark } from './dom';
import { Download, downloadList, folderView, overviewView, pageLink, requestView, ViewContext } from './page';
import { createSearch } from './search';
import { Language, TEXTS } from './texts';

/**
 * The page `Generate Docs` writes. One file, no framework and no request of its own: the reader opens a
 * request at a time, so a collection with thousands of them stays as quick as a small one.
 */

interface Options {
  tryIt?: boolean;
  repositoryUrl?: string;
  exportedAt?: string;
}

const readJson = (id: string) => JSON.parse(document.getElementById(id)?.textContent || '{}');

// Opened from the disk, some browsers refuse storage: the page then forgets, and works the same
const memory = {
  read: (key: string): string => {
    try {
      return localStorage.getItem(`routejay-docs-${key}`) ?? '';
    } catch {
      return '';
    }
  },
  write: (key: string, value: string) => {
    try {
      localStorage.setItem(`routejay-docs-${key}`, value);
    } catch {
      // nothing to remember
    }
  }
};

const download = (name: string, type: string, text: string) => {
  const address = URL.createObjectURL(new Blob([text], { type }));
  h('a', { href: address, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(address), 1000);
};

export const start = (container: HTMLElement) => {
  const collection = readJson('collection-data');
  const options: Options = readJson('docs-options');
  const model = buildModel(collection);
  const search = createSearch(model);
  const fileName = model.name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-');

  let language: Language = (memory.read('language') || navigator.language).startsWith('es') ? 'es' : 'en';
  const typed: ViewContext['typed'] = new Map();
  const rememberedEnvironment = memory.read('environment');
  let environment = model.environments.some(({ name }) => name === rememberedEnvironment) ? rememberedEnvironment : model.environments[0]?.name ?? '';
  let snippetLanguage = memory.read('snippet') || 'curl';
  let theme = memory.read('theme') || (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const open = new Set<string>();

  const t = () => TEXTS[language];
  const currentPage = (): DocsPage | null => {
    try {
      return model.byId.get(decodeURIComponent(location.hash.replace(/^#\/?/, ''))) ?? null;
    } catch {
      return null;
    }
  };
  const downloads = (): Download[] => [
    { id: 'pdf', name: t().pdf, hint: t().pdfHint, extension: '.pdf', run: () => printAll() },
    { id: 'markdown', name: t().markdown, hint: t().markdownHint, extension: '.md', run: () => download(`${fileName}.md`, 'text/markdown', modelToMarkdown(model)) },
    // JSON is YAML too, and the app imports a collection from this file
    { id: 'collection', name: t().collection, hint: t().collectionHint, extension: '.yml', run: () => download(`${fileName}.yml`, 'application/yaml', JSON.stringify(collection, null, 2)) }
  ];
  const context = (isPrinting = false): ViewContext => ({
    model, t: t(), environment, typed, snippetLanguage, canSend: Boolean(options.tryIt), isPrinting, downloads: downloads(),
    pageMarkdown: () => {
      const page = currentPage();
      return page ? pageToMarkdown(model, page, environment) : modelToMarkdown(model);
    },
    onSnippetLanguage: (id) => {
      snippetLanguage = id;
      memory.write('snippet', id);
    }
  });
  const formatDate = () => (options.exportedAt ? new Date(options.exportedAt).toLocaleDateString(language, { dateStyle: 'long' }) : '');

  const main = h('main', { id: 'content' });
  const tree = h('nav', { class: 'tree-scroll' });
  const sidebarFoot = h('div', { class: 'sidebar-foot' });
  const sidebar = h('div', { class: 'sidebar' }, tree, sidebarFoot);
  const top = h('header', { class: 'top' });
  const printed = h('div', { class: 'print-all' });

  // A folder draws what it holds when it is opened, not before
  const treeItem = (page: DocsPage, active: DocsPage | null): HTMLElement => {
    const isActive = page === active;
    if (page.kind === 'request') {
      const link = pageLink(page);
      if (isActive) link.setAttribute('aria-current', 'page');
      return h('li', null, link);
    }
    const children = h('ul', null);
    const isOpen = open.has(page.id);
    const toggle = h('button', { 'type': 'button', 'class': 'tree-toggle', 'aria-expanded': String(isOpen), 'aria-label': page.name, 'onclick': () => {
      if (open.has(page.id)) open.delete(page.id);
      else open.add(page.id);
      const next = open.has(page.id);
      toggle.setAttribute('aria-expanded', String(next));
      replace(children, next && page.children.map((child) => treeItem(child, currentPage())));
    } }, icon('chevron'));
    const link = pageLink(page);
    if (isActive) link.setAttribute('aria-current', 'page');
    if (isOpen) replace(children, page.children.map((child) => treeItem(child, active)));
    return h('li', null, h('div', { class: 'tree-folder' }, toggle, link), children);
  };

  const drawSidebar = () => {
    const active = currentPage();
    if (active) trailOf(active).forEach((folder) => open.add(folder.id));
    if (active?.kind === 'folder') open.add(active.id);
    const overview = h('a', { href: '#/', class: 'page-link' }, h('span', { class: 'page-link-name' }, t().overview));
    if (!active) overview.setAttribute('aria-current', 'page');
    const scroll = tree.scrollTop;
    tree.setAttribute('aria-label', t().navigation);
    replace(tree, h('ul', { class: 'tree' }, h('li', null, overview), model.children.map((page) => treeItem(page, active))));
    tree.scrollTop = scroll;
    sidebar.querySelector('[aria-current]')?.scrollIntoView?.({ block: 'nearest' });
  };

  const drawPage = () => {
    const page = currentPage();
    const ctx = context();
    document.title = page ? `${page.name} · ${model.name}` : model.name;
    const view = !page ? overviewView(ctx) : page.kind === 'folder' ? folderView(ctx, page) : requestView(ctx, page);
    const position = page ? model.pages.indexOf(page) : -1;
    const previous = model.pages[position - 1];
    const next = model.pages[position + 1];
    replace(main, view,
      h('footer', { class: 'page-footer' },
        h('div', { class: 'steps' },
          previous ? h('a', { href: `#/${previous.id}`, rel: 'prev' }, h('small', null, t().previous), previous.name) : h('span'),
          next && h('a', { href: `#/${next.id}`, rel: 'next' }, h('small', null, t().next), next.name)),
        h('p', { class: 'made' }, t().madeWith, wordmark(), t().madeOn(formatDate()))));
  };

  const printAll = () => {
    const ctx = context(true);
    replace(printed, overviewView(ctx), model.pages.map((page) => (page.kind === 'folder' ? folderView(ctx, page) : requestView(ctx, page))));
    document.body.classList.add('printing-all');
    window.addEventListener('afterprint', () => {
      document.body.classList.remove('printing-all');
      replace(printed);
    }, { once: true });
    window.print();
  };

  const searchDialog = h('dialog', { 'class': 'search', 'data-testid': 'docs-search', 'onclick': (event: Event) => event.target === searchDialog && searchDialog.close() });
  const openSearch = () => {
    const results = h('ul', { class: 'results', role: 'listbox', id: 'docs-results' });
    let selected = 0;
    const mark = () => [...results.querySelectorAll('a')].forEach((link, index) => {
      link.setAttribute('aria-selected', String(index === selected));
      if (index === selected) link.scrollIntoView?.({ block: 'nearest' });
    });
    const input = h('input', { 'type': 'search', 'placeholder': t().searchHint, 'aria-label': t().search, 'aria-controls': 'docs-results', 'oninput': () => {
      const found = search(input.value);
      selected = 0;
      replace(results, found.map((page) => {
        const link = pageLink(page, h('span', { class: 'muted' }, page.url || trailOf(page).map(({ name }) => name).join(' / ')));
        link.setAttribute('role', 'option');
        link.addEventListener('click', () => searchDialog.close());
        return h('li', null, link);
      }), input.value.trim() && !found.length && h('li', { class: 'muted nothing' }, t().noResults));
      mark();
    }, 'onkeydown': (event: KeyboardEvent) => {
      const links = results.querySelectorAll('a');
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        selected = Math.max(0, Math.min(links.length - 1, selected + (event.key === 'ArrowDown' ? 1 : -1)));
        mark();
      } else if (event.key === 'Enter') {
        // Closing gives the focus back to the search button, which this same key would press again
        event.preventDefault();
        links[selected]?.click();
      }
    } });
    replace(searchDialog, input, results);
    searchDialog.showModal();
    input.focus();
  };

  const drawTop = () => {
    const downloadMenu = h('details', { class: 'download' },
      h('summary', { 'aria-label': t().download, 'data-testid': 'docs-download' }, icon('download'), h('span', null, t().download)),
      h('div', { class: 'download-menu', onclick: () => downloadMenu.removeAttribute('open') }, downloadList(downloads())));
    replace(top,
      h('button', { 'type': 'button', 'class': 'icon-button only-small', 'aria-label': t().navigation, 'onclick': () => document.body.classList.toggle('sidebar-open') }, icon('menu')),
      h('a', { href: '#/', class: 'brand' }, model.name),
      h('button', { 'type': 'button', 'class': 'search-button', 'aria-label': t().search, 'onclick': openSearch, 'data-testid': 'docs-search-button' }, icon('search'), h('span', null, t().search), h('kbd', null, '/')),
      model.environments.length > 0 && h('select', { 'aria-label': t().environment, 'title': t().environment, 'data-testid': 'docs-environment', 'onchange': (event: Event) => {
        environment = (event.target as HTMLSelectElement).value;
        memory.write('environment', environment);
        drawPage();
      } }, model.environments.map(({ name }) => h('option', { value: name, selected: name === environment }, name))),
      downloadMenu);
  };

  const drawSidebarFoot = () => replace(sidebarFoot,
    h('button', { 'type': 'button', 'class': 'text-button', 'data-testid': 'docs-language', 'onclick': () => {
      language = language === 'es' ? 'en' : 'es';
      memory.write('language', language);
      draw();
    } }, t().language),
    /^https?:\/\//.test(options.repositoryUrl ?? '') && h('a', { class: 'text-button', href: options.repositoryUrl, target: '_blank', rel: 'noopener noreferrer' }, t().repository),
    h('button', { 'type': 'button', 'class': 'icon-button', 'aria-label': t().theme, 'title': t().theme, 'onclick': () => {
      theme = theme === 'dark' ? 'light' : 'dark';
      memory.write('theme', theme);
      document.documentElement.dataset.theme = theme;
      drawSidebarFoot();
    } }, icon(theme === 'dark' ? 'sun' : 'moon')));

  const draw = () => {
    document.documentElement.lang = language;
    document.documentElement.dataset.theme = theme;
    drawTop();
    drawSidebarFoot();
    drawSidebar();
    drawPage();
  };

  window.addEventListener('hashchange', () => {
    document.body.classList.remove('sidebar-open');
    drawSidebar();
    drawPage();
    window.scrollTo(0, 0);
    main.querySelector('h1')?.focus({ preventScroll: true });
  });
  document.addEventListener('keydown', (event) => {
    const isWriting = (event.target as HTMLElement)?.closest?.('input, textarea, select');
    if ((event.key === '/' && !isWriting) || (event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey))) {
      event.preventDefault();
      if (!searchDialog.open) openSearch();
    }
  });
  document.addEventListener('click', (event) => {
    const menu = top.querySelector('details.download[open]');
    if (menu && !menu.contains(event.target as Node)) menu.removeAttribute('open');
    if (event.target === shade) document.body.classList.remove('sidebar-open');
  });

  const shade = h('div', { class: 'shade' });
  replace(container, top, h('div', { class: 'layout' }, sidebar, main), shade, searchDialog, printed);
  draw();
};
