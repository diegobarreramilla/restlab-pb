const fs = require('fs');
const path = require('path');
const { DEFAULT_HTTP_ITEM_SETTINGS } = require('@routejay/common');
const { sanitizeName, validateName } = require('@routejay/common/utils');
const { parseRequest, stringifyRequest, stringifyFolder } = require('@routejay/filestore');

const MAX_SAME_NAME = 1000;
const EMPTY_BODY = { mode: 'none', json: null, text: null, xml: null, sparql: null, multipartForm: [], formUrlEncoded: [], file: [] };

// Names a collection gives another use: a request or a folder called so would not be read as one.
const RESERVED = {
  folder: ['environments', 'node_modules', '.git'],
  request: ['folder', 'collection', 'opencollection']
};

/**
 * Creates `name`, `name 1`, `name 2`… with the first that is free. `create` has to fail when its path is taken, a
 * link that leads somewhere else included, so nothing is ever written over or outside the collection.
 */
const createWithFreeName = (dirname, name, extension, reserved, create) => {
  for (let counter = 0; counter < MAX_SAME_NAME; counter++) {
    const candidate = counter ? `${name} ${counter}` : name;
    if (reserved.includes(candidate.toLowerCase())) continue;
    const pathname = path.join(dirname, `${candidate}${extension}`);
    try {
      create(pathname);
      return pathname;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
  throw new Error(`Too many files are named "${name}"`);
};

const codeOf = ({ script, tests, vars, assertions } = {}) => JSON.stringify([
  script?.req || '', script?.res || '', tests || '', vars?.req || [], vars?.res || [], assertions || []
].map((part) => (typeof part === 'string' ? part.trim() : part.map(({ name, value }) => [name, value]))));

/**
 * The text of a request's file, read back before it is used: what comes from a description may be anything, and
 * none of it may end up as a script, a test or a variable, nor change where the request is sent.
 */
const textOfRequest = (item, format) => {
  const text = stringifyRequest(item, { format });
  let read;
  try {
    read = parseRequest(text, { format });
  } catch (error) {
    throw new Error('its description has text that cannot be saved in a request');
  }
  const isSame = read.request.method.toUpperCase() === item.request.method.toUpperCase()
    && read.request.url === item.request.url
    && codeOf(read.request) === codeOf(item.request);
  if (!isSame) throw new Error('its description has text that would change the request');
  return text;
};

const createFolder = (collection, name, seq) => {
  const { pathname: root, format } = collection;
  const dirname = createWithFreeName(root, sanitizeName(name), '', RESERVED.folder, (pathname) => fs.mkdirSync(pathname));
  const text = stringifyFolder({ meta: { name, seq }, request: { auth: { mode: 'inherit' } } }, { format });
  fs.writeFileSync(path.join(dirname, `folder.${format}`), text, { flag: 'wx' });
  return dirname;
};

/**
 * Writes proposed requests (`proposeRequests`) to the collection, with the folders they need. One that cannot be
 * written does not stop the rest. Gives the files created and, of those that were not, the reason.
 */
const createRequests = (collection, server, requests) => {
  const { pathname: root, format } = collection;
  const places = new Map([['', { dirname: root, count: collection.items.length }]]);
  collection.items.filter(({ type }) => type === 'folder').forEach((folder) => {
    if (!places.has(folder.name)) places.set(folder.name, { dirname: folder.pathname, count: folder.items.length });
  });
  const placeOf = (folder) => {
    // A name that leaves nothing for a directory, such as "..", goes in the collection itself.
    if (!places.has(folder) && !validateName(sanitizeName(folder))) return places.get('');
    if (!places.has(folder)) {
      const top = places.get('');
      places.set(folder, { dirname: createFolder(collection, folder, top.count + 1), count: 0 });
      top.count++;
    }
    return places.get(folder);
  };

  const created = [];
  const failed = [];
  requests.forEach(({ name, filename, folder, request }) => {
    const { path: requestPath, body, ...rest } = request;
    try {
      const item = {
        type: 'http-request',
        name,
        seq: 1,
        request: { ...rest, url: `${server}${requestPath}`, body: body ?? EMPTY_BODY, vars: { req: [], res: [] }, assertions: [] },
        settings: { ...DEFAULT_HTTP_ITEM_SETTINGS }
      };
      // Checked first, so a request that cannot be saved leaves no empty folder behind.
      textOfRequest(item, format);
      const place = placeOf(folder);
      const text = textOfRequest({ ...item, seq: place.count + 1 }, format);
      const pathname = createWithFreeName(place.dirname, filename, `.${format}`, RESERVED.request, (file) => fs.writeFileSync(file, text, { flag: 'wx' }));
      place.count++;
      created.push(path.relative(root, pathname));
    } catch (error) {
      failed.push({ name, reason: error.message });
    }
  });
  return { created, failed };
};

/** Saves a request that already has a file. One that is a link is left alone: its target may be anywhere. */
const saveRequest = (pathname, item, format) => {
  if (!fs.lstatSync(pathname).isFile()) throw new Error(`${pathname} is a link, so it was not changed`);
  fs.writeFileSync(pathname, textOfRequest(item, format));
};

module.exports = { createRequests, saveRequest };
