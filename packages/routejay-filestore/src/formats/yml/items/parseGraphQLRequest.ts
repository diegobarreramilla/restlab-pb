import type { Item as RoutejayItem, HttpItemSettings as RoutejayHttpItemSettings } from '@routejay/schema-types/collection/item';
import type { HttpRequest as RoutejayHttpRequest } from '@routejay/schema-types/requests/http';
import type { GraphQLRequest, GraphQLRequestSettings, GraphQLBody } from '@opencollection/types/requests/graphql';
import { toRoutejayAuth } from '../common/auth';
import { toRoutejayHttpHeaders } from '../common/headers';
import { toRoutejayParams } from '../common/params';
import { toRoutejayVariables } from '../common/variables';
import { toRoutejayPostResponseVariables } from '../common/actions';
import { toRoutejayScripts } from '../common/scripts';
import { toRoutejayAssertions } from '../common/assertions';
import { uuid, ensureString } from '../../../utils';
import { utils } from '@routejay/common';
const { toBool, toMaxRedirects } = utils;

const parseGraphQLRequest = (ocRequest: GraphQLRequest): RoutejayItem => {
  const info = ocRequest.info;
  const graphql = ocRequest.graphql;
  const runtime = ocRequest.runtime;

  const routejayRequest: RoutejayHttpRequest = {
    url: ensureString(graphql?.url),
    method: ensureString(graphql?.method, 'POST'),
    headers: toRoutejayHttpHeaders(graphql?.headers) || [],
    params: toRoutejayParams(graphql?.params) || [],
    auth: toRoutejayAuth(graphql?.auth),
    body: {
      mode: 'graphql',
      json: null,
      text: null,
      xml: null,
      sparql: null,
      formUrlEncoded: [],
      multipartForm: [],
      graphql: {
        query: (graphql?.body as GraphQLBody)?.query || '',
        variables: (graphql?.body as GraphQLBody)?.variables || ''
      },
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

  // routejay item
  const routejayItem: RoutejayItem = {
    uid: uuid(),
    type: 'graphql-request',
    seq: info?.seq || 1,
    name: ensureString(info?.name, 'Untitled Request'),
    tags: info?.tags || [],
    request: routejayRequest,
    settings: null,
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

    routejayItem.settings = settings;
  }

  return routejayItem;
};

export default parseGraphQLRequest;
