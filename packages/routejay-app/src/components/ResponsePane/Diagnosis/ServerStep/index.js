import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch } from 'react-redux';
import { sendRequest } from 'providers/ReduxStore/slices/collections/actions';
import { codeTraceTurnedOff } from 'providers/ReduxStore/slices/code-trace';
import { updateResponsePaneTab } from 'providers/ReduxStore/slices/tabs';
import Button from 'ui/Button';
import { connectCodeTrace } from 'utils/code-trace';
import { sentenceOf } from 'utils/diagnosis';
import { findCauseInLogs } from 'utils/server-error';
import CodePlace from '../CodePlace';
import TracedFunctions from '../TracedFunctions';

const DEFAULT_PORT = 9229;
const TOLD_ERRORS = ['not-listening', 'not-node', 'other-project', 'old-node', 'too-slow', 'not-received', 'closed'];

const describeError = (error, port, t) => t(`DIAGNOSIS.ERROR_${TOLD_ERRORS.includes(error) ? error.toUpperCase().replaceAll('-', '_') : 'FAILED'}`, { port });

const ConnectServer = ({ collection, firstPort, firstError = null }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const [port, setPort] = useState(String(firstPort || DEFAULT_PORT));
  const [failure, setFailure] = useState(firstError && { error: firstError, port });
  const [isConnecting, setIsConnecting] = useState(false);

  const connect = async (event) => {
    event.preventDefault();
    setIsConnecting(true);
    const error = await dispatch(connectCodeTrace(collection, Number(port)));
    setIsConnecting(false);
    setFailure(error && { error, port });
  };

  return (
    <form onSubmit={connect}>
      {failure ? <p role="alert" data-testid="diagnosis-error">{describeError(failure.error, failure.port, t)}</p> : <p>{t('DIAGNOSIS.CONNECT_HINT')}</p>}
      <code className="command">node --inspect={port || DEFAULT_PORT} app.js</code>
      <div className="connect-row">
        <label>{t('DIAGNOSIS.PORT')} <input type="text" inputMode="numeric" value={port} onChange={(event) => setPort(event.target.value.replace(/\D/g, '').slice(0, 5))} data-testid="diagnosis-port" /></label>
        <Button type="submit" size="sm" variant="outline" color="secondary" disabled={isConnecting} data-testid="diagnosis-connect">{t(isConnecting ? 'DIAGNOSIS.CONNECTING' : 'DIAGNOSIS.CONNECT')}</Button>
      </div>
      <p className="muted">{t('DIAGNOSIS.CONNECT_NOTE')}</p>
    </form>
  );
};

const LoggedCause = ({ item }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { serverLogs } = item;
  const cause = useMemo(() => findCauseInLogs(serverLogs), [serverLogs]);
  if (!(item.response?.status >= 500) || !cause) return null;
  return (
    <p data-testid="diagnosis-logged">
      {t('DIAGNOSIS.LOGGED')} <code>{cause.text}</code>{' '}
      <button type="button" className="action" onClick={() => dispatch(updateResponsePaneTab({ uid: item.uid, responsePaneTab: 'server' }))}>{t('DIAGNOSIS.SEE_LOGS')}</button>
    </p>
  );
};

/** The code of the server that answered, or the one thing to do to see it. */
const ServerStep = ({ item, collection, port, trace, isEndTold }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const sendAgain = () => dispatch(sendRequest(item, collection.uid)).catch(() => null);

  const code = () => {
    if (!port) return <ConnectServer collection={collection} />;
    if (!trace) {
      return (
        <>
          <p>{t('DIAGNOSIS.SEND_AGAIN_HINT')}</p>
          <Button size="sm" variant="outline" color="secondary" onClick={sendAgain} data-testid="diagnosis-send-again">{t('DIAGNOSIS.SEND_AGAIN')}</Button>
        </>
      );
    }
    if (!trace.isDone) return <p>{t('DIAGNOSIS.COLLECTING')}</p>;
    if (trace.error) return <ConnectServer key={trace.requestUid} collection={collection} firstPort={port} firstError={trace.error} />;
    if (!trace.functions.length) return <p>{t('DIAGNOSIS.NOTHING_OWN')}</p>;
    return (
      <>
        {!isEndTold && trace.end && <p>{t(`DIAGNOSIS.${sentenceOf(item.response?.status, trace.end)}`)} <CodePlace place={trace.end} collection={collection} /></p>}
        <TracedFunctions functions={trace.functions} hiddenCount={trace.hiddenCount} end={trace.end} collection={collection} />
        {trace.isPartial && <p className="muted">{t('DIAGNOSIS.PARTIAL')}</p>}
      </>
    );
  };

  return (
    <li className="step" data-testid="diagnosis-server">
      <h3>
        {t('DIAGNOSIS.SERVER')}
        {port && <button type="button" className="action" onClick={() => dispatch(codeTraceTurnedOff(collection.uid))} data-testid="diagnosis-stop">{t('DIAGNOSIS.STOP')}</button>}
      </h3>
      <LoggedCause item={item} />
      {code()}
    </li>
  );
};

export default ServerStep;
