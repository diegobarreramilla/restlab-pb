import { AxiosRequestConfig } from 'axios';
import { isSameOrigin } from '@usebruno/common/utils';

type RedirectRequestConfig = AxiosRequestConfig & {
  apiKeyHeaderName?: string;
  __skipRequestSigning?: boolean;
};

// Cookies belong to a host, whatever its port, and a login often moves from http to https on the same host.
const keepsCookies = (fromUrl: string, redirectUrl: string): boolean => {
  if (isSameOrigin(fromUrl, redirectUrl)) return true;
  try {
    const from = new URL(fromUrl);
    const to = new URL(redirectUrl);
    return from.hostname === to.hostname && !(from.protocol === 'https:' && to.protocol === 'http:');
  } catch (err) {
    return false;
  }
};

/**
 * Takes out of a request that follows a redirect the credentials that belong to the address it came from.
 * Mutates `requestConfig.headers`. Returns whether the Authorization headers were taken out.
 */
export const stripRedirectCredentials = (
  requestConfig: RedirectRequestConfig,
  fromUrl: string,
  redirectUrl: string,
  forwardAuthorizationHeader: boolean
): boolean => {
  const headers = requestConfig.headers ?? {};
  const removeHeaders = (matches: (lowerCaseName: string) => boolean) => {
    Object.keys(headers).forEach((key) => {
      if (matches(key.toLowerCase())) delete headers[key];
    });
  };

  // The header holds the cookies of the first host. Those of the next one are added from the jar.
  if (!keepsCookies(fromUrl, redirectUrl)) removeHeaders((name) => name === 'cookie');

  if (isSameOrigin(fromUrl, redirectUrl)) return false;

  // AWS SigV4 and EdgeGrid sign a request for a specific host: signing again after a cross-origin redirect
  // would send a freshly valid signature to an unrelated host, whatever forwardAuthorizationHeader says.
  requestConfig.__skipRequestSigning = true;
  removeHeaders((name) => name.startsWith('x-amz-'));

  if (forwardAuthorizationHeader) return false;

  const apiKeyHeader = requestConfig.apiKeyHeaderName?.toLowerCase();
  removeHeaders((name) => name === 'authorization' || name === 'proxy-authorization' || name === apiKeyHeader);
  return true;
};
