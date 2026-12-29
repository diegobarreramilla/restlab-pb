import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { resolveMockServerInstance } from 'utils/mock-server/mock-server-instances';

/** What the Mock servers module says beside its name: the port that answers for the open collection, while it runs. */
const MockServerFact = ({ collection }) => {
  const { t } = useTranslation();
  const server = useSelector((state) => {
    const instance = resolveMockServerInstance(state, { collectionUid: collection.uid });
    return instance && state.mockServer.servers[instance.uid];
  });
  if (server?.status === 'error') return <span className="bad">{t('MODULE_LIST.ERROR')}</span>;
  return server?.status === 'running' ? t('MOCK_SERVER.FACT_RUNNING', { port: server.port }) : null;
};

export default MockServerFact;
