import mime from 'mime-types';
import { uuid } from '../../common';
import { ensureString } from './values';
import { toRoutejayFormUrlEncoded, toRoutejayMultipartForm } from './key-values';

export const emptyBody = () => ({
  mode: 'none',
  json: null,
  text: null,
  xml: null,
  formUrlEncoded: [],
  multipartForm: [],
  file: []
});

// Postman's file body has no content type; unknown extensions fall back to application/octet-stream (RFC 2046 §4.5.1).
const inferBinaryContentType = (filePath) => mime.lookup(filePath || '') || 'application/octet-stream';

// Routejay has no html or javascript body modes, so they import as text.
export const toRoutejayRawBody = (language, content) => {
  if (language === 'json') return { ...emptyBody(), mode: 'json', json: content };
  if (language === 'xml') return { ...emptyBody(), mode: 'xml', xml: content };
  return { ...emptyBody(), mode: 'text', text: content };
};

export const toRoutejayMultipartBody = (fields) => ({
  ...emptyBody(),
  mode: 'multipartForm',
  multipartForm: toRoutejayMultipartForm(fields)
});

export const toRoutejayFormUrlEncodedBody = (fields) => ({
  ...emptyBody(),
  mode: 'formUrlEncoded',
  formUrlEncoded: toRoutejayFormUrlEncoded(fields)
});

export const toRoutejayFileBody = (src) => {
  const filePath = ensureString(src);
  return {
    ...emptyBody(),
    mode: 'file',
    file: [{
      uid: uuid(),
      selected: true,
      filePath,
      contentType: inferBinaryContentType(filePath)
    }]
  };
};
