import { useState } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import ServerLogSourcePicker from 'components/ServerLogSourcePicker';
import useServerLogSource, { describeServerLogSource, setServerLogSource } from 'hooks/useServerLogSource';
import StyledWrapper from './StyledWrapper';

// Where the collection's server writes its logs, so each response can show what the server did for it.
const ServerLogSource = ({ collection }) => {
  const { t } = useTranslation();
  const source = useServerLogSource(collection);
  const [isOpen, setIsOpen] = useState(false);

  if (source === undefined || !collection.pathname) {
    return null;
  }

  const save = async (nextSource) => {
    try {
      await setServerLogSource(collection.pathname, nextSource);
    } catch (error) {
      toast.error(t('SERVER_LOGS.SAVE_FAILED'));
    }
  };

  if (!source) {
    return (
      <StyledWrapper data-testid="server-log-source">
        <button type="button" className="source-summary source-setup" onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen} data-testid="server-logs-setup">
          <span>{t('SERVER_LOGS.SETUP')}</span>
          <span className="source-setup-action">{t('COLLECTION_SETTINGS.CONNECT')}</span>
        </button>
        {isOpen && (
          <div className="source-details">
            <div className="source-row">{t('SERVER_LOGS.SETUP_HINT')}</div>
            <ServerLogSourcePicker collection={collection} dockerTestId="server-logs-choose-docker" fileTestId="server-logs-choose-file" />
          </div>
        )}
      </StyledWrapper>
    );
  }

  return (
    <StyledWrapper data-testid="server-log-source">
      <button type="button" className="source-summary" onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen} data-testid="server-logs-toggle">
        <span className="flex-1" data-testid="server-logs-summary">
          {t('SERVER_LOGS.SUMMARY')} · <span className="source-name">{describeServerLogSource(source, t)}</span>
        </span>
      </button>
      {isOpen && (
        <div className="source-details" data-testid="server-logs-details">
          {source.type === 'file' && <div className="source-row">{source.path}</div>}
          <div className="source-row">{t('SERVER_LOGS.HOW_IT_READS')}</div>
          <label className="source-row flex items-start gap-2 cursor-pointer">
            <input
              type="checkbox"
              className="mt-1"
              checked={source.requestIdHeader}
              onChange={(event) => save({ ...source, requestIdHeader: event.target.checked })}
              data-testid="server-logs-request-id"
            />
            <span>{t('SERVER_LOGS.REQUEST_ID')}</span>
          </label>
          <ServerLogSourcePicker collection={collection} dockerTestId="server-logs-change-docker" fileTestId="server-logs-change-file">
            <button type="button" onClick={() => save(null)} data-testid="server-logs-remove">{t('SERVER_LOGS.REMOVE')}</button>
          </ServerLogSourcePicker>
        </div>
      )}
    </StyledWrapper>
  );
};

export default ServerLogSource;
