import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import classnames from 'classnames';
import { splitCodeLocations, isErrorLine, visibleServerLogLines } from 'utils/server-logs';
import StyledWrapper from './StyledWrapper';

const formatTime = (time) => {
  if (typeof time !== 'number') return '';
  const date = new Date(time);
  return `${date.toLocaleTimeString([], { hour12: false })}.${String(date.getMilliseconds()).padStart(3, '0')}`;
};

const errorKey = (error) => `SERVER_LOGS.ERROR_${error.toUpperCase().replace(/-/g, '_')}`;

// A code location inside the linked project opens its folder with the file selected; anything else stays text.
const LineText = ({ text, collection }) => {
  const parts = splitCodeLocations(text);
  if (parts.length === 1 && !parts[0].location) return text;

  const reveal = async (location) => {
    const filePath = await window.ipcRenderer
      .invoke('renderer:server-logs:locate', { collectionPath: collection.pathname, reportedPath: location.path })
      .catch(() => null);
    if (filePath) window.ipcRenderer.invoke('renderer:show-in-folder', filePath);
  };

  return parts.map((part, index) =>
    part.location ? (
      <button key={index} type="button" className="log-location" onClick={() => reveal(part.location)} data-testid="server-logs-location">
        {part.text}
      </button>
    ) : (
      <span key={index}>{part.text}</span>
    )
  );
};

/** What the collection's server logged while it answered the latest send of this request. */
const ServerLogs = ({ item, collection }) => {
  const { t } = useTranslation();
  const [onlyThisRequest, setOnlyThisRequest] = useState(true);
  const serverLogs = item.serverLogs;

  if (!serverLogs || serverLogs.status === 'collecting') {
    return <StyledWrapper className="log-message" data-testid="server-logs-collecting">{t('SERVER_LOGS.COLLECTING')}</StyledWrapper>;
  }

  if (serverLogs.error) {
    return <StyledWrapper className="log-message" data-testid="server-logs-error">{t(errorKey(serverLogs.error), { defaultValue: t('SERVER_LOGS.ERROR_DOCKER_FAILED') })}</StyledWrapper>;
  }

  if (serverLogs.lines.length === 0) {
    return <StyledWrapper className="log-message" data-testid="server-logs-empty">{t('SERVER_LOGS.EMPTY')}</StyledWrapper>;
  }

  const lines = visibleServerLogLines(serverLogs, onlyThisRequest);

  return (
    <StyledWrapper data-testid="server-logs">
      <div className="log-toolbar">
        {serverLogs.matchedCount > 0 ? (
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={onlyThisRequest} onChange={(event) => setOnlyThisRequest(event.target.checked)} data-testid="server-logs-only-request" />
            <span>{t('SERVER_LOGS.ONLY_THIS_REQUEST', { count: serverLogs.matchedCount })}</span>
          </label>
        ) : (
          <span>{t('SERVER_LOGS.BY_TIME')}</span>
        )}
        {serverLogs.truncated && <span>{t('SERVER_LOGS.TRUNCATED')}</span>}
      </div>
      <div className="log-lines" role="log">
        {lines.map((line, index) => (
          <div
            key={index}
            className={classnames('log-line', { 'is-error': isErrorLine(line.text), 'is-stderr': line.stream === 'stderr', 'is-matched': line.matched })}
            data-testid="server-logs-line"
          >
            <span className="log-time">{formatTime(line.time)}</span>
            <span className="log-text">
              <LineText text={line.text} collection={collection} />
            </span>
          </div>
        ))}
      </div>
    </StyledWrapper>
  );
};

export default ServerLogs;
