import { APP_NAME } from 'utils/branding';
import i18n from 'src/i18n';
// Serializes a SwaggerUI fetch body for transport across the renderer ↔ main
// IPC bridge in `renderer:swagger-fetch`. Only types that survive Electron's
// structured-clone serialization (and that our axios bridge knows how to send
// as an HTTP body) are supported. Multipart / binary types throw so the user
// gets a clear message in the SwaggerUI response panel instead of a silent
// failure.

const detectBodyType = (body) => {
  if (body == null) return 'null';
  if (typeof body === 'string') return 'string';
  if (typeof FormData !== 'undefined' && body instanceof FormData) return 'FormData';
  if (typeof File !== 'undefined' && body instanceof File) return 'File';
  if (typeof Blob !== 'undefined' && body instanceof Blob) return 'Blob';
  if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) return 'URLSearchParams';
  if (typeof ArrayBuffer !== 'undefined' && body instanceof ArrayBuffer) return 'ArrayBuffer';
  if (ArrayBuffer.isView && ArrayBuffer.isView(body)) return body.constructor?.name || 'TypedArray';
  if (typeof ReadableStream !== 'undefined' && body instanceof ReadableStream) return 'ReadableStream';
  return typeof body;
};

export const UNSUPPORTED_BODY_TYPE_CODE = 'UNSUPPORTED_BODY_TYPE';

// Mapping from Web API class name (the raw detected type) to the user-facing
// subject used in the error message. SwaggerUI itself supports these body
// types fine; the limitation is Routejay's renderer↔main IPC bridge, not Swagger.
const BODY_TYPE_LABEL_KEYS = {
  File: 'API_SPEC.BODY_FILE_UPLOAD',
  Blob: 'API_SPEC.BODY_BINARY_FILE_UPLOAD',
  FormData: 'API_SPEC.BODY_MULTIPART_FORM_DATA',
  ArrayBuffer: 'API_SPEC.BODY_BINARY_DATA',
  ReadableStream: 'API_SPEC.BODY_STREAMING_UPLOAD'
};

const mapBodyTypeToLabel = (typeName) => {
  if (BODY_TYPE_LABEL_KEYS[typeName]) return i18n.t(BODY_TYPE_LABEL_KEYS[typeName]);
  // TypedArrays (Uint8Array, Float32Array, etc.) share a label.
  if (typeof typeName === 'string' && typeName.endsWith('Array')) return i18n.t('API_SPEC.BODY_BINARY_DATA');
  return i18n.t('API_SPEC.BODY_THIS_TYPE');
};

export const UNSUPPORTED_BODY_MESSAGE = (typeName) =>
  i18n.t('API_SPEC.UNSUPPORTED_SWAGGER_BODY', { bodyType: mapBodyTypeToLabel(typeName), appName: APP_NAME });

// Build a TypeError that carries the detected type as a property so downstream
// catchers can branch on `err.code` / `err.bodyType` instead of regex-parsing
// the message. `err.bodyType` keeps the raw Web API class name for diagnostics;
// the user-visible message uses the friendly subject above.
const unsupportedBodyError = (typeName) => {
  const err = new TypeError(UNSUPPORTED_BODY_MESSAGE(typeName));
  err.code = UNSUPPORTED_BODY_TYPE_CODE;
  err.bodyType = typeName;
  return err;
};

export const serializeBody = (body) => {
  const typeName = detectBodyType(body);

  switch (typeName) {
    case 'null':
      return undefined;
    case 'string':
      return body;
    case 'URLSearchParams':
      return body.toString();
    case 'FormData':
    case 'File':
    case 'Blob':
    case 'ArrayBuffer':
    case 'ReadableStream':
      throw unsupportedBodyError(typeName);
    default:
      // TypedArrays land here (Uint8Array, etc.) — also unsupported by the bridge.
      if (ArrayBuffer.isView && ArrayBuffer.isView(body)) {
        throw unsupportedBodyError(typeName);
      }
      // Plain objects, numbers, booleans — pass through. SwaggerUI rarely sends
      // these as body directly (it stringifies JSON before fetch), but keep the
      // path open rather than rejecting unexpectedly.
      return body;
  }
};
