import { useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import useAgentServerStatus from 'hooks/useAgentServerStatus';
import { updateActivePreferencesTab } from 'providers/ReduxStore/slices/app';
import { addTab } from 'providers/ReduxStore/slices/tabs';
import { describeAgentServer } from 'utils/agent-server';
import CodeDrift from '../CodeDrift';
import ProjectRoutes from '../ProjectRoutes';
import ServerLogSource from '../ServerLogSource';
import StyledWrapper from './StyledWrapper';

const AgentRow = ({ collection, status }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { detail, line } = describeAgentServer(status, t);

  const openAgentPreferences = () => {
    dispatch(updateActivePreferencesTab({ tab: 'agent' }));
    dispatch(addTab({ type: 'preferences', uid: `${collection.uid}-preferences`, collectionUid: collection.uid }));
  };

  return (
    <button type="button" className="agent-row" title={line} onClick={openAgentPreferences} data-testid="overview-agent">
      <span>{t('COLLECTION_SETTINGS.GIVE_AGENT_FAILURES')}</span>
      <span className="agent-action">{detail || t('COLLECTION_SETTINGS.CONNECT')}</span>
    </button>
  );
};

// What sets this client apart starts here, so it comes before the collection's own details: the project's
// code, what its server logs and the user's agent. Each part is a quiet line until it is connected.
const YourProject = ({ collection }) => {
  const { t } = useTranslation();
  const { status } = useAgentServerStatus();

  if (!collection.pathname) return null;

  return (
    <StyledWrapper data-testid="overview-your-project">
      <div className="project-heading">{t('COLLECTION_SETTINGS.YOUR_PROJECT')}</div>
      <ProjectRoutes collection={collection} />
      <CodeDrift collection={collection} />
      <ServerLogSource collection={collection} />
      {status && <AgentRow collection={collection} status={status} />}
    </StyledWrapper>
  );
};

export default YourProject;
