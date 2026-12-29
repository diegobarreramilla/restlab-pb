import type { OpenCollection } from '@opencollection/types';
import type { ProtoFileItem, ProtoFileImportPath } from '@opencollection/types/config/protobuf';
import type { HttpRequestHeader } from '@opencollection/types/requests/http';
import type { ClientCertificate, PemCertificate, Pkcs12Certificate } from '@opencollection/types/config/certificates';
import type { Variable } from '@opencollection/types/common/variables';
import type { Action } from '@opencollection/types/common/actions';
import type { Scripts } from '@opencollection/types/common/scripts';
import { normalizeOpenApiSyncConfigs } from '@routejay/common';
import { stringifyYml } from './utils';
import { toOpenCollectionAuth } from './common/auth';
import { toOpenCollectionHttpHeaders } from './common/headers';
import { toOpenCollectionVariables } from './common/variables';
import { toOpenCollectionActions } from './common/actions';
import { toOpenCollectionScripts } from './common/scripts';
import type { Auth } from '@opencollection/types/common/auth';
import { HTTP_SCRIPT_KEYS } from '@routejay/common';

const hasCollectionConfig = (routejayConfig: any): boolean => {
  // protobuf
  const hasProtobuf = (
    routejayConfig.protobuf?.protoFiles?.length > 0
    || routejayConfig.protobuf?.importPaths?.length > 0
  );

  // proxy - check if proxy is configured in newer format
  // Valid newer format: has 'inherit' property and 'config' object
  const isValidProxyFormat = routejayConfig.proxy
    && typeof routejayConfig.proxy === 'object'
    && 'inherit' in routejayConfig.proxy
    && routejayConfig.proxy.config
    && typeof routejayConfig.proxy.config === 'object';

  const hasProxy = isValidProxyFormat;

  // client certificates
  const hasClientCertificates = routejayConfig.clientCertificates?.certs?.length > 0;

  return hasProtobuf || hasProxy || hasClientCertificates;
};

const hasRequestDefaults = (collectionRoot: any): boolean => {
  const requestRoot = collectionRoot?.request;

  return Boolean((requestRoot?.headers?.length)
    || (requestRoot?.vars?.req?.length)
    || (requestRoot?.vars?.res?.length)
    || hasRequestScripts(collectionRoot)
    || hasRequestAuth(collectionRoot));
};

const hasRequestAuth = (collectionRoot: any): boolean => {
  const reqAuthMode = collectionRoot?.request?.auth?.mode;
  return Boolean(reqAuthMode && reqAuthMode !== 'none');
};

const hasRequestScripts = (collectionRoot: any): boolean => {
  if (!collectionRoot?.request) return false;

  return (collectionRoot.request.script?.req)
    || (collectionRoot.request.script?.res)
    || (collectionRoot.request.tests);
};

const hasPresets = (routejayConfig: any): boolean => {
  return routejayConfig?.presets?.requestType?.length
    || routejayConfig?.presets?.requestUrl?.length
    || routejayConfig?.presets?.defaultEnvironment?.length;
};

const stringifyCollection = (collectionRoot: any, routejayConfig: any): string => {
  try {
    const oc: OpenCollection = {};

    oc.opencollection = '1.0.0';
    oc.info = {
      name: routejayConfig.name || 'Untitled Collection'
    };

    if (routejayConfig.version != null && routejayConfig.version !== '') {
      oc.info.version = String(routejayConfig.version);
    }

    // collection config
    if (hasCollectionConfig(routejayConfig)) {
      oc.config = {};

      if (routejayConfig.protobuf?.protoFiles?.length || routejayConfig.protobuf?.importPaths?.length) {
        oc.config.protobuf = {};

        if (routejayConfig.protobuf.protoFiles?.length) {
          oc.config.protobuf.protoFiles = routejayConfig.protobuf.protoFiles.map((protoFile: any): ProtoFileItem => ({
            type: 'file' as const,
            path: protoFile.path
          }));
        }

        if (routejayConfig.protobuf.importPaths?.length) {
          oc.config.protobuf.importPaths = routejayConfig.protobuf.importPaths.map((importPath: any): ProtoFileImportPath => {
            const item: ProtoFileImportPath = { path: importPath.path };
            if (importPath.enabled === false) {
              item.disabled = true;
            }
            return item;
          });
        }
      }

      // proxy - only write newer format
      // Validate that routejayConfig.proxy is in newer format before writing
      const isValidProxyFormat = routejayConfig.proxy
        && typeof routejayConfig.proxy === 'object'
        && 'inherit' in routejayConfig.proxy
        && routejayConfig.proxy.config
        && typeof routejayConfig.proxy.config === 'object';

      if (isValidProxyFormat) {
        oc.config.proxy = {
          inherit: routejayConfig.proxy.inherit,
          config: {
            protocol: routejayConfig.proxy.config.protocol || 'http',
            hostname: routejayConfig.proxy.config.hostname || '',
            port: routejayConfig.proxy.config.port || '',
            auth: {
              username: routejayConfig.proxy.config.auth?.username || '',
              password: routejayConfig.proxy.config.auth?.password || ''
            },
            bypassProxy: routejayConfig.proxy.config.bypassProxy || ''
          }
        };

        // Add optional disabled field if true
        if (routejayConfig.proxy.disabled === true) {
          oc.config.proxy.disabled = true;
        }

        // Add optional auth.disabled field if true
        if (routejayConfig.proxy.config?.auth?.disabled === true) {
          if (oc.config.proxy.config && oc.config.proxy.config.auth) {
            oc.config.proxy.config.auth.disabled = true;
          }
        }
      }

      // client certificates
      if (routejayConfig.clientCertificates?.certs?.length) {
        oc.config.clientCertificates = routejayConfig.clientCertificates.certs
          .map((cert: any): ClientCertificate | null => {
            if (cert.type === 'cert') {
              const pemCert: PemCertificate = {
                domain: cert.domain,
                type: 'pem',
                certificateFilePath: cert.certFilePath,
                privateKeyFilePath: cert.keyFilePath,
                ...(cert.passphrase && { passphrase: cert.passphrase }),
                ...(cert.disabled === true && { disabled: true })
              };
              return pemCert;
            } else if (cert.type === 'pfx') {
              const pkcs12Cert: Pkcs12Certificate = {
                domain: cert.domain,
                type: 'pkcs12',
                pkcs12FilePath: cert.pfxFilePath,
                ...(cert.passphrase && { passphrase: cert.passphrase }),
                ...(cert.disabled === true && { disabled: true })
              };
              return pkcs12Cert;
            } else {
              // Unsupported certificate type - ignore silently
              return null;
            }
          })
          .filter((cert: ClientCertificate | null): cert is ClientCertificate => cert !== null);
      }
    }

    // request defaults
    if (hasRequestDefaults(collectionRoot)) {
      oc.request = {};

      // headers
      if (collectionRoot.request?.headers?.length) {
        const ocHeaders: HttpRequestHeader[] | undefined = toOpenCollectionHttpHeaders(collectionRoot.request?.headers);
        if (ocHeaders) {
          oc.request.headers = ocHeaders;
        }
      }

      // auth
      if (hasRequestAuth(collectionRoot)) {
        const ocAuth: Auth | undefined = toOpenCollectionAuth(collectionRoot.request?.auth);
        if (ocAuth) {
          oc.request.auth = ocAuth;
        }
      }

      // variables
      if (collectionRoot.request?.vars?.req?.length) {
        const ocVariables: Variable[] | undefined = toOpenCollectionVariables(collectionRoot.request?.vars);
        if (ocVariables) {
          oc.request.variables = ocVariables;
        }
      }

      // actions (post-response variables)
      if (collectionRoot.request?.vars?.res?.length) {
        const ocActions: Action[] | undefined = toOpenCollectionActions(collectionRoot.request?.vars?.res);
        if (ocActions) {
          (oc.request as any).actions = ocActions;
        }
      }

      // scripts
      if (hasRequestScripts(collectionRoot)) {
        // TODO: Widen scope to include GRPC scripts once Collection/Folder level inheritance is added to gRPC.
        const ocScripts: Scripts | undefined = toOpenCollectionScripts(collectionRoot.request, HTTP_SCRIPT_KEYS);
        if (ocScripts) {
          oc.request.scripts = ocScripts;
        }
      }
    }

    // docs
    if (collectionRoot?.docs?.trim().length) {
      oc.docs = {
        content: collectionRoot.docs,
        type: 'text/markdown'
      };
    }

    // bundled
    oc.bundled = false;

    // extensions
    oc.extensions = {};

    const hasRoutejayExtensions = routejayConfig.ignore?.length || hasPresets(routejayConfig);

    if (hasRoutejayExtensions) {
      const routejayExtension: any = {};

      if (routejayConfig.ignore?.length) {
        const ignoreList: string[] = [];
        routejayConfig.ignore.forEach((ignore: string) => {
          ignoreList.push(ignore);
        });
        routejayExtension.ignore = ignoreList;
      }

      if (hasPresets(routejayConfig)) {
        const presetsExtension: any = {};
        const presetsRequest: any = {};
        if (routejayConfig.presets.requestType?.length) {
          presetsRequest.type = routejayConfig.presets.requestType;
        }
        if (routejayConfig.presets.requestUrl?.length) {
          presetsRequest.url = routejayConfig.presets.requestUrl;
        }
        if (Object.keys(presetsRequest).length) {
          presetsExtension.request = presetsRequest;
        }
        if (routejayConfig.presets.defaultEnvironment?.length) {
          presetsExtension.defaultEnvironment = routejayConfig.presets.defaultEnvironment;
        }
        routejayExtension.presets = presetsExtension;
      }

      oc.extensions.bruno = routejayExtension;
    }

    // routejay-specific script extensions
    const routejayScripts: Record<string, unknown> = {};
    if (routejayConfig.scripts?.additionalContextRoots?.length) {
      routejayScripts.additionalContextRoots = routejayConfig.scripts.additionalContextRoots;
    }
    if (routejayConfig.scripts?.flow === 'sandwich' || routejayConfig.scripts?.flow === 'sequential') {
      routejayScripts.flow = routejayConfig.scripts.flow;
    }
    if (Object.keys(routejayScripts).length > 0) {
      if (!oc.extensions.bruno) {
        oc.extensions.bruno = {};
      }
      (oc.extensions.bruno as any).scripts = routejayScripts;
    }

    // routejay-specific extensions
    const openApiEntries = normalizeOpenApiSyncConfigs(routejayConfig.openapi);
    if (openApiEntries.length > 0) {
      if (!oc.extensions.bruno) {
        oc.extensions.bruno = {};
      }
      (oc.extensions.bruno as any).openapi = openApiEntries;
    }

    return stringifyYml(oc);
  } catch (error) {
    console.error('Error stringifying opencollection.yml:', error);
    throw error;
  }
};

export default stringifyCollection;
