#!/usr/bin/env node

// Same Windows setting as the desktop app.
if (process.platform === 'win32') process.env.NoDefaultCurrentDirectoryInExePath = '1';

// TLS compatibility: keep working with older servers while advertising X25519MLKEM768.
//
// OpenSSL can advertise the group without a key share; BoringSSL cannot and retries instead.
// See configureHybridTlsDefaults in routejay-requests/src/utils/hybrid-key-exchange.ts.
//
// WARNING (reaper): removing this is a BREAKING CHANGE. Mark that release as breaking, because
// requests to those older servers will start failing.
const { configureHybridTlsDefaults } = require('@routejay/requests');
configureHybridTlsDefaults();

require('../src').run();
