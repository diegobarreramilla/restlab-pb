import type { FolderRequest as RoutejayFolderRequest } from '@routejay/schema-types/collection/folder';
import type { KeyValue as RoutejayKeyValue } from '@routejay/schema-types/common/key-value';
import type { HttpRequestHeader, HttpResponseHeader } from '@opencollection/types/requests/http';
import { uuid, ensureString } from '../../../utils';

export const toOpenCollectionHttpHeaders = (headers: RoutejayFolderRequest['headers']): HttpRequestHeader[] | undefined => {
  if (!headers?.length) {
    return undefined;
  }

  const ocHeaders = headers.map((header: RoutejayKeyValue): HttpRequestHeader => {
    const httpHeader: HttpRequestHeader = {
      name: header.name || '',
      value: header.value || ''
    };
    if (header?.description?.trim().length) {
      httpHeader.description = header.description;
    }
    if (header.enabled === false) {
      httpHeader.disabled = true;
    }
    return httpHeader;
  });

  return ocHeaders.length ? ocHeaders : undefined;
};

export const toOpenCollectionResponseHeaders = (headers: RoutejayFolderRequest['headers']): HttpResponseHeader[] | undefined => {
  if (!headers?.length) {
    return undefined;
  }

  const ocHeaders = headers.map((header: RoutejayKeyValue): HttpResponseHeader => ({
    name: header.name || '',
    value: header.value || ''
  }));

  return ocHeaders.length ? ocHeaders : undefined;
};

export const toRoutejayHttpHeaders = (headers: HttpRequestHeader[] | HttpResponseHeader[] | null | undefined): RoutejayKeyValue[] | undefined => {
  if (!headers?.length) {
    return undefined;
  }

  const routejayHeaders = headers.map((header): RoutejayKeyValue => {
    const routejayHeader: RoutejayKeyValue = {
      uid: uuid(),
      name: ensureString(header.name),
      value: ensureString(header.value),
      enabled: ('disabled' in header) ? header.disabled !== true : true
    };

    if ('description' in header && header.description) {
      routejayHeader.description = typeof header.description === 'string' ? header.description : (header.description as any)?.content || '';
    }

    return routejayHeader;
  });

  return routejayHeaders.length ? routejayHeaders : undefined;
};
