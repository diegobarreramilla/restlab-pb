import { describe, it, expect } from '@jest/globals';
import { routejayToOpenCollection } from '../../src/opencollection/routejay-to-opencollection';
import { openCollectionToRoutejay } from '../../src/opencollection/opencollection-to-routejay';

describe('routejayToOpenCollection (export): scripts.flow', () => {
  it('writes flow: sequential under extensions.bruno.scripts', () => {
    const oc = routejayToOpenCollection({
      name: 'API',
      routejayConfig: { scripts: { flow: 'sequential' } },
      items: []
    });
    expect(oc.extensions?.bruno?.scripts?.flow).toBe('sequential');
  });

  it('writes flow: sandwich under extensions.bruno.scripts', () => {
    const oc = routejayToOpenCollection({
      name: 'API',
      routejayConfig: { scripts: { flow: 'sandwich' } },
      items: []
    });
    expect(oc.extensions?.bruno?.scripts?.flow).toBe('sandwich');
  });

  it('writes nothing when the collection has no flow', () => {
    const oc = routejayToOpenCollection({ name: 'API', routejayConfig: {}, items: [] });
    expect(oc.extensions?.bruno?.scripts).toBeUndefined();
  });

  it('drops an unrecognized flow value', () => {
    const oc = routejayToOpenCollection({
      name: 'API',
      routejayConfig: { scripts: { flow: 'parallel' } },
      items: []
    });
    expect(oc.extensions?.bruno?.scripts).toBeUndefined();
  });
});

describe('openCollectionToRoutejay (import): scripts.flow', () => {
  it('reads flow: sequential from extensions.bruno.scripts', () => {
    const { routejayConfig } = openCollectionToRoutejay({
      opencollection: '1.0.0',
      info: { name: 'API' },
      extensions: { bruno: { scripts: { flow: 'sequential' } } }
    });
    expect(routejayConfig.scripts?.flow).toBe('sequential');
  });

  it('ignores an unrecognized flow value', () => {
    const { routejayConfig } = openCollectionToRoutejay({
      opencollection: '1.0.0',
      info: { name: 'API' },
      extensions: { bruno: { scripts: { flow: 'parallel' } } }
    });
    expect(routejayConfig.scripts).toBeUndefined();
  });
});

describe('scripts.flow: export then import keeps it the same', () => {
  it('preserves flow across a round trip', () => {
    const oc = routejayToOpenCollection({
      name: 'API',
      routejayConfig: { scripts: { flow: 'sequential' } },
      items: []
    });
    const { routejayConfig } = openCollectionToRoutejay(oc);
    expect(routejayConfig.scripts?.flow).toBe('sequential');
  });
});
