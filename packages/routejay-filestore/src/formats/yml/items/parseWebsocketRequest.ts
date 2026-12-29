import type { Item as RoutejayItem } from '@routejay/schema-types/collection/item';
import type { WebSocketRequest as RoutejayWebSocketRequest } from '@routejay/schema-types/requests/websocket';
import type { WebSocketRequest, WebSocketMessage, WebSocketMessageVariant } from '@opencollection/types/requests/websocket';
import { toRoutejayAuth } from '../common/auth';
import { toRoutejayHttpHeaders } from '../common/headers';
import { toRoutejayVariables } from '../common/variables';
import { toRoutejayScripts } from '../common/scripts';
import { uuid, ensureString } from '../../../utils';

const parseWebsocketRequest = (ocRequest: WebSocketRequest): RoutejayItem => {
  const info = ocRequest.info;
  const websocket = ocRequest.websocket;
  const runtime = ocRequest.runtime;

  const routejayRequest: RoutejayWebSocketRequest = {
    url: ensureString(websocket?.url),
    headers: toRoutejayHttpHeaders(websocket?.headers) || [],
    auth: toRoutejayAuth(websocket?.auth),
    body: {
      mode: 'ws',
      ws: []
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

  // message
  if (websocket?.message) {
    if (Array.isArray(websocket.message)) {
      // multiple messages: WebSocketMessageVariant[]
      const variants = websocket.message as WebSocketMessageVariant[];
      routejayRequest.body.ws = variants.map((variant, index) => ({
        name: variant.title || `message ${index + 1}`,
        type: variant.message?.type || 'text',
        content: ensureString(variant.message?.data),
        selected: variant.selected || false
      }));
    } else {
      // single message uses flat WebSocketMessage
      const message = websocket.message as WebSocketMessage;
      const messageData = ensureString(message.data);
      if (messageData.trim().length) {
        routejayRequest.body.ws = [{
          name: '',
          type: message.type || 'text',
          content: messageData
        }];
      }
    }
  }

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

  // variables
  const variables = toRoutejayVariables(runtime?.variables);
  routejayRequest.vars = variables;

  // docs
  if (ocRequest.docs) {
    routejayRequest.docs = ocRequest.docs;
  }

  // settings
  const wsSettings: Record<string, number> = {
    timeout: 0,
    keepAliveInterval: 0
  };

  if (ocRequest.settings) {
    if (typeof ocRequest.settings.timeout === 'number') {
      wsSettings.timeout = ocRequest.settings.timeout;
    }
    if (typeof ocRequest.settings.keepAliveInterval === 'number') {
      wsSettings.keepAliveInterval = ocRequest.settings.keepAliveInterval;
    }
  }

  // routejay item
  const routejayItem: RoutejayItem = {
    uid: uuid(),
    type: 'ws-request',
    seq: info?.seq || 1,
    name: ensureString(info?.name, 'Untitled Request'),
    tags: info?.tags || [],
    request: routejayRequest,
    settings: wsSettings as any,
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

  return routejayItem;
};

export default parseWebsocketRequest;
