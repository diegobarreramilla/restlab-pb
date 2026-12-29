#!/usr/bin/env node
/**
 * Builds the npm package of the Routejay CLI: `node scripts/pack-cli.js --name <npm-name> [--out <dir>]`.
 *
 * The CLI depends on the monorepo's own @routejay/* packages, which Routejay has changed. Published as it is,
 * npm would install Routejay's packages of the same name instead. So the internal packages it needs go inside
 * the tarball (bundleDependencies) and their own dependencies join the CLI's, where npm installs them.
 *
 * Nothing is published: the result is a .tgz to check and then publish with `npm publish <file>`
 * (publishing.md). Build the shared packages first (`npm run setup` or `npm run build:<package>`).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const semver = require('semver');

const ROOT = path.resolve(__dirname, '..');
const PACKAGES = path.join(ROOT, 'packages');
const CLI_DIR = path.join(PACKAGES, 'routejay-cli');
const INTERNAL_PREFIX = '@routejay/';

const readArgs = (argv) => {
  const args = {};
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i].replace(/^--/, '');
    args[key] = argv[i + 1];
  }
  return args;
};

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

/** Maps each @routejay/* package name to its folder under packages/. */
const workspacePackages = () => {
  const map = new Map();
  for (const folder of fs.readdirSync(PACKAGES)) {
    const manifest = path.join(PACKAGES, folder, 'package.json');
    if (!fs.existsSync(manifest)) continue;
    const { name } = readJson(manifest);
    if (name && name.startsWith(INTERNAL_PREFIX)) map.set(name, path.join(PACKAGES, folder));
  }
  return map;
};

/** The internal packages the CLI needs, directly or through another internal package. */
const internalClosure = (cliManifest, folders) => {
  const found = new Set();
  const queue = Object.keys(cliManifest.dependencies || {}).filter((name) => name.startsWith(INTERNAL_PREFIX));
  while (queue.length) {
    const name = queue.shift();
    if (found.has(name)) continue;
    if (!folders.has(name)) throw new Error(`${name} is not a package of this repository`);
    found.add(name);
    const manifest = readJson(path.join(folders.get(name), 'package.json'));
    queue.push(...Object.keys(manifest.dependencies || {}).filter((dep) => dep.startsWith(INTERNAL_PREFIX)));
  }
  return [...found].sort();
};

/**
 * One range for a dependency wanted by several packages. Ranges that overlap keep the one with the higher
 * lowest version (`~7.0.6` over `^7.0.2`); ranges that do not overlap stop the pack.
 */
const mergeRange = (name, current, next) => {
  if (current === next) return current;
  if (!semver.intersects(current, next)) {
    throw new Error(`Dependency ${name} is wanted as ${current} and as ${next}; align them before packing`);
  }
  return semver.gt(semver.minVersion(next), semver.minVersion(current)) ? next : current;
};

const isTestFile = (file) => /\.(spec|test)\.[cm]?[jt]sx?$/.test(file) || file.split(path.sep).includes('__tests__');

const copyEntry = (from, to) => {
  const stat = fs.statSync(from);
  if (stat.isDirectory()) {
    for (const child of fs.readdirSync(from)) {
      if (child === 'node_modules') continue;
      copyEntry(path.join(from, child), path.join(to, child));
    }
    return;
  }
  if (isTestFile(from)) return;
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
};

/** Copies what a package publishes: its `files` entries, its manifest, readme and license. */
const copyPublishedFiles = (sourceDir, targetDir, manifest) => {
  const entries = new Set([...(manifest.files || []), 'package.json']);
  for (const extra of fs.readdirSync(sourceDir)) {
    if (/^(readme|license|licence)(\.md|\.txt)?$/i.test(extra)) entries.add(extra);
  }
  for (const entry of entries) {
    const from = path.join(sourceDir, entry);
    if (!fs.existsSync(from)) continue;
    copyEntry(from, path.join(targetDir, entry));
  }
};

const requireBuilt = (name, dir, manifest) => {
  const main = manifest.main && path.join(dir, manifest.main);
  if (main && !fs.existsSync(main)) {
    throw new Error(`${name} is not built (${path.relative(ROOT, main)} is missing); run its build first`);
  }
};

const packCli = ({ name, out }) => {
  if (!name) throw new Error('Pass --name <npm package name>, the name chosen for the CLI on npm');
  const folders = workspacePackages();
  const cliManifest = readJson(path.join(CLI_DIR, 'package.json'));
  const internal = internalClosure(cliManifest, folders);

  const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'routejay-cli-pack-'));
  copyPublishedFiles(CLI_DIR, staging, cliManifest);

  const dependencies = {};
  const addDependencies = (manifest) => {
    for (const [dep, range] of Object.entries(manifest.dependencies || {})) {
      if (dep.startsWith(INTERNAL_PREFIX)) continue;
      dependencies[dep] = dependencies[dep] ? mergeRange(dep, dependencies[dep], range) : range;
    }
  };
  addDependencies(cliManifest);

  for (const internalName of internal) {
    const dir = folders.get(internalName);
    const manifest = readJson(path.join(dir, 'package.json'));
    requireBuilt(internalName, dir, manifest);
    copyPublishedFiles(dir, path.join(staging, 'node_modules', internalName), manifest);
    addDependencies(manifest);
  }

  const internalVersions = Object.fromEntries(internal.map((internalName) => [internalName, readJson(path.join(folders.get(internalName), 'package.json')).version]));
  const manifest = {
    ...cliManifest,
    name,
    description: 'Run Routejay collections from the command line and in CI',
    homepage: 'https://github.com/diegobarreramilla/routejay-pb#readme',
    engines: { node: '>=20' },
    dependencies: { ...Object.fromEntries(Object.entries(dependencies).sort()), ...internalVersions },
    bundleDependencies: internal,
    publishConfig: { access: 'public' }
  };
  delete manifest.private;
  delete manifest.scripts;
  delete manifest.devDependencies;
  fs.writeFileSync(path.join(staging, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);

  const outDir = path.resolve(out || path.join(CLI_DIR, 'out-npm'));
  fs.mkdirSync(outDir, { recursive: true });
  const result = JSON.parse(execFileSync('npm', ['pack', '--json', '--pack-destination', outDir], {
    cwd: staging,
    encoding: 'utf8',
    shell: process.platform === 'win32'
  }));
  fs.rmSync(staging, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });

  const [{ filename, size, unpackedSize, entryCount }] = Array.isArray(result) ? result : Object.values(result);
  return { file: path.join(outDir, filename), size, unpackedSize, entryCount, internal };
};

if (require.main === module) {
  try {
    const { file, size, unpackedSize, entryCount, internal } = packCli(readArgs(process.argv.slice(2)));
    console.log(`Packed ${file}`);
    console.log(`${entryCount} files, ${(size / 1024 / 1024).toFixed(1)} MB packed, ${(unpackedSize / 1024 / 1024).toFixed(1)} MB unpacked`);
    console.log(`Inside: ${internal.join(', ')}`);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}

module.exports = { packCli, mergeRange, internalClosure };
