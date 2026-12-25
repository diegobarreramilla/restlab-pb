const { createProductionEnvironmentsStore } = require('../production-environments');

const memoryStore = (data = {}) => ({ get: (key) => data[key], set: (key, value) => (data[key] = value) });
const create = (data) => createProductionEnvironmentsStore({ store: memoryStore(data) });

describe('production environments', () => {
  it('marks and unmarks the environments of a collection, whatever the letter case of its folder', () => {
    const store = create();
    const seen = [];
    store.setOnChange((marks) => seen.push(marks));
    store.setCollectionEnvironment('C:\\Work\\Shop', 'prod', true);
    store.setCollectionEnvironment('c:/work/shop/', 'prod', true);
    expect(store.getMarks()).toEqual({ collections: { 'c:/work/shop': ['prod'] }, globals: [] });
    store.setCollectionEnvironment('C:\\Work\\Shop', 'prod', false);
    expect(store.getMarks().collections).toEqual({});
    expect(seen).toHaveLength(3);
  });

  it('keeps the mark of a renamed environment and drops the one of a deleted environment', () => {
    const store = create({ collections: { '/shop': ['prod'] }, globals: ['a'] });
    store.moveCollectionEnvironment('/shop', 'prod', 'live');
    store.moveGlobalEnvironment('a', 'b');
    expect(store.getMarks()).toEqual({ collections: { '/shop': ['live'] }, globals: ['b'] });
    store.moveCollectionEnvironment('/shop', 'other', 'new');
    store.moveCollectionEnvironment('/shop', 'live', null);
    store.moveGlobalEnvironment('b', null);
    expect(store.getMarks()).toEqual({ collections: {}, globals: [] });
  });

  it('ignores a damaged file', () => {
    expect(create({ collections: { '/a': 'prod', '/b': ['live'] }, globals: 3 }).getMarks()).toEqual({ collections: { '/b': ['live'] }, globals: [] });
  });
});
