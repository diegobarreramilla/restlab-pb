import { beforeEach, describe, it, expect, jest } from '@jest/globals';
import {
  filterRequestItemsByTags,
  selectEnvironmentsByName,
  buildApiDocsHtml,
  generateApiDocs,
  getApiDocsFileName,
  selectDocsItems,
  stripGitCredentials
} from './index';

const req = (name: string, tags?: string[]) => ({ name, type: 'http-request', tags });
const folder = (name: string, items: any[], tags?: string[]) => ({
  name,
  type: 'folder',
  items,
  root: { meta: { tags } }
});

describe('filterRequestItemsByTags', () => {
  it('returns the items unchanged when no tags are given', () => {
    const items = [req('a', ['x']), folder('empty', [])];
    expect(filterRequestItemsByTags(items, [], [])).toBe(items);
  });

  it('keeps only requests carrying an included tag', () => {
    const result = filterRequestItemsByTags([req('a', ['prod']), req('b', ['wip'])], ['prod'], []);
    expect(result.map((i) => i.name)).toEqual(['a']);
  });

  it('drops requests carrying an excluded tag (exclude wins over include)', () => {
    const result = filterRequestItemsByTags([req('a', ['prod']), req('b', ['prod', 'wip'])], ['prod'], ['wip']);
    expect(result.map((i) => i.name)).toEqual(['a']);
  });

  it('prunes folders left empty by filtering and recurses into surviving ones', () => {
    const items = [folder('gone', [req('a', ['wip'])]), folder('kept', [req('b', ['prod']), req('c', ['wip'])])];
    const result = filterRequestItemsByTags(items, ['prod'], []);
    expect(result.map((i) => i.name)).toEqual(['kept']);
    expect((result[0].items as any[]).map((i) => i.name)).toEqual(['b']);
  });

  it('never drops non-request leaves (scripts) by tag rules', () => {
    const result = filterRequestItemsByTags([{ name: 's', type: 'js' }, req('a', ['wip'])], ['prod'], []);
    expect(result.map((i) => i.name)).toEqual(['s']);
  });

  it('prunes a pre-existing empty folder (no items array) when filtering', () => {
    const result = filterRequestItemsByTags([{ name: 'Archive', type: 'folder' }, req('a', ['prod'])], ['prod'], []);
    expect(result.map((i) => i.name)).toEqual(['a']);
  });

  it('cascades a folder tag onto its untagged requests', () => {
    const items = [folder('tagged', [req('a')], ['prod']), folder('untagged', [req('b')])];
    const result = filterRequestItemsByTags(items, ['prod'], []);
    expect(result.map((i) => i.name)).toEqual(['tagged']);
    expect((result[0].items as any[]).map((i) => i.name)).toEqual(['a']);
  });

  it('accumulates tags down nested folders so a deep request inherits every ancestor tag', () => {
    const items = [folder('outer', [folder('inner', [req('a')], ['v2'])], ['prod'])];
    expect(filterRequestItemsByTags(items, ['prod'], [])).toHaveLength(1);
    expect(filterRequestItemsByTags(items, ['v2'], [])).toHaveLength(1);
    expect(filterRequestItemsByTags(items, ['other'], [])).toHaveLength(0);
  });

  it('drops a request whose inherited folder tag is excluded, even when its own tag is included', () => {
    const items = [folder('wip', [req('a', ['prod'])], ['wip']), req('b', ['prod'])];
    const result = filterRequestItemsByTags(items, ['prod'], ['wip']);
    expect(result.map((i) => i.name)).toEqual(['b']);
  });

  it('keeps a request whose own tag is included even when its folder carries a different tag', () => {
    const items = [folder('f', [req('a', ['prod']), req('b')], ['smoke'])];
    const result = filterRequestItemsByTags(items, ['prod'], []);
    expect((result[0].items as any[]).map((i) => i.name)).toEqual(['a']);
  });

  it('prunes a tagged folder whose requests are all excluded by their own tags', () => {
    const items = [folder('f', [req('a', ['wip'])], ['prod'])];
    expect(filterRequestItemsByTags(items, ['prod'], ['wip'])).toEqual([]);
  });

  it('applies tags inherited from above the given items, for a run scoped to a subfolder', () => {
    const items = [req('a'), req('b', ['wip']), req('c', ['smoke'])];
    const result = filterRequestItemsByTags(items, ['prod'], ['wip'], ['prod']);
    expect(result.map((i) => i.name)).toEqual(['a', 'c']);
  });

  it('carries inherited tags through a folder that carries none of its own', () => {
    const items = [folder('plain', [req('a')])];
    const result = filterRequestItemsByTags(items, ['prod'], [], ['prod']);
    expect((result[0].items as any[]).map((i) => i.name)).toEqual(['a']);
  });

  it('ignores unsaved folder tags - docs describe the collection on disk', () => {
    const withDraft = { ...folder('f', [req('a')], ['wip']), draft: { meta: { tags: ['prod'] } } };
    expect(filterRequestItemsByTags([withDraft], ['prod'], [])).toEqual([]);
    expect(filterRequestItemsByTags([withDraft], ['wip'], [])).toHaveLength(1);
  });

  it('ignores unsaved request tags', () => {
    const withDraft = { ...req('a', ['wip']), draft: { tags: ['prod'] } };
    expect(filterRequestItemsByTags([withDraft], ['prod'], [])).toEqual([]);
    expect(filterRequestItemsByTags([withDraft], ['wip'], [])).toHaveLength(1);
  });
});

describe('selectEnvironmentsByName', () => {
  const envs = [{ name: 'Prod' }, { name: 'Dev' }, { name: 'QA' }];

  it('keeps only the included environments', () => {
    expect(selectEnvironmentsByName(envs, ['Prod', 'QA'], []).map((e) => e.name)).toEqual(['Prod', 'QA']);
  });

  it('removes excluded environments', () => {
    expect(selectEnvironmentsByName(envs, ['Prod', 'Dev'], ['Dev']).map((e) => e.name)).toEqual(['Prod']);
  });

  it('selects none when the include list is empty', () => {
    expect(selectEnvironmentsByName(envs, [], [])).toEqual([]);
  });
});

const VIEWER = { js: 'start()', css: 'body{}' };

const dataOf = (html: string, id = 'collection-data') => JSON.parse(html.split(`id="${id}">`)[1].split('</script>')[0]);

describe('selectDocsItems', () => {
  it('leaves out whatever is tagged no-docs, and keeps a folder that was already empty', () => {
    const items: any[] = [folder('internal', [req('a')], ['no-docs']), folder('empty', []), folder('users', [req('b', ['no-docs']), req('c')])];
    const result = selectDocsItems(items, {});
    expect(result.map((item) => item.name)).toEqual(['empty', 'users']);
    expect((result[1].items as any[]).map((item) => item.name)).toEqual(['c']);
  });

  it('keeps one folder, inside the ones it inherits from', () => {
    const items: any[] = [folder('users', [folder('admin', [req('a')]), req('b')]), req('c')];
    const result = selectDocsItems(items, { folderPath: ['users', 'admin'] });
    expect(result.map((item) => item.name)).toEqual(['users']);
    expect((result[0].items as any[]).map((item) => item.name)).toEqual(['admin']);
  });

  it('says which folder does not exist', () => {
    expect(() => selectDocsItems([folder('users', [])], { folderPath: ['users', 'admin'] })).toThrow('Folder not found: admin');
  });
});

describe('buildApiDocsHtml', () => {
  const build = (name: string, options = {}) => buildApiDocsHtml({ info: { name } }, { viewer: VIEWER, ...options });

  it('carries its viewer and data, and names no other server', () => {
    const html = build('My API');
    expect(html).toContain('<script>start()</script>');
    expect(dataOf(html)).toEqual({ info: { name: 'My API' } });
    expect(html).not.toMatch(/https?:\/\/\w/);
  });

  it('forbids every connection unless readers may send requests', () => {
    expect(build('X')).toContain('connect-src \'none\'');
    expect(build('X', { tryIt: true })).toContain('connect-src http: https:');
  });

  it('does not let a name or a text of the collection end the data or the page', () => {
    const name = '</script><script>alert(1)</script><!--';
    const html = build(name);
    expect(html).not.toContain('<script>alert(1)');
    expect(html).not.toContain('<!--');
    expect(dataOf(html).info.name).toBe(name);
  });

  it('keeps a closing tag inside the viewer from ending the page early', () => {
    const html = buildApiDocsHtml({}, { viewer: { js: 'a="</script><b>"', css: 'x:after{content:"</style>"}' } });
    expect(html).toContain('a="<\\/script><b>"');
    expect(html).toContain('content:"<\\/style>"');
  });

  it('adds the repository without the credentials of its address', () => {
    const html = build('X', { gitCollectionUrl: 'https://ghp_0123456789abcdefghijklmnopqrstuvwxyz@github.com/org/repo.git' });
    expect(html).not.toContain('ghp_');
    expect(dataOf(html, 'docs-options').repositoryUrl).toBe('https://github.com/org/repo.git');
  });
});

describe('stripGitCredentials', () => {
  it('removes a token from an https url', () => {
    expect(stripGitCredentials('https://ghp_xxx@github.com/org/repo.git')).toBe('https://github.com/org/repo.git');
  });

  it('removes a user:password pair from an https url', () => {
    expect(stripGitCredentials('https://user:pass@github.com/org/repo.git')).toBe('https://github.com/org/repo.git');
    expect(stripGitCredentials('https://ghp_x:x-oauth-basic@github.com/org/repo.git')).toBe('https://github.com/org/repo.git');
  });

  it('leaves a credential-free https url unchanged', () => {
    expect(stripGitCredentials('https://github.com/org/repo.git')).toBe('https://github.com/org/repo.git');
  });

  it('preserves the port and path while stripping credentials', () => {
    expect(stripGitCredentials('http://token@host:8443/org/repo.git')).toBe('http://host:8443/org/repo.git');
  });

  it('leaves ssh remotes untouched (git@ is the ssh user, not a secret)', () => {
    expect(stripGitCredentials('git@github.com:org/repo.git')).toBe('git@github.com:org/repo.git');
    expect(stripGitCredentials('ssh://git@github.com/org/repo.git')).toBe('ssh://git@github.com/org/repo.git');
  });
});

describe('generateApiDocs', () => {
  const deps = { routejayToOpenCollection: jest.fn((c: any) => ({ info: { name: c.name, version: '1' }, items: [], config: { environments: c.environments } })) };

  beforeEach(() => {
    deps.routejayToOpenCollection.mockClear();
  });

  it('filters requests by tag and environments by name before converting', () => {
    const collection = { name: 'C', items: [req('a', ['prod']), req('b', ['wip'])], environments: [{ name: 'Prod' }, { name: 'Dev' }] };
    generateApiDocs(collection, { tags: { include: ['prod'] }, environments: { include: ['Prod'] }, viewer: VIEWER }, deps);
    const [converted] = deps.routejayToOpenCollection.mock.calls[0];
    expect(converted.items.map((item: any) => item.name)).toEqual(['a']);
    expect(converted.environments).toEqual([{ name: 'Prod' }]);
  });

  it('shows the version of the collection, never the one of the file format', () => {
    const versionOf = (collectionVersion?: string) =>
      dataOf(generateApiDocs({ name: 'C' }, { collectionVersion, viewer: VIEWER }, deps).content).info.version;
    expect(versionOf('3.1')).toBe('3.1');
    expect(versionOf('')).toBeUndefined();
  });

  it('adds the global variables without the value of the secret ones', () => {
    const { content } = generateApiDocs({ name: 'C' }, {
      viewer: VIEWER,
      globalVariables: [{ name: 'host', value: 'https://x.test' }, { name: 'key', value: 'do-not-show', secret: true }]
    }, deps);
    expect(dataOf(content).extensions.routejay.globalVariables).toEqual([{ name: 'host', value: 'https://x.test' }, { name: 'key', secret: true }]);
  });

  it('writes Markdown without a viewer, and asks for one to write a page', () => {
    expect(generateApiDocs({ name: 'C' }, { format: 'markdown' }, deps).content).toBe('# C\n');
    expect(() => generateApiDocs({ name: 'C' }, {}, deps)).toThrow(/viewer/);
  });
});

describe('getApiDocsFileName', () => {
  it('uses the extension of the format', () => {
    expect(getApiDocsFileName('My API', 'markdown')).toBe('My API-documentation.md');
  });

  it('appends the documentation suffix and keeps inner spaces', () => {
    expect(getApiDocsFileName('My API')).toBe('My API-documentation.html');
  });

  it('strips a leading dot so the output is not a hidden file', () => {
    expect(getApiDocsFileName('.internal-api')).toBe('internal-api-documentation.html');
  });

  it('replaces filesystem-unsafe characters with hyphens', () => {
    expect(getApiDocsFileName('a/b:c')).toBe('a-b-c-documentation.html');
  });

  it('falls back to "collection" when the name sanitizes away', () => {
    expect(getApiDocsFileName('')).toBe('collection-documentation.html');
    expect(getApiDocsFileName('   ')).toBe('collection-documentation.html');
    expect(getApiDocsFileName(null)).toBe('collection-documentation.html');
  });
});
