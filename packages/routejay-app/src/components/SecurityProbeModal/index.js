import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useDispatch, useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import Modal from 'components/Modal';
import Button from 'ui/Button';
import { callIpc } from 'utils/common/ipc';
import { buildProbeParams, changesData, otherEnvironments, probeVerdict, requestMethod } from 'utils/security-probes';
import { findEnvironmentInCollection } from 'utils/collections';
import { saveSecurityProbeRequest } from 'providers/ReduxStore/slices/collections/actions';
import StyledWrapper from './StyledWrapper';

const errorKey = (code) => `SECURITY_PROBES.ERROR_${String(code || 'unknown').toUpperCase().replace(/-/g, '_')}`;

/**
 * «Test authorization» for one HTTP or GraphQL request (roadmap 16.2): resends it without credentials, or with
 * another environment's credentials and the active environment's ids, and says what the answer means. A
 * finding can be saved as a request with an assertion that fails until the server refuses it.
 */
const SecurityProbeModal = ({ item, collection, onClose }) => {
  const { t, i18n } = useTranslation();
  const dispatch = useDispatch();
  const globalEnvironments = useSelector((state) => state.globalEnvironments);
  const environments = otherEnvironments(collection);
  const activeEnvironment = findEnvironmentInCollection(collection, collection.activeEnvironmentUid);
  const [chosenEnvironmentUid, setOtherEnvironmentUid] = useState('');
  // The choice can disappear while the dialog is open (deleted, or made the active one): then the first left.
  const otherEnvironmentUid = environments.some((environment) => environment.uid === chosenEnvironmentUid) ? chosenEnvironmentUid : environments[0]?.uid || '';
  const [allowDataChange, setAllowDataChange] = useState(false);
  const [running, setRunning] = useState(null);
  const [results, setResults] = useState({});
  // Per mode: 'saving' while the request is written, 'saved' after, so a finding is saved once.
  const [saves, setSaves] = useState({});
  const method = requestMethod(item);
  const needsDataChangeConfirmation = changesData(item);
  const blockedByDataChange = needsDataChangeConfirmation && !allowDataChange;

  const run = async (mode) => {
    setRunning(mode);
    const otherUid = mode === 'other-environment' ? otherEnvironmentUid : undefined;
    try {
      const result = await callIpc('renderer:security-probe:run', buildProbeParams({ item, collection, globalEnvironments, mode, otherEnvironmentUid: otherUid, allowDataChange }));
      setResults((current) => ({ ...current, [mode]: { ...result, otherEnvironmentUid: otherUid } }));
      setSaves((current) => ({ ...current, [mode]: undefined }));
    } catch (error) {
      setResults((current) => ({ ...current, [mode]: { error: 'unknown' } }));
    } finally {
      setRunning(null);
    }
  };

  const declareHost = async (mode, host) => {
    try {
      await callIpc('renderer:security-probe:declare-host', { collectionPath: collection.pathname, host });
      await run(mode);
    } catch (error) {
      toast.error(t('SECURITY_PROBES.ERROR_UNKNOWN'));
    }
  };

  const save = async (mode, result) => {
    setSaves((current) => ({ ...current, [mode]: 'saving' }));
    try {
      await dispatch(saveSecurityProbeRequest({ collectionUid: collection.uid, itemUid: item.uid, mode, otherEnvironmentUid: result.otherEnvironmentUid, credentialNames: result.credentialNames }));
      setSaves((current) => ({ ...current, [mode]: 'saved' }));
      toast.success(t('SECURITY_PROBES.SAVED'));
    } catch (error) {
      setSaves((current) => ({ ...current, [mode]: undefined }));
      toast.error(i18n.exists(errorKey(error.message)) ? t(errorKey(error.message)) : t('SECURITY_PROBES.ERROR_UNKNOWN'));
    }
  };

  const environmentName = (uid) => findEnvironmentInCollection(collection, uid)?.name || '';

  const describe = (mode, result) => {
    const verdict = probeVerdict(result);
    if (verdict === 'error') {
      const values = { host: result.host, message: result.message, names: (result.names || []).join(', '), environment: environmentName(result.otherEnvironmentUid) };
      return t(i18n.exists(errorKey(result.error)) ? errorKey(result.error) : 'SECURITY_PROBES.ERROR_UNKNOWN', values);
    }
    const status = `${result.status}${result.statusText ? ` ${result.statusText}` : ''}`;
    if (verdict === 'finding') {
      const size = t('SECURITY_PROBES.BYTES', { count: result.size });
      return mode === 'no-auth'
        ? t('SECURITY_PROBES.FINDING_NO_AUTH', { status, size })
        : t('SECURITY_PROBES.FINDING_OTHER_ENV', { status, size, environment: environmentName(result.otherEnvironmentUid) });
    }
    return t(verdict === 'refused' ? 'SECURITY_PROBES.REFUSED' : 'SECURITY_PROBES.OTHER', { status });
  };

  const renderResult = (mode) => {
    const result = results[mode];
    if (!result) return null;
    const verdict = probeVerdict(result);
    return (
      <div className="probe-row flex-wrap" role="status">
        <span className="probe-result" data-verdict={verdict} data-testid={`security-probe-result-${mode}`}>{describe(mode, result)}</span>
        {result.error === 'host-not-declared' ? (
          <button type="button" className="probe-link" onClick={() => declareHost(mode, result.host)} data-testid={`security-probe-declare-${mode}`}>
            {t('SECURITY_PROBES.DECLARE_HOST', { host: result.host })}
          </button>
        ) : null}
        {verdict === 'finding' && saves[mode] === 'saved' ? (
          <span className="probe-hint" data-testid={`security-probe-saved-${mode}`}>{t('SECURITY_PROBES.SAVED')}</span>
        ) : null}
        {verdict === 'finding' && saves[mode] !== 'saved' ? (
          <button type="button" className="probe-link" onClick={() => save(mode, result)} disabled={saves[mode] === 'saving'} data-testid={`security-probe-save-${mode}`}>
            {saves[mode] === 'saving' ? t('SECURITY_PROBES.SAVING') : t('SECURITY_PROBES.SAVE')}
          </button>
        ) : null}
      </div>
    );
  };

  const sendButton = (mode, disabled) => (
    <Button type="button" size="sm" color="secondary" variant="outline" onClick={() => run(mode)} disabled={disabled || running !== null} data-testid={`security-probe-send-${mode}`}>
      {running === mode ? t('SECURITY_PROBES.SENDING') : t('SECURITY_PROBES.SEND')}
    </Button>
  );

  return createPortal(
    <Modal size="md" title={t('SECURITY_PROBES.TITLE')} handleCancel={onClose} hideFooter dataTestId="security-probe">
      <StyledWrapper>
        <p className="probe-intro">{t('SECURITY_PROBES.INTRO')}</p>

        {needsDataChangeConfirmation ? (
          <label className="probe-row">
            <input type="checkbox" checked={allowDataChange} onChange={(event) => setAllowDataChange(event.target.checked)} data-testid="security-probe-allow-data-change" />
            <span>{t('SECURITY_PROBES.DATA_CHANGE', { method })}</span>
          </label>
        ) : null}

        <section className="probe">
          <div className="probe-row justify-between">
            <span className="probe-title">{t('SECURITY_PROBES.NO_AUTH_TITLE')}</span>
            {sendButton('no-auth', blockedByDataChange)}
          </div>
          <span className="probe-hint">{t('SECURITY_PROBES.NO_AUTH_HINT')}</span>
          {renderResult('no-auth')}
        </section>

        <section className="probe">
          <div className="probe-row justify-between">
            <span className="probe-title">{t('SECURITY_PROBES.OTHER_ENV_TITLE')}</span>
            {sendButton('other-environment', blockedByDataChange || !activeEnvironment || !otherEnvironmentUid)}
          </div>
          {!activeEnvironment ? (
            <span className="probe-hint">{t('SECURITY_PROBES.NO_ACTIVE_ENV')}</span>
          ) : environments.length === 0 ? (
            <span className="probe-hint">{t('SECURITY_PROBES.OTHER_ENV_NONE')}</span>
          ) : (
            <>
              <span className="probe-hint">{t('SECURITY_PROBES.OTHER_ENV_HINT', { environment: activeEnvironment.name })}</span>
              <label className="probe-row">
                <span>{t('SECURITY_PROBES.ENVIRONMENT')}</span>
                <select className="textbox" value={otherEnvironmentUid} onChange={(event) => setOtherEnvironmentUid(event.target.value)} data-testid="security-probe-environment">
                  {environments.map((environment) => <option key={environment.uid} value={environment.uid}>{environment.name}</option>)}
                </select>
              </label>
            </>
          )}
          {renderResult('other-environment')}
        </section>
      </StyledWrapper>
    </Modal>,
    document.body
  );
};

export default SecurityProbeModal;
