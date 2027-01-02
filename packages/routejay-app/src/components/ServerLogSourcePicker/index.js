import { useState } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import useServerLogSource, { setServerLogSource, chooseServerLogFile } from 'hooks/useServerLogSource';
import DockerSources from './DockerSources';
import StyledWrapper from './StyledWrapper';

/**
 * Chooses where the collection's server writes its logs: a running Docker container or a log file. With
 * `localPort`, the container that answers on that port goes first and says so. `children` are further
 * actions for the same row, and `onChosen` runs once a source is saved.
 */
const ServerLogSourcePicker = ({ collection, localPort = null, onChosen, dockerTestId, fileTestId, children }) => {
  const { t } = useTranslation();
  const source = useServerLogSource(collection);
  // How many times the containers were asked for since the last choice; each one lists them again.
  const [timesAsked, setTimesAsked] = useState(0);

  const saveWith = async (saveSource) => {
    try {
      const saved = await saveSource();
      setTimesAsked(0);
      if (saved) onChosen?.(saved);
    } catch (error) {
      toast.error(t('SERVER_LOGS.SAVE_FAILED'));
    }
  };

  const requestIdHeader = Boolean(source?.requestIdHeader);
  // Cancelling the file dialog gives back the source there was before, which is not a choice.
  const chooseFile = () => saveWith(async () => {
    const saved = await chooseServerLogFile(collection.pathname, requestIdHeader);
    return saved?.type === 'file' && saved.path !== source?.path ? saved : null;
  });
  const add = (chosen) => saveWith(() => setServerLogSource(collection.pathname, { ...chosen, requestIdHeader }));

  return (
    <StyledWrapper>
      <div className="picker-actions">
        <button type="button" onClick={() => setTimesAsked(timesAsked + 1)} data-testid={dockerTestId}>{t('SERVER_LOGS.CHOOSE_DOCKER')}</button>
        <button type="button" onClick={chooseFile} data-testid={fileTestId}>{t('SERVER_LOGS.CHOOSE_FILE')}</button>
        {children}
      </div>
      {timesAsked > 0 && <DockerSources key={timesAsked} localPort={localPort} onChoose={add} />}
    </StyledWrapper>
  );
};

export default ServerLogSourcePicker;
