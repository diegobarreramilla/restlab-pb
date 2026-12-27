import { findDescriptionDrift } from '@usebruno/common';
import { parseQueryParams } from '@usebruno/common/utils';
import { uuid } from 'utils/common';
import { bodyWithAdditions } from 'utils/contract-fix';
import { parsePathParams, splitOnFirst } from 'utils/url';

/**
 * Where the requests of a collection and the routes of its linked project no longer agree. `project` is
 * what the main process read from the project folder (`useProjectRoutes`); without routes there is nothing
 * to compare, so nothing is reported.
 */
export const findCodeDrift = (project, items, root) => (project?.spec ? findDescriptionDrift(project.spec, items, root) : []);

const MAX_COMPARED_BODY = 500000;

// Names say what is sent; the values of forms and headers say nothing to the comparison.
const namesOf = (entries) => (Array.isArray(entries) ? entries : []).map(({ name, type, enabled }) => ({ name, type, enabled }));

const sentPartOf = (request) => request && {
  headers: namesOf(request.headers),
  ...(request.auth?.apikey?.key && { auth: { apikey: { key: request.auth.apikey.key } } }),
  ...(request.script?.req && { script: { req: request.script.req } })
};

const bodyPartOf = (body) => ({
  mode: body?.mode,
  ...(body?.mode === 'json' && typeof body.json === 'string' && body.json.length <= MAX_COMPARED_BODY && { json: body.json }),
  ...(['formUrlEncoded', 'multipartForm'].includes(body?.mode) && { [body.mode]: namesOf(body[body.mode]) })
});

/** Whether the project has a description of its own, which knows what each route takes and not only its path. */
export const describesRequests = (project) => Boolean(project?.spec) && project.spec['x-restlab-generated'] !== true;

/**
 * What the comparison reads of a collection tree: its folders and the saved method and URL of each request and,
 * `withContents`, what it sends. Responses, drafts and everything else change often and say nothing about the routes.
 */
export const savedRequestsOf = (items, { withContents = false } = {}) => (items || []).map((item) => {
  if (item?.type === 'folder') {
    const settings = withContents && item.root?.request ? { root: { request: sentPartOf(item.root.request) } } : {};
    return { type: 'folder', name: item.name, items: savedRequestsOf(item.items, { withContents }), ...settings };
  }
  if (item?.type !== 'http-request' || item.isTransient) return null;
  const contents = withContents ? { params: namesOf(item.request?.params), ...sentPartOf(item.request), body: bodyPartOf(item.request?.body) } : {};
  return { uid: item.uid, name: item.name, type: item.type, request: { method: item.request?.method, url: item.request?.url, ...contents } };
}).filter(Boolean);

/** The part of the collection's own settings that goes with every request. */
export const savedSettingsOf = (collection) => (collection.root?.request ? { request: sentPartOf(collection.root.request) } : undefined);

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
