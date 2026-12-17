import path, { normalizePath } from 'utils/common/path';

/**
 * The key a file attached to a multipart form is sent under, for a row whose key is still empty. In order:
 * the file field the API description declares for this request, the key the collection's other requests
 * already send files under, and the file's own name. The key stays editable; this only saves typing it.
 */

const fileFieldsOf = (multipartForm) =>
  (multipartForm || []).filter((field) => field.type === 'file' && field.name).map((field) => field.name);

const collectRequests = (items, out = []) => {
  for (const item of items || []) {
    if (item.type === 'folder') collectRequests(item.items, out);
    else if (item.type === 'http-request') out.push(item);
  }
  return out;
};

// The keys other requests send files under, the most used first; equal counts keep the collection's order.
const collectionFileKeys = (items, skipUid) => {
  const counts = new Map();
  for (const item of collectRequests(items)) {
    if (item.uid === skipUid) continue;
    const body = (item.draft?.request || item.request)?.body;
    for (const name of fileFieldsOf(body?.multipartForm)) counts.set(name, (counts.get(name) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name);
};

const fileStem = (filePath) => {
  const base = path.basename(normalizePath(String(filePath || '')));
  const extension = path.extname(base);
  return (extension && extension !== base ? base.slice(0, -extension.length) : base).trim();
};

/**
 * @param {object} options
 * @param {object|null} options.routeRequest the request the API description gives for this request's route
 * @param {object[]} options.formFields the rows of the form being edited
 * @param {object[]} options.collectionItems the collection's items, to learn from its other requests
 * @param {string} options.itemUid the request being edited, left out of what the collection teaches
 * @param {string} options.filePath the first file chosen
 * @returns {string}
 */
export const suggestFileFieldName = ({ routeRequest, formFields, collectionItems, itemUid, filePath }) => {
  const taken = new Set((formFields || []).map((field) => field.name).filter(Boolean));
  const free = (names) => names.find((name) => !taken.has(name));

  return free(fileFieldsOf(routeRequest?.body?.multipartForm))
    || free(collectionFileKeys(collectionItems, itemUid))
    || fileStem(filePath)
    || 'file';
};
