#!/usr/bin/env node
/**
 * Writes the licences of every package that ships inside the app (the main process's dependencies and those
 * bundled in the interface) to packages/routejay-electron/resources/data/third-party-notices.txt, which the app
 * opens from Preferences > Support. electron-builder runs it before packaging (electron-builder-config.js).
 *
 *   node scripts/third-party-notices.js           write the file
 *   node scripts/third-party-notices.js --check   only check that each package has a licence that allows this
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUTPUT = path.join(ROOT, 'packages/routejay-electron/resources/data/third-party-notices.txt');
const SHIPPED = ['packages/routejay-electron', 'packages/routejay-app'];
const LICENSE_FILE = /^(licen[cs]e|copying|notice)([-.].*)?$/i;
// Terms that ask for more than keeping a notice: a package under one of these needs a decision before it ships
const NEEDS_REVIEW = /\b(A?GPL|SSPL|BUSL|CC-BY-NC|UNLICENSED|Commons Clause)/i;

const readManifest = (directory) => JSON.parse(fs.readFileSync(path.join(directory, 'package.json'), 'utf8'));

// The way Node looks a package up: the nearest node_modules above the one that asks for it
const locate = (name, from) => {
  for (let directory = from; ; directory = path.dirname(directory)) {
    const candidate = path.join(directory, 'node_modules', name);
    if (fs.existsSync(path.join(candidate, 'package.json'))) return fs.realpathSync(candidate);
    if (directory === path.dirname(directory)) return null;
  }
};

const licenseNameOf = (manifest) => {
  const declared = manifest.license || manifest.licenses;
  const names = (Array.isArray(declared) ? declared : [declared]).map((entry) => (entry && typeof entry === 'object' ? entry.type : entry)).filter(Boolean);
  return names.join(' OR ');
};

// Some old packages carry the licence's text but do not name it in package.json
const licenseNameFromText = (text) => {
  if (/Permission is hereby granted, free of charge/i.test(text)) return 'MIT';
  if (/Redistribution and use in source and binary forms/i.test(text)) return /Neither the name/i.test(text) ? 'BSD-3-Clause' : 'BSD-2-Clause';
  if (/Apache License/i.test(text)) return 'Apache-2.0';
  return '';
};

const licenseTextsOf = (directory) => fs.readdirSync(directory, { withFileTypes: true })
  .filter((entry) => entry.isFile() && LICENSE_FILE.test(entry.name))
  .map((entry) => fs.readFileSync(path.join(directory, entry.name), 'utf8').replace(/\r\n?/g, '\n').trim())
  .filter(Boolean);

const collectPackages = () => {
  const found = new Map();
  const seen = new Set();
  const visit = (directory) => {
    if (seen.has(directory)) return;
    seen.add(directory);
    const manifest = readManifest(directory);
    const isOurs = !directory.includes(`${path.sep}node_modules${path.sep}`);
    if (!isOurs) {
      const texts = licenseTextsOf(directory);
      found.set(`${manifest.name}@${manifest.version}`, {
        name: manifest.name,
        version: manifest.version,
        license: licenseNameOf(manifest) || licenseNameFromText(texts.join('\n')),
        texts
      });
    }
    for (const name of Object.keys({ ...manifest.dependencies, ...manifest.optionalDependencies })) {
      const dependency = locate(name, directory);
      if (dependency) visit(dependency);
    }
  };
  SHIPPED.forEach((directory) => visit(path.join(ROOT, directory)));
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
};

const problemsOf = (packages) => packages
  .filter(({ license }) => !license || (NEEDS_REVIEW.test(license) && !/\b(MIT|BSD|Apache|ISC)/i.test(license)))
  .map(({ name, version, license }) => `${name}@${version}: ${license || 'no licence found'}`);

const RULE = '-'.repeat(80);

const buildNotices = (packages) => {
  // Hundreds of packages share a text word for word: each one is written once, with everything it covers
  const groups = new Map();
  for (const entry of packages) {
    const text = entry.texts.join('\n\n') || `Licensed under ${entry.license}. The package does not include the text of its licence.`;
    if (!groups.has(text)) groups.set(text, []);
    groups.get(text).push(`${entry.name} ${entry.version} (${entry.license})`);
  }
  const own = fs.readFileSync(path.join(ROOT, 'license.md'), 'utf8').trim();
  return [
    'Routejay: licences',
    '',
    'Routejay is based on Bruno and is distributed under the MIT licence:',
    '',
    own,
    '',
    `It includes ${packages.length} packages by other authors, under the licences below. The notices of Electron and`,
    'Chromium come with the app, in LICENSE.electron.txt and LICENSES.chromium.html.',
    ...[...groups].flatMap(([text, names]) => ['', RULE, ...names, RULE, '', text]),
    ''
  ].join('\n');
};

const checkedPackages = () => {
  const packages = collectPackages();
  const problems = problemsOf(packages);
  if (problems.length) throw new Error(`These packages need a look at their licence before they ship:\n  ${problems.join('\n  ')}`);
  return packages;
};

/** Throws when a package cannot ship, so an installer is never built without the notices it needs. */
const writeNotices = () => {
  const packages = checkedPackages();
  fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
  fs.writeFileSync(OUTPUT, buildNotices(packages));
  console.log(`Wrote the licences of ${packages.length} packages to ${path.relative(ROOT, OUTPUT)}`);
};

module.exports = { problemsOf, buildNotices, writeNotices };

if (require.main === module) {
  try {
    if (process.argv.includes('--check')) console.log(`${checkedPackages().length} packages, all with a licence that allows shipping them.`);
    else writeNotices();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
