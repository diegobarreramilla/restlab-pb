import { describe, it, expect } from '@jest/globals';
import { routejayToOpenCollection } from '../../src/opencollection/routejay-to-opencollection';
import { openCollectionToRoutejay } from '../../src/opencollection/opencollection-to-routejay';

const makeRoutejayCollection = (presets) => ({
  name: 'My API',
  routejayConfig: { name: 'My API', type: 'collection', ignore: [], presets },
  items: [],
  environments: [],
  root: {}
});

describe('presets.defaultEnvironment mapping between routejay and opencollection', () => {
  it('maps routejayConfig.presets.defaultEnvironment to extensions.bruno.presets.defaultEnvironment', () => {
    const oc = routejayToOpenCollection(
      makeRoutejayCollection({ requestType: 'http', requestUrl: 'https://example.com', defaultEnvironment: 'prod' })
    );

    expect(oc.extensions.bruno.presets.defaultEnvironment).toBe('prod');
  });

  it('reads defaultEnvironment back from opencollection into routejayConfig.presets', () => {
    const routejay = openCollectionToRoutejay({
      opencollection: '1.0.0',
      info: { name: 'My API' },
      items: [],
      extensions: { bruno: { presets: { defaultEnvironment: 'staging' } } }
    });

    expect(routejay.routejayConfig.presets.defaultEnvironment).toBe('staging');
  });

  it('round-trips defaultEnvironment through routejay to opencollection and back', () => {
    const oc = routejayToOpenCollection(makeRoutejayCollection({ defaultEnvironment: 'prod' }));
    const back = openCollectionToRoutejay(oc);

    expect(back.routejayConfig.presets.defaultEnvironment).toBe('prod');
  });

  it('does not add a presets block when defaultEnvironment is absent', () => {
    const oc = routejayToOpenCollection(makeRoutejayCollection(undefined));

    expect(oc.extensions?.bruno?.presets).toBeUndefined();
  });
});
