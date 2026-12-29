import { findDescriptionDrift } from '@routejay/common';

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
export const describesRequests = (project) => Boolean(project?.spec) && project.spec['x-routejay-generated'] !== true;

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

export { requestWithFix } from '@routejay/converters';
