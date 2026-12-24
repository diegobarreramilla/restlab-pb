import { useDispatch, useSelector } from 'react-redux';
import classnames from 'classnames';
import { IconInfoCircle, IconX } from '@tabler/icons';
import { addTab, updateRequestPaneTab } from 'providers/ReduxStore/slices/tabs';
import { FAILURE_ACTION_LABELS } from 'utils/request-failures';
import ActionIcon from 'ui/ActionIcon';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';
import useAgentReport from 'hooks/useAgentReport';
import AgentReportModal from 'components/AgentReportModal';

// Says why the last send of a request failed, and takes the user to where the fix lives. `explanation` comes
// from `explainRequestFailure`; with `onDismiss` it is a card of its own that can be closed. Only the
// request's own pane passes `offerAgentReport`: a runner result or a timeline entry is not its last send.
// `children` go under the text, for what else is known about the failure.
const FailureExplanation = ({ explanation, item, collection, onDismiss, offerAgentReport = false, children }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { kind, text } = explanation;
  // A request shown outside its own tab (a runner result, a saved example) has no Auth or Settings to open.
  const hasRequestTab = useSelector((state) => state.tabs.tabs.some((tab) => tab.uid === item.uid));
  const action = explanation.action === 'preferences' || hasRequestTab ? explanation.action : null;
  const agentReport = useAgentReport({ item, collection });

  const runAction = () => {
    if (action === 'preferences') {
      dispatch(addTab({ type: 'preferences', uid: `${collection.uid}-preferences`, collectionUid: collection.uid }));
      return;
    }
    dispatch(updateRequestPaneTab({ uid: item.uid, requestPaneTab: action }));
  };

  return (
    <StyledWrapper
      className={classnames(onDismiss ? 'boxed' : 'text-xs')}
      role="status"
      data-testid="failure-explanation"
      data-kind={kind}
    >
      <IconInfoCircle size={16} strokeWidth={1.5} className="explanation-icon" />
      <div className="explanation-body">
        {text}
        {action ? (
          <button type="button" className="explanation-action" onClick={runAction} data-testid="failure-explanation-action">
            {t(FAILURE_ACTION_LABELS[action])}
          </button>
        ) : null}
        {offerAgentReport ? (
          <button type="button" className="explanation-action" onClick={agentReport.open} disabled={agentReport.isBuilding} data-testid="failure-explanation-agent">
            {t('AGENT_REPORT.FAILURE_ACTION')}
          </button>
        ) : null}
        {children}
      </div>
      {agentReport.report ? <AgentReportModal report={agentReport.report} requestName={item.name} onClose={agentReport.close} /> : null}
      {onDismiss ? (
        <ActionIcon
          size="xs"
          className="close-button"
          data-testid="failure-explanation-close"
          onClick={onDismiss}
          aria-label={t('FAILURE.DISMISS')}
        >
          <IconX size={16} strokeWidth={1.5} />
        </ActionIcon>
      ) : null}
    </StyledWrapper>
  );
};

export default FailureExplanation;
