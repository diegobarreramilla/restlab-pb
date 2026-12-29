import { parsePathParams, parseQueryParams, splitOnFirst } from '@routejay/common/utils';
import { uuid } from '../common/index.js';
import { bodyWithAdditions } from './contract-fix.js';

const isSent = (entries, { name }, normalize = (text) => text) =>
  entries.some((entry) => entry.enabled !== false && normalize(entry.name || '') === normalize(name));

// What a request has once what it lacks (`proposeContractFix`) is added to it. All it already has stays.
const requestWithAdditions = (item, { added }) => {
  const { method, url, params = [], headers = [], body } = (item.draft || item).request;
  const query = added.query.filter((param) => !isSent(params.filter(({ type }) => type === 'query'), param));
  const [address, fragment] = splitOnFirst(url, '#');
  const pairs = query.map(({ name, value }) => `${name}=${String(value ?? '').replace(/[&#]/g, encodeURIComponent)}`).join('&');
  const separator = !address.includes('?') ? '?' : /[?&]$/.test(address) ? '' : '&';
  const newUrl = pairs ? `${address}${separator}${pairs}${fragment === undefined ? '' : `#${fragment}`}` : url;
  return {
    ...requestWithFix(item, { method, url: newUrl, params: [] }),
    headers: [...headers, ...added.headers.filter((header) => !isSent(headers, header, (name) => name.toLowerCase()))],
    body: bodyWithAdditions(body, added)
  };
};

/**
 * The method, URL and parameters a request has once a fix (`proposeDriftFix`) is applied to it, over its unsaved
 * changes when it has them. Each parameter keeps its value and description; a path parameter that took a new
 * name brings them along. A fix with `added` also gives the headers and the body. The preview and the change itself both come from here, so they cannot differ.
 */
export const requestWithFix = (item, fix) => {
  if (fix.added) return requestWithAdditions(item, fix);
  const current = (item.draft || item).request;
  const currentParams = current.params || [];
  const { method, url } = fix;
  if (url === current.url) return { method, url, params: currentParams };

  const [address, query] = splitOnFirst(url, '?');
  let queryParams = currentParams.filter((param) => param.type === 'query');
  if (query !== splitOnFirst(current.url, '?')[1]) {
    const unused = queryParams.filter((param) => param.enabled);
    const fromUrl = parseQueryParams(query).map(({ name, value }) => {
      const at = unused.findIndex((param) => param.name === name);
      const existing = at === -1 ? { uid: uuid() } : unused.splice(at, 1)[0];
      return { ...existing, name, value, type: 'query', enabled: true };
    });
    queryParams = [...fromUrl, ...queryParams.filter((param) => !param.enabled)];
  }

  // A draft may have dropped the parameter; the saved request still knows its value.
  const known = [...currentParams, ...(item.request.params || [])].filter((param) => param.type === 'path');
  const usedUids = new Set();
  const pathParams = parsePathParams(address).map(({ name }) => {
    const from = fix.params.find((param) => param.to === name)?.from || name;
    const existing = known.find((param) => param.name === from);
    const uid = existing && !usedUids.has(existing.uid) ? existing.uid : uuid();
    usedUids.add(uid);
    return { value: '', ...existing, uid, name, type: 'path', enabled: true };
  });
  return { method, url, params: [...queryParams, ...pathParams] };
};
