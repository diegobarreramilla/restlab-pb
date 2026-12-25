import { useRef, useState } from 'react';
import { useSelector, useStore } from 'react-redux';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { callIpc } from 'utils/common/ipc';
import { collectAgentReportRequest } from 'utils/agent-report';
import { withServerLogs } from 'utils/agent-report/with-server-logs';

/**
 * «Copy for agent» for one HTTP or GraphQL request: `open` asks the main process to write the package of
 * the last send, redacted, and `report` holds it until `close`. The caller shows it in `AgentReportModal`.
 */
const useAgentReport = ({ item, collection }) => {
  const { t } = useTranslation();
  const store = useStore();
  const globalEnvironments = useSelector((state) => state.globalEnvironments);
  const [report, setReport] = useState(null);
  const [isBuilding, setIsBuilding] = useState(false);
  // A second click before the first one re-renders must not build a second report.
  const buildingRef = useRef(false);

  const open = async () => {
    if (buildingRef.current) return;
    buildingRef.current = true;
    setIsBuilding(true);
    try {
      const latest = await withServerLogs({ item, collection, getState: store.getState });
      setReport(await callIpc('renderer:agent-report:build', await collectAgentReportRequest({ ...latest, globalEnvironments })));
    } catch (error) {
      toast.error(t('AGENT_REPORT.BUILD_FAILED'));
    } finally {
      buildingRef.current = false;
      setIsBuilding(false);
    }
  };

  return { open, isBuilding, report, close: () => setReport(null) };
};

export default useAgentReport;
