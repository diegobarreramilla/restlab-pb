import type { Script as OpenCollectionScript, Scripts } from '@opencollection/types/common/scripts';
import type { FolderRequest as RoutejayFolderRequest } from '@routejay/schema-types/collection/folder';
import type { HttpRequest as RoutejayHttpRequest } from '@routejay/schema-types/requests/http';
import type { WebSocketRequest as RoutejayWebSocketRequest } from '@routejay/schema-types/requests/websocket';
import type { GrpcRequest as RoutejayGrpcRequest } from '@routejay/schema-types/requests/grpc';
import type { RoutejayScript } from '../types';

export const toOpenCollectionScripts = (request: RoutejayFolderRequest | RoutejayHttpRequest | RoutejayWebSocketRequest | RoutejayGrpcRequest | null | undefined, allowedKeys: string[]): Scripts | undefined => {
  const ocScripts: Scripts = [];
  const script = request?.script as RoutejayScript | null | undefined;

  const pushScript = (key: keyof RoutejayScript, type: OpenCollectionScript['type'], code: string | null | undefined) => {
    if (!allowedKeys.includes(key)) {
      return;
    }
    if (!code?.trim().length) {
      return;
    }
    ocScripts.push({ type, code });
  };

  pushScript('req', 'before-request', script?.req);
  pushScript('res', 'after-response', script?.res);
  pushScript('beforeCallStart', 'grpc:before-call-start', script?.beforeCallStart);
  pushScript('beforeMessageSend', 'grpc:before-message-send', script?.beforeMessageSend);
  pushScript('afterMessageReceive', 'grpc:after-message-receive', script?.afterMessageReceive);
  pushScript('afterCallEnd', 'grpc:after-call-end', script?.afterCallEnd);

  if (request?.tests?.trim().length) {
    ocScripts.push({
      type: 'tests',
      code: request.tests
    });
  }

  return ocScripts.length > 0 ? ocScripts : undefined;
};

export const fromOpenCollectionScripts = (scripts: Scripts | null | undefined, allowedKeys: string[]): {
  script?: RoutejayScript;
  tests?: string | null;
} | undefined => {
  if (!scripts || !Array.isArray(scripts) || scripts.length === 0) {
    return undefined;
  }

  const routejayScripts: {
    script?: RoutejayScript;
    tests?: string | null;
  } = {};

  const setScript = (key: keyof RoutejayScript, code: string) => {
    if (!allowedKeys.includes(key)) {
      return;
    }
    if (!routejayScripts.script) {
      routejayScripts.script = {};
    }
    routejayScripts.script[key] = code;
  };

  for (const script of scripts) {
    if (!script.code) {
      continue;
    }

    switch (script.type) {
      case 'before-request':
        setScript('req', script.code);
        break;
      case 'after-response':
        setScript('res', script.code);
        break;
      case 'grpc:before-call-start':
        setScript('beforeCallStart', script.code);
        break;
      case 'grpc:before-message-send':
        setScript('beforeMessageSend', script.code);
        break;
      case 'grpc:after-message-receive':
        setScript('afterMessageReceive', script.code);
        break;
      case 'grpc:after-call-end':
        setScript('afterCallEnd', script.code);
        break;
      case 'tests':
        routejayScripts.tests = script.code;
        break;
    }
  }

  return Object.keys(routejayScripts).length > 0 ? routejayScripts : undefined;
};
