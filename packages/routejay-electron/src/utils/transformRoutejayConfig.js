const path = require('path');
const { isFile, isDirectory } = require('./filesystem');
const { transformProxyConfig } = require('@routejay/requests');

function transformRoutejayConfigBeforeSave(routejayConfig) {
  if (routejayConfig && !routejayConfig.opencollection) {
    const userVersion = routejayConfig.version;
    routejayConfig.version = '1'; // bru schema marker
    if (userVersion) {
      routejayConfig.collectionVersion = userVersion;
    } else {
      delete routejayConfig.collectionVersion;
    }
  }

  // remove exists from importPaths and protoFiles
  if (routejayConfig.protobuf?.importPaths) {
    routejayConfig.protobuf.importPaths = routejayConfig.protobuf.importPaths.map((importPath) => {
      delete importPath.exists;
      return importPath;
    });
  }
  if (routejayConfig.protobuf?.protoFiles) {
    routejayConfig.protobuf.protoFiles = routejayConfig.protobuf.protoFiles.map((protoFile) => {
      delete protoFile.exists;
      return protoFile;
    });
  }

  // Clean up proxy config before saving
  if (routejayConfig.proxy) {
    // Remove disabled: false (optional field)
    if (routejayConfig.proxy.disabled === false) {
      delete routejayConfig.proxy.disabled;
    }
    // Remove auth.disabled: false (optional field)
    if (routejayConfig.proxy.config?.auth?.disabled === false) {
      delete routejayConfig.proxy.config.auth.disabled;
    }
  }

  return routejayConfig;
}

async function transformRoutejayConfigAfterRead(routejayConfig, collectionPathname) {
  if (routejayConfig && !routejayConfig.opencollection) {
    if (routejayConfig.collectionVersion) {
      routejayConfig.version = routejayConfig.collectionVersion;
    } else {
      delete routejayConfig.version;
    }
    delete routejayConfig.collectionVersion;
  }

  // add exists to importPaths and protoFiles by checking actual file/directory existence
  if (routejayConfig.protobuf?.importPaths) {
    routejayConfig.protobuf.importPaths = await Promise.all(routejayConfig.protobuf.importPaths.map(async (importPath) => {
      try {
        // Resolve the relative path against the collection pathname
        const absolutePath = path.resolve(collectionPathname, importPath.path);
        // Check if it's a directory
        const exists = isDirectory(absolutePath);
        return {
          ...importPath,
          exists
        };
      } catch (error) {
        return {
          ...importPath,
          exists: false
        };
      }
    }));
  }

  if (routejayConfig.protobuf?.protoFiles) {
    routejayConfig.protobuf.protoFiles = await Promise.all(routejayConfig.protobuf.protoFiles.map(async (protoFile) => {
      try {
        // Resolve the relative path against the collection pathname
        const absolutePath = path.resolve(collectionPathname, protoFile.path);
        // Check if it's a file
        const exists = isFile(absolutePath);
        return {
          ...protoFile,
          exists
        };
      } catch (error) {
        return {
          ...protoFile,
          exists: false
        };
      }
    }));
  }

  // Migrate proxy configuration from old format to new format
  if (routejayConfig.proxy) {
    routejayConfig.proxy = transformProxyConfig(routejayConfig.proxy);
  }

  return routejayConfig;
}

module.exports = {
  transformRoutejayConfigBeforeSave,
  transformRoutejayConfigAfterRead
};
