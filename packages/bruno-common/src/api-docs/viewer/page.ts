/// <reference lib="dom" />
import { fieldsOf } from '../fields';
import { messagesOf } from '../markdown';
import { authOf, DocsModel, DocsPage, docsText, headersOf, NamedValue, paramsOf, plainValue, statusesOf, trailOf, Variables, variablesFor, variablesIn } from '../model';
import { Edits, readyRequest } from '../request';
import { SNIPPET_LANGUAGES } from '../snippets';
import { h, highlight, icon, replace } from './dom';
import { markdownView } from './markdown-view';
import { tryPanel } from './try';
import { Texts } from './texts';

type Loose = any;

export interface Download {
  id: string;
  name: string;
  hint: string;
  extension: string;
  run: () => void;
}

export interface ViewContext {
  model: DocsModel;
  t: Texts;
  environment: string;
  /** What the reader typed for a variable. It lives in memory only: it may be their own key. */
  typed: Variables;
  snippetLanguage: string;
  canSend: boolean;
  isPrinting?: boolean;
  downloads: Download[];
  /** The open page as Markdown, to paste elsewhere */
  pageMarkdown: () => string;
  onSnippetLanguage: (id: string) => void;
}

const methodBadge = (page: DocsPage) => h('span', { class: `method method-${page.method.toLowerCase()}` }, page.method);

export const pageLink = (page: DocsPage, ...extra: Loose[]) =>
  h('a', { href: `#/${page.id}`, class: 'page-link' }, page.kind === 'request' && methodBadge(page), h('span', { class: 'page-link-name' }, page.name), ...extra);

export const copyButton = (t: Texts, read: () => string) => {
  const button = h('button', { 'type': 'button', 'class': 'icon-button copy', 'title': t.copy, 'aria-label': t.copy, 'onclick': async () => {
    if (!(await copyText(read()))) return;
    replace(button, icon('check'));
    button.setAttribute('aria-label', t.copied);
    setTimeout(() => {
      replace(button, icon('copy'));
      button.setAttribute('aria-label', t.copy);
    }, 1500);
  } }, icon('copy'));
  return button;
};

export const copyText = async (text: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // A page opened from the disk may not have the clipboard; the old way still works there
    const area = h('textarea', { value: text, class: 'offscreen' });
    document.body.appendChild(area);
    area.select();
    const done = document.execCommand('copy');
    area.remove();
    return done;
  }
};

/** What can be downloaded, each with its format and what it is for */
export const downloadList = (downloads: Download[]) =>
  h('ul', { class: 'downloads' }, downloads.map(({ id, name, hint, extension, run }) =>
    h('li', null, h('button', { 'type': 'button', 'onclick': run, 'data-testid': `docs-download-${id}` },
      h('strong', null, name), h('span', { class: 'extension' }, extension), h('small', null, hint)))));

const copyPageButton = ({ t, pageMarkdown }: ViewContext) => {
  const label = h('span', { 'aria-live': 'polite' }, t.copyMarkdown);
  return h('button', { 'type': 'button', 'class': 'text-button', 'data-testid': 'docs-copy-page', 'onclick': async () => {
    if (!(await copyText(pageMarkdown()))) return;
    label.textContent = t.copied;
    setTimeout(() => (label.textContent = t.copyMarkdown), 1500);
  } }, icon('copy'), label);
};

const prettify = (text: string, language: string): string => {
  if (language !== 'json' || text.includes('{{') || text.length > 500_000) return text;
  try {
    // A number beyond what JavaScript holds would change if it were read and written again
    return /\d{16,}/.test(text) ? text : JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
};

export const codeBlock = (t: Texts, text: string, language = '') => {
  const shown = prettify(text, language);
  return h('div', { class: 'code' }, copyButton(t, () => shown), h('pre', { tabindex: 0 }, h('code', null, highlight(shown, language))));
};

const section = (title: string, hint: string | null, ...children: Loose[]) =>
  h('section', null, h('h2', null, title, hint && h('small', null, hint)), ...children);

const valueList = (t: Texts, entries: NamedValue[]) =>
  h('dl', { class: 'values' }, entries.map((entry) => h('div', { class: 'value-row' },
    h('dt', null, h('code', null, entry.name),
      entry.type === 'path' && h('span', { class: 'note' }, t.inPath),
      entry.disabled && h('span', { class: 'note' }, t.notSent),
      entry.from && h('span', { class: 'note' }, t.inheritedFrom(entry.from))),
    h('dd', null, entry.value && h('code', null, highlight(entry.value, '')), entry.description && markdownView(entry.description))
  )));

const fieldTable = (t: Texts, text: string) => {
  const fields = fieldsOf(text);
  if (!fields.length) return null;
  return h('details', { class: 'fields', open: false },
    h('summary', null, icon('chevron'), t.fields, h('small', null, t.fieldsHint)),
    h('div', { class: 'scroll-x' }, h('table', null, h('tbody', null, fields.map((field) => h('tr', null, h('td', null, h('code', null, field.path)), h('td', { class: 'muted' }, field.type)))))));
};

const AUTH_LABELS: Record<string, string> = {
  bearer: 'Bearer token', basic: 'Basic', digest: 'Digest', ntlm: 'NTLM', awsv4: 'AWS Signature v4', apikey: 'API key', wsse: 'WSSE', oauth1: 'OAuth 1.0', oauth2: 'OAuth 2.0'
};

const authSection = (t: Texts, { auth, from }: { auth: Loose; from?: string }) => {
  if (!auth) return null;
  const rows: NamedValue[] = Object.entries(auth)
    .filter(([key, value]) => key !== 'type' && typeof value === 'string' && value)
    .map(([name, value]) => ({ name, value: String(value) }));
  return section(t.authentication, from ? t.inheritedFrom(from) : null,
    h('p', { class: 'auth-type' }, AUTH_LABELS[auth.type] ?? auth.type),
    rows.length > 0 && valueList(t, rows));
};

const bodySection = (t: Texts, page: DocsPage) => {
  const body = page.node[page.protocol ?? 'http']?.body;
  if (!body) return null;
  if (page.protocol === 'graphql') {
    return section(t.body, 'GraphQL', codeBlock(t, body.query ?? '', 'graphql'), body.variables && codeBlock(t, body.variables, 'json'));
  }
  if (Array.isArray(body.data)) {
    const entries = body.data.map((field: Loose) => ({ ...field, name: field.name ?? field.filePath, value: Array.isArray(field.value) ? field.value.join(', ') : plainValue(field.value), type: undefined }));
    return entries.length ? section(t.body, body.type, valueList(t, entries)) : null;
  }
  return body.data ? section(t.body, body.type, codeBlock(t, body.data, body.type), body.type === 'json' && fieldTable(t, body.data)) : null;
};

export const statusClass = (status: number): string => `status status-${Math.floor(status / 100)}`;

const exampleView = (t: Texts, example: Loose) => {
  const { response } = example;
  const isJson = /json/.test(response?.body?.type ?? '');
  return h('div', { class: 'example' },
    example.description && markdownView(docsText(example.description)),
    response?.body?.data ? codeBlock(t, response.body.data, isJson ? 'json' : '') : h('p', { class: 'muted' }, t.noExampleBody),
    isJson && fieldTable(t, response.body.data),
    response?.headers?.length > 0 && h('details', { class: 'fields' }, h('summary', null, icon('chevron'), t.headers), valueList(t, response.headers)));
};

const examplesSection = (ctx: ViewContext, page: DocsPage) => {
  const examples: Loose[] = page.node.examples ?? [];
  if (!examples.length) return null;
  const label = (example: Loose) => [example.response?.status && h('span', { class: statusClass(example.response.status) }, example.response.status), example.name];
  if (ctx.isPrinting) return section(ctx.t.examples, null, examples.map((example) => [h('h3', null, label(example)), exampleView(ctx.t, example)]));
  const panel = h('div', { 'role': 'tabpanel', 'data-testid': 'docs-example' });
  return section(ctx.t.examples, null, tabs(examples.map(label), (index) => replace(panel, exampleView(ctx.t, examples[index]))), panel);
};

/** A row of tabs that arrows move through. `show` runs at once for the first one. */
export const tabs = (labels: Loose[], show: (index: number) => void, selected = 0) => {
  const buttons = labels.map((label, index) => h('button', { type: 'button', role: 'tab', onclick: () => select(index) }, label));
  const select = (index: number) => {
    buttons.forEach((button, position) => {
      button.setAttribute('aria-selected', String(position === index));
      button.tabIndex = position === index ? 0 : -1;
    });
    show(index);
  };
  const list = h('div', { role: 'tablist', class: 'tabs', onkeydown: (event: KeyboardEvent) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    const next = (buttons.indexOf(document.activeElement as HTMLButtonElement) + step + buttons.length) % buttons.length;
    select(next);
    buttons[next].focus();
  } }, buttons);
  select(selected);
  return list;
};

const scriptsSection = (t: Texts, scripts: Loose) => {
  const list = (Array.isArray(scripts) ? scripts : []).filter((script: Loose) => script.code);
  return list.length ? section(t.scripts, null, list.map((script: Loose) => [h('h3', null, script.type), codeBlock(t, script.code)])) : null;
};

/** The names this request needs a value for, in the order a reader meets them */
const usedVariables = (ctx: ViewContext, page: DocsPage, variables: Variables): string[] => {
  const details = page.node[page.protocol ?? 'http'] ?? {};
  const { auth } = authOf(ctx.model, page);
  const texts = [page.url, ...paramsOf(page).filter((param) => !param.disabled).map((param) => param.value), ...headersOf(ctx.model, page).filter((header) => !header.disabled).map((header) => header.value)];
  if (auth) texts.push(...Object.values(auth).filter((value): value is string => typeof value === 'string'));
  if (auth?.type === 'oauth2') texts.push('{{access_token}}');
  if (details.body) texts.push(JSON.stringify(details.body));
  return variablesIn(texts, variables).filter((name) => !name.startsWith('$'));
};

const requestAside = (ctx: ViewContext, page: DocsPage) => {
  const { t, model } = ctx;
  const edits: Edits = { params: new Map() };
  const variables = () => variablesFor(model, page, ctx.environment, ctx.typed);
  const ready = () => readyRequest(model, page, variables(), edits);
  const code = h('div', { 'data-testid': 'docs-code' });
  const address = h('code', { 'class': 'address', 'data-testid': 'docs-address' });
  let language = Math.max(0, SNIPPET_LANGUAGES.findIndex(({ id }) => id === ctx.snippetLanguage));
  const refresh = () => {
    const request = ready();
    replace(address, highlight(request.url, ''));
    replace(code, codeBlock(t, SNIPPET_LANGUAGES[language].write(request)));
  };
  const languageTabs = tabs(SNIPPET_LANGUAGES.map(({ label }) => label), (index) => {
    language = index;
    ctx.onSnippetLanguage(SNIPPET_LANGUAGES[index].id);
    refresh();
  }, language);

  const names = usedVariables(ctx, page, variables());
  const fixed = variablesFor(model, page, ctx.environment);
  const variableInputs = names.length > 0 && h('div', { 'class': 'panel', 'data-testid': 'docs-variables' },
    h('h2', null, t.variables), h('p', { class: 'muted' }, t.variablesHint),
    names.map((name) => h('label', { class: 'field' }, h('span', null, name),
      h('input', { type: 'text', value: ctx.typed.get(name) ?? '', placeholder: fixed.get(name) ?? '', autocomplete: 'off', spellcheck: 'false', oninput: (event: Event) => {
        ctx.typed.set(name, (event.target as HTMLInputElement).value);
        refresh();
      } }))));

  return {
    address,
    aside: h('aside', { class: 'aside' },
      h('div', { 'class': 'code-card', 'role': 'group', 'aria-label': t.code }, languageTabs, code),
      variableInputs,
      ctx.canSend && page.protocol !== 'grpc' && tryPanel({ t, page, edits, ready, onEdit: refresh }))
  };
};

const heading = (ctx: ViewContext, page: DocsPage) => h('header', { class: 'page-header' },
  trailOf(page).length > 0 && h('nav', { class: 'trail' }, trailOf(page).map((folder) => h('a', { href: `#/${folder.id}` }, folder.name))),
  h('div', { class: 'title-row' }, h('h1', { tabindex: -1 }, page.name), !ctx.isPrinting && copyPageButton(ctx)),
  page.node.info?.tags?.length > 0 && h('p', { class: 'tags' }, page.node.info.tags.map((tag: string) => h('span', { class: 'tag' }, tag))));

export const requestView = (ctx: ViewContext, page: DocsPage) => {
  const { t, model } = ctx;
  const canRun = page.protocol === 'http' || page.protocol === 'graphql';
  const side = canRun && !ctx.isPrinting ? requestAside(ctx, page) : null;
  const address = side ? side.address : h('code', { class: 'address' }, highlight(page.url, ''));
  const params = paramsOf(page);
  const headers = headersOf(model, page);
  return h('article', { class: side ? 'with-aside' : '' },
    h('div', { class: 'main-column' },
      heading(ctx, page),
      h('div', { class: 'endpoint' }, methodBadge(page), address, copyButton(t, () => address.textContent ?? '')),
      page.protocol === 'grpc' && page.node.grpc.method && h('p', null, h('code', null, page.node.grpc.method)),
      page.node.docs && markdownView(docsText(page.node.docs)),
      authSection(t, authOf(model, page)),
      params.length > 0 && section(t.parameters, null, valueList(t, params)),
      headers.length > 0 && section(t.headers, null, valueList(t, headers)),
      bodySection(t, page),
      messagesOf(page).map(({ title, text }) => section(t.message, title || null, codeBlock(t, text, 'json'))),
      examplesSection(ctx, page),
      scriptsSection(t, page.node.runtime?.scripts)),
    side?.aside);
};

const contents = (t: Texts, children: DocsPage[]) => children.length > 0 && section(t.contents, null,
  h('ul', { class: 'contents' }, children.map((child) => h('li', null, pageLink(child, child.kind === 'folder' ? h('span', { class: 'muted' }, t.requests(countRequests(child))) : h('code', { class: 'muted' }, child.url))))));

const countRequests = (folder: DocsPage): number =>
  folder.children.reduce((total, child) => total + (child.kind === 'folder' ? countRequests(child) : 1), 0);

export const folderView = (ctx: ViewContext, page: DocsPage) => {
  const { t } = ctx;
  const headers: NamedValue[] = (page.node.request?.headers ?? []).map((header: Loose) => ({ ...header, value: plainValue(header.value) }));
  return h('article', { class: 'folder' }, h('div', { class: 'main-column' }, heading(ctx, page),
    page.node.docs && markdownView(docsText(page.node.docs)),
    page.node.request?.auth && page.node.request.auth !== 'inherit' && authSection(t, { auth: page.node.request.auth }),
    headers.length > 0 && section(t.headers, null, valueList(t, headers)),
    !ctx.isPrinting && contents(t, page.children),
    scriptsSection(t, page.node.request?.scripts)));
};

export const overviewView = (ctx: ViewContext) => {
  const { t, model } = ctx;
  const statuses = statusesOf(model.pages);
  const headers: NamedValue[] = (model.root.request?.headers ?? []).map((header: Loose) => ({ ...header, value: plainValue(header.value) }));
  return h('article', { class: 'overview' }, h('div', { class: 'main-column' },
    h('header', { class: 'page-header' }, h('h1', { tabindex: -1 }, model.name),
      h('p', { class: 'muted' }, [model.version && `v${String(model.version).replace(/^v/i, '')}`, t.requests(model.counts.requests), model.counts.folders > 0 && t.folders(model.counts.folders)].filter(Boolean).join(' · '))),
    !ctx.isPrinting && section(t.download, t.downloadHint, downloadList(ctx.downloads)),
    model.docs && h('section', null, markdownView(model.docs)),
    !ctx.isPrinting && contents(t, model.children),
    authSection(t, { auth: model.root.request?.auth === 'inherit' ? null : model.root.request?.auth }),
    headers.length > 0 && section(t.headers, null, valueList(t, headers)),
    model.environments.length > 0 && section(t.environments, null, model.environments.map((environment) => h('details', { class: 'fields', open: ctx.isPrinting || model.environments.length === 1 },
      h('summary', null, icon('chevron'), environment.name),
      h('dl', { class: 'values' }, (environment.variables ?? []).filter((variable: Loose) => !variable.disabled).map((variable: Loose) => h('div', { class: 'value-row' },
        h('dt', null, h('code', null, variable.name)),
        h('dd', null, variable.secret ? h('span', { class: 'note' }, t.secret) : h('code', null, plainValue(variable.value)), variable.description && markdownView(variable.description)))))))),
    statuses.length > 0 && section(t.responses, t.responsesHint, h('ul', { class: 'contents' }, statuses.map(({ status, statusText, uses }) => {
      const pages = [...new Set(uses.map(({ page }) => page))];
      return h('li', null, h('details', { class: 'fields' }, h('summary', null, icon('chevron'), h('span', { class: statusClass(status) }, status), statusText, h('small', null, t.requests(pages.length))),
        pages.map((page) => pageLink(page))));
    })))));
};
