import type { OpenCollection } from '@opencollection/types';
import type { FolderRoot } from '@routejay/schema-types/collection/folder';
import { normalizeOpenApiSyncConfigs } from '@routejay/common';
import { parseYml } from './utils';
import { toRoutejayAuth } from './common/auth';
import { toRoutejayHttpHeaders } from './common/headers';
import { toRoutejayVariables } from './common/variables';
import { toRoutejayPostResponseVariables } from './common/actions';
import { toRoutejayScripts } from './common/scripts';
import { ensureString } from '../../utils';
import type { RoutejayPresetsExtension } from '../../types';

interface ParsedCollection {
  collectionRoot: FolderRoot;
  routejayConfig: Record<string, any>;
}

const parseCollection = (ymlString: string): ParsedCollection => {
  try {
    const oc: OpenCollection = parseYml(ymlString);

    // routejay config
    const routejayConfig: Record<string, any> = {
      opencollection: oc.opencollection || '1.0.0',
      name: ensureString(oc.info?.name, 'Untitled Collection'),
      type: 'collection',
      ignore: []
    };

    if (oc.info?.version != null && oc.info.version !== '') {
      routejayConfig.version = ensureString(oc.info.version, '');
    }

    const routejayExtension = (oc.extensions as any)?.bruno;
    if (routejayExtension?.ignore && Array.isArray(routejayExtension.ignore)) {
      routejayConfig.ignore = routejayExtension.ignore;
    }

    // presets
    if (routejayExtension?.presets) {
      const presets = routejayExtension.presets as RoutejayPresetsExtension;
      if (presets.request || presets.defaultEnvironment) {
        routejayConfig.presets = {
          requestType: presets.request?.type || '',
          requestUrl: presets.request?.url || ''
        };
        if (presets.defaultEnvironment) {
          routejayConfig.presets.defaultEnvironment = presets.defaultEnvironment;
        }
      }
    }

    // routejay-specific extensions
    const routejayExtensions = oc.extensions?.bruno as any;
    if (Array.isArray(routejayExtensions?.scripts?.additionalContextRoots)) {
      const sanitizedRoots = routejayExtensions.scripts.additionalContextRoots
        .filter((item: any) => typeof item === 'string');

      if (sanitizedRoots.length > 0) {
        routejayConfig.scripts = {
          ...routejayConfig.scripts,
          additionalContextRoots: sanitizedRoots
        };
      }
    }
    // scripts.flow controls collection/folder/request script execution order
    // ('sandwich' | 'sequential'); unrecognized values fall back to the runtime default.
    if (routejayExtensions?.scripts?.flow === 'sandwich' || routejayExtensions?.scripts?.flow === 'sequential') {
      routejayConfig.scripts = {
        ...routejayConfig.scripts,
        flow: routejayExtensions.scripts.flow
      };
    }

    const openApiEntries = normalizeOpenApiSyncConfigs(routejayExtensions?.openapi);
    if (openApiEntries.length > 0) {
      routejayConfig.openapi = openApiEntries;
    }

    // protobuf
    if (oc.config?.protobuf) {
      routejayConfig.protobuf = {
        protoFiles: oc.config.protobuf.protoFiles?.map((protoFile: any) => ({
          path: protoFile.path
        })) || [],
        importPaths: oc.config.protobuf.importPaths?.map((importPath: any) => ({
          path: importPath.path,
          enabled: importPath.disabled !== true
        })) || []
      };
    }

    // proxy - only support newer format
    // Default: inherit from global preferences
    routejayConfig.proxy = {
      inherit: true,
      config: {
        protocol: 'http',
        hostname: '',
        port: '',
        auth: {
          username: '',
          password: ''
        },
        bypassProxy: ''
      }
    };

    if (oc.config?.proxy && typeof oc.config.proxy === 'object') {
      // Validate newer format: must have 'inherit' and 'config' properties
      const proxyConfig = oc.config.proxy as any;

      if ('inherit' in proxyConfig && typeof proxyConfig.inherit === 'boolean' && proxyConfig.config && typeof proxyConfig.config === 'object') {
        // Valid newer format
        routejayConfig.proxy = {
          inherit: proxyConfig.inherit,
          config: {
            protocol: proxyConfig.config.protocol || 'http',
            hostname: proxyConfig.config.hostname || '',
            port: proxyConfig.config.port || '',
            auth: {
              username: proxyConfig.config.auth?.username || '',
              password: proxyConfig.config.auth?.password || ''
            },
            bypassProxy: proxyConfig.config.bypassProxy || ''
          }
        };

        // Handle optional disabled field
        if (proxyConfig.disabled === true) {
          routejayConfig.proxy.disabled = true;
        }

        // Handle optional auth.disabled field
        if (proxyConfig.config.auth?.disabled === true) {
          routejayConfig.proxy.config.auth.disabled = true;
        }
      }
      // If not in newer format, use default (inherit: true)
    }

    // client certificates
    if (oc.config?.clientCertificates?.length) {
      routejayConfig.clientCertificates = {
        certs: oc.config.clientCertificates.map((cert: any) => {
          if (cert.type === 'pem') {
            return {
              domain: cert.domain,
              type: 'cert',
              certFilePath: cert.certificateFilePath,
              keyFilePath: cert.privateKeyFilePath,
              passphrase: cert.passphrase || '',
              ...(cert.disabled === true && { disabled: true })
            };
          } else if (cert.type === 'pkcs12') {
            return {
              domain: cert.domain,
              type: 'pfx',
              pfxFilePath: cert.pkcs12FilePath,
              passphrase: cert.passphrase || '',
              ...(cert.disabled === true && { disabled: true })
            };
          }
          return null;
        }).filter((cert: any) => cert !== null)
      };
    }

    // collection root
    const collectionRoot: FolderRoot = {
      meta: null,
      request: null,
      docs: null
    };

    // request defaults
    if (oc.request) {
      collectionRoot.request = {
        headers: null,
        auth: null,
        script: {
          req: null,
          res: null
        },
        vars: {
          req: [],
          res: []
        },
        tests: null
      };

      // headers
      const headers = toRoutejayHttpHeaders(oc.request.headers);
      collectionRoot.request.headers = headers || [];

      // auth
      const auth = toRoutejayAuth(oc.request.auth);
      if (auth) {
        collectionRoot.request.auth = auth;
      }

      // variables
      const variables = toRoutejayVariables(oc.request.variables);
      const postResponseVars = toRoutejayPostResponseVariables((oc.request as any).actions);
      collectionRoot.request.vars = {
        req: variables.req,
        res: postResponseVars
      };

      // scripts
      const scripts = toRoutejayScripts(oc.request.scripts);
      if (scripts?.script && collectionRoot.request.script) {
        if (scripts.script.req) {
          collectionRoot.request.script.req = scripts.script.req;
        }
        if (scripts.script.res) {
          collectionRoot.request.script.res = scripts.script.res;
        }
      }
      if (scripts?.tests) {
        collectionRoot.request.tests = scripts.tests;
      }
    }

    // docs
    if (oc.docs) {
      if (typeof oc.docs === 'string') {
        collectionRoot.docs = oc.docs;
      } else if (typeof oc.docs === 'object' && oc.docs.content) {
        collectionRoot.docs = oc.docs.content;
      }
    }

    return {
      collectionRoot,
      routejayConfig
    };
  } catch (error) {
    console.error('Error parsing collection:', error);
    throw error;
  }
};

export default parseCollection;
