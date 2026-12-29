import path from 'node:path';
import { createRequire } from 'node:module';
import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import { pluginBabel } from '@rsbuild/plugin-babel';
import { pluginStyledComponents } from '@rsbuild/plugin-styled-components';
import { pluginSass } from '@rsbuild/plugin-sass';
import { pluginNodePolyfill } from '@rsbuild/plugin-node-polyfill';
import { pluginRemoteImages } from './plugins/remote-images/index.mjs';

const require = createRequire(import.meta.url);
const swaggerUiDir = path.dirname(require.resolve('swagger-ui-react'));
const swaggerImmutable = require.resolve('immutable', { paths: [swaggerUiDir] });

const remoteImageDomains = (process.env.ROUTEJAY_REMOTE_IMAGE_DOMAINS || 'd3icksk7srk4uh.cloudfront.net')
  .split(',')
  .map((d) => d.trim())
  .filter(Boolean);

export default defineConfig({
  plugins: [
    pluginNodePolyfill(),
    pluginReact(),
    pluginStyledComponents(),
    pluginSass(),
    pluginBabel({
      include: /\.(?:js|jsx|tsx)$/,
      babelLoaderOptions(opts) {
        opts.plugins?.unshift('babel-plugin-react-compiler');
      }
    }),
    pluginRemoteImages({
      domains: remoteImageDomains,
      include: [/\.md$/]
    })
  ],
  source: {
    define: {
      // styled-components 5 injects each rule as a text node outside production, so a theme switch
      // rewrites thousands of DOM nodes (measured: ~3.7 s vs ~80 ms). Force the CSSOM insertRule
      // path in every mode; the cost is that DevTools shows the rules read-only.
      'process.env.SC_DISABLE_SPEEDY': JSON.stringify('false'),
      __ROUTEJAY_BENCHMARK__: JSON.stringify(process.env.ROUTEJAY_BENCHMARK === 'true')
    },
    tsconfigPath: './jsconfig.json', // Specifies the path to the JavaScript/TypeScript configuration file,
    exclude: [
      '**/test-utils/**',
      '**/*.test.*',
      '**/*.spec.*'
    ],
  },
  resolve: {
    // swagger-ui-react nests immutable@3 (CJS default export). sass hoists
    // immutable@5 to the repo root, which dropped that default; redux-immutable
    // is also hoisted there, so without this alias it loads v5 and crashes.
    alias: {
      immutable$: swaggerImmutable
    }
  },
  html: {
    title: 'Routejay'
  },
  dev: {
    // Rsbuild compiles each import() only when it is first requested. Two of them close together (a screen
    // preloaded while another chunk loads) left a module without its factory and the screen blank, and each
    // screen paid its compilation on first open. Compiling everything up front avoids both.
    lazyCompilation: false
  },
  output: {
    // The packaged app loads index.html from file://, so chunks loaded on demand must resolve
    // relative to the script that requests them, not to the filesystem root.
    assetPrefix: 'auto'
  },
  tools: {
    rspack: {
      ignoreWarnings: [
        (warning) => warning.message.includes('Critical dependency: the request of a dependency is an expression') && warning?.moduleDescriptor?.name?.includes('flow-parser')
      ],
      // Add externals configuration to exclude Node.js libraries
      externals: {
        // List specific Node.js modules you want to exclude
        // Format: 'module-name': 'commonjs module-name'
        'node:worker_threads': 'commonjs worker_threads',
        // 'path': 'commonjs path'
      },
      optimization: {
        splitChunks: {
          cacheGroups: {
            // CodeMirror's modes/addons/themes + codemirror-graphql are all
            // required upfront (pages/Routejay/index.js) but rarely change —
            // pulling them into their own initial chunk lets the browser
            // fetch it in parallel with the main bundle instead of inflating
            // one monolithic file.
            codemirror: {
              test: /[\\/]node_modules[\\/]codemirror(-.*)?[\\/]/,
              name: 'lib-codemirror',
              chunks: 'all',
              priority: 10
            }
          }
        }
      }
    },
  }
});