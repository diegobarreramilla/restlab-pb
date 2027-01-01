import { useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import ServerLogSourcePicker from 'components/ServerLogSourcePicker';
import useDiagnosis from 'hooks/useDiagnosis';
import useServerLogSource, { describeServerLogSource, openServerLogLocation } from 'hooks/useServerLogSource';
import { sendRequest } from 'providers/ReduxStore/slices/collections/actions';
import { updateResponsePaneTab } from 'providers/ReduxStore/slices/tabs';
import { serverLogErrorKey } from 'utils/server-logs';
import { findCauseInBody, findCauseInLogs, findRequestId, localPortOf } from 'utils/server-error';
import StyledWrapper from './StyledWrapper';

const Cause = ({ text, location, isFromLogs, collection }) => {
  const { t } = useTranslation();
  return (
    <div className="cause">
      <div className="cause-origin">{t(isFromLogs ? 'SERVER_LOGS.CAUSE_IN_LOGS' : 'SERVER_LOGS.CAUSE_IN_BODY')}</div>
      <div className="cause-text" data-testid="server-error-cause">{text}</div>
      {location && (
        <button type="button" className="detail-action" onClick={() => openServerLogLocation(collection, location)} data-testid="server-error-location">
          {t('SERVER_LOGS.OPEN_CODE', { location: `${location.path}:${location.line}` })}
        </button>
      )}
    </div>
  );
};

const RequestId = ({ value }) => {
  const { t } = useTranslation();
  const copy = () => navigator.clipboard.writeText(value).then(() => toast.success(t('SERVER_LOGS.ID_COPIED')), () => null);
  return (
    <div className="detail-row" data-testid="server-error-request-id">
      {t('SERVER_LOGS.GIVE_REQUEST_ID')} <code>{value}</code>{' '}
      <button type="button" className="detail-action" onClick={copy}>{t('SERVER_LOGS.COPY_ID')}</button>
    </div>
  );
};

/**
 * What helps to fix a 5xx, one step at a time: the error the server logged and the line of code it came
 * from, or how to connect its logs when they are not connected yet.
 */
const ServerErrorDetails = ({ item, collection }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const [isChoosing, setIsChoosing] = useState(false);
  const source = useServerLogSource(collection);
  const { isAvailable: hasDiagnosis } = useDiagnosis({ item, collection });
  const { response, serverLogs } = item;
  const body = response?.data;

  const causeInBody = useMemo(() => findCauseInBody(body), [body]);
  const causeInLogs = useMemo(() => findCauseInLogs(serverLogs), [serverLogs]);

  if (source === undefined || !collection.pathname) return null;

  const cause = causeInLogs || causeInBody;
  const requestId = causeInLogs ? null : findRequestId({ headers: response?.headers, data: body });
  const isCollecting = serverLogs?.status === 'collecting';
  const lineCount = serverLogs?.lines?.length || 0;

  const sendAgain = () => dispatch(sendRequest(item, collection.uid)).catch(() => null);
  const seeLines = () => dispatch(updateResponsePaneTab({ uid: item.uid, responsePaneTab: 'server' }));
  const seeCode = () => dispatch(updateResponsePaneTab({ uid: item.uid, responsePaneTab: 'diagnosis' }));

  const logsRow = () => {
    if (!source) {
      return isChoosing ? <div className="detail-row">{t('SERVER_LOGS.CONNECT_HINT')}</div> : (
        <button type="button" className="detail-action" onClick={() => setIsChoosing(true)} data-testid="server-error-connect">
          {t('SERVER_LOGS.CONNECT')}
        </button>
      );
    }
    if (!serverLogs) {
      return (
        <div className="detail-row" data-testid="server-error-send-again">
          {t('SERVER_LOGS.CONNECTED_SEND_AGAIN')}{' '}
          <button type="button" className="detail-action" onClick={sendAgain}>{t('SERVER_LOGS.SEND_AGAIN')}</button>
        </div>
      );
    }
    if (isCollecting) return <div className="detail-row">{t('SERVER_LOGS.COLLECTING')}</div>;
    if (serverLogs.error || lineCount === 0) {
      return (
        <div className="detail-row" data-testid="server-error-no-logs">
          {serverLogs.error
            ? t(serverLogErrorKey(serverLogs.error), { defaultValue: t('SERVER_LOGS.ERROR_COLLECT_FAILED') })
            : t('SERVER_LOGS.EMPTY_ON_ERROR', { source: describeServerLogSource(source, t) })}{' '}
          {!isChoosing && (
            <button type="button" className="detail-action" onClick={() => setIsChoosing(true)} data-testid="server-error-change-source">
              {t('SERVER_LOGS.CHANGE_SOURCE')}
            </button>
          )}
        </div>
      );
    }
    return (
      <div className="detail-row">
        {!causeInLogs && `${t('SERVER_LOGS.NO_CAUSE_IN_LOGS')} `}
        <button type="button" className="detail-action" onClick={seeLines} data-testid="server-error-see-lines">
          {t('SERVER_LOGS.SEE_LINES', { count: lineCount })}
        </button>
      </div>
    );
  };

  return (
    <StyledWrapper data-testid="server-error-details">
      {cause && <Cause text={cause.text} location={cause.location} isFromLogs={Boolean(causeInLogs)} collection={collection} />}
      {logsRow()}
      {isChoosing && (
        <ServerLogSourcePicker
          collection={collection}
          localPort={localPortOf(item.requestSent?.url)}
          onChosen={() => setIsChoosing(false)}
          dockerTestId="server-error-choose-docker"
          fileTestId="server-error-choose-file"
        />
      )}
      {hasDiagnosis && (
        <button type="button" className="detail-action" onClick={seeCode} data-testid="server-error-see-code">{t('DIAGNOSIS.SEE_CODE')}</button>
      )}
      {requestId && <RequestId value={requestId.value} />}
    </StyledWrapper>
  );
};

export default ServerErrorDetails;
