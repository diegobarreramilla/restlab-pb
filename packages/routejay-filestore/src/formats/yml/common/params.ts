import type { HttpRequestParam as RoutejayHttpRequestParam } from '@routejay/schema-types/requests/http';
import type { HttpRequestParam } from '@opencollection/types/requests/http';
import { uuid, ensureString } from '../../../utils';

export const toOpenCollectionParams = (params: RoutejayHttpRequestParam[] | null | undefined): HttpRequestParam[] | undefined => {
  if (!params?.length) {
    return undefined;
  }

  const ocParams = params.map((param: RoutejayHttpRequestParam): HttpRequestParam => {
    const ocParam: HttpRequestParam = {
      name: param.name || '',
      value: param.value || '',
      type: param.type
    };

    if (param?.description?.trim().length) {
      ocParam.description = param.description;
    }

    if (param.enabled === false) {
      ocParam.disabled = true;
    }

    return ocParam;
  });

  return ocParams.length ? ocParams : undefined;
};

export const toRoutejayParams = (params: HttpRequestParam[] | null | undefined): RoutejayHttpRequestParam[] | undefined => {
  if (!params?.length) {
    return undefined;
  }

  const routejayParams = params.map((param: HttpRequestParam): RoutejayHttpRequestParam => {
    const routejayParam: RoutejayHttpRequestParam = {
      uid: uuid(),
      name: ensureString(param.name),
      value: ensureString(param.value),
      type: param.type,
      enabled: param.disabled !== true
    };

    if (param.description) {
      if (typeof param.description === 'string' && param.description.trim().length) {
        routejayParam.description = param.description;
      } else if (typeof param.description === 'object' && param.description.content?.trim().length) {
        routejayParam.description = param.description.content;
      }
    }

    return routejayParam;
  });

  return routejayParams.length ? routejayParams : undefined;
};
