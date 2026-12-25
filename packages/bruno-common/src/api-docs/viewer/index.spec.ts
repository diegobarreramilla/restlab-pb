/**
 * @jest-environment jsdom
 */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { start } from './index';

const collection = {
  info: { name: 'Shop' },
  docs: '# Hi\n\n<img src="x" onerror="window.pwned=1"><script>window.pwned=1</script>\n\n[site](https://x.test)',
  config: { environments: [{ name: 'Local', variables: [{ name: 'host', value: 'http://local.test' }] }, { name: 'Prod', variables: [{ name: 'host', value: 'https://prod.test' }] }] },
  items: [
    { info: { name: 'Orders' }, items: [{ info: { name: '<b>Create</b>' }, http: { method: 'POST', url: '{{host}}/orders', auth: { type: 'bearer', token: '{{token}}' }, body: { type: 'json', data: '{"n": 1}' } } }] },
    { info: { name: 'Health' }, http: { method: 'GET', url: '{{host}}/health' }, examples: [{ name: 'Down', response: { status: 503, statusText: 'Unavailable', body: { type: 'json', data: '{"up": false}' } } }] }
  ]
};

const open = (options: object = {}) => {
  document.body.innerHTML = '<div id="docs"></div><script type="application/json" id="collection-data"></script><script type="application/json" id="docs-options"></script>';
  document.getElementById('collection-data')!.textContent = JSON.stringify(collection);
  document.getElementById('docs-options')!.textContent = JSON.stringify(options);
  start(document.getElementById('docs')!);
};
const go = (hash: string) => {
  location.hash = hash;
  window.dispatchEvent(new Event('hashchange'));
};
const main = () => document.querySelector('main')!;
const byTestId = (id: string) => document.querySelector(`[data-testid="${id}"]`)!;

beforeEach(() => {
  localStorage.clear();
  location.hash = '';
  window.scrollTo = jest.fn() as any;
});

describe('documentation page', () => {
  it('shows the author\'s text and none of its scripts', () => {
    open();
    expect(main().textContent).toContain('Hi');
    expect(main().querySelector('script, [onerror]')).toBeNull();
    expect(main().querySelector('a[href="https://x.test"]')?.getAttribute('rel')).toContain('noopener');
  });

  it('draws the content of a folder only when it is opened', () => {
    open();
    const sidebar = document.querySelector('.sidebar')!;
    expect(sidebar.textContent).not.toContain('Create');
    (sidebar.querySelector('.tree-toggle') as HTMLElement).click();
    expect(sidebar.textContent).toContain('<b>Create</b>');
    expect(sidebar.querySelector('b')).toBeNull();
  });

  it('follows the environment and what the reader types, in the address and the code', () => {
    open();
    go('#/orders/b-create-b');
    expect(byTestId('docs-address').textContent).toBe('http://local.test/orders');
    const select = byTestId('docs-environment') as HTMLSelectElement;
    select.value = 'Prod';
    select.dispatchEvent(new Event('change'));
    expect(byTestId('docs-address').textContent).toBe('https://prod.test/orders');
    const token = [...byTestId('docs-variables').querySelectorAll('label')].find((label) => label.textContent === 'token')!.querySelector('input')!;
    token.value = 'mine';
    token.dispatchEvent(new Event('input'));
    expect(byTestId('docs-code').textContent).toContain('Authorization: Bearer mine');
    expect(JSON.stringify(localStorage)).not.toContain('mine');
  });

  it('offers to send only when the author allowed it, and asks for what is missing first', () => {
    open();
    go('#/orders/b-create-b');
    expect(byTestId('docs-send')).toBeNull();
    open({ tryIt: true });
    (byTestId('docs-send') as HTMLElement).click();
    expect(byTestId('docs-answer').textContent).toBe('Fill in token before sending.');
  });

  it('gathers the answers of the examples and speaks Spanish on request', () => {
    open();
    expect(main().textContent).toContain('503');
    (byTestId('docs-language') as HTMLElement).click();
    expect(document.documentElement.lang).toBe('es');
    expect(main().textContent).toContain('2 peticiones');
  });

  it('says what each download is, in the bar and in the overview', () => {
    open();
    for (const place of ['header', 'main']) {
      const offered = [...document.querySelectorAll(`${place} .downloads button`)].map((button) => [button.querySelector('strong')?.textContent, button.querySelector('.extension')?.textContent]);
      expect(offered).toEqual([['PDF', '.pdf'], ['Markdown', '.md'], ['Collection', '.yml']]);
    }
    go('#/health');
    expect(main().querySelector('.downloads')).toBeNull();
    expect(document.querySelectorAll('header .downloads button')).toHaveLength(3);
  });

  it('goes to the overview when the address names no page', () => {
    open();
    go('#/%E0%A4%A');
    expect(main().querySelector('h1')?.textContent).toBe('Shop');
  });
});
