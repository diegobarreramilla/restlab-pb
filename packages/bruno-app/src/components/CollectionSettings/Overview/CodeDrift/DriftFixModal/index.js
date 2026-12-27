import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import Modal from 'components/Modal';
import Button from 'ui/Button';
import EndpointVisualDiff from 'components/OpenAPISyncTab/EndpointChangeSection/EndpointVisualDiff';
import { applyDriftFix, verifyDriftFix } from 'providers/ReduxStore/slices/collections/actions';
import { addTab } from 'providers/ReduxStore/slices/tabs';
import { requestWithFix } from 'utils/code-drift';
import { getDefaultRequestPaneTab } from 'utils/collections/index';

/**
 * The request as it is now next to the request with the fix, as the Git and OpenAPI sync diffs show requests.
 * Applying it puts the change in the request's unsaved changes and opens it; the user saves it, or autosave does
 * if it is on. It can also send the request at once, to check the fix against the answer it gave before.
 */
const DriftFixModal = ({ collection, item, fix, onClose }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const isAutosaveOn = useSelector((state) => Boolean(state.app?.preferences?.autoSave?.enabled));

  const { method, url, params, headers, body } = (item.draft || item).request;
  const before = { request: { method, url, params: params || [], ...(fix.added && { headers: headers || [], body }) } };
  const after = { request: requestWithFix(item, fix) };
  const hintKey = fix.added ? 'CODE_DRIFT.FIX_ADDS_HINT' : 'CODE_DRIFT.FIX_HINT';

  const isSending = ['queued', 'sending'].includes(item.requestState);

  const apply = () => {
    const isApplied = dispatch(applyDriftFix(collection.uid, item.uid, fix));
    if (isApplied) {
      dispatch(addTab({ uid: item.uid, collectionUid: collection.uid, requestPaneTab: getDefaultRequestPaneTab(item) }));
    }
    onClose();
    return isApplied;
  };

  const applyAndSend = () => {
    if (apply()) dispatch(verifyDriftFix(collection.uid, item.uid));
  };

  return (
    <Modal
      size="lg"
      title={t('CODE_DRIFT.FIX_TITLE', { name: item.name })}
      confirmText={t('CODE_DRIFT.FIX_APPLY')}
      dataTestId="code-drift-fix-modal"
      handleConfirm={apply}
      handleCancel={onClose}
      footerLeft={(
        <Button
          type="button"
          color="secondary"
          variant="ghost"
          disabled={isSending}
          title={t('CODE_DRIFT.FIX_APPLY_AND_SEND_HINT')}
          onClick={applyAndSend}
          // The modal takes Enter anywhere in it as its confirm button, which would apply without sending.
          onKeyDown={(event) => event.key === 'Enter' && event.stopPropagation()}
          data-testid="code-drift-fix-send"
        >
          {t('CODE_DRIFT.FIX_APPLY_AND_SEND', { method: fix.method })}
        </Button>
      )}
    >
      <p className="text-xs text-muted mb-3">{t(isAutosaveOn ? `${hintKey}_AUTOSAVE` : hintKey)}</p>
      {item.draft && !fix.added && <p className="text-xs text-warning mb-3" data-testid="code-drift-fix-draft">{t('CODE_DRIFT.FIX_HAS_DRAFT')}</p>}
      <EndpointVisualDiff oldData={before} newData={after} leftLabel={t('CODE_DRIFT.FIX_CURRENT')} rightLabel={t('CODE_DRIFT.FIX_PROPOSED')} />
    </Modal>
  );
};

export default DriftFixModal;
