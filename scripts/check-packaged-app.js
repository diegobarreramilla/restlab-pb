// Opens the app that electron-builder has just packaged and waits for its first screen, with a profile of its own.
// A file left out of the package, or a native module that does not load, shows only here: the tests run the sources.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { _electron: electron } = require('playwright');

const OUT = path.join(__dirname, '../packages/routejay-electron/out');
const START_TIMEOUT = 90 * 1000;

const packagedApps = {
  linux: () => [path.join(OUT, 'linux-unpacked/routejay')],
  win32: () => [path.join(OUT, 'win-unpacked/routejay.exe')],
  // One bundle for each processor; the name of the binary inside is read, not assumed
  darwin: () => [process.arch === 'arm64' ? 'mac-arm64' : 'mac'].flatMap((folder) => {
    const binaries = path.join(OUT, folder, 'Routejay.app/Contents/MacOS');
    return fs.readdirSync(binaries).map((name) => path.join(binaries, name));
  })
};

const main = async () => {
  const [executablePath] = packagedApps[process.platform]();
  const { version } = require('../packages/routejay-electron/package.json');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'routejay-packaged-'));
  const env = { ...process.env, DISABLE_SINGLE_INSTANCE: 'true' };
  delete env.ELECTRON_IS_DEV;

  let app;
  try {
    app = await electron.launch({ executablePath, args: [`--user-data-dir=${profile}`], env, timeout: START_TIMEOUT });
    app.process().stderr.on('data', (data) => process.stderr.write(data));
    const page = await app.firstWindow({ timeout: START_TIMEOUT });
    await page.locator('[data-app-state="loaded"]').waitFor({ timeout: START_TIMEOUT });

    const running = await app.evaluate(({ app: electronApp }) => ({
      packaged: electronApp.isPackaged,
      version: electronApp.getVersion()
    }));
    if (!running.packaged || running.version !== version) {
      throw new Error(`Expected the packaged ${version}, got ${JSON.stringify(running)}`);
    }
    console.log(`${executablePath} ${running.version} opens and shows its first screen`);
  } finally {
    // exit, not close: a window that asks before closing would wait for an answer
    await app?.evaluate(({ app: electronApp }) => electronApp.exit(0)).catch(() => {});
    await app?.close().catch(() => {});
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
};

main().then(() => process.exit(0), (error) => {
  console.error(error);
  process.exit(1);
});
