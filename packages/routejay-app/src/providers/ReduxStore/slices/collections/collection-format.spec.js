import reducer, { routejayConfigUpdateEvent, collectionLoadedFromTree } from 'providers/ReduxStore/slices/collections';

const COLLECTION_UID = 'col-1';

const makeState = (format) => ({
  collections: [
    {
      uid: COLLECTION_UID,
      pathname: '/coll',
      format,
      items: [],
      environments: [],
      routejayConfig: format === 'yml' ? { opencollection: '1.0.0', name: 'demo' } : { version: '1', name: 'demo' }
    }
  ]
});

describe('collection format derivation from disk config', () => {
  it('routejayConfigUpdateEvent flips format to yml when opencollection appears', () => {
    const state = reducer(
      makeState('bru'),
      routejayConfigUpdateEvent({ collectionUid: COLLECTION_UID, routejayConfig: { opencollection: '1.0.0', name: 'demo' } })
    );

    expect(state.collections[0].format).toBe('yml');
  });

  it('routejayConfigUpdateEvent drops a stale yml format when the disk config is bru again', () => {
    // migrate-to-yml followed by a git revert: bruno.json is back, format must follow
    const state = reducer(
      makeState('yml'),
      routejayConfigUpdateEvent({ collectionUid: COLLECTION_UID, routejayConfig: { version: '1', name: 'demo' } })
    );

    expect(state.collections[0].format).toBe('bru');
  });

  it('collectionLoadedFromTree derives format from the tree routejayConfig', () => {
    const state = reducer(
      makeState('bru'),
      collectionLoadedFromTree({
        collectionUid: COLLECTION_UID,
        tree: { items: [], routejayConfig: { opencollection: '1.0.0', name: 'demo' } }
      })
    );

    expect(state.collections[0].format).toBe('yml');
  });
});
