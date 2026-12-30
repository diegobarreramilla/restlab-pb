const axios = require('axios');
const { cleanJson } = require('../../../../utils');
const { marshallToVm } = require('../../utils');
const { toSafeRequestConfig } = require('../../utils/script-request-config');

const methods = ['get', 'post', 'put', 'patch', 'delete'];

const buildAxiosErrorData = (err) => {
  return {
    message: err.message,
    code: err.code,
    isAxiosError: err.isAxiosError,
    ...(err.response && {
      response: {
        status: err.response.status,
        statusText: err.response.statusText,
        headers: err.response.headers,
        data: err.response.data
      }
    }),
    ...(err.config && {
      config: {
        url: err.config.url,
        method: err.config.method,
        headers: err.config.headers,
        data: err.config.data
      }
    })
  };
};

const methodsWithData = ['post', 'put', 'patch'];

// Where the options are in `axios.post(url, data, options)`, `axios.get(url, options)`, `axios(url, options)` and `axios(options)`.
const configIndex = (args, method) => {
  if (method) return methodsWithData.includes(method) ? 2 : 1;
  return typeof args[0] === 'string' ? 1 : 0;
};

const toSafeArgs = (args, method) => {
  const index = configIndex(args, method);
  return args.map((arg, position) => (position === index ? toSafeRequestConfig(arg) : arg));
};

// The method and address of a call.
const describeCall = (args, method) => {
  const index = configIndex(args, method);
  const config = args[index] || {};
  const url = index === 0 ? config.url : args[0];
  const usesBaseUrl = config.baseURL && (config.allowAbsoluteUrls === false || !/^([a-z][a-z\d+.-]*:)?\/\//i.test(url || ''));
  return { method: method || config.method || 'get', url: usesBaseUrl ? `${config.baseURL}${url || ''}` : url };
};

/** `beforeSend` is asked before each call, as for `bru.sendRequest`; when it rejects, nothing goes out. */
const addAxiosShimToContext = async (vm, { beforeSend } = {}) => {
  const send = async (args, method, call) => {
    const safeArgs = toSafeArgs(args, method);
    await beforeSend?.(describeCall(safeArgs, method));
    return call(safeArgs);
  };

  methods?.forEach((method) => {
    const axiosHandle = vm.newFunction(method, (...args) => {
      const nativeArgs = args.map(vm.dump);
      const promise = vm.newPromise();
      send(nativeArgs, method, (safeArgs) => axios[method](...safeArgs))
        .then((response) => {
          const { status, headers, data } = response || {};
          promise.resolve(marshallToVm(cleanJson({ status, headers, data }), vm));
        })
        .catch((err) => {
          promise.reject(marshallToVm(cleanJson(buildAxiosErrorData(err)), vm));
        });
      promise.settled.then(vm.runtime.executePendingJobs);
      return promise.handle;
    });
    axiosHandle.consume((handle) => vm.setProp(vm.global, `__routejay__axios__${method}`, handle));
  });

  const axiosHandle = vm.newFunction('axios', (...args) => {
    const nativeArgs = args.map(vm.dump);
    const promise = vm.newPromise();
    send(nativeArgs, undefined, (safeArgs) => axios(...safeArgs))
      .then((response) => {
        const { status, headers, data } = response || {};
        promise.resolve(marshallToVm(cleanJson({ status, headers, data }), vm));
      })
      .catch((err) => {
        promise.reject(marshallToVm(cleanJson(buildAxiosErrorData(err)), vm));
      });
    promise.settled.then(vm.runtime.executePendingJobs);
    return promise.handle;
  });
  axiosHandle.consume((handle) => vm.setProp(vm.global, `__routejay__axios`, handle));

  vm.evalCode(
    `
        globalThis.axios = __routejay__axios;
        ${methods
          ?.map((method) => {
            return `globalThis.axios.${method} = __routejay__axios__${method};`;
          })
          ?.join('\n')}
        globalThis.requireObject = {
          ...globalThis.requireObject,
          axios: globalThis.axios,
        }
    `
  );
};

module.exports = addAxiosShimToContext;
