const fs = require('fs');
const path = require('path');
const chalk = require('chalk');
const { checkCollection, compareWithDescription } = require('@usebruno/common');
const { readProjectRoutes, readDescriptionFile } = require('@usebruno/io');
const { createCollectionJsonFromPathname } = require('../utils/collection');
const { loadEnvironments } = require('../utils/environment');
const { parseListOption, pluralizeWord } = require('../utils/common');
const { EXIT_STATUS } = require('../constants');

const command = 'check';
const desc = 'Check a collection for problems, and against your project\'s code or OpenAPI description';

const builder = (yargs) => {
  return yargs
    .option('drift', {
      type: 'string',
      description: 'Compare with the routes of a project: its folder, or an OpenAPI file'
    })
    .option('known-vars', {
      type: 'array',
      description: 'Variables defined outside the collection, such as global ones (comma-separated)'
    })
    .option('format', {
      type: 'string',
      choices: ['text', 'json'],
      default: 'text',
      description: 'How to print the result'
    })
    .example('$0 check', 'Look for undefined variables, requests without a URL and repeated names')
    .example('$0 check --drift ../shop-api', 'Also say where the requests and the project\'s routes no longer agree')
    .example('$0 check --drift openapi.yml --format json', 'Compare with a description and print JSON')
    .epilogue(`Exits with 0 when there is nothing to review and with ${EXIT_STATUS.ERROR_CHECK_FINDINGS} when there is. Nothing is sent.`);
};

const routeText = (route) => `${route.method} ${route.path}${route.location ? chalk.dim(` (${route.location})`) : ''}`;

const PLACE_NAMES = { query: 'query parameter', header: 'header', body: 'body field' };

const describeChange = ({ change, in: place, name, expected, actual }) => {
  if (change === 'body-type') return `the body is sent as ${actual}, the route takes ${expected}`;
  if (change === 'type') return `${name ? `body field "${name}"` : 'the body'} is ${actual}, should be ${expected}`;
  if (!name) return 'a body is required and none is sent';
  return change === 'missing' ? `required ${PLACE_NAMES[place]} "${name}" is missing` : `${PLACE_NAMES[place]} "${name}" is not in the description`;
};

const describeProblem = (finding) => {
  switch (finding.kind) {
    case 'undefined-variable':
      return `uses {{${finding.name}}}, which nothing defines`;
    case 'variable-missing-in-environments':
      return `{{${finding.name}}} is missing in ${finding.environments.join(', ')}`;
    case 'empty-url':
      return 'has no URL';
    case 'duplicate-name':
      return `${finding.count} requests are named "${finding.name}"`;
    default:
      return finding.kind;
  }
};

const describeDrift = (finding) => {
  switch (finding.kind) {
    case 'new-route':
      return 'no request calls it';
    case 'missing-route':
      return 'its route is no longer in the project';
    case 'method-changed':
      return `the project now answers ${routeText(finding.route)}`;
    case 'route-renamed':
      return `most likely renamed to ${routeText(finding.route)}`;
    case 'param-renamed':
      return `path parameter renamed: ${finding.params.map(({ from, to }) => `:${from} -> :${to}`).join(', ')}`;
    case 'contract':
      return `differs from ${routeText(finding.route)}`;
    default:
      return finding.kind;
  }
};

const printProblems = (problems) => {
  console.log(chalk.bold('Collection'));
  if (!problems.length) console.log(chalk.green('  nothing to review'));
  problems.forEach((finding) => {
    console.log(`  ${chalk.yellow(finding.path.join(' / ') || 'collection')}  ${describeProblem(finding)}`);
  });
};

const printDrift = (drift) => {
  const source = drift.source === 'file' ? `the description ${drift.specFile}` : 'the project\'s code (methods and paths only)';
  console.log(chalk.bold(`\nAgainst ${source}, ${drift.routeCount} ${pluralizeWord(drift.routeCount, 'route')}`));
  if (drift.truncated) console.log(chalk.yellow('  The folder was too large to read whole, so some routes may be missing.'));
  if (drift.outsideStart) console.log(chalk.dim(`  Every request adds ${drift.outsideStart} to the routes in the code, so it is taken as set outside it (a proxy, for example).`));
  if (!drift.findings.length) console.log(chalk.green('  the requests and the routes agree'));
  drift.findings.forEach((finding) => {
    const subject = finding.request ? [...finding.request.folders, finding.request.name].join(' / ') : routeText(finding.route);
    console.log(`  ${chalk.yellow(subject)}  ${describeDrift(finding)}`);
    (finding.changes || []).forEach((change) => console.log(chalk.dim(`    - ${describeChange(change)}`)));
  });
};

// In JSON a request is told by where it is: the ids of the app do not exist here.
const withoutUid = ({ request, ...finding }) => {
  if (!request) return finding;
  const { uid, ...rest } = request;
  return { ...finding, request: rest };
};

const readRoutes = async (target) => {
  let stats;
  try {
    stats = fs.statSync(target);
  } catch (error) {
    return { error: `Not found: ${target}`, exitCode: EXIT_STATUS.ERROR_FILE_NOT_FOUND };
  }
  const project = stats.isDirectory() ? await readProjectRoutes(target) : await readDescriptionFile(target);
  if (project.spec) return { project };
  return {
    error: stats.isDirectory()
      ? `No routes found in ${target}. RestLab reads OpenAPI files, Express, NestJS, Next.js, FastAPI, Flask, Django, Spring Boot, ASP.NET Core, Go, Laravel and Ruby on Rails.`
      : `Not an OpenAPI or Swagger description: ${target}`,
    exitCode: EXIT_STATUS.ERROR_INVALID_FILE
  };
};

const fail = (message, exitCode) => {
  console.error(chalk.red(message));
  process.exit(exitCode);
};

const handler = async (argv) => {
  try {
    global.brunoSkippedFiles = [];
    const collectionPath = process.cwd();
    const collection = createCollectionJsonFromPathname(collectionPath);
    try {
      collection.environments = await loadEnvironments(collectionPath, collection.format);
    } catch (error) {
      return fail(`Failed to parse environment file: ${error.message}`, EXIT_STATUS.ERROR_INVALID_FILE);
    }

    const problems = checkCollection(collection, { externalVariableNames: parseListOption(argv.knownVars) });
    let drift = null;
    if (argv.drift !== undefined) {
      if (!argv.drift) return fail('--drift needs a project folder or an OpenAPI file', EXIT_STATUS.ERROR_FILE_NOT_FOUND);
      const { project, error, exitCode } = await readRoutes(path.resolve(collectionPath, argv.drift));
      if (error) return fail(error, exitCode);
      const { source, specFile, truncated, routeCount, spec } = project;
      const { findings, outsideStart } = compareWithDescription(spec, collection.items, collection.root);
      drift = { source, specFile, truncated, routeCount, ...(outsideStart && { outsideStart }), findings: findings.map(withoutUid) };
    }

    const unreadable = global.brunoSkippedFiles.map(({ path: filePath }) => path.relative(collectionPath, filePath));
    const count = problems.length + (drift?.findings.length || 0) + unreadable.length;
    if (argv.format === 'json') {
      console.log(JSON.stringify({ problems: problems.map(({ kind, path: at, name, environments, count: times }) => ({ kind, path: at, name, environments, count: times })), drift, unreadable }, null, 2));
    } else {
      printProblems(problems);
      if (drift) printDrift(drift);
      console.log(count ? `\n${chalk.yellow(`${count} ${pluralizeWord(count, 'thing')} to review`)}` : `\n${chalk.green('Nothing to review')}`);
    }
    process.exitCode = count ? EXIT_STATUS.ERROR_CHECK_FINDINGS : 0;
  } catch (error) {
    fail(error.message, EXIT_STATUS.ERROR_GENERIC);
  }
};

module.exports = { command, desc, builder, handler };
