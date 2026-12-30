import { describe, it, expect } from '@jest/globals';
import { routejayToOpenCollection } from '../../src/opencollection/routejay-to-opencollection';
import { openCollectionToRoutejay } from '../../src/opencollection/opencollection-to-routejay';

describe('openCollectionToRoutejay (import): keeps the collection version', () => {
  it('keeps the version as-is when importing', () => {
    const { routejayConfig } = openCollectionToRoutejay({ opencollection: '1.0.0', info: { name: 'API', version: 'v2.3.4' } });
    expect(routejayConfig.version).toBe('v2.3.4');
  });

  it('turns a number version into text (2 becomes "2")', () => {
    const { routejayConfig } = openCollectionToRoutejay({ opencollection: '1.0.0', info: { name: 'API', version: 2 } });
    expect(routejayConfig.version).toBe('2');
  });

  it('has no version when the imported file has none', () => {
    const { routejayConfig } = openCollectionToRoutejay({ opencollection: '1.0.0', info: { name: 'API' } });
    expect(routejayConfig.version).toBeUndefined();
  });
});

describe('routejayToOpenCollection (export): writes the collection version', () => {
  it('uses the agnostic version for a bru collection', () => {
    const oc = routejayToOpenCollection({ name: 'API', routejayConfig: { version: 'v2.3.4' }, items: [] });
    expect(oc.info.version).toBe('v2.3.4');
  });

  it('uses the agnostic version for a yml collection', () => {
    const oc = routejayToOpenCollection({ name: 'API', routejayConfig: { opencollection: '1.0.0', version: 'v9.9' }, items: [] });
    expect(oc.info.version).toBe('v9.9');
  });

  it('writes no version when the collection has none', () => {
    const oc = routejayToOpenCollection({ name: 'API', routejayConfig: {}, items: [] });
    expect(oc.info.version).toBeUndefined();
  });
});

describe('collection version: export then import keeps it the same', () => {
  it('keeps the same version after exporting and importing again', () => {
    const oc = routejayToOpenCollection({ name: 'API', routejayConfig: { version: '1.2.3-beta' }, items: [] });
    const { routejayConfig } = openCollectionToRoutejay(oc);
    expect(routejayConfig.version).toBe('1.2.3-beta');
  });
});
