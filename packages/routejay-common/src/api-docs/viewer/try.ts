/// <reference lib="dom" />
import { DocsPage, paramsOf } from '../model';
import { Edits, ReadyRequest } from '../request';
import { h, replace } from './dom';
import { codeBlock, statusClass } from './page';
import { Texts } from './texts';

interface TryOptions {
  t: Texts;
  page: DocsPage;
  edits: Edits;
  ready: () => ReadyRequest;
  onEdit: () => void;
}

const missingIn = ({ url, headers, basic, body }: ReadyRequest): string[] => {
  const text = [url, ...headers.flat(), basic?.username, basic?.password, body && JSON.stringify(body)].join(' ');
  return [...new Set([...text.matchAll(/\{\{\s*([^{}$][^{}]*?)\s*\}\}/g)].map(([, name]) => name))];
};

const toBase64 = (text: string): string => btoa(String.fromCharCode(...new TextEncoder().encode(text)));

const send = (request: ReadyRequest, signal: AbortSignal): Promise<Response> => {
  const headers = new Headers();
  request.headers.forEach(([name, value]) => headers.set(name, value));
  if (request.basic) headers.set('Authorization', `Basic ${toBase64(`${request.basic.username}:${request.basic.password}`)}`);
  let body: BodyInit | undefined;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    if (request.body?.kind === 'text') body = request.body.text;
    if (request.body?.kind === 'urlencoded') body = new URLSearchParams(request.body.fields);
    if (request.body?.kind === 'multipart') {
      const form = new FormData();
      request.body.fields.forEach(({ name, value }) => form.append(name, value));
      body = form;
    }
  }
  // The reader's cookies for that server are theirs, not the page's
  return fetch(request.url, { method: request.method, headers, body, signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
};

/** Sends the request from the reader's browser, only when they press the button */
export const tryPanel = ({ t, page, edits, ready, onEdit }: TryOptions) => {
  const result = h('div', { 'aria-live': 'polite', 'data-testid': 'docs-answer' });
  let running: AbortController | null = null;

  const run = async () => {
    if (running) return running.abort();
    const request = ready();
    const missing = missingIn(request);
    const say = (text: string) => replace(result, h('p', { class: 'notice' }, text));
    if (missing.length) return say(t.missing(missing.join(', ')));
    if (request.pending) return say(t.pendingAuth(request.pending));
    if (request.body?.kind === 'file' || (request.body?.kind === 'multipart' && request.body.fields.some(({ isFile }) => isFile))) return say(t.noFiles);

    running = new AbortController();
    button.textContent = t.cancel;
    replace(result, h('p', { class: 'muted' }, t.sending));
    const start = performance.now();
    try {
      const response = await send(request, running.signal);
      const text = await response.text();
      const isJson = /json/.test(response.headers.get('content-type') ?? '');
      replace(result,
        h('p', { class: 'answer' }, h('span', { class: statusClass(response.status) }, response.status), response.statusText, h('span', { class: 'muted' }, `${Math.round(performance.now() - start)} ms`)),
        text && codeBlock(t, text.slice(0, 1_000_000), isJson ? 'json' : ''));
    } catch (error) {
      if ((error as Error).name === 'AbortError') replace(result);
      else say(t.blocked);
    } finally {
      running = null;
      button.textContent = t.send;
    }
  };

  const button = h('button', { 'type': 'button', 'class': 'primary', 'onclick': run, 'data-testid': 'docs-send' }, t.send);
  const params = paramsOf(page).map((param) => h('label', { class: 'field' }, h('span', null, param.name),
    h('input', { type: 'text', value: '', placeholder: param.value, autocomplete: 'off', spellcheck: 'false', oninput: (event: Event) => {
      const { value } = event.target as HTMLInputElement;
      if (value) edits.params?.set(param.name, value);
      else edits.params?.delete(param.name);
      onEdit();
    } })));
  const body = page.node[page.protocol ?? 'http']?.body;
  const written = page.protocol === 'graphql' ? body?.variables : typeof body?.data === 'string' ? body.data : null;
  const bodyInput = written && h('label', { class: 'field field-wide' }, h('span', null, page.protocol === 'graphql' ? t.variables : t.body),
    h('textarea', { value: written, rows: Math.min(12, written.split('\n').length + 1), spellcheck: 'false', oninput: (event: Event) => {
      edits.body = (event.target as HTMLTextAreaElement).value;
      onEdit();
    } }));

  return h('div', { 'class': 'panel try', 'data-testid': 'docs-try' }, h('h2', null, t.tryIt), params, bodyInput, button, result);
};
