import { collectUnsavedDrafts, planDraftRestore, planTransientRestore } from './index';

const request = (url, uid = 'h1') => ({ method: 'GET', url, headers: [{ uid, name: 'Accept', value: '*/*', enabled: true }] });

const item = (name, overrides = {}) => ({
  uid: `uid-${name}`,
  name,
  type: 'http-request',
  pathname: `/work/api/${name}.yml`,
  request: request('https://a.test'),
  ...overrides
});

const collectionOf = (...items) => [{ uid: 'col-1', items }];

describe('collectUnsavedDrafts', () => {
  it('keeps the saved and the edited version of each request with unsaved changes', () => {
    const edited = item('edited', { draft: { request: request('https://a.test/new'), settings: { timeout: 5 } } });
    const drafts = collectUnsavedDrafts(collectionOf(edited, item('untouched')));

    expect(Object.keys(drafts)).toEqual(['/work/api/edited.yml']);
    expect(drafts['/work/api/edited.yml'].draft).toEqual({ request: request('https://a.test/new'), settings: { timeout: 5 } });
    expect(drafts['/work/api/edited.yml'].base.headers[0]).toEqual({ name: 'Accept', value: '*/*', enabled: true });
  });

  it('finds requests inside folders', () => {
    const inner = item('inner', { draft: { request: request('x') } });
    const folder = { uid: 'f', type: 'folder', name: 'f', pathname: '/work/api/f', items: [inner] };

    expect(Object.keys(collectUnsavedDrafts(collectionOf(folder)))).toEqual(['/work/api/inner.yml']);
  });

  it('leaves out requests that were never saved to the collection or are not loaded', () => {
    const drafts = collectUnsavedDrafts(collectionOf(
      item('transient', { isTransient: true, draft: { request: request('x') } }),
      item('partial', { partial: true, draft: { request: request('x') } }),
      { uid: 'folder', type: 'folder', name: 'f', pathname: '/work/api/f', items: [], draft: {} }
    ));

    expect(drafts).toEqual({});
  });
});

describe('planDraftRestore', () => {
  const kept = (base, url) => ({ base, draft: { request: request(url) } });
  const baseOf = (url) => collectUnsavedDrafts(collectionOf(item('x', { request: request(url), draft: { request: request('y') } })))['/work/api/x.yml'].base;

  it('puts a draft back on its request when the file is as the draft left it, whatever the new uids', () => {
    const pending = { '/work/api/users.yml': kept(baseOf('https://a.test'), 'https://a.test/edited') };
    const loaded = item('users', { request: request('https://a.test', 'another-uid') });

    expect(planDraftRestore(pending, collectionOf(loaded))).toEqual({
      restores: [{ collectionUid: 'col-1', itemUid: 'uid-users', draft: { request: request('https://a.test/edited') } }],
      settled: ['/work/api/users.yml']
    });
  });

  it('drops a draft whose file changed in the meantime', () => {
    const pending = { '/work/api/users.yml': kept(baseOf('https://a.test'), 'https://a.test/edited') };
    const loaded = item('users', { request: request('https://changed.test') });

    expect(planDraftRestore(pending, collectionOf(loaded))).toEqual({ restores: [], settled: ['/work/api/users.yml'] });
  });

  it('does not replace changes already being made', () => {
    const pending = { '/work/api/users.yml': kept(baseOf('https://a.test'), 'https://a.test/edited') };
    const loaded = item('users', { draft: { request: request('https://a.test/now') } });

    expect(planDraftRestore(pending, collectionOf(loaded)).restores).toEqual([]);
  });

  it('keeps waiting for a request that is not loaded yet', () => {
    const pending = { '/work/api/users.yml': kept(baseOf('https://a.test'), 'x'), '/work/api/later.yml': kept(baseOf('https://a.test'), 'x') };
    const plan = planDraftRestore(pending, collectionOf(item('users', { partial: true })));

    expect(plan).toEqual({ restores: [], settled: [] });
  });

  it('does nothing without kept drafts', () => {
    expect(planDraftRestore({}, collectionOf(item('users')))).toEqual({ restores: [], settled: [] });
  });
});

describe('requests that were never saved', () => {
  const TEMP = '/data/tmp/transient/1/routejay-abc';
  const transient = (overrides = {}) =>
    item('Untitled 1', { pathname: `${TEMP}/Untitled 1.yml`, filename: 'Untitled 1.yml', isTransient: true, ...overrides });
  const home = (items) => [{ uid: 'col-1', pathname: '/work/api', mountStatus: 'mounted', items }];

  it('keeps the whole request with the collection it belongs to', () => {
    const drafts = collectUnsavedDrafts(home([transient({ draft: { request: request('https://a.test/typed') } })]));

    expect(drafts[`${TEMP}/Untitled 1.yml`]).toEqual({
      transient: {
        collectionPathname: '/work/api',
        item: { type: 'http-request', name: 'Untitled 1', filename: 'Untitled 1.yml', request: { method: 'GET', url: 'https://a.test/typed', headers: [{ name: 'Accept', value: '*/*', enabled: true }] } }
      }
    });
  });

  it('skips a blank request nobody typed in', () => {
    expect(collectUnsavedDrafts(home([transient({ request: request('') })]))).toEqual({});
  });

  it('files a scratch request under its workspace, since the scratch folder changes on every start', () => {
    const collections = [{ uid: 'scratch-1', pathname: TEMP, items: [transient()] }];
    const workspaces = [{ pathname: '/work/space', scratchCollectionUid: 'scratch-1' }];

    const [entry] = Object.values(collectUnsavedDrafts(collections, { workspaces }));

    expect(entry.transient.scratchOf).toBe('/work/space');
    expect(entry.transient.collectionPathname).toBeUndefined();
  });

  it('is created again only once its collection is mounted and has a temporary folder', () => {
    const pending = collectUnsavedDrafts(home([transient()]));
    const collections = home([]);
    const next = '/data/tmp/transient/2/routejay-xyz';

    expect(planTransientRestore(pending, { collections, tempDirectories: {} })).toEqual([]);
    expect(planTransientRestore(pending, { collections: [{ ...collections[0], mountStatus: 'mounting' }], tempDirectories: { 'col-1': next } })).toEqual([]);

    const [plan] = planTransientRestore(pending, { collections, tempDirectories: { 'col-1': next } });
    expect(plan).toMatchObject({ key: `${TEMP}/Untitled 1.yml`, collectionUid: 'col-1', directory: next });
    expect(plan.item.filename).toBe('Untitled 1.yml');
  });

  it('is never put back as a draft of some other request', () => {
    const pending = collectUnsavedDrafts(home([transient()]));
    expect(planDraftRestore(pending, home([transient()]))).toEqual({ restores: [], settled: [] });
  });
});
