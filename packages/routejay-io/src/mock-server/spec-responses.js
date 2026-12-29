import { randomUUID } from 'crypto';
import { schemaToExample, dereference } from './example-generator';

const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options'];

const convertOpenApiPath = (path) => {
  let converted = (path || '/').replace(/{([^}]+)}/g, ':$1').replace(/\/+/g, '/');
  if (!converted.startsWith('/')) {
    converted = `/${converted}`;
  }
  if (converted.length > 1 && converted.endsWith('/')) {
    converted = converted.slice(0, -1);
  }

  return converted;
};

const PREFERRED_MEDIA_TYPES = ['application/json', 'text/plain', 'application/xml'];

const isJsonMediaType = (mediaType) => /[/+]json\b/i.test(mediaType || '');

const pickMediaType = (mediaTypes = []) => (
  PREFERRED_MEDIA_TYPES.find((mediaType) => mediaTypes.includes(mediaType)) || mediaTypes[0]
);

const pickSwagger2ResponseContent = (response, produces) => {
  const exampleMediaType = pickMediaType(Object.keys(response.examples || {}));
  const example = exampleMediaType ? response.examples[exampleMediaType] : undefined;
  if (example === undefined && !response.schema) {
    return null;
  }

  return { example, schema: response.schema, mediaType: exampleMediaType || pickMediaType(produces) };
};

const pickResponseContent = (response = {}, produces = []) => {
  const mediaType = pickMediaType(Object.keys(response.content || {}));
  if (mediaType) {
    return { ...response.content[mediaType], mediaType };
  }

  return pickSwagger2ResponseContent(response, produces);
};

const sortStatusCodes = (statusCodes = []) => (
  [...statusCodes].sort((a, b) => {
    const aNum = Number(a);
    const bNum = Number(b);

    if (!Number.isNaN(aNum) && !Number.isNaN(bNum)) {
      return aNum - bNum;
    }

    return String(a).localeCompare(String(b));
  })
);

// `2XX` stands for a whole family: it is served as its first code.
const toStatus = (statusCode) => {
  const family = /^([1-5])XX$/i.exec(statusCode);
  return family ? Number(`${family[1]}00`) : Number(statusCode) || 200;
};

// `default` describes every status that is not listed. It only becomes a route when nothing else is
// listed, so that no operation of the description is left without an answer.
const listOperationResponses = (responses, produces = [], spec = null) => {
  const declared = Object.keys(responses || {}).filter((code) => !code.startsWith('x-'));
  const listed = sortStatusCodes(declared.filter((code) => code !== 'default'));
  const statusCodes = listed.length ? listed : ['default'];

  return statusCodes.map((statusCode) => {
    const response = dereference(spec, responses?.[statusCode]) || {};

    return {
      status: toStatus(statusCode),
      statusText: response.description || '',
      content: pickResponseContent(response, produces),
      headers: response.headers || {}
    };
  });
};

const UNSUPPORTED_HEADERS = ['content-type', 'content-length', 'transfer-encoding', 'content-encoding', 'connection'];

const headerExample = (header, spec, generateFromSchema) => {
  if (header.example !== undefined) return header.example;

  const firstExample = dereference(spec, Object.values(header.examples || {})[0]);
  if (firstExample?.value !== undefined) return firstExample.value;

  // OpenAPI 2 writes the type in the header itself.
  const schema = header.schema || (header.type ? header : null);
  const declared = dereference(spec, schema) || {};
  const fixed = [declared.example, declared.default, declared.enum?.[0]].find((value) => value !== undefined);
  if (fixed !== undefined) return fixed;

  return generateFromSchema && schema ? schemaToExample(schema, spec) : undefined;
};

// A generated `Location` would send the caller to an address nobody chose, so it stays on this server.
const buildDeclaredHeaders = (headers, spec, generateFromSchema) => (
  Object.entries(headers)
    .filter(([name]) => !UNSUPPORTED_HEADERS.includes(name.toLowerCase()))
    .map(([name, rawHeader]) => {
      const isLocation = name.toLowerCase() === 'location';
      const header = dereference(spec, rawHeader) || {};
      const value = headerExample(header, spec, generateFromSchema && !isLocation) ?? (isLocation ? '/' : null);
      return { name, value };
    })
    .filter(({ value }) => value !== null && typeof value !== 'object')
    .map(({ name, value }) => ({ uid: randomUUID(), name, value: String(value), description: '', enabled: true }))
);

// The part of the address after the host, which every path of the description hangs from.
const basePathOf = (spec, pathItem, operation) => {
  if (typeof spec.basePath === 'string') {
    return spec.basePath;
  }

  const servers = [operation.servers, pathItem.servers, spec.servers].find((list) => Array.isArray(list) && list.length);
  const server = servers?.[0];
  if (typeof server?.url !== 'string') {
    return '';
  }

  const url = server.url.replace(/{([^}]+)}/g, (_, name) => server.variables?.[name]?.default ?? name);
  return url.replace(/^(?:[a-z][a-z0-9+.-]*:)?\/\/[^/?#]*/i, '').replace(/[?#].*$/, '');
};

const isJsonText = (text) => {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
};

// Strings stay as-is for text/XML media types. Under a JSON media type they must be valid
// JSON on the wire, so plain strings are encoded while strings that already hold JSON are kept.
const serializeExample = (example, mediaType) => {
  if (typeof example === 'string' && (!isJsonMediaType(mediaType) || isJsonText(example))) {
    return {
      type: isJsonMediaType(mediaType) ? 'json' : 'text',
      content: example
    };
  }

  return {
    type: 'json',
    content: JSON.stringify(example ?? {}, null, 2)
  };
};

const buildResponseBody = (content, spec, { generateFromSchema = false } = {}) => {
  if (content?.example !== undefined) {
    return serializeExample(content.example, content.mediaType);
  }

  if (content?.examples && typeof content.examples === 'object') {
    const firstExample = dereference(spec, Object.values(content.examples)[0]);
    if (firstExample?.value !== undefined) {
      return serializeExample(firstExample.value, content.mediaType);
    }
  }

  if (!content?.schema) {
    return {
      type: 'json',
      content: '{}'
    };
  }

  if (!generateFromSchema) {
    return {
      type: 'json',
      content: '{}'
    };
  }

  return serializeExample(schemaToExample(content.schema, spec), content.mediaType);
};

// A JSON body keeps a JSON-family media type (e.g. application/problem+json) but never takes a
// non-JSON one: schemas declared only as XML are still generated as JSON.
const buildResponseHeaders = (body, mediaType) => ([{
  uid: randomUUID(),
  name: 'Content-Type',
  value: body.type === 'json'
    ? (isJsonMediaType(mediaType) ? mediaType : 'application/json')
    : mediaType || 'text/plain',
  description: '',
  enabled: true
}]);

const buildMockResponseRecord = ({
  operation,
  method,
  routePath,
  pickedResponse,
  body,
  headers = [],
  statusSuffix = null
}) => {
  const baseName = operation.summary || operation.operationId || `${method.toUpperCase()} ${routePath}`;
  const statusLabel = pickedResponse.statusText
    ? `${pickedResponse.status} ${pickedResponse.statusText}`
    : String(pickedResponse.status);
  const name = statusSuffix === null
    ? baseName
    : `${baseName} (${statusLabel})`;

  return {
    name,
    description: operation.description || '',
    copiedFrom: {
      exampleName: null,
      requestPathname: 'openapi-spec'
    },
    request: {
      url: routePath,
      method: method.toUpperCase(),
      headers: [],
      params: [],
      body: {
        mode: 'none'
      }
    },
    response: {
      status: pickedResponse.status,
      statusText: pickedResponse.statusText || 'OK',
      headers: [...buildResponseHeaders(body, pickedResponse.content?.mediaType), ...headers],
      body
    },
    rules: {
      operator: 'AND',
      conditions: []
    }
  };
};

const buildMockResponsesFromSpec = (spec, options = {}) => {
  const responses = [];
  if (!spec?.paths) {
    return responses;
  }

  for (const [rawPath, rawPathItem] of Object.entries(spec.paths)) {
    const pathItem = dereference(spec, rawPathItem);

    for (const method of HTTP_METHODS) {
      const operation = pathItem?.[method];
      if (!operation) {
        continue;
      }

      const routePath = convertOpenApiPath(`${basePathOf(spec, pathItem, operation)}/${rawPath}`);
      const produces = [operation.produces, spec.produces].find(Array.isArray) || [];
      const operationResponses = listOperationResponses(operation.responses, produces, spec);
      const useStatusSuffix = operationResponses.length > 1;

      for (const pickedResponse of operationResponses) {
        const body = buildResponseBody(pickedResponse.content, spec, options);

        responses.push(buildMockResponseRecord({
          operation,
          method,
          routePath,
          pickedResponse,
          body,
          headers: buildDeclaredHeaders(pickedResponse.headers, spec, options.generateFromSchema),
          statusSuffix: useStatusSuffix ? pickedResponse.status : null
        }));
      }
    }
  }

  return responses;
};

export {
  buildMockResponsesFromSpec,
  convertOpenApiPath,
  listOperationResponses,
  buildResponseBody
};
