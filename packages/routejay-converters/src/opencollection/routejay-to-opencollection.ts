import { normalizeOpenApiSyncConfigs } from "@routejay/common";
import { toOpenCollectionActions, toOpenCollectionAuth, toOpenCollectionHeaders, toOpenCollectionScripts, toOpenCollectionVariables } from "./common";
import { toOpenCollectionEnvironments } from "./environment";
import { toOpenCollectionFolder } from "./folder";
import { toOpenCollectionItems } from "./items";
import { RoutejayCollection, RoutejayCollectionRoot, RoutejayConfig, RoutejayPresets, ClientCertificate, CollectionConfig, OpenCollection, PemCertificate, Pkcs12Certificate, Protobuf } from "./types";
import { HTTP_SCRIPT_KEYS } from '@routejay/common';

const toOpenCollectionConfig = (routejayConfig: RoutejayConfig | undefined): CollectionConfig | undefined => {
  if (!routejayConfig) {
    return undefined;
  }

  const config: CollectionConfig = {};

  if (routejayConfig.protobuf?.protoFiles?.length || routejayConfig.protobuf?.importPaths?.length) {
    config.protobuf = {} as Protobuf;

    if (routejayConfig.protobuf.protoFiles?.length) {
      config.protobuf.protoFiles = routejayConfig.protobuf.protoFiles.map((f) => ({
        type: 'file' as const,
        path: f.path
      }));
    }

    if (routejayConfig.protobuf.importPaths?.length) {
      config.protobuf.importPaths = routejayConfig.protobuf.importPaths.map((p) => {
        const importPath: { path: string; disabled?: boolean } = { path: p.path };
        if (p.enabled === false) {
          importPath.disabled = true;
        }
        return importPath;
      });
    }
  }

  if (routejayConfig.proxy) {
    config.proxy = {
      disabled: routejayConfig.proxy.disabled,
      inherit: routejayConfig.proxy.inherit,
      config: routejayConfig.proxy.config
    };
  }

  if (routejayConfig.clientCertificates?.certs?.length) {
    config.clientCertificates = routejayConfig.clientCertificates.certs
      .map((cert): ClientCertificate | null => {
        if (cert.type === 'cert') {
          const pemCert: PemCertificate = {
            domain: cert.domain || '',
            type: 'pem',
            certificateFilePath: cert.certFilePath || '',
            privateKeyFilePath: cert.keyFilePath || ''
          };
          if (cert.passphrase) {
            pemCert.passphrase = cert.passphrase;
          }
          if (cert.disabled === true) {
            pemCert.disabled = true;
          }
          return pemCert;
        } else if (cert.type === 'pfx') {
          const pkcs12Cert: Pkcs12Certificate = {
            domain: cert.domain || '',
            type: 'pkcs12',
            pkcs12FilePath: cert.pfxFilePath || ''
          };
          if (cert.passphrase) {
            pkcs12Cert.passphrase = cert.passphrase;
          }
          if (cert.disabled === true) {
            pkcs12Cert.disabled = true;
          }
          return pkcs12Cert;
        }
        return null;
      })
      .filter((cert): cert is ClientCertificate => cert !== null);
  }

  return Object.keys(config).length > 0 ? config : undefined;
};

const hasRequestDefaults = (root: RoutejayCollectionRoot | undefined): boolean => {
  const request = root?.request;
  return Boolean(
    request?.headers?.length ||
    request?.vars?.req?.length ||
    request?.vars?.res?.length ||
    request?.script?.req ||
    request?.script?.res ||
    request?.tests ||
    (request?.auth && request.auth.mode !== 'none')
  );
};

export const routejayToOpenCollection = (collection: RoutejayCollection): OpenCollection => {
  const routejayConfig = collection.routejayConfig as RoutejayConfig | undefined;

  const collectionVersion = routejayConfig?.version;
  const hasCollectionVersion = collectionVersion != null && collectionVersion !== '';

  const openCollection: OpenCollection = {
    opencollection: '1.0.0',
    info: {
      name: collection.name || 'Untitled Collection',
      ...(hasCollectionVersion ? { version: String(collectionVersion) } : {})
    }
  };

  const config = toOpenCollectionConfig(routejayConfig);
  if (config) {
    openCollection.config = config;
  }

  const environments = toOpenCollectionEnvironments(collection.environments ?? undefined);
  if (environments?.length) {
    if (!openCollection.config) {
      openCollection.config = {};
    }
    openCollection.config.environments = environments;
  }

  const items = toOpenCollectionItems(collection.items, toOpenCollectionFolder);
  if (items.length) {
    openCollection.items = items as OpenCollection['items'];
  }

  if (hasRequestDefaults(collection.root as RoutejayCollectionRoot)) {
    const request = (collection.root as RoutejayCollectionRoot)?.request;
    openCollection.request = {};

    const headers = toOpenCollectionHeaders(request?.headers);
    if (headers) {
      openCollection.request.headers = headers;
    }

    const auth = toOpenCollectionAuth(request?.auth);
    if (auth) {
      openCollection.request.auth = auth;
    }

    const variables = toOpenCollectionVariables(request?.vars);
    if (variables) {
      openCollection.request.variables = variables;
    }

    const actions = toOpenCollectionActions(request?.vars?.res);
    if (actions) {
      openCollection.request.actions = actions;
    }
    // TODO: Widen scope to include GRPC scripts once Collection/Folder level inheritance is added to GRPC.
    const scripts = toOpenCollectionScripts(request as any, HTTP_SCRIPT_KEYS);
    if (scripts) {
      openCollection.request.scripts = scripts;
    }
  }

  if ((collection.root as RoutejayCollectionRoot)?.docs) {
    openCollection.docs = {
      content: (collection.root as RoutejayCollectionRoot).docs!,
      type: 'text/markdown'
    };
  }

  openCollection.bundled = true;

  const routejayExtension: {
    ignore?: string[];
    presets?: RoutejayPresets;
    scripts?: { flow?: 'sandwich' | 'sequential' };
    openapi?: RoutejayConfig['openapi'];
  } = {};

  if (routejayConfig?.ignore?.length) {
    routejayExtension.ignore = routejayConfig.ignore;
  }

  const presets = routejayConfig?.presets;
  if (presets?.requestType || presets?.requestUrl || presets?.defaultEnvironment) {
    routejayExtension.presets = {};
    if (presets.requestType) {
      routejayExtension.presets.requestType = presets.requestType;
    }
    if (presets.requestUrl) {
      routejayExtension.presets.requestUrl = presets.requestUrl;
    }
    if (presets.defaultEnvironment) {
      routejayExtension.presets.defaultEnvironment = presets.defaultEnvironment;
    }
  }

  const scriptFlow = routejayConfig?.scripts?.flow;
  if (scriptFlow === 'sandwich' || scriptFlow === 'sequential') {
    routejayExtension.scripts = { flow: scriptFlow };
  }

  const openApiEntries = normalizeOpenApiSyncConfigs(routejayConfig?.openapi);
  if (openApiEntries.length > 0) {
    routejayExtension.openapi = openApiEntries;
  }

  if (Object.keys(routejayExtension).length > 0) {
    openCollection.extensions = {
      bruno: routejayExtension
    };
  }

  return openCollection;
};