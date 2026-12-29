import { describe, it, expect } from '@jest/globals';
import { routejayToOpenCollection } from '../../src/opencollection/routejay-to-opencollection';
import { openCollectionToRoutejay } from '../../src/opencollection/opencollection-to-routejay';

const syncConfig = {
  sourceUrl: 'https://petstore3.swagger.io/api/v3/openapi.json',
  groupBy: 'tags',
  lastSyncDate: '2026-08-13T10:00:00.000Z',
  specHash: 'd41d8cd98f00b204e9800998ecf8427e',
  autoCheck: false,
  autoCheckInterval: 15
};

describe('routejayToOpenCollection (export): openapi sync config', () => {
  it('writes the sync config under extensions.bruno.openapi', () => {
    const oc = routejayToOpenCollection({
      name: 'Petstore',
      routejayConfig: { openapi: [syncConfig] },
      items: []
    });
    expect(oc.extensions?.bruno?.openapi).toEqual([syncConfig]);
  });

  it('writes nothing when the collection has no sync config', () => {
    const withoutKey = routejayToOpenCollection({ name: 'API', routejayConfig: {}, items: [] });
    const withEmptyList = routejayToOpenCollection({ name: 'API', routejayConfig: { openapi: [] }, items: [] });
    expect(withoutKey.extensions?.bruno?.openapi).toBeUndefined();
    expect(withEmptyList.extensions?.bruno?.openapi).toBeUndefined();
  });

  it('skips malformed entries and keeps the usable ones', () => {
    const oc = routejayToOpenCollection({
      name: 'Petstore',
      routejayConfig: { openapi: [null, 'https://example.com/openapi.json', syncConfig] },
      items: []
    });
    expect(oc.extensions.bruno.openapi).toEqual([syncConfig]);
  });

  it('omits sync metadata that is absent and defaults the auto-check fields', () => {
    const oc = routejayToOpenCollection({
      name: 'Petstore',
      routejayConfig: { openapi: [{ sourceUrl: 'https://example.com/openapi.json', groupBy: 'path' }] },
      items: []
    });
    expect(oc.extensions.bruno.openapi).toEqual([
      {
        sourceUrl: 'https://example.com/openapi.json',
        groupBy: 'path',
        autoCheck: true,
        autoCheckInterval: 5
      }
    ]);
  });
});

describe('openCollectionToRoutejay (import): openapi sync config', () => {
  it('reads the sync config back, defaulting the auto-check fields', () => {
    const { routejayConfig } = openCollectionToRoutejay({
      opencollection: '1.0.0',
      info: { name: 'Petstore' },
      extensions: { bruno: { openapi: [{ sourceUrl: 'https://example.com/openapi.json', groupBy: 'tags' }] } }
    });
    expect(routejayConfig.openapi).toEqual([
      {
        sourceUrl: 'https://example.com/openapi.json',
        groupBy: 'tags',
        autoCheck: true,
        autoCheckInterval: 5
      }
    ]);
  });

  it('skips malformed entries and keeps the usable ones', () => {
    const { routejayConfig } = openCollectionToRoutejay({
      opencollection: '1.0.0',
      info: { name: 'Petstore' },
      extensions: { bruno: { openapi: [null, 'https://example.com/openapi.json', syncConfig] } }
    });
    expect(routejayConfig.openapi).toEqual([syncConfig]);
  });

  it('leaves the collection unlinked when the file carries no sync config', () => {
    const { routejayConfig } = openCollectionToRoutejay({
      opencollection: '1.0.0',
      info: { name: 'API' }
    });
    expect(routejayConfig.openapi).toBeUndefined();
  });
});

describe('openapi sync config: export then import keeps it the same', () => {
  it('preserves the sync config across a round trip', () => {
    const oc = routejayToOpenCollection({
      name: 'Petstore',
      routejayConfig: { openapi: [syncConfig] },
      items: []
    });
    const { routejayConfig } = openCollectionToRoutejay(oc);
    expect(routejayConfig.openapi).toEqual([syncConfig]);
  });
});

describe('openapi sync config settings', () => {
  it('carries authPlacement and requestNameSource through export and import', () => {
    const configWithSettings = { ...syncConfig, authPlacement: 'collection', requestNameSource: 'operationId' };
    const oc = routejayToOpenCollection({ name: 'Petstore', routejayConfig: { openapi: [configWithSettings] }, items: [] });

    expect(oc.extensions.bruno.openapi).toEqual([configWithSettings]);
    expect(openCollectionToRoutejay(oc).routejayConfig.openapi).toEqual([configWithSettings]);
  });

  it('drops unsupported authPlacement and requestNameSource values on import', () => {
    const { routejayConfig } = openCollectionToRoutejay({
      opencollection: '1.0.0',
      info: { name: 'Petstore' },
      extensions: { bruno: { openapi: [{ ...syncConfig, authPlacement: 'folder', requestNameSource: 'title' }] } }
    });

    expect(routejayConfig.openapi).toEqual([syncConfig]);
  });
});
