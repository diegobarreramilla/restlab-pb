import type { Item as RoutejayItem } from '@routejay/schema-types/collection/item';
import type { GrpcRequest as RoutejayGrpcRequest } from '@routejay/schema-types/requests/grpc';
import type { GrpcRequest, GrpcMetadata, GrpcMessageVariant } from '@opencollection/types/requests/grpc';
import type { KeyValue as RoutejayKeyValue } from '@routejay/schema-types/common/key-value';
import { toRoutejayAuth } from '../common/auth';
import { toRoutejayVariables } from '../common/variables';
import { toRoutejayScripts } from '../common/scripts';
import { toRoutejayAssertions } from '../common/assertions';
import { isNonEmptyString, uuid, ensureString } from '../../../utils';

const toRoutejayGrpcMetadata = (metadata: GrpcMetadata[] | null | undefined): RoutejayKeyValue[] | undefined => {
  if (!metadata?.length) {
    return undefined;
  }

  const routejayMetadata = metadata.map((meta: GrpcMetadata): RoutejayKeyValue => {
    const routejayMeta: RoutejayKeyValue = {
      uid: uuid(),
      name: ensureString(meta.name),
      value: ensureString(meta.value),
      enabled: meta.disabled !== true
    };

    if (meta.description) {
      const desc = typeof meta.description === 'string' ? meta.description : (meta.description as any)?.content || '';
      if (desc.trim().length) {
        routejayMeta.description = desc;
      }
    }

    return routejayMeta;
  });

  return routejayMetadata.length ? routejayMetadata : undefined;
};

const parseGrpcRequest = (ocRequest: GrpcRequest): RoutejayItem => {
  const info = ocRequest.info;
  const grpc = ocRequest.grpc;
  const runtime = ocRequest.runtime;

  const routejayRequest: RoutejayGrpcRequest = {
    url: ensureString(grpc?.url),
    method: ensureString(grpc?.method),
    methodType: grpc?.methodType || '',
    protoPath: grpc?.protoFilePath || null,
    headers: toRoutejayGrpcMetadata(grpc?.metadata) || [],
    auth: toRoutejayAuth(grpc?.auth),
    body: {
      mode: 'grpc',
      grpc: []
    },
    script: {
      beforeCallStart: null,
      beforeMessageSend: null,
      afterMessageReceive: null,
      afterCallEnd: null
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
  const rawMessage = grpc?.message;
  if (Array.isArray(rawMessage)) {
    routejayRequest.body.grpc = (rawMessage as GrpcMessageVariant[]).map(({ title, message }, index) => ({
      name: title || `message ${index + 1}`,
      content: ensureString(message)
    }));
  } else if (isNonEmptyString(rawMessage)) {
    routejayRequest.body.grpc = [{
      name: '',
      content: rawMessage as string
    }];
  }

  // scripts
  const scripts = toRoutejayScripts(runtime?.scripts);
  if (scripts?.script && routejayRequest.script) {
    if (scripts.script.beforeCallStart) {
      routejayRequest.script.beforeCallStart = scripts.script.beforeCallStart;
    }
    if (scripts.script.beforeMessageSend) {
      routejayRequest.script.beforeMessageSend = scripts.script.beforeMessageSend;
    }
    if (scripts.script.afterMessageReceive) {
      routejayRequest.script.afterMessageReceive = scripts.script.afterMessageReceive;
    }
    if (scripts.script.afterCallEnd) {
      routejayRequest.script.afterCallEnd = scripts.script.afterCallEnd;
    }
  }
  if (scripts?.tests) {
    routejayRequest.tests = scripts.tests;
  }

  // variables
  const variables = toRoutejayVariables(runtime?.variables);
  routejayRequest.vars = variables;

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
    type: 'grpc-request',
    seq: info?.seq || 1,
    name: ensureString(info?.name, 'Untitled Request'),
    tags: info?.tags || [],
    request: routejayRequest,
    settings: {},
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

export default parseGrpcRequest;
