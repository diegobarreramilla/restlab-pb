#!/usr/bin/env node

/**
# Routejay Development Script
#
# This script sets up and runs the Routejay development environment with hot-reloading.
# It builds the packages, serves the interface and runs the app. The app restarts only when what it runs has
# changed and every build it depends on has finished well (see ./dev-watch).
#
# Usage:
#   From the root of the project, run:
#       node ./scripts/dev-hot-reload.js [options]
#   or
#       npm run dev:watch -- [options]
*/

const { execSync, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { stripVTControlCharacters } = require('util');

const ROOT = path.join(__dirname, '..');
const APP_DIR = path.join(ROOT, 'packages/routejay-app');
const ELECTRON_DIR = path.join(ROOT, 'packages/routejay-electron');

// Get major version from .nvmrc (e.g. v22.1.0  -> v22)
const NODE_VERSION = fs.readFileSync(path.join(ROOT, '.nvmrc'), 'utf8').trim().split('.')[0];

// Configuration
const CONFIG = {
  // Built here, and loaded by the app from their `dist`
  BUILT_PACKAGES: [
    'routejay-common',
    'routejay-converters',
    'routejay-query',
    'routejay-requests',
    'routejay-filestore',
    'routejay-io'
  ],
  // Built here, and used only by the interface, which reloads by itself
  WEB_PACKAGES: ['routejay-graphql-docs'],
  // Loaded by the app, but built by `npm run setup` or by hand
  FIXED_OUTPUTS: { 'routejay-sqlite': ['dist/node/cjs/index.js'] },
  // Run by the app as they are
  SOURCE_FOLDERS: [
    'packages/routejay-electron/src',
    'packages/routejay-lang/src',
    'packages/routejay-lang/v2/src',
    'packages/routejay-js/src',
    'packages/routejay-schema/src'
  ]
};

const COLORS = {
  red: '\x1b[0;31m',
  green: '\x1b[0;32m',
  yellow: '\x1b[1;33m',
  blue: '\x1b[0;34m',
  nc: '\x1b[0m' // No Color
};

const LOG_LEVELS = {
  INFO: 'INFO',
  WARN: 'WARN',
  ERROR: 'ERROR',
  DEBUG: 'DEBUG',
  SUCCESS: 'SUCCESS'
};

function log(level, msg) {
  let color = COLORS.nc;
  switch (level) {
    case LOG_LEVELS.INFO:
    case LOG_LEVELS.SUCCESS:  color = COLORS.green; break;
    case LOG_LEVELS.WARN:     color = COLORS.yellow; break;
    case LOG_LEVELS.ERROR:    color = COLORS.red; break;
    case LOG_LEVELS.DEBUG:    color = COLORS.blue; break;
  }

  const output = `${color}[${level}]${COLORS.nc} ${msg}`;
  if (level === LOG_LEVELS.ERROR) {
    console.error(output);
  } else {
    console.log(output);
  }
}

// Show help documentation
function showHelp() {
  console.log(`
  Development Environment Setup for Routejay

  Usage:
      From the root of the project, run:
          npm run dev:watch -- [options]
      or
          node scripts/dev-hot-reload.js [options]

  Options:
      -s, --setup    Clean all node_modules folders and re-install dependencies before starting
      -h, --help     Show this help message

  Examples:
      # Start development environment
      npm run dev:watch

      # Start after cleaning node_modules
      npm run dev:watch -- --setup

      # Show this help
      npm run dev:watch -- --help
`);
}

// Ensure correct node version
function ensureNodeVersion(requiredVersion) {
  const currentVersion = process.version;
  if (!currentVersion.includes(requiredVersion)) {
    log(LOG_LEVELS.ERROR, `Node ${requiredVersion} is required but currently installed version is ${currentVersion}`);
    log(LOG_LEVELS.ERROR, `Please install node ${requiredVersion} and try again.`);
    log(LOG_LEVELS.ERROR, `You can run 'nvm install ${requiredVersion}' to install it, or 'nvm use ${requiredVersion}' if it's already installed.`);

    process.exit(1);
  }
}

function cleanNodeModules() {
  log(LOG_LEVELS.INFO, 'Removing all node_modules directories...');
  execSync('find . -name "node_modules" -type d -prune -exec rm -rf {} +', { stdio: 'inherit' });
  log(LOG_LEVELS.SUCCESS, 'Node modules cleanup completed');
}

function reinstallDependencies() {
  log(LOG_LEVELS.INFO, 'Re-installing dependencies...');
  execSync('npm install --legacy-peer-deps', { stdio: 'inherit' });
  log(LOG_LEVELS.SUCCESS, 'Dependencies re-installation completed');
}

// Print what a process writes, each line after the name of the process
function printOutput(name, child, onLine = () => {}) {
  for (const stream of [child.stdout, child.stderr]) {
    readline.createInterface({ input: stream }).on('line', (line) => {
      console.log(`${COLORS.blue}[${name}]${COLORS.nc} ${line}`);
      onLine(stripVTControlCharacters(line));
    });
  }
}

// The web server is run without npm, so that stopping it does not leave anything behind
function startWebServer() {
  const manifest = require.resolve('@rsbuild/core/package.json', { paths: [APP_DIR] });
  const bin = path.join(path.dirname(manifest), require(manifest).bin.rsbuild);
  return spawn(process.execPath, [bin, 'dev'], {
    cwd: APP_DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ...(process.stdout.isTTY && { FORCE_COLOR: '1' }) }
  });
}

// Read every time: `npm install` may replace Electron while this is running
function findElectron() {
  try {
    const directory = path.dirname(require.resolve('electron/package.json', { paths: [ELECTRON_DIR] }));
    const binary = path.join(directory, 'dist', fs.readFileSync(path.join(directory, 'path.txt'), 'utf8').trim());
    return fs.existsSync(binary) ? binary : null;
  } catch {
    return null;
  }
}

// Setup development environment
function startDevelopment() {
  // Loaded here because it needs the dependencies, which `--setup` installs
  const { createDevWatch } = require('./dev-watch');

  log(LOG_LEVELS.INFO, 'Starting development servers...');

  let port = null;
  let stopping = false;

  const web = startWebServer();

  const devWatch = createDevWatch({
    root: ROOT,
    builtPackages: CONFIG.BUILT_PACKAGES,
    otherPackages: CONFIG.WEB_PACKAGES,
    fixedOutputs: CONFIG.FIXED_OUTPUTS,
    sourceFolders: CONFIG.SOURCE_FOLDERS,
    log: (message) => log(LOG_LEVELS.INFO, message),
    onWorker: (name, worker) => printOutput(name.replace('routejay-', ''), worker),
    onWorkerExit: (name) => stop(1, `The build process of ${name} ended`),
    blockedBy: () => {
      if (!port) return 'the web server is starting';
      if (!findElectron()) return 'Electron is not installed. If no `npm install` is running, run it';
      return null;
    },
    spawnApp: () => {
      const app = spawn(findElectron(), ['.'], {
        cwd: ELECTRON_DIR,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, ROUTEJAY_DEV_PORT: port }
      });
      printOutput('electron', app);
      return app;
    }
  });

  async function stop(code, reason) {
    if (stopping) return;
    stopping = true;
    if (reason) log(LOG_LEVELS.ERROR, reason);
    web.kill();
    await devWatch.close();
    process.exit(code);
  }

  printOutput('react', web, (line) => {
    const match = !port && line.match(/Local:\s+http:\/\/localhost:(\d+)/);
    if (!match) return;
    port = match[1];
    devWatch.changed();
  });
  web.on('exit', () => stop(1, 'The web server ended'));

  ['SIGINT', 'SIGTERM', 'SIGHUP'].forEach((signal) => process.on(signal, () => stop(0)));
}

// Main function
(async function main() {
  const args = process.argv.slice(2);
  let runSetup = false;

  // Parse command line arguments
  for (const arg of args) {
    if (arg === '-s' || arg === '--setup') {
      runSetup = true;
    } else if (arg === '-h' || arg === '--help') {
      showHelp();
      process.exit(0);
    } else {
      log(LOG_LEVELS.ERROR, `Unknown parameter: ${arg}`);
      showHelp();
      process.exit(1);
    }
  }

  log(LOG_LEVELS.INFO, 'Initializing Routejay development environment...');

  ensureNodeVersion(NODE_VERSION);

  // Run setup if requested
  if (runSetup) {
    cleanNodeModules();
    reinstallDependencies();
  }

  // Start development environment
  startDevelopment();
})().catch(err => {
  log(LOG_LEVELS.ERROR, 'An error occurred:');
  console.error(err);
  process.exit(1);
});