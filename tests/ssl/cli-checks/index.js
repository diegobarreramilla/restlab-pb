#!/usr/bin/env node

/**
 * SSL checks of the CLI, the same on Linux, macOS and Windows: `node tests/ssl/cli-checks <suite>`.
 * Every case runs, and one that fails prints what the CLI printed and what its report says.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const SSL_DIR = path.join(__dirname, '..');
const CLI = path.join(SSL_DIR, '..', '..', 'packages', 'routejay-cli', 'bin', 'routejay.js');
const RUN_TIMEOUT_MS = 60000;

const CUSTOM_CA_DIR = path.join(SSL_DIR, 'custom-ca-certs', 'server', 'certs');
const CLIENT_CA = path.join(SSL_DIR, 'client-certs', 'server', 'certs', 'ca-cert.pem');

const basic = (collection, attempts) => ({ cwd: path.join(SSL_DIR, 'basic-ssl', 'collections', collection), attempts });
// The npm registry, for a certificate that every system trusts. It is on the internet, hence the attempts
const validCertificate = basic('valid-certificate', 3);
const selfSigned = basic('self-signed');
const customCa = (file) => ({ cwd: path.join(SSL_DIR, 'custom-ca-certs', 'collection'), args: ['--cacert', path.join(CUSTOM_CA_DIR, file)] });
const clientCert = (collection, request) => ({
  cwd: path.join(SSL_DIR, 'client-certs', 'collections', collection),
  request,
  args: ['--cacert', CLIENT_CA, '--ignore-truststore']
});
const withArgs = (target, ...args) => ({ ...target, args: [...(target.args || []), ...args] });

// The server refuses the connection after the handshake. Windows may drop the alert that says why along with
// the closed connection; the cases before this one prove that the server is up and accepts a certificate.
const CERTIFICATE_REQUIRED = process.platform === 'win32' ? /certificate required|ECONNRESET|socket hang up/i : /certificate required/i;

// `rejectedWith` is the error expected in the report; without it the request must succeed.
const SUITES = {
  'basic': [
    { name: 'valid certificate, validation off', ...withArgs(validCertificate, '--insecure') },
    { name: 'valid certificate, system CAs', ...validCertificate },
    { name: 'self-signed certificate, validation off', ...withArgs(selfSigned, '--insecure') },
    { name: 'self-signed certificate, system CAs', ...selfSigned, rejectedWith: /self[- ]signed/i }
  ],
  'custom-ca': [
    { name: 'valid custom CA alone', ...withArgs(customCa('ca-cert.pem'), '--ignore-truststore') },
    { name: 'valid custom CA and system CAs', ...customCa('ca-cert.pem') },
    { name: 'invalid custom CA alone', ...withArgs(customCa('ca-key.pem'), '--ignore-truststore'), rejectedWith: /./ },
    { name: 'invalid custom CA and system CAs', ...customCa('ca-key.pem') }
  ],
  'client-certs': [
    { name: 'pem certificate (bru)', ...clientCert('pem-bru', 'request.bru') },
    { name: 'pfx certificate (bru)', ...clientCert('pfx-bru', 'request.bru') },
    { name: 'disabled certificate (bru)', ...clientCert('disabled-bru', 'request.bru'), rejectedWith: CERTIFICATE_REQUIRED },
    { name: 'pem certificate (yml)', ...clientCert('pem-yml', 'request.yml') },
    { name: 'pkcs12 certificate (yml)', ...clientCert('pfx-yml', 'request.yml') },
    { name: 'disabled certificate (yml)', ...clientCert('disabled-yml', 'request.yml'), rejectedWith: CERTIFICATE_REQUIRED }
  ]
};

const readReport = (file) => {
  if (!fs.existsSync(file)) return null;
  const xml = fs.readFileSync(file, 'utf8');
  const suites = xml.match(/<testsuite\s[^>]*>/g) || [];
  const count = (name) => suites.reduce((sum, suite) => sum + Number(suite.match(new RegExp(`\\s${name}="(\\d+)"`))?.[1] || 0), 0);
  return { suites: suites.length, errors: count('errors'), failures: count('failures'), message: xml.match(/<error[^>]*\smessage="([^"]*)"/)?.[1] || '' };
};

/** Why the run was not as expected, or null. */
const problemOf = ({ rejectedWith }, run, report) => {
  if (run.error) return `the CLI did not finish: ${run.error.message}`;
  if (!report || report.suites !== 1) return 'the CLI wrote no report with one request';
  if (!rejectedWith) {
    return run.status === 0 && !report.errors && !report.failures ? null : `expected success, got exit code ${run.status}`;
  }
  if (report.errors !== 1) return 'expected the request to be rejected, and it was not';
  return rejectedWith.test(report.message) ? null : `rejected for another reason than ${rejectedWith}`;
};

const runCase = (testCase, outputDir) => {
  const { cwd, request = 'request.bru', args = [], attempts = 1 } = testCase;
  for (let attempt = 1; ; attempt++) {
    const reportFile = path.join(outputDir, 'junit.xml');
    fs.rmSync(reportFile, { force: true });
    const run = spawnSync(process.execPath, [CLI, 'run', request, '--output', reportFile, '--format', 'junit', ...args], { cwd, encoding: 'utf8', timeout: RUN_TIMEOUT_MS });
    const report = readReport(reportFile);
    const problem = problemOf(testCase, run, report);
    if (!problem) return true;
    console.error(`  ${problem} (attempt ${attempt} of ${attempts})\n  report: ${JSON.stringify(report)}\n${run.stdout}${run.stderr}`);
    if (attempt === attempts) return false;
  }
};

const suite = process.argv[2];
if (!Object.hasOwn(SUITES, suite)) {
  console.error(`Usage: node tests/ssl/cli-checks <${Object.keys(SUITES).join('|')}>`);
  process.exit(2);
}

const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ssl-cli-checks-'));
let failed = 0;
try {
  for (const testCase of SUITES[suite]) {
    const passed = runCase(testCase, outputDir);
    if (!passed) failed++;
    console.log(`${passed ? 'ok    ' : 'FAILED'} ${testCase.name}`);
  }
} finally {
  fs.rmSync(outputDir, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
