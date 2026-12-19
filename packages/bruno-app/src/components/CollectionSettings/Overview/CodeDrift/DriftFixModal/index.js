import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import Modal from 'components/Modal';
import EndpointVisualDiff from 'components/OpenAPISyncTab/EndpointChangeSection/EndpointVisualDiff';
import { applyDriftFix } from 'providers/ReduxStore/slices/collections/actions';
import { addTab } from 'providers/ReduxStore/slices/tabs';
import { requestWithFix } from 'utils/code-drift';
import { getDefaultRequestPaneTab } from 'utils/collections/index';

/**
 * The request as it is now next to the request with the fix, as the Git and OpenAPI sync diffs show requests.
 * Applying it puts the change in the request's unsaved changes and opens it; the user saves it, or autosave does
 * if it is on.
 */
const DriftFixModal = ({ collection, item, fix, onClose }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const isAutosaveOn = useSelector((state) => Boolean(state.app?.preferences?.autoSave?.enabled));

  const { method, url, params } = (item.draft || item).request;
  const before = { request: { method, url, params: params || [] } };
  const after = { request: requestWithFix(item, fix) };

  const apply = () => {
    if (dispatch(applyDriftFix(collection.uid, item.uid, fix))) {
      dispatch(addTab({ uid: item.uid, collectionUid: collection.uid, requestPaneTab: getDefaultRequestPaneTab(item) }));
    }
    onClose();
  };

  return (
    <Modal
      size="lg"
      title={t('CODE_DRIFT.FIX_TITLE', { name: item.name })}
      confirmText={t('CODE_DRIFT.FIX_APPLY')}
      dataTestId="code-drift-fix-modal"
      handleConfirm={apply}
      handleCancel={onClose}
    >
      <p className="text-xs text-muted mb-3">{t(isAutosaveOn ? 'CODE_DRIFT.FIX_HINT_AUTOSAVE' : 'CODE_DRIFT.FIX_HINT')}</p>
      {item.draft && <p className="text-xs text-warning mb-3" data-testid="code-drift-fix-draft">{t('CODE_DRIFT.FIX_HAS_DRAFT')}</p>}
      <EndpointVisualDiff oldData={before} newData={after} leftLabel={t('CODE_DRIFT.FIX_CURRENT')} rightLabel={t('CODE_DRIFT.FIX_PROPOSED')} />
    </Modal>
  );
};

export default DriftFixModal;
