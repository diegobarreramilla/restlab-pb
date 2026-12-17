import { useState } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { callIpc } from 'utils/common/ipc';
import { collectAgentReportInput } from 'utils/agent-report';
import AgentReportModal from 'components/AgentReportModal';

/**
 * «Copy for agent» for one request: `open` asks the main process to write the package of the last send,
 * redacted, and `modal` shows it for the user to copy or save. Several places offer it (the response menu,
 * the failure card); each renders its own `modal`.
 */
const useAgentReport = ({ item, collection }) => {
  const { t } = useTranslation();
  const [report, setReport] = useState(null);
  const [isBuilding, setIsBuilding] = useState(false);

  const open = async () => {
    if (isBuilding) return;
    setIsBuilding(true);
    try {
      const projectRoutes = await callIpc('renderer:project-routes:get', { collectionPath: collection.pathname }).catch(() => null);
      const input = collectAgentReportInput({ item, collection, projectRoutes });
      setReport(await callIpc('renderer:agent-report:build', { collectionPath: collection.pathname, input }));
    } catch (error) {
      toast.error(t('AGENT_REPORT.BUILD_FAILED'));
    } finally {
      setIsBuilding(false);
    }
  };

  const modal = report ? <AgentReportModal report={report} item={item} onClose={() => setReport(null)} /> : null;

  return { open, isBuilding, modal };
};

export default useAgentReport;
