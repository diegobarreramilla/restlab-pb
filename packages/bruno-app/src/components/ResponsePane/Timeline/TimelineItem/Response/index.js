import { useTheme } from 'providers/Theme';
import { MAX_RENDERABLE_RESPONSE_BYTES } from 'utils/common/constants';
import { formatSize } from 'utils/common';
import { statusSignal } from 'utils/response-status';
import BodyBlock from '../Common/Body/index';
import Headers from '../Common/Headers/index';

const safeStringifyJSONIfNotString = (obj) => {
  if (obj === null || obj === undefined) return '';
  if (typeof obj === 'string') return obj;
  try {
    return JSON.stringify(obj);
  } catch (e) {
    return '[Unserializable Object]';
  }
};

const statusColor = (theme, statusCode) => ({ ok: theme.requestTabPanel.responseOk, error: theme.requestTabPanel.responseError }[statusSignal(statusCode)]
  || theme.colors.text.muted);

const ResponseMeta = ({ code, statusText, duration, size }) => {
  const { theme } = useTheme();
  const sizeLabel = typeof size === 'number' ? formatSize(size) : null;
  const hasCode = code != null;
  const hasAny = hasCode || statusText || (typeof duration === 'number') || sizeLabel;
  if (!hasAny) return null;
  return (
    <div className="tl-response-meta">
      {(hasCode || statusText) && (
        <span className="tl-response-meta-status" style={{ color: statusColor(theme, code) }}>
          {code} {statusText || ''}
        </span>
      )}
      {typeof duration === 'number' && (
        <span className="tl-response-meta-item">{Math.round(duration)}ms</span>
      )}
      {sizeLabel && <span className="tl-response-meta-item">{sizeLabel}</span>}
    </div>
  );
};

const Response = ({ collection, response, item }) => {
  let { status, statusCode, statusText, dataBuffer, headers, data, error, duration, size } = response || {};
  const isLoaded = size > MAX_RENDERABLE_RESPONSE_BYTES;
  if (!dataBuffer) {
    dataBuffer = Buffer.from(safeStringifyJSONIfNotString(data))?.toString('base64');
  }

  return (
    <>
      <ResponseMeta
        code={statusCode ?? status}
        statusText={statusText}
        duration={duration}
        size={size}
      />
      <Headers headers={headers} variant="response" />
      <BodyBlock
        collection={collection}
        data={data}
        dataBuffer={dataBuffer}
        error={error}
        headers={headers}
        item={item}
        type="response"
        isLoaded={isLoaded}
      />
    </>
  );
};

export default Response;
