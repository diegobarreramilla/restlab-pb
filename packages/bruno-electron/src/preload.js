const { ipcRenderer, contextBridge, webUtils, shell } = require('electron');
const { isBenchmarkEnabled } = require('./utils/benchmark');
const { hiddenBetaFeatures } = require('./store/hidden-features');
const { isRendererChannel } = require('./utils/ipc-channel-allowlist');
const {
  recordIpcInvokeStart,
  recordIpcInvokeEnd,
  drainIpcEvents
} = require('./benchmark/preload');

const benchmarkEnabled = isBenchmarkEnabled();

contextBridge.exposeInMainWorld('isPlaywright', process.env.PLAYWRIGHT === 'true');
contextBridge.exposeInMainWorld('isBenchmarkBuild', benchmarkEnabled);
contextBridge.exposeInMainWorld('hiddenBetaFeatures', hiddenBetaFeatures());

if (benchmarkEnabled) {
  contextBridge.exposeInMainWorld('benchmarkDrainIpcEvents', drainIpcEvents);
}

const invokeWithBenchmark = async (channel, ...args) => {
  if (!benchmarkEnabled || (typeof channel === 'string' && channel.startsWith('benchmark:'))) {
    return ipcRenderer.invoke(channel, ...args);
  }

  const context = recordIpcInvokeStart(channel, ...args);

  try {
    return await ipcRenderer.invoke(channel, ...args);
  } finally {
    recordIpcInvokeEnd(channel, context);
  }
};

const refuseChannel = (channel) => new Error(`IPC channel not available to the renderer: ${String(channel)}`);

contextBridge.exposeInMainWorld('ipcRenderer', {
  invoke: (channel, ...args) => (isRendererChannel(channel, { benchmarkEnabled })
    ? invokeWithBenchmark(channel, ...args)
    : Promise.reject(refuseChannel(channel))),
  send: (channel, ...args) => {
    if (!isRendererChannel(channel, { benchmarkEnabled })) throw refuseChannel(channel);
    ipcRenderer.send(channel, ...args);
  },
  on: (channel, handler) => {
    // Deliberately strip event as it includes `sender`
    const subscription = (event, ...args) => {
      // Ensure args is always an array to prevent undefined errors
      const safeArgs = args && args.length ? args : [];
      handler(...safeArgs);
    };
    ipcRenderer.on(channel, subscription);

    return () => {
      ipcRenderer.removeListener(channel, subscription);
    };
  },
  getFilePath(file) {
    const path = webUtils.getPathForFile(file);
    return path;
  },
  openExternal: (url) => /^(https?|mailto):/i.test(url)
    ? shell.openExternal(url)
    : Promise.reject(new Error('Blocked URL scheme'))
});
