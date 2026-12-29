/**
 * This modules stores the configs loaded from bruno.json
 */

const config = {};

// collectionUid is a hash based on the collection path
const getRoutejayConfig = (collectionUid, collection) => {
  if (collection?.draft?.routejayConfig) {
    return collection.draft.routejayConfig;
  }
  return config[collectionUid] || {};
};

const setRoutejayConfig = (collectionUid, routejayConfig) => {
  config[collectionUid] = routejayConfig;
};

const clearRoutejayConfig = (collectionUid) => {
  delete config[collectionUid];
};

module.exports = {
  getRoutejayConfig,
  setRoutejayConfig,
  clearRoutejayConfig
};
