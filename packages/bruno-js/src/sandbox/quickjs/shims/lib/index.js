const addAxiosShimToContext = require('./axios');
const addNanoidShimToContext = require('./nanoid');
const addPathShimToContext = require('./path');
const addUuidShimToContext = require('./uuid');
const addJwtShimToContext = require('./jwt');

const addLibraryShimsToContext = async (vm, { beforeSend } = {}) => {
  await addNanoidShimToContext(vm);
  await addAxiosShimToContext(vm, { beforeSend });
  await addUuidShimToContext(vm);
  await addPathShimToContext(vm);
  await addJwtShimToContext(vm);
};

module.exports = addLibraryShimsToContext;
