const { dialog } = require('electron');
const { utils: { hasProductionGlobal, isProductionEnvironment, mayChangeData } } = require('@routejay/common');
const { productionEnvironments } = require('../../store/production-environments');
const { t } = require('../../i18n');
const { oneLine } = require('../../utils/one-line');

// Sends of scripts the user said not to be asked about again, until Routejay closes. A script that logs in
// before every request would ask every time.
const rememberedScriptSends = new Set();

// The query and the credentials of an address can hold secrets, and the question does not need them.
const shownUrl = (url) => {
  try {
    const { protocol, host, pathname } = new URL(url);
    return `${protocol}//${host}${pathname}`;
  } catch (error) {
    return String(url || '').split(/[?#]/)[0];
  }
};

/**
 * What one send of the user (or one run of a folder) may do. With an environment marked as production, the
 * first call that can change data asks the user, and the answer holds for the rest of that send: its scripts
 * and the requests they run too. The agent is never asked for: it may not write in production.
 *
 * `allow` resolves when the call may go out and rejects when it may not.
 */
const createSendPermit = ({ mainWindow, collection, environment, byAgent = false, isRun = false, getMarks = () => productionEnvironments().getMarks() }) => {
  let decision = null;

  const isProduction = () => {
    const marks = getMarks();
    return isProductionEnvironment({ marks, folder: collection?.pathname, environments: collection?.environments, environment })
      || hasProductionGlobal(marks, collection?.globalEnvironmentUids);
  };

  const ask = async ({ message, url, rememberKey }) => {
    const { response, checkboxChecked } = await dialog.showMessageBox(mainWindow, {
      type: 'warning',
      buttons: [t('PRODUCTION_GUARD.SEND'), t('PRODUCTION_GUARD.CANCEL')],
      defaultId: 1,
      cancelId: 1,
      message,
      detail: `${oneLine(shownUrl(url))}\n\n${t(isRun ? 'PRODUCTION_GUARD.DETAIL_RUN' : 'PRODUCTION_GUARD.DETAIL')}`,
      ...(rememberKey && { checkboxLabel: t('PRODUCTION_GUARD.REMEMBER_SCRIPT') })
    });
    if (response === 0 && checkboxChecked && rememberKey) rememberedScriptSends.add(rememberKey);
    return response === 0;
  };

  const confirm = async ({ message, url, rememberKey }) => {
    if (!isProduction()) return;
    if (byAgent) throw new Error(t('PRODUCTION_GUARD.AGENT_BLOCKED'));
    if (rememberKey && rememberedScriptSends.has(rememberKey)) return;
    // Two calls at once share one question.
    decision ??= ask({ message, url, rememberKey });
    if (!(await decision)) throw new Error(t('PRODUCTION_GUARD.NOT_SENT'));
  };

  const environmentName = () => oneLine(environment?.name) || t('PRODUCTION_GUARD.GLOBAL_ENVIRONMENT');

  return {
    allowRequest: async ({ method, url, data, isGraphql }) => {
      if (!mayChangeData({ method, isGraphql, data })) return;
      await confirm({ url, message: t('PRODUCTION_GUARD.MESSAGE_REQUEST', { method: String(method).toUpperCase(), environment: environmentName() }) });
    },
    // `bru.sendRequest`, given the options of the call.
    allowScriptSend: async ({ method, url }) => {
      if (!mayChangeData({ method })) return;
      const verb = String(method).toUpperCase();
      await confirm({
        url,
        message: t('PRODUCTION_GUARD.MESSAGE_SCRIPT', { method: verb, environment: environmentName() }),
        rememberKey: `${collection?.pathname} ${environmentName()} ${verb} ${shownUrl(url)}`
      });
    },
    // Nothing in a gRPC method or a WebSocket says whether it writes.
    allowGrpc: ({ url, method }) => confirm({ url: `${url}${method || ''}`, message: t('PRODUCTION_GUARD.MESSAGE_GRPC', { environment: environmentName() }) }),
    allowWebSocket: ({ url }) => confirm({ url, message: t('PRODUCTION_GUARD.MESSAGE_WS', { environment: environmentName() }) })
  };
};

module.exports = { createSendPermit };
