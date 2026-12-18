import { getCertificateErrorKind } from 'utils/certificate-errors';
import i18n from 'src/i18n';

/**
 * Says in plain words why a request failed and what to try, using only what the request already returned:
 * the error text of a request that got no answer, or the status and headers of one that did. Rules are local;
 * nothing is sent anywhere.
 *
 * A wrong explanation is worse than none, so every rule matches something specific and anything else returns
 * null. `action` names where the fix lives: 'preferences', or a tab of the request ('auth', 'settings').
 */

const MAX_QUOTED_LENGTH = 120;

const quote = (value) => {
  const text = String(value).replace(/\s+/g, ' ').trim();
  return text.length > MAX_QUOTED_LENGTH ? `${text.slice(0, MAX_QUOTED_LENGTH)}...` : text;
};

const isLocalHost = (host) => /^(localhost|127(\.\d+){3}|::1|\[::1\]|0\.0\.0\.0)$/i.test(host);

// "connect ECONNREFUSED ::1:3000; connect ECONNREFUSED 127.0.0.1:3000" -> { host: '127.0.0.1', port: '3000' }
const lastAddress = (message, code) => {
  const matches = [...message.matchAll(new RegExp(`${code} (\\S+?):(\\d+)(?=[;\\s]|$)`, 'g'))];
  const last = matches[matches.length - 1];
  return last ? { host: last[1], port: last[2] } : null;
};

const CERTIFICATE_EXPLANATIONS = {
  untrusted: 'FAILURE.CERTIFICATE_UNTRUSTED',
  validity: 'FAILURE.CERTIFICATE_VALIDITY',
  hostname: 'FAILURE.CERTIFICATE_HOSTNAME'
};

const explainError = (message, { hasUnresolvedVariables }) => {
  const certificateKind = getCertificateErrorKind(message);
  if (certificateKind) {
    return { kind: `certificate-${certificateKind}`, text: i18n.t(CERTIFICATE_EXPLANATIONS[certificateKind]), action: 'preferences' };
  }

  if (/\bECONNREFUSED\b/.test(message)) {
    const address = lastAddress(message, 'ECONNREFUSED');
    const where = address ? i18n.t('FAILURE.PORT_OF_HOST', { port: address.port, host: address.host }) : i18n.t('FAILURE.THAT_ADDRESS');
    const local = address && isLocalHost(address.host);
    return {
      kind: 'connection-refused',
      text: i18n.t(local ? 'FAILURE.CONNECTION_REFUSED_LOCAL' : 'FAILURE.CONNECTION_REFUSED', { where })
    };
  }

  const notFound = message.match(/\bENOTFOUND\s+(\S+)/);
  if (notFound) {
    return {
      kind: 'host-not-found',
      text: i18n.t(hasUnresolvedVariables ? 'FAILURE.HOST_NOT_FOUND_VARIABLES' : 'FAILURE.HOST_NOT_FOUND', { host: quote(notFound[1]) })
    };
  }

  if (/\bEAI_AGAIN\b/.test(message)) {
    return {
      kind: 'dns-unavailable',
      text: i18n.t('FAILURE.DNS_UNAVAILABLE')
    };
  }

  const timedOut = message.match(/^timeout of (\d+)ms exceeded/);
  if (timedOut) {
    const seconds = Number(timedOut[1]) / 1000;
    return {
      kind: 'timeout',
      text: i18n.t('FAILURE.TIMEOUT', { count: seconds }),
      action: 'settings'
    };
  }

  if (/\b(ETIMEDOUT|EHOSTUNREACH|ENETUNREACH)\b/.test(message)) {
    return {
      kind: 'unreachable',
      text: i18n.t('FAILURE.UNREACHABLE')
    };
  }

  // OpenSSL (Node) writes "wrong version number"; BoringSSL (Electron) writes "WRONG_VERSION_NUMBER". With the
  // hybrid key exchange agent the error comes as the bare OpenSSL line ("SSL routines:...") without EPROTO.
  if ((/\bEPROTO\b/.test(message) || /SSL routines/i.test(message)) && /wrong[ _]version[ _]number/i.test(message)) {
    return {
      kind: 'https-to-plain-http',
      text: i18n.t('FAILURE.HTTPS_TO_PLAIN_HTTP')
    };
  }

  if (/^Parse Error:/.test(message)) {
    return {
      kind: 'not-http',
      text: i18n.t('FAILURE.NOT_HTTP')
    };
  }

  if (/\bECONNRESET\b|^socket hang up$/.test(message)) {
    return {
      kind: 'connection-closed',
      text: i18n.t('FAILURE.CONNECTION_CLOSED')
    };
  }

  if (/^Maximum number of redirects exceeded/.test(message)) {
    return {
      kind: 'too-many-redirects',
      text: i18n.t('FAILURE.TOO_MANY_REDIRECTS'),
      action: 'settings'
    };
  }

  const badProtocol = message.match(/^Unsupported protocol (\S+)/);
  if (badProtocol) {
    return {
      kind: 'unsupported-protocol',
      text: i18n.t('FAILURE.UNSUPPORTED_PROTOCOL', { protocol: quote(badProtocol[1]) })
    };
  }

  if (/^Invalid URL/.test(message)) {
    return {
      kind: 'invalid-url',
      text: hasUnresolvedVariables ? i18n.t('FAILURE.INVALID_URL_VARIABLES') : i18n.t('FAILURE.INVALID_URL')
    };
  }

  return null;
};

/** The value of one response header, by case-insensitive name, from any shape the app stores headers in. */
export const headerValue = (headers, name) => {
  if (!headers || typeof headers !== 'object') return null;
  const entries = Array.isArray(headers) ? headers.map((h) => (Array.isArray(h) ? h : [h?.name, h?.value])) : Object.entries(headers);
  const found = entries.find(([key]) => typeof key === 'string' && key.toLowerCase() === name);
  if (!found || found[1] === undefined || found[1] === null) return null;
  const value = Array.isArray(found[1]) ? found[1].join(', ') : String(found[1]);
  return value.trim() || null;
};

// "120" -> "in 120 seconds"; an HTTP date -> "after <that date>"
const describeRetryAfter = (value) => {
  if (!value) return null;
  if (/^\d+$/.test(value)) {
    return i18n.t('FAILURE.RETRY_IN_SECONDS', { count: Number(value) });
  }
  return Number.isNaN(Date.parse(value)) ? null : i18n.t('FAILURE.RETRY_AFTER_DATE', { date: quote(value) });
};

const explainUnauthorized = (headers) => {
  const challenge = headerValue(headers, 'www-authenticate');
  const scheme = challenge?.match(/^([A-Za-z][A-Za-z0-9-]*)/)?.[1];

  if (scheme && /^bearer$/i.test(scheme) && /error="?invalid_token/i.test(challenge)) {
    const description = challenge.match(/error_description="([^"]*)"/i)?.[1];
    return {
      kind: 'token-rejected',
      text: description ? i18n.t('FAILURE.TOKEN_REJECTED_DESCRIPTION', { description: quote(description) }) : i18n.t('FAILURE.TOKEN_REJECTED'),
      action: 'auth'
    };
  }

  if (scheme) {
    const realm = challenge.match(/realm="([^"]*)"/i)?.[1];
    return {
      kind: 'authentication-required',
      text: realm ? i18n.t('FAILURE.AUTH_SCHEME_REALM', { scheme, realm: quote(realm) }) : i18n.t('FAILURE.AUTH_SCHEME', { scheme }),
      action: 'auth'
    };
  }

  return {
    kind: 'authentication-required',
    text: i18n.t('FAILURE.AUTH_REQUIRED'),
    action: 'auth'
  };
};

const explainStatus = (status, headers, { method }) => {
  if ([301, 302, 303, 307, 308].includes(status)) {
    const location = headerValue(headers, 'location');
    if (!location) return null;
    return {
      kind: 'redirect-not-followed',
      text: i18n.t('FAILURE.REDIRECT_NOT_FOLLOWED', { location: quote(location) }),
      action: 'settings'
    };
  }

  switch (status) {
    case 401:
      return explainUnauthorized(headers);
    case 403:
      return {
        kind: 'forbidden',
        text: i18n.t('FAILURE.FORBIDDEN')
      };
    case 405: {
      const allow = headerValue(headers, 'allow');
      return {
        kind: 'method-not-allowed',
        text: `${i18n.t('FAILURE.METHOD_NOT_ALLOWED', { method: method ? quote(method) : i18n.t('FAILURE.THIS_METHOD') })}${allow ? ` ${i18n.t('FAILURE.IT_ACCEPTS', { value: quote(allow) })}` : ''}`
      };
    }
    case 407:
      return {
        kind: 'proxy-authentication-required',
        text: i18n.t('FAILURE.PROXY_AUTH_REQUIRED'),
        action: 'preferences'
      };
    case 413:
      return { kind: 'body-too-large', text: i18n.t('FAILURE.BODY_TOO_LARGE') };
    case 415: {
      const accepted = headerValue(headers, 'accept-post') || headerValue(headers, 'accept-patch') || headerValue(headers, 'accept');
      return {
        kind: 'unsupported-media-type',
        text: `${i18n.t('FAILURE.UNSUPPORTED_MEDIA_TYPE')}${accepted ? ` ${i18n.t('FAILURE.IT_ACCEPTS', { value: quote(accepted) })}` : ''}`
      };
    }
    case 429: {
      const retry = describeRetryAfter(headerValue(headers, 'retry-after'));
      return {
        kind: 'rate-limited',
        text: `${i18n.t('FAILURE.RATE_LIMITED')} ${retry ? i18n.t('FAILURE.TRY_AGAIN', { when: retry }) : i18n.t('FAILURE.WAIT_BEFORE_SENDING')}`
      };
    }
    case 502:
      return {
        kind: 'bad-gateway',
        text: i18n.t('FAILURE.BAD_GATEWAY')
      };
    case 503: {
      const retry = describeRetryAfter(headerValue(headers, 'retry-after'));
      return {
        kind: 'service-unavailable',
        text: `${i18n.t('FAILURE.SERVICE_UNAVAILABLE')}${retry ? ` ${i18n.t('FAILURE.TRY_AGAIN', { when: retry })}` : ''} ${i18n.t('FAILURE.REQUEST_MAY_BE_FINE')}`
      };
    }
    case 504:
      return {
        kind: 'gateway-timeout',
        text: i18n.t('FAILURE.GATEWAY_TIMEOUT')
      };
    default:
      return null;
  }
};

export const explainRequestFailure = ({ error, status, headers, method, hasUnresolvedVariables = false } = {}) => {
  if (typeof error === 'string' && error) {
    return explainError(error, { hasUnresolvedVariables });
  }
  if (typeof status === 'number') {
    return explainStatus(status, headers, { method });
  }
  return null;
};

/** Translation keys of the button that opens where the fix lives. */
export const FAILURE_ACTION_LABELS = {
  preferences: 'FAILURE.OPEN_PREFERENCES',
  auth: 'FAILURE.OPEN_AUTH',
  settings: 'FAILURE.OPEN_SETTINGS'
};
