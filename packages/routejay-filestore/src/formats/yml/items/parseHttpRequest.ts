import type { Item as RoutejayItem, HttpItemSettings as RoutejayHttpItemSettings } from '@routejay/schema-types/collection/item';
import type { HttpRequest as RoutejayHttpRequest } from '@routejay/schema-types/requests/http';
import type { HttpRequest, HttpRequestBody } from '@opencollection/types/requests/http';
import { toRoutejayAuth } from '../common/auth';
import { toRoutejayHttpHeaders } from '../common/headers';
import { toRoutejayParams } from '../common/params';
import { toRoutejayBody } from '../common/body';
import { toRoutejayVariables } from '../common/variables';
import { toRoutejayPostResponseVariables } from '../common/actions';
import { toRoutejayScripts } from '../common/scripts';
import { toRoutejayAssertions } from '../common/assertions';
import { toRoutejayApp } from '../common/app';
import { normalizeOmitHeaders } from '../common/omit-headers';
import { uuid, ensureString } from '../../../utils';
import { utils } from '@routejay/common';
const { toBool, toMaxRedirects } = utils;

const parseHttpRequest = (ocRequest: HttpRequest): RoutejayItem => {
  const info = ocRequest.info;
  const http = ocRequest.http;
  const runtime = ocRequest.runtime;

  const routejayRequest: RoutejayHttpRequest = {
    url: ensureString(http?.url),
    method: ensureString(http?.method, 'GET'),
    headers: toRoutejayHttpHeaders(http?.headers) || [],
    params: toRoutejayParams(http?.params) || [],
    auth: toRoutejayAuth(http?.auth),
    body: toRoutejayBody(http?.body as HttpRequestBody) || {
      mode: 'none',
      json: null,
      text: null,
      xml: null,
      sparql: null,
      formUrlEncoded: [],
      multipartForm: [],
      graphql: null,
      file: []
    },
    script: {
      req: null,
      res: null
    },
    vars: {
      req: [],
      res: []
    },
    assertions: [],
    tests: null,
    docs: null
  };

  // scripts
  const scripts = toRoutejayScripts(runtime?.scripts);
  if (scripts?.script && routejayRequest.script) {
    if (scripts.script.req) {
      routejayRequest.script.req = scripts.script.req;
    }
    if (scripts.script.res) {
      routejayRequest.script.res = scripts.script.res;
    }
  }
  if (scripts?.tests) {
    routejayRequest.tests = scripts.tests;
  }

  // variables (pre-request from variables, post-response from actions)
  const variables = toRoutejayVariables(runtime?.variables);
  const postResponseVars = toRoutejayPostResponseVariables(runtime?.actions);
  routejayRequest.vars = {
    req: variables.req,
    res: postResponseVars
  };

  // assertions
  const assertions = toRoutejayAssertions(runtime?.assertions);
  if (assertions) {
    routejayRequest.assertions = assertions;
  }

  // docs
  if (ocRequest.docs) {
    routejayRequest.docs = ocRequest.docs;
  }

  // app
  const app = toRoutejayApp((ocRequest as any).app);

  // routejay item
  const routejayItem: RoutejayItem = {
    uid: uuid(),
    type: 'http-request',
    seq: info?.seq || 1,
    name: ensureString(info?.name, 'Untitled Request'),
    tags: info?.tags || [],
    request: routejayRequest,
    settings: null,
    app,
    fileContent: null,
    root: null,
    items: [],
    examples: [],
    filename: null,
    pathname: null
  };

  // description
  if (info?.description) {
    const desc = typeof info.description === 'string' ? info.description : (info.description as any)?.content || '';
    if (desc.trim().length) {
      routejayItem.description = desc;
    }
  }

  // settings
  if (ocRequest.settings) {
    const settings: RoutejayHttpItemSettings = {};

    settings.encodeUrl = toBool(ocRequest.settings.encodeUrl, true);

    if (typeof ocRequest.settings.timeout === 'number') {
      settings.timeout = ocRequest.settings.timeout;
    } else if (ocRequest.settings.timeout === 'inherit') {
      settings.timeout = 'inherit';
    } else {
      settings.timeout = 0;
    }

    settings.followRedirects = toBool(ocRequest.settings.followRedirects, true);
    settings.maxRedirects = toMaxRedirects(ocRequest.settings.maxRedirects);
    settings.forwardAuthorizationHeader = toBool(ocRequest.settings.forwardAuthorizationHeader, true);

    const omitHeaders = normalizeOmitHeaders(ocRequest.settings.omitHeaders);
    if (omitHeaders) {
      settings.omitHeaders = omitHeaders;
    }

    routejayItem.settings = settings;
  }

  // examples
  if (ocRequest.examples?.length) {
    routejayItem.examples = ocRequest.examples.map((example) => {
      const routejayExample: any = {
        uid: uuid(),
        itemUid: uuid(),
        name: ensureString(example.name, 'Untitled Example'),
        type: 'http-request',
        request: null,
        response: null
      };

      if (example.description) {
        if (typeof example.description === 'string' && example.description.trim().length) {
          routejayExample.description = example.description;
        } else if (typeof example.description === 'object' && example.description.content?.trim().length) {
          routejayExample.description = example.description.content;
        }
      }

      if (example.request) {
        routejayExample.request = {
          url: ensureString(example.request.url),
          method: ensureString(example.request.method, 'GET'),
          headers: toRoutejayHttpHeaders(example.request.headers) || [],
          params: toRoutejayParams(example.request.params) || [],
          body: toRoutejayBody(example.request.body) || {
            mode: 'none',
            json: null,
            text: null,
            xml: null,
            sparql: null,
            formUrlEncoded: null,
            multipartForm: null,
            graphql: null,
            file: null
          }
        };
      }

      if (example.response) {
        routejayExample.response = {
          status: typeof example.response.status === 'number' ? example.response.status
            : example.response.status !== undefined ? Number(example.response.status) : null,
          statusText: example.response.statusText || null,
          headers: toRoutejayHttpHeaders(example.response.headers) || [],
          body: null
        };

        if (example.response.body) {
          routejayExample.response.body = {
            type: example.response.body.type || 'text',
            content: example.response.body.data || ''
          };
        }
      }

      return routejayExample;
    });
  }

  return routejayItem;
};

export default parseHttpRequest;
