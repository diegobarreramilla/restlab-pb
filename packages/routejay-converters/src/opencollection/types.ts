// OpenCollection types - main module
export type { OpenCollection, Extensions } from '@opencollection/types';

// OpenCollection collection/item types
export type { Item, Folder, FolderInfo } from '@opencollection/types/collection/item';

// OpenCollection HTTP request types
export type {
  HttpRequest,
  HttpRequestHeader,
  HttpResponseHeader,
  HttpRequestParam,
  HttpRequestBody,
  HttpRequestSettings,
  HttpRequestExample,
  HttpRequestExampleRequest,
  HttpRequestExampleResponse,
  HttpRequestExampleResponseBody,
  HttpRequestBodyVariant,
  HttpRequestInfo,
  HttpRequestDetails,
  HttpRequestRuntime,
  RawBody,
  FormUrlEncodedBody,
  FormUrlEncodedEntry,
  MultipartFormBody,
  MultipartFormEntry,
  FileBody,
  FileBodyVariant
} from '@opencollection/types/requests/http';

// OpenCollection GraphQL request types
export type {
  GraphQLRequest,
  GraphQLRequestSettings,
  GraphQLRequestInfo,
  GraphQLRequestDetails,
  GraphQLRequestRuntime,
  GraphQLBody,
  GraphQLBodyVariant
} from '@opencollection/types/requests/graphql';

// OpenCollection gRPC request types
export type {
  GrpcRequest,
  GrpcRequestInfo,
  GrpcRequestDetails,
  GrpcRequestRuntime,
  GrpcMetadata,
  GrpcMessage,
  GrpcMessageVariant,
  GrpcMessagePayload,
  GrpcMethodType
} from '@opencollection/types/requests/grpc';

// OpenCollection WebSocket request types
export type {
  WebSocketRequest,
  WebSocketRequestInfo,
  WebSocketRequestDetails,
  WebSocketRequestRuntime,
  WebSocketMessage,
  WebSocketMessageVariant,
  WebSocketPayload,
  WebSocketMessageType
} from '@opencollection/types/requests/websocket';

// OpenCollection config types
export type { Environment } from '@opencollection/types/config/environments';
export type { CollectionConfig } from '@opencollection/types/config/collection';
export type { Protobuf, ProtoFileItem, ProtoFileImportPath } from '@opencollection/types/config/protobuf';
export type { Proxy, ProxyConnectionConfig, ProxyConnectionAuth } from '@opencollection/types/config/proxy';
export type { ClientCertificate, PemCertificate, Pkcs12Certificate } from '@opencollection/types/config/certificates';

// OpenCollection common types
export type { RequestDefaults, RequestSettings } from '@opencollection/types/common/request-defaults';
export type { Documentation } from '@opencollection/types/common/documentation';
export type { Description } from '@opencollection/types/common/description';
export type { Info, Author } from '@opencollection/types/common/info';
export type {
  Variable,
  VariableValueVariant
} from '@opencollection/types/common/variables';
export type { Scripts } from '@opencollection/types/common/scripts';
export type { Assertion } from '@opencollection/types/common/assertions';
export type { Tag } from '@opencollection/types/common/tags';
export type {
  Action,
  ActionSetVariable,
  ActionPhase,
  ActionVariableScope,
  SetVariableActionSelector,
  SetVariableActionTarget
} from '@opencollection/types/common/actions';

// OpenCollection auth types
export type {
  Auth,
  AuthBasic,
  AuthBearer,
  AuthDigest,
  AuthNTLM,
  AuthAwsV4,
  AuthApiKey,
  AuthWsse,
  AuthOAuth1
} from '@opencollection/types/common/auth';

export type { AuthOAuth2 } from '@opencollection/types/common/auth-oauth2';

// Routejay types - collection
export type { Item as RoutejayItem } from '@routejay/schema-types/collection/item';
export type {
  FolderRoot as RoutejayFolderRoot,
  FolderRequest as RoutejayFolderRequest,
  FolderMeta as RoutejayFolderMeta
} from '@routejay/schema-types/collection/folder';
export type { Collection as RoutejayCollection } from '@routejay/schema-types/collection/collection';
export type {
  Environment as RoutejayEnvironment,
  EnvironmentVariable as RoutejayEnvironmentVariable
} from '@routejay/schema-types/collection/environment';
export type {
  Example as RoutejayExample,
  ExampleRequest as RoutejayExampleRequest,
  ExampleResponse as RoutejayExampleResponse,
  ExampleResponseBody as RoutejayExampleResponseBody
} from '@routejay/schema-types/collection/examples';

// Routejay types - common
export type { KeyValue as RoutejayKeyValue } from '@routejay/schema-types/common/key-value';
export type { Variable as RoutejayVariable, Variables as RoutejayVariables } from '@routejay/schema-types/common/variables';
export type { Script as RoutejayScript } from '@routejay/schema-types/common/scripts';
export type {
  Auth as RoutejayAuth,
  AuthMode as RoutejayAuthMode,
  AuthAwsV4 as RoutejayAuthAwsV4,
  AuthBasic as RoutejayAuthBasic,
  AuthBearer as RoutejayAuthBearer,
  AuthDigest as RoutejayAuthDigest,
  AuthNTLM as RoutejayAuthNTLM,
  AuthWsse as RoutejayAuthWsse,
  AuthApiKey as RoutejayAuthApiKey,
  AuthOauth1 as RoutejayAuthOauth1,
  OAuth2 as RoutejayOAuth2
} from '@routejay/schema-types/common/auth';
export type { MultipartFormEntry as RoutejayMultipartFormEntry, MultipartForm as RoutejayMultipartForm } from '@routejay/schema-types/common/multipart-form';
export type { FileEntry as RoutejayFileEntry, FileList as RoutejayFileList } from '@routejay/schema-types/common/file';
export type { GraphqlBody as RoutejayGraphqlBody } from '@routejay/schema-types/common/graphql';

// Routejay types - requests
export type {
  HttpRequest as RoutejayHttpRequest,
  HttpRequestBody as RoutejayHttpRequestBody,
  HttpRequestBodyMode as RoutejayHttpRequestBodyMode,
  HttpRequestParam as RoutejayHttpRequestParam,
  HttpRequestParamType as RoutejayHttpRequestParamType
} from '@routejay/schema-types/requests/http';
export type {
  GrpcRequest as RoutejayGrpcRequest,
  GrpcRequestBody as RoutejayGrpcRequestBody,
  GrpcMessage as RoutejayGrpcMessage,
  GrpcMethodType as RoutejayGrpcMethodType
} from '@routejay/schema-types/requests/grpc';
export type {
  WebSocketRequest as RoutejayWebSocketRequest,
  WebSocketRequestBody as RoutejayWebSocketRequestBody,
  WebSocketMessage as RoutejayWsMessage
} from '@routejay/schema-types/requests/websocket';

export interface RoutejayPresets {
  requestType?: string;
  requestUrl?: string;
  defaultEnvironment?: string;
}

export interface RoutejayConfig {
  version?: string;
  // present only for OpenCollection (yml) collections; its presence marks the format.
  opencollection?: string;
  name?: string;
  type?: string;
  ignore?: string[];
  presets?: RoutejayPresets;
  protobuf?: {
    protoFiles?: { path: string }[];
    importPaths?: { path: string; enabled?: boolean }[];
  };
  proxy?: {
    disabled?: boolean;
    inherit?: boolean;
    config?: {
      protocol?: string;
      hostname?: string;
      port?: number;
      auth?: {
        disabled?: boolean;
        username?: string;
        password?: string;
      };
      bypassProxy?: string;
    };
  };
  clientCertificates?: {
    certs?: Array<{
      domain?: string;
      type?: 'cert' | 'pfx';
      certFilePath?: string;
      keyFilePath?: string;
      pfxFilePath?: string;
      passphrase?: string;
      disabled?: boolean;
    }>;
  };
  scripts?: {
    additionalContextRoots?: string[];
    flow?: 'sandwich' | 'sequential';
  };
  openapi?: Array<{
    sourceUrl: string;
    groupBy?: 'tags' | 'path';
    authPlacement?: 'request' | 'collection';
    requestNameSource?: 'summary' | 'operationId' | 'description' | 'path';
    lastSyncDate?: string;
    specHash?: string;
    autoCheck?: boolean;
    autoCheckInterval?: number;
  }>;
}

export interface RoutejayCollectionRoot {
  request?: any;
  docs?: string;
  meta?: {
    name?: string;
    seq?: number;
  };
}