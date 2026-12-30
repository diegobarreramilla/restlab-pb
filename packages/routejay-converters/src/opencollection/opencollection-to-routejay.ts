import { OpenCollection } from "@opencollection/types";
import { normalizeOpenApiSyncConfigs } from "@routejay/common";
import { RoutejayCollection, RoutejayCollectionRoot, RoutejayConfig, RoutejayPresets, PemCertificate, Pkcs12Certificate } from "./types";
import { fromOpenCollectionActions, fromOpenCollectionAuth, fromOpenCollectionHeaders, fromOpenCollectionScripts, fromOpenCollectionVariables } from "./common";
import { uuid } from "../common";
import { fromOpenCollectionItems } from "./items";
import { fromOpenCollectionFolder } from "./folder";
import { fromOpenCollectionEnvironments } from "./environment";
import { HTTP_SCRIPT_KEYS } from '@routejay/common';

const fromOpenCollectionConfig = (oc: OpenCollection): RoutejayConfig => {
  const routejayExtension = oc.extensions?.bruno as {
    ignore?: string[];
    presets?: RoutejayPresets;
    scripts?: { flow?: unknown };
    openapi?: RoutejayConfig['openapi'];
  } | undefined;

  const ignoreList = routejayExtension && Array.isArray(routejayExtension.ignore)
    ? routejayExtension.ignore
    : ['node_modules', '.git'];

  const routejayConfig: RoutejayConfig = {
    name: oc.info?.name || 'Untitled Collection',
    type: 'collection',
    ignore: ignoreList
  };

  if (oc.info?.version != null && oc.info.version !== '') {
    routejayConfig.version = String(oc.info.version);
  }

  if (routejayExtension?.presets?.requestType || routejayExtension?.presets?.requestUrl || routejayExtension?.presets?.defaultEnvironment) {
    routejayConfig.presets = {};
    if (routejayExtension.presets.requestType) {
      routejayConfig.presets.requestType = routejayExtension.presets.requestType;
    }
    if (routejayExtension.presets.requestUrl) {
      routejayConfig.presets.requestUrl = routejayExtension.presets.requestUrl;
    }
    if (routejayExtension.presets.defaultEnvironment) {
      routejayConfig.presets.defaultEnvironment = routejayExtension.presets.defaultEnvironment;
    }
  }

  const scriptFlow = routejayExtension?.scripts?.flow;
  if (scriptFlow === 'sandwich' || scriptFlow === 'sequential') {
    routejayConfig.scripts = { flow: scriptFlow };
  }

  const openApiEntries = normalizeOpenApiSyncConfigs(routejayExtension?.openapi);
  if (openApiEntries.length > 0) {
    routejayConfig.openapi = openApiEntries;
  }

  const config = oc.config;
  if (!config) {
    return routejayConfig;
  }

  if (config.protobuf) {
    routejayConfig.protobuf = {
      protoFiles: config.protobuf.protoFiles?.map((f) => ({
        path: f.path
      })),
      importPaths: config.protobuf.importPaths?.map((p) => ({
        path: p.path,
        enabled: p.disabled !== true
      }))
    };
  }

  if (config.proxy) {
    routejayConfig.proxy = {
      disabled: config.proxy.disabled,
      inherit: config.proxy.inherit,
      config: config.proxy.config
    };
  }

  if (config.clientCertificates?.length) {
    routejayConfig.clientCertificates = {
      certs: config.clientCertificates.map((cert) => {
        const disabled = cert.disabled === true;
        if (cert.type === 'pem') {
          const pemCert = cert as PemCertificate;
          return {
            domain: pemCert.domain || '',
            type: 'cert' as const,
            certFilePath: pemCert.certificateFilePath || '',
            keyFilePath: pemCert.privateKeyFilePath || '',
            passphrase: pemCert.passphrase || '',
            ...(disabled && { disabled: true })
          };
        } else if (cert.type === 'pkcs12') {
          const pkcs12Cert = cert as Pkcs12Certificate;
          return {
            domain: pkcs12Cert.domain || '',
            type: 'pfx' as const,
            pfxFilePath: pkcs12Cert.pkcs12FilePath || '',
            passphrase: pkcs12Cert.passphrase || '',
            ...(disabled && { disabled: true })
          };
        }
        return null;
      }).filter((cert): cert is NonNullable<typeof cert> => cert !== null)
    };
  }

  return routejayConfig;
};

const fromOpenCollectionRoot = (oc: OpenCollection): RoutejayCollectionRoot => {
  const root: RoutejayCollectionRoot = {};

  if (oc.request) {
    // TODO: Widen scope to include GRPC scripts once Collection/Folder level inheritance is added to GRPC.
    const scripts = fromOpenCollectionScripts(oc.request.scripts, HTTP_SCRIPT_KEYS);
    root.request = {
      headers: fromOpenCollectionHeaders(oc.request.headers),
      auth: fromOpenCollectionAuth(oc.request.auth),
      script: scripts?.script,
      vars: {
        ...fromOpenCollectionVariables(oc.request.variables),
        res: fromOpenCollectionActions(oc.request.actions)
      },
      tests: scripts?.tests
    };
  }

  if (oc.docs) {
    root.docs = typeof oc.docs === 'string'
      ? oc.docs
      : oc.docs.content || '';
  }

  root.meta = {
    name: oc.info?.name || 'Untitled Collection'
  };

  return root;
};

export const openCollectionToRoutejay = (openCollection: OpenCollection): RoutejayCollection => {
  const routejayCollection: RoutejayCollection = {
    uid: uuid(),
    name: openCollection.info?.name || 'Untitled Collection',
    version: '1',
    items: fromOpenCollectionItems(openCollection.items, (folder: unknown) => fromOpenCollectionFolder(folder as Parameters<typeof fromOpenCollectionFolder>[0])),
    environments: fromOpenCollectionEnvironments(openCollection.config?.environments),
    routejayConfig: fromOpenCollectionConfig(openCollection) as Record<string, unknown>,
    root: fromOpenCollectionRoot(openCollection)
  };

  return routejayCollection;
};