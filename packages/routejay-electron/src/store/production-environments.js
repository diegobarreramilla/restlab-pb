const { default: Store } = require('electron-store');
const { utils: { productionFolderKey } } = require('@routejay/common');

/**
 * The environments the user marked as production. Kept in the app data folder, not in the collection: it says
 * how this user wants to be warned, and opening a collection must not switch the warning off.
 */
const createProductionEnvironmentsStore = ({ store = new Store({ name: 'production-environments', clearInvalidConfig: true }) } = {}) => {
  let onChange = () => {};

  const isTextList = (value) => Array.isArray(value) && value.every((entry) => typeof entry === 'string');

  const getMarks = () => {
    const collections = store.get('collections');
    const globals = store.get('globals');
    const isMap = collections && typeof collections === 'object' && !Array.isArray(collections);
    return {
      collections: isMap ? Object.fromEntries(Object.entries(collections).filter(([, names]) => isTextList(names))) : {},
      globals: isTextList(globals) ? globals : []
    };
  };

  const save = (marks) => {
    store.set('collections', marks.collections);
    store.set('globals', marks.globals);
    onChange(marks);
  };

  const toggled = (list, entry, marked) => {
    const others = list.filter((other) => other !== entry);
    return marked ? [...others, entry] : others;
  };

  const setCollectionEnvironment = (folder, name, marked) => {
    const marks = getMarks();
    const key = productionFolderKey(folder);
    const names = toggled(marks.collections[key] || [], name, marked);
    if (names.length) marks.collections[key] = names;
    else delete marks.collections[key];
    save(marks);
  };

  const setGlobalEnvironment = (uid, marked) => {
    const marks = getMarks();
    marks.globals = toggled(marks.globals, uid, marked);
    save(marks);
  };

  // A mark follows its environment when Routejay renames it, and goes when Routejay deletes it.
  const moveCollectionEnvironment = (folder, name, newName) => {
    if (!getMarks().collections[productionFolderKey(folder)]?.includes(name) || name === newName) return;
    if (newName) setCollectionEnvironment(folder, newName, true);
    setCollectionEnvironment(folder, name, false);
  };

  const moveGlobalEnvironment = (uid, newUid) => {
    if (!getMarks().globals.includes(uid) || uid === newUid) return;
    if (newUid) setGlobalEnvironment(newUid, true);
    setGlobalEnvironment(uid, false);
  };

  return {
    getMarks,
    setCollectionEnvironment,
    setGlobalEnvironment,
    moveCollectionEnvironment,
    moveGlobalEnvironment,
    setOnChange: (listener) => {
      onChange = listener;
    }
  };
};

let shared = null;
const productionEnvironments = () => {
  shared ??= createProductionEnvironmentsStore();
  return shared;
};

module.exports = { createProductionEnvironmentsStore, productionEnvironments };
