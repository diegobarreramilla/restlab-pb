const { nodeResolve } = require('@rollup/plugin-node-resolve');
const commonjs = require('@rollup/plugin-commonjs');
const typescript = require('@rollup/plugin-typescript');
const dts = require('rollup-plugin-dts');
const terser = require('@rollup/plugin-terser').default;
const peerDepsExternal = require('rollup-plugin-peer-deps-external');
const os = require('os');
const fs = require('fs');
const path = require('path');
const { rollup } = require('rollup');
const packageJson = require('./package.json');

// The generated documentation carries its viewer inside, so the viewer is built first and imported as text
const VIEWER_DIRECTORY = path.join(__dirname, 'src/api-docs/viewer');

// The page is given away with these libraries inside, so their licences travel in it
const licencesOf = (moduleIds) => {
  const packages = new Set(moduleIds.map((id) => id.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//)?.[1]).filter(Boolean));
  return [...packages].sort().map((directory) => {
    const { name, version, license } = JSON.parse(fs.readFileSync(path.join(directory, 'package.json'), 'utf8'));
    // DOMPurify's licence is long: its own header, which stays in the code, names and links it
    if (/Apache-2\.0/.test(license)) return `${name} ${version} (${license})`;
    const file = fs.readdirSync(directory).find((entry) => /^licen[cs]e/i.test(entry));
    if (!/^(MIT|ISC|BSD-[23]-Clause)$/.test(license) || !file) {
      throw new Error(`${name} ${version} (${license}): check whether it can be given away inside the documentation`);
    }
    return `${name} ${version} (${license})\n\n${fs.readFileSync(path.join(directory, file), 'utf8').trim()}`;
  });
};

// The page asks for nothing outside, so its letters travel in it too. Only Latin: other scripts use the system's.
const VIEWER_FONTS = [['ibm-plex-sans', 400], ['ibm-plex-sans', 500], ['ibm-plex-mono', 400]];
const viewerFonts = () => VIEWER_FONTS.map(([name, weight]) => {
  const file = require.resolve(`@fontsource/${name}/files/${name}-latin-${weight}-normal.woff2`);
  const family = name === 'ibm-plex-mono' ? 'IBM Plex Mono' : 'IBM Plex Sans';
  return `@font-face{font-family:"${family}";font-weight:${weight};font-display:swap;src:url(data:font/woff2;base64,${fs.readFileSync(file).toString('base64')}) format("woff2")}`;
}).join('\n');
const FONTS_LICENCE = '/*! IBM Plex, Copyright © 2017 IBM Corp., SIL Open Font License 1.1: https://openfontlicense.org */';

const docsViewer = () => ({
  name: 'docs-viewer',
  resolveId: (id) => (id.startsWith('docs-viewer:') ? `\0${id}` : null),
  async load(id) {
    if (!id.startsWith('\0docs-viewer:')) return null;
    fs.readdirSync(VIEWER_DIRECTORY).forEach((file) => this.addWatchFile(path.join(VIEWER_DIRECTORY, file)));
    if (id.endsWith('css')) {
      const css = fs.readFileSync(path.join(VIEWER_DIRECTORY, 'styles.css'), 'utf8');
      return `export default ${JSON.stringify(`${FONTS_LICENCE}\n${viewerFonts()}\n${css.replace(/\s*\n\s*/g, '\n')}`)}`;
    }
    const bundle = await rollup({
      input: path.join(VIEWER_DIRECTORY, 'main.ts'),
      plugins: [
        nodeResolve({ browser: true }),
        commonjs(),
        typescript({ tsconfig: './tsconfig.json', include: ['src/**/*'], compilerOptions: { sourceMap: false, target: 'ES2020' } }),
        terser({ format: { comments: /@license/ } })
      ]
    });
    const { output } = await bundle.generate({ format: 'iife' });
    await bundle.close();
    const licences = licencesOf(output[0].moduleIds.map((id) => id.split(path.sep).join('/').replace(/^\0/, '')));
    return `export default ${JSON.stringify(`/*!\nThis page includes:\n\n${licences.join('\n\n---\n\n')}\n*/\n${output[0].code}`)}`;
  }
});

function createBuildConfig({ inputDir, input, cjsOutput, esmOutput, dtsOutput, external = [], plugins = [] }) {
  return [
    {
      input,
      external,
      output: [
        {
          file: cjsOutput,
          format: 'cjs',
          sourcemap: true
        },
        {
          file: esmOutput,
          format: 'esm',
          sourcemap: true
        }
      ],
      plugins: [
        ...plugins,
        peerDepsExternal(),
        nodeResolve(),
        commonjs(),
        typescript({
          tsconfig: './tsconfig.json',
          include: [inputDir]
        }),
        terser({
          maxWorkers: Math.max(1, os.availableParallelism())
        })
      ],
      treeshake: {
        moduleSideEffects: false
      }
    },
    {
      input,
      external: [...external, /^docs-viewer:/],
      output: { file: dtsOutput, format: 'es' },
      plugins: [dts.default({ tsconfig: './tsconfig.json' })]
    }
  ];
}

module.exports = [
  // Main package build
  ...createBuildConfig({
    inputDir: 'src/**/*',
    input: 'src/index.ts',
    cjsOutput: packageJson.main,
    esmOutput: packageJson.module,
    dtsOutput: packageJson.types
  }),
  // reports/html
  ...createBuildConfig({
    inputDir: 'src/runner/**/*',
    input: 'src/runner/index.ts',
    cjsOutput: 'dist/runner/cjs/index.js',
    esmOutput: 'dist/runner/esm/index.js',
    dtsOutput: 'dist/runner/index.d.ts'
  }),
  ...createBuildConfig({
    inputDir: 'src/utils/**/*',
    input: 'src/utils/index.ts',
    cjsOutput: 'dist/utils/cjs/index.js',
    esmOutput: 'dist/utils/esm/index.js',
    dtsOutput: 'dist/utils/index.d.ts'
  }),
  // The page of the generated documentation, apart so that only what generates it loads it
  ...createBuildConfig({
    inputDir: 'src/api-docs/**/*',
    input: 'src/api-docs/viewer-assets.ts',
    cjsOutput: 'dist/api-docs-viewer/cjs/index.js',
    esmOutput: 'dist/api-docs-viewer/esm/index.js',
    dtsOutput: 'dist/api-docs-viewer/index.d.ts',
    plugins: [docsViewer()]
  })
];
