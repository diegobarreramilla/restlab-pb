import { readPastedRequest } from '@usebruno/converters';
import { getRequestFromCurlCommand } from 'utils/curl';
import { isJsonLikeContentType, isXmlLikeContentType } from 'utils/curl/content-type';
import { prettifyJsonString } from 'utils/common/index';

const CURL = /^\s*curl\s/i;

export const isCurlCommand = (text) => CURL.test(text);

const emptyBody = () => ({ mode: 'none', json: null, text: null, xml: null, sparql: null, multipartForm: null, formUrlEncoded: null, graphql: null, file: null });

const isJson = (text) => {
  try {
    return typeof JSON.parse(text) === 'object';
  } catch {
    return false;
  }
};

const readGraphql = (text) => {
  try {
    const { query, variables } = JSON.parse(text);
    if (typeof query !== 'string') return null;
    return { query, variables: typeof variables === 'string' ? variables : JSON.stringify(variables ?? {}, null, 2) };
  } catch {
    return null;
  }
};

const bodyOf = ({ headers, data }, requestType) => {
  const body = emptyBody();
  if (!data?.length) return body;
  if (Array.isArray(data)) {
    // The path of a file is not in the text, so the field waits for one
    return { ...body, mode: 'multipartForm', multipartForm: data.map((field) => (field.type === 'file' ? { ...field, value: [] } : field)) };
  }

  const contentType = headers.find(({ name }) => name.toLowerCase() === 'content-type')?.value || '';
  const graphql = requestType === 'graphql-request' && readGraphql(data);
  if (graphql) return { ...body, mode: 'graphql', graphql };
  if (/x-www-form-urlencoded/i.test(contentType)) {
    return { ...body, mode: 'formUrlEncoded', formUrlEncoded: [...new URLSearchParams(data)].map(([name, value]) => ({ name, value, enabled: true })) };
  }
  if (/ndjson/i.test(contentType)) return { ...body, mode: 'text', text: data };
  if (isJsonLikeContentType(contentType) || (!contentType && isJson(data))) return { ...body, mode: 'json', json: prettifyJsonString(data) };
  if (isXmlLikeContentType(contentType)) return { ...body, mode: 'xml', xml: data };
  return { ...body, mode: 'text', text: data };
};

// A line of a log only has the path: the server is the one the request already points to
const withServerOf = (url, currentUrl) => {
  const [server] = /^(\{\{[^{}]+\}\}|https?:\/\/[^/?#]+)/.exec(currentUrl || '') || [];
  return server && url.startsWith('/') ? server + url : url;
};

/**
 * The request in a text copied from somewhere else: a cURL command, a `fetch` call, a raw HTTP message, an entry
 * of a browser recording or a line of a log. Null when the text holds none.
 */
export const getPastedRequest = (text, { requestType = 'http-request', currentUrl = '' } = {}) => {
  if (isCurlCommand(text)) return getRequestFromCurlCommand(text, requestType);
  const request = readPastedRequest(text);
  if (!request) return null;
  return {
    url: withServerOf(request.url, currentUrl),
    method: request.method,
    headers: request.headers.map((header) => ({ ...header, enabled: true })),
    body: bodyOf(request, requestType)
  };
};
