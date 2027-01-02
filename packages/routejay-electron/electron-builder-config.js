require('dotenv').config({ path: process.env.DOTENV_PATH });

const isBenchmark = process.env.ROUTEJAY_BENCHMARK === 'true';
const { APP_NAME, REPOSITORY_URL } = require('./src/branding');
const { writeNotices } = require('../../scripts/third-party-notices');

// Names the installers, the system packages and the binary.
const ARTIFACT_PREFIX = 'routejay';

// Signing uses Routejay's own certificates, given through the environment. Without them macOS gets an ad-hoc
// signature (the app runs on the machine that built it) and Windows is left unsigned.
const macSigningIdentity = process.env.ROUTEJAY_MAC_SIGNING_IDENTITY || '-';
const windowsPublisherName = process.env.ROUTEJAY_WIN_PUBLISHER_NAME;

// GitHub gives a missing secret as an empty string, and electron-builder would read that as the path of a certificate
for (const name of ['CSC_LINK', 'CSC_KEY_PASSWORD']) {
  if (!process.env[name]) {
    delete process.env[name];
  }
}

const config = {
  appId: 'com.routejay.app',
  productName: isBenchmark ? `${APP_NAME} Benchmark` : APP_NAME,
  // Names the Linux binary, its .desktop file and icon, and the Windows .exe.
  executableName: ARTIFACT_PREFIX,
  extraMetadata: {
    routejayBuild: {
      benchmark: isBenchmark,
      builtAt: new Date().toISOString()
    }
  },
  // The one the tests run with, so that the installers never carry another
  electronVersion: require('electron/package.json').version,
  // The native modules (@lydell/node-pty, native-reg) come with Node-API binaries for each system and processor,
  // which work in any Electron version. Rebuilding them would ask for Python and a C++ compiler.
  npmRebuild: false,
  directories: {
    buildResources: 'resources',
    output: 'out'
  },
  extraResources: [
    {
      from: 'resources/data/sample-collection.json',
      to: 'data/sample-collection.json'
    },
    {
      from: 'resources/data/third-party-notices.txt',
      to: 'data/third-party-notices.txt'
    }
  ],
  // A test report holds the paths of the computer that ran the tests: it stays out of the installers
  files: ['**/*', '!resources/data/third-party-notices.txt', '!**/node_modules/@routejay/*/coverage/**'],
  // Every installer carries the licences of what it ships; a package whose licence does not allow it stops the build
  beforePack: () => writeNotices(),
  afterSign: 'notarize.js',
  // Writes latest.yml / latest-linux.yml (version, file names and SHA-512) beside the installers. The app's
  // updater (src/app/auto-update.js) reads them from the release it chose to install; nothing is uploaded here.
  publish: [
    {
      provider: 'generic',
      url: `${REPOSITORY_URL}/releases/latest/download`
    }
  ],
  mac: {
    artifactName: `${ARTIFACT_PREFIX}_\${version}_\${arch}_\${os}.\${ext}`,
    category: 'public.app-category.developer-tools',
    target: [
      {
        target: 'pkg',
        arch: ['x64', 'arm64']
      },
      {
        target: 'dmg',
        arch: ['x64', 'arm64']
      },
      {
        target: 'zip',
        arch: ['x64', 'arm64']
      }
    ],
    icon: 'resources/icons/mac/icon.icns',
    hardenedRuntime: true,
    identity: macSigningIdentity,
    entitlements: 'resources/entitlements.mac.plist',
    entitlementsInherit: 'resources/entitlements.mac.plist',
    notarize: false,
    protocols: [
      {
        name: APP_NAME,
        schemes: [
          'routejay'
        ]
      }
    ]
  },
  linux: {
    artifactName: `${ARTIFACT_PREFIX}_\${version}_\${arch}_\${os}.\${ext}`,
    icon: 'resources/icons/png',
    target: [
      {
        target: 'AppImage',
        arch: ['x64', 'arm64']
      },
      {
        target: 'deb',
        arch: ['x64', 'arm64']
      },
      {
        target: 'rpm',
        arch: ['x64', 'arm64']
      }
    ],
    protocols: [
      {
        name: APP_NAME,
        schemes: ['routejay']
      }
    ],
    category: 'Development',
    synopsis: 'Local-first API client',
    // Window association: WM_CLASS must match routejay.desktop
    syncDesktopName: true,
    desktop: {
      entry: {
        MimeType: 'x-scheme-handler/routejay;'
      }
    }
  },
  deb: {
    // Docs: https://www.electron.build/configuration/linux#debian-package-options
    packageName: ARTIFACT_PREFIX,
    depends: [
      'libgtk-3-0',
      'libnotify4',
      'libnss3',
      'libxss1',
      'libxtst6',
      'xdg-utils',
      'libatspi2.0-0',
      'libuuid1',
      'libsecret-1-0',
      // Ubuntu 24.04 renamed the library to libasound2t64; a bare `libasound2` is
      // then satisfied by OSS4's partial emulation and the app dies on start
      // (undefined symbol snd_device_name_get_hint). Prefer the real one.
      'libasound2t64 | libasound2' // #1036
    ]
  },
  rpm: {
    packageName: ARTIFACT_PREFIX
  },
  // Bundle git so Snap/sandbox installs can find it (#5667)
  snap: {
    stagePackages: ['default', 'git'],
    // electron-builder's app part strips usr/bin, so expose git from git-core
    environment: {
      PATH: '$SNAP/usr/lib/git-core:$SNAP/usr/sbin:$SNAP/usr/bin:$SNAP/sbin:$SNAP/bin:$PATH',
      GIT_EXEC_PATH: '$SNAP/usr/lib/git-core'
    }
  },
  win: {
    artifactName: `${ARTIFACT_PREFIX}_\${version}_\${arch}_win.\${ext}`,
    icon: 'resources/icons/win/icon.ico',
    target: [
      {
        target: 'nsis',
        arch: ['x64', 'arm64']
      },
      {
        target: 'portable',
        arch: ['x64']
      }
    ],
    ...(windowsPublisherName ? { signtoolOptions: { publisherName: windowsPublisherName } } : {})
  },
  // A single .exe that runs without installing; with a routejay-data folder beside it, it keeps its data there
  // (src/utils/user-data-path.js).
  portable: {
    artifactName: `${ARTIFACT_PREFIX}_\${version}_\${arch}_win_portable.\${ext}`
  },
  nsis: {
    include: 'resources/installer.nsh',
    oneClick: false,
    allowToChangeInstallationDirectory: true,
    allowElevation: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true
  },
  pkg: {
    installLocation: '/Applications',
    isRelocatable: false
  }
};

module.exports = config;
