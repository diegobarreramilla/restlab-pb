import { useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { openRequestsInRunner } from 'providers/ReduxStore/slices/collections/actions';
import useClearStoredRunnerExchanges from 'hooks/useClearStoredRunnerExchanges';
import { findEnvironmentInCollection } from 'utils/collections';
import { canRunnerRun, runnerCommandOf } from 'utils/runner-command';
import Button from 'ui/Button';

/** Takes the steps of a path to the runner, or to a command for the terminal, so that they can be repeated as a test. */
const PathRun = ({ collection, items }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const clearStoredRunnerExchanges = useClearStoredRunnerExchanges(collection.uid);
  if (!items.every(canRunnerRun)) return null;

  const isRunning = collection.runnerResult?.info?.status === 'started';

  const openInRunner = async () => {
    await clearStoredRunnerExchanges();
    dispatch(openRequestsInRunner(collection.uid, items.map(({ uid }) => uid)));
  };

  const copyCommand = async () => {
    const environmentName = findEnvironmentInCollection(collection, collection.activeEnvironmentUid)?.name;
    try {
      await navigator.clipboard.writeText(runnerCommandOf({ collection, items, environmentName }));
      toast.success(t('JOURNEY.COMMAND_COPIED'));
    } catch (error) {
      toast.error(error.message);
    }
  };

  return (
    <>
      <Button size="sm" variant="outline" color="secondary" onClick={openInRunner} disabled={isRunning} title={t('JOURNEY.OPEN_IN_RUNNER_HINT')} data-testid="journey-open-runner">
        {t('JOURNEY.OPEN_IN_RUNNER')}
      </Button>
      <Button size="sm" variant="outline" color="secondary" onClick={copyCommand} title={t('JOURNEY.COPY_COMMAND_HINT')} data-testid="journey-copy-command">
        {t('JOURNEY.COPY_COMMAND')}
      </Button>
    </>
  );
};

export default PathRun;
